import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerGtm } from '../src/buyer/gtm'
import type { State } from '../src/shared'

function makeGtmState(overrides: Partial<State> = {}): State {
  return {
    workspace: 'ws-gtm-test',
    profile: {
      name: 'NorthStar Consulting',
      prompt: 'B2B 线索转化诊断',
      audience: 'B2B 市场负责人',
      goal: '预约 20 分钟诊断',
      brand: '专业克制',
      destination: 'https://northstar.example.com/book',
    },
    posts: [],
    connections: [],
    routine: null,
    usage: { used: 1, limit: 20 },
    keys: [],
    billing: null,
    ...overrides,
  }
}

test('R231–R240 GTM buyer checks diagnose click-to-lead leaks and verify full Order #1 attribution flywheel', () => {
  const now = Date.now()

  // 1) Click leak scenario: 18 clicks on single channel, 0 leads, 0 sales, no API keys
  const leaking = buyerGtm.evaluate(
    makeGtmState({
      posts: [
        {
          id: 'p-leak',
          channel: 'xiaohongshu',
          campaign: '诊断招募',
          destination: 'https://northstar.example.com/book',
          content: '预约 20 分钟官网线索流失诊断',
          status: 'done',
          due: now - 7200_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 18,
          leads: 0,
          sales: 0,
          revenue_cents: 0,
        },
      ],
    }),
    now,
  )

  assert.equal(leaking.length, 10)
  assert.deepEqual(
    leaking.map((c) => c.id),
    [231, 232, 233, 234, 235, 236, 237, 238, 239, 240],
  )
  for (const check of leaking) {
    assert.equal(check.dimension, 'gtm')
    assert.equal(check.issues.length, 10, `Round R${check.id} must have 10 persona issues`)
  }
  assert.equal(leaking.find((c) => c.id === 235)?.status, 'blocker')
  assert.equal(leaking.find((c) => c.id === 233)?.status, 'attention')
  assert.equal(leaking.find((c) => c.id === 234)?.status, 'ready')

  // 2) Full Order #1 closed-loop GTM flywheel: A/B variants across CN + Global, scoped keys, winner follow-up, verified sale
  const closedLoop = buyerGtm.evaluate(
    makeGtmState({
      keys: [
        {
          id: 'k-event',
          name: 'Stripe Webhook Event Key',
          scope: 'event',
          created: now - 86400_000,
        },
        {
          id: 'k-mcp',
          name: 'Claude MCP Draft',
          scope: 'draft',
          created: now - 86400_000,
        },
      ],
      posts: [
        {
          id: 'p-win-a',
          channel: 'linkedin',
          campaign: 'Q1-诊断预约实验',
          destination: 'https://northstar.example.com/book',
          content: 'Why do B2B demo forms lose 60% of high-intent visitors? Book a 20-min audit.',
          status: 'sent',
          due: now - 172800_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 14,
          leads: 3,
          sales: 1,
          revenue_cents: 350000,
        },
        {
          id: 'p-win-b',
          channel: 'wechat',
          campaign: 'Q1-诊断预约实验',
          destination: 'https://northstar.example.com/book',
          content: 'B2B 官网线索流失复盘\n拆解三个最常见的跟进断层，点击阅读原文预约 20 分钟诊断。',
          status: 'done',
          due: now - 86400_000,
          updated: now,
          detail: '',
          connection: null,
          clicks: 9,
          leads: 2,
          sales: 0,
          revenue_cents: 0,
        },
      ],
    }),
    now,
  )

  for (const check of closedLoop) {
    assert.equal(check.status, 'ready', `Expected R${check.id} (${check.title}) to be ready, got ${check.status}: ${check.evidence}`)
  }
})
