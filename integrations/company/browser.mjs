import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from './server.mjs'
import { join } from 'node:path'
import { root, replaySource } from './archive.mjs'
const dir = join(root, 'output/company-v1')
mkdirSync(dir, { recursive: true })
const app = await serve({ port: 0, schedule: false, source: replaySource })
let browser
try {
  const origin = app.origin
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: true })
  page.setDefaultTimeout(5000)
  const errors = [],
    out = []
  let plans = 0
  page.on('pageerror', (e) => errors.push(e.name))
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== origin) {
      out.push('attempt')
      return route.abort()
    }
    if (u.pathname === '/product/plan') plans++
    return route.continue()
  })
  const layout = async (name) => {
    const gap = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(gap <= 1, name + ' overflow ' + gap)
  }
  const shot = async (name) =>
    page.screenshot({ path: join(dir, name + '.png'), animations: 'disabled', fullPage: true })
  const click = (selector) => page.locator(selector).first().click()
  const nav = ['overview', 'strategy', 'growth', 'revenue', 'success', 'operations', 'decisions', 'scorecard']
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 905 })
    await page.goto(origin)
    await page.locator('#product').waitFor()
    await shot('overview-' + width)
    for (const lang of ['zh', 'en']) {
      if (lang === 'en') await click('#lang')
      for (const key of nav) {
        const a = '[data-view="' + key + '"]'
        await click(a)
        await page
          .locator(a + '[aria-current=page]')
          .first()
          .waitFor()
        await layout(lang + ' ' + key)
        const txt = await page.locator('#content').innerText()
        assert.ok(txt.length > 55 && !/undefined|\bNaN\b|\[object Object\]/.test(txt), key + ' content')
        if (key === 'strategy') {
          assert.match(txt, /Cloudflare Workers AI/)
          assert.match(txt, /Playground/)
          if (lang === 'zh' && width === 1440) await shot('strategy-1440')
        }
        if (key === 'operations') {
          await page.selectOption('#statusFilter', 'completed')
          assert.ok((await page.locator('#taskRows').innerText()).includes('CEO'))
        }
      }
    }
    console.log('Console', width, '16 view/language combinations')
    const post = async (id) => {
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url() === origin + '/api/' + id),
        click(id === 'resume' ? '#pause' : '#' + id),
      ])
      assert.ok(resp.ok())
      return resp.json()
    }
    const paused = await post('pause')
    assert.ok(paused.operations.paused)
    await page.waitForFunction(() => document.getElementById('tick').disabled)
    assert.ok(paused.operations.canRollback)
    const recover = async (id) => {
      const [r] = await Promise.all([
        page.waitForResponse((r) => r.url() === origin + '/api/' + id),
        click('#recover'),
      ])
      assert.ok(r.ok())
      return r.json()
    }
    assert.equal((await recover('rollback')).operations.previewPrior, true)
    await page.waitForFunction(() => document.getElementById('pause').disabled)
    assert.equal((await recover('restore')).operations.previewPrior, false)
    await page.waitForFunction(() => !document.getElementById('pause').disabled)
    assert.equal((await post('resume')).operations.paused, false)
    assert.equal((await post('tick')).cycle, paused.cycle)
    await click('[data-view=overview]')
    for (const p of ['work', 'landing', 'backlog']) {
      await click('#' + p)
      await page.waitForURL(origin + '/' + p)
      await layout(p)
      if (p === 'work') assert.match(await page.locator('main').innerText(), /编辑后导出文件/)
      if (p === 'work') assert.equal(await page.locator('section.grid').last().locator('article').count(), 10)
      if (p === 'backlog') assert.equal(await page.locator('article').count(), 10)
      if (p === 'landing') assert.ok((await page.content()).includes('ShareX'))
      await page.goto(origin)
    }
    await click('#product')
    await page.waitForURL(origin + '/product/')
    await click('#sample')
    await page.check('input[value=linkedin]')
    await page.check('input[value=wechat]')
    await page.check('input[value=xiaohongshu]')
    for (const lang of ['en', 'zh']) {
      await click('#' + lang)
      await click('#generate')
      await page.locator('#ready').waitFor()
      if (width === 1440) await shot('product-' + lang)
      for (const [k, n] of [
        ['drafts', 4],
        ['calendar', 30],
        ['measure', 6],
      ]) {
        await click('button[data-view=' + k + ']')
        assert.equal(await page.locator('#content article').count(), n)
        await layout('plan ' + k)
        if (k === 'drafts') await page.fill('#draft-website', 'Synthetic edit · ' + lang)
      }
      const [download] = await Promise.all([page.waitForEvent('download'), click('#download')])
      const plan = JSON.parse(readFileSync(await download.path(), 'utf8'))
      assert.equal(plan.lang, lang)
      assert.equal(plan.drafts.find((d) => d.channel === 'website').body, 'Synthetic edit · ' + lang)
      assert.ok(await page.locator('#sample').isHidden())
      assert.equal(plan.schedule.length, 30)
      assert.ok(plan.drafts.every((x) => x.status === 'private_draft'))
      await download.delete()
    }
    await click('#clear')
    assert.equal(await page.inputValue('#brief'), '')
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0)
    console.log('Planner', width, 'English + Chinese, 4 private formats, 30 days, download, reset')
  }
  assert.equal(plans, 4)
  assert.deepEqual(out, [])
  assert.deepEqual(errors, [])
  console.log('No browser errors or external requests')
} finally {
  await browser?.close()
  await app.close()
}
