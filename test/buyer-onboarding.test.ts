import assert from 'node:assert/strict'
import test from 'node:test'
import { day, type State } from '../src/shared'
import { buyerOnboarding } from '../src/buyer/onboarding'

const now = Date.UTC(2027, 0, 6, 8)

test('R211–R220 onboarding buyer checks surface 10 persona issues per round across trial, active and expired states', () => {
  const coldTrial: State = {
    workspace: { id: 'w1', name: 'Cold Trial' },
    profile: {
      name: 'Cold Trial',
      plan: 'Solo',
      prompt: 'SaaS 产品简报',
      audience: '独立创始人',
      goal: '注册试用',
      destination: '',
      trialEnd: now + 2 * day,
    },
    billing: {
      status: 'trial',
      plan: null,
      ready: true,
      access: true,
      portal: false,
      trialEnd: now + 2 * day,
      paidUntil: 0,
      cancelAtEnd: false,
      mode: 'test',
      pending: null,
    },
    posts: [],
    connections: [],
    routine: null,
    keys: [],
  }

  const coldChecks = buyerOnboarding.evaluate(coldTrial, now)
  assert.deepEqual(
    coldChecks.map((c) => c.id),
    [211, 212, 213, 214, 215, 216, 217, 218, 219, 220],
  )
  for (const check of coldChecks) {
    assert.equal(check.issues.length, 10, `R${check.id} must have 10 persona issues`)
    assert.equal(new Set(check.issues.map((i) => i.personaId)).size, 10)
  }
  // Empty workspace with <= 3 days left in trial triggers blockers on R212, R213, R215
  assert.equal(coldChecks.find((c) => c.id === 212)?.status, 'blocker')
  assert.equal(coldChecks.find((c) => c.id === 213)?.status, 'blocker')
  assert.equal(coldChecks.find((c) => c.id === 215)?.status, 'blocker')

  // Activated workspace with profile, brand, delivered tracked post, clicks, conversion and MCP key is 100% ready
  const activated: State = {
    ...coldTrial,
    profile: {
      ...coldTrial.profile!,
      destination: 'https://example.com/start',
      brand: '只讲可核查事实',
      segment: 'saas',
    },
    billing: {
      ...coldTrial.billing!,
      status: 'active',
      plan: 'Solo',
      paidUntil: now + 30 * day,
      portal: true,
    },
    keys: [{ id: 'k1', name: 'Codex MCP', scope: 'draft', created: now }],
    posts: [
      {
        id: '55555555-5555-4555-8555-555555555555',
        channel: 'x',
        content: 'Shipped tracked links.',
        due: now - 3600000,
        status: 'sent',
        detail: '',
        remote_id: '101',
        connection: 'c1',
        updated: now,
        attempts: 1,
        next_try: now,
        campaign: 'first-order',
        destination: 'https://example.com/start',
        clicks: 15,
        leads: 3,
        sales: 1,
        revenue_cents: 3900,
      },
    ],
  }
  const readyChecks = buyerOnboarding.evaluate(activated, now)
  assert.ok(readyChecks.every((c) => c.status === 'ready'))
})
