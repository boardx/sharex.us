import test from 'node:test'
import assert from 'node:assert/strict'
import { checkRelease } from './verify-release.mjs'
import { modules } from './foundation/sdk.mjs'
const version = '00000000-0000-4000-8000-000000000001'
const d = {
  at: '2026-01-01T00:00Z',
  current: [{ version_id: version, percentage: 100 }],
  direct: false,
  preview: false,
  routes: ['', '/*'].map((s) => ({ script: 'sharex-admin', pattern: 'https://sharex.us/admin' + s })),
}
const entry = (path, method = 'GET', forged = false) => ({
  path,
  method,
  forged,
  pass: true,
  status: path.startsWith('/admin') ? 302 : 200,
  access: true,
})
const a = {
  utc: '2026-01-01T00:01Z',
  checks: [
    ...['/admin', '/admin/', '/en', '/zh', '/api/health', ...modules.map((k) => '/admin/api/' + k)].map((p) =>
      entry(p),
    ),
    entry('/admin/api/finance', 'GET', true),
    entry('/admin/api/decisions', 'POST'),
  ],
}
const owner = {
  project: 'sharex',
  version,
  observedMinuteUtc: a.utc,
  ownerPage: true,
  authenticatedHttpStatusCaptured: 200,
  matchedAreas: modules,
}
test('matching owner evidence cannot self-certify', () => {
  const r = checkRelease(d, a, owner)
  assert.ok(r.ownerEvidenceLinked)
  assert.equal(r.independentReview, null)
})
test('unrelated, stale and incomplete login evidence stays unlinked', () => {
  for (const x of [
    { project: 'other' },
    { version: 'old' },
    { observedMinuteUtc: '2025-12-31T23:59Z' },
    { matchedAreas: [] },
    { authenticatedHttpStatusCaptured: null },
  ])
    assert.equal(checkRelease(d, a, { ...owner, ...x }).ownerEvidenceLinked, false)
})
test('reject public exposure, old probes, duplicates and false passes', () => {
  for (const x of [{ preview: true }, { direct: true }, { routes: [] }])
    assert.throws(() => checkRelease({ ...d, ...x }, a))
  for (const x of [
    { utc: '2025-12-31T00:00Z' },
    { checks: a.checks.slice(1) },
    { checks: [...a.checks, a.checks[0]] },
    { checks: [{ ...a.checks[0], status: 200 }, ...a.checks.slice(1)] },
  ])
    assert.throws(() => checkRelease(d, { ...a, ...x }))
})
import { reconcile } from './verify-release.mjs'
test('accept only matching independent central decision, without overwriting local history', () => {
  const local = checkRelease(d, a, null)
  const r = {
    project_id: 'sharex',
    id: 'sharex/B03',
    task_id: 'B03',
    status: 'production_pass',
    independent: true,
    version,
    verified_by: 'central',
    basis: 'production_review',
    updated_at: a.utc,
    evidence: ['integrations/admin-foundation/sharex-independent.json'],
  }
  assert.ok(reconcile(local, { rows: [r] }).independentReview)
  for (const patch of [
    { version: 'prior' },
    { project_id: 'other' },
    { independent: false },
    { evidence: [] },
    { verified_by: 'self' },
    { status: 'local_pass' },
  ])
    assert.equal(reconcile(local, { rows: [{ ...r, ...patch }] }).independentReview, null)
  for (const ledger of [null, { rows: [r, r] }])
    assert.equal(reconcile(local, ledger).independentReview, null)
  assert.equal(local.independentReview, null)
})
