import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { openPilot } from './pilot.mjs'
const actor = { project: 'sharex', verified: true, id: 'fixture-owner', kind: 'human', role: 'owner' }
const id = 'fixture-1',
  later = 25 * 3600000
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sharex-pilot-')),
    path = join(dir, 'test.sqlite')
  const sessions = new Set()
  const open = () => {
    const p = openPilot(path)
    sessions.add(p)
    return p
  }
  t.after(() => {
    for (const p of sessions) p.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const p = open()
  const input = {
    ...p.create(id, 1, 1000, 0),
    idempotency_key: 'review-1',
    action: 'approve',
    reason: 'checked',
  }
  return {
    p,
    input,
    open,
    stop: () => {
      p.close()
      sessions.delete(p)
    },
  }
}
test('B12 disk reopen at simulated +25h reconciles one effect without re-execution', (t) => {
  const { p, input, stop, open } = setup(t)
  p.review(actor, input, 1)
  p.claim(id, 2)
  p.apply(id, 3)
  stop()
  const q = open()
  assert.equal(q.recover(id, later), 'RECONCILED')
  assert.equal(q.recover(id, later + 1), 'RECONCILED')
  assert.throws(() => q.apply(id, later + 2))
  const result = q.read(actor, id)
  assert.equal(result.flags, 1)
  assert.deepEqual(
    result.audit.map((x) => x.state),
    ['PENDING', 'APPROVED', 'EXECUTING', 'SUCCEEDED', 'RECONCILED'],
  )
})
test('B12 two connections: stale revision loses, identical replay is idempotent', (t) => {
  const { p, input, open } = setup(t),
    q = open()
  assert.equal(p.review(actor, input, 1), 'APPROVED')
  assert.equal(q.review(actor, input, 2), 'APPROVED')
  assert.throws(() => q.review(actor, { ...input, action: 'reject' }, 3))
  assert.throws(() => q.review(actor, { ...input, idempotency_key: 'review-2' }, 3))
  p.claim(id, 4)
  assert.throws(() => q.claim(id, 5))
  assert.equal(q.recover(id, later), 'UNKNOWN')
  assert.throws(() => q.apply(id, later))
  assert.equal(q.read(actor, id).flags, 0)
})
test('B12 project, actor, action and scope checks precede approval', (t) => {
  const { p, input } = setup(t)
  for (const x of [
    { verified: false },
    { kind: 'agent' },
    { project: 'other' },
    { id: 'fixture-agent' },
    { role: 'support' },
  ])
    assert.throws(() => p.review({ ...actor, ...x }, input, 1))
  for (const x of [
    { version: 2 },
    { expected_revision: 3 },
    { command_hash: 'other' },
    { amount: 1 },
    { project_id: 'other' },
    { action: 'execute' },
  ])
    assert.throws(() => p.review(actor, { ...input, ...x }, 1))
  assert.equal(p.review(actor, input, 1000), 'EXPIRED')
  assert.throws(() => p.claim(id, 1001))
})
for (const action of ['reject', 'info', 'defer'])
  test('B12 ' + action + ' cannot dispatch', (t) => {
    const { p, input } = setup(t)
    p.review(actor, { ...input, action }, 1)
    assert.throws(() => p.claim(id, 2))
  })
test('B13 expired approval and revoked read access fail closed', (t) => {
  const { p, input } = setup(t)
  p.review(actor, input, 1)
  assert.equal(p.claim(id, later), 'EXPIRED')
  assert.throws(() => p.read({ ...actor, verified: false }, id))
  assert.throws(() => p.apply(id, later))
})
