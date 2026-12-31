// Isolated QA. No third-party network, AI, payment or publication.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync, readFileSync } from 'node:fs'
const root = 'http://127.0.0.1:8817'
mkdirSync('.local', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 970 }, locale: 'zh-CN' })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', (r) => (new URL(r.request().url()).origin === root ? r.continue() : r.abort()))
  p.setDefaultTimeout(7500)
  const button = (name) => p.getByRole('button', { name, exact: true })
  const tab = (name) => p.locator('.tmFilters button').filter({ hasText: name }).first().click()
  const shot = (name) => p.screenshot({ path: '.local/team-' + name + '.png' })
  await p.goto(root + '/?team=1')
  await p.locator('.tmDetail').waitFor()
  await shot('desktop')
  assert.equal(await p.locator('.tmRoles button').count(), 10)
  for (const role of await p.locator('.tmRoles button').all()) {
    await role.click()
    assert.equal(await p.locator('.tmRow').count(), 10)
    assert.equal(await p.locator('.tmHead b').innerText(), await role.innerText())
    assert.ok(await p.locator('.tmEvidence p').innerText())
  }
  await tab('全部')
  assert.equal(
    await p.locator('.tmFilters button').filter({ hasText: '全部' }).locator('span').innerText(),
    '100',
  )
  await button('再看 10 项').click()
  assert.equal(await p.locator('.tmRow').count(), 20)
  await tab('优先处理')
  await button('预览工作稿').click()
  await p.getByText('如何复盘', { exact: true }).waitFor()
  const title = await p.locator('.tmDetail h3').innerText()
  await button('加入本周').click()
  await p.locator('.tmDelta').waitFor()
  await p.reload()
  await tab('本周工作')
  await p.locator('.tmDelta').waitFor()
  assert.equal(await p.locator('.tmDetail h3').innerText(), title)
  await button('标记完成').click()
  await p.locator('.tmEmpty').waitFor()
  await tab('已处理')
  await button('重新打开').click()
  await button('加入本周').waitFor()
  await tab('优先处理')
  for (const width of [1024, 820, 390, 320]) {
    await p.setViewportSize({ width, height: 844 })
    await p.reload()
    await p.locator('.tmDetail').waitFor()
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'horizontal overflow at ' + width,
    )
    if (width === 390) await shot('mobile')
    await p.locator('.tmRoles button').last().click()
    await p.locator('.tmRow').last().click()
    const selected = await p.locator('.tmRow').last().locator('b').innerText()
    assert.equal(await p.locator('.tmDetail h3').innerText(), selected)
  }
  await p.setViewportSize({ width: 1360, height: 940 })
  await p.reload()
  await button('商业战略师').click()
  await p.locator('.tmRow').filter({ hasText: '明确首批买家' }).click()
  await button('起草帖子').click()
  assert.ok(await p.locator('dialog textarea').first().inputValue())
  await button('关闭').click()
  await button('用我的数据').click()
  await p.locator('dialog .wc-form').waitFor()
  await button('关闭').click()
  const login = await p.request.post(root + '/api/login', {
    data: { token: readFileSync('.local/local-owner.txt', 'utf8').trim() },
  })
  assert.equal(login.status(), 200)
  await p.reload()
  await p.locator('.tmDetail').waitFor()
  const task = await p.locator('.tmDetail h3').innerText()
  await button('加入本周').click()
  await p.locator('.tmDelta').waitFor()
  await p.reload()
  await tab('本周工作')
  await p.locator('.tmDelta').waitFor()
  assert.equal(await p.locator('.tmDetail h3').innerText(), task)
  await button('生成 AI 工作稿').click()
  await p.getByText(/规则模板 · 本次/).waitFor()
  await button('重新打开').click()
  await button('加入本周').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Team demo, all roles, progress, 320–1440px, editor, signup, real local workspace, D1 persistence and AI fallback passed',
  )
} finally {
  await browser.close()
}
