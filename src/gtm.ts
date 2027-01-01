import { landing, type AgentScope } from './shared'

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message)
  }
}
export function ensure(ok: unknown, error = '请求格式不正确', status = 400): asserts ok {
  if (!ok) throw new HttpError(error, status)
}
export function string(value: unknown, limit: number, optional = false) {
  ensure(
    typeof value === 'string' && value.length <= limit && (optional || value.trim()),
    '请输入有效内容并检查长度',
  )
  return value.trim()
}
export async function digest(str: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str))
  return Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('')
}
type Data = Record<string, unknown>
export function tracking(data: Data) {
  const campaign = string(data.campaign ?? '', 80, true)
  ensure(!/[\u0000-\u001f]/.test(campaign), '活动名称包含不支持的字符')
  let destination: string
  try {
    destination = landing(string(data.destination ?? '', 1500, true))
  } catch {
    throw new HttpError('请使用不含账户、密码或内网地址的公开 HTTPS 落地页')
  }
  return { campaign, destination }
}
export async function attribution(db: D1Database, req: Request, url: URL) {
  const error = () =>
    new Response('Link unavailable', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const id = url.pathname.match(/^\/r\/([a-f0-9-]{36})$/)?.[1]
  if (!id || !['GET', 'HEAD'].includes(req.method)) return error()
  // The destination is set in the workspace and fixed upon approval, never taken from the public request.
  const where = "WHERE id=? AND destination<>'' AND status IN ('sending','sent','unknown','manual','done')"
  const purpose = `${req.headers.get('sec-purpose') || ''} ${req.headers.get('purpose') || ''} ${req.headers.get('x-moz') || ''}`
  const isPreviewOrBot =
    /prefetch|preview/i.test(purpose) ||
    /^whatsapp\/|bot|spider|crawler|preview|facebookexternalhit|meta-externalagent|cardyb|http\.rb/i.test(
      req.headers.get('user-agent') || '',
    )
  const query =
    req.method === 'GET' && !isPreviewOrBot
      ? 'UPDATE posts SET clicks=clicks+1 ' + where + ' RETURNING destination,channel,campaign'
      : 'SELECT destination,channel,campaign FROM posts ' + where
  const row = await db
    .prepare(query)
    .bind(id)
    .first<{ destination: string; channel: string; campaign: string }>()
  if (!row) return error()
  const target = new URL(landing(row.destination))
  const site = id === '6f98c362-2bfc-4da8-848e-b1e5ca1aa103' && row.channel === 'other'
  target.searchParams.set('utm_source', site ? 'sharex' : row.channel)
  target.searchParams.set('utm_medium', site ? 'owned' : 'social')
  target.searchParams.set('utm_campaign', row.campaign || 'sharex')
  if (!target.searchParams.has('utm_content')) target.searchParams.set('utm_content', id)
  target.searchParams.set('sx_post', id)
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.href,
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
    },
  })
}

export async function recordEvent(db: D1Database, ws: string, data: Data, now: number) {
  const postId = string(data.postId, 36),
    eventId = string(data.eventId, 100)
  ensure(/^[a-zA-Z0-9:_.-]+$/.test(eventId), '事件编号仅可使用字母、数字和 : _ . -')
  const type = data.type
  ensure(type === 'lead' || type === 'sale', '仅支持线索或成交')
  const value = type === 'lead' ? 0 : data.valueCents
  ensure(type !== 'lead' || data.valueCents === undefined || data.valueCents === 0, '线索不能计入收入')
  ensure(
    typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value <= 100_000_000 &&
      (type === 'lead' || value > 0),
    '请提交正整数美分，最高 100 万美元',
  )
  // One SQL statement and trigger make the idempotency check and totals indivisible.
  const inserted = await db
    .prepare(
      `INSERT INTO events(workspace,event_id,post_id,type,value_cents,created)
    SELECT workspace,?,id,?,?,? FROM posts WHERE id=? AND workspace=? AND status IN ('sent','done','manual','unknown')
    ON CONFLICT(workspace,event_id) DO NOTHING`,
    )
    .bind(eventId, type, value, now, postId, ws)
    .run()
  if (inserted.meta.changes > 0) return { ok: true, duplicate: false }
  const old = await db
    .prepare('SELECT post_id,type,value_cents FROM events WHERE workspace=? AND event_id=?')
    .bind(ws, eventId)
    .first<{ post_id: string; type: string; value_cents: number }>()
  ensure(old, '未找到可归因的已交付帖子', 404)
  ensure(
    old.post_id === postId && old.type === type && old.value_cents === value,
    '同一事件编号已用于不同的转化记录',
    409,
  )
  return { ok: true, duplicate: true }
}
export async function delegatedKey(request: Request, db: D1Database) {
  const authorization = request.headers.get('Authorization') ?? ''
  if (!/^Bearer sxa_/i.test(authorization)) return null
  const token = authorization.slice(7)
  ensure(/^sxa_[\w-]{43}$/.test(token), 'Agent 密钥无效', 401)
  const key = await db
    .prepare('SELECT workspace,scope FROM agent_keys WHERE secret_hash=?')
    .bind(await digest(token))
    .first<{ workspace: string; scope: AgentScope }>()
  ensure(key, 'Agent 密钥无效或已撤销', 401)
  return key
}
export async function agentAccess(request: Request, db: D1Database, route: string, data: Data) {
  const key = await delegatedKey(request, db)
  if (!key) return null
  const allowed =
    (key.scope === 'draft' &&
      request.method === 'POST' &&
      (route === '/api/generate' || route === '/api/posts')) ||
    (key.scope === 'event' && request.method === 'POST' && route === '/api/events') ||
    (key.scope === 'report' && request.method === 'GET' && route === '/api/report')
  ensure(allowed, 'Agent 密钥没有此权限', 403)
  if (route === '/api/posts') {
    ensure(
      (data.approved === undefined || data.approved === false) && !data.edit,
      'Agent 只能提交新草稿',
      403,
    )
    ensure(
      !Array.isArray(data.items) || !data.items.some((i) => i?.connection != null),
      'Agent 不能指定发送账号',
      403,
    )
  }
  return key.workspace
}
export async function manageKey(db: D1Database, ws: string, data: Data, now: number, revoke: boolean) {
  if (revoke) {
    const res = await db
      .prepare('DELETE FROM agent_keys WHERE id=? AND workspace=?')
      .bind(string(data.id, 36), ws)
      .run()
    ensure(res.meta.changes, '密钥不存在或已撤销', 404)
    return { ok: true }
  }
  const name = string(data.name, 48),
    scope = string(data.scope, 12)
  ensure(['draft', 'report', 'event'].includes(scope), '不支持的权限')
  const id = crypto.randomUUID()
  const token =
    'sxa_' +
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  const result = await db
    .prepare(
      `INSERT INTO agent_keys(id,workspace,name,scope,secret_hash,created)
    SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM agent_keys WHERE workspace=?)<20`,
    )
    .bind(id, ws, name, scope, await digest(token), now, ws)
    .run()
  ensure(result.meta.changes, '每个工作区最多保存 20 把密钥，请撤销闲置密钥', 409)
  return { id, token }
}
