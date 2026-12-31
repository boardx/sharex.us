import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlan } from '../public/plan.mjs'
import { buildPlan, loadPlan, presets } from '../public/workbook.mjs'
import { buyerNote, evaluateValue, evaluateReview, restoreNumbers } from '../public/value.mjs'

const original = () =>
  createPlan({
    url: 'https://example.org',
    brief: 'Software for video studios',
    goal: 'Book 10 demos',
    lang: 'en',
    channels: ['website', 'linkedin'],
  })
function review(patch) {
  const p = original()
  assert.equal(p.measurement.value, null)
  assert.equal(p.review, undefined)
  restoreNumbers(p, { target: p.measurement.target, ...patch }, null)
  assert.equal(p.measurement.value, null)
  assert.equal(p.measurement.qualityValue, null)
  return evaluateReview(p.review)
}
const experiment = { exposedA: 120, outcomesA: 12, exposedB: 80, outcomesB: 16 }
test('R061 | 目标只有静态说明 | 允许手动登记累计成果并区分未知与零 | 空白要求补数且已核零值引导排查入口', () => {
  assert.equal(review({}).next, 'collect')
  assert.equal(review({ primary: 0 }).next, 'reach')
  for (const primary of [-1, NaN, true, '0', Infinity, 2.5, 1e14])
    assert.equal(review({ primary }).next, 'collect')
})
test('R062 | 目标偏差无法修订 | 可更正目标与计算未完成量 | 下调目标后差额归零且原目标未被覆盖', () => {
  const p = original()
  assert.equal(p.measurement.target, 10)
  assert.equal(review({ primary: 8 }).gap, 2)
  assert.equal(review({ primary: 8, target: 5 }).gap, 0)
  assert.equal(review({ primary: 8, target: 0 }).gap, null)
  const weekly = buildPlan({ ...presets('en')[0], goal: 'Book 8 demos per week' })
  const legacy = { ...weekly, review: { day: 7, primary: 2, target: 8 } }
  const imported = loadPlan(JSON.stringify(legacy))
  assert.equal(imported.measurement.target, 8)
  assert.equal(imported.review.target, null)
  assert.equal(evaluateReview(imported.review).due, null)
  imported.review.target = 30
  assert.equal(evaluateReview(imported.review).due, 5)
  assert.equal(loadPlan(JSON.stringify(imported)).review.target, null)
  const explicit = buildPlan({ ...presets('en')[0], goal: 'Book 8 demos in 30 days' })
  explicit.review = { day: 7, primary: 2, target: 9 }
  assert.equal(loadPlan(JSON.stringify(explicit)).review.target, 9)
})
test('R063 | 仅第七与第十四天有参考 | 每日按三十天目标计算应达量 | 第十六天目标十应达六且已达四落后二', () => {
  assert.equal(review({ day: 16, primary: 4 }).pace, 6)
  assert.equal(review({ day: 16, primary: 4 }).due, 2)
  assert.equal(review({ day: 16, primary: 7 }).due, 0)
  assert.equal(review({ day: 31, primary: 4 }).due, null)
  for (const goal of [
    'Book 8 demos per week',
    'Book 8 demos in 7 days',
    'Book 8 demos over 90 days',
    'Book 8 demos per day',
    'Book 8 demos quarterly',
    'Book 8 demos in 4 weeks',
    'Book 8 demos weekly for 30 days',
    'Book 8 demos in 30 working days',
    'Book 8 demos in 130 days',
    '每周获得 8 次演示预约',
    '7 天内获得 8 次演示预约',
    '每日获得 8 次演示预约',
    '本季度获得 8 次演示预约',
    '每月获得 8 次演示预约',
  ]) {
    const p = buildPlan({ ...presets('en')[0], goal })
    assert.equal(p.measurement.target, 8, goal)
    restoreNumbers(p, { day: 7, primary: 2 }, null)
    const stats = evaluateReview(p.review)
    for (const k of ['pace', 'gap', 'due', 'needed']) assert.equal(stats[k], null, goal + ' / ' + k)
  }
  for (const goal of [
    'Book 8 demos',
    'Book 8 demos in 30 days',
    '30-day goal of 8 demos',
    '30 天内获得 8 次演示预约',
  ]) {
    const p = buildPlan({ ...presets('en')[0], goal })
    restoreNumbers(p, { day: 7, primary: 2 }, null)
    assert.equal(p.review.target, 8, goal)
    assert.equal(evaluateReview(p.review).due, 0)
  }
})
test('R064 | 目标未拆解到剩余日期 | 按剩余天数计算追赶速度并收口 | 最后两天需日均三且结束后不除零', () => {
  assert.equal(review({ day: 28, primary: 4 }).needed, 3)
  assert.equal(review({ day: 30, primary: 4 }).needed, null)
  assert.equal(review({ day: 30, primary: 4 }).next, 'close')
  assert.equal(review({ day: 30, primary: 11 }).needed, 0)
})
test('R065 | 忽略结果质量 | 校验后续人数是否属于同一批成果 | 九成可计算且倒挂或零分母不展示比例', () => {
  assert.equal(review({ primary: 10, follow: 9, mature: true }).quality, 0.9)
  assert.equal(review({ primary: 0, follow: 0, mature: true }).quality, null)
  assert.equal(review({ primary: 9, follow: 10, mature: true }).next, 'correct')
  assert.equal(review({ primary: 9, follow: 10, mature: true }).quality, null)
})
test('R066 | 跟进尚未结束就催改方案 | 按观察期和流失阶段决定下一步 | 同一批数据在到期后才排查交接', () => {
  assert.equal(review({ primary: 10 }).next, 'verify')
  assert.equal(review({ primary: 10, follow: 8 }).next, 'wait')
  assert.equal(review({ primary: 10, follow: 8, mature: true }).next, 'handoff')
  assert.equal(review({ primary: 10, follow: 10, mature: true }).next, 'review')
})
test('R067 | 复盘缺乏前次参照 | 设立期内比较基准并保留负变化 | 跨日减少一能呈现且同日不冒充变化', () => {
  const prior = { day: 4, primary: 8 }
  assert.equal(review({ prior, day: 6, primary: 7 }).change, -1)
  assert.equal(review({ prior, day: 4, primary: 9 }).change, null)
  assert.equal(review({ prior, day: 3, primary: 9 }).change, null)
})
test('R068 | 两个标题只有文字 | 为每组录入独立有效人数及达成人数 | 不等分组各自算率且拒绝超分母', () => {
  assert.equal(review(experiment).a.rate, 0.1)
  assert.equal(review(experiment).b.rate, 0.2)
  assert.equal(review({ ...experiment, exposedA: 0, outcomesA: 0 }).test, 'incomplete')
  assert.equal(review({ ...experiment, outcomesB: 81 }).test, 'invalid')
})
test('R069 | 跨口径比较容易误判 | 需确认样本互斥且时间口径一致 | 未确认或导入伪布尔值时不比较', () => {
  for (const comparable of [undefined, false, 1, 'yes']) {
    const s = review({ ...experiment, comparable })
    assert.equal(s.delta, null)
    assert.equal(s.test, 'scope')
  }
})
test('R070 | 仅靠绝对人数比较两组 | 输出百分点差值和方向性复测建议 | 人数较少的一组可有更高达成率且同率不定胜者', () => {
  const equal = { ...experiment, comparable: true, outcomesB: 8 }
  assert.equal(review(equal).test, 'tie')
  assert.equal(review({ ...equal, outcomesB: 10 }).test, 'B')
  assert.equal(review({ ...equal, outcomesB: 4 }).test, 'A')
  assert.equal(review({ ...experiment, comparable: true }).delta, 10)
})
const inputs = {
  before: 30,
  after: 10,
  monthly: 12,
  hourly: 100,
  volume: 15,
  apiNeed: false,
  budget: 50,
  months: 3,
  setup: 75,
}
function cost(patch) {
  const p = original()
  assert.equal(p.value, undefined)
  restoreNumbers(p, null, { ...inputs, ...patch })
  assert.equal(p.status, 'draft')
  return evaluateValue(p.value)
}
test('R071 | 套餐试算不比较流程 | 计算包含审核时间的单次时间差 | 节省二十分钟或多花五分钟都保留符号', () => {
  assert.equal(cost({}).minutes, 20)
  assert.equal(cost({ after: 35 }).minutes, -5)
  assert.equal(cost({ after: 0.25 }).minutes, 29.75)
  assert.equal(cost({ after: null }).minutes, null)
})
test('R072 | 无法衡量重复工作的价值 | 结合月频次和时薪折算时间 | 十二次各省二十分钟折合四小时且未知时薪不估钱', () => {
  assert.equal(cost({}).hours, 4)
  assert.equal(cost({}).gross, 400)
  assert.equal(cost({ hourly: null }).gross, null)
  assert.equal(cost({ hourly: 0 }).gross, 0)
  assert.equal(cost({ monthly: 0 }).hours, null)
})
test('R073 | 接入 MCP 或 API 不改变自助套餐报价 | 企业询价不计入净值 | 覆盖零用量、两档边界和超额', () => {
  assert.deepEqual(
    cost({}).options.map((p) => p.net),
    [361, 201],
  )
  for (const [volume, fee] of [
    [0, 39],
    [5, 39],
    [20, 39],
    [21, 199],
    [40, 199],
    [41, null],
    [80, null],
    [81, null],
  ]) {
    assert.equal(cost({ volume }).fee, fee)
    assert.deepEqual(cost({ volume, apiNeed: true }), cost({ volume }))
  }
  assert.equal(cost({ volume: null }).decision, 'volume')
  assert.equal(cost({ volume: 90 }).decision, 'size')
})
test('R074 | 未核对公司月费上限 | 显示各档剩余预算并阻止超额建议 | 相差一美分也会建议暂缓采购', () => {
  const s = cost({ budget: 38.99 })
  assert.equal(s.plan.room, -0.01)
  assert.equal(s.decision, 'budget')
  assert.equal(cost({ budget: 39 }).plan.room, 0)
  assert.equal(cost({ budget: null }).decision, 'limit')
})
test('R075 | 不知道每次要省多少时间才回本 | 反算覆盖订阅费的单次最低节省时间 | 每月十二次时薪一百需节省一点九五分钟', () => {
  assert.equal(cost({}).breakEven, 1.95)
  assert.equal(cost({ hourly: 0 }).breakEven, null)
  assert.equal(cost({ volume: 81 }).breakEven, null)
})
test('R076 | 一次性投入经常被遗漏 | 合并初始投入与多月订阅成本 | 三个月加七十五美元初始投入共一百九十二美元', () => {
  assert.equal(cost({}).cost, 192)
  assert.equal(cost({ setup: 0 }).cost, 117)
  assert.equal(cost({ setup: null }).cost, null)
  assert.equal(cost({ months: 13 }).cost, null)
})
test('R077 | 回报判断缺少分母 | 分开期内净价值与投入回报率 | 三个月净价值一千零八美元且回报率百分之五百二十五', () => {
  assert.equal(cost({}).benefit, 1008)
  assert.equal(cost({}).roi, 5.25)
  assert.equal(cost({ after: 30 }).roi, -1)
  assert.equal(cost({ hourly: null }).roi, null)
  assert.equal(cost({ after: 35 }).decision, 'skip')
})
test('R078 | 不知道何时收回投入 | 按每月净价值计算首个回收月份 | 覆盖不了初始投入的评估期会被标出', () => {
  assert.equal(cost({ setup: 361 }).payback, 1)
  assert.equal(cost({ setup: 361.01 }).payback, 2)
  assert.equal(cost({ setup: 2000 }).decision, 'horizon')
  assert.equal(cost({ hourly: 0 }).payback, null)
})
test('R079 | 只看理想节省时间 | 用节省时间减半模拟保守情形 | 试算转负时优先建议试用复测', () => {
  assert.equal(cost({}).cautious, 408)
  assert.equal(cost({ hourly: 20 }).cautious, -72)
  assert.equal(cost({ hourly: 20 }).decision, 'pilot')
  assert.equal(cost({}).decision, 'validate')
  assert.equal(cost({ after: 34 }).cautious, null)
})
test('R080 | 采购结果难以脱离产品复核 | 生成只含受控数值的双语评估单 | 可复算费用且不带产品原文或身份字段', () => {
  const extra = { ...inputs, private: 'never include', customer: 'user@example.invalid' }
  const p = restoreNumbers(original(), { primary: 1, extra, prior: { day: 3, primary: 1, extra } }, extra)
  assert.deepEqual(p.value, inputs)
  assert.deepEqual(p.review.prior, { day: 3, primary: 1 })
  for (const lang of ['en', 'zh']) {
    const txt = buyerNote({ ...extra, apiNeed: true }, lang)
    assert.match(txt, /Solo/)
    assert.match(txt, /MCP.*API/)
    assert.doesNotMatch(txt, /499|Platform/)
    assert.match(txt, /\$192/)
    assert.match(txt, /525%/)
    assert.match(txt, lang === 'en' ? /No payment/ : /没有付款/)
    assert.doesNotMatch(txt, /never include|example|video studios|undefined|NaN|Infinity/)
  }
  assert.match(buyerNote({}, 'en'), /—/)
})
