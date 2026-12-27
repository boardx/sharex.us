import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const folder = 'output/ops-pilot/layout/'
const html = readFileSync(folder + 'preview.html', 'utf8')
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  const p = await browser.newPage({ serviceWorkers: 'block' })
  p.setDefaultTimeout(4000)
  const issues = []
  p.on('pageerror', () => issues.push('script'))
  await p.route('**/*', (route) => {
    if (route.request().url() === 'https://fixture.invalid/')
      return route.fulfill({ contentType: 'text/html', body: html })
    issues.push('egress')
    return route.abort()
  })
  await p.goto('https://fixture.invalid/')
  for (const width of [1440, 375]) {
    await p.setViewportSize({ width, height: 900 })
    for (const language of ['en', 'zh']) {
      if ((await p.locator('html').getAttribute('lang')) !== language) await p.click('#lang')
      assert.equal(await p.locator('html').getAttribute('lang'), language)
      for (let i = 0; i < 9; i++) {
        await p.locator('nav a').nth(i).click()
        await p.locator('article').nth(i).waitFor()
        assert.equal(await p.locator('article:visible').count(), 1)
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        if (!i && language === 'zh') await p.screenshot({ path: folder + width + '.png', fullPage: true })
      }
    }
  }
  assert.deepEqual(issues, [])
  console.log('PASS 36/36 · synthetic · local rendering only')
} finally {
  await browser.close()
}
