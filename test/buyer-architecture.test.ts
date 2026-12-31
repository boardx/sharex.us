import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerArchitecture } from '../src/buyer/architecture'
import type { State } from '../src/shared'

test('R261–R270 architecture buyer checks surface 10 persona issues per round and flag unknown delivery guard', () => {
  const now = Date.now()
  const base: State = {
    workspace: { id: 'ws-arch', name: 'RelayAgent' },
    profile: {
      name: 'RelayAgent',
      plan: 'Solo',
      prompt: 'MCP 自动化分发',
      audience: 'AI 工程师',
      goal: '接入 /mcp',
      destination: 'https://relay.example.com/docs',
      trialEnd: now + 5 * 86400_000,
    },
    posts: [],
    connections: [{ id: 'c-x', channel: 'x', label: '@relay_dev' }],
    routine: null,
    keys: [
      { id: 'k1', name: 'CI Draft', scope: 'draft', created: now - 3600_000 },
      { id: 'k2', name: 'Stripe Event', scope: 'event', created: now - 3600_000 },
      { id: 'k3', name: 'BI Report', scope: 'report', created: now - 3600_000 },
    ],
  }

  const healthy = buyerArchitecture.evaluate(base, now)
  assert.equal(healthy.length, 10)
  assert.deepEqual(
    healthy.map((c) => c.id),
    [261, 262, 263, 264, 265, 266, 267, 268, 269, 270],
  )
  for (const check of healthy) {
    assert.equal(check.dimension, 'architecture')
    assert.equal(check.issues.length, 10, `Round R${check.id} must surface 10 persona issues`)
    assert.equal(check.status, 'ready')
  }

  // Verify unknown post triggers R267 attention anti-duplicate-publish guard
  const withUnknown = buyerArchitecture.evaluate(
    {
      ...base,
      posts: [
        {
          id: 'p-unk',
          channel: 'x',
          campaign: 'MCP 发版',
          destination: 'https://relay.example.com/docs',
          content: 'Streamable HTTP MCP endpoint is live',
          status: 'unknown',
          due: now - 120_000,
          updated: now - 60_000,
          detail: '远端响应中断，请核对原平台防止重复发帖',
          remote_id: null,
          connection: 'c-x',
          attempts: 1,
          next_try: 0,
        },
      ],
    },
    now,
  )
  const r267 = withUnknown.find((c) => c.id === 267)!
  assert.equal(r267.status, 'attention')
  assert.equal(r267.postId, 'p-unk')
})
