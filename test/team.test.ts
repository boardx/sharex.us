import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Post, State } from '../src/shared'
import { runTeam, transition } from '../src/team'
import { prepareBrief } from '../src/team/worker'

const now = Date.UTC(2027, 0, 15)
const sample: Post = {
  id: 'example',
  channel: 'linkedin',
  status: 'done',
  content: '试用每周内容计划',
  destination: 'https://example.org',
  due: now - 1000,
  updated: now,
  clicks: 12,
  leads: 3,
  sales: 1,
  revenue_cents: 3900,
  detail: '',
  remote_id: null,
  connection: null,
  attempts: 0,
  next_try: 0,
}
const state: State = {
  workspace: { id: 'team', name: '工作区' },
  connections: [],
  posts: [sample, { ...sample, id: 'preview', status: 'draft' }],
  routine: null,
}

test('decisions reopen on escalation or a new post, counters only include delivered posts', () => {
  const report = runTeam(state, now)
  assert.deepEqual(report.counts, { delivered: 1, clicks: 12, leads: 3, sales: 1 })
  const task = report.tasks.find((t) => t.priority > 0)!
  const row = transition(task, 'done', report.counts, now)
  for (const [override, expected] of [
    [{}, 'done'],
    [{ level: task.priority - 1 }, 'open'],
    [{ target: 'older-post' }, 'open'],
  ] as const) {
    const check = runTeam(state, now, [{ ...row, ...override }]).tasks.find((t) => t.id === row.id)
    assert.equal(check?.phase, expected)
  }
})

test('credential-like source material stays out of the AI request', async () => {
  const report = runTeam(state, now)
  let count = 0
  const ai = {
    run: async () => {
      count++
      return {}
    },
  } as unknown as Ai
  const profile = {
    name: 'Test',
    plan: 'Team' as const,
    prompt: 'client_secret=' + 'S'.repeat(18),
    audience: '客户',
    goal: '试用',
    trialEnd: 0,
    destination: '',
  }
  assert.equal((await prepareBrief(async () => ai, report.tasks[0], { ...state, profile })).source, 'rule')
  assert.equal(count, 0)
})

test('work product review blocks invented authorization instructions and performance-linked contract terms', async () => {
  const report = runTeam(state, now)
  for (const [id, deliverable] of [
    [152, '选择 LinkedIn 并完成 OAuth 授权。'],
    [183, '若没有有效线索，可终止合作，无需额外费用。'],
    [101, '请带着一个产品页申请试点。'],
  ] as const) {
    const ai = {
      run: async () => ({
        response: { proposal: '把验收步骤写清楚。', deliverable, review: '每周检查交付记录。' },
      }),
    } as unknown as Ai
    const task = report.tasks.find((t) => t.id === id)!
    const value = await prepareBrief(async () => ai, task, state)
    assert.equal(value.source, 'rule')
    assert.ok(!JSON.stringify(value).includes(deliverable))
  }
})
