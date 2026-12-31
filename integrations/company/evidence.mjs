// Explicit schema projection. Scope: approved ShareX aggregates, never merchant GMV or customer rows.
const columns = [
  'requests',
  'clicks',
  'signups',
  'siteSignups',
  'trials',
  'drafts',
  'paid',
  'delivered',
  'renewals',
  'refunds',
  'tickets',
  'verifiedCashCents',
  'recognizedCents',
  'costCents',
  'refundCents',
  'activeSolo',
  'activeTeam',
  'activeAgent',
]
export function snapshotOf(input, mode) {
  if (
    !['historical', 'simulation'].includes(mode) ||
    !input ||
    input.mode !== mode ||
    !Number.isFinite(Date.parse(input.asOf)) ||
    new Date(input.asOf).toISOString() !== input.asOf ||
    Object.keys(input).some((k) => !['mode', 'asOf', ...columns].includes(k))
  )
    throw Error('invalid source')
  const clean = { mode, asOf: input.asOf }
  for (const name of columns) {
    const v = input[name] ?? null
    if (v !== null && (!Number.isSafeInteger(v) || v < 0 || v > 1e12)) throw Error('invalid count')
    clean[name] = v
  }
  for (const [part, total] of [
    ['siteSignups', 'signups'],
    ['paid', 'signups'],
    ['trials', 'signups'],
    ['drafts', 'trials'],
  ]) {
    if (clean[part] !== null && clean[total] !== null && clean[part] > clean[total])
      throw Error('cohort mismatch')
  }
  return clean
}
export function historical(row) {
  const a = row.current ?? row.d1
  const t = row.activation
  const timestamp = row.as_of ?? row.d1?.utc ?? row.d1_as_of
  if (!a || typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d( UTC|Z)?$/.test(timestamp))
    throw Error('invalid archive')
  const asOf = new Date(timestamp.replace(' UTC', '').replace(' ', 'T').replace(/Z?$/, 'Z')).toISOString()
  if (t && asOf !== new Date(t.utc.replace(' ', 'T') + 'Z').toISOString()) throw Error('source time mismatch')
  return snapshotOf(
    {
      mode: 'historical',
      asOf,
      requests: a.page_requests,
      clicks: a.signup_link_requests,
      signups: a.all_signups,
      siteSignups: a.site_signups,
      trials: t?.trials_7d ?? a.trials,
      drafts: t?.wrote_posts ?? a.trial_content,
      paid: a.all_paid,
      tickets: row.open_tickets,
    },
    'historical',
  )
}
export const businessGoal = Object.freeze({
  project: 'sharex',
  year: 2027,
  targetCents: 100000000,
  currency: 'USD',
  basis: 'recognized subscription service revenue; merchant GMV excluded',
  firstOrderDeadline: '2027-01-24',
  qualifiedInquiries: 10,
  repeatDeadline: '2027-02-23',
  customersByRepeat: 3,
  renewalsByRepeat: 1,
  positiveWindowDeadline: '2027-03-25',
  customersByWindow: 6,
  renewalsByWindow: 3,
})
