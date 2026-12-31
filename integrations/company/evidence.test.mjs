import { test } from 'node:test'
import assert from 'node:assert/strict'
import { replaySource } from './archive.mjs'
import { historical, snapshotOf } from './evidence.mjs'
import { mandate } from './mandate.mjs'
import { chooseStrategy } from './strategy.mjs'
test('dated ShareX archive projection preserves unknowns, only eligible fields, evidence clock independent of run time', () => {
  const rows = replaySource()
    .filter((s) => s.asOf.startsWith('2026-12-29'))
    .slice(0, 3)
  assert.deepEqual(
    rows.map((r) => r.requests),
    [131, 132, 133],
  )
  assert.deepEqual(
    rows.map((r) => r.signups),
    [0, 1, 1],
  )
  assert.deepEqual(
    rows.map((r) => r.siteSignups),
    [0, 0, 0],
  )
  assert.deepEqual(
    rows.map((r) => r.drafts),
    [null, 0, 0],
  )
  assert.ok(
    rows.every((r) => r.verifiedCashCents === null && r.delivered === null && r.mode === 'historical'),
  )
  assert.equal(rows[2].asOf, '2026-12-29T07:02:50.000Z')
})
test('forecast distinguishes service assumptions from daily verified revenue and unknown leverage', () => {
  const s = snapshotOf(
    { mode: 'simulation', asOf: '2027-01-01T00:00:00.000Z', paid: 0, recognizedCents: 100 },
    'simulation',
  )
  const m = mandate(s, chooseStrategy(s), Date.parse(s.asOf))
  assert.deepEqual(
    m.scenario.steady.map((r) => r.fullYearAccounts),
    [2137, 419, 168],
  )
  assert.equal(m.scenario.dailyNeeded, null)
  assert.equal(m.gates[0].daysToDeadline, 24)
  assert.ok(m.gates.every((g) => g.signedOff === null))
  assert.equal(m.restrictions.paidFallback, false)
})
test('missing attribution stays unknown and no raw field is passed through', () => {
  const r = historical({
    as_of: '2026-12-29 07:02:50 UTC',
    current: { all_signups: 1, merchantGMV: 10000, body: 'synthetic' },
  })
  assert.equal(r.siteSignups, null)
  assert.equal(r.verifiedCashCents, null)
  assert.ok(!JSON.stringify(r).includes('synthetic'))
})
