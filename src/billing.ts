import Stripe from 'stripe'
import { ensure, HttpError } from './gtm'
import {
  amounts,
  annualAmounts,
  choose,
  chooseInterval,
  type BillingInterval,
  type Member,
  type Plan,
} from './membership'

export type StripeEnv = { DB: D1Database; STRIPE_CONFIG?: string }
export type Config = {
  key: string
  secret: string
  prices: Record<Plan, string>
  annualPrices?: Record<Plan, string>
  portal: string
  mode: 'live' | 'test'
}
export function configured(env: StripeEnv): Config | null {
  try {
    const c = JSON.parse(env.STRIPE_CONFIG || 'null') as Config
    if (
      !c ||
      !['test', 'live'].includes(c.mode) ||
      !new RegExp('^rk_' + c.mode + '_').test(c.key) ||
      !/^whsec_/.test(c.secret) ||
      !/^bpc_/.test(c.portal)
    )
      return null
    if (
      !Object.keys(amounts).every((p) => /^price_[a-zA-Z0-9]+$/.test(c.prices[p as Plan])) ||
      new Set(Object.values(c.prices)).size !== 3
    )
      return null
    if (c.annualPrices !== undefined) {
      if (
        !c.annualPrices ||
        typeof c.annualPrices !== 'object' ||
        !Object.keys(annualAmounts).every((p) => /^price_[a-zA-Z0-9]+$/.test(c.annualPrices![p as Plan])) ||
        new Set([...Object.values(c.prices), ...Object.values(c.annualPrices)]).size !== 6
      )
        return null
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
  const pending = m.checkout_key && m.checkout_until > now
  if (pending) {
    ensure(plan === m.checkout_plan, '已有待完成的结账，请先完成或关闭上次结账。', 409)
    if (m.checkout_url) return { url: safeUrl(m.checkout_url, 'checkout.stripe.com') }
    ensure(!m.checkout_id, '正在等待 Stripe 付款结果，请勿重复付款。', 409)
  }
  const key = pending ? m.checkout_key! : crypto.randomUUID()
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
  const { config, stripe } = setup(env)
  const signature = request.headers.get('stripe-signature')
  ensure(signature, '缺少 Stripe 签名')
  ensure(Number(request.headers.get('content-length') || 0) < 1024 * 1024, '请求过大', 413)
  const raw = await request.text()
  ensure(raw.length < 1024 * 1024, '请求过大', 413)
  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(
      raw,
      signature,
      config.secret,
      300,
      Stripe.createSubtleCryptoProvider(),
    )
  } catch {
    throw new HttpError('Stripe 签名无效')
  }
  ensure(event.livemode === (config.mode === 'live'), 'Stripe 环境不匹配')
  const db = env.DB
  const ok = { received: true }
  if (!events.includes(event.type)) return ok
  const object = event.data.object as unknown as Record<string, unknown>
  const customer = idOf(object.customer)
  if (!customer) return ok
  if (await db.prepare('SELECT 1 FROM billing_events WHERE event_id=?').bind(event.id).first()) return ok
  const m = await db.prepare('SELECT * FROM members WHERE customer=?').bind(customer).first<Member>()
  if (!m) return ok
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
        .prepare('UPDATE members SET checkout_until=?,checkout_url=NULL WHERE workspace=? AND checkout_id=?')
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
  if (m.subscription && m.subscription !== sub && m.status !== 'canceled') return ok
  // Pull current state, rather than trusting event arrival order or the browser return URL.
  const latest = await stripe.subscriptions.retrieve(sub, { expand: ['latest_invoice'] })
  if (idOf(latest.customer) !== customer || latest.livemode !== event.livemode || latest.id !== sub) return ok
  const existing = m.subscription === sub
  if (!existing && (!m.checkout_key || latest.metadata.sharex_checkout !== m.checkout_key)) return ok
  const item = latest.items.data[0]
  const monthlyPlan = (Object.keys(amounts) as Plan[]).find((p) => config.prices[p] === item?.price.id)
  const annualPlan = config.annualPrices
    ? (Object.keys(annualAmounts) as Plan[]).find((p) => config.annualPrices![p] === item?.price.id)
    : undefined
  const plan = monthlyPlan ?? annualPlan
  const expectedInterval = annualPlan ? 'year' : 'month'
  const expectedAmount = plan ? (annualPlan ? annualAmounts[plan] : amounts[plan]) : -1
  if (
    !plan ||
    (!existing && plan !== m.checkout_plan) ||
    (!existing &&
      latest.metadata.sharex_interval &&
      latest.metadata.sharex_interval !== expectedInterval) ||
    latest.items.data.length !== 1 ||
    item.quantity !== 1 ||
    item.price.currency !== 'usd' ||
    item.price.unit_amount !== expectedAmount ||
    item.price.recurring?.interval !== expectedInterval ||
    item.price.recurring.interval_count !== 1
  )
    return ok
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
  if (!existing && !paid) return ok
  // A failed renewal never extends the paid-through date.
  const until = ended ? 0 : paid ? item.current_period_end * 1000 : m.paid_until
  const status = ended ? 'canceled' : paid ? 'active' : 'past_due'
  if (existing && m.status === 'canceled') return ok
  const saved = await db
    .prepare(
      `UPDATE members SET subscription=?,plan=?,status=?,paid_until=?,cancel_end=?,revision=revision+1,
 checkout_key=NULL,checkout_id=NULL,checkout_url=NULL,checkout_plan=NULL,checkout_until=0
 WHERE workspace=? AND revision=? AND customer=? AND (subscription=? OR checkout_key=?)`,
    )
    .bind(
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
  await db
    .prepare('INSERT OR IGNORE INTO billing_events(event_id,workspace,kind,created) VALUES(?,?,?,?)')
    .bind(event.id, m.workspace, event.type, now)
    .run()
  return ok
}
