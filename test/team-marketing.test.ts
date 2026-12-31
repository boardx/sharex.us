import assert from 'node:assert/strict'
import test from 'node:test'
import { day, type Post, type State } from '../src/shared'
import { marketing } from '../src/team/marketing'

const now = Date.UTC(2027, 0, 15)
function item(id: number, rows: Partial<Post>[], segment = 'saas') {
  const state: State = {
    workspace: null,
    connections: [],
    routine: null,
    posts: rows.map((p, i) => ({
      id: 'a' + i,
      content: 'We built a new calendar.',
      status: 'sent',
      channel: 'linkedin',
      campaign: '新日历',
      due: now - (i + 1) * day,
      updated: now,
      detail: '',
      next_try: now,
      attempts: 0,
      remote_id: null,
      connection: null,
      ...p,
    })),
    profile: {
      name: 'u',
      plan: 'Team',
      prompt: '',
      goal: '',
      audience: '',
      segment,
      destination: '',
      trialEnd: 0,
    },
  }
  const out = marketing.run(state, now)[id - 131]
  assert.equal(out.id, id)
  if (out.postId) assert.ok(state.posts.some((p) => p.id === out.postId))
  return out
}
const launch = {
  content: 'The new calendar launches on Monday.',
  status: 'scheduled',
  due: now + 4 * day,
} satisfies Partial<Post>
test('R131 上线前为独立首发留出预热日，按活动隔离并执行时间窗', () => {
  const hit = item(131, [launch, { campaign: '另一个活动' }])
  assert.equal(hit.priority, 2)
  assert.match(hit.draft!, /新日历/)
  assert.equal(item(131, [launch, { due: now - day }]).priority, 0)
  assert.equal(item(131, [{ ...launch, due: now + day / 2 }]).priority, 0)
})
test('R132 出海活动按单个活动检查国内和海外渠道覆盖', () => {
  const cn = { channel: 'wechat', content: '新品日历' }
  const hit = item(132, [cn, { campaign: 'other' }], 'crossborder')
  assert.ok(hit.priority)
  assert.match(hit.draft!, /英文/)
  assert.equal(item(132, [cn, {}], 'crossborder').priority, 0)
  assert.equal(item(132, [cn]).priority, 0)
  assert.match(item(132, [{}], 'crossborder').draft!, /中文/)
})
test('R133 选取已交付问题扩写答疑，识别同活动后续答疑和链接参数', () => {
  const question = { content: 'Why did the schedule shift?' }
  const hit = item(133, [question])
  assert.equal(hit.priority, 1)
  assert.match(hit.draft!, /Why did the schedule shift/)
  assert.equal(item(133, [{ content: 'Read https://example.com/x?y=1' }]).priority, 0)
  assert.equal(item(133, [question, { content: 'FAQ for scheduling', status: 'draft' }]).priority, 0)
})
test('R134 促销题材集中时补教程，仅对足量近期样本触发', () => {
  const sale = [{ content: '限时折扣' }, { content: 'Buy now!' }, { content: '立即购买' }]
  const hit = item(134, [...sale, {}])
  assert.match(hit.evidence, /75%/)
  assert.equal(hit.priority, 2)
  assert.equal(item(134, sale).priority, 0)
  assert.equal(item(134, [...sale, {}, {}]).priority, 0)
  assert.equal(item(134, [...sale, { due: now - 31 * day }]).priority, 0)
})
test('R135 同一渠道相邻排期太近时定位后一条，跨渠道和草稿不冲突', () => {
  const close = { ...launch, due: launch.due + 89 * 60000 }
  const hit = item(135, [close, launch])
  assert.equal(hit.postId, 'a0')
  assert.match(hit.evidence, /89 分钟/)
  assert.equal(item(135, [launch, { ...close, due: launch.due + 90 * 60000 }]).priority, 0)
  assert.equal(item(135, [launch, { ...close, channel: 'x' }, { ...close, status: 'draft' }]).priority, 0)
})
test('R136 用同渠道历史中位间隔识别断更，未来已有排期时不重复提醒', () => {
  const history = [10, 12, 14, 25].map((d) => ({ due: now - d * day }))
  const gap = item(136, history)
  assert.match(gap.evidence, /2 天.*10 天/)
  assert.equal(gap.priority, 2)
  assert.equal(item(136, [...history, launch]).priority, 0)
  assert.equal(item(136, history.slice(0, 3)).priority, 0)
})
test('R137 用高点击图文选视频题材，排除已有视频、未发布稿和低样本', () => {
  const best = { campaign: '方法', clicks: 25, content: 'Schedule reviews on Friday.' }
  const hit = item(137, [{ clicks: 15 }, best, { clicks: 100, status: 'draft' }])
  assert.match(hit.draft!, /Schedule reviews/)
  assert.match(hit.evidence, /25/)
  assert.equal(item(137, [best, { channel: 'tiktok', campaign: '方法', status: 'draft' }]).priority, 0)
  assert.equal(item(137, [{ clicks: 9 }]).priority, 0)
})
test('R138 跨渠道同文剔除网址和空白，面向待发渠道提供改编动作', () => {
  const text = 'A weekly content calendar for independent creators.'
  const original = { content: text + ' https://example.com/' }
  const copy = {
    content: '  ' + text + '  ',
    channel: 'xiaohongshu',
    status: 'draft',
  } satisfies Partial<Post>
  const hit = item(138, [original, copy])
  assert.equal(hit.postId, 'a1')
  assert.match(hit.next, /小红书/)
  assert.equal(item(138, [original, { ...copy, channel: 'linkedin' }]).priority, 0)
  assert.equal(item(138, [original, { ...copy, campaign: 'Else' }]).priority, 0)
})
test('R139 首发后仅在跟进窗口内提议操作示例，跳过已排期的下一篇', () => {
  const published = { ...launch, status: 'done', due: now - 3 * day } satisfies Partial<Post>
  assert.equal(item(139, [published]).priority, 2)
  assert.equal(item(139, [published, { ...launch, content: '使用说明' }]).priority, 0)
  assert.equal(item(139, [{ ...published, due: now - day }]).priority, 0)
  assert.equal(item(139, [{ ...published, due: now - 9 * day }]).priority, 0)
})
test('R140 连续五篇单向传播时建议投票，识别中英文回应邀请并限制窗口', () => {
  const oneWay = [{}, {}, {}, {}, {}]
  const task = item(140, [...oneWay, { content: 'Vote below' }])
  assert.equal(task.priority, 1)
  assert.match(task.draft!, /选项/)
  assert.equal(item(140, [{ content: '请留言' }, ...oneWay]).priority, 0)
  assert.equal(item(140, [{ content: 'Reply below.' }, ...oneWay]).priority, 0)
  assert.equal(item(140, oneWay.slice(1)).priority, 0)
})
