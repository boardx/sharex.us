// Offline deductions over approved, de-identified ShareX counts only. No SDKs,
// transport, timers, raw Stripe objects, or authority to change entitlements.
const monthly = Object.freeze({ Solo: 3900, Team: 19900, Agent: 49900 })
const targetCents = 100_000_000
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null)
const diff = (a, b) => (a === null || b === null ? null : a - b)
const planKnown = (plan) => typeof plan === 'string' && Object.hasOwn(monthly, plan)

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return null
  const t = Date.parse(value)
  if (!Number.isFinite(t)) return null
  const iso = new Date(t).toISOString()
  return iso.slice(0, 19) === value.slice(0, 19) ? iso : null
}

// All amounts refer to one currency (USD cents) and one reporting period.
// recognizedCents is net subscription service revenue, after refunds. Never
// infer it from MRR, cash, a workspace's leads, or merchant-reported sales.
export function evaluateCommerce(snapshot) {
  const asOf = timestamp(snapshot?.asOf)
  const mode =
    asOf && ['historical', 'live', 'simulation'].includes(snapshot.mode) ? snapshot.mode : 'unknown'
  const read = (field) => (mode === 'unknown' ? null : count(snapshot[field]))
  const paid = read('paid'),
    refunds = read('refunds'),
    tickets = read('tickets')
  const trials = read('trials'),
    drafts = read('drafts'),
    delivered = read('delivered'),
    renewals = read('renewals')
  const plans = Object.fromEntries(Object.keys(monthly).map((plan) => [plan, read('active' + plan)]))
  const mrr = Object.values(plans).includes(null)
    ? null
    : count(Object.keys(monthly).reduce((sum, plan) => sum + plans[plan] * monthly[plan], 0))
  const verifiedCashCents = read('verifiedCashCents'),
    refundCents = read('refundCents')
  const recognizedCents = read('recognizedCents'),
    costCents = read('costCents')
  const inconsistent =
    (paid === 0 && (verifiedCashCents > 0 || mrr > 0)) ||
    (refunds === 0 && refundCents > 0) ||
    (refunds > 0 && refundCents === 0)
  const reconcile = inconsistent || (paid > 0 && !verifiedCashCents) || (refunds > 0 && refundCents === null)
  const state = reconcile ? 'reconcile' : paid === null ? 'unknown' : paid ? 'paid_record' : 'no_paid_record'
  const finance = {
    verifiedCashCents,
    refundCents,
    netCashCents: inconsistent ? null : diff(verifiedCashCents, refundCents),
    recognizedCents,
    costCents,
    contributionCents: inconsistent ? null : diff(recognizedCents, costCents),
    gapCents:
      !inconsistent && asOf?.startsWith('2027-') && recognizedCents !== null
        ? Math.max(0, targetCents - recognizedCents)
        : null,
  }
  let next = 'Verify the trial cohort'
  if (reconcile) next = 'Reconcile subscription evidence before another checkout'
  else if (paid > 0) {
    if (delivered === null || delivered < paid) next = 'Check paid workspace delivery receipts'
    else if (!renewals) next = 'Review renewal and cancellation evidence'
    else next = 'Review retention and net contribution'
  } else if (trials > 0 && drafts === 0) next = 'Offer a private first draft inside the trial'
  else if (drafts > 0) next = 'Review trial value and the monthly quote'
  else if (trials === 0) next = 'Review the self-service signup path'
  return {
    mode,
    asOf,
    billing: { paid, plans, mrrCents: inconsistent || mode === 'simulation' ? null : mrr, state, refunds },
    success: { trials, drafts, delivered, renewals, next },
    finance: mode === 'simulation' ? Object.fromEntries(Object.keys(finance).map((k) => [k, null])) : finance,
    ...(mode === 'simulation' ? { simulatedFinance: { ...finance, mrrCents: mrr } } : {}),
    support: {
      tickets,
      next:
        tickets === null
          ? 'Verify ticket counts'
          : tickets
            ? 'Triage requests in the internal queue'
            : 'Monitor exceptions',
    },
  }
}

// Synthetic protocol. Positive integer ids identify events *inside this replay*.
// A new invoice number denotes a new month. The independent payer and receipt
// flags are fixture assertions, never accepted as real payment evidence.
export function lifecycleFixture(plan = 'Team') {
  if (!planKnown(plan)) throw new TypeError('Unknown plan')
  const events = [
    { type: 'signup', consent: true },
    { type: 'draft' },
    { type: 'quote', plan },
    { type: 'checkout', confirmed: true },
    { type: 'return' },
    {
      type: 'payment',
      invoice: 1,
      plan,
      currency: 'usd',
      interval: 'month',
      quantity: 1,
      cents: monthly[plan],
      matched: true,
      independent: true,
      active: true,
      settled: true,
    },
    { type: 'access', invoice: 1, plan, active: true },
    { type: 'deliver', invoice: 1, scope: 'private' },
    { type: 'readback', invoice: 1, scope: 'private', verified: true },
  ]
  return events.map((e, i) => ({ mode: 'simulation', workspace: 'fixture-A', id: i + 1, ...e }))
}

const fields = {
  signup: ['consent'],
  draft: [],
  quote: ['plan'],
  checkout: ['confirmed'],
  return: [],
  payment: [
    'invoice',
    'plan',
    'currency',
    'interval',
    'quantity',
    'cents',
    'matched',
    'independent',
    'active',
    'settled',
  ],
  access: ['invoice', 'plan', 'active'],
  deliver: ['invoice', 'scope'],
  readback: ['invoice', 'scope', 'verified'],
  refund: ['invoice', 'receipt', 'cents', 'matched'],
  cancel: [],
  renew_failed: [],
  expired: [],
  support: ['kind'],
  unsubscribe: [],
}
const base = ['mode', 'workspace', 'id', 'type']
function eventKey(e) {
  if (
    !e ||
    typeof e !== 'object' ||
    Array.isArray(e) ||
    e.mode !== 'simulation' ||
    e.workspace !== 'fixture-A' ||
    !count(e.id) ||
    typeof e.type !== 'string' ||
    !Object.hasOwn(fields, e.type)
  )
    return null
  const keys = [...base, ...fields[e.type]]
  if (
    Object.keys(e).length !== keys.length ||
    !keys.every((k) => Object.hasOwn(e, k) && ['number', 'string', 'boolean'].includes(typeof e[k]))
  )
    return null
  if (
    keys.some((k) =>
      typeof e[k] === 'string' ? e[k].length > 32 : typeof e[k] === 'number' && !Number.isSafeInteger(e[k]),
    )
  )
    return null
  return JSON.stringify(keys.map((k) => e[k]))
}

export function runLifecycle(events = []) {
  if (!Array.isArray(events) || events.length > 512) throw new TypeError('Expected a bounded simulation')
  const decisions = [],
    seen = new Map(),
    refunds = new Map(),
    invoices = new Map()
  let stage = 'visitor',
    quote = null,
    entitlement = 'none',
    delivery = 'none'
  let unresolvedDeliveries = 0,
    duplicates = 0,
    blocked = 0,
    simulatedGrossCents = 0,
    refundCents = 0,
    manualReview = false,
    suppressed = false
  let renewal = 'none',
    draft = false
  const note = (action) => decisions.push(action)
  function block(reason) {
    blocked++
    note(reason)
  }
  for (const e of events) {
    const key = eventKey(e)
    if (!key) {
      block('reject_unscoped_event')
      continue
    }
    if (seen.has(e.id)) {
      if (seen.get(e.id) === key) duplicates++
      else block('event_conflict')
      continue
    }
    seen.set(e.id, key)
    const last = invoices.size
    switch (e.type) {
      case 'signup':
        if (stage !== 'visitor' || e.consent !== true) {
          block('require_trial_consent')
          break
        }
        stage = 'trial'
        entitlement = 'trial'
        note('start_seven_day_trial_no_charge')
        break
      case 'draft':
        if (stage !== 'trial' || draft) {
          block('require_new_trial')
          break
        }
        draft = true
        note('prepare_private_example')
        break
      case 'quote':
        if (!['trial', 'quoted'].includes(stage) || !planKnown(e.plan)) {
          block('require_monthly_plan')
          break
        }
        quote = { plan: e.plan, cents: monthly[e.plan], currency: 'usd', interval: 'month', renews: true }
        stage = 'quoted'
        note('display_price_and_renewal')
        break
      case 'checkout':
        if (stage !== 'quoted' || e.confirmed !== true) {
          block('require_customer_confirmation')
          break
        }
        stage = 'pending'
        note('await_payment_evidence')
        break
      case 'return':
        if (stage !== 'pending') {
          block('no_pending_checkout')
          break
        }
        note('read_payment_status_only')
        break
      case 'payment': {
        if (
          !quote ||
          e.plan !== quote.plan ||
          e.currency !== 'usd' ||
          e.interval !== 'month' ||
          e.quantity !== 1 ||
          e.cents !== quote.cents ||
          e.independent !== true ||
          e.active !== true ||
          e.settled !== true ||
          e.matched !== true
        ) {
          block('reconcile_payment')
          break
        }
        if (invoices.has(e.invoice)) {
          duplicates++
          break
        }
        if (
          e.invoice !== last + 1 ||
          (!last && stage !== 'pending') ||
          (last && (!['active', 'delivered'].includes(stage) || renewal === 'ends_at_term'))
        ) {
          block('reconcile_period')
          break
        }
        if (last && delivery !== 'verified') {
          unresolvedDeliveries++
          manualReview = true
          note('review_prior_delivery_before_retry')
        }
        invoices.set(e.invoice, { cents: e.cents, refunded: 0 })
        simulatedGrossCents += e.cents
        stage = 'paid'
        entitlement = 'awaiting_readback'
        renewal = 'enabled'
        delivery = 'none'
        note('request_entitlement_readback')
        break
      }
      case 'access':
        if (stage !== 'paid' || e.invoice !== last || e.plan !== quote.plan || e.active !== true) {
          block('verify_entitlement')
          break
        }
        stage = 'active'
        entitlement = 'active'
        note('prepare_private_delivery')
        break
      case 'deliver':
        if (stage !== 'active' || delivery !== 'none' || e.scope !== 'private' || e.invoice !== last) {
          block('do_not_resend')
          break
        }
        delivery = 'awaiting_readback'
        note('verify_private_delivery')
        break
      case 'readback':
        if (
          stage !== 'active' ||
          delivery !== 'awaiting_readback' ||
          e.scope !== 'private' ||
          e.invoice !== last ||
          e.verified !== true
        ) {
          block('do_not_assume_delivery')
          break
        }
        stage = 'delivered'
        delivery = 'verified'
        note('review_next_service_period')
        break
      case 'refund': {
        const row = invoices.get(e.invoice)
        const prior = refunds.get(e.receipt)
        if (prior) {
          if (e.matched === true && prior.invoice === e.invoice && prior.cents === e.cents) duplicates++
          else block('refund_conflict')
          break
        }
        if (
          !row ||
          !count(e.receipt) ||
          !count(e.cents) ||
          e.matched !== true ||
          e.cents > row.cents - row.refunded
        ) {
          block('reconcile_refund')
          break
        }
        refunds.set(e.receipt, { invoice: e.invoice, cents: e.cents })
        row.refunded += e.cents
        refundCents += e.cents
        stage = 'review'
        manualReview = true
        entitlement = 'review'
        note('hold_new_fulfillment_for_review')
        break
      }
      case 'cancel':
      case 'renew_failed':
        if (!['active', 'delivered'].includes(stage) || renewal === 'ends_at_term') {
          block('verify_current_term')
          break
        }
        renewal = e.type === 'cancel' ? 'ends_at_term' : 'failed'
        note('preserve_current_term_only')
        break
      case 'expired':
        if (!['active', 'delivered', 'trial', 'quoted'].includes(stage)) {
          block('verify_expiry')
          break
        }
        entitlement = 'expired'
        stage = 'expired'
        renewal = 'none'
        note('pause_future_delivery')
        break
      case 'unsubscribe':
        suppressed = true
        note('suppress_marketing')
        break
      case 'support':
        if (e.kind === 'help') note('draft_in_app_guidance')
        else {
          manualReview = true
          if (e.kind === 'complaint') suppressed = true
          note('route_sensitive_ticket_to_owner')
        }
        break
    }
  }
  return {
    mode: 'simulation',
    stage,
    quote,
    entitlement,
    delivery,
    renewal,
    renewals: Math.max(0, invoices.size - 1),
    unresolvedDeliveries,
    refundCents,
    simulatedGrossCents,
    simulatedNetCents: simulatedGrossCents - refundCents,
    verifiedCashCents: null,
    duplicates,
    blocked,
    manualReview,
    suppressed,
    decisions,
  }
}
