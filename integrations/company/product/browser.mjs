// Offline client contract. The integration test owns the actual HTTP endpoint.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createPlan } from './plan.mjs'
const origin = 'https://sharex.invalid'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})
try {
  const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: true })
  page.setDefaultTimeout(4000)
  let calls = 0,
    blocked = 0,
    fail = false
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  await page.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url())
    if (u.origin !== origin) {
      blocked++
      return route.abort()
    }
    if (req.method() === 'POST' && u.pathname === '/product/plan') {
      calls++
      if (fail) return route.fulfill({ status: 503, json: {} })
      return route.fulfill({ json: createPlan(req.postDataJSON()) })
    }
    if (req.method() === 'GET' && ['/product/', '/product/app.js', '/product/style.css'].includes(u.pathname))
      return route.fulfill({
        path: fileURLToPath(new URL(u.pathname.slice('/product/'.length) || 'index.html', import.meta.url)),
      })
    return route.fulfill({ status: 404 })
  })
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 850 })
    await page.goto(origin + '/product/')
    assert.equal(await page.inputValue('#brief'), '')
    await page.click('#sample')
    assert.ok(await page.inputValue('#brief'))
    await page.click('#sample')
    assert.equal(await page.inputValue('#brief'), '')
    assert.equal(await page.inputValue('#goal'), '')
    assert.equal(await page.inputValue('#url'), '')
    await page.click('#sample')
    await page.check('input[value=linkedin]')
    for (const lang of ['en', 'zh']) {
      await page.click('#' + lang)
      await page.click('#generate')
      await page.waitForSelector('#ready')
      assert.equal(await page.locator('#content article').count(), 4)
      for (const [view, count] of [
        ['drafts', 2],
        ['calendar', 30],
        ['measure', 6],
      ]) {
        await page.click('button[data-view=' + view + ']')
        assert.equal(await page.locator('#content article').count(), count)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      const callCount = calls
      await page.click('#quote > summary')
      assert.equal(await page.inputValue('#volume'), '5')
      assert.ok(!(await page.isChecked('#apiNeed')))
      assert.match(await page.innerText('#quoteAnswer'), /trial|试用/)
      for (const [n, pattern] of [
        [20, /Solo · \$39/],
        [21, /Team · \$199/],
        [40, /Team · \$199/],
        [41, /40/],
        [80, /40/],
        [81, /40/],
        [-1, /whole number|非负整数/],
        [1.5, /whole number|非负整数/],
      ]) {
        await page.fill('#volume', String(n))
        assert.match(await page.innerText('#quoteAnswer'), pattern)
      }
      await page.fill('#volume', '0')
      await page.check('#apiNeed')
      assert.match(await page.innerText('#quoteAnswer'), /Solo · \$39/)
      assert.match(await page.innerText('#quoteAnswer'), /MCP.*API/)
      await page.fill('#volume', '25')
      assert.match(await page.innerText('#quoteAnswer'), /Team · \$199/)
      assert.doesNotMatch(await page.innerText('#quote'), /\$499/)
      assert.deepEqual(await page.locator('#tiers dt').allTextContents(), ['Solo', 'Team', 'Platform'])
      assert.equal(
        await page.getAttribute('#tiers a', 'href'),
        'https://sharex.us' + (lang === 'zh' ? '/?support=1&platform=1&lang=zh' : '/en?support=1&platform=1'),
      )
      assert.equal(
        await page.getAttribute('#quoteAnswer a', 'href'),
        'https://sharex.us' + (lang === 'zh' ? '/agents' : '/agent-api'),
      )
      assert.equal(await page.locator('#quote a,#quote button').count(), 2)
      assert.match(await page.innerText('#nextAdvice'), /demo bookings|演示预约/)
      for (const item of await page.locator('#quote details summary').all()) await item.click()
      assert.match(await page.innerText('#quote'), /Unsubscribe|退订/)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.equal(calls, callCount)
      await page.click('button[data-view=drafts]')
      const custom = lang === 'zh' ? '本地编辑的示例，不得发布。' : 'Edited locally, for review only.'
      await page.fill('#draft-website', '   ')
      await page.click('#download')
      assert.match(await page.innerText('#exportNote'), /Add text|先填写/)
      await page.fill('#draft-website', custom)
      await page.click('button[data-view=calendar]')
      await page.click('button[data-view=drafts]')
      assert.equal(await page.inputValue('#draft-website'), custom)
      page.once('dialog', (d) => d.dismiss())
      await page.click('#clear')
      assert.equal(await page.inputValue('#draft-website'), custom)
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
      assert.equal(download.suggestedFilename(), 'sharex-plan-' + lang + '.json')
      const plan = JSON.parse(readFileSync(await download.path(), 'utf8'))
      assert.equal(plan.drafts.find((d) => d.channel === 'website').body, custom)
      assert.ok(plan.drafts.every((d) => d.status === 'private_draft'))
      assert.ok(await page.locator('#sample').isHidden())
      assert.match(await page.innerText('#exportNote'), /No workspace save|未保存到工作区/)
      assert.equal(calls, callCount)
      await download.delete()
    }
    const initial = calls
    await page.fill('#goal', 'Use private@example.invalid')
    await page.click('#generate')
    await page.waitForSelector('#error')
    assert.equal(calls, initial)
    assert.ok(await page.locator('#ready').isHidden())
    assert.ok(await page.locator('#sample').isHidden())
    await page.click('#clear')
    assert.ok(await page.locator('#sample').isVisible())
    await page.click('#sample')
    fail = true
    await page.click('#generate')
    await page.waitForSelector('#error')
    assert.ok(await page.inputValue('#brief'))
    fail = false
    await page.click('#generate')
    await page.waitForSelector('#ready')
    await page.click('#clear')
    assert.equal(await page.inputValue('#brief'), '')
    assert.ok(await page.evaluate(() => localStorage.length === 0 && sessionStorage.length === 0))
    console.log('Static product fixture passed at', width, 'px')
  }
  assert.equal(calls, 8)
  assert.equal(blocked, 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
