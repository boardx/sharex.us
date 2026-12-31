import assert from 'node:assert/strict'
import test from 'node:test'
import { previewTargetUrl, type Post, type State } from '../src/shared'
import { buyerProduct } from '../src/buyer/product'

const now = Date.UTC(2027, 0, 5, 10)
const basePost = (overrides: Partial<Post> = {}): Post => ({
  id: '11111111-1111-4111-8111-111111111111',
  channel: 'linkedin',
  content: 'How we verify which post brings trial signups.',
  due: now - 3600000,
  status: 'done',
  detail: '',
  remote_id: null,
  connection: null,
  updated: now,
  attempts: 0,
  next_try: now,
  campaign: 'q1-launch',
  destination: 'https://example.com/start?ref=hero#form',
  clicks: 12,
  leads: 2,
  sales: 1,
  revenue_cents: 3900,
  ...overrides,
})

const emptyState: State = { workspace: null, posts: [], connections: [], routine: null }

test('R201–R210 product buyer checks surface 10 persona issues per round and verify zero-click preview URL', () => {
  const preview = previewTargetUrl(basePost())
  const parsed = new URL(preview)
  assert.equal(parsed.origin + parsed.pathname, 'https://example.com/start')
  assert.equal(parsed.hash, '#form')
  assert.equal(parsed.searchParams.get('ref'), 'hero')
  assert.equal(parsed.searchParams.get('utm_source'), 'linkedin')
  assert.equal(parsed.searchParams.get('utm_medium'), 'social')
  assert.equal(parsed.searchParams.get('utm_campaign'), 'q1-launch')
  assert.equal(parsed.searchParams.get('utm_content'), '11111111-1111-4111-8111-111111111111')
  assert.equal(parsed.searchParams.get('sx_post'), '11111111-1111-4111-8111-111111111111')
  assert.equal(previewTargetUrl({ ...basePost(), destination: '' }), '')

  const emptyChecks = buyerProduct.evaluate(emptyState, now)
  assert.deepEqual(
    emptyChecks.map((c) => c.id),
    [201, 202, 203, 204, 205, 206, 207, 208, 209, 210],
  )
  for (const check of emptyChecks) {
    assert.equal(check.issues.length, 10, `R${check.id} must have 10 persona issues`)
    assert.equal(new Set(check.issues.map((i) => i.personaId)).size, 10)
  }

  // Blocker detections: missing tracking link (R201), invalid WeChat headline (R205), auth failure (R210)
  const problematic: State = {
    workspace: { id: 'ws1', name: 'Test' },
    connections: [],
    routine: null,
    posts: [
      basePost({ id: '22222222-2222-4222-8222-222222222222', channel: 'wechat', content: '缺少换行的超长公众号单行内容', destination: '' }),
      basePost({ id: '33333333-3333-4333-8333-333333333333', channel: 'x', status: 'failed', detail: '平台拒绝授权，请检查凭据', destination: '' }),
    ],
  }
  const flagged = buyerProduct.evaluate(problematic, now)
  assert.equal(flagged.find((c) => c.id === 201)?.status, 'blocker')
  assert.equal(flagged.find((c) => c.id === 205)?.status, 'blocker')
  assert.equal(flagged.find((c) => c.id === 210)?.status, 'blocker')

  // Healthy bilingual A/B workspace resolves all R201–R210 to ready
  const healthy: State = {
    workspace: { id: 'ws2', name: 'Healthy' },
    connections: [{ id: 'c1', channel: 'linkedin', label: 'Founder' }],
    routine: null,
    posts: [
      basePost(),
      basePost({
        id: '44444444-4444-4444-8444-444444444444',
        channel: 'wechat',
        content: '简短公众号标题\n这里是完整的正文分析。',
        due: now + 3600000,
      }),
    ],
  }
  const ready = buyerProduct.evaluate(healthy, now)
  assert.ok(ready.every((c) => c.status === 'ready'))
})
