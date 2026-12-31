// Independent, synthetic buyer journeys. No outgoing requests, live orders or conversion inferences.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { publicFiles } from '../assets.mjs'

const dir = new URL('../../../output/experience/', import.meta.url)
const guide = readFileSync(new URL('./purchase-study.md', import.meta.url), 'utf8')
const built = publicFiles()
const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const fixture = 'https://buyer.invalid/plan/'
const homepage = 'https://example.com'
const formats = ['website', 'linkedin', 'wechat', 'xiaohongshu']
const types = {
  'index.html': 'text/html',
  'app.js': 'text/javascript',
  'style.css': 'text/css',
  'copy.mjs': 'text/javascript',
  'plan.mjs': 'text/javascript',
}
assert.deepEqual(Object.keys(built).sort(), Object.keys(types).sort())
assert(built['app.js'].includes('workFile'), 'The workbook import UI is not present in this build.')
const allowed = new Map(Object.keys(types).map((key) => [fixture + (key === 'index.html' ? '' : key), key]))
const cards = guide.split(/^### R/gm).slice(1)
const kinds = ['trial', 'booking', 'interest', 'booking', 'booking', 'interest', 'trial', 'purchase', 'trial', 'interest']
const targets = [20, 8, 6, 12, 18, 5, 40, 4, 15, 3]
const boundaries = {
  0: { zh: '只支持文本输入', en: 'accepts text only' },
  3: { zh: '不会执行迁移', en: 'does not move data' },
  4: { zh: '须提前预约', en: 'reservations are required' },
}
assert.equal(cards.length, 10)
const cases = cards.flatMap((card, i) => {
  const id = card.match(/^(\d{3}–\d{3})/u)[1]
  assert.equal(Number(id.slice(0, 3)), i * 10 + 1)
  assert.equal(Number(id.slice(-3)), i * 10 + 10)
  const goals = card.match(/目标\*\*　(.+) \/ (.+)/u)
  return ['zh', 'en'].map((lang) => ({
    id: 'R' + id, lang,
    brief: card.match(lang === 'zh' ? /中文简报\*\*　(.+)/u : /English brief\*\*　(.+)/u)[1],
    goal: goals[lang === 'zh' ? 1 : 2],
    kind: kinds[i], target: targets[i], boundary: boundaries[i]?.[lang],
    width: lang === 'zh' ? 390 : 1366,
  }))
})

const receipt = {
  mode: 'isolated-simulation',
  includedIn100: false,
  startedAt: new Date().toISOString(),
  studyHash: sha256(guide),
  assetHashes: Object.fromEntries(Object.entries(built).map(([name, content]) => [name, sha256(content)])),
  realBuyerIntent: null, actualPurchases: null, retentionD7: null, retentionD30: null,
  covered: ['brief', 'target', 'goalType', 'four distinct drafts', 'export', 'fresh-context restore', 'second export'],
  total: cases.length, passed: 0, blockedRequests: 0, completed: [],
}
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
})

// Use a fresh context for each half, so an in-memory draft cannot fake an import.
async function visit(scenario, interact) {
  const context = await browser.newContext({
    viewport: { width: scenario.width, height: 920 }, locale: 'en-US',
    serviceWorkers: 'block', acceptDownloads: true, reducedMotion: 'reduce',
  })
  const seen = []
  const errors = []
  const blockedBefore = receipt.blockedRequests
  try {
    await context.route('**/*', (route) => {
      const request = route.request()
      const name = allowed.get(request.url())
      if (name && request.method() === 'GET') {
        seen.push(name)
        return route.fulfill({ contentType: types[name] + '; charset=utf-8', body: built[name] })
      }
      receipt.blockedRequests++
      return route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    page.on('pageerror', (err) => errors.push(err.name))
    page.on('dialog', async (dialog) => {
      errors.push('unexpected dialog')
      await dialog.dismiss()
    })
    await page.goto(fixture)
    await page.waitForSelector('#generate:enabled')
    await context.setOffline(true)
    assert(await page.locator('#ready').isHidden())
    const result = await interact(page)
    assert.deepEqual(seen.sort(), Object.keys(types).sort(), 'Expected exactly five fixture assets')
    assert.equal(receipt.blockedRequests, blockedBefore, 'Unexpected request blocked')
    assert.equal(context.pages().length, 1, 'Unexpected second tab')
    assert.deepEqual(errors, [])
    assert(await page.evaluate(() => !localStorage.length && !sessionStorage.length), 'Unexpected stored state')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow')
    return result
  } finally {
    await context.close()
  }
}

async function exportFile(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()])
  try {
    assert(download.suggestedFilename().endsWith('.json'))
    return readFileSync(await download.path())
  } finally {
    await download.delete()
  }
}

const normalized = (s) => s.toLowerCase().replace(/https?:\S+/gu, '').replace(/[\p{P}\p{S}\s]/gu, '')
function verify(document, scenario) {
  assert.equal(document.site, homepage)
  assert.equal(document.lang, scenario.lang)
  assert.equal(document.status, 'draft')
  assert.equal(document.workbook.input.brief, scenario.brief)
  assert.equal(document.goal, scenario.goal)
  assert.equal(document.goalType, scenario.kind)
  assert.equal(document.measurement.target, scenario.target)
  assert.equal(document.measurement.value, null)
  assert.equal(document.schedule.length, 30)
  assert.deepEqual(document.drafts.map((d) => d.channel), formats)
  for (const draft of document.drafts) {
    assert.equal(draft.status, 'private_draft')
    assert(normalized(draft.title) && normalized(draft.body))
    if (scenario.boundary) assert(draft.body.includes(scenario.boundary), 'Required limitation omitted')
  }
  for (const key of ['body', 'title']) {
    assert.equal(new Set(document.drafts.map((d) => normalized(d[key]))).size, 4, 'Duplicate channel ' + key)
  }
}

async function exercise(scenario) {
  const row = { card: scenario.id, lang: scenario.lang, width: scenario.width, pass: false }
  let stage = 'input'
  try {
    const bytes = await visit(scenario, async (page) => {
      await page.locator('#' + scenario.lang).click()
      await page.locator('#url').fill(homepage)
      await page.locator('#brief').fill(scenario.brief)
      await page.locator('#goal').fill(scenario.goal)
      for (const channel of formats) await page.locator('.choices input[value=' + channel + ']').check()
      stage = 'generate'
      await page.locator('#generate').click()
      await page.waitForSelector('#ready')
      stage = 'export'
      const file = await exportFile(page)
      stage = 'reset'
      await page.locator('#clear').click()
      assert(await page.locator('#ready').isHidden())
      for (const field of ['url', 'brief', 'goal']) assert.equal(await page.locator('#' + field).inputValue(), '')
      return file
    })
    stage = 'inspect'
    const first = JSON.parse(bytes.toString('utf8'))
    verify(first, scenario)
    Object.assign(row, {
      target: first.measurement.target, kind: first.goalType, channels: first.drafts.length,
      distinctBodies: 4, distinctTitles: 4, requiredLimitsRetained: scenario.boundary ? 4 : null,
    })
    stage = 'restore'
    const reopened = await visit(scenario, async (page) => {
      await page.locator('#workFile').setInputFiles({ name: 'synthetic.json', mimeType: 'application/json', buffer: bytes })
      await page.waitForSelector('#ready')
      await page.locator('[data-view=drafts]').click()
      for (const draft of first.drafts) {
        assert.equal(await page.locator('#draft-' + draft.channel).inputValue(), draft.body)
      }
      stage = 're-export'
      return exportFile(page)
    })
    stage = 'compare'
    const second = JSON.parse(reopened.toString('utf8'))
    verify(second, scenario)
    assert.deepEqual(second.drafts, first.drafts)
    assert.deepEqual(second.workbook.input, first.workbook.input)
    Object.assign(row, { restored: true, pass: true })
    receipt.passed++
  } catch (error) {
    row.failedAt = stage
    row.reason = String(error.message).split('\n')[0].slice(0, 160)
    console.error(row.card, row.lang, stage, row.reason)
  }
  receipt.completed.push(row)
}
try {
  for (const scenario of cases) await exercise(scenario)
} finally {
  await browser.close()
  receipt.finishedAt = new Date().toISOString()
  mkdirSync(dir, { recursive: true })
  writeFileSync(new URL('buyers.json', dir), JSON.stringify(receipt, null, 2) + '\n')
}
console.log('Synthetic browser journeys', receipt.passed, '/', receipt.total, 'Blocked requests', receipt.blockedRequests)
assert.equal(receipt.passed, receipt.total)
assert.equal(receipt.blockedRequests, 0)
