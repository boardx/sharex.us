'use strict'
// Render only the local, aggregated report. All report strings are escaped.
const $ = (id) => document.getElementById(id)
let en = false,
  report = null,
  busy = false,
  filter = 'all'
const t = (zh, eng) => (en ? eng : zh)
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"]|'/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const arr = (x) => (Array.isArray(x) ? x : [])
const valid = (x) => typeof x === 'number' && Number.isFinite(x)
const unknown = () => t('待核实', 'Unknown')
// The backend sends predefined Chinese playbook statements. Match exact approved
// copy only, leaving unfamiliar statements in their original language.
const translations = {
  待核对: 'Needs verification',
  '小型 AI 工作室': 'Small AI studios',
  '独立制作双语发布内容，先验证两份私稿的交接。':
    'Test the handoff of two private drafts for a bilingual launch.',
  独立软件创始人: 'Independent software founders',
  '每次版本更新对应同一产品页和一个试用入口。': 'Use one product page and one trial link for each release.',
  'Agent 工作流开发者': 'Agent workflow developers',
  '需要可核对的草稿接口和授权状态，付费权限单独验证。':
    'Verify draft interfaces, permissions and paid access separately.',
  '保留官网现有入口和落地页。': 'Keep the existing website entry point and landing page.',
  '说明一次更新如何变成两份私稿能增加官网归因注册。':
    'Showing how one update becomes two private drafts could increase attributed signups.',
  '为官网起草一个双语产品更新示例，保留原试用链接。':
    'Draft a bilingual product example while keeping the original trial link.',
  '先说明无需绑卡能减少注册犹豫。': 'An upfront no-card message could ease signup hesitation.',
  '只改注册按钮旁的免卡说明，保留原试用链接。':
    'Only change the no-card note beside signup. Keep the existing trial link.',
  '保留空白编辑器与原有首稿入口。': 'Keep the blank editor and existing first-draft entry point.',
  '提供可编辑的工作室示例能帮助试用者保存首稿。':
    'An editable studio example could help trial users save their first private draft.',
  '在隔离试用中验证插入示例、编辑、私密保存和刷新读回。':
    'Test inserting, editing, saving privately and reloading a sample in an isolated trial.',
  '先解释正文输入框能减少空白保存失败。':
    'Explaining the post text field may reduce failed blank submissions.',
  '保留原编辑器，只在正文为空时定位并提示填写。':
    'Focus the original editor and show guidance only when post text is blank.',
  '保留三个现有月费方案与价格。': 'Keep the existing three monthly plans and prices.',
  '在保存私稿后解释试用与付费能力有助于选择方案。':
    'Explaining trial and paid features after the first save may help plan selection.',
  '在合成试用中核对免卡期限、月费、续订和未付款状态。':
    'Use a synthetic trial to check duration, monthly prices, renewal and unpaid states.',
  '按使用量解释原价套餐能减少误选。': 'Usage-based guidance could reduce incorrect plan choices.',
  '只提供本地用量试算，核对价格与权限，不创建结账会话。':
    'Check prices and permissions with a local estimate. Keep checkout disabled.',
  '保留订单与原交付回执。': 'Preserve the order and original delivery receipt.',
  '比对付款和权益读回能暴露未完成的交付。':
    'Comparing payments and access records could identify incomplete delivery.',
  '离线检查交付证据缺口，区分权益开通、草稿和实际交付。':
    'Review missing evidence offline. Distinguish access, drafting and fulfillment.',
  '明确未确认状态有助于避免重复交付。': 'Making unknown states visible could prevent duplicate fulfillment.',
  '模拟响应丢失，确认只读复核先于重试。': 'Simulate a lost response and verify readback before retry.',
  '保留回访时的普通草稿列表。': 'Keep the standard draft list for returning users.',
  '从私稿开始第二次创作有助于回访。':
    'Starting a follow-up from a private draft may encourage return visits.',
  '模拟回访，在保留原稿的前提下验证独立跟进草稿。':
    'Simulate a return visit. Verify a separate follow-up while preserving the original.',
  '展示上次内容带来的结果有助于续订评估。': 'Showing previous post results may help users evaluate renewal.',
  '为回访页起草点击、试用和付费分列的复盘，不发送提醒。':
    'Draft separate click, trial and paid metrics on the return page. Keep reminders disabled.',
  '冻结增长假设与收入推断。': 'Suspend growth assumptions and revenue inference.',
  '核对来源、时段和计数口径后才能继续决策。': 'Review the source, period and counting rules before deciding.',
  '仅检查已有聚合证据，保留未知，不重试支付或交付。':
    'Review existing aggregates only. Keep unknowns and avoid payment or delivery retries.',
  '两组候选均未见指标改善，停止轮换，复核样本口径与客群假设。':
    'Neither variant improved the metric. Stop rotation and review cohort assumptions.',
  '向空白工作区明确提示首稿保持私密，能提高七天内完成首稿的工作区比例。':
    'Explaining privacy in an empty workspace may improve first-draft completion within seven days.',
  '示例优先的入口能帮助首次到访者判断工具价值，提高七日可归因注册率。':
    'Leading with examples may help visitors assess value and improve attributed signup within seven days.',
  '在套餐比较入口说明按月续费，帮助已激活的试用者选择适合的订阅。':
    'Explaining monthly renewal during comparison may help trial users select the right subscription.',
  '从已付款工作区直接引导核对交付状态，减少重复提交和未核实交付。':
    'Direct status checks from paid workspaces may reduce resubmissions and unverified fulfillment.',
  '从已有内容查看点击与注册差距，帮助客户规划下一次发布并评估续费价值。':
    'Showing clicks and signups could inform future posts and renewal decisions.',
  '先核对来源、统计周期和权益，再决定是否继续增长实验。':
    'Check source, reporting window and entitlements before continuing.',
  '未授权分流、未到期、分母未核、可能重复归因时不判断胜负。出现重复扣费、隐私异常或错误发布立即停止。':
    'Withhold judgment until traffic assignment, timing, denominators and attribution are verified. Stop on duplicate charges, privacy incidents or publishing errors.',
  为机器阅读指南补充标准入口和用途: 'Add canonical links and their purpose to the machine-readable guide.',
  '缺少与生产版本绑定的完整构建来源、路由及缓存配置。':
    'Missing complete build sources, routing and cache configuration tied to the production version.',
  '已离线的旧标签无法远程清除，旧客户端退役和双语复验未签收。':
    'Offline tabs cannot be wiped remotely. Client retirement and bilingual acceptance remain open.',
  '两份本地镜像共用保护逻辑，尚缺独立的安全回退版本。':
    'Local mirrors share safeguards. Independent rollback is unverified.',
  '同账期全站硬限、预留量和每次请求最坏成本未核。':
    'Site-wide limits, reservations and worst-case request costs remain unknown.',
  '本地运行未授权生产变更或对外执行。':
    'Production changes and external actions are disabled for local runs.',
  '本地清单缺失或字节不符，暂缓候选复核。': 'Local manifest missing or mismatched. Candidate review paused.',
}
const value = (x) =>
  x === null || x === undefined || x === ''
    ? unknown()
    : typeof x === 'boolean'
      ? x
        ? t('是', 'Yes')
        : t('否', 'No')
      : valid(x)
        ? x.toLocaleString('en-US')
        : typeof x === 'string'
          ? en && Object.hasOwn(translations, x)
            ? translations[x]
            : x
          : unknown()
const cents = (x) =>
  valid(x)
    ? (x < 0 ? '−' : '') +
      '$' +
      (Math.abs(x) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : unknown()
const stamp = (x) => {
  if (!x || !Number.isFinite(Date.parse(x))) return unknown()
  return new Date(x).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}
const icons = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  strategy: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16 8l-2 6-6 2 2-6z',
  growth: 'M3 18l6-7 4 3 8-10 M15 4h6v6 M3 21h18',
  revenue: 'M3 5h18v14H3z M3 10h18 M7 15h4',
  success: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4l9 5',
  operations: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
  decisions: 'M12 2l9 4v5c0 6-5 9-9 11-4-2-9-5-9-11V6z M8 12l3 3 5-6',
  scorecard: 'M6 3h12v18H6z M9 8l2 2 4-4 M9 14h6 M9 17h4',
  refresh: 'M20 5v6h-6 M20 11a8 8 0 1 0-1 6',
  pause: 'M8 5v14 M16 5v14',
  play: 'M7 4l12 8-12 8z',
  next: 'M4 12h16 M14 6l6 6-6 6',
  open: 'M6 18L18 6 M6 6h12v12',
  click: 'M4 3l6 16 3-6 6-3z M14 14l6 6',
  trial: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M5 21v-2a7 6 0 0 1 14 0v2',
}
function icon(key, size = 18) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[key]}"/></svg>`
}
const views = () => ({
  overview: t('经营总览', 'Overview'),
  strategy: t('战略与实验', 'Strategy'),
  growth: t('增长获客', 'Growth'),
  revenue: t('收入与财务', 'Revenue'),
  success: t('交付与留存', 'Delivery'),
  operations: t('Agent 运营', 'Operations'),
  decisions: t('人类决策', 'Decisions'),
  scorecard: t('自治验收', 'Scorecard'),
})
const names = () => ({
  unknown: unknown(),
  'cycle started': t('轮次启动', 'Cycle started'),
  'task failed': t('任务失败', 'Task failed'),
  'lease expired': t('租约到期', 'Lease expired'),
  'lease retries exhausted': t('已用完重试次数', 'Retries exhausted'),
  resume: t('恢复调度', 'Resumed'),
  rollback: t('本地回退', 'Rollback'),
  restore: t('本地恢复', 'Restore'),
  baseline: t('建立基线', 'Baseline'),
  hold: t('暂缓', 'Hold'),
  reprioritize: t('调整优先级', 'Reprioritize'),
  pause: t('暂停', 'Pause'),
  observe: t('观察中', 'Observe'),
  insufficient: t('样本不足', 'Insufficient sample'),
  recheck: t('复查', 'Recheck'),
  rotate: t('轮换方案', 'Rotate'),
  'reset-baseline': t('重建基线', 'Reset baseline'),
  'site-release-not-authorized': t('未获官网发布授权', 'Website release not authorized'),
  'no-approved-arm-aggregates': t('尚无核准的分组数据', 'No approved arm-level data'),
  'not-live': t('缺少实时读数', 'No live measurements'),
  'incomplete-attribution': t('来源归因不完整', 'Incomplete attribution'),
  'source-time-unconfirmed': t('来源时间未核实', 'Source time unverified'),
  'review-only': t('仅供审阅', 'Review only'),
  'source-review': t('需复查原始页面', 'Source files require review'),
  attributed_trial_7d: t('七日官网归因试用', 'Attributed trials in 7 days'),
  first_private_draft_7d: t('七日首稿', 'First private drafts in 7 days'),
  verified_subscription_14d: t('十四日核实订阅', 'Verified subscriptions in 14 days'),
  verified_delivery_7d: t('七日核实交付', 'Verified deliveries in 7 days'),
  verified_renewal_45d: t('四十五日核实续费', 'Verified renewals in 45 days'),
  resolved_discrepancies: t('已核清的差异', 'Reconciled discrepancies'),
  'cta-copy-only': t('只改行动按钮文案', 'CTA copy only'),

  acquisition: t('获客', 'Acquisition'),
  activation: t('试用激活', 'Activation'),
  checkout: t('订阅转化', 'Checkout'),
  delivery: t('自主交付', 'Delivery'),
  retention: t('留存与续费', 'Retention'),
  reconcile: t('证据核对', 'Reconciliation'),
  requests: t('页面请求', 'Page requests'),
  clicks: t('注册链接请求', 'Signup link requests'),
  signups: t('注册工作区', 'Registrations'),
  siteSignups: t('官网归因注册', 'Attributed registrations'),
  trials: t('试用工作区', 'Trials'),
  drafts: t('有内容的工作区', 'With content'),
  paid: t('首付记录', 'First payments'),
  delivered: t('已交付', 'Delivered'),
  renewals: t('续费', 'Renewals'),
  tickets: t('待处理工单', 'Open tickets'),
  refunds: t('退款记录', 'Refunds'),
  verifiedCashCents: t('已核实收', 'Verified cash'),
  queued: t('等待', 'Queued'),
  running: t('进行中', 'Running'),
  completed: t('完成', 'Completed'),
  failed: t('失败', 'Failed'),
  blocked: t('阻塞', 'Blocked'),
  retry: t('待重试', 'Retry'),
  all: t('全部状态', 'All statuses'),
  historical: t('历史快照', 'Historical'),
  simulation: t('模拟演练', 'Simulation'),
  live: t('已采集', 'Observed'),
  candidate: t('候选版', 'Candidate'),
  fallback: t('回退版', 'Fallback'),
  verified: t('校验通过', 'Verified'),
  missing: t('缺失', 'Missing'),
  mismatch: t('不匹配', 'Mismatch'),
  draft: t('仅草稿', 'Draft only'),
  paused: t('暂停', 'Paused'),
  'pre-sale': t('首单前', 'Pre-sale'),
  'paid-unverified': t('收款待核', 'Unverified payment'),
  fulfillment: t('履约期', 'Fulfillment'),
  repeat: t('续购期', 'Repeat'),
  no_paid_record: t('无首付记录', 'No paid record'),
  paid_record: t('有首付记录', 'Paid record'),
})
const label = (k) => (Object.hasOwn(names(), k) ? names()[k] : value(k))
const badge = (v, tone = '') => `<span class="badge ${tone}">${esc(value(v))}</span>`
const line = '<div class="rule"></div>'
const note = (v) => `<small class="footnote">${esc(v)}</small>`
const link = (k, x) => `<a class="link" href="#${k}">${esc(x || views()[k])} ${icon('next', 15)}</a>`
const card = (title, content, right = '') =>
  `<section class="card"><div class="head"><h2>${esc(title)}</h2>${right}</div>${content}</section>`
const grid = (a, b, equal = false) => `<div class="grid${equal ? ' equal' : ''}">${a}${b}</div>`
const list = (items, empty) =>
  items.length
    ? `<ul class="list">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`
    : `<p class="empty">${esc(empty || t('暂无记录', 'No records'))}</p>`
const kv = (rows) =>
  `<dl class="kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(value(v))}</dd></div>`).join('')}</dl>`
const stats = (rows) =>
  `<div class="stats">${rows.map(([k, v]) => `<div><small>${esc(k)}</small><strong>${esc(value(v))}</strong></div>`).join('')}</div>`
const tiles = (...content) => `<div class="tiles">${content.join('')}</div>`
const tile = (k, v, desc, view, i = view) =>
  `<a class="tile" href="#${view}"><div class="tileTop">${esc(k)}${icon(i, 17)}</div><div class="value ${value(v) === unknown() ? 'unknown' : ''}">${esc(value(v))}</div><small>${esc(desc)}</small></a>`
const table = (head, rows) =>
  `<div class="table"><table class="responsive"><thead><tr>${head.map((x) => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((x, i) => `<td data-label="${esc(head[i])}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const text = (x) => esc(value(x))
function history() {
  const rows = arr(report.history).slice().reverse()
  if (!rows.length) return card(t('经营迭代', 'Cycle history'), list([]))
  return card(
    t('经营迭代', 'Cycle history'),
    table(
      [
        t('来源时间', 'Observed at'),
        t('范围', 'Source'),
        t('优先项', 'Focus'),
        label('signups'),
        label('drafts'),
        label('paid'),
      ],
      rows.map((row) => [
        stamp(row.asOf),
        badge(label(row.mode)),
        text(label(row.focus)),
        text(row.signups),
        text(row.drafts),
        text(row.paid),
      ]),
    ),
    badge(t('最近 ', 'Latest ') + rows.length),
  )
}
function bars(keys) {
  const snap = report.snapshot ?? {}
  const max = Math.max(1, ...keys.map((k) => (valid(snap[k]) ? snap[k] : 0)))
  return `<div class="bars">${keys
    .map((k) => {
      const v = snap[k]
      const w = valid(v) ? Math.max(0, (v / max) * 100) : 0
      return `<div class="bar"><span>${esc(label(k))}</span><svg aria-hidden="true"><rect width="100%" rx="5" height="10" fill="#eaf0f0"/><rect width="${w}%" height="10" rx="5" fill="${k === 'clicks' || k === 'drafts' ? '#5bb69f' : '#187864'}"/></svg><strong>${text(v)}</strong></div>`
    })
    .join('')}</div>`
}
function pipeline() {
  return card(
    t('从获客到首单', 'Acquisition to payment'),
    `<small class="subtitle">${t('官网事件 · 请求次数', 'Site events · requests')}</small>` +
      bars(['requests', 'clicks']) +
      line +
      `<small class="subtitle">${t('工作区 · 各阶段单独计数', 'Workspaces · independently counted')}</small>` +
      bars(['signups', 'siteSignups', 'trials', 'drafts', 'paid']) +
      note(
        t(
          '请求可能重复，注册来源也可能未知。两组按各自最大值显示。',
          'Requests can repeat. Attribution may be unknown. Each group has its own scale.',
        ),
      ),
    link('growth'),
  )
}
function orbit() {
  return `<svg viewBox="0 0 320 165" aria-hidden="true" fill="none"><g stroke="#99c9bd"><ellipse cx="165" cy="84" rx="143" ry="40" transform="rotate(-18 165 84)"/><ellipse cx="165" cy="84" rx="131" ry="51" transform="rotate(22 165 84)" stroke-dasharray="4 5"/><circle cx="165" cy="84" r="75" opacity=".65"/><circle cx="165" cy="84" r="60" fill="#c3e6dd" opacity=".65"/></g><circle cx="165" cy="84" r="42" fill="#105c50"/><path d="M145 66h13l27 36h-13z" fill="#64e5ba"/><path d="M172 66h13l-13 17-7-9zM145 102l13-17 7 9-7 8z" fill="white"/><g fill="#178769" stroke="#e0f2ed" stroke-width="4"><circle cx="63" cy="91" r="8"/><circle cx="280" cy="26" r="8"/><circle cx="244" cy="140" r="8"/><circle cx="99" cy="30" r="7"/></g></svg>`
}
function actionHero() {
  const s = report.strategy ?? {}
  return `<article class="hero"><section><div class="eyebrow">${t('CEO Agent · 当前优先项', 'CEO Agent · Top priority')}</div><h2>${text(label(s.focus))}</h2><p>${text(en ? (s.reasonEn ?? s.reason) : s.reason)}</p>${link('strategy', t('查看策略与下一步', 'Inspect decision'))}</section>${orbit()}</article>`
}
function taskPanel() {
  const tasks = arr(report.tasks)
  const groups = [
    ['completed', '#17856d'],
    ['running', '#4784c4'],
    ['failed', '#b8564a'],
    ['blocked', '#cb8a32'],
    ['retry', '#9771bf'],
    ['queued', '#9eacb7'],
  ]
  let offset = 0,
    legend = '',
    segments = ''
  for (const [key, color] of groups) {
    const n = tasks.filter((task) => task.status === key).length
    if (!n) continue
    const proportion = (n / tasks.length) * 100
    segments += `<circle r="44" cx="60" cy="60" stroke="${color}" pathLength="100" stroke-dasharray="${proportion} 100" stroke-dashoffset="-${offset}" transform="rotate(-90 60 60)"/>`
    legend += `<div class="legend"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="${color}"/></svg>${label(key)}<b>${n}</b></div>`
    offset += proportion
  }
  const chart = `<div class="belt"><svg viewBox="0 0 120 120" aria-hidden="true"><g stroke-width="11" fill="none"><circle r="44" cx="60" cy="60" stroke="#e7eeee"/>${segments}</g><text x="60" y="60" font-weight="650" text-anchor="middle" font-size="25" fill="#18363c">${tasks.length}</text><text x="60" y="77" font-size="11" text-anchor="middle" fill="#52696b">${t('任务', 'Tasks')}</text></svg><div>${legend}</div></div>`
  const op = report.operations ?? {}
  return card(
    t('Agent 执行情况', 'Agent activity'),
    (tasks.length ? chart : list([])) +
      line +
      kv([
        [t('本地轮次', 'Cycle'), report.cycle],
        [t('下一次检查', 'Next check'), stamp(op.nextDue)],
        [
          t('运行状态', 'Local status'),
          op.dead || op.inputError
            ? t('待复核', 'Needs review')
            : op.paused === true
              ? t('暂停', 'Paused')
              : op.paused === false
                ? t('已启用', 'Enabled')
                : unknown(),
        ],
      ]) +
      note(t('执行状态仅反映本地任务。', 'Applies only to local processing.')),
    link('operations'),
  )
}
function quickLinks() {
  return `<div class="links">${[
    ['product', 'GTM 体验', 'Try GTM'],
    ['landing', '官网草案', 'Site preview'],
    ['work', '团队交付包', 'Work package'],
    ['backlog', '十轮验收', 'Ten rounds'],
  ]
    .map(
      ([key, z, e]) =>
        `<a href="/${key}${key === 'product' ? '/' : ''}" id="${key}">${t(z, e)}${icon('open', 16)}</a>`,
    )
    .join('')}</div>`
}
function overview() {
  const s = report.snapshot ?? {}
  return (
    actionHero() +
    tiles(
      tile(label('requests'), s.requests, t('含重复请求', 'May include repeat requests'), 'growth', 'click'),
      tile(
        label('trials'),
        s.trials,
        t('已保存内容', 'With content') + ' · ' + value(s.drafts),
        'success',
        'trial',
      ),
      tile(label('paid'), s.paid, t('工作区数 · 待核收款', 'Workspaces · reconcile cash'), 'revenue'),
      tile(
        label('verifiedCashCents'),
        cents(report.commerce?.finance?.verifiedCashCents),
        t('仅平台订阅 · 美元', 'Subscriptions · USD'),
        'revenue',
        'strategy',
      ),
    ) +
    grid(pipeline(), taskPanel()) +
    quickLinks() +
    history()
  )
}

function strategy() {
  const s = report.strategy ?? {},
    e = s.experiment ?? {},
    goal = s.goal ?? {}
  return (
    actionHero() +
    grid(
      card(
        t('下一步实验', 'Next experiment'),
        kv([
          [t('目标客群', 'Segment'), s.segment],
          [t('假设', 'Hypothesis'), e.hypothesis],
          [t('对照方案', 'Control'), e.control],
          [t('下一步', 'Next action'), e.action],
          [t('验收指标', 'Metric'), label(e.metric)],
          [t('复盘时间', 'Review'), stamp(e.reviewAt)],
          [t('策略状态', 'Decision'), label(s.learning?.decision)],
        ]),
        badge(e.id),
      ),
      card(
        t('目标与商业阶段', 'Targets and stage'),
        kv([
          [t('经营阶段', 'Stage'), label(s.stage)],
          [t('首单交付目标日', 'First delivery by'), goal.firstIndependentDeliveryBy],
          [t('目标年度', 'Target year'), goal.year == null ? null : String(goal.year)],
          [t('订阅收入目标', 'Revenue target'), cents(goal.recognizedSubscriptionCents)],
          [t('归因待核', 'Attribution unresolved'), s.constraints?.unverifiedAttribution],
          [t('暂停实验', 'Experiment paused'), s.constraints?.pauseExperiment],
        ]) +
          note(
            t(
              '目标与假设均待真实运营结果验证。',
              'Assumptions and targets require evidence from real operations.',
            ),
          ),
      ),
    ) +
    card(
      'Cloudflare Workers AI',
      kv([
        [t('模型', 'Model'), s.advice?.model ?? s.mandate?.restrictions?.model],
        [
          t('来源', 'Source'),
          s.advice?.source === 'cloudflare-playground'
            ? t('官方 Playground 合成示例回放 · 2026-12-29', 'Playground sample replay · 2026-12-29')
            : t('规则判断', 'Rules only'),
        ],
        [
          t('建议', 'Suggestion'),
          s.advice?.choice === '可编辑样例' ? t('可编辑样例', 'Editable example') : null,
        ],
        [t('账户可用额度', 'Account allowance left'), null],
        [t('允许付费回退', 'Paid fallback'), false],
      ]) +
        note(
          t(
            '未连接生产推理。仅在账户预留额度经核验后才可调用模型。',
            'Production inference is off. Calls require a verified reservation.',
          ),
        ),
    ) +
    card(
      t('待验证的市场机会', 'Market hypotheses'),
      list(
        arr(s.opportunities).map(
          (o) =>
            `<div class="row"><h3>${text(o.rank)} · ${text(o.segment)}</h3>${badge(t('假设', 'Hypothesis'))}</div><p>${text(o.reason)}</p>`,
        ),
      ),
    ) +
    history()
  )
}
function growth() {
  const g = report.growth ?? {},
    e = g.experiment ?? {},
    a = g.audit ?? {}
  const audit =
    stats([
      [t('检查项', 'Checks'), a.checked],
      [t('通过', 'Passed'), a.passed],
    ]) +
    line +
    list(
      arr(a.issues).map(
        (item) => `<small>${text(item.id)} · ${text(item.path)}</small><p>${text(item.action)}</p>`,
      ),
      t('暂无问题记录', 'No issues recorded'),
    )
  const drafts = arr(g.drafts).map((d) =>
    card(
      d.headline ?? unknown(),
      `<p class="copy">${text(d.body)}</p>` +
        line +
        list(arr(d.steps).map((x) => text(x))) +
        note(d.cta) +
        `<details><summary>${text(d.faq?.question)}</summary><p>${text(d.faq?.answer)}</p></details>`,
      badge(d.locale),
    ),
  )
  return (
    grid(pipeline(), card(t('官网静态审计', 'Site file audit'), audit)) +
    card(
      t('站内对照实验', 'On-site experiment'),
      kv([
        [t('假设', 'Hypothesis'), e.hypothesis],
        [t('变化', 'Change'), label(e.change)],
        [t('度量', 'Metric'), label(e.metric)],
        [t('保护条件', 'Guardrail'), e.guardrail],
        [t('胜出方案', 'Winner'), e.winner],
      ]) +
        `<div class="stats">${arr(e.variants)
          .map((v) => `<div><h3>${text(v.arm)}</h3><p>${text(en ? v.en : v.zh)}</p></div>`)
          .join('')}</div>` +
        arr(e.blockers)
          .map((x) => note(label(x)))
          .join(''),
      badge(label(e.status), 'warn'),
    ) +
    `<div class="row"><h2>${t('官网内容草稿', 'Website drafts')}</h2><a class="btn" href="/landing">${t('预览草案', 'Open preview')} ${icon('open', 15)}</a></div><div class="grid equal">${drafts.join('') || list([])}</div>`
  )
}
function revenue() {
  const c = report.commerce ?? {},
    b = c.billing ?? {},
    f = c.finance ?? {},
    goal = report.strategy?.goal
  return (
    tiles(
      tile(
        t('年度订阅目标', 'Annual target'),
        cents(goal?.recognizedSubscriptionCents),
        value(goal?.year),
        'strategy',
      ),
      tile(
        t('已确认服务收入', 'Recognized revenue'),
        cents(f.recognizedCents),
        t('以服务期为准', 'By service period'),
        'revenue',
      ),
      tile(t('距年度目标', 'Annual gap'), cents(f.gapCents), t('仅目标年度', 'Target year only'), 'revenue'),
      tile(
        t('月订阅估算', 'Estimated MRR'),
        cents(b.mrrCents),
        t('按月付标价', 'Monthly list prices'),
        'revenue',
      ),
    ) +
    grid(
      card(
        t('订阅与贡献', 'Subscription contribution'),
        kv([
          [label('verifiedCashCents'), cents(f.verifiedCashCents)],
          [t('已退款', 'Refunded'), cents(f.refundCents)],
          [t('现金净额', 'Net cash'), cents(f.netCashCents)],
          [t('已确认收入', 'Recognized'), cents(f.recognizedCents)],
          [t('直接成本', 'Direct costs'), cents(f.costCents)],
          [t('净贡献', 'Net contribution'), cents(f.contributionCents)],
        ]),
        badge('USD'),
      ),
      card(
        t('有效订阅', 'Active plans'),
        kv(Object.entries(b.plans ?? {})) +
          line +
          kv([
            [label('paid'), b.paid],
            [label('refunds'), b.refunds],
          ]),
        badge(label(b.state)),
      ),
    ) +
    `<p class="limit">${t('仅核对 ShareX 平台订阅。商家销售额、模拟款项与试用均排除在实收之外。', 'Only ShareX subscriptions count. Merchant sales, simulations and trials are excluded from verified cash.')}</p>`
  )
}
function nextAction(x) {
  const messages = {
    'Verify the trial cohort': '核对试用样本',
    'Reconcile subscription evidence before another checkout': '重新结账之前，先核对订阅记录',
    'Check paid workspace delivery receipts': '核对付费工作区的交付回执',
    'Review renewal and cancellation evidence': '复核续费与取消记录',
    'Review retention and net contribution': '复核留存与净贡献',
    'Offer a private first draft inside the trial': '在试用工作区引导创建第一份私稿',
    'Review trial value and the monthly quote': '复核试用价值与月付报价',
    'Review the self-service signup path': '复核自助注册路径',
    'Verify ticket counts': '核对工单数',
    'Triage requests in the internal queue': '分类处理内部工单',
    'Monitor exceptions': '监测例外情况',
  }
  return text(!en && Object.hasOwn(messages, x) ? messages[x] : x)
}
function success() {
  const c = report.commerce ?? {},
    s = c.success ?? {}
  return (
    grid(
      card(
        t('客户旅程', 'Customer journey'),
        kv(['trials', 'drafts', 'delivered', 'renewals'].map((k) => [label(k), s[k]])) +
          line +
          `<h3>${t('下一步', 'Next action')}</h3><p>${nextAction(s.next)}</p>`,
      ),
      card(
        t('客户支持', 'Customer support'),
        kv([[label('tickets'), c.support?.tickets]]) +
          line +
          `<p>${nextAction(c.support?.next)}</p>` +
          note(
            t(
              '仅查看工单统计。没有发信、退款或修改客户权限的入口。',
              'Aggregate counts only. Sending, refunds and access changes are disabled.',
            ),
          ),
      ),
    ) +
    quickLinks() +
    history()
  )
}
const states = ['all', 'queued', 'running', 'completed', 'retry', 'failed', 'blocked']
const englishRoles = {
  CEO: 'Choose a segment and a validation method',
  Revenue: 'Review subscriptions and fulfillment',
  Growth: 'Audit the site and propose a test',
  Product: 'Produce a private work package',
  Team: 'Review ten roles and their boundaries',
  Operations: 'Check budgets, permissions and exceptions',
  Review: 'Verify and select the local preview',
}
function tasks() {
  const selected = arr(report.tasks).filter((x) => filter === 'all' || x.status === filter)
  return selected.length
    ? table(
        [
          t('岗位', 'Role'),
          t('任务', 'Task'),
          t('状态', 'Status'),
          t('尝试次数', 'Attempts'),
          t('更新时间', 'Updated'),
        ],
        selected.map((x) => [
          `<b>${text(x.role)}</b>`,
          text(en && Object.hasOwn(englishRoles, x.role) ? englishRoles[x.role] : x.action),
          badge(
            label(x.status),
            x.status === 'completed'
              ? 'ok'
              : x.status === 'failed'
                ? 'bad'
                : ['blocked', 'retry'].includes(x.status)
                  ? 'warn'
                  : '',
          ),
          text(x.attempts),
          stamp(x.updatedAt),
        ]),
      )
    : list([], t('此状态暂无任务', 'No tasks in this state'))
}
function auditTrail() {
  const rows = arr(report.operations?.audit).slice().reverse()
  if (!rows.length) return ''
  return card(
    t('运行记录', 'Audit trail'),
    table(
      [t('时间', 'Time'), t('轮次', 'Cycle'), t('岗位', 'Role'), t('事件', 'Event')],
      rows.map((item) => [stamp(item.at), text(item.cycle), text(item.role), text(label(item.event))]),
    ),
    badge(t('最近 ', 'Latest ') + rows.length),
  )
}
function engineering() {
  const r = report.review?.engineering
  if (!r) return ''
  const c = r.checks
  return card(
    t('本地发布演练', 'Local release rehearsal'),
    c
      ? stats([
          [t('优化前通过', 'Passing before'), c.before],
          [t('优化后通过', 'Passing after'), c.after],
          [t('检查项', 'Total checks'), c.total],
          [t('变更文件', 'Changed files'), c.changedFiles],
        ]) +
          line +
          kv([
            [t('原始文件未变', 'Original files unchanged'), c.sourceUnchanged],
            [t('检测到模拟偏差', 'Simulated drift detected'), c.driftDetected],
            [t('已恢复演练基线', 'Rehearsal baseline restored'), r.rollback?.restored],
          ])
      : note(t('没有已核验的演练结果。', 'No verified rehearsal result.')),
    badge(r.state === 'rehearsed' ? t('仅本地', 'Local only') : unknown()),
  )
}
function operations() {
  const op = report.operations ?? {}
  return (
    grid(
      taskPanel(),
      card(
        t('本地调度', 'Local scheduler'),
        stats([
          [label('completed'), op.completed],
          [label('failed'), op.failed],
        ]) +
          line +
          `<p>${t('执行到期任务只处理本地待办。暂停后可在此恢复，操作不会更改云端调度。', 'Run due work only processes local tasks. Pause or resume here without changing cloud scheduling.')}</p>` +
          note(t('无变化时不生成重复轮次。', 'Unchanged observations do not create duplicate cycles.')),
      ),
    ) +
    card(
      t('岗位任务', 'Tasks by role'),
      `<div id="taskRows">${tasks()}</div>`,
      `<select id="statusFilter" aria-label="${t('任务状态', 'Task status')}">${states.map((k) => `<option value="${k}"${filter === k ? ' selected' : ''}>${label(k)}</option>`).join('')}</select>`,
    ) +
    quickLinks() +
    engineering() +
    auditTrail()
  )
}
function decisions() {
  const g = report.governance ?? {},
    r = g.release ?? {},
    b = r.budget ?? {}
  return (
    card(
      t('例外决策', 'Exceptions'),
      list(
        arr(g.decisions).map(
          (d) =>
            `<div class="row">${badge(d.backlog, 'warn')}<strong>${text(d.owner)}</strong></div><p>${text(d.reason)}</p><p>${text(d.action)}</p><small>${t('首次记录', 'First seen')} ${stamp(d.firstSeen)} · ${t('最近记录', 'Last seen')} ${stamp(d.lastSeen)} · ${text(d.occurrences)}</small>`,
        ),
        t(
          '当前报告没有需人工处理的例外。发布限制仍然有效。',
          'No exceptions in this report. Release restrictions remain in force.',
        ),
      ),
      badge(t('仅查看', 'Read only')),
    ) +
    grid(
      card(
        t('发布条件', 'Release conditions'),
        list(arr(r.blockers).map((x) => text(x))),
        badge(r.allowed === false ? t('暂缓', 'On hold') : unknown(), 'warn'),
      ),
      card(
        t('可用资源与上限', 'Resource limits'),
        kv([
          [t('新增支出授权', 'Extra spend authorized'), cents(b.additionalSpendCents)],
          [t('30 天全站请求上限', 'Site requests / 30 days'), b.siteWideRequests30d],
          [t('单页自动核验上限', 'Auto-checks / document'), b.autoChecksPerDocument],
          [t('允许付费回退', 'Paid fallback allowed'), b.paidFallback],
          [
            t('共享账户历史读数', 'Past account usage'),
            report.operations?.workersAI
              ? report.operations.workersAI.account +
                ' neurons · ' +
                report.operations.workersAI.dayUTC +
                ' UTC'
              : null,
          ],
          [t('ShareX 已预留额度', 'ShareX reserved quota'), null],
        ]),
      ),
    ) +
    card(
      t('本地构件校验', 'Local integrity checks'),
      list(
        arr(r.evidence).map(
          (x) =>
            `<div class="row"><strong>${text(label(x.kind))}</strong>${badge(label(x.state), x.state === 'verified' ? 'ok' : 'warn')}</div><small>${text(x.verified)} / ${text(x.expected)} · ${text(x.digest?.slice(0, 16))}</small>`,
        ),
      ),
    ) +
    `<p class="limit">${t('离线旧标签页无法被新脚本远程清除。两个本地镜像共用保护逻辑，尚未验证独立的生产回退。', 'Offline tabs cannot be wiped remotely. Both local builds share safeguards. An independent production rollback remains unverified.')}</p>`
  )
}
function scorecard() {
  const s = report.governance?.scorecard ?? {},
    checks = arr(s.checks)
  const passed = checks.filter((x) => x.pass === true).length
  const titles = {
    unattended: 'Days without prompting',
    autonomy: 'Autonomous tasks',
    delivery: 'Autonomous fulfillment',
    support: 'Routine resolution',
    human: 'Human time, peak 7 days',
    strategy: 'Strategy changes with review',
    iteration: 'Independently verified releases',
    incidents: 'Unauthorized or privacy incidents',
    external: 'External first payments',
    cash: 'Verified cash',
    renewals: 'Independent renewals',
    contribution: 'Net contribution',
  }
  const format = (v, u) =>
    valid(v)
      ? u === 'cents'
        ? cents(v)
        : value(v) +
          (u === '%' ? '%' : u === 'minutes' ? t(' 分钟', ' min') : u === 'days' ? t(' 天', ' days') : '')
      : unknown()
  return (
    card(
      t('自治目标', 'Autonomy target'),
      stats([
        [t('目标分数', 'Target score'), s.target],
        [t('当前签收分数', 'Verified score'), s.score],
        [t('已核天数', 'Verified days'), s.verifiedDays],
        [t('符合条件', 'Met'), checks.length ? passed + ' / ' + checks.length : null],
      ]) + note(t('核验窗口', 'Window') + ' · ' + value(s.from) + ' — ' + value(s.through) + ' UTC'),
    ) +
    card(
      t('经营验收标准', 'Operating standards'),
      checks.length
        ? table(
            [
              t('账本', 'Ref.'),
              t('指标', 'Metric'),
              t('实测', 'Observed'),
              t('目标', 'Target'),
              t('结论', 'Result'),
            ],
            checks.map((c) => [
              text(c.backlog),
              text(en && Object.hasOwn(titles, c.id) ? titles[c.id] : c.label),
              text(format(c.value, c.unit)),
              (c.comparison === '<=' ? '≤ ' : '≥ ') + text(format(c.target, c.unit)),
              c.pass === true
                ? badge(t('满足', 'Met'), 'ok')
                : c.pass === false
                  ? badge(t('未满足', 'Unmet'), 'warn')
                  : badge(unknown()),
            ]),
          )
        : list([]),
      link('decisions'),
    ) +
    note(
      t(
        '没有合格分母或独立证据时保留待核实。模拟与历史结果不能证明持续自治。',
        'Missing denominators or evidence stay unknown. Simulations and historical data cannot establish continuous autonomy.',
      ),
    )
  )
}

const renderers = { overview, strategy, growth, revenue, success, operations, decisions, scorecard }
function current() {
  const hash = location.hash.slice(1)
  return Object.hasOwn(renderers, hash) ? hash : 'overview'
}
function controls() {
  const paused = report?.operations?.paused
  const blocked = report?.operations?.dead || report?.operations?.previewPrior
  $('refresh').innerHTML = icon('refresh', 15) + t('刷新', 'Refresh')
  $('refresh').disabled = busy
  $('pause').innerHTML =
    icon(paused ? 'play' : 'pause', 16) +
    (paused ? t('恢复本地运行', 'Resume local') : t('暂停本地运行', 'Pause local'))
  $('pause').disabled = busy || typeof paused !== 'boolean' || !!report?.operations?.previewPrior
  const op = report?.operations
  const recover = $('recover')
  recover.hidden = !(op?.previewPrior || op?.canRollback || (op?.dead && !paused))
  recover.disabled = busy || recover.hidden
  recover.textContent = op?.previewPrior
    ? t('返回最新预览', 'Restore latest preview')
    : op?.canRollback
      ? t('查看上一版', 'Preview previous')
      : t('重试失败任务', 'Retry failed task')
  $('tick').innerHTML = icon('play', 16) + t('执行到期任务', 'Run due work')
  $('tick').disabled = busy || !report || paused !== false || !!blocked
  $('content').setAttribute('aria-busy', String(busy))
}
function render() {
  const k = current(),
    labels = views(),
    exceptions = arr(report?.governance?.decisions).length
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  document.title = 'ShareX · ' + labels[k]
  $('lang').textContent = en ? '中文' : 'EN'
  $('lang').setAttribute('aria-label', en ? '切换至中文' : 'Switch to English')
  $('title').textContent = labels[k]
  $('scope').textContent = t('经营控制台', 'Operations')
  $('skip').textContent = t('跳至主内容', 'Skip to content')
  $('breadcrumb').innerHTML =
    `<strong>ShareX</strong><span class="divider">/</span>${t('自治经营', 'Autonomy')}<span>/</span>${labels[k]}`
  $('nav').setAttribute('aria-label', t('主要模块', 'Sections'))
  $('nav').innerHTML = Object.entries(labels)
    .map(([key, name], i) => {
      const group = i === 0 ? t('经营', 'Business') : i === 5 ? t('组织与监督', 'Oversight') : ''
      return `${group ? `<small>${group}</small>` : ''}<a data-view="${key}" href="#${key}" ${k === key ? 'aria-current="page"' : ''}>${icon(key)} ${name}${key === 'decisions' && exceptions ? `<span>${exceptions}</span>` : ''}</a>`
    })
    .join('')
  const nav = $('nav')
  if (nav.scrollWidth > nav.clientWidth) {
    const target = nav.querySelector('[aria-current=page]'),
      box = target.getBoundingClientRect()
    nav.scrollLeft += box.left - nav.getBoundingClientRect().left - (nav.clientWidth - box.width) / 2
  }
  $('sideBottom').innerHTML =
    `<a href="/backlog">${t('十轮验收', 'Ten rounds')}${icon('open', 16)}</a><a href="/product/">${t('GTM 体验', 'Try GTM')}${icon('open', 16)}</a>`
  const sim = report?.mode === 'simulation',
    historic = report?.mode === 'historical'
  $('source').innerHTML = report
    ? `<span class="system warn">${text(label(report.mode))}</span><span>${stamp(report.asOf)}</span><span>${sim ? t('仅演练，不计入实绩', 'Simulation only. Excluded from results.') : historic ? t('历史证据，当前状态待核', 'Past evidence. Current status unverified.') : t('来源待核', 'Source unverified')}</span>`
    : ''
  $('foot').innerHTML =
    `<span>${t('仅在本机运行 · 生产发布已冻结', 'Local only · Production release on hold')}</span><span>${t('报告生成', 'Report generated')} · ${stamp(report?.now)}</span>`
  controls()
  if (!report) {
    $('content').innerHTML = card(
      t('尚无可用报告', 'Report unavailable'),
      t('请确认本地服务运行后刷新。', 'Check the local service and refresh.'),
    )
    return
  }
  const op = report.operations ?? {}
  let status = ''
  if (op.inputError)
    status = t(
      '本地输入读取失败。已展示的历史数据可能过期。',
      'Local input unavailable. Earlier results may be stale.',
    )
  else if (op.dead)
    status = t('任务已停止自动重试。检查执行记录。', 'Automatic retries stopped. Review task history.')
  else if (op.previewPrior) status = t('正在预览上一个本地版本。', 'Previewing the previous local version.')
  else if (op.paused)
    status = t(
      '本地调度已暂停，现有记录仍可查阅。',
      'Local scheduling is paused. Existing records remain available.',
    )
  else if (op.inProgress)
    status = t(
      '处理尚未结束。指标取自上一份完整报告。',
      'Work in progress. Metrics show the last complete report.',
    )
  $('content').innerHTML = (status ? `<p class="limit">${status}</p>` : '') + renderers[k]()
  $('statusFilter')?.addEventListener('change', (event) => {
    filter = event.target.value
    $('taskRows').innerHTML = tasks()
  })
}
function notify(msg = '', failed = false) {
  $('notice').setAttribute('role', failed ? 'alert' : 'status')
  $('notice').textContent = msg
}
async function request(action = 'report') {
  if (busy) return
  busy = true
  controls()
  notify()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  try {
    const read = action === 'report',
      prior = report?.cycle
    const response = await fetch('/api/' + action, {
      cache: 'no-store',
      mode: 'same-origin',
      redirect: 'error',
      signal: controller.signal,
      ...(!read
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-ShareX-Local': '1' },
            body: '{}',
          }
        : {}),
    })
    if (!response.ok) throw Error()
    const data = await response.json()
    if (
      !data ||
      !['historical', 'simulation'].includes(data.mode) ||
      !Array.isArray(data.tasks) ||
      typeof data.operations?.paused !== 'boolean' ||
      (data.project && data.project !== 'sharex')
    )
      throw Error()
    report = data
    render()
    if (action === 'tick' && !report.operations.inputError)
      notify(
        prior === report.cycle
          ? t('本次没有新增完整轮次。可查看任务状态。', 'No newly completed cycle. Check task status.')
          : t('已更新本地轮次。', 'Local cycle updated.'),
      )
    if (action === 'resume' && report.operations.paused === false && !report.operations.inputError)
      notify(t('本地调度已恢复。', 'Local scheduling resumed.'))
  } catch {
    report = null
    render()
    notify(t('无法确认本地运行状态，请刷新后核对。', 'Local status unavailable. Refresh to verify.'), true)
  } finally {
    clearTimeout(timer)
    busy = false
    controls()
  }
}
$('lang').onclick = () => {
  en = !en
  notify()
  render()
}
$('refresh').onclick = () => request()
$('recover').onclick = () =>
  request(
    report?.operations?.previewPrior ? 'restore' : report?.operations?.canRollback ? 'rollback' : 'retry',
  )
$('tick').onclick = () => request('tick')
$('pause').onclick = () => request(report?.operations?.paused ? 'resume' : 'pause')
window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return
  notify()
  render()
  window.scrollTo(0, 0)
})
render()
request()
