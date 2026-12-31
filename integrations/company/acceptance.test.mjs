// Synthetic time, public local page sources and a disposable journal only.
// D0 is the baseline. D7 and D14 are seven full days apart.
import test from 'node:test'
import assert from 'node:assert/strict'
import { makeActors } from './actors.mjs'
import { localDB } from './local-db.mjs'
import { journal } from './kernel.mjs'
import { runDue } from './runner.mjs'
import { governanceFromChecks } from './governance.mjs'
import { buildGrowth } from './growth.mjs'

const stages = ['strategy', 'commerce', 'growth', 'product', 'team', 'governance', 'review']
const at = (d) => Date.UTC(2027, 0, 1 + d, 8)
function observation(day) {
  return {
    mode: 'simulation',
    asOf: new Date(at(day)).toISOString(),
    requests: 500,
    clicks: 55,
    signups: 24,
    siteSignups: 20,
    trials: 20,
    drafts: day < 17 ? 0 : 1,
    paid: day < 20 ? 0 : 1,
    verifiedCashCents: day < 21 ? null : 19900,
    delivered: day < 23 ? 0 : 1,
    refunds: 0,
    renewals: 0,
    tickets: 0,
  }
}
test('30 synthetic daily cycles · adapt, stop, resume and verify 210 idempotent stages with zero real days', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const outbound = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Network disabled')
  })
  const actors = makeActors({ growth: buildGrowth, governance: (opts) => governanceFromChecks([], opts) })
  const calls = []
  const handlers = Object.fromEntries(
    Object.entries(actors).map(([key, run]) => [
      key,
      async (ctx) => {
        calls.push(key)
        return run(ctx)
      },
    ]),
  )
  const store = await journal(db, 'simulation')
  let completed = 0
  for (let day = 0; day < 30; day++) {
    const row = observation(day)
    const options = { source: () => [row, { ...row }], clock: () => at(day), handlers }
    completed += await runDue(store, options)
    const data = await store.read()
    assert.equal(data.total, day + 1, 'one cycle per observation on D' + day)
    assert.equal(data.active, null)
    assert.equal(data.dead, null)
    assert.deepEqual(calls.slice(day * 7), stages)
    assert.deepEqual(
      data.last.tasks.map((t) => t.status),
      Array(7).fill('completed'),
    )
    const { strategy, product, commerce, governance, review } = data.last.output
    const [focus] = [
      ['activation', 17],
      ['checkout', 20],
      ['reconcile', 21],
      ['delivery', 23],
      ['retention', 30],
    ].find(([, end]) => day < end)
    assert.equal(strategy.focus, focus, 'D' + day)
    if (day < 17) {
      assert.equal(strategy.experiment.id, day < 7 ? 'activation-1' : 'activation-2')
      const decision = day === 0 ? 'baseline' : day === 7 ? 'rotate' : day >= 14 ? 'pause' : 'observe'
      assert.equal(strategy.learning.decision, decision)
    }
    const held = (day >= 14 && day <= 16) || day === 20
    assert.equal(strategy.constraints.pauseExperiment, held)
    assert.equal(product.held, held)
    assert.equal(product.plans.length, held ? 0 : 2)
    assertNoLiveCredit(governance)
    assert.equal(commerce.finance.verifiedCashCents, null)
    assert.equal(commerce.simulatedFinance.verifiedCashCents, row.verifiedCashCents)
    assert.equal(review.production, false)
    assert.equal(review.externalEffects, 0)
    assert.equal(review.measuredLift, null)
    // Re-open the journal to ensure deduplication is durable, not process memory.
    const reopened = await journal(db, 'simulation')
    assert.equal(await runDue(reopened, options), 0)
    assert.deepEqual(await reopened.read(), data)
  }
  assert.equal(completed, 210)
  assert.equal(calls.length, 210)
  assert.equal(outbound.mock.callCount(), 0)
  const historical = await journal(db, 'historical')
  assert.equal((await historical.read()).total, 0)
})
function assertNoLiveCredit({ scorecard, release }) {
  assert.equal(scorecard.verifiedDays, 0)
  assert.equal(scorecard.score, null)
  assert.equal(scorecard.targetsMet, false)
  assert.equal(scorecard.eligible, false)
  assert.equal(release.allowed, false)
  assert.equal(release.budget.additionalSpendCents, 0)
}
