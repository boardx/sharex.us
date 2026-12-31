// Compare the paid workflow with the best available alternative, including the free planner.
// Money calculations use cents. A missing assumption never silently becomes zero.
const limits = {
  daily: [0, Number.MAX_SAFE_INTEGER, 0],
  planPrice: [0, 1e6, 2],
  days: [1, 31, 0],
  minutes: [-1440, 1440, 2],
  hourly: [0, 1e4, 2],
  setup: [0, 1e6, 2],
  extras: [0, 1e6, 2],
  budget: [0, 1e6, 2],
}
function valid(key, number) {
  const [low, high, decimals] = limits[key]
  return Number.isFinite(number) && number >= low && number <= high && +number.toFixed(decimals) === number
}
const cents = (n) => Math.round(n * 100)
const amount = (n) => (n === null ? null : n / 100)
const sum = (a, b) => (a === null || b === null ? null : a + b)
const subtract = (a, b) => (a === null || b === null ? null : a - b)

export function savings(input = {}) {
  const read = (key) => (valid(key, input?.[key]) ? input[key] : null)
  const money = (key) => (read(key) === null ? null : cents(read(key)))
  const daily = read('daily'),
    days = read('days'),
    minutes = read('minutes')
  const price = daily === null ? null : money('planPrice')
  const rate = money('hourly'),
    budget = money('budget')
  const regular = sum(price, money('extras')),
    first = sum(regular, money('setup'))
  const value = (fraction = 1) =>
    days === null || minutes === null || rate === null
      ? null
      : Math.sign(minutes) * Math.round((Math.abs(cents(minutes)) * rate * days) / (6000 * fraction)) || 0
  const gross = value()
  // Round required daily minutes up to the next hundredth. Never improve a loss in the stress case.
  const threshold = (cost) =>
    cost === null || days === null
      ? null
      : cost === 0
        ? 0
        : rate > 0
          ? Math.ceil((cost * 6000) / (rate * days)) / 100
          : null
  const covered = (cost) => (budget === null || cost === null ? null : budget >= cost)
  return {
    monthlyValue: amount(gross),
    feeNet: amount(subtract(gross, price)),
    feeMinutes: threshold(price),
    firstCost: amount(first),
    regularCost: amount(regular),
    firstNet: amount(subtract(gross, first)),
    regularNet: amount(subtract(gross, regular)),
    firstMinutes: threshold(first),
    regularMinutes: threshold(regular),
    budgetFits: covered(regular),
    firstBudgetFits: covered(first),
    stressFirstNet: amount(subtract(minutes > 0 ? value(2) : gross, first)),
  }
}

export function mountSavings(node, { lang, round, getPrice }) {
  const t = (en, zh) => (lang === 'zh' ? zh : en)
  const full = round >= 6
  const add = (parent, tag, text, cls) => {
    const item = node.ownerDocument.createElement(tag)
    if (text) item.textContent = text
    if (cls) item.className = cls
    parent.append(item)
    return item
  }
  node.replaceChildren()
  const panel = add(node, 'details')
  add(panel, 'summary', t('How much time would cover the cost?', '每天要省多少时间才回本？'))
  add(
    panel,
    'p',
    t(
      'Compare paid work with your best free option. Include editing and review. Enter a negative saving if the paid workflow takes longer.',
      '和可用的最佳免费方案对比，计入编辑与审核时间。付费流程更慢时，节省分钟填负数。',
    ),
  )
  const fields = add(panel, 'div', '', 'sx-return-fields')
  const inputs = {}
  const field = (key, en, zh) => {
    const [low, high, decimals] = limits[key]
    const label = add(fields, 'label', t(en, zh))
    const n = (inputs[key] = add(label, 'input'))
    n.type = 'number'
    n.autocomplete = 'off'
    n.min = String(low)
    n.max = String(high)
    n.step = decimals ? '0.01' : '1'
    if (key !== 'minutes') n.inputMode = decimals ? 'decimal' : 'numeric'
    n.dataset.return = key
  }
  field('days', 'Days used per month (1–31)', '每月使用天数（1–31）')
  field('minutes', 'Extra minutes saved per day', '每天额外节省的分钟数')
  field('hourly', 'Value of an hour (USD)', '每小时价值（美元）')
  let measured
  if (full) {
    field('setup', 'One-time setup (USD)', '一次性接入费（美元）')
    field('extras', 'Other monthly costs (USD)', '每月额外成本（美元）')
    field('budget', 'Monthly spending limit (USD)', '每月总预算上限（美元）')
    add(
      panel,
      'p',
      t(
        'Include training or outside tools once. Leave unknown costs blank. Enter 0 only for confirmed zero costs.',
        '培训或外部工具费用只计一次。未知费用留空，确认没有额外支出时才填 0。',
      ),
    )
    const label = add(panel, 'label')
    measured = add(label, 'input')
    measured.type = 'checkbox'
    measured.autocomplete = 'off'
    measured.dataset.returnCheck = 'measured'
    label.append(
      t(
        'I timed both workflows for the same task and quality.',
        '我已在同一任务与质量标准下对两种流程计时。',
      ),
    )
  }
  const results = add(panel, 'dl', '', 'sx-return-results')
  const cells = {}
  function row(key, en, zh) {
    const wrapper = add(results, 'div')
    add(wrapper, 'dt', t(en, zh))
    const cell = (cells[key] = add(wrapper, 'dd'))
    cell.dataset.returnResult = key
  }
  row('price', 'Quoted monthly fee', '当前月费')
  row('monthlyValue', 'Monthly time value', '每月省时价值')
  row('feeMinutes', 'Fee only · minutes needed per day', '仅覆盖月费所需分钟／天')
  if (full) {
    row('firstCost', 'First month including setup', '首月总投入')
    row('regularCost', 'Later months including extras', '后续月总投入')
    row('firstMinutes', 'First month · minutes needed per day', '首月回本所需分钟／天')
    row('regularMinutes', 'Later months · minutes needed per day', '后续月回本所需分钟／天')
    row('firstNet', 'First month after all costs', '首月净价值')
    row('regularNet', 'Later months after all costs', '后续月净价值')
    row('stressFirstNet', 'First month if time saved halves', '省时减半时的首月净价值')
    row('firstBudgetFits', 'First month within budget', '首月预算是否足够')
    row('budgetFits', 'Later months within budget', '后续月预算是否足够')
  } else row('feeNet', 'Time value less the fee', '扣除月费后的时间价值')
  const advice = add(panel, 'p', '', 'sx-return-advice')
  advice.setAttribute('role', 'status')
  add(
    panel,
    'p',
    t(
      'Estimates only. Time value is not cash earned. Inputs stay here until you reset or leave this view.',
      '仅供测算。时间价值不计作现金收入。数据仅在当前视图有效，清空或离开后请重新输入。',
    ),
    'sxFoot',
  )
  const format = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
  let prior
  function refresh() {
    const { daily, planPrice, free, api } = getPrice() ?? {}
    const key = [daily, planPrice, free, api].join('/')
    if (measured && prior !== key) measured.checked = false
    prior = key
    const record = { daily, planPrice: free ? null : planPrice }
    let invalid = false
    for (const [name, field] of Object.entries(inputs)) {
      const error = field.validity.badInput || (field.value !== '' && !valid(name, field.valueAsNumber))
      field.setAttribute('aria-invalid', String(error))
      invalid ||= error
      record[name] = error || field.value === '' ? null : field.valueAsNumber
    }
    const price = valid('daily', daily) && valid('planPrice', record.planPrice) ? record.planPrice : null
    const r = savings(record)
    for (const [name, cell] of Object.entries(cells)) {
      const v = name === 'price' ? price : r[name]
      cell.textContent =
        v === null
          ? t('Unknown', '未知')
          : typeof v === 'boolean'
            ? v
              ? t('Yes', '是')
              : t('No', '否')
            : name.endsWith('Minutes')
              ? v.toFixed(2)
              : format.format(v)
    }
    function next() {
      if (invalid)
        return t(
          'Check the highlighted values. Enter whole days and at most two decimal places for other amounts.',
          '请检查标记的输入项。天数填整数，其他数字最多两位小数。',
        )
      if (free)
        return t(
          'Start with the free planner. You have not specified a paid need.',
          '先使用免费规划器。暂未说明付费需求。',
        )
      if (price === null)
        return t('Confirm a matching quote before estimating savings.', '请先确认有匹配的报价。')
      if (full && record.budget !== null && price > record.budget)
        return t(
          'The monthly fee alone exceeds your limit. Defer the purchase.',
          '仅月费已超预算，建议暂缓购买。',
        )
      if (full && (r.firstBudgetFits === false || r.budgetFits === false))
        return r.budgetFits === false
          ? t(
              'Monthly costs exceed your limit. Keep your current workflow.',
              '每月总成本超预算，建议保留原流程。',
            )
          : t(
              'Setup pushes the first month over budget. Revisit onboarding costs.',
              '一次性投入使首月超预算。请复核接入成本。',
            )
      if (r.feeNet === null)
        return t(
          'Enter usage days, time saved and hourly value. Leave anything you have not measured blank.',
          '请填使用天数、节省时间和每小时价值，未核实的数字留空。',
        )
      if (r.feeNet <= 0)
        return t(
          'The subscription alone uses up the estimated saving. Keep your current workflow.',
          '仅订阅费已用完预计省时价值，建议保留原流程。',
        )
      if (!full)
        return t(
          'The fee is covered on paper. Check setup and recurring costs before deciding.',
          '预计时间价值能覆盖月费。请先核对接入与持续成本。',
        )
      if (r.firstNet === null)
        return t(
          'Include setup and recurring extras to see the full cost.',
          '请补充一次性投入与额外月成本，核对总成本。',
        )
      if (r.regularNet <= 0)
        return t(
          'Ongoing costs absorb the time saving. Recheck recurring extras.',
          '持续成本抵消了省时价值，请复核额外月成本。',
        )
      if (r.firstNet <= 0)
        return t(
          'Later months look positive but setup would erase the first month’s benefit.',
          '后续月预计为正，首月价值仍不足以覆盖接入投入。',
        )
      if (r.firstBudgetFits === null)
        return t('Confirm your spending limit before committing.', '尚未核实预算，先确认可支配额度。')
      if (r.stressFirstNet <= 0)
        return t(
          'Half the time saving would erase the first month’s gain. Repeat the trial before paying.',
          '若省时减半，首月收益会消失。付费前请先复测。',
        )
      return measured.checked
        ? t(
            'Your timings support a pilot. Verify permissions and repeat on another task before paying.',
            '按自填计时结果可继续试用。付费前请核对权限并换一项任务复测。',
          )
        : t(
            'These are assumptions. Time a comparable task in both workflows before buying.',
            '以上为假设。请先在两种流程中对同类任务计时。',
          )
    }
    advice.textContent = next()
    return r
  }
  for (const field of Object.values(inputs))
    field.addEventListener('input', () => {
      if (measured) measured.checked = false
      refresh()
    })
  measured?.addEventListener('change', refresh)
  refresh()
  return refresh
}
