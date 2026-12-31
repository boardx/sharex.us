import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type Post, type State } from '../src/shared'
import { analytics } from '../src/team/analytics'

const now = Date.UTC(2027, 4, 1)
const dest = 'https://example.com/offer'
const before = { due: now - 8 * day, clicks: 100, leads: 10, content: '先介绍问题' }
const after = { due: now - 7 * day, clicks: 150, leads: 30, content: '先展示方案' }
function task(id: number, posts: Partial<Post>[]) {
  const state: State = {
    workspace: null,
    routine: null,
    connections: [],
    posts: posts.map((p, i) => ({
      id: 'p' + i,
      channel: 'x',
      content: '文案' + i,
      due: now - 10 * day,
      status: 'sent',
      detail: '',
      remote_id: null,
      connection: null,
      updated: now,
      attempts: 0,
      next_try: 0,
      campaign: 'Spring',
      destination: dest,
      ...p,
    })),
  }
  const item = analytics.run(state, now)[id - 191]
  assert.equal(item.id, id)
  return item
}

test('R191 交付帖追踪覆盖分母剔除待发和不确定状态', () => {
  const item = task(191, [
    {},
    { status: 'done', destination: '' },
    { status: 'manual' },
    { status: 'unknown' },
    { status: 'draft' },
  ])
  assert.match(item.evidence, /1 \/ 2/)
  assert.equal(item.priority, 1)
  assert.equal(task(191, []).priority, 0)
  assert.equal(task(191, [{}]).priority, 0)
})

test('R192 用统一大小写、全半角及空白找出拆分的活动组，不泄露原始标签', () => {
  const item = task(192, [
    { campaign: 'Ａ  B' },
    { campaign: 'a b' },
    { campaign: 'a b' },
    { campaign: '' },
    { campaign: 'C' },
  ])
  assert.match(item.evidence, /1 组/)
  assert.equal(item.priority, 1)
  assert.doesNotMatch(item.evidence, /Ａ/)
  assert.equal(task(192, [{ campaign: 'A' }, { campaign: 'A' }, { campaign: 'B' }]).priority, 0)
})

test('R193 与真实跳转参数覆盖逻辑一致，保留自定义 utm_content，避免泄漏值', () => {
  const item = task(193, [
    { destination: dest + '?utm_source=x&utm_medium=social&utm_campaign=Spring&utm_content=ad&sx_post=p0' },
    { destination: dest + '?sx_post=private-value' },
    { destination: dest + '?utm_source=x&utm_source=unwanted' },
  ])
  assert.equal(item.postId, 'p1')
  assert.match(item.evidence, /2 条/)
  assert.doesNotMatch(item.evidence, /private-value/)
  assert.equal(
    task(193, [{ campaign: '', destination: dest + '?utm_campaign=sharex&utm_content=legacy' }]).priority,
    0,
  )
})

test('R194 单帖漏斗倒挂不能被其他帖子正向总量抵消', () => {
  const item = task(194, [
    { clicks: 100, leads: 80 },
    { clicks: 1, leads: 2, sales: 3 },
    { clicks: 1, leads: 0, sales: 2 },
  ])
  assert.match(item.evidence, /1 条.*2 条/)
  assert.equal(item.postId, 'p1')
  assert.equal(task(194, [{ clicks: 5, leads: 5, sales: 5 }]).priority, 0)
  assert.equal(task(194, [{ destination: '', leads: 3 }]).priority, 0)
})

test('R195 筛出尚未确认交付就已有归因事件的来源，先核回执', () => {
  const item = task(195, [
    { status: 'manual', clicks: 3 },
    { status: 'unknown', sales: 1 },
    { status: 'done', sales: 4 },
  ])
  assert.match(item.evidence, /2 条/)
  assert.equal(item.priority, 2)
  assert.equal(task(195, [{ status: 'manual' }, { status: 'done', clicks: 1 }]).priority, 0)
})

test('R196 观察基线按点击量加权，排除新帖和异常分母', () => {
  const item = task(196, [
    { clicks: 10, leads: 5 },
    { clicks: 90, leads: 5 },
    { clicks: 1, leads: 2 },
    { due: now, clicks: 90 },
    { clicks: 8, leads: 1, sales: 2 },
  ])
  assert.match(item.evidence, /10 \/ 100.*10.0%/)
  assert.doesNotMatch(task(196, [{ clicks: 0 }]).evidence, /%|NaN|Infinity/)
})

test('R197 只配对同活动同渠道同目的页、排期相差一周内的不同文案', () => {
  assert.match(task(197, [before, after]).evidence, /1 组/)
  for (const mismatch of [
    { campaign: '其他' },
    { channel: 'wechat' },
    { destination: dest + '?q=1' },
    { content: ' 先介绍问题 ' },
    { due: now },
    { due: now - 16 * day },
  ]) {
    assert.match(task(197, [before, { ...after, ...mismatch }]).evidence, /0 组/)
  }
  assert.match(
    task(197, [
      { ...before, campaign: '' },
      { ...after, campaign: '' },
    ]).evidence,
    /0 组/,
  )
})

test('R198 对比样本点击量达到四倍时告警，不误报为随机分配异常', () => {
  const item = task(198, [before, { ...after, clicks: 400 }])
  assert.equal(item.priority, 2)
  assert.match(item.evidence, /4.0 倍/)
  assert.equal(task(198, [before, { ...after, clicks: 399 }]).priority, 0)
  assert.equal(task(198, []).priority, 0)
})

test('R199 取最近可配对文案按时间计算百分点差，不按最大提升挑样本', () => {
  const other = [
    { ...before, campaign: '旧', due: now - 18 * day },
    { ...after, campaign: '旧', due: now - 16 * day, leads: 120 },
  ]
  const item = task(199, [after, ...other, before])
  assert.match(item.evidence, /\+10.0 个百分点/)
  assert.match(item.next, /因果/)
  assert.match(task(199, [before, { ...after, leads: 0 }]).evidence, /-10.0 个百分点/)
  assert.doesNotMatch(task(199, [before]).evidence, /百分点/)
})

test('R200 按二项模型规划未来独立访客等分实验，零样本与边界基线先试跑', () => {
  const item = task(200, [before])
  assert.match(item.evidence, /3837/)
  assert.match(item.next, /独立访客/)
  for (const p of [
    { clicks: 0 },
    { clicks: 99, leads: 10 },
    { clicks: 100, leads: 99 },
    { clicks: 100, leads: 0 },
  ]) {
    assert.doesNotMatch(task(200, [p]).evidence, /每组|Infinity|NaN/)
  }
})
