import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import vm from 'node:vm'
import { generateKeyPair, exportJWK, SignJWT } from '../admin/runtime/node_modules/jose/dist/webapi/index.js'
import { owner } from './owner.mjs'

const issuer = 'https://boardx.cloudflareaccess.com'
const path = 'https://sharex.us/admin/agent'
const audience = 'a'.repeat(64)
const email = 'fixture@example.invalid'
const hash = Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email))),
  (n) => n.toString(16).padStart(2, '0'),
).join('')
const { publicKey, privateKey } = await generateKeyPair('RS256')
const jwk = await exportJWK(publicKey)
const now = Math.floor(Date.now() / 1000)
const sign = (overrides = {}, key = privateKey) =>
  new SignJWT({
    aud: [audience],
    iss: issuer,
    sub: 'fixture',
    type: 'app',
    iat: now - 1,
    nbf: now - 2,
    exp: now + 1400,
    email: email.toUpperCase(),
    ...overrides,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'local' })
    .sign(key)
const ok = await sign()
const realFetch = globalThis.fetch
let requests = 0,
  reads = 0
before(() => {
  globalThis.fetch = async (url, init) => {
    requests++
    assert.equal(url, issuer + '/cdn-cgi/access/certs')
    assert.equal(init.method, 'GET')
    assert.equal(init.redirect, 'manual')
    return Response.json({ keys: [{ ...jwk, alg: 'RS256', kid: 'local', use: 'sig' }] })
  }
})
after(() => {
  globalThis.fetch = realFetch
})
const entry = {
  v: 1,
  at: new Date(now * 1000).toISOString(),
  sourceAt: new Date((now - 1) * 1000).toISOString(),
  scope: 'sharex-only',
  status: 'ok',
  counts: {
    requests: 42,
    clicks: 6,
    signups: 2,
    siteSignups: null,
    trials: 1,
    drafts: 0,
    paid: 0,
    paidAndActive: 0,
    tickets: 0,
  },
  focus: 'activation',
  action: '在隔离试用中验证插入示例、编辑、私密保存和刷新读回。',
  hypothesis: '提供可编辑的工作室示例能帮助试用者保存首稿。',
  metric: 'drafts',
  decision: 'observe',
  ai: { model: '@cf/ibm-granite/granite-4.0-h-micro', status: 'used', choice: 'B' },
  arm: 'B',
  held: false,
  quality: { passed: 12, checked: 12 },
  heartbeatAgeSec: 3,
}
const db = (rows = [entry]) => ({
  prepare(sql) {
    reads++
    assert.equal(sql, 'SELECT summary FROM sx_runs WHERE status=1 ORDER BY slot DESC LIMIT 10')
    return {
      async all() {
        return { success: true, results: rows.map((x) => ({ summary: JSON.stringify(x) })) }
      },
    }
  },
})
function response({ jwt = ok, url = path, method = 'GET', headers = {}, env = {}, extra } = {}) {
  return owner(
    new Request(url, { method, headers: { ...(jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {}), ...headers } }),
    { SHAREX_AUD: audience, OWNER_SHA256: hash, OPS: db(), ...env },
    extra,
  )
}
async function denied(change) {
  const initial = reads
  const res = await response(change)
  assert.equal(res.status, 403)
  assert.equal(await res.text(), 'Access denied')
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.equal(reads, initial)
}

test('anonymous and header-only requests stop before JWKS and D1', async () => {
  await denied({ jwt: null })
  await denied({ jwt: null, headers: { 'Cf-Access-Authenticated-User-Email': email } })
  await denied({ env: { SHAREX_AUD: '' } })
  await denied({ env: { OWNER_SHA256: '' } })
  assert.equal(requests, 0)
})
test('only the fixed owner path GET reads one limited projection, no account details', async () => {
  const initial = reads
  const res = await response()
  assert.equal(res.status, 200)
  assert.equal(reads, initial + 1)
  assert.equal(requests, 1)
  const html = await res.text()
  assert.match(html, /试用激活/)
  assert.match(html, /Verify|inserting/)
  assert.match(html, /12 \/ 12/)
  assert.match(html, /href="\/plan\/"/)
  assert.match(html, /id="lang"/)
  assert.match(html, /granite-4.0-h-micro/)
  assert.ok(![hash, audience, email, ok].some((x) => html.toLowerCase().includes(x.toLowerCase())))
  assert.doesNotMatch(html, /<form|fetch\(|<iframe|localStorage|sessionStorage/i)
  assert.match(res.headers.get('cache-control'), /private, no-store/)
  const policy = res.headers.get('content-security-policy')
  assert.match(policy, /connect-src 'none'/)
  assert.match(policy, /frame-ancestors 'none'/)
  assert.doesNotMatch(policy, /unsafe-inline/)
  const nonce = html.match(/<script nonce="([a-f0-9]+)"/)[1]
  for (const kind of ['script', 'style']) assert.ok(policy.includes(kind + "-src 'nonce-" + nonce + "'"))
  assert.ok(!(await response()).headers.get('content-security-policy').includes(nonce))
})
test('wrong identity, time, audience or service credential denied; third argument cannot select a signing key', async () => {
  for (const patch of [
    { aud: ['b'.repeat(64)] },
    { aud: [audience, 'other'] },
    { aud: audience },
    { iss: issuer + '/' },
    { type: 'service' },
    { sub: '' },
    { nbf: now + 500 },
    { iat: now + 20 },
    { iat: now - 1850 },
    { exp: now - 20 },
    { exp: now + 1801 },
    { service_token_id: 'test' },
    { common_name: 'test' },
    { email: 'another@example.invalid' },
  ]) {
    await denied({ jwt: await sign(patch), headers: { 'Cf-Access-Authenticated-User-Email': email } })
  }
  const other = await generateKeyPair('RS256')
  await denied({ jwt: await sign({}, other.privateKey), extra: other.publicKey })
  await denied({ jwt: 'not-a-jwt' })
  await denied({ env: { OWNER_SHA256: 'f'.repeat(64) } })
})
test('no direct access via aliases, query strings, writes or project selectors', async () => {
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE', 'HEAD', 'OPTIONS']) await denied({ method })
  for (const url of [
    path + '?',
    path + '?x',
    path + '#x',
    path + '/',
    path + '/action',
    'https://sharex.us/admin',
    'https://www.sharex.us/admin/agent',
    'http://sharex.us/admin/agent',
    'https://foo.workers.dev/admin/agent',
  ])
    await denied({ url })
  for (const h of ['Authorization', 'X-Project-Id', 'X-ShareX-Workspace', 'CF-Access-Client-Id'])
    await denied({ headers: { [h]: 'fixture' } })
})
test('aggregate allowlist excludes unrelated fields, unknown text, invalid counts and mixed project scope', async () => {
  const hidden = 'sentinel-internal'
  const unsafe = {
    ...entry,
    summary: email,
    action: email,
    hypothesis: '<script>' + hidden + '</script>',
    decision: hidden,
    ai: { model: hidden, status: hidden, choice: hidden },
    counts: { paid: -1, clicks: email, signups: 0, extra: hidden },
    sourceAt: null,
    arm: hidden,
  }
  const page = await response({ env: { OPS: db([unsafe]) } })
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.ok(!html.includes(hidden) && !html.includes(email))
  assert.match(html, /历史或时间待核/)
  assert.match(html, /—/)
  const mixed = await response({ env: { OPS: db([{ ...entry, scope: 'other' }]) } })
  assert.equal(mixed.status, 503)
})
test('empty records are distinct from missing storage, stale evidence and malformed rows', async () => {
  const empty = await response({ env: { OPS: db([]) } })
  assert.equal(empty.status, 200)
  assert.match(await empty.text(), /等待首轮汇总/)
  for (const OPS of [
    null,
    db([{}]),
    db([{ ...entry, at: 'invalid' }]),
    {
      prepare() {
        throw Error('sensitive')
      },
    },
  ]) {
    const res = await response({ env: { OPS } })
    assert.equal(res.status, 503)
    assert.doesNotMatch(await res.text(), /sensitive/)
  }
  const held = await response({
    env: {
      OPS: db([
        {
          ...entry,
          status: 'hold',
          sourceAt: new Date((now - 370) * 1000).toISOString(),
          action: '主站调度心跳未核，暂停生成。',
        },
      ]),
    },
  })
  assert.match(await held.text(), /主站调度心跳未核/)
})
test('nonce script opens only an unexpired page; focus expiry, timer and page exit clear it', async () => {
  const html = await (await response()).text()
  const script = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]
  for (const event of ['pagehide', 'focus', 'visibilitychange', 'pageshow', 'timeout']) {
    let cleared = false,
      clock = now * 1000
    const handlers = {},
      main = { hidden: true },
      button = {}
    const addEventListener = (k, fn) => (handlers[k] = fn)
    const document = {
      documentElement: { lang: 'zh-CN' },
      body: {
        replaceChildren() {
          cleared = true
        },
      },
      querySelector: () => main,
      getElementById: () => button,
      addEventListener,
    }
    vm.runInNewContext(script, {
      document,
      performance: { now: () => 10 },
      Date: { now: () => clock },
      addEventListener,
      setTimeout(fn, delay) {
        assert.ok(delay > 0 && delay <= 1400000)
        handlers.timeout = fn
      },
    })
    assert.equal(main.hidden, false)
    button.onclick()
    assert.equal(document.documentElement.lang, 'en')
    if (event !== 'pagehide') clock = (now + 1401) * 1000
    handlers[event]()
    assert.ok(cleared)
  }
})
