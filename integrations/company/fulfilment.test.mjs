// node --test integrations/company/fulfilment.test.mjs
// SHAREX_TEST_D1=1 node --test integrations/company/fulfilment.test.mjs
// This is a synthetic integration test only. No live payment or social publishing.
// It runs the project Worker directly and replaces every Stripe HTTP request.
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import Stripe from 'stripe'
import { tsImport } from 'tsx/esm/api'
import { onFixturePayment } from './delivery.mjs'
import { runLifecycle } from './commerce.mjs'
import { fixtureDB } from './fulfilment-fixture.mjs'

const useD1 = process.env.SHAREX_TEST_D1 === '1'
const origin = 'https://sharex.invalid'
const day = 86400000
const { default: worker } = await tsImport('../../src/index.ts', import.meta.url)
test(
  (useD1 ? 'Local D1' : 'In-memory SQLite') +
    ' · Team checkout → signed test receipt → access → private GTM handoff → readback',
  async (t) => {
    const db = await fixtureDB(t, useD1)
    const config = {
      mode: 'test',
      key: 'rk_test_offline',
      secret: 'whsec_' + randomBytes(24).toString('hex'),
      prices: { Solo: 'price_OfflineSolo', Team: 'price_OfflineTeam', Agent: 'price_OfflineAgent' },
      portal: 'bpc_Offline',
    }
    const env = {
      DB: db,
      VAULT_KEY: randomBytes(32).toString('base64'),
      STRIPE_CONFIG: JSON.stringify(config),
    }
    let now = Date.UTC(2027, 0, 24, 12)
    let until = Date.UTC(2027, 1, 24, 12)
    t.mock.method(Date, 'now', () => now)
    const customer = 'cus_Test',
      subscription = 'sub_Test',
      session = 'cs_test_fixture'
    const price = {
      id: config.prices.Team,
      currency: 'usd',
      unit_amount: 19900,
      recurring: { interval: 'month', interval_count: 1 },
    }
    const invoice = { id: 'in_test', customer, status: 'paid', amount_paid: 19900, currency: 'usd' }
    let reference
    const requests = []
    t.mock.method(globalThis, 'fetch', async (input, init) => {
      const req = new Request(input, init)
      const url = new URL(req.url)
      const route = req.method + ' ' + url.pathname
      requests.push(route)
      assert.equal(url.origin, 'https://api.stripe.com')
      if (route === 'POST /v1/customers') return Response.json({ id: customer })
      if (route === 'POST /v1/checkout/sessions') {
        const form = new URLSearchParams(await req.text())
        reference = form.get('client_reference_id')
        assert.ok(reference)
        assert.equal(form.get('mode'), 'subscription')
        assert.equal(form.get('customer'), customer)
        assert.equal(form.get('line_items[0][price]'), price.id)
        assert.equal(form.get('line_items[0][quantity]'), '1')
        assert.equal(form.get('subscription_data[metadata][sharex_checkout]'), reference)
        return Response.json({ id: session, url: 'https://checkout.stripe.com/c/pay/' + session })
      }
      assert.equal(route, 'GET /v1/subscriptions/' + subscription)
      assert.equal(url.searchParams.get('expand[0]'), 'latest_invoice')
      return Response.json({
        id: subscription,
        customer,
        livemode: false,
        status: 'active',
        metadata: { sharex_checkout: reference },
        cancel_at_period_end: false,
        items: { data: [{ price, quantity: 1, current_period_end: until / 1000 }] },
        latest_invoice: invoice,
      })
    })
    const evidence = []
    function record(type, data = {}) {
      evidence.push({ mode: 'simulation', workspace: 'fixture-A', id: evidence.length + 1, type, ...data })
      const result = runLifecycle(evidence)
      assert.equal(result.blocked, 0)
      return result
    }
    let cookie = '',
      workspace = 'guest'
    async function call(route, data, status = 200) {
      const post = data !== undefined
      const response = await worker.fetch(
        new Request(origin + '/api/' + route, {
          method: post ? 'POST' : 'GET',
          headers: {
            Cookie: cookie,
            ...(post
              ? {
                  Origin: origin,
                  'Content-Type': 'application/json',
                  'X-ShareX-Workspace': workspace,
                }
              : {}),
          },
          body: JSON.stringify(data),
        }),
        env,
      )
      assert.equal(response.status, status, route)
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
      return response.json()
    }
    let writeAttempts = 0,
      interruptAfterWrite = false,
      dropReadback = false
    async function client(route, data) {
      if (route === 'state' && dropReadback) {
        dropReadback = false
        throw Error('Synthetic read unavailable')
      }
      if (route === 'posts') {
        writeAttempts++
        assert.equal(data.approved, false)
        assert.ok(data.items.every((p) => p.connection === null))
        dropReadback = interruptAfterWrite
        interruptAfterWrite = false
      } else assert.equal(route, 'state')
      return call(route, data)
    }
    const trigger = (override = {}) =>
      onFixturePayment({
        scope: 'synthetic',
        mode: 'test',
        workspace,
        db,
        call: client,
        eventId: 'evt_fixture',
        periodEnd: until,
        ...override,
      })
    async function receipt(valid, renewal = false) {
      const eventId = renewal ? 'evt_renew' : 'evt_fixture'

      const payload = JSON.stringify({
        id: eventId,
        type: renewal ? 'invoice.paid' : 'checkout.session.completed',
        object: 'event',
        livemode: false,
        data: {
          object: renewal
            ? { ...invoice, parent: { subscription_details: { subscription } } }
            : {
                id: session,
                mode: 'subscription',
                status: 'complete',
                payment_status: 'paid',
                customer,
                subscription,
                client_reference_id: reference,
              },
        },
      })
      const signature = Stripe.webhooks.generateTestHeaderString({
        payload,
        secret: valid ? config.secret : 'whsec_invalid',
        timestamp: Math.floor(now / 1000),
      })
      const response = await worker.fetch(
        new Request(origin + '/api/stripe/webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'stripe-signature': signature },
          body: payload,
        }),
        env,
      )
      assert.equal(response.status, valid ? 200 : 400)
      if (!valid) return
      assert.deepEqual(await response.json(), { received: true })
      // Worker acceptance alone is insufficient. The adapter checks the
      // reconciled event, current period, authenticated workspace and test mode.
      return trigger({ eventId })
    }
    const profile = {
      plan: 'Team',
      name: 'Fixture studio',
      consent: true,
      prompt: 'Our AI studio produces bilingual product videos from a short screen recording.',
      audience: 'Software founders',
      goal: 'Book a product demo',
    }
    const signedUp = await call('signup', profile)
    workspace = signedUp.workspaceId
    const trial = await call('state')
    assert.equal(trial.billing.status, 'trial')
    assert.equal(trial.billing.trialEnd, now + 7 * day)
    record('signup', { consent: profile.consent })
    const quote = record('quote', { plan: profile.plan }).quote
    assert.equal(quote.cents, price.unit_amount)
    const order = { plan: quote.plan, interval: quote.interval }
    const checkout = await call('billing/checkout', order)
    assert.deepEqual(await call('billing/checkout', order), checkout)
    record('checkout', { confirmed: true })
    assert.equal((await call('state?billing=success')).billing.paidUntil, 0)
    assert.equal(record('return').stage, 'pending')
    await receipt(false)
    assert.equal((await call('state')).billing.paidUntil, 0)
    assert.equal((await trigger()).reason, 'no_verified_payment')
    assert.equal(writeAttempts, 0)
    interruptAfterWrite = true
    const interrupted = await receipt(true)
    assert.equal(interrupted.status, 'unconfirmed')
    assert.equal(interrupted.reason, 'readback_unavailable')
    assert.equal(writeAttempts, 1)
    assert.equal((await call('state')).posts.length, 2)
    await call('logout', {})
    assert.equal((await call('state')).posts.length, 0)
    assert.equal((await receipt(true)).reason, 'session_or_entitlement_changed')
    assert.equal(writeAttempts, 1)
    const ledger = await db
      .prepare(
        `SELECT first_paid_live,first_paid_plan,first_paid_cents,paid_until,status,
    (SELECT count(*) FROM billing_events) AS handled FROM members WHERE workspace=?`,
      )
      .bind(workspace)
      .first()
    assert.equal(ledger.first_paid_live, 0)
    assert.equal(ledger.handled, 1)
    assert.equal(ledger.paid_until, until)
    record('payment', {
      invoice: 1,
      plan: ledger.first_paid_plan,
      currency: price.currency,
      interval: price.recurring.interval,
      quantity: 1,
      cents: ledger.first_paid_cents,
      matched: ledger.first_paid_cents === invoice.amount_paid,
      settled: invoice.status === 'paid',
      active: ledger.status === 'active',
      independent: true,
    })
    // Move beyond trial and reauthenticate. A trial cannot explain this access.
    now += 8 * day
    await call('login', { token: signedUp.token })
    const active = await call('state')
    assert.equal(active.billing.mode, 'test')
    assert.equal(active.billing.paidUntil, until)
    assert.equal(active.posts.length, 2)
    assert.ok(
      active.posts.every(
        (p) => p.status === 'draft' && p.connection === null && !p.attempts && !p.sales && !p.revenue_cents,
      ),
    )
    const decision = record('access', {
      invoice: 1,
      plan: active.billing.plan,
      active: active.billing.access && active.billing.status === 'active',
    })
    assert.equal(decision.decisions.at(-1), 'prepare_private_delivery')
    const recovered = await receipt(true)
    assert.equal(recovered.status, 'verified')
    assert.equal(recovered.reason, 'readback_only')
    assert.equal((await trigger({ eventId: 'evt_other' })).status, 'refused')
    assert.equal((await trigger({ workspace: 'unrelated' })).status, 'refused')
    assert.equal((await trigger({ periodEnd: until + day })).status, 'refused')
    assert.equal(
      (await trigger({ call: async () => ({ ...active, billing: { ...active.billing, access: false } }) }))
        .status,
      'refused',
    )
    for (const duplicate of await Promise.all([trigger(), trigger()])) {
      assert.equal(duplicate.reason, 'readback_only')
    }
    assert.equal(writeAttempts, 1)
    assert.equal((await call('state')).posts.length, 2)
    record('deliver', { invoice: 1, scope: 'private' })
    const verified = recovered.verifiedDrafts === 2
    const result = record('readback', { invoice: 1, scope: 'private', verified })
    assert.equal(result.delivery, 'verified')
    assert.equal(result.verifiedCashCents, null)
    assert.equal(result.simulatedNetCents, 19900)
    now = until + 1000
    assert.equal((await trigger()).reason, 'invalid_or_expired_period')
    await call('login', { token: signedUp.token })
    assert.equal((await call('state')).billing.access, false)
    until = Date.UTC(2027, 2, 24, 12)
    invoice.id = 'in_renew'
    const nextPeriod = await receipt(true, true)
    assert.equal(nextPeriod.reason, 'created_and_checked')
    assert.equal((await trigger()).reason, 'no_verified_payment', 'old signal cannot claim renewed term')
    assert.equal((await receipt(true, true)).reason, 'readback_only')
    assert.equal(writeAttempts, 2)
    const rows = (await call('state')).posts
    assert.equal(rows.length, 4)
    assert.equal(new Set(rows.map((p) => p.id)).size, 4)
    assert.ok(rows.every((p) => p.status === 'draft' && p.connection === null && !p.attempts))
    const checked = await db
      .prepare('SELECT count(*) AS n FROM fixture_private_deliveries WHERE checked=1')
      .first()
    assert.equal(checked.n, 4)
    // A removed deliverable is never silently recreated from its receipt.
    await call('action', { id: rows[0].id, action: 'remove' })
    assert.equal((await trigger({ eventId: 'evt_renew' })).status, 'unconfirmed')
    assert.equal(writeAttempts, 2)
    assert.deepEqual(requests, [
      'POST /v1/customers',
      'POST /v1/checkout/sessions',
      'GET /v1/subscriptions/' + subscription,
      'GET /v1/subscriptions/' + subscription,
    ])
  },
)

test('delivery refuses untrusted stores, live mode or missing scope before any Worker call', async () => {
  let calls = 0
  const db = {
    prepare() {
      calls++
    },
  }
  const call = () => {
    calls++
  }
  for (const signal of [
    null,
    {},
    { mode: 'live', scope: 'synthetic', db, call },
    { mode: 'test', db, call },
    { mode: 'test', scope: 'synthetic', db, call },
  ]) {
    assert.equal((await onFixturePayment(signal)).reason, 'local_test_only')
  }
  assert.equal(calls, 0)
})
