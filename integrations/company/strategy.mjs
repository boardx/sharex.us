// A deterministic planner for ShareX's own subscription funnel. No customer text,
// outbound capabilities, channel approvals, or spend decisions enter the plan.
import { businessGoal } from './evidence.mjs'

const DAY = 86_400_000
const WEEK = 7 * DAY
const modes = ['live', 'historical', 'simulation']
const fields = [
  'requests',
  'clicks',
  'signups',
  'siteSignups',
  'trials',
  'drafts',
  'paid',
  'delivered',
  'renewals',
  'refunds',
  'tickets',
  'verifiedCashCents',
]

// Product-fit priors, not measured market rankings. Make one change per experiment,
// keeping the audience and landing page fixed as in team strategy #101/#102/#110.
const segments = {
  studio: ['小型 AI 工作室', '独立制作双语发布内容，先验证两份私稿的交接。'],
  founder: ['独立软件创始人', '每次版本更新对应同一产品页和一个试用入口。'],
  api: ['Agent 工作流开发者', '需要可核对的草稿接口和授权状态，付费权限单独验证。'],
}
const plays = {
  acquisition: {
    order: ['founder', 'studio', 'api'],
    metric: 'siteSignups',
    control: '保留官网现有入口和落地页。',
    variants: [
      [
        '说明一次更新如何变成两份私稿能增加官网归因注册。',
        '为官网起草一个双语产品更新示例，保留原试用链接。',
      ],
      ['先说明无需绑卡能减少注册犹豫。', '只改注册按钮旁的免卡说明，保留原试用链接。'],
    ],
  },
  activation: {
    order: ['studio', 'founder', 'api'],
    metric: 'drafts',
    control: '保留空白编辑器与原有首稿入口。',
    variants: [
      [
        '提供可编辑的工作室示例能帮助试用者保存首稿。',
        '在隔离试用中验证插入示例、编辑、私密保存和刷新读回。',
      ],
      ['先解释正文输入框能减少空白保存失败。', '保留原编辑器，只在正文为空时定位并提示填写。'],
    ],
  },
  checkout: {
    order: ['studio', 'api', 'founder'],
    metric: 'paid',
    control: '保留三个现有月费方案与价格。',
    variants: [
      [
        '在保存私稿后解释试用与付费能力有助于选择方案。',
        '在合成试用中核对免卡期限、月费、续订和未付款状态。',
      ],
      ['按使用量解释原价套餐能减少误选。', '只提供本地用量试算，核对价格与权限，不创建结账会话。'],
    ],
  },
  delivery: {
    order: ['studio', 'api', 'founder'],
    metric: 'delivered',
    control: '保留订单与原交付回执。',
    variants: [
      ['比对付款和权益读回能暴露未完成的交付。', '离线检查交付证据缺口，区分权益开通、草稿和实际交付。'],
      ['明确未确认状态有助于避免重复交付。', '模拟响应丢失，确认只读复核先于重试。'],
    ],
  },
  retention: {
    order: ['studio', 'founder', 'api'],
    metric: 'renewals',
    control: '保留回访时的普通草稿列表。',
    variants: [
      ['从私稿开始第二次创作有助于回访。', '模拟回访，在保留原稿的前提下验证独立跟进草稿。'],
      ['展示上次内容带来的结果有助于续订评估。', '为回访页起草点击、试用和付费分列的复盘，不发送提醒。'],
    ],
  },
  reconcile: {
    order: [],
    metric: 'verifiedCashCents',
    control: '冻结增长假设与收入推断。',
    variants: [
      ['核对来源、时段和计数口径后才能继续决策。', '仅检查已有聚合证据，保留未知，不重试支付或交付。'],
    ],
  },
}

function timestamp(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(iso)) return NaN
  const ms = Date.parse(iso)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 19) === iso.slice(0, 19) ? ms : NaN
}
function invalid(s) {
  if (
    (s.project_id != null && s.project_id !== 'sharex') ||
    !modes.includes(s.mode) ||
    !Number.isFinite(timestamp(s.asOf))
  )
    return true
  if (fields.some((k) => s[k] != null && !(Number.isSafeInteger(s[k]) && s[k] >= 0))) return true
  // Only compare nested sets with identical scope. Clicks are events. Drafts
  // count workspaces with content in the same trial cohort, not all posts.
  return [
    ['siteSignups', 'signups'],
    ['trials', 'signups'],
    ['drafts', 'trials'],
    ['paid', 'signups'],
    ['renewals', 'paid'],
  ].some(([part, total]) => s[part] != null && s[total] != null && s[part] > s[total])
}

function diagnose(s, bad) {
  if (bad)
    return [
      'reconcile',
      '来源、时点或计数不一致，暂停判断。',
      'Invalid source, date or count. Hold inference.',
    ]
  if (s.paid == null || s.signups == null)
    return ['reconcile', '注册或付款计数未知。', 'Registration or payment count is missing.']
  if (s.refunds > 0) return ['reconcile', '先核对退款范围和净收款。', 'Review refund scope and net receipts.']
  if (s.paid > 0) {
    if (!(s.verifiedCashCents > 0))
      return ['reconcile', '工作区首付标记缺少正额实收证据。', 'Payment flags need positive cash evidence.']
    if (!(s.delivered >= s.paid))
      return [
        'delivery',
        '有实收记录，仍需逐项核实自主交付。',
        'Recorded cash requires independent fulfillment checks.',
      ]
    return [
      'retention',
      '付款与交付均有记录，核实重叠客户和续订。',
      'Match paid and delivered cohorts before reviewing renewals.',
    ]
  }
  if (s.verifiedCashCents > 0)
    return [
      'reconcile',
      '正额实收与零付款计数冲突。',
      'Positive receipts conflict with zero paid workspaces.',
    ]
  if (!s.signups)
    return [
      'acquisition',
      '没有注册记录，页面请求不能视为独立客户。',
      'No signups observed. Requests can repeat.',
    ]
  if (s.trials == null || s.drafts == null || !s.trials)
    return [
      'reconcile',
      '需核对同一试用组的首稿人数。',
      'Check draft adoption within a comparable trial cohort.',
    ]
  if (!s.drafts)
    return [
      'activation',
      '试用组尚未保存首稿，原因待验证。',
      'The trial cohort has no saved drafts. The cause is unknown.',
    ]
  return [
    'checkout',
    '已有试用内容，尚无付费记录。',
    'Trial content exists without a recorded first payment.',
  ]
}

// No automatic rollout: pre/post aggregates cannot attribute causal lift.
// A review is tied to evidence time, never the number of scheduler ticks.
function learn(s, history, focus, at) {
  const play = plays[focus]
  const result = { decision: 'baseline', variant: 0, startedAt: at, delta: null }
  if (focus === 'reconcile') return { ...result, decision: 'hold' }
  const prior = history
    .filter(
      ({ snapshot: p, strategy: r }) =>
        p &&
        r &&
        p.mode === s.mode &&
        !invalid(p) &&
        timestamp(p.asOf) < at &&
        r.mode === s.mode &&
        r.asOf === p.asOf,
    )
    .sort((a, b) => timestamp(b.snapshot.asOf) - timestamp(a.snapshot.asOf))
  if (!prior.length) return result
  // A different bottleneck ends the comparison window. Do not revive an old
  // experiment if a later snapshot returns to that previous focus.
  if (prior[0].strategy.focus !== focus) return { ...result, decision: 'reprioritize' }
  const latest = prior[0].strategy.experiment
  if (!latest) return result
  const variant = play.variants.findIndex((_, i) => latest.id === focus + '-' + (i + 1))
  if (variant < 0) return result
  if (prior[0].strategy.learning?.decision === 'pause') return { ...result, decision: 'pause', variant }
  const start = timestamp(latest.startedAt)
  if (prior.some((x) => timestamp(x.snapshot.asOf) >= start && x.strategy.focus !== focus))
    return { ...result, decision: 'reset-baseline' }
  const baseline = prior.find(
    (x) => timestamp(x.snapshot.asOf) === start && x.strategy.experiment?.id === latest.id,
  )?.snapshot
  if (!baseline) return { ...result, decision: 'reset-baseline', variant }
  const key = play.metric
  if (s[key] == null || baseline[key] == null) return { ...result, decision: 'insufficient', variant }
  const delta = s[key] - baseline[key]
  if (at - start < WEEK) return { decision: 'observe', variant, startedAt: start, delta }
  // 20 is the pilot's operational review floor (docs/growth.md), not statistical significance.
  // No tracking of experimental exposure exists. Never compute a click-to-customer rate.
  // Acquisition uses a traffic floor to rotate an internal hypothesis. Events
  // can repeat and are never interpreted as people or a conversion denominator.
  const sample =
    focus === 'activation'
      ? s.trials
      : focus === 'acquisition'
        ? s.clicks == null || baseline.clicks == null
          ? 0
          : s.clicks - baseline.clicks
        : focus === 'checkout'
          ? s.signups - baseline.signups
          : s.paid - baseline.paid
  if (sample < 20 || delta < 0) return { ...result, decision: 'insufficient', variant, delta }
  if (delta > 0) return { ...result, decision: 'recheck', variant, delta }
  // Exhausted candidates stay parked until the evidence identifies a different bottleneck.
  if (variant + 1 === play.variants.length) return { ...result, decision: 'pause', variant, delta }
  return { ...result, decision: 'rotate', variant: variant + 1, delta }
}

/** Aggregate-only recommendations. M6/M7 cannot be certified from these counts. */
export function chooseStrategy(snapshot, history = [], nowMs = Date.now()) {
  const s = snapshot ?? {}
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || nowMs > 8.64e15 - WEEK)
    throw RangeError('Invalid strategy clock')
  const at = timestamp(s.asOf)
  const bad = invalid(s) || at > nowMs
  const stale = !bad && nowMs - at > DAY
  const [focus, reason, reasonEn] =
    stale && s.mode === 'live'
      ? [
          'reconcile',
          '实时汇总已超过一天，先核实时点。',
          'Live readings are over a day old. Verify freshness.',
        ]
      : diagnose(s, bad)
  const play = plays[focus]
  const learning = learn(s, Array.isArray(history) ? history.filter(Boolean) : [], focus, bad ? nowMs : at)
  const paused = learning.decision === 'pause'
  const [hypothesis, action] = play.variants[learning.variant]
  const opportunities = play.order.map((id, i) => ({
    id,
    rank: i + 1,
    segment: segments[id][0],
    reason: segments[id][1],
    basis: 'hypothesis',
  }))
  return {
    mode: modes.includes(s.mode) ? s.mode : 'unknown',
    asOf: bad ? null : s.asOf,
    stale,
    stage:
      focus === 'reconcile'
        ? s.paid > 0 && !bad
          ? 'paid-unverified'
          : 'unknown'
        : s.paid === 0
          ? 'pre-sale'
          : focus === 'retention'
            ? 'repeat'
            : 'fulfillment',
    focus,
    reason,
    reasonEn,
    opportunities,
    segment: opportunities[0]?.segment ?? '待核对',
    goal: {
      year: businessGoal.year,
      recognizedSubscriptionCents: businessGoal.targetCents,
      firstIndependentDeliveryBy: businessGoal.firstOrderDeadline,
    },
    constraints: {
      draftOnly: true,
      allowSpend: false,
      allowPublish: false,
      pauseExperiment: paused || focus === 'reconcile',
      unverifiedAttribution: bad || s.siteSignups == null || s.signups !== s.siteSignups,
    },
    learning: { decision: learning.decision, delta: learning.delta, causalLift: null },
    experiment: {
      id: focus + '-' + (learning.variant + 1),
      hypothesis,
      metric: play.metric,
      action: paused ? '两组候选均未见指标改善，停止轮换，复核样本口径与客群假设。' : action,
      control: play.control,
      startedAt: new Date(learning.startedAt).toISOString(),
      reviewAt: new Date(learning.startedAt + (focus === 'reconcile' ? DAY : WEEK)).toISOString(),
    },
  }
}
