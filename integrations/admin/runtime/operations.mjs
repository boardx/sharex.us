import { dashboard } from '../foundation/v2/dashboard.mjs'
import { empty, validate } from '../foundation/v2/contract.mjs'
import { sql } from './queries.mjs'
const project = 'sharex'
const valid = (n) => Number.isSafeInteger(n) && n >= 0
export async function summary(db) {
  const r = await db.batch(sql.map((q) => db.prepare(q)))
  if (r.length !== 4 || r.some((v) => !v.success)) throw Error('read')
  const [[counts], [ops], days, [plans]] = r.map((v) => v.results)
  if (ops.owners !== 1 || !valid(ops.seen) || !counts || !plans) throw Error('scope')
  for (const group of [counts, ops, plans, ...days])
    if (Object.values(group).some((n) => n !== null && !valid(n))) throw Error('aggregate')
  return {
    project_id: project,
    observed: new Date(ops.seen * 1000).toISOString(),
    counts,
    ops,
    days: [...days].reverse(),
    plans,
    openTickets: ops.mail + ops.web,
  }
}
export function projection(input) {
  if (input.project_id !== project) throw Error('scope')
  const c = input.counts || {},
    o = input.ops || {},
    p = input.plans || {}
  const now = Date.parse(input.observed)
  const age = valid(o.cron) && o.cron <= now + 1000 ? Math.max(0, Math.floor((now - o.cron) / 1000)) : null
  const active = [p.solo, p.team, p.agent].every(valid) ? p.solo + p.team + p.agent : null
  const days = input.days || []
  const trend = days.map((d) => ({ at: new Date(d.day * 86400000).toISOString(), requests: d.requests }))
  const metrics = {
    requests: c.page_requests,
    registered: c.all_signups,
    trials: o.trials,
    members: active,
    cancelled: o.cancelled,
    dailyRequests: days.find((d) => d.day === Math.floor(now / 86400000))?.requests ?? null,
    eligible: c.site_signups,
    converted: c.site_paid,
    queued: o.scheduled,
    published: o.sent,
    channels: o.channels,
    subscriptions: active,
    tasks: o.tasks,
    completed: o.done,
    heartbeatAgeSec: age,
    tickets: input.openTickets,
    unsubscribed: o.optedout,
  }
  for (const k in metrics) metrics[k] ??= null
  return validate(
    {
      ...empty(project, 'ShareX'),
      basis: 'historical',
      source: 'ledger',
      observed: input.observed,
      currency: 'USD',
      targetCents: 100000000,
      plans: ['Solo', 'Team', 'Agent'].map((name, i) => ({
        name,
        cents: [3900, 19900, 49900][i],
        mode: 'monthly',
      })),
      metrics,
      trend,
    },
    project,
  )
}
const t = (en, zh) => '<span lang="en">' + en + '</span><span lang="zh">' + zh + '</span>'
const num = (n) => (valid(n) ? n.toLocaleString('en-US') : '—')
const row = (en, zh, v) => '<div class="row"><span>' + t(en, zh) + '</span><b>' + num(v) + '</b></div>'
const note = (en, zh) => '<p class="note">' + t(en, zh) + '</p>'
const go = (url, en, zh) => '<a class="jump" href="' + url + '">' + t(en, zh) + ' →</a>'
export function render(input, nonce, connected) {
  const x = projection(input),
    c = input.counts || {},
    o = input.ops || {},
    p = input.plans || {}
  const flow = [
    ['Tool requests', '工具请求', c.page_requests],
    ['Signup clicks', '注册链接点击', c.signup_link_requests],
    ['Website signups', '官网注册', c.site_signups],
    ['Billing entry proxy', '进入计费估计', c.site_entered_billing],
    ['First paid record', '首付记录', c.site_paid],
  ]
  const funnel = flow
    .map(
      ([en, zh, n]) =>
        '<div class="bar"><label>' +
        t(en, zh) +
        '</label><progress max="' +
        Math.max(1, c.page_requests || 0) +
        '" value="' +
        (valid(n) ? n : 0) +
        '"></progress><b>' +
        num(n) +
        '</b></div>',
    )
    .join('')
  const action =
    c.active_to_reconcile > 0
      ? t('Check entitlement mismatches first', '优先核对权益异常')
      : c.all_paid > 0
        ? t('Verify Stripe settlement and first delivery', '核对 Stripe 结算与首次交付')
        : c.all_signups > 0
          ? t('Review first drafts and checkout', '核对首稿与结账')
          : t('Find the gap before signup', '排查注册前流失')
  const workspace = go('/en#workspace', 'Open workspace', '打开业务工作区')
  const extra = {
    1: note(
      'Daily requests by UTC day. Today is partial. Repeat traffic may be included.',
      '按 UTC 日统计，今日尚未结束，含重复请求。',
    ),
    2:
      funnel +
      note(
        'First two rows count events. Other rows count attributed workspaces.',
        '前两项按事件计数，其他项按归因工作区计数。',
      ),
    3:
      '<h3>' +
      action +
      '</h3>' +
      row('Pending checkout', '待结账', c.all_pending) +
      row('Check access', '权益待核', c.active_to_reconcile) +
      go('/en', 'Inspect trial entry', '查看试用入口'),
    4: note(
      'Cron timestamp from D1. HTTP check history on Dec 27 at 04:34 UTC was 15/15.',
      '调度时间来自 D1。12 月 27 日 04:34 UTC 历史 HTTP 检查通过 15/15。',
    ),
    5:
      row('Website · content saved', '官网注册且有内容', c.site_with_content) +
      row('Website · tracked delivery', '官网注册且有跟踪交付', c.site_delivered),
    6: row('Cancels at period end', '到期取消', p.cancel) + note('7-day trial · no card', '7 天免卡试用'),
    7:
      row('All AI previews', '累计 AI 预览', c.ai_previews) +
      row('All template previews', '累计模板预览', c.template_previews),
    8:
      note(
        'Website first-paid workspaces divided by attributed registrations.',
        '官网首付工作区占官网归因注册数。',
      ) + funnel,
    9:
      row('Drafts', '自营草稿', o.drafts) +
      row('Sent or marked done', '发送或标记完成', o.delivered) +
      row('Failed or uncertain', '失败或待核', o.exceptions) +
      workspace,
    10:
      row('Solo · active', 'Solo 有效', p.solo) +
      row('Team · active', 'Team 有效', p.team) +
      row('Agent · active', 'Agent 有效', p.agent) +
      row('List-price MRR · USD', '标价 MRR · 美元', p.solo * 39 + p.team * 199 + p.agent * 499),
    11:
      row('D1 · first paid workspaces', 'D1 首付工作区', c.all_paid) +
      row('Paid and active', '首付且权益有效', c.all_paid_and_active) +
      row('Access to reconcile', '权益待核', c.active_to_reconcile) +
      note(
        'Membership access is automatic after verification. Cash, refunds and independent orders need separate proof. Merchant sales excluded.',
        '核验付款后自动开通会员。到账、退款和独立订单须另行核实，排除商户成交。',
      ),
    13: row('In progress', '进行中', o.working) + row('Remaining', '剩余', o.tasks - o.done - o.working),
    14:
      note(
        'Dec 26 · 10 internal drafts. Actual model calls unknown.',
        '12 月 26 日内部工作稿 10 份，真实模型调用待核。',
      ) + workspace,
    15:
      row('Web', '站内', o.web) +
      row('Mail', '邮件', o.mail) +
      workspace +
      note('Select Inbox after separate workspace authentication.', '另行登录内部工作区后选择 Inbox。'),
    16:
      row('Awaiting confirmation', '待确认', o.awaiting) +
      note('E2 internal readback 2/2. Marketing off.', '内部 E2 回读 2/2，营销关闭。'),
    17:
      note(
        'Shared account only · Dec 27 04:29 UTC. Not allocated to ShareX.',
        '12 月 27 日 04:29 UTC 共享账户快照，不代表项目分配。',
      ) +
      [
        ['Access', 5, 50],
        ['Requests', 548460, 10000000],
        ['CPU ms', 3310000, 30000000],
      ]
        .map(
          ([s, n, d]) =>
            '<div class="bar">' +
            s +
            '<progress max="' +
            d +
            '" value="' +
            n +
            '"></progress>' +
            ((n / d) * 100).toFixed(2) +
            '%</div>',
        )
        .join(''),
    18: note(
      'No paid fallback. Verify invoices before assigning costs.',
      '不自动转付费，项目成本待账单核验。',
    ),
    19:
      note(
        'Jan 24 · 10 qualified inquiries and one verified order. Feb 23 · 3 customers and one repeat purchase. Mar 25 · 6 customers, 3 repeats and positive 30-day contribution.',
        '1/24 目标为 10 个合格咨询、首笔实付与交付。2/23 目标为 3 位客户和 1 次复购。3/25 目标为 6 位客户、3 次复购和 30 天正贡献。',
      ) + go('#finance', 'Review payment evidence', '查看收款证据'),
    20:
      '<details><summary>' +
      t('Scope and freshness', '权限和数据时效') +
      '</summary>' +
      note(
        'Owner only · 30-minute Access session. Refresh to read project totals. API values expire after 5 minutes.',
        '仅本人访问，会话 30 分钟。刷新读取项目汇总，API 数据超过 5 分钟即隐藏。',
      ) +
      '</details>',
  }
  let html = dashboard(x, project, nonce)
  const cards = [
    ['Tool requests', '工具请求', c.page_requests],
    ['Signup clicks', '注册链接点击', c.signup_link_requests],
    ['Registered', '已注册', c.all_signups],
    ['First paid · D1', '首付工作区 · D1', c.all_paid],
  ]
  let index = 0
  html = html.replace(/<div class="metrics">[\s\S]*?<\/small><\/div><\/div>/, (block) =>
    block.replace(/<\/i>[\s\S]*?<\/small>/g, () => {
      const [en, zh, n] = cards[index++]
      return (
        '</i>' +
        t(en, zh) +
        '</div><strong>' +
        num(n) +
        '</strong><small>' +
        (connected ? t('D1 snapshot', 'D1 快照') : t('Historical', '历史记录')) +
        '</small>'
      )
    }),
  )
  if (connected) html = html.replace(t('Historical snapshot', '历史快照'), t('D1 snapshot', 'D1 快照'))
  const strip =
    '<div class="ops">' +
    t(
      connected ? 'D1 · read on page load' : 'D1 unavailable · historical only',
      connected ? 'D1 · 页面加载时读取' : 'D1 不可用 · 仅历史记录',
    ) +
    ' · 2.0.2 ' +
    go('/admin', 'Refresh', '刷新') +
    '</div>'
  html = html
    .replace('<main>', '<main>' + strip)
    .replace(
      '</style>',
      '.ops{display:flex;align-items:center;gap:14px;color:#425674;font-size:13px;padding-top:12px}.ops a{padding:0;margin:0 0 0 auto}.bar progress{accent-color:#3662df}.bar{font-size:12px}.panel{min-width:0}.planner label{min-width:0}summary{cursor:pointer}</style>',
    )
  return html.replace(
    /<section data-round="(\d+)"[\s\S]*?<\/section>/g,
    (s, i) => s.slice(0, -10) + (extra[i] || '') + '</section>',
  )
}
