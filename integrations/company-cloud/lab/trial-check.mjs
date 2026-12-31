// Standalone regression from the second simulated buyer review. Synthetic time only.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { publicFiles } from '../assets.mjs'
mkdirSync('output/experience/local', { recursive: true })
const files = publicFiles(),
  origin = 'https://test.invalid/plan/',
  checks = []
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  for (const [lang, width] of [
    ['zh', 320],
    ['en', 1366],
  ]) {
    const c = await b.newContext({ viewport: { width, height: 880 }, serviceWorkers: 'block' })
    const errors = []
    await c.route('**/*', (r) => {
      const req = r.request()
      const k = req.url().slice(origin.length) || 'index.html'
      if (req.method() !== 'GET' || !req.url().startsWith(origin) || !Object.hasOwn(files, k)) {
        errors.push('network')
        return r.abort()
      }
      return r.fulfill({
        contentType:
          (k.endsWith('html') ? 'text/html' : k.endsWith('css') ? 'text/css' : 'text/javascript') +
          ';charset=utf-8',
        body: files[k],
      })
    })
    const p = await c.newPage()
    p.on('pageerror', (e) => errors.push(e.name))
    p.setDefaultTimeout(4000)
    await p.clock.setFixedTime(new Date('2026-12-29T06:00:00Z'))
    await p.goto(origin)
    await c.setOffline(true)
    await p.click('#' + lang)
    await p.click('#explore')
    await p.click('#practice > summary')
    assert(await p.isDisabled('#useTiming'))
    await p.click('.pairGrid button')
    assert(await p.locator('.pairGrid button').nth(1).isDisabled())
    await p.clock.setFixedTime(new Date('2026-12-29T06:12:00Z'))
    await p.click('.pairGrid button')
    assert.equal(await p.inputValue('[data-pair=usual-0]'), '720')
    for (const [i, u, v] of [
      [0, 720, 480],
      [1, 600, 480],
      [2, 840, 0],
    ]) {
      if (i) await p.fill('[data-pair=usual-' + i + ']', String(u))
      await p.fill('[data-pair=trial-' + i + ']', String(v))
    }
    assert(await p.isDisabled('#sameQuality'))
    await p.fill('[data-pair=trial-2]', '300')
    assert(await p.isDisabled('#useTiming'))
    await p.check('#sameQuality')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p
      .locator('#practice')
      .screenshot({ path: 'output/experience/local/practice-' + lang + '.png' })
    await p.click('#useTiming')
    assert.equal(await p.inputValue('[data-sx-field=before]'), '12')
    assert.equal(await p.inputValue('[data-sx-field=after]'), '7')
    await p.fill('[data-pair=trial-2]', '360')
    assert(await p.isDisabled('#useTiming'))
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#download')])
    const buffer = readFileSync(await file.path())
    await file.delete()
    assert.deepEqual(JSON.parse(buffer).practice[2], { usual: 840, trial: 360 })
    await p.click('#clear')
    assert(await p.isHidden('#practice'))
    await p.setInputFiles('#workFile', { name: 'local.json', mimeType: 'application/json', buffer })
    await p.waitForSelector('#ready')
    await p.click('#practice > summary')
    assert.equal(await p.inputValue('[data-pair=trial-2]'), '360')
    assert(await p.isDisabled('#useTiming'))
    assert.deepEqual(errors, [])
    checks.push({
      lang,
      width,
      paired: 3,
      fakeClock: true,
      needsQualityConfirmation: true,
      previousInputsRestored: true,
      noOutgoingRequests: true,
    })
    await c.close()
  }
} finally {
  await b.close()
}
writeFileSync(
  'output/experience/trial-check.json',
  JSON.stringify({ simulated: true, at: new Date().toISOString(), checks }, null, 2),
)
console.log(checks)
