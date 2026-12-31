import { replaceOne } from './entry.mjs'

// These functions are serialized into the guarded existing English client at build time.
// The file is read locally. Never store the file handle or submit without an explicit save.
function addImport({ section, content, ch, dest, transfer, owner, active, platforms, el }) {
  const choose = el(section, 'button', 'Import a ShareX post (.txt)', 'quiet')
  choose.type = 'button'
  choose.id = 'pickPost'
  const file = el(section, 'input')
  file.hidden = true
  choose.onclick = () => {
    if (!content.value && transfer.available()) file.click()
  }
  file.type = 'file'
  file.accept = '.txt,text/plain'
  file.id = 'postFile'
  const feedback = el(section, 'p', 'Only the text enters this editor. Review it before saving.')
  feedback.id = 'importFeedback'
  feedback.setAttribute('role', 'status')
  choose.setAttribute('aria-describedby', feedback.id)
  let turn = 0
  const changed = () => {
    turn++
    file.disabled = choose.disabled = !!content.value
    feedback.textContent = content.value
      ? 'Clear Post text before importing another file.'
      : 'Choose a post you downloaded from the planner.'
  }
  for (const field of [ch, dest, content]) field.addEventListener('input', changed)
  file.onchange = async () => {
    const pick = file.files?.[0]
    file.value = ''
    if (!pick || content.value || !owner) return
    const current = ++turn
    const allowed = pick.name.match(/^sharex-post-(linkedin|wechat|xiaohongshu|website)(?: \(\d+\))?\.txt$/i)
    if (!allowed || !pick.size || pick.size > 16000) {
      feedback.textContent = 'Choose a single ShareX post (.txt, up to 16 KB), or paste the text above.'
      return
    }
    try {
      const key = allowed[1].toLowerCase()
      const channel = key === 'website' ? 'other' : key
      const input = new TextDecoder('utf-8', { fatal: true })
        .decode(await pick.arrayBuffer())
        .replace(/\r\n?/g, '\n')
        .trim()
      // Switching back from a native file dialog may trigger the existing identity check.
      // Wait only for that check. Never issue a separate state request here.
      for (let i = 0; i < 36 && current === turn && file.isConnected && !transfer.available(); i++)
        await new Promise((resolve) => setTimeout(resolve, 100))
      if (
        current !== turn ||
        !file.isConnected ||
        !content.isConnected ||
        content.value ||
        file.disabled ||
        content.disabled
      )
        return
      if (!transfer.available() || active() !== owner || document.hidden || !navigator.onLine) {
        feedback.textContent = 'Wait for your session to be verified and choose the file again.'
        return
      }
      if (
        !input ||
        Array.from(input).length > platforms[channel].limit ||
        /[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]|-----BEGIN .*PRIVATE KEY|\b(?:sk_live_|sk_test_|bearer\s+|sx_[a-z0-9]{12})|\S+@\S+\.\S+/i.test(
          input,
        )
      ) {
        feedback.textContent =
          'Review the file for private details, unsupported characters or length. Paste only public text.'
        return
      }
      ch.value = channel
      ch.dispatchEvent(new Event('input', { bubbles: true }))
      ch.dispatchEvent(new Event('change', { bubbles: true }))
      dest.value = ''
      dest.dispatchEvent(new Event('input', { bubbles: true }))
      content.value = input
      content.dispatchEvent(new Event('input', { bubbles: true }))
      feedback.textContent =
        'Loaded for review. No tracking link added. Save to keep this draft in your workspace.'
      content.focus()
    } catch {
      if (current === turn && file.isConnected)
        feedback.textContent = 'Could not read this text file. Paste the post into Post text instead.'
    }
  }
}

function composeLayout({
  area,
  heading,
  ch,
  content,
  saveDraft,
  hint,
  copy,
  prompt,
  el,
  dest,
  previewRoute,
}) {
  const first = el(area, 'div', null, 'writeFirst')
  heading.after(first)
  heading.textContent = 'Write a private draft'
  for (const option of ch.options) {
    const title = {
      linkedin: 'LinkedIn',
      wechat: 'WeChat',
      xiaohongshu: 'Xiaohongshu',
      other: 'Other (manual)',
    }[option.value]
    if (title) option.text = title
  }
  first.append(ch.parentElement, content.parentElement)
  content.placeholder = 'What changed for your customers? Start with one useful detail.'
  const status = el(first, 'div', null, 'saveRow')
  saveDraft.className = 'primary'
  status.append(saveDraft, hint)
  const starter = area.querySelector('.studioStarter')
  const imported = el(first, 'div', null, 'importPost')
  if (starter) first.append(starter)
  prompt.parentElement.after(copy)
  const title = el(area, 'h3', 'Optional details')
  first.after(title)
  dest.parentElement.after(previewRoute)
  if (dest.value.trim()) {
    const warning = el(first, 'a', 'Check the landing page attached to this draft')
    dest.id = 'compose-destination'
    warning.href = '#compose-destination'
    status.before(warning)
  }
  return imported
}

function verifiedDraft({ state, item, transfer, el, area, owner, saved }) {
  if (
    !transfer.available() ||
    !owner ||
    owner !== state.workspace?.id ||
    !area.isConnected ||
    !area.querySelector('h2')?.textContent.startsWith('Drafts')
  )
    return
  const index = state.posts.findIndex(
    (p) =>
      p.id === item.id &&
      p.status === 'draft' &&
      p.content === item.content &&
      p.channel === item.channel &&
      !p.connection,
  )
  const card = index >= 0 && saved.children[index]
  const note = el(area, 'div', null, 'savedReceipt')
  area.prepend(note)
  note.setAttribute('role', 'status')
  note.tabIndex = -1
  if (!card) {
    el(note, 'b', 'Save not verified. Check Drafts before trying again.')
  } else {
    el(note, 'b', 'Saved privately. Nothing was scheduled or published.')
    const open = el(note, 'button', 'Reopen this draft', 'quiet')
    open.type = 'button'
    open.onclick = () => {
      if (!transfer.available() || state.workspace?.id !== owner || !card.isConnected) return
      const details = card.querySelector('details')
      if (details) details.open = true
      const field = details?.querySelector('textarea') || card
      field.tabIndex = 0
      field.focus()
      card.scrollIntoView({ block: 'start' })
    }
  }
  note.focus()
  note.scrollIntoView({ block: 'start' })
}

export function workspacePatch(source, html, stage) {
  const patch = (a, b) => {
    source = replaceOne(source, a, b)
  }
  patch(
    '    progress.replaceChildren()',
    "    progress.classList.remove('firstRun')\n    progress.replaceChildren()",
  )
  patch(
    "zone+' · '+visible.length+' posts · '",
    "zone+' · '+visible.length+(visible.length===1?' post · ':' posts · ')",
  )
  patch(
    '      title.textContent =\n        p.channel +',
    "      title.textContent =\n        (({linkedin:'LinkedIn',wechat:'WeChat',xiaohongshu:'Xiaohongshu'})[p.channel] || p.channel) +",
  )
  const action = "      action.className='quiet'"
  patch(
    action,
    action +
      `
      if (!state.posts.length && bill.access && !bill.pending && bill.trialEnd>Date.now()) {
        progress.classList.add('firstRun')
        progress.replaceChildren()
        el(progress,'small','WORKSPACE READY')
        el(progress,'h3','Write your first private draft')
        el(progress,'p','Start with your own text or edit an example. You can save and reopen it without connecting a social account.')
        action.className='primary'
        progress.append(action)
        el(progress,'small','Up to 5 AI requests a day, subject to capacity. Your trial ends without charge.')
      }`,
  )
  patch(
    '        if (tab===next || !leaveDraft()) return',
    `        if (tab===next) {
          $('tools').scrollIntoView()
          $('tools').querySelector('[data-repeat=body]')?.focus({preventScroll:true})
          return
        }
        if (!leaveDraft()) return`,
  )
  patch(
    "        await desk(focus)\n        $('tools').scrollIntoView()",
    `        await desk(focus)
        $('tools').scrollIntoView()
        if(next==='Compose')$('tools').querySelector('[data-repeat=body]')?.focus({preventScroll:true})`,
  )
  patch("  const starter=el(area,'div')", "  const starter=el(area,'div',null,'studioStarter')")
  const anchor = "    }\n  }\n  if (tab === 'Settings') {"
  patch(
    anchor,
    `      const fileSection=(${composeLayout.toString()})({area,heading,ch,content,saveDraft,hint,copy,prompt,el,dest,previewRoute});
      ${stage === 10 ? `(${addImport.toString()})({section:fileSection,content,ch,dest,transfer,owner:state.workspace?.id,active:()=>state.workspace?.id,platforms,el})` : ''}
` + anchor,
  )
  if (stage === 10) {
    patch(
      '        if(saveUncertain)return',
      '        const draftOwner=state.workspace?.id\n        if(saveUncertain)return',
    )
    const load = "        tab = 'Drafts'\n        await load()"
    patch(
      load,
      load +
        `
        ;(${verifiedDraft.toString()})({state,item,transfer,el,area,owner:draftOwner,saved:$('saved')})`,
    )
  }
  html = replaceOne(
    html,
    '</head>',
    `<style>
  #trialValue.firstRun {background:linear-gradient(110deg,#f1eeff,#f8f8ff);padding:clamp(15px,3vw,28px);color:#242044}
  #trialValue.firstRun small:first-child{color:#5435bd;font-size:11px;font-weight:750;letter-spacing:.085em;margin:0}
  #trialValue.firstRun small{display:block;text-align:left;line-height:1.45;margin:10px 0;color:#57516f}
  #trialValue.firstRun h3{margin:7px 0;font-size:clamp(21px,2.4vw,29px);line-height:1.2;letter-spacing:-.034em}
  #trialValue.firstRun p{margin:8px 0 14px;max-width:62ch}
  #trialValue.firstRun .primary,#tools .writeFirst .primary{margin:0;background:#5035be;color:white;padding:12px 16px;border-radius:10px;font-size:15px;font-weight:650}
  #tools .writeFirst{max-width:760px}
  #tools .writeFirst textarea{min-height:135px;line-height:1.5;font-size:16px}
  #tools .writeFirst p {font-size:14px;line-height:1.45;color:#544e70;margin:7px 0}
  #tools .studioStarter,#tools .importPost:not(:empty),#tools .savedReceipt{padding:15px 18px;border:1px solid #e1def0;background:white;border-radius:14px;margin-top:14px}
  #tools .importPost label{margin:0}
  #tools .importPost input[hidden]{display:none}
  #tools .importPost button{margin:0}
  #tools .savedReceipt{margin:0 0 16px;background:#edfaf6;color:#16483b}
  #tools .savedReceipt button{display:block;margin:10px 0 0}
  </style></head>`,
  )
  return { source, html }
}
