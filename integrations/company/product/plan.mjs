// This planner reads only the brief. It never opens a URL, acquires channel permissions or writes a post.
const segments = [
  {
    id: 'studio',
    pattern:
      /\bstudio\b|video production|bilingual captions|video editing|creative agency|工作室|视频制作|短片|视频剪辑/i,
    audience: [
      'Founders preparing a product launch without an in-house creative team',
      '缺少内部创意团队、准备发布新品的创始人',
    ],
    problem: [
      'Turning an unfinished product idea into something a buyer can review',
      '买家需要看到实际交付物，团队却只有初步想法',
    ],
    evidence: [
      'Show a rights-cleared brief next to one deliverable. Label samples and state what is included in the handoff.',
      '并排展示获准使用的需求说明和一份成品。标出示例，写清交付范围。',
    ],
    hook: ['What would you hand a buyer on launch day?', '发布当天，你能给客户看什么？'],
    proof: ['A brief and its finished asset', '从需求到成品'],
  },
  {
    id: 'commerce',
    pattern: /\be-?commerce\b|\bshop\b|\bretail\b|\bskincare\b|shopify|电商|网店|零售|商品|购物/i,
    audience: [
      'First-time buyers comparing products for a specific use',
      '正为具体使用场景比较产品的首次购买者',
    ],
    problem: [
      'Making a confident choice when specifications look similar',
      '参数相近时，买家很难判断哪款合适',
    ],
    evidence: [
      'Photograph the product in use. Show scale and one limitation. Verify availability and return terms before adding them.',
      '实拍产品使用场景，标出尺寸和一项限制。先核实库存与退换规则，再写进页面。',
    ],
    hook: ['Which detail matters when you use this every day?', '每天使用时，哪个细节真正影响体验？'],
    proof: ['A side-by-side use comparison', '对比两个使用场景'],
  },
  {
    id: 'education',
    pattern: /\bcourse\b|\btutor\b|\bworkshop\b|curriculum|课程|培训|教学|辅导/i,
    audience: [
      'Learners deciding whether they are ready for a new skill',
      '想掌握新技能、正在判断自己是否适合的学习者',
    ],
    problem: [
      'Understanding the starting level and what practice looks like',
      '不知道起点要求，也不清楚怎么练习',
    ],
    evidence: [
      'Share one sample exercise, its prerequisites and a worked answer. Avoid guaranteed learning outcomes.',
      '提供一道例题、所需基础和解题过程，避免保证学习效果。',
    ],
    hook: ['Could you try a small exercise before committing?', '决定报名之前，能不能先试一道练习？'],
    proof: ['A sample exercise with an answer', '例题与演示'],
  },
  {
    id: 'saas',
    pattern:
      /\bsaas\b|\bapp\b|\bsoftware\b|\bapi\b|automation|platform|dashboard|工具|软件|平台|自动化|应用|看板/i,
    audience: [
      'Small software teams testing a new workflow before committing',
      '正在试用新工作流程的小型软件团队',
    ],
    problem: ['Finding the shortest path from signup to a useful result', '注册后不知道如何尽快得到可用成果'],
    evidence: [
      'Walk through one task with synthetic data. Show the first saved result, the setup needed and what the trial excludes.',
      '用合成数据演示一项任务，展示首个已保存成果、必要设置和试用限制。',
    ],
    hook: ['What should you be able to finish on your first visit?', '第一次使用，应该能完成什么？'],
    proof: ['A first-session walkthrough', '首次使用演示'],
  },
  {
    id: 'service',
    pattern: /\bconsult|advisory|\bagency\b|咨询|代理|顾问/i,
    audience: [
      'Owners comparing specialists for one clearly scoped project',
      '正在为具体项目筛选专业服务方的企业主',
    ],
    problem: ['Knowing what a first engagement will cover before booking', '预约前不清楚首次服务的范围'],
    evidence: [
      'Share an anonymized example of the deliverable, its exclusions and what customers must prepare.',
      '展示匿名交付样本、范围之外的事项和客户需要准备的资料。',
    ],
    hook: ['What should you expect from the first conversation?', '第一次沟通能解决什么问题？'],
    proof: ['A deliverable and its scope', '交付示例与边界'],
  },
  {
    id: 'general',
    pattern: /.*/,
    audience: [
      'People actively comparing ways to solve the problem in your brief',
      '正在比较不同解决办法的潜在用户',
    ],
    problem: ['Finding out if the offer fits a real use case', '无法判断方案是否适合自己的实际场景'],
    evidence: [
      'Show one concrete use case with a verifiable example. Include a limitation and remove unsupported claims.',
      '用可验证的示例解释一个实际场景，写明限制并移除未经证实的承诺。',
    ],
    hook: ['How would this fit into your day?', '把它放进日常工作，能解决什么问题？'],
    proof: ['One use case and its limits', '一个使用场景和适用限制'],
  },
]

const goals = [
  [
    /trial|signup|sign.up|register|试用|注册/i,
    'trial',
    ['Start a trial', '开始试用'],
    ['Distinct new trial workspaces', '新增试用工作区数'],
    ['Workspaces with a first saved result', '已保存首个成果的工作区数'],
  ],
  [
    /demo|book|appointment|consult|演示|预约|咨询/i,
    'booking',
    ['Request a demo', '预约演示'],
    ['Confirmed demo bookings', '已确认演示预约数'],
    ['Qualified demos attended', '实际参加的合格演示数'],
  ],
  [
    /renew|repeat|retain|续费|复购|留存/i,
    'return',
    ['Review renewal options', '查看续费选项'],
    ['Distinct eligible accounts renewed', '符合续费条件且已续费的账户数'],
    ['Renewals retained after refunds', '退款后仍有效的续费数'],
  ],
  [
    /sale|paid|order|purchase|subscribe|paying|付费|订单|购买|订阅|成交/i,
    'purchase',
    ['Review the offer', '查看方案'],
    ['Verified first paid orders', '核实的首次实付订单数'],
    ['Fulfilled orders net of refunds', '扣除退款后的已交付订单数'],
  ],
  [
    /.*/,
    'interest',
    ['Learn more', '了解详情'],
    ['Qualified inbound inquiries', '合格主动咨询数'],
    ['Inquiries with a confirmed next step', '已确认下一步的咨询数'],
  ],
]
const names = {
  website: ['Website', '官网'],
  linkedin: ['LinkedIn', 'LinkedIn'],
  wechat: ['WeChat Official Account', '微信公众号'],
  xiaohongshu: ['Xiaohongshu', '小红书'],
}
const rules = {
  website: [
    'Stage a private page preview. Check claims, destination and approval before release.',
    '先暂存页面预览，发布前检查事实、目标页面和审批状态。',
  ],
  linkedin: [
    'For an authorized personal profile. Review manually. No company posting or outreach.',
    '仅供获授权的个人主页人工核对。不代发公司主页或私信。',
  ],
  wechat: [
    'Use the title on the first line and the article below it. Publishing requires Official Account permissions and a permanent cover media ID. Check the result in WeChat. No personal chats or Moments.',
    '公众号图文首行填写标题，换行后填写正文。发布需公众号权限和永久封面素材 ID，请在微信核对最终结果。不支持个人聊天或朋友圈。',
  ],
  xiaohongshu: [
    'Review in the official app before any manual publishing.',
    '请在官方应用中核对后自行决定是否发布。',
  ],
}

function invalid() {
  throw new TypeError('Invalid public brief')
}
function validate(input) {
  if (
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    Object.keys(input).some((k) => !['url', 'brief', 'goal', 'channels', 'lang'].includes(k))
  )
    invalid()
  const { url, brief, goal, channels, lang } = input
  if (
    !['zh', 'en'].includes(lang) ||
    !Array.isArray(channels) ||
    !channels.length ||
    channels.length > 4 ||
    channels.some((k) => typeof k !== 'string' || !Object.hasOwn(names, k)) ||
    new Set(channels).size !== channels.length
  )
    invalid()
  if (typeof url !== 'string' || url.length > 254 || !/^https:\/\/[a-z\d.-]+\/?$/i.test(url)) invalid()
  let host
  try {
    host = new URL(url).hostname
  } catch {
    invalid()
  }
  if (
    !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(host) ||
    /\.(?:local|localhost|internal|home|lan|invalid|test|corp|onion)$/.test(host)
  )
    invalid()
  for (const [text, min, max] of [
    [brief, 8, 600],
    [goal, 2, 120],
  ]) {
    if (
      typeof text !== 'string' ||
      text.length > max ||
      text.trim().length < min ||
      !/[\p{L}]/u.test(text) ||
      /[<>@\u0000-\u0009\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]|https?:|www\.|(?:\d[ ()+.-]*){9}|(?:sk|rk|pk)[_-](?:live|test)[_-]|sk-[\w-]{8,}|(?:secret|password|token|key|密码|密钥)\s*[:=：]|bearer\s+\S+|[a-z\d_-]{32,}/iu.test(
        text,
      )
    )
      invalid()
  }
  return {
    url: 'https://' + host,
    host,
    brief: brief.trim().replace(/\s+/g, ' '),
    goal: goal.trim().replace(/\s+/g, ' '),
    channels,
    lang,
  }
}

// Four 7-day experiments, followed by a review and an explicit stop/continue decision.
function schedule(t, channels, proof, cta, metric, quality) {
  const weeks = [
    [
      ['Write one sentence for your first audience', '为首批目标用户写一句话'],
      ['List three questions a buyer must resolve', '列出购买前的三个问题'],
      ['Prepare the evidence asset', '准备证据素材'],
      ['Review claims against the supplied brief', '对照产品简介检查事实'],
      ['Check mobile layout and trial terms', '检查移动布局和试用条款'],
      ['Define a source tag for the control page', '给对照页面定义来源标签'],
      ['Check whether the baseline can be measured', '检查能否测量基线'],
    ],
    [
      ['Draft an opening about a buyer problem', '从买家问题切入写开头'],
      ['Draft an alternative opening around the evidence', '从实际证据切入写另一版开头'],
      ['Keep one CTA identical in both versions', '两版保留同一个行动按钮'],
      ['Adapt the control for the selected channel', '为所选渠道改写对照稿'],
      ['Check rights, permissions and links', '检查版权、权限和链接'],
      ['Prepare a private preview for both variants', '准备两份私密预览'],
      ['Review attributed events only if approved and available', '仅在获准且有数据时复核归因事件'],
    ],
    [
      ['Inspect friction before the primary action', '检查目标操作前的阻力'],
      ['Answer one common objection in plain language', '用通俗语言解释一个常见顾虑'],
      ['Prepare a short product walkthrough', '准备简短的产品演示'],
      ['Test the destination using synthetic inputs', '用合成输入测试落地页'],
      ['Remove unverified claims and private details', '删去未经核实的承诺和私密信息'],
      ['Check the handoff after the primary action', '检查目标操作后的交付流程'],
      ['Review follow-through among mature cohorts', '检查已满观察期的后续成果'],
    ],
    [
      ['Separate repeat visits from qualified actions', '区分重复访问和合格操作'],
      ['Draft a comparison with one limitation', '起草包含一项限制的对比说明'],
      ['Adapt the comparison to the next permitted format', '将对比说明调整为另一种获准的格式'],
      ['Review translation and local terminology', '检查翻译和本地术语'],
      ['Check cancellation and support instructions', '检查取消和支持指引'],
      ['Reconcile attributed actions with the source of truth', '对照原始记录核验归因操作'],
      ['Compare two variants only with comparable samples', '仅在样本可比时比较两版表现'],
    ],
    [
      ['Record gaps in evidence, cost and outcomes', '记录证据、成本和成果缺口'],
      ['Continue, revise or pause based on verified outcomes', '根据已核实结果选择继续、修改或暂停'],
    ],
  ]
  return weeks.flat().map((task, index) => {
    const detail = {
      3: proof,
      7: metric,
      10: cta,
      14: metric,
      18: cta,
      21: quality,
      27: metric,
      28: quality,
    }[index + 1]
    return {
      day: index + 1,
      channel: channels[index % channels.length],
      task: t(task) + (detail ? ' · ' + detail : ''),
      status: 'proposed',
    }
  })
}

export function createPlan(input) {
  const { host, url, brief, goal, channels, lang } = validate(input)
  const t = (pair) => pair[lang === 'zh' ? 1 : 0]
  const segment = segments.find((s) => s.pattern.test(brief))
  const [, goalType, action, primary, followUp] = goals.find((g) => g[0].test(goal))
  const cta = t(action),
    metric = t(primary),
    quality = t(followUp),
    proof = t(segment.proof)
  const claim = brief.split(/(?<=[。！？])|(?<=[.!?])\s+/u).filter(Boolean)[0]
  const hook = t(segment.hook)
  // Parse only explicit counts adjacent to matching units, never infer a conversion rate.
  const units = {
    booking:
      /(?:^|[^\d.,])(\d{1,6})\s*(?:qualified\s+|product\s+|次|个|场|份|有效|合格|产品|\s)*(?:demos?\b|bookings?\b|appointments?\b|演示|预约|咨询)/iu,
    trial:
      /(?:^|[^\d.,])(\d{1,6})\s*(?:new\s+|free\s+|个|次|名|新增|免费|\s)*(?:trials?\b|sign[ -]?ups?\b|registrations?\b|试用|注册)/iu,
    return: /(?:^|[^\d.,])(\d{1,6})\s*(?:次|个|名|\s)*(?:renewals?\b|续费|复购)/iu,
    purchase:
      /(?:^|[^\d.,])(\d{1,6})\s*(?:new\s+|paid\s+|次|个|名|新增|付费|\s)*(?:sales?\b|orders?\b|subscribers?\b|customers?\b|订单|订阅)/iu,
    interest: /(?:^|[^\d.,])(\d{1,6})\s*(?:qualified\s+|个|次|合格|\s)*(?:inquiries\b|leads?\b|线索)/iu,
  }
  const target = Number(goal.match(units[goalType])?.[1]) || null
  const checkpoint = target
    ? t([
        'If this is a 30-day goal, compare against ' +
          Math.ceil((target * 7) / 30) +
          ' by day 7 and ' +
          Math.ceil((target * 14) / 30) +
          ' by day 14. These are pacing targets only.',
        '如果目标周期为 30 天，第 7 天对照 ' +
          Math.ceil((target * 7) / 30) +
          '，第 14 天对照 ' +
          Math.ceil((target * 14) / 30) +
          '。仅为进度参考。',
      ])
    : null
  const drafts = channels.map((key) => {
    const title = {
      website: host + ' · ' + proof,
      linkedin: hook,
      wechat: proof,
      xiaohongshu: hook,
    }[key]
    const body = {
      website: [claim, cta],
      linkedin: [claim, cta + ' → ' + url],
      wechat: [hook, claim, cta + ' · ' + url],
      xiaohongshu: [claim, cta],
    }[key].join('\n\n')
    return { channel: key, name: t(names[key]), title, body, review: t(rules[key]), status: 'private_draft' }
  })
  return {
    schema: 1,
    mode: 'rules_only',
    status: 'draft',
    lang,
    site: url,
    goal,
    goalType,
    segment: segment.id,
    strategy: {
      audience: t(segment.audience),
      problem: t(segment.problem),
      evidence: t(segment.evidence),
      cta,
    },
    experiment: {
      a: hook,
      b: proof + ' · ' + host,
      test: t([
        'Change only the headline. Keep the audience, channel, timing and CTA comparable.',
        '只改变标题，保持目标用户、渠道、时段和行动按钮可比。',
      ]),
      decision: t([
        'Use existing authorized aggregates. If evidence is absent or samples differ, leave the outcome unknown.',
        '仅使用现有获准汇总。缺少证据或样本不可比时，结果保持未知。',
      ]),
    },
    measurement: {
      metric,
      quality,
      source: t([
        'Compare attributed actions with confirmed records. Clicks may repeat. Exclude internal checks, test orders and self-purchases.',
        '对照已确认记录核验归因操作。点击可能重复，排除内部验收、测试订单和自购。',
      ]),
      value: null,
      qualityValue: null,
      target,
      checkpoint,
    },
    drafts,
    schedule: schedule(t, channels, proof, cta, metric, quality),
    notice: t([
      'Based only on supplied text. No website was fetched, model invoked, tracking enabled or content sent.',
      '只根据输入文字生成。未抓取网站、调用模型、开启追踪或发送内容。',
    ]),
  }
}
