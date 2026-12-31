import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerDashboard } from '../src/buyer/dashboard'
import type { State } from '../src/shared'

test('R281–R290 dashboard buyer checks verify EPC, fee coverage multiple, channel/campaign comparison, and duplicate overcount alert', () => {
  const now = Date.now()
  const base: State = {
    workspace: { id: 'ws-dash', name: 'GrowthDesk' },
    profile: {
      name: 'GrowthDesk',
      plan: 'Solo',
      prompt: 'B2B 转化看板',
      audience: '市场负责人',
      goal: '开启免卡试用',
      destination: 'https://growthdesk.example.com/start',
      trialEnd: now + 5 * 86400_000,
    },
    connections: [],
    routine: null,
    keys: [],
    posts: [
      {
        id: 'p-d1',
        channel: 'linkedin',
        campaign: 'Q1-对比实验',
        destination: 'https://growthdesk.example.com/start',
        content: 'Track EPC and verified sales per post.',
        status: 'sent',
        due: now - 86400_000,
        updated: now - 86400_000,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 1,
        next_try: 0,
        clicks: 20,
        leads: 4,
        sales: 2,
        revenue_cents: 15600,
      },
      {
        id: 'p-d2',
        channel: 'xiaohongshu',
        campaign: 'Q1-对比实验',
        destination: 'https://growthdesk.example.com/start',
        content: '一眼算清每次点击带来多少真实成交额',
        status: 'done',
        due: now - 43200_000,
        updated: now - 43200_000,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 0,
        next_try: 0,
        clicks: 10,
        leads: 2,
        sales: 0,
        revenue_cents: 0,
      },
    ],
  }

  const checks = buyerDashboard.evaluate(base, now)
  assert.equal(checks.length, 10)
  assert.deepEqual(
    checks.map((c) => c.id),
    [281, 282, 283, 284, 285, 286, 287, 288, 289, 290],
  )
  for (const check of checks) {
    assert.equal(check.dimension, 'dashboard')
    assert.equal(check.issues.length, 10, `Round R${check.id} must surface 10 persona issues`)
    assert.equal(check.status, 'ready', `Expected R${check.id} to be ready, got ${check.status}`)
  }
  assert.match(checks.find((c) => c.id === 282)!.metric, /EPC \$5\.20/)
  assert.match(checks.find((c) => c.id === 283)!.metric, /4\.0×/)

  // Verify duplicate overcount (leads > clicks) flags R285 attention
  const overcounted = buyerDashboard.evaluate(
    {
      ...base,
      posts: [{ ...base.posts[0], clicks: 2, leads: 5 }],
    },
    now,
  )
  assert.equal(overcounted.find((c) => c.id === 285)?.status, 'attention')
})
