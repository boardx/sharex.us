import { businessGoal } from './evidence.mjs'
import { evaluateCommerce } from './commerce.mjs'

const day = 86400000
const next = (ms) => new Date(ms).toISOString()
const target = businessGoal.targetCents
const milestones = [
  ['first-order', businessGoal.firstOrderDeadline, 1, 0],
  ['repeat', businessGoal.repeatDeadline, 3, 1],
  ['positive-contribution', businessGoal.positiveWindowDeadline, 6, 3],
]
// The business deadline is the end of the specified Beijing day. Revenue periods are UTC.
export function mandate(snapshot, strategy, nowMs) {
  const { finance, billing } = evaluateCommerce(snapshot)
  const reviewed =
    snapshot.mode === 'live' &&
    nowMs >= Date.parse(snapshot.asOf) &&
    nowMs - Date.parse(snapshot.asOf) < 300000
  const gates = milestones.map(([id, by, customers, repeat]) => ({
    id,
    by,
    customers,
    repeat,
    inquiries: id === 'first-order' ? 10 : null,
    daysToDeadline: Math.ceil((Date.parse(by + 'T23:59:59+08:00') - nowMs) / day),
    // No cross-customer matches or order proof in the aggregate contract.
    signedOff: null,
  }))
  const remaining = finance.gapCents
  const yearStart = Date.UTC(2027, 0, 1),
    yearEnd = Date.UTC(2028, 0, 1)
  const serviceDays = Math.max(0, Math.ceil((yearEnd - Math.max(nowMs, yearStart)) / day))
  const dailyNeeded = remaining === null || !serviceDays ? null : Math.ceil(remaining / serviceDays)
  const ordered = ['safety', 'paid-readback', 'support', 'funnel'].filter(
    (k) =>
      k === 'funnel' ||
      (k === 'safety' && strategy.focus === 'reconcile') ||
      (k === 'paid-readback' && (billing.state === 'reconcile' || strategy.focus === 'delivery')) ||
      (k === 'support' && snapshot.tickets > 0),
  )
  const objective = strategy.constraints.pauseExperiment ? 'hold' : strategy.experiment.metric
  return {
    gates,
    reviewed,
    objective,
    ordered,
    asOf: snapshot.asOf,
    schedule: {
      evidenceCheckMinutes: 15,
      decisionOn: 'distinct-aggregate',
      reviewAt: strategy.experiment.reviewAt,
      reviewedAt: next(nowMs),
      waitForNewEvidence: !reviewed,
    },
    scenario: {
      target,
      serviceDays,
      dailyNeeded,
      source: 'USD cents · service-period assumption',
      assumptionOnly: true,
      steady: Object.entries({ Solo: 3900, Team: 19900, Agent: 49900 }).map(([tier, cents]) => ({
        tier,
        priceCents: cents,
        fullYearAccounts: Math.ceil(target / (12 * cents)),
      })),
    },
    restrictions: {
      model: 'cloudflare-workers-ai',
      customerContact: false,
      publish: false,
      paidFallback: false,
      spendCents: 0,
    },
  }
}
