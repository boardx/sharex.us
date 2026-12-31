// Local editorial pass over the planner's existing draft. No network, persistence or publication.
import { createPlan } from './plan.mjs'

// Treat optional context like the base brief. It is never HTML, instructions or a URL.
function publicField(value) {
  if (value == null || value === '') return ''
  if (
    typeof value !== 'string' ||
    value.length > 600 ||
    /[<>@\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]|https?:|www\.|(?:\d[ ()+.-]*){9}|(?:sk|rk|pk)[_-](?:live|test)[_-]|sk-[\w-]{8,}|(?:secret|password|token|key|密码|密钥)\s*[:=：]|bearer\s+\S+|[a-z\d_-]{32,}/iu.test(
      value,
    )
  )
    throw new TypeError('Invalid public context')
  return value.trim().replace(/\s+/gu, ' ')
}

function namedAudience(brief) {
  // Only lift explicit beneficiary phrases with people/organization nouns.
  const en =
    /\b(?:for|helps?)\s+((?:(?!(?:to|who|that|with|and|for)\b)[\p{L}&-]+\s+){0,6}?(?:founders?|team leads?|teams?|owners?|managers?|directors?|leaders?|developers?|designers?|editors?|researchers?|shoppers?|agenc(?:y|ies)|operators?|analysts?|consultants?|teachers?|students?|parents?|businesses|creators?|buyers?|marketers?|studios?|retailers?|manufacturers?|companies))\b/iu
  const zh =
    /(?:专为|服务于?|面向|帮助|适合|为|仅供)([\p{Script=Han}A-Za-z ]{0,14}?(?:创业者|团队|创始人|负责人|工作室|创作者|设计师|研究员|开发者|运营人员|营销人员|老师|学生|商家|公司|企业|店主|顾问|经理))/u
  return (brief.match(en)?.[1] || brief.match(zh)?.[1] || '').trim()
}

function productType(brief) {
  const first = brief.split(/[。！？.!?]/u)[0]
  // An audience of software founders does not make a film studio a software vendor.
  if (/^(?:we|i)\s+(?:turn|edit|cut|transform|produce|make)\b[^.!?]{0,88}\b(?:launch films?|product films?|launch videos?|product videos?|video trailers?|demo reels?)\b/iu.test(first)) return 'studio'
  // A consultancy's clients may sell software. Classify the supplier, not the client.
  if (
    /^(?:(?:our|the|a|an)\s+)?(?:[\w-]+\s+){0,3}consulting (?:team|firm|practice|agency)\s+(?:helps?|advises?|works?|offers?|provides?|supports?|serves?)\b/iu.test(
      first,
    )
  )
    return 'service'
  if (
    /\b(?:layout|design|research|process|discovery|strategy) workshops?\b|(?:研究|诊断|策略|设计)工作坊|\badvisory\b|咨询团队/iu.test(
      first,
    )
  )
    return 'service'
  if (
    /\b(?:signup pages?|data migrations?|summarizes meeting|debug software)\b|报名页|数据迁移|会议摘要工具/iu.test(
      first,
    )
  )
    return 'saas'
  if (
    /^(?:we (?:build|make|offer)|our|the|a|an)\s+(?:[\w-]+\s+){0,4}(?:software|app|api|platform|dashboard)\s+(?:for|helps|lets|turns)\b|^(?:专?为|面向).{1,20}?(?:提供|开发).{0,12}(?:软件|应用|平台)/iu.test(
      first,
    )
  )
    return 'saas'
  return null
}
const categoryBrief = { studio: 'Video production studio', saas: 'Public software product', service: 'Consulting services' }

function basePlan(input, goal, brief = input.brief) {
  return createPlan({ url: input.url, brief, goal, lang: input.lang, channels: input.channels })
}

// Questions are research prompts. They are never attributed to actual customers.
const questions = {
  studio: [
    'Which files would you need at handoff, and how many revision rounds would you expect?',
    '交付时需要哪些文件？通常希望保留几轮修改？',
  ],
  saas: [
    'Which setup step would hold up a first run with your own workflow?',
    '用现有流程试跑一次，哪一步配置最容易卡住？',
  ],
  commerce: [
    'What would you check in person before choosing between similar items?',
    '在两件相似商品之间选择时，你会现场核对什么？',
  ],
  education: [
    'What would you need to know before starting the first exercise?',
    '动手做第一道练习前，你想先确认哪些基础要求？',
  ],
  service: [
    'What must the first engagement deliver, and what could wait?',
    '第一次合作必须交付什么？哪些部分可以留到下一次？',
  ],
  general: [
    'What would you need to see to change the way you handle this today?',
    '看到什么具体结果，你才愿意改变现在的做法？',
  ],
}

function sentences(brief) {
  return brief
    .trim()
    .replace(/\s+/gu, ' ')
    .split(/(?<=[。！？])|(?<=[.!?])\s+/u)
    .filter(Boolean)
}
const restriction = (s) =>
  /\b(?:only|except|including|includes?|excluding|excludes?|excluded|required|pending|limited to|not|without|requires?|separately|up to|doesn.t|cannot)\b|仅|暂不|不含|不包括|不支持|需要|不提供|另计|只限|限于|最多|只支持|不会|尚未|须|不执行|暂无|尚无|包含/iu.test(
    s,
  )
const concise = (s) => s.replace(/[。.!！?？]+$/u, '').trim()
function positioning(fact, audience, t) {
  if (!audience || fact.toLowerCase().includes(audience.toLowerCase())) return fact
  return t(audience + ' — ' + fact, '面向' + concise(audience) + '，' + fact)
}

const goalNames = {
  trial: 'trials',
  booking: 'demos',
  purchase: 'paid orders',
  return: 'renewals',
  interest: 'qualified leads',
}
function classify(goal, english) {
  // Only count destinations in an explicit "from … to …" funnel.
  if (english && /^(?:do not|don['’]t|no|not|exclude|ignore)\b/iu.test(goal.trim()))
    return ['interest', null, 'excluded']
  const positive = english ? goal.split(/\s+(?:not|rather than|instead of)\s+/iu)[0] : goal
  // Preserve a purpose or noun complement ("subscribers to our list") after the count.
  const destination = positive
    .split(/\s+into\s+|\s+to\s+(?=\d|(?:(?:our|my|the)\s+)?first\b)|转(?:为|成|化为)|→|->/iu)
    .at(-1)
  if (english && !/\b(?:paid|paying|renewals?|newsletter|trials?)\b/iu.test(destination)) {
    const free = /(?:^|[^\d.,])(\d{1,6})\s+(?:new\s+)?free\s+(?:registrations?|sign[ -]?ups?)\b/iu.exec(
      destination,
    )
    if (free) return ['trial', Number(free[1]), 'registration']
    const call =
      /(?:^|[^\d.,])(\d{1,6})\s+(?:(?:qualified|new|initial|free)\s+)?(discovery calls?|strategy calls?|consultations?)\b/iu.exec(
        destination,
      )
    if (call) return ['booking', Number(call[1]), call[2].toLowerCase().replace(/s$/u, '')]
  }
  const registrations = /(?:^|[^\d.,])(\d{1,6})\s*(?:new\s+)?registrations?\b/iu.exec(destination)
  if (registrations && !/trial|paid|newsletter|renewa/iu.test(destination))
    return ['trial', Number(registrations[1])]
  const leads =
    /(?:^|[^\d.,])(\d{1,6})\s*(?:条|份|个|名|位|家)\s*(?:合格|有效|新增)?(?:客户)?线索/u.exec(
      destination,
    )
  if (leads) return ['interest', Number(leads[1])]
  const orders = /(?:^|[^\d.,])(\d{1,6})\s*(?:笔|份|张)\s*(?:有效|新|实付|付费)?订单/u.exec(destination)
  if (orders) return ['purchase', Number(orders[1])]
  const renew =
    /(?:^|[^\d.,])(\d{1,6})\s*(?:(?:annual|paid|subscription|contract)\s+)*(?:renewals?\b|(?:个|次|笔|家|位)?(?:客户|合约|合同)?(?:续费|续约))/iu.exec(
      destination,
    )
  if (renew) return ['return', Number(renew[1])]
  if (english) {
    // Only an explicit paid qualifier makes a newsletter a revenue goal.
    // A singular "first customer" supplies a count. Plurals do not.
    const customers =
      /(?:^|[^\d.,])(\d{1,6})\s+(?:(?:first(?:[- ]time)?|new)\s+)?(?:paid|paying)\s+customers?\b/iu.exec(
        destination,
      )
    if (customers) return ['purchase', Number(customers[1]), 'customer']
    if (/\bfirst (?:paid|paying) customer\b/iu.test(destination)) return ['purchase', 1, 'customer']
    const paidMail =
      /\b(?:paid|paying)\s+(?:e-?mail\s+)?(?:newsletter\s+)?(?:subscribers?|subscriptions?)\b/iu
    if (paidMail.test(destination)) {
      const n = destination.match(
        /(?:^|[^\d.,])(\d{1,6})\s+(?:new\s+)?(?:paid|paying)\s+(?:e-?mail\s+)?(?:newsletter\s+)?(?:subscribers?|subscriptions?)\b/iu,
      )
      return ['purchase', n ? Number(n[1]) : null, 'subscription']
    }
    if (/\be-?mail\s+(?:subscribers?|subscriptions?|sign[ -]?ups?)\b/iu.test(destination)) {
      const n = destination.match(
        /(?:^|[^\d.,])(\d{1,6})\s+(?:(?:new|free|confirmed)\s+){0,2}e-?mail\s+(?:subscribers?|subscriptions?|sign[ -]?ups?)\b/iu,
      )
      return ['newsletter', n ? Number(n[1]) : null, 'email']
    }
  }
  if (
    /newsletter\s+(?:subscribers?|signups?|subscriptions?)|(?:简报|周报|邮件)订阅/iu.test(destination)
  ) {
    const n = destination.match(
      /(?:^|[^\d.,])(\d{1,6})\s*(?:new\s+|个|位|名)?(?:newsletter|简报|周报|邮件)/iu,
    )
    return ['newsletter', n ? Number(n[1]) : null]
  }
  const paid =
    /(?:^|[^\d.,])(\d{1,6})\s*(?:new\s+)?(?:paid|paying)\s+(?:accounts?|subscriptions?|plans?|customers?|subscribers?|orders?|users?)\b|(?:^|[^\d.,])(\d{1,6})\s*[个笔位名家单]?\s*(?:实付|付费|付款)(?:客户|用户|订阅|订单|会员|账户)?/iu.exec(
      destination,
    )
  if (paid) return ['purchase', Number(paid[1] || paid[2])]
  return null
}
function goalUpdate(plan, input, kind, n, type) {
  const goal = (n > 0 ? n + ' ' : '') + goalNames[kind]
  const next = basePlan(input, goal, categoryBrief[type] || input.brief)
  plan.goalType = next.goalType
  plan.strategy.cta = next.strategy.cta
  plan.measurement = next.measurement
  plan.schedule = next.schedule
}

function newsletter(plan, t, label) {
  const email = label === 'email'
  const primary = email
    ? 'Distinct confirmed email subscriptions'
    : t('Distinct confirmed newsletter subscriptions', '确认订阅简报的人数（去重）')
  const follow = t('Subscriptions still active after opt-outs', '扣除取消订阅后仍有效的订阅数')
  const cta = email ? 'Subscribe to email updates' : t('Preview the newsletter', '预览简报')
  syncTerms(plan, cta, primary, follow)
  if (plan.lang === 'en') {
    plan.schedule[4].task = 'Check the consent form and confirmation on mobile'
    plan.schedule[25].task = 'Check the unsubscribe link and support instructions'
  }
  plan.measurement.source = t(
    'Count only separately confirmed opt-ins. Exclude test addresses and withdrawals.',
    '仅统计独立确认的自愿订阅。排除测试地址和已撤回的授权。',
  )
}

function firstPayments(plan, label) {
  const customers = label === 'customer'
  syncTerms(
    plan,
    plan.strategy.cta,
    customers ? 'Verified first-time paying customers' : 'Verified new paid subscriptions',
    customers
      ? 'First-time customers retained after refunds'
      : 'Active paid subscriptions after refunds',
  )
  plan.measurement.source = customers
    ? 'Count each customer once after a verified first payment. Exclude repeat orders, test transactions and self-purchases.'
    : 'Count each new subscription once after a verified payment. Exclude renewals, test transactions and self-purchases.'
  plan.schedule[4].task = 'Check the price and payment terms on mobile'
}

function checkTarget(m, goal) {
  if (/(?:^|\s)[\-−]\s*\d|\d+\s*(?:to|至|到|~|[-–—])\s*\d+/iu.test(goal)) m.target = null
  if (
    !m.target ||
    /\b(?:daily|weekly|quarterly|annually)|\b(?:per|a|each)\s+(?:week|day|quarter|year)|(?:每天|每日|每周|每季|每年|本周|下周|本季度)/iu.test(
      goal,
    )
  )
    m.checkpoint = null
}

const headlines = {
  studio: ['From the first brief to final delivery', '从第一次沟通到成品交接'],
  saas: ['Try one real task from start to finish', '从头到尾，试一件你每天都做的事'],
  commerce: ['Choose for the way you’ll use it', '按你的使用场景来选'],
  service: ['Know what your first project will cover', '先弄清第一次合作能交付什么'],
  education: ['A closer look at your first exercise', '先看第一道练习'],
  general: ['Find a fit for your next project', '下一次尝试，从实际需求开始'],
}
function headline(plan, brief, t) {
  const sentence = concise(sentences(brief)[0])
  const en = sentence.match(/\bturns?\s+([^.,!?]{2,30}?)\s+into\s+([^.,!?]{2,32}?)(?:\s+for\s+.+)?$/i)
  const zh = sentence.match(/[把将]([^，。]{2,14}?)(?:制作成|转换成|变成|转成)([^，。]{2,14})/u)
  if (en && plan.lang === 'en') return 'Turn ' + en[1] + ' into ' + en[2]
  if (zh && plan.lang === 'zh') return '从' + zh[1] + '到' + zh[2]
  return t(...headlines[plan.segment])
}
function writeDrafts(plan, input, t, editorial) {
  const { lines, withheld, internal, fact } = editorial
  const { cta, objection } = plan.strategy
  const paragraphs = (...items) => items.filter(Boolean).join('\n\n')
  const tip = t(...tips[plan.segment])
  const expert = input.tone === 'expert'
  const framing = angle(plan.segment, t, input.tone)
  for (const d of plan.drafts) {
    if (d.channel === 'xiaohongshu') {
      const [heading, ...items] = t(...lists[plan.segment])
      d.title = heading
      const list = items.map((text) => '☐ ' + text).join('\n')
      const signoff = t('Save this checklist for your next review.', '保存这份清单，下次对照着看。')
      d.body = expert
        ? paragraphs(list, fact, signoff)
        : paragraphs(input.tone === 'friendly' ? t(...leads[plan.segment]) : '', fact, list, signoff)
    }
    if (d.channel === 'wechat') {
      d.title = t('A practical guide · ', '实用指南｜') + t(...headlines[plan.segment])
      d.body = paragraphs(
        framing || t(...leads[plan.segment]),
        fact,
        t('A short exercise', '动手试一试') + '\n' + tip,
        t('One question before you decide', '决定之前，问自己一个问题') + '\n' + objection,
        cta + ' · ' + plan.site,
      )
    }
    if (d.channel === 'linkedin') {
      const direct = input.lang === 'en' && input.channels.length === 1 && /^we turn /i.test(lines[0])
      const suggested = direct && headline(plan, lines[0], t)
      d.title = suggested && suggested.startsWith('Turn ') ? suggested : plan.experiment.a
      d.body = paragraphs(
        framing || objection,
        expert ? fact : tip,
        expert ? tip : fact,
        cta + ' → ' + plan.site,
      )
    }
    if (d.channel === 'website') {
      d.title = headline(plan, lines[0], t)
      d.body = paragraphs(fact, framing || objection, cta)
    }
    if (withheld)
      d.review +=
        ' ' +
        t(
          'A sentence containing an absolute claim was withheld. Verify the draft against the original brief.',
          '包含绝对化承诺的句子暂未采用，请对照原始简介核实。',
        )
    if (internal)
      d.review +=
        ' ' +
        t(
          'A possible budget or internal note was omitted. Check the remaining copy before sharing.',
          '已移除可能涉及预算或内部说明的句子，请核对剩余内容。',
        )
    d.alternatives = alternatives(d, plan, t)
  }
}

const tips = {
  studio: [
    'Pick one scene and mark the exact frame where a viewer should understand the product. Ask a colleague to watch it without narration.',
    '挑一个镜头，标出观众应该看懂产品的那一帧。关掉旁白，请同事看一遍。',
  ],
  saas: [
    'Choose a task you already do each week. Run it on sample data and note every place you have to ask for help.',
    '找一项每周都做的任务，用样例数据跑一遍，记下每次需要别人帮忙的地方。',
  ],
  commerce: [
    'Compare two options in the same setting. Measure the one detail that would send you back to the store.',
    '把两个选项放在同一使用场景中，量一量最可能让你退换货的那个细节。',
  ],
  service: [
    'Before the first call, write down one decision the work needs to support. Ask what you can expect to review at handoff.',
    '第一次沟通前，写下这次合作要帮你做的一个决定，再确认交接时能看到什么。',
  ],
  education: [
    'Try one exercise without looking at the answer. The first point where you get stuck tells you what to ask about.',
    '不看答案先做一道练习，第一次卡住的地方就是最值得问的问题。',
  ],
  general: [
    'Think of the last time this came up. What took the most effort, and what would make a second attempt easier?',
    '回想上一次遇到这种情况，哪一步最费力？下次怎样能轻松一点？',
  ],
}

const leads = {
  studio: [
    'If someone skips the voice-over, can they still tell what changed on screen?',
    '如果观众没听旁白，单看画面能知道发生了什么变化吗？',
  ],
  saas: [
    'A tour can show every button. A single saved result tells you where the real work starts.',
    '跟着演示可以看遍每个按钮。自己保存一份结果，才知道实际会在哪一步停下。',
  ],
  commerce: [
    'Two items can look alike on the shelf and feel very different at home.',
    '货架上看起来差不多的两样东西，带回家用起来可能很不一样。',
  ],
  service: [
    'Two proposals can use the same words for very different deliverables.',
    '两份提案可能用了同一个词，最后交到手里的东西却很不一样。',
  ],
  education: [
    'A course outline lists the topics. The first exercise shows what you will actually be asked to do.',
    '大纲列出要学的主题，第一道练习更能说明你具体需要做什么。',
  ],
  general: [
    'A promising idea is easier to assess when you can picture where you would use it.',
    '要判断一个想法是否适合自己，可以先想想会在哪个场景用它。',
  ],
}

const lists = {
  studio: [
    [
      'Before the final cut',
      'Can you follow the key action with the sound off?',
      'Is the text readable on a phone?',
      'Is everyone reviewing the same version?',
    ],
    [
      '成片交付前的三项检查',
      '关掉声音，还能看懂关键操作吗？',
      '在手机上能读清画面中的文字吗？',
      '大家审核的是同一个版本吗？',
    ],
  ],
  saas: [
    [
      'Three checks for a new tool',
      'Can you start from a blank project?',
      'Can you finish one task?',
      'Can you reopen the result?',
    ],
    ['试新工具先看这三点', '能从空项目开始吗？', '能完成一项任务吗？', '能重新打开保存的结果吗？'],
  ],
  commerce: [
    [
      'Before you buy',
      'Does it fit the space you have?',
      'Can you use it comfortably?',
      'Have you checked the return conditions?',
    ],
    ['下单前的三个小问题', '尺寸适合家里的空间吗？', '经常使用会顺手吗？', '看过退换条件了吗？'],
  ],
  service: [
    [
      'A first project checklist',
      'What should you bring?',
      'What will you receive?',
      'Which revisions are included?',
    ],
    ['第一次合作先确认三件事', '自己要准备什么？', '最终会收到什么？', '哪些修改包含在内？'],
  ],
  education: [
    [
      'Try a lesson first',
      'Can you follow the instructions?',
      'Do you have the tools?',
      'Can you check your answer?',
    ],
    ['选课前试一题', '题目要求看得懂吗？', '手边有需要的工具吗？', '做完可以核对答案吗？'],
  ],
  general: [
    [
      'Three questions to save',
      'Where would you use it?',
      'What would change?',
      'Which limit would rule it out?',
    ],
    ['决定前的三个问题', '在哪个场合能用到？', '它能改变哪一步？', '什么限制会让人放弃？'],
  ],
}

function alternatives(d, plan, t) {
  const [checklist, query, second] = t(...lists[plan.segment])
  const practical = t(...headlines[plan.segment])
  const options = {
    website: [plan.experiment.a, checklist],
    linkedin: [query, practical],
    wechat: [second, plan.experiment.a],
    xiaohongshu: [query, t('Three things to check first', '先核对这三件事')],
  }[d.channel]
  return [...new Set([...options, practical, second])].filter((s) => s !== d.title).slice(0, 2)
}

function angle(segment, t, tone) {
  const [heading, question, second] = t(...lists[segment])
  if (tone === 'expert') return t('A useful acceptance test', '建议的验收要点') + ' · ' + question
  if (tone === 'friendly') return t('Try asking a teammate', '不妨和同伴一起想想') + ' — ' + second
  return ''
}

function editorialFacts(brief, t) {
  const claims =
    /\b(?:guaranteed|guarantees|risk[- ]free|number one|world['’]s best|always succeeds?)\b|100\s*[%％]|绝对安全|保证成功|全球第一|零风险|稳赚|百分之百/iu
  const notes =
    /\bbudget(?:s|ed)?\b|\b(?:internal only|internal (?:note|target)|do not publish|must be stated)\b|预算|内部(?:目标|资料|备注)|请勿公开|团队每日预计|团队每天预计|^文案(?:必须|需要|应当)/iu
  const all = sentences(brief)
  const original = all
    .map((s) =>
      s.replace(/[，,]\s*文案(?:必须|需要|应当)(?:注明|标注|说明|写明)[^，,。！？]*([。！？]?)$/u, '$1'),
    )
    .filter((s) => !notes.test(s))
  const clean = original.filter((s) => !claims.test(s))
  // Do not silently drop a qualifier just because it contains a flagged term.
  if (!clean.length || original.some((s) => restriction(s) && claims.test(s)))
    throw new TypeError('Check claims in public brief')
  const fact = [...new Set([...clean.slice(0, 2), ...clean.filter(restriction)])].join(t(' ', ''))
  return {
    lines: clean,
    fact,
    withheld: original.length !== clean.length,
    internal: original.join('') !== all.join(''),
  }
}

function syncTerms(plan, cta, primary = plan.measurement.metric, quality = plan.measurement.quality) {
  for (const item of plan.schedule)
    item.task = item.task
      .replace(plan.measurement.metric, primary)
      .replace(plan.measurement.quality, quality)
      .replace(plan.strategy.cta, cta)
  plan.strategy.cta = cta
  Object.assign(plan.measurement, { metric: primary, quality })
}

function checkOffer(plan, brief, t, label) {
  if (
    plan.goalType === 'trial' &&
    /\bsign[ -]?ups?\b|\bregistrations?\b|注册/iu.test(plan.goal) &&
    (label === 'registration' || !/试用|\btrials?\b/iu.test(plan.goal))
  ) {
    syncTerms(
      plan,
      t('Sign up', '注册'),
      t('Distinct confirmed registrations', '去重后的已确认注册数'),
      t('Registrations with a first completed task', '已完成首项任务的注册数'),
    )
    if (plan.lang === 'en') plan.schedule[4].task = 'Check the sign-up form and confirmation on mobile'
  }
  if (
    plan.goalType === 'trial' &&
    /invitation|invite[- ]only|invited|no (free )?trial|trial (?:is )?(?:unavailable|closed)|申请|受邀|邀请制|不提供试用|仅限|不可试用/iu.test(
      brief,
    )
  )
    syncTerms(plan, t('Check trial eligibility', '核对试用资格'))
  if (plan.goalType === 'booking' && label) {
    syncTerms(plan, 'Book a ' + label, 'Confirmed ' + label + 's', 'Completed ' + label + 's')
    plan.schedule[4].task = 'Check the booking form and time zone on mobile'
    plan.measurement.source =
      'Count confirmed bookings once. Exclude test bookings and cancellations. Track attendance separately.'
  } else if (
    plan.goalType === 'booking' &&
    /open day|open house|reservations?|event|webinar|体验日|开放日|活动|研讨会|展会/iu.test(brief) &&
    !/demo|演示/i.test(plan.goal)
  )
    syncTerms(
      plan,
      t('Request a reservation', '预约活动席位'),
      t('Confirmed event reservations', '已确认的活动预约数'),
      t('Verified event attendance', '已核对的活动到场人数'),
    )
}

export function refine(plan, input) {
  const t = (en, zh) => (plan.lang === 'zh' ? zh : en)
  const editorial = editorialFacts(input.brief, t)
  if (editorial.withheld || editorial.internal) {
    input = { ...input, brief: editorial.lines.join(t(' ', '')) }
    const revised = basePlan(input, input.goal)
    plan.segment = revised.segment
    plan.strategy = revised.strategy
    plan.experiment = revised.experiment
    plan.schedule = revised.schedule
  }
  const type = productType(input.brief)
  if (type && plan.segment !== type) {
    const revised = basePlan(input, input.goal, categoryBrief[type])
    plan.segment = revised.segment
    plan.strategy = revised.strategy
    plan.experiment = revised.experiment
    plan.schedule = revised.schedule
  }
  const specified = publicField(input.audience) || namedAudience(input.brief)
  if (specified) plan.strategy.audience = specified
  const supplied = publicField(input.proof)
  if (supplied)
    plan.strategy.evidence =
      t(
        'Proposed exhibit “' + supplied + '” — verify the source, date and permission before sharing. ',
        '待核素材「' + supplied + '」。公开前核对来源、日期和使用授权。',
      ) + plan.strategy.evidence
  plan.strategy.objection = t(...questions[plan.segment])
  plan.strategy.positioning = positioning(editorial.fact, specified, t)
  const outcome = classify(input.goal, plan.lang === 'en')
  if (outcome) {
    const [kind, n, label] = outcome
    goalUpdate(plan, input, kind === 'newsletter' ? 'interest' : kind, n, type)
    if (kind === 'newsletter') newsletter(plan, t, label)
    if (label === 'customer' || label === 'subscription') firstPayments(plan, label)
    if (label === 'excluded') {
      syncTerms(plan, 'Learn more', 'Outcome to confirm', 'Follow-up to confirm')
      plan.measurement.source = 'Enter a positive goal before counting results.'
    }
  }
  checkOffer(plan, input.brief, t, outcome?.[2])
  checkTarget(plan.measurement, input.goal)
  plan.schedule[0].task += ' · ' + plan.strategy.audience
  if (supplied)
    plan.schedule[2].task =
      t('Check permission for the proposed exhibit', '确认待核素材的公开授权') + ' · ' + supplied
  plan.schedule[15].task =
    t(
      'Test this question with a buyer before drafting your answer',
      '先向买家验证这个问题，再准备回答',
    ) +
    ' · ' +
    plan.strategy.objection
  writeDrafts(plan, input, t, editorial)
  return plan
}
