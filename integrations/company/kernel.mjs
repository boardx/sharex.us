// Deliberately no provider SDK or application DB. One journal per project and environment.
// All jobs must be replay-safe, pure local transforms. Only fenced results can be exposed.
import { snapshotOf } from './evidence.mjs'
export const ddl =
  'CREATE TABLE IF NOT EXISTS sharex_company_v1 (lane TEXT PRIMARY KEY, rev INTEGER NOT NULL, body TEXT NOT NULL)'
export const tasks = [
  ['CEO', '选择优先目标、客户假设与验证方法', 'strategy'],
  ['Revenue', '核对订阅及交付，计算需复核的差额', 'commerce'],
  ['Growth', '审计官网并拟定站内实验', 'growth'],
  ['Product', '制作与当前目标对应的私有交付包', 'product'],
  ['Team', '组织十个岗位复核内容和行为边界', 'team'],
  ['Operations', '核对预算、权限、版本和重大例外', 'governance'],
  ['Review', '验证交付物，选择可预览的本地版本', 'review'],
]
const iso = (ms) => new Date(ms).toISOString()
const leaseMs = 60000,
  maxAttempts = 3
const empty = () => ({
  schema: 1,
  paused: false,
  total: 0,
  active: null,
  last: null,
  prior: null,
  history: [],
  audit: [],
  pending: [],
  dead: null,
})
// Fixed local routing labels, not roles or grants. Never copy free-form text from a
// handler into the durable exceptions list. One entry per kind and journal lane.
const exceptions = {
  'release-integrity': ['B13', 'security', '冻结构件与清单不一致', '隔离副本并核对原始交付清单。'],
  safety: ['B13', 'security', '风险事件待核实', '暂停受影响的操作，核对事件与恢复授权。'],
  settlement: ['B07', 'finance', '收款与订阅计数待核实', '核对结算、续费与权益，不自动补扣或退款。'],
}
function decisionsFor(records = [], mode) {
  if (!Array.isArray(records)) throw Error('invalid local exceptions')
  const unique = new Map()
  for (const item of records) {
    const id = item?.id
    if (
      typeof id !== 'string' ||
      !Object.hasOwn(exceptions, id) ||
      (item.mode !== undefined && item.mode !== mode)
    )
      throw Error('unknown local exception')
    const [backlog, owner, reason, action] = exceptions[id]
    unique.set(id, { id, backlog, owner, reason, action, mode, executionEnabled: false })
  }
  return [...unique.values()]
}
// Executed in the same fenced CAS as the governance task. A review failure or
// a later quiet cycle must not erase these records. There is no clearing action.
function remember(s, decisions, seenAt) {
  for (const decision of decisions) {
    const current = s.pending.find((e) => e.id === decision.id)
    if (current) {
      current.occurrences++
      if (seenAt > current.lastSeen) current.lastSeen = seenAt
    } else {
      s.pending.push({ ...decision, firstSeen: seenAt, lastSeen: seenAt, occurrences: 1 })
    }
  }
}
const holdPreview = (s) => s.pending?.some((event) => event.backlog === 'B13')
function applyHold(s, output) {
  if (output?.review && holdPreview(s)) {
    output.review.preview = false
    output.review.outcome = 'held'
    output.review.production = false
    output.review.operatorApproval = false
  }
}
export async function journal(db, mode) {
  if (!['simulation', 'historical'].includes(mode)) throw Error('offline scope only')
  const lane = 'sharex/' + mode
  await db.prepare(ddl).run()
  await db
    .prepare('INSERT OR IGNORE INTO sharex_company_v1 VALUES(?,0,?)')
    .bind(lane, JSON.stringify(empty()))
    .run()
  async function read() {
    const row = await db.prepare('SELECT rev,body FROM sharex_company_v1 WHERE lane=?').bind(lane).first()
    const data = JSON.parse(row.body)
    if (
      data.schema !== 1 ||
      (data.mode !== undefined && data.mode !== mode) ||
      [data.last, data.active, data.prior, ...data.history].some((r) => r && r.snapshot.mode !== mode)
    )
      throw Error('journal scope mismatch')
    data.mode = mode // Empty and pre-upgrade journals inherit their actual lane.
    if (data.pending === undefined) {
      // Before this migration only the two most recent reviews and an unfinished
      // cycle can be recovered. Do not infer any missing older observations.
      data.pending = []
      for (const cycle of [data.prior, data.last, data.active]) {
        if (!cycle?.output.governance) continue
        const seenAt =
          cycle.tasks?.find((t) => t.key === 'governance')?.updatedAt ?? cycle.finished ?? cycle.snapshot.asOf
        remember(data, decisionsFor(cycle.output.governance.decisions, mode), seenAt)
      }
    }
    const pending = decisionsFor(data.pending, mode)
    if (pending.length !== data.pending.length) throw Error('duplicate local exception')
    data.pending = pending.map((decision, i) => {
      const { firstSeen, lastSeen, occurrences, executionEnabled, mode: savedMode } = data.pending[i]
      if (
        savedMode !== mode ||
        executionEnabled !== false ||
        typeof firstSeen !== 'string' ||
        typeof lastSeen !== 'string' ||
        iso(Date.parse(firstSeen)) !== firstSeen ||
        iso(Date.parse(lastSeen)) !== lastSeen ||
        lastSeen < firstSeen ||
        !Number.isSafeInteger(occurrences) ||
        occurrences < 1
      )
        throw Error('journal exception scope mismatch')
      return { ...decision, firstSeen, lastSeen, occurrences }
    })
    return { rev: row.rev, data }
  }
  async function change(edit) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const { rev, data } = await read()
      const value = edit(data)
      if (value === undefined) return null
      const body = JSON.stringify(data)
      if (new TextEncoder().encode(body).length > 640000) throw Error('journal size limit')
      const res = await db
        .prepare('UPDATE sharex_company_v1 SET rev=rev+1, body=? WHERE lane=? AND rev=?')
        .bind(body, lane, rev)
        .run()
      if (res.meta.changes === 1) return value
    }
    throw Error('contention')
  }
  return {
    mode,
    read: async () => {
      const { data } = await read()
      // The local preview endpoint also reads this projection directly. Keep the
      // persisted record of what previously passed intact during an in-flight hold.
      applyHold(data, data.last?.output)
      applyHold(data, data.prior?.output)
      return data
    },
    change,
  }
}
function audit(s, at, event, role) {
  s.audit.push({ at: iso(at), event, role, cycle: s.total + (s.active ? 1 : 0) })
  s.audit = s.audit.slice(-120)
}
function invalidate(s, at) {
  if (!s.active) return
  s.active.token = null
  for (const t of s.active.tasks)
    if (t.status === 'running') {
      t.status = 'queued'
      t.updatedAt = iso(at)
      t.attempts--
    }
}
export function canRollback(s) {
  return (
    s.paused === true &&
    !s.active &&
    s.prior?.output?.review?.preview === true &&
    !s.previewPrior &&
    !holdPreview(s)
  )
}
export async function control(store, action, now = Date.now()) {
  return store.change((s) => {
    if (action === 'pause' || action === 'resume') {
      if (s.paused === (action === 'pause') || s.previewPrior) return
      s.paused = action === 'pause'
      invalidate(s, now)
    } else if (action === 'retry') {
      if (!s.dead || !s.active || s.paused) return
      const f = s.active.tasks.find((t) => t.status === 'failed')
      if (!f) return
      f.status = 'queued'
      f.attempts = 0
      f.updatedAt = iso(now)
      s.active.after = 0
      s.dead = null
    } else if (action === 'rollback') {
      if (!canRollback(s)) return
      // The evidence timeline stays append-only. Only the visible local preview changes.
      s.previewPrior = true
    } else if (action === 'restore') {
      if (!s.previewPrior) return
      s.previewPrior = false
    } else throw Error('unsupported control')
    audit(s, now, action, 'operator')
    return true
  })
}
function fail(s, t, at, reason) {
  t.updatedAt = iso(at)
  t.status = t.attempts < maxAttempts ? 'retry' : 'failed'
  s.active.token = null
  s.active.after = at + 30000 * 2 ** (t.attempts - 1)
  if (t.status === 'failed') s.dead = { at: iso(at), role: t.role, reason }
  audit(s, at, reason, t.role)
}
function validStrategy(result, snapshot) {
  const experiment = result.experiment
  return (
    result.mode === snapshot.mode &&
    result.asOf === snapshot.asOf &&
    typeof result.focus === 'string' &&
    result.focus.length > 0 &&
    typeof experiment?.id === 'string' &&
    experiment.id.length > 0 &&
    typeof experiment.startedAt === 'string' &&
    Date.parse(experiment.startedAt) <= Date.parse(snapshot.asOf)
  )
}
// No model-selected function dispatch, credentials, production writes, or external executors.
export async function advance(store, input, handlers, { clock = Date.now, limit = tasks.length } = {}) {
  const snapshot = snapshotOf(input, store.mode)
  if (Date.parse(snapshot.asOf) > clock()) throw Error('future observation')
  let completed = 0
  for (let step = 0; step < Math.min(limit, tasks.length); step++) {
    const id = crypto.randomUUID()
    const claim = await store.change((s) => {
      const now = clock()
      if (s.paused || s.dead || s.previewPrior) return
      for (const existing of [s.last?.snapshot, s.active?.snapshot]) {
        if (existing?.asOf === snapshot.asOf && JSON.stringify(existing) !== JSON.stringify(snapshot))
          throw Error('conflicting observation')
      }
      if (s.active && snapshot.asOf < s.active.snapshot.asOf) return
      if (!s.active) {
        const last = s.last?.snapshot
        if (last && last.asOf >= snapshot.asOf) return
        s.active = {
          snapshot,
          output: {},
          tasks: tasks.map(([role, action, key]) => ({
            role,
            action,
            key,
            status: 'queued',
            attempts: 0,
            updatedAt: iso(now),
          })),
          after: 0,
        }
        audit(s, now, 'cycle started', 'CEO')
      }
      const a = s.active
      if ((a.token && a.lease > now) || a.after > now) return
      const t = a.tasks.find((x) => x.status !== 'completed')
      if (t.status === 'running') {
        audit(s, now, 'lease expired', t.role)
        if (t.attempts >= maxAttempts) {
          fail(s, t, now, 'lease retries exhausted')
          return false
        }
      }
      a.token = id
      a.lease = now + leaseMs
      a.after = 0
      t.attempts++
      t.status = 'running'
      t.updatedAt = iso(now)
      return { key: t.key, snapshot: a.snapshot, output: a.output, history: s.history, nowMs: now }
    })
    if (!claim) break
    let result,
      ok = false
    try {
      const encoded = JSON.stringify(await handlers[claim.key](claim))
      if (!encoded || new TextEncoder().encode(encoded).length > 56000) throw Error('invalid output')
      result = JSON.parse(encoded)
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error('invalid output')
      if (claim.key === 'strategy' && !validStrategy(result, claim.snapshot)) throw Error('invalid strategy')
      if (claim.key === 'governance') result.decisions = decisionsFor(result.decisions, store.mode)
      ok = true
    } catch {
      /* never persist raw failure messages */
    }
    const saved = await store.change((s) => {
      const a = s.active,
        now = clock()
      if (s.paused || a?.token !== id || a.lease <= now) return
      const t = a.tasks.find((x) => x.key === claim.key)
      if (!ok) {
        fail(s, t, now, 'task failed')
        return false
      }
      a.token = null
      a.output[claim.key] = result
      if (t.key === 'governance') remember(s, result.decisions, iso(now))
      if (t.key === 'review') applyHold(s, a.output)
      t.status = 'completed'
      t.updatedAt = iso(now)
      audit(s, now, 'completed', t.role)
      if (t.key === 'review') {
        const { snapshot, output, tasks } = a
        const strategy = output.strategy
        s.prior = s.last
        s.total++
        s.last = { cycle: s.total, snapshot, output, tasks, finished: iso(now) }
        // Retain just enough to compare cohorts and recover the experiment anchor.
        s.history.push({
          snapshot,
          strategy: {
            asOf: snapshot.asOf,
            mode: snapshot.mode,
            focus: strategy.focus,
            learning: { decision: strategy.learning?.decision ?? null },
            experiment: { id: strategy.experiment.id, startedAt: strategy.experiment.startedAt },
          },
        })
        if (s.history.length > 90) {
          const anchors = new Set()
          const latest = new Set()
          for (const entry of s.history.slice().reverse()) {
            if (latest.has(entry.strategy.focus)) continue
            latest.add(entry.strategy.focus)
            anchors.add(entry.strategy.experiment.startedAt)
          }
          s.history.splice(
            s.history.findIndex((r) => !anchors.has(r.snapshot.asOf)),
            1,
          )
        }
        s.active = null
      }
      return true
    })
    if (!saved) break
    completed++
    if (claim.key === 'review') break
  }
  return completed
}
