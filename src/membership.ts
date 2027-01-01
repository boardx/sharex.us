import { ensure, string, digest, tracking, HttpError } from './gtm'
export { amounts, annualAmounts, type Plan, type BillingInterval, type Profile, type Billing } from './shared'
import { day, isSelfServePlan, type Plan, type BillingInterval, type Profile, type Billing } from './shared'

export type Member = {
  workspace: string
  profile: string
  trial_end: number
  customer: string | null
  subscription: string | null
  plan: Plan | null
  status: string
  paid_until: number
  cancel_end: number
  revision: number
  checkout_key: string | null
  checkout_plan: Plan | null
  checkout_until: number
  checkout_id: string | null
  checkout_url: string | null
}
export function choose(value: unknown) {
  ensure(isSelfServePlan(value), '请选择 Solo 或 Team 套餐。Platform 请联系团队询价。')
  return value
}
export function readProfile(row: Member): Profile {
  const profile = JSON.parse(row.profile) as Profile
  // Normalize previously selected preferences without changing the actual paid plan.
  if (!isSelfServePlan(profile.plan)) profile.plan = 'Solo'
  return profile
}
export function chooseInterval(value: unknown): BillingInterval {
  if (value === undefined || value === 'month') return 'month'
  ensure(value === 'year', '请选择按月或按年计费')
  return 'year'
}
const validSegments = new Set(['saas', 'consulting', 'crossborder', 'agent'])
type Data = Record<string, unknown>
export async function signup(
  db: D1Database,
  data: Data,
  session: string,
  now: number,
  limit: () => Promise<boolean>,
) {
  ensure(data.consent === true, '请阅读并同意使用条款和隐私说明')
  const brand = string(data.brand ?? '', 500, true)
  const segment =
    typeof data.segment === 'string' && validSegments.has(data.segment) ? data.segment : undefined
  const profile: Profile = {
    name: string(data.name, 50),
    plan: data.plan === undefined ? 'Solo' : choose(data.plan),
    prompt: string(data.prompt, 1800),
    audience: string(data.audience, 240),
    goal: string(data.goal, 160),
    destination: tracking({ destination: data.destination }).destination,
    ...(brand ? { brand } : {}),
    ...(segment ? { segment } : {}),
    trialEnd: now + 7 * day,
  }
  ensure(!/[\u0000-\u001f]/.test(profile.name), '工作区名称无效')
  // Optional first-party preview import. Only these two drafts, never an approval or a connection.
  const imported: { channel: string; content: string }[] = []
  if (data.preview !== undefined) {
    const input = data.preview
    ensure(input && typeof input === 'object' && !Array.isArray(input), '请检查草稿')
    for (const channel of ['xiaohongshu', 'linkedin']) {
      const content = string((input as Data)[channel], channel === 'xiaohongshu' ? 920 : 2900)
      imported.push({ channel, content })
    }
  }
  ensure(await limit(), '今天的注册次数已达到上限，请稍后再试', 429)
  const token =
    'sx_' +
    btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '')
  const hash = await digest(token),
    ws = crypto.randomUUID()
  const source = typeof data.sourcePost === 'string' && data.sourcePost.length === 36 ? data.sourcePost : ''
  await db.batch([
    db
      .prepare('INSERT INTO workspaces(id,name,token_hash,created) VALUES(?,?,?,?)')
      .bind(ws, profile.name, hash, now),
    db
      .prepare(
        `INSERT INTO members(workspace,profile,trial_end,joined,source_post) VALUES(?,?,?,?,
 (SELECT id FROM posts WHERE id=? AND destination IN ('https://sharex.us/?trial=1','https://sharex.us/?start=1','https://sharex.us/?team=1','https://sharex.us/?buyer=1','https://sharex.us/en?trial=1') AND clicks>0 AND status IN ('sent','done','manual','unknown')))`,
      )
      .bind(ws, JSON.stringify(profile), profile.trialEnd, now, source),
    db
      .prepare('INSERT INTO sessions(session_hash,workspace,token_hash,expires) VALUES(?,?,?,?)')
      .bind(await digest(session), ws, hash, now + 12 * 3600000),
    ...imported.map(({ channel, content }) =>
      db
        .prepare(
          "INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,campaign,destination) VALUES(?,?,?,?,?,'draft',?,?,?,?,?)",
        )
        .bind(
          crypto.randomUUID(),
          ws,
          channel,
          content,
          now,
          now,
          now,
          now,
          '新品发布',
          profile.destination || '',
        ),
    ),
  ])
  return { token, profile, workspaceId: ws }
}
export async function updateProfile(db: D1Database, ws: string, row: Member | null, data: Data) {
  const name = string(data.name, 50)
  ensure(!/[\u0000-\u001f]/.test(name), '工作区名称无效')
  const prompt = string(data.prompt, 1800)
  const audience = string(data.audience, 240)
  const goal = string(data.goal, 160)
  const destination = tracking({ destination: data.destination }).destination
  const brand = string(data.brand ?? '', 500, true)
  const segment =
    typeof data.segment === 'string' && validSegments.has(data.segment) ? data.segment : undefined
  if (!row) {
    const updated = await db.prepare('UPDATE workspaces SET name=? WHERE id=?').bind(name, ws).run()
    if (!updated.meta.changes) throw new HttpError('工作区不存在', 404)
    return { ok: true, profile: null }
  }
  const previous = readProfile(row)
  const plan = data.plan !== undefined ? choose(data.plan) : previous.plan
  const profile: Profile = {
    name,
    plan,
    prompt,
    audience,
    goal,
    destination,
    ...(brand ? { brand } : {}),
    ...(segment ? { segment } : previous.segment ? { segment: previous.segment } : {}),
    trialEnd: previous.trialEnd ?? row.trial_end,
  }
  await db.batch([
    db.prepare('UPDATE workspaces SET name=? WHERE id=?').bind(name, ws),
    db.prepare('UPDATE members SET profile=? WHERE workspace=?').bind(JSON.stringify(profile), ws),
  ])
  return { ok: true, profile }
}
export function member(db: D1Database, ws: string) {
  return db.prepare('SELECT * FROM members WHERE workspace=?').bind(ws).first<Member>()
}
export function entitlement(
  row: Member | null,
  now: number,
  mode: Billing['mode'],
  annualReady?: boolean,
): Billing {
  if (!row)
    return {
      status: 'internal',
      access: true,
      ready: false,
      ...(annualReady !== undefined ? { annualReady } : {}),
      plan: null,
      trialEnd: 0,
      paidUntil: 0,
      portal: false,
      cancelAtEnd: false,
      mode: null,
      pending: null,
    }
  const trial = row.trial_end > now
  const paid = row.paid_until > now
  const pending = row.checkout_until > now ? row.checkout_plan : null
  const status =
    row.status === 'past_due'
      ? 'past_due'
      : paid
        ? 'active'
        : trial
          ? 'trial'
          : row.status === 'canceled'
            ? 'canceled'
            : pending
              ? 'pending'
              : 'expired'
  return {
    status,
    plan: row.plan,
    access: paid || trial,
    ready: !!mode,
    ...(annualReady !== undefined ? { annualReady } : {}),
    portal: !!(mode && row.customer && row.subscription),
    trialEnd: row.trial_end,
    paidUntil: row.paid_until,
    cancelAtEnd: !!row.cancel_end,
    mode,
    pending,
  }
}
export async function support(db: D1Database, ws: string | null, data: Data, now: number) {
  const category = string(data.category, 16),
    email = string(data.email, 200),
    message = string(data.message, 1500)
  ensure(
    ['billing', 'delete', 'help'].includes(category) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    '请填写有效的邮箱和支持类型',
  )
  const id = crypto.randomUUID()
  const result = await db
    .prepare(
      'INSERT INTO support_requests(id,workspace,category,email,message,created) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM support_requests WHERE workspace=? AND created>?)<5',
    )
    .bind(id, ws, category, email, message, now, ws, now - day)
    .run()
  ensure(result.meta.changes, '每天最多 5 次，请稍后重试', 429)
  return { ok: true, id }
}
