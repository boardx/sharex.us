import assert from 'node:assert/strict'
import test from 'node:test'
import {
  baseline2027,
  bloatedSupportStress2027,
  computeTierUnitEconomics,
} from '../scripts/realistic-2027-model.mjs'

test('2027 Solo ($39) + Team ($199) realistic cohort model reaches >$1,000,000 recognized revenue with 0 new $499 sales and exact double-entry reconciliation', () => {
  assert.equal(baseline2027.summary.newAgent499Accounts, 0)
  assert.equal(baseline2027.months.length, 12)

  // Order #1 beachhead starts in Month 1 (Jan 2027) from 0 prior accounts
  const jan = baseline2027.months[0]
  assert.equal(jan.openingDeferredUsd, 0)
  assert.ok(jan.activeSolo >= 1 && jan.recognizedRevenueUsd > 0)

  // Full-year 2027 recognized revenue exceeds $1,000,000 while deferring unfulfilled Dec billings to 2028
  assert.ok(
    baseline2027.summary.recognizedRevenue2027Usd >= 1_000_000,
    `Expected >= $1,000,000 recognized revenue, got ${baseline2027.summary.recognizedRevenue2027Usd}`,
  )
  assert.ok(baseline2027.summary.deferredTo2028Usd > 25_000)
  assert.ok(baseline2027.summary.operatingSurplus2027Usd >= 180_000)

  // Verify double-entry identity month-by-month
  for (const m of baseline2027.months) {
    const diff = Math.abs(m.openingDeferredUsd + m.netBillingsUsd - m.recognizedRevenueUsd - m.endingDeferredUsd)
    assert.ok(diff < 0.02, `Month ${m.month} double-entry mismatch: ${diff}`)
  }

  // Verify support-time margin sensitivity proof (<5 min vs 18 min manual support)
  const leanSolo = computeTierUnitEconomics(39, 1.45, 3.5)
  const heavySolo = computeTierUnitEconomics(39, 1.45, 18)
  assert.ok(leanSolo.contributionMarginPct >= 77)
  assert.ok(leanSolo.contributionUsd - heavySolo.contributionUsd >= 8.5)
  assert.ok(
    baseline2027.summary.recognizedRevenue2027Usd > bloatedSupportStress2027.summary.recognizedRevenue2027Usd + 250_000,
  )
})
