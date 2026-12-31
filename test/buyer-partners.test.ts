import assert from 'node:assert/strict'
import test from 'node:test'
import { buyerPartners } from '../src/buyer/partners'
import type { State } from '../src/shared'

function makePartnerState(overrides: Partial<State> = {}): State {
  const now = Date.now()
  return {
    workspace: { id: 'ws-agency-client-1', name: 'AeroCraft Client Workspace' },
    profile: {
      name: 'AeroCraft',
      plan: 'Solo',
      prompt: '铝合金双 4K 扩展坞',
      audience: '海内外远程工作者',
      goal: '预订首发名额',
      brand: '真实规格，中英地道',
      destination: 'https://aerocraft.example.com/launch',
      trialEnd: now + 5 * 86400_000,
    },
    posts: [],
    connections: [],
    routine: null,
    keys: [],
    ...overrides,
  }
}

test('R251–R260 partner buyer checks verify client isolation, scoped report keys, 90-day key rotation, and 7-day pilot readiness', () => {
  const now = Date.now()

  // 1) Stale key (>90 days) and incomplete pilot
  const stale = buyerPartners.evaluate(
    makePartnerState({
      keys: [
        {
          id: 'k-old',
          name: 'Legacy Contractor Draft Key',
          scope: 'draft',
          created: now - 100 * 86400_000,
        },
      ],
    }),
    now,
  )

  assert.equal(stale.length, 10)
  assert.deepEqual(
    stale.map((c) => c.id),
    [251, 252, 253, 254, 255, 256, 257, 258, 259, 260],
  )
  for (const check of stale) {
    assert.equal(check.dimension, 'partners')
    assert.equal(check.issues.length, 10, `Round R${check.id} must have 10 persona issues`)
  }
  assert.equal(stale.find((c) => c.id === 253)?.status, 'attention')
  assert.equal(stale.find((c) => c.id === 255)?.status, 'attention')
  assert.equal(stale.find((c) => c.id === 256)?.status, 'attention')

  // 2) Healthy agency client workspace: fresh draft+report+event keys, 2+ tracked posts, 1+ delivered, workshop post
  const ready = buyerPartners.evaluate(
    makePartnerState({
      keys: [
        { id: 'k-d', name: 'Agency Draft', scope: 'draft', created: now - 5 * 86400_000 },
        { id: 'k-r', name: 'Client Readout Report', scope: 'report', created: now - 5 * 86400_000 },
        { id: 'k-e', name: 'Shopify Webhook Event', scope: 'event', created: now - 5 * 86400_000 },
      ],
      posts: [
        {
          id: 'p-pilot-1',
          channel: 'xiaohongshu',
          campaign: '闭门工作坊与首发实测',
          destination: 'https://aerocraft.example.com/launch',
          content: '周四晚 45 分钟线上工作坊实操演示双屏桌面扩展方案',
          status: 'done',
          due: now - 3600_000,
          updated: now,
          detail: '',
          remote_id: null,
          connection: null,
          attempts: 0,
          next_try: 0,
          clicks: 16,
          leads: 4,
          sales: 1,
          revenue_cents: 12900,
        },
        {
          id: 'p-pilot-2',
          channel: 'x',
          campaign: '闭门工作坊与首发实测',
          destination: 'https://aerocraft.example.com/launch',
          content: 'Join our live 45-min desk setup workshop and claim early-bird units.',
          status: 'scheduled',
          due: now + 3600_000,
          updated: now,
          detail: '',
          remote_id: null,
          connection: null,
          attempts: 0,
          next_try: 0,
          clicks: 0,
          leads: 0,
          sales: 0,
          revenue_cents: 0,
        },
      ],
    }),
    now,
  )

  for (const check of ready) {
    assert.equal(check.status, 'ready', `Expected R${check.id} (${check.title}) to be ready, got ${check.status}: ${check.evidence}`)
  }
})
