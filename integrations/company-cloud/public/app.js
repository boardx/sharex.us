import { pickCopy } from './copy.mjs'
const $ = (id) => document.getElementById(id)
const copy = {
  noSite: ['No website yet', '还没有官网'],
  skipNote: [
    'No link for now. Add one later.',
    '此稿不附网址，之后可以再补充。',
  ],
  untitled: ['Pre-launch project', '筹备中的项目'],
  campaignPath: ['Plan a launch', '规划发布'],
  postPath: ['Write a LinkedIn post', '写 LinkedIn 帖子'],
  postTitle: ['Post details', 'LinkedIn 草稿'],
  postHint: [
    'Write one post now. You can build a calendar from it later.',
    '先写一篇，再根据需要打开日历。',
  ],
  planHint: [
    'Choose your channels and get 30 days of tasks. No account needed.',
    '选择渠道，获得 30 天任务安排。无需注册。',
  ],
  postGo: ['Write my LinkedIn draft', '生成 LinkedIn 草稿'],
  postExample: ['Open a LinkedIn example', '打开 LinkedIn 示例'],
  postGoal: ['What should readers do next?', '希望读者下一步做什么？'],
  postBrief: ['What changed?', '用户现在能做什么？'],
  instant: ['Try a sample without signing up →', '免注册打开示例 →'],
  compareTrial: ['See what the trial adds ↓', '查看试用权益 ↓'],
  open: ['Open plan', '打开计划'],
  prices: ['Compare plans', '比较套餐'],
  tailor: ['Audience, evidence & tone', '受众、证据与语气'],
  customer: ['Who are you writing for?', '你的目标读者'],
  proof: ['One example you can show', '一份可展示的证据'],
  tone: ['Writing style', '内容语气'],
  plain: ['Direct', '简洁直接'],
  expert: ['Technical', '专业严谨'],
  friendly: ['Conversational', '轻松自然'],
  demo: ['Book 10 demos', '获得 10 次演示预约'],
  trial: ['Start 20 trials', '获得 20 个试用'],
  order: ['Get 5 orders', '获得 5 个订单'],
  preview: ['Explore a sample', '体验一个示例'],
  explore: ['Open this sample plan', '打开这份示例计划'],
  included: ['Editable drafts · Dated tasks · Results review', '可编辑草稿 · 日期排程 · 效果复盘'],
  edit: ['Edit brief', '修改简介'],
  cancel: ['Keep current plan', '保留当前计划'],
  handoffFile: ['Export brief', '导出简报'],
  nextTask: ['Open calendar →', '进入日历 →'],
  positioning: ['Core message', '核心定位'],
  objection: ['Ask a potential buyer', '问问潜在客户'],
  intro: [
    'Fill in your brief or open a sample. No account required.',
    '填写简介，或直接体验一份示例。无需注册。',
  ],
  reopen: [
    'Download a plan to continue later. Open it from the top bar.',
    '下载计划后，可通过顶部的“打开计划”继续工作。',
  ],
  badFile: [
    'Open a ShareX planner v2 JSON file under 250 KB. Check for unexpected links, missing fields or sensitive text. Your current work has been kept.',
    '请打开 250 KB 以内的 ShareX 规划器 v2 JSON 文件。请核对链接、缺失字段或敏感信息。当前计划已保留。',
  ],
  safety: [
    'Remove contact details, credentials, links or hidden characters from this field.',
    '请从此项删除联系方式、凭据、链接或隐藏字符。',
  ],
  wrongUrl: [
    'Enter a public domain such as example.com. Leave out paths and query strings.',
    '请填写公开域名，如 example.com，不带路径或参数。',
  ],
  wrongBrief: ['Describe the product in at least 8 characters.', '请至少用 8 个字符说明产品。'],
  wrongGoal: ['Add a specific outcome, for example 10 demos.', '请填写具体目标，例如 10 次演示。'],
  wrongChannel: ['Choose at least one draft format.', '请至少选择一种草稿格式。'],
  changePlan: [
    'Replace your current plan and its edits? Download a copy first if you need it.',
    '替换现有计划及其修改吗？如需保留，请先下载。',
  ],
  exportBlock: [
    'Check the highlighted draft before downloading. Remove sensitive text or unsafe links and complete the title and body.',
    '请核对定位到的草稿，移除敏感内容与不安全链接，并补齐标题和正文。',
  ],
  resumeOK: [
    'Your plan is open. Verify any imported text before using it. Review decisions are reset.',
    '已打开计划。使用前请核实导入内容，审核状态已重置。',
  ],
  savedHint: [
    'Download started. Keep the JSON file private to resume later.',
    '已请求下载。请妥善保存 JSON 文件以便下次继续。',
  ],
  textHint: [
    'Brief downloaded as text. Download the full plan separately to resume editing.',
    '已请求下载文本简报。如需继续编辑，请另外下载完整计划。',
  ],
  selectDraft: ['Select draft text', '选中草稿正文'],
  handoff: [
    'Copy the selection, then start your trial below. Paste it into a matching draft in your workspace, save it privately and reopen it to check your work. No social account is needed.',
    '复制选中的正文，从下方开始试用。在工作区选择对应渠道，将正文粘贴到草稿，私密保存后重新打开核对。保存草稿不需要绑定社交账号。',
  ],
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
  scope: ['30-day launch planner', '30 天发布规划器'],
  trialTitle: ['Ready for a workspace?', '准备好创建工作区了吗？'],
  trialDescription: [
    'Keep using the free planner here, or try AI drafting, private workspace saves and scheduling for 7 days. No card or automatic charge. Registration opens in a new tab. Download your plan first and copy over the draft you want to keep.',
    '可以继续免费使用此页。注册工作区后可试用 AI 起草、私密保存和排程 7 天，免卡，到期不扣费。注册将在新标签页打开，请先下载计划，再手动复制需要的草稿。',
  ],
  trialAction: ['Start a free trial', '免费注册试用'],
  briefTitle: ['Product brief', '产品简介'],
  sample: ['Use example', '填入示例'],
  discardSample: ['Discard example', '放弃示例'],
  discardEdits: [
    'Discard your edits? Export first to keep a local copy.',
    '确定放弃修改？如需保留，请先导出本地文件。',
  ],
  draftBody: ['Edit draft', '编辑草稿正文'],
  exportNote: [
    'Edit the drafts before exporting. Download a private copy to resume editing later. No draft is saved to a workspace and no payment is made.',
    '导出前可编辑草稿。请下载计划以便下次继续。不会将草稿保存到工作区，也不会产生付款。',
  ],
  exportStarted: [
    'Download requested. Check the JSON file on your device. No workspace save, publication or payment took place.',
    '已请求下载，请核对本机 JSON 文件。未保存到工作区、发布或付款。',
  ],
  missingBody: ['Add text to each draft before exporting.', '请先填写每份草稿的正文再导出。'],
  url: ['Product website', '产品官网'],
  brief: ['What does your product help people do?', '你的产品帮助用户做什么？'],
  goal: ['One outcome to pursue', '选择一个业务目标'],
  channels: ['Draft formats you can use', '选择获准使用的草稿格式'],
  privacy: [
    'Use public facts only. Omit personal details, secrets and customer data. Your brief and drafts stay in this browser. No website fetch, model call or publishing.',
    '只填写公开信息，勿输入个人资料、密钥或客户数据。简介与草稿仅在本机浏览器处理。不会访问网站、调用模型或发布内容。',
  ],
  go: ['Build my launch plan', '生成发布计划'],
  clear: ['Clear this session', '清除此页内容'],
  website: ['Website', '官网'],
  wechat: ['WeChat Official Account', '微信公众号'],
  xiaohongshu: ['Xiaohongshu', '小红书'],
  inside: ['What your plan includes', '你会得到什么'],
  strategy: ['Strategy', '策略'],
  drafts: ['Drafts', '草稿'],
  calendar: ['Calendar', '30 天计划'],
  measure: ['Results', '衡量方法'],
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
  download: ['Download plan', '下载计划'],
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
    'The plan could not be created. Your brief is still here. Review your inputs and try again.',
    '生成失败，输入仍保留在此页。请核对输入后重试。',
  ],
  pending: ['Preparing your plan…', '正在生成计划…'],
}
import { mountPractice } from './practice.mjs'
import { buildPlan, loadPlan, handoff, presets, validateForm } from './workbook.mjs'
import { mountEditor, draftBlocker, handoffBlocker } from './editor.mjs'
import { mountRhythm, timeline, progress } from './rhythm.mjs'
import { mountMeasure, mountValue, tiers } from './value.mjs'
let lang = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en'
let estimate = {},
  result,
  edited = false,
  quickPost = location.hash === '#linkedin',
  view = 'strategy',
  sampleSelected = false,
  importGeneration = 0
const keys = ['url', 'brief', 'goal', 'audience', 'proof', 'tone']
const txt = (en, zh) => (lang === 'zh' ? zh : en)
const add = (parent, tag, text) => {
  const el = document.createElement(tag)
  el.textContent = text
  parent.append(el)
  return el
}
const t = (key) =>
  key === 'title' || key === 'subtitle'
    ? pickCopy(document.documentElement.dataset.copy, lang)[key]
    : copy[key][lang === 'zh' ? 1 : 0]
const formats = () => [...document.querySelectorAll('.choices input:checked')].map((n) => n.value)
function quoteLink(parent, label, path) {
  const link = add(parent, 'a', label)
  link.href = path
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
const raw = () => ({
  ...Object.fromEntries(keys.map((k) => [k, $(k).value])),
  noSite: $('noSite').checked,
  channels: quickPost ? ['linkedin'] : formats(),
  lang,
})
const sample = () => {
  const demo = presets(lang).find((x) => x.id === $('type').value) ?? presets(lang)[0]
  return $('noSite').checked ? { ...demo, noSite: true, url: '' } : { ...demo }
}
function errors() {
  $('error').hidden = true
  $('fileError').hidden = true
  for (const el of document.querySelectorAll('#briefForm [aria-invalid]')) {
    el.removeAttribute('aria-invalid')
    el.removeAttribute('aria-errormessage')
  }
}
function report(field, sensitive) {
  const node = field === 'channels' ? document.querySelector('.choices input') : $(field)
  if (['audience', 'proof', 'tone'].includes(field)) $('brand').open = true
  $('error').textContent = t(
    sensitive
      ? 'safety'
      : ({ brief: 'wrongBrief', url: 'wrongUrl', goal: 'wrongGoal', channels: 'wrongChannel' }[field] ??
          'invalid'),
  )
  $('error').hidden = false
  node.setAttribute('aria-invalid', 'true')
  node.setAttribute('aria-errormessage', 'error')
  node.focus()
}
function fill(data) {
  $('noSite').checked = data.noSite === true
  for (const k of keys) $(k).value = data[k] ?? (k === 'tone' ? 'plain' : '')
  for (const option of document.querySelectorAll('.choices input'))
    option.checked = (data.channels ?? ['website']).includes(option.value)
  $('brand').open = Boolean(data.audience || data.proof || (data.tone && data.tone !== 'plain'))
  errors()
  preview()
}
function showPath() {
  document.body.classList.toggle('singlePost', quickPost)
  const title = quickPost ? txt('Write a LinkedIn post.', '写一篇 LinkedIn 帖子。') : t('title')
  const subtitle = quickPost
    ? txt('Tell readers who benefits. Edit and download without signing up.',
          '告诉我们产品的变化和受益人，免注册即可编辑并下载私稿。')
    : t('subtitle')
  document.querySelector('h1[data-i=title]').textContent = title
  document.querySelector('[data-i=subtitle]').textContent = subtitle
  document.querySelector('[data-i=scope]').textContent = quickPost ? txt('PRIVATE DRAFT','私密草稿') : t('scope')
  document.title = quickPost ? txt('Write a LinkedIn post | ShareX', '写 LinkedIn 帖子 | ShareX')
    : txt('Free 30-day launch planner for founders | ShareX', '免费 30 天发布规划器 | ShareX')
  $('task').setAttribute('aria-label', txt('Choose a starting point', '选择开始方式'))
  $('campaignPath').setAttribute('aria-pressed', String(!quickPost))
  $('postPath').setAttribute('aria-pressed', String(quickPost))
  $('pathHint').textContent = t(quickPost ? 'postHint' : 'planHint')
  $('briefHeading').textContent = t(quickPost ? 'postTitle' : 'briefTitle')
  $('goText').textContent = t(quickPost ? 'postGo' : 'go')
  $('channels').hidden = quickPost
  document.querySelector('label[for=goal]').textContent = t(quickPost ? 'postGoal' : 'goal')
  document.querySelector('label[for=brief]').textContent = t(quickPost ? 'postBrief' : 'brief')
  $('explore').firstElementChild.textContent = t(quickPost ? 'postExample' : 'explore')
  $('demoNow').textContent = t(quickPost ? 'postExample' : 'instant')
  $('includedText').textContent = quickPost
    ? txt('Editable post · Headline options · Private copy', '可编辑正文 · 备选标题 · 私密副本')
    : t('included')
}
function preview() {
  showPath()
  const skip = $('noSite').checked
  $('url').hidden = $('url').disabled = skip
  $('url').required = !skip
  $('skipNote').hidden = !skip
  const checked = validateForm(raw()).input
  const demo = sample()
  $('count').textContent = $('brief').value.length + ' / 600'
  $('sample').textContent = t(sampleSelected ? 'discardSample' : 'sample')
  $('generate').disabled = false
  $('previewLabel').textContent = checked ? txt('Your preview', '你的预览') : t('preview')
  $('type').hidden = !!checked
  $('explore').hidden = !!checked || !!result
  $('demoNow').hidden = !!result || keys.slice(0, 5).some((k) => $(k).value.trim())
  const current = checked ?? (quickPost ? { ...demo, channels: ['linkedin'] } : demo)
  let plan
  try {
    plan = buildPlan(current)
  } catch {
    plan = buildPlan(demo)
  }
  $('exampleTag').textContent =
    (checked ? txt('PREVIEW', '预览') : txt('SAMPLE', '示例')) + '  /  ' + plan.drafts[0].name
  $('exampleHost').textContent = plan.site ? new URL(plan.site).hostname : t('untitled')
  $('exampleTitle').textContent = plan.drafts[0].title
  $('exampleBody').textContent = plan.drafts[0].body.split('\n\n')[0]
  $('miniSteps').replaceChildren()
  for (const [value, label] of [
    [plan.drafts.length, plan.drafts.length === 1 ? txt('Draft', '私稿') : txt('Drafts', '私稿')],
    [plan.schedule.length, txt('Tasks', '任务')],
    [plan.measurement.target ?? '—', txt('Goal', '目标数')],
  ]) {
    const el = add($('miniSteps'), 'div', '')
    add(el, 'strong', value)
    add(el, 'small', label)
  }
}
function quote() {
  $('value').replaceChildren()
  $('nextAdvice').textContent = result
    ? t('nextAdvice') + ' ' + result.measurement.metric
    : txt(
        'Use the same task in the trial. Compare time spent and results before subscribing.',
        '试用时请用同一项任务核对耗时与产出，再决定是否订阅。',
      )
  showEstimate()
  mountValue($('value'), result ?? estimate, { lang, changed })
  mountPractice($('practice'), result, {
    lang,
    changed,
    apply(before, after) {
      $('quote').open = true
      for (const [key, minutes] of Object.entries({ before, after })) {
        const field = $('value').querySelector('[data-sx-field=' + key + ']')
        field.value = String(minutes)
        field.dispatchEvent(new Event('input'))
      }
      $('value').querySelector('[data-sx-field=monthly]').focus()
    },
  })
}
function localize() {
  document.documentElement.lang = lang
  for (const node of document.querySelectorAll('[data-i]')) node.textContent = t(node.dataset.i)
  for (const code of ['en', 'zh']) $(code).setAttribute('aria-pressed', String(code === lang))
  for (const b of document.querySelectorAll('[data-goal]')) b.textContent = t(b.dataset.goal)
  const id = $('type').value
  $('type').replaceChildren()
  for (const item of presets(lang)) $('type').add(new Option(item.name, item.id, false, item.id === id))
  $('type').setAttribute('aria-label', txt('Example industry', '示例行业'))
  $('brief').placeholder = t('exampleBrief')
  $('goal').placeholder = t('exampleGoal')
  $('audience').placeholder = txt('e.g. Software founders', '例如，软件创业者')
  $('proof').placeholder = txt('e.g. A before-and-after clip', '例如，改版前后的演示片段')
  $('sections').setAttribute('aria-label', txt('Plan sections', '计划板块'))
  $('hint').textContent = t(result ? 'reopen' : 'intro')
  errors()
  preview()
  quote()
  if (result && !$('stage').hidden) showResult(view, false)
}
function changed() {
  if (!result) return
  edited = true
  $('exportNote').textContent = txt(
    'Changes in this tab only. Download your plan before leaving.',
    '修改仅保留在当前页面。离开前请下载计划。',
  )
  updateNext()
}
function updateNext() {
  const rows = timeline(result, result.rhythm)
  const p = progress(rows)
  const item = rows.find((x) => !x.done && !x.blocked)
  $('next').textContent =
    p.done +
    '/30 · ' +
    (item
      ? item.due + '  ' + item.task
      : p.blocked
        ? txt('Check blocked tasks', '检查受阻任务')
        : txt('All tasks complete. Review outcomes.', '全部任务完成，请复盘。'))
}
function render(name) {
  if (!result) return
  view = name
  const box = $('content')
  box.replaceChildren()
  for (const btn of document.querySelectorAll('[data-view]'))
    btn.setAttribute('aria-pressed', String(btn.dataset.view === view))
  if (view === 'strategy') {
    const grid = add(box, 'div', '')
    grid.className = 'strategy'
    const s = result.strategy
    for (const [i, key] of [
      'positioning',
      'audience',
      'problem',
      'objection',
      'evidence',
      'cta',
    ].entries()) {
      const el = add(grid, 'article', '')
      add(el, 'small', String(i + 1).padStart(2, '0') + '  /  ' + t(key))
      add(el, 'p', s[key])
    }
    const go = add(box, 'button', txt('Review drafts', '审核草稿') + '  →')
    go.className = 'primary'
    go.id = 'toDrafts'
    go.onclick = () => {
      render('drafts')
      $('sections').scrollIntoView({ block: 'start' })
      document.querySelector('[data-view=drafts]').focus({ preventScroll: true })
    }
  } else if (view === 'drafts') mountEditor(box, result, { lang, changed })
  else if (view === 'calendar') mountRhythm(box, result, { lang, changed })
  else mountMeasure(box, result, { lang, changed })
}
function mode(active) {
  document.body.classList.toggle('active', active)
  document.querySelector('.workspace').hidden = active
  $('stage').hidden = !active
  $('ready').hidden = !active
  $('cancel').hidden = active || !result
  $('pathChooser').hidden = active
  $('hint').textContent = t(result ? 'reopen' : 'intro')
}
function showResult(name = 'strategy', jump = true) {
  mode(true)
  $('site').textContent = result.site ? new URL(result.site).hostname : t('untitled')
  $('objective').textContent = result.goal
  $('notice').textContent = result.notice
  $('exportNote').textContent = edited
    ? txt(
        'Changes in this tab only. Download your plan before leaving.',
        '修改仅保留在当前页面。离开前请下载计划。',
      )
    : t('exportNote')
  updateNext()
  render(name)
  if (jump) {
    $('stage').focus({ preventScroll: true })
    $('stage').scrollIntoView({ block: 'start' })
  }
}
function adopt(plan, name) {
  if (!plan.value && !result && estimate.value) plan.value = { ...estimate.value }
  estimate = {}
  result = plan
  edited = false
  $('volume').value = plan.value ? (plan.value.volume ?? '') : 5
  $('apiNeed').checked = plan.value?.apiNeed === true
  $('quote').open = false
  quote()
  showResult(name)
}
const confirmChange = () => !result || confirm(t('changePlan'))
function reset() {
  importGeneration++
  result = undefined
  quickPost = false
  estimate = {}
  sampleSelected = edited = false
  mode(false)
  $('content').replaceChildren()
  for (const id of ['next', 'exportNote', 'site', 'objective', 'notice']) $(id).textContent = ''
  $('volume').value = '5'
  $('apiNeed').checked = false
  $('workFile').value = ''
  $('quote').open = false
  for (const d of $('quote').querySelectorAll('details')) d.open = false
  fill({})
  quote()
}
$('clear').onclick = () => {
  if (edited && !confirm(t('discardEdits'))) return
  reset()
  $('url').focus()
}
$('sample').onclick = () => {
  if (sampleSelected) {
    sampleSelected = false
    fill({ noSite: $('noSite').checked })
    return
  }
  if (
    ['url', 'brief', 'goal', 'audience', 'proof'].some((k) => $(k).value.trim()) &&
    !confirm(t('caution'))
  )
    return
  sampleSelected = true
  fill({ ...sample(), channels: ['website'] })
}
$('campaignPath').onclick = () => {
  quickPost = false
  errors()
  preview()
}
$('postPath').onclick = () => {
  quickPost = true
  errors()
  preview()
}
$('type').onchange = preview
$('explore').onclick = () => {
  if (result || (keys.slice(0, 5).some((k) => $(k).value.trim()) && !confirm(t('caution')))) return
  const data = sample()
  if (quickPost) data.channels = ['linkedin']
  sampleSelected = true
  fill(data)
  adopt(buildPlan(data), 'drafts')
}
$('demoNow').onclick = () => $('explore').click()
$('seeTrial').onclick = () => {
  $('register').scrollIntoView({ block: 'center' })
  $('register').focus({ preventScroll: true })
}
$('generate').onclick = () => {
  errors()
  const v = validateForm(raw())
  if (!v.input) return report(v.issue, v.sensitive)
  let plan
  try {
    plan = buildPlan(v.input)
  } catch {
    return report('brief', false)
  }
  if (!confirmChange()) return
  $('url').value = v.input.url
  adopt(plan, quickPost ? 'drafts' : 'strategy')
  if (quickPost) $('draft-linkedin').focus()
}
$('edit').onclick = () => {
  mode(false)
  preview()
  $('brief').focus()
}
$('cancel').onclick = () => {
  quickPost = result.drafts.length === 1 && result.drafts[0].channel === 'linkedin'
  fill(result.workbook.input)
  sampleSelected = false
  showResult(view)
}
$('briefForm').oninput = () => {
  sampleSelected = false
  errors()
  preview()
}
for (const btn of document.querySelectorAll('[data-goal]'))
  btn.onclick = () => {
    $('goal').value = t(btn.dataset.goal)
    $('goal').dispatchEvent(new Event('input', { bubbles: true }))
    $('goal').focus()
  }
for (const btn of document.querySelectorAll('[data-view]')) btn.onclick = () => render(btn.dataset.view)
$('nextTask').onclick = () => {
  render('calendar')
  $('sections').scrollIntoView({ block: 'start' })
}
$('prices').onclick = () => {
  $('quote').open = true
  $('quote').scrollIntoView({ block: 'start' })
  $('volume').focus({ preventScroll: true })
}
function download(format) {
  if (!result) return
  const safety = draftBlocker(result)
  const error = safety || (format === 'txt' && handoffBlocker(result))
  if (error) {
    render('drafts')
    $('exportNote').textContent = safety
      ? t('exportBlock')
      : txt(
          'Resolve the flagged claims before exporting a brief. You can still save the private plan.',
          '请先处理草稿中的待核表述，再导出简报。仍可下载私密计划。',
        )
    $('draft-' + error)?.focus()
    return
  }
  const json = format === 'json'
  const data = json ? JSON.stringify(result, null, 2) : handoff(result)
  const href = URL.createObjectURL(
    new Blob([data], { type: json ? 'application/json' : 'text/plain;charset=utf-8' }),
  )
  try {
    const link = document.createElement('a')
    link.href = href
    link.download =
      'sharex-' +
      (result.site ? new URL(result.site).hostname : 'prelaunch') +
      '-' +
      result.lang +
      '.' +
      format
    link.click()
    if (json) edited = false
    $('exportNote').textContent = t(json ? 'savedHint' : 'textHint')
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 1000)
  }
}
$('download').onclick = () => download('json')
$('handoff').onclick = () => download('txt')
$('open').onclick = () => $('workFile').click()
$('workFile').onchange = async () => {
  const file = $('workFile').files[0],
    generation = ++importGeneration
  $('workFile').value = ''
  if (!file) return
  try {
    if (file.size > 250000 || !file.name.endsWith('.json')) throw Error()
    const restored = loadPlan(await file.text())
    if (generation !== importGeneration || !confirmChange()) return
    sampleSelected = false
    lang = restored.lang
    reset()
    localize()
    quickPost = restored.drafts.length === 1 && restored.drafts[0].channel === 'linkedin'
    fill(restored.workbook.input)
    adopt(restored, 'drafts')
    $('exportNote').textContent = t('resumeOK')
  } catch {
    if (generation === importGeneration) {
      $('fileError').hidden = false
      $('fileError').textContent = t('badFile')
      $('fileError').scrollIntoView({ block: 'center' })
    }
  }
}
for (const code of ['en', 'zh'])
  $(code).onclick = () => {
    if (code === lang) return
    lang = code
    localize()
    if (sampleSelected && !result) fill({ ...sample(), channels: formats() })
  }
document.addEventListener('keydown', (event) => {
  if (event.isComposing || event.repeat || event.defaultPrevented) return
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !$('briefForm').closest('[hidden]')) {
    event.preventDefault()
    $('generate').click()
  }
  if (
    event.target.closest('#sections') &&
    ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
  ) {
    event.preventDefault()
    const buttons = [...document.querySelectorAll('[data-view]')]
    const index = buttons.indexOf(event.target)
    const n =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    buttons[n].focus()
    buttons[n].click()
  }
})
window.addEventListener('beforeunload', (e) => {
  if (edited) {
    e.preventDefault()
    e.returnValue = true
  }
})
window.addEventListener('pagehide', reset)
localize()
