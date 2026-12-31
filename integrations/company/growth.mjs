// First-party, offline growth work. Only inspect a fixed list of public source files.
import { createHash } from 'node:crypto'

const origin = 'https://sharex.us'
const pages = {
  '/en': 'en.html',
  '/zh': 'launch.html',
  '/launch-playbook': 'launch-playbook.html',
  '/launch-tracker': 'launch-tracker.html',
  '/agent-api': 'agent-api.html',
  '/agents': 'agents.html',
}

function attr(tag, key) {
  return new RegExp('\\s' + key + '\\s*=\\s*["\']([^"\']*)["\']', 'i').exec(tag)?.[1]?.trim()
}

// Export the pure reducer separately so a candidate can be rechecked without network access.
export function auditSite(files) {
  const checks = []
  const check = (id, path, pass, action) => checks.push({ id, path, pass: Boolean(pass), action })
  const sitemap = new Set(
    Array.from((files['sitemap.xml'] || '').matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi), (m) => m[1]),
  )
  const robots = files['robots.txt'] || ''
  const guide = files['llms.txt'] || ''
  check(
    'sitemap-listed',
    '/robots.txt',
    /^Sitemap:\s*https:\/\/sharex\.us\/sitemap\.xml\s*$/im.test(robots),
    '在 robots.txt 标明官网站点地图',
  )
  check(
    'private-paths',
    '/robots.txt',
    ['/api/', '/r/'].every((x) => robots.split(/\r?\n/).some((line) => line.trim() === 'Disallow: ' + x)),
    '从搜索发现范围中排除 API 和追踪跳转',
  )
  for (const [path, name] of Object.entries(pages)) {
    const html = files[name] || ''
    const links = html.match(/<link\b[^>]*>/gi) || []
    const meta = html.match(/<meta\b[^>]*>/gi) || []
    check('title', path, /<title>\s*[^<\s]+[^<]*<\/title>/i.test(html), '补充独立标题')
    check(
      'description',
      path,
      meta.some((m) => attr(m, 'name') === 'description' && attr(m, 'content')),
      '补充描述并说明使用场景',
    )
    check('heading', path, (html.match(/<h1\b/gi) || []).length === 1, '为页面设置一个明确的主标题')
    const canonical = links.filter((l) => attr(l, 'rel') === 'canonical')
    check(
      'canonical',
      path,
      canonical.length === 1 && attr(canonical[0], 'href') === origin + path,
      '使用唯一的标准地址',
    )
    check('sitemap', path, sitemap.has(origin + path), '将标准地址加入站点地图')
    check(
      'machine-guide',
      path,
      guide.includes('](' + origin + path + ')'),
      '为机器阅读指南补充标准入口和用途',
    )
    if (path === '/en' || path === '/zh') {
      for (const [lang, route] of [
        ['en', '/en'],
        ['zh-CN', '/zh'],
      ])
        check(
          'alternate-' + lang,
          path,
          links.some(
            (l) =>
              attr(l, 'rel') === 'alternate' &&
              attr(l, 'hreflang') === lang &&
              attr(l, 'href') === origin + route,
          ),
          '让两种语言的入口互相指向标准地址',
        )
      check('studio-example', path, /data-example=["']studio["']/.test(html), '补充工作室场景示例')
      check(
        'trial-terms',
        path,
        /7.days?|7 天/i.test(html) && /39/.test(html),
        '在试用入口展示七天试用及 Solo 月费',
      )
      check(
        'source-link',
        path,
        (html.match(/<a\b[^>]*>/gi) || []).some(
          (a) => attr(a, 'id') === 'save' && /^\/r\/[a-f0-9-]{36}$/.test(attr(a, 'href')),
        ),
        '复核现有注册链接，勿用自动访问生成点击',
      )
      check('plain-answers', path, /<details\b/i.test(html) && /<summary\b/i.test(html), '添加可见的产品问答')
    }
  }
  const issues = checks.filter((c) => !c.pass)
  const paths = Array.from(new Set(issues.filter((c) => c.id === 'machine-guide').map((c) => c.path)))
  const labels = {
    '/en': 'Editable bilingual launch drafts',
    '/zh': '双语发布草稿',
    '/launch-playbook': 'Launch templates',
    '/launch-tracker': 'Campaign links and signup rate calculator',
    '/agent-api': 'Scoped Agent API',
    '/agents': '接入指南',
  }
  return {
    scope: 'local-public-source',
    checked: checks.length,
    passed: checks.length - issues.length,
    checks,
    issues,
    proposedGuideLines: paths
      .filter((path) => !issues.some((c) => c.path === path && c.id !== 'machine-guide'))
      .map((path) => '- [' + labels[path] + '](' + origin + path + ')'),
    searchRank: null,
    searchTraffic: null,
    aiCitations: null,
  }
}

const plays = {
  acquisition: {
    path: '/en',
    metric: 'attributed_trial_7d',
    unit: 'eligible first-party visitor',
    hypothesis: '示例优先的入口能帮助首次到访者判断工具价值，提高七日可归因注册率。',
    en: [
      'One product update, two launch drafts',
      'Turn a public update into a LinkedIn post and a Xiaohongshu note. Edit the examples before opening a workspace.',
      'Explore drafts',
      'Try a studio example',
      [
        'Choose a real product change.',
        'Edit the example for each audience.',
        'Save both drafts to a private workspace.',
      ],
      'Do I need an account to start?',
      'You can edit the examples first. Start a trial to keep private drafts.',
    ],
    zh: [
      '一条更新，两份发布稿',
      '用一条公开产品更新，准备 LinkedIn 英文帖和小红书中文笔记。可以先编辑示例，再创建工作区。',
      '浏览草稿',
      '试用工作室示例',
      ['选一条真实产品更新。', '按两个平台的读者改写示例。', '注册后私密保存两份草稿。'],
      '开始前要注册吗？',
      '可以先编辑示例，需要保存时再创建试用工作区。',
    ],
  },
  activation: {
    path: '/en#workspace',
    metric: 'first_private_draft_7d',
    unit: 'new trial workspace',
    hypothesis: '向空白工作区明确提示首稿保持私密，能提高七天内完成首稿的工作区比例。',
    en: [
      'Save your first post in private',
      'Try a line about your studio’s latest project. No social account is needed to keep a draft.',
      'Open Compose',
      'Write a private draft',
      [
        'Open Compose and choose a channel.',
        'Write one update in Post text.',
        'Save privately and check Drafts.',
      ],
      'Who can see the post?',
      'Saving creates a workspace draft. Sharing requires a separate review.',
    ],
    zh: [
      '先私密保存第一份草稿',
      '试着写一句工作室最近的产品进展。保存草稿无需连接社交账号。',
      '打开创作页',
      '写一份私密草稿',
      ['打开创作页，选择渠道。', '在正文中写一句产品进展。', '私密保存后到草稿列表复核。'],
      '保存后会发布吗？',
      '保存只生成工作区草稿。分享前需要单独审核。',
    ],
  },
  checkout: {
    path: '/en#pricing',
    metric: 'verified_subscription_14d',
    unit: 'eligible activated trial workspace',
    hypothesis: '在套餐比较入口说明按月续费，帮助已激活的试用者选择适合的订阅。',
    en: [
      'Choose a monthly plan for your workload',
      'Solo is $39/month and Team is $199/month. Both include MCP and API access. Contact us for a Platform quote. The seven-day trial ends without an automatic charge.',
      'Compare plans',
      'Compare monthly costs',
      [
        'Estimate daily drafting needs.',
        'Exclude ready-made drafts submitted by your agent.',
        'Review the terms before confirming payment.',
      ],
      'When does billing begin?',
      'Payment starts the subscription. Plans renew monthly until canceled.',
    ],
    zh: [
      '按工作量选择月付套餐',
      'Solo 每月 39 美元，Team 每月 199 美元，均含 MCP 和 API。Platform 企业方案请联系询价。七天试用结束不会自动扣费。',
      '比较套餐',
      '比较每月费用',
      ['估算每天的起草需求。', '扣除由 Agent 直接提交的已有文稿。', '确认付款前复核收费条款。'],
      '什么时候开始收费？',
      '付款后开始订阅，按月续费，直至取消。',
    ],
  },
  delivery: {
    path: '/en#workspace',
    metric: 'verified_delivery_7d',
    unit: 'paid workspace with authorized delivery',
    hypothesis: '从已付款工作区直接引导核对交付状态，减少重复提交和未核实交付。',
    en: [
      'Check what reached your channel',
      'Review the destination and the delivery record before taking another action.',
      'View calendar',
      'Check delivery status',
      [
        'Open the calendar.',
        'Match the post to its approved channel.',
        'If the result is uncertain, check the official platform before retrying.',
      ],
      'Does acceptance prove publication?',
      'A platform can accept a request before making the post visible. Check the final result separately.',
    ],
    zh: [
      '核对内容是否真正送达',
      '再次操作前，请核对目标渠道和交付记录。',
      '查看日历',
      '核对交付状态',
      ['打开发布日历。', '对照已授权的账号和内容。', '状态未明时先去官方平台复核，避免重复提交。'],
      '平台接收就代表发布成功吗？',
      '接收和最终公开可能有时间差，需要分别核验。',
    ],
  },
  retention: {
    path: '/en#workspace',
    metric: 'verified_renewal_45d',
    unit: 'paid workspace due for renewal',
    hypothesis: '从已有内容查看点击与注册差距，帮助客户规划下一次发布并评估续费价值。',
    en: [
      'Plan your next update from results',
      'Review a single campaign and pick one improvement for the next draft.',
      'View analytics',
      'Review campaign results',
      [
        'Compare posts with the same goal.',
        'Match tracked clicks against verified signups.',
        'Change one thing in the next draft.',
      ],
      'Do clicks measure customers?',
      'Repeat visits can count more than once. Check registrations and orders separately.',
    ],
    zh: [
      '用上次结果规划下一次更新',
      '复盘一个活动，选出下一份草稿要改的一处。',
      '查看分析',
      '复盘活动结果',
      ['比较目标一致的内容。', '将点击与已核实的注册对照。', '下一份文案只改一个要素。'],
      '点击量就是客户数吗？',
      '重复访问可能多次计数。注册和订单要分别核对。',
    ],
  },
  reconcile: {
    path: '/en#workspace',
    metric: 'resolved_discrepancies',
    unit: 'internal review only',
    hypothesis: '先核对来源、统计周期和权益，再决定是否继续增长实验。',
    en: [
      'Review the evidence first',
      'Pause experiments while the account or data source is uncertain.',
      'Review evidence',
      'Check the source',
      [
        'Check the measurement window.',
        'Separate trials, payments and delivery receipts.',
        'Resolve missing evidence before restarting.',
      ],
      'Can missing data count as zero?',
      'No. Keep it unknown until the source is verified.',
    ],
    zh: [
      '先复核证据',
      '账号状态或数据来源不明确时，暂停增长实验。',
      '复核证据',
      '检查来源',
      ['核对统计时间范围。', '区分试用、实收和交付回执。', '补齐证据后再评估实验。'],
      '缺少证据可以当作零吗？',
      '证据不全时保留未知，直到完成复核。',
    ],
  },
}

// Only accept a known strategy variant. Never splice arbitrary task text or
// operator notes into a public candidate.
function selectCopy(focus, second) {
  const base = plays[focus]
  if (!second || focus === 'reconcile') return base
  const [hypothesis, en, zh] = {
    acquisition: ['按钮旁的免卡说明能减少注册顾虑。', 'Start without a card', '免卡开始试用'],
    activation: ['明确正文输入位置能减少空白保存失败。', 'Write in Post text', '在正文框写第一句'],
    checkout: ['先按日用量比较套餐能减少误选。', 'Compare daily request limits', '按每日请求额度比较'],
    delivery: ['先复核不确定的交付结果能减少重复操作。', 'Verify before retrying', '重试前核对交付'],
    retention: [
      '区分点击与已验证结果，能帮助客户评估续费价值。',
      'Compare clicks and trials',
      '比较点击与试用',
    ],
  }[focus]
  return { ...base, hypothesis, en: base.en.with(3, en), zh: base.zh.with(3, zh) }
}

function count(v) {
  return Number.isSafeInteger(v) && v >= 0 ? v : null
}
function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)
}
export const growthFiles = Object.freeze([...Object.values(pages), 'robots.txt', 'llms.txt', 'sitemap.xml'])
export async function buildGrowth(options = {}) {
  const { readFile } = await import('node:fs/promises')
  const files = Object.fromEntries(
    await Promise.all(
      growthFiles.map(async (name) => {
        try {
          return [name, await readFile(new URL('../../public/' + name, import.meta.url), 'utf8')]
        } catch {
          return [name, '']
        }
      }),
    ),
  )
  return growthFromFiles(files, options)
}
export function growthFromFiles(input = {}, { snapshot = {}, strategy = {}, nowMs = Date.now() } = {}) {
  const files = Object.fromEntries(
    growthFiles.map((name) => [name, typeof input[name] === 'string' ? input[name] : '']),
  )
  const audit = auditSite(files)
  const mode = ['simulation', 'historical', 'live'].includes(snapshot.mode) ? snapshot.mode : 'unknown'
  const time = typeof snapshot.asOf === 'string' ? Date.parse(snapshot.asOf) : NaN
  const focus = Object.hasOwn(plays, strategy.focus) ? strategy.focus : 'reconcile'
  const second = focus !== 'reconcile' && strategy.experiment?.id === focus + '-2'
  const play = selectCopy(focus, second)
  const after = auditSite({
    ...files,
    'llms.txt': files['llms.txt'] + '\n' + audit.proposedGuideLines.join('\n'),
  })
  const coverage = {
    checked: after.checked,
    passed: after.passed,
    changed: after.passed - audit.passed,
    applied: false,
  }
  const drafts = ['en', 'zh'].map((locale) => {
    const [headline, body, control, cta, steps, question, answer] = play[locale]
    const example = ['activation', 'acquisition'].includes(focus)
      ? locale === 'en'
        ? 'Studio example · Have a product walkthrough? We edit a public screen recording into a short launch video with English and Chinese captions. Ask for a sample storyboard.'
        : '工作室示例 · 手上有产品演示录屏吗？我们可以把公开录屏剪成一条配有中英字幕的发布短片。欢迎索取分镜示例。'
      : null
    return { locale, headline, body, control, cta, steps: [...steps], faq: { question, answer }, example }
  })
  const blockers = ['site-release-not-authorized', 'no-approved-arm-aggregates']
  if (mode !== 'live') blockers.push('not-live')
  const site = count(snapshot.siteSignups),
    signups = count(snapshot.signups)
  if (site === null || signups === null || site !== signups) blockers.push('incomplete-attribution')
  if (!Number.isFinite(time) || time > nowMs || nowMs - time > 86400000)
    blockers.push('source-time-unconfirmed')
  const paused = focus === 'reconcile' || strategy.constraints?.pauseExperiment === true
  if (paused) blockers.push('review-only')
  if (audit.issues.some((c) => c.id !== 'machine-guide')) blockers.push('source-review')
  return {
    mode,
    focus,
    scope: 'sharex.us',
    sourceAsOf: Number.isFinite(time) ? new Date(time).toISOString() : null,
    audit: { ...audit, sourceHash: digest(files), afterProposal: coverage },
    attribution: {
      requests: count(snapshot.requests),
      linkRequests: count(snapshot.clicks),
      signups: count(snapshot.signups),
      siteSignups: count(snapshot.siteSignups),
      uniqueVisitors: null,
      conversionRate: null,
      limitation: '请求次数包含重复访问。全站注册不能直接归因给官网，缺少分组分母时不能判断胜率。',
    },
    experiment: {
      strategyId: focus + (second ? '-2' : '-1'),
      id: 'sharex-' + focus + '-' + digest(play),
      hypothesis: play.hypothesis,
      path: play.path,
      metric: play.metric,
      unit: play.unit,
      change: 'cta-copy-only',
      variants: [
        { arm: 'A', en: play.en[2], zh: play.zh[2] },
        { arm: 'B', en: play.en[3], zh: play.zh[3] },
      ],
      status: paused ? 'paused' : 'draft',
      blockers,
      design: '按同一语言、同一资格条件分层。保持页面、价格及分流比例不变，只比较按钮文案。',
      guardrail:
        '未授权分流、未到期、分母未核、可能重复归因时不判断胜负。出现重复扣费、隐私异常或错误发布立即停止。',
      winner: null,
      assigned: null,
    },
    drafts,
    permittedActions: ['local-review'],
    published: false,
  }
}

// Local review only. Native controls let the reviewer switch languages and copy
// variants without JS, requests, tracking, persistent state, links or form submits.
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
export function renderLanding(growth) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>ShareX · Offline copy preview</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f4f0;color:#162626;font:16px/1.6 system-ui,sans-serif}
main{width:min(100% - 2rem,980px);margin:0 auto;padding:2rem 0}
header,nav,fieldset{display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}
header{justify-content:space-between;padding-bottom:1.5rem;border-bottom:1px solid #bdc8c4}
header b{font-size:1.55rem;letter-spacing:-.06em}small{color:#495b58}nav{margin:1.6rem 0;justify-content:flex-end}
fieldset{padding:0;border:none}label{font-size:.84rem;font-weight:650;padding:.45rem .9rem;cursor:pointer;border-radius:30px;background:#e3e8e4}
input{position:absolute;opacity:0;width:1px;height:1px}label:has(:checked){background:#173835;color:white}label:focus-within,summary:focus-visible{outline:3px solid #26836c;outline-offset:5px}
article{background:#fff;border:1px solid #d6e0d9;padding:clamp(1.5rem,5vw,4rem);border-radius:22px;box-shadow:0 16px 50px #1738350a;overflow-wrap:anywhere}
article[lang=zh],.b{display:none}
main:has(#zh:checked) article[lang=en],main:has(#b:checked) .a{display:none}
main:has(#zh:checked) article[lang=zh]{display:block}main:has(#b:checked) .b{display:inline}
h1{font-size:clamp(2rem,5.9vw,4rem);line-height:1.09;letter-spacing:-.05em;text-wrap:balance;margin:0 0 1.4rem}
p{max-width:62ch;color:#425a57;font-size:1.12rem}
details{margin-top:1.5rem}summary{cursor:pointer;font-weight:640}
.primary>summary{width:fit-content;border-radius:10px;padding:.8rem 1.2rem;background:#135f54;color:white;list-style:none}
.primary>summary::after{content:' ↓';padding-inline-start:.7em}.primary[open]>summary::after{content:' ↑'}
blockquote{padding:.95rem 1.2rem;background:#f1f6f5;border-left:3px solid #135f54;margin:1rem 0}ol{padding-left:1.5rem}li{padding:.25rem}
.faq{border-top:1px solid #d8dfdc;padding-top:1.4rem}footer{padding:1.2rem .25rem;font-size:.84rem}
</style></head><body><main>
<header><b>ShareX</b><small>Offline preview · 未发布</small></header>
<nav aria-label="Preview settings">
<fieldset aria-label="Language"><label><input type="radio" name="lang" checked>English</label><label lang="zh"><input type="radio" id="zh" name="lang">中文</label></fieldset>
<fieldset aria-label="Button copy"><label><input type="radio" name="arm" checked>A</label><label><input type="radio" id="b" name="arm">B</label></fieldset></nav>
${growth.drafts
  .map(
    (d) => `<article lang="${d.locale === 'zh' ? 'zh' : 'en'}">
<h1>${escape(d.headline)}</h1><p>${escape(d.body)}</p>
<details class="primary"><summary><span class="a">${escape(d.control)}</span><span class="b">${escape(d.cta)}</span></summary>
${d.example ? '<blockquote>' + escape(d.example) + '</blockquote>' : ''}<ol>${d.steps.map((step) => '<li>' + escape(step) + '</li>').join('')}</ol></details>
<details class="faq"><summary>${escape(d.faq.question)}</summary><p>${escape(d.faq.answer)}</p></details>
</article>`,
  )
  .join('')}
<footer><small>Buttons reveal a checklist only. No tracking or posting. · 按钮只展开步骤，无追踪、无发布。</small></footer>
</main></body></html>`
}
