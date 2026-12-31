// Internal operator report. The only DB command is an aggregate SELECT.
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { demo, growthReport, snapshotSQL } from './growth-model.mjs'

function snapshot(local) {
  const database = local ? '--local' : '--remote'
  try {
    const raw = execFileSync(
      'node_modules/.bin/wrangler',
      ['d1', 'execute', 'DB', database, '--json', '--command', snapshotSQL],
      {
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
        stdio: 'pipe',
        encoding: 'utf8',
        timeout: 45000,
      },
    )
    const rows = JSON.parse(raw)
    if (rows.length === 1 && rows[0].success && rows[0].results.length === 1) return rows[0].results[0]
  } catch {
    // Wrangler may include account details in its diagnostics. Never echo them into this report.
  }
  throw Error('无法读取 D1 经营汇总。请核对 Wrangler 权限及 0005 迁移。')
}

const money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const pct = (n, total) => (total ? ((100 * n) / total).toFixed(1) + '%' : '无样本')
const phases = { before: '开年前筹备', during: '年内推进', closed: '年度结束', reached: '已录入收入达到目标' }
function show(r) {
  const f = r.funnel,
    k = r.risk
  const known = r.earned === null ? '尚未核对，实际缺口未知' : money(r.earned) + '，距目标 ' + money(r.gap)
  console.log(`ShareX · ${r.source} · ${new Date(r.asOf).toISOString()} · ${phases[r.phase]}`)
  console.log(`2027 订阅服务收入目标 ${money(r.target)}，人工核对金额 ${known}`)
  console.log(
    `月付 MRR 估计 ${money(r.mrr)}，含到期取消 ${money(r.atRiskMRR)}，可续存量 ${money(r.coreMRR)}。不可充当年收入。`,
  )
  console.log(r.tiers.map((t) => `${t.id} 已付 ${t.paid} 户，待取消 ${t.cancel} 户`).join('  ·  '))
  console.log(
    `近 7 天新试用 ${f.fresh} 户。注册满 7 至 28 天的 ${f.cohort} 户中，带链接交付 ${f.tracked} 户（${pct(f.tracked, f.cohort)}），当前已付 ${f.paid} 户（${pct(f.paid, f.cohort)}）。`,
  )
  console.log(
    `交付且当前已付 ${f.both} 户，占交付 ${pct(f.both, f.tracked)}。仅为激活和转化代理指标，需另查真实发布与结算。`,
  )
  console.log(
    `待结账 ${k.pending}，欠费 ${k.pastDue}，状态过期 ${k.stale}，未知套餐 ${k.unmatched}，未结工单 ${k.support}。`,
  )
  if (r.schedule.length) {
    console.log(
      '\n剩余期倒推 · ' +
        (r.gap === null ? '按年内已确认收入为零的假设演算' : '按人工录入金额演算') +
        ' · 7 天获客准备期',
    )
    console.log(
      `未来存量收入估计 ${money(r.existing)}，含新签合计 ${money(r.forecast)}，剩余期税前经营盈余估计 ${money(r.operating)}。`,
    )
    console.table(
      r.schedule.map((m) => ({
        月: m.month,
        有效访问: m.visits,
        试用: m.trials,
        激活: m.activations,
        Solo: m.byTier[0],
        Team: m.byTier[1],
        Agent: m.byTier[2],
        新签: m.newSales,
        获客美元: m.acquisition,
        收入美元: Math.round(m.revenue),
      })),
    )
    for (const { name, required, cap, exceeded } of r.limits)
      console.log(
        `${name}需要 ${required}，${cap === null ? '未填上限' : exceeded ? '超上限 ' + (required - cap).toFixed(2) : '上限 ' + cap + '，模型内可覆盖'}`,
      )
  }
  console.log('\n优先行动')
  for (const action of r.actions) console.log('• ' + action)
}
function main() {
  const flag = { type: 'boolean' },
    number = { type: 'string' }
  const { values: v } = parseArgs({
    options: {
      demo: flag,
      local: flag,
      json: flag,
      earned: number,
      budget: number,
      sales: number,
      support: number,
    },
  })
  if (v.demo && v.local) throw Error('演示与本地模式不能并用')
  const options = {}
  for (const k of ['earned', 'budget', 'sales', 'support'])
    if (v[k] !== undefined) {
      if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(v[k])) throw Error('请使用非负金额或工时，最多两位小数')
      options[k] = Number(v[k])
    }
  const report = {
    source: v.demo ? '演示' : v.local ? '本地 D1' : '生产 D1',
    ...growthReport(v.demo ? demo : snapshot(v.local), options),
  }
  if (v.json) console.log(JSON.stringify(report, null, 2))
  else show(report)
}
try {
  main()
} catch (e) {
  console.error(e.code ? '请检查命令选项，使用说明见 docs/growth.md' : e.message)
  process.exitCode = 1
}
