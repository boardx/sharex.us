import { receive, inbox } from './mail'
import { handleMcp } from './mcp'
import { locale } from './locale'
import { runBuyerAudit } from './buyer'
import { handleTeam } from './team/worker'
import { member, signup, readProfile, updateProfile, entitlement, support } from './membership'
import { checkBilling, configured, checkout, portal, abandon, syncBilling, webhook } from './billing'
import {
  ensure,
  string,
  HttpError,
  digest,
  tracking,
  agentAccess,
  manageKey,
  recordEvent,
  attribution,
} from './gtm'
import { isSelfServePlan, publishCopy, type AgentKey } from './shared'
import { getChannel, validateCredentials, directContentError } from './channels'
import { generate, offline, type Brief } from './generate'
import { targetsFor } from './offline'
import { day, type Item, type Link, type Post, type Routine } from './shared'
import { dispatch } from './scheduler'
import { seal } from './vault'

type Data = Record<string, unknown>
function object(value: unknown): value is Data {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function json(data: unknown, cookie?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return Response.json(data, { headers })
}
async function body(request: Request) {
  ensure(request.headers.get('content-type')?.split(';')[0].trim() === 'application/json', '请提交 JSON', 415)
  const reader = request.body?.getReader()
  ensure(reader)
  const decoder = new TextDecoder()
  let size = 0,
    text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 120000) {
      await reader.cancel()
      throw new HttpError('内容过长', 413)
    }
    text += decoder.decode(value, { stream: true })
  }
  let data: unknown
  try {
    data = JSON.parse(text + decoder.decode())
  } catch {
    throw new HttpError('无效的 JSON')
  }
  ensure(object(data))
  return data
}
const sessionSeconds = 12 * 60 * 60
type Workspace = { id: string; name: string }
async function currentWorkspace(request: Request, db: D1Database, session: string | undefined, now: number) {
  const auth = request.headers.get('Authorization')
  if (auth !== null) {
    const bearer = auth.match(/^Bearer (sx_[\w-]{43})$/i)?.[1]
    return bearer
      ? db
          .prepare('SELECT id,name FROM workspaces WHERE token_hash=?')
          .bind(await digest(bearer))
          .first<Workspace>()
      : null
  }
  // Join against the current workspace key digest so rotation revokes all old sessions.
  if (!session) return null
  return db
    .prepare(
      `SELECT w.id,w.name FROM sessions s JOIN workspaces w
    ON w.id=s.workspace AND w.token_hash=s.token_hash WHERE s.session_hash=? AND s.expires>?`,
    )
    .bind(await digest(session), now)
    .first<Workspace>()
}
async function quota(db: D1Database, scope: string, max: number) {
  const result = await db
    .prepare(
      `INSERT INTO counters(day,scope,used) VALUES(?,?,1)
    ON CONFLICT(day,scope) DO UPDATE SET used=used+1 WHERE used<?`,
    )
    .bind(Math.floor(Date.now() / day), scope, max)
    .run()
  return result.meta.changes > 0
}
async function countSite(db: D1Database, event: 'launch' | 'ai' | 'template') {
  try {
    await db
      .prepare(
        'INSERT INTO site_daily(day,event) VALUES(?,?) ON CONFLICT(day,event) DO UPDATE SET hits=hits+1',
      )
      .bind(Math.floor(Date.now() / day), event)
      .run()
  } catch {
    console.warn('Site counter unavailable')
  }
}
async function workspaceAI(env: Env, ws: string) {
  if (!env.AI) return undefined
  const account = await member(env.DB, ws)
  const limit = account
    ? account.plan === 'Agent'
      ? 80
      : account.plan === 'Team'
        ? 40
        : account.plan === 'Solo'
          ? 20
          : 5
    : 40
  if (
    (await quota(env.DB, 'ai:' + ws, limit)) &&
    (!account || account.plan || (await quota(env.DB, 'trialAI', 120)))
  )
    return env.AI
  return undefined
}
async function workspaceDraft(env: Env, ws: string, brief: Brief) {
  if (!env.AI) return offline(brief)
  const ai = await workspaceAI(env, ws)
  if (ai) return generate(brief, ai)
  const local = offline(brief)
  return { ...local, note: '今日 AI 次数已用完。' + local.note }
}
function readBrief(data: Data): Brief {
  ensure(Array.isArray(data.channels) && data.channels.every((x) => typeof x === 'string'))
  ensure(data.language === 'auto' || data.language === 'zh' || data.language === 'en')
  const brief: Brief = {
    prompt: string(data.prompt, 2400),
    tone: string(data.tone, 60),
    language: data.language,
    brand: string(data.brand ?? '', 500, true),
    channels: data.channels,
    ...(data.audience ? { audience: string(data.audience, 240) } : {}),
    ...(data.goal ? { goal: string(data.goal, 160) } : {}),
    ...(data.campaign || data.destination ? tracking(data) : {}),
  }
  try {
    targetsFor(brief)
  } catch {
    throw new HttpError('请选择 1 至 6 个不同的渠道')
  }
  return brief
}
function time(value: unknown) {
  ensure(
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < Date.now() + 730 * day,
    '请选择两年内的日期',
  )
  return value
}
async function savePosts(db: D1Database, ws: string, data: Data) {
  const now = Date.now()
  ensure(Array.isArray(data.items) && data.items.length && data.items.length <= 6)
  const approved = data.approved === true
  const links = (
    await db.prepare('SELECT channel,id FROM connections WHERE workspace=?').bind(ws).all<Link>()
  ).results
  const seen = new Set<string>()
  const items: Item[] = data.items.map((item: unknown) => {
    ensure(object(item))
    const channel = string(item.channel, 30),
      spec = getChannel(channel)
    ensure(spec && !seen.has(channel), '请检查渠道是否重复')
    seen.add(channel)
    const id = string(item.id, 36),
      content = string(item.content, 8000),
      due = time(item.due)
    ensure(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
    const info = tracking(item)
    const finalCopy = publishCopy({ id, content, destination: info.destination })
    ensure(Array.from(finalCopy).length <= spec.limit, spec.name + ' 含追踪链接的文案超出字数限制')
    ensure(!approved || due >= now - 120000, '排期时间已过，请重新选择')
    const connection = approved && item.connection != null ? string(item.connection, 36) : null
    if (connection)
      ensure(
        links.some((link) => link.id === connection && link.channel === channel),
        '账号已变更，请刷新后重新审核',
        409,
      )
    if (connection) {
      const issue = directContentError(channel, content)
      if (issue) throw new HttpError(issue)
    }
    return { id, content, due, channel, connection, ...info }
  })
  ensure(new Set(items.map((item) => item.id)).size === items.length)
  const status = approved ? 'scheduled' : 'draft'
  if (data.edit === true) {
    ensure(items.length === 1)
    const p = items[0]
    const result = await db
      .prepare(
        `UPDATE posts SET content=?,due=?,next_try=?,connection=?,status=?,updated=?,detail='',campaign=?,destination=?
      WHERE id=? AND workspace=? AND channel=? AND status='draft' AND updated=?`,
      )
      .bind(
        p.content,
        p.due,
        p.due,
        p.connection,
        status,
        now,
        p.campaign,
        p.destination,
        p.id,
        ws,
        p.channel,
        time(data.updated),
      )
      .run()
    ensure(result.meta.changes === 1, '草稿已变更，请刷新后重试', 409)
  } else {
    try {
      await db.batch(
        items.map((p) =>
          db
            .prepare(
              `INSERT INTO posts
        (id,workspace,channel,content,due,status,connection,next_try,updated,created,campaign,destination) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            )
            .bind(
              p.id,
              ws,
              p.channel,
              p.content,
              p.due,
              status,
              p.connection,
              p.due,
              now,
              now,
              p.campaign,
              p.destination,
            ),
        ),
      )
    } catch (e) {
      if (e instanceof Error && e.message.includes('UNIQUE constraint'))
        throw new HttpError('请刷新确认是否已保存，避免重复排期', 409)
      throw e
    }
  }
  return json({ ok: true })
}
async function api(request: Request, env: Env) {
  const url = new URL(request.url),
    route = url.pathname,
    db = env.DB,
    now = Date.now()
  const post = request.method === 'POST'
  ensure(post || request.method === 'GET', '方法不支持', 405)
  if (post && route === '/api/stripe/webhook') return json(await webhook(request, env, now))
  if (!post && route === '/api/health') {
    const last = await db.prepare("SELECT ts FROM health WHERE key='cron'").first<number>('ts')
    return json({ ok: true, cron: last, ai: !!env.AI, billing: configured(env)?.mode ?? 'unavailable' })
  }
  if (post && request.headers.has('origin'))
    ensure(request.headers.get('origin') === url.origin, '请在本站提交', 403)
  const data: Data = post ? await body(request) : {}
  const client = await agentAccess(request, db, route, data)
  const session = request.headers.get('Cookie')?.match(/(?:^|;\s*)sx_session=([0-9a-f-]{36})(?:;|$)/)?.[1]
  const cookie = (value: string) =>
    'sx_session=' +
    value +
    '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
    (value ? sessionSeconds : 0) +
    (url.protocol === 'https:' ? '; Secure' : '')
  if (post && route === '/api/logout') {
    if (session)
      await db
        .prepare('DELETE FROM sessions WHERE session_hash=?')
        .bind(await digest(session))
        .run()
    return json({ ok: true }, cookie(''))
  }
  if (post && route === '/api/login') {
    const token = string(data.token, 100)
    const invalid = '工作区密钥无效或已撤销'
    ensure(/^sx_[\w-]{43}$/.test(token), invalid, 401)
    const fresh = crypto.randomUUID()
    const login = await db
      .prepare(
        `INSERT INTO sessions(session_hash,workspace,token_hash,expires)
      SELECT ?,id,token_hash,? FROM workspaces WHERE token_hash=?`,
      )
      .bind(await digest(fresh), now + sessionSeconds * 1000, await digest(token))
      .run()
    ensure(login.meta.changes === 1, invalid, 401)
    if (session)
      await db
        .prepare('DELETE FROM sessions WHERE session_hash=?')
        .bind(await digest(session))
        .run()
    return json({ ok: true }, cookie(fresh))
  }
  const visitor = () =>
    digest(
      env.VAULT_KEY +
        ':' +
        Math.floor(now / day) +
        ':' +
        (request.headers.get('cf-connecting-ip') ?? 'local'),
    )
  if (post && route === '/api/contact') {
    ensure(
      data.consent === true && ['billing', 'help'].includes(String(data.category)),
      '请核对联系方式与授权',
    )
    ensure(
      (await quota(db, 'contact:' + (await visitor()), 3)) && (await quota(db, 'contact', 60)),
      '今日提交次数已到上限',
      429,
    )
    return json(await support(db, null, data, now))
  }
  if (post && route === '/api/signup') {
    ensure(
      !request.headers.has('Authorization') && !(await currentWorkspace(request, db, session, now)),
      '请先退出当前工作区，再注册新账号',
      409,
    )
    const fresh = crypto.randomUUID()
    return json(
      await signup(
        db,
        data,
        fresh,
        now,
        async () => (await quota(db, 'join:' + (await visitor()), 5)) && (await quota(db, 'join', 250)),
      ),
      cookie(fresh),
    )
  }
  if (post && route === '/api/access') {
    const email = string(data.email, 200).toLowerCase(),
      plan = string(data.plan, 20)
    ensure(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
        isSelfServePlan(plan) &&
        data.consent === true,
      '请检查邮箱并同意申请说明',
    )
    ensure(
      (await quota(db, 'apply:' + (await visitor()), 4)) && (await quota(db, 'apply', 100)),
      '今日申请已达上限',
      429,
    )
    await db
      .prepare(
        `INSERT OR IGNORE INTO leads(email,plan,created,source_post)
        VALUES(?,?,?,(SELECT id FROM posts WHERE id=? AND destination IN ('https://sharex.us/?trial=1','https://sharex.us/?start=1','https://sharex.us/?team=1','https://sharex.us/?buyer=1','https://sharex.us/en?trial=1')
          AND status IN ('sent','manual','done','unknown') AND clicks>0))`,
      )
      .bind(
        email,
        plan,
        now,
        typeof data.sourcePost === 'string' && data.sourcePost.length === 36 ? data.sourcePost : '',
      )
      .run()
    return json({ ok: true })
  }
  const workspace = client ? null : await currentWorkspace(request, db, session, now)
  const ws = client ?? workspace?.id
  const expectedWorkspace = request.headers.get('X-ShareX-Workspace')
  if (post && expectedWorkspace !== null)
    ensure(expectedWorkspace === (ws ?? 'guest'), '登录的工作区已变化，请刷新后重新核对', 409)
  const account = ws ? await member(db, ws) : null
  const stripeCfg = configured(env)
  const billing = entitlement(account, now, stripeCfg?.mode ?? null, !!stripeCfg?.annualPrices)
  if (route === '/api/inbox') {
    ensure(ws && !client && !account, 'Forbidden', 403)
    if (post)
      ensure(request.headers.get('Origin') === url.origin && expectedWorkspace === ws, 'Forbidden', 403)
    return json(await inbox(env, ws, data, post, now))
  }
  if (route === '/api/billing/check' && !post) {
    ensure(ws && !client && !account, '仅限内部工作区', 403)
    return json(await checkBilling(env))
  }
  // Delegated reads and writes require active access, including GET /api/report.
  // Owners retain reporting and shutdown controls after expiry.
  if (client) ensure(billing.access, '试用或订阅已结束，外部接入已暂停。', 402)
  if (ws && post) {
    if (route === '/api/support') return json(await support(db, ws, data, now))
    if (route === '/api/billing/checkout') {
      ensure(await quota(db, 'checkout:' + ws, 20), '请求过多，请稍后再试', 429)
      return json(await checkout(env, account, data.plan, now, data.interval))
    }
    if (route === '/api/billing/portal') return json(await portal(env, account))
    if (route === '/api/billing/abandon') return json(await abandon(env, account))
    if (route === '/api/billing/sync') {
      ensure(!client, '仅限工作区所有者', 403)
      ensure(await quota(db, 'bill-sync:' + ws, 50), '请求过多，请稍后再试', 429)
      return json(await syncBilling(env, account))
    }
    const manage =
      route === '/api/keys/revoke' ||
      route === '/api/disconnect' ||
      (route === '/api/routine' && data.stop === true) ||
      (route === '/api/action' && ['cancel', 'remove', 'done'].includes(String(data.action)))
    ensure(billing.access || manage, '试用或订阅已结束，请到方案与价格续订。', 402)
    if (
      account &&
      !manage &&
      ['/api/posts', '/api/events', '/api/connect', '/api/routine', '/api/profile'].includes(route)
    ) {
      ensure(await quota(db, 'writes:' + ws, billing.plan ? 3000 : 120), '已达到当天工作区写入次数上限', 429)
    }
  }
  if (!post && route === '/api/report') {
    ensure(ws, '请先登录工作区', 401)
    const filterCampaign = url.searchParams.get('campaign')
    const filterChannel = url.searchParams.get('channel')
    const filterStatus = url.searchParams.get('status')
    const clauses = ['workspace=?']
    const args: unknown[] = [ws]
    if (filterCampaign !== null && filterCampaign.length <= 80) {
      clauses.push('campaign=?')
      args.push(filterCampaign)
    }
    if (filterChannel) {
      ensure(getChannel(filterChannel), '不支持该渠道筛选')
      clauses.push('channel=?')
      args.push(filterChannel)
    }
    if (filterStatus) {
      ensure(
        [
          'draft',
          'scheduled',
          'sending',
          'manual',
          'done',
          'sent',
          'failed',
          'unknown',
          'cancelled',
        ].includes(filterStatus),
        '不支持该状态筛选',
      )
      clauses.push('status=?')
      args.push(filterStatus)
    }
    const posts = await db
      .prepare(
        `SELECT id,channel,due,status,campaign,clicks,leads,sales,revenue_cents FROM posts WHERE ${clauses.join(' AND ')} ORDER BY updated DESC LIMIT 500`,
      )
      .bind(...args)
      .all()
    return json({ posts: posts.results })
  }
  const isBuyer = !post && route === '/api/buyer'
  const isTeam =
    (!post && route === '/api/team') || (post && ['/api/team/work', '/api/team/brief'].includes(route))
  if (isTeam || isBuyer) {
    ensure(ws && workspace && !client, '请先登录工作区', 401)
    if (post) ensure(await quota(db, 'team:' + ws, 350), '今日操作达到上限，请明天再试', 429)
  }
  if (isTeam || isBuyer || (!post && route === '/api/state')) {
    if (!ws) return json({ workspace: null, connections: [], posts: [], routine: null })
    const [links, posts, rule, keys] = await Promise.all([
      db.prepare('SELECT id,channel,label FROM connections WHERE workspace=?').bind(ws).all<Link>(),
      db
        .prepare(
          'SELECT id,channel,content,due,status,detail,remote_id,connection,updated,attempts,next_try,campaign,destination,clicks,leads,sales,revenue_cents FROM posts WHERE workspace=? ORDER BY updated DESC LIMIT 500',
        )
        .bind(ws)
        .all<Post>(),
      db
        .prepare('SELECT brief,interval_days,next_run,last_result FROM routines WHERE workspace=?')
        .bind(ws)
        .first<Omit<Routine, 'brief'> & { brief: string }>(),
      db
        .prepare('SELECT id,name,scope,created FROM agent_keys WHERE workspace=? ORDER BY created DESC')
        .bind(ws)
        .all<AgentKey>(),
    ])
    const state = {
      workspace,
      profile: account ? readProfile(account) : null,
      billing,
      keys: keys.results,
      connections: links.results,
      posts: posts.results,
      routine: rule ? { ...rule, brief: JSON.parse(rule.brief) } : null,
    }
    if (isBuyer) return json(runBuyerAudit(state, now))
    if (isTeam) return json(await handleTeam(db, state, route, data, now, () => workspaceAI(env, ws)))
    return json(state)
  }
  ensure(post, '没有此接口', 404)
  if (route === '/api/generate') {
    const brief = readBrief(data)
    const respond = async (result: ReturnType<typeof offline>) => {
      if (!ws && data.source === 'launch') await countSite(db, result.source)
      return json(result)
    }
    if (!env.AI) return respond(offline(brief))
    if (!ws && !((await quota(db, 'demo:' + (await visitor()), 3)) && (await quota(db, 'demo', 25)))) {
      const local = offline(brief)
      return respond({ ...local, note: '今日 AI 次数已用完。' + local.note })
    }
    const result = ws ? await workspaceDraft(env, ws, brief) : await generate(brief, env.AI)
    console.log(
      JSON.stringify({
        event: 'generation',
        source: result.source,
        count: brief.channels.length,
        guest: !ws,
      }),
    )
    return respond(result)
  }
  ensure(ws, '请先登录工作区', 401)
  if (route === '/api/profile') return json(await updateProfile(db, ws, account, data))
  if (route === '/api/keys' || route === '/api/keys/revoke')
    return json(await manageKey(db, ws, data, now, route.endsWith('/revoke')))
  if (route === '/api/events') return json(await recordEvent(db, ws, data, now))
  if (route === '/api/connect' || route === '/api/disconnect') {
    const channel = string(data.channel, 30)
    ensure(getChannel(channel)?.fields.length)
    if (route === '/api/connect') {
      const label = string(data.label, 60)
      ensure(object(data.credentials))
      const credentials = data.credentials as Record<string, string>
      try {
        validateCredentials(channel, credentials)
      } catch (e) {
        throw new HttpError(e instanceof Error ? e.message : '无效的凭据')
      }
      // Store optional client-declared cut-off inside the existing sealed payload.
      // Only after credential validation, so clients cannot inject reserved metadata.
      if (data.expiresAt !== undefined) {
        ensure(
          (channel === 'linkedin' || channel === 'wechat') &&
            typeof data.expiresAt === 'number' && Number.isSafeInteger(data.expiresAt) &&
            data.expiresAt > now && data.expiresAt <= 8640000000000000,
          '请选择有效的未来授权到期时间',
        )
        credentials.__expiresAt = String(data.expiresAt)
      }
      const cipher = await seal(env.VAULT_KEY, ws, channel, credentials)
      await db
        .prepare(
          `INSERT INTO connections (id,workspace,channel,label,cipher) VALUES (?,?,?,?,?)
        ON CONFLICT(workspace,channel) DO UPDATE SET id=excluded.id,label=excluded.label,cipher=excluded.cipher`,
        )
        .bind(crypto.randomUUID(), ws, channel, label, cipher)
        .run()
    } else await db.prepare('DELETE FROM connections WHERE workspace=? AND channel=?').bind(ws, channel).run()
    return json({ ok: true })
  }
  if (route === '/api/posts') return savePosts(db, ws, data)
  if (route === '/api/action') {
    const id = string(data.id, 36)
    const actions: Record<string, string> = {
      cancel:
        "UPDATE posts SET status='cancelled',updated=? WHERE workspace=? AND id=? AND status IN ('scheduled','manual') AND clicks=0 AND leads=0 AND sales=0",
      done: "UPDATE posts SET status='done',updated=?,detail='由编辑确认完成' WHERE workspace=? AND id=? AND status IN ('manual','unknown')",
      remove:
        "DELETE FROM posts WHERE workspace=? AND id=? AND (status='draft' OR (status='cancelled' AND destination='')) AND clicks=0 AND leads=0 AND sales=0",
    }
    const action = string(data.action, 15)
    ensure(Object.hasOwn(actions, action))
    const r = await db
      .prepare(actions[action])
      .bind(...(action === 'remove' ? [ws, id] : [now, ws, id]))
      .run()
    ensure(r.meta.changes === 1, '任务已变化，请刷新后核对', 409)
    return json({ ok: true })
  }
  if (route === '/api/routine') {
    if (data.stop === true) await db.prepare('DELETE FROM routines WHERE workspace=?').bind(ws).run()
    else {
      const brief = readBrief(data)
      ensure(data.days === 1 || data.days === 7)
      const next = time(data.next)
      ensure(next >= now - 60000, '请设置未来的首次执行时间')
      await db
        .prepare(
          `INSERT OR REPLACE INTO routines(workspace,brief,interval_days,next_run,run_id) VALUES(?,?,?,?,?)`,
        )
        .bind(ws, JSON.stringify(brief), data.days, next, crypto.randomUUID())
        .run()
    }
    return json({ ok: true })
  }
  throw new HttpError('没有此接口', 404)
}

async function agent(env: Env, now: number) {
  const db = env.DB
  // Claim one recurrence atomically. Skip missed intervals and never send AI drafts.
  const runId = crypto.randomUUID()
  const rule = await db
    .prepare(
      `UPDATE routines SET run_id=?,next_run=next_run+
    (CAST((?-next_run)/(interval_days*86400000) AS INTEGER)+1)*interval_days*86400000,last_result='正在生成草稿'
    WHERE workspace=(SELECT workspace FROM routines WHERE next_run<=? AND workspace NOT IN (SELECT workspace FROM members WHERE trial_end<=? AND paid_until<=?) ORDER BY next_run LIMIT 1)
    RETURNING workspace,brief`,
    )
    .bind(runId, now, now, now, now)
    .first<{ workspace: string; brief: string }>()
  if (!rule) return
  const brief: Brief = JSON.parse(rule.brief)
  const angles = [
    '给初次了解产品的读者提一个具体问题',
    '以工作场景切入',
    '强调一个容易被忽略的细节',
    '用一个简短清单来组织',
  ]
  brief.tone += '。本轮角度为' + angles[Math.floor(now / day) % angles.length]
  const ws = rule.workspace
  if (brief.campaign) {
    // Only pass writing guidance to the model. Never send conversion figures or customer identifiers.
    const past = await db
      .prepare(
        `SELECT SUM(clicks) AS clicks,SUM(leads) AS leads,SUM(sales) AS sales FROM posts
      WHERE workspace=? AND campaign=? AND status IN ('sent','done') AND due>?`,
      )
      .bind(ws, brief.campaign, now - 30 * day)
      .first<{ clicks: number; leads: number; sales: number }>()
    if (past && past.clicks >= 10) {
      const signal =
        past.leads === 0
          ? '把下一步写得具体，降低首次联系的阻力。'
          : past.sales === 0
            ? '回应受众在购买前的一个常见问题，仅使用简报中的信息。'
            : '保持原有行动目标，尝试更具体的开场。'
      brief.tone += ' ' + signal
    }
  }
  const result = await workspaceDraft(env, ws, brief)
  await db.batch([
    ...Object.entries(result.variants).map(([channel, content]) =>
      db
        .prepare(
          `INSERT INTO posts
      (id,workspace,channel,content,due,status,next_try,updated,created,detail,campaign,destination)
      SELECT ?,workspace,?,?,?,'draft',?,?,?,?,?,? FROM routines WHERE workspace=? AND run_id=?`,
        )
        .bind(
          crypto.randomUUID(),
          channel,
          content,
          now,
          now,
          now,
          now,
          result.note,
          brief.campaign ?? '',
          brief.destination ?? '',
          ws,
          runId,
        ),
    ),
    db
      .prepare('UPDATE routines SET last_result=? WHERE workspace=? AND run_id=?')
      .bind(result.note, ws, runId),
  ])
}
export default {
  async email(message, env) {
    await receive(message, env.DB)
  },
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.hostname === 'www.sharex.us' || (url.hostname === 'sharex.us' && url.protocol !== 'https:')) {
      url.hostname = 'sharex.us'
      url.protocol = 'https:'
      return Response.redirect(url.href, 308)
    }
    try {
      if (['/', '/en', '/zh', '/launch'].includes(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
        const { lang, choice } = locale(request)
        const target = new URL(url)
        if (lang === 'en') target.pathname = '/en'
        if (url.pathname === '/zh') target.pathname = '/launch'
        const raw = await env.ASSETS.fetch(new Request(target, request))
        const response = new Response(raw.body, raw)
        response.headers.set('Content-Language', lang === 'en' ? 'en' : 'zh-CN')
        response.headers.set('Cache-Control', 'private, no-store')
        response.headers.append('Vary', 'Cookie, Accept-Language')
        if (choice)
          response.headers.append(
            'Set-Cookie',
            'sx_lang=' +
              choice +
              '; Path=/; Max-Age=31536000; SameSite=Lax' +
              (url.protocol === 'https:' ? '; Secure' : ''),
          )
        if (
          request.method !== 'GET' ||
          (!['/launch', '/zh'].includes(url.pathname) &&
            (lang !== 'en' ||
              url.searchParams.has('billing') ||
              url.searchParams.has('start') ||
              request.headers.get('Cookie')?.includes('sx_session=')))
        )
          return response
        if (
          response.ok &&
          !request.headers.get('sec-purpose')?.includes('prefetch') &&
          !/bot|spider|crawler|preview/i.test(request.headers.get('user-agent') || '')
        )
          await countSite(env.DB, 'launch')
        return response
      }
      if (url.pathname === '/mcp' || url.pathname === '/mcp/')
        return await handleMcp(request, env.DB, body, (toolRequest) => api(toolRequest, env))
      if (url.pathname.startsWith('/r/')) return await attribution(env.DB, request, url)
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
      return await api(request, env)
    } catch (e) {
      const error = e instanceof HttpError ? e : new HttpError('操作未完成，请刷新后核对', 500)
      if (error.status === 500)
        console.error(JSON.stringify({ event: 'api_error', route: url.pathname, method: request.method }))
      return Response.json(
        { error: error.message },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } },
      )
    }
  },
  async scheduled(_control, env) {
    await runScheduled(env, 'normal')
  },
} satisfies ExportedHandler<Env>

export async function runScheduled(env: Env, mode: 'normal' | 'hold-direct') {
  const now = Date.now()
  await env.DB.prepare(
    `UPDATE posts SET status='cancelled',detail='试用或订阅结束，排期已取消，请续订后重新审核',updated=?
      WHERE status='scheduled' AND workspace IN(SELECT workspace FROM members WHERE trial_end<=? AND paid_until<=?)`,
  )
    .bind(now, now, now)
    .run()
  await dispatch(env.DB, env.VAULT_KEY, now, mode)
  await agent(env, now)
  await env.DB.prepare("INSERT OR REPLACE INTO health(key,ts) VALUES('cron',?)").bind(now).run()
  if (new Date(now).getUTCMinutes() === 0)
    await env.DB.batch([
      env.DB.prepare("DELETE FROM mail_tickets WHERE status IN ('sent','closed') AND touched<?").bind(
        now - 90 * day,
      ),
      env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
      env.DB.prepare('DELETE FROM billing_events WHERE created<?').bind(now - 90 * day),
      env.DB.prepare('DELETE FROM support_requests WHERE resolved IS NOT NULL AND resolved<?').bind(
        now - 90 * day,
      ),
      env.DB.prepare('DELETE FROM counters WHERE day<?').bind(Math.floor(now / day) - 2),
      env.DB.prepare('DELETE FROM leads WHERE created<?').bind(now - 90 * day),
    ])
}
