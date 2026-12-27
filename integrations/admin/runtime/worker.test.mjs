import test from 'node:test'
import assert from 'node:assert/strict'
import { SignJWT, generateKeyPair } from 'jose'
import worker, { handle } from './worker.mjs'
import { modules } from '../foundation/sdk.mjs'
const { privateKey, publicKey } = await generateKeyPair('RS256')
const env = {
  ADMIN_EMAIL: 'owner@example.invalid',
  SHAREX_AUD: 'a'.repeat(64),
  HISTORY: JSON.stringify({
    project_id: 'sharex',
    observed: new Date().toISOString(),
    health200: 15,
    counts: { page_requests: 4, all_paid: 0 },
  }),
}
const now = Math.floor(Date.now() / 1000)
const issue = (extra = {}) =>
  new SignJWT({
    iss: 'https://boardx.cloudflareaccess.com',
    aud: [env.SHAREX_AUD],
    iat: now,
    exp: now + 1799,
    nbf: now - 1,
    type: 'app',
    email: env.ADMIN_EMAIL,
    sub: 'fixture',
    ...extra,
  })
    .setProtectedHeader({ alg: 'RS256' })
    .sign(privateKey)
const valid = await issue()
const read = (token = valid, path = 'https://sharex.us/admin', init = {}, settings = env, key = publicKey) =>
  handle(
    new Request(path, {
      ...init,
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        'Cf-Access-Authenticated-User-Email': env.ADMIN_EMAIL,
        ...init.headers,
      },
    }),
    settings,
    key,
  )
test('signed local fixture opens page and all nine areas without assets or ctx', async () => {
  const page = await read()
  assert.equal(page.status, 200)
  assert.equal((await page.text()).match(/<article id=/g).length, 9)
  for (const k of modules) {
    const r = await read(valid, 'https://sharex.us/admin/api/' + k)
    assert.equal(r.status, 200)
    assert.equal((await r.json()).area, k)
  }
})
test('anonymous and email-only headers fail, as do altered signatures', async () => {
  assert.equal(
    (
      await worker.fetch(
        new Request('https://sharex.us/admin', {
          headers: { 'Cf-Access-Authenticated-User-Email': env.ADMIN_EMAIL },
        }),
        env,
      )
    ).status,
    403,
  )
  assert.equal((await read('fake')).status, 403)
  assert.equal(
    (await read(valid, undefined, {}, env, (await generateKeyPair('RS256')).publicKey)).status,
    403,
  )
})
test('signed wrong audience, issuer, time, owner and service claims fail', async () => {
  for (const patch of [
    { aud: ['b'.repeat(64)] },
    { aud: [env.SHAREX_AUD, 'other'] },
    { iss: 'https://example.invalid' },
    { exp: now - 1 },
    { iat: now + 60 },
    { nbf: now + 120 },
    { exp: now + 3600 },
    { sub: '' },
    { type: 'service' },
    { email: 'other@example.invalid' },
    { common_name: 'bot' },
  ])
    assert.equal((await read(await issue(patch))).status, 403)
})
test('reject write, direct host, preview, cross-project and overrides', async () => {
  for (const method of ['POST', 'HEAD', 'PATCH', 'PUT', 'OPTIONS', 'DELETE'])
    assert.equal((await read(valid, undefined, { method })).status, 403)
  for (const path of [
    'https://sharex-admin.example.workers.dev/admin',
    'https://preview.example.invalid/admin',
    'https://sharex.us/admin/api/other',
    'https://sharex.us/admin?project=edux',
    'https://sharex.us/admin/api/finance/approve',
  ])
    assert.equal((await read(valid, path)).status, 403)
  assert.equal((await read(valid, undefined, { headers: { 'X-Project-Id': 'other' } })).status, 403)
})
test('stale API values suppressed and missing evidence fails closed', async () => {
  const settings = {
    ...env,
    HISTORY: JSON.stringify({ project_id: 'sharex', health200: 15, observed: '2026-01-01T00:00Z' }),
  }
  const r = await read(valid, 'https://sharex.us/admin/api/overview', {}, settings)
  assert.equal((await r.json()).count, null)
  assert.equal((await read(valid, undefined, {}, {})).status, 403)
})
test('D1 reads only after authorization, fallback never reported fresh', async () => {
  let calls = 0
  const settings = {
    ...env,
    DB: {
      prepare: (q) => q,
      batch: () => {
        calls++
        return [
          [{ page_requests: 24, all_signups: 7 }],
          [{ seen: now, owners: 1, mail: 0, web: 0 }],
          [],
          [{}],
        ].map((results) => ({ success: true, results }))
      },
    },
  }
  const url = 'https://sharex.us/admin/api/gtm'
  assert.equal((await read('invalid', url, {}, settings)).status, 403)
  assert.equal(calls, 0)
  const r = await read(valid, url, {}, settings)
  assert.equal(r.headers.get('X-ShareX-Source'), 'D1')
  assert.equal((await r.json()).count, 24)
  const html = await (await read(valid, undefined, {}, settings)).text()
  assert.match(html, /<strong>7<\/strong>/)
  settings.DB.batch = () => {
    throw Error('offline')
  }
  const fallback = await read(valid, url, {}, settings)
  assert.equal(fallback.headers.get('X-ShareX-Source'), 'historical')
  assert.equal((await fallback.json()).count, null)
})
