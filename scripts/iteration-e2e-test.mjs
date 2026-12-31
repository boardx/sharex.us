// End-to-end browser verification of the 100-round multi-dimensional GTM capabilities.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = 'http://127.0.0.1:8817'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 920 }, locale: 'zh-CN' })
  p.setDefaultTimeout(9000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true })

  // 1. Demo ICP Persona switcher updates workspace and calendar posts.
  await p.goto(url)
  await p.locator('.personaBar').waitFor()
  await btn('B2B 咨询与服务团队').click()
  await p.locator('.workspace').getByText('NorthStar B2B 增长咨询').waitFor()
  await btn('AI Agent 与系统集成商').click()
  await p.locator('.workspace').getByText('RelayAgent 自动化平台').waitFor()

  // 2. GTM Assistant Playbook launch + A/B angle toggle + Drafts filtering.
  await btn('GTM 助手').click()
  await p.locator('.agentPlaybooks .playbookCard').first().click()
  await p.locator('dialog').waitFor()
  await btn('B 版 · 具体场景对比').click()
  await btn('AI 生成文案').click()
  await btn('保存草稿').click()
  await p.locator('input[aria-label="搜索草稿或活动"]').fill('诊断预约')
  assert.ok((await p.locator('.rowItem').count()) >= 1)

  // 3. Analytics attribution CSV export + Winner iteration ("复用改写").
  await btn('效果追踪').click()
  const csvDownload = p.waitForEvent('download')
  await btn('导出成效 CSV').click()
  assert.equal((await csvDownload).suggestedFilename(), 'sharex-attribution.csv')
  await btn('复用改写').click()
  await p.locator('dialog').waitFor()
  await btn('关闭').click()

  // 4. Agent API Landing Page Attribution Wizard.
  await btn('Agent API').click()
  await btn('落地页归因向导').click()
  await p.locator('.sxSnippet').first().waitFor()

  // 5. Monthly subscriptions and a separate Platform inquiry.
  await btn('方案与价格').click()
  await p.getByText('$199', { exact: true }).waitFor()
  await p.getByText('$39', { exact: true }).waitFor()
  assert.equal(await p.locator('.plans .btn.primary').count(), 2)
  await btn('联系询价').click()
  await p.getByRole('dialog', { name: 'Platform 企业询价' }).waitFor()
  await btn('关闭').click()
  await p.locator('.roiInput input').fill('2500')
  await p.getByText('按客单价 $2,500 估算', { exact: false }).first().waitFor()

  // 6. Keyboard shortcuts: ignored inside inputs, active after blur ('?' opens Help modal).
  await p.keyboard.press('?')
  assert.equal(await p.locator('dialog[open]').count(), 0)
  await p.locator('.roiInput input').blur()
  await p.keyboard.press('?')
  await p.locator('dialog').getByText('记录转化与快捷键', { exact: false }).waitFor()
  await btn('关闭').click()

  // 7. One-click ICP signup preset + Key backup file download + GTM Profile editor.
  await p.goto(url + '/?start=1')
  await p.locator('.wc-presets').waitFor()
  await p.locator('.wc-chip').filter({ hasText: '双语出海品牌团队' }).click()
  await p.locator('[name=consent]').check()
  await btn('开始免费试用').click()
  const keyDownload = p.waitForEvent('download')
  await btn('下载备份卡').click()
  assert.match((await keyDownload).suggestedFilename(), /^sharex-key-.*\.txt$/)
  await btn('我已保存，进入工作区').click()
  await p.locator('.wc-starter').waitFor()

  // Edit GTM profile post-signup via Starter link and verify persistence.
  await p.locator('.wc-starter').getByText('编辑定位', { exact: false }).click()
  await p.locator('dialog [name=goal]').fill('领取双语首发名额')
  await btn('保存获客档案').click()
  await p.locator('dialog').waitFor({ state: 'detached' })
  const state = await (await p.request.get(url + '/api/state')).json()
  assert.equal(state.profile.goal, '领取双语首发名额')

  // Verify Workspace Backup JSON export in Workspace Settings.
  await p.locator('.profile').click()
  const backupDownload = p.waitForEvent('download')
  await btn('导出工作区数据备份').click()
  assert.equal((await backupDownload).suggestedFilename(), 'sharex-workspace-backup.json')
  await btn('关闭').click()

  // Verify 320px narrow mobile responsiveness across new pages.
  await p.setViewportSize({ width: 320, height: 740 })
  for (const route of ['/', '/?trial=1']) {
    await p.goto(url + route)
    await p.waitForLoadState('networkidle')
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
  }

  assert.deepEqual(errors, [])
  console.log(
    '100-round E2E verification passed: ICP switcher, playbooks, A/B angles, drafts filter, CSV export, clone-iterate, attribution wizard, monthly pricing, Platform inquiry, ROI calculator, shortcuts, key backup download, profile edit, data export, 320px mobile.',
  )
} finally {
  await browser.close()
}
