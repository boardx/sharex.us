import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { candidate, snapshot } from './adapter.mjs'
import { modules, receiver, categories, summaryFields } from './foundation/sdk.mjs'
const manifest = JSON.parse(readFileSync(new URL('./foundation/manifest.json', import.meta.url)))
const observed = '2026-12-27T03:59:00Z',
  now = Date.parse(observed)
const evidence = snapshot({
  project_id: 'sharex',
  observed,
  counts: { all_signups: 0, page_requests: 8, all_paid: 1, other: 'PRIVATE' },
  health200: 15,
  openTickets: 2,
})
const member = {
  project: 'sharex',
  id: 'fixture',
  kind: 'human',
  active: true,
  role: 'owner',
  expires: now + 3600000,
}
const env = { ADMIN_EMAIL: 'fixture@example.invalid' }
const ctx = { access: { getIdentity: async () => ({ email: env.ADMIN_EMAIL, sub: 'fixture' }) } }
const app = (override = {}, offset = 0) =>
  candidate({ directory: async () => ({ ...member, ...override }), evidence, now: () => now + offset })
const call = (a, path = 'overview', init = {}, context = ctx, settings = env) =>
  a.fetch(new Request('https://sharex.us/admin/api/' + path, init), settings, context)
test('frozen module order, exact responses and unknown metrics', async () => {
  assert.equal(manifest.version, '1.0.0')
  assert.deepEqual(modules, manifest.module_order)
  assert.deepEqual(
    modules.map((k) => evidence[k].count),
    [15, 0, 8, 1, null, 2, null, null, null],
  )
  for (const area of modules) {
    const r = await call(app(), area)
    assert.equal(r.status, 200)
    assert.match(r.headers.get('cache-control'), /no-store/)
    const { project_id, state, count } = evidence[area]
    assert.deepEqual(await r.json(), { v: 1, project_id, area, state, count })
  }
})
test('deny missing identity, fake headers, absent binding or directory', async () => {
  for (const r of [
    await call(candidate()),
    await call(
      app(),
      'overview',
      { headers: { 'Cf-Access-Authenticated-User-Email': env.ADMIN_EMAIL, 'X-Role': 'owner' } },
      {},
    ),
    await call(app(), 'overview', {}, ctx, {}),
    await call(
      app(),
      'overview',
      {},
      { access: { getIdentity: async () => ({ email: 'wrong@example.invalid', sub: 'fixture' }) } },
    ),
  ])
    assert.equal(r.status, 403)
})
test('deny revoked, wrong subject, cross-project, service and expired entries', async () => {
  for (const patch of [
    { active: false },
    { id: 'other' },
    { kind: 'agent' },
    { role: 'agent' },
    { project: 'edux' },
    { expires: now },
    { role: 'admin' },
  ])
    assert.equal((await call(app(patch))).status, 403)
})
test('read permission is checked per area and after revocation', async () => {
  let role = 'support'
  const a = candidate({ directory: async () => ({ ...member, role }), evidence, now: () => now })
  assert.equal((await call(a, 'support')).status, 200)
  assert.equal((await call(a, 'finance')).status, 403)
  role = 'agent'
  assert.equal((await call(a, 'support')).status, 403)
})
test('no action path, query override, alternate host or bearer bypass', async () => {
  for (const method of ['HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'])
    assert.equal((await call(app(), 'decisions', { method })).status, 403)
  for (const path of ['decisions/approve', 'other/overview', 'gtm?project=other', '__proto__'])
    assert.equal((await call(app(), path)).status, 403)
  assert.equal((await call(app(), 'gtm', { headers: { Authorization: 'Bearer fixture' } })).status, 403)
  assert.equal((await app().fetch(new Request('https://other.invalid/admin/api/gtm'), env, ctx)).status, 403)
})
test('unknown, stale and future observations cannot appear as current zeros', async () => {
  for (const offset of [300001, -1])
    assert.equal((await (await call(app({}, offset), 'customers')).json()).count, null)
  assert.throws(() => snapshot({ project_id: 'other', observed }))
  assert.throws(() => snapshot({ project_id: 'sharex', observed, openTickets: -1 }))
})
test('central contract is synthetic only, de-duplicated, strict and offline', (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => {
    throw Error()
  })
  const accept = receiver(),
    service = { kind: 'service', scope: 'admin-summary:write', verified: true, project: 'sharex' }
  const row = {
    ...Object.fromEntries(summaryFields.map((k) => [k, null])),
    v: 1,
    project_id: 'sharex',
    source_version: 1,
    basis: 'synthetic',
    observed_at: now,
    by_category: Object.fromEntries(categories.map((k) => [k, null])),
  }
  assert.equal(accept(row, service, now), 'accepted')
  assert.equal(accept(row, service, now), 'duplicate')
  for (const patch of [{ basis: 'live' }, { prompt: 'PRIVATE' }, { project_id: 'edux' }, { pending: 2 }])
    assert.throws(() => accept({ ...row, ...patch }, service, now))
  assert.equal(fetch.mock.callCount(), 0)
})
