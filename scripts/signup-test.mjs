// Isolated, local-only walkthrough. The local worker must not have live Stripe configuration.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const url = 'http://127.0.0.1:8817'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1370, height: 950 }, locale: 'zh-CN' })
  p.setDefaultTimeout(9000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => p.getByRole('button', { name, exact: true })
  await p.goto(url + '/?start=1')
  await p.locator('.wc-form').waitFor()
  assert.match(await p.locator('.wc-pricing').innerText(), /Solo 每月 \$39/)
  assert.equal(await p.locator('.wc-start [name=start]:checked').inputValue(), 'web')
  await p.screenshot({ path: '.local/signup.png' })
  const prompt = '新产品上线，帮助客户管理预约。'
  for (const [name, value] of Object.entries({
    name: '本地体验客户',
    prompt,
    audience: '独立顾问',
    goal: '提交预约',
    destination: 'https://example.org/booking',
  }))
    await p.locator('dialog [name=' + name + ']').fill(value)
  await p.locator('[name=consent]').check()
  await button('开始免费试用').click()
  const token = await p.locator('.wc-secret code').innerText()
  assert.ok(/^sx_.{43}$/.test(token))
  await button('我已保存，进入工作区').click()
  await p.locator('.wc-starter').waitFor()
  await p.screenshot({ path: '.local/starter.png' })
  await p.locator('.wc-steps button').first().click()
  assert.equal(await p.locator('dialog textarea').first().inputValue(), prompt)
  assert.equal(await p.locator('dialog input[type=url]').inputValue(), 'https://example.org/booking')
  await button('AI 生成文案').click()
  await button('保存草稿').click()
  await p.locator('.rowItem').first().click()
  await button('设为现在').click()
  await button('审核并排期').click()
  await p.locator('dialog').waitFor({ state: 'detached' })
  await p.request.get(url + '/__scheduled?cron=*+*+*+*+*')
  await p.reload()
  await p.locator('.status.manual').first().click()
  await button('登记线索').click()
  await button('确认登记').click()
  await p.locator('.sxValues').getByText('线索 1').waitFor()
  await button('已核实完成').click()
  await button('方案与价格').click()
  await p.getByText(/7 天免费试用 · 到期日/).waitFor()
  const state = await (await p.request.get(url + '/api/state')).json()
  assert.equal(state.billing.status, 'trial')
  assert.equal(state.profile.plan, 'Solo')
  assert.ok(!state.billing.ready)
  assert.ok(await button('暂未开放收款').first().isDisabled())
  await button('联系支持').click()
  await p.locator('dialog [name=email]').fill('local@example.org')
  await p.locator('dialog [name=message]').fill('本地工单测试，不发邮件。')
  await p.locator('[name=agree]').check()
  await button('提交工单').click()
  await button('完成').click()
  await p.goto(url + '/?billing=success')
  await p.getByText(/等待 Stripe 确认/).waitFor()
  assert.equal((await (await p.request.get(url + '/api/state')).json()).billing.status, 'trial')
  await p.locator('.profile').click()
  await button('退出登录').click()
  await p.locator('.workspace small').waitFor()
  await p.goto(url + '/?start=1')
  await p.setViewportSize({ width: 375, height: 780 })
  await p.locator('.wc-form').waitFor()
  await p.screenshot({ path: '.local/mobile-signup.png' })
  assert.ok(
    await p.evaluate(
      () =>
        document.body.scrollWidth <= innerWidth &&
        document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth,
    ),
  )
  await button('关闭').click()
  await button('登录工作区').first().click()
  await p.locator('input[name=token]').fill(token)
  await p.locator('dialog button.primary').click()
  await p.locator('.wc-starter').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Onboarding, key login, brief, drafts, approval, manual handoff, lead, subscription gating, support and mobile passed',
  )
} finally {
  await browser.close()
}
