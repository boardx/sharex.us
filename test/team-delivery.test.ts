import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type Link, type Post, type State } from '../src/shared'
import { delivery } from '../src/team/delivery'

const now = Date.UTC(2027, 0, 1)
const minute = 60_000
const link: Link = { id: 'accountA', channel: 'x', label: 'privateAccountLabel' }
const base: Post = {
  id: 'p',
  channel: 'x',
  content: 'demo',
  due: now,
  status: 'scheduled',
  detail: '',
  remote_id: null,
  connection: link.id,
  updated: now,
  attempts: 0,
  next_try: now,
}
function task(id: number, posts: Partial<Post>[], connections: Link[] = [link]) {
  const state: State = {
    workspace: { id: 'demo', name: 'demo' },
    posts: posts.map((p) => ({ ...base, ...p })),
    connections,
    routine: null,
  }
  const a = delivery.run(state, now)[id - 151]
  assert.equal(a.id, id)
  return a
}

test('R151 连接须同时匹配原授权 ID 和频道，替换账号不能接管旧排期', () => {
  const a = task(151, [{ connection: 'accountB', id: 'replaced' }, { connection: null }])
  assert.equal(a.postId, 'replaced')
  assert.doesNotMatch(JSON.stringify(a), /account[A-B]|privateAccountLabel/)
  assert.ok(task(151, [{ channel: 'linkedin' }]).priority >= 2)
  assert.equal(task(151, [{}, { status: 'done', connection: 'disabled' }, { connection: null }]).priority, 0)
})
test('R152 仅建议连接实际支持直发且尚未连接的草稿渠道，按渠道去重', () => {
  const drafts: Partial<Post>[] = ['x', 'linkedin', 'linkedin', 'xiaohongshu'].map((channel) => ({
    channel,
    status: 'draft',
  }))
  const a = task(152, drafts)
  assert.match(a.evidence, /1 个/)
  assert.match(a.next, /LinkedIn/)
  assert.equal(a.action, 'channels')
  assert.equal(task(152, drafts, [link, { ...link, id: 'b', channel: 'linkedin' }]).priority, 0)
})
test('R153 自动退避期间提示等待，手动或未重试的计划不计入', () => {
  const a = task(153, [
    { attempts: 1, next_try: now + 61_000 },
    { id: 'soon', attempts: 2, next_try: now + 30_000 },
  ])
  assert.equal(a.postId, 'soon')
  assert.match(a.evidence, /1 分钟/)
  assert.match(a.next, /不要.*重/)
  assert.equal(
    task(153, [
      { attempts: 2, next_try: now },
      { attempts: 0, next_try: now + minute },
      { connection: null, attempts: 1, next_try: now + minute },
    ]).priority,
    0,
  )
})
test('R154 调度逾期取排期和下次执行时间较晚者，五分钟内不报警', () => {
  const late = { due: now - day, next_try: now - 5 * minute }
  assert.equal(task(154, [late]).priority, 3)
  assert.equal(
    task(154, [
      { ...late, due: now },
      { ...late, next_try: late.next_try + 1 },
      { ...late, status: 'manual' },
    ]).priority,
    0,
  )
  assert.equal(task(154, [{ ...late, next_try: now + minute, attempts: 1 }]).priority, 0)
})
test('R155 超过发送租期按更新时间告警，避免用到期时间误判', () => {
  const sending: Partial<Post> = { status: 'sending', due: now - day, updated: now - 5 * minute }
  const a = task(155, [sending])
  assert.equal(a.priority, 3)
  assert.match(a.next, /不要.*重/)
  assert.equal(
    task(155, [
      { ...sending, updated: now - 299_999 },
      { ...sending, status: 'sent' },
    ]).priority,
    0,
  )
})
test('R156 回执未知先核实平台，不把未知当作失败或成功', () => {
  const a = task(156, [
    { status: 'unknown', id: 'ambiguous', detail: 'possiblyPrivate' },
    { status: 'failed' },
  ])
  assert.equal(a.postId, 'ambiguous')
  assert.equal(a.priority, 3)
  assert.match(a.next, /核实.*完成/)
  assert.doesNotMatch(JSON.stringify(a), /possiblyPrivate/)
  assert.equal(task(156, [{ status: 'sent' }, { status: 'failed' }]).priority, 0)
})
test('R157 拒绝回执按授权失败、平台限流与公众号已有草稿分别处置', () => {
  const reject = (detail: string, channel = 'x') => task(157, [{ status: 'failed', channel, detail }])
  assert.match(reject('平台拒绝授权，请检查凭据、发帖权限及令牌有效期').next, /授权/)
  assert.match(reject('平台持续限流，已停止重试，请重新排期').next, /限流/)
  assert.match(reject('公众号已建草稿，平台拒绝提交', 'wechat').next, /原草稿/)
  assert.doesNotMatch(JSON.stringify(reject('privateProviderMessage')), /privateProviderMessage/)
  assert.equal(
    task(157, [
      { id: 'old', status: 'failed', updated: now - day },
      { id: 'new', status: 'failed' },
    ]).postId,
    'new',
  )
  assert.equal(task(157, [{ status: 'done' }]).priority, 0)
})
test('R158 手动待办最早到期优先，满一天升级，已有回流先核实', () => {
  const a = task(158, [{ status: 'manual' }, { id: 'old', status: 'manual', due: now - day, clicks: 1 }])
  assert.equal(a.priority, 3)
  assert.equal(a.postId, 'old')
  assert.match(a.next, /核实/)
  assert.equal(task(158, [{ status: 'manual', due: now - day + 1 }]).priority, 2)
  assert.equal(task(158, [{ status: 'done' }]).priority, 0)
})
test('R159 未来一天内的人工值守排除已授权直发和已过期排期', () => {
  const slot = { due: now + day, connection: null }
  const a = task(159, [{ ...slot, id: 'edge' }, { id: 'future', due: now + 1 }, { connection: null }])
  assert.equal(a.postId, 'edge')
  assert.match(a.evidence, /1 条/)
  assert.equal(
    task(159, [
      { ...slot, due: now + day + 1 },
      { ...slot, due: now - 1 },
      { ...slot, status: 'manual' },
    ]).priority,
    0,
  )
})
test('R160 同渠道十分钟内重复文案按全角和空白规范化，保留最早一条', () => {
  const next = { id: 'duplicate', content: '  ｄｅｍｏ ', due: now + 10 * minute }
  const a = task(160, [next, {}])
  assert.equal(a.postId, 'duplicate')
  assert.equal(a.priority, 3)
  assert.equal(
    task(160, [
      {},
      { ...next, channel: 'linkedin' },
      { ...next, status: 'cancelled' },
      { ...next, due: next.due + 1 },
      { id: 'other', content: 'other' },
    ]).priority,
    0,
  )
  assert.equal(task(160, [{ content: 'a b' }, { content: 'a\n   b', id: 'p2' }]).postId, 'p2')
})
