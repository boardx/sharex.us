import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type Post, type State } from '../src/shared'
import { sales } from '../src/team/sales'

const now = Date.UTC(2027, 2, 28)
function task(id: number, posts: Partial<Post>[], segment?: string) {
  const state: State = {
    workspace: null,
    connections: [],
    routine: null,
    profile: segment
      ? {
          name: 'Example',
          prompt: '内部信息',
          audience: '',
          goal: '',
          plan: 'Solo',
          segment,
          destination: '',
          trialEnd: now,
        }
      : undefined,
    posts: posts.map((p, index) => ({
      id: 'p' + index,
      content: '',
      campaign: '春季',
      status: 'sent',
      due: now,
      updated: now,
      channel: 'x',
      detail: '',
      remote_id: null,
      connection: null,
      attempts: 0,
      next_try: now,
      ...p,
    })),
  }
  const result = sales.run(state, now)[id - 181]
  assert.equal(result.id, id)
  return result
}

test('R181 只对已确认交付且尚无成交的帖子按线索排序', () => {
  const result = task(181, [
    { leads: 7, status: 'manual' },
    { leads: 3, sales: 1 },
    { leads: 1 },
    { leads: 2, status: 'done' },
  ])
  assert.equal(result.postId, 'p3')
  assert.equal(result.priority, 2)
  assert.match(result.evidence, /2 条线索/)
  assert.equal(task(181, [{ leads: 1, sales: 1 }]).priority, 0)
})

test('R182 按业务类型设计资格问题，不将工作区私密文本带入草稿', () => {
  const tech = task(182, [{ leads: 1 }], 'agent')
  assert.match(tech.draft!, /接口/)
  assert.match(task(182, [{ leads: 1 }], 'crossborder').draft!, /交付地区/)
  assert.doesNotMatch(tech.draft!, /内部信息/)
  assert.equal(task(182, [], 'agent').priority, 0)
})

test('R183 定位缺少验收环节的中英文演示邀请', () => {
  const result = task(183, [
    { content: 'Book a demo' },
    { content: '预约演示，说明验收标准' },
    { content: 'demographic' },
  ])
  assert.match(result.evidence, /1 条/)
  assert.match(result.draft!, /验收/)
  assert.equal(task(183, [{ status: 'cancelled', content: '预约演示' }]).priority, 0)
})

test('R184 只根据帖子讨论的主题准备异议说明，不推断实际反馈', () => {
  const result = task(184, [
    { content: 'migration effort' },
    { content: '切换成本' },
    { content: 'training' },
  ])
  assert.match(result.evidence, /2 条/)
  assert.match(result.draft!, /迁移/)
  assert.match(task(184, [{ content: '培训' }]).draft!, /培训/)
  assert.equal(task(184, [{ content: '新品介绍' }]).priority, 0)
})

test('R185 企业评审材料按缺失维度补齐', () => {
  const item = task(185, [{ content: '采购评估包括数据边界' }])
  assert.equal(item.priority, 1)
  assert.match(item.evidence, /支持范围/)
  assert.doesNotMatch(item.evidence, /数据边界/)
  assert.equal(task(185, [{ content: '采购流程须写明数据边界、支持范围、退出方式' }]).priority, 0)
  assert.equal(
    task(185, [
      { content: '采购须写明数据边界' },
      { campaign: '冬季', content: '采购须写明支持范围、退出方式' },
    ]).priority,
    1,
  )
  assert.equal(task(185, [{ content: '欢迎试用' }]).priority, 0)
})

test('R186 高点击高承诺邀请未记录线索时改成低门槛自评', () => {
  const result = task(186, [
    { clicks: 10, content: '立即签约' },
    { clicks: 50, content: '查看详情' },
  ])
  assert.match(result.evidence, /10 次点击/)
  assert.match(result.draft!, /自评/)
  for (const p of [{ clicks: 9 }, { clicks: 10, leads: 1 }, { clicks: 10, sales: 1 }])
    assert.equal(task(186, [{ content: '立即签约', ...p }]).priority, 0)
})

test('R187 按排期满七天的线索帖复查，区分发帖日期和线索年龄', () => {
  const result = task(187, [{ leads: 1, due: now - 7 * day, updated: now }])
  assert.match(result.next, /授权/)
  assert.match(result.evidence, /排期/)
  assert.equal(result.postId, 'p0')
  assert.equal(result.action, 'post')
  assert.equal(result.priority, 2)
  assert.equal(
    task(187, [
      { leads: 2, due: now - 7 * day + 1 },
      { leads: 3, sales: 1, due: now - 8 * day },
    ]).priority,
    0,
  )
})

test('R188 多渠道同活动线索提醒销售先核对跟进人', () => {
  const a = { channel: 'x', leads: 2 }
  const b = { channel: 'wechat', leads: 3 }
  assert.equal(task(188, [a, b]).priority, 2)
  assert.equal(task(188, [a, a]).priority, 0)
  assert.equal(task(188, [a, { ...b, campaign: '其他' }]).priority, 0)
  assert.equal(task(188, [a, { ...b, leads: 0 }]).priority, 0)
  assert.equal(
    task(188, [
      { ...a, campaign: '' },
      { ...b, campaign: '' },
    ]).priority,
    0,
  )
})

test('R189 依据成交选择案例访谈素材并设置授权边界', () => {
  const result = task(189, [{ sales: 2, content: '联系人 123456' }, { sales: 1 }])
  assert.match(result.evidence, /2 笔成交/)
  assert.equal(result.postId, 'p0')
  assert.equal(result.action, 'post')
  assert.match(result.draft!, /授权/)
  assert.doesNotMatch(JSON.stringify(result), /123456/)
  assert.equal(task(189, [{ leads: 1 }]).priority, 0)
})

test('R190 成交后交接材料必须与原活动对应且晚于成交来源帖排期', () => {
  const origin = { sales: 1, due: now - day }
  const handoff = { content: '快速上手指南' }
  assert.equal(task(190, [origin, handoff]).priority, 0)
  assert.equal(task(190, [origin, { ...handoff, campaign: '其他' }]).priority, 1)
  assert.equal(task(190, [origin, { ...handoff, due: now - 2 * day }]).priority, 1)
  assert.equal(task(190, [origin, { ...handoff, due: origin.due }]).priority, 1)
  assert.equal(task(190, [origin, { ...handoff, status: 'draft' }]).priority, 1)
  assert.equal(task(190, []).priority, 0)
})
