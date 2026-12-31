// Isolated acceptance contracts. No production data, transport or telemetry.
import test from 'node:test'
import assert from 'node:assert/strict'
import { exact, ensure } from './foundation/sdk.mjs'
import { rehearsal, classify } from '../../src/mail-policy.ts'
import { simulatePool } from '../resources/ledger.mjs'
import { openPilot } from './pilot.mjs'
const steps = ['visit', 'signup', 'draft', 'checkout', 'paid', 'activated']
function replay(events) {
  const paths = new Map(),
    revoked = new Set()
  for (const row of events) {
    exact(row, ['project', 'basis', 'scope', 'consent', 'step', 'fixture'])
    const { project, basis, scope, consent, step, fixture } = row
    ensure(
      project === 'sharex' &&
        basis === 'fixture' &&
        typeof consent === 'boolean' &&
        Number.isSafeInteger(fixture),
    )
    ensure(['platform', 'merchant', 'internal'].includes(scope) && steps.includes(step))
    if (scope !== 'platform') continue
    if (!consent) {
      paths.delete(fixture)
      revoked.add(fixture)
      continue
    }
    if (revoked.has(fixture)) continue
    const n = paths.get(fixture) ?? 0
    ensure(steps.indexOf(step) <= n, 'out of order')
    if (steps[n] === step) paths.set(fixture, n + 1)
  }
  return { basis: 'fixture', counts: steps.map((_, i) => [...paths.values()].filter((n) => n > i).length) }
}
const events = steps.map((step) => ({
  project: 'sharex',
  basis: 'fixture',
  scope: 'platform',
  consent: true,
  step,
  fixture: 1,
}))
test('B06 replay, withdrawal and exclusion from platform journey', () => {
  const foreign = ['merchant', 'internal'].flatMap((scope) =>
    events.map((x) => ({ ...x, scope, fixture: 2 })),
  )
  assert.deepEqual(replay([...events, ...events, ...foreign]).counts, [1, 1, 1, 1, 1, 1])
  assert.deepEqual(
    replay([...events, { ...events[0], consent: false }, ...events]).counts,
    [0, 0, 0, 0, 0, 0],
  )
  for (const patch of [
    { email: 'fixture' },
    { basis: 'live' },
    { project: 'other' },
    { consent: 'false' },
    { step: 'activated' },
  ])
    assert.throws(() => replay([{ ...events[0], ...patch }]))
})
function settle(rows) {
  const unique = new Map()
  for (const r of rows) {
    exact(r, ['basis', 'scope', 'type', 'cents', 'seq'])
    ensure(r.basis === 'fixture' && ['platform', 'merchant'].includes(r.scope) && Number.isSafeInteger(r.seq))
    if (r.scope === 'merchant') continue
    ensure(
      ['cash', 'refund', 'fee', 'cost'].includes(r.type) && Number.isSafeInteger(r.cents) && r.cents >= 0,
    )
    if (unique.has(r.seq)) assert.deepEqual(unique.get(r.seq), r)
    unique.set(r.seq, r)
  }
  const amounts = [...unique.values()]
  // One synthetic order per fixture. This limit does not apply to live payments.
  const total = type => amounts.filter(r=>r.type===type).reduce((sum,r)=>sum+BigInt(r.cents),0n)
  const refunded = total('refund')
  ensure(refunded <= 5000n)
  if(amounts.some(r=>r.type==='cash')) ensure(refunded <= total('cash'))
  if (!['cash', 'refund', 'fee', 'cost'].every((k) => amounts.some((r) => r.type === k))) return null
  return amounts.reduce((sum, r) => sum + (r.type === 'cash' ? 1 : -1) * r.cents, 0)
}
test('B07 explicit refund, fee, delivery cost, duplicate, missing receipt, merchant GMV', () => {
  const ledger = ['cash', 'refund', 'fee', 'cost'].map((type, seq) => ({
    basis: 'fixture',
    scope: 'platform',
    type,
    seq,
    cents: [3900, 500, 143, 100][seq],
  }))
  assert.equal(settle([...ledger, ...ledger, { ...ledger[0], scope: 'merchant', cents: 999999 }]), 3157)
  assert.equal(settle(ledger.slice(0, -1)), null)
  assert.throws(() => settle([...ledger, { ...ledger[1], cents: 1 }]))
  assert.throws(() => settle([{ ...ledger[0], basis: 'production' }]))
})
test('B09/B12 complaint suppresses mock marketing and escalates to fixture reviewer only', () => {
  const p = openPilot(':memory:')
  try {
    const op = rehearsal(),
      job = {
        tenant: 'sharex',
        recipient: 'fixture',
        kind: 'news',
        event: 'fixture',
        locale: 'zh',
        verified: true,
        requested: true,
      }
    assert.ok(op.confirm(job.recipient, op.request(job.recipient)))
    assert.ok(op.enqueue(job))
    assert.equal(classify('投诉'), 'escalate')
    op.unsubscribe(job.recipient)
    assert.ok(!op.run(job, 0, 'accepted'))
    const item = p.create('fixture-9', 1, 1000, 0)
    const actor = { kind: 'human', id: 'fixture-owner', project: 'sharex', role: 'owner', verified: true }
    assert.equal(p.read(actor, item.decision_id).state, 'PENDING')
    assert.equal(
      p.review(actor, { ...item, action: 'info', reason: 'missing', idempotency_key: 'review-9' }, 1),
      'NEEDS_INFO',
    )
    assert.throws(() => p.claim(item.decision_id, 2))
    assert.equal(p.read(actor, item.decision_id).flags, 0)
  } finally {
    p.close()
  }
})
test('B10/B11 local quality rejection, zero paid fallback, reserved fulfillment', (t) => {
  const net = t.mock.method(globalThis, 'fetch', () => {
    throw Error('offline')
  })
  const base = { counter: 'sx.ai', unit: 'neurons', period: '2026-12-27' }
  const config = { ...base, allocated: 50, remaining: 50, used: 0, reserveForPaid: 20 }
  const pool = simulatePool(config)
  const request = {
    ...base,
    project: 'sharex',
    sequence: 1,
    priority: 'optional',
    amount: 30,
    funding: 'included',
  }
  const route = (meter, quality, job) => (quality === true && meter.reserve(job) ? 'fixture' : 'rules')
  assert.equal(route(pool, false, request), 'rules')
  assert.equal(route(simulatePool({ ...config, remaining: null }), true, request), 'rules')
  assert.equal(route(pool, true, { ...request, funding: 'paid' }), 'rules')
  assert.equal(route(pool, true, request), 'fixture')
  assert.equal(route(pool, true, { ...request, sequence: 2 }), 'rules')
  assert.equal(route(pool, true, { ...request, sequence: 3, priority: 'fulfillment', amount: 20 }), 'fixture')
  assert.equal(net.mock.callCount(), 0)
})
test('B07 synthetic cumulative refunds: replay, split, cap and captured balance',()=>{
 const row=(type,cents,seq)=>({basis:'fixture',scope:'platform',type,cents,seq})
 const base=[row('cash',19900,1),row('fee',0,2),row('cost',0,3)]
 const a=row('refund',3100,4),b=row('refund',1900,5)
 assert.equal(settle([...base,a,b,a]),14900)
 assert.throws(()=>settle([...base,a,b,row('refund',1,6)]))
 assert.throws(()=>settle([...base,row('refund',5001,4)]))
 assert.throws(()=>settle([...base.slice(1),row('cash',3900,1),a,b]))
 assert.throws(()=>settle([...base,a,{...a,cents:100}]))
 assert.equal(settle([...base,a,{...b,scope:'merchant'}]),16800)
})
