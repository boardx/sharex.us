import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlan } from './plan.mjs'

const brief = Object.freeze({
  url: 'https://example.com',
  brief: 'Our AI studio turns screen recordings into bilingual launch videos for software founders.',
  goal: 'Book 10 demos with founders',
  lang: 'en',
  channels: Object.freeze(['website']),
})
test('planner works offline and uses no inferred results or channel authorization', () => {
  const original = globalThis.fetch
  globalThis.fetch = () => {
    throw Error('No network permitted')
  }
  try {
    const p = createPlan(brief)
    assert.deepEqual(p, JSON.parse(JSON.stringify(createPlan(brief))))
    assert.equal(p.segment, 'studio')
    assert.equal(p.goalType, 'booking')
    assert.deepEqual(
      p.drafts.map((x) => x.channel),
      ['website'],
    )
    assert.ok(p.drafts[0].body.includes(brief.brief))
    assert.ok(p.drafts.every((x) => x.status === 'private_draft'))
    assert.equal(p.measurement.value, null)
    assert.equal(p.measurement.qualityValue, null)
    assert.equal(p.measurement.target, 10)
    assert.match(p.measurement.checkpoint, /3 by day 7 and 5 by day 14/)
    assert.equal(p.mode, 'rules_only')
    assert.equal(p.status, 'draft')
  } finally {
    globalThis.fetch = original
  }
})
test('Chinese software brief yields relevant CTA and uses only selected channels over 30 days', () => {
  const p = createPlan({
    ...brief,
    lang: 'zh',
    channels: ['wechat', 'linkedin', 'xiaohongshu'],
    goal: '30 天新增 100 个试用用户',
    brief: '我们的软件能帮助小团队分析每周产品更新。',
  })
  assert.equal(p.segment, 'saas')
  assert.equal(p.strategy.cta, '开始试用')
  assert.deepEqual(
    p.schedule.map((x) => x.day),
    Array.from({ length: 30 }, (_, i) => i + 1),
  )
  assert.equal(new Set(p.schedule.map((x) => x.task)).size, 30)
  assert.ok(p.schedule.every((x) => x.status === 'proposed' && p.drafts.find((d) => d.channel === x.channel)))
  assert.equal(p.measurement.target, 100)
  assert.match(p.measurement.checkpoint, /24/)
  assert.match(p.drafts[0].review, /朋友圈/)
  assert.match(p.drafts[1].review, /个人/)
  assert.match(p.drafts[2].review, /手动|自行/)
})
test('the brief and goal change strategy, CTA and measurement without treating a date as a goal', () => {
  const tests = [
    ['A shop for local coffee supplies', 'Get 12 sales in 30 days', 'commerce', 'purchase'],
    ['A course for aspiring woodworkers', 'Renew subscriptions in 2027', 'education', 'return'],
    ['Advisory for technical founders', 'Book demos for 30 days', 'service', 'booking'],
    ['Open community for founders', 'Build awareness in 2027', 'general', 'interest'],
  ]
  const plans = tests.map(([description, goal, id, type]) => {
    const p = createPlan({ ...brief, brief: description, goal })
    assert.equal(p.segment, id)
    assert.equal(p.goalType, type)
    if (type !== 'purchase') assert.equal(p.measurement.target, null)
    return p
  })
  for (const values of [
    plans.map((p) => p.strategy.audience),
    plans.map((p) => p.strategy.cta),
    plans.map((p) => p.measurement.metric),
  ])
    assert.equal(new Set(values).size, 4)
})
test('malformed, private and unauthorized inputs are rejected without reflecting them', () => {
  for (const url of [
    'http://example.com',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'https://portal.internal',
    'https://example.com/?token=hidden',
    'https://me:secret@example.com',
    'https://example.com/path',
    'https://example.com:8080',
    'https://...',
  ]) {
    assert.throws(() => createPlan({ ...brief, url }), /^TypeError: Invalid public brief$/)
  }
  for (const patch of [
    { lang: 'xx' },
    { channels: [] },
    { channels: ['email'] },
    { channels: ['constructor'] },
    { channels: ['website', 'website'] },
    { brief: 'short' },
    { brief: 'a'.repeat(601) },
    { goal: ' ' },
    { goal: 'Contact client@example.net' },
    { brief: 'Use password: do not print' },
    { brief: '<script>bad()</script>' },
    { goal: 'Call +1 333 555 1234' },
    { token: 'never read' },
  ]) {
    assert.throws(() => createPlan({ ...brief, ...patch }), /^TypeError: Invalid public brief$/)
  }
})
test('all proposed Official Account titles fit the first-line rule without relying on host length', () => {
  for (const lang of ['en', 'zh']) {
    for (const topic of ['studio', 'course', 'software', 'consulting', 'retail', 'stationery']) {
      const p = createPlan({
        ...brief,
        lang,
        url: 'https://long-public-company-name-for-a-workshop.example.com',
        brief: 'New public offer for ' + topic,
        channels: ['wechat'],
      })
      const [article] = p.drafts
      assert.ok([...article.title].length > 0 && [...article.title].length <= 32)
      assert.ok(article.body.trim())
      assert.match(article.review, /permanent cover media ID|永久封面素材 ID/)
    }
  }
})
