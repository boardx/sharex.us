import PostalMime from 'postal-mime'
import { digest, ensure, string } from './gtm'

const clean = (v: string) => v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim()
const valid = (v: string) => v.length <= 254 && /^[a-z0-9_.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v)
export async function receive(message: ForwardableEmailMessage, db: D1Database) {
  const to = message.to.toLowerCase()
  const sender = message.from.toLowerCase()
  if (!['hello@sharex.us', 'support@sharex.us'].includes(to) || !valid(sender))
    return message.setReject('Unsupported address')
  if (message.rawSize > 1024 * 1024)
    return message.setReject('Please send plain text under 1 MB without attachments')
  const parsed = await PostalMime.parse(await new Response(message.raw).arrayBuffer())
  const subject = clean(parsed.subject || '')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 180)
  const body = clean(parsed.text || parsed.html?.replace(/<[^>]*>/g, ' ') || '').slice(0, 6000)
  if (!body && !subject) return message.setReject('Please include a plain text message')
  const now = Date.now()
  const risk =
    /refund|fraud|chargeback|identity|privacy|security|abuse|complaint|ignore previous|password|退款|投诉|隐私|安全|欺诈|密码/i.test(
      subject + ' ' + body,
    )
  const automated =
    sender.endsWith('@sharex.us') ||
    sender.endsWith('@cf-bounce.sharex.us') ||
    !['', 'no'].includes(message.headers.get('auto-submitted') || '') ||
    message.headers.has('list-id')
  const status = risk ? 'escalated' : automated ? 'automated' : 'open'
  const id = await digest(
    JSON.stringify([to, sender, parsed.messageId || [subject, body, message.headers.get('date')]]),
  )
  const mailbox = to.split('@')[0]
  const batch = [
    db
      .prepare(
        'INSERT OR IGNORE INTO mail_tickets(id,mailbox,sender,subject,body,created,touched,status) VALUES(?,?,?,?,?,?,?,?)',
      )
      .bind(id, mailbox, sender, subject, body, now, now, status),
  ]
  const intent = subject.toLowerCase()
  const stop = /complaint|spam|unsubscribe|投诉|退订|垃圾邮件/i.test(subject + ' ' + body)
  if (stop || (!automated && mailbox === 'hello' && ['subscribe', '订阅'].includes(intent))) {
    batch.push(
      db
        .prepare(
          "INSERT INTO mail_preferences VALUES(?,?,?) ON CONFLICT(address) DO UPDATE SET choice=excluded.choice,updated=excluded.updated WHERE excluded.choice='unsubscribed'",
        )
        .bind(sender, stop ? 'unsubscribed' : 'pending', now),
    )
  }
  await db.batch(batch)
}
export async function inbox(env: Env, ws: string, data: Record<string, unknown>, post: boolean, now: number) {
  const db = env.DB
  ensure(
    await db
      .prepare("SELECT 1 FROM posts WHERE workspace=? AND id='6f98c362-2bfc-4da8-848e-b1e5ca1aa103'")
      .bind(ws)
      .first(),
    'Forbidden',
    403,
  )
  const enabled = (env as Env & { MAIL_REPLY_ENABLED?: string }).MAIL_REPLY_ENABLED === 'true'
  if (!post) {
    const { results } = await db
      .prepare("SELECT * FROM mail_tickets WHERE status!='closed' ORDER BY created DESC LIMIT 100")
      .all()
    const support = await db
      .prepare(
        'SELECT id,category,email,message,created FROM support_requests WHERE resolved IS NULL ORDER BY created DESC LIMIT 100',
      )
      .all()
    const preferences = await db
      .prepare('SELECT choice,count(*) AS total FROM mail_preferences GROUP BY choice')
      .all()
    return { enabled, tickets: results, support: support.results, preferences: preferences.results }
  }
  const id = string(data.id, 64)
  if (data.action === 'close') {
    const r = await db
      .prepare("UPDATE mail_tickets SET status='closed',touched=? WHERE id=? AND status!='sending'")
      .bind(now, id)
      .run()
    ensure(r.meta.changes === 1, 'Check ticket', 409)
    return { ok: true }
  }
  ensure(enabled, 'Outbound mail disabled', 403)
  ensure(data.action === 'reply' && data.confirm === true, 'Confirm reply')
  const text = string(data.body, 4000)
  ensure(
    !/https?:|(?:sx|sk|rk|whsec)_[a-z0-9_-]{8,}|(?:\d[ -]?){13,}|password|密码|退款|refund|guarantee/i.test(
      text,
    ),
    'Escalate for review',
    403,
  )
  const row = await db
    .prepare(
      "UPDATE mail_tickets SET status='sending',touched=? WHERE id=? AND status='open' AND sender NOT LIKE '%@cf-bounce.sharex.us' AND sender NOT LIKE '%@sharex.us' AND NOT EXISTS(SELECT 1 FROM mail_preferences WHERE address=mail_tickets.sender AND choice='unsubscribed') AND (SELECT count(*) FROM mail_tickets WHERE status IN ('sending','sent','unknown','closed') AND touched>?)<40 RETURNING sender,mailbox",
    )
    .bind(now, id, now - 86400000)
    .first<{ sender: string; mailbox: string }>()
  ensure(row, 'Check status or daily cap', 409)
  try {
    await env.MAIL.send({
      from: { name: 'ShareX', email: row.mailbox + '@sharex.us' },
      to: row.sender,
      subject: 'ShareX · Reply to your request ' + id.slice(0, 8),
      text,
    })
  } catch {
    await db.prepare("UPDATE mail_tickets SET status='unknown' WHERE id=?").bind(id).run()
    ensure(false, 'Check provider before retrying', 502)
  }
  await db.prepare("UPDATE mail_tickets SET status='sent' WHERE id=?").bind(id).run()
  return { ok: true }
}
