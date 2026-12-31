// Only aggregates leave D1. No member credentials, content, invoice IDs or contact details.
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = JSON.parse(
    execFileSync(
      'node_modules/.bin/wrangler',
      [
        'd1',
        'execute',
        'DB',
        process.argv.includes('--local') ? '--local' : '--remote',
        '--json',
        '--command',
        campaignSQL,
      ],
      {
        encoding: 'utf8',
        stdio: 'pipe',
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
      },
    ),
  )
  const r = result[0]?.results?.[0]
  if (!r || !result[0].success) throw Error('No acquisition results')
  console.log(JSON.stringify(r, null, 2))
  if (r.active_to_reconcile) console.log('请核对有效订阅的首张发票记录。')
  if (r.all_paid) console.log('检测到正式首付记录。请在 Stripe 核实真实外部客户、扣款和退款状态。')
  else if (r.site_signups) console.log('尚无正式首付记录。复核首条带链接交付和结账入口。')
  else if (r.ai_previews + r.template_previews) console.log('尚无站内注册。复核草稿预览到注册的入口。')
  else console.log('尚无站内生成请求。检查自然流量和工具入口。')
}
