// Test harness only. No public assets or routes installed. All origins intercepted.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { candidate, labels } from './adapter.mjs'
import { history } from './evidence.mjs'
import { modules } from './foundation/sdk.mjs'
const origin = 'https://sharex.us'
const at = Date.parse(history.overview.observed)
let role = 'owner',
  signedIn = false
const adapter = candidate({
  evidence: history,
  now: () => at,
  directory: async () => ({
    project: 'sharex',
    kind: 'human',
    active: true,
    id: 'local',
    role,
    expires: at + 10000,
  }),
})
const env = { ADMIN_EMAIL: 'demo@example.invalid' }
const identity = { access: { getIdentity: async () => ({ email: env.ADMIN_EMAIL, sub: 'local' }) } }
const get = (area) => adapter.fetch(new Request(origin + '/admin/api/' + area), env, signedIn ? identity : {})
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const errors = []
  await context.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname
    if (url.origin !== origin || req.method() !== 'GET') return route.abort()
    const files = {
      '/en': 'text/html',
      '/english.js': 'text/javascript',
      '/desk.js': 'text/javascript',
      '/examples.js': 'text/javascript',
      '/launch.css': 'text/css',
      '/mark.svg': 'image/svg+xml',
    }
    if (Object.hasOwn(files, path))
      return route.fulfill({
        contentType: files[path],
        body: readFileSync(new URL('../../public' + (path === '/en' ? '/en.html' : path), import.meta.url)),
      })
    if (path === '/api/state')
      return route.fulfill({
        json: {
          workspace: { id: 'local', name: 'Local fixture' },
          billing: { status: 'internal' },
          posts: [],
          keys: [],
          connections: [],
        },
      })
    if (path === '/admin' && !url.search) {
      const cards = []
      for (const area of modules) {
        const r = await get(area)
        if (!r.ok) continue
        const { count } = await r.json()
        cards.push(
          `<article><a href="/admin/api/${area}">${area}</a><strong>${count ?? 'Unknown'}</strong><span>${labels[area]}</span><small>${history[area].source ?? 'No evidence'}</small></article>`,
        )
      }
      if (!cards.length) return route.fulfill({ status: 403, body: 'Denied' })
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        headers: {
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        },
        body: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShareX · Local verification</title>
 <style>body{background:#f3f5f8;color:#14273a;font:16px system-ui;margin:5vw auto;padding:0 5vw;max-width:1080px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(255px,100%),1fr));gap:16px}article{background:white;border:1px solid #dce3e9;border-radius:14px;padding:21px;display:grid;gap:8px}strong{font-size:30px}a{color:#006356;text-transform:capitalize}small{color:#52647a}b{color:#864800}</style>
 <b>LOCAL ONLY · MOCK IDENTITY · HISTORICAL REPLAY</b><h1>ShareX operations</h1><p>Read only · ${new Date(at).toISOString()} · No live collection</p><main>${cards.join('')}</main>`,
      })
    }
    const response = await adapter.fetch(new Request(req.url()), env, signedIn ? identity : {})
    return route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    })
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e))
  page.setDefaultTimeout(4500)
  await page.goto(origin + '/en#workspace')
  await page.getByRole('button', { name: 'Inbox' }).waitFor()
  assert.equal((await page.goto(origin + '/admin')).status(), 403)
  signedIn = true
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal((await page.goto(origin + '/admin')).status(), 200)
    assert.equal(await page.locator('article').count(), 9)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.screenshot({ path: 'output/admin-a2/' + width + '.png', fullPage: true })
  }
  await page.getByRole('link', { name: 'finance' }).click()
  await page.waitForURL(origin + '/admin/api/finance')
  assert.equal(JSON.parse(await page.locator('body').innerText()).count, 0)
  role = 'support'
  assert.equal((await page.reload()).status(), 403)
  await page.goto(origin + '/admin')
  assert.equal(await page.locator('article').count(), 4)
  assert.equal(await page.getByRole('link', { name: 'finance' }).count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS · local replay · workspace alone denied · owner 9 areas · 1280/375 · finance readback · support 4 areas · finance denied',
  )
} finally {
  await browser.close()
}
