import { day, type State } from '../shared'
import type { Assignment, Counts, Phase, RecordRow, Staff, TeamReport, WorkBrief } from './types'
import { strategy } from './strategy'
import { finance } from './finance'
import { brand } from './brand'
import { marketing } from './marketing'
import { architect } from './architect'
import { delivery } from './delivery'
import { ux } from './ux'
import { success } from './success'
import { sales } from './sales'
import { analytics } from './analytics'

export const team: Staff[] = [
  strategy,
  finance,
  brand,
  marketing,
  architect,
  delivery,
  ux,
  success,
  sales,
  analytics,
]

// Keep the same review window and state machine in browser demos and in the Worker.
export function runTeam(state: State, now: number, memory: RecordRow[] = []): TeamReport {
  const saved = new Map(memory.map((row) => [row.id, row]))
  const counts: Counts = { delivered: 0, clicks: 0, leads: 0, sales: 0 }
  for (const p of state.posts) {
    if (p.status !== 'sent' && p.status !== 'done') continue
    counts.delivered++
    counts.clicks += p.clicks ?? 0
    counts.leads += p.leads ?? 0
    counts.sales += p.sales ?? 0
  }
  const tasks = team.flatMap((role) =>
    role.run(state, now).map((task): Assignment => {
      const row = saved.get(task.id)
      const changed = row && (row.target !== (task.postId ?? null) || task.priority > row.level)
      const expired = row && now >= row.updated + 7 * day
      const phase = !row || changed || (row.phase === 'done' && expired) ? 'open' : row.phase
      return {
        ...task,
        role: role.id,
        phase,
        revision: row?.revision ?? 0,
        ...(row && phase !== 'open'
          ? {
              since: row.started,
              baseline: row.baseline,
              revisit: phase === 'working' && now >= row.started + 7 * day,
            }
          : {}),
      }
    }),
  )
  const rank = (t: Assignment) =>
    t.phase === 'done' ? -1 : t.priority === 3 ? 8 : t.revisit ? 7 : t.phase === 'working' ? 6 : t.priority
  tasks.sort((a, b) => rank(b) - rank(a) || a.id - b.id)
  return {
    scope: state.workspace?.id ?? null,
    roles: team.map(({ id, name, mission }) => ({ id, name, mission })),
    counts,
    tasks,
    total: state.posts.length,
    at: now,
  }
}

export function transition(task: Assignment, phase: Phase, counts: Counts, now: number): RecordRow {
  const continuing = task.phase === 'working' && phase === 'done'
  return {
    id: task.id,
    phase,
    revision: task.revision + 1,
    updated: now,
    target: task.postId ?? null,
    level: task.priority,
    baseline: continuing && task.baseline ? task.baseline : counts,
    started: continuing && task.since ? task.since : now,
  }
}

export function outline(task: Assignment): WorkBrief {
  return {
    source: 'rule',
    proposal: task.next,
    deliverable: task.draft || '记录「' + task.title + '」的处理结果与依据，保留可复查的前后版本。',
    review: '一周后复查「' + task.metric + '」，对照同一活动的数据，记录是否继续。',
  }
}
