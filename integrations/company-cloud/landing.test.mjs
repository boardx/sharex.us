import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { landingCopy, pickCopy } from './public/copy.mjs'
import { createPlan } from './public/plan.mjs'
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
import {publicFiles} from './assets.mjs'
const built=publicFiles()
const html = built['index.html']
const path = '/r/6f98c362-2bfc-4da8-848e-b1e5ca1aa103'

test('same single CTA as original and available local archived EN and ZH pages', () => {
  const roots = ['../../public/']
  const archive = '../../.local/ops/rc02-live-audit/baseline/'
  if (existsSync(new URL(archive, import.meta.url))) roots.push(archive)
  for (const root of roots)
    for (const file of ['en.html', 'launch.html']) {
      const original = read(root + file)
      assert.equal(/<a\b[^>]*id="save"[^>]*href="([^"]+)"/i.exec(original)?.[1], path)
    }
  assert.equal((html.match(/<a\b/gi) || []).length, 1)
  const register = html.match(/<a id="register"[^>]*>/)[0]
  assert.equal(register.match(/href="([^"]+)"/)[1], path)
  assert.match(register, /rel="nofollow noopener noreferrer"/)
  assert.match(register, /target="_blank"/)
})

test('no active network APIs, remote script, submission, tracking state or API key', () => {
  const scripts = ['app.js', 'plan.mjs', 'copy.mjs'].map((name) => built[name]).join('\n')
  assert.doesNotMatch(
    scripts,
    /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie)\b\s*(?:\(|\.|=|\[)/,
  )
  assert.doesNotMatch(html, /<(?:form|iframe|img|video|audio)\b|type="submit"|\bsrc="(?:https?:|\/\/)/)
  assert.match(html, /connect-src 'none'/)
  assert.match(html, /form-action 'none'/)
  assert.equal(read('./public/plan.mjs'), read('../company/product/plan.mjs'))
})

test('only three fixed bilingual variants, unknown selector falls back to English A', () => {
  assert.deepEqual(Object.keys(landingCopy), ['A', 'B', 'C'])
  for (const lang of ['en', 'zh']) {
    assert.equal(new Set(Object.keys(landingCopy).map((v) => pickCopy(v, lang).title)).size, 3)
  }
  for (const invalid of [null, 'constructor', '__proto__', '<draft>', 'A?lang=zh'])
    assert.equal(pickCopy(invalid, 'ignored'), landingCopy.A.en)
  assert.equal(pickCopy('B', 'zh-CN'), landingCopy.B.zh)
})

test('runs the existing planner with only caller-supplied text and four draft formats', () => {
  const input = {
    url: 'https://example.org',
    brief: 'A small studio creating product launch films.',
    goal: 'Book 7 demos',
    lang: 'en',
    channels: ['website', 'linkedin', 'wechat', 'xiaohongshu'],
  }
  const plan = createPlan(input)
  assert.equal(plan.measurement.target, 7)
  assert.equal(plan.measurement.value, null)
  assert.equal(plan.drafts.length, 4)
  assert.ok(plan.drafts.every((p) => p.status === 'private_draft'))
  assert.equal(plan.schedule.length, 30)
  assert.throws(() => createPlan({ ...input, url: 'https://example.org/path?token=example' }))
  assert.throws(() => createPlan({ ...input, brief: 'Reach user@example.org' }))
})

test(
  'local browser fixture for planner and export, no real navigation or submission',
  { skip: process.env.SHAREX_LANDING_BROWSER !== '1' },
  async (t) => {
    const { chromium } = await import('playwright')
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
    })
    t.after(() => browser.close())
    const origin = 'https://planner.invalid'
    const files = {
      '/plan/app.js': 'text/javascript',
      '/plan/copy.mjs': 'text/javascript',
      '/plan/plan.mjs': 'text/javascript',
      '/plan/style.css': 'text/css',
    }
    for (const [width, arm, startLang, root] of [
      [375, 'A', 'en', '/plan'],
      [768, 'B', 'zh-CN', '/plan/'],
      [1366, 'C', 'en', '/plan'],
    ]) {
      const ctx = await browser.newContext({
        locale: 'zh-CN',
        serviceWorkers: 'block',
        acceptDownloads: true,
        viewport: { width, height: 840 },
      })
      const blocked = [],
        scripts = [],
        errors = []
      await ctx.route('**/*', (route) => {
        const req = route.request(),
          url = new URL(req.url())
        if (req.method() === 'GET' && url.origin === origin && url.search === '') {
          if (url.pathname === root)
            return route.fulfill({
              contentType: 'text/html; charset=utf-8',
              body: html.replace(
                'lang="en" data-copy="A"',
                'lang="' + startLang + '" data-copy="' + arm + '"',
              ),
            })
          if (Object.hasOwn(files, url.pathname)) {
            scripts.push(url.pathname)
            return route.fulfill({
              contentType: files[url.pathname] + '; charset=utf-8',
              body: built[url.pathname.slice('/plan/'.length)],
            })
          }
        }
        blocked.push(req.method())
        return route.abort()
      })
      const page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(e.name))
      page.setDefaultTimeout(5000)
      await page.goto(origin + root)
      assert.equal(await page.innerText('h1'), pickCopy(arm, startLang).title)
      assert.equal(await page.getAttribute('#register', 'href'), path)
      assert.equal(await page.locator('#register').isVisible(), true)
      assert.deepEqual(scripts.sort(), Object.keys(files).sort())
      await ctx.setOffline(true)
      for (const lang of ['en', 'zh']) {
        await page.click('#' + lang)
        await page.click('#sample')
        await page.check('input[value=wechat]')
        await page.check('input[value=linkedin]')
        await page.click('#generate')
        await page.waitForSelector('#ready')
        assert.equal(await page.innerText('h1'), pickCopy(arm, lang).title)
        await page.click('#quote > summary')
        await page.fill('#volume', '25')
        assert.match(await page.innerText('#quoteAnswer'), /Team · \$199/)
        await page.check('#apiNeed')
        assert.match(await page.innerText('#quoteAnswer'), /Team · \$199/)
        assert.equal(await page.getAttribute('#quoteAnswer a', 'href'), lang === 'zh' ? '/agents' : '/agent-api')
        await page.fill('#volume', '0')
        assert.match(await page.innerText('#quoteAnswer'), /Solo · \$39/)
        assert.match(await page.innerText('#quoteAnswer'), /trial|试用/)
        assert.match(await page.innerText('#quote'), /MCP.*API/)
        assert.doesNotMatch(await page.innerText('#quote'), /\$499|仅 Agent/)
        assert.deepEqual(await page.locator('#tiers dt').allTextContents(), ['Solo', 'Team', 'Platform'])
        assert.equal(
          await page.getAttribute('#tiers a', 'href'),
          lang === 'zh' ? '/?support=1&platform=1&lang=zh' : '/en?support=1&platform=1',
        )
        assert.equal(await page.getAttribute('#tiers a', 'rel'), 'noopener noreferrer')
        assert.equal(await page.getAttribute('#tiers a', 'target'), '_blank')
        await page.fill('#volume', '41')
        assert.match(await page.innerText('#quoteAnswer'), /40/)
        assert.equal(await page.locator('#tiers .matched').count(), 0)
        await page.uncheck('#apiNeed')
        assert.equal(await page.locator('#quoteAnswer a').count(), 0)
        await page.click('[data-view=calendar]')
        assert.equal(await page.locator('#content article').count(), 30)
        await page.click('[data-view=drafts]')
        assert.equal(await page.locator('#content textarea').count(), 3)
        await page.fill('#draft-website', 'Edited public sample')
        await page.click('[data-select-draft=website]')
        assert(await page.locator('#draft-website').evaluate(e=>e.selectionStart===0&&e.selectionEnd===e.value.length))
        assert.match(await page.innerText('#content'), /No social account is needed|不需要绑定社交账号/)
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
        const result = JSON.parse(readFileSync(await download.path(), 'utf8'))
        await download.delete()
        assert.equal(result.lang, lang)
        assert.equal(result.drafts.find((p) => p.channel === 'website').body, 'Edited public sample')
        assert.equal(result.schedule.length, 30)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.ok(await page.evaluate(() => !localStorage.length && !sessionStorage.length))
        await page.click('#clear')
        assert.equal(await page.inputValue('#brief'), '')
        await page.click('#sample')
        await page.fill('#goal', 'user@example.invalid')
        await page.click('#generate')
        await page.waitForSelector('#error')
        assert.ok(await page.locator('#ready').isHidden())
        await page.click('#clear')
      }
      assert.equal(scripts.length, 4)
      assert.deepEqual(blocked, [])
      assert.deepEqual(errors, [])
      await ctx.close()
      t.diagnostic(
        width + 'px ' + arm + ' · both languages, quote, export, clear and validation verified offline',
      )
    }
  },
)
