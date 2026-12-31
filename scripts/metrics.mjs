// Read-only operations report. Never include personal, connection, post or authorization data.
import { execFileSync } from 'node:child_process'
const lastWeek = "(unixepoch('now')-604800)*1000"
const sql = [
  "SELECT COUNT(*) AS trials_7d, COUNT(CASE WHEN EXISTS(SELECT 1 FROM posts p WHERE p.workspace=m.workspace) THEN 1 END) AS wrote_posts,COUNT(CASE WHEN EXISTS(SELECT 1 FROM posts p WHERE p.workspace=m.workspace AND p.status IN ('sent','done')) THEN 1 END) AS submitted,COUNT(CASE WHEN m.paid_until>unixepoch('now')*1000 THEN 1 END) AS paid_access FROM members m WHERE (m.source_post IS NOT 'internal:checkout-qa' OR m.subscription IS NOT NULL) AND joined>=" +
    lastWeek,
  'SELECT plan,status,COUNT(*) AS accounts, SUM(cancel_end) AS cancel_at_end FROM members WHERE subscription IS NOT NULL GROUP BY plan,status',
  'SELECT category,COUNT(*) AS open_requests FROM support_requests WHERE resolved IS NULL GROUP BY category',
  'SELECT plan,COUNT(*) AS requests_in_last_week FROM leads WHERE created>=' + lastWeek + ' GROUP BY plan',
  "SELECT COALESCE(p.channel,'unattributed') AS channel,COUNT(*) AS applications FROM leads l LEFT JOIN posts p ON p.id=l.source_post WHERE l.created>=" +
    lastWeek +
    ' GROUP BY 1',
  'SELECT COUNT(*) AS provisioned_workspaces,(SELECT COUNT(*) FROM routines) AS active_editorial_plans,(SELECT COUNT(*) FROM connections) AS linked_channels FROM workspaces',
  'SELECT status,COUNT(*) AS items_updated_in_last_week,COUNT(DISTINCT workspace) AS workspaces FROM posts WHERE updated>=' +
    lastWeek +
    ' GROUP BY status',
  "SELECT COUNT(*) AS overdue FROM posts WHERE status='scheduled' AND next_try<(unixepoch('now')-300)*1000",
  'SELECT scope,COUNT(*) AS agents FROM agent_keys GROUP BY scope',
  'SELECT type,COUNT(*) AS conversions FROM events WHERE created>=' + lastWeek + ' GROUP BY type',
  "SELECT datetime(ts/1000,'unixepoch') AS cron_utc FROM health WHERE key='cron'",
]
const raw = execFileSync(
  'node_modules/.bin/wrangler',
  [
    'd1',
    'execute',
    'DB',
    process.argv.includes('--local') ? '--local' : '--remote',
    '--json',
    '--command',
    sql.join('; '),
  ],
  {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
    encoding: 'utf8',
  },
)
const rows = JSON.parse(raw)
if (rows.length !== sql.length || rows.some((r) => !r.success)) throw Error('Report incomplete')
for (const [i, section] of [
  '近 7 天注册工作区 · 试用、起草、已提交与付费权限',
  'Stripe 订阅 · 以 Stripe 结算为收入口径',
  '待处理支持工单',
  '早期试点申请 · 近 7 天',
  '试点申请来源 · 近 7 天，按提交时链接归因',
  '工作区 · 含内部工作区',
  '任务 · 近 7 天更新，按当前状态',
  '排期超时超过 5 分钟',
  'Agent 权限数量',
  '客户活动转化 · 近 7 天，不计入订阅收入',
  '最近调度',
].entries()) {
  console.log(section)
  if (rows[i].results.length) console.table(rows[i].results)
  else console.log('暂无记录')
}
console.log('付款、收入、续费需要独立结算记录。审核回执请以各平台为准。')
