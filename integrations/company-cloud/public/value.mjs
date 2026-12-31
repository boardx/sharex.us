// Private, manually entered aggregates. Nothing here can update billing or the owner's funnel.
// Restrict local file imports to the same scalar ranges as the editor.
const count = [0, 10000000]
const dollars = [0, 1000000, 2]
const reviewFields = {
  target: [1, 10000000],
  day: [1, 30],
  primary: count,
  follow: count,
  mature: 'flag',
  exposedA: count,
  outcomesA: count,
  exposedB: count,
  outcomesB: count,
  comparable: 'flag',
}
const costFields = {
  volume: count,
  apiNeed: 'flag',
  before: [0, 1440, 2],
  after: [0, 1440, 2],
  monthly: [1, 10000],
  hourly: [0, 10000, 2],
  budget: dollars,
  setup: dollars,
  months: [1, 12],
}
// Only priced, self-service plans participate in the quote and payback estimate.
export const tiers = [
  { name: 'Solo', daily: 20, price: 39 },
  { name: 'Team', daily: 40, price: 199 },
]
const present = (n) => typeof n === 'number' && Number.isFinite(n)
const normalize = (n, rule) => {
  if (rule === 'flag') return n === true
  const [min, max, dec = 0] = rule
  return present(n) && n >= min && n <= max && Number(n.toFixed(dec)) === n ? n : null
}
const clean = (obj, fields) =>
  Object.fromEntries(
    Object.entries(fields).map(([key, rule]) => [
      key,
      normalize(obj && Object.hasOwn(obj, key) ? obj[key] : null, rule),
    ]),
  )
function previous(record) {
  const r = clean(record, reviewFields)
  if (r.day == null || r.primary == null) return null
  return { day: r.day, primary: r.primary }
}
// A calendar month, a cadence or a deadline cannot establish a 30-day total.
// Preserve an unqualified count as the planner's existing 30-day default.
function needsPeriodConfirmation(goal) {
  const text = String(goal ?? '').normalize('NFKC').toLowerCase()
  const otherPeriods = text
    .replace(/\b(?:30|thirty)[\s‐‑–-]*(?:calendar\s+)?days?\b/gu, '')
    .replace(/(?<![\d.])(?:30|三十)\s*(?:个自然|自然)?[天日]/gu, '')
  return (
    /\b(?:hours?|days?|daily|today|tomorrow|weeks?|weekly|weekends?|biweekly|fortnights?|months?|monthly|quarters?|quarterly|q[1-4]|years?|yearly|annual(?:ly)?)\b/u.test(otherPeriods) ||
    /\d\s*(?:hrs?|d|days?|wks?|weeks?|months?|quarters?|years?)\b/u.test(otherPeriods) ||
    /(?:小时|天|每日|本日|次日|工作日|星期|礼拜|周|月|季度|每季|本季|下季|年|[\d一二三四五六七八九十百]\s*日)/u.test(otherPeriods)
  )
}
export function restoreNumbers(plan, review, value) {
  plan.review = { ...clean(review, reviewFields), prior: previous(review?.prior) }
  // A legacy export may already contain an auto-filled weekly target. Require
  // an explicit new entry on import rather than guessing whether it was typed.
  if (needsPeriodConfirmation(plan.goal)) plan.review.target = null
  else if (!review || !Object.hasOwn(review, 'target'))
    plan.review.target = normalize(plan.measurement.target, reviewFields.target)
  plan.value = clean(value, costFields)
  return plan
}

function arm(exposed, outcomes) {
  const invalid = exposed !== null && outcomes !== null && outcomes > exposed
  const rate = !invalid && exposed > 0 && outcomes !== null ? outcomes / exposed : null
  return { rate, invalid }
}
export function evaluateReview(record = {}) {
  const r = clean(record, reviewFields)
  const { day, target, primary, follow } = r
  const gap = target !== null && primary !== null ? Math.max(0, target - primary) : null
  const pace = target !== null && day !== null ? Math.ceil((target * day) / 30) : null
  const due = pace !== null && primary !== null ? Math.max(0, pace - primary) : null
  const remaining = day === null ? null : 30 - day
  const needed =
    gap === null || remaining === null ? null : gap === 0 ? 0 : remaining === 0 ? null : gap / remaining
  const completed = primary !== null && follow !== null
  const invalid = completed && follow > primary
  const quality = completed && primary > 0 && !invalid ? follow / primary : null
  const next = invalid
    ? 'correct'
    : primary === null
      ? 'collect'
      : gap !== null && gap > 0 && remaining === 0
        ? 'close'
        : primary === 0
          ? 'reach'
          : follow === null
            ? 'verify'
            : !r.mature
              ? 'wait'
              : follow < primary
                ? 'handoff'
                : due > 0
                  ? 'pace'
                  : gap === 0
                    ? 'review'
                    : 'continue'
  const checkpoint = previous(record.prior)
  const change = checkpoint && day > checkpoint.day && primary !== null ? primary - checkpoint.primary : null
  const a = arm(r.exposedA, r.outcomesA),
    b = arm(r.exposedB, r.outcomesB)
  const delta = r.comparable && a.rate !== null && b.rate !== null ? 100 * (b.rate - a.rate) : null
  const test =
    a.invalid || b.invalid
      ? 'invalid'
      : a.rate === null || b.rate === null
        ? 'incomplete'
        : !r.comparable
          ? 'scope'
          : delta === 0
            ? 'tie'
            : delta > 0
              ? 'B'
              : 'A'
  return { gap, pace, due, remaining, needed, quality, invalid, next, change, a, b, delta, test }
}
const pennies = (n) => Math.round(n * 100)
export function evaluateValue(record = {}) {
  const v = clean(record, costFields)
  const { before, after, monthly, hourly, budget, volume, setup, months } = v
  // Gross labor-equivalent value, never booked cash. Preserve negative time savings.
  const minutes = before === null || after === null ? null : (pennies(before) - pennies(after)) / 100
  const hours = minutes === null || monthly === null ? null : (minutes * monthly) / 60
  const gross = hours === null || hourly === null ? null : Math.round(hours * pennies(hourly)) / 100
  const options = tiers.map(({ name, price, daily: cap }) => {
    const fits = volume === null ? null : volume <= cap
    const room = budget === null ? null : (pennies(budget) - price * 100) / 100
    const net = gross === null ? null : (pennies(gross) - price * 100) / 100
    return { name, price, cap, fits, room, net }
  })
  const plan = options.find((p) => p.fits) ?? null
  const fee = plan?.price ?? null,
    net = plan?.net ?? null
  const cost = plan && setup !== null && months !== null ? (fee * 100 * months + pennies(setup)) / 100 : null
  const benefit = cost === null || gross === null ? null : (pennies(gross) * months - pennies(cost)) / 100
  const roi = benefit === null ? null : benefit / cost
  const breakEven = plan && monthly !== null && hourly > 0 ? (60 * fee) / (monthly * hourly) : null
  const payback = net > 0 && setup !== null ? Math.max(1, Math.ceil(pennies(setup) / pennies(net))) : null
  const cautious =
    gross === null || gross < 0 || cost === null
      ? null
      : (Math.round((pennies(gross) * months) / 2) - pennies(cost)) / 100
  const decision =
    volume === null
      ? 'volume'
      : !plan
        ? 'size'
        : plan.room !== null && plan.room < 0
          ? 'budget'
          : net === null
            ? 'time'
            : net <= 0
              ? 'skip'
              : cost === null
                ? 'setup'
                : benefit <= 0
                  ? 'horizon'
                  : budget === null
                    ? 'limit'
                    : cautious <= 0
                      ? 'pilot'
                      : 'validate'
  return {
    minutes,
    hours,
    gross,
    options,
    plan,
    fee,
    net,
    cost,
    benefit,
    roi,
    breakEven,
    payback,
    cautious,
    decision,
  }
}

const choose = (lang) => (en, zh) => (lang === 'zh' ? zh : en)
const decimal = (n, digits = 2) =>
  n === null
    ? '—'
    : n !== 0 && Math.abs(n) < 0.01
      ? n > 0
        ? '<0.01'
        : '−<0.01'
      : n.toLocaleString('en-US', { maximumFractionDigits: digits })
const money = (n) => (n === null ? '—' : (n < 0 ? '−' : '') + '$' + decimal(Math.abs(n)))
const pct = (n) => (n === null ? '—' : decimal(100 * n) + '%')
const signed = (n) => (n === null ? '—' : (n > 0 ? '+' : '') + decimal(n))
const decisionText = {
  volume: [
    'Enter the expected peak daily AI requests for one workspace.',
    '请填写一个工作区每天预计的 AI 请求峰值。',
  ],
  size: [
    'This peak exceeds self-service limits. Exclude ready-made drafts from the count or ask about extra capacity.',
    '峰值超出自助套餐额度。请在估算时扣除已有文稿，或咨询额外用量。',
  ],
  budget: [
    'The lowest matching plan exceeds the monthly budget. Defer the purchase.',
    '符合用量的最低价套餐超出月预算，建议暂缓购买。',
  ],
  time: [
    'Time the same task twice, once with your usual process and once with ShareX. Include review and edits.',
    '分别用原流程和 ShareX 完成同一任务，计时应包含审核与修改。',
  ],
  skip: [
    'Time saved would not cover the subscription. Keep your current process for now.',
    '节省的时间价值不足以覆盖月费，建议暂时保留原流程。',
  ],
  setup: [
    'Add the evaluation period and one-time setup cost. Enter 0 only if setup is free.',
    '补充评估月数和一次性投入。确认没有额外投入时才填 0。',
  ],
  horizon: [
    'The estimated benefit does not cover total cost within this period. Revisit setup effort.',
    '预计收益在评估期内无法覆盖总投入。先复核初始投入。',
  ],
  limit: ['Add the monthly spending limit before deciding.', '请填写可承担的月费上限，再判断预算是否足够。'],
  pilot: [
    'A smaller time saving could erase the benefit. Recheck your timings in the trial.',
    '如果节省的时间减半，可能无法回本。建议在试用期复测。',
  ],
  validate: [
    'This estimate supports a pilot. Verify savings on another real task before paying.',
    '按当前假设值得试用。付款前请用另一项实际任务复核节省的时间。',
  ],
}
const nextText = {
  correct: [
    'Check the cohort. Follow-through cannot exceed the primary outcome count.',
    '请核对同一批次，后续成果不能多于主目标成果。',
  ],
  collect: [
    'Count verified outcomes for this reporting period. Leave unknown values blank.',
    '请先统计本周期已核实的成果，未知项留空。',
  ],
  close: [
    'Close this period and check the gap before setting the next target.',
    '本周期已结束，复核差额后再设定下期目标。',
  ],
  reach: [
    'Check the first step from the campaign to its destination. Verify that a visitor can act.',
    '沿着活动入口走到目标页，核对访客能否完成第一步。',
  ],
  verify: [
    'Match outcomes to their follow-through records for the same cohort.',
    '请核对这批成果中，有多少完成了下一步。',
  ],
  wait: [
    'Wait for the full observation window before interpreting follow-through.',
    '等后续观察期结束后，再判断成果质量。',
  ],
  handoff: [
    'Trace the handoff between the primary and follow-through steps. Test one change there.',
    '复核从主目标到后续成果的衔接，先优化其中一步。',
  ],
  pace: [
    'Check whether enough qualified people saw the offer before changing it.',
    '先核对触达的目标人群是否足够，再决定是否调整方案。',
  ],
  review: [
    'The entered target is met. Recheck duplicates and exclusions before closing.',
    '按录入数据已达标。结项前检查重复记录和应剔除的样本。',
  ],
  continue: ['Keep the current approach until the next checkpoint.', '保留当前做法，下次复盘时再比较。'],
}
const abText = {
  invalid: [
    'Outcomes must fall within each group’s eligible population.',
    '每组的达成人数不得超过该组有效人数。',
  ],
  incomplete: [
    'Add both groups and use a positive denominator for each.',
    '请填完整两组数据，每组的有效人数都应大于零。',
  ],
  scope: ['Verify the comparison conditions first.', '请先确认两组符合比较条件。'],
  tie: ['Equal observed rates. No direction to retest yet.', '观察到的比例相同，暂时没有偏向。'],
  A: [
    'A has a higher observed rate. Repeat the comparison before making a change.',
    '目前 A 的比例更高，调整前请用另一批样本复测。',
  ],
  B: [
    'B has a higher observed rate. Repeat the comparison before making a change.',
    '目前 B 的比例更高，调整前请用另一批样本复测。',
  ],
}
export function buyerNote(raw, lang = 'en') {
  const v = clean(raw, costFields),
    r = evaluateValue(v),
    t = choose(lang)
  const rows = [
    ['Daily ShareX AI peak', 'ShareX AI 日请求峰值', decimal(v.volume)],
    ['Use MCP or API (included)', '使用 MCP 或 API（已包含）', v.apiNeed ? t('Yes', '是') : t('No', '否')],
    ['Lowest matching plan', '符合需求的最低价套餐', r.plan?.name ?? '—'],
    ['Monthly fee', '月费', money(r.fee)],
    ['Monthly fee limit', '月费上限', money(v.budget)],
    ['Monthly tasks', '月任务数', decimal(v.monthly)],
    [
      'Minutes per task, current → trial',
      '单次分钟数，原流程 → 试用',
      decimal(v.before) + ' → ' + decimal(v.after),
    ],
    ['Hourly time value', '小时价值', money(v.hourly)],
    ['One-time setup', '一次性投入', money(v.setup)],
    ['Months', '月数', decimal(v.months)],
    ['Estimated monthly time value saved', '每月节省的时间折算', money(r.gross)],
    ['Subscription and setup', '期内订阅与初始投入', money(r.cost)],
    ['Estimated net value', '期内预计净价值', money(r.benefit)],
    ['Estimated ROI', '预计投入回报率', pct(r.roi)],
    ['Net value at half the time saved', '节省时间减半的净价值', money(r.cautious)],
  ]
  return [
    t('ShareX · Purchase review · USD', 'ShareX · 采购评估 · 美元'),
    t('Assumptions only. A dash means unknown or unavailable.', '仅基于录入假设。破折号表示未知或不适用。'),
    ...rows.map(([en, zh, x]) => t(en, zh) + ' · ' + x),
    t(...decisionText[r.decision]),
    t(
      'Net value uses labor time saved less subscription and setup. Excludes tax and other costs. No payment or purchase approval.',
      '净价值按节省工时折算后扣除订阅及初始投入，未含税费与其他成本。没有付款或批准采购。',
    ),
  ].join('\n')
}

function add(root, tag, text, cls) {
  const el = root.ownerDocument.createElement(tag)
  if (text !== null) el.textContent = text
  if (cls) el.className = cls
  root.append(el)
  return el
}
const line = (root, cls) => add(root, 'div', null, cls)
const title = (root, text) => add(root, 'h3', text)
const note = (root, text) => add(root, 'p', text, 'sv-note')
const boxOf = (parent, id) => {
  const base = line(parent, 'sx-value')
  base.dataset.sxTool = id
  return base
}
function live(root) {
  const el = line(root, 'sv-live')
  el.setAttribute('role', 'status')
  el.setAttribute('aria-atomic', 'true')
  return el
}
function metrics(root, entries) {
  const dl = add(root, 'dl', null, 'sv-numbers')
  for (const [text, value] of entries) {
    const item = line(dl, 'sv-number')
    add(item, 'dt', text)
    add(item, 'dd', value)
  }
}
function heading(root, text) {
  const bar = line(root, 'sv-heading')
  title(bar, text)
  return bar
}
function filled(raw, rule) {
  if (raw === '') return null
  raw = raw.normalize('NFKC')
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(raw)) raw = raw.replaceAll(',', '')
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null
  return normalize(Number(raw), rule)
}
function field(root, key, label, rule, record, update, t, options = {}) {
  const flag = rule === 'flag'
  const row = add(root, 'label', null, flag ? 'sv-flag' : 'sv-field')
  if (!flag) add(row, 'span', label)
  const input = add(row, 'input', null)
  input.type = flag ? 'checkbox' : 'text'
  input.dataset.sxField = key
  input.autocomplete = 'off'
  if (flag) {
    input.checked = record[key] === true
    add(row, 'span', label)
  } else {
    input.inputMode = rule[2] ? 'decimal' : 'numeric'
    input.value = record[key] ?? ''
    input.placeholder = options.placeholder ?? '—'
    input.spellcheck = false
    if (options.prefix) input.setAttribute('aria-label', options.prefix + ' · ' + label)
  }
  const error = flag ? null : add(row, 'span', null, 'sv-error')
  if (error) error.hidden = true
  input.oninput = () => {
    record[key] = flag ? input.checked : filled(input.value.trim(), rule)
    if (error) {
      const invalid = input.value !== '' && record[key] === null
      error.hidden = !invalid
      input.setAttribute('aria-invalid', String(invalid))
      error.textContent = invalid
        ? t('Use ', '请输入 ') +
          rule[0] +
          '–' +
          rule[1] +
          (rule[2] ? t(' with up to two decimals', '，最多两位小数') : t(' as a whole number', ' 的整数'))
        : ''
    }
    update()
  }
  return input
}

export function mountMeasure(box, plan, { lang = plan.lang, changed = () => {} } = {}) {
  const t = choose(lang),
    m = plan.measurement,
    e = plan.experiment
  const fromGoal = !plan.review || !Object.hasOwn(plan.review, 'target')
  const r = (plan.review = { ...clean(plan.review, reviewFields), prior: previous(plan.review?.prior) })
  const confirmPeriod = needsPeriodConfirmation(plan.goal)
  if (fromGoal && !confirmPeriod) r.target = normalize(m.target, reviewFields.target)
  const base = boxOf(box, 'review')
  const intro = heading(base, t('30-day check-in', '30 天目标复盘'))
  const keep = add(intro, 'button', t('Set comparison point', '设为比较基准'))
  keep.type = 'button'
  keep.dataset.sxAction = 'remember'
  note(
    base,
    t(
      'Use verified totals from day one. A blank means unknown. These numbers stay in this plan.',
      '填写从第 1 天起已核实的累计数，未知项留空。数字仅保存在本计划中。',
    ),
  )
  const edit = () => {
    paint()
    changed()
  }
  if (confirmPeriod)
    add(
      base,
      'p',
      t(
        'Your goal mentions another time window. Confirm a separate 30-day total below. Re-enter it after importing this plan.',
        '原目标提到其他统计周期。请在下方确认并手动填写 30 天的累计目标，导入计划后需再次填写。',
      ),
      'sv-warning',
    )
  const form = (parent, key, label, options) =>
    field(parent, key, label, reviewFields[key], r, edit, t, options)
  const main = line(base, 'sv-grid')
  form(main, 'day', t('Days completed', '已过天数'), { placeholder: '1–30' })
  form(main, 'target', t('30-day target', '30 天目标值'))
  form(main, 'primary', m.metric)
  form(main, 'follow', m.quality)
  form(base, 'mature', t('Every outcome had the full follow-up period.', '这批成果的后续观察期都已结束。'))
  const report = live(base)
  const ab = add(base, 'details', null, 'sv-fold')
  add(ab, 'summary', t('Compare two headlines', '比较两组标题'))
  note(ab, e.test)
  const groups = line(ab, 'sv-pair')
  for (const letter of ['A', 'B']) {
    const group = add(groups, 'fieldset', null, 'sv-arm')
    add(group, 'legend', letter + ' · ' + e[letter.toLowerCase()])
    const fields = line(group, 'sv-grid')
    form(fields, 'exposed' + letter, t('Eligible people', '有效人数'), { prefix: letter })
    form(fields, 'outcomes' + letter, t('People converting', '达成人数'), { prefix: letter })
  }
  form(
    ab,
    'comparable',
    t(
      'Groups are disjoint, deduplicated and measured on the same goal and time window.',
      '两组互斥且已去重，使用相同的目标与观察期。',
    ),
  )
  const abReport = live(ab)
  const guide = add(base, 'details', null, 'sv-fold')
  add(guide, 'summary', t('Counting rules', '统计口径'))
  note(guide, m.source)
  note(guide, e.decision)
  const checkpoint = note(guide, '')
  function paint() {
    const s = evaluateReview(r)
    checkpoint.textContent =
      r.target === null
        ? ''
        : t('Pacing targets for day 7 and day 14', '第 7 天和第 14 天的参考目标') +
          ' · ' +
          [7, 14].map((day) => decimal(Math.ceil((r.target * day) / 30))).join(' / ')
    report.replaceChildren()
    metrics(report, [
      [t('Due by today', '截至今日应达'), decimal(s.pace)],
      [t('Left to target', '距目标还差'), decimal(s.gap)],
      [
        t('Needed per day', '剩余日均需达'),
        s.needed === null && s.remaining === 0 ? t('Closed', '已结束') : decimal(s.needed),
      ],
      [t('Follow-through', '后续达成率'), r.mature ? pct(s.quality) : t('Pending', '待观察')],
    ])
    if (r.primary !== null && r.target !== null) {
      const track = add(report, 'progress', null)
      track.setAttribute('aria-label', t('Progress to target', '目标完成进度'))
      track.max = r.target
      track.value = Math.min(r.primary, r.target)
      note(report, decimal(r.primary) + ' / ' + decimal(r.target) + ' · ' + pct(r.primary / r.target))
    }
    if (s.due > 0) note(report, t('Behind today’s pace by ', '截至今天进度落后 ') + decimal(s.due))
    if (r.prior) {
      const relative =
        s.change !== null
          ? t('Change ', '增量 ') + signed(s.change)
          : t('Advance the day and enter the current total.', '增大已过天数并填写当前累计数。')
      note(
        report,
        t('Baseline day ', '比较基准日 ') + r.prior.day + ' · ' + decimal(r.prior.primary) + ' · ' + relative,
      )
    }
    add(report, 'p', t(...nextText[s.next]), s.invalid ? 'sv-warning' : 'sv-result')
    keep.disabled = r.day === null || r.primary === null || s.invalid
    abReport.replaceChildren()
    metrics(abReport, [
      ['A', pct(s.a.rate)],
      ['B', pct(s.b.rate)],
      ['B − A', s.delta === null ? '—' : signed(s.delta) + t(' pp', ' 个百分点')],
    ])
    add(abReport, 'p', t(...abText[s.test]), s.test === 'invalid' ? 'sv-warning' : 'sv-result')
    note(
      abReport,
      t(
        'Descriptive rates only. A difference cannot establish cause or a winning headline.',
        '只展示观察比例，差异本身不足以判断因果或胜负。',
      ),
    )
  }
  keep.onclick = () => {
    if (keep.disabled) return
    r.prior = previous(r)
    edit()
  }
  paint()
}

// Only rebroadcast local numeric control updates. Keep plan references off long-lived controls.
function inventoryChange(event) {
  for (const panel of event.currentTarget.ownerDocument.querySelectorAll('.sx-value[data-sx-tool="cost"]'))
    panel.dispatchEvent(new Event('sharex-estimate'))
}
export function mountValue(box, plan, { lang = plan.lang, changed = () => {} } = {}) {
  const t = choose(lang),
    v = (plan.value = clean(plan.value, costFields))
  const base = boxOf(box, 'cost')
  const bar = heading(base, t('Would it pay for itself?', '这笔月费值得吗？'))
  const save = add(bar, 'button', t('Download review', '下载评估单'))
  save.type = 'button'
  save.dataset.sxAction = 'buyer-note'
  note(
    base,
    t(
      'Compare the same task, including review time. Use rough USD estimates. A dash means unknown or unavailable.',
      '对比同一项任务，包含审核时间。请使用估算的美元金额。破折号表示未知或不适用。',
    ),
  )
  const edit = () => {
    paint()
    changed()
  }
  const form = (parent, key, label, options) =>
    field(parent, key, label, costFields[key], v, edit, t, options)
  const volume = box.ownerDocument.getElementById('volume')
  const api = box.ownerDocument.getElementById('apiNeed')
  if (volume && api) {
    const sync = () => {
      v.volume = normalize(volume.valueAsNumber, costFields.volume)
      v.apiNeed = api.checked === true
    }
    sync()
    volume.addEventListener('input', inventoryChange)
    api.addEventListener('change', inventoryChange)
    base.addEventListener('sharex-estimate', () => {
      sync()
      edit()
    })
  } else {
    form(base, 'volume', t('Peak ShareX AI requests per day', '每日 ShareX AI 请求峰值'))
    form(base, 'apiNeed', t('Connect my agent via MCP or API', '通过 MCP 或 API 连接我的 Agent'))
  }
  const fields = line(base, 'sv-grid')
  form(fields, 'before', t('Current minutes per task', '原流程分钟数／次'))
  form(fields, 'after', t('Trial minutes per task', '试用分钟数／次'))
  form(fields, 'monthly', t('Tasks per month', '每月任务数'))
  form(fields, 'hourly', t('Time value ($/hour)', '时间价值（美元／时）'))
  const head = live(base)
  const detail = add(base, 'details', null, 'sv-fold')
  add(detail, 'summary', t('Budget, setup and return', '预算、初始投入与回报'))
  const assumptions = line(detail, 'sv-grid')
  form(assumptions, 'months', t('Evaluation months', '评估月数'), { placeholder: '1–12' })
  form(assumptions, 'setup', t('One-time setup ($)', '一次性投入（美元）'))
  form(assumptions, 'budget', t('Monthly fee limit ($)', '月费上限（美元）'))
  const budget = live(detail)
  const compare = add(base, 'details', null, 'sv-fold')
  add(compare, 'summary', t('Compare subscription costs', '对比套餐投入'))
  const table = line(compare, 'sv-table')
  note(
    compare,
    t(
      'Estimates exclude taxes and any other costs. Time saved may not translate into cash. No payment is made.',
      '估算未计入税费或其他成本。节省工时未必转化成现金。本次不会付款。',
    ),
  )
  const downloaded = note(base, '')
  downloaded.setAttribute('role', 'status')
  function paint() {
    downloaded.textContent = ''
    head.replaceChildren()
    budget.replaceChildren()
    table.replaceChildren()
    const s = evaluateValue(v)
    metrics(head, [
      [t('Matching plan', '匹配套餐'), s.plan?.name ?? '—'],
      [t('Hours saved / mo', '月省工时'), decimal(s.hours)],
      [t('Time value / mo', '月节省折算'), money(s.gross)],
      [t('Less monthly fee', '扣月费后'), money(s.net)],
    ])
    add(
      head,
      'p',
      t(...decisionText[s.decision]),
      ['size', 'budget', 'skip', 'horizon'].includes(s.decision) ? 'sv-warning' : 'sv-result',
    )
    if (s.breakEven !== null)
      note(
        head,
        t('To cover the monthly fee, save at least ', '覆盖月费需每次至少节省 ') +
          decimal(Math.ceil(s.breakEven * 100) / 100) +
          t(' minutes per task.', ' 分钟。'),
      )
    metrics(budget, [
      [t('Total cost', '期内总成本'), money(s.cost)],
      [t('Net value', '期内净价值'), money(s.benefit)],
      [t('Return on cost', '投入回报率'), pct(s.roi)],
      [
        t('Setup recovered', '收回初始投入'),
        s.payback === null ? '—' : t('Month ', '第 ') + decimal(s.payback) + t('', ' 月'),
      ],
    ])
    note(budget, t('Net value if time savings halve', '节省时间减半的期内净价值') + ' · ' + money(s.cautious))
    note(
      budget,
      t(
        'Net value is estimated labor savings minus subscriptions and setup. Return divides that by the total cost.',
        '净价值按工时节省折算后扣除订阅和初始投入。回报率为净价值除以总成本。',
      ),
    )
    for (const p of s.options) {
      const group = line(table, 'sv-tier')
      const caption = line(group, 'sv-heading')
      add(caption, 'strong', p.name + ' · ' + money(p.price) + t(' / month', '／月'))
      add(
        caption,
        'span',
        p.fits === null ? '—' : p.fits ? t('Fits usage', '满足用量') : t('Outside scope', '超出范围'),
      )
      note(
        group,
        decimal(p.cap) +
          t(' AI requests/day', ' 次 AI 请求／日') +
          ' · ' +
          t('Monthly net ', '月净值 ') +
          money(p.fits ? p.net : null) +
          ' · ' +
          t('Budget left ', '月费余额 ') +
          money(p.room),
      )
    }
  }
  save.onclick = () => {
    const href = URL.createObjectURL(new Blob([buyerNote(v, lang)], { type: 'text/plain;charset=utf-8' }))
    try {
      const a = box.ownerDocument.createElement('a')
      a.href = href
      a.download = 'sharex-review-' + (lang === 'zh' ? 'zh' : 'en') + '.txt'
      a.click()
      downloaded.textContent = t(
        'Download requested. The text file contains only estimates and assumptions.',
        '已请求下载。文本文件只包含评估假设及估算结果。',
      )
    } finally {
      setTimeout(() => URL.revokeObjectURL(href), 1000)
    }
  }
  paint()
}
