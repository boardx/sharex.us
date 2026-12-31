import { practiceRows } from './practice.mjs'
import { createPlan } from './plan.mjs'
import { refine } from './story.mjs'
import { restoreNumbers } from './value.mjs'
import { restoreRhythm, timeline } from './rhythm.mjs'
import { draftBlocker, handoffBlocker } from './editor.mjs'

const offlineHost = 'sharex-offline.example'
const mentionsOfflineHost = (text) => text.toLowerCase().includes(offlineHost)

const examples = [
  [
    'studio',
    ['Creative studio', '创意工作室'],
    [
      'Our creative studio turns product recordings into bilingual launch videos for software founders.',
      '我们为软件创业者把产品录屏制作成双语发布短片。',
    ],
    ['Book 10 demos', '获得 10 次演示预约'],
    ['A recording and its subtitled cut', '产品录屏与带字幕的成片'],
    ['website', 'linkedin', 'wechat'],
  ],
  [
    'tools',
    ['Developer tools', '开发工具'],
    [
      'Our software helps API teams see which calls changed between two releases.',
      '我们的软件帮助开发团队对比两个版本中变化的 API 调用。',
    ],
    ['Start 15 trials', '获得 15 个试用'],
    ['A sample changelog with before and after calls', '包含变更前后调用的示例更新日志'],
    ['website', 'linkedin'],
  ],
  [
    'event',
    ['Showroom event', '线下活动'],
    [
      'Our design studio hosts an open day for teams planning a new office.',
      '我们的设计工作室为计划搬迁的团队提供办公空间参观活动。',
    ],
    ['Book 20 appointments', '获得 20 次预约'],
    ['A layout with the tour route marked', '标有参观路线的空间平面图'],
    ['website', 'wechat', 'xiaohongshu'],
  ],
  [
    'course',
    ['Workshop', '工作坊'],
    [
      'Our workshop helps first-time team leads practice giving useful design feedback.',
      '我们的工作坊课程帮助首次带团队的主管练习如何提出有效的设计反馈。',
    ],
    ['Get 12 registrations', '获得 12 个注册'],
    ['A sample exercise with a worked answer', '一道练习及参考答案'],
    ['linkedin', 'wechat'],
  ],
  [
    'shop',
    ['Online shop', '电商'],
    [
      'Our shop sells modular shelves for renters working in small rooms.',
      '我们的网店为在小空间办公的租客提供组合式置物架。',
    ],
    ['Get 18 orders', '获得 18 个订单'],
    ['A diagram of the shelf dimensions', '展示置物架尺寸的图片'],
    ['website', 'xiaohongshu'],
  ],
]
export function presets(lang) {
  const l = lang === 'zh' ? 1 : 0
  return examples.map(([id, name, brief, goal, proof, channels]) => ({
    id,
    name: name[l],
    url: 'https://example.com',
    brief: brief[l],
    goal: goal[l],
    proof: proof[l],
    audience: '',
    tone: 'plain',
    channels: [...channels],
    lang,
  }))
}
const privateData =
  /[<>@\u0000-\u0009\u000B-\u001F\u007F\u200B\u202A-\u202E\u2066-\u2069]|https?:|www\.|(?:\d[ ()+.-]*){9}|(?:sk|rk|pk)[_-](?:live|test)[_-]|sk-[\w-]{8,}|(?:secret|password|token|key|密码|密钥)\s*[:=：]|bearer\s+\S+|[a-z\d_-]{32,}/iu
export function validateForm(raw) {
  const issue = (field) => ({ issue: field })
  if (!raw || typeof raw !== 'object' || !['zh', 'en'].includes(raw.lang)) return issue('brief')
  const { lang, channels } = raw
  const clean = (k) => (typeof raw[k] === 'string' ? raw[k].trim() : '')
  if (Object.hasOwn(raw, 'noSite') && typeof raw.noSite !== 'boolean') return issue('url')
  const noSite = raw.noSite === true
  const site = clean('url')
    .replace(/^https:\/\//i, '')
    .toLowerCase()
    .replace(/\/$/, '')
  if (
    !noSite &&
    (site.length > 246 ||
      mentionsOfflineHost(site) ||
      !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(site) ||
      /\.(?:local|localhost|internal|home|lan|invalid|test|corp|onion)$/.test(site))
  )
    return issue('url')
  const input = { url: noSite ? '' : 'https://' + site, channels, lang }
  if (noSite) input.noSite = true
  for (const [k, min, max] of [
    ['brief', 8, 600],
    ['goal', 2, 120],
    ['audience', 0, 120],
    ['proof', 0, 240],
  ]) {
    const v = clean(k)
    if (v.length < min || v.length > max || (v && !/\p{L}/u.test(v))) return issue(k)
    if (privateData.test(v) || mentionsOfflineHost(v) || /\/\/[\w-]+\.[\w-]+/u.test(v))
      return { issue: k, sensitive: true }
    input[k] = v
  }
  if (
    !Array.isArray(channels) ||
    !channels.length ||
    new Set(channels).size !== channels.length ||
    channels.some((c) => !['website', 'linkedin', 'wechat', 'xiaohongshu'].includes(c))
  )
    return issue('channels')
  input.tone = ['plain', 'expert', 'friendly'].includes(raw.tone) ? raw.tone : 'plain'
  return { input }
}
export function buildPlan(raw) {
  const { input } = validateForm(raw)
  if (!input) throw new TypeError('brief')
  const { audience, tone, proof, noSite, ...base } = input
  // The legacy rules engine requires a hostname even when the customer has no site.
  // Use a reserved example domain only internally. Remove its derived fields before display/export.
  const seed = input.noSite ? { ...input, url: 'https://' + offlineHost } : input
  const plan = refine(createPlan({ ...base, url: seed.url }), seed)
  if (input.noSite) {
    plan.site = null
    plan.experiment.b = plan.experiment.b.replace(/ · sharex-offline\.example$/u, '')
    for (const d of plan.drafts)
      d.body = d.body.replace(/ (?:→|·) https:\/\/sharex-offline\.example$/u, '')
    if (mentionsOfflineHost(JSON.stringify(plan))) throw new TypeError('uncleared example')
  }
  plan.workbook = { version: 2, input }
  plan.rhythm = restoreRhythm(null)
  return plan
}
export function loadPlan(text) {
  if (typeof text !== 'string' || text.length > 250000) throw new Error('size')
  const obj = JSON.parse(text)
  if (
    obj?.schema !== 1 ||
    obj?.workbook?.version !== 2 ||
    obj.mode !== 'rules_only' ||
    obj.status !== 'draft'
  )
    throw new Error('format')
  const plan = buildPlan(obj.workbook.input)
  if (obj.site !== plan.site || !Array.isArray(obj.drafts) || plan.drafts.length !== obj.drafts.length)
    throw new Error('invalid')
  for (const [i, post] of plan.drafts.entries()) {
    const old = obj.drafts[i]
    if (old?.channel !== post.channel || old?.status !== 'private_draft') throw new Error('scope')
    for (const k of ['title', 'body']) {
      const value = old[k]
      if (typeof value !== 'string' || !value.trim() || value.length > 12000 || /[<>]/.test(value))
        throw new Error('draft')
      post[k] = value
    }
  }
  if (draftBlocker(plan)) throw new Error('untrusted')
  if (obj.rhythm) plan.rhythm = restoreRhythm(obj.rhythm)
  plan.practice = practiceRows(obj.practice)
  restoreNumbers(plan, obj.review, obj.value)
  return plan
}
export function handoff(plan) {
  const t = (en, zh) => (plan.lang === 'zh' ? zh : en)
  if (draftBlocker(plan) || handoffBlocker(plan)) throw new Error('draft')
  const roles = {
    strategy: t('Strategy', '策略'),
    content: t('Content', '内容'),
    growth: t('Growth', '增长'),
    review: t('Review', '审核'),
  }
  const dates = timeline(plan, plan.rhythm)
    .map((r) =>
      [
        r.due,
        roles[r.role],
        r.done ? t('Done', '已完成') : r.blocked ? t('Blocked', '受阻') : t('Open', '待做'),
        r.milestone ? t('Milestone', '里程碑') : '',
        r.task,
      ]
        .filter(Boolean)
        .join(' · '),
    )
    .join('\n')
  const s = plan.strategy
  return [
    t('PRIVATE CAMPAIGN BRIEF', '内部发布简报'),
    plan.site || t('No website provided', '暂未提供网站'),
    plan.goal,
    t('Audience', '受众'),
    s.audience,
    t('Positioning', '定位'),
    s.positioning,
    t('Evidence to verify', '待核证据'),
    s.evidence,
    t('Question for buyers', '客户访谈问题'),
    s.objection,
    ...plan.drafts.flatMap((p) => [p.name + ' · ' + p.title, p.body, p.review]),
    t('Schedule · dates and responsible roles', '任务日程与负责岗位'),
    dates,
    t('How to evaluate', '如何衡量'),
    plan.measurement.metric,
    plan.measurement.quality,
    t(
      'Draft only. Review permission and factual claims before publishing.',
      '仅为草稿，发布前请核对授权及事实。',
    ),
  ].join('\n\n')
}
