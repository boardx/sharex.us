// ShareX operator metrics only. No workspace content, personal fields or customer transaction amounts.
import { plans, assumptions, results } from './forecast.mjs'

const day = 86400000
const start = Date.UTC(2027, 0, 1)
const end = Date.UTC(2028, 0, 1)
const target = 1_000_000
const ids = ['Solo', 'Team', 'Agent']
const { trial, refunds, supportHourly, processing } = assumptions
const fixed = results[0].scenario.fixed
const rounded = (n) => Math.round(n * 100) / 100
const sum = (list, key) => list.reduce((s, row) => s + row[key], 0)
const count = (condition) => 'COUNT(CASE WHEN ' + condition + ' THEN 1 END)'

// Freeze all aggregate windows at the database clock within one read-only statement.
export const snapshotSQL = `
WITH clock(t) AS (SELECT unixepoch('now') * 1000),
pool AS (
 SELECT m.plan, m.cancel_end, m.status, m.paid_until,
   m.subscription IS NOT NULL AS subscribed,
   m.subscription IS NOT NULL AND m.status='active' AND m.paid_until>t AS paid,
   m.checkout_id IS NOT NULL AND m.checkout_until>t AS pending,
   m.joined>t-${7 * day} AS fresh,
   m.joined BETWEEN t-${28 * day} AND t-${7 * day} AS cohort,
   CASE WHEN m.joined BETWEEN t-${28 * day} AND t-${7 * day} THEN EXISTS(
     SELECT 1 FROM posts p WHERE p.workspace=m.workspace
       AND p.status IN ('done','sent') AND trim(p.destination)<>''
   ) ELSE 0 END AS tracked
 FROM members m CROSS JOIN clock WHERE m.joined<=t
   AND (m.source_post IS NOT 'internal:checkout-qa' OR m.subscription IS NOT NULL)
)
SELECT (SELECT t FROM clock) AS asOf,
 ${count('fresh')} AS fresh,
 ${count('cohort')} AS cohort,
 ${count('tracked')} AS tracked,
 ${count('cohort AND paid')} AS paid,
 ${count('tracked AND paid')} AS both,
 ${count('pending')} AS pending,
 ${count("subscribed AND status='past_due'")} AS pastDue,
 ${count("subscribed AND status='active' AND paid_until<=(SELECT t FROM clock)")} AS stale,
 ${count("paid AND (plan IS NULL OR plan NOT IN ('Solo','Team','Agent'))")} AS unmatched,
 (SELECT COUNT(*) FROM support_requests WHERE resolved IS NULL) AS support,
 ${ids
   .map(
     (id) => `${count(`paid AND plan='${id}'`)} AS paid${id},
 ${count(`paid AND plan='${id}' AND cancel_end<>0`)} AS cancel${id}`,
   )
   .join(',\n ')}
FROM pool`

export const demo = {
  asOf: Date.UTC(2027, 6, 1),
  fresh: 91,
  cohort: 178,
  tracked: 55,
  paid: 14,
  both: 12,
  pending: 1,
  pastDue: 2,
  stale: 0,
  unmatched: 0,
  support: 2,
  paidSolo: 135,
  cancelSolo: 3,
  paidTeam: 51,
  cancelTeam: 2,
  paidAgent: 12,
  cancelAgent: 0,
}

// Fluid model for solving the scale, then round each monthly tier up to whole signups.
// Existing contracts marked for cancellation are excluded from all future service.
function project(tiers, asOf, scale, integral = false) {
  const schedule = []
  const opening = tiers.map((t) => t.paid - t.cancel)
  for (let index = 0; index < 12; index++) {
    const month = index + 1
    const from = Date.UTC(2027, index, 1)
    const to = Date.UTC(2027, month, 1)
    if (to <= asOf) continue
    const fraction = (to - Math.max(asOf, from)) / (to - from)
    const joinFraction = Math.max(0, to - Math.max(from, asOf + 7 * day)) / (to - from)
    const row = {
      month,
      fraction,
      joinFraction,
      byTier: [],
      newSales: 0,
      visits: 0,
      trials: 0,
      activations: 0,
      revenue: 0,
      acquisition: 0,
      salesHours: 0,
      supportHours: 0,
      operating: -fixed * fraction,
    }
    for (const [i, p] of plans.entries()) {
      const volume = month * p.janVisits * trial * p.activation * p.win * scale * joinFraction
      const joined = integral ? Math.ceil(volume) : volume
      const retained = opening[i] * (1 - p.churn) ** fraction
      const delivered = ((opening[i] + retained) * fraction) / 2 + (joined * joinFraction) / 2
      const revenue = delivered * p.price * (1 - refunds)
      const acquisition = joined * p.baseCAC
      const variable =
        delivered * (p.infra + p.supportHours * supportHourly) +
        (retained * fraction + joined) * p.price * processing
      opening[i] = retained + joined
      row.byTier.push(joined)
      row.newSales += joined
      row.activations += joined / p.win
      row.trials += joined / (p.win * p.activation)
      row.visits += joined / (p.win * p.activation * trial)
      row.salesHours += (joined / p.win) * p.salesHours
      row.supportHours += delivered * p.supportHours
      row.revenue += revenue
      row.acquisition += acquisition
      row.operating += revenue - acquisition - variable
    }
    for (const key of ['trials', 'visits', 'activations']) row[key] = Math.ceil(row[key] - 1e-7)
    schedule.push(row)
  }
  return schedule
}

function priorities({ phase, earned, funnel: f, risk, atRiskMRR, scale, limits, operating }) {
  const actions = []
  if (earned === null && phase !== 'before')
    actions.push('财务先核对截至快照时按服务期确认的 2027 年净订阅收入，再填 --earned。')
  if (risk.unmatched + risk.stale > 0)
    actions.push('技术核对订阅档位、到期时间和回调同步，修正前暂停以 MRR 做决策。')
  if (atRiskMRR > 0 || risk.pastDue || risk.support)
    actions.push('客户成功核对到期取消、欠费及未结工单，优先解决续费阻碍。')
  if (risk.pending) actions.push('销售核对待确认结账，保留原会话，避免重复订购。')
  if (phase === 'closed') actions.push('财务完成全年对账，复盘缺口与流失原因，停止推演 2027 增量。')
  else if (phase === 'reached') actions.push('财务复核退款和递延，客户成功转向续订，停止按差额加码。')
  else if (scale === null) actions.push('新增窗口不足 7 天。核对在途订单与履约日期，禁止提前计入次年服务。')
  else if (!scale) actions.push('预计存量可覆盖差额。优先核对实际履约与续订，暂缓新增投放。')
  else {
    if (f.cohort < 20) actions.push('市场用主动报名和获授权的伙伴介绍补足 20 家成熟样本，按来源分组。')
    else if (f.tracked / f.cohort < 0.4)
      actions.push('产品先复测首帖引导和落地页，再检查下一批带链接交付率能否达到 40%。')
    else if (f.both / f.tracked < 0.2)
      actions.push('销售访谈有交付但未付费的自愿用户，单独验证报价和首个价值点。')
    else actions.push('增长负责人复验第二批样本，核对首单与 30 日留存后再比较渠道。')
    if (limits.some((x) => x.exceeded) || operating < 0)
      actions.push('战略暂停扩投。先补齐缺口或降低获客成本，复算剩余期收支。')
    else if (limits.some((x) => x.cap === null))
      actions.push('运营补齐获客预算、售前与支持工时上限后再评估投入。')
  }
  return actions
}

export function growthReport(s, options = {}) {
  if (
    !s ||
    !Object.keys(demo).every((key) => Number.isSafeInteger(s[key]) && s[key] >= 0) ||
    !Number.isFinite(new Date(s.asOf).getTime()) ||
    ids.some((id) => s['cancel' + id] > s['paid' + id]) ||
    s.both > Math.min(s.tracked, s.paid) ||
    s.tracked + s.paid - s.both > s.cohort
  )
    throw Error('D1 汇总不完整或计数冲突')
  const { asOf, fresh, cohort, tracked, paid, both, pending, pastDue, stale, unmatched, support } = s
  for (const key of ['earned', 'budget', 'sales', 'support']) {
    const n = options[key]
    if (n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1e10 || rounded(n) !== n))
      throw Error('金额及工时需为非负数，最多两位小数')
  }
  const earned = options.earned ?? null
  if (asOf < start && earned > 0) throw Error('尚未进入 2027，不能录入该年正收入')
  const phase = asOf < start ? 'before' : earned >= target ? 'reached' : asOf >= end ? 'closed' : 'during'
  const gap = earned === null ? null : rounded(Math.max(0, target - earned))
  const tiers = ids.map((id, i) => ({
    id,
    price: plans[i].price,
    paid: s['paid' + id],
    cancel: s['cancel' + id],
    mrr: s['paid' + id] * plans[i].price,
    risk: s['cancel' + id] * plans[i].price,
  }))
  const mrr = sum(tiers, 'mrr')
  const atRiskMRR = sum(tiers, 'risk')
  const existing = sum(project(tiers, asOf, 0), 'revenue')
  const delta = sum(project(tiers, asOf, 1), 'revenue') - existing
  const needed = Math.max(0, (gap ?? target) - existing)
  const scale = needed === 0 ? 0 : delta > 0 ? needed / delta : null
  const schedule = project(tiers, asOf, scale ?? 0, true)
  const acquisition = sum(schedule, 'acquisition')
  const peak = (key) => Math.max(0, ...schedule.map((x) => Math.ceil(x[key] / x.fraction)))
  const limits = [
    ['获客预算（美元）', acquisition, options.budget],
    ['月售前工时', peak('salesHours'), options.sales],
    ['月支持工时', peak('supportHours'), options.support],
  ].map(([name, required, cap]) => ({
    name,
    required,
    cap: cap ?? null,
    exceeded: cap !== undefined && required > cap,
  }))
  const report = {
    asOf,
    phase,
    target,
    earned,
    gap,
    mrr,
    atRiskMRR,
    coreMRR: mrr - atRiskMRR,
    tiers,
    funnel: { fresh, cohort, tracked, paid, both },
    risk: { pending, pastDue, stale, unmatched, support },
    existing: rounded(existing),
    scale,
    schedule,
    acquisition,
    limits,
    forecast: rounded(sum(schedule, 'revenue')),
    operating: rounded(sum(schedule, 'operating')),
  }
  return { ...report, actions: priorities(report) }
}
