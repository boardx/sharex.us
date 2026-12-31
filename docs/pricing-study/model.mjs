// Offline sensitivity analysis only. No user data, billing or production configuration.
// Run with node docs/pricing-study/model.mjs
import assert from 'node:assert/strict'
import { assumptions, forecast, plans, results } from '../../scripts/forecast.mjs'

const [solo, team, platform] = plans
const baseline = results[0]
const { refunds, processing, supportHourly } = assumptions
const perMinute = supportHourly / 60
const netRate = 1 - refunds - processing
const round = (n) => Math.round(n * 100) / 100
const pct = (ratio) => round(100 * ratio)
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, String(a) + ' != ' + b)

function unit(price, extraMinutes = 0) {
  const service = solo.supportHours * supportHourly + extraMinutes * perMinute
  const contribution = price * netRate - solo.infra - service
  return {
    price,
    extraMinutes,
    contribution: round(contribution),
    marginPct: pct(contribution / price),
    monthsToRecoverCAC: contribution > 0 ? round(solo.baseCAC / contribution) : null,
    moreAccountsPct: contribution > 0 ? pct(baseline.units[0].contribution / contribution - 1) : null,
    minutesAt70Pct: round(((netRate - 0.7) * price - solo.infra) / perMinute),
  }
}

// Move the specified share of the original $499 and $199 demand to Solo.
// All three historical planning funnels convert 1% of visits to paid workspaces.
// The original acquisition budget stays fixed in operatingFixedSpend. Show the
// optimistic case with lower acquisition cost on moved demand separately.
function scenario(price, platformShare, teamShare = 1, soloExtraMinutes = 0) {
  assert.ok([platformShare, teamShare].every((x) => x >= 0 && x <= 1))
  const moved = platform.janVisits * (1 - platformShare) + team.janVisits * (1 - teamShare)
  const next = [
    {
      ...solo,
      price,
      janVisits: solo.janVisits + moved,
      supportHours: solo.supportHours + soloExtraMinutes / 60,
    },
    { ...team, janVisits: team.janVisits * teamShare },
    { ...platform, janVisits: platform.janVisits * platformShare },
  ]
  const { summary, units } = forecast(baseline.scenario, next)
  close(summary.visits, baseline.summary.visits)
  close(summary.paying, baseline.summary.paying)
  const operatingFixedSpend = summary.contribution - baseline.summary.acquisition - summary.fixed
  const gap = Math.max(0, 1_000_000 - summary.revenue)
  return {
    price,
    teamShare,
    platformShare,
    soloExtraMinutes,
    revenue: Math.round(summary.revenue),
    operatingFixedSpend: Math.round(operatingFixedSpend),
    operatingRepricedCAC: Math.round(summary.operating),
    soloLiftToMillionPct: pct(gap / units[0].revenue),
  }
}

// Qwen3.8-27b list price, USD per million tokens. These are scenarios, not metered invoices.
function tokenCost(input, output, runs = 600) {
  return round((runs * (input * 0.45 + output * 3.2)) / 1_000_000)
}

const byPrice = [19, 29, 39, 49].map((p) => unit(p))
const byPlan = [39, 29].flatMap((price) => [1, 0.5, 0].map((share) => scenario(price, share)))
const sensitivity = [scenario(39, 0, 0.5), scenario(39, 0, 1, 5), scenario(39, 0, 1, 15)]
assert.equal(byPlan[0].revenue, Math.round(baseline.summary.revenue))
assert.equal(byPlan[0].operatingFixedSpend, Math.round(baseline.summary.operating))
assert.equal(byPrice[2].contribution, round(baseline.units[0].contribution))
assert.equal(unit(39, 15).contribution, 21.06)
assert.equal(byPlan[2].operatingRepricedCAC - byPlan[2].operatingFixedSpend, 121680)
console.log('Solo · 单户月贡献与持平所需付费户增幅，基准 $39，美元')
console.table([...byPrice, unit(39, 5), unit(39, 15)])
console.log('2027 情景 · 订阅收入与税前经营盈余，固定获客支出及随套餐重估两种口径，美元')
console.table([...byPlan, ...sensitivity])
console.log({
  originalAcquisition: baseline.summary.acquisition,
  originalFixed: baseline.summary.fixed,
  originalPlatformShareOfRevenuePct: pct(baseline.units[2].revenue / baseline.summary.revenue),
  originalPlatformShareOfNewAccountsPct: pct(baseline.units[2].paying / baseline.summary.paying),
  soloPriceCutRevenueBreakEvenPct: pct(39 / 29 - 1),
  soloMonthlyModelCost: [tokenCost(1500, 500), tokenCost(3000, 2320)],
})
