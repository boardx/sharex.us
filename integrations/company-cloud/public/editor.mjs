// Session state is keyed to the caller's current plan. No private edit history or
// review signals enter the exported plan. A draft always stays a private draft.
const sessions = new WeakMap()
const fields = ['title', 'body']
const snapshot = ({ title, body }) => ({ title, body })
const same = (a, b) => fields.every((key) => a[key] === b[key])
const letters = (text) => Array.from(text).length
const contact = /[\w.+-]{1,80}@[\w-]+(?:\.[\w-]+)+|\+?\d(?:[ ().-]*\d){8,}/giu
const credential =
  /(?:\b(?:password|passcode|api[ _-]?key|secret|token)|密码|密钥)\s*[:=：]\s*[^\s，。！？]+|\bbearer\s+\S+|\b(?:sk|rk|pk)[-_][a-z0-9_-]{8,}/giu
// Treat the reserved internal placeholder as a removable link even if pasted without a scheme.
const link =
  /(?:[a-z][a-z0-9+.-]{0,15}:\/\/|www\.|javascript:|data:|mailto:|\/\/)[^\s<>，。！？、）】]+|sharex-offline\.example/giu
const hidden =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu
const promise =
  /\b(?:guaranteed|guarantees|risk[- ]free|number one|world['’]s best|always succeeds?)\b|100\s*[%％]|绝对安全|保证(?:成功|增长|收益|效果)|全球第一|零风险|稳赚|百分之百/iu
const certification =
  /(?:已通过|已获得|取得了|全面通过)(?:所有|全部|各项|第三方)?认证|\b(?:fully certified|passed all (?:certifications|audits)|earned all certifications)\b/iu
const invitation =
  /\b(?:invite[- ]only|by invitation|invitation[- ]only|invited|invit(?:e|ation) (?:is )?(?:required|needed)|requires? an invitation)\b|受邀|仅邀|邀请制|需(?:要)?邀请|凭邀请/iu
const invitationWaived =
  /\bno invit(?:e|ation) (?:is )?(?:required|needed)\b|(?:无需|不需|不必)(?:要)?(?:受邀|邀请)/giu
const allAccess =
  /\b(?:(?:available|open|access) (?:to|for) (?:everyone|anyone|all|the public)|(?:anyone|everyone) can|open beta|no invit(?:e|ation) (?:is )?(?:required|needed))\b|(?:所有人|全体|任何人|所有用户|大家).{0,8}(?:开放|可用|可试用|可注册)|全面开放|公开(?:试用|开放)|无需邀请/iu
const commitments = new Set(['certification', 'claim', 'eligibility'])
const needsReview = (codes) => codes.some((code) => commitments.has(code))
const markup = /[<>]/u
const marker =
  /\b(?:TODO|TBD|FIXME)\b|\{\{.{1,128}?\}\}|\[(?:insert|name|link|title|待填).*?\]|待补充|待填写/iu
const notices = {
  title: ['Add a headline to identify this draft.', '请填写标题，方便区分这篇草稿。'],
  body: ['Add some text before handing this draft over.', '请先填写正文，再交接草稿。'],
  secret: [
    'Possible access credential. Remove it before copying or exporting.',
    '疑似含有访问凭据。请在复制或导出前移除。',
  ],
  contact: [
    'Possible email address or phone number. Remove it before copying or exporting.',
    '疑似含有邮箱或电话号码。请在复制或导出前移除。',
  ],
  link: [
    'Check the destination. Use the brief’s HTTPS origin without parameters or fragments.',
    '请检查链接。请使用简介中的 HTTPS 站点，去掉参数和片段。',
  ],
  hidden: [
    'Hidden control characters may change how the text reads.',
    '隐藏控制字符可能导致显示顺序异常。',
  ],
  markup: [
    'Use plain text. Remove angle brackets before handing this draft over.',
    '请使用纯文本，交接前删除尖括号。',
  ],
  certification: [
    'Check the certification scope and date. State what is still pending.',
    '请核对认证范围和日期，标明待认证的内容。',
  ],
  eligibility: [
    'The brief limits access to invitees. Keep that condition explicit and remove claims of public access.',
    '简介限定受邀用户使用。请保留邀请条件，移除向所有人开放的表述。',
  ],
  claim: [
    'An absolute claim needs support. Use specific, verifiable wording.',
    '发现绝对化承诺，请改成可核验的具体说法。',
  ],
  marker: [
    'An editorial placeholder is still visible. Fill or remove it.',
    '发现未填的占位符，请补充或移除。',
  ],
  length: [
    'House style suggests a headline of 72 characters or fewer.',
    '建议按编辑规范把标题精简到 72 字以内。',
  ],
}
const channelCheck = {
  website: ['I checked site ownership and page destination.', '我已核对官网管理权和目标页面。'],
  linkedin: [
    'I checked permission for the intended LinkedIn profile.',
    '我已核对目标 LinkedIn 账号的授权。',
  ],
  wechat: [
    'I checked Official Account permission and cover rights.',
    '我已核对公众号授权与封面使用权。',
  ],
  xiaohongshu: [
    'I checked usage rights and the draft in the official app.',
    '我已核对素材使用权和官方应用内的草稿。',
  ],
}
const risks = new Set(['secret', 'contact', 'link', 'hidden', 'markup'])
function safeDestination(raw, site) {
  try {
    if (/sharex-offline\.example/iu.test(raw)) return false
    const dest = new URL(raw)
    return (
      dest.protocol === 'https:' &&
      dest.origin === new URL(site).origin &&
      !dest.username &&
      !dest.password &&
      !/[?#\\]/.test(raw)
    )
  } catch {
    return false
  }
}
export function checkDraft(post, site, brief = '') {
  const result = []
  for (const key of fields) if (!post[key]?.replace(hidden, '').trim()) result.push(key)
  const text = post.title + '\n' + post.body
  if (text.search(credential) >= 0) result.push('secret')
  if (text.search(contact) >= 0) result.push('contact')
  if ((text.match(link) || []).some((raw) => !safeDestination(raw, site))) result.push('link')
  if (text.search(hidden) >= 0) result.push('hidden')
  if (text.search(markup) >= 0) result.push('markup')
  if (text.search(certification) >= 0) result.push('certification')
  if (text.search(promise) >= 0) result.push('claim')
  if (
    invitation.test(brief.replace(invitationWaived, '')) &&
    (!invitation.test(text) || text.search(invitationWaived) >= 0 || allAccess.test(text))
  )
    result.push('eligibility')
  if (text.search(marker) >= 0) result.push('marker')
  if (letters(post.title || '') > 72) result.push('length')
  return result
}
// Private files may retain unresolved promises for revision. Handoffs need an extra check.
function findingsFor(plan, post, i) {
  const initial = sessions.get(plan)?.original[i]
  const brief = plan.workbook?.input?.brief ?? (initial ? initial.title + '\n' + initial.body : '')
  return checkDraft(post, plan.site, brief)
}
export function handoffBlocker(plan) {
  return plan.drafts.find((post, i) => needsReview(findingsFor(plan, post, i)))?.channel ?? null
}
export function draftBlocker(plan) {
  return (
    plan.drafts.find((post) =>
      checkDraft(post, plan.site).some((code) => risks.has(code) || fields.includes(code)),
    )?.channel ?? null
  )
}
function redact(issue, text) {
  return text.replace({ contact, secret: credential, hidden }[issue], '')
}
function newSession(plan) {
  const original = plan.drafts.map((p) =>
    checkDraft(p, plan.site).some((code) => risks.has(code)) ? null : snapshot(p),
  )
  const reset = () => ({ facts: false, permission: false, checked: false })
  const reviews = plan.drafts.map(reset)
  const initial = plan.drafts.map(snapshot)
  let undo = [],
    redo = []
  function apply(changes, remember = true) {
    const batch = []
    let purge = false
    for (const { i, next } of changes) {
      const post = plan.drafts[i]
      if (same(post, next)) continue
      const before = snapshot(post)
      if ([before, next].some((p) => checkDraft(p, plan.site).some((code) => risks.has(code))))
        purge = true
      batch.push({ i, before, after: snapshot(next) })
      Object.assign(post, snapshot(next))
      initial[i] = snapshot(post)
      reviews[i] = reset()
    }
    if (!batch.length) return false
    // A privacy fix must not leave a sensitive revision available via Undo.
    if (purge) {
      undo = []
      redo = []
    } else if (remember) {
      undo.push(batch)
      undo = undo.slice(-30)
      redo = []
    }
    return true
  }
  function travel(back) {
    const stack = back ? undo : redo
    const batch = stack.pop()
    if (!batch) return false
    apply(
      batch.map(({ i, before, after }) => ({ i, next: back ? before : after })),
      false,
    )
    ;(back ? redo : undo).push(batch)
    return true
  }
  const state = {
    original,
    reviews,
    apply,
    travel,
    matches: () =>
      initial.length === plan.drafts.length && initial.every((p, i) => same(p, plan.drafts[i])),
    get canUndo() {
      return !!undo.length
    },
    get canRedo() {
      return !!redo.length
    },
  }
  sessions.set(plan, state)
  return state
}
const add = (parent, tag, text, cls) => {
  const n = document.createElement(tag)
  if (text !== undefined) n.textContent = text
  if (cls) n.className = cls
  parent.append(n)
  return n
}
function button(parent, name, text, fn) {
  const n = add(parent, 'button', text)
  n.type = 'button'
  n.dataset.editor = name
  n.onclick = fn
  return n
}
function field(parent, label, id, tag = 'input') {
  const l = add(parent, 'label', label)
  l.htmlFor = id
  const n = add(parent, tag)
  n.autocomplete = 'off'
  n.spellcheck = false
  n.id = id
  return n
}
const tidy = (text) =>
  text
    .trim()
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
function editPhrase(text, from, to) {
  // Literal, case-sensitive replacement, including literal $ characters. URLs stay intact.
  const parts = []
  let at = 0,
    hits = 0
  function replace(segment) {
    const split = segment.split(from)
    hits += split.length - 1
    parts.push(split.join(to))
  }
  for (const match of text.matchAll(link)) {
    replace(text.slice(at, match.index))
    parts.push(match[0])
    at = match.index + match[0].length
  }
  replace(text.slice(at))
  return { text: parts.join(''), hits }
}

export function mountEditor(box, plan, { lang, changed = () => {} }) {
  const t = (en, zh) => (lang === 'zh' ? zh : en)
  const { drafts, site } = plan
  const old = sessions.get(plan)
  const state = old?.matches() ? old : newSession(plan)
  box.replaceChildren()
  const root = add(box, 'div', undefined, 'sx-editor')
  const top = add(root, 'div', undefined, 'ed-row ed-top')
  const score = add(top, 'strong')
  score.setAttribute('role', 'status')
  const next = button(top, 'next', t('Next to review', '下一篇待核'), () => {
    const index = state.reviews.findIndex((r, i) => !r.checked && i > last)
    jump(index < 0 ? state.reviews.findIndex((r) => !r.checked) : index)
  })
  let last = -1
  const jump = (i) => {
    if (i < 0) return
    last = i
    const card = cards[i]
    const problem = findingsFor(plan, drafts[i], i)[0]
    let target = card.title
    if (problem && !checkDraft({ ...drafts[i], body: 'ok' }, site).includes(problem)) target = card.body
    else if (!problem) target = card.facts
    target.focus()
    target.scrollIntoView({ block: 'center' })
  }
  const undo = button(top, 'undo', t('Undo', '撤销'), () => {
    if (state.travel(true)) commit()
  })
  const redo = button(top, 'redo', t('Redo', '重做'), () => {
    if (state.travel(false)) commit()
  })
  const shortcuts = add(root, 'div', undefined, 'ed-row ed-jumps')
  const batch = add(root, 'details', undefined, 'ed-batch')
  add(batch, 'summary', t('Update a phrase across drafts', '跨渠道统一用词'))
  add(
    batch,
    'p',
    t(
      'Match exact text in titles and bodies. Links stay intact. Preview the count and choose channels.',
      '精确匹配标题和正文，保留链接。请先核对替换次数和渠道。',
    ),
  )
  const pair = add(batch, 'div', undefined, 'ed-pair')
  const from = field(add(pair, 'div'), t('Find', '查找'), 'sx-find')
  const to = field(add(pair, 'div'), t('Replace with', '替换为'), 'sx-replace')
  from.maxLength = 100
  to.maxLength = 100
  const scope = add(batch, 'div', undefined, 'ed-row')
  const include = drafts.map((post) => {
    const wrap = add(scope, 'label')
    const n = add(wrap, 'input')
    n.type = 'checkbox'
    n.checked = true
    n.dataset.include = post.channel
    const note = add(wrap, 'span', post.name)
    return { n, note }
  })
  const apply = button(batch, 'replace', t('Apply selected changes', '应用所选替换'), () => {
    const changes = propose()
    if (changes.length && state.apply(changes)) {
      from.value = to.value = ''
      commit()
      flash.textContent = t('Updated drafts', '已修改草稿') + ' · ' + changes.length
    }
  })
  const flash = add(batch, 'p')
  flash.setAttribute('role', 'status')
  const propose = () => {
    const changes = []
    const valid = !!from.value.trim() && from.value !== to.value
    let invalid = false
    drafts.forEach((post, i) => {
      const after = snapshot(post)
      let hits = 0
      if (valid)
        for (const key of fields) {
          const part = editPhrase(post[key], from.value, to.value)
          after[key] = part.text
          hits += part.hits
        }
      const { n, note } = include[i]
      n.disabled = !hits
      note.textContent = post.name + ' · ' + hits
      if (hits && n.checked) {
        if (
          checkDraft(after, site).some((x) => risks.has(x) || fields.includes(x)) ||
          after.body.length > 12000 ||
          after.title.length > 280
        )
          invalid = true
        changes.push({ i, next: after })
      }
    })
    apply.disabled = !changes.length || invalid
    flash.textContent = invalid
      ? t(
          'Check for blank fields, long replacements, private details or unsafe links.',
          '请核对空白字段、过长的替换、敏感信息或不安全链接。',
        )
      : ''
    return invalid ? [] : changes
  }
  batch.oninput = propose
  function commit() {
    refresh()
    changed()
  }
  function refresh() {
    const done = state.reviews.filter((r) => r.checked).length
    score.textContent = done + ' / ' + drafts.length + t(' reviewed here', ' 已在本页核对')
    next.disabled = done === drafts.length
    undo.disabled = !state.canUndo
    redo.disabled = !state.canRedo
    propose()
    for (const card of cards) card.sync()
  }
  const grid = add(root, 'div', undefined, 'ed-grid')
  const cards = drafts.map((post, i) => {
    const key = post.channel
    const jumpButton = button(shortcuts, 'jump', post.name, () => jump(i))
    jumpButton.dataset.jump = key
    const item = add(grid, 'article')
    item.dataset.channel = key
    const initial = state.original[i]
    const head = add(item, 'div', undefined, 'ed-row')
    add(head, 'h3', post.name)
    const badge = add(head, 'span', undefined, 'ed-badge')
    const title = field(item, t('Headline', '标题') + ' · ' + post.name, 'title-' + key)
    title.maxLength = 280
    const options = [
      ...new Set([...(post.alternatives || []), plan.experiment?.a, plan.experiment?.b, initial?.title]),
    ].filter(
      (x) =>
        typeof x === 'string' &&
        x.trim() &&
        x.length <= 280 &&
        !checkDraft({ title: x, body: 'OK' }, site).some((k) => risks.has(k)),
    )
    const alt = add(item, 'details', undefined, 'ed-options')
    add(alt, 'summary', t('Try a different headline', '试用备选标题'))
    const choices = options.map((text) =>
      button(alt, 'headline', text, () => {
        update({ title: text })
        alt.open = false
        title.focus()
      }),
    )
    alt.hidden = !choices.length
    const body = field(
      item,
      t('Edit draft', '编辑草稿正文') + ' · ' + post.name,
      'draft-' + key,
      'textarea',
    )
    body.rows = 6
    body.maxLength = 12000
    const stats = add(item, 'p', undefined, 'ed-stats')
    const actions = add(item, 'div', undefined, 'ed-row ed-actions')
    const select = button(actions, 'select', t('Select draft text', '选中草稿正文'), () => {
      body.focus()
      body.select()
      if (needsReview(findingsFor(plan, post, i))) {
        guidance.textContent = t(
          'Selected for editing. Review the flagged claims before handoff.',
          '已选中正文供编辑。交接前请复核标出的说法。',
        )
        return
      }
      guidance.textContent = t(
        'Copy the selection, then start your trial below. Paste it into a matching draft in your workspace, save it privately and reopen it to check your work. No social account is needed.',
        '复制选中的正文，从下方开始试用。在工作区选择对应渠道，将正文粘贴到草稿，私密保存后重新打开核对。保存草稿不需要绑定社交账号。',
      )
    })
    select.dataset.selectDraft = key
    select.setAttribute('aria-controls', body.id)
    const copy = button(actions, 'copy', t('Copy with headline', '复制标题和正文'), async () => {
      if (needsReview(findingsFor(plan, post, i))) return
      const text = post.title + (key === 'wechat' ? '\n' : '\n\n') + post.body
      try {
        await navigator.clipboard.writeText(text)
        guidance.textContent = t(
          'Copied the headline and body. Nothing was published.',
          '已复制标题和正文，未发布。',
        )
      } catch {
        body.focus()
        body.select()
        guidance.textContent = t(
          'Clipboard unavailable. Copy the selected body manually, then copy the headline separately.',
          '剪贴板不可用。请手动复制已选正文，再单独复制标题。',
        )
      }
    })
    const guidance = add(item, 'p', undefined, 'ed-tip')
    guidance.setAttribute('role', 'status')
    // Plain text is the interchange format. Only the visible title and body travel with it.
    const bridge = add(item, 'details', undefined, 'ed-bridge')
    bridge.dataset.handoff = key
    add(bridge, 'summary', t('Take this draft to your workspace', '把这份草稿带到工作区'))
    const steps = add(bridge, 'ol')
    const target = key === 'website' ? t('Other (manual)', 'Other（手动）') : post.name
    const max = { linkedin: 3000, xiaohongshu: 1000, website: 4000, wechat: 4000 }[key]
    const singleText = () => post.title.trim() + (key === 'wechat' ? '\n' : '\n\n') + post.body.trim()
    add(
      steps,
      'li',
      t(
        'Download just this post as a text file. Keep it private.',
        '将这一篇下载为文本文件，妥善保管。',
      ),
    )
    add(
      steps,
      'li',
      t(
        'Start the free trial below or sign in. Save your sign-in key in a password manager.',
        '在下方开始试用或登录，请用密码管理器保存登录密钥。',
      ),
    )
    add(
      steps,
      'li',
      t(
        'In Compose, select ' +
          target +
          ' and paste the text into Post text. Choose Save private draft, then reopen it in Drafts.',
        '在编辑器选择 ' + target + '，将文本粘贴到正文，保存为私稿，再打开草稿列表核对。',
      ),
    )
    const message = add(bridge, 'p')
    message.setAttribute('role', 'status')
    const row = add(bridge, 'div', undefined, 'ed-row')
    const one = button(row, 'one', t('Download post (.txt)', '下载单篇文本'), () => {
      if (one.disabled || findingsFor(plan, post, i).length || letters(singleText()) > max) return
      const url = URL.createObjectURL(new Blob([singleText()], { type: 'text/plain;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'sharex-post-' + key + '.txt'
      try {
        a.click()
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      message.textContent = t(
        'Download requested. No text was sent to your workspace.',
        '已请求下载。未上传到工作区。',
      )
    })
    const targetLink = document.getElementById('register')
    if (targetLink)
      button(row, 'trial', t('View trial details', '查看试用详情'), () => {
        targetLink.scrollIntoView({ block: 'center' })
        targetLink.focus({ preventScroll: true })
      })
    const edit = add(item, 'details', undefined, 'ed-tools')
    add(edit, 'summary', t('Refine & compare', '润色与对照'))
    const tools = add(edit, 'div', undefined, 'ed-row')
    const clean = button(tools, 'tidy', t('Clean spacing', '整理空白'), () =>
      update({ body: tidy(post.body) }),
    )
    const lead = button(tools, 'lead', t('Lead with selection', '将选中文本置顶'), () => {
      const start = body.selectionStart,
        end = body.selectionEnd,
        text = body.value.slice(start, end).trim()
      if (!text) {
        body.focus()
        editNote.textContent = t('Select a sentence in the body first.', '请先在正文中选择一句话。')
        return
      }
      const rest = (body.value.slice(0, start) + body.value.slice(end)).trim()
      update({ body: [text, rest].filter(Boolean).join('\n\n') })
    })
    const restore = button(tools, 'restore', t('Restore original', '还原初稿'), () => update(initial))
    const editNote = add(edit, 'p')
    const compare = add(edit, 'div', undefined, 'ed-pair ed-compare')
    const before = add(compare, 'div'),
      after = add(compare, 'div')
    add(before, 'strong', t('Original', '初稿'))
    add(after, 'strong', t('Current', '当前版本'))
    const original = add(before, 'p')
    if (initial) original.textContent = initial.title + '\n\n' + initial.body
    const current = add(after, 'p')
    const alerts = add(item, 'div', undefined, 'ed-issues')
    const review = add(item, 'div', undefined, 'ed-review')
    const facts = check(
      t('I verified the facts and supporting evidence.', '我已核对事实和证明材料。'),
      'facts',
    )
    const permission = check(t(...channelCheck[key]), 'permission')
    function check(text, name) {
      const label = add(review, 'label')
      const input = add(label, 'input')
      input.type = 'checkbox'
      input.dataset.review = name
      add(label, 'span', text)
      input.onchange = () => {
        const r = state.reviews[i]
        r[name] = input.checked
        r.checked = false
        refresh()
      }
      return input
    }
    const mark = button(review, 'mark', '', () => {
      const r = state.reviews[i]
      if (!r.checked && (!r.facts || !r.permission || findingsFor(plan, post, i).length)) return
      r.checked = !r.checked
      if (!r.checked) r.facts = r.permission = false
      last = i
      refresh()
    })
    add(review, 'p', post.review)
    function update(patch) {
      if (state.apply([{ i, next: { ...snapshot(post), ...patch } }])) commit()
    }
    title.oninput = () => update({ title: title.value })
    body.oninput = () => update({ body: body.value })
    function sync() {
      const reviewState = state.reviews[i]
      const findings = findingsFor(plan, post, i)
      const sensitive = findings.some((k) => risks.has(k))
      if (title.value !== post.title) title.value = post.title
      if (body.value !== post.body) body.value = post.body
      const chars = letters(post.body)
      const words = post.body.trim().split(/\s+/).filter(Boolean).length
      const long = (post.body.match(/\p{Script=Han}/gu) || []).length
      const minutes = Math.max(1, Math.ceil((words + long * 0.65) / 200))
      stats.textContent =
        t(
          letters(post.title) + ' headline characters · ' + chars + ' body characters',
          '标题 ' + letters(post.title) + ' 字 · 正文 ' + chars + ' 字',
        ) + (chars ? ' · ' + t('~' + minutes + ' min read', '预计阅读 ' + minutes + ' 分钟') : '')
      copy.disabled =
        sensitive || needsReview(findings) || findings.includes('title') || findings.includes('body')
      const excess = letters(singleText()) - max
      one.disabled = !!findings.length || excess > 0
      message.textContent = findings.length
        ? t(
            'Fix the draft warnings below before downloading this post.',
            '先处理下方的草稿提醒，再下载单篇。',
          )
        : excess > 0
          ? t(
              'Shorten the post by ' + excess + ' characters to fit this channel.',
              '请再精简 ' + excess + ' 个字符。',
            )
          : t(
              'Only the headline and body are included. You decide what to save.',
              '文件只含标题与正文。由你决定是否保存。',
            )
      select.disabled = sensitive || findings.includes('body')
      guidance.textContent = editNote.textContent = ''
      clean.disabled = post.body === tidy(post.body)
      lead.disabled = !post.body.trim() || sensitive
      restore.disabled = !initial || same(post, initial)
      compare.hidden = !initial || sensitive
      current.textContent = sensitive ? '' : post.title + '\n\n' + post.body
      choices.forEach((n) => (n.disabled = n.textContent === post.title))
      alerts.replaceChildren()
      if (needsReview(findings))
        add(
          alerts,
          'strong',
          t(
            'One-click copy and text handoff are paused. Revise the claims below or keep a private JSON draft.',
            '已暂停一键复制和文本交接。请复核下列内容并修改，或先保留私密 JSON 草稿。',
          ),
        )
      for (const code of findings) {
        const issue = add(alerts, 'div')
        issue.dataset.issue = code
        add(issue, 'span', t(...notices[code]))
        if (risks.has(code) && code !== 'markup') {
          button(issue, 'remove', t('Remove', '移除'), () => {
            const scrub = (text) =>
              code === 'link'
                ? text.replace(link, (raw) => (safeDestination(raw, site) ? raw : ''))
                : redact(code, text)
            update({ title: scrub(post.title), body: scrub(post.body) })
            body.focus()
          })
        } else {
          button(issue, 'locate', t('Edit', '修改'), () => {
            const re = { claim: promise, marker, certification, markup, eligibility: allAccess }[code]
            const titleHit = re?.exec(post.title)
            const target = titleHit || code === 'title' || code === 'length' ? title : body
            const hit = titleHit || re?.exec(post.body)
            target.focus()
            if (hit) target.setSelectionRange(hit.index, hit.index + hit[0].length)
          })
        }
      }
      const checked = reviewState.checked
      facts.checked = reviewState.facts
      permission.checked = reviewState.permission
      mark.disabled = findings.length > 0 || !facts.checked || !permission.checked
      mark.textContent = checked ? t('Revoke review', '撤销核对') : t('Mark reviewed', '标为已核对')
      badge.textContent = checked
        ? t('Reviewed', '已核对')
        : findings.length
          ? findings.length + t(' to fix', ' 项待改')
          : t('Private draft', '私密草稿')
      badge.dataset.state = checked ? 'ok' : findings.length ? 'warn' : 'pending'
      jumpButton.textContent = (checked ? '✓ ' : '') + post.name
    }
    return { sync, title, body, facts }
  })
  add(
    root,
    'p',
    t(
      'Checks run on this page and may miss issues. Reviews last for this session and reset on edits. This tool cannot grant publishing rights, post or schedule content.',
      '本地检查可能漏报。核对标记仅在本页本次会话中有效，修改后需重新核对。此工具不能获得发布权限、发布或排程。',
    ),
    'ed-limit',
  )
  refresh()
}
