import test from 'node:test'
import assert from 'node:assert/strict'
import { model, playgroundExample, cloudflareAdviser, promptFor } from './adviser.mjs'
const now = Date.parse('2026-12-29T15:00:00Z')
const valid = {
  choice: '正文提示',
  hypothesis: '如果提示正文，可能减少首稿错误。',
  stop: '若错误没有减少就停止实验。',
}
const grant = (b) => ({ ...b, reserved: true, expiresMs: now + 60000, paidReserveProtected: true })
test('public Playground response is distinct from usage via a Worker account', () => {
  const sample = playgroundExample('activation')
  assert.equal(sample.source, 'cloudflare-playground')
  assert.equal(sample.model, '@cf/qwen/qwen3.8-27b')
  assert.equal(sample.replayed, true)
  assert.equal(sample.choice, '可编辑样例')
  assert.equal(playgroundExample('retention').source, 'rules')
})
test('one included grant, a single bounded Workers AI call for concurrent strategies, no free-form input', async () => {
  let calls = 0,
    grants = 0
  const run = async (id, payload, options) => {
    calls++
    assert.equal(id, model)
    assert.deepEqual(payload.messages, [{ role: 'user', content: promptFor('activation') }])
    assert.equal(payload.max_completion_tokens, 256)
    assert.equal(payload.store, false)
    assert.equal(payload.chat_template_kwargs.enable_thinking, false)
    assert.ok(options.signal)
    return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(valid) } }] }
  }
  const ask = cloudflareAdviser(
    { AI: { run } },
    (b) => {
      grants++
      return grant(b)
    },
    () => now,
  )
  for (const arg of ['reconcile', { focus: 'activation', details: 'private' }, ['activation'], 'toString'])
    assert.equal((await ask(arg)).source, 'rules')
  assert.equal(calls, 0)
  for (const r of await Promise.all([ask('activation'), ask('activation')])) {
    assert.equal(r.source, 'cloudflare-binding')
    assert.equal(r.advisoryOnly, true)
    assert.equal(r.paidFallback, false)
  }
  assert.equal(calls, 1)
  assert.equal(grants, 1)
})
test('denies absent, stale, paid, unknown, wrong-scope funding and UTC rollover before running', async () => {
  let calls = 0
  const env = {
    AI: {
      run: () => {
        calls++
      },
    },
  }
  for (const patch of [
    { funding: 'paid' },
    { project: 'another' },
    { expiresMs: now },
    { focus: 'delivery' },
    { model: 'other' },
    { ceilingMicros: 1 },
    { paidReserveProtected: false },
    { reserved: false },
  ]) {
    const fn = cloudflareAdviser(
      env,
      (b) => ({ ...grant(b), ...patch }),
      () => now,
    )
    assert.equal((await fn('activation')).source, 'rules')
  }
  for (const fn of [
    cloudflareAdviser({}, grant),
    cloudflareAdviser(env),
    cloudflareAdviser(env, () => null),
    cloudflareAdviser(
      env,
      (b) => ({ ...grant(b), expiresMs: Date.parse('2026-12-30T00:00:02Z') }),
      () => Date.parse('2026-12-29T23:59:59Z'),
    ),
  ]) {
    assert.equal((await fn('activation')).source, 'rules')
  }
  assert.equal(calls, 0)
})
test('timeout, unexpected fields, unsafe or incomplete results stop, never retry through another model', async () => {
  for (const fn of [
    async () => {
      throw Error('down')
    },
    async () => ({ response: { ...valid, notes: 'unsafe' } }),
    async () => ({ response: { ...valid, hypothesis: '如果强行发布首稿，可能更好。' } }),
    async () => ({ response: { ...valid, choice: '新政策' } }),
    async () => ({ choices: [{ finish_reason: 'length', message: { content: JSON.stringify(valid) } }] }),
  ]) {
    let calls = 0
    const ask = cloudflareAdviser(
      {
        AI: {
          run: () => {
            calls++
            return fn()
          },
        },
      },
      grant,
      () => now,
    )
    assert.equal((await ask('activation')).source, 'rules')
    assert.equal((await ask('activation')).source, 'rules')
    assert.equal(calls, 1)
  }
})
test('an allowed model choice changes the private product brief, never the budget or stop decision', async () => {
  const { workerActors } = await import('./edge.mjs')
  const { privateExperiment } = await import('./experiment.mjs')
  let invoked = 0
  const staged = workerActors(
    {
      AI: {
        run: async (id, input) => {
          invoked++
          assert.equal(id, model)
          assert.equal(input.messages[0].content, promptFor('activation'))
          return { response: valid }
        },
      },
    },
    grant,
    () => now,
  )
  const snapshot = {
    mode: 'simulation',
    asOf: new Date(now).toISOString(),
    paid: 0,
    trials: 1,
    drafts: 0,
    signups: 1,
  }
  const strategy = await staged.strategy({ snapshot, history: [], nowMs: now })
  const item = staged.product({ output: { strategy } })
  assert.equal(invoked, 1)
  assert.equal(strategy.advice.source, 'cloudflare-binding')
  assert.equal(strategy.constraints.allowSpend, false)
  assert.equal(strategy.constraints.allowPublish, false)
  assert.match(item.experimentBrief.activity, /空白正文/)
  assert.equal(item.experimentBrief.scope, 'private-rehearsal')
  assert.equal(item.experimentBrief.outcome, null)
  assert.match(privateExperiment({ ...strategy, advice: playgroundExample('activation') }).activity, /样例/)
  assert.equal(privateExperiment({ ...strategy, constraints: { pauseExperiment: true } }), null)
  assert.equal(
    privateExperiment({ ...strategy, experiment: { ...strategy.experiment, id: 'activation-2' } }),
    null,
  )
  const denied = await staged.strategy({ snapshot: { ...snapshot, paid: 1 }, history: [], nowMs: now })
  assert.equal(denied.focus, 'reconcile')
  assert.equal(denied.advice, undefined)
  assert.equal(invoked, 1)
})
