'use strict'
const $ = (id) => document.getElementById(id)
const copy = {
  quoteTitle: ['Compare plans & choose a next step', '比较套餐与下一步'],
  quoteScope: [
    'Local estimate only. This preview does not open a trial, start a subscription or charge you.',
    '仅在本页估算。不会开通试用、创建订阅或扣款。',
  ],
  volume: ['Daily ShareX AI drafting requests', '每天使用 ShareX AI 起草的次数'],
  apiNeed: ['Connect my agent via MCP or API', '通过 MCP 或 API 连接我的 Agent'],
  agentHelp: ['MCP and API setup guide', 'MCP 与 API 接入指南'],
  platformScope: ['Multi-client integrations', '多客户集成需求'],
  platformQuote: ['Request a quote', '企业询价'],
  monthly: ['USD / month', '美元／月'],
  requests: ['daily AI requests', '次 AI 请求／日'],
  trialRules: [
    'The 7-day trial, Solo and Team include MCP and API access. Submitting your own drafts uses no ShareX AI requests. Each workspace shares a daily allowance, reset at midnight UTC. The trial allows up to 5 requests a day, subject to shared capacity. No card or automatic charge.',
    '7 天试用、Solo 和 Team 均含 MCP 和 API。提交已有文稿不占用 ShareX AI 起草次数。每日额度由工作区共用，按 UTC 零点重置。试用每天最多起草 5 次，受共享容量限制。无需绑卡，到期不扣费。',
  ],
  fitsTrial: [
    'Your workload fits the trial. After the trial, the lowest matching plan is',
    '用量在试用范围内。试用后可选的最低档为',
  ],
  fitsPaid: ['Lowest matching plan', '满足需求的最低档'],
  exceeds: [
    'This exceeds 40 ShareX AI requests a day. Submit ready-made drafts or ask about extra capacity.',
    '预计用量超过每天 40 次 ShareX AI 起草。可以直接提交已有文稿，或咨询额外用量。',
  ],
  whole: ['Enter a non-negative whole number.', '请输入非负整数。'],
  nextStep: ['Your next step', '你的下一步'],
  nextAdvice: [
    'Export the plan, check the claims in one draft and decide how to verify this outcome before sharing it.',
    '导出计划，核对一份草稿的事实，在分享前确定如何核实下列目标。',
  ],
  faq: ['Common questions', '常见问题'],
  howPaid: ['When does billing begin?', '何时开始计费？'],
  terms: [
    'Billing starts when you confirm and pay in Stripe. Unused trial days do not carry over. Monthly plans renew until canceled through the billing portal.',
    '在 Stripe 确认并付款后开始计费，未使用的试用天数不顺延。月付套餐自动续费，可在账单门户取消。',
  ],
  permission: ['Will paying publish my drafts?', '付款后会自动发布吗？'],
  delivery: [
    'No. Paid features unlock after payment verification. Your draft still needs review. Direct publishing requires separate platform permission and approval. API keys do not grant either.',
    '不会。付款核验后开通相应权益。草稿仍需审核。直发需要另行取得平台授权和发布批准，API 密钥不能代替这些授权。',
  ],
  marketing: ['Does subscribing opt me into marketing?', '购买套餐会订阅营销邮件吗？'],
  unsubscribe: [
    'No. Marketing requires separate confirmation. Marketing is off in this preview. Unsubscribe requests do not cancel a paid membership.',
    '不会。营销邮件需要单独确认，本预览未开启营销发送。退订营销邮件不会取消付费会员。',
  ],

  product: ['Launch planner', '发布规划'],
  scope: ['Private preview · Local rules', '私密预览 · 本地规则'],
  title: ['Plan your next 30 days of growth.', '规划接下来 30 天的增长工作'],
  subtitle: [
    'Start with one public product description. Get an audience to test, channel drafts and a way to measure progress.',
    '从一段公开的产品介绍开始，选择要验证的受众，准备渠道草稿并制定衡量方法。',
  ],
  briefTitle: ['Product brief', '产品简介'],
  sample: ['Try an example', '试用示例'],
  discardSample: ['Discard example', '放弃示例'],
  discardEdits: [
    'Discard your edits? Export first to keep a local copy.',
    '确定放弃修改？如需保留，请先导出本地文件。',
  ],
  draftBody: ['Edit draft', '编辑草稿正文'],
  exportNote: [
    'Edit the drafts before exporting. Only the downloaded JSON keeps your edits. No draft is saved to a workspace and no payment is made.',
    '导出前可编辑草稿。只有下载到本机的 JSON 文件保留修改。不会将草稿保存到工作区，也不会产生付款。',
  ],
  exportStarted: [
    'Download requested. Check the JSON file on your device. No workspace save, publication or payment took place.',
    '已请求下载，请核对本机 JSON 文件。未保存到工作区、发布或付款。',
  ],
  missingBody: ['Add text to each draft before exporting.', '请先填写每份草稿的正文再导出。'],
  url: ['Public homepage · HTTPS', '公开官网首页 · HTTPS'],
  brief: ['What does your product help people do?', '你的产品帮助用户做什么？'],
  goal: ['One outcome to pursue', '选择一个业务目标'],
  channels: ['Draft formats you can use', '选择获准使用的草稿格式'],
  privacy: [
    'Use public facts only. Omit personal details, secrets and customer data. The planner works from your text without visiting the website or posting anything.',
    '只填写公开信息，勿输入个人资料、密钥或客户数据。仅根据描述生成，不会访问网站或发布内容。',
  ],
  go: ['Build my launch plan', '生成发布计划'],
  clear: ['Clear this session', '清除此页内容'],
  website: ['Website', '官网'],
  wechat: ['WeChat Official Account', '微信公众号'],
  xiaohongshu: ['Xiaohongshu', '小红书'],
  inside: ['What your plan includes', '你会得到什么'],
  strategy: ['Strategy', '策略'],
  drafts: ['Drafts', '草稿'],
  calendar: ['30 days', '30 天计划'],
  measure: ['Measurement', '衡量方法'],
  strategyDesc: [
    'A target audience, a problem to test and the proof to gather.',
    '推荐受众、需要验证的问题和需要收集的证据。',
  ],
  draftsDesc: ['A private starting point for each selected format.', '为每种所选格式准备一份私密初稿。'],
  calendarDesc: [
    'A daily sequence from preparing evidence to reviewing results.',
    '从准备证据到复盘结果，每天一项具体任务。',
  ],
  measureDesc: [
    'Two headline variants and clear rules for comparing outcomes.',
    '两种标题和判断实验结果的具体条件。',
  ],
  private: ['Private plan · Draft', '私密计划 · 草稿'],
  download: ['Export JSON', '导出 JSON'],
  audience: ['Audience hypothesis', '受众假设'],
  problem: ['Problem to validate', '待验证的问题'],
  evidence: ['Evidence to prepare', '需要准备的证据'],
  cta: ['Suggested next step', '建议行动'],
  primary: ['Primary measure', '核心指标'],
  followup: ['Follow-through', '后续结果'],
  experiment: ['Headline test', '标题对照实验'],
  decision: ['Decision rule', '决策规则'],
  source: ['What to count', '数据口径'],
  unknown: ['Not measured', '未计量'],
  exampleBrief: [
    'Our AI studio turns screen recordings into bilingual launch videos for software founders.',
    '我们的 AI 工作室将产品录屏制作成双语发布短片，服务软件创业者。',
  ],
  exampleGoal: ['Book 10 demos with software founders', '获得软件创业者的 10 次演示预约'],
  caution: ['Replace your brief with an example?', '替换当前简介为示例？'],
  invalid: [
    'Use an HTTPS homepage without a path, a public description of 8–600 characters, a goal and at least one format. Remove links and private details from text.',
    '请使用不带路径的 HTTPS 首页，填写 8 至 600 字的公开介绍和目标，至少选择一种格式。请删除文本中的链接和私密信息。',
  ],
  unavailable: [
    'The plan could not be created. Your brief is still here. Try again when the local service is ready.',
    '生成失败，输入仍保留在此页。请等本地服务可用后重试。',
  ],
  pending: ['Preparing your plan…', '正在生成计划…'],
}
let lang = 'en',
  revision = 0,
  sampleSelected = false,
  edited = false,
  result,
  controller
const t = (key) => copy[key][lang === 'zh' ? 1 : 0]
const formats = () => [...document.querySelectorAll('.choices input:checked')].map((n) => n.value)
const tiers = [
  { name: 'Solo', daily: 20, price: 39 },
  { name: 'Team', daily: 40, price: 199 },
]
function quoteLink(parent, label, path) {
  const link = add(parent, 'a', label)
  link.href = 'https://sharex.us' + path
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
}
function showEstimate() {
  const volume = $('volume').valueAsNumber
  const api = $('apiNeed').checked
  const valid = Number.isSafeInteger(volume) && volume >= 0
  const chosen = valid && tiers.find((p) => volume <= p.daily)
  const quote = (p) => '$' + p.price + ' ' + t('monthly')
  $('tiers').replaceChildren()
  for (const p of tiers) {
    const row = add($('tiers'), 'div')
    if (chosen === p) row.className = 'matched'
    add(row, 'dt', p.name)
    add(row, 'dd', p.daily + ' ' + t('requests'))
    add(row, 'dd', quote(p))
  }
  const platform = add($('tiers'), 'div', '')
  add(platform, 'dt', 'Platform')
  add(platform, 'dd', t('platformScope'))
  quoteLink(
    add(platform, 'dd', ''),
    t('platformQuote'),
    lang === 'zh' ? '/?support=1&platform=1&lang=zh' : '/en?support=1&platform=1',
  )
  $('quoteAnswer').textContent = !valid
    ? t('whole')
    : !chosen
      ? t('exceeds')
      : t(volume <= 5 ? 'fitsTrial' : 'fitsPaid') + ' · ' + chosen.name + ' · ' + quote(chosen)
  if (api) {
    $('quoteAnswer').append(' · ')
    quoteLink($('quoteAnswer'), t('agentHelp'), lang === 'zh' ? '/agents' : '/agent-api')
  }
}
$('volume').oninput = showEstimate
$('apiNeed').onchange = showEstimate
function confirmReset() {
  return !edited || confirm(t('discardEdits'))
}
function invalidate() {
  edited = false
  $('exportNote').textContent = t('exportNote')
  $('volume').value = '5'
  $('apiNeed').checked = false
  $('quote').open = false
  for (const item of $('quote').querySelectorAll('details')) item.open = false
  for (const id of ['tiers', 'quoteAnswer', 'nextAdvice']) $(id).replaceChildren()
  revision++
  controller?.abort()
  result = undefined
  $('ready').hidden = true
  $('empty').hidden = false
  $('error').hidden = true
  $('content').replaceChildren()
  for (const id of ['site', 'objective', 'notice']) $(id).textContent = ''
  $('generate').disabled = false
  $('generate').firstElementChild.textContent = t('go')
}
function isExample() {
  return (
    $('url').value === 'https://example.com' &&
    $('brief').value === t('exampleBrief') &&
    $('goal').value === t('exampleGoal')
  )
}
function language(code) {
  if (!confirmReset()) return
  const wasExample = sampleSelected && isExample()
  lang = code
  invalidate()
  document.documentElement.lang = lang
  document.title = 'ShareX · ' + t('product')
  for (const n of document.querySelectorAll('[data-i]')) n.textContent = t(n.dataset.i)
  for (const code of ['en', 'zh']) $(code).setAttribute('aria-pressed', String(code === lang))
  if (sampleSelected) $('sample').textContent = t('discardSample')
  $('brief').placeholder = t('exampleBrief')
  $('goal').placeholder = t('exampleGoal')
  if (wasExample) {
    $('brief').value = t('exampleBrief')
    $('goal').value = t('exampleGoal')
  }
}
function add(node, kind, text) {
  const child = document.createElement(kind)
  if (text != null) child.textContent = text
  node.append(child)
  return child
}
function section(node, title, body, meta) {
  const item = add(node, 'article')
  if (meta) add(item, 'small', meta)
  add(item, 'h3', title)
  add(item, 'p', body)
  return item
}
function render(view) {
  if (!result) return
  const box = $('content')
  box.replaceChildren()
  for (const node of document.querySelectorAll('[data-view]'))
    node.setAttribute('aria-pressed', String(node.dataset.view === view))
  if (view === 'strategy') {
    for (const key of ['audience', 'problem', 'evidence', 'cta']) section(box, t(key), result.strategy[key])
  } else if (view === 'drafts') {
    for (const post of result.drafts) {
      const item = add(box, 'article')
      add(item, 'small', post.name)
      add(item, 'h3', post.title)
      const label = add(item, 'label', t('draftBody') + ' · ' + post.name)
      const editor = add(item, 'textarea')
      editor.id = 'draft-' + post.channel
      label.htmlFor = editor.id
      editor.autocomplete = 'off'
      editor.spellcheck = false
      editor.rows = 5
      editor.value = post.body
      editor.oninput = () => {
        post.body = editor.value
        edited = true
        $('exportNote').textContent = t('exportNote')
      }
      add(item, 'p', post.review).className = 'note'
    }
  } else if (view === 'calendar') {
    for (let start = 0; start < 30; start += 7) {
      const group = add(box, 'details')
      group.open = !start
      const label = start + 1 + '–' + Math.min(start + 7, 30)
      add(group, 'summary', lang === 'en' ? 'Days ' + label : '第 ' + label + ' 天')
      for (const slot of result.schedule.slice(start, start + 7)) {
        const format = result.drafts.find((d) => d.channel === slot.channel)
        section(
          group,
          (lang === 'en' ? 'Day ' + slot.day : '第 ' + slot.day + ' 天') + ' · ' + format.name,
          slot.task,
        )
      }
    }
  } else if (view === 'measure') {
    const m = result.measurement,
      e = result.experiment
    section(box, t('primary'), m.metric + ' · ' + t('unknown'))
    if (m.checkpoint) section(box, t('goal') + ' · ' + m.target, m.checkpoint)
    section(box, t('followup'), m.quality + ' · ' + t('unknown'))
    section(box, t('source'), m.source)
    section(box, t('experiment'), 'A · ' + e.a + '\nB · ' + e.b + '\n\n' + e.test)
    section(box, t('decision'), e.decision)
  }
}
function clearAll() {
  sampleSelected = false
  $('sample').hidden = false
  $('sample').textContent = t('sample')
  $('briefForm').reset()
  invalidate()
}
$('clear').onclick = () => {
  if (!confirmReset()) return
  clearAll()
  $('url').focus()
}
$('sample').onclick = () => {
  if ($('sample').hidden) return
  if (sampleSelected) {
    if ((edited || !isExample()) && !confirm(t('discardEdits'))) return
    clearAll()
    $('url').focus()
    return
  }
  if (['url', 'brief', 'goal'].some((k) => $(k).value.trim()) && !confirm(t('caution'))) return
  clearAll()
  sampleSelected = true
  $('sample').textContent = t('discardSample')
  $('url').value = 'https://example.com'
  $('brief').value = t('exampleBrief')
  $('goal').value = t('exampleGoal')
}
$('briefForm').onbeforeinput = (e) => {
  if (!confirmReset()) e.preventDefault()
}
$('briefForm').onclick = (e) => {
  if (e.target.matches('input[type=checkbox]') && !confirmReset()) e.preventDefault()
}
$('briefForm').oninput = invalidate
$('briefForm').onsubmit = async (event) => {
  event.preventDefault()
  if (!confirmReset()) return
  invalidate()
  const epoch = revision
  const payload = {
    url: $('url').value.trim(),
    brief: $('brief').value.trim(),
    goal: $('goal').value.trim(),
    channels: formats(),
    lang,
  }
  const report = (key) => {
    $('error').hidden = false
    $('error').textContent = t(key)
  }
  if (
    !payload.channels.length ||
    !/^https:\/\/[a-z\d.-]+\/?$/i.test(payload.url) ||
    payload.brief.length < 8 ||
    payload.goal.length < 2 ||
    [payload.brief, payload.goal].some((v) =>
      /[<>@]|https?:|www\.|(?:\d[ ()+.-]*){9}|(?:sk|rk|pk)[_-](?:live|test)[_-]|sk-[\w-]{8,}|(?:secret|password|token|key|密码|密钥)\s*[:=：]|bearer\s+\S+|[a-z\d_-]{32,}/iu.test(
        v,
      ),
    )
  )
    return report('invalid')
  $('generate').disabled = true
  $('generate').firstElementChild.textContent = t('pending')
  controller = new AbortController()
  const active = controller
  const timeout = setTimeout(() => active.abort(), 8000)
  try {
    const response = await fetch('./plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: active.signal,
    })
    if (epoch !== revision) return
    if (!response.ok) return report(response.status === 400 ? 'invalid' : 'unavailable')
    const plan = await response.json()
    if (epoch !== revision) return
    if (
      plan.mode !== 'rules_only' ||
      plan.status !== 'draft' ||
      plan.lang !== lang ||
      plan.schedule?.length !== 30
    )
      throw Error()
    result = plan
    $('site').textContent = new URL(plan.site).hostname
    $('objective').textContent = plan.goal
    $('notice').textContent = plan.notice
    render('strategy')
    showEstimate()
    $('nextAdvice').textContent = t('nextAdvice') + ' ' + plan.measurement.metric
    $('empty').hidden = true
    $('ready').hidden = false
    $('stage').focus({ preventScroll: true })
    $('stage').scrollIntoView({ block: 'nearest' })
  } catch {
    if (epoch === revision) {
      invalidate()
      report('unavailable')
    }
  } finally {
    clearTimeout(timeout)
    if (epoch === revision) {
      $('generate').disabled = false
      $('generate').firstElementChild.textContent = t('go')
    }
  }
}
for (const n of document.querySelectorAll('[data-view]')) n.onclick = () => render(n.dataset.view)
$('download').onclick = () => {
  if (!result) return
  const missing = result.drafts.find((post) => !post.body.trim())
  if (missing) {
    render('drafts')
    $('exportNote').textContent = t('missingBody')
    $('draft-' + missing.channel).focus()
    return
  }
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = 'sharex-plan-' + lang + '.json'
  a.click()
  edited = false
  $('sample').hidden = true
  $('exportNote').textContent = t('exportStarted')
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
for (const code of ['en', 'zh'])
  $(code).onclick = () => {
    if (code !== lang) language(code)
  }
window.addEventListener('pagehide', clearAll)
language('en')
