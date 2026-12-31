import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerStrategy } from '../src/buyer/strategy'
import type { State } from '../src/shared'

test('R271–R280 strategy buyer checks surface 10 persona issues per round and evaluate 3-layer retention embedding', () => {
  const now = Date.now()
  const matureState: State = {
    workspace: { id: 'ws-strat', name: 'NorthStar Global' },
    profile: {
      name: 'NorthStar Global',
      plan: 'Team',
      segment: 'consulting',
      prompt: '双语增长诊断',
      audience: '跨境 SaaS 与 B2B 负责人',
      goal: '预约 20 分钟诊断',
      brand: '客观克制',
      destination: 'https://northstar.example.com/audit',
      trialEnd: now - 86400_000,
    },
    billing: {
      status: 'active',
      plan: 'Team',
      ready: true,
      access: true,
      portal: true,
      trialEnd: now - 86400_000,
      paidUntil: now + 25 * 86400_000,
      cancelAtEnd: false,
      mode: 'live',
      pending: null,
    },
    connections: [],
    keys: [{ id: 'k-mcp', name: 'Claude MCP', scope: 'draft', created: now - 86400_000 }],
    routine: {
      brief: {
        prompt: '每周增长复盘',
        audience: '跨境 SaaS 负责人',
        goal: '预约诊断',
        campaign: '周更复盘',
        destination: 'https://northstar.example.com/audit',
        channels: ['xiaohongshu', 'linkedin'],
        language: 'auto',
        tone: '专业简洁',
        brand: '克制真实',
      },
      interval_days: 7,
      next_run: now + 3 * 86400_000,
      last_result: '已生成草稿',
    },
    posts: [
      {
        id: 'p-s1',
        channel: 'xiaohongshu',
        campaign: '周更复盘',
        destination: 'https://northstar.example.com/audit',
        content: '拆解出海独立站线索流失三步清单',
        status: 'done',
        due: now - 172800_000,
        updated: now - 172800_000,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 0,
        next_try: 0,
        clicks: 15,
        leads: 2,
        sales: 1,
        revenue_cents: 350000,
      },
      {
        id: 'p-s2',
        channel: 'linkedin',
        campaign: '周更复盘',
        destination: 'https://northstar.example.com/audit',
        content: '3 steps to plug B2B demo funnel leaks across regions.',
        status: 'sent',
        due: now - 86400_000,
        updated: now - 86400_000,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 1,
        next_try: 0,
        clicks: 11,
        leads: 2,
        sales: 0,
        revenue_cents: 0,
      },
    ],
  }

  const checks = buyerStrategy.evaluate(matureState, now)
  assert.equal(checks.length, 10)
  assert.deepEqual(
    checks.map((c) => c.id),
    [271, 272, 273, 274, 275, 276, 277, 278, 279, 280],
  )
  for (const check of checks) {
    assert.equal(check.dimension, 'strategy')
    assert.equal(check.issues.length, 10, `Round R${check.id} must surface 10 persona issues`)
    assert.equal(check.status, 'ready', `Expected R${check.id} to be ready, got ${check.status}: ${check.evidence}`)
  }
  assert.match(checks.find((c) => c.id === 278)!.metric, /3 \/ 3 层/)
})
