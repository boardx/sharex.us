export const campaignId = '6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
export const campaignSQL = `
WITH trial AS (
SELECT source_post='${campaignId}' AS via_site,
       EXISTS(SELECT 1 FROM posts p WHERE p.workspace=m.workspace) AS has_post,
       EXISTS(SELECT 1 FROM posts p WHERE p.workspace=m.workspace AND p.status IN ('done','sent') AND p.destination<>'') AS delivered,
       customer IS NOT NULL AS checkout_started,
       checkout_id IS NOT NULL AND checkout_until>unixepoch('now')*1000 AS pending,
       first_paid_live=1 AND first_paid_cents>0 AND first_paid_invoice IS NOT NULL AND first_paid_at>=joined AND first_paid_plan IN ('Solo','Team','Agent') AS first_paid,
       status='active' AND subscription IS NOT NULL AND paid_until>unixepoch('now')*1000 AS active
FROM members m WHERE source_post IS NOT 'internal:checkout-qa'
)
SELECT (SELECT coalesce(sum(hits),0) FROM site_daily WHERE event='launch') AS page_requests,
 (SELECT coalesce(sum(hits),0) FROM site_daily WHERE event='ai') AS ai_previews,
 (SELECT coalesce(sum(hits),0) FROM site_daily WHERE event='template') AS template_previews,
 (SELECT coalesce(sum(clicks),0) FROM posts WHERE id='${campaignId}') AS signup_link_requests,
 count(*) FILTER (WHERE via_site) AS site_signups,
 count(*) FILTER (WHERE via_site AND has_post) AS site_with_content,
 count(*) FILTER (WHERE via_site AND delivered) AS site_delivered,
 count(*) FILTER (WHERE via_site AND checkout_started) AS site_entered_billing,
 count(*) FILTER (WHERE via_site AND first_paid) AS site_paid,
 count(*) FILTER (WHERE via_site AND first_paid AND active) AS site_paid_and_active,
 count(*) AS all_signups,
 count(*) FILTER (WHERE pending) AS all_pending,
 count(*) FILTER (WHERE first_paid) AS all_paid,
 count(*) FILTER (WHERE first_paid AND active) AS all_paid_and_active,
 count(*) FILTER (WHERE active AND NOT coalesce(first_paid,0)) AS active_to_reconcile
 FROM trial`

export const sql = [
  campaignSQL,
  `WITH owner(ws) AS (SELECT workspace FROM posts WHERE id='${campaignId}')
SELECT unixepoch('now') AS seen,
(SELECT count(*) FROM members WHERE subscription IS NULL AND trial_end>unixepoch('now')*1000 AND source_post IS NOT 'internal:checkout-qa') trials,
(SELECT count(*) FROM members WHERE status='canceled' AND source_post IS NOT 'internal:checkout-qa') cancelled,
(SELECT count(*) FROM posts WHERE workspace IN owner AND status='sent') sent,
(SELECT count(*) FROM support_requests WHERE resolved IS NULL) web,
(SELECT count(*) FROM mail_tickets WHERE status='open') mail,
(SELECT count(*) FROM mail_preferences WHERE choice='unsubscribed') optedout,
(SELECT count(*) FROM mail_preferences WHERE choice='pending') awaiting,
(SELECT count(*) FROM team_work WHERE workspace IN owner AND phase='done') done,
(SELECT count(*) FROM team_work WHERE workspace IN owner) tasks,
(SELECT count(*) FROM team_work WHERE workspace IN owner AND phase='working') working,
(SELECT count(*) FROM connections WHERE workspace IN owner) channels,
(SELECT count(*) FROM posts WHERE workspace IN owner AND status='draft') drafts,
(SELECT count(*) FROM posts WHERE workspace IN owner AND status='scheduled') scheduled,
(SELECT count(*) FROM posts WHERE workspace IN owner AND status IN ('sent','done')) delivered,
(SELECT count(*) FROM posts WHERE workspace IN owner AND status IN ('failed','unknown')) exceptions,
(SELECT count(*) FROM owner) owners,
(SELECT ts FROM health WHERE key='cron') cron`,
  `SELECT day,sum(case when event='launch' then hits else 0 end) requests,sum(case when event in ('ai','template') then hits else 0 end) previews FROM site_daily GROUP BY day ORDER BY day DESC LIMIT 30`,
  `SELECT count(*) FILTER (WHERE plan='Solo') solo,count(*) FILTER (WHERE plan='Team') team,count(*) FILTER (WHERE plan='Agent') agent,count(*) FILTER (WHERE cancel_end=1) cancel FROM members WHERE subscription IS NOT NULL AND status='active' AND paid_until>unixepoch('now')*1000 AND source_post IS NOT 'internal:checkout-qa'`,
]
