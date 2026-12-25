#!/usr/bin/env node
// ShareX GTM Agent • 2027 planning model, USD. No network or production data.
// Edit the assumptions and run npm run model, or use --json for unrounded results.
import { readFileSync, writeFileSync } from 'node:fs'
import { plans, assumptions, results } from './forecast.mjs'

if (process.argv.includes('--html')) {
  const source = readFileSync(new URL('./forecast.mjs', import.meta.url), 'utf8').split('export {')[0]
  const page = readFileSync(new URL('./planner.html', import.meta.url), 'utf8')
  writeFileSync(
    new URL('../docs/planner.html', import.meta.url),
    page.replace('/* FORECAST */', () => source),
  )
  console.log('Created docs/planner.html')
} else if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ plans, assumptions, results }, null, 2))
} else {
  const usd = (n) =>
    n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
  console.log('ShareX GTM Agent · 2027 订阅目标倒推 · 全部为假设，账户数按期望值显示')
  console.table(
    results.map(({ scenario, summary: s }) => ({
      情景: scenario.name,
      访问倍数: scenario.demand,
      新付费: s.paying.toFixed(1),
      年末活跃: Math.round(s.active),
      年收入: usd(s.revenue),
      净收款: usd(s.receipts),
      年末ARR: usd(s.arr),
      经营盈余: usd(s.operating),
      留储备后: usd(s.afterReserve),
      月末资金缺口峰值: usd(s.maxCashGap),
    })),
  )
  console.log('目标情景 · 单位经济')
  console.table(
    results[0].units.map((u) => ({
      方案: u.name,
      新付费: u.paying,
      年收入: usd(u.revenue),
      CAC: usd(u.cac),
      月贡献: u.contribution.toFixed(2),
      简单回收月数: u.simplePaybackMonths?.toFixed(2),
      满一年留存: (u.retention12 * 100).toFixed(1) + '%',
      前12月贡献: usd(u.contribution12),
    })),
  )
  console.log('目标情景 · 月度检查点')
  console.table(
    results[0].rows.map((r) => ({
      月: r.month,
      有效访问: r.visits,
      试用: r.trials,
      激活: r.activated,
      新付费: r.paying,
      月末客户: Math.round(r.active),
      MRR: usd(r.mrr),
      当月收入: usd(r.revenue),
      累计收入: usd(r.cumulativeRevenue),
      售前工时: Math.ceil(r.salesHours),
      支持工时: Math.ceil(r.supportHours),
    })),
  )
}
