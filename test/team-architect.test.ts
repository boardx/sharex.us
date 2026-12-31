import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day, type AgentKey, type Billing, type Post, type Routine, type State } from '../src/shared'
import { architect } from '../src/team/architect'

const now = Date.UTC(2027, 0, 1)
const blank: State = { workspace: { id: 'demo', name: 'demo' }, routine: null, posts: [], connections: [] }
const billing: Billing = {
  status: 'active',
  plan: 'Agent',
  access: true,
  mode: 'test',
  portal: true,
  ready: true,
  trialEnd: 0,
  paidUntil: now + day,
  cancelAtEnd: false,
  pending: null,
}
const rule: Routine = {
  brief: {
    prompt: '开源插件新增导入功能',
    channels: ['x', 'wechat'],
    language: 'auto',
    tone: '自然',
    brand: '',
    goal: '安装',
    audience: '产品经理',
  },
  interval_days: 7,
  next_run: now + day,
  last_result: '',
}
const key: AgentKey = { id: '1', name: 'Demo job', scope: 'draft', created: now }
const draft: Post = {
  id: 'p',
  channel: 'x',
  content: 'demo',
  due: now,
  status: 'draft',
  detail: '',
  remote_id: null,
  connection: null,
  updated: now,
  attempts: 0,
  next_try: now,
}
function task(id: number, data: Partial<State>) {
  const output = architect.run({ ...blank, ...data }, now)[id - 141]
  assert.equal(output.id, id)
  return output
}

test('R141 周期简报单独检查原文、受众与目标，不借用未下发的档案', () => {
  const a = task(141, { routine: { ...rule, brief: { ...rule.brief, audience: ' ', goal: '' } } })
  assert.match(a.evidence, /1\s*\/\s*3/)
  assert.match(a.next, /受众.*目标/)
  assert.equal(a.action, 'routine')
  assert.equal(task(141, { routine: rule }).priority, 0)
})
test('R142 发出敏感输入提醒且不在诊断中复述疑似凭据', () => {
  const marker = 'Bearer exampleFakeCredentialOnlyForTest'
  const state = {
    routine: { ...rule, brief: { ...rule.brief, brand: marker } },
    posts: [{ ...draft, content: marker }],
  }
  const a = task(142, state)
  assert.equal(a.priority, 3)
  assert.equal(a.action, 'routine')
  assert.ok(!JSON.stringify(architect.run({ ...blank, ...state }, now)).includes('exampleFake'))
  assert.equal(task(142, { posts: state.posts }).postId, draft.id)
  const profile = {
    name: 'example',
    plan: 'Agent' as const,
    prompt: 'API_KEY=exampleCredentialForDemo',
    audience: '编辑',
    goal: '报名',
    destination: '',
    trialEnd: 0,
  }
  assert.match(task(142, { profile, routine: rule }).evidence, /工作区档案/)
  assert.equal(task(142, { posts: [{ ...draft, content: 'Learn to use a Bearer token' }] }).priority, 0)
})
test('R143 模板降级预检按渠道计入追踪短链和 Unicode 字数', () => {
  const brief = { ...rule.brief, prompt: '🚀'.repeat(90) }
  const a = task(143, { routine: { ...rule, brief: { ...brief, destination: 'https://example.org/' } } })
  assert.match(a.evidence, /1\s*\/\s*2/)
  assert.match(a.next, /X/)
  assert.equal(task(143, { routine: { ...rule, brief } }).priority, 0)
  assert.match(
    task(143, { routine: { ...rule, brief: { ...brief, channels: ['legacy'] } } }).next,
    /可用渠道/,
  )
})
test('R144 分辨模型不可用、输出未通过检查和正常生成', () => {
  const report = (last_result: string) => task(144, { routine: { ...rule, last_result } })
  assert.match(report('AI 暂时不可用。本地模板保留原文语言。').evidence, /不可用/)
  assert.match(report('AI 输出未通过检查。本地模板保留原文语言。').evidence, /未通过/)
  assert.match(report('今日 AI 次数已用完。本地模板保留原文语言。').evidence, /额度/)
  assert.equal(report('AI 草稿已生成，请核对事实、链接和各平台的表达。').priority, 0)
  assert.equal(report('正在生成草稿').priority, 0)
})
test('R145 周期任务逾期时区分权益暂停与调度延迟，预留五分钟', () => {
  const routine = { ...rule, next_run: now - 300_000 }
  assert.equal(task(145, { routine }).action, 'support')
  assert.equal(
    task(145, { routine, billing: { ...billing, access: false, status: 'expired' } }).action,
    'billing',
  )
  assert.equal(task(145, { routine: { ...rule, next_run: now - 299_999 } }).priority, 0)
})
test('R146 草稿滞留按最后更新满三天计，先审最老一份', () => {
  const old = { ...draft, updated: now - 3 * day }
  const stale = { ...draft, updated: now - 5 * day, id: 'older' }
  const a = task(146, { posts: [draft, old, stale, { ...stale, id: 'sent', status: 'done', updated: 0 }] })
  assert.equal(a.postId, 'older')
  assert.match(a.evidence, /2 份/)
  assert.equal(task(146, { posts: [{ ...old, updated: old.updated + 1 }] }).priority, 0)
})
test('R147 只对有接入意图和可用权限的工作区建议创建起草密钥', () => {
  assert.equal(task(147, { billing }).action, 'keys')
  assert.ok(task(147, { billing, keys: [{ ...key, scope: 'event' }] }).priority > 0)
  assert.equal(task(147, { billing, keys: [key] }).priority, 0)
  assert.equal(task(147, { billing: { ...billing, plan: 'Team' } }).priority, 0)
  for (const plan of ['Solo', 'Team'] as const) {
    const profile = {
      name: 'Studio',
      prompt: '',
      audience: '',
      goal: '',
      plan,
      segment: 'agent',
      trialEnd: 0,
    }
    const advice = task(147, { billing: { ...billing, plan }, profile })
    assert.equal(advice.action, 'keys')
    assert.equal(advice.priority, 1)
  }
  assert.equal(task(147, { billing: { ...billing, access: false } }).priority, 0)
  assert.equal(task(147, {}).priority, 0)
})
test('R148 同用途同权限密钥按标准化名称定位重叠，不跨权限误报', () => {
  const extra = { ...key, name: '  DEMO Job ', id: '2' }
  const a = task(148, { keys: [key, extra] })
  assert.ok(a.priority > 0)
  assert.doesNotMatch(a.evidence, /demo/i)
  assert.equal(task(148, { keys: [key, { ...extra, scope: 'report' }] }).priority, 0)
})
test('R149 使用建议轮换周期而非假设密钥失效，满额时先腾名额', () => {
  const old = { ...key, created: now - 90 * day }
  const a = task(149, { keys: [key, old] })
  assert.match(a.evidence, /1 把/)
  assert.match(a.next, /新.*旧/)
  assert.match(task(149, { keys: [old], billing: { ...billing, plan: 'Solo' } }).next, /创建/)
  assert.doesNotMatch(task(149, { keys: [old], billing: { ...billing, access: false } }).next, /创建/)
  const keys = Array.from({ length: 20 }, (_, i) => ({ ...old, id: String(i) }))
  assert.match(task(149, { keys }).next, /名额/)
  assert.equal(task(149, { keys: [{ ...old, created: old.created + 1 }] }).priority, 0)
})
test('R150 权益暂停时提示撤销旧密钥，所有有效套餐、试用和内部工作区均不提示', () => {
  const state = { keys: [key], billing: { ...billing, plan: 'Solo' as const, access: false } }
  const a = task(150, state)
  assert.ok(a.priority >= 2)
  assert.match(a.next, /撤销/)
  for (const plan of ['Solo', 'Team', 'Agent'] as const) {
    assert.equal(task(150, { ...state, billing: { ...billing, plan } }).priority, 0)
  }
  assert.equal(task(150, { ...state, billing: { ...billing, status: 'trial', plan: null } }).priority, 0)
  assert.equal(task(150, { ...state, billing: { ...billing, status: 'internal', plan: null } }).priority, 0)
  assert.equal(task(150, { billing: state.billing }).priority, 0)
})
