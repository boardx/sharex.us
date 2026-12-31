// Local-only, independent OS processes. No connection to an executor or live approval queue.
import { test } from 'node:test'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { openPilot } from './pilot.mjs'
const actor = { project: 'sharex', verified: true, id: 'fixture-owner', kind: 'human', role: 'owner' }
const id = 'fixture-42',
  later = 25 * 3600000
if (process.argv[2] === '--fixture-child' && process.send) {
  const [, , , file, phase] = process.argv
  const p = openPilot(file)
  if (phase === 'recover') {
    const result = p.recover(id, later)
    p.close()
    process.send({ result }, () => process.disconnect())
  } else {
    const input = {
      ...p.create(id, 1, 3600000, 0),
      action: 'approve',
      reason: 'checked',
      idempotency_key: 'review-42',
    }
    p.review(actor, input, 10)
    if (phase !== 'approved') p.claim(id, 20)
    if (phase === 'marked') p.apply(id, 30)
    if (phase === 'interrupted') {
      const db = new DatabaseSync(file)
      db.exec("BEGIN IMMEDIATE; UPDATE pilot SET status='SUCCEEDED'; DELETE FROM log;")
    }
    // Pause after commit or during the deliberate uncommitted transaction until parent kills this fixture.
    process.on('message', () => {})
    process.send(input)
  }
} else {
  for (const phase of ['marked', 'interrupted', 'claimed', 'approved']) {
    test(
      'B12 isolated process SIGKILL ' + phase + ' then simulated +25h replay',
      { timeout: 15000 },
      async (t) => {
        const dir = mkdtempSync(join(tmpdir(), 'sharex-recovery-'))
        const file = join(dir, 'fixture.sqlite')
        const children = new Set()
        const start = (mode) => {
          const child = fork(fileURLToPath(import.meta.url), ['--fixture-child', file, mode], {
            execArgv: [],
            env: { NODE_NO_WARNINGS: '1' },
            stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
          })
          children.add(child)
          child.once('exit', () => children.delete(child))
          return child
        }
        t.after(() => {
          for (const c of children) c.kill('SIGKILL')
          rmSync(dir, { recursive: true, force: true })
        })
        const writer = start(phase)
        const exited = once(writer, 'exit')
        const [input] = await once(writer, 'message')
        writer.kill('SIGKILL')
        assert.deepEqual(await exited, [null, 'SIGKILL'])
        if (phase !== 'approved') {
          const results = await Promise.all(
            [0, 1].map(async () => {
              const c = start('recover')
              const [msg, exit] = await Promise.all([once(c, 'message'), once(c, 'exit')])
              assert.equal(exit[0], 0)
              return msg[0].result
            }),
          )
          const expected = phase === 'marked' ? 'RECONCILED' : 'UNKNOWN'
          assert.deepEqual(results, [expected, expected])
        }
        const db = new DatabaseSync(file)
        assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
        db.close()
        const p = openPilot(file)
        try {
          const before = p.read(actor, id)
          // A replay returns the historical response only. It cannot re-authorize execution.
          assert.equal(p.review(actor, input, later), 'APPROVED')
          assert.throws(() => p.review(actor, { ...input, action: 'reject' }, later))
          assert.deepEqual(p.read(actor, id), before)
          if (phase === 'approved') assert.equal(p.claim(id, later), 'EXPIRED')
          assert.throws(() => p.claim(id, later + 1))
          assert.throws(() => p.apply(id, later + 1))
          const r = p.read(actor, id)
          assert.equal(r.flags, phase === 'marked' ? 1 : 0)
          const states = ['PENDING', 'APPROVED', phase === 'approved' ? 'EXPIRED' : 'EXECUTING']
          if (phase === 'marked') states.push('SUCCEEDED', 'RECONCILED')
          assert.deepEqual(
            r.audit.map((row) => row.state),
            states,
          )
          assert.deepEqual(
            r.audit.map((row) => row.revision),
            states.map((_, i) => i),
          )
        } finally {
          p.close()
        }
      },
    )
  }
}
