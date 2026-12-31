import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assessGovernance, assessWindow, governanceFromChecks } from './governance.mjs'

// Controlled examples only, never persisted as evidence or given to a live executor.
const day = 86_400_000
const nowMs = Date.parse('2027-03-26T13:00:00.000Z')
const current = { mode: 'live', asOf: new Date(nowMs).toISOString() }
const example = () =>
  Array.from({ length: 30 }, (_, i) => ({
    project: 'sharex',
    mode: 'live',
    verified: true,
    date: new Date(nowMs - (30 - i) * day).toISOString().slice(0, 10),
    unattended: true,
    tasks: 20,
    autonomousTasks: 19,
    deliveries: 100,
    autonomousDeliveries: 99,
    routineTickets: 10,
    resolvedByAgent: 9,
    humanMinutes: i % 7 === 0 ? 30 : 0,
    contributionCents: i === 0 ? 1 : 0,
    externalFirstOrders: i === 0 ? 1 : 0,
    renewals: i === 29 ? 1 : 0,
    verifiedCashCents: i === 0 || i === 29 ? 3900 : 0,
    strategyChanges: i === 16 ? 1 : 0,
    controlledReleases: i === 3 ? 1 : 0,
    incidents: 0,
  }))
const result = (days, id) => assessWindow(days, nowMs).checks.find((c) => c.id === id)

test('review remains offline and fail-closed with no evidence or business data', async () => {
  const report = await assessGovernance({ nowMs })
  assert.equal(report.release.allowed, false)
  assert.equal(report.release.budget.additionalSpendCents, 0)
  assert.equal(report.release.budget.siteWideRequests30d, null)
  assert.equal(report.release.budget.paidFallback, false)
  assert.equal(report.release.evidence.length, 2)
  for (const e of report.release.evidence) {
    assert.ok(['verified', 'missing', 'mismatch'].includes(e.state))
    if (e.state === 'verified') assert.equal(e.verified, 33)
    else assert.match(report.release.blockers[0], /清单/)
  }
  assert.equal(report.scorecard.score, null)
  assert.equal(report.scorecard.verifiedDays, 0)
  assert.ok(report.scorecard.checks.every((c) => c.value === null && c.pass === null))
  assert.ok(report.release.blockers.some((b) => b.includes('旧标签')))
})

test('all numerical benchmarks met does not mint a score or self-approve release', async () => {
  const days = example().reverse()
  const snapshot = { ...current, release: true, approved: true, privateNote: 'fixture text' }
  const report = await assessGovernance({ days, snapshot, nowMs })
  assert.equal(report.scorecard.targetsMet, true)
  assert.deepEqual([report.scorecard.from, report.scorecard.through], ['2027-02-24', '2027-03-25'])
  assert.equal(report.scorecard.eligible, false)
  assert.equal(report.scorecard.score, null)
  assert.equal(report.release.allowed, false)
  assert.ok(!JSON.stringify(report).includes('fixture text'))
  assert.equal(
    report.decisions.some((d) => d.id !== 'release-integrity'),
    false,
  )
})

test('untrusted, stale, simulated, historical or future evidence cannot count toward operations', async () => {
  for (const snapshot of [
    { ...current, mode: 'simulation' },
    { ...current, mode: 'historical' },
    { ...current, project: 'other' },
    { ...current, asOf: 'invalid' },
    { ...current, asOf: new Date(nowMs - 300001).toISOString() },
    { ...current, asOf: new Date(nowMs + 1).toISOString() },
  ]) {
    const report = await assessGovernance({ snapshot, days: example(), nowMs })
    assert.equal(report.scorecard.verifiedDays, 0)
    assert.equal(report.scorecard.targetsMet, false)
  }
})

test('incomplete or doubled days cannot establish consecutive operation', () => {
  for (const invalid of [
    { verified: false },
    { mode: 'simulation' },
    { project: 'other' },
    { date: '2027-03-26' },
  ]) {
    const days = example()
    Object.assign(days[3], invalid)
    const r = assessWindow(days, nowMs)
    assert.equal(r.verifiedDays, 29)
    assert.ok(r.checks.every((c) => c.pass === null))
  }
  const days = example()
  days.push(days[5])
  assert.equal(assessWindow(days, nowMs).verifiedDays, 29)
  days.pop()
  days[2].unattended = false
  assert.equal(result(days, 'unattended').pass, false)
})

test('weighted 95%, 99%, 90% cutoffs cannot pass through rounding or invalid denominators', () => {
  const days = example()
  assert.equal(result(days, 'autonomy').value, 95)
  assert.equal(result(days, 'delivery').value, 99)
  assert.equal(result(days, 'support').value, 90)
  days[1].autonomousTasks = 18
  days[0].deliveries = 100000
  days[0].autonomousDeliveries = 98999
  days[1].resolvedByAgent = 8
  for (const key of ['autonomy', 'delivery', 'support']) assert.equal(result(days, key).pass, false)
  days[1].autonomousTasks = 21
  days[1].autonomousDeliveries = null
  for (const d of days) d.routineTickets = d.resolvedByAgent = 0
  for (const key of ['autonomy', 'delivery', 'support']) assert.equal(result(days, key).pass, null)
})

test('rolling seven days catch interventions crossing week boundaries', () => {
  const days = example()
  assert.equal(result(days, 'human').value, 30)
  days[6].humanMinutes = 1
  assert.equal(result(days, 'human').value, 31)
  assert.equal(result(days, 'human').pass, false)
  days[6].humanMinutes = null
  assert.equal(result(days, 'human').pass, null)
})

test('profit, cash, external subscriptions, autonomous strategy, renewal and releases are separate tests', () => {
  const days = example()
  days[2].contributionCents = -1
  for (const d of days) {
    d.verifiedCashCents = null
    d.externalFirstOrders = d.renewals = d.strategyChanges = d.controlledReleases = 0
    d.gmv = 1e6
  }
  for (const key of ['external', 'renewals', 'strategy', 'iteration', 'contribution'])
    assert.equal(result(days, key).pass, false)
  assert.equal(result(days, 'cash').pass, null)
  days[0].contributionCents = Number.MAX_SAFE_INTEGER
  days[1].contributionCents = 1
  assert.equal(result(days, 'contribution').value, null)
})

test('risk exceptions require independent handling even without a complete reporting month', async () => {
  const days = example().slice(0, 1)
  days[0].incidents = 1
  const snapshot = { ...current, paid: 0, renewals: 0, verifiedCashCents: 3900 }
  const report = await assessGovernance({ days, snapshot, nowMs })
  const decisions = report.decisions.filter((d) => d.id !== 'release-integrity')
  assert.deepEqual(
    decisions.map((d) => d.id),
    ['safety', 'settlement'],
  )
  assert.ok(decisions.every((d) => !d.executionEnabled))
  assert.equal(report.scorecard.targetsMet, false)
  const routine = await assessGovernance({ days: [], snapshot: { ...snapshot, renewals: 1 }, nowMs })
  assert.ok(!routine.decisions.some((d) => d.id === 'settlement'))
  await assert.rejects(assessGovernance({ nowMs: NaN }), /Invalid review time/)
})

test('edge rehearsal reports absent or incomplete manifests as unknown, never bypassing the gate', () => {
  for (const evidence of [null, [], [{ kind: 'candidate', state: 'verified' }]]) {
    const r = governanceFromChecks(evidence, { nowMs })
    assert.equal(r.release.allowed, false)
    assert.ok(r.release.evidence.every((e) => e.state === 'missing' && e.verified === null))
    assert.match(r.release.blockers[0], /清单/)
  }
  const a = governanceFromChecks([]).release.evidence[0]
  const checked = { ...a, state: 'verified', verified: 33, note: 'private fixture' }
  const one = governanceFromChecks([checked])
  assert.ok(!JSON.stringify(one).includes('private fixture'))
  assert.equal(one.release.evidence[0].state, 'verified')
  assert.equal(one.release.evidence[1].state, 'missing')
  for (const records of [
    [checked, checked],
    [{ ...checked, digest: 'wrong' }],
    [{ ...checked, verified: 32 }],
  ]) {
    const r = governanceFromChecks(records)
    assert.equal(r.release.allowed, false)
    assert.equal(r.decisions[0].id, 'release-integrity')
  }
})
