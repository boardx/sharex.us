import { test } from 'node:test'
import assert from 'node:assert/strict'
import { day, type Billing, type State, type Post } from '../src/shared'
import { success } from '../src/team/success'

const now = Date.UTC(2027, 0, 22)
const trial: Billing = {
  status: 'trial',
  access: true,
  ready: true,
  plan: null,
  portal: false,
  trialEnd: now + 5 * day,
  paidUntil: 0,
  cancelAtEnd: false,
  mode: 'live',
  pending: null,
}
const active: Billing = {
  ...trial,
  status: 'active',
  plan: 'Team',
  trialEnd: now - day,
  paidUntil: now + 16 * day,
  portal: true,
}
const workspace = { id: 'demo-id', name: 'test' }
const post = (status: Post['status'], changes: Partial<Post> = {}): Post => ({
  id: 'owned',
  channel: 'x',
  content: 'hello',
  status,
  due: now,
  updated: now,
  attempts: 0,
  next_try: 0,
  detail: '',
  remote_id: null,
  connection: null,
  ...changes,
})
const review = (
  id: number,
  billing: Billing | undefined = trial,
  posts: Post[] = [],
  overrides: Partial<State> = {},
) =>
  success
    .run({ workspace, billing, posts, routine: null, connections: [], ...overrides }, now)
    .find((t) => t.id === id)!

test('R171 演示转工作区前提示保存本机草稿，剔除示例和已登录用户', () => {
  const demo = review(171, trial, [post('draft'), post('draft', { id: 'sample-abc' })], {
    workspace: null,
    billing: undefined,
  })
  assert.equal(demo.action, 'signup')
  assert.match(demo.evidence, /1 份/)
  assert.match(demo.next, /复制/)
  assert.equal(review(171).priority, 0)
})
test('R172 试用期首稿按实际剩余时间排序，取消内容不算已激活', () => {
  const fresh = review(172, trial, [post('cancelled')])
  assert.equal(fresh.action, 'compose')
  assert.ok(fresh.draft?.includes('受众'))
  assert.ok(review(172, { ...trial, trialEnd: now + day }).priority > fresh.priority)
  assert.equal(review(172, trial, [post('scheduled')]).priority, 0)
  assert.equal(review(172, { ...trial, status: 'internal' }).priority, 0)
})
test('R173 全为草稿且一天未更新才定位最久未处理的一份，不打扰已排期客户', () => {
  const old = post('draft', { id: 'old', updated: now - day * 2 })
  assert.equal(review(173, trial, [post('draft', { updated: now - day }), old]).postId, 'old')
  assert.equal(review(173, trial, [post('draft'), old]).priority, 0)
  assert.equal(review(173, trial, [post('scheduled'), old]).priority, 0)
})
test('R174 首周复盘只计已提交或确认完成内容的累计数据，不把排期误算成发布', () => {
  const row = review(174, trial, [
    post('done', { clicks: 12, leads: 3 }),
    post('sent', { sales: 1 }),
    post('scheduled', { leads: 50 }),
    post('manual', { clicks: 80 }),
  ])
  assert.equal(row.action, 'tracking')
  assert.match(row.evidence, /2 条.*12 次点击.*3 条线索.*1 单/)
  assert.equal(review(174, trial, [post('manual')]).priority, 0)
  assert.equal(review(174, active, [post('sent')]).priority, 0)
})
test('R175 试用关账前识别跨期排期，未开通支付时不催付', () => {
  const near = { ...trial, trialEnd: now + day, ready: false }
  const row = review(175, near, [
    post('scheduled', { due: near.trialEnd }),
    post('scheduled', { due: near.trialEnd - 1 }),
  ])
  assert.equal(row.action, 'calendar')
  assert.match(row.evidence, /1 条/)
  assert.match(row.next, /不会自动扣款/)
  assert.equal(review(175, trial).priority, 0)
  assert.equal(review(175, { ...near, pending: 'Team' }).priority, 0)
})
test('R176 付费客户连续两周无新交付时提示回访，有后续计划不重复打扰', () => {
  const dormant = post('done', { due: now - 14 * day })
  const row = review(176, active, [dormant])
  assert.equal(row.action, 'compose')
  assert.ok(row.priority > 0)
  assert.equal(review(176, active, [dormant, post('draft')]).priority, 0)
  assert.equal(review(176, active, [dormant, post('scheduled')]).priority, 0)
  assert.equal(review(176, { ...active, cancelAtEnd: true }, [dormant]).priority, 0)
  assert.equal(review(176, active, [post('sent', { due: now - 13 * day })]).priority, 0)
})
test('R177 试用期间也能识别未结束的结账，收款服务不可用时引导支持', () => {
  const row = review(177, { ...trial, pending: 'Team' })
  assert.equal(row.priority, 3)
  assert.match(row.next, /不要重复付款/)
  assert.equal(review(177, { ...trial, status: 'pending', ready: false, pending: 'Team' }).action, 'support')
  assert.equal(review(177, trial).priority, 0)
})
test('R178 欠费可能仍有已付权益，仅能在门户可用时引导更新支付方式', () => {
  const overdue = { ...active, status: 'past_due' as const }
  const row = review(178, overdue)
  assert.equal(row.priority, 3)
  assert.equal(row.action, 'billing')
  assert.match(row.evidence, /仍可/)
  assert.equal(review(178, { ...overdue, portal: false, access: false }).action, 'support')
  assert.equal(review(178, active).priority, 0)
})
test('R179 取消续费后预警越过权益边界的待发布内容，避免重复订购', () => {
  const ending = { ...active, cancelAtEnd: true }
  const plan = post('scheduled', { due: ending.paidUntil })
  const row = review(179, ending, [
    plan,
    post('draft', { due: plan.due }),
    post('scheduled', { due: plan.due - 1 }),
  ])
  assert.equal(row.priority, 2)
  assert.equal(row.action, 'calendar')
  assert.match(row.evidence, /1 条/)
  assert.equal(review(179, active, [plan]).priority, 0)
  assert.equal(review(179, { ...ending, trialEnd: plan.due + day }, [plan]).priority, 1)
})
test('R180 权益结束后识别因到期取消的内容，区分自愿撤回和旧结账', () => {
  const closed: Billing = { ...trial, status: 'expired', access: false, trialEnd: now - day, ready: false }
  const row = review(180, closed, [
    post('cancelled', { detail: '试用或订阅结束，排期已取消，请续订后重新审核' }),
    post('cancelled'),
  ])
  assert.equal(row.action, 'support')
  assert.match(row.evidence, /1 条/)
  assert.match(row.next, /重新审核/)
  assert.equal(review(180, { ...closed, ready: true, status: 'canceled' }).action, 'billing')
  assert.equal(review(180, { ...closed, pending: 'Solo' }).priority, 0)
  assert.equal(review(180, trial).priority, 0)
})
