import { modules } from '../foundation/sdk.mjs'
import { style } from './style.mjs'
import { client } from './client.mjs'
const tr = (en, zh) => `<span lang="en">${en}</span><span lang="zh">${zh}</span>`
const paths = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M3 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M6 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M17 4q6 3 0 7m1 4q4 1 3 6',
  'M3 4h18l-7 9v6l-4 2v-8z',
  'M3 6h18v13H3zM3 10h18M6 15h4',
  'M4 8h16v12H4zM12 8V3M10 3h4M8 13v2M16 13v2M1 12v4M23 12v4',
  'M3 15v-4a9 9 0 1 1 18 0v5q0 5-7 5M3 12h4v6H3zM17 12h4v6h-4z',
  'M3 4h18v6H3zM3 14h18v6H3zM7 7h2M7 17h2',
  'M5 4h14v16H5zM9 11l2 2 5-5M9 16h6',
  'M12 2l9 4v6q0 6-9 10Q3 18 3 12V6zM8 12l3 3 5-6',
  'M4 17l6-6 4 4 7-9M15 6h6v6',
  'M4 6h16M4 12h16M4 18h16',
  'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M12 7v5l4 2',
]
const icon = (i) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const names = [
  'Overview|运营总览',
  'Customers|客户与会员',
  'Acquisition|获客与内容',
  'Revenue|收入与交付',
  'Agents|Agent 运营',
  'Support|客服与邮件',
  'Resources|资源与费用',
  'Decisions|人类决策',
  'Access & audit|权限与审计',
]
const t = (s) => (s.includes('|') ? tr(...s.split('|')) : s)
const fmt = (n) => (Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('en-US') : '—')
const pct = (x, y) => (Number.isSafeInteger(x) && y > 0 ? ((100 * x) / y).toFixed(1) + '%' : '—')
const card = (id, title, body, wide = '') =>
  `<section data-round="${id}" class="panel ${wide}"><h2>${t(title)}</h2>${body}</section>`
const note = (s) => `<p class="note">${t(s)}</p>`
const row = (k, v) =>
  `<div class="row"><span>${t(k)}</span><b>${typeof v === 'number' ? fmt(v) : t(v ?? '—')}</b></div>`
const bar = (s, v, total, color = 'var(--blue)') =>
  `<div class="bar"><label>${t(s)}</label><div class="track"><i style="width:${Number.isSafeInteger(v) && total ? Math.min(100, (v / total) * 100) : 0}%;background:${color}"></i></div><b>${fmt(v)}</b></div>`
const ring = (p, text, color) =>
  `<div class="ring" style="--p:${p}%;--c:${color}"><strong>${text}</strong></div>`
const link = (index, label) => `<a class="jump" href="#${modules[index]}">${t(label)} →</a>`
const metrics = (items) =>
  `<div class="metrics">${items.map(([i, name, value, sub]) => `<div><div class="label"><i>${icon(i)}</i>${t(name)}</div><strong>${value}</strong><small>${t(sub)}</small></div>`).join('')}</div>`
const milestone = (d, k, v) => `<div class="event"><time>${d}</time><div><b>${t(k)}</b>${note(v)}</div></div>`
const evidence = (title, body) => `<details><summary>${t(title)}</summary>${note(body)}</details>`
function historyChart(v, stamp) {
  const time = new Date(Date.parse(stamp) + 28800000).toISOString()
  const minute = Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16))
  const last = time.slice(11, 16)
  if (!time.startsWith('2026-12-27') || minute < 750) return note('No comparable snapshot|暂无可比快照')
  if (!Number.isSafeInteger(v) || v < 15) return note('No comparable snapshot|暂无可比快照')
  const values = [12, 15, v],
    times = ['09:01', '11:59', last],
    coords = values.map((n, i) => [48 + 472 * [0, 178 / (minute - 541), 1][i], 180 - (142 * n) / v])
  return `<div class="chart"><svg role="img" aria-label="09:01 12, 11:59 15, ${last} ${v}" viewBox="0 0 560 215"><defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5478fc" stop-opacity=".27"/><stop offset="1" stop-color="#5478fc" stop-opacity=".01"/></linearGradient></defs>
 ${[0, 0.5, 1].map((q) => `<path d="M45 ${180 - q * 142}H525" stroke="#dfe5f1" stroke-dasharray="4 5"/><text x="16" y="${184 - q * 142}">${v * q}</text>`).join('')}
 <path d="M48 180 L${coords.join(' L')} V180 Z" fill="url(#shade)"/><path d="M${coords.join(' L')}" fill="none" stroke="#375ce8" stroke-width="3"/>
 ${coords.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="5" stroke="#375ce8" fill="white" stroke-width="3"/><text class="num" x="${x}" y="${y - 15}">${values[i]}</text><text x="${x}" y="205">${times[i]}</text>`).join('')}</svg></div>`
}
export function dashboard(input, at, nonce) {
  for (const group of [input.counts, input.ops, input.plans, ...(input.days || [])])
    if (group && Object.values(group).some((v) => v !== null && (!Number.isSafeInteger(v) || v < 0)))
      throw Error('invalid aggregates')
  const c = input.counts || {},
    o = input.ops || {},
    p = input.plans || {},
    q = c.page_requests,
    click = c.signup_link_requests
  const funnel = () =>
    [
      ['Tool requests|工具页请求', q],
      ['Signup clicks|注册链接点击', click],
      ['Site signups|站内注册', c.site_signups],
      ['Billing started|进入计费', c.site_entered_billing],
      ['First payment|首付记录', c.site_paid],
    ]
      .map(([s, n], i) => bar(s, n, q, i ? '#0caa90' : '#4264e8'))
      .join('')
  const panels = []
  panels[0] =
    metrics([
      [
        9,
        'Tool requests|工具页请求',
        fmt(q),
        input.observed.startsWith('2026-12-27') && q >= 12
          ? '+' + (q - 12) + ' since 09:01 UTC+8|较北京时间 09:01 增加 ' + (q - 12)
          : 'Cumulative|累计',
      ],
      [2, 'Signup clicks|注册链接点击', fmt(click), pct(click, q) + ' of requests|占请求量 ' + pct(click, q)],
      [1, 'Workspaces|注册工作区', fmt(c.all_signups), 'All sources|全部来源'],
      [3, 'First payments|首付记录', fmt(c.all_paid), 'D1 · cash unverified|D1 · 到账待核'],
    ]) +
    card(
      1,
      'Traffic over time|流量变化',
      `<div class="legend"><i></i>${t('Cumulative tool requests|累计工具请求')}<small>${new Date(Date.parse(input.observed) + 28800000).toISOString().slice(5, 10)} · UTC+8</small></div>` +
        historyChart(q, input.observed) +
        note(
          'Three observations. Repeat visits and bots may be included.|三个观测时点，可能包含重复访问和爬虫。',
        ),
      'large',
    ) +
    card(
      2,
      'Website funnel|官网转化漏斗',
      funnel() +
        note(
          'Requests and clicks are events. Later stages count workspaces.|前两项为事件次数，后续按工作区计数。',
        ) +
        link(2, 'Explore acquisition|分析获客'),
    ) +
    card(
      3,
      'First customer plan|首单推进',
      `<div class="action"><small>SOLO · $39 / ${t('month|月')}</small><h3>${t(c.all_paid > 0 ? 'Reconcile the first invoice|核实首张已付发票' : c.all_signups > 0 ? 'Check trial activation|追踪试用激活' : click > 0 ? 'Signup clicks without a trial|已有注册链接点击，尚未注册' : 'Review the trial entry point|检查试用入口')}</h3>${note(c.all_paid > 0 ? 'Check net cash, refunds and entitlement.|核对实收、退款和权益。' : c.all_signups > 0 ? 'Check the first draft and billing step.|核对首份草稿和计费步骤。' : 'Test the shorter signup flow on mobile. Track the next signup and its first saved draft.|验证手机端精简注册流程，追踪下一次注册及其首份草稿。')}${c.all_signups > 0 ? link(3, 'Check subscriptions|核对订阅') : link(7, 'Review release decision|查看发布决策')}</div>`,
      'large accent',
    ) +
    card(
      4,
      'Service health|服务健康度',
      `<div class="flex">${ring((input.health200 / 15) * 100, fmt(input.health200) + '/15', '#0da584')}<div><b>${t('HTTP checks|HTTP 检查')}</b>${note('At snapshot time|快照时点')}${link(6, 'View capacity|查看用量')}</div></div>`,
    )
  panels[1] =
    card(
      5,
      'Activation by workspace|工作区激活',
      row('All registrations|全部注册', c.all_signups) +
        row('From website|官网归因', c.site_signups) +
        row('With content|站内注册且有内容', c.site_with_content) +
        row('With tracked delivery|带跟踪链接交付', c.site_delivered) +
        note(
          'Draft imports can count as content. They do not establish publication.|导入草稿计入内容，有内容不等于已发布。',
        ),
    ) +
    card(
      6,
      'Membership lifecycle|会员生命周期',
      row('Trial length|试用时长', '7 days · no card|7 天 · 免绑卡') +
        row('Checkout pending|结账待确认', c.all_pending) +
        row('First paid and active|首付且权益有效', c.all_paid_and_active) +
        row('Scheduled cancellations|到期取消', p.cancel) +
        row('Renewal rate|续费率', null) +
        link(3, 'Check subscriptions|核对订阅'),
    )
  panels[2] =
    card(
      7,
      'Daily tool usage|每日工具使用',
      (input.days || [])
        .filter((d) => Number.isInteger(d.day) && d.day > 0 && d.day < 100000)
        .map((d) => bar(new Date(d.day * 86400000).toISOString().slice(5, 10), d.requests, q))
        .join('') +
        row('AI previews|AI 预览', c.ai_previews) +
        row('Template previews|模板预览', c.template_previews) +
        note(
          'UTC days. The last day is partial. Local examples are unmetered.|按 UTC 日统计，末日未结束。本地示例没有埋点。',
        ),
    ) +
    card(
      8,
      'Path to subscription|订阅路径',
      funnel() +
        row('Clicks / requests|点击次数 / 请求次数', pct(click, q)) +
        row('Signups / clicks|注册数 / 点击次数', pct(c.site_signups, click)) +
        note('Directional ratios only. Visitors can skip previews.|仅作趋势参考，访客可跳过预览。'),
    ) +
    card(
      9,
      'ShareX publishing queue|自营发布队列',
      row('Private drafts|私有草稿', o.drafts) +
        row('Scheduled|已排期', o.scheduled) +
        row('Sent or marked done|已发送或标记完成', o.delivered) +
        row('Failed or uncertain|失败或待核', o.exceptions) +
        row('Connected channels|已连接渠道', o.channels) +
        note('Owned website only. No direct messages or paid ads.|仅限自有官网，不私信、不投广告。'),
      'full',
    )

  panels[3] =
    card(
      10,
      'Active subscriptions|有效订阅',
      [
        ['Solo', 39, p.solo],
        ['Team', 199, p.team],
        ['Agent', 499, p.agent],
      ]
        .map(([name, price, n]) => row(name + ' · $' + price + ' / mo', n))
        .join('') +
        row(
          'Active list-price MRR|按标价估算 MRR',
          [p.solo, p.team, p.agent].every(Number.isInteger)
            ? '$' + fmt(p.solo * 39 + p.team * 199 + p.agent * 499)
            : null,
        ) +
        note(
          'List price only. Discounts, fees and refunds are excluded.|仅按标价估算，未扣除优惠、手续费与退款。',
        ),
    ) +
    card(
      11,
      'Payment & delivery|付款与交付',
      row('Stripe configuration|Stripe 配置', input.live === true ? 'Live|正式模式' : null) +
        row('First payment records|首付记录', c.all_paid) +
        row('Active after payment|付款且已开通', c.all_paid_and_active) +
        row('Reconciliation needed|权益待核', c.active_to_reconcile) +
        row('Verified cash / refunds|实收 / 退款', '— / —') +
        note(
          'Merchant GMV excluded. An independent paid order requires Stripe and delivery receipts.|排除商户 GMV。独立付费订单需核对 Stripe 实收与交付回执。',
        ),
    ) +
    card(
      12,
      '2027 revenue planner|2027 收入测算',
      `<div class="planner"><div><small>${t('Annual service revenue target|年度订阅服务收入目标')}</small><h3>$1,000,000</h3>${note('Scenario only. Assumes 12 full months, no churn or discounts.|仅作情景测算，假设付满 12 个月、无流失或折扣。')}</div><div>${['Solo', 'Team', 'Agent'].map((name, i) => `<label>${name} · $${[39, 199, 499][i]} <input type="number" min="0" max="100000" step="1" value="0" id="plan${i}"></label>`).join('')}</div><div><small>${t('Modeled annual revenue|模拟全年收入')}</small><h3 id="run" aria-live="polite">$0</h3><progress id="progress" max="1000000" value="0"></progress><small id="fraction">0%</small></div></div>`,
      'full',
    )
  panels[4] =
    card(
      13,
      'Team work board|团队任务看板',
      bar('Done|完成', o.done, 100, '#0da584') +
        bar('In progress|进行中', o.working, 100) +
        bar(
          'Remaining|其余任务',
          Number.isInteger(o.done + o.working) ? 100 - o.done - o.working : null,
          100,
          '#93a2c5',
        ) +
        note(
          '100 defined tasks across ten roles. Unstarted items are included in remaining.|十个岗位共 100 项任务，未启动的项目计入其余任务。',
        ),
    ) +
    card(
      14,
      'Automation evidence|自动化执行证据',
      row('Internal drafts · Dec 26|12 月 26 日内部工作稿', 10) +
        row('Verified model calls|已核实模型调用', null) +
        row('Run failures|运行失败次数', null) +
        row('Human interventions|人工介入', null) +
        row(
          'Scheduler lag at check|检查时调度延迟',
          Number.isInteger(o.cron) ? Math.round(o.seen - o.cron / 1000) + ' s' : null,
        ) +
        note(
          'Internal drafts are not customer deliveries. Source: team review log.|工作稿来自内部团队日志，不计客户交付。',
        ),
    )
  panels[5] =
    card(
      15,
      'Support inbox|客服工单',
      row('Open website tickets|未结站内工单', o.web) +
        row('Open email tickets|未结邮件工单', o.mail) +
        row('Qualified inquiries|合格咨询', null) +
        row('Complaints|投诉', null) +
        row('First response time|首次响应时长', null) +
        note(
          'Hello and support use internal tickets. No Gmail forwarding.|两条域名邮件线路均使用内部工单，不转发 Gmail。',
        ),
    ) +
    card(
      16,
      'Email & consent|邮件与许可',
      row('Isolated E2 readback|隔离验收回读', '2 / 2') +
        row('Awaiting confirmation|待确认订阅', o.awaiting) +
        row('Unsubscribed|已退订', o.optedout) +
        row('Marketing sends|营销发送', 'Disabled|已关闭') +
        note(
          'The two test receipts do not count as customer reads or sales.|两次验收回执不计客户阅读或销售。',
        ),
    )
  panels[6] =
    card(
      17,
      'Shared Cloudflare capacity|Cloudflare 共享额度',
      `<div class="rings">${[
        ['5 / 50', 10, 'Access seats|访问席位'],
        ['5.48%', 5.4846, 'Requests|请求'],
        ['11.03%', 11.0333, 'CPU time|CPU 时间'],
      ]
        .map(([n, x, s]) => `<div>${ring(x, n, '#4264e8')}${t(s)}</div>`)
        .join('')}</div>` +
        row('Requests|请求数', '548.46k / 10M') +
        row('CPU milliseconds|CPU 毫秒', '3.31M / 30M') +
        note(
          'Account-wide observation · Dec 27, 12:29 UTC+8. Not a ShareX allocation.|12 月 27 日北京时间 12:29 的账户总量，不计作 ShareX 独享额度。',
        ),
      'large',
    ) +
    card(
      18,
      'Project economics|项目经营成本',
      row('Credit allocated|分配的抵扣额度', null) +
        row('Credits used|实际抵扣', null) +
        row('Workers AI neurons|模型神经元用量', null) +
        row('Billed costs|已出账费用', null) +
        row('Net contribution|净贡献', null) +
        note(
          'No paid fallback. New budgets require separate approval.|不自动切换付费资源，新增预算须单独授权。',
        ),
    )
  panels[7] = card(
    19,
    'Decisions & milestones|决策与里程碑',
    `<div class="split"><div><small>${t('Recommendation · no execution|建议事项 · 不执行')}</small><h3>${t('Review the English trial form|复核英文试用表单')}</h3>${note('Owner review · A local change accepts bare domains and shows renewal terms. Check mobile completion before a separate public release. Keep the existing site if validation fails.|负责人复核。候选表单支持裸域名并展示续费条款。单独发布前复测移动端注册，失败则保留现网。')}${row('Verified pending reviews|已核实待审数', null)}${row('Approval actions|审批操作', 'Disabled|已关闭')}</div><div>${milestone('01/24', 'First independent order|首笔独立订单', '10 qualified inquiries and one verified autonomous delivery.|10 个合格咨询，首笔实付与自主交付可核证。')}${milestone('02/23', 'Repeat purchase|复购验证', 'At least 3 customers and one repeat purchase.|至少 3 名客户及 1 次复购。')}${milestone('03/25', 'Positive contribution|正向贡献', '6 customers, 3 repeat purchases and positive 30-day contribution.|至少 6 名客户、3 次复购、近 30 天贡献为正。')}</div></div>`,
    'full',
  )
  panels[8] = card(
    20,
    'Access & evidence|访问与证据',
    `<div class="split"><div>${row('Access scope|访问范围', 'Owner only|仅本人')}${row('Session limit|会话上限', '30 min')}${row('Anonymous protection checks|匿名保护检查', '13 / 13 · A3')}${row('Write actions|写操作', 'Denied|拒绝')}${row('Live collection|实时采集', 'Off|关闭')}${row('Independent sign-off|独立签收', null)}</div><div>${evidence('What counts as paid?|付款如何核算？', 'Production first invoice and entitlement are checked separately from net cash, merchant revenue and test orders.|正式首张发票、有效权益和净收款分别核对，剔除商户收入及测试订单。')}${evidence('Why does an API show unknown?|为什么接口显示未知？', 'The page preserves dated observations. The API suppresses values older than five minutes. A dash means missing evidence.|页面保留历史观测值，API 隐藏超过 5 分钟的数据。横线表示缺少证据。')}${evidence('Where do counts come from?|数字来源', 'D1 aggregate queries, HTTP checks, internal E2 and account usage records. No chats, customer profiles or payment IDs.|来自 D1 聚合、HTTP 检查、内部验收与账户用量记录，不展示聊天、客户资料或支付编号。')}</div></div>`,
    'full',
  )
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShareX · Operations</title><style>${style}</style></head><body>
 <aside><div class="logo"><svg viewBox="0 0 32 32" width="33" height="33"><rect fill="#7bf2d3" width="32" height="32" rx="9"/><path d="M8 10h7l9 12h-7zM18 10h6l-4 5zM8 22l4-5 2 5z" fill="#11223f"/></svg>ShareX</div>
 <nav>${modules.map((k, i) => `${[0, 4, 7].includes(i) ? '<small>' + t(i === 0 ? 'Business|业务' : i === 4 ? 'Operations|运营' : 'Governance|治理') + '</small>' : ''}<a href="#${k}">${icon(i)}${t(names[i])}</a>`).join('')}</nav><div class="identity">${icon(8)}<div>${t('Owner|管理员')}<small>${t('Read-only access|仅限只读')}</small></div></div></aside>
 <main><header><div>${icon(11)}${t('Snapshot|快照')} · ${at} UTC</div><button id="lang">中文</button></header>
 ${modules.map((k, i) => `<article id="${k}" ${i ? 'hidden' : ''}><div class="title"><h1>${t(i === 0 ? 'Growth overview|增长总览' : names[i])}</h1><a href="/admin/api/${k}" class="api">${t('Data|数据')} ↗</a></div><div class="grid">${panels[i]}</div></article>`).join('')}
 <div class="foot">${tr('Historical records · Live collection off · Dashes mean unverified', '历史记录 · 未启用实时采集 · 横线代表尚未核实')}</div></main>
 <script nonce="${nonce}">${client}</script></body></html>`
}
