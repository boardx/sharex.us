import { campaignId } from '../admin/runtime/queries.mjs'
import { snapshotOf } from '../company/evidence.mjs'

const keys = ['requests', 'clicks', 'signups', 'siteSignups', 'trials', 'drafts', 'paid', 'tickets']
const metricKeys = [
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
const record = (o) => o && typeof o === 'object' && !Array.isArray(o)
const shape = (o, names) =>
  record(o) && names.length === Object.keys(o).length && names.every((k) => Object.hasOwn(o, k))
const count = (n) => n === null || (Number.isSafeInteger(n) && n >= 0 && n <= 1e12)

function empty(status = 'unavailable') {
  return {
    status,
    source: null,
    asOf: null,
    fresh: false,
    snapshot: null,
    heartbeatAgeSec: null,
    cohort: null,
  }
}

// A query timestamp is not the time of the last signup, successful job or payment.
// Skip missing/implausible dates rather than substituting the time of retrieval.
function report(source, asOf, fields, heartbeatAgeSec, trusted, nowMs = Date.now()) {
  const time = Date.parse(asOf)
  if (
    !Number.isSafeInteger(nowMs) ||
    !Number.isSafeInteger(time) ||
    typeof asOf !== 'string' ||
    new Date(time).toISOString() !== asOf ||
    time <= 0 ||
    time > nowMs ||
    !count(heartbeatAgeSec)
  )
    return empty('invalid')

  const snapshot = snapshotOf({ ...fields, asOf, mode: 'historical' }, 'historical')
  const hasData = keys.some((key) => snapshot[key] !== null)
  const status = !trusted ? 'untrusted' : nowMs - time >= 300000 ? 'stale' : hasData ? 'ok' : 'unavailable'
  const fresh = status === 'ok'
  if (fresh) snapshot.mode = 'live'
  return { status, source, asOf, fresh, snapshot, heartbeatAgeSec, cohort: source === 'd1' ? '7d' : 'active' }
}

function project(envelope, nowMs, trusted) {
  if (
    !shape(envelope, ['v', 'project_id', 'groups']) ||
    envelope.v !== 1 ||
    envelope.project_id !== 'sharex' ||
    !Array.isArray(envelope.groups) ||
    envelope.groups.length > 1
  )
    return empty('invalid')
  if (!envelope.groups.length) return empty()
  const group = envelope.groups[0]
  if (!shape(group, ['source', 'observed', 'metrics']) || group.source !== 'ledger') return empty('invalid')
  const data = group.metrics
  if (!record(data) || Object.keys(data).some((key) => !metricKeys.includes(key) || !count(data[key])))
    return empty('invalid')
  // Match NerveSummary's small cell suppression even if the upstream changes.
  const value = (key) => {
    const n = Object.hasOwn(data, key) ? data[key] : null
    return n > 0 && n < 5 ? null : n
  }
  return report(
    'ledger',
    group.observed,
    {
      requests: value('requests'),
      signups: value('registered'),
      siteSignups: value('eligible'),
      trials: value('trials'),
      // converted is site-attributed only. subscriptions is current, not first payment.
      tickets: value('tickets'),
    },
    Object.hasOwn(data, 'heartbeatAgeSec') ? data.heartbeatAgeSec : null,
    trusted,
    nowMs,
  )
}

// Unbound packet inspection is always historical, regardless of its timestamp.
export function projectObservation(envelope, nowMs) {
  try {
    return project(envelope, nowMs, false)
  } catch {
    return empty('invalid')
  }
}

// Caller supplies only the dedicated, server-configured ShareX NerveSummary binding.
// No URL, request body, cache, fallback query, retries, or schedule.
export async function observe(binding, nowMs) {
  let envelope
  try {
    envelope = await binding.read()
  } catch {
    return empty()
  }
  try {
    return project(envelope, nowMs, true)
  } catch {
    return empty('invalid')
  }
}

// Separate owner-only candidate. Never invoked by observe(). Each materialized
// sample is capped *before* filtering. A 101st row invalidates dependent totals.
// Workspace references are used only for the SQL existence check and never returned.
const funnelSQL = `
WITH
m AS MATERIALIZED (
  SELECT workspace,
    source_post IS NOT 'internal:checkout-qa' AS valid,
    source_post='${campaignId}' AS via_site,
    joined BETWEEN (unixepoch()-604800)*1000 AND unixepoch()*1000+999 AS recent,
    first_paid_live=1 AND first_paid_cents>0 AND first_paid_invoice IS NOT NULL
      AND first_paid_at>=joined AND first_paid_at<=unixepoch()*1000+999
      AND first_paid_plan IN ('Solo','Team','Agent') AS live_paid
  FROM members NOT INDEXED LIMIT 101
),
p AS MATERIALIZED (
  SELECT workspace, CASE WHEN id='${campaignId}' THEN clicks END AS link_clicks
  FROM posts NOT INDEXED LIMIT 101
),
s AS MATERIALIZED (
  SELECT CASE WHEN event='launch' THEN hits END AS hits
  FROM site_daily NOT INDEXED LIMIT 101
),
w AS MATERIALIZED (
  SELECT resolved IS NULL AS pending FROM support_requests NOT INDEXED LIMIT 101
),
t AS MATERIALIZED (
  SELECT status='open' AS pending FROM mail_tickets NOT INDEXED LIMIT 101
),
h AS MATERIALIZED (
  SELECT CASE WHEN key='cron' THEN ts END AS cron FROM health NOT INDEXED LIMIT 101
)
SELECT unixepoch() AS seen,
  (SELECT coalesce(sum(hits),0) FROM s HAVING count(*)<=100) AS requests,
  (SELECT max(link_clicks) FROM p HAVING count(*)<=100) AS clicks,
  (SELECT count(*) FILTER (WHERE valid) FROM m HAVING count(*)<=100) AS signups,
  (SELECT count(*) FILTER (WHERE valid AND via_site) FROM m HAVING count(*)<=100) AS siteSignups,
  (SELECT count(*) FILTER (WHERE valid AND recent) FROM m HAVING count(*)<=100) AS trials,
  (SELECT count(*) FILTER (WHERE valid AND recent AND workspace IN (SELECT workspace FROM p))
    FROM m HAVING count(*)<=100 AND (SELECT count(*) FROM p)<=100) AS drafts,
  (SELECT count(*) FILTER (WHERE valid AND live_paid) FROM m HAVING count(*)<=100) AS paid,
  (SELECT count(*) FILTER (WHERE pending) FROM w HAVING count(*)<=100)
    + (SELECT count(*) FILTER (WHERE pending) FROM t HAVING count(*)<=100) AS tickets,
  (SELECT max(cron) FROM h HAVING count(*)<=100) AS cron`

// Only the approved ShareX D1 binding may be supplied here. Small counts stay
// inside the project, never on RPC. paid is a D1 record, not reconciled cash.
export async function readFunnel(db, nowMs) {
  let row
  try {
    row = await db.prepare(funnelSQL).first()
  } catch {
    return empty()
  }
  if (!row) return empty()
  try {
    if (
      !shape(row, ['seen', 'cron', ...keys]) ||
      !Number.isSafeInteger(row.seen) ||
      !keys.every((k) => count(row[k]))
    )
      return empty('invalid')
    const { seen, cron, ...fields } = row
    const heartbeat =
      Number.isSafeInteger(cron) && cron > 0 && cron <= seen * 1000 + 999
        ? seen - Math.floor(cron / 1000)
        : null
    return report('d1', new Date(seen * 1000).toISOString(), fields, heartbeat, true, nowMs)
  } catch {
    return empty('invalid')
  }
}
