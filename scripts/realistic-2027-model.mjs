// Realistic 2027 Order #1 -> $1,000,000 USD Recognized Subscription Revenue Model
// Strictly aligned with ShareX v0.4.1 live self-serve catalog: Solo ($39/mo) + Team ($199/mo), 0 new $499 Agent sales.
// Run directly with: node scripts/realistic-2027-model.mjs
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

export const modelConstants = {
  soloPriceUsd: 39,
  teamPriceUsd: 199,
  stripePctFee: 0.029,
  stripeFixedFeeUsd: 0.3,
  refundReservePct: 0.018,
  supportHourlyUsd: 36,
  soloInfraUsd: 1.45, // Workers + D1 + Qwen Workers AI expected monthly load
  teamInfraUsd: 4.8,
  soloSupportMinutesWithSelfServeAudit: 3.5, // < 5 min/mo via Buyer Audit & self-serve sync
  teamSupportMinutesWithMonthlyReview: 22, // standardized Buyer+Team monthly review kit
  fixedTeamOpsMonthlyUsd: [12000, 12000, 14000, 14000, 16000, 16000, 18000, 18000, 20000, 20000, 22000, 22000],
}

const round2 = (n) => Math.round(n * 100) / 100

export function computeTierUnitEconomics(priceUsd, infraUsd, supportMinutes) {
  const stripeFee = priceUsd * modelConstants.stripePctFee + modelConstants.stripeFixedFeeUsd
  const refundReserve = priceUsd * modelConstants.refundReservePct
  const netBilling = priceUsd - stripeFee - refundReserve
  const supportCost = (supportMinutes / 60) * modelConstants.supportHourlyUsd
  const contribution = netBilling - infraUsd - supportCost
  return {
    priceUsd,
    stripeFee: round2(stripeFee),
    refundReserve: round2(refundReserve),
    infraUsd: round2(infraUsd),
    supportMinutes,
    supportCost: round2(supportCost),
    contributionUsd: round2(contribution),
    contributionMarginPct: round2((contribution / priceUsd) * 100),
  }
}

export function simulate2027SoloTeam({
  monthlyVisits = [2500, 3800, 5600, 7900, 10600, 13800, 17200, 20800, 24400, 28000, 31600, 35200],
  visitToTrialRate = 0.082,
  trialToSoloRate = 0.215,
  visitToDirectTeamRate = 0.0029,
  soloMonthlyChurn = 0.042,
  teamMonthlyChurn = 0.02,
  soloToTeamMonthlyExpansion = 0.022,
  midMonthBillingDeferredFraction = 0.25, // average portion of new/renewed monthly billing deferred into next month
  soloAcquisitionCacUsd = 34,
  teamAcquisitionCacUsd = 165,
  soloSupportMinutes = modelConstants.soloSupportMinutesWithSelfServeAudit,
  teamSupportMinutes = modelConstants.teamSupportMinutesWithMonthlyReview,
} = {}) {
  const soloUnit = computeTierUnitEconomics(
    modelConstants.soloPriceUsd,
    modelConstants.soloInfraUsd,
    soloSupportMinutes,
  )
  const teamUnit = computeTierUnitEconomics(
    modelConstants.teamPriceUsd,
    modelConstants.teamInfraUsd,
    teamSupportMinutes,
  )

  let activeSolo = 0
  let activeTeam = 0
  let deferredBalance = 0
  let cumulativeCash = 0

  const months = []
  let totalRecognizedRevenue = 0
  let totalGrossBillingsNetRefunds = 0
  let totalVariableCosts = 0
  let totalAcquisitionSpend = 0
  let totalFixedOps = 0
  let minCumulativeCash = 0

  for (let m = 0; m < 12; m++) {
    const visits = monthlyVisits[m]
    const trials = Math.round(visits * visitToTrialRate)
    const newSolo = Math.round(trials * trialToSoloRate)
    const newTeam = Math.round(visits * visitToDirectTeamRate)

    const churnedSolo = Math.round(activeSolo * soloMonthlyChurn)
    const churnedTeam = Math.round(activeTeam * teamMonthlyChurn)
    const expandedToTeam = Math.round(Math.max(0, activeSolo - churnedSolo) * soloToTeamMonthlyExpansion)

    activeSolo = Math.max(0, activeSolo - churnedSolo - expandedToTeam + newSolo)
    activeTeam = Math.max(0, activeTeam - churnedTeam + expandedToTeam + newTeam)

    // Gross monthly billings net of 1.8% refund reserve
    const grossBillings = activeSolo * modelConstants.soloPriceUsd + activeTeam * modelConstants.teamPriceUsd
    const netBillings = round2(grossBillings * (1 - modelConstants.refundReservePct))

    // Double-entry deferred revenue reconciliation:
    // Prior month's deferred balance is recognized in full this month, while midMonthBillingDeferredFraction
    // of this month's net billings carries into next month's deferred balance (in Dec, into Jan 2028!).
    const openingDeferred = deferredBalance
    const endingDeferred = round2(netBillings * midMonthBillingDeferredFraction)
    const recognizedRevenue = round2(openingDeferred + netBillings - endingDeferred)
    deferredBalance = endingDeferred

    const stripeFees = round2(
      activeSolo * (modelConstants.soloPriceUsd * modelConstants.stripePctFee + modelConstants.stripeFixedFeeUsd) +
        activeTeam * (modelConstants.teamPriceUsd * modelConstants.stripePctFee + modelConstants.stripeFixedFeeUsd),
    )
    const infraAndSupport = round2(
      activeSolo * (soloUnit.infraUsd + soloUnit.supportCost) +
        activeTeam * (teamUnit.infraUsd + teamUnit.supportCost),
    )
    const variableCosts = round2(stripeFees + infraAndSupport)
    const acquisitionSpend = round2(newSolo * soloAcquisitionCacUsd + newTeam * teamAcquisitionCacUsd)
    const fixedOps = modelConstants.fixedTeamOpsMonthlyUsd[m]

    const operatingProfit = round2(recognizedRevenue - variableCosts - acquisitionSpend - fixedOps)
    const monthlyNetCashflow = round2(netBillings - variableCosts - acquisitionSpend - fixedOps)
    cumulativeCash = round2(cumulativeCash + monthlyNetCashflow)
    if (cumulativeCash < minCumulativeCash) minCumulativeCash = cumulativeCash

    totalRecognizedRevenue = round2(totalRecognizedRevenue + recognizedRevenue)
    totalGrossBillingsNetRefunds = round2(totalGrossBillingsNetRefunds + netBillings)
    totalVariableCosts = round2(totalVariableCosts + variableCosts)
    totalAcquisitionSpend = round2(totalAcquisitionSpend + acquisitionSpend)
    totalFixedOps = round2(totalFixedOps + fixedOps)

    const totalAccounts = activeSolo + activeTeam
    const blendedArpu = totalAccounts > 0 ? round2(grossBillings / totalAccounts) : 0

    months.push({
      month: `2027-${String(m + 1).padStart(2, '0')}`,
      visits,
      trials,
      newSolo,
      newTeam,
      expandedToTeam,
      activeSolo,
      activeTeam,
      totalAccounts,
      teamSharePct: totalAccounts ? round2((activeTeam / totalAccounts) * 100) : 0,
      blendedArpuUsd: blendedArpu,
      netBillingsUsd: netBillings,
      openingDeferredUsd: openingDeferred,
      recognizedRevenueUsd: recognizedRevenue,
      endingDeferredUsd: endingDeferred,
      operatingProfitUsd: operatingProfit,
      cumulativeCashUsd: cumulativeCash,
    })
  }

  // Strict double-entry accounting check across full year 2027:
  // 0 (Jan 1 opening deferred) + netBillings - recognizedRevenue === Dec 31 endingDeferred (carried to 2028)
  const accountingDelta = Math.abs(totalGrossBillingsNetRefunds - totalRecognizedRevenue - deferredBalance)
  assert.ok(accountingDelta < 0.05, `Double-entry deferred mismatch: ${accountingDelta}`)

  const totalOperatingSurplus = round2(
    totalRecognizedRevenue - totalVariableCosts - totalAcquisitionSpend - totalFixedOps,
  )

  return {
    units: { solo: soloUnit, team: teamUnit },
    months,
    summary: {
      orderOneWeek: '2027-W01 (Solo $39 self-serve beachhead)',
      newAgent499Accounts: 0,
      totalVisits: monthlyVisits.reduce((a, b) => a + b, 0),
      decActiveSolo: activeSolo,
      decActiveTeam: activeTeam,
      decTotalPaying: activeSolo + activeTeam,
      decArrRunRateUsd: round2((activeSolo * 39 + activeTeam * 199) * 12),
      recognizedRevenue2027Usd: totalRecognizedRevenue,
      deferredTo2028Usd: deferredBalance,
      grossBillingsNetRefundsUsd: totalGrossBillingsNetRefunds,
      variableCostsUsd: totalVariableCosts,
      acquisitionSpendUsd: totalAcquisitionSpend,
      fixedOpsUsd: totalFixedOps,
      operatingSurplus2027Usd: totalOperatingSurplus,
      maxWorkingCapitalGapUsd: round2(Math.abs(minCumulativeCash)),
      endingCashSurplusUsd: cumulativeCash,
    },
  }
}

export const baseline2027 = simulate2027SoloTeam()
export const bloatedSupportStress2027 = simulate2027SoloTeam({
  trialToSoloRate: 0.135, // lower trial-to-paid without 7-day attribution & TCO proof
  soloSupportMinutes: 18, // without self-serve Buyer Audit & sync
  soloMonthlyChurn: 0.085, // without embedded shortlinks, MCP & routine
  soloToTeamMonthlyExpansion: 0.006,
})

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(baseline2027.summary.newAgent499Accounts, 0)
  assert.ok(
    baseline2027.summary.recognizedRevenue2027Usd >= 1_000_000,
    `Expected >= $1,000,000 recognized 2027 revenue, got ${baseline2027.summary.recognizedRevenue2027Usd}`,
  )
  assert.ok(
    baseline2027.summary.operatingSurplus2027Usd >= 180_000,
    `Expected >= $180,000 operating surplus, got ${baseline2027.summary.operatingSurplus2027Usd}`,
  )
  console.log('=== ShareX v0.4.1 2027 Realistic Cohort Model (Solo $39 + Team $199, 0 × $499) ===')
  console.table([baseline2027.units.solo, baseline2027.units.team])
  console.table(
    baseline2027.months.map((m) => ({
      month: m.month,
      visits: m.visits,
      trials: m.trials,
      activeSolo: m.activeSolo,
      activeTeam: m.activeTeam,
      teamPct: m.teamSharePct + '%',
      arpu: '$' + m.blendedArpuUsd,
      recognized: '$' + Math.round(m.recognizedRevenueUsd).toLocaleString('en-US'),
      deferred: '$' + Math.round(m.endingDeferredUsd).toLocaleString('en-US'),
      opProfit: '$' + Math.round(m.operatingProfitUsd).toLocaleString('en-US'),
    })),
  )
  console.log('2027 Summary (Self-Serve Buyer Flywheel):', baseline2027.summary)
  console.log('2027 Counterfactual (High Support 18m + No Flywheel Churn 8.5%):', {
    recognizedRevenue2027Usd: bloatedSupportStress2027.summary.recognizedRevenue2027Usd,
    operatingSurplus2027Usd: bloatedSupportStress2027.summary.operatingSurplus2027Usd,
  })
}
