import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { results } from '../scripts/forecast.mjs'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1320, height: 960 }, locale: 'zh-CN' })
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  p.setDefaultTimeout(3500)
  await p.goto(pathToFileURL(resolve('docs/planner.html')).href)

  const annual = async () => (await p.locator('#annual').innerText()).replace(/[^0-9]/g, '') * 1
  for (const [i, x] of results.entries()) {
    await p.selectOption('#preset', String(i))
    assert.equal(await annual(), Math.round(x.summary.revenue))
  }
  await p.selectOption('#preset', '0')
  await p.locator('#price0').fill('60')
  assert.ok((await annual()) > 1100000)
  await p.locator('#restore').click()
  await p.locator('#delay').fill('1')
  assert.equal(await annual(), 818986)
  await p.locator('#restore').click()
  await p.uncheck('#include')
  assert.equal(await annual(), 742314)
  await p.locator('#restore').click()
  await p.locator('#winFactor').fill('0.5')
  assert.equal(await annual(), 522010)
  await p.locator('#restore').click()
  const download = p.waitForEvent('download')
  await p.locator('#download').click()
  const csv = await download
  assert.equal(csv.suggestedFilename(), 'sharex-2027.csv')
  for (const width of [1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 820 })
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log(
    '6 model presets and interactive pricing, sales delay, API mix, close rate, CSV, responsive layouts passed',
  )
} finally {
  await browser.close()
}
