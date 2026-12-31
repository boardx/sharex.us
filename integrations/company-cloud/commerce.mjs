// ShareX membership markers only. One fixed read, no Stripe SDK or state writes.
// Limit BEFORE filtering. Even an all-internal population costs at most 101
// logical member rows. The sentinel means neither count may be reported.
export const memberLimit = 100
const sql = `
SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now') AS observed,
       count(*) AS scanned,
       count(CASE WHEN paid THEN 1 END) AS paid,
       count(CASE WHEN paid AND active THEN 1 END) AS current_paid
FROM (
  SELECT first_paid_live = 1
    AND typeof(first_paid_cents) = 'integer' AND first_paid_cents > 0
    AND typeof(first_paid_invoice) = 'text' AND length(trim(first_paid_invoice)) > 0
    AND typeof(joined) = 'integer' AND joined > 0
    AND typeof(first_paid_at) = 'integer' AND first_paid_at >= joined
    AND first_paid_at <= unixepoch('now')*1000 + CAST(substr(strftime('%f','now'),4,3) AS INTEGER)
    AND first_paid_plan IN ('Solo','Team','Agent')
    AND (source_post IS NULL OR (
      length(source_post)=36 AND length(replace(source_post,'-',''))=32
      AND source_post NOT GLOB '*[^0-9a-fA-F-]*'
      AND source_post GLOB '????????-????-????-????-????????????'
    )) AS paid,
    status = 'active' AND plan IN ('Solo','Team','Agent')
    AND typeof(subscription) = 'text' AND length(trim(subscription)) > 0
    AND typeof(paid_until) = 'integer'
    AND paid_until > unixepoch('now')*1000 + CAST(substr(strftime('%f','now'),4,3) AS INTEGER) AS active
  FROM members
  LIMIT ${memberLimit + 1}
)`
// The acquisition flow either records the post UUID or no attribution. Reject
// internal:checkout-qa and all other non-UUID markers. Null attribution never
// establishes identity. A D1 flag cannot verify bank cash, refunds, customer
// independence, who provisioned access, or whether a delivery was received.
function result(state, asOf = null, paid = null, paidAndActive = null) {
  return {
    state,
    asOf,
    paid,
    paidAndActive,
    independentCustomers: null,
    verifiedCashCents: null,
    delivered: null,
  }
}
export async function readCommerce(db) {
  try {
    const row = await db.prepare(sql).first()
    const { observed, scanned, paid, current_paid: active } = row
    if (
      typeof observed !== 'string' ||
      new Date(observed).toISOString() !== observed ||
      ![scanned, paid, active].every((n) => Number.isSafeInteger(n) && n >= 0) ||
      active > paid ||
      paid > scanned ||
      scanned > memberLimit + 1
    )
      return result('unknown')
    if (scanned > memberLimit) return result('overflow', observed)
    return result('ok', observed, paid, active)
  } catch {
    // Never relay raw driver errors, statement details or private columns.
    return result('unknown')
  }
}
