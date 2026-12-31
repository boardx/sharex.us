import assert from 'node:assert/strict'
import test from 'node:test'
import { runBuyerAudit } from '../src/buyer'
import { buyerOperations } from '../src/buyer/operations'
import { day, type State } from '../src/shared'

test('R291–R300 operations buyer checks and full 100-round runBuyerAudit aggregator produce 1,000 persona issues', () => {
  const now = Date.now()
  const activeHealthy: State = {
    workspace: { id: 'ws-ops', name: 'PulseFlow Live' },
    profile: {
      name: 'PulseFlow Live',
      plan: 'Solo',
      segment: 'saas',
      prompt: '5 分钟自动化归因面板',
      audience: '独立 SaaS 创始人',
      goal: '开启 7 天免卡试用',
      brand: '客观克制，讲清具体耗时',
      destination: 'https://pulseflow.example.com/start',
      trialEnd: now - 5 * day,
    },
    billing: {
      status: 'active',
      plan: 'Solo',
      ready: true,
      access: true,
      portal: true,
      trialEnd: now - 5 * day,
      paidUntil: now + 25 * day,
      cancelAtEnd: false,
      mode: 'live',
      pending: null,
    },
    connections: [{ id: 'c1', channel: 'x', label: '@pulseflow' }],
    routine: {
      brief: {
        prompt: '每周产品实测复盘',
        audience: '独立 SaaS 创始人',
        goal: '开启 7 天免卡试用',
        campaign: '首发闭环实验',
        destination: 'https://pulseflow.example.com/start',
        channels: ['xiaohongshu', 'x'],
        language: 'auto',
        tone: '专业简洁',
        brand: '克制真实',
      },
      interval_days: 7,
      next_run: now + 3 * day,
      last_result: '已生成待审稿',
    },
    keys: [
      { id: 'k-d', name: 'CI Draft', scope: 'draft', created: now - 2 * day },
      { id: 'k-e', name: 'Stripe Event', scope: 'event', created: now - 2 * day },
      { id: 'k-r', name: 'Weekly Report', scope: 'report', created: now - 2 * day },
    ],
    posts: [
      {
        id: 'p-o1',
        channel: 'x',
        campaign: '首发闭环实验',
        destination: 'https://pulseflow.example.com/start',
        content: 'Set up bilingual GTM attribution in 5 mins with mandatory human approval. Start a 7-day no-card trial.',
        status: 'sent',
        due: now - 2 * day,
        updated: now - 2 * day,
        detail: '',
        remote_id: 'tw-1',
        connection: 'c1',
        attempts: 1,
        next_try: 0,
        clicks: 16,
        leads: 3,
        sales: 2,
        revenue_cents: 7800,
      },
      {
        id: 'p-o2',
        channel: 'xiaohongshu',
        campaign: '首发闭环实验',
        destination: 'https://pulseflow.example.com/start',
        content: '过去跨三个表格核对转化，现在 5 分钟配好直播工作坊与日常笔记归因（完整入口见主页简介，注册备注暗号）',
        status: 'done',
        due: now - day,
        updated: now - day,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 0,
        next_try: 0,
        clicks: 9,
        leads: 1,
        sales: 0,
        revenue_cents: 0,
      },
    ],
  }

  const opsChecks = buyerOperations.evaluate(activeHealthy, now)
  assert.equal(opsChecks.length, 10)
  assert.deepEqual(
    opsChecks.map((c) => c.id),
    [291, 292, 293, 294, 295, 296, 297, 298, 299, 300],
  )
  for (const c of opsChecks) {
    assert.equal(c.dimension, 'operations')
    assert.equal(c.issues.length, 10)
    assert.equal(c.status, 'ready')
  }

  // Test dormant paid + cancelAtEnd cross-boundary schedule detection
  const edgeOps = buyerOperations.evaluate(
    {
      ...activeHealthy,
      routine: null,
      billing: {
        ...activeHealthy.billing!,
        cancelAtEnd: true,
        paidUntil: now + 5 * day,
      },
      posts: [
        {
          ...activeHealthy.posts[0],
          due: now - 20 * day,
          updated: now - 20 * day,
        },
        {
          ...activeHealthy.posts[1],
          status: 'scheduled',
          due: now + 10 * day,
          updated: now,
        },
      ],
    },
    now,
  )
  assert.equal(edgeOps.find((c) => c.id === 295)?.status, 'attention')

  // Full 100-round runBuyerAudit verification
  const report = runBuyerAudit(activeHealthy, now)
  assert.equal(report.personas.length, 10)
  assert.equal(report.dimensions.length, 10)
  assert.equal(report.comparisons.length, 5)
  assert.equal(report.checks.length, 100)
  const totalIssues = report.checks.reduce((sum, c) => sum + c.issues.length, 0)
  assert.equal(totalIssues, 1000)
  assert.equal(report.receipt.recommendedPlan, 'Solo')
  assert.equal(report.receipt.feeCoverageMultiple, 2)
  assert.equal(report.receipt.revenuePerClickCents, 312)
  assert.equal(report.receipt.blockerCount, 0)
})
