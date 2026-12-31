// Offline adapter for one synthetic monthly delivery. Its only effects are
// local fixture receipts and unapproved private drafts. No queue, webhook,
// secret, credential, email, social connection or remote DB is configured here.
import { createHash, randomUUID } from 'node:crypto'
import { isFixtureDB } from './fulfilment-fixture.mjs'
import { createPlan } from './product/plan.mjs'

const channels = ['linkedin', 'xiaohongshu']
const digest = (content) => createHash('sha256').update(content).digest('hex')
const result = (status, reason) => ({
  mode: 'simulation',
  status,
  reason,
  verifiedDrafts: status === 'verified' ? 2 : 0,
})
const refuse = (reason) => result('refused', reason)

// The caller supplies an in-memory Worker test client. Only the local D1
// fixture factory has the authority to create eligible databases.
export async function onFixturePayment(signal = {}) {
  if (signal?.scope !== 'synthetic' || signal.mode !== 'test' || !isFixtureDB(signal.db))
    return refuse('local_test_only')
  const { db, call, workspace, eventId, periodEnd } = signal
  if (
    typeof call !== 'function' ||
    typeof workspace !== 'string' ||
    typeof eventId !== 'string' ||
    !Number.isSafeInteger(periodEnd) ||
    periodEnd <= Date.now()
  )
    return refuse('invalid_or_expired_period')
  const paid = () =>
    db
      .prepare(
        `SELECT m.plan FROM fixture_paid_periods p
    JOIN members m ON m.workspace=p.workspace AND m.paid_until=p.period_end AND m.plan=p.plan
    WHERE p.event_id=? AND p.workspace=? AND p.period_end=? AND m.status='active'
    AND m.subscription IS NOT NULL AND m.first_paid_live=0 AND m.paid_until>?`,
      )
      .bind(eventId, workspace, periodEnd, Date.now())
      .first()
  const claims = async () =>
    (
      await db
        .prepare(
          `SELECT channel,post_id,checksum,checked
    FROM fixture_private_deliveries WHERE workspace=? AND period_end=?`,
        )
        .bind(workspace, periodEnd)
        .all()
    ).results
  const member = await paid()
  if (!member) return refuse('no_verified_payment')
  const matches = (s) =>
    s?.workspace?.id === workspace &&
    s.billing?.mode === 'test' &&
    s.billing.access === true &&
    s.billing.status === 'active' &&
    s.billing.plan === member.plan &&
    s.billing.paidUntil === periodEnd &&
    periodEnd > Date.now()
  let state
  try {
    state = await call('state')
  } catch {
    return result('unconfirmed', 'session_unavailable')
  }
  if (!matches(state)) return refuse('session_or_entitlement_changed')
  let rows = await claims()
  let claimed = false
  if (!rows.length) {
    let plan
    try {
      plan = createPlan({
        url: 'https://example.org',
        brief: state.profile.prompt,
        goal: state.profile.goal,
        channels,
        lang: 'en',
      })
    } catch {
      return refuse('unsupported_fixture_brief')
    }
    if (
      plan.mode !== 'rules_only' ||
      plan.drafts.length !== channels.length ||
      !channels.every((ch) => plan.drafts.some((p) => p.channel === ch && p.status === 'private_draft'))
    )
      return refuse('invalid_private_plan')
    const items = plan.drafts.map((p) => ({
      id: randomUUID(),
      channel: p.channel,
      content: (p.title + '\n' + p.body).trim(),
      due: Date.now() + 86400000,
      connection: null,
    }))
    // Batch claims are atomic. Only the first owner may create the drafts.
    // A crash or unknown write outcome leaves subsequent attempts read-only.
    const writes = await db.batch(
      items.map((item) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO fixture_private_deliveries
      (workspace,period_end,channel,post_id,checksum) VALUES(?,?,?,?,?)`,
          )
          .bind(workspace, periodEnd, item.channel, item.id, digest(item.content)),
      ),
    )
    claimed = writes.length === items.length && writes.every((w) => w.meta.changes === 1)
    if (claimed) {
      if (!(await paid())) return refuse('entitlement_changed')
      try {
        await call('posts', { approved: false, items })
      } catch {
        return result('unconfirmed', 'verify_before_retry')
      }
    }
    rows = await claims()
  }
  let check
  try {
    check = await call('state')
  } catch {
    return result('unconfirmed', 'readback_unavailable')
  }
  if (!matches(check) || !(await paid())) return refuse('session_or_entitlement_changed')
  const complete =
    rows.length === channels.length &&
    channels.every((channel) => {
      const row = rows.find((r) => r.channel === channel)
      return (
        row &&
        check.posts.some(
          (p) =>
            p.id === row.post_id &&
            p.channel === channel &&
            p.status === 'draft' &&
            p.connection === null &&
            p.attempts === 0 &&
            digest(p.content) === row.checksum,
        )
      )
    })
  if (!complete) return result('unconfirmed', 'inspect_original_without_resend')
  if (rows.some((r) => !r.checked)) {
    await db
      .prepare('UPDATE fixture_private_deliveries SET checked=1 WHERE workspace=? AND period_end=?')
      .bind(workspace, periodEnd)
      .run()
  }
  return result('verified', claimed ? 'created_and_checked' : 'readback_only')
}
