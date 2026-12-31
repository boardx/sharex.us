// A single-purpose, Access-protected GET. No service identities, actions or account details.
import { createRemoteJWKSet, jwtVerify } from '../admin/runtime/node_modules/jose/dist/webapi/index.js'
import { authorize } from '../admin/foundation/sdk.mjs'

const issuer = 'https://boardx.cloudflareaccess.com'
const keys = createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'), { timeoutDuration: 3500 })
const route = 'https://sharex.us/admin/agent'
const query = 'SELECT summary FROM sx_runs WHERE status=1 ORDER BY slot DESC LIMIT 10'
const policy =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'"
const headers = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': policy,
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const deny = () => new Response('Access denied', { status: 403, headers })
const configured = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)

async function verify(request, env) {
  if (
    request.method !== 'GET' ||
    request.url !== route ||
    [
      'Authorization',
      'X-Project-Id',
      'X-ShareX-Workspace',
      'CF-Access-Client-Id',
      'CF-Access-Client-Secret',
    ].some((h) => request.headers.has(h)) ||
    !configured(env.SHAREX_AUD) ||
    !configured(env.OWNER_SHA256)
  )
    return
  const assertion = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!assertion || assertion.length > 16384 || assertion.includes(',')) return
  const { payload: p } = await jwtVerify(assertion, keys, {
    algorithms: ['RS256'],
    issuer,
    audience: env.SHAREX_AUD,
    maxTokenAge: 1800,
    requiredClaims: ['sub', 'iat', 'exp', 'email', 'type'],
  })
  if (
    p.type !== 'app' ||
    !Array.isArray(p.aud) ||
    p.aud.length !== 1 ||
    typeof p.sub !== 'string' ||
    !p.sub.trim() ||
    p.service_token_id ||
    p.common_name ||
    typeof p.email !== 'string' ||
    !p.email ||
    p.email !== p.email.trim() ||
    !Number.isSafeInteger(p.iat) ||
    !Number.isSafeInteger(p.exp) ||
    p.exp <= p.iat ||
    p.exp - p.iat > 1800
  )
    return
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(p.email.toLowerCase()))
  if (
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !== env.OWNER_SHA256
  )
    return
  const actor = { project: 'sharex', verified: true, kind: 'human', role: 'owner', id: p.sub }
  for (const area of ['overview', 'gtm', 'customers', 'agents', 'finance', 'support', 'resources'])
    authorize(actor, 'sharex', area, 'read')
  return p.exp * 1000
}

export async function owner(request, env) {
  let end
  try {
    end = await verify(request, env)
  } catch {
    return deny()
  }
  if (!end || end <= Date.now()) return deny()
  try {
    const result = await env.OPS.prepare(query).all()
    if (result.success === false || !Array.isArray(result.results)) throw Error()
    const rows = result.results.slice(0, 10).map((row) => readSummary(row.summary))
    const nonce = crypto.randomUUID().replaceAll('-', '')
    const now = Date.now()
    if (now >= end) return deny()
    return new Response(page(rows, nonce, now, end), {
      headers: {
        ...headers,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy':
          policy + "; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce + "'",
      },
    })
  } catch {
    return new Response('暂时无法读取汇总 · Report unavailable', { status: 503, headers })
  }
}

const safe = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const t = (zh, en) => `<span lang="zh-CN">${safe(zh)}</span><span lang="en">${safe(en)}</span>`
const unknown = t('待核', 'Unknown')
const count = (n) => (Number.isSafeInteger(n) && n >= 0 && n <= 1e12 ? n : null)
const num = (n) => (count(n) === null ? '—' : String(n))
const model = '@cf/ibm-granite/granite-4.0-h-micro'
const proofTime = (iso) =>
  typeof iso === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(iso) &&
  Number.isFinite(Date.parse(iso)) &&
  new Date(iso).toISOString().slice(0, 19) === iso.slice(0, 19) &&
  Date.parse(iso) <= Date.now()
const date = (iso) => (proofTime(iso) ? safe(iso.slice(0, 19).replace('T', ' ') + ' UTC') : unknown)
const kinds = {
  acquisition: ['获客', 'Acquisition'],
  activation: ['试用激活', 'Trial activation'],
  checkout: ['订阅转化', 'Checkout'],
  delivery: ['交付', 'Delivery'],
  retention: ['留存', 'Retention'],
  reconcile: ['核对证据', 'Reconciliation'],
  hold: ['暂缓', 'On hold'],
  ok: ['完成', 'Complete'],
  used: ['已调用', 'Invoked'],
  cached: ['复用缓存', 'Cached'],
  off: ['关闭', 'Off'],
  declined: ['已拒绝', 'Declined'],
  unavailable: ['不可用', 'Unavailable'],
  baseline: ['建立基线', 'Baseline'],
  reprioritize: ['调整优先级', 'Reprioritize'],
  pause: ['暂停', 'Pause'],
  observe: ['观察', 'Observe'],
  insufficient: ['样本不足', 'Insufficient sample'],
  recheck: ['复查', 'Recheck'],
  rotate: ['轮换', 'Rotate'],
  'reset-baseline': ['重建基线', 'Reset baseline'],
  requests: ['官网请求', 'Site requests'],
  clicks: ['注册链接请求', 'Signup link requests'],
  signups: ['注册工作区', 'Registrations'],
  siteSignups: ['官网归因注册', 'Attributed registrations'],
  trials: ['试用工作区', 'Trials'],
  drafts: ['有内容的试用工作区', 'Trials with content'],
  paid: ['首付记录', 'First payment records'],
  paidAndActive: ['首付且有效', 'Paid and active'],
  tickets: ['未结工单', 'Open tickets'],
  renewals: ['续费', 'Renewals'],
  delivered: ['交付', 'Delivered'],
  verifiedCashCents: ['已核实收', 'Verified cash'],
}
const label = (x) => (typeof x === 'string' && Object.hasOwn(kinds, x) ? t(...kinds[x]) : unknown)
const arm = (x) => (['A', 'B', 'C'].includes(x) ? x : '—')
const items = [
  'requests',
  'clicks',
  'signups',
  'siteSignups',
  'trials',
  'drafts',
  'paid',
  'paidAndActive',
  'tickets',
]
function readSummary(raw) {
  if (typeof raw !== 'string' || raw.length > 16384) throw Error()
  const r = JSON.parse(raw)
  if (
    r?.v !== 1 ||
    (r.scope !== undefined && r.scope !== 'sharex-only') ||
    !proofTime(r.at) ||
    !['ok', 'hold'].includes(r.status)
  )
    throw Error()
  return {
    at: r.at,
    sourceAt: proofTime(r.sourceAt) ? r.sourceAt : null,
    held: r.held !== false || r.status === 'hold',
    counts: Object.fromEntries(items.map((k) => [k, count(r.counts?.[k])])),
    focus: label(r.focus),
    action: approved(r.action),
    hypothesis: approved(r.hypothesis),
    metric: label(r.metric),
    decision: label(r.decision),
    ai: label(r.ai?.status),
    model: r.ai?.model === model ? model : unknown,
    choice: arm(r.ai?.choice),
    arm: arm(r.arm),
    passed: count(r.quality?.passed),
    checked: count(r.quality?.checked),
    heartbeat: count(r.heartbeatAgeSec),
  }
}

// Only the exact internal playbook phrases can cross the view boundary.
const messages = {
  '汇总不完整或首付记录不一致，暂缓增长实验。':
    'Hold growth tests while aggregates or payment records remain inconsistent.',
  '主站调度心跳未核，暂停生成。': 'Drafting paused until the site scheduler heartbeat is verified.',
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
}
const approved = (x) => (typeof x === 'string' && Object.hasOwn(messages, x) ? t(x, messages[x]) : unknown)

const panel = (title, body) => `<section><h2>${title}</h2>${body}</section>`
const row = (title, detail) => `<div class="line"><dt>${title}</dt><dd>${detail}</dd></div>`
function bars(c, keys) {
  const max = Math.max(1, ...keys.map((k) => c[k] ?? 0))
  return keys
    .map(
      (k) =>
        `<div class="bar"><div>${label(k)}</div><svg aria-hidden="true" width="100%" height="10"><rect rx="5" width="100%" height="10" fill="#e7eeee"/><rect rx="5" width="${(100 * (c[k] ?? 0)) / max}%" height="10" fill="#178069"/></svg><b>${num(c[k])}</b></div>`,
    )
    .join('')
}
function report(rows, now) {
  if (!rows.length)
    return panel(
      t('等待首轮汇总', 'Awaiting the first cycle'),
      t('暂无已保存的运行记录。', 'No completed runs recorded.'),
    )
  const r = rows[0],
    c = r.counts
  const fresh = r.sourceAt && now - Date.parse(r.sourceAt) < 300000
  const status = (item) => (item.held ? label('hold') : label('ok'))
  const quality =
    r.checked > 0 && r.passed !== null && r.passed <= r.checked ? r.passed + ' / ' + r.checked : unknown
  const history = rows
    .map(
      (item) =>
        `<li><time>${date(item.at)}</time><span>${item.focus}</span><b>${item.arm}</b><span>${status(item)}</span><small>${item.ai}</small></li>`,
    )
    .join('')
  return `<div class="hero">
 <div><small>${t('最新策略', 'Latest strategy')}</small><h2>${r.focus}</h2><p>${r.action}</p></div>
 <div class="source">
 <strong>${fresh ? t('读取时来源在五分钟内', 'Source under five minutes old at load') : t('历史或时间待核', 'Historical or unverified time')}</strong>
 <p>${t('来源', 'Source')} · ${date(r.sourceAt)}</p><p>${t('运行', 'Run')} · ${date(r.at)}</p></div></div>
 <div class="tiles">${['signups', 'drafts', 'paid', 'tickets'].map((k) => `<div>${label(k)}<strong>${num(c[k])}</strong></div>`).join('')}</div>
 <div class="split">
 ${panel(
   t('获客与激活', 'Acquisition and activation'),
   `<small>${t('请求次数 · 可能重复', 'Requests may repeat')}</small>` +
     bars(c, ['requests', 'clicks']) +
     `<small>${t('工作区 · 各阶段单独计数', 'Workspaces · separate counts')}</small>` +
     bars(c, ['signups', 'siteSignups', 'trials', 'drafts', 'paid', 'paidAndActive']) +
     `<p class="muted">${t('条形按组内最大值缩放。— 表示证据缺失。', 'Bars scale to each group. A dash means unavailable.')}</p>`,
 )}
 ${panel(
   t('任务进展', 'Task progress'),
   `<dl>${row(t('处理状态', 'Run state'), status(r))}${row(t('实验假设', 'Hypothesis'), r.hypothesis)}${row(t('验证指标', 'Metric'), r.metric)}${row(t('复盘结果', 'Decision'), r.decision)}${row(t('内部候选', 'Internal variant'), r.arm)}${row(t('检查通过 / 总数', 'Checks passed / total'), quality)}${row(t('运行时心跳年龄', 'Heartbeat age at run'), r.heartbeat === null ? unknown : r.heartbeat + ' s')}</dl>`,
 )}
 ${panel(t('模型使用', 'Model usage'), `<dl>${row(t('状态', 'State'), r.ai)}${row(t('模型', 'Model'), r.model)}${row(t('建议候选', 'Model suggestion'), r.choice)}</dl><p class="muted">${t('试用页可选 A 计划、B 私稿或 C 目标三组固定标题与简介。过期或核验失败用 A。模型建议不证明已展示或提升了转化。', 'The planner can feature a calendar (A), private drafts (B) or launch goals (C). Stale or invalid decisions use A. A suggestion does not establish exposure or lift.')}</p>`)}
 ${panel(t('收款与权限边界', 'Revenue and access'), `<p>${t('首付及有效权益为工作区记录。平台实收、退款、续费与自主交付尚需分别核实。商户成交额不计入订阅收入。', 'Payment and entitlement flags describe workspaces. Cash, refunds, renewals and delivery require separate evidence. Merchant sales are excluded.')}</p><p class="warn">${t('仅负责人可读。此页不能审批、发布、支付、发信或修改权限。', 'Owner read-only. Approvals, publishing, payments, email and permission changes are disabled.')}</p>`)}
 </div>
 ${panel(
   t('最近运行 · 最多十轮', 'Recent runs · up to ten'),
   `<ol><li class="labels"><span>${t('运行时间', 'Run time')}</span><span>${t('优先事项', 'Priority')}</span><span>${t('候选', 'Variant')}</span><span>${t('进展', 'Progress')}</span><span>${t('模型', 'Model')}</span></li>${history}</ol>`,
 )}
 `
}
const css = `
:root{font:15px/1.6 system-ui,-apple-system,"PingFang SC",sans-serif;color:#142f36;background:#f3f7f7;font-variant-numeric:tabular-nums}
[hidden]{display:none!important}:root[lang=en] span[lang=zh-CN],:root[lang=zh-CN] span[lang=en]{display:none}
*{box-sizing:border-box}body,h1,h2,p,dl,dd,ol{margin:0}body{overflow-wrap:anywhere}header{background:#113339;color:white}
nav,main{max-width:1170px;margin:auto;padding:18px 4%}nav,.title,.hero,.bar,.line,li{display:flex;align-items:center;gap:14px}
nav>strong{margin-right:auto;font-size:21px;letter-spacing:-.8px}a,button{font:inherit;font-size:14px;font-weight:550;color:inherit;text-decoration:none}
a:hover{text-decoration:underline}button{cursor:pointer;padding:5px 13px;border:1px solid #65948c;background:transparent;border-radius:8px}
main{padding-top:28px;display:grid;grid-template-columns:minmax(0,1fr);gap:17px}h1{font-size:clamp(23px,3vw,32px);letter-spacing:-.6px}
.title,.hero{justify-content:space-between}.title small{background:#e6edea;padding:4px 9px;border-radius:6px}
small,.muted{color:#536a73;font-size:13px}small{display:block}p+p,.muted{margin-top:12px}
.hero,.tiles>div,section{padding:20px 23px;border-radius:15px;border:1px solid #dce6e6;background:white}
.hero{background:#dff2eb;border-color:#cee6da;color:#144e40}.hero h2{font-size:27px;margin:4px 0}
.source{font-size:13px;min-width:235px}.source p{margin:2px 0}.tiles,.split,.bar,.line,li{display:grid;gap:15px}
.tiles{grid-template-columns:repeat(4,minmax(0,1fr));color:#526d72;font-size:14px}.tiles strong{display:block;color:#143432;font-size:29px}
.split{grid-template-columns:repeat(2,minmax(0,1fr))}section h2{font-size:18px;margin-bottom:15px}
.bar{grid-template-columns:40% 1fr auto;font-size:14px;margin:11px 0}.bar+small{padding-top:9px;border-top:1px solid #e6ebeb}
.line,li{border-top:1px solid #ebeeee;padding:9px 0;grid-template-columns:38% 1fr;font-size:14px}.line:first-child{border:0;padding-top:0}
dt,.labels{color:#566d77}.warn{background:#fff4dd;color:#82551e;border-radius:7px;padding:10px}
ol{padding:0}li{grid-template-columns:2fr 1.4fr .8fr 1fr .9fr}.labels{font-size:12px;border:none}footer{font-size:13px;color:#506c74}
@media(max-width:800px){.split{grid-template-columns:minmax(0,1fr)}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.hero{display:grid}.title,nav{flex-wrap:wrap;gap:9px}.hero,.tiles>div,section{padding:16px}.tiles,.split,main{gap:11px}}
@media(max-width:620px){nav a{font-size:13px}.title small{font-size:12px}.labels{display:none}li{grid-template-columns:1.5fr .4fr .9fr .9fr;gap:4px}time{grid-column:1/-1;color:#536a73;font-size:12px}main{padding-top:18px}.tiles strong{font-size:24px}.source{min-width:0}}
`
function page(rows, nonce, now, end) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShareX · GTM Agent</title>
 <style nonce="${nonce}">${css}</style></head>
 <body><header><nav><strong>ShareX</strong><a href="/admin">${t('运营后台', 'Admin')}</a><a href="/plan/">${t('规划器', 'Planner')}</a><button id="lang" type="button">EN</button></nav></header>
 <main hidden><div class="title"><h1>${t('GTM Agent 经营报告', 'GTM Agent report')}</h1><small>${t('负责人 · 只读', 'Owner · Read only')}</small></div>
 ${report(rows, now)}
 <footer>${t('本次读取', 'Read at')} · ${date(new Date(now).toISOString())} · <a href="/admin/agent">${t('刷新汇总', 'Refresh summary')}</a></footer></main>
 <noscript>请启用 JavaScript 以查看报告。 Enable JavaScript to view the report.</noscript>
 <script nonce="${nonce}">(()=>{
  const end=${end}, lifetime=${end - now}, started=performance.now()
  function lock(){document.body.replaceChildren('会话已结束，请重新加载。 Session ended. Reload to continue.')}
  function verify(){if(Date.now()>=end||performance.now()-started>=lifetime){lock();return false}return true}
  if(!verify())return
  const lang=document.getElementById('lang')
  lang.onclick=()=>{if(!verify())return;const en=document.documentElement.lang!=='en';document.documentElement.lang=en?'en':'zh-CN';lang.textContent=en?'中文':'EN'}
  setTimeout(lock,Math.max(0,Math.min(end-Date.now(),lifetime)))
  addEventListener('pagehide',lock)
  addEventListener('pageshow',verify)
  addEventListener('focus',verify)
  document.addEventListener('visibilitychange',verify)
  document.querySelector('main').hidden=false
 })()</script></body></html>`
}
