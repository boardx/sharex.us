// Pure planner contracts. Simulated inputs only. No DOM, storage, network or accounts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPlan, presets, validateForm, loadPlan, handoff } from '../public/workbook.mjs'
import { draftBlocker } from '../public/editor.mjs'

const channels = ['website', 'linkedin', 'wechat', 'xiaohongshu']
const noLinks = /https?:\/\/|sharex-offline|previous\.example\.org|(?:→|·)\s*$/imu
const reopen = (plan) => loadPlan(JSON.stringify(plan))
const entry = (lang) => ({
  ...presets(lang)[0],
  channels: ['linkedin'],
  noSite: true,
  url: 'https://previous.example.org/old?code=synthetic',
})

test('EN01 · one LinkedIn draft and a four-channel campaign retain independent edits', () => {
  for (const lang of ['en', 'zh']) {
    const single = buildPlan(entry(lang))
    assert.deepEqual(
      single.drafts.map((d) => d.channel),
      ['linkedin'],
    )
    assert(single.schedule.every((d) => d.channel === 'linkedin'))
    single.drafts[0].title = lang === 'en' ? 'A custom launch' : '修改后的发布计划'
    const original = JSON.stringify(single)
    const multi = buildPlan({ ...single.workbook.input, channels })
    assert.deepEqual(
      multi.drafts.map((d) => d.channel),
      channels,
    )
    assert.deepEqual([...new Set(multi.schedule.map((d) => d.channel))], channels)
    assert(!multi.drafts.some((d) => d.title === single.drafts[0].title))
    assert.equal(JSON.stringify(single), original)
    assert.deepEqual(reopen(single).drafts, single.drafts)
  }
})

test('EN02 · skipping a site strips stale and fallback domains across both languages and every channel subset', () => {
  for (const lang of ['en', 'zh'])
    for (const sample of presets(lang)) {
      for (let mask = 1; mask < 16; mask++) {
        const chosen = channels.filter((_, i) => mask & (1 << i))
        const plan = buildPlan({ ...sample, noSite: true, channels: chosen, url: entry(lang).url })
        const restored = reopen(plan)
        for (const p of [plan, restored]) {
          assert.equal(p.site, null)
          assert.equal(p.lang, lang)
          assert.equal(p.workbook.input.noSite, true)
          assert.equal(p.workbook.input.url, '')
          assert.deepEqual(
            p.drafts.map((d) => d.channel),
            chosen,
          )
          assert.equal(draftBlocker(p), null)
          assert.doesNotMatch(JSON.stringify(p), noLinks)
          const text = handoff(p)
          assert.doesNotMatch(text, noLinks)
          assert.match(text, lang === 'en' ? /No website provided/ : /暂未提供网站/)
        }
        assert.deepEqual(restored.drafts, plan.drafts)
        assert.deepEqual(restored.experiment, plan.experiment)
      }
    }
})

test('EN02 · an optional website still needs a deliberate choice, old v2 documents need no flag', () => {
  for (const flag of ['true', 1, null, {}]) {
    const raw = { ...entry('en'), noSite: flag, url: 'example.org' }
    assert.equal(validateForm(raw).issue, 'url')
    assert.throws(() => buildPlan(raw))
  }
  const original = buildPlan({ ...entry('en'), noSite: false, url: 'example.org' })
  assert.equal(original.site, 'https://example.org')
  delete original.workbook.input.noSite
  assert.deepEqual(reopen(original).drafts, original.drafts)
  const tampered = structuredClone(original)
  tampered.workbook.input.noSite = true
  assert.throws(() => reopen(tampered))
})

test('EN02 · the internal placeholder cannot be added to a brief or smuggled back in edited text', () => {
  const alias = 'ShArEx-OfFlInE.ExAmPlE'
  for (const field of ['brief', 'goal', 'audience', 'proof']) {
    for (const value of [alias, '//example.org']) {
      const raw = { ...entry('en'), [field]: 'Review this release ' + value }
      assert.equal(validateForm(raw).issue, field)
      assert.throws(() => buildPlan(raw))
    }
  }
  for (const field of ['title', 'body']) {
    const p = buildPlan(entry('zh'))
    p.drafts[0][field] += ' ' + alias
    assert.equal(draftBlocker(p), 'linkedin')
    assert.throws(() => handoff(p))
    assert.throws(() => reopen(p))
  }
  assert.equal(validateForm({ ...entry('en'), url: alias, noSite: false }).issue, 'url')
})

test('EN02 · adding a real website back only generates the allowed links and never reuses a stale site', () => {
  for (const lang of ['en', 'zh']) {
    const before = reopen(buildPlan({ ...entry(lang), channels }))
    const raw = { ...before.workbook.input, noSite: false }
    for (const url of ['', 'http://example.org', 'example.org/path', 'example.org?ref=demo'])
      assert.equal(validateForm({ ...raw, url }).issue, 'url')
    const after = buildPlan({ ...raw, url: 'EXAMPLE.ORG/' })
    assert.equal(after.site, 'https://example.org')
    assert.ok(after.experiment.b.endsWith('example.org'))
    for (const draft of after.drafts) {
      assert.equal(draft.body.includes(after.site), ['linkedin', 'wechat'].includes(draft.channel))
    }
    after.drafts[1].body += ' https://example.org/updates'
    assert.equal(draftBlocker(after), null)
    const linked = reopen(after)
    assert.match(handoff(linked), /https:\/\/example\.org\/updates/)
    assert.doesNotMatch(handoff(buildPlan({ ...linked.workbook.input, noSite: true })), noLinks)
    assert.doesNotMatch(JSON.stringify(before), noLinks)
  }
})

test('EN02 · product names, version numbers and ordinary domain mentions remain intact in no-site exports', () => {
  const p = buildPlan({
    ...entry('en'),
    brief: 'Our software release v2.0.1 helps agency teams review product updates.',
  })
  p.drafts[0].body += ' Compare the launch on example.org to release 1.4.2.'
  assert.match(handoff(reopen(p)), /release v2\.0\.1/)
  assert.match(handoff(reopen(p)), /example\.org to release 1\.4\.2/)
})

test('EN05 · switching outcomes refreshes goal counts, draft actions and the calendar without changing the previous file', () => {
  for (const lang of ['en', 'zh']) {
    const original = buildPlan(entry(lang))
    const saved = JSON.stringify(original)
    for (const [en, zh, kind, n] of [
      ['Start 20 trials', '获得 20 个试用', 'trial', 20],
      ['Get 5 orders', '获得 5 个订单', 'purchase', 5],
      ['Book 10 demos', '获得 10 次演示预约', 'booking', 10],
    ]) {
      const goal = lang === 'en' ? en : zh
      const active = reopen(buildPlan({ ...original.workbook.input, goal }))
      assert.equal(active.goal, goal)
      assert.equal(active.goalType, kind)
      assert.equal(active.measurement.target, n)
      assert.equal(active.measurement.value, null)
      assert.equal(active.review.target, n)
      assert.ok(active.drafts[0].body.endsWith(active.strategy.cta))
      assert.ok(active.schedule[6].task.includes(active.measurement.metric))
      assert.ok(active.schedule[9].task.includes(active.strategy.cta))
      assert.doesNotMatch(handoff(active), noLinks)
    }
    assert.equal(JSON.stringify(original), saved)
  }
})
