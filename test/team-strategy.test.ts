import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type Post, type State } from '../src/shared'
import { strategy } from '../src/team/strategy'

const now = Date.UTC(2027, 3, 21)
const segment = {
  name: '案例',
  plan: 'Team' as const,
  prompt: '发布排期',
  audience: '一人软件公司',
  goal: '预约演示',
  destination: '',
  trialEnd: 0,
}
function item(data: Partial<Post>, i: number): Post {
  return {
    id: String(i),
    content: '测试',
    channel: 'x',
    due: now - day,
    status: 'sent',
    campaign: '春季',
    destination: 'https://example.org/start',
    detail: '',
    connection: null,
    remote_id: null,
    attempts: 0,
    updated: now,
    next_try: now,
    ...data,
  }
}
function run(id: number, rows: Partial<Post>[], other: Partial<State> = {}) {
  const tasks = strategy.run(
    { posts: rows.map(item), workspace: null, routine: null, connections: [], ...other },
    now,
  )
  assert.deepEqual(
    tasks.map((t) => t.id),
    Array.from({ length: 10 }, (_, i) => i + 101),
  )
  return tasks[id - 101]
}

test('R101 只在客群过宽或目标缺失时要求细化购买假设', () => {
  const vague = run(101, [], { profile: { ...segment, audience: '所有人' } })
  assert.equal(vague.priority, 2)
  assert.equal(vague.action, 'compose')
  assert.match(vague.draft!, /角色/)
  assert.equal(run(101, [], { profile: segment }).priority, 0)
  assert.equal(run(101, [], { profile: { ...segment, goal: '' } }).priority, 2)
})
test('R102 识别同名活动落地页混杂并定位对照组', () => {
  const change = { destination: 'https://example.org/offer' }
  const mixed = run(102, [{}, change])
  assert.match(mixed.evidence, /1 个活动/)
  assert.equal(mixed.priority, 2)
  assert.equal(run(102, [{}, { ...change, campaign: '别组' }, { ...change, status: 'draft' }]).priority, 0)
})
test('R103 用计划日期识别跨周获客复现，不能把同日多条当成复现', () => {
  const first = { leads: 2, due: now - 8 * day }
  assert.equal(run(103, [first, { leads: 1 }]).priority, 0)
  assert.equal(run(103, [first, first]).priority, 2)
  assert.equal(run(103, [first, { leads: 2, status: 'manual' }]).priority, 2)
  assert.equal(run(103, [first, { leads: 2, campaign: '其他' }]).priority, 2)
  assert.equal(run(103, [first, { leads: 2, channel: 'wechat' }]).priority, 2)
})
test('R104 只把同一活动同一落地页的跨渠道线索算作迁移成功', () => {
  const a = { leads: 3 }
  const b = { leads: 1, channel: 'linkedin' }
  assert.equal(run(104, [a, b]).priority, 0)
  assert.match(run(104, [a, { ...b, campaign: '另一活动' }]).draft!, /春季/)
  assert.equal(run(104, [a, { ...b, destination: 'https://example.org/other' }]).priority, 1)
  assert.equal(run(104, [a, { ...b, leads: 0 }]).priority, 1)
  assert.doesNotMatch(run(104, [{ ...a, campaign: 'https://example.org/private' }]).draft!, /private/)
})
test('R105 渠道依赖的预警门槛要求至少十条线索并正确合并同渠道', () => {
  const other = { channel: 'wechat', leads: 2 }
  const concentrated = run(105, [{ leads: 3 }, { leads: 5 }, other])
  assert.equal(concentrated.priority, 2)
  assert.match(concentrated.evidence, /X.*80%/)
  assert.equal(run(105, [{ leads: 9 }]).priority, 0)
  assert.equal(run(105, [{ leads: 8 }, { ...other, leads: 3 }]).priority, 0)
})
test('R106 排期份额过高但已有成交的渠道不会被建议让出内容位', () => {
  const rows = [{}, {}, {}, { channel: 'linkedin', leads: 4 }]
  const move = run(106, rows)
  assert.match(move.evidence, /X.*75.*0%/)
  assert.match(move.next, /LinkedIn/)
  assert.equal(run(106, [{ sales: 1 }, ...rows.slice(1)]).priority, 0)
  assert.equal(run(106, rows.slice(1)).priority, 0)
})
test('R107 未来七天排期超过过去四周单周峰值时提示复核人力', () => {
  const upcoming = { status: 'scheduled' as const, due: now }
  const past = [{}, { due: now - day * 8 }, { due: now - day * 29 }]
  assert.equal(run(107, [...past, upcoming, upcoming]).priority, 2)
  assert.equal(run(107, [...past, upcoming, { ...upcoming, due: now + 7 * day }]).priority, 0)
  assert.equal(run(107, [upcoming]).priority, 0)
})
test('R108 在相同渠道、落地页和样本数下才筛选明显落后的方案', () => {
  const a = { campaign: '甲', leads: 5, sales: 2 }
  const b = { campaign: '乙', leads: 1 }
  const result = run(108, [a, a, b, b])
  assert.match(result.evidence, /甲.*乙/)
  assert.equal(result.priority, 2)
  assert.equal(run(108, [a, a, b]).priority, 0)
  assert.equal(run(108, [a, a, b, { ...b, sales: 5 }]).priority, 0)
  assert.equal(run(108, [a, a, b, { ...b, channel: 'wechat' }]).priority, 0)
})
test('R109 重启有成交且沉寂满 30 天的活动，已有排期或新帖时跳过', () => {
  const dormant = { sales: 2, due: now - 30 * day }
  const result = run(109, [dormant])
  assert.match(result.draft!, /春季/)
  assert.equal(result.priority, 1)
  assert.equal(run(109, [dormant, {}]).priority, 0)
  assert.equal(run(109, [dormant, { status: 'scheduled', due: now + day }]).priority, 0)
  assert.equal(run(109, [dormant, { status: 'draft' }]).priority, 0)
  assert.equal(run(109, [{ ...dormant, sales: 0 }]).priority, 0)
})
test('R110 为新一周的实验预留对照，必须匹配同渠道同页面的既有方案', () => {
  const next = { status: 'scheduled' as const, due: now + day }
  const challenger = { ...next, campaign: '新方案' }
  const result = run(110, [{}, challenger])
  assert.equal(result.priority, 1)
  assert.match(result.next, /春季/)
  assert.equal(run(110, [{}, next, challenger]).priority, 0)
  assert.equal(run(110, [{}, { ...challenger, channel: 'wechat' }]).priority, 0)
  assert.equal(run(110, [{}, next]).priority, 0)
})
