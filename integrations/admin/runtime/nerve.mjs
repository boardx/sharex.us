import { query } from './nerve-query.mjs'

// Explicit allowlist. Newly added dashboard metrics stay local by default.
const fields = [
  'requests',
  'heartbeatAgeSec',
  'registered',
  'trials',
  'members',
  'cancelled',
  'dailyRequests',
  'eligible',
  'converted',
  'queued',
  'published',
  'channels',
  'subscriptions',
  'tasks',
  'completed',
  'tickets',
  'unsubscribed',
]
export function groupsFor(input, now = Date.now()) {
  const at = Date.parse(input.observed)
  if (!Number.isFinite(at) || at > now || now - at >= 300000) return []
  if (input.project_id !== 'sharex') throw Error('scope')
  const metrics = input.metrics
  const safe = {}
  for (const key of fields) {
    const n = metrics[key] ?? null
    if (n !== null && (!Number.isSafeInteger(n) || n < 0)) return []
    // Withhold small, nonzero counts. Heartbeat is elapsed time.
    safe[key] = key !== 'heartbeatAgeSec' && n > 0 && n < 5 ? null : n
  }
  return [{ source: 'ledger', observed: input.observed, metrics: safe }]
}
export async function readSummary(db) {
  let groups = []
  try {
    const row = await db.prepare(query).first()
    if (row) {
      const { seen, cron, mail, web, ...metrics } = row
      metrics.heartbeatAgeSec =
        Number.isSafeInteger(cron) && cron > 0 && cron <= seen * 1000 + 999
          ? Math.max(0, seen - Math.floor(cron / 1000))
          : null
      metrics.tickets = mail + web
      metrics.members = metrics.subscriptions
      groups = groupsFor({ project_id: 'sharex', observed: new Date(seen * 1000).toISOString(), metrics })
    }
  } catch {}
  return { v: 1, project_id: 'sharex', groups }
}
