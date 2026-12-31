import {comparison,validInvitation} from './evidence.mjs'

const seconds = ms => (ms / 1000).toFixed(2) + ' s'
let ticking
export function mountExercise(box, createPlan, lang) {
  clearInterval(ticking)
  const run = comparison(createPlan)
  const zh = lang === 'zh'
  const jump = document.querySelector('#timeJump')
  jump.textContent = zh ? '实测英文私稿 ↓' : 'Time your first draft ↓'
  jump.onclick = () => {
    box.open = true
    box.querySelector('summary').focus({preventScroll:true})
    box.scrollIntoView({block:'start'})
  }
  box.hidden = false
  box.innerHTML = `<summary>${zh?'英文私稿实测 · 只在当前页面有效':'Is the Agent faster for your first draft?'}</summary>
    <section id="timeLab" lang="en">
      <div class="labBrief"><b>LINKEDIN &nbsp; / &nbsp; FICTIONAL BRIEF</b>
        <h2>Invite founders to request a demo</h2>
        <p>A studio turns product demos into short launch films for startup founders. Write a short post using “founders”, “demo” and https://example.com. Use only these facts.</p>
      </div>
      <div class="labStats">
        <div>01 · Manual<strong id="manualTime">—</strong><small></small></div>
        <div>02 · Local Agent<strong id="agentTime">—</strong><small></small></div>
        <div>Time saved<strong id="timeDelta">Unknown</strong><small>One draft only</small></div>
      </div>
      <p id="timeStatus" role="status"></p>
      <textarea id="timedPost" hidden rows="4" maxlength="600" spellcheck="false" autocomplete="off" aria-label="LinkedIn draft" placeholder="Write the invitation in your own words…"></textarea>
      <fieldset id="timeQuality" hidden><legend>Check the reopened version</legend>
        <label><input type="checkbox" name="facts"> Accurate offer, no added claims</label>
        <label><input type="checkbox" name="audience"> Clear to startup founders</label>
        <label><input type="checkbox" name="action"> Demo invitation and correct link</label>
      </fieldset>
      <div class="row">
        <button id="timeNext" type="button"></button>
        <button id="timeRevise" type="button" hidden>Needs edits</button>
        <button id="timeReset" type="button">Clear exercise</button>
        <b id="timeClock" hidden></b>
      </div>
      <p>Both timers include edits, saving, reopening, review and breaks. The Agent uses local rules. Only this tab holds the drafts. Switching languages or plans clears the exercise.</p>
    </section>`
  const find = id => box.querySelector('#'+id)
  const next = find('timeNext'), post = find('timedPost'), quality = find('timeQuality')
  const status = find('timeStatus'), clock = find('timeClock'), revise = find('timeRevise')
  const checks = () => Object.fromEntries([...quality.elements].map(x => [x.name,x.checked]))
  const words = {
    ready:['Start manual draft','Write it yourself first. Save the draft here, reopen it and check all three criteria.'],
    writing:['Save in this tab','Use 20–600 characters, including https://example.com. Edit until ready.'],
    saved:['Reopen saved draft','Saved in tab memory. Reopen this exact version to review it.'],
    review:['Finish review','The saved text matches. Use the same standard for both drafts.'],
    baseline:['Start Agent draft','Manual baseline complete. The Agent will draft the same post. Edit and review it yourself.'],
    done:['Check example costs','Both drafts passed your review. The step counts include writing or editing, saves, reopens and reviews. One exercise cannot predict monthly savings or cloud performance.'],
    failed:['Restart exercise','Timing or draft verification failed. No comparison is available. Clear this run and try again.']
  }
  function draw() {
    const {stage,manual,agent,delta,elapsed} = run.snapshot()
    ;[next.textContent,status.textContent] = words[stage]
    next.disabled = stage === 'review' && !Object.values(checks()).every(Boolean)
    post.hidden = !['writing','review'].includes(stage)
    post.readOnly = stage !== 'writing'
    quality.hidden = revise.hidden = stage !== 'review'
    for (const [id,receipt] of [['manualTime',manual],['agentTime',agent]]) {
      if (!receipt) continue
      const el = find(id)
      el.textContent = seconds(receipt.ms)
      el.nextElementSibling.textContent = '3/3 checks · '+receipt.steps.length+' steps · '+receipt.steps.join(' › ')
    }
    if (delta !== null) {
      find('timeDelta').textContent = delta < 0 ? seconds(-delta)+' slower' : delta === 0 ? 'Same time' : seconds(delta)
    }
    clearInterval(ticking)
    clock.hidden = elapsed === null || stage === 'failed'
    if (!clock.hidden) {
      const tick = () => {clock.textContent = Math.floor(run.snapshot().elapsed / 1000)+' s elapsed'}
      tick()
      ticking = setInterval(tick,500)
    }
  }
  function clear() {
    mountExercise(box, createPlan, lang)
    find('timeNext').focus()
  }
  post.oninput = () => {
    if (validInvitation(post.value)) status.textContent = words.writing[1]
  }
  quality.onchange = draw
  revise.onclick = () => {
    post.value = run.revise()
    for (const checkbox of quality.elements) checkbox.checked = false
    draw()
    post.focus()
  }
  find('timeReset').onclick = clear
  next.onclick = () => {
    const {stage} = run.snapshot()
    if (stage === 'done') return document.querySelector('#reviewJump').click()
    if (stage === 'failed') return clear()
    if (stage === 'ready' || stage === 'baseline') {
      try { post.value = run.begin() }
      catch { status.textContent = 'Agent unavailable. No time comparison is possible.'; return }
    } else if (stage === 'writing') {
      if (!run.save(post.value) && run.snapshot().stage === 'writing') {
        status.textContent = 'Include “founders”, “demo” and only the link https://example.com (20–600 characters).'
        post.focus()
        return
      }
      post.value = ''
    } else if (stage === 'saved') {
      post.value = run.reopen() ?? ''
    } else if (stage === 'review') {
      run.complete(checks())
      for (const checkbox of quality.elements) checkbox.checked = false
      post.value = ''
    }
    draw()
    if (!post.hidden) post.focus()
  }
  draw()
}

// Reuse historical fee arithmetic, never project a single local run into daily or monthly value.
export function mountCosts(node, {getPrice,lang}, savings) {
  const t = (a,b) => lang === 'en' ? a : b
  node.innerHTML = `<details><summary>${t('What would the trial cost to continue?','试用后继续使用要多少钱？')}</summary>
    <p>${t('Historical USD examples. Leave unknowns blank. Enter 0 only for confirmed zero costs.','历史美元示例。未知留空，已确认无成本才填 0。')}</p>
    <div class="sx-return-fields"></div><output></output></details>`
  const fields = node.querySelector('div')
  for (const [key,en,zh] of [['setup','One-time setup','一次性接入'],['extras','Monthly extras','每月额外费用'],['budget','Monthly limit','每月预算上限']]) {
    const label = document.createElement('label')
    label.textContent = t(en,zh)+' (USD)'
    label.insertAdjacentHTML('beforeend','<input type="number" data-return="'+key+'" min="0" max="1000000" step="0.01" autocomplete="off">')
    fields.append(label)
  }
  const money = n => n === null ? t('Unknown','未知') : '$'+n.toFixed(2)
  function refresh() {
    const {daily,free,planPrice} = getPrice()
    const costs = {daily,planPrice:free?null:planPrice}
    for (const input of fields.querySelectorAll('input')) costs[input.dataset.return] = input.validity.valid ? input.valueAsNumber : null
    const result = savings(costs)
    node.querySelector('output').textContent = t('First month ','首月 ')+money(result.firstCost)+t(' · Later months ',' · 之后每月 ')+money(result.regularCost)+
      (result.firstBudgetFits===false?t(' · Over budget',' · 超出预算'):'')+t(' · Monthly time value unknown',' · 每月省时价值未知')
  }
  fields.oninput = refresh
  return refresh
}
