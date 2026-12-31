import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import Stripe from 'stripe'
import {
  abandon,
  checkBilling,
  checkout,
  configured,
  portal,
  syncBilling,
  webhook,
  type Config,
} from '../src/billing'
import { entitlement, member, type Member } from '../src/membership'
import { day, type SelfServePlan } from '../src/shared'

// Synthetic data only. Use the actual Stripe SDK for serialization and webhook verification.
const now = Date.UTC(2027, 0, 1)
const end = Date.UTC(2027, 1, 1)
const next = Date.UTC(2027, 2, 1)
const config: Config = {
  key: 'rk_test_offline',
  secret: 'whsec_offline',
  mode: 'test',
  prices: { Solo: 'price_Solo', Team: 'price_Team', Agent: 'price_Agent' },
  portal: 'bpc_offline',
}
const createCustomer = 'POST /v1/customers'
const createSession = 'POST /v1/checkout/sessions'
const getSession = 'GET /v1/checkout/sessions/cs_a'
const readSub = 'GET /v1/subscriptions/sub_a'
const createPortal = 'POST /v1/billing_portal/sessions'
const url = 'https://checkout.stripe.com/c/pay/cs_a'
const session = { id: 'cs_a', url }
const stripeError = { error: { message: 'private provider error', type: 'api_error' } }

function database(sql: DatabaseSync): D1Database {
  const unsupported = (): never => {
    throw new Error('Unexpected database operation')
  }
  return {
    exec: unsupported,
    withSession: unsupported,
    dump: unsupported,
    async batch<T>(statements: D1PreparedStatement[]) {
      sql.exec('BEGIN')
      try {
        const results = await Promise.all(statements.map((stmt) => stmt.run<T>()))
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
    prepare(query: string) {
      const statement = sql.prepare(query)
      let args: SQLInputValue[] = []
      return {
        raw: unsupported,
        all: unsupported,
        bind(...values: SQLInputValue[]) {
          args = values
          return this
        },
        async first<T>(column?: string) {
          const row = statement.get(...args)
          return ((column ? row?.[column] : row) ?? null) as T | null
        },
        async run<T>(): Promise<D1Result<T>> {
          const changes = Number(statement.run(...args).changes)
          return {
            success: true,
            results: [],
            meta: {
              changes,
              changed_db: changes > 0,
              duration: 0,
              rows_read: 0,
              rows_written: changes,
              size_after: 0,
              last_row_id: 0,
            },
          }
        },
      }
    },
  }
}

function fixture(t: TestContext) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    sql.exec(readFileSync(new URL(file, dir), 'utf8'))
  }
  sql.exec("INSERT INTO workspaces VALUES('a','A','ha',0),('b','B','hb',0)")
  sql.exec("INSERT INTO members(workspace,profile,trial_end,joined) VALUES('a','{}',0,0),('b','{}',0,0)")
  const env = { DB: database(sql), STRIPE_CONFIG: JSON.stringify(config) }
  const row = async (workspace = 'a') => {
    const m = await member(env.DB, workspace)
    assert.ok(m)
    return m
  }

  // Assert the exact outbound method, destination, key and call count even if the SDK
  // catches a fetch failure. Never delegate a request to the real network.
  const expected: string[] = []
  const replies: { data: unknown; status: number }[] = []
  const calls: { route: string; key: string | null; params: URLSearchParams; headers: Headers }[] = []
  function reply(route: string, data: unknown, status = 200) {
    expected.push(route)
    replies.push({ data, status })
  }
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const target = new URL(request.url)
    const params = request.method === 'GET' ? target.searchParams : new URLSearchParams(await request.text())
    const route =
      request.method + ' ' + (target.origin === 'https://api.stripe.com' ? target.pathname : target.href)
    calls.push({ route, params, key: request.headers.get('idempotency-key'), headers: request.headers })
    const response = replies.shift() ?? { data: stripeError, status: 400 }
    return Response.json(response.data, {
      status: response.status,
      headers: { 'Stripe-Should-Retry': 'false' },
    })
  })
  t.after(() => {
    assert.deepEqual(
      calls.map((call) => call.route),
      expected,
    )
    for (const call of calls) {
      assert.equal(call.headers.get('authorization'), 'Bearer ' + config.key)
      if (call.route.startsWith('GET /v1/subscriptions/')) {
        assert.deepEqual(call.params.getAll('expand[0]'), ['latest_invoice'])
      }
    }
  })

  async function start(plan: SelfServePlan = 'Solo', ws = 'a') {
    const m = await row(ws)
    if (!m.customer) reply(createCustomer, { id: 'cus_' + ws })
    const link = ws === 'a' ? url : 'https://checkout.stripe.com/c/pay/cs_b'
    reply(createSession, { id: 'cs_' + ws, url: link })
    assert.deepEqual(await checkout(env, m, plan, now), { url: link })
    return row(ws)
  }
  const received = () => sql.prepare('SELECT count(*) AS n FROM billing_events').get()?.n
  const deliver = (type: string, object: object, id?: string, at = now) =>
    webhook(signed(type, object, { id }), env, at)
  return { sql, env, row, reply, calls, start, received, deliver }
}

function signed(
  type: string,
  object: object,
  {
    id = 'evt_' + crypto.randomUUID(),
    live = false,
    timestamp = Math.floor(Date.now() / 1000),
    secret = config.secret,
  } = {},
) {
  const payload = JSON.stringify({ id, type, object: 'event', livemode: live, data: { object } })
  const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret, timestamp })
  return new Request('https://sharex.us/api/stripe/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
    body: payload,
  })
}

function completed(m: Member) {
  return {
    id: m.checkout_id,
    client_reference_id: m.checkout_key,
    mode: 'subscription',
    customer: m.customer,
    subscription: 'sub_' + m.workspace,
    payment_status: 'paid',
    status: 'complete',
  }
}

function subscription(m: Member, through = end) {
  const plan = m.checkout_plan ?? m.plan ?? 'Solo'
  const amount = { Solo: 3900, Team: 19900, Agent: 49900 }[plan]
  const price = {
    id: config.prices[plan],
    currency: 'usd',
    unit_amount: amount,
    recurring: { interval: 'month', interval_count: 1 },
  }
  return {
    id: 'sub_' + m.workspace,
    customer: m.customer,
    livemode: false,
    status: 'active',
    metadata: { sharex_checkout: m.checkout_key },
    cancel_at_period_end: false,
    items: { data: [{ quantity: 1, current_period_end: through / 1000, price }] },
    latest_invoice: {
      id: 'in_' + m.workspace,
      customer: m.customer,
      status: 'paid',
      amount_paid: amount,
      currency: 'usd',
    },
  }
}

const success = 'checkout.session.completed'
const invoice = {
  customer: { id: 'cus_a' },
  parent: { subscription_details: { subscription: { id: 'sub_a' } } },
}
const ack = { received: true }

test('disabled or inconsistent Stripe settings and invalid plans fail before any request', async (t) => {
  const { env, row } = fixture(t)
  const m = await row()
  assert.deepEqual(configured(env), config)
  for (const STRIPE_CONFIG of [
    undefined,
    'not-json',
    '{}',
    JSON.stringify({ ...config, mode: 'live' }),
    JSON.stringify({ ...config, key: 'sk_test_placeholder' }),
    JSON.stringify({ ...config, portal: '' }),
    JSON.stringify({ ...config, prices: { Solo: config.prices.Solo, Agent: config.prices.Agent } }),
    JSON.stringify({ ...config, prices: { ...config.prices, Platform: 'price_Enterprise' } }),
    JSON.stringify({ ...config, prices: { ...config.prices, Agent: config.prices.Team } }),
  ]) {
    const disabled = { ...env, STRIPE_CONFIG }
    assert.equal(configured(disabled), null)
    await assert.rejects(checkout(disabled, m, 'Solo', now), { status: 503 })
  }
  for (const plan of ['Enterprise', 'Agent', 'Platform']) {
    for (const interval of ['month', 'year']) {
      await assert.rejects(checkout(env, m, plan, now, interval), { status: 400 })
    }
  }
  await assert.rejects(checkout(env, null, 'Solo', now), { status: 409 })
  await assert.rejects(portal(env, m), { status: 409 })
  assert.deepEqual(await row(), m)
})

test('readiness only verifies the two self-service prices even when a legacy mapping is present', async (t) => {
  const { env, reply } = fixture(t)
  const current = { Solo: config.prices.Solo, Team: config.prices.Team }
  for (const prices of [current, config.prices]) {
    const settings = { ...env, STRIPE_CONFIG: JSON.stringify({ ...config, prices }) }
    assert.deepEqual(configured(settings)?.prices, prices)
    for (const [plan, id] of Object.entries(current)) {
      reply('GET /v1/prices/' + id, {
        active: true,
        livemode: false,
        currency: 'usd',
        unit_amount: plan === 'Solo' ? 3900 : 19900,
        recurring: { interval: 'month', interval_count: 1 },
      })
    }
    reply('GET /v1/billing_portal/configurations/' + config.portal, {
      active: true,
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: { enabled: true, mode: 'at_period_end' },
      },
    })
    assert.deepEqual(await checkBilling(settings), {
      configured: true,
      mode: 'test',
      prices: true,
      portal: true,
    })
  }
})

test('concurrent checkout opens one subscription session and subsequent calls reuse its URL', async (t) => {
  const { env, row, reply, calls } = fixture(t)
  const initial = await row()
  reply(createCustomer, { id: 'cus_a' })
  reply(createSession, session)
  const outcomes = await Promise.allSettled([
    checkout(env, initial, 'Team', now),
    checkout(env, initial, 'Team', now),
  ])
  assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1)
  const failed = outcomes.find((o) => o.status === 'rejected')
  assert.equal(failed?.reason.status, 409)
  const m = await row()
  assert.ok(m.checkout_key)
  assert.equal(m.checkout_id, session.id)
  assert.equal(m.checkout_url, url)
  assert.equal(m.checkout_plan, 'Team')
  assert.equal(entitlement(m, now, 'test').access, false)
  assert.equal(calls[0].key, 'sharex-customer-a')
  const { key, params } = calls[1]
  assert.equal(key, 'sharex-checkout-' + m.checkout_key)
  assert.equal(params.get('mode'), 'subscription')
  assert.equal(params.get('customer'), 'cus_a')
  assert.equal(params.get('line_items[0][price]'), 'price_Team')
  assert.equal(params.get('line_items[0][quantity]'), '1')
  assert.equal(params.get('client_reference_id'), m.checkout_key)
  assert.equal(params.get('subscription_data[metadata][sharex_checkout]'), m.checkout_key)
  assert.match(params.get('integration_identifier')!, /^sharex_gtm_[a-z]{8}$/)
  assert.equal(params.get('success_url'), 'https://sharex.us/?billing=success')
  assert.equal(params.get('cancel_url'), 'https://sharex.us/?billing=cancel')
  assert.equal(Number(params.get('expires_at')), Math.floor(m.checkout_until / 1000))
  assert.deepEqual(await checkout(env, m, 'Team', now + 1), { url })
  await assert.rejects(checkout(env, m, 'Solo', now + 1), { status: 409 })
  await assert.rejects(portal(env, m), { status: 409 })
})

test('retry after a provider failure keeps the customer, idempotency key and entire checkout body', async (t) => {
  const { env, row, reply, calls } = fixture(t)
  reply(createCustomer, { id: 'cus_a' })
  reply(createSession, stripeError, 503)
  await assert.rejects(checkout(env, await row(), 'Solo', now), { status: 502 })
  const pending = await row()
  assert.equal(pending.checkout_id, null)
  assert.equal(pending.customer, 'cus_a')
  reply(createSession, session)
  assert.deepEqual(await checkout(env, pending, 'Solo', now + 60_000), { url })
  assert.equal(calls[1].key, calls[2].key)
  assert.deepEqual([...calls[1].params], [...calls[2].params])
})

test('webhook requires a fresh Stripe signature on the exact bytes in the configured mode', async (t) => {
  const { env, row, start, received } = fixture(t)
  const m = await start()
  const data = completed(m)
  const valid = signed(success, data)
  const altered = new Request(valid.url, {
    method: 'POST',
    headers: valid.headers,
    body: (await valid.text()) + ' ',
  })
  const missing = signed(success, data)
  missing.headers.delete('stripe-signature')
  for (const req of [
    missing,
    altered,
    signed(success, data, { secret: 'whsec_other' }),
    signed(success, data, { timestamp: Math.floor(Date.now() / 1000) - 600 }),
    signed(success, data, { live: true }),
  ]) {
    await assert.rejects(webhook(req, env, now), { status: 400 })
  }
  const oversized = signed(success, data)
  oversized.headers.set('content-length', String(1024 * 1024))
  await assert.rejects(webhook(oversized, env, now), { status: 413 })
  assert.equal(received(), 0)
  assert.deepEqual(await row(), m)
})

test('unrelated events, mismatched checkout identifiers and cross-customer data grant no access', async (t) => {
  const { row, start, reply, deliver, received } = fixture(t)
  const a = await start(),
    b = await start('Team', 'b')
  assert.deepEqual(await deliver('customer.created', completed(a)), ack)
  for (const patch of [
    { customer: 'cus_missing' },
    { customer: b.customer },
    { id: b.checkout_id },
    { client_reference_id: b.checkout_key },
    { mode: 'payment' },
    { subscription: null },
  ]) {
    assert.deepEqual(await deliver(success, { ...completed(a), ...patch }), ack)
  }
  const sub = subscription(a)
  for (const patch of [
    { customer: b.customer },
    { livemode: true },
    { id: 'sub_b' },
    { metadata: { sharex_checkout: b.checkout_key } },
    { latest_invoice: { ...sub.latest_invoice, customer: b.customer } },
  ]) {
    reply(readSub, { ...sub, ...patch })
    assert.deepEqual(await deliver(success, completed(a)), ack)
  }
  assert.deepEqual(await row(), a)
  assert.deepEqual(await row('b'), b)
  assert.equal(received(), 0)
})

test('a signed completion cannot stand in for a settled invoice on the selected monthly USD price', async (t) => {
  const { row, start, reply, deliver, received } = fixture(t)
  const m = await start()
  const sub = subscription(m)
  const item = sub.items.data[0]
  const badPrices = [
    { id: 'price_wrong' },
    { currency: 'eur' },
    { unit_amount: 1 },
    { recurring: { interval: 'year', interval_count: 1 } },
    { recurring: { interval: 'month', interval_count: 2 } },
  ]
  for (const patch of [
    { status: 'incomplete' },
    { latest_invoice: null },
    { latest_invoice: 'in_unexpanded' },
    { latest_invoice: { ...sub.latest_invoice, status: 'open' } },
    { latest_invoice: { ...sub.latest_invoice, amount_paid: 0 } },
    { latest_invoice: { ...sub.latest_invoice, currency: 'eur' } },
    { items: { data: [item, item] } },
    { items: { data: [{ ...item, quantity: 2 }] } },
    { items: subscription({ ...m, checkout_plan: 'Team' }).items },
    ...badPrices.map((p) => ({ items: { data: [{ ...item, price: { ...item.price, ...p } }] } })),
  ]) {
    reply(readSub, { ...sub, ...patch })
    assert.deepEqual(await deliver(success, completed(m)), ack)
    assert.deepEqual(await row(), m)
  }
  assert.equal(received(), 0)
})

test('legacy Agent checkout settles after retry, supports renewal and portal, and cannot be purchased again', async (t) => {
  const { env, row, reply, deliver, received, sql } = fixture(t)
  // A Stripe session created before the retirement of new Agent sales.
  sql
    .prepare(
      "UPDATE members SET customer='cus_a',checkout_plan='Agent',checkout_id='cs_a',checkout_key='historical',checkout_url=?,checkout_until=? WHERE workspace='a'",
    )
    .run(url, now + 60000)
  const m = await row()
  await assert.rejects(checkout(env, m, 'Agent', now), { status: 400 })
  await assert.rejects(checkout(env, m, 'Solo', now), { status: 409 })
  assert.deepEqual(await row(), m)
  const id = 'evt_initial'
  reply(readSub, stripeError, 503)
  await assert.rejects(deliver(success, completed(m), id))
  assert.equal(received(), 0)
  assert.deepEqual(await row(), m)
  sql.exec('CREATE TRIGGER race BEFORE UPDATE OF subscription ON members BEGIN SELECT RAISE(IGNORE); END')
  reply(readSub, subscription(m))
  await assert.rejects(deliver(success, completed(m), id), { status: 503 })
  sql.exec('DROP TRIGGER race')
  assert.equal(received(), 0)
  reply(readSub, subscription(m))
  assert.deepEqual(await deliver(success, completed(m), id), ack)
  const paid = await row()
  assert.equal(paid.plan, 'Agent')
  assert.equal(paid.status, 'active')
  assert.equal(paid.paid_until, end)
  assert.equal(paid.subscription, 'sub_a')
  assert.equal(paid.checkout_key, null)
  assert.equal(paid.checkout_url, null)
  assert.equal(paid.checkout_until, 0)
  assert.equal(entitlement(paid, now, 'test').access, true)
  assert.equal(received(), 1)
  assert.deepEqual(await deliver(success, completed(m), id), ack)
  assert.deepEqual(await row(), paid)
  assert.equal(received(), 1)
  await assert.rejects(checkout(env, paid, 'Agent', now), { status: 400 })
  await assert.rejects(checkout(env, paid, 'Team', now), { status: 409 })
  const portalUrl = 'https://billing.stripe.com/p/session/legacy'
  reply(createPortal, { url: portalUrl })
  assert.deepEqual(await portal(env, paid), { url: portalUrl })
  reply(readSub, subscription(m, next))
  await syncBilling(env, paid)
  assert.equal((await row()).paid_until, next)
  reply(readSub, { ...subscription(m, next), status: 'canceled' })
  await deliver('customer.subscription.deleted', subscription(m, next))
  const canceled = await row()
  assert.equal(canceled.status, 'canceled')
  assert.equal(canceled.paid_until, 0)
  await assert.rejects(checkout(env, canceled, 'Agent', next), { status: 400 })
  reply(createSession, { id: 'cs_return', url })
  await checkout(env, canceled, 'Solo', next)
  assert.equal((await row()).checkout_plan, 'Solo')
})

test('invoice-first delivery, renewal, failed collection, recovery and final cancellation track live state', async (t) => {
  const { row, start, reply, deliver, env } = fixture(t)
  const m = await start()
  const first = subscription(m)
  reply(readSub, first)
  assert.deepEqual(await deliver('invoice.paid', invoice), ack)
  const active = await row()
  assert.equal(active.paid_until, end)
  assert.deepEqual(await deliver(success, completed(m)), ack)
  assert.deepEqual(await row(), active)
  const renewed = subscription(m, next)
  reply(readSub, { ...renewed, cancel_at_period_end: true })
  await deliver('invoice.paid', { customer: m.customer, subscription: first.id }, 'evt_renew', end)
  const updated = await row()
  assert.equal(updated.paid_until, next)
  assert.equal(entitlement(updated, end, 'test').cancelAtEnd, true)
  const failed = {
    ...subscription(m, next + 31 * day),
    status: 'past_due',
    latest_invoice: { ...renewed.latest_invoice, status: 'open', amount_paid: 0 },
  }
  reply(readSub, failed)
  await deliver('invoice.payment_failed', invoice, 'evt_failed', next - 1000)
  const overdue = await row()
  assert.equal(overdue.status, 'past_due')
  assert.equal(overdue.paid_until, next)
  assert.equal(entitlement(overdue, next - 1, 'test').access, true)
  assert.equal(entitlement(overdue, next, 'test').access, false)
  await assert.rejects(checkout(env, overdue, 'Solo', next), { status: 409 })
  // A late failure event must use the fresh paid invoice, not the event's stale status.
  const recovered = subscription(m, next + 31 * day)
  reply(readSub, recovered)
  await deliver('invoice.payment_action_required', invoice, 'evt_late', next)
  assert.equal((await row()).status, 'active')
  assert.equal((await row()).paid_until, next + 31 * day)
  reply(readSub, { ...recovered, status: 'canceled' })
  await deliver('customer.subscription.deleted', first, 'evt_delete', next)
  const canceled = await row()
  assert.equal(canceled.status, 'canceled')
  assert.equal(canceled.paid_until, 0)
  assert.equal(entitlement(canceled, next, 'test').access, false)
  reply(readSub, recovered)
  await deliver('customer.subscription.updated', first, 'evt_stale', next)
  assert.deepEqual(await row(), canceled)
  reply(createSession, { id: 'cs_rejoin', url })
  await checkout(env, canceled, 'Team', next + 1)
  assert.equal((await row()).checkout_plan, 'Team')
})

test('an unpaid checkout stays locked until asynchronous payment succeeds', async (t) => {
  const { env, row, start, reply, deliver } = fixture(t)
  const m = await start()
  await deliver(success, { ...completed(m), payment_status: 'unpaid' })
  const waiting = await row()
  assert.equal(waiting.checkout_url, null)
  assert.ok(waiting.checkout_until > now)
  assert.equal(entitlement(waiting, now, 'test').access, false)
  await assert.rejects(checkout(env, waiting, 'Solo', now + 1000), { status: 409 })
  reply(readSub, subscription(m))
  await deliver('checkout.session.async_payment_succeeded', completed(m))
  assert.equal((await row()).status, 'active')
})

test('unsuccessful or expired checkout releases only its own lock', async (t) => {
  const { env, row, start, reply, deliver } = fixture(t)
  const m = await start()
  await deliver(success, { ...completed(m), payment_status: 'unpaid' })
  await deliver('checkout.session.async_payment_failed', completed(m))
  assert.equal((await row()).checkout_key, null)
  reply(createSession, { id: 'cs_again', url })
  await checkout(env, await row(), 'Team', now + 1000)
  const retry = await row()
  assert.notEqual(retry.checkout_key, m.checkout_key)
  await deliver('checkout.session.expired', completed(m))
  assert.deepEqual(await row(), retry)
  await deliver('checkout.session.expired', completed(retry))
  assert.equal((await row()).checkout_key, null)
  assert.equal((await row()).subscription, null)
})

test('manual close verifies workspace ownership and never expires an already completed session', async (t) => {
  const { env, row, start, reply } = fixture(t)
  const m = await start()
  const open = { ...completed(m), status: 'open' }
  for (const p of [{ customer: 'cus_b' }, { client_reference_id: 'different' }]) {
    reply(getSession, { ...open, ...p })
    await assert.rejects(abandon(env, m), { status: 403 })
  }
  reply(getSession, completed(m))
  await assert.rejects(abandon(env, m), { status: 409 })
  assert.deepEqual(await row(), m)
  reply(getSession, open)
  reply('POST /v1/checkout/sessions/cs_a/expire', { ...open, status: 'expired' })
  assert.deepEqual(await abandon(env, m), { ok: true })
  const closed = await row()
  assert.equal(closed.customer, m.customer)
  assert.equal(closed.checkout_url, null)
  assert.equal(closed.checkout_until, 0)
  await assert.rejects(abandon(env, closed), { status: 409 })
})

test('only an owned subscription opens a configured portal and redirects stay on the expected Stripe hosts', async (t) => {
  const { env, row, reply, start, deliver, calls } = fixture(t)
  reply(createCustomer, { id: 'cus_b' })
  reply(createSession, { ...session, url: 'https://checkout.stripe.com.example/cs' })
  await assert.rejects(checkout(env, await row('b'), 'Team', now), { status: 502 })
  assert.equal((await row('b')).checkout_url, null)
  const m = await start()
  reply(readSub, subscription(m))
  await deliver('customer.subscription.created', subscription(m))
  const paid = await row()
  const link = 'https://billing.stripe.com/p/session/offline'
  reply(createPortal, { url: link })
  assert.deepEqual(await portal(env, paid), { url: link })
  assert.deepEqual(Object.fromEntries(calls.at(-1)!.params), {
    customer: m.customer,
    configuration: config.portal,
    return_url: 'https://sharex.us/?billing=return',
  })
  reply(createPortal, { url: 'https://billing.stripe.com.example/portal' })
  await assert.rejects(portal(env, paid), { status: 502 })
  await assert.rejects(portal(env, await row('b')), { status: 409 })
})

test('annual prepay checkout and webhook enforce 10x annual USD pricing and fail closed when unconfigured', async (t) => {
  const { env, row, reply, calls } = fixture(t)
  const initial = await row('a')
  // Without annualPrices configured, annual checkout fails closed with 503 before calling Stripe.
  await assert.rejects(checkout(env, initial, 'Team', now, 'year'), { status: 503 })
  await assert.rejects(checkout(env, initial, 'Team', now, 'weekly'), { status: 400 })
  // Overlapping or malformed annualPrices invalidate STRIPE_CONFIG.
  assert.equal(
    configured({
      ...env,
      STRIPE_CONFIG: JSON.stringify({
        ...config,
        annualPrices: { Solo: 'price_Solo', Team: 'price_TeamY', Agent: 'price_AgentY' },
      }),
    }),
    null,
  )
  const annualConfig: Config = {
    ...config,
    annualPrices: { Solo: 'price_SoloYear', Team: 'price_TeamYear', Agent: 'price_AgentYear' },
  }
  const annualEnv = { ...env, STRIPE_CONFIG: JSON.stringify(annualConfig) }
  assert.ok(configured(annualEnv)?.annualPrices)
  reply(createCustomer, { id: 'cus_a' })
  reply(createSession, session)
  assert.deepEqual(await checkout(annualEnv, initial, 'Team', now, 'year'), { url })
  assert.equal(calls.at(-1)!.params.get('line_items[0][price]'), 'price_TeamYear')
  assert.equal(calls.at(-1)!.params.get('subscription_data[metadata][sharex_interval]'), 'year')
  const pending = await row('a')
  const yearThrough = Date.UTC(2028, 0, 1)
  const annualSub = {
    id: 'sub_a',
    customer: 'cus_a',
    livemode: false,
    status: 'active',
    metadata: { sharex_checkout: pending.checkout_key, sharex_interval: 'year' },
    cancel_at_period_end: false,
    items: {
      data: [
        {
          quantity: 1,
          current_period_end: yearThrough / 1000,
          price: {
            id: 'price_TeamYear',
            currency: 'usd',
            unit_amount: 199000,
            recurring: { interval: 'year', interval_count: 1 },
          },
        },
      ],
    },
    latest_invoice: {
      id: 'in_a_year',
      customer: 'cus_a',
      status: 'paid',
      amount_paid: 199000,
      currency: 'usd',
    },
  }
  // Reject monthly interval on annual price or wrong annual unit_amount.
  reply(readSub, {
    ...annualSub,
    items: {
      data: [
        {
          ...annualSub.items.data[0],
          price: { ...annualSub.items.data[0].price, unit_amount: 19900 },
        },
      ],
    },
  })
  await webhook(signed(success, completed(pending)), annualEnv, now)
  assert.equal((await row('a')).status, 'none')
  // Settle valid annual invoice.
  reply(readSub, annualSub)
  await webhook(signed(success, completed(pending)), annualEnv, now)
  const activated = await row('a')
  assert.equal(activated.plan, 'Team')
  assert.equal(activated.status, 'active')
  assert.equal(activated.paid_until, yearThrough)
})

test('a completed session cannot be replaced while its first webhook is delayed', async (t) => {
  const { env, row, start, reply } = fixture(t)
  const m = await start()
  reply(getSession, completed(m))
  await assert.rejects(checkout(env, m, 'Solo', m.checkout_until + 1), { status: 409 })
  assert.equal((await row()).checkout_key, m.checkout_key)
  reply(getSession, { ...completed(m), status: 'expired' })
  reply(createSession, { id: 'cs_restarted', url })
  await checkout(env, m, 'Solo', m.checkout_until + 2)
  assert.equal((await row()).checkout_id, 'cs_restarted')
})
test('same plan with another billing interval never reuses an old checkout URL', async (t) => {
  const { env, start } = fixture(t)
  const m = await start()
  const allIntervals = {
    ...env,
    STRIPE_CONFIG: JSON.stringify({
      ...config,
      annualPrices: { Solo: 'price_SoloYear', Team: 'price_TeamYear', Agent: 'price_AgentYear' },
    }),
  }
  await assert.rejects(checkout(allIntervals, m, 'Solo', now + 1, 'year'), { status: 409 })
})
test('live secret bindings require both restricted key and signature, with monthly prices only', async (t) => {
  const { env } = fixture(t)
  const secret = 'whsec_' + crypto.randomUUID().replaceAll('-', '')
  const key = 'rk_live_' + crypto.randomUUID().replaceAll('-', '')
  const signing = { ...env, STRIPE_WEBHOOK_SECRET: secret }
  assert.equal(configured(signing), null)
  assert.equal(configured({ ...signing, STRIPE_API_KEY: key.replace('rk_live', 'rk_test') }), null)
  const c = configured({ ...signing, STRIPE_API_KEY: key })
  assert.equal(c?.mode, 'live')
  assert.equal(c?.annualPrices, undefined)
  assert.equal(new Set(Object.values(c!.prices)).size, 3)
  assert.deepEqual(
    await webhook(signed('invoice.paid', { customer: 'unrelated' }, { live: true, secret }), signing, now),
    { received: true },
  )
  await assert.rejects(
    webhook(signed('invoice.paid', { customer: 'unrelated' }, { live: true }), signing, now),
    { status: 400 },
  )
})

test('server-side reconciliation recovers a paid checkout and portal changes before a delayed webhook', async (t) => {
  const { env, row, reply, start, received, deliver } = fixture(t)
  await syncBilling(env, await row())
  const m = await start('Team')
  const s = { ...completed(m), livemode: false }
  reply(getSession, s)
  reply(readSub, subscription(m))
  await syncBilling(env, m)
  const active = await row()
  assert.equal(active.status, 'active')
  assert.equal(active.plan, 'Team')
  assert.equal(active.paid_until, end)
  assert.equal(active.checkout_id, null)
  assert.equal(received(), 0)
  await deliver(success, s)
  assert.equal((await row()).revision, active.revision)
  reply(readSub, { ...subscription(m), cancel_at_period_end: true })
  await syncBilling(env, active)
  assert.equal((await row()).cancel_end, 1)
  reply(readSub, { ...subscription(m), status: 'canceled' })
  await syncBilling(env, await row())
  assert.equal((await row()).paid_until, 0)
  assert.equal((await row()).status, 'canceled')
  assert.equal(received(), 0)
})

test('sync rejects mismatched checkout bindings and cannot grant for open, unpaid or wrong-priced checkouts', async (t) => {
  const { env, row, reply, start, received } = fixture(t)
  const m = await start()
  const s = { ...completed(m), livemode: false }
  for (const diff of [
    { customer: 'cus_b' },
    { id: 'cs_b' },
    { client_reference_id: 'wrong' },
    { livemode: true },
    { mode: 'payment' },
  ]) {
    reply(getSession, { ...s, ...diff })
    await assert.rejects(syncBilling(env, m), /无法核对/)
  }
  for (const diff of [{ payment_status: 'unpaid' }, { status: 'open' }, { status: 'expired' }]) {
    reply(getSession, { ...s, ...diff })
    await syncBilling(env, m)
  }
  for (const diff of [
    { latest_invoice: null },
    { customer: 'cus_b' },
    { livemode: true },
    { metadata: {} },
    { items: subscription({ ...m, checkout_plan: 'Team' }).items },
  ]) {
    reply(getSession, s)
    reply(readSub, { ...subscription(m), ...diff })
    await syncBilling(env, m)
  }
  assert.deepEqual(await row(), m)
  assert.equal(received(), 0)
})

test('definitive rejection releases first checkout lock while ambiguous retries retain their identity', async (t) => {
  const { env, row, reply } = fixture(t)
  reply(createCustomer, { id: 'cus_a' })
  reply(createSession, { error: { type: 'invalid_request_error', message: 'rejected' } }, 400)
  await assert.rejects(checkout(env, await row(), 'Solo', now), /未能打开/)
  assert.equal((await row()).checkout_key, null)
  reply(createSession, stripeError, 403)
  await assert.rejects(checkout(env, await row(), 'Team', now), /未能打开/)
  assert.equal((await row()).checkout_until, 0)
  reply(createSession, stripeError, 503)
  await assert.rejects(checkout(env, await row(), 'Solo', now), /未能打开/)
  const m = await row()
  assert.ok(m.checkout_key)
  reply(createSession, stripeError, 403)
  await assert.rejects(checkout(env, m, 'Solo', now + 60000), /未能打开/)
  assert.equal((await row()).checkout_key, m.checkout_key)
})

test('first verified invoice stays associated with activation, never replaced by renewal or exposed in billing state', async (t) => {
  const { sql, env, reply, start, row, deliver } = fixture(t)
  const m = await start()
  const evidence = () =>
    sql
      .prepare(
        'SELECT first_paid_invoice,first_paid_cents,first_paid_live,first_paid_at,first_paid_plan FROM members WHERE workspace=?',
      )
      .get(m.workspace)
  assert.equal(evidence()?.first_paid_at, null)
  reply(readSub, subscription(m))
  await deliver(success, completed(m))
  const first = evidence()
  assert.equal(first?.first_paid_invoice, 'in_a')
  assert.equal(first?.first_paid_live, 0)
  assert.equal(first?.first_paid_cents, 3900)
  assert.equal(first?.first_paid_plan, 'Solo')
  assert.ok(first?.first_paid_at)
  const renewal = subscription(m, next)
  renewal.latest_invoice.id = 'in_renewal'
  reply(readSub, renewal)
  await syncBilling(env, await row())
  assert.deepEqual(evidence(), first)
  assert.ok(!JSON.stringify(entitlement(await row(), now, 'test')).includes('in_a'))
})
