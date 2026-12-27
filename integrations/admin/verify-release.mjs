// Local evidence consistency only. Never grants access or marks an independent review complete.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { modules } from './foundation/sdk.mjs'
export function checkRelease(deploy, anon, owner) {
  assert.equal(deploy.current.length, 1)
  const [{ percentage, version_id: version }] = deploy.current
  assert.match(version, /^[0-9a-f-]{36}$/)
  assert.equal(percentage, 100)
  assert.equal(deploy.direct, false)
  assert.equal(deploy.preview, false)
  assert.deepEqual(
    deploy.routes
      .filter((x) => x.script === 'sharex-admin')
      .map((x) => x.pattern)
      .sort(),
    ['https://sharex.us/admin', 'https://sharex.us/admin/*'],
  )
  const after = (t) => Date.parse(t) >= Date.parse(deploy.at) && Date.parse(t) <= Date.now()
  assert.ok(after(anon.utc), 'anonymous evidence outside release window')
  const matches = (path, method = 'GET', forged = false) =>
    anon.checks.filter((x) => x.path === path && x.method === method && x.forged === forged)
  const denied = (...args) => {
    const rows = matches(...args)
    assert.equal(rows.length, 1)
    const [r] = rows
    assert.ok(r.pass === true && ((r.status === 302 && r.access === true) || [401, 403].includes(r.status)))
  }
  for (const path of ['/admin', '/admin/', ...modules.map((k) => '/admin/api/' + k)]) denied(path)
  denied('/admin/api/finance', 'GET', true)
  denied('/admin/api/decisions', 'POST')
  for (const path of ['/en', '/zh', '/api/health']) {
    const rows = matches(path)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].status, 200)
  }
  const linked =
    owner?.project === 'sharex' &&
    owner.version === version &&
    after(owner.observedMinuteUtc) &&
    owner.ownerPage === true &&
    owner.authenticatedHttpStatusCaptured === 200 &&
    Array.isArray(owner.matchedAreas) &&
    owner.matchedAreas.length === modules.length &&
    modules.every((k) => owner.matchedAreas.includes(k))
  return {
    project: 'sharex',
    version,
    anonymousAt: anon.utc,
    protectedChecks: 13,
    publicChecks: 3,
    ownerEvidenceLinked: linked,
    independentReview: null,
  }
}
// The central owner is the only writer. A missing or mismatched receipt never promotes local checks.
export function reconcile(local, ledger) {
  const rows =
    ledger?.rows?.filter((r) => r.project_id === 'sharex' && r.task_id === 'B03' && r.id === 'sharex/B03') ??
    []
  const r = rows[0]
  const ok =
    rows.length === 1 &&
    r.version === local.version &&
    r.independent === true &&
    r.status === 'production_pass' &&
    r.verified_by === 'central' &&
    r.basis === 'production_review' &&
    Date.parse(r.updated_at) >= Date.parse(local.anonymousAt) &&
    Date.parse(r.updated_at) <= Date.now() &&
    r.evidence?.includes('integrations/admin-foundation/sharex-independent.json')
  return {
    ...local,
    independentReview: ok ? 'central:sharex/B03' : null,
    reviewRecorded: ok ? r.updated_at : null,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (path) => JSON.parse(readFileSync(new URL('../../output/' + path, import.meta.url)))
  let ledger
  try {
    ledger = JSON.parse(
      readFileSync(
        new URL(
          '../../../agent-nerve-center/integrations/admin-foundation/portfolio-backlog.json',
          import.meta.url,
        ),
      ),
    )
  } catch {}
  const local = checkRelease(
    read('admin-v2/deployed.json'),
    read('admin-v2/anonymous.json'),
    read('admin-a3/owner-readback.json'),
  )
  console.log(JSON.stringify(reconcile(local, ledger), null, 2))
}
