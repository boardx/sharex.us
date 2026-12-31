// Build-time adapter for the frozen English bundle. No authorization, service or storage changes.
const stepStyle = `
  #join, #recovery form { padding:22px 25px; line-height:1.45; color:#221e39; max-height:90vh; max-height:90dvh }
  #join .bar { flex-wrap:nowrap; gap:8px }
  #join h2, #recovery h2 { font-size:23px; line-height:1.15; letter-spacing:-.035em }
  #join .startStep, #recovery .startStep { display:block; color:#5137c4; text-align:left; font-size:11px; font-weight:700; letter-spacing:.09em; text-transform:uppercase; margin-bottom:5px }
  #join button:not(.primary), #recovery button:not(.primary) { min-height:33px; font-size:13px; font-weight:550 }
  #join #close { color:#524e66; border:1px solid #dad9e8; border-radius:8px; padding-inline:10px }
  #join #import {margin:0; font-size:14px}
  #join #handoverSummary {margin:13px 0; border-radius:11px; padding:11px 13px; background:#f4f2ff; color:#32265f}
  #handoverSummary:has(#reviewImport:not([hidden])) {padding-bottom:4px}
  #join .draftChoices {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}
  #join #forget {color:#714656}
  #join #trialTerms {margin:10px 0 13px; color:#56516e; font-size:13px}
  #join #trialTerms button {padding:0 0 0 5px; min-height:0}
  #join input:not([type=checkbox]) {padding:10px 12px; font-size:16px; line-height:1.25; margin:4px 0 11px; background:white}
  #join #existing:not([hidden]) {display:block; margin-top:13px}
  #join #existing input {margin-bottom:5px}
  #join #signHelp {font-size:13px;color:#5b5675}
  #join label,#recovery label {font-size:14px;font-weight:600}
  #join #terms, #recovery label {display:block; cursor:pointer; margin:12px 0; font-weight:500; line-height:1.5}
  #join #terms a {color:#4a34af}
  #join [type=checkbox], #recovery [type=checkbox] {width:17px; height:17px; vertical-align:middle; margin:0 5px 0 0; accent-color:#5942d8}
  #join .primary, #recovery .primary {min-height:45px; white-space:normal; line-height:1.3; padding:11px}
  #join #error:empty {display:none}
  #join #error:not(:empty) {color:#922b38;border-left:3px solid currentColor;padding:4px 9px;font-size:14px; margin:8px 0}
  #join [aria-invalid=true] {border-color:#b11042; outline-color:#b11042}
  #join :focus-visible,#recovery :focus-visible {outline-color:#5e48d3}
  @media(max-width:520px) {
   #join,#recovery form {padding:16px;line-height:1.4}
   #join h2,#recovery h2 {font-size:21px}
   #join #handoverSummary {margin:10px 0;padding:9px 10px}
   #join #import {font-size:13px}
   #join #trialTerms {line-height:1.4}
   #join #forget {font-size:12px}
  }
  @media(max-width:360px) {
    #dialog, #recovery {width:96vw;max-width:96vw}
    #join,#recovery form {padding:12px}
    #join #terms {font-size:13px}
    #join #handoverSummary {margin:8px 0;padding:8px}
    #join #trialTerms {margin:8px 0}
    #join #trialTerms button {min-height:24px}
    #join .draftChoices button {font-size:12px}
  }
`
const storageStyle = `
  #recovery #keyNext {font-size:14px;color:#3c2d84;background:#f3f1ff;padding:10px 13px;border-radius:11px}
  #recovery .keyHelp {color:#534e6c;font-size:14px}
  #recovery .keyBox {border:1px solid #dedbf0;border-radius:12px}
  #recovery #secret {background:transparent;font:15px/1.5 ui-monospace,monospace; margin:0;padding:14px;user-select:all;word-break:break-all;}
  #recovery #secret[aria-hidden=true] {visibility:hidden;user-select:none;position:relative}
  #recovery #secret[aria-hidden=true]::after {content:'Key hidden';visibility:visible;position:absolute;inset:0;display:grid;place-items:center;color:#56516e;background:#f8f7fc;border-radius:12px}
  #recovery .keyButtons {display:flex;justify-content:space-between;flex-wrap:wrap;border-top:1px solid #dedbf0;padding:3px 12px}
  #recovery .keyButtons [disabled] {cursor:default;opacity:.6}
  #recovery #keyNotice {display:block;text-align:left;margin:7px 0;color:#4635a7}
`

// Inlined in the existing JS, loaded under its content-addressed name by the caller.
function setupJoin() {
  const join = $('join')
  const controls = [$('name'), $('destination'), $('consent')]
  function clearProblem() {
    for (const field of controls) {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-errormessage')
    }
    set('error', '')
  }
  function problem(field, message) {
    field.setAttribute('aria-invalid', 'true')
    field.setAttribute('aria-errormessage', 'error')
    set('error', message)
    field.focus()
    field.scrollIntoView({ block: 'nearest' })
    return false
  }
  // Match the original bare-domain normalization in the submit handler and public URL rules in shared.ts.
  function validSite(raw) {
    if (!raw) return true
    const withScheme = /^[a-z0-9.-]+\.[a-z]{2,63}(?:[/?#]|$)/i.test(raw) ? 'https://' + raw : raw
    if (withScheme.length > 1500 || !/^https:\/\/[^@/\s]+(?:[/?#]|$)/i.test(withScheme)) return false
    try {
      const u = new URL(withScheme)
      const host = u.hostname.toLowerCase().replace(/\.$/, '')
      return (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !u.port &&
        /^[a-z0-9.-]+\.[a-z]{2,63}$/.test(host) &&
        !/\.(localhost|local|invalid|internal|lan|home|test)$/.test(host) &&
        !(
          ['sharex.us', 'www.sharex.us', 'sharex-studio.boardx.workers.dev'].includes(host) &&
          u.pathname.startsWith('/r/')
        )
      )
    } catch {
      return false
    }
  }
  function ready() {
    clearProblem()
    if (!value('name') || /[\u0000-\u001f]/.test(value('name')))
      return problem($('name'), 'Name your workspace. A team or project name works.')
    if (!validSite(value('destination')))
      return problem(
        $('destination'),
        'Use a public HTTPS page or leave the website blank. You can add it later.',
      )
    if (!$('consent').checked)
      return problem($('consent'), 'Please review the Terms and Privacy Policy before continuing.')
    return true
  }
  join.addEventListener('input', clearProblem)
  $('forget').addEventListener(
    'click',
    (e) => {
      if (!confirm('Discard both drafts and leave signup? Your edits will be lost.')) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    true,
  )
  join.addEventListener(
    'invalid',
    (e) => {
      if (login || !controls.includes(e.target)) return
      e.preventDefault()
      ready()
    },
    true,
  )
  return { clearProblem, ready }
}
function setupStorage() {
  const screen = $('recovery'),
    key = $('secret'),
    toggle = $('keyToggle'),
    select = $('keySelect')
  const checkbox = screen.querySelector('input')
  const hide = () => {
    if (window.getSelection()?.containsNode(key, true)) window.getSelection().removeAllRanges()
    key.setAttribute('aria-hidden', 'true')
    toggle.textContent = 'Show key'
    toggle.setAttribute('aria-expanded', 'false')
    select.disabled = true
    set('keyNotice', '')
  }
  const show = () => {
    key.removeAttribute('aria-hidden')
    toggle.textContent = 'Hide key'
    toggle.setAttribute('aria-expanded', 'true')
    select.disabled = false
  }
  toggle.onclick = () => (key.hasAttribute('aria-hidden') ? show() : hide())
  select.onclick = () => {
    if (!screen.open || key.hasAttribute('aria-hidden')) return
    const pick = window.getSelection()
    if (pick) {
      const range = document.createRange()
      range.selectNodeContents(key)
      pick.removeAllRanges()
      pick.addRange(range)
    }
    set(
      'keyNotice',
      pick && !pick.isCollapsed
        ? 'Selected. Use your device’s Copy command and save it in your password manager.'
        : 'Select the key and save it in your password manager.',
    )
  }
  // Never write the key to the clipboard, a log, an attribute or web storage.
  const cover = () => {
    if (screen.open) hide()
  }
  window.addEventListener('blur', cover)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cover()
  })
  screen.addEventListener('close', () => {
    key.textContent = ''
    checkbox.checked = false
  })
  return function prepare() {
    checkbox.checked = false
    set(
      'keyNext',
      generated
        ? 'Two drafts saved privately. Next, review either draft in your workspace.'
        : 'Your trial is ready. Next, create your first private draft without connecting a social account.',
    )
    show()
  }
}
export function signupPatch(source, html, stage) {
  function insert(text, search, replacement) {
    const i = text.indexOf(search)
    if (i < 0 || text.indexOf(search, i + search.length) !== -1)
      throw Error('English signup base changed: ' + search.slice(0, 24))
    return text.slice(0, i) + replacement + text.slice(i + search.length)
  }
  const script = (a, b) => {
    source = insert(source, a, b)
  }
  const markup = (a, b) => {
    html = insert(html, a, b)
  }
  if (stage >= 7) {
    markup('</head>', '<style>' + stepStyle + (stage >= 8 ? storageStyle : '') + '</style>\n  </head>')
    markup('<dialog id="dialog">', '<dialog id="dialog" aria-labelledby="title">')
    markup(
      '<h2 id="title"></h2>',
      '<div><small id="trialStep" class="startStep">Step 1 of 2 · Free trial</small><h2 id="title"></h2></div>',
    )
    const first = html.indexOf('            <button type="button" class="quiet" id="forget"')
    const last = html.indexOf('            <label id="terms"', first)
    if (first < 0 || last < 0) throw Error('Signup controls changed')
    markup(
      html.slice(first, last),
      `            <div id="handoverSummary">
              <p id="import" role="status"></p>
              <div class="draftChoices">
                <button type="button" class="quiet" id="reviewImport" hidden>Review drafts before signup</button>
                <button type="button" class="quiet" id="forget" hidden>Discard drafts</button>
              </div>
            </div>
            <label for="name">Workspace name</label>
            <input id="name" maxlength="50" autocomplete="off" required placeholder="Your team or project" />
            <label for="destination">Website for tracking links (optional)</label>
            <input type="text" inputmode="url" maxlength="1500" autocapitalize="off" autocomplete="off" spellcheck="false" id="destination" placeholder="example.com" />
            <div id="trialTerms"><span id="trialRules"></span><button type="button" id="askPlan" class="quiet">Ask about this plan</button></div>
`,
    )
    markup(
      '<p id="error" role="alert"></p>',
      '<p id="signHelp" hidden>Use the sign-in key you saved when you created your workspace.</p><p id="error" role="alert"></p>',
    )
    script(
      'function openForm(existing) {',
      'const onboardingJoin=(' +
        setupJoin.toString() +
        ")()\nfunction openForm(existing) {\n  onboardingJoin.clearProblem()\n  $('trialStep').hidden=existing\n  $('signHelp').hidden=!existing",
    )
    script("'Start a 7-day trial · ' + selected + ' preference'", "'Start your 7-day trial'")
    script(
      "set('trialTerms', 'No card required. Trial includes up to 5 AI requests per day and no paid API access. It ends without charge. If you subscribe, ' + selected +\n    ' costs $' + plans[selected] + ' USD per month starting on the day you pay. It renews monthly until canceled.')",
      "set('trialRules', 'No card or automatic charge. Up to 5 AI requests per day and no paid API access. '+selected+' costs $'+plans[selected]+' USD per month only if you subscribe. Billing starts on payment and renews until canceled.')",
    )
    script(
      'Ready to save 2 private drafts for LinkedIn and Xiaohongshu. Nothing will be published. Save your workspace key on the next screen to sign in again.',
      'Ready to save 2 private drafts for LinkedIn and Xiaohongshu. Nothing will be published. Next, save your sign-in key.',
    )
    script(
      'Start with an empty workspace. No social account required. Save your workspace key on the next screen to sign in again.',
      'Start with an empty workspace. No social account needed. Next, save your sign-in key.',
    )
    script(
      "$('dialog').showModal()",
      "$('dialog').showModal()\n  $(login?'key':'name').focus({preventScroll:true})\n  $('join').scrollTop=0",
    )
    // A tracked signup opens the modal while the existing boot guard still hides it.
    // Restore focus only after identity checks reveal the page.
    const reveal =
      "    document.getElementById('boot-note').remove()\n    document.body.removeAttribute('data-pending')"
    script(
      reveal,
      reveal +
        "\n    if ($('dialog').open && !query.has('support')) $(login?'key':'name').focus({preventScroll:true})",
    )
    script('  const info = brief()', '  if (!onboardingJoin.ready()) return\n  const info = brief()')
  }
  if (stage >= 8) {
    const first = html.indexOf('      <dialog id="recovery">')
    const last = html.indexOf('      <dialog id="support">', first)
    if (first < 0 || last < 0) throw Error('Recovery step changed')
    markup(
      html.slice(first, last),
      `      <dialog id="recovery" aria-labelledby="keyHeading" aria-describedby="keyNext keyHelp">
        <form method="dialog" autocomplete="off">
          <small class="startStep">Step 2 of 2 · Workspace created</small>
          <h2 id="keyHeading">Save your sign-in key</h2>
          <p id="keyNext"></p>
          <p class="keyHelp" id="keyHelp">This is your only way to sign back in. Save it in your password manager before leaving. Never send it to anyone, including support.</p>
          <div class="keyBox">
            <code id="secret" translate="no" spellcheck="false"></code>
            <div class="keyButtons">
              <button type="button" class="quiet" id="keyToggle" aria-controls="secret" aria-expanded="true">Hide key</button>
              <button type="button" class="quiet" id="keySelect">Select key</button>
            </div>
          </div>
          <small id="keyNotice" role="status"></small>
          <label><input required type="checkbox" autocomplete="off" />I have saved my key</label>
          <button class="primary">Enter workspace</button>
        </form>
      </dialog>
`,
    )
    script("  set('secret', result.token)", "  prepareStorage()\n  set('secret', result.token)")
    script(
      "$('recovery').oncancel = (e) => e.preventDefault()",
      'const prepareStorage=(' +
        setupStorage.toString() +
        ")()\n$('recovery').oncancel = (e) => e.preventDefault()",
    )
  }
  return { source, html }
}
