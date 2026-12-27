import { chromium } from 'playwright'
import { SignJWT, generateKeyPair } from 'jose'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { handle } from './worker.mjs'
import { modules } from '../foundation/sdk.mjs'
const path = 'output/admin-202/'
const env = {
  ADMIN_EMAIL: 'owner@example.invalid',
  SHAREX_AUD: 'f'.repeat(64),
  HISTORY: readFileSync(path + 'history.json', 'utf8'),
}
const sample = JSON.parse(env.HISTORY)
env.DB = {
  prepare: (q) => q,
  batch: () =>
    [[sample.counts], [sample.ops], [...sample.days].reverse(), [sample.plans]].map((results) => ({
      success: true,
      results,
    })),
}
const { privateKey, publicKey } = await generateKeyPair('RS256')
const token = await new SignJWT({
  iss: 'https://boardx.cloudflareaccess.com',
  aud: [env.SHAREX_AUD],
  email: env.ADMIN_EMAIL,
  type: 'app',
  sub: 'fixture',
})
  .setProtectedHeader({ alg: 'RS256' })
  .setIssuedAt()
  .setExpirationTime('10m')
  .sign(privateKey)
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(15000)
  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url !== 'https://sharex.us/admin') return route.abort()
    const r = await handle(
      new Request(url, { headers: { 'Cf-Access-Jwt-Assertion': token } }),
      env,
      publicKey,
    )
    return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() })
  })
  await page.clock.install()
  await page.goto('https://sharex.us/admin')
  const seen = new Set()
  for (const width of [1440, 1090, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 950 })
    for (const lang of ['en', 'zh']) {
      if ((await page.locator('html').getAttribute('lang')) !== lang) await page.click('#lang')
      for (const k of modules) {
        await page.locator('nav a[href="#' + k + '"]').click()
        await page.locator('article#' + k).waitFor()
        assert.equal(await page.locator('article:visible').count(), 1)
        const ids = await page
          .locator('article:visible section')
          .evaluateAll((ss) => ss.map((s) => s.dataset.round))
        ids.forEach((i) => seen.add(i))
        const spill = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              'article:not([hidden]),article:not([hidden]) section,article:not([hidden]) .metrics>div,body',
            ),
          ]
            .filter((x) => x.scrollWidth > x.clientWidth + 1)
            .map((x) => [x.className, x.dataset.round, x.clientWidth, x.scrollWidth]),
        )
        if (spill.length) errors.push([width, lang, k, spill])
        if ((width === 1440 || width === 375) && ['overview', 'finance', 'resources'].includes(k))
          await page.screenshot({ path: path + k + '-' + width + '-' + lang + '.png', fullPage: true })
        if (k === 'finance') {
          await page.fill('.planner input >> nth=0', '100')
          assert.equal(await page.innerText('#run'), 'USD 46,800.00')
          await page.fill('.planner input >> nth=0', '-1')
          assert.equal(await page.innerText('#run'), '—')
          await page.fill('.planner input >> nth=0', '0')
        }
        if (k === 'audit') {
          await page.locator('article:visible summary').first().click()
          await page.locator('article:visible summary').first().click()
        }
      }
      console.log('PASS', width, lang, '9 sections')
    }
  }
  await page.clock.fastForward(610000)
  assert.match(await page.innerText('body'), /^Session expired/)
  assert.equal(await page.locator('article').count(), 0)
  assert.equal(seen.size, 20)
  assert.deepEqual(errors, [])
  console.log('20 views, 90 navigation and layout checks, no external requests fulfilled')
} finally {
  await browser.close()
}
