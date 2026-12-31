import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ux } from '../src/team/ux'
import type { Post } from '../src/shared'

const draft = (content: string, changes: Partial<Post> = {}): Post => ({
  content,
  id: 'review',
  status: 'draft',
  channel: 'linkedin',
  connection: null,
  remote_id: null,
  attempts: 0,
  next_try: 0,
  due: 0,
  updated: 0,
  detail: '',
  ...changes,
})
const inspect = (id: number, ...posts: Post[]) =>
  ux.run({ posts, workspace: null, routine: null, connections: [] }, 0).find((t) => t.id === id)!
const linked = { destination: 'https://example.org/start' }

test('R161 首句按中英文占位估算手机行数，打开最长的待改草稿', () => {
  assert.equal(inspect(161, draft('文'.repeat(54)), draft('x'.repeat(108))).priority, 0)
  const row = inspect(
    161,
    draft('文'.repeat(56)),
    draft('A'.repeat(145), { id: 'long' }),
    draft('文'.repeat(200), { status: 'sent' }),
  )
  assert.equal(row.postId, 'long')
  assert.match(row.evidence, /5 行/)
  assert.equal(inspect(161, draft('先看结论！' + 'A'.repeat(145))).priority, 0)
})
test('R162 识别长段，分段后恢复通过', () => {
  const p = '先读结论。'.repeat(17)
  const row = inspect(162, draft(p + p))
  assert.equal(row.priority, 2)
  assert.match(row.evidence, /10 行/)
  assert.equal(inspect(162, draft(p + '\n' + p)).priority, 0)
})
test('R163 提取挤在同一行的连续编号，不误报小数或分行步骤', () => {
  assert.equal(inspect(163, draft('1、定位 2、起草 3、审核')).action, 'post')
  assert.equal(inspect(163, draft('Steps: 1) test 2) review 3) ship')).priority, 1)
  assert.equal(inspect(163, draft('1.9 2.8 3.5'), draft('1. first\n2. next\n3. last')).priority, 0)
})
test('R164 标签堆遮挡首屏时建议后移，不把文末标签或 Markdown 标题算入', () => {
  assert.equal(inspect(164, draft('#试用 #指南 读者最关心什么？')).priority, 1)
  assert.equal(inspect(164, draft('试用指南\n#试用 #指南'), draft('# Title\n## List')).priority, 0)
})
test('R165 识别连续朗读负担，避免把家庭表情算成多个图标', () => {
  assert.equal(inspect(165, draft('你好！👍🏼👍🏼👍🏼')).priority, 1)
  assert.equal(inspect(165, draft('一家人👨‍👩‍👧‍👦出门啦'), draft('🛍️ 购物 🎁 礼物 💡 灵感')).priority, 0)
})
test('R166 附带落地页时识别含糊的链接标签，已有具体动作则不提醒', () => {
  assert.equal(inspect(166, draft('分享一个工具。\n点这里！', linked)).priority, 2)
  assert.equal(inspect(166, draft('Click here', linked)).priority, 2)
  assert.equal(inspect(166, draft('点击这里领取报告', linked), draft('点击这里')).priority, 0)
})
test('R167 合并正文链接与附加追踪链接统计入口数，不回显 URL', () => {
  const row = inspect(167, draft('材料见 https://example.org/secret。', linked))
  assert.match(row.evidence, /2 个/)
  assert.doesNotMatch(JSON.stringify(row), /secret/)
  const bodyOnly = inspect(167, draft('https://example.org/a 和 https://example.org/b'))
  assert.match(bodyOnly.evidence, /正文共计 2 个入口/)
  assert.doesNotMatch(bodyOnly.evidence, /追踪链接/)
  assert.equal(
    inspect(167, draft('材料见 https://example.org/secret'), draft('资料下载', linked)).priority,
    0,
  )
})
test('R168 限制外链的渠道只对正文直点指令提醒复核', () => {
  const copy = '点击下方链接预约演示'
  assert.equal(inspect(168, draft(copy, { ...linked, channel: 'instagram' })).priority, 2)
  assert.equal(
    inspect(168, draft(copy, linked), draft('预约入口见主页', { ...linked, channel: 'instagram' })).priority,
    0,
  )
})
test('R169 扫码路径仅在缺少同机备选入口时需要复核', () => {
  assert.equal(inspect(169, draft('请扫描二维码加入活动')).priority, 1)
  assert.equal(
    inspect(
      169,
      draft('扫码报名', linked),
      draft('扫码或长按识别二维码报名'),
      draft('扫码或访问 https://example.org'),
    ).priority,
    0,
  )
})
test('R170 仅比较显式语言路径与长正文，不推断内容，也不泄露地址参数', () => {
  const text = '领取我们的实操案例，轻松完成第一条帖子的发布与效果追踪。'
  const row = inspect(170, draft(text, { destination: 'https://example.org/en-US/offer?secret=value' }))
  assert.equal(row.priority, 1)
  assert.doesNotMatch(JSON.stringify(row), /secret|example/)
  assert.equal(
    inspect(
      170,
      draft('Join our free hands-on workshop next week.', { destination: 'https://example.org/zh/' }),
    ).priority,
    1,
  )
  assert.equal(
    inspect(
      170,
      draft(text, { destination: 'https://example.org/energy' }),
      draft(text, { destination: 'invalid' }),
      draft('hello', { destination: 'https://example.org/zh' }),
    ).priority,
    0,
  )
})
