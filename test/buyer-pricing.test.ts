import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerPricing } from '../src/buyer/pricing'
import type { State } from '../src/shared'

function makePricingState(overrides: Partial<State> = {}): State {
  const now = Date.now()
  return {
    workspace: { id: 'ws-price', name: 'PulseFlow' },
    profile: {
      name: 'PulseFlow',
      plan: 'Solo',
      prompt: '5 分钟归因',
      audience: 'SaaS 创始人',
      goal: '开启免卡试用',
      brand: '客观克制',
      destination: 'https://pulseflow.example.com/start',
      trialEnd: now + 5 * 86400_000,
    },
    posts: [],
    connections: [],
    routine: null,
    keys: [],
    billing: {
      status: 'trial',
      plan: null,
      trialEnd: now + 5 * 86400_000,
      paidUntil: 0,
      cancelAtEnd: false,
      portal: false,
      pending: null,
      ready: true,
      access: true,
      mode: 'test',
    },
    ...overrides,
  }
}

test('R241–R250 pricing buyer checks verify $39 Solo vs $119 Postiz+Dub TCO, $0 external draft fee, and past_due guard', () => {
  const now = Date.now()
  const checks = buyerPricing.evaluate(
    makePricingState({
      keys: [{ id: 'k1', name: 'MCP Draft', scope: 'draft', created: now - 3600_000 }],
      posts: [
        {
          id: 'p1',
          channel: 'x',
          campaign: '首发获客',
          destination: 'https://pulseflow.example.com/start',
          content: 'Try our 7-day no-card trial',
          status: 'sent',
          due: now - 3600_000,
          updated: now,
          detail: '',
          remote_id: null,
          connection: null,
          attempts: 1,
          next_try: 0,
          clicks: 22,
          leads: 3,
          sales: 2,
          revenue_cents: 15600,
        },
      ],
    }),
    now,
  )

  assert.equal(checks.length, 10)
  assert.deepEqual(
    checks.map((c) => c.id),
    [241, 242, 243, 244, 245, 246, 247, 248, 249, 250],
  )
  for (const check of checks) {
    assert.equal(check.dimension, 'pricing')
    assert.equal(check.issues.length, 10, `Round R${check.id} must surface 10 persona issues`)
    assert.equal(check.status, 'ready', `Expected R${check.id} to be ready, got ${check.status}`)
  }
  assert.match(checks.find((c) => c.id === 241)!.metric, /\$80\/月/)
  assert.match(checks.find((c) => c.id === 245)!.metric, /4×/)

  // Verify past_due billing triggers R250 blocker and 3+ campaigns recommends Team ($199)
  const pastDueTeam = buyerPricing.evaluate(
    makePricingState({
      billing: {
        status: 'past_due',
        plan: 'Team',
        trialEnd: now - 86400_000,
        paidUntil: now - 3600_000,
        cancelAtEnd: false,
        portal: true,
        pending: null,
        ready: true,
        access: false,
        mode: 'test',
      },
      posts: ['A', 'B', 'C'].map((name, idx) => ({
        id: 'p-' + idx,
        channel: 'linkedin',
        campaign: '活动-' + name,
        destination: 'https://pulseflow.example.com/start',
        content: 'Campaign ' + name,
        status: 'sent' as const,
        due: now - 3600_000,
        updated: now,
        detail: '',
        remote_id: null,
        connection: null,
        attempts: 1,
        next_try: 0,
        clicks: 5,
        leads: 0,
        sales: 0,
        revenue_cents: 0,
      })),
    }),
    now,
  )

  assert.equal(pastDueTeam.find((c) => c.id === 244)?.status, 'attention')
  assert.match(pastDueTeam.find((c) => c.id === 248)!.metric, /Team \(\$199\/月/)
  assert.equal(pastDueTeam.find((c) => c.id === 250)?.status, 'blocker')
})
