import Stripe from 'stripe'
import { monthlyCatalog } from './stripe-catalog'
import { ensure, HttpError } from './gtm'
import { selfServePlans, type SelfServePlan } from './shared'
import {
  amounts,
  annualAmounts,
  choose,
  chooseInterval,
  type BillingInterval,
  type Member,
  type Plan,
} from './membership'

export type StripeEnv = {
  DB: D1Database
  STRIPE_CONFIG?: string
  STRIPE_API_KEY?: string
  STRIPE_WEBHOOK_SECRET?: string
}
type PriceIds = Record<SelfServePlan, string> & { Agent?: string }
export type Config = {
  key: string
  secret: string
  prices: PriceIds
  annualPrices?: PriceIds
  portal: string
  mode: 'live' | 'test'
}
export function configured(env: StripeEnv): Config | null {
  try {
    const c: Config =
      env.STRIPE_API_KEY || env.STRIPE_WEBHOOK_SECRET
        ? {
            ...monthlyCatalog,
            key: env.STRIPE_API_KEY?.trim() ?? '',
            secret: env.STRIPE_WEBHOOK_SECRET?.trim() ?? '',
          }
        : JSON.parse(env.STRIPE_CONFIG || 'null')
    if (
      (env.STRIPE_API_KEY || env.STRIPE_WEBHOOK_SECRET) &&
      (!/^rk_live_[A-Za-z0-9]{20,}$/.test(c.key) || !/^whsec_[A-Za-z0-9]{18,}$/.test(c.secret))
    )
      return null
    if (
      !c ||
      !['test', 'live'].includes(c.mode) ||
      !new RegExp('^rk_' + c.mode + '_').test(c.key) ||
      !/^whsec_/.test(c.secret) ||
      !/^bpc_/.test(c.portal)
    )
      return null
    const ids = new Set<string>()
    const catalogs = c.annualPrices === undefined ? [c.prices] : [c.prices, c.annualPrices]
    for (const catalog of catalogs) {
      if (!catalog || !selfServePlans.every((plan) => Object.hasOwn(catalog, plan))) return null
      for (const [plan, id] of Object.entries(catalog)) {
        if (
          !Object.hasOwn(amounts, plan) ||
          typeof id !== 'string' ||
          !/^price_[a-zA-Z0-9]+$/.test(id) ||
          ids.has(id)
        )
          return null
        ids.add(id)
      }
    }
    return c
  } catch {
    return null
  }
}
function setup(env: StripeEnv) {
  const config = configured(env)
  ensure(config, 'Stripe 收款尚未开通，未发起扣款。', 503)
  const stripe = new Stripe(config.key, {
    httpClient: Stripe.createFetchHttpClient(),
    timeout: 9000,
    maxNetworkRetries: 1,
  })
  return { stripe, config }
}
const base = 'https://sharex.us/'
function safeUrl(url: string | null, host: string) {
  ensure(url && new URL(url).origin === 'https://' + host, '无法打开 Stripe，请稍后重试', 502)
  return url
}
export async function checkout(
  env: StripeEnv,
  m: Member | null,
  requested: unknown,
  now: number,
  requestedInterval?: unknown,
) {
  const plan = choose(requested)
  const interval: BillingInterval = chooseInterval(requestedInterval)
  const { config, stripe } = setup(env)
  if (interval === 'year') ensure(config.annualPrices, '年付收款尚未开通，请先选择按月订阅。', 503)
  const priceId = interval === 'year' ? config.annualPrices![plan] : config.prices[plan]
  ensure(m, '内部工作区无需订阅，请新建客户工作区', 409)
  ensure(
    !m.subscription || (m.status === 'canceled' && m.paid_until <= now),
    '已有订阅，请在账单门户管理，避免重复订购。',
    409,
  )
  const db = env.DB
  const ws = m.workspace
  // An elapsed local timer is not evidence that an old checkout was abandoned.
  if (m.checkout_id && m.checkout_until <= now) {
    let prior: Stripe.Checkout.Session
    try {
      prior = await stripe.checkout.sessions.retrieve(m.checkout_id)
    } catch {
      throw new HttpError('无法核实上一次结账，请稍后再试。', 502)
    }
    ensure(
      prior.customer === m.customer &&
        prior.client_reference_id === m.checkout_key &&
        prior.status === 'expired',
      '上次结账尚未结束或付款仍在核对中，请勿重复支付。',
      409,
    )
  }
  const pending = m.checkout_key && m.checkout_until > now
  if (pending) {
    ensure(
      (m.checkout_key!.startsWith('year_') ? 'year' : 'month') === interval,
      '请先关闭不同周期的待付订单',
      409,
    )
    ensure(plan === m.checkout_plan, '已有待完成的结账，请先完成或关闭上次结账。', 409)
    if (m.checkout_url) return { url: safeUrl(m.checkout_url, 'checkout.stripe.com') }
    ensure(!m.checkout_id, '正在等待 Stripe 付款结果，请勿重复付款。', 409)
  }
  const key = pending ? m.checkout_key! : (interval === 'year' ? 'year_' : '') + crypto.randomUUID()
  const until = pending ? m.checkout_until : now + 36 * 60000
  if (!pending) {
    const result = await db
      .prepare(
        `UPDATE members SET checkout_key=?,checkout_plan=?,checkout_until=?,checkout_id=NULL,checkout_url=NULL
 WHERE workspace=? AND revision=? AND checkout_until<=? AND (subscription IS NULL OR (status='canceled' AND paid_until<=?))`,
      )
      .bind(key, plan, until, ws, m.revision, now, now)
      .run()
    ensure(result.meta.changes, '已有结账正在创建，请刷新后继续', 409)
  }
  try {
    let customer = m.customer
    if (!customer) {
      const created = await stripe.customers.create(
        { description: 'ShareX GTM workspace' },
        { idempotencyKey: 'sharex-customer-' + ws },
      )
      customer = created.id
      const saved = await db
        .prepare(
          'UPDATE members SET customer=? WHERE workspace=? AND checkout_key=? AND (customer IS NULL OR customer=?)',
        )
        .bind(customer, ws, key, customer)
        .run()
      ensure(saved.meta.changes, '工作区已更改，请刷新', 409)
    }
    const attempt = key
      .replace(/^year_/, '')
      .replace(/-/g, '')
      .slice(0, 8)
      .replace(/[0-9]/g, (n) => String.fromCharCode(103 + Number(n)))
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'subscription',
        customer,
        client_reference_id: key,
        integration_identifier: 'sharex_gtm_' + attempt,
        line_items: [{ price: priceId, quantity: 1 }],
        subscription_data: {
          metadata:
            interval === 'year'
              ? { sharex_checkout: key, sharex_interval: 'year' }
              : { sharex_checkout: key },
        },
        success_url: base + '?billing=success',
        cancel_url: base + '?billing=cancel',
        expires_at: Math.floor(until / 1000),
      },
      { idempotencyKey: 'sharex-checkout-' + key },
    )
    const link = safeUrl(session.url, 'checkout.stripe.com')
    const saved = await db
      .prepare('UPDATE members SET checkout_id=?,checkout_url=? WHERE workspace=? AND checkout_key=?')
      .bind(session.id, link, ws, key)
      .run()
    ensure(saved.meta.changes, '结账状态已变化，请刷新', 409)
    return { url: link }
  } catch (e) {
    if (e instanceof HttpError) throw e
    // Only release a freshly rejected request. Retries could follow a lost response.
    if (
      !pending &&
      e instanceof Stripe.errors.StripeError &&
      [400, 401, 403].includes(e.statusCode ?? 0) &&
      e.type !== 'StripeIdempotencyError'
    ) {
      await db
        .prepare(
          'UPDATE members SET checkout_key=NULL,checkout_plan=NULL,checkout_until=0 WHERE workspace=? AND checkout_key=? AND checkout_id IS NULL AND checkout_url IS NULL',
        )
        .bind(ws, key)
        .run()
    }
    // A lost response may correspond to a valid session. Keep the same idempotency key for retries.
    throw new HttpError('未能打开 Stripe 结账，请稍后重新尝试。', 502)
  }
}
export async function portal(env: StripeEnv, m: Member | null) {
  const { config, stripe } = setup(env)
  ensure(m?.customer && m.subscription, '暂无可管理的订阅', 409)
  try {
    const result = await stripe.billingPortal.sessions.create({
      customer: m.customer,
      configuration: config.portal,
      return_url: base + '?billing=return',
    })
    return { url: safeUrl(result.url, 'billing.stripe.com') }
  } catch {
    throw new HttpError('无法打开账单门户，请稍后重试。', 502)
  }
}
export async function abandon(env: StripeEnv, m: Member | null) {
  const { stripe } = setup(env)
  ensure(m?.checkout_id && m.checkout_key, '未找到可关闭的结账', 409)
  try {
    const s = await stripe.checkout.sessions.retrieve(m.checkout_id)
    ensure(s.customer === m.customer && s.client_reference_id === m.checkout_key, '无权关闭该结账', 403)
    if (s.status === 'open') await stripe.checkout.sessions.expire(s.id)
    else ensure(s.status === 'expired', '结账已提交，请等待付款确认。', 409)
    await env.DB.prepare(
      'UPDATE members SET checkout_key=NULL,checkout_id=NULL,checkout_url=NULL,checkout_plan=NULL,checkout_until=0 WHERE workspace=? AND checkout_key=?',
    )
      .bind(m.workspace, m.checkout_key)
      .run()
    return { ok: true }
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError('正在确认付款状态，请稍后刷新', 502)
  }
}
const idOf = (v: unknown) =>
  typeof v === 'string'
    ? v
    : v && typeof v === 'object' && 'id' in v && typeof v.id === 'string'
      ? v.id
      : null
const events = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.payment_action_required',
]
export async function webhook(request: Request, env: StripeEnv, now: number) {
  const config = configured(env)
  const secret = config?.secret || env.STRIPE_WEBHOOK_SECRET?.trim()
  ensure(secret, '签名验证尚未配置', 503)
  const signature = request.headers.get('stripe-signature')
  ensure(signature, '缺少 Stripe 签名')
  ensure(Number(request.headers.get('content-length') || 0) < 1024 * 1024, '请求过大', 413)
  const raw = await request.text()
  ensure(raw.length < 1024 * 1024, '请求过大', 413)
  let event: Stripe.Event
  try {
    event = await Stripe.webhooks.constructEventAsync(
      raw,
      signature,
      secret,
      300,
      Stripe.createSubtleCryptoProvider(),
    )
  } catch {
    throw new HttpError('Stripe 签名无效')
  }
  ensure(event.livemode === ((config?.mode ?? 'live') === 'live'), 'Stripe 环境不匹配')
  const db = env.DB
  const ok = { received: true }
  if (!events.includes(event.type)) return ok
  const object = event.data.object as unknown as Record<string, unknown>
  const customer = idOf(object.customer)
  if (!customer) return ok
  if (await db.prepare('SELECT 1 FROM billing_events WHERE event_id=?').bind(event.id).first()) return ok
  const m = await db.prepare('SELECT * FROM members WHERE customer=?').bind(customer).first<Member>()
  if (!m) return ok
  const { stripe } = setup(env)
  ensure(config, '支付服务暂未配置', 503)
  let sub: string | null = null
  const isCheckout = event.type.startsWith('checkout.')
  if (isCheckout) {
    if (
      object.mode !== 'subscription' ||
      object.client_reference_id !== m.checkout_key ||
      object.id !== m.checkout_id
    )
      return ok
    if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      await db
        .prepare(
          'UPDATE members SET checkout_key=NULL,checkout_id=NULL,checkout_url=NULL,checkout_plan=NULL,checkout_until=0 WHERE workspace=? AND checkout_id=?',
        )
        .bind(m.workspace, m.checkout_id)
        .run()
      return ok
    }
    if (object.payment_status !== 'paid') {
      // Asynchronous payments must finish or fail before another subscription is offered.
      await db
        .prepare(
          'UPDATE members SET checkout_until=?,checkout_url=NULL WHERE workspace=? AND checkout_id=? AND checkout_url IS NOT NULL',
        )
        .bind(now + 14 * 86400000, m.workspace, m.checkout_id)
        .run()
      return ok
    }
    sub = idOf(object.subscription)
  } else if (event.type.startsWith('invoice.')) {
    const parent = object.parent as { subscription_details?: { subscription?: unknown } } | undefined
    sub = idOf(parent?.subscription_details?.subscription ?? object.subscription)
  } else sub = idOf(object.id)
  if (!sub) return ok
  if (!(await reconcile(db, stripe, config, m, sub, customer, event.livemode))) return ok
  await db
    .prepare('INSERT OR IGNORE INTO billing_events(event_id,workspace,kind,created) VALUES(?,?,?,?)')
    .bind(event.id, m.workspace, event.type, now)
    .run()
  return ok
}

// Neither a redirect nor a client-supplied session ID can grant access.
export async function syncBilling(env: StripeEnv, m: Member | null) {
  ensure(m, '内部工作区无需订阅', 409)
  const ok = { ok: true }
  if (!m.customer || (!m.checkout_id && (!m.subscription || m.status === 'canceled'))) return ok
  const { stripe, config } = setup(env)
  const live = config.mode === 'live'
  try {
    let sub = m.subscription
    if (m.checkout_id) {
      const s = await stripe.checkout.sessions.retrieve(m.checkout_id)
      ensure(
        m.checkout_key &&
          s.id === m.checkout_id &&
          idOf(s.customer) === m.customer &&
          s.client_reference_id === m.checkout_key &&
          s.mode === 'subscription' &&
          s.livemode === live,
        '无法核对当前工作区的结账，请联系支持。',
        409,
      )
      if (s.status !== 'complete' || s.payment_status !== 'paid') return ok
      sub = idOf(s.subscription)
    }
    if (sub) await reconcile(env.DB, stripe, config, m, sub, m.customer, live)
    return ok
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError('未能核对 Stripe 订阅，请稍后刷新。', 502)
  }
}

async function reconcile(
  db: D1Database,
  stripe: Stripe,
  config: Config,
  m: Member,
  sub: string,
  customer: string,
  live: boolean,
) {
  if (m.subscription && m.subscription !== sub && m.status !== 'canceled') return false
  // Pull current state, rather than trusting event arrival order or the browser return URL.
  const latest = await stripe.subscriptions.retrieve(sub, { expand: ['latest_invoice'] })
  if (idOf(latest.customer) !== customer || latest.livemode !== live || latest.id !== sub) return false
  const existing = m.subscription === sub
  if (!existing && (!m.checkout_key || latest.metadata.sharex_checkout !== m.checkout_key)) return false
  const item = latest.items.data[0]
  if (!item?.price?.id) return false
  const monthlyPlan = (Object.keys(amounts) as Plan[]).find((p) => config.prices[p] === item.price.id)
  const annualPlan = config.annualPrices
    ? (Object.keys(annualAmounts) as Plan[]).find((p) => config.annualPrices![p] === item.price.id)
    : undefined
  const plan = monthlyPlan ?? annualPlan
  const expectedInterval = annualPlan ? 'year' : 'month'
  const expectedAmount = plan ? (annualPlan ? annualAmounts[plan] : amounts[plan]) : -1
  if (
    !plan ||
    (!existing && plan !== m.checkout_plan) ||
    (!existing && (m.checkout_key!.startsWith('year_') ? 'year' : 'month') !== expectedInterval) ||
    (!existing && latest.metadata.sharex_interval && latest.metadata.sharex_interval !== expectedInterval) ||
    latest.items.data.length !== 1 ||
    item.quantity !== 1 ||
    item.price.currency !== 'usd' ||
    item.price.unit_amount !== expectedAmount ||
    item.price.recurring?.interval !== expectedInterval ||
    item.price.recurring.interval_count !== 1
  )
    return false
  const invoice = latest.latest_invoice
  const settled =
    invoice &&
    typeof invoice !== 'string' &&
    invoice.status === 'paid' &&
    invoice.amount_paid > 0 &&
    invoice.currency === 'usd' &&
    idOf(invoice.customer) === customer
  const paid = latest.status === 'active' && settled
  const ended = ['canceled', 'unpaid', 'incomplete_expired', 'paused'].includes(latest.status)
  if (!existing && !paid) return false
  // A failed renewal never extends the paid-through date.
  const until = ended ? 0 : paid ? item.current_period_end * 1000 : m.paid_until
  const status = ended ? 'canceled' : paid ? 'active' : 'past_due'
  if (existing && m.status === 'canceled') return false
  const first = paid && typeof invoice === 'object' && invoice?.id && !m.subscription ? invoice : null
  const saved = await db
    .prepare(
      `UPDATE members SET first_paid_invoice=coalesce(first_paid_invoice,?),first_paid_cents=coalesce(first_paid_cents,?),
 first_paid_at=coalesce(first_paid_at,?), first_paid_live=coalesce(first_paid_live,?),first_paid_plan=coalesce(first_paid_plan,?),
 subscription=?,plan=?,status=?,paid_until=?,cancel_end=?,revision=revision+1,
 checkout_key=NULL,checkout_id=NULL,checkout_url=NULL,checkout_plan=NULL,checkout_until=0
 WHERE workspace=? AND revision=? AND customer=? AND (subscription=? OR checkout_key=?)`,
    )
    .bind(
      first?.id ?? null,
      first?.amount_paid ?? null,
      first ? Date.now() : null,
      first ? Number(live) : null,
      first ? plan : null,
      sub,
      plan,
      status,
      until,
      Number(!!(latest.cancel_at_period_end || latest.cancel_at)),
      m.workspace,
      m.revision,
      customer,
      sub,
      latest.metadata.sharex_checkout ?? null,
    )
    .run()
  ensure(saved.meta.changes, '订阅正在同步', 503)
  return true
}

// Read-only verification. Scope this to an internal, manually provisioned owner.
export async function checkBilling(env: StripeEnv) {
  const config = configured(env)
  if (!config) return { configured: false, signature: !!env.STRIPE_WEBHOOK_SECRET }
  const { stripe } = setup(env)
  try {
    const catalog = await Promise.all(
      selfServePlans.map(async (plan) => {
        const price = await stripe.prices.retrieve(config.prices[plan])
        return (
          price.active &&
          price.livemode === (config.mode === 'live') &&
          price.currency === 'usd' &&
          price.unit_amount === amounts[plan] &&
          price.recurring?.interval === 'month' &&
          price.recurring.interval_count === 1
        )
      }),
    )
    const p = await stripe.billingPortal.configurations.retrieve(config.portal)
    const portal =
      p.active &&
      p.features.invoice_history.enabled &&
      p.features.payment_method_update.enabled &&
      p.features.subscription_cancel.enabled &&
      p.features.subscription_cancel.mode === 'at_period_end'
    return { configured: true, mode: config.mode, prices: catalog.every(Boolean), portal }
  } catch {
    throw new HttpError('Stripe 商品或账单门户不可读取，请核对账号和权限。', 502)
  }
}
