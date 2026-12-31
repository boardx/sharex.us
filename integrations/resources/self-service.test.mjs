import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rehearsal, unitCosts } from './self-service.mjs'
import { targetsFor } from '../../src/offline.ts'
const day = '2026-12-28'
const meter = {
  counter: 'sx.ai',
  unit: 'neurons',
  period: day,
  allocated: 10,
  remaining: 10,
  used: 0,
  reserveForPaid: 5,
}
const job = { funding: 'included', qualityVerified: true, maxExtraMicros: 0, sequence: 1, upperBound: 5 }
const brief = {
  channels: ['wechat', 'linkedin', 'xiaohongshu'],
  tone: 'plain',
  brand: 'PRIVATE_GUIDE',
  language: 'auto',
  prompt: 'Studio 12 opens Friday. 周五开放。',
}
const reply = {
  wechat: '周五开放\n\n工作室周五开放。',
  linkedin: 'Studio 12 opens Friday. How will your team prepare?',
  xiaohongshu: '工作室周五开放，想先了解什么？',
}
test('B11 unit economics require matched nonzero denominator and observed inputs', () => {
  for (const accepted of [null, 0, undefined, -1]) {
    assert.deepEqual(unitCosts({ accepted, neurons: 10, netMicros: 0 }), {
      neuronsPerAccepted: null,
      usdMicrosPerAccepted: null,
    })
  }
  assert.deepEqual(unitCosts({ accepted: 2, neurons: 10, netMicros: null }), {
    neuronsPerAccepted: 5,
    usdMicrosPerAccepted: null,
  })
})
test('B11 unknown budget, stale period, unverified quality, paid or over-reserve use only rules', async () => {
  for (const [m, j] of [
    [{ remaining: null }, {}],
    [{ allocated: null }, {}],
    [{ used: null }, {}],
    [{ reserveForPaid: null }, {}],
    [{ period: '2026-12-27' }, {}],
    [{}, { qualityVerified: null }],
    [{}, { maxExtraMicros: null }],
    [{}, { maxExtraMicros: 1 }],
    [{}, { funding: 'paid' }],
    [{}, { upperBound: 6 }],
  ]) {
    assert.equal(
      (await rehearsal({ ...meter, ...m }, day)(brief, { ...job, ...j }, reply)).source,
      'template',
    )
  }
})
test('B11 fixture only: single reviewed response, replay and exhaustion never infer twice', async () => {
  const run = rehearsal(meter, day)
  assert.equal((await run(brief, job, reply)).source, 'ai')
  assert.equal((await run(brief, job, reply)).source, 'template')
  assert.equal((await run(brief, { ...job, sequence: 2 }, reply)).source, 'template')
})
test('B11 simulated invalid outputs fall back on all channels', async () => {
  for (const patch of [
    { linkedin: 'Join 500 teams' },
    { wechat: 'English only' },
    { xiaohongshu: '@所有人' },
    { linkedin: 'Visit https://example.invalid' },
    { linkedin: '' },
    { wechat: '中文'.repeat(20000) },
  ]) {
    const result = await rehearsal(meter, day)(brief, job, { ...reply, ...patch })
    assert.equal(result.source, 'template')
  }
})
for (const language of ['zh', 'en'])
  for (const channel of ['wechat', 'linkedin', 'xiaohongshu']) {
    test(
      'B11 local template ' + channel + ' ' + language + ' source preservation, cap and disclosure',
      async () => {
        const prompt =
          language === 'zh' ? '工作室周五开放。限 12 席。' : 'Studio opens Friday. Capacity is 12.'
        const input = { ...brief, prompt, language, channels: [channel] }
        const r = await rehearsal({ ...meter, remaining: null }, day)(input, job, reply)
        assert.equal(r.source, 'template')
        assert.match(r.note, /本地模板/)
        const text = r.variants[channel]
        assert.ok(Array.from(text).length <= targetsFor(input)[0].limit)
        assert.ok(text.replace(/\s+/g, '').includes(prompt.replace(/\s+/g, '')))
        assert.ok(!text.includes(brief.brand))
      },
    )
  }
