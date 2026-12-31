import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { snapshotOf, historical } from './evidence.mjs'
import { localDB } from './local-db.mjs'
import { journal, advance, control, tasks } from './kernel.mjs'
// The local runner imports the existing TypeScript team implementation.
import 'tsx'
const { runDue, present } = await import('./runner.mjs')

const now = Date.parse('2027-02-04T12:00:00Z')
const sample = { mode: 'simulation', asOf: new Date(now).toISOString(), signups: 1, trials: 1, drafts: 0 }
const handlers = Object.fromEntries(
  tasks.map(([, , key]) => [
    key,
    ({ snapshot }) => ({
      mode: snapshot.mode,
      asOf: snapshot.asOf,
      focus: 'activation',
      experiment: { id: 'a', startedAt: snapshot.asOf },
    }),
  ]),
)
handlers.review = () => ({ preview: true, production: false })
async function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sharex-os-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const open = async (mode = 'simulation') => {
    const db = localDB(join(dir, 'os.sqlite'))
    return { db, s: await journal(db, mode) }
  }
  return open
}
test('reject wrong scope, future dates, personal fields, inconsistent subsets and fabricated zero', async (t) => {
  const open = await setup(t),
    { db, s } = await open()
  assert.throws(() => snapshotOf({ ...sample, extra: 'not allowed' }, 'simulation'))
  assert.throws(() => snapshotOf(sample, 'live'))
  assert.throws(() => snapshotOf({ ...sample, trials: 2 }, 'simulation'))
  assert.throws(() => historical({ current: {}, as_of: 'invalid' }))
  assert.equal(snapshotOf(sample, 'simulation').paid, null)
  await assert.rejects(advance(s, sample, handlers, { clock: () => now - 1 }))
  await assert.rejects(advance(s, { ...sample, mode: 'historical' }, handlers))
  assert.equal((await s.read()).total, 0)
  db.close()
})
test('two processes race without duplicate work, original scope never replays a conflicting snapshot', async (t) => {
  const open = await setup(t),
    one = await open(),
    two = await open(),
    other = await open('historical')
  let runs = 0
  const h = {
    ...handlers,
    strategy: async (a) => {
      runs++
      await new Promise((resolve) => setTimeout(resolve, 15))
      return handlers.strategy(a)
    },
  }
  await Promise.all([one, two].map((x) => advance(x.s, sample, h, { clock: () => now })))
  assert.equal(runs, 1)
  assert.equal((await two.s.read()).total, 1)
  assert.equal((await other.s.read()).total, 0)
  assert.equal(await advance(one.s, sample, h, { clock: () => now }), 0)
  await assert.rejects(advance(one.s, { ...sample, drafts: 1 }, h, { clock: () => now }))
  for (const item of [one, two, other]) item.db.close()
})
test('crash mid-cycle, recover after 25 hours and refuse late results', async (t) => {
  const open = await setup(t),
    { db, s } = await open()
  let time = now
  const clock = () => time
  await advance(s, sample, handlers, { clock, limit: 2 })
  db.close()
  const a = await open(),
    b = await open()
  const result = await advance(
    a.s,
    sample,
    {
      ...handlers,
      growth: async () => {
        time += 90000000
        await advance(b.s, sample, handlers, { clock })
        return { late: true }
      },
    },
    { clock },
  )
  assert.equal(result, 0)
  const data = await a.s.read()
  assert.equal(data.last.tasks[0].attempts, 1)
  assert.equal(data.last.tasks[2].attempts, 2)
  assert.equal(data.last.output.growth.late, undefined)
  a.db.close()
  b.db.close()
})
test('bounded backoff, terminal queue, explicit recovery, no error contents', async (t) => {
  const open = await setup(t),
    { db, s } = await open()
  let time = now
  const clock = () => time
  const broken = {
    ...handlers,
    team: () => {
      throw Error('never retain me')
    },
  }
  await advance(s, sample, broken, { clock })
  assert.equal(await advance(s, sample, broken, { clock }), 0)
  for (const ms of [30000, 60000]) {
    time += ms
    await advance(s, sample, broken, { clock })
  }
  time += 86400000
  assert.equal(await advance(s, sample, handlers, { clock }), 0)
  assert.equal((await s.read()).dead.role, 'Team')
  assert.ok(!JSON.stringify(await s.read()).includes('never retain me'))
  await control(s, 'retry', time)
  await advance(s, sample, handlers, { clock })
  assert.equal((await s.read()).total, 1)
  db.close()
})
test('pause fences an in-flight handler, preview restore keeps audit and history', async (t) => {
  const open = await setup(t),
    { db, s } = await open()
  const clock = () => now + 1000
  await advance(
    s,
    sample,
    {
      ...handlers,
      strategy: async (a) => {
        await control(s, 'pause', now)
        return handlers.strategy(a)
      },
    },
    { clock },
  )
  assert.equal((await s.read()).total, 0)
  await control(s, 'resume', now)
  await advance(s, sample, handlers, { clock })
  const next = { ...sample, asOf: new Date(now + 1000).toISOString() }
  await advance(s, next, handlers, { clock })
  assert.equal(await control(s, 'rollback'), null)
  await control(s, 'pause')
  assert.equal(present(await s.read()).operations.canRollback, true)
  await control(s, 'rollback')
  assert.equal((await s.read()).previewPrior, true)
  assert.equal(present(await s.read(), now, now + 1).operations.nextDue, null)
  assert.equal(present(await s.read()).operations.canRollback, false)
  assert.equal(await control(s, 'rollback'), null)
  assert.equal(await control(s, 'resume'), null)
  assert.equal((await s.read()).paused, true)
  assert.equal((await s.read()).history.length, 2)
  await control(s, 'restore')
  assert.equal((await s.read()).previewPrior, false)
  db.close()
})
test('empty journal retains lane and a held preview cannot be selected as a rollback', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  assert.equal(present(await s.read()).mode, 'simulation')
  assert.equal(present(await (await journal(db, 'historical')).read()).mode, 'historical')
  const clock = () => now + 1000
  await advance(s, sample, { ...handlers, review: () => ({ preview: false }) }, { clock })
  await advance(s, { ...sample, asOf: new Date(clock()).toISOString() }, handlers, { clock })
  await control(s, 'pause')
  assert.equal(present(await s.read()).operations.canRollback, false)
  assert.equal(await control(s, 'rollback'), null)
})
test('reject drift before resuming active work and recover it when the source window advances', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  const clock = () => now + 2000
  const active = { ...sample, asOf: new Date(now + 1000).toISOString() }
  const conflicting = { ...active, drafts: 1 }
  const later = { ...sample, asOf: new Date(clock()).toISOString() }
  await advance(s, sample, handlers, { clock })
  await advance(s, active, handlers, { clock, limit: 1 })
  const before = await s.read()
  await assert.rejects(advance(s, conflicting, handlers, { clock }), /conflicting/)
  assert.equal(await advance(s, sample, handlers, { clock }), 0)
  await assert.rejects(
    runDue(s, { clock, handlers, source: () => [sample, conflicting, later] }),
    /conflicting/,
  )
  assert.deepEqual(await s.read(), before)
  assert.equal(await runDue(s, { clock, handlers, source: () => [later] }), tasks.length * 2 - 1)
  assert.deepEqual(
    (await s.read()).history.map((row) => row.snapshot.asOf),
    [sample, active, later].map((row) => row.asOf),
  )
})
test('invalid strategy stays with its producer and explicit retry clears backoff immediately', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  let at = now
  const clock = () => at
  const broken = {
    ...handlers,
    strategy: () => ({ mode: 'simulation', asOf: sample.asOf, focus: 'activation' }),
  }
  for (const delta of [0, 30000, 60000]) {
    at += delta
    assert.equal(await advance(s, sample, broken, { clock }), 0)
  }
  const dead = await s.read()
  assert.equal(dead.dead.role, 'CEO')
  assert.equal(dead.active.tasks.at(-1).attempts, 0)
  assert.equal(await control(s, 'retry', at), true)
  assert.equal(present(await s.read(), at).operations.retryAt, null)
  assert.equal(await advance(s, sample, handlers, { clock }), tasks.length)
  assert.equal((await s.read()).total, 1)
})

const signals = (...ids) => ({
  ...handlers,
  governance: () => ({
    decisions: ids.map((id) => ({ id, executionEnabled: true, note: 'discard synthetic detail' })),
  }),
})
const atCycle = (i) => ({ ...sample, asOf: new Date(now + i * 1000).toISOString() })

test('B13 exceptions survive restart and quiet previews, count one observation per committed cycle, and stay in lane', async (t) => {
  const open = await setup(t)
  const a = await open()
  let at = now
  const clock = () => at
  const warning = signals('release-integrity', 'release-integrity')
  await advance(a.s, sample, warning, { clock, limit: tasks.length - 1 })
  const first = await a.s.read()
  assert.equal(first.total, 0)
  assert.equal(present(first).governance.decisions.length, 1)
  assert.equal(first.pending[0].occurrences, 1)
  assert.ok(!JSON.stringify(first).includes('discard synthetic detail'))
  a.db.close()
  const b = await open(),
    c = await open('historical')
  t.after(() => {
    b.db.close()
    c.db.close()
  })
  await advance(b.s, sample, warning, { clock })
  assert.equal((await b.s.read()).last.output.review.preview, false)
  assert.equal(await advance(b.s, sample, warning, { clock }), 0)
  for (let i = 1; i <= 5; i++) {
    at = now + i * 1000
    await advance(b.s, atCycle(i), i === 2 ? warning : signals(), { clock })
  }
  await control(b.s, 'pause', at)
  const saved = await b.s.read()
  assert.equal(saved.total, 6)
  assert.deepEqual(saved.last.output.governance.decisions, [])
  assert.deepEqual(saved.prior.output.governance.decisions, [])
  const view = present(saved)
  assert.equal(view.governance.decisions.length, 1)
  const [issue] = view.governance.decisions
  assert.equal(issue.id, 'release-integrity')
  assert.equal(issue.mode, 'simulation')
  assert.equal(issue.firstSeen, sample.asOf)
  assert.equal(issue.lastSeen, atCycle(2).asOf)
  assert.equal(issue.occurrences, 2)
  assert.equal(issue.executionEnabled, false)
  assert.equal(view.review.preview, false)
  assert.equal(view.review.outcome, 'held')
  assert.equal(view.operations.canRollback, false)
  assert.equal(await control(b.s, 'rollback', at), null)
  assert.deepEqual(present(await c.s.read()).governance.decisions, [])
})

test('an in-flight safety exception immediately covers the prior accepted preview, including if review fails', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  const clock = () => now + 3000
  await advance(s, sample, signals(), { clock })
  assert.equal((await s.read()).last.output.review.preview, true)
  await advance(
    s,
    atCycle(1),
    {
      ...signals('safety'),
      review: () => {
        throw Error('fixture failure')
      },
    },
    { clock },
  )
  const pending = await s.read()
  assert.equal(pending.last.output.review.preview, false)
  assert.equal(pending.active.tasks.at(-1).status, 'retry')
  assert.equal(present(pending).governance.decisions[0].id, 'safety')
  await advance(s, atCycle(1), signals(), { clock: () => clock() + 30000 })
  assert.equal((await s.read()).pending[0].occurrences, 1)
})

test('finance exception does not block unrelated private previews, foreign kinds and mixed scopes fail closed', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  const clock = () => now + 3000
  await advance(s, sample, signals('settlement'), { clock })
  await advance(s, atCycle(1), signals(), { clock })
  await control(s, 'pause')
  const page = present(await s.read())
  assert.equal(page.governance.decisions[0].backlog, 'B07')
  assert.equal(page.operations.canRollback, true)
  assert.equal(page.review.preview, true)
  await control(s, 'resume')
  for (const decision of [{ id: 'unknown-kind' }, { id: 'safety', mode: 'historical' }]) {
    await advance(
      s,
      atCycle(2),
      { ...handlers, governance: () => ({ decisions: [decision] }) },
      { clock: () => clock() + (decision.mode ? 30000 : 0) },
    )
    const state = await s.read()
    assert.equal(state.active.tasks.find((t) => t.key === 'governance').status, 'retry')
    assert.equal(state.pending.length, 1)
    assert.equal(state.pending[0].id, 'settlement')
  }
})

test('pre-upgrade journal imports surviving exceptions exactly once and never fabricates older ones', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'simulation')
  const clock = () => now + 5000
  for (let i = 0; i < 3; i++) await advance(s, atCycle(i), signals('safety'), { clock })
  await s.change((data) => {
    delete data.pending
    return true
  })
  assert.equal((await s.read()).pending[0].occurrences, 2)
  await control(s, 'pause')
  await control(s, 'resume')
  assert.equal((await s.read()).pending[0].occurrences, 2)
  await advance(s, atCycle(3), signals(), { clock })
  assert.equal((await s.read()).pending[0].occurrences, 2)
})
