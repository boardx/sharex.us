// ShareX offline inventory only. No Worker import, transport, or central wire format.
const counters = Object.freeze({
  'sx.edge': ['requests', 'cpu_ms'],
  'sx.db': ['rows_read', 'rows_written', 'storage_bytes'],
  'sx.ai': ['neurons', 'team_outputs', 'guest_previews'],
  'sx.mail': ['messages', 'readbacks'],
  'sx.billing': ['first_paid_workspaces'],
})
const quantity = (n) => Number.isSafeInteger(n) && n >= 0
function exact(record, fields) {
  if (
    !record ||
    Object.getPrototypeOf(record) !== Object.prototype ||
    Reflect.ownKeys(record).length !== fields.length ||
    fields.some(
      (f) =>
        !Object.hasOwn(record, f) || !Object.getOwnPropertyDescriptor(record, f)?.hasOwnProperty('value'),
    )
  )
    throw Error('unexpected fields')
}
export function inventory(records) {
  const entries = new Map()
  for (const row of records) {
    exact(row, ['project', 'counter', 'unit', 'source', 'basis', 'value', 'day'])
    const { project, counter, unit, source, basis, value, day } = row
    if (
      project !== 'sharex' ||
      typeof counter !== 'string' ||
      !Object.hasOwn(counters, counter) ||
      !counters[counter].includes(unit)
    )
      throw Error('scope')
    if (
      !['account', 'project', 'fixture'].includes(basis) ||
      !['analytics', 'd1', 'test', 'internal_review', 'provider', 'missing'].includes(source)
    )
      throw Error('source')
    if ((basis === 'fixture') !== (source === 'test')) throw Error('fixture isolation')
    if (
      typeof day !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      throw Error('day')
    if ((source === 'missing') !== (value === null) || (value !== null && !quantity(value)))
      throw Error('measurement')
    // Counter snapshots are not additive. Never sum account totals into the project.
    const key = [basis, counter, unit, day].join('/')
    const prior = entries.get(key)
    if (prior && (value !== prior.value || source !== prior.source)) throw Error('conflicting snapshot')
    entries.set(key, { project, counter, unit, source, basis, value, day })
  }
  return [...entries.values()]
}
// Simulation of one shared meter per UTC window, not a cloud spending authorization.
export function simulatePool({ counter, unit, period, allocated, remaining, used, reserveForPaid }) {
  if (
    !Object.hasOwn(counters, counter) ||
    !counters[counter].includes(unit) ||
    !['requests', 'cpu_ms', 'rows_read', 'rows_written', 'storage_bytes', 'neurons', 'messages'].includes(
      unit,
    )
  )
    throw Error('invalid meter')
  if (
    typeof period !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(period) ||
    new Date(period).toISOString().slice(0, 10) !== period
  )
    throw Error('period')
  const known = [allocated, remaining, used, reserveForPaid].every(quantity)
  const cap = known ? Math.max(0, Math.min(allocated - used, remaining)) : 0
  let reserved = 0
  let fulfilled = 0
  const seen = new Map()
  return {
    reserve(input) {
      exact(input, ['project', 'counter', 'unit', 'period', 'sequence', 'amount', 'funding', 'priority'])
      const { sequence, amount, funding, priority } = input
      if (
        input.project !== 'sharex' ||
        input.counter !== counter ||
        input.unit !== unit ||
        input.period !== period ||
        funding !== 'included' ||
        !quantity(sequence) ||
        !quantity(amount) ||
        !amount ||
        !['fulfillment', 'optional'].includes(priority)
      )
        return false
      const signature = [amount, priority, reserveForPaid].join('/')
      if (seen.has(sequence)) return seen.get(sequence) === signature
      if (
        !known ||
        amount > cap - reserved - (priority === 'optional' ? Math.max(0, reserveForPaid - fulfilled) : 0)
      )
        return false
      reserved += amount
      if (priority === 'fulfillment') fulfilled += amount
      seen.set(sequence, signature)
      return true
    },
    state: () => ({ simulation: true, known, reserved, available: known ? cap - reserved : null }),
  }
}
export function centralExport() {
  throw Error('disabled: central schema and approval required')
}
