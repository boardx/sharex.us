import { campaignId } from './queries.mjs'
// Each scalar scans at most 101 table entries, without filtering before LIMIT.
// Suppress incomplete reports instead of interpreting truncated scans as totals.
const sets = {
  members: [
    'source_post,trial_end,subscription,status,paid_until,first_paid_live,first_paid_cents,first_paid_invoice,first_paid_at,joined,first_paid_plan',
  ],
  site_daily: ['day,event,hits'],
  posts: ['workspace,status'],
  team_work: ['workspace,phase'],
  mail_preferences: ['choice'],
  mail_tickets: ['status'],
  support_requests: ['resolved'],
  connections: ['workspace'],
}
const valid = "source_post IS NOT 'internal:checkout-qa'"
const site = "source_post='" + campaignId + "'"
const active = "subscription IS NOT NULL AND status='active' AND paid_until>unixepoch()*1000"
const owner = 'workspace IN owner'
const measures = {
  members: {
    registered: valid,
    trials: valid + ' AND subscription IS NULL AND trial_end>unixepoch()*1000',
    subscriptions: valid + ' AND ' + active,
    cancelled: valid + " AND status='canceled'",
    eligible: site,
    converted:
      site +
      " AND first_paid_live=1 AND first_paid_cents>0 AND first_paid_invoice IS NOT NULL AND first_paid_at>=joined AND first_paid_plan IN ('Solo','Team','Agent')",
  },
  site_daily: { requests: "event='launch'", dailyRequests: "event='launch' AND day=unixepoch()/86400" },
  posts: { queued: owner + " AND status='scheduled'", published: owner + " AND status='sent'" },
  team_work: { tasks: owner, completed: owner + " AND phase='done'" },
  mail_preferences: { unsubscribed: "choice='unsubscribed'" },
  mail_tickets: { mail: "status='open'" },
  support_requests: { web: 'resolved IS NULL' },
  connections: { channels: owner },
}
const scans = Object.entries(sets).map(([table, [cols]]) => {
  const fields = Object.entries(measures[table]).map(
    ([name, where]) =>
      (table === 'site_daily'
        ? 'coalesce(sum(hits) FILTER(WHERE ' + where + '),0)'
        : 'count(*) FILTER(WHERE ' + where + ')') +
      ' AS ' +
      name,
  )
  return (
    '(SELECT ' +
    fields.join(',') +
    ' FROM (SELECT ' +
    cols +
    ' FROM ' +
    table +
    ' NOT INDEXED LIMIT 101) HAVING count(*)<=100)'
  )
})
export const query =
  "WITH owner(ws) AS (SELECT workspace FROM posts WHERE id='" +
  campaignId +
  "') SELECT unixepoch() AS seen,(SELECT ts FROM health WHERE key='cron') AS cron,* FROM " +
  scans.join(' CROSS JOIN ') +
  ' WHERE EXISTS(SELECT 1 FROM owner)'
