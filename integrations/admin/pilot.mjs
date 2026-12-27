// Node-only isolated rehearsal, no Worker import, real command or transport.
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { authorize, ensure, exact } from './foundation/sdk.mjs'
const command = {
  project_id: 'sharex',
  scope: 'synthetic',
  type: 'incident',
  risk: 'normal',
  amount_cents: 0,
  requester_agent_id: 'fixture-agent',
  reviewer_role: 'owner',
  assignee: 'fixture-owner',
  exact_action_ref: 'flag-fixture-for-review',
  policy_version: 'fixture-v1',
}
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const one = (r) => ensure(r.changes === 1, 'conflict')
export function openPilot(path) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout=2000;
 CREATE TABLE IF NOT EXISTS pilot (
 id TEXT PRIMARY KEY, version INTEGER, revision INTEGER, expires INTEGER, status TEXT, digest TEXT, approver TEXT);
 CREATE TABLE IF NOT EXISTS log (
 seq INTEGER PRIMARY KEY, id TEXT, revision INTEGER, state TEXT, actor TEXT, at INTEGER, digest TEXT,
 request_key TEXT UNIQUE, fingerprint TEXT, UNIQUE(id,revision));
 CREATE TABLE IF NOT EXISTS mock_flags (id TEXT PRIMARY KEY,digest TEXT,receipt TEXT UNIQUE);
 `)
  function tx(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  function load(id) {
    const r = db.prepare('SELECT * FROM pilot WHERE id=?').get(id)
    ensure(r && r.digest === hash([command, id, r.version, r.expires]), 'invalid scope')
    return r
  }
  function record(r, actor, now, key = null, fp = null) {
    db.prepare(
      'INSERT INTO log(id,revision,state,actor,at,digest,request_key,fingerprint) VALUES(?,?,?,?,?,?,?,?)',
    ).run(r.id, r.revision, r.status, actor, now, r.digest, key, fp)
  }
  function transition(r, state, actor, now, key, fp) {
    ensure(
      Number.isSafeInteger(now) &&
        now >= db.prepare('SELECT MAX(at) AS last FROM log WHERE id=?').get(r.id).last,
    )
    one(
      db
        .prepare(
          "UPDATE pilot SET status=?,revision=revision+1,approver=CASE WHEN ?='APPROVED' THEN ? ELSE approver END WHERE id=? AND revision=? AND status=? AND digest=?",
        )
        .run(state, state, actor, r.id, r.revision, r.status, r.digest),
    )
    record(load(r.id), actor, now, key, fp)
    return state
  }
  return {
    close: () => db.close(),
    create(id, version, expires, now) {
      return tx(() => {
        ensure(
          /^fixture-[0-9]+$/.test(id) &&
            Number.isSafeInteger(version) &&
            version > 0 &&
            Number.isSafeInteger(now) &&
            Number.isSafeInteger(expires) &&
            expires > now,
        )
        const digest = hash([command, id, version, expires])
        db.prepare("INSERT INTO pilot VALUES(?,?,0,?,'PENDING',?,NULL)").run(id, version, expires, digest)
        record(load(id), command.requester_agent_id, now)
        return { project_id: 'sharex', decision_id: id, expected_revision: 0, version, command_hash: digest }
      })
    },
    review(actor, input, now) {
      return tx(() => {
        exact(input, [
          'decision_id',
          'project_id',
          'version',
          'expected_revision',
          'command_hash',
          'idempotency_key',
          'action',
          'reason',
        ])
        authorize(actor, 'sharex', 'decisions', 'review', command)
        const r = load(input.decision_id)
        const {
          project_id,
          version,
          command_hash,
          expected_revision,
          idempotency_key: key,
          action,
          reason,
        } = input
        ensure(
          project_id === 'sharex' &&
            version === r.version &&
            command_hash === r.digest &&
            /^review-[0-9]+$/.test(key) &&
            ['checked', 'risk', 'later', 'missing'].includes(reason),
        )
        const states = { approve: 'APPROVED', reject: 'REJECTED', info: 'NEEDS_INFO', defer: 'DEFERRED' }
        ensure(Object.hasOwn(states, action))
        const fp = hash([actor.id, r.id, version, command_hash, expected_revision, action, reason])
        const old = db.prepare('SELECT fingerprint,state FROM log WHERE request_key=?').get(key)
        if (old) {
          ensure(old.fingerprint === fp, 'key conflict')
          return old.state
        }
        ensure(r.status === 'PENDING' && r.revision === expected_revision, 'conflict')
        return transition(r, now >= r.expires ? 'EXPIRED' : states[action], actor.id, now, key, fp)
      })
    },
    claim(id, now) {
      return tx(() => {
        const r = load(id)
        ensure(r.status === 'APPROVED' && r.approver === command.assignee)
        return transition(r, now >= r.expires ? 'EXPIRED' : 'EXECUTING', 'fixture-runner', now)
      })
    },
    apply(id, now) {
      return tx(() => {
        const r = load(id)
        ensure(
          r.status === 'EXECUTING' &&
            Number.isSafeInteger(now) &&
            now < r.expires &&
            now >= db.prepare('SELECT max(at) AS last FROM log WHERE id=?').get(id).last,
        )
        // The ONLY effect is a test row. Simulate interruption before the queue sees its receipt.
        one(db.prepare('INSERT INTO mock_flags VALUES(?,?,?)').run(id, r.digest, hash([id, r.digest])))
      })
    },
    recover(id, now) {
      return tx(() => {
        const r = load(id)
        if (r.status === 'RECONCILED') return r.status
        ensure(r.status === 'EXECUTING')
        const effect = db.prepare('SELECT * FROM mock_flags WHERE id=?').get(id)
        if (!effect) return 'UNKNOWN'
        ensure(effect.digest === r.digest && effect.receipt === hash([id, r.digest]))
        transition(r, 'SUCCEEDED', 'fixture-reconciler', now)
        return transition(load(id), 'RECONCILED', 'fixture-reconciler', now)
      })
    },
    read(actor, id) {
      authorize(actor, 'sharex', 'decisions')
      ensure(actor.id === command.assignee && actor.role === command.reviewer_role)
      return {
        basis: 'synthetic',
        state: load(id).status,
        flags: db.prepare('SELECT count(*) AS n FROM mock_flags WHERE id=?').get(id).n,
        audit: db.prepare('SELECT revision,state,actor,at FROM log WHERE id=? ORDER BY seq').all(id),
      }
    },
  }
}
