import { style } from './style.mjs'
import { client } from './client.mjs'
const tr = (en, zh) =>
  `<span lang="en">${en}</span><span lang="zh">${zh}</span>`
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
const fmt = (n) =>
  Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('en-US') : '—'
const pct = (x, y) =>
  Number.isSafeInteger(x) && y > 0 ? ((100 * x) / y).toFixed(1) + '%' : '—'
const card = (id, title, body, wide = '') =>
  `<section data-round="${id}" class="panel ${wide}"><h2>${t(title)}</h2>${body}</section>`
const note = (s) => `<p class="note">${t(s)}</p>`
const row = (k, v) =>
  `<div class="row"><span>${t(k)}</span><b>${typeof v === 'number' ? fmt(v) : t(v ?? '—')}</b></div>`
const bar = (s, v, total) =>
  `<div class="bar"><label>${t(s)}</label>${v == null ? '—' : '<progress aria-label="Ratio" max="' + total + '" value="' + Math.min(v, total) + '"></progress>'}<b>${fmt(v)}</b></div>`
const ring = (p, text) => `<div class="ring"><strong>${text}</strong></div>`
const link = (index, label) =>
  `<a class="jump" href="#${modules[index]}">${t(label)} →</a>`
const metrics = (items) =>
  `<div class="metrics">${items.map(([i, name, value, sub]) => `<div><div class="label"><i>${icon(i)}</i>${t(name)}</div><strong>${value}</strong><small>${t(sub)}</small></div>`).join('')}</div>`
const evidence = (title, body) =>
  `<details><summary>${t(title)}</summary>${note(body)}</details>`
import { modules, views } from './views.mjs'
import { validate } from './contract.mjs'
const modes = {
  once: 'Annual units|全年销量',
  monthly: 'Monthly subscribers × 12|每月订阅人数 × 12',
  annual: 'Annual subscriptions|年订阅数',
}
const basis = {
  unknown: 'Unverified|待核',
  historical: 'Historical snapshot|历史快照',
  synthetic: 'SYNTHETIC · TEST ONLY|合成演练 · 非实况',
}
const sourceNames = {
  unknown: 'Unverified|待核',
  fixture: 'Fixture|合成样本',
  snapshot: 'Snapshot|快照',
  ledger: 'Ledger|账本',
  owner_report: 'Owner report|项目自报',
  service: 'Service summary|服务汇总',
}
const money = (x, n) =>
  n == null
    ? '—'
    : x.currency +
      ' ' +
      (n / 100).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
function chart(points) {
  if (points.length < 2) return note('Trend unavailable|趋势数据不足')
  const start = Date.parse(points[0].at),
    span = Date.parse(points.at(-1).at) - start
  const max = Math.max(1, ...points.map((p) => p.requests))
  const coords = points.map((p) => [
    12 + (436 * (Date.parse(p.at) - start)) / span,
    126 - (110 * p.requests) / max,
  ])
  return (
    '<div class="chart"><svg viewBox="0 0 460 144" aria-hidden="true"><polyline points="' +
    coords.map((p) => p.join(',')).join(' ') +
    '" fill="none" stroke="var(--blue)" stroke-width="3"/>' +
    coords
      .map(
        ([x, y]) =>
          '<circle cx="' + x + '" cy="' + y + '" r="4" fill="var(--blue)"/>',
      )
      .join('') +
    '</svg></div>' +
    evidence(
      'Observations · UTC|观测记录 · UTC',
      points.map((p) => p.at + ' · ' + fmt(p.requests)).join('<br>'),
    )
  )
}
function planner(x) {
  if (!x.plans.length) return note('No verified pricing|暂无已核价格')
  return (
    note(
      'Local simulation only · excludes costs and refunds|仅本页模拟 · 未扣费用及退款',
    ) +
    '<div class="planner">' +
    x.plans
      .map(
        (p) =>
          `<label>${p.name} · ${t(modes[p.mode])}<input type="number" min="0" max="100000" step="1" value="0" data-cents="${p.cents}" data-factor="${p.mode === 'monthly' ? 12 : 1}"></label>`,
      )
      .join('') +
    '</div><h3><output id="run" aria-live="polite" data-currency="' +
    x.currency +
    '"></output></h3>' +
    (x.targetCents
      ? row('Annual target|年度目标', money(x, x.targetCents)) +
        '<progress aria-label="Target" max="' +
        x.targetCents +
        '"></progress> <span id="fraction"></span>'
      : '')
  )
}
export function dashboard(input, project, nonce) {
  const x = validate(input, project)
  if (typeof nonce !== 'string' || !/^[a-zA-Z0-9_-]{20,128}$/.test(nonce))
    throw Error('nonce')
  const m = x.metrics,
    panels = modules.map(() => ''),
    stamp = x.observed?.slice(0, 16).replace('T', ' ') ?? '—'
  panels[0] = metrics([
    [0, 'Requests|请求', fmt(m.requests), basis[x.basis]],
    [1, 'Qualified|合格咨询', fmt(m.qualified), basis[x.basis]],
    [3, 'Paid orders|实付订单', fmt(m.paid), basis[x.basis]],
    [7, 'Pending|待决策', fmt(m.pending), basis[x.basis]],
  ])
  views.forEach(([area, title, fields], i) => {
    const id = i + 1
    let body = Object.entries(fields)
      .map(([key, label]) =>
        row(label, key.endsWith('Cents') ? money(x, m[key]) : fmt(m[key])),
      )
      .join('')
    if (id === 1) body += chart(x.trend)
    if (id === 2 && m.visitors > 0)
      body = Object.entries(fields)
        .map(([k, l]) => bar(l, m[k], m.visitors))
        .join('')
    if (id === 3) body += link(3, 'Review delivery|查看履约')
    if (id === 8) body += row('Rate|转化率', pct(m.converted, m.eligible))
    if (id === 10)
      body += x.plans
        .map((p) => row(p.name, money(x, p.cents)) + note(modes[p.mode]))
        .join('')
    if (id === 12) body = planner(x)
    if (id === 17)
      body +=
        row('Unit|单位', x.unit) +
        (m.quota > 0 && m.used != null
          ? ring(
              Math.min(100, (100 * m.used) / m.quota),
              pct(m.used, m.quota),
              'var(--blue)',
            )
          : '')
    if (id === 19)
      body += note('Review only · execution disabled|仅供复核 · 执行关闭')
    if (id === 20)
      body += row('Source|证据来源', sourceNames[x.source]) + row('UTC', stamp)
    panels[area] += card(
      id,
      title,
      body,
      [12, 19, 20].includes(id) ? 'full' : '',
    )
  })
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${x.name} · Operations</title><style nonce="${nonce}">${style}
 .ring{--p:${m.quota > 0 && m.used != null ? Math.min(100, (100 * m.used) / m.quota) : 0}%;--c:var(--blue)}.bar progress{width:100%;min-width:0}.logo,.row,.panel,.metrics strong,header{overflow-wrap:anywhere}.planner label{display:grid;gap:8px}.planner input{width:100%;min-width:0}.bar{grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto}.logo{font-size:18px}header{min-height:64px;height:auto}header button{flex:none}.panel{overflow-wrap:anywhere}.row b{text-align:right}.metrics strong{font-size:clamp(18px,2.2vw,32px)}
 </style><body><aside><div class="logo">${icon(0)}${x.name}</div>
 <nav>${modules.map((k, i) => `<a href="#${k}">${icon(i)}${t(names[i])}</a>`).join('')}</nav><div class="identity">${icon(8)}${t('Read only|只读')}</div></aside>
 <main><header><div>${t(basis[x.basis])} · ${stamp} UTC</div><button id="lang">中文</button></header>
 ${modules.map((k, i) => `<article id="${k}" ${i ? 'hidden' : ''}><div class="title"><h1>${t(names[i])}</h1></div>${note(sourceNames[x.source])}<div class="grid">${panels[i]}</div></article>`).join('')}
 <div class="foot">${tr('Read only · Dashes mean unverified', '只读 · 横线表示待核')}</div></main><script nonce="${nonce}">${client}</script></body></html>`
}
