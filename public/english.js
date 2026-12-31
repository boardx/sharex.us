const $ = (id) => document.getElementById(id)
const query = new URLSearchParams(location.search)
const campaign = '6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
const imported = query.get('sx_post') === campaign
const channels = ['linkedin', 'xiaohongshu']
const plans = { Solo: 39, Team: 199 }
const dailyAI = { Solo: 20, Team: 40 }
let state = {},
  generated = false,
  selected = 'Solo',
  login = false
const say = (msg) => {
  $('notice').hidden = !msg
  $('notice').textContent = msg
}
const fail = (e) => say(e.message || 'Please try again.')
const set = (id, text) => ($(id).textContent = text)
const value = (id) => $(id).value.trim()
const brief = () => ({
  prompt: value('update'),
  audience: value('audience') || 'Potential customers',
  goal: value('goal') || 'Try the product',
})
const drafts = () => Object.fromEntries(channels.map((k) => [k, value(k)]))
const fields = ['update', 'audience', 'goal']
const goZh = new URL(location.href)
goZh.pathname = '/'
goZh.searchParams.set('lang', 'zh')
$('zh').href = goZh.href
async function api(path, body) {
  const r = await fetch('/api/' + path, {
    cache: 'no-store',
    redirect: 'error',
    ...(body
      ? {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-ShareX-Workspace': state.workspace?.id || 'guest',
          },
          body: JSON.stringify(body),
        }
      : {}),
  })
  if (!r.ok)
    throw Error(
      {
        401: 'Sign in with a valid workspace key.',
        402: 'Your plan does not cover this action.',
        409: 'Refresh your workspace before continuing.',
        429: 'Usage limit reached. Try again later.',
        400: 'Check the fields and use a public HTTPS website.',
      }[r.status] || 'Could not complete this step. Refresh to check your status.',
    )
  return r.json()
}
function run(button, fn) {
  return async (e) => {
    e?.preventDefault()
    if (button.disabled) return
    button.disabled = true
    say('')
    set('error', '')
    try {
      await fn()
    } catch (err) {
      if ($('dialog').open) set('error', err.message)
      else fail(err)
    } finally {
      button.disabled = false
    }
  }
}
function sample() {
  if (generated && !confirm('Replace the current brief and start a new example?')) return
  $('update').value =
    'Clients can now reschedule a booking on their own. Consultants no longer have to coordinate a new time over email.'
  $('audience').value = 'Independent consultants'
  $('goal').value = 'Try rescheduling'
  invalidate()
}
function invalidate() {
  generated = false
  set('save', state.workspace ? 'Generate to save drafts' : 'Start free trial →')
}
$('sample').onclick = sample
fields.forEach((id) => {
  $(id).oninput = () => {
    if (!generated) return invalidate()
    set('feedback', 'Brief changed. Save the drafts as shown, or draft both posts again to use the new brief.')
  }
})
// The first visible sample is editable even before a template or model is selected.
for (const id of channels) {
  $(id).addEventListener('input', () => {
    generated = true
    set('caption', 'Your editable drafts')
    set('type', 'Edited')
    set('feedback', 'Review both posts before saving. Neither will be published.')
    set('save', state.workspace ? 'Save both drafts' : 'Sign up & save both drafts →')
  })
}
function draftsReady() {
  const missing = generated && channels.find((id) => !value(id))
  if (!missing) return true
  set('feedback', 'Fill in both drafts before saving. Your edits are still here.')
  $(missing).focus()
  return false
}
$('brief').onsubmit = run($('generate'), async () => {
  if (!value('update')) throw Error('Describe your product update first.')
  set('feedback', 'Drafting both posts…')
  for (const id of [...fields, 'sample']) $(id).disabled = true
  try {
    const result = await api('generate', {
      ...brief(),
      channels,
      source: 'launch',
      language: 'auto',
      tone: 'Clear, concise, natural',
      brand: 'Only use supplied facts. Do not invent links, metrics or personal experience.',
    })
    for (const id of channels) $(id).value = result.variants[id]
    generated = true
    set('caption', 'Your editable drafts')
    set('type', result.source === 'ai' ? 'Workers AI' : 'Template')
    set(
      'feedback',
      result.source === 'ai'
        ? 'Check all claims before publishing.'
        : 'Template mode keeps your original language. Review before sharing.',
    )
    set('save', state.workspace ? 'Save both drafts' : 'Sign up & save both drafts →')
    if (innerWidth < 801) $('preview').scrollIntoView()
  } catch (e) {
    set('feedback', 'Please retry.')
    throw e
  } finally {
    for (const id of [...fields, 'sample']) $(id).disabled = false
  }
})
for (const b of document.querySelectorAll('[data-copy]'))
  b.onclick = run(b, async () => {
    await navigator.clipboard.writeText(value(b.dataset.copy))
    set('feedback', 'Copied to clipboard.')
  })
function openForm(existing) {
  login = existing
  $('new').hidden = login
  $('existing').hidden = !login
  $('name').required = $('consent').required = !login
  $('key').required = login
  $('destination').disabled = login
  set('title', login ? 'Sign in' : 'Start your 7-day trial')
  set('trialTerms', 'No card or automatic charge. Includes MCP, API access and up to 5 AI requests per day. ' +
    selected + ' costs $' + plans[selected] + ' USD per month if you subscribe. Billing starts when you pay and renews monthly until canceled.')
  set('submit', login ? 'Sign in' : generated ? 'Start trial & save 2 drafts' : 'Create free workspace')
  $('reviewImport').hidden = !generated
  set(
    'import',
    generated
      ? 'Ready to save 2 private drafts for LinkedIn and Xiaohongshu. Nothing will be published. Save your workspace key on the next screen to sign in again.'
      : 'Start with an empty workspace. No social account required. Save your workspace key on the next screen to sign in again.',
  )
  set('error', '')
  $('dialog').showModal()
}
$('reviewImport').onclick = () => {
  $('dialog').close()
  $('linkedin').focus()
}
$('close').onclick = () => $('dialog').close()
function reloadSession(section = '') {
  // A hash-only navigation would keep the previous workspace document.
  history.replaceState(null, '', '/en' + section)
  location.reload()
}
$('login').onclick = run($('login'), async () => {
  if (!state.workspace) return openForm(true)
  await api('logout', {})
  reloadSession()
})
$('join').onsubmit = run($('submit'), async () => {
  if (login) {
    await api('login', { token: value('key') })
    reloadSession(location.hash === '#api-keys' ? '#api-keys' : '#workspace')
    return
  }
  const info = brief()
  const site = value('destination')
  const destination = /^[a-z0-9.-]+\.[a-z]{2,63}(?:[/?#]|$)/i.test(site) ? 'https://' + site : site
  if (destination && !/^https:\/\/[^@/\s]+(?:[/?#]|$)/i.test(destination))
    throw Error('Enter a public HTTPS website or leave the website blank.')
  const result = await api('signup', {
    ...info,
    prompt: info.prompt || 'Plan my first launch',
    name: value('name'),
    plan: selected,
    destination,
    consent: $('consent').checked,
    sourcePost: imported ? campaign : null,
    ...(generated ? { preview: drafts() } : {}),
  })
  $('dialog').close()
  set('secret', result.token)
  $('recovery').showModal()
  try { sessionStorage.removeItem('sx-launch') } catch {}
})
$('recovery').oncancel = (e) => e.preventDefault()
$('recovery').onclose = () => {
  set('secret', '')
  reloadSession($('agentSetup').checked ? '#api-keys' : '#workspace')
}
$('save').onclick = async (e) => {
  if (!draftsReady()) {
    e.preventDefault()
    return
  }
  if (state.workspace) {
    e.preventDefault()
    await run($('save'), async () => {
      if (!generated) {
        $('update').focus()
        throw Error('Generate a new pair of drafts first.')
      }
      await api('posts', {
        approved: false,
        items: channels.map((channel) => ({
          id: crypto.randomUUID(),
          channel,
          content: value(channel),
          campaign: 'Product launch',
          destination: state.profile?.destination || '',
          connection: null,
          due: Date.now(),
        })),
      })
      invalidate()
      await load()
      $('workspace').scrollIntoView()
    })(e)
  } else {
    try {
      sessionStorage.removeItem('sx-launch')
      if (generated)
        sessionStorage.setItem(
          'sx-launch',
          JSON.stringify({ ...brief(), prompt: value('update') || 'Plan my first launch', ...drafts(), expires: Date.now() + 1800000 }),
        )
    } catch {
      e.preventDefault()
      openForm(false)
      return
    }
    // A returning editor has already followed the campaign link. Keep the
    // workspace name and edits without a second attribution redirect.
    if (imported && query.has('start')) {
      e.preventDefault()
      openForm(false)
    }
  }
}
async function stripe(action, plan) {
  if (action === 'checkout' && !Object.hasOwn(plans, plan)) throw Error('Choose Solo or Team.')
  const { url } = await api('billing/' + action, plan ? { plan } : {})
  if (new URL(url).origin !== (plan ? 'https://checkout.stripe.com' : 'https://billing.stripe.com'))
    throw Error('Unexpected billing address.')
  location.assign(url)
}
$('portal').onclick = run($('portal'), () => stripe('portal'))
$('refresh').onclick = run($('refresh'), async () => {
  await api('billing/sync', {})
  await load()
})
async function load() {
  state = await api('state')
  const bill = state.billing
  $('workspace').hidden = !state.workspace
  if (state.workspace) {
    set('login', 'Sign out')
    set('account', state.workspace.name)
    set(
      'access',
      bill.status === 'active' && bill.access
        ? (bill.plan === 'Agent' ? 'Agent (legacy)' : bill.plan) +
            ' subscription active · Access through ' +
            new Date(bill.paidUntil).toLocaleDateString('en-US')
        : bill.pending
          ? 'Checkout pending · No activation confirmed'
          : bill.status === 'trial'
            ? 'Free trial through ' + new Date(bill.trialEnd).toLocaleDateString('en-US')
            : 'Billing status · ' + bill.status,
    )
    const progress = $('trialValue')
    progress.replaceChildren()
    progress.hidden = bill.status !== 'trial' || !!bill.plan
    if (!progress.hidden) {
      const posts = state.posts.filter(p=>p.status!=='cancelled')
      const count = status => posts.filter(p=>p.status===status).length
      const attention = ['unknown','failed','manual'].find(status=>count(status))
      const clicks = posts.every(p=>Number.isSafeInteger(p.clicks)) ? posts.reduce((n,p)=>n+p.clicks,0) : 'Unverified'
      el(progress,'h3','Your trial so far')
      el(progress,'p',count('draft')+' private drafts · '+count('scheduled')+' scheduled · '+count('sent')+' accepted · '+count('done')+' manually confirmed · '+clicks+' tracked clicks')
      el(progress,'small','Latest 500 posts. Trial includes up to 5 AI requests per day, subject to capacity. No automatic charge at expiry.')
      if (!state.connections.length) el(progress,'p','You can prepare private drafts and share manually without connecting an account.')
      const focus = attention || (!count('draft') && ['sending','scheduled'].find(status=>count(status)))
      const next = focus ? 'Calendar' : count('draft') ? 'Drafts' : posts.length ? 'Analytics' : 'Compose'
      const tasks = {unknown:'Verify on platform before retrying',failed:'Review failed posts',manual:'Finish manual sharing',sending:'Check pending receipts',scheduled:'Review schedule'}
      if (attention) el(progress,'p',count('unknown')+' unverified · '+count('failed')+' failed · '+count('manual')+' awaiting manual sharing')
      const action = tool(progress, {Calendar:tasks[focus]+' ('+count(focus)+')',Drafts:'Review private drafts',Analytics:'Check results',Compose:'Create your first draft'}[next], async()=>{
        tab=next
        await desk(focus)
        $('tools').scrollIntoView()
      })
      action.className='quiet'
      if (!bill.pending) tool(progress,'Set plan preference',async()=>{
        tab='Settings'
        await desk()
        $('tools').scrollIntoView()
      })
      const preferred = state.profile?.plan === 'Team' ? 'Team' : 'Solo'
      if (!bill.pending && Object.hasOwn(plans, preferred)) {
        const review = el(progress,'details')
        const daily = dailyAI[preferred]
        el(review,'summary','Preview '+preferred+' · $'+plans[preferred]+' USD/month')
        el(review,'p','Up to '+daily+' AI requests per day instead of 5 during trial, subject to capacity. Your MCP and API keys keep working. Your drafts stay private.')
        el(review,'p','Monthly billing starts when you pay and renews until canceled. Opening this preview does not start checkout.')
        if (bill.ready) el(review,'a','Review '+preferred+' plan').href='#plan-'+preferred
        else el(review,'p','Checkout is unavailable right now.')
      }
      el(progress,'a',bill.pending?'Review pending checkout':'Compare monthly plans').href='#pricing'
    }
    $('portal').hidden = !bill.portal
    $('refresh').hidden = !bill.ready || bill.status === 'internal'
    $('saved').replaceChildren()
    for (const p of state.posts) {
      const card = document.createElement('article'),
        title = document.createElement('b'),
        text = document.createElement('p')
      title.textContent =
        p.channel +
        ' · ' +
        p.status +
        ' · ' +
        p.clicks +
        ' clicks · ' +
        p.leads +
        ' leads · ' +
        p.sales +
        ' sales'
      text.textContent = p.content
      card.append(title, text)
      if (p.destination && ['manual', 'sent', 'done'].includes(p.status)) {
        const link = document.createElement('code')
        link.textContent = 'https://sharex.us/r/' + p.id
        card.append(link)
      }
      if (p.status === 'draft' && bill.access) {
        const review = document.createElement('button')
        review.className = 'quiet'
        review.textContent = 'Approve for manual sharing'
        review.onclick = run(review, async () => {
          if (!confirm('Approve this draft for manual sharing? Nothing will be published automatically.'))
            return
          await api('posts', {
            approved: true,
            edit: true,
            updated: p.updated,
            items: [
              {
                id: p.id,
                channel: p.channel,
                campaign: p.campaign,
                destination: p.destination,
                content: p.content,
                connection: null,
                due: Date.now(),
              },
            ],
          })
          await load()
        })
        card.append(review)
      }
      postTools(card, p)
      $('saved').append(card)
    }
    document.body.classList.add('member')
    await desk()
    if (!generated) invalidate()
  }
  $('plans').replaceChildren()
  for (const [plan, price] of Object.entries(plans)) {
    const card = document.createElement('article')
    card.id = 'plan-' + plan
    card.tabIndex = -1
    el(card, 'h2', plan)
    el(card, 'strong', '$' + price + ' / mo')
    el(card, 'p', plan === 'Solo' ? 'Run your own product launches.' : 'Review campaign results together.')
    const items = el(card, 'ul')
    el(items, 'li', 'Agent access via MCP and API')
    el(items, 'li', 'Up to ' + dailyAI[plan] + ' AI requests per day')
    el(items, 'li', plan === 'Solo' ? 'Track clicks, leads and sales' : 'Monthly 30-minute campaign review')
    if (bill?.status==='trial' && !bill.plan && !bill.pending && state.profile?.plan===plan)
      el(card,'p','Your preference · No subscription yet','preference')
    const b = document.createElement('button')
    b.className = 'primary'
    b.disabled =
      !!bill &&
      (!bill.ready || bill.status === 'internal' || !!bill.plan || (!!bill.pending && bill.pending !== plan))
    b.textContent = !bill
      ? 'Try ' + plan + ' free'
      : bill.plan === plan
        ? 'Current plan'
        : bill.pending === plan
          ? 'Resume checkout'
          : b.disabled
            ? 'Unavailable'
            : 'Subscribe to ' + plan
    b.onclick = run(b, async () => {
      if (!state.workspace) {
        if (!draftsReady()) return
        selected = plan
        return openForm(false)
      }
      if (
        confirm(
          plan +
            ' · $' +
            price +
            ' USD per month starting today, renewing monthly until canceled. Continue to Stripe?',
        )
      )
        await stripe('checkout', plan)
    })
    card.append(b)
    $('plans').append(card)
  }
  const platform = el($('plans'), 'article')
  platform.id = 'plan-Platform'
  el(platform, 'h2', 'Platform')
  el(platform, 'strong', 'Custom quote')
  el(platform, 'p', 'Connect your product or agency.')
  const needs = el(platform, 'ul')
  el(needs, 'li', 'Discuss multi-client workflows')
  el(needs, 'li', 'Estimate usage and support')
  el(needs, 'li', 'Agree on scope before purchase')
  const contact = el(platform, 'button', 'Request a quote', 'primary quote')
  contact.type = 'button'
  contact.onclick = () => openSupport('platform')
}
async function init() {
  if (location.hash === '#api-keys') tab = 'API keys'
  await load()
  if (state.workspace) {
    if (['success', 'return'].includes(query.get('billing'))) {
      try {
        await api('billing/sync', {})
        await load()
      } catch {
        say('Payment verification pending. Refresh billing before trying again.')
      }
    }
    if (location.hash === '#api-keys') $('tabs').scrollIntoView()
    else if (query.has('billing') || location.hash === '#workspace') $('workspace').scrollIntoView()
  } else if (query.has('start')) {
    if (imported)
      try {
        const d = JSON.parse(sessionStorage.getItem('sx-launch'))
        if (
          d?.expires > Date.now() &&
          ['prompt', 'goal', 'audience', ...channels].every((k) => typeof d[k] === 'string' && d[k].trim())
        ) {
          $('update').value = d.prompt
          for (const id of ['goal', 'audience', ...channels]) $(id).value = d[id]
          generated = true
          set('caption', 'Your drafts')
        }
      } catch {}
    openForm(false)
  } else if (query.has('billing') || location.hash === '#api-keys') openForm(true)
  else if (query.has('trial')) $('pricing').scrollIntoView()
}
const platformTopic = 'Platform quote request\n\n'
function updateTopic() {
  const topic = value('category')
  const quote = topic === 'platform'
  set('supportTitle', quote ? 'Request a Platform quote' : 'Contact support')
  $('message').maxLength = 1500 - (quote ? platformTopic.length : 0)
  $('message').placeholder = quote
    ? 'How many clients will you serve? Describe your workflow, expected volume and support needs.'
    : topic === 'billing'
      ? 'What would you like to know about ' + selected + '?'
      : 'What can we help you with?'
}
function openSupport(topic) {
  if ($('ticketStatus').textContent) {
    $('send').disabled = false
    set('ticketStatus', '')
  }
  $('category').value = topic
  updateTopic()
  $('support').showModal()
}
$('category').onchange = updateTopic
$('askPlan').onclick = () => openSupport('billing')
$('dismiss').onclick = () => $('support').close()
$('ticket').onsubmit = async (e) => {
  e.preventDefault()
  if ($('send').disabled) return
  const quote = value('category') === 'platform'
  const message = value('message')
  if (!message || message.length > $('message').maxLength) {
    set('ticketStatus', 'Enter a message of up to ' + $('message').maxLength + ' characters.')
    return
  }
  $('send').disabled = true
  try {
    const ticket = await api(state.workspace ? 'support' : 'contact', {
      email: value('email'),
      category: quote ? 'billing' : value('category'),
      message: quote ? platformTopic + message : message,
      consent: true,
    })
    $('ticket').reset()
    set('ticketStatus', 'Request received. Save your ticket ID for follow-up. ' + ticket.id)
  } catch (error) {
    set('ticketStatus', error.message)
    $('send').disabled = false
  }
}
init()
  .then(() => {
    if (query.has('support')) openSupport(query.get('platform') === '1' ? 'platform' : 'help')
  })
  .catch(fail)
for (const btn of document.querySelectorAll('[data-example]'))
  btn.onclick = () => {
    if ($('generate').disabled) return
    if ((value('update') || generated) && !confirm('Replace the current brief and drafts with an example?'))
      return
    const demo = launchExamples[btn.dataset.example]
    fields.forEach((key, i) => ($(key).value = demo.en[i]))
    for (const key of channels) $(key).value = demo[key]
    generated = true
    set('caption', 'Editable example')
    set('type', 'Sample')
    set('feedback', 'Adapt the facts to your product. You can save both drafts without using AI.')
    set('save', state.workspace ? 'Save both drafts' : 'Sign up & save both drafts →')
    if (innerWidth < 801) $('preview').scrollIntoView()
  }
