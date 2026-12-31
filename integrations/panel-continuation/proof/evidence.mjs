// One English exercise. No imported timings, user identifiers or persisted content.
export const brief = 'Our studio turns product demos into short launch films for startup founders.'
export function agentDraft(createPlan) {
  const plan = createPlan({brief, lang:'en', url:'https://example.com', goal:'Book demos', channels:['linkedin']})
  const draft = plan?.drafts?.[0]
  if (plan?.mode !== 'rules_only' || draft?.channel !== 'linkedin' || draft?.status !== 'private_draft' ||
      !draft.body?.trim()) throw Error('Draft unavailable')
  return draft.body
}

export function matchesDraft(expected, actual) {
  return !!expected?.id && !!expected?.campaign && typeof expected?.content === 'string' && !!expected.content.trim() &&
    expected.channel === 'linkedin' && actual?.status === 'draft' && actual.connection === null &&
    ['id','channel','campaign','content'].every(key => expected[key] === actual[key])
}

export function validInvitation(text) {
  const urls = text.match(/https?:\/\/[^\s]+/gi) ?? []
  return text.trim().length >= 20 && text.length <= 600 && urls.length === 1 &&
    /^https:\/\/example\.com\/?[.!?]?$/i.test(urls[0]) && /\bdemo\b/i.test(text) && /\bfounders?\b/i.test(text)
}

function memory() {
  let copy
  return {
    save(post) { copy = structuredClone(post); return {ok:true} },
    read() { return structuredClone(copy) },
    clear() { copy = undefined },
  }
}

// The two legs share a fixed brief and a private store. Only this instance can issue a result.
export function comparison(createPlan, store = memory(), now = () => performance.now()) {
  let active, manual, agent, stage = 'ready'
  const snapshot = () => ({
    stage, manual, agent,
    delta: manual && agent ? manual.ms - agent.ms : null,
    elapsed: active ? Math.floor(now() - active.start) : null,
  })
  function begin() {
    if (!['ready','baseline'].includes(stage)) return
    const start = now()
    const text = manual ? agentDraft(createPlan) : ''
    active = {start, text, steps:[], revisions:0}
    stage = 'writing'
    return text
  }
  function save(content) {
    if (stage !== 'writing' || typeof content !== 'string') return false
    const text = content.trim()
    if (!validInvitation(text)) return false
    const post = {id:crypto.randomUUID(), content:text, channel:'linkedin', campaign:'studio-demo-v1', status:'draft', connection:null}
    if (!manual && !active.revisions) active.steps.push('Write')
    else if (text !== active.text) active.steps.push('Edit')
    try {
      if (store.save({...post})?.ok !== true) throw Error()
    } catch {
      stage = 'failed'
      return false
    }
    active.steps.push('Save')
    active.post = post
    stage = 'saved'
    return true
  }
  function reopen() {
    if (stage !== 'saved') return
    try {
      const post = store.read(active.post.id)
      if (matchesDraft(active.post, post)) {
        active.steps.push('Reopen')
        stage = 'review'
        return post.content
      }
    } catch { /* No receipt on a failed read. */ }
    stage = 'failed'
  }
  function revise() {
    if (stage !== 'review') return
    active.steps.push('Request changes')
    active.revisions++
    active.text = active.post.content
    active.post = null
    stage = 'writing'
    return active.text
  }
  function complete({facts, audience, action} = {}) {
    if (stage !== 'review' || ![facts,audience,action].every(v => v === true)) return false
    // Recheck the very version reviewed before accepting a completion.
    try {
      if (!matchesDraft(active.post,store.read(active.post.id))) throw Error()
      const ms = Math.floor((now() - active.start) / 10) * 10
      if (!Number.isSafeInteger(ms) || ms < 1000 || ms > 86400000) throw Error()
      const receipt = Object.freeze({ms, revisions:active.revisions, checks:3,
        steps:Object.freeze([...active.steps,'Review'])})
      store.clear()
      active = undefined
      if (manual) { agent = receipt; stage = 'done' }
      else { manual = receipt; stage = 'baseline' }
      return true
    } catch {
      stage = 'failed'
      return false
    }
  }
  return {begin, save, reopen, revise, complete, snapshot}
}
