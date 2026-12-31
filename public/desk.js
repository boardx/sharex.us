const platforms = {
  xiaohongshu: { fields: [], limit: 1000, url: 'https://creator.xiaohongshu.com/publish/publish' },
  wechat: { fields: ['thumbMediaId', 'token'], limit: 4000, url: 'https://mp.weixin.qq.com/' },
  weibo: { fields: [], limit: 140, url: 'https://weibo.com/' },
  douyin: { fields: [], limit: 1000, url: 'https://creator.douyin.com/creator-micro/content/upload' },
  bilibili: { fields: [], limit: 1000, url: 'https://member.bilibili.com/platform/upload/video/frame' },
  zhihu: { fields: [], limit: 4000, url: 'https://zhuanlan.zhihu.com/write' },
  kuaishou: { fields: [], limit: 500, url: 'https://cp.kuaishou.com/' },
  wecom: { fields: ['webhook'], limit: 512, url: 'https://work.weixin.qq.com/' },
  feishu: { fields: ['webhook', 'signingSecret'], limit: 3000, url: 'https://www.feishu.cn/' },
  dingtalk: { fields: [], limit: 1000, url: 'https://www.dingtalk.com/' },
  x: { fields: ['token'], limit: 140, url: 'https://x.com/compose/post' },
  linkedin: { fields: ['author', 'token'], limit: 3000, url: 'https://www.linkedin.com/feed/' },
  instagram: { fields: [], limit: 2200, url: 'https://www.instagram.com/' },
  tiktok: { fields: [], limit: 2200, url: 'https://www.tiktok.com/tiktokstudio/upload' },
  threads: { fields: ['userId', 'token'], limit: 500, url: 'https://www.threads.com/' },
  facebook: { fields: ['pageId', 'token'], limit: 4000, url: 'https://business.facebook.com/' },
  youtube: { fields: [], limit: 4000, url: 'https://studio.youtube.com/' },
  bluesky: { fields: ['handle', 'appPassword'], limit: 300, url: 'https://bsky.app/' },
  mastodon: { fields: ['token'], limit: 500, url: 'https://mastodon.social/publish' },
  telegram: { fields: ['chatId', 'token'], limit: 4096, url: 'https://web.telegram.org/' },
  discord: { fields: ['webhook'], limit: 2000, url: 'https://discord.com/channels/@me' },
  slack: { fields: ['webhook'], limit: 3000, url: 'https://app.slack.com/' },
  reddit: { fields: [], limit: 4000, url: 'https://www.reddit.com/submit' },
  pinterest: { fields: [], limit: 500, url: 'https://www.pinterest.com/pin-creation-tool/' },
  other: { fields: [], limit: 4000, url: '' },
}
const taskNames =
  `Identify first buyers|Separate landing page tests|Retest across weeks|Check channel migration|Reduce dependence on one channel|Reallocate content slots|Plan next week’s capacity|Select matched controls|Revive campaigns with sales|Reserve a control group
Reconcile sales totals|Check average order size|Estimate click value|Estimate lead value|Review typical post returns|Calculate subscription break-even|Set a monthly order target|Model a channel outage|Measure discount volume needs|Investigate sales without clicks
Check absolute claims|Verify growth figures|Align trial periods|Standardize product names|Fill bilingual placeholders|Vary repeated openings|Replace jargon with actions|Check brand voice|Shorten bilingual copy|Review narrative perspective
Plan launch teasers|Add international channels|Turn questions into FAQs|Balance education and promotion|Space out posts|Check posting gaps|Choose video topics|Adapt reused copy|Follow up on launches|Invite poll participation
Complete the AI brief|Check for exposed secrets|Check template length|Check AI fallback|Review routine delays|Clear stale drafts|Limit external permissions|Review duplicate access|Rotate credentials|Review access after downgrade
Confirm publishing identity|Prepare direct channels|Monitor retries|Check publication delays|Investigate interrupted sends|Verify unknown receipts|Review failed deliveries|Clear manual queue|Plan manual coverage|Check duplicate scheduling
Put the result first|Shorten long paragraphs|Split steps into lines|Move tags to the end|Improve accessibility|Clarify the click benefit|Reduce competing links|Check platform navigation|Provide alternatives to QR codes|Match landing page language
Save demo drafts|Finish the first trial draft|Review initial drafts|Evaluate trial outcomes|Check scheduled posts before expiry|Restore posting cadence|Resume checkout|Resolve outstanding invoices|Plan cancellation handoff|Review paused posts
Prioritize leads|Prepare qualification questions|Set demo criteria|Rehearse objections|Prepare procurement details|Simplify first contact|Review last week’s referrals|Reconcile attribution|Select case study candidates|Plan customer handoff
Check tracking coverage|Merge fragmented tags|Resolve redirect conflicts|Check funnel anomalies|Separate unconfirmed deliveries|Set a click baseline|Pair comparable posts|Flag imbalanced samples|Compare two variants|Design a randomized test`.split(
    /[|\n]/,
  )
function el(parent, tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  parent.append(node)
  return node
}
const channelGuide = {
  linkedin: {
    scope: 'Public text post on a personal LinkedIn profile. Company Pages are not supported.',
    setup: 'Use your LinkedIn app’s member authorization with w_member_social. Enter the matching person URN and member access token.',
    fields: {author: 'Personal profile URN', token: 'Member access token'},
    valid: c => /^urn:li:person:[a-zA-Z0-9_-]{1,128}$/.test(c.author),
    error: 'Enter a personal URN like urn:li:person:abc123. Organization URNs cannot be used.'
  },
  wechat: {
    scope: 'WeChat Official Account article. Check final publication in WeChat after submission.',
    setup: 'Use an account with draft and publishing permissions. Supply a permanent cover image ID from that account. Put the title on the first line and the article below it.',
    fields: {thumbMediaId: 'Permanent cover media ID', token: 'Official Account access token'},
    valid: c => /^[a-zA-Z0-9_-]{8,256}$/.test(c.thumbMediaId),
    error: 'Enter the permanent cover media ID, not an image URL.'
  },
  wecom: {
    scope: 'Text to the WeCom group linked to this bot. Personal WeChat chats and Moments are not supported.',
    setup: 'Use the webhook from an authorized group bot.',
    fields: {webhook:'Group bot webhook'},
    valid: c => /^https:\/\/qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?key=[a-zA-Z0-9_-]{16,128}$/.test(c.webhook),
    error: 'Use the WeCom group bot webhook URL.'
  }
}
function tool(parent, label, fn) {
  const b = el(parent, 'button', label, 'quiet')
  b.type = 'button'
  b.onclick = run(b, fn)
  return b
}
function field(parent, label, initial = '', type = 'text') {
  const l = el(parent, 'label', label)
  const n = el(l, type === 'area' ? 'textarea' : 'input')
  if (type === 'area') n.rows = 4
  else n.type = type
  n.value = initial
  return n
}
function selectBox(parent, label, list, initial) {
  const n = el(el(parent, 'label', label), 'select')
  for (const item of list) n.add(new Option(item, item))
  if (initial) n.value = initial
  return n
}
function when(ms) {
  return new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
let tab = 'Calendar'
async function desk(focus) {
  const bar = $('tabs'),
    area = $('tools')
  bar.replaceChildren()
  area.replaceChildren()
  const choices = [
    'Calendar',
    'Drafts',
    'Compose',
    'GTM Agent',
    'Growth team',
    'Analytics',
    'Channels',
    'API keys',
    'Settings',
  ]
  if (state.billing.status === 'internal') choices.push('Inbox')
  for (const t of choices) {
    const b = tool(bar, t, async () => {
      tab = t
      await desk()
    })
    b.setAttribute('aria-pressed', String(t === tab))
  }
  const change = async (path, data) => {
    await api(path, data)
    await load()
  }
  const posts = state.posts,
    profile = state.profile || {}
  $('saved').hidden = !['Calendar', 'Drafts'].includes(tab)
  for (const [i, card] of [...$('saved').children].entries())
    card.hidden = tab === 'Drafts' && posts[i].status !== 'draft'
  const heading = el(area, 'h2', tab)
  if (!$('saved').hidden) {
    const filter = field(area, 'Filter by date', '', 'date')
    const statuses=['All statuses','draft','scheduled','sending','manual','sent','done','failed','unknown','cancelled']
    const status = tab==='Calendar' ? selectBox(area, 'Filter by status', statuses) : null
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const totals=el(area,'p','')
    totals.setAttribute('role','status')
    const apply=()=>{
      const visible=[]
      ;[...$('saved').children].forEach((card,i)=>{
        const p=posts[i]
        card.hidden=(tab==='Drafts' && p.status!=='draft') ||
          (!!filter.value && !when(p.due).startsWith(filter.value)) ||
          !!(status?.selectedIndex && p.status!==status.value)
        if(!card.hidden)visible.push(p)
      })
      totals.textContent=zone+' · '+visible.length+' posts · '+visible.filter(p=>p.status==='scheduled').length+
        ' scheduled · '+visible.filter(p=>['manual','unknown','failed'].includes(p.status)).length+' need attention'
    }
    filter.onchange=apply
    if(status){
      if(statuses.includes(focus)) status.value=focus
      status.onchange=apply
      const week=el(area,'div',null,'dayStrip')
      for(let offset=0;offset<7;offset++){
        const d=new Date()
        d.setDate(d.getDate()+offset)
        const key=when(+d).slice(0,10)
        const n=posts.filter(p=>when(p.due).startsWith(key)).length
        const label=d.toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short'})
        const b=tool(week,label+' · '+n,()=>{filter.value=key;apply()})
        b.setAttribute('aria-label',label+', '+n+' posts')
      }
      tool(area,'Clear filters',()=>{filter.value='';status.selectedIndex=0;apply()})
    }
    apply()
    if (!posts.some((p) => tab === 'Calendar' || p.status === 'draft'))
      el(area, 'p', 'No posts here yet. Start in Compose or use the two-post generator.')
    tool(area, 'Refresh posts', load)
  }
  if (tab === 'Compose' || tab === 'GTM Agent') {
    const ch = selectBox(area, 'Channel', Object.keys(platforms), 'linkedin')
    const language = selectBox(area, 'Draft language', ['en', 'auto', 'zh'])
    const prompt = field(area, 'Product update', profile.prompt || '', 'area')
    const audience = field(area, 'Audience', profile.audience)
    const goal = field(area, 'Goal', profile.goal)
    const campaign = field(area, 'Campaign', 'Launch')
    const dest = field(area, 'Landing page', profile.destination, 'url')
    const date = field(area, 'Local time', when(Date.now() + 3600000), 'datetime-local')
    const spec = () => ({
      prompt: prompt.value,
      channels: [ch.value],
      language: language.value,
      brand: profile.brand || '',
      tone: 'Clear and concise',
      audience: audience.value,
      goal: goal.value,
      campaign: campaign.value,
      destination: dest.value,
    })
    if (tab === 'GTM Agent') {
      const days = selectBox(area, 'Create private drafts', ['Weekly', 'Daily'])
      if (state.routine) {
        el(area, 'p', 'Next draft · ' + new Date(state.routine.next_run).toLocaleString('en-US'))
        tool(area, 'Stop routine', () => change('routine', { stop: true }))
      }
      tool(area, 'Schedule drafts', async () => {
        if (confirm('Replace any existing routine? Each draft will require review.'))
          await change('routine', {
            ...spec(),
            next: +new Date(date.value),
            days: days.value === 'Daily' ? 1 : 7,
          })
      })
    } else {
      const content = field(area, 'Post text', '', 'area')
      tool(area, 'Draft with AI', async () => {
        const r = await api('generate', spec())
        content.value = r.variants[ch.value]
        say(r.source === 'ai' ? 'Draft ready for review.' : 'Template draft in your source language.')
      })
      tool(area, 'Save private draft', async () => {
        await api('posts', {
          approved: false,
          items: [
            {
              id: crypto.randomUUID(),
              content: content.value,
              channel: ch.value,
              campaign: campaign.value,
              destination: dest.value,
              due: +new Date(date.value),
              connection: null,
            },
          ],
        })
        tab = 'Drafts'
        await load()
      })
    }
  }
  if (tab === 'Settings') {
    const fields = {}
    for (const [key, label] of Object.entries({
      name: 'Workspace name',
      prompt: 'Product brief',
      audience: 'Audience',
      goal: 'Goal',
      destination: 'Landing page',
      brand: 'Brand voice',
    }))
      fields[key] = field(area, label, key === 'name' ? state.workspace.name : profile[key] || '')
    if (state.billing.status === 'trial' && !state.billing.plan && !state.billing.pending) {
      const preference=selectBox(area,'Preferred monthly plan',Object.keys(plans),profile.plan === 'Team' ? 'Team' : 'Solo')
      fields.plan=preference
      const terms=el(area,'p','')
      terms.setAttribute('role','status')
      preference.onchange=()=>{
        terms.textContent=preference.value+' · $'+plans[preference.value]+' USD/month if purchased. Saving this preference does not change your trial or start billing.'
      }
      preference.onchange()
      el(area,'a','Compare plans and review checkout').href='#pricing'
    }
    tool(area, 'Save settings', () =>
      change('profile', Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.value]))),
    )
    el(area, 'a', 'Get support', 'quiet').href = '/en?support=1'
  }
  if (tab === 'Channels') {
    el(
      area,
      'p',
      'Manual channels use copy and paste. For direct delivery use an authorized platform credential. Save secrets only on a trusted device.',
    )
    for (const [id, m] of Object.entries(platforms)) {
      const link = state.connections.find((c) => c.channel === id)
      const d = el(area, 'details')
      el(
        d,
        'summary',
        id +
          ' · ' +
          m.limit +
          ' characters · ' +
          (link?.label || (m.fields.length ? 'Direct connection available' : 'Manual')),
      )
      if (m.url) {
        const a = el(d, 'a', 'Open platform ↗')
        a.href = m.url
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
      }
      if (link)
        tool(d, 'Disconnect', async () => {
          if (confirm('Disconnect ' + id + '?')) await change('disconnect', { channel: id })
        })
      if (!m.fields.length) continue
      const label = field(d, 'Account label', link?.label || '')
      const guide = channelGuide[id]
      if (guide) {
        el(d, 'strong', guide.scope)
        el(d, 'p', guide.setup)
        el(d, 'p', 'Manual setup. Never enter passwords or browser cookies. Saving checks format only. Renew expired tokens yourself. You can skip setup and share manually.')
      }
      const props = m.fields.map(k => {
        const input = field(d, guide?.fields[k] || k, '', k === 'author' ? 'text' : 'password')
        input.autocomplete = 'off'
        input.spellcheck = false
        input.maxLength = 4096
        return [k,input]
      })
      let cutoff, ready
      if (id === 'linkedin' || id === 'wechat') {
        const help = el(d, 'details')
        el(help, 'summary', 'How to authorize or share manually')
        el(help, 'p', id === 'linkedin'
          ? 'Complete OAuth in your approved LinkedIn app. Check the member identity and posting permission before entering the token here.'
          : 'Ask the Official Account administrator to verify publishing access and obtain the API token from your own server.')
        el(help, 'p', 'No one-click sign-in or automatic renewal here. Without credentials, leave this panel and use Manual when scheduling. Never paste an app secret.')
        ready = selectBox(d, 'Do you have the required permission?', ['Check access', 'No or unsure', 'Yes, authorized'])
        const guidance = el(d,'p','')
        guidance.setAttribute('role','status')
        ready.onchange=()=>{
          guidance.textContent=ready.selectedIndex===1
            ? (id==='linkedin'?'Ask your app administrator for member posting access (w_member_social).':'Ask your Official Account administrator for draft and publishing access.')+' Until then select Manual in Edit & schedule.'
            : ready.selectedIndex===2?'Confirm the intended profile and token expiry. Saving never publishes a post.':''
        }
        cutoff = field(d, 'Authorization cutoff (optional, local time)', '', 'datetime-local')
        el(d, 'small', 'New sends stop at the cutoff. Leave blank if unknown. Replacing a connection requires a new approval for queued posts.')
      }
      const feedback = el(d,'p','')
      feedback.setAttribute('role','alert')
      tool(d, 'Save connection', async () => {
        const credentials = Object.fromEntries(props.map(([k,n])=>[k,n.value.trim()]))
        feedback.textContent = ''
        if (ready?.selectedIndex===1) {
          feedback.textContent = 'Permission missing. Use Manual delivery or review authorization above.'
          return
        }
        if (!label.value.trim() || Object.values(credentials).some(v=>!v)) {
          feedback.textContent = 'Enter an account label and all required credentials.'
          return
        }
        if (guide && !guide.valid(credentials)) {
          feedback.textContent = guide.error
          return
        }
        if (guide && credentials.token && !/^[a-zA-Z0-9._~+/%=-]{12,4096}$/.test(credentials.token)) {
          feedback.textContent = 'Check the access token format.'
          return
        }
        if (ready && ready.value !== 'Yes, authorized') {
          feedback.textContent = 'Confirm posting permission or choose Manual when scheduling. This does not verify access with the platform.'
          ready.focus()
          return
        }
        const expiresAt = cutoff?.value ? Date.parse(cutoff.value) : undefined
        if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
          feedback.textContent = 'Use a future cutoff or leave it blank.'
          return
        }
        await change('connect', {channel:id,label:label.value.trim(),credentials,expiresAt})
      })
    }
  }
  if (tab === 'API keys') {
    const guide = el(area, 'section', null, 'keyGuide')
    el(guide, 'b', 'Connect your agent with MCP or the API')
    el(guide, 'p', 'Included during your trial and on Solo and Team. Only you can approve a post.')
    el(guide, 'code', 'https://sharex.us/mcp')
    el(guide, 'p', 'Select Streamable HTTP and set the Authorization header to Bearer followed by a space and one scoped key. Store the key in your client’s secret settings. Never paste it into a prompt or use your workspace sign-in key.')
    el(guide, 'a', 'MCP setup and API examples →').href = '/agent-api'
    const controls = el(area, 'section')
    const list = el(area, 'section')
    const workspaceId = state.workspace.id
    async function refreshKeys() {
      const current = await api('state')
      if (!controls.isConnected || current.workspace?.id !== workspaceId || state.workspace?.id !== workspaceId) {
        controls.textContent = 'Sign in again to verify workspace access.'
        list.replaceChildren()
        return false
      }
      list.replaceChildren()
      for (const k of current.keys) {
        const row = el(list, 'article', k.name + ' · ' + k.scope)
        tool(row, 'Revoke', async () => {
          if (confirm('Permanently revoke this key?')) await change('keys/revoke', { id: k.id })
        })
      }
      if (current.billing?.access !== true) {
        controls.textContent = 'Your access has ended. You can still revoke existing keys.'
        el(controls, 'a', ' Review plans').href = '#pricing'
        return false
      }
      return true
    }
    if (!(await refreshKeys())) return
    const name = field(controls, 'Key name')
    name.maxLength = 48
    name.placeholder = 'e.g. Launch drafts'
    const scope = selectBox(controls, 'Scope', ['draft', 'report', 'event'])
    const hint = el(controls, 'p')
    hint.setAttribute('role', 'status')
    scope.onchange = () => {
      hint.textContent = {
        draft: 'Generate copy or submit new drafts for review. Only generation uses your ShareX AI quota.',
        report: 'Read campaign results without post text or connected account details.',
        event: 'Send verified leads and sales from a trusted server. Keep this key out of chat clients.',
      }[scope.value]
    }
    scope.onchange()
    const feedback = el(controls, 'p')
    feedback.setAttribute('role', 'alert')
    const issue = tool(controls, 'Issue scoped key', async () => {
      if (!name.value.trim()) {
        feedback.textContent = 'Name this key first.'
        name.focus()
        return
      }
      if (!(await refreshKeys())) return
      feedback.textContent = ''
      const result = await api('keys', { name: name.value.trim(), scope: scope.value })
      if (!controls.isConnected || state.workspace?.id !== workspaceId) return
      issue.hidden = true
      const shown = el(controls, 'article')
      el(shown, 'b', 'Save this key now. It is shown once.')
      el(shown, 'code', result.token)
      tool(shown, 'Hide key', () => {
        shown.remove()
        issue.hidden = false
      })
      await refreshKeys()
    })
  }
  if (tab === 'Analytics') {
    const bill=state.billing
    el(area,'h3','Workspace membership')
    el(area,'p',(bill.plan === 'Agent' ? 'Agent (legacy)' : bill.plan || 'ShareX')+' · '+bill.status+' · '+(bill.access?'Access enabled':'Access paused'))
    el(area,'h3','Content delivery')
    const n=status=>posts.filter(p=>p.status===status).length
    el(area,'p', n('sent')+' accepted by platforms · '+n('done')+' manually confirmed · '+n('manual')+' waiting for manual sharing · '+n('unknown')+' unverified · '+n('failed')+' failed')
    el(area,'small','Latest 500 posts. Acceptance does not establish visibility, customer fulfillment or payment.')
    el(area,'h3','Customer orders')
    el(area,'small','Attributed amounts are entered by the workspace. They do not verify payment or fulfillment.')
    el(
      area,
      'p',
      'Attributed customer sales on the latest 500 posts. These totals exclude your ShareX subscription.',
    )
    const sum = (k) => posts.reduce((s, p) => s + p[k], 0)
    el(
      area,
      'strong',
      sum('clicks') +
        ' clicks · ' +
        sum('leads') +
        ' leads · ' +
        sum('sales') +
        ' orders · $' +
        (sum('revenue_cents') / 100).toFixed(2),
    )
    for (const p of posts.filter((p) => ['done', 'manual', 'sent'].includes(p.status))) {
      const d = el(area, 'details')
      el(d, 'summary', p.channel + ' · ' + p.content.slice(0, 45) + ' · ' + p.clicks + ' clicks')
      el(d, 'p', p.leads + ' leads · ' + p.sales + ' sales · $' + (p.revenue_cents / 100).toFixed(2))
      const type = selectBox(d, 'Event', ['lead', 'sale']),
        eventId = field(d, 'Unique order or lead ID without personal information'),
        amount = field(d, 'Sale amount in USD', '', 'number')
      tool(d, 'Record conversion', () =>
        change('events', {
          postId: p.id,
          eventId: eventId.value,
          type: type.value,
          ...(type.value === 'sale' ? { valueCents: Math.round(Number(amount.value) * 100) } : {}),
        }),
      )
    }
  }
  if (tab === 'Growth team') {
    const report = await api('team')
    const names = [
      'Strategy',
      'Finance',
      'Brand',
      'Marketing',
      'AI architecture',
      'Delivery',
      'Design',
      'Customer success',
      'Sales',
      'Analytics',
    ]
    for (const [i, role] of report.roles.entries()) {
      const tasks = report.tasks.filter((t) => t.role === role.id)
      const panel = el(area, 'details')
      el(
        panel,
        'summary',
        names[i] + ' · ' + tasks.filter((t) => t.phase === 'done').length + '/' + tasks.length + ' completed',
      )
      for (const t of tasks) {
        const row = el(panel, 'article')
        el(row, 'b', taskNames[t.id - 101])
        el(row, 'p', t.phase + ' · ' + ['Routine', 'Low', 'Medium', 'High'][t.priority] + ' priority')
        const payload = { id: t.id, revision: t.revision, target: t.postId || null, level: t.priority }
        for (const phase of ['open', 'working', 'done'])
          if (phase !== t.phase)
            tool(row, phase === 'working' ? 'Start' : phase === 'done' ? 'Complete' : 'Reopen', () =>
              change('team/work', { ...payload, phase }),
            )
        tool(row, 'Prepare brief', async () => {
          const b = await api('team/brief', { ...payload, language: 'en' })
          el(
            row,
            'p',
            b.source === 'ai'
              ? [b.proposal, b.deliverable, b.review].join('\n')
              : 'Review ' +
                  taskNames[t.id - 101].toLowerCase() +
                  ' against the latest ' +
                  report.counts.delivered +
                  ' deliveries. Record the baseline, change one variable and compare next week.',
          )
        })
      }
    }
  }
  if (tab === 'Inbox') {
    const box = await api('inbox')
    el(
      area,
      'p',
      'Internal tickets only. Outgoing replies require release approval. Sender identity is unverified. Never share credentials. Reply only to service requests.',
    )
    el(
      area,
      'p',
      'Email preferences · ' +
        (box.preferences.map((p) => p.choice + ' ' + p.total).join(' · ') || 'No requests yet'),
    )
    for (const t of box.tickets) {
      const d = el(area, 'details')
      el(d, 'summary', t.mailbox + ' · ' + t.subject + ' · ' + t.status)
      el(d, 'p', t.sender + ' · ' + new Date(t.created).toLocaleString('en-US'))
      el(d, 'p', t.body)
      if (box.enabled && t.status === 'open') {
        const body = field(d, 'Service reply', '', 'area')
        tool(d, 'Review and send', async () => {
          if (confirm('Send from ' + t.mailbox + '@sharex.us to ' + t.sender + '?\n\n' + body.value))
            await change('inbox', { id: t.id, body: body.value, action: 'reply', confirm: true })
        })
      }
      tool(d, 'Close ticket', () => change('inbox', { id: t.id, action: 'close' }))
    }
    for (const t of box.support) {
      const d = el(area, 'details')
      el(d, 'summary', 'Web · ' + t.category)
      el(d, 'p', t.email)
      el(d, 'p', t.message)
    }
  }
}
function postTools(card, p) {
  const next={
    draft:'Private draft · no delivery scheduled',
    scheduled:p.connection?'Scheduled for direct delivery':'Scheduled for manual sharing',
    sending:'Sending · wait for the receipt',
    sent:p.channel==='wechat'?'Submitted · verify publication in WeChat':'Accepted by platform · verify visibility',
    done:'Publication confirmed manually',
    manual:'Ready to share manually',
    unknown:'Result unknown · check before retrying',
    failed:'Delivery failed · review the connection',
    cancelled:'Schedule cancelled'
  }
  el(card,'p',next[p.status] || 'Status unverified')
  el(card, 'small', new Date(p.due).toLocaleString('en-US') + ' · ' + (p.campaign || 'No campaign'))
  const action = (label, action) =>
    tool(card, label, async () => {
      if (confirm(label + '?')) {
        await api('action', { id: p.id, action })
        await load()
      }
    })
  if (p.status === 'failed' || p.status === 'unknown') {
    const reason = p.status==='failed' && new Map([
      ['授权已到期，未发送。请更新连接并重新审核，或手动发布。','Authorization expired before sending. Renew the connection and review the post again.'],
      ['原渠道已断开或更换，请确认账号并重新排期','The original channel was disconnected or replaced. Verify the target account before rescheduling.'],
      ['平台拒绝授权，请检查凭据、发帖权限及令牌有效期','The platform denied access. Check posting permissions and token validity.'],
      ['无法解密渠道凭据，请重新连接','Reconnect this channel before scheduling another post.']
    ]).get(p.detail)
    if(reason){
      el(card,'p',reason)
      tool(card,'Review channel settings',async()=>{
        tab='Channels'
        await desk()
        $('tools').scrollIntoView()
      })
    }
    el(card, 'p', 'Check the platform first, including saved drafts. If nothing was published, copy the text for manual sharing or reconnect and approve a new draft. No automatic resend.')
  }
  if (['manual', 'unknown'].includes(p.status)) action('Mark published after platform verification', 'done')
  if (['scheduled', 'manual'].includes(p.status)) action('Cancel schedule', 'cancel')
  if (p.status === 'draft') {
    action('Delete draft', 'remove')
    const d = el(card, 'details')
    el(d, 'summary', 'Edit & schedule')
    const body = field(d, 'Post', p.content, 'area'),
      dest = field(d, 'Landing page', p.destination),
      time = field(d, 'Local time', when(Math.max(Date.now() + 3600000, p.due)), 'datetime-local')
    const link = state.connections.find((c) => c.channel === p.channel)
    const mode = selectBox(d, 'Delivery', link ? ['Manual', 'Direct to ' + link.label] : ['Manual'])
    for (const approved of [false, true])
      tool(d, approved ? 'Approve schedule' : 'Update draft', async () => {
        const due = +new Date(time.value)
        if (
          approved &&
          !confirm(
            'Approve ' +
              mode.value +
              (mode.value !== 'Manual' && channelGuide[p.channel] ? ' · ' + channelGuide[p.channel].scope : '') +
              ' on ' +
              p.channel +
              ' at ' +
              new Date(due).toLocaleString('en-US') +
              '?\n\n' +
              body.value,
          )
        )
          return
        await api('posts', {
          edit: true,
          updated: p.updated,
          approved,
          items: [
            {
              id: p.id,
              channel: p.channel,
              content: body.value,
              destination: dest.value,
              campaign: p.campaign,
              due,
              connection: mode.value === 'Manual' ? null : link.id,
            },
          ],
        })
        tab = approved ? 'Calendar' : 'Drafts'
        await load()
      })
  }
}
