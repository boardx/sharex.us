// Manual read-only snapshot. No runtime database binding and no periodic collection.
import { campaignSQL, campaignId } from '../../../scripts/acquisition.mjs'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const sql = [
  campaignSQL,
  `WITH owner(ws) AS (SELECT workspace FROM posts WHERE id='${campaignId}')
SELECT unixepoch('now') AS seen,
(SELECT count(*) FROM support_requests WHERE resolved IS NULL) web,
(SELECT count(*) FROM mail_tickets WHERE status='open') mail,
(SELECT count(*) FROM mail_preferences WHERE choice='unsubscribed') optedout,
(SELECT count(*) FROM mail_preferences WHERE choice='pending') awaiting,
(SELECT count(*) FROM team_work WHERE workspace IN owner AND phase='done') done,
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
const run = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: 'pipe',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  })
try {
  const health = run(process.execPath, ['scripts/health.mjs'])
  const billing = run(process.execPath, ['scripts/billing-check.mjs'])
  assert.ok(billing.includes("mode: 'live'") && billing.includes('prices: true'))
  const rows = JSON.parse(
    run('node_modules/.bin/wrangler', [
      'd1',
      'execute',
      'DB',
      '--remote',
      '--json',
      '--command',
      sql.join('; '),
    ]),
  )
  assert.ok(rows.length === 4 && rows.every((x) => x.success))
  const [[counts], [ops], days, [plans]] = rows.map((r) => r.results)
  assert.equal(ops.owners, 1)
  for (const r of [counts, ops, plans, ...days])
    assert.ok(Object.values(r).every((x) => Number.isSafeInteger(x) && x >= 0))
  const data = {
    project_id: 'sharex',
    observed: new Date(ops.seen * 1000).toISOString(),
    health200: health.match(/ 200 /g).length,
    counts,
    ops,
    days: days.reverse(),
    plans,
    openTickets: ops.web + ops.mail,
    live: true,
  }
  assert.equal(data.health200, 15)
  writeFileSync('output/admin-v2/history.json', JSON.stringify(data, null, 2))
  console.log(data)
} catch (e) {
  console.error('Snapshot unavailable', e.status ?? e.code ?? 'unknown')
  process.exitCode = 1
}
