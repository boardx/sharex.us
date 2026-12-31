import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory, simulatePool, centralExport } from './ledger.mjs'
const row = {
  project: 'sharex',
  counter: 'sx.ai',
  unit: 'neurons',
  day: '2026-12-27',
  value: 12,
  basis: 'fixture',
  source: 'test',
}
const config = {
  counter: row.counter,
  unit: row.unit,
  period: row.day,
  allocated: 100,
  remaining: 80,
  used: 30,
  reserveForPaid: 20,
}
const request = {
  project: 'sharex',
  counter: row.counter,
  unit: row.unit,
  period: row.day,
  amount: 50,
  sequence: 1,
  funding: 'included',
  priority: 'optional',
}
test('replay never adds to usage and conflicting evidence fails', () => {
  assert.equal(inventory([row, row]).length, 1)
  assert.throws(() => inventory([row, { ...row, value: 5 }]))
})
test('reject extra fields, unknown meters, invalid values and other projects', () => {
  for (const extra of [
    { prompt: 'fixture' },
    { email: 'fixture' },
    { token: 'fixture' },
    { counter: '__proto__' },
    { unit: 'GMV' },
    { project: 'other' },
    { value: -1 },
    { value: NaN },
    { value: 1.25 },
    { value: null },
    { day: 'bad' },
  ])
    assert.throws(() => inventory([{ ...row, ...extra }]))
})
test('account usage stays separate from project, unknown and fixture', () => {
  const project = { ...row, basis: 'project', source: 'missing', value: null }
  assert.deepEqual(
    inventory([row, project, { ...row, basis: 'account', source: 'analytics', value: 0 }]).map(
      (v) => v.value,
    ),
    [12, null, 0],
  )
  assert.throws(() => inventory([{ ...row, basis: 'project' }]))
})
test('reject overflow, enforce shared cap, protect paid fulfillment, dedupe', () => {
  const pool = simulatePool(config)
  assert.ok(pool.reserve(request))
  assert.ok(pool.reserve(request))
  assert.ok(!pool.reserve({ ...request, amount: 20 }))
  assert.ok(!pool.reserve({ ...request, amount: 1, sequence: 2 }))
  assert.ok(pool.reserve({ ...request, priority: 'fulfillment', amount: 20, sequence: 3 }))
  assert.equal(pool.state().reserved, 70)
  assert.ok(!pool.reserve({ ...request, priority: 'fulfillment', amount: 1, sequence: 4 }))
})
test('no fallback with stale scope, missing allocation or unauthorized funding', () => {
  for (const extra of [
    { remaining: null },
    { allocated: null },
    { used: null },
    { remaining: 0 },
    { allocated: 10 },
  ])
    assert.ok(!simulatePool({ ...config, ...extra }).reserve(request))
  for (const extra of [
    { period: '2026-12-26' },
    { project: 'other' },
    { funding: 'paid' },
    { funding: 'credit' },
    { unit: 'messages' },
    { amount: Infinity },
  ])
    assert.ok(!simulatePool(config).reserve({ ...request, ...extra }))
})
test('offline adapter cannot send or request new funds', (t) => {
  const f = t.mock.method(globalThis, 'fetch', () => {
    throw Error('network prohibited')
  })
  inventory([row])
  simulatePool(config).reserve(request)
  assert.throws(() => centralExport(), /disabled/)
  assert.equal(f.mock.callCount(), 0)
})

test('pool owns the protected allowance even when fulfillment runs first', () => {
  const pool = simulatePool(config)
  assert.throws(() => pool.reserve({ ...request, reserveForPaid: 0 }))
  assert.ok(pool.reserve({ ...request, priority: 'fulfillment', amount: 12, sequence: 2 }))
  assert.ok(pool.reserve(request))
  assert.ok(!pool.reserve({ ...request, sequence: 3, amount: 1 }))
  assert.ok(pool.reserve({ ...request, priority: 'fulfillment', amount: 8, sequence: 4 }))
  assert.equal(pool.state().available, 0)
  assert.ok(!simulatePool({ ...config, reserveForPaid: null }).reserve(request))
})
