// A private task calendar, never a queue for publishing. Civil dates stay independent of DST.
const dayMs = 86_400_000
const dateToken = (n) => new Date(n * dayMs).toISOString().slice(0, 10)
const numberOf = (s) => Date.parse(s + 'T00:00:00Z') / dayMs
const weekday = (n) => (n + 3) % 7 // Monday is zero.
const validDate = (s) =>
  typeof s === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(s) &&
  Number.isInteger(numberOf(s)) &&
  dateToken(numberOf(s)) === s
const startDate = (s) => validDate(s) && s <= '2098-12-31'
const plus = (s, days) => dateToken(numberOf(s) + days)
export const localDay = (date = new Date()) =>
  dateToken(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs)
const cadences = ['daily', 'weekday', 'mwf']
const roles = ['strategy', 'content', 'growth', 'review']
const milestones = ['teaser', 'reminder', 'event', 'recap', 'research', 'editorial', 'signoff']
const defaultRole = (day) =>
  day % 7 === 0 || day === 30 ? 'review' : day <= 3 ? 'strategy' : day % 7 <= 3 ? 'content' : 'growth'
const channels = ['website', 'linkedin', 'wechat', 'xiaohongshu']
const names = {
  teaser: ['Preview', '预热'],
  reminder: ['Reminder prep', '提醒准备'],
  event: ['Event', '活动'],
  recap: ['Recap', '复盘'],
  milestones: ['Milestones', '里程碑'],
  research: ['Research', '调研'],
  editorial: ['Editing', '编辑'],
  signoff: ['Review task', '复核任务'],
  strategy: ['Strategy', '策略'],
  content: ['Editorial', '内容'],
  growth: ['Growth', '增长'],
  review: ['Review', '审核'],
  website: ['Website', '官网'],
  linkedin: ['LinkedIn', 'LinkedIn'],
  wechat: ['WeChat', '公众号'],
  xiaohongshu: ['Xiaohongshu', '小红书'],
  daily: ['Every day', '每天'],
  weekday: ['Weekdays', '工作日'],
  mwf: ['Mon, Wed, Fri', '周一、三、五'],
  all: ['All', '全部'],
  today: ['Today', '今天'],
  week: ['This week', '本周'],
  late: ['Overdue', '逾期'],
  done: ['Done', '已完成'],
  open: ['Open', '未完成'],
  blocked: ['Blocked', '受阻'],
  conflicts: ['Overlaps', '冲突'],
}
const text = (id, lang) => names[id][lang === 'zh' ? 1 : 0]
const allowed = (n, c) => c === 'daily' || (weekday(n) < 5 && (c !== 'mwf' || weekday(n) % 2 === 0))
const next = (date, cadence) => {
  let n = numberOf(date)
  while (!allowed(n, cadence)) n++
  return dateToken(n)
}
const after = (s, c) => next(plus(s, 1), c)
const byDate = (a, b) => a.due.localeCompare(b.due) || a.day - b.day

export function rhythmState(start = localDay(), cadence = 'daily', previous = null) {
  if (!startDate(start) || !cadences.includes(cadence)) throw new TypeError('Date or cadence outside range')
  let cursor = next(start, cadence)
  const tasks = Array.from({ length: 30 }, (_, i) => {
    const prior = previous?.tasks?.[i]
    const role = roles.includes(prior?.role) ? prior.role : defaultRole(i + 1)
    const done = prior?.done === true && validDate(prior.due)
    const due = done ? prior.due : cursor
    if (!done || due === cursor) cursor = after(cursor, cadence)
    return {
      day: i + 1,
      due,
      role,
      done,
      blocked: !done && prior?.blocked === true,
      milestone: milestones.includes(prior?.milestone) ? prior.milestone : '',
    }
  })
  return { v: 1, start, cadence, tasks }
}

export function restoreRhythm(raw, today = localDay()) {
  if (
    raw?.v !== 1 ||
    !startDate(raw.start) ||
    !cadences.includes(raw.cadence) ||
    !Array.isArray(raw.tasks) ||
    raw.tasks.length !== 30 ||
    !raw.tasks.every(
      (x, i) =>
        x?.day === i + 1 &&
        validDate(x.due) &&
        roles.includes(x.role) &&
        typeof x.done === 'boolean' &&
        typeof x.blocked === 'boolean' &&
        !(x.done && x.blocked),
    )
  )
    return rhythmState(today)
  return {
    v: 1,
    start: raw.start,
    cadence: raw.cadence,
    tasks: raw.tasks.map(({ day, due, role, done, blocked, milestone }) => ({
      day,
      due,
      role,
      done,
      blocked,
      milestone: milestones.includes(milestone) ? milestone : '',
    })),
  }
}

// Immutable transitions keep full-plan undo separate from exportable state.
export function revise(state, action, today = localDay()) {
  if (action.type === 'reset') return rhythmState(action.start, action.cadence, state)
  const tasks = state.tasks.map((x) => ({ ...x }))
  const row = tasks[action.day - 1]
  const c = state.cadence
  switch (action.type) {
    case 'complete':
      if (!row || row.blocked) return state
      row.done = !row.done
      break
    case 'block':
      if (!row || row.done) return state
      row.blocked = !row.blocked
      break
    case 'assign':
      if (!row || row.done || !roles.includes(action.role)) return state
      row.role = action.role
      break
    case 'tag':
      if (!row || row.done || !(action.tag === '' || milestones.includes(action.tag))) return state
      row.milestone = action.tag
      break
    case 'date':
      if (!row || row.done || !validDate(action.due) || action.due < state.start) return state
      // An explicitly chosen date can override the default cadence.
      row.due = action.due
      break
    case 'defer':
      if (!row || row.done) return state
      for (const x of tasks) if (!x.done && byDate(x, row) >= 0 && x !== row) x.due = after(x.due, c)
      row.due = after(row.due, c)
      break
    case 'catchup':
    case 'level': {
      const pending = tasks.filter((x) => !x.done).sort(byDate)
      const catchup = action.type === 'catchup'
      if (catchup && !pending.some((x) => x.due < today)) return state
      const occupancy = new Set()
      let cursor = catchup ? next(today, c) : null
      for (const x of pending) {
        if (catchup) {
          if (x.due < cursor) x.due = cursor
          cursor = after(x.due, c)
        } else {
          while (occupancy.has(x.role + x.due)) x.due = after(x.due, c)
          occupancy.add(x.role + x.due)
        }
      }
      break
    }
    default:
      return state
  }
  if (tasks.some((x) => !validDate(x.due))) return state
  return { ...state, tasks }
}

export function timeline(plan, state, today = localDay()) {
  const first = plus(today, -weekday(numberOf(today))),
    last = plus(first, 6)
  const count = new Map()
  for (const x of state.tasks) if (!x.done) count.set(x.role + x.due, (count.get(x.role + x.due) || 0) + 1)
  return state.tasks
    .map((x) => {
      const slot = plan.schedule[x.day - 1]
      return {
        ...x,
        channel: slot.channel,
        task: slot.task,
        milestones: Boolean(x.milestone),
        late: !x.done && x.due < today,
        today: x.due === today,
        week: first <= x.due && x.due <= last,
        open: !x.done,
        conflicts: !x.done && count.get(x.role + x.due) > 1,
      }
    })
    .sort(byDate)
}

export function selectTasks(rows, { scope = 'all', role = '', channel = '', date = '' } = {}) {
  return rows.filter(
    (x) =>
      (scope === 'all' || x[scope] === true) &&
      (!role || role === x.role) &&
      (!channel || channel === x.channel) &&
      (!date || date === x.due),
  )
}

export function progress(rows) {
  const done = rows.filter((x) => x.done).length
  return {
    done,
    total: rows.length,
    percentage: rows.length ? Math.round((100 * done) / rows.length) : null,
    late: rows.filter((x) => x.late).length,
    blocked: rows.filter((x) => x.blocked).length,
    conflicts: rows.filter((x) => x.conflicts).length,
  }
}

export function monthCells(rows, month) {
  const first = month + '-01'
  const last = numberOf(plus(first, 32).slice(0, 7) + '-01') - 1
  const leading = weekday(numberOf(first))
  const start = numberOf(first) - leading
  const n = Math.ceil((last - start + 1) / 7) * 7
  return Array.from({ length: n }, (_, i) => {
    const date = dateToken(start + i)
    return date.slice(0, 7) === month ? { date, ...progress(rows.filter((x) => x.due === date)) } : null
  })
}

// Private all-day reminders only. No recipients, source URLs, message bodies or personal data.
function fold(line) {
  const encoder = new TextEncoder()
  let out = '',
    bytes = 0
  for (const ch of line) {
    const n = encoder.encode(ch).length
    if (bytes + n > 75) {
      out += '\r\n '
      bytes = 1
    }
    out += ch
    bytes += n
  }
  return out
}
const escapeIcs = (s) =>
  String(s)
    .replace(/\\/g, '\\\\')
    .replace(/[\r\n]+/g, '\\n')
    .replace(/[,;]/g, (x) => '\\' + x)
const compactDate = (d) => d.replaceAll('-', '')
export function calendarIcs(rows, lang, stamp = new Date(), scope = crypto.randomUUID(), sequence = 0) {
  if (!/^[a-zA-Z0-9-]{1,60}$/.test(scope)) throw new TypeError('Invalid calendar ID')
  if (!Number.isInteger(sequence) || sequence < 0 || sequence > 2147483647)
    throw new TypeError('Invalid calendar revision')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ShareX//Planner 1.0//EN', 'CALSCALE:GREGORIAN']
  const time = stamp.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
  for (const r of rows) {
    if (
      r.done ||
      r.blocked ||
      !validDate(r.due) ||
      !roles.includes(r.role) ||
      !channels.includes(r.channel) ||
      !Number.isInteger(r.day) ||
      r.day < 1 ||
      r.day > 30
    )
      continue
    const title = lang === 'zh' ? '第 ' + r.day + ' 项' : 'Task ' + r.day
    const label = [
      'ShareX',
      title,
      milestones.includes(r.milestone) ? text(r.milestone, lang) : '',
      text(r.channel, lang),
      text(r.role, lang),
    ]
      .filter(Boolean)
      .join(' · ')
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + scope + '-' + r.day + '@sharex.us',
      'SEQUENCE:' + sequence,
      'DTSTAMP:' + time,
      'DTSTART;VALUE=DATE:' + compactDate(r.due),
      'DTEND;VALUE=DATE:' + compactDate(plus(r.due, 1)),
      'CLASS:PRIVATE',
      'TRANSP:TRANSPARENT',
      'SUMMARY:' + escapeIcs(label),
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

// Keep IDs across view changes only. Neither read nor save calendar identity in plan files.
const calendarSessions = new WeakMap()
export function mountRhythm(box, plan, { lang = 'en', changed = () => {} } = {}) {
  const t = (en, zh) => (lang === 'zh' ? zh : en)
  const name = (k) => text(k, lang)
  let state = (plan.rhythm = restoreRhythm(plan.rhythm))
  let today = localDay()
  let month = state.start.slice(0, 7)
  let filters = {}
  let note = ''
  const history = []
  const formatter = new Intl.DateTimeFormat(t('en-US', 'zh-CN'), {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const fullMonth = new Intl.DateTimeFormat(t('en-US', 'zh-CN'), {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  const weekdayName = new Intl.DateTimeFormat(t('en-US', 'zh-CN'), { weekday: 'short', timeZone: 'UTC' })
  const format = (s) => formatter.format(numberOf(s) * dayMs)
  function append(parent, tag, cls = '', label = '') {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (label) node.textContent = label
    parent.append(node)
    return node
  }
  function label(node, value) {
    node.setAttribute('aria-label', value)
    return node
  }
  function control(parent, tag, key, cls = '') {
    const node = append(parent, tag, cls)
    node.dataset.rh = key
    return node
  }
  function button(parent, key, caption, fn, cls = '') {
    const node = control(parent, 'button', key, cls)
    node.type = 'button'
    node.textContent = caption
    node.onclick = fn
    return node
  }
  function select(parent, key, caption, choices, value, onchange) {
    const field = label(control(parent, 'select', key), caption)
    for (const [k, v] of choices) append(field, 'option', '', v).value = k
    field.value = value
    field.onchange = () => onchange(field.value)
    return field
  }
  function dateField(parent, key, caption, date, min, max, onchange) {
    const input = label(control(parent, 'input', key), caption)
    input.type = 'date'
    input.min = min
    input.max = max
    input.value = date
    input.onchange = () => {
      if (!input.value || !validDate(input.value) || !input.validity.valid) {
        input.value = date
        note = t('Choose a date from ', '可选日期为 ') + min + ' – ' + max
        render()
        return
      }
      if (input.value !== date) onchange(input.value)
    }
  }
  function commit(action, message) {
    const result = revise(state, action, localDay())
    if (result === state) {
      note = t('No change. Check the dates and task status.', '未执行变更，请核对日期和任务状态。')
      render()
      return
    }
    history.push(state)
    if (history.length > 30) history.shift()
    plan.rhythm = state = result
    if (action.type === 'reset') {
      month = state.start.slice(0, 7)
      filters = {}
    }
    note = message
    changed()
    render()
  }
  function undo() {
    if (!history.length) return
    plan.rhythm = state = history.pop()
    filters = {}
    month = state.start.slice(0, 7)
    note = t('Last change undone.', '已撤回上次修改。')
    changed()
    render()
  }
  function show(scope, date = '') {
    filters = { ...filters, scope, date }
    note = ''
    today = localDay()
    if (scope === 'today' || scope === 'week') month = today.slice(0, 7)
    render()
  }
  function exportFile(rows) {
    const session = calendarSessions.get(plan) ?? { key: crypto.randomUUID(), sequence: 0 }
    const blob = new Blob([calendarIcs(rows, lang, new Date(), session.key, session.sequence)], {
      type: 'text/calendar;charset=utf-8',
    })
    const link = document.createElement('a')
    link.download = 'sharex-' + state.start + '.ics'
    const uri = URL.createObjectURL(blob)
    link.href = uri
    link.click()
    session.sequence++
    calendarSessions.set(plan, session)
    setTimeout(() => URL.revokeObjectURL(uri), 5000)
    note = t('Download requested. Import once to avoid duplicates.', '已请求下载。请勿重复导入。')
    render()
  }
  const root = document.createElement('div')
  box.replaceChildren(root)
  root.className = 'sx-rhythm'
  const screen = append(root, 'div', 'rh-screen')
  const status = append(root, 'div', 'rh-status')
  status.setAttribute('role', 'status')
  function render() {
    today = localDay()
    const focus = screen.contains(document.activeElement) ? document.activeElement.dataset.rh : null
    const expanded = screen.querySelector('.rh-settings')?.open ?? false
    const position = screen.querySelector('.rh-agenda')?.scrollTop ?? 0
    const editing = screen.querySelector('.rh-editor[open]')?.dataset.day
    screen.replaceChildren()
    const rows = timeline(plan, state, today)
    const selected = selectTasks(rows, filters)
    const summary = progress(rows)
    const exportable = selected.filter((x) => !x.blocked && !x.done)
    const title = append(screen, 'div', 'rh-top')
    const span = append(title, 'strong', '', state.start + ' – ' + rows.at(-1).due)
    span.title = t('Plan date range', '计划日期范围')
    append(title, 'b', 'rh-progress', summary.done + ' / 30 ' + t('complete', '已完成'))
    const meter = label(append(screen, 'progress'), t('All tasks complete', '全部任务完成进度'))
    meter.max = 30
    meter.value = summary.done
    const settings = append(screen, 'details', 'rh-settings')
    settings.open = expanded
    append(settings, 'summary', '', t('Start & cadence', '起始日与节奏') + ' · ' + name(state.cadence))
    const setup = append(settings, 'div', 'rh-controls')
    const reset = (start) =>
      commit(
        { type: 'reset', start, cadence: state.cadence },
        t('Open tasks replanned.', '已重新排定未完成任务。'),
      )
    dateField(setup, 'start', t('Start date', '开始日期'), state.start, '2000-01-01', '2098-12-31', reset)
    select(
      setup,
      'cadence',
      t('Work cadence', '任务节奏'),
      cadences.map((k) => [k, name(k)]),
      state.cadence,
      (cadence) =>
        commit({ type: 'reset', start: state.start, cadence }, t('Cadence updated.', '已调整任务节奏。')),
    )
    append(
      settings,
      'p',
      'rh-hint',
      t(
        'Resets unfinished dates only. Weekdays exclude weekends. Device dates apply.',
        '调整节奏或起始日会重排未完成任务。工作日不含周末，使用本机日期。',
      ),
    )
    const main = append(screen, 'div', 'rh-layout')
    const left = append(main, 'div', 'rh-month')
    const head = append(left, 'div', 'rh-top')
    const turn = (delta) => {
      const date = new Date(month + '-01T00:00:00Z')
      date.setUTCMonth(date.getUTCMonth() + delta)
      month = date.toISOString().slice(0, 7)
      render()
    }
    label(
      button(head, 'prev', '‹', () => turn(-1)),
      t('Previous month', '上个月'),
    ).disabled = month <= '2000-01'
    append(head, 'strong', '', fullMonth.format(numberOf(month + '-01') * dayMs))
    label(
      button(head, 'next', '›', () => turn(1)),
      t('Next month', '下个月'),
    ).disabled = month >= '2099-12'
    const cells = append(left, 'div', 'rh-grid')
    for (const day of t(
      ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
      ['一', '二', '三', '四', '五', '六', '日'],
    ))
      append(cells, 'span', '', day)
    for (const cell of monthCells(rows, month)) {
      if (!cell) {
        append(cells, 'i')
        continue
      }
      const ymd = cell.date
      const caption = ymd + ' · ' + cell.done + '/' + cell.total + ' ' + t('done', '已完成')
      const active = filters.date === ymd
      const node = label(
        button(cells, 'day-' + ymd, String(Number(ymd.slice(-2))), () => show('all', active ? '' : ymd)),
        caption,
      )
      node.disabled = !cell.total
      node.title = caption
      node.setAttribute('aria-pressed', String(active))
      if (ymd === today) node.setAttribute('aria-current', 'date')
      if (cell.total)
        node.dataset.state =
          cell.late || cell.conflicts || cell.blocked
            ? 'attention'
            : cell.done === cell.total
              ? 'done'
              : 'pending'
    }
    const key = append(left, 'div', 'rh-key')
    for (const [tag, txt] of [
      ['pending', name('open')],
      ['done', name('done')],
      ['attention', t('Needs review', '需处理')],
    ])
      append(key, 'span', tag, txt)
    const list = append(main, 'div', 'rh-list')
    const chips = append(list, 'div', 'rh-filters')
    const choices = ['all', 'today', 'week', 'open', 'done', 'milestones', 'late', 'blocked', 'conflicts']
    for (const scope of choices) {
      const n = selectTasks(rows, { scope }).length
      const isActive = !filters.date && (filters.scope || 'all') === scope
      if (!isActive && ['milestones', 'late', 'blocked', 'conflicts'].includes(scope) && !n) continue
      const node = button(chips, scope, name(scope) + ' ' + n, () => show(scope))
      node.setAttribute('aria-pressed', String(isActive))
    }
    const toolbar = append(list, 'div', 'rh-controls')
    function choose(k, caption, items) {
      select(
        toolbar,
        k,
        caption,
        [['', caption], ...items.map((s) => [s, name(s)])],
        filters[k] || '',
        (value) => {
          filters[k] = value
          note = ''
          render()
        },
      )
    }
    choose('channel', t('All channels', '全部渠道'), [...new Set(rows.map((x) => x.channel))])
    choose('role', t('All roles', '全部岗位'), roles)
    if (history.length) button(toolbar, 'undo', t('↶ Undo', '↶ 撤回'), undo)
    const notices = append(list, 'div', 'rh-controls')
    if (summary.late)
      button(
        notices,
        'catchup',
        t('Move overdue & following tasks to today or later', '从今天补排逾期和后续任务'),
        () => commit({ type: 'catchup' }, t('Overdue tasks replanned.', '已补排逾期任务。')),
      )
    if (summary.conflicts)
      button(notices, 'level', t('Resolve all role overlaps', '错开所有同岗位冲突'), () =>
        commit(
          { type: 'level' },
          t('Open tasks for the same role are on separate days.', '已错开同岗位未完成任务。'),
        ),
      )
    const counter = append(list, 'div', 'rh-top rh-count')
    append(counter, 'span', '', (filters.date || t('Showing', '已筛选')) + ' · ' + selected.length + ' / 30')
    if (filters.date || filters.channel || filters.role || (filters.scope && filters.scope !== 'all'))
      button(counter, 'clear-filter', t('Clear filters', '清除筛选'), () => {
        filters = {}
        note = ''
        render()
      })
    const agenda = label(append(list, 'div', 'rh-agenda'), t('Tasks in date order', '按日期排列的任务'))
    agenda.setAttribute('role', 'region')
    agenda.tabIndex = 0
    if (!selected.length)
      append(
        agenda,
        'p',
        'rh-empty',
        t(
          'No matching tasks. Try a different day or clear the filters.',
          '暂无匹配任务。请另选日期或清除筛选。',
        ),
      )
    for (const item of selected) {
      const id = item.day
      const unit = append(agenda, 'article', 'rh-row')
      unit.dataset.done = String(item.done)
      const description = item.task
      const check = label(control(unit, 'input', 'complete-' + id), description)
      check.type = 'checkbox'
      check.checked = item.done
      check.disabled = item.blocked
      check.onchange = () =>
        commit(
          { type: 'complete', day: id },
          item.done
            ? t('Task reopened.', '已重开任务。')
            : t('Task completed locally.', '已在本页标记完成。'),
        )
      const body = append(unit, 'div')
      const meta = append(body, 'div', 'rh-meta')
      const time = append(
        meta,
        'time',
        '',
        format(item.due) + ' ' + weekdayName.format(numberOf(item.due) * dayMs),
      )
      time.dateTime = item.due
      if (item.milestone) append(meta, 'strong', '', name(item.milestone))
      append(meta, 'span', '', name(item.channel) + ' · ' + name(item.role))
      for (const key of ['today', 'late', 'blocked', 'conflicts'])
        if (item[key]) append(meta, 'em', key, name(key))
      append(body, 'div', 'rh-task', description)
      if (item.done) continue
      const details = append(body, 'details', 'rh-editor')
      details.dataset.day = String(id)
      details.open = editing === String(id)
      const opener = append(details, 'summary', '', t('Manage', '调整任务'))
      opener.dataset.rh = 'manage-' + id
      label(opener, t('Manage task ', '调整任务 ') + id)
      details.ontoggle = () => {
        if (details.open)
          for (const other of agenda.querySelectorAll('details[open]'))
            if (other !== details) other.open = false
      }
      const tools = append(details, 'div', 'rh-controls')
      dateField(
        tools,
        'date-' + id,
        t('Move task to date', '单项移至指定日期'),
        item.due,
        state.start,
        '2099-12-30',
        (due) => commit({ type: 'date', day: id, due }, t('Only this date changed.', '仅更改了此任务日期。')),
      )
      select(
        tools,
        'role-' + id,
        t('Responsible role', '负责岗位'),
        roles.map((k) => [k, name(k)]),
        item.role,
        (role) =>
          commit({ type: 'assign', day: id, role }, t('Role changed locally.', '本页负责岗位已更换。')),
      )
      select(
        tools,
        'tag-' + id,
        t('Milestone', '里程碑'),
        [['', t('Set milestone', '设置里程碑')], ...milestones.map((k) => [k, name(k)])],
        item.milestone,
        (tag) =>
          commit(
            { type: 'tag', day: id, tag },
            t('Milestones describe planned work only.', '里程碑仅表示待办工作。'),
          ),
      )
      button(
        tools,
        'block-' + id,
        item.blocked ? t('Unblock', '解除受阻') : t('Mark blocked', '标为受阻'),
        () =>
          commit(
            { type: 'block', day: id },
            item.blocked
              ? t('Back in the queue.', '任务已恢复。')
              : t('Unblock before completion or export.', '请先解除受阻，再完成或导出。'),
          ),
      )
      button(
        tools,
        'defer-' + id,
        t('Defer this and later open tasks one slot', '此任务及后续未完成任务顺延一档'),
        () =>
          commit(
            { type: 'defer', day: id },
            t('Following open tasks moved by one slot.', '已顺延未完成任务。'),
          ),
      )
    }
    const foot = append(list, 'div', 'rh-export')
    const exportButton = button(foot, 'ics', t('Export .ics', '导出 .ics') + ' · ' + exportable.length, () =>
      exportFile(exportable),
    )
    exportButton.disabled = !exportable.length
    append(
      foot,
      'p',
      'rh-hint',
      t(
        'Visible open tasks only. Blocked tasks and draft text stay out. Private all-day reminders do not send or publish. Event IDs stay the same while this plan is open. Reloading the page or opening a file creates new IDs. Avoid importing duplicates.',
        '仅导出筛选内可执行的未完成事项。排除受阻任务和草稿正文。私人全天提醒不会发信或发布内容。当前计划在本页打开期间沿用同一组事件编号。刷新页面或打开文件会生成新编号，请勿重复导入。',
      ),
    )
    status.textContent = note
    if (position) agenda.scrollTop = position
    if (focus) {
      const target = Array.from(screen.querySelectorAll('[data-rh]')).find(
        (node) => node.dataset.rh === focus,
      )
      const fallback = screen.querySelector('[data-rh="undo"]') || screen.querySelector('[data-rh="all"]')
      const nextFocus = target && !target.disabled ? target : fallback
      nextFocus?.focus({ preventScroll: true })
    }
  }
  render()
}
