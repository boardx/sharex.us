import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { page, variant } from './banner.mjs'
import { pickCopy } from './public/copy.mjs'
import { publicFiles } from './assets.mjs'

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const now = Date.UTC(2026, 11, 29, 14)
const iso = t => new Date(t).toISOString()
const model = '@cf/ibm-granite/granite-4.0-h-micro'
const valid = {
  v: 1, scope: 'sharex-only', status: 'ok', at: iso(now - 1000), sourceAt: iso(now - 2000),
  held: false, heartbeatAgeSec: 12, arm: 'B', quality: { checked: 12, passed: 12 },
  ai: { status: 'used', choice: 'B', model },
}

function makeDb(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(text('./schema.sql'))
  let slot = Math.floor(now / 21600000)
  const add = (summary, status = 1) => db.prepare(
    'INSERT INTO sx_runs(slot,started,status,summary) VALUES (?,?,?,?)'
  ).run(++slot, now - 3000, status, typeof summary === 'string' ? summary : JSON.stringify(summary))
  const statements = []
  const binding = {
    prepare(sql) {
      statements.push(sql)
      const st = db.prepare(sql)
      const bind = (...args) => ({ first: async () => st.get(...args) ?? null })
      return { ...bind(), bind }
    },
  }
  return { db, add, binding, statements }
}

test('disabled, paused, unavailable, failed or in-progress latest run cannot reuse an older pick', async t => {
  const { db, add, binding, statements } = makeDb(t)
  assert.equal(await variant(binding, now), 'A')
  add(valid)
  assert.equal(await variant(binding, now), 'A')
  db.exec('UPDATE sx_policy SET ai_enabled=1')
  assert.equal(await variant(binding, now), 'B')
  db.exec('UPDATE sx_policy SET running=0')
  assert.equal(await variant(binding, now), 'A')
  db.exec('UPDATE sx_policy SET running=1')
  for (const status of [0, 2]) {
    add(valid)
    add(null, status)
    assert.equal(await variant(binding, now), 'A')
  }
  add(valid)
  db.exec('DELETE FROM sx_policy')
  assert.equal(await variant(binding, now), 'A')
  assert.ok(statements.every(sql => /^\s*(SELECT|WITH)\b/i.test(sql) && !/\bbrief\b/i.test(sql)))
  assert.equal(await variant({ prepare() { throw Error('closed') } }, now), 'A')
})

test('only fresh, complete and approved website recommendations are eligible', async t => {
  const { db, add, binding } = makeDb(t)
  db.exec('UPDATE sx_policy SET ai_enabled=1')
  for (const arm of ['B', 'C']) {
    add({ ...valid, arm, ai: { ...valid.ai, choice: arm } })
    assert.equal(await variant(binding, now), arm)
  }
  add({ ...valid, ai: { ...valid.ai, status: 'cached' } })
  assert.equal(await variant(binding, now), 'B')
  const old = iso(now - 7 * 3600000 - 10000)
  for (const change of [
    { held: true }, { scope: 'other' }, { v: 2 }, { status: 'hold' },
    { at: old, sourceAt: old }, { sourceAt: old }, { at: 'invalid' },
    { heartbeatAgeSec: 901 }, { arm: 'unknown' }, { quality: { checked: 12, passed: 11 } },
    { ai: null }, { ai: { ...valid.ai, status: 'declined' } },
    { ai: { ...valid.ai, choice: 'C' } }, { sourceAt: iso(now - 360000) }, { at: iso(now + 1) },
    { ai: { ...valid.ai, model: 'other' } }, { ai: { ...valid.ai, choice: 'unknown' } },
  ]) {
    add({ ...valid, ...change })
    assert.equal(await variant(binding, now), 'A', JSON.stringify(change))
  }
  for (const value of ['{', 'null', '[]', '{}']) {
    add(value)
    assert.equal(await variant(binding, now), 'A')
  }
})

const origin = 'https://sharex.us'
const html = text('./public/index.html')
const app = publicFiles()['app.js']
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
async function serve(choice, path = '/plan/', method = 'GET') {
  const calls = []
  const request = new Request(new URL(path, origin), { method, headers: { Cookie: 'synthetic=private', 'X-Visitor': 'fake' } })
  const response = await page(request, {
    ASSETS: {
      async fetch(req) {
        const js = new URL(req.url ?? req).pathname.endsWith('.js')
        return new Response(method === 'HEAD' ? null : js ? app : html, {
          headers: {
            'Content-Type': js ? 'application/javascript' : 'text/html; charset=utf-8',
            'Content-Security-Policy': csp, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
            'ETag': '"original-static"',
          },
        })
      },
    },
    COPY: { async read(...args) { calls.push(args); if (choice instanceof Error) throw choice; return choice } },
  })
  return { response, calls, body: await response.text() }
}

test('only allowlisted headings and copy code can change, preserving original CTA, metadata and CSP', async () => {
  assert.match(html, /id="register"[^>]+href="\/r\/[a-f0-9-]+"/)
  for (const code of ['A', 'B', 'C']) {
    const { response, body, calls } = await serve(code)
    assert.equal(response.status, 200)
    assert.deepEqual(calls, [[]])
    assert.equal(response.headers.get('content-security-policy'), csp)
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.equal(response.headers.has('etag'), false)
    const { title, subtitle } = pickCopy(code, 'en')
    const expected = code === 'A' ? html : html.replace('data-copy="A"', 'data-copy="' + code + '"')
      .replace(/(<h1 data-i="title">)[^<]+/, '$1' + title)
      .replace(/(<p data-i="subtitle">)[^<]+/, '$1' + subtitle)
    assert.equal(body, expected)
  }
  const head = await serve('B', '/plan/', 'HEAD')
  assert.equal(head.body, '')
  assert.equal(head.response.status, 200)
  assert.deepEqual(head.calls, [])
})

test('RPC errors, non-letters, and visitor-selected copy never create arbitrary markup', async () => {
  for (const invalid of [null, '', 'X', 'B"', 'b', ['B'], { code: 'B' }, new Error('local synthetic')]) {
    assert.equal((await serve(invalid)).body, html)
  }
  const query = await serve('A', '/plan/?arm=C&copy=B')
  assert.deepEqual(query.calls, [[]])
  assert.equal(query.body, html)
})

test('off-route and write requests do not reach the selector, pricing script stays unchanged', async () => {
  for (const [path, method] of [
    ['/plan/app.js', 'GET'], ['/sitemap.xml', 'GET'], ['/plan/', 'POST'],
    ['https://other.invalid/plan/', 'GET'], ['/plan/index.html', 'GET'],
  ]) {
    const { calls, body } = await serve('C', path, method)
    assert.deepEqual(calls, [])
    if (path === '/plan/app.js') {
      assert.equal(body, app)
      assert.deepEqual(Array.from(app.matchAll(/price: (\d+)/g), m => +m[1]), [39, 199])
      assert.match(app, /Platform/)
      assert.doesNotMatch(app, /\$499|price: 499/)
    }
  }
})
