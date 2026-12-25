// Shared model for the CLI and the offline planning page.
function verify(condition, message = 'Model invariant failed') {
  if (!condition) throw new Error(message)
}
const plans = [
  {
    name: 'Solo',
    price: 39,
    annualMonths: 10,
    janVisits: 2500,
    activation: 0.5,
    win: 0.2,
    churn: 0.05,
    baseCAC: 70,
    salesHours: 0.02,
    supportHours: 0.1,
    infra: 3,
  },
  {
    name: 'Team',
    price: 199,
    annualMonths: 10,
    janVisits: 800,
    activation: 0.4,
    win: 0.25,
    churn: 0.03,
    baseCAC: 320,
    salesHours: 0.4,
    supportHours: 0.5,
    infra: 12,
  },
  {
    name: 'Agent API',
    price: 499,
    annualMonths: 10,
    janVisits: 200,
    activation: 0.5,
    win: 0.2,
    churn: 0.02,
    baseCAC: 850,
    salesHours: 1,
    supportHours: 1.5,
    infra: 45,
  },
]
const assumptions = {
  trial: 0.1,
  refunds: 0.02,
  processing: 0.04,
  supportHourly: 36,
  hoursPerPerson: 120,
  reserve: 0.25, // Planning buffer only. No tax rate or net profit is assumed.
}
const target = {
  name: '订阅收入目标',
  demand: 1,
  activationFactor: 1,
  winFactor: 1,
  extraChurn: 0,
  fixed: 18_000,
  salesPeople: null,
  withoutAPI: false,
  delay: 0,
  annualShare: 0,
  upgradeRate: 0,
  salesEfficiency: 1,
  cacFactor: 1,
}
const sum = (rows, fn) => rows.reduce((n, item) => n + fn(item), 0)
const total = (rows, key) => sum(rows, (r) => r[key])
const close = (a, b) => verify(Math.abs(a - b) < 1e-4, `${a} != ${b}`)
const { trial, refunds, processing, supportHourly, hoursPerPerson, reserve } = assumptions

function forecast(scenario, pricing = plans) {
  const {
    demand,
    activationFactor,
    winFactor,
    extraChurn,
    fixed,
    salesPeople,
    withoutAPI,
    annualShare = 0,
    upgradeRate = 0,
    salesEfficiency = 1,
    cacFactor = 1,
  } = scenario
  verify(annualShare >= 0 && annualShare <= 1, 'Invalid annualShare')
  verify(upgradeRate >= 0 && upgradeRate <= 0.3, 'Invalid upgradeRate')
  verify(salesEfficiency > 0 && cacFactor > 0, 'Invalid efficiency factors')
  const tiers = pricing.filter((p) => !withoutAPI || p.name !== 'Agent API')
  const rows = []
  let cumulativeRevenue = 0
  let cashBalance = 0
  for (let month = 1; month <= 12; month++) {
    // Demand grows linearly from launch. Costs are committed per qualified visit.
    const leads = tiers.map((p) => {
      const visits = Math.max(0, month - scenario.delay) * p.janVisits * demand
      const trials = visits * trial
      const activated = trials * p.activation * activationFactor
      const acquisition = trials * p.activation * p.win * p.baseCAC * cacFactor
      return {
        visits,
        trials,
        activated,
        acquisition,
        salesHours: activated * p.salesHours * salesEfficiency,
      }
    })
    const salesHours = total(leads, 'salesHours')
    // When staff are capped, assume the same share of each tier can be served.
    const coverage =
      salesPeople === null || salesHours === 0 ? 1 : Math.min(1, (salesPeople * hoursPerPerson) / salesHours)

    // Compute surviving monthly accounts and tier upgrades (Solo -> Team -> Agent API).
    const prevBreakdown = rows.at(-1)?.breakdown
    const survivingMonthly = tiers.map((p, i) => {
      const openingM = prevBreakdown?.[i].activeMonthly ?? 0
      const churnRate = Math.min(1, Math.max(0, p.churn + extraChurn))
      const churned = openingM * churnRate
      return { openingM, churned, afterChurn: openingM - churned }
    })
    const upgradedOut = tiers.map((_, i) =>
      i < tiers.length - 1 ? survivingMonthly[i].afterChurn * (i === 0 ? upgradeRate : upgradeRate * 0.6) : 0,
    )

    const breakdown = tiers.map((p, i) => {
      const { visits, trials, activated } = leads[i]
      const paying = activated * p.win * winFactor * coverage
      const payingAnnual = paying * annualShare
      const payingMonthly = paying - payingAnnual
      const { openingM, churned, afterChurn } = survivingMonthly[i]
      const upgradedIn = i > 0 ? upgradedOut[i - 1] : 0
      const activeMonthly = afterChurn - upgradedOut[i] + upgradedIn + payingMonthly
      const openingA = prevBreakdown?.[i].activeAnnual ?? 0
      const activeAnnual = openingA + payingAnnual
      const opening = openingM + openingA
      const active = activeMonthly + activeAnnual
      const deliveredMonthly = (openingM + activeMonthly) / 2
      const deliveredAnnual = (openingA + activeAnnual) / 2
      const delivered = deliveredMonthly + deliveredAnnual
      const annualMonths = p.annualMonths ?? 10
      const annualMonthlyEq = (p.price * annualMonths) / 12
      const mrr = activeMonthly * p.price + activeAnnual * annualMonthlyEq
      const grossBillings = activeMonthly * p.price + payingAnnual * p.price * annualMonths
      const revenue = (deliveredMonthly * p.price + deliveredAnnual * annualMonthlyEq) * (1 - refunds)
      const receipts = grossBillings * (1 - refunds)
      const supportHours = delivered * p.supportHours
      const contribution = revenue - delivered * p.infra - supportHours * supportHourly - grossBillings * processing
      verify(visits >= trials && trials >= activated && activated >= paying && paying >= 0)
      verify(churned >= 0 && churned <= openingM + 1e-9)
      verify(activeMonthly >= -1e-9 && activeAnnual >= -1e-9)
      return {
        name: p.name,
        ...leads[i],
        paying,
        payingMonthly,
        payingAnnual,
        upgradedIn,
        upgradedOut: upgradedOut[i],
        churned,
        activeMonthly,
        activeAnnual,
        active,
        mrr,
        revenue,
        receipts,
        supportHours,
        contribution,
      }
    })
    close(total(breakdown, 'upgradedIn'), total(breakdown, 'upgradedOut'))
    const tally = (key) => total(breakdown, key)
    const revenue = tally('revenue')
    const operating = tally('contribution') - tally('acquisition') - fixed
    cumulativeRevenue += revenue
    cashBalance += operating + tally('receipts') - revenue
    rows.push({
      month,
      breakdown,
      visits: tally('visits'),
      trials: tally('trials'),
      activated: tally('activated'),
      paying: tally('paying'),
      payingAnnual: tally('payingAnnual'),
      upgraded: tally('upgradedIn'),
      churned: tally('churned'),
      active: tally('active'),
      mrr: tally('mrr'),
      revenue,
      cumulativeRevenue,
      receipts: tally('receipts'),
      acquisition: tally('acquisition'),
      contribution: tally('contribution'),
      operating,
      cashBalance,
      coverage,
      salesHours,
      supportHours: tally('supportHours'),
    })
  }

  const end = rows.at(-1)
  let expectedDeferred = 0
  const units = tiers.map((p, i) => {
    const detail = rows.map((r) => r.breakdown[i])
    const churn = Math.min(1, Math.max(0, p.churn + extraChurn))
    // Reconcile the monthly roll-forward including upgrades and annual cohorts.
    close(
      total(detail, 'paying') + total(detail, 'upgradedIn') - total(detail, 'upgradedOut') - total(detail, 'churned'),
      detail.at(-1).active,
    )
    if (upgradeRate === 0 && annualShare === 0) {
      close(
        detail.reduce((n, r, j) => n + r.paying * (1 - churn) ** (11 - j), 0),
        detail.at(-1).active,
      )
    }
    const annualMonths = p.annualMonths ?? 10
    const monthlyDeferred = (detail.at(-1).activeMonthly * p.price * (1 - refunds)) / 2
    const annualDeferred = detail.reduce(
      (n, r, idx) => n + r.payingAnnual * ((idx + 1 - 0.5) / 12) * p.price * annualMonths * (1 - refunds),
      0,
    )
    expectedDeferred += monthlyDeferred + annualDeferred

    const paying = total(detail, 'paying')
    const cac = paying ? total(detail, 'acquisition') / paying : null
    const contribution = p.price * (1 - refunds - processing) - p.supportHours * supportHourly - p.infra
    return {
      name: p.name,
      paying,
      active: detail.at(-1).active,
      revenue: total(detail, 'revenue'),
      cac,
      contribution,
      simplePaybackMonths: contribution > 0 && cac !== null ? cac / contribution : null,
      retention12: annualShare * 1 + (1 - annualShare) * (1 - churn) ** 12,
      contribution12: contribution * (churn ? (1 - (1 - churn) ** 12) / churn : 12),
    }
  })
  const receipts = total(rows, 'receipts')
  const operating = total(rows, 'operating')
  const summary = {
    visits: total(rows, 'visits'),
    trials: total(rows, 'trials'),
    activated: total(rows, 'activated'),
    paying: total(rows, 'paying'),
    payingAnnual: total(rows, 'payingAnnual'),
    upgraded: total(rows, 'upgraded'),
    active: end.active,
    mrr: end.mrr,
    arr: end.mrr * 12,
    revenue: cumulativeRevenue,
    receipts,
    deferred: receipts - cumulativeRevenue,
    contribution: total(rows, 'contribution'),
    acquisition: total(rows, 'acquisition'),
    fixed: 12 * fixed,
    operating,
    afterReserve: operating - Math.max(0, operating) * reserve,
    maxCashGap: Math.max(0, ...rows.map((r) => -r.cashBalance)),
    salesNeeded: Math.ceil(Math.max(...rows.map((r) => r.salesHours)) / hoursPerPerson),
    supportNeeded: Math.ceil(Math.max(...rows.map((r) => r.supportHours)) / hoursPerPerson),
  }
  close(summary.deferred, expectedDeferred)
  close(summary.contribution - summary.acquisition - summary.fixed, operating)
  close(end.cashBalance, operating + summary.deferred)
  return { scenario, units, summary, rows }
}

// Scan in 0.1× increments. This is a stress test of the required scale, not a forecast.
function profitCase() {
  for (let step = 10; step <= 500; step++) {
    const candidate = forecast({ ...target, name: '百万盈余压力测试', fixed: 50_000, demand: step / 10 })
    if (candidate.summary.afterReserve >= 1_000_000) return candidate
  }
  throw new Error('当前假设即使放大 50 倍仍未达到留储备后 100 万美元目标')
}
const results = [
  forecast(target),
  forecast({
    ...target,
    name: '低增长',
    demand: 0.75,
    activationFactor: 0.8,
    winFactor: 0.75,
    extraChurn: 0.02,
  }),
  forecast({ ...target, name: '仅一人售前', salesPeople: 1 }),
  forecast({ ...target, name: '暂缓 Agent API 销售', withoutAPI: true }),
  forecast({ ...target, name: '销售推迟一个月', delay: 1 }),
  profitCase(),
  forecast({
    ...target,
    name: '年付预收零缺口百万路径',
    demand: 1.04,
    annualShare: 0.45,
  }),
  forecast({
    ...target,
    name: 'PLG 阶梯增购百万路径',
    demand: 0.88,
    upgradeRate: 0.03,
  }),
  forecast({
    ...target,
    name: '精益双人高效百万路径',
    demand: 0.96,
    salesPeople: 2,
    salesEfficiency: 0.55,
    annualShare: 0.35,
    upgradeRate: 0.02,
  }),
  forecast({
    ...target,
    name: '伙伴分销低 CAC 百万路径',
    demand: 0.85,
    activationFactor: 1.12,
    winFactor: 1.15,
    cacFactor: 0.8,
    annualShare: 0.25,
  }),
]

export { plans, assumptions, results, forecast }
