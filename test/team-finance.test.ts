import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type Billing, type Post, type State } from '../src/shared'
import { finance } from '../src/team/finance'

const now = Date.UTC(2027, 5, 2)
const active: Billing = {
  plan: 'Team',
  status: 'active',
  ready: true,
  access: true,
  portal: true,
  trialEnd: 0,
  paidUntil: now + day,
  cancelAtEnd: false,
  mode: 'live',
  pending: null,
}
const sample = { sales: 2, revenue_cents: 20000 }
function run(id: number, rows: Partial<Post>[], other: Partial<State> = {}) {
  const posts: Post[] = rows.map((row, i) => ({
    id: String(i),
    channel: 'x',
    content: '测试',
    due: now - day,
    status: 'done',
    detail: '',
    remote_id: null,
    connection: null,
    updated: now,
    attempts: 0,
    next_try: now,
    ...row,
  }))
  const tasks = finance.run({ posts, connections: [], workspace: null, routine: null, ...other }, now)
  assert.deepEqual(
    tasks.map((t) => t.id),
    Array.from({ length: 10 }, (_, i) => 111 + i),
  )
  return tasks[id - 111]
}

test('R111 待核实的手动帖与状态不明帖单列，定位金额最高的一条', () => {
  const check = run(111, [
    sample,
    { ...sample, status: 'manual' },
    { ...sample, status: 'unknown', revenue_cents: 25000 },
    { ...sample, status: 'draft' },
  ])
  assert.match(check.evidence, /\$450\.00.*69\.2%.*\$200\.00/)
  assert.equal(check.postId, '2')
  assert.equal(check.action, 'post')
  assert.equal(check.priority, 2)
  assert.equal(run(111, [sample, { status: 'manual' }]).priority, 0)
})
test('R112 跨帖客单价按订单笔数加权，排除未确认交付的帖子', () => {
  const avg = run(112, [
    sample,
    { status: 'sent', sales: 1, revenue_cents: 5001 },
    { ...sample, status: 'manual' },
  ])
  assert.match(avg.evidence, /\$83\.34/)
  assert.match(run(112, [{ sales: 2, revenue_cents: 535 }]).evidence, /\$2\.68/)
  assert.doesNotMatch(run(112, [{}]).evidence, /\$0|NaN|Infinity/)
})
test('R113 每次点击对应金额只汇总有点击的引流帖，保留零订单样本', () => {
  const values = run(113, [{ ...sample, clicks: 12 }, { clicks: 4 }, sample])
  assert.match(values.evidence, /\$12\.50/)
  assert.equal(run(113, [sample]).priority, 0)
})
test('R114 每条线索对应金额不纳入仅记录订单的帖子', () => {
  const values = run(114, [{ ...sample, leads: 5 }, { leads: 3 }, sample])
  assert.match(values.evidence, /\$25\.00/)
  assert.equal(run(114, [sample]).priority, 0)
})
test('R115 中位数保留零成交内容并正确处理奇偶样本', () => {
  assert.match(run(115, [{}, sample, {}]).evidence, /中位数 \$0\.00/)
  assert.match(run(115, [{}, sample, { ...sample, status: 'scheduled' }]).evidence, /中位数 \$100\.00/)
  assert.equal(run(115, []).priority, 0)
})
test('R116 只用近三十天排期帖的累计成交额测算覆盖月费所需的贡献率', () => {
  const result = run(116, [sample, { ...sample, due: now - 30 * day - 1 }, { ...sample, due: now + 1 }], {
    billing: active,
  })
  assert.match(result.evidence, /Team.*\$199\.00.*99\.5%/)
  assert.equal(run(116, [{ ...sample, revenue_cents: 19899 }], { billing: active }).priority, 2)
  assert.equal(run(116, [], { billing: active }).priority, 0)
  assert.match(run(116, [sample]).evidence, /Solo.*参考/)
})
test('R117 月费覆盖单量使用未舍入的客单价，区分试用候选档与已付订阅', () => {
  const profile = {
    name: '演示',
    plan: 'Agent' as const,
    prompt: '',
    audience: '',
    goal: '',
    destination: '',
    trialEnd: 0,
  }
  assert.match(run(117, [sample], { profile }).evidence, /Agent.*50%.*10 笔/)
  assert.match(run(117, [sample], { profile, billing: active }).evidence, /Team.*50%.*4 笔/)
  assert.match(run(117, [{ sales: 3, revenue_cents: 23399 }]).evidence, /2 笔/)
  assert.equal(run(117, []).priority, 0)
})
test('R118 压力测试按渠道汇总并扣除第一大来源，零收入不触发', () => {
  const test = run(118, [sample, sample, { ...sample, channel: 'wechat', revenue_cents: 30000 }])
  assert.match(test.evidence, /X.*\$400\.00.*\$300\.00/)
  assert.equal(test.priority, 1)
  assert.equal(run(118, [{}, {}]).priority, 0)
})
test('R119 九折保额所需新增订单取整，精确倍数不多算一笔', () => {
  assert.match(run(119, [{ sales: 9, revenue_cents: 45000 }]).evidence, /多 1 笔/)
  assert.match(run(119, [{ sales: 10, revenue_cents: 45000 }]).evidence, /多 2 笔/)
  assert.equal(run(119, [{}]).priority, 0)
})
test('R120 量化缺失点击路径的金额份额，不把线下登记误判成链接归因', () => {
  const check = run(120, [{ ...sample, clicks: 4 }, sample, { ...sample, status: 'unknown' }])
  assert.equal(check.priority, 2)
  assert.match(check.evidence, /\$200\.00.*50%/)
  assert.equal(run(120, [{ ...sample, clicks: 4 }]).priority, 0)
  assert.equal(run(120, []).priority, 0)
})
