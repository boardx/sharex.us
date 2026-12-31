import assert from 'node:assert/strict'
import test from 'node:test'
import { day, type Post, type State } from '../src/shared'
import { brand } from '../src/team/brand'

const now = Date.UTC(2027, 0, 15)

function check(id: number, input: [string, Partial<Post>?][], voice = '') {
  const posts = input.map(([content, opts], i) => ({
    id: 'p' + i,
    content,
    due: now,
    status: 'draft',
    channel: 'linkedin',
    campaign: 'Launch',
    remote_id: null,
    connection: null,
    updated: now,
    next_try: now,
    attempts: 0,
    detail: '',
    ...opts,
  })) as Post[]
  const state: State = {
    posts,
    workspace: null,
    routine: null,
    connections: [],
    profile: {
      name: 'Example',
      plan: 'Team',
      prompt: '',
      audience: '',
      goal: '',
      brand: voice,
      destination: '',
      trialEnd: now,
    },
  }
  const result = brand.run(state, now)
  const item = result[id - 121]
  assert.equal(item.id, id)
  if (item.action === 'post') assert.ok(posts.some((p) => p.id === item.postId))
  return item
}
test('R121 临近发布的绝对承诺优先复核，排除已撤稿、否定句和退款说明', () => {
  const hit = check(121, [
    ['保证翻倍'],
    ['Guaranteed sales in a week', { status: 'scheduled', due: now + day / 2 }],
  ])
  assert.equal(hit.priority, 3)
  assert.equal(hit.postId, 'p1')
  assert.equal(
    check(121, [
      ['不保证翻倍'],
      ['No guaranteed sales.'],
      ['Money-back guarantee.'],
      ['保证获客', { status: 'cancelled' }],
    ]).priority,
    0,
  )
})
test('R122 数字增长需附测量依据，区分产品规格与已标明样本的报告', () => {
  const task = check(122, [['转化率提升 35%。'], ['Revenue grew 12% last month.']])
  assert.match(task.evidence, /2 篇/)
  assert.equal(task.priority, 2)
  assert.equal(
    check(122, [['支持 100W 快充。'], ['样本为 8 人，效率提升 5%。'], ['Sales rose 9% (n=25).']]).priority,
    0,
  )
})
test('R123 同一活动同一落地页跨渠道核对试用期，避免合并不同套餐', () => {
  const first: [string, Partial<Post>] = [
    '免费试用 7 天',
    { channel: 'wechat', destination: 'https://example.com/a' },
  ]
  const clash = check(123, [
    first,
    ['Start your 14-day free trial.', { destination: 'https://example.com/a' }],
  ])
  assert.match(clash.evidence, /7.*14|14.*7/)
  assert.equal(clash.priority, 2)
  assert.equal(
    check(123, [
      first,
      ['Free trial for 7 days', { destination: 'https://example.com/a' }],
      ['30 天免费试用', { destination: 'https://example.com/b' }],
      ['60 天免费试用', { campaign: 'Other', destination: 'https://example.com/a' }],
    ]).priority,
    0,
  )
})
test('R124 产品名大小写交叉比对，跳过普通词、链接和其他活动', () => {
  const t = check(124, [['Try ShareX'], ['Welcome to sharex.']])
  assert.match(t.evidence, /ShareX.*sharex|sharex.*ShareX/)
  assert.equal(t.priority, 1)
  assert.equal(
    check(124, [['Try ShareX today.'], ['Today visit https://sharex.us'], ['sharex', { campaign: 'Old' }]])
      .priority,
    0,
  )
})
test('R125 找出双语模板空位，保留正常 Markdown 链接和已发布引用', () => {
  const t = check(125, [['欢迎 [产品名]'], ['Open {{your_link}}'], ['Sign up for [your product]']])
  assert.match(t.evidence, /3 篇/)
  assert.equal(t.priority, 2)
  assert.equal(check(125, [['[下载](https://example.com)'], ['{{todo}}', { status: 'done' }]]).priority, 0)
})
test('R126 只标记同渠道近期复用的首句，忽略过期和跨平台原文', () => {
  const hook = '如何判断一条内容是否值得重写'
  const t = check(126, [
    [hook + '？先看点击。', { status: 'done', due: now - day }],
    [hook + '！试试这个流程。'],
  ])
  assert.equal(t.postId, 'p1')
  assert.equal(t.priority, 1)
  assert.equal(
    check(126, [[hook], [hook, { channel: 'x' }], [hook, { status: 'sent', due: now - 31 * day }]]).priority,
    0,
  )
})
test('R127 用可操作的动作替换中英文行话，英文匹配整词', () => {
  assert.match(check(127, [['赋能业务团队']]).next, /帮助/)
  assert.match(check(127, [['Leverage our toolkit.']]).next, /use/i)
  assert.equal(check(127, [['Record deleveraged assets.']]).priority, 0)
})
test('R128 按明确品牌语气识别过多感叹号或被禁用的表情', () => {
  assert.equal(check(128, [['开始了！！']], '专业克制').priority, 1)
  assert.equal(check(128, [['Try this 🙂']], 'No emojis').priority, 1)
  assert.equal(check(128, [['试试吧！！🙂']], '活泼轻松').priority, 0)
  assert.equal(check(128, [['风格朴素。']], '克制').priority, 0)
})
test('R129 将中英文冗长表达压缩为精确的替换建议', () => {
  assert.match(check(129, [['In order to see the report, sign in.']]).next, /「to」/)
  assert.match(check(129, [['对活动进行复盘。']]).next, /「复盘」/)
  assert.equal(check(129, [['复盘这次活动。']]).priority, 0)
})
test('R130 识别作者身份不一致，排除同一人称与直接引语', () => {
  assert.equal(check(130, [['我试了三个方法。我们提供工具。']]).priority, 1)
  assert.equal(check(130, [['I designed this. We use it daily.']]).priority, 1)
  assert.equal(
    check(130, [['我们问「我能试用吗？」'], ['We share our process.'], ['我今天发布新版本。']]).priority,
    0,
  )
})
