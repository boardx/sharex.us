import { views, version } from './views.mjs'
export const keys = views.flatMap((v) => Object.keys(v[2]))
export const sources = [
  'unknown',
  'ledger',
  'service',
  'snapshot',
  'owner_report',
  'fixture',
]
export const units = [
  'requests',
  'cpu_ms',
  'neurons',
  'rows',
  'bytes',
  'messages',
  'tokens',
]
export const fields = [
  'version',
  'project_id',
  'name',
  'basis',
  'source',
  'observed',
  'currency',
  'targetCents',
  'plans',
  'metrics',
  'trend',
  'unit',
]
const check = (ok) => {
  if (!ok) throw Error('invalid V2 projection')
}
const object = (x) => x && Object.getPrototypeOf(x) === Object.prototype
const shape = (x, ks) =>
  check(
    object(x) &&
      Reflect.ownKeys(x).length === ks.length &&
      ks.every((k) => Object.hasOwn(x, k)),
  )
const qty = (n) => Number.isSafeInteger(n) && n >= 0
const label = (s) =>
  typeof s === 'string' && /^[\p{L}\p{N} ._()-]{1,40}$/u.test(s) && s.trim()
const utc = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString() ===
    s.replace(/(\d\d)Z$/, (v, x) => (s.includes('.') ? v : x + '.000Z'))
export function validate(x, project, now = Date.now()) {
  shape(x, fields)
  check(
    x.version === version &&
      x.project_id === project &&
      typeof project === 'string' &&
      /^[a-z][a-z0-9-]{0,39}$/.test(project) &&
      label(x.name),
  )
  check(
    sources.includes(x.source) &&
      ['synthetic', 'historical', 'unknown'].includes(x.basis),
  )
  check(
    (x.source === 'fixture') === (x.basis === 'synthetic') &&
      (x.source === 'unknown') === (x.basis === 'unknown'),
  )
  check(
    x.basis === 'unknown'
      ? x.observed === null
      : utc(x.observed) && Date.parse(x.observed) <= now,
  )
  check(
    x.currency === null ||
      (typeof x.currency === 'string' && /^[A-Z]{3}$/.test(x.currency)),
  )
  check(
    x.targetCents === null ||
      (x.currency && qty(x.targetCents) && x.targetCents > 0),
  )
  check(Array.isArray(x.plans) && x.plans.length <= 6)
  for (const p of x.plans) {
    shape(p, ['name', 'cents', 'mode'])
    check(
      label(p.name) &&
        x.currency &&
        qty(p.cents) &&
        p.cents <= 1000000000 &&
        ['monthly', 'annual', 'once'].includes(p.mode),
    )
  }
  check(x.unit === null || units.includes(x.unit))
  check(object(x.metrics))
  for (const k of Reflect.ownKeys(x.metrics)) {
    check(keys.includes(k))
    const n = x.metrics[k]
    if (n === null) continue
    check(
      x.basis !== 'unknown' &&
        (k === 'netCents' ? Number.isSafeInteger(n) : qty(n)),
    )
    if (k.endsWith('Cents')) check(x.currency)
    if (['used', 'remaining', 'quota'].includes(k)) check(x.unit)
  }
  check(Array.isArray(x.trend) && x.trend.length <= 31)
  let last = -Infinity
  for (const point of x.trend) {
    shape(point, ['at', 'requests'])
    check(
      utc(point.at) &&
        Date.parse(point.at) > last &&
        Date.parse(point.at) <= Date.parse(x.observed) &&
        qty(point.requests),
    )
    last = Date.parse(point.at)
  }
  return x
}
export function empty(project_id, name) {
  return validate(
    {
      version,
      project_id,
      name,
      basis: 'unknown',
      source: 'unknown',
      observed: null,
      currency: null,
      targetCents: null,
      plans: [],
      metrics: {},
      trend: [],
      unit: null,
    },
    project_id,
  )
}
