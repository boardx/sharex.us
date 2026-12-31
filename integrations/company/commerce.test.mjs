import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateCommerce, lifecycleFixture, runLifecycle } from './commerce.mjs'
import { plans } from '../../scripts/forecast.mjs'
const asOf = '2027-02-23T00:00:00.000Z'
const production = {
  mode: 'historical',
  asOf,
  paid: 3,
  activeSolo: 1,
  activeTeam: 1,
  activeAgent: 1,
  verifiedCashCents: 73700,
  refunds: 1,
  refundCents: 1000,
  recognizedCents: 51001,
  costCents: 10001,
}
const team = lifecycleFixture()
const event = (id, type, fields = {}) => ({ id, type, mode: 'simulation', workspace: 'fixture-A', ...fields })
const paid = team[5]
const extra = (...events) => runLifecycle([...team, ...events])
const refund = (id, cents) => event(id, 'refund', { invoice: 1, receipt: id, cents, matched: true })

test('unknown counts, missing attribution and incomplete dates never become zero or verified cash', () => {
  for (const s of [
    null,
    {},
    { mode: 'live', paid: 3 },
    { ...production, asOf: '2027-02-29T00:00:00Z' },
    { ...production, mode: 'demo' },
  ]) {
    const result = evaluateCommerce(s)
    assert.equal(result.mode, 'unknown')
    assert.equal(result.billing.paid, null)
    assert.equal(result.billing.mrrCents, null)
    assert.ok(Object.values(result.finance).every((x) => x === null))
    assert.equal(result.support.tickets, null)
  }
  const trial = evaluateCommerce({
    mode: 'historical',
    asOf: '2026-12-29T07:02:50Z',
    trials: 1,
    drafts: 0,
    paid: 0,
    tickets: 0,
  })
  assert.equal(trial.billing.state, 'no_paid_record')
  assert.equal(trial.support.tickets, 0)
  assert.match(trial.success.next, /first draft/)
  assert.ok(Object.values(trial.finance).every((x) => x === null))
})
test('active MRR, paid count, net cash, service revenue and contribution are separate measures', () => {
  const commerce = evaluateCommerce({ ...production, gmvCents: 999999999, content: 'unknown-private' })
  assert.equal(commerce.billing.mrrCents, 73700)
  assert.equal(commerce.finance.netCashCents, 72700)
  assert.equal(commerce.finance.contributionCents, 41000)
  assert.equal(commerce.finance.gapCents, 100000000 - 51001)
  assert.ok(!JSON.stringify(commerce).includes('999999999'))
  assert.ok(!JSON.stringify(commerce).includes('unknown-private'))
  assert.equal(evaluateCommerce({ ...production, costCents: 60000 }).finance.contributionCents, -8999)
  assert.equal(evaluateCommerce({ ...production, refundCents: null }).finance.netCashCents, null)
  assert.equal(evaluateCommerce({ ...production, activeTeam: null }).billing.mrrCents, null)
  assert.equal(evaluateCommerce({ ...production, asOf: '2026-12-31T23:59:59Z' }).finance.gapCents, null)
})
test('contradictory financial counts pause recommendations, absent or unsafe fields stay unknown', () => {
  for (const bad of [{ paid: 0 }, { refunds: 0 }, { refundCents: 0 }, { verifiedCashCents: null }]) {
    const diagnostic = evaluateCommerce({ ...production, ...bad })
    assert.equal(diagnostic.billing.state, 'reconcile')
    assert.match(diagnostic.success.next, /Reconcile/)
    assert.equal(diagnostic.finance.netCashCents, null)
  }
  for (const v of [false, '12', -1, Infinity, NaN, 2 ** 53, 1.2]) {
    const r = evaluateCommerce({ ...production, recognizedCents: v })
    assert.equal(r.finance.gapCents, null)
    assert.equal(r.finance.contributionCents, null)
  }
  assert.equal(
    evaluateCommerce({ ...production, activeTeam: Number.MAX_SAFE_INTEGER }).billing.mrrCents,
    null,
  )
})
test('aggregate simulation reports only separate projected money and cannot represent real cash', () => {
  const s = evaluateCommerce({ ...production, mode: 'simulation' })
  assert.equal(s.billing.mrrCents, null)
  assert.ok(Object.values(s.finance).every((x) => x === null))
  assert.equal(s.simulatedFinance.netCashCents, 72700)
})
for (const { name: forecastName, price } of plans) {
  const name = forecastName === 'Agent API' ? 'Agent' : forecastName
  test(
    name +
      ' monthly quote matches catalogue and only independent access and delivery readbacks advance the simulation',
    () => {
      const fixture = lifecycleFixture(name)
      const checkout = runLifecycle(fixture.slice(0, 5))
      assert.deepEqual(checkout.quote, {
        plan: name,
        cents: price * 100,
        currency: 'usd',
        interval: 'month',
        renews: true,
      })
      assert.equal(checkout.entitlement, 'trial')
      assert.equal(checkout.stage, 'pending')
      const payment = runLifecycle(fixture.slice(0, 6))
      assert.equal(payment.entitlement, 'awaiting_readback')
      assert.equal(payment.delivery, 'none')
      const shipped = runLifecycle(fixture.slice(0, 8))
      assert.equal(shipped.delivery, 'awaiting_readback')
      const complete = runLifecycle(fixture)
      assert.equal(complete.simulatedGrossCents, price * 100)
      assert.equal(complete.stage, 'delivered')
      assert.equal(complete.delivery, 'verified')
      assert.equal(complete.blocked, 0)
      assert.equal(complete.verifiedCashCents, null)
    },
  )
}
test('zero-dollar, mismatched, unconfirmed, non-monthly and self-purchase evidence fail closed', () => {
  for (const mutation of [
    { cents: 0 },
    { cents: 49900 },
    { currency: 'eur' },
    { interval: 'year' },
    { quantity: 2 },
    { independent: false },
    { matched: false },
    { invoice: 2 },
    { plan: 'Agent' },
    { active: false },
    { settled: false },
    { mode: 'live' },
    { workspace: 'fixture-B' },
    { type: 'merchant_sale' },
  ]) {
    const items = team.map((e) => (e === paid ? { ...paid, ...mutation } : e))
    const result = runLifecycle(items)
    assert.equal(result.simulatedGrossCents, 0)
    assert.equal(result.delivery, 'none')
    assert.ok(result.blocked > 0)
  }
  for (const mutation of [{ consent: false }, { confirmed: false }, { plan: 'toString' }]) {
    const result = runLifecycle(team.map((e) => (Object.keys(mutation)[0] in e ? { ...e, ...mutation } : e)))
    assert.equal(result.simulatedGrossCents, 0)
  }
})
test('out of order or mismatched access, unauthorized delivery, unverified receipt and retries remain unproven', () => {
  for (const [index, mutation] of [
    [6, { plan: 'Solo' }],
    [6, { active: false }],
    [7, { scope: 'public' }],
    [8, { verified: false }],
    [8, { invoice: 2 }],
  ]) {
    const result = runLifecycle(team.map((e, i) => (index === i ? { ...e, ...mutation } : e)))
    assert.notEqual(result.delivery, 'verified')
    assert.ok(result.blocked > 0)
  }
  const retry = runLifecycle([...team.slice(0, 8), { ...team[7], id: 11 }])
  assert.equal(retry.delivery, 'awaiting_readback')
  assert.equal(retry.decisions.filter((d) => d === 'verify_private_delivery').length, 1)
})
test('idempotency protects replayed events and invoices under a different event id, changed ids conflict', () => {
  const result = extra(...team, { ...paid, id: 77 }, { ...paid, cents: 3900 })
  assert.equal(result.duplicates, team.length + 1)
  assert.equal(result.blocked, 1)
  assert.equal(result.simulatedGrossCents, 19900)
  assert.equal(result.renewals, 0)
})
test('renewal requires a second invoice, must reconfirm access and does not infer a second delivery', () => {
  const renewal = { ...paid, id: 10, invoice: 2 }
  const due = extra(event(11, 'renew_failed'))
  assert.equal(due.renewal, 'failed')
  assert.equal(due.simulatedGrossCents, 19900)
  const next = extra(renewal)
  assert.equal(next.renewals, 1)
  assert.equal(next.simulatedNetCents, 39800)
  assert.equal(next.delivery, 'none')
  assert.equal(next.entitlement, 'awaiting_readback')
  const cancel = extra(event(12, 'cancel'), renewal)
  assert.equal(cancel.renewal, 'ends_at_term')
  assert.equal(cancel.entitlement, 'active')
  assert.equal(cancel.renewals, 0)
  assert.equal(extra(event(12, 'cancel'), event(13, 'expired')).entitlement, 'expired')
})
test('refund facts apply once and never above original invoice, no automated refund authorization', () => {
  const r = extra(refund(10, 900), refund(10, 900), refund(11, 19001), refund(12, 19000), refund(13, 1))
  assert.equal(r.refundCents, 19900)
  assert.equal(r.simulatedNetCents, 0)
  assert.equal(r.manualReview, true)
  assert.equal(r.entitlement, 'review')
  assert.equal(r.delivery, 'verified')
  assert.equal(r.blocked, 2)
  const invalid = extra({ ...refund(20, 150), matched: false }, refund(21, -1), {
    ...refund(22, 300),
    invoice: 2,
  })
  assert.equal(invalid.refundCents, 0)
  assert.equal(invalid.blocked, 3)
})
test('only local support guidance, complaints suppress marketing, unknown and sensitive cases defer to owner', () => {
  const help = extra(event(11, 'support', { kind: 'help' }))
  assert.equal(help.manualReview, false)
  assert.equal(help.decisions.at(-1), 'draft_in_app_guidance')
  for (const kind of ['complaint', 'refund', 'privacy', 'security', 'fraud', 'unknown']) {
    const r = extra(event(11, 'support', { kind }))
    assert.ok(r.manualReview)
    assert.equal(r.refundCents, 0)
    if (kind === 'complaint') assert.ok(r.suppressed)
  }
  assert.equal(extra(event(22, 'unsubscribe')).suppressed, true)
})
test('replay rejects extra raw fields, production flags and oversized input without echoing values', () => {
  const r = runLifecycle([
    ...team.map((e) => ({ ...e, mode: 'live' })),
    { ...team[0], message: 'content-marker' },
  ])
  assert.equal(r.blocked, team.length + 1)
  assert.equal(r.stage, 'visitor')
  assert.equal(r.simulatedNetCents, 0)
  assert.ok(!JSON.stringify(r).includes('content-marker'))
  assert.throws(() => runLifecycle(Array(513).fill(team[0])), /bounded/)
})

test('multiple notifications for one refund receipt cannot reduce cash twice', () => {
  const original = refund(11, 500)
  const r = extra(original, { ...original, id: 12 }, { ...original, id: 13, cents: 501 })
  assert.equal(r.refundCents, 500)
  assert.equal(r.duplicates, 1)
  assert.equal(r.blocked, 1)
})
test('unresolved delivery survives renewal as an explicit review obligation', () => {
  const r = runLifecycle([...team.slice(0, 8), { ...paid, invoice: 2, id: 10 }])
  assert.equal(r.renewals, 1)
  assert.equal(r.unresolvedDeliveries, 1)
  assert.equal(r.manualReview, true)
  assert.equal(r.delivery, 'none')
})
