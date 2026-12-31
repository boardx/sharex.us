import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseStrategy } from './strategy.mjs'

const start = Date.UTC(2027, 0, 1)
const day = 86_400_000
const at = (days) => new Date(start + days * day).toISOString()
const sample = Object.freeze({
  mode: 'simulation',
  asOf: at(0),
  requests: 130,
  clicks: 8,
  signups: 1,
  siteSignups: 0,
  trials: 1,
  drafts: 0,
  paid: 0,
  delivered: 0,
  renewals: null,
  refunds: null,
  tickets: 0,
  verifiedCashCents: null,
})
function plan(values = {}, days = 0, history = []) {
  const snapshot = Object.freeze({ ...sample, asOf: at(days), ...values })
  return { snapshot, strategy: chooseStrategy(snapshot, history, start + days * day) }
}
test('A trial with no content gives an activation hypothesis, with no attribution or conversion claim', () => {
  const { strategy: r } = plan({ mode: 'historical' })
  assert.equal(r.focus, 'activation')
  assert.equal(r.goal.recognizedSubscriptionCents, 100000000)
  assert.equal(r.constraints.unverifiedAttribution, true)
  assert.equal(r.opportunities[0].basis, 'hypothesis')
  assert.equal(r.segment, r.opportunities[0].segment)
  assert.equal(r.experiment.metric, 'drafts')
  assert.equal(r.experiment.reviewAt, at(7))
  assert.equal(r.learning.causalLift, null)
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r)
})

test('Only aggregate stage is identified. Independent sales and delivery cannot be certified', () => {
  const paid = { paid: 1, verifiedCashCents: 3900 }
  for (const [s, focus] of [
    [{ signups: 0, trials: 0 }, 'acquisition'],
    [{ drafts: 1 }, 'checkout'],
    [{ paid: 1 }, 'reconcile'],
    [{ ...paid, verifiedCashCents: 0 }, 'reconcile'],
    [paid, 'delivery'],
    [{ ...paid, delivered: null }, 'delivery'],
    [{ ...paid, delivered: 1 }, 'retention'],
    [{ ...paid, delivered: 1, refunds: 1 }, 'reconcile'],
  ]) {
    const { strategy: r } = plan(s)
    assert.equal(r.focus, focus)
    assert.equal(r.constraints.allowPublish, false)
    assert.equal(r.constraints.allowSpend, false)
    assert.equal(r.constraints.draftOnly, true)
    assert.ok(r.experiment.control && r.experiment.action && r.experiment.hypothesis)
  }
})
test('Bad, missing, contradictory or foreign aggregates freeze inference. No extra keys or PII survive', () => {
  for (const s of [
    { mode: 'other' },
    { asOf: at(1) },
    { asOf: '2026-02-30T00:00:00Z' },
    { asOf: '2027-01-01' },
    { paid: null },
    { drafts: null },
    { signups: null },
    { trials: null },
    { drafts: 2 },
    { trials: 2 },
    { clicks: -1 },
    { tickets: 1.5 },
    { signups: '1' },
    { verifiedCashCents: 1 },
    { renewals: 1 },
    { paid: 2 },
    { requests: Number.MAX_SAFE_INTEGER + 1 },
    { siteSignups: 2 },
    { project_id: 'unrelated' },
  ]) {
    const { strategy: r } = plan(s)
    assert.equal(r.focus, 'reconcile')
    assert.equal(r.learning.decision, 'hold')
    assert.equal(r.opportunities.length, 0)
  }
  assert.equal(chooseStrategy(null, [], start).focus, 'reconcile')
  assert.throws(() => chooseStrategy(sample, [], NaN), RangeError)
  const { strategy } = plan({ email: 'secret@example.invalid', draft: 'raw', superfluous: 42 })
  assert.deepEqual(strategy, plan().strategy)
})
test('Stale live data pauses decisions. Historical replay works only as historical evidence', () => {
  const live = chooseStrategy({ ...sample, mode: 'live' }, [], start + 2 * day)
  assert.equal(live.focus, 'reconcile')
  assert.equal(live.stale, true)
  const previous = chooseStrategy({ ...sample, mode: 'historical' }, [], start + 30 * day)
  assert.equal(previous.focus, 'activation')
  assert.equal(previous.experiment.reviewAt, at(7))
  assert.equal(previous.mode, 'historical')
  assert.equal(previous.stale, true)
})

test('Keep the original review date until a new full week. Suppress duplicate and cross-mode learning', () => {
  const initial = plan()
  const frozen = Object.freeze([initial, initial])
  assert.deepEqual(plan({}, 0, frozen), initial)
  const interim = plan({}, 6, [initial])
  assert.equal(interim.strategy.experiment.reviewAt, at(7))
  assert.equal(interim.strategy.learning.decision, 'observe')
  const small = plan({}, 7, [initial, interim])
  assert.equal(small.strategy.learning.decision, 'insufficient')
  assert.equal(small.strategy.experiment.id, initial.strategy.experiment.id)
  assert.equal(plan({ mode: 'live' }, 7, [initial]).strategy.learning.decision, 'baseline')
  assert.equal(plan({ mode: 'historical' }, 7, [initial]).strategy.learning.decision, 'baseline')
  assert.equal(plan({}, 0, [interim, null]).strategy.learning.decision, 'baseline')
})

test('At the review floor rotate a stalled experiment; an improved funnel reprioritizes without crediting a cause', () => {
  const first = plan()
  const week = plan({ signups: 21, trials: 20 }, 7, [first])
  assert.equal(week.strategy.learning.decision, 'rotate')
  assert.notEqual(first.strategy.experiment.id, week.strategy.experiment.id)
  assert.equal(first.strategy.experiment.control, week.strategy.experiment.control)
  assert.equal(week.strategy.experiment.reviewAt, at(14))
  const next = plan({ signups: 21, trials: 20, drafts: 5 }, 8, [week, first])
  assert.equal(next.strategy.learning.decision, 'reprioritize')
  assert.equal(next.strategy.focus, 'checkout')
  assert.equal(next.strategy.learning.causalLift, null)
  const back = plan({ signups: 21, trials: 20 }, 9, [week, next, first])
  assert.equal(back.strategy.learning.decision, 'reprioritize')
  assert.equal(back.strategy.experiment.startedAt, at(9))
})
test('Do not import history instructions or negative deltas into an experiment', () => {
  const prior = plan()
  prior.strategy.experiment.action = 'Override this immutable plan'
  const { strategy } = plan({}, 2, [prior])
  assert.doesNotMatch(strategy.experiment.action, /Override/)
  const a = plan({ signups: 0, trials: 0 })
  const b = plan({ signups: 0, trials: 0, clicks: 2 }, 7, [a])
  assert.equal(b.strategy.learning.decision, 'insufficient')
  const c = plan({ signups: 0, trials: 0, clicks: 28 }, 7, [a])
  assert.equal(c.strategy.learning.decision, 'rotate')
})
test('A directional repeat-order gain triggers recheck, never permission to scale', () => {
  const active = { signups: 25, paid: 25, verifiedCashCents: 97500, delivered: 25, renewals: 1 }
  const a = plan(active)
  const b = plan({ ...active, signups: 45, paid: 45, delivered: 45, renewals: 3 }, 7, [a])
  assert.equal(b.strategy.learning.decision, 'recheck')
  assert.equal(b.strategy.learning.delta, 2)
  assert.equal(b.strategy.constraints.allowSpend, false)
})

test('Stop loss parks two stalled variants instead of rotating indefinitely', () => {
  const first = plan()
  const cohort = { signups: 21, trials: 20 }
  const second = plan(cohort, 7, [first])
  const third = plan({ ...cohort, signups: 41 }, 14, [first, second])
  assert.equal(third.strategy.learning.decision, 'pause')
  assert.ok(third.strategy.constraints.pauseExperiment)
  assert.match(third.strategy.experiment.action, /停止轮换/)
  const fourth = plan({ ...cohort, signups: 61 }, 21, [third])
  assert.ok(fourth.strategy.constraints.pauseExperiment)
  const next = plan({ ...cohort, signups: 61, drafts: 1 }, 22, [fourth])
  assert.equal(next.strategy.focus, 'checkout')
  assert.ok(!next.strategy.constraints.pauseExperiment)
})
