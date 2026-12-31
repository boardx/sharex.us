// Automated completeness, determinism & ledger verifier for R201–R300 (100 buyer-perspective rounds × 10 virtual personas = 1,000 issues).
// Run: node --import tsx scripts/audit-buyer-100.mjs [--write]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  buyerDimensions,
  buyerPersonas,
  competitorComparisons,
  runBuyerAudit,
} from '../src/buyer/index.ts'
import { darkSocialCues } from '../src/playbooks.ts'
import { day } from '../src/shared.ts'
import { baseline2027 } from './realistic-2027-model.mjs'

const now = Date.UTC(2027, 0, 15)

const empty = { workspace: null, connections: [], posts: [], routine: null }

const orderOneReady = {
  workspace: { id: 'ws-order-1', name: 'PulseFlow Studio' },
  profile: {
    name: 'PulseFlow Studio',
    plan: 'Solo',
    segment: 'saas',
    prompt: '5 分钟自动化归因面板',
    audience: '独立 SaaS 创始人与跨境顾问',
    goal: '开启 7 天免卡试用',
    brand: '客观克制，只写可核查事实，少用感叹号',
    destination: 'https://pulseflow.example.com/start',
    trialEnd: now - 2 * day,
  },
  billing: {
    status: 'active',
    plan: 'Solo',
    ready: true,
    access: true,
    portal: true,
    trialEnd: now - 2 * day,
    paidUntil: now + 28 * day,
    cancelAtEnd: false,
    mode: 'live',
    pending: null,
  },
  connections: [{ id: 'conn-x', channel: 'x', label: '@pulseflow' }],
  routine: {
    brief: {
      prompt: '每周获客实验复盘',
      audience: '独立 SaaS 创始人',
      goal: '开启 7 天免卡试用',
      campaign: '首单闭环实验',
      destination: 'https://pulseflow.example.com/start',
      channels: ['xiaohongshu', 'x'],
      language: 'auto',
      tone: '专业简洁',
      brand: '客观克制',
    },
    interval_days: 7,
    next_run: now + 4 * day,
    last_result: '已生成待审稿',
  },
  keys: [
    { id: 'k-d', name: 'Claude MCP Draft', scope: 'draft', created: now - 3 * day },
    { id: 'k-e', name: 'Stripe Webhook Event', scope: 'event', created: now - 3 * day },
    { id: 'k-r', name: 'Weekly Readout Report', scope: 'report', created: now - 3 * day },
  ],
  posts: [
    {
      id: 'post-en-1',
      channel: 'x',
      campaign: '首单闭环实验',
      destination: 'https://pulseflow.example.com/start',
      content: 'Bilingual GTM in 5 mins, human approval & 7-day no-card trial.',
      status: 'sent',
      due: now - 2 * day,
      updated: now - 2 * day,
      detail: '',
      remote_id: 'x-101',
      connection: 'conn-x',
      attempts: 1,
      next_try: 0,
      clicks: 18,
      leads: 3,
      sales: 2,
      revenue_cents: 15600,
    },
    {
      id: 'post-cn-2',
      channel: 'xiaohongshu',
      campaign: '首单闭环实验',
      destination: 'https://pulseflow.example.com/start',
      content:
        '过去每周花 3 小时手工核对短链表格，本周四晚 45 分钟线上工作坊现场演示 5 分钟免卡试用归因闭环。所有草稿均经人工审核且支持随时导出。' +
        darkSocialCues.zh +
        ' #独立开发 #出海获客',
      status: 'done',
      due: now - day,
      updated: now - day,
      detail: '',
      remote_id: null,
      connection: null,
      attempts: 0,
      next_try: 0,
      clicks: 12,
      leads: 2,
      sales: 0,
      revenue_cents: 0,
    },
  ],
}

const statuses = ['draft', 'scheduled', 'sent', 'done', 'manual', 'unknown', 'failed', 'sending', 'cancelled']
const scale500 = {
  ...empty,
  workspace: { id: 'ws-scale-500', name: '高压 500 帖工作区' },
  posts: Array.from({ length: 500 }, (_, i) => ({
    id: 'scale-post-' + i,
    channel: i % 2 === 0 ? 'xiaohongshu' : 'linkedin',
    status: statuses[i % statuses.length],
    content: (i % 2 === 0 ? '双语获客实测拆解步骤 ' : 'B2B attribution workflow benchmark ') + i,
    detail: i % 9 === 6 ? '授权已到期，请重新连接' : '',
    remote_id: null,
    due: now - (i - 40) * 3600_000,
    updated: now - i * 15_000,
    attempts: 0,
    next_try: now,
    connection: null,
    clicks: i % 35,
    leads: i % 6,
    sales: i % 11 === 0 ? 1 : 0,
    revenue_cents: i % 11 === 0 ? 3900 : 0,
    campaign: '规模活动-' + (i % 12),
    destination: 'https://example.org/landing',
  })),
}

// 1. Verify 10 Virtual Paying Personas & Competitor Stack TCO Matrix
const expectedPersonaIds = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10']
assert.deepEqual(
  buyerPersonas.map((p) => p.id),
  expectedPersonaIds,
)
for (const p of buyerPersonas) {
  assert.ok(p.name?.trim().length >= 2, `Persona ${p.id} missing name`)
  for (const field of ['role', 'alternatives', 'payTrigger', 'dealbreaker']) {
    assert.ok(p[field]?.trim().length >= 4, `Persona ${p.id} missing ${field}`)
  }
}
assert.ok(competitorComparisons.length >= 5)

// 2. Verify 10 Dimensions × 10 Rounds = 100 Rounds (R201–R300) × 10 Issues = 1,000 Issues across 3 workspace states
assert.equal(buyerDimensions.length, 10)
assert.equal(new Set(buyerDimensions.map((d) => d.id)).size, 10)
const expectedRange = Array.from({ length: 100 }, (_, i) => 201 + i)

const actionLabels = {
  compose: '新建/改写帖子',
  post: '定位具体帖子',
  tracking: '效果追踪看板',
  channels: '渠道授权连接',
  routine: 'AI 周期创作',
  keys: 'API 与 MCP 密钥',
  billing: '方案与订阅',
  signup: '免卡试用注册',
  support: '支持工单',
  calendar: '发布排期日历',
  profile: '定位与品牌档案',
}

let referenceReport = null
for (const fixture of [empty, orderOneReady, scale500]) {
  const snapshot = structuredClone(fixture)
  const report = runBuyerAudit(fixture, now)
  assert.deepEqual(fixture, snapshot, 'runBuyerAudit must be pure and never mutate input state')
  assert.deepEqual(runBuyerAudit(fixture, now), report, 'runBuyerAudit must be 100% deterministic')

  assert.deepEqual(
    report.checks.map((c) => c.id),
    expectedRange,
  )
  assert.equal(new Set(report.checks.map((c) => c.title)).size, 100, 'All 100 buyer round titles must be unique')

  let issueCount = 0
  const questionsSeenInRound = new Set()
  for (const check of report.checks) {
    const dimIndex = Math.floor((check.id - 201) / 10)
    assert.equal(check.dimension, buyerDimensions[dimIndex].id, `R${check.id} dimension mismatch`)
    for (const field of ['title', 'metric', 'competitorAnchor', 'firstSaleWhy', 'evidence', 'next']) {
      assert.ok(check[field]?.trim().length >= 3, `R${check.id} field ${field} too short`)
    }
    assert.ok(actionLabels[check.action], `R${check.id} invalid action ${check.action}`)
    if (check.action === 'post' && check.postId) {
      assert.ok(
        fixture.posts.some((p) => p.id === check.postId),
        `R${check.id} references missing postId ${check.postId}`,
      )
    }
    assert.equal(check.issues.length, 10, `R${check.id} must have 10 virtual persona issues`)
    assert.deepEqual(
      check.issues.map((i) => i.personaId),
      expectedPersonaIds,
      `R${check.id} must cover P01..P10 in order`,
    )
    for (const issue of check.issues) {
      assert.ok(issue.question.trim().length >= 8, `R${check.id} ${issue.personaId} question too short`)
      assert.ok(issue.resolution.trim().length >= 8, `R${check.id} ${issue.personaId} resolution too short`)
      assert.equal(typeof issue.resolved, 'boolean')
      questionsSeenInRound.add(`${check.id}:${issue.personaId}:${issue.question}`)
      issueCount++
    }
  }
  assert.equal(issueCount, 1000, 'Expected exact 1,000 persona issues')
  assert.equal(questionsSeenInRound.size, 1000)

  if (fixture === orderOneReady) {
    referenceReport = report
    assert.equal(report.receipt.blockerCount, 0, 'Order #1 ready fixture must have 0 blockers')
    assert.equal(report.receipt.readyCount, 100, `Expected all 100 checks ready on Order #1 fixture, got ${report.receipt.readyCount}: ` + report.checks.filter((c) => c.status !== 'ready').map((c) => `R${c.id}:${c.status}`).join(','))
  }
}

// 3. Execute all buyer-*.test.ts suites and verify 0 failures
const buyerTestFiles = [
  ...buyerDimensions.map((d) => `test/buyer-${d.id}.test.ts`),
  'test/buyer-2027-model.test.ts',
]
for (const file of buyerTestFiles) {
  assert.ok(existsSync(file), `Missing test file: ${file}`)
}
const tap = execFileSync(
  process.execPath,
  ['--import', 'tsx', '--test', '--test-reporter=tap', ...buyerTestFiles],
  { encoding: 'utf8', maxBuffer: 2_000_000 },
)
assert.doesNotMatch(tap, /^not ok|# SKIP|# TODO/m, 'Buyer unit tests failed:\n' + tap)

// 4. Verify 2027 $1,000,000 Solo + Team Financial Proof & Required Research Docs
for (const docFile of [
  'docs/competitive-first-sale-2027.md',
  'docs/e2e-buyer-test-plan.md',
  'docs/partner-playbook.md',
]) {
  assert.ok(existsSync(docFile), `Missing required document: ${docFile}`)
}
assert.equal(baseline2027.summary.newAgent499Accounts, 0)
assert.ok(baseline2027.summary.recognizedRevenue2027Usd >= 1_000_000)

// 5. Build & Verify docs/iterations-300.md
const esc = (s) => String(s).replaceAll('|', '／').replace(/\r?\n/g, ' ')
const md = [
  '# ShareX 付费买家视角百轮迭代总账 · R201–R300（10 角色 × 100 轮 = 1,000 项质询闭环）',
  '',
  '[进入买家体检圆桌看板](https://sharex.us/?buyer=1) · [竞品开源与首单百万研究](competitive-first-sale-2027.md) · [迭代前端到端测试规范](e2e-buyer-test-plan.md) · [合作伙伴交付手册](partner-playbook.md) · [R101–R200 团队百轮](iterations-200.md) · [R001–R100 基础百轮](iterations-100.md)',
  '',
  '> **核心推进理由（销售第 1 单 → 2027 年 \\$1,000,000 订阅收入）**：双语独立创始人、跨境顾问与 MCP 开发者若组合购买 `Postiz Cloud (\\$29) + Dub.co Business 转化归因 (\\$90)` 需 **\\$119/月**，若全栈自托管 `Postiz + Matomo + Krayin` 需 `\\$24 VPS + 4.5h/月运维`（综合 TCO **~\\$182/月**）。ShareX 以 **Solo \\$39/月** 一套闭环「24 渠道双语合规起草 + 强制人审 `/mcp`（外部成稿 \\$0 AI 扣费）+ 零污染 `sx_post` 成交金额归因」，立省 **\\$80/月（67%）**；再通过内置百轮自助体检将单户人工支持压在 **< 5 分钟/月**（守护 77%+ 贡献毛利），并依托多活动工作区向 **Team \\$199/月** 自然跃迁，在零新增 `\\$499` 自助假设下实现 2027 全年确认营收 **\\$' +
    Math.round(baseline2027.summary.recognizedRevenue2027Usd).toLocaleString('en-US') +
    '**（年底活跃付费 **' +
    baseline2027.summary.decTotalPaying.toLocaleString('en-US') +
    '** 户，税前经营盈余 **\\$' +
    Math.round(baseline2027.summary.operatingSurplus2027Usd).toLocaleString('en-US') +
    '**）。',
  '',
  '运行 `npm run audit:buyer` 可复验全部 10 个维度单元测试、3 种工作区负载（空工作区 / 首单满配工作区 / 500 帖高压工作区）下的 100 轮 × 10 角色 = 1,000 项问答完整性与 2027 复式记账模型；运行 `npm run e2e:buyer` 执行 12 条全栈 Chromium + Worker + SQLite + Stripe 端到端验收。',
  '',
  '---',
  '',
  '## 一、参与每轮联合测试与质询的 10 位虚拟付费买家角色（P01–P10）',
  '',
  '| 角色 ID | 姓名与身份 | 目标方案 | 月预算 | 现有替代方案（竞品 / 开源） | 立即买单触发点 | 一票否决红线 |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...buyerPersonas.map(
    (p) =>
      `| ${p.id} | **${esc(p.name)}** · ${esc(p.role)} | ${p.targetPlan} | \\$${p.monthlyBudgetUsd} | ${esc(p.alternatives)} | ${esc(p.payTrigger)} | ${esc(p.dealbreaker)} |`,
  ),
  '',
  '---',
  '',
  '## 二、商业竞品与开源自托管月度综合成本（TCO）对账基线',
  '',
  '| 方案组合 | 月现金支出 | 隐性运维/对账工时 | 月综合 TCO | 中英双语本土合规 | 强制人审 MCP | 订单金额归因 | 买家评估结论 |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...competitorComparisons.map(
    (c) =>
      `| **${esc(c.label)}** | \\$${c.monthlyCostUsd} | ${c.hiddenOpsHoursPerMonth}h | **\\$${c.effectiveTcoUsd}** | ${c.hasBilingualCnGlobal ? '✓' : '—'} | ${c.hasHumanApprovedMcp ? '✓' : '—'} | ${c.hasRevenueAttribution ? '✓' : '—'} | ${esc(c.verdict)} |`,
  ),
  '',
  '---',
  '',
  '## 三、十大维度 × 10 轮 = 100 轮迭代总表（R201–R300 · 每轮含 10 人圆桌质询）',
  '',
]

for (const dim of buyerDimensions) {
  const dimChecks = referenceReport.checks.filter((c) => c.dimension === dim.id)
  md.push(
    `### ${dim.name}（R${dimChecks[0].id}–R${dimChecks[dimChecks.length - 1].id}）`,
    '',
    dim.mission,
    '',
    `[维度实现](../src/buyer/${dim.id}.ts) · [端到端与单测](../test/buyer-${dim.id}.test.ts)`,
    '',
    '| 轮次 | 买家核心能力与问题域 | 竞品 / 开源基准锚点 | 首单与百万美金推进理由 | 闭环入口 | 圆桌质询样本（10 角色全覆盖） |',
    '| --- | --- | --- | --- | --- | --- |',
  )
  for (const c of dimChecks) {
    const sampleQuestions = `${c.issues[0].personaId}: ${c.issues[0].question} ／ ${c.issues[2].personaId}: ${c.issues[2].question}（共 ${c.issues.length}/10 角色闭环）`
    md.push(
      `| R${c.id} | **${esc(c.title)}**<br>${esc(c.metric)} | ${esc(c.competitorAnchor)} | ${esc(c.firstSaleWhy)} | ${esc(actionLabels[c.action])} | ${esc(sampleQuestions)} |`,
    )
  }
  md.push('')
}

const ledgerPath = 'docs/iterations-300.md'
const expectedContent = md.join('\n')
if (process.argv.includes('--write')) {
  writeFileSync(ledgerPath, expectedContent)
}
assert.ok(existsSync(ledgerPath), `Missing ${ledgerPath} — run with --write first`)
assert.equal(
  readFileSync(ledgerPath, 'utf8'),
  expectedContent,
  `${ledgerPath} is out of date — run: node --import tsx scripts/audit-buyer-100.mjs --write`,
)

console.log(
  JSON.stringify(
    {
      ok: true,
      roundsVerified: 100,
      range: 'R201-R300',
      dimensions: buyerDimensions.length,
      virtualPersonas: buyerPersonas.length,
      totalPersonaIssuesVerified: 1000,
      orderOneFixtureReadyPct: referenceReport.receipt.firstOrderReadinessPct,
      projected2027RecognizedUsd: Math.round(baseline2027.summary.recognizedRevenue2027Usd),
      projected2027OperatingSurplusUsd: Math.round(baseline2027.summary.operatingSurplus2027Usd),
    },
    null,
    2,
  ),
)
