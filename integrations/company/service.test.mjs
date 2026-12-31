import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from './server.mjs'
import { localDB } from './local-db.mjs'
import { journal, advance } from './kernel.mjs'
import { replaySource } from './archive.mjs'
import { localActors } from './runner.mjs'

const config = { port: 0, schedule: false, source: replaySource }
async function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sx-local-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, 'test.sqlite')
}
function call(app, action, fields = {}, extra = {}) {
  return fetch(app.origin + '/api/' + action, {
    method: 'POST',
    headers: { origin: app.origin, 'content-type': 'application/json', 'x-sharex-local': '1', ...extra },
    body: JSON.stringify(fields),
  })
}
const testNetwork = { skip: process.env.SHAREX_TEST_D1 !== '1' }
test(
  'local report and controls survive restart, cannot advance a paused preview or dispatch an external command',
  testNetwork,
  async (t) => {
    const path = await directory(t)
    let app = await serve({ ...config, path })
    t.after(() => app.close())
    const r = await (await fetch(app.origin + '/api/report')).json()
    assert.equal(r.mode, 'historical')
    assert.ok(r.cycle >= 3)
    assert.equal(r.release, 'hold')
    assert.equal(r.fresh, false)
    assert.equal(r.operations.inputError, false)
    assert.equal(r.governance.scorecard.verifiedDays, 0)
    assert.equal((await call(app, 'pause', {}, { origin: 'https://example.invalid' })).status, 403)
    assert.equal((await call(app, 'retry')).status, 409)
    assert.equal((await call(app, 'deploy')).status, 404)
    assert.equal((await call(app, 'pause', { scope: 'live' })).status, 400)
    assert.equal((await call(app, 'pause')).status, 200)
    assert.equal((await call(app, 'rollback')).status, 200)
    await app.close()
    app = await serve({ ...config, path })
    const preview = await app.report()
    assert.equal(preview.operations.paused, true)
    assert.equal(preview.operations.previewPrior, true)
    assert.equal((await call(app, 'resume')).status, 409)
    assert.equal((await fetch(app.origin + '/landing')).status, 200)
    assert.equal((await call(app, 'restore')).status, 200)
    assert.equal((await call(app, 'resume')).status, 200)
    assert.equal((await app.report()).cycle, r.cycle)
  },
)
test(
  'terminal job may resume exactly once after a restart from the real local control',
  testNetwork,
  async (t) => {
    const path = await directory(t),
      db = localDB(path)
    const store = await journal(db, 'historical')
    const first = replaySource()[0]
    let now = Date.parse(first.asOf) + 2000
    for (const ms of [0, 30000, 60000]) {
      now += ms
      await advance(
        store,
        first,
        {
          strategy: () => {
            throw Error('fixture')
          },
        },
        { clock: () => now },
      )
    }
    assert.equal((await store.read()).dead.role, 'CEO')
    db.close()
    const app = await serve({ ...config, path })
    t.after(() => app.close())
    assert.equal((await app.report()).cycle, 0)
    const result = await (await call(app, 'retry')).json()
    assert.equal(result.cycle, replaySource().length)
    assert.equal(result.operations.dead, null)
    assert.equal((await call(app, 'retry')).status, 409)
  },
)
test('a successful rehearsal alone cannot unlock a preview with missing or changed local release files', async (t) => {
  const db = localDB()
  t.after(() => db.close())
  const s = await journal(db, 'historical')
  const { governanceFromChecks } = await import('./governance.mjs')
  const handlers = {
    ...localActors(),
    governance: () => governanceFromChecks([{ kind: 'candidate', state: 'mismatch' }]),
  }
  await advance(s, replaySource().at(-1), handlers)
  const output = (await s.read()).last.output
  assert.equal(output.governance.decisions[0].id, 'release-integrity')
  assert.equal(output.review.preview, false)
  assert.equal(output.review.production, false)
})
test(
  'a conflict in a subsequent observation holds the preview without advancing, then recovers on valid input',
  testNetwork,
  async (t) => {
    let conflict = false
    const rows = replaySource()
    const app = await serve({
      port: 0,
      schedule: true,
      source: () => (conflict ? [...rows, { ...rows.at(-1), requests: 888 }] : rows),
    })
    t.after(() => app.close())
    const r = await app.report()
    assert.equal(r.cycle, 3)
    assert.ok(Date.parse(r.operations.nextDue) > Date.now())
    conflict = true
    const after = await (await call(app, 'tick')).json()
    assert.equal(after.operations.inputError, true)
    assert.equal(after.cycle, 3)
    assert.equal((await fetch(app.origin + '/landing')).status, 409)
    conflict = false
    assert.equal((await (await call(app, 'tick')).json()).operations.inputError, false)
    assert.equal((await fetch(app.origin + '/landing')).status, 200)
    assert.equal((await app.report()).cycle, 3)
  },
)
