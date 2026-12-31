import { makeActors } from './actors.mjs'
import { buildGrowth } from './growth.mjs'
import { assessGovernance } from './governance.mjs'
import { advance, canRollback } from './kernel.mjs'
import { snapshotOf } from './evidence.mjs'
import { readArchive } from './archive.mjs'

export function localActors(adviser) {
  return makeActors({
    adviser,
    growth: buildGrowth,
    governance: assessGovernance,
    engineer: async (growth) => (await import('./engineering.mjs')).engineer(growth),
  })
}
export const actors = localActors()
export async function runDue(store, options = {}) {
  const { clock = Date.now, source = readArchive, handlers = actors } = options
  const state = await store.read()
  if (state.paused || state.dead || state.previewPrior) return 0
  const observed = clock()
  const records = source(observed)
  let n = 0
  // Validate the batch against the unfinished observation before recovering any job.
  // A previous snapshot must never drive an unverified active cycle to completion.
  const checked = new Map()
  for (const row of [state.last?.snapshot, state.active?.snapshot, ...records]) {
    if (row === undefined) continue
    const clean = snapshotOf(row, store.mode)
    if (Date.parse(clean.asOf) > observed) throw Error('future observation')
    const prior = checked.get(clean.asOf)
    if (prior && JSON.stringify(prior) !== JSON.stringify(clean)) throw Error('conflicting observation')
    checked.set(clean.asOf, clean)
  }
  const due = [...checked.values()]
    .filter(
      (row) =>
        (!state.last || row.asOf > state.last.snapshot.asOf) &&
        (!state.active || row.asOf >= state.active.snapshot.asOf),
    )
    .sort((a, b) => a.asOf.localeCompare(b.asOf))
  for (const row of due) {
    n += await advance(store, row, handlers, { clock })
    const data = await store.read()
    if (data.active || data.dead || data.paused) break
  }
  return n
}
export function present(s, now = Date.now(), nextDue = null) {
  const last = s.last
  const tasks = s.active?.tasks ?? last?.tasks ?? []
  // Current signals can be empty while older exceptions still need review.
  const recent = last?.output.governance ?? s.active?.output.governance
  const governance = { ...recent, decisions: s.pending ?? recent?.decisions ?? [] }
  const dead = !!s.dead
  const blocked = s.paused || dead || s.previewPrior
  const operations = {
    paused: s.paused,
    nextDue: blocked ? null : nextDue,
    canRollback: canRollback(s),
    completed: tasks.filter((t) => t.status === 'completed').length,
    failed: tasks.filter((t) => t.status === 'failed').length,
    retryAt: !blocked && s.active?.after > now ? new Date(s.active.after).toISOString() : null,
    dead: s.dead,
    previewPrior: !!s.previewPrior,
    audit: s.audit.slice(-20),
    inProgress: !!s.active,
  }
  const history = s.history.map(({ snapshot: r, strategy }) => ({
    asOf: r.asOf,
    mode: r.mode,
    focus: strategy.focus,
    signups: r.signups,
    drafts: r.drafts,
    paid: r.paid,
  }))
  if (!last)
    return {
      mode: s.mode ?? s.active?.snapshot.mode ?? null,
      asOf: null,
      now: new Date(now).toISOString(),
      cycle: 0,
      operations,
      governance,
      history,
      tasks,
    }
  const { snapshot, output } = last
  return {
    project: 'sharex',
    mode: snapshot.mode,
    asOf: snapshot.asOf,
    now: new Date(now).toISOString(),
    cycle: s.total,
    operations,
    history,
    tasks,
    snapshot,
    ...output,
    governance,
    fresh: false,
    release: 'hold',
    sourceAgeMs: now - Date.parse(snapshot.asOf),
  }
}
