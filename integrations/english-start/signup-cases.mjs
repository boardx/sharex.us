// Offline synthetic form states only. A non-credential placeholder stands in for the recovery screen.
// From repo root use node integrations/english-start/signup-cases.mjs 0 (control), 7, or 8.
import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const stage = Number(process.argv[2] || 8)
assert([0, 7, 8].includes(stage))
const results = []
const root = '.local/ops/gtm-1912/r10/'
const dest = '.local/english-signup/'
mkdirSync(dest, { recursive: true })
const read = (k) => readFileSync(root + k, 'utf8')
let html = read('en.html')
const [, original, integrity] = html.match(
  /src="\/(assets\/desk-[a-z0-9]+\.js)" integrity="sha256-([^"]+)"/,
)
const sum = (body) => createHash('sha256').update(body).digest('base64')
let source = read(original)
assert.equal(sum(source), integrity)
if (stage) {
  const { signupPatch } = await import('./signup.mjs')
  ;({ source, html } = signupPatch(source, html, stage))
  html = html.replace(integrity, sum(source))
}
const resources = new Map([
  ['/en', [html, 'text/html']],
  ['/' + original, [source, 'text/javascript']],
  ['/launch.css', [read('launch.css'), 'text/css']],
  ['/mark.svg', [read('mark.svg'), 'image/svg+xml']],
])
const origin = 'https://isolated.invalid'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  for (const [w, h] of [
    [375, 812],
    [1280, 820],
    [320, 640],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      locale: 'en-US',
      serviceWorkers: 'block',
    })
    let saved = false,
      writes = 0,
      unexpected = 0,
      errors = 0
    await ctx.route('**/*', async (route) => {
      const r = route.request(),
        url = new URL(r.url()),
        path = url.pathname
      if (url.origin === origin) {
        if (r.method() === 'GET' && resources.has(path)) {
          const [body, mime] = resources.get(path)
          return route.fulfill({ contentType: mime + '; charset=utf-8', body })
        }
        if (r.method() === 'GET' && path === '/api/state')
          return route.fulfill({ json: { workspace: null, posts: [], connections: [] } })
        if (r.method() === 'POST' && path === '/api/signup') {
          const input = r.postDataJSON()
          writes++
          saved =
            input.consent === true &&
            input.name === 'Example Studio' &&
            input.destination === 'https://example.org/' &&
            input.preview?.linkedin === 'A small synthetic change.'
          return route.fulfill({ json: { workspaceId: 'example-only', token: 'DEMO PLACEHOLDER' } })
        }
      }
      unexpected++
      return route.abort()
    })
    const p = await ctx.newPage()
    p.on('pageerror', () => errors++)
    p.setDefaultTimeout(3000)
    await p.goto(origin + '/en')
    const id = (s) => p.locator('#' + s)
    await id('save').waitFor()
    await id('linkedin').fill('A small synthetic change.')
    await p.getByRole('button', { name: /trial.*Team preference/ }).click()
    await id('name').waitFor()
    await p.screenshot({ path: dest + stage + '-' + w + '-signup.png' })
    const available = await id('submit').evaluate((b) => {
      const r = b.getBoundingClientRect(),
        view = b.form.getBoundingClientRect()
      return {
        scroll: b.form.scrollHeight - b.form.clientHeight,
        actionVisible: r.bottom <= view.bottom,
        focus: document.activeElement.id,
      }
    })
    const capture = async () =>
      p.screenshot({
        path: dest + stage + '-' + w + '-storage.png',
        mask: [id('secret')],
        maskColor: '#e4e1f9',
      })
    if (stage >= 7) {
      assert.equal(available.focus, 'name')
      assert(available.actionVisible)
      assert.equal(available.scroll, 0)
      assert(
        await p.evaluate(
          () =>
            document.querySelector('#join').scrollWidth <= document.querySelector('#join').clientWidth,
        ),
      )
      assert.match(await id('trialTerms').innerText(), /5 AI requests per day and no paid API/)
      assert.match(await id('trialTerms').innerText(), /Team costs .199 USD per month/)
      assert.equal(await id('consent').isChecked(), false)
      await id('name').fill('    ')
      await id('submit').click()
      assert(await p.evaluate(() => document.activeElement.id === 'name'))
      assert.equal(await id('name').getAttribute('aria-invalid'), 'true')
      assert.equal(writes, 0)
    }
    await id('name').fill('Example Studio')
    if (stage >= 7) {
      await id('submit').click()
      assert.equal(await id('consent').getAttribute('aria-invalid'), 'true')
      await id('reviewImport').click()
      assert(await p.evaluate(() => document.activeElement.id === 'linkedin'))
      await p.getByRole('button', { name: /trial.*Team preference/ }).click()
      assert.equal(await id('name').inputValue(), 'Example Studio')
      assert.equal(await id('consent').isChecked(), false)
      p.once('dialog', (d) => d.dismiss())
      await id('forget').click()
      assert.equal(await id('name').inputValue(), 'Example Studio')
      assert.equal(await id('linkedin').inputValue(), 'A small synthetic change.')
      await id('consent').check()
      for (const invalid of [
        'http://example.org',
        'https://sharex.us/r/demo',
        'https://example.invalid',
      ]) {
        await id('destination').fill(invalid)
        await id('submit').click()
        assert(await p.evaluate(() => document.activeElement.id === 'destination'))
        assert.match(await id('error').innerText(), /leave the website blank/)
        assert.equal(writes, 0)
        assert.equal(await id('name').inputValue(), 'Example Studio')
        assert.equal(await id('linkedin').inputValue(), 'A small synthetic change.')
      }
    }
    await id('consent').check()
    await id('destination').fill('example.org/')
    await id('submit').click()
    await id('recovery').waitFor()
    assert.equal(writes, 1)
    assert(saved)
    await capture()
    if (stage >= 8) {
      await p.keyboard.press('Escape')
      assert(await id('recovery').isVisible())
      await p.getByRole('button', { name: 'Enter workspace' }).click()
      assert(await id('recovery').isVisible())
      assert.match(await id('keyNext').innerText(), /Two drafts saved privately/)
      await id('keyToggle').click()
      assert(await id('keySelect').isDisabled())
      await id('keyToggle').click()
      await id('keySelect').click()
      assert(await p.evaluate(() => !!getSelection() && !getSelection().isCollapsed))
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      assert(await p.evaluate(() => getSelection().isCollapsed))
      assert.equal(await id('secret').getAttribute('aria-hidden'), 'true')
      await id('keyToggle').click()
      const noLeak = await p.evaluate(() => !localStorage.length && !sessionStorage.length)
      assert(noLeak)
      await p.locator('#recovery input').check()
      await p.getByRole('button', { name: 'Enter workspace' }).click()
      await p.waitForURL('**/en#workspace')
      assert.equal(writes, 1)
      assert(await p.evaluate(() => document.getElementById('secret').textContent.length === 0))
    }
    assert.equal(unexpected, 0)
    assert.equal(errors, 0)
    const row = {
      stage,
      width: w,
      height: h,
      ...available,
      synthetic: true,
      unexpected,
      errors,
      validSignupWrites: writes,
      signupGuardsTested: stage >= 7,
      storageGuardsTested: stage >= 8,
    }
    results.push(row)
    console.log(row)
    await ctx.close()
  }
} finally {
  await browser.close()
}

writeFileSync(
  dest + stage + '-cases.json',
  JSON.stringify({ source: sum(source), html: sum(html), results }, null, 2) + '\n',
)
