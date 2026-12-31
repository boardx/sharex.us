// Use the bundled page, a fresh offline context per scenario and no live accounts.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { publicFiles } from '../assets.mjs'
const root = 'https://planner.invalid/plan/',
  files = publicFiles()
let browser
before(async () => {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })
})
after(async () => await browser?.close())
function step(name, fn, width = 1300) {
  test(name, async () => {
    const ctx = await browser.newContext({
      viewport: { width, height: 840 },
      serviceWorkers: 'block',
      acceptDownloads: true,
    })
    const fail = []
    try {
      await ctx.route('**/*', (route) => {
        const req = route.request(),
          s = req.url().slice(root.length) || 'index.html'
        if (req.method() !== 'GET' || !req.url().startsWith(root) || !Object.hasOwn(files, s)) {
          fail.push('unexpected request')
          return route.abort()
        }
        return route.fulfill({
          body: files[s],
          contentType:
            (s.endsWith('css') ? 'text/css' : s.endsWith('html') ? 'text/html' : 'text/javascript') +
            '; charset=utf-8',
        })
      })
      const page = await ctx.newPage()
      page.on('pageerror', (e) => fail.push(e.message))
      page.setDefaultTimeout(3500)
      await page.goto(root)
      await page.waitForSelector('#generate:enabled')
      await ctx.setOffline(true)
      await fn(page)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(fail, [])
    } finally {
      await ctx.close()
    }
  })
}
async function save(p, selector = '#download') {
  const [d] = await Promise.all([p.waitForEvent('download'), p.click(selector)])
  const buffer = readFileSync(await d.path())
  const name = d.suggestedFilename()
  await d.delete()
  return { name, buffer, mimeType: 'application/json' }
}
const focus = (p) => p.evaluate(() => document.activeElement.id)
const edited = 'Evidence is ready for a review.'
step(
  'R001 | 手机首屏需要填完表才看到成果 | 增加免注册一键体验 | 首屏一次点击打开三份可编辑草稿',
  async (p) => {
    await p.click('#zh')
    assert((await p.locator('#demoNow').boundingBox()).y < 550)
    await p.click('#demoNow')
    assert.equal(await p.locator('#content textarea').count(), 3)
    assert.match(await p.innerText('#objective'), /10/)
  },
  360,
)
step(
  'R002 | 只有一种示例无法对照业务 | 五种中英文行业样例带渠道和数值目标 | 切换十组预览得到对应的份数及目标',
  async (p) => {
    for (const lang of ['en', 'zh']) {
      await p.click('#' + lang)
      for (const [id, n, t] of [
        ['studio', 3, 10],
        ['tools', 2, 15],
        ['event', 3, 20],
        ['course', 2, 12],
        ['shop', 2, 18],
      ]) {
        await p.selectOption('#type', id)
        assert.deepEqual(await p.locator('#miniSteps strong').allTextContents(), [n, 30, t].map(String))
      }
    }
  },
)
step(
  'R003 | 缺少协议前缀会阻塞开始 | 识别普通公开域名并补全 HTTPS | 大小写和末尾斜线归一后仍不抓取站点',
  async (p) => {
    await p.click('#sample')
    await p.fill('#url', 'Example.ORG/')
    await p.click('#generate')
    assert.equal(await p.innerText('#site'), 'example.org')
    assert.equal(await p.inputValue('#url'), 'https://example.org')
  },
)
step(
  'R004 | 输入错误后无法定位 | 定位问题字段且给出可访问说明 | 阻止含参数网址并保住已填内容',
  async (p) => {
    await p.click('#sample')
    const raw = await p.inputValue('#brief')
    await p.fill('#url', 'example.com/offer?code=demo')
    await p.click('#generate')
    assert.equal(await focus(p), 'url')
    assert.equal(await p.getAttribute('#url', 'aria-errormessage'), 'error')
    assert.equal(await p.getAttribute('#url', 'aria-invalid'), 'true')
    assert.equal(await p.inputValue('#brief'), raw)
  },
)
step(
  'R005 | 新用户不懂怎样写可度量目标 | 预约试用订单三组目标快捷操作 | 目标总数与最终衡量口径同步',
  async (p) => {
    await p.click('#sample')
    for (const [goal, n] of [
      ['demo', '10'],
      ['order', '5'],
      ['trial', '20'],
    ]) {
      await p.click('[data-goal=' + goal + ']')
      assert.equal(await p.innerText('#miniSteps div:last-child strong'), n)
    }
    await p.click('#generate')
    assert.equal(JSON.parse((await save(p)).buffer).goalType, 'trial')
  },
)
step(
  'R006 | 隐藏的补充信息中错误难以发现 | 敏感受众内容自动展开引导更正 | 保持表单并聚焦受众字段并可更正继续',
  async (p) => {
    await p.click('#sample')
    await p.fill('#audience', 'reader@example.org')
    await p.click('#brand summary')
    await p.click('#generate')
    assert.equal(await focus(p), 'audience')
    assert.ok(await p.isVisible('#error'))
    await p.fill('#audience', 'Technical editors')
    await p.click('#generate')
    assert.match(await p.innerText('.strategy'), /Technical editors/)
  },
)
step(
  'R007 | 写进计划的样例证据可能被误带到宣传稿 | 单独填写待核证据并只显示在内部复核 | 公开草稿正文没有内部样例名称',
  async (p) => {
    await p.click('#sample')
    const exhibit = 'Sample comparison clip'
    await p.fill('#proof', exhibit)
    await p.click('#generate')
    assert((await p.innerText('.strategy')).includes(exhibit))
    await p.click('#toDrafts')
    assert(!(await p.inputValue('#draft-website')).includes(exhibit))
  },
)
step(
  'R008 | 修改语气需要逐份手改 | 起草前允许选择三种表达方式 | 相同简介返回三版不同正文',
  async (p) => {
    const seen = new Set()
    for (const tone of ['friendly', 'expert', 'plain']) {
      await p.click('#sample')
      await p.selectOption('#tone', tone)
      await p.click('#generate')
      await p.click('#toDrafts')
      seen.add(await p.inputValue('#draft-website'))
      await p.click('#clear')
    }
    assert.equal(seen.size, 3)
  },
)
step(
  'R009 | 完成表单前不清楚输出 | 有效输入时右侧切换为用户计划预览 | 简介域名与草稿数量随输入更新',
  async (p) => {
    await p.click('#sample')
    await p.fill('#url', 'example.org')
    await p.fill('#brief', 'Our studio creates onboarding films for product teams.')
    await p.check('input[value=wechat]')
    assert.equal(await p.innerText('#exampleHost'), 'example.org')
    assert.match(await p.innerText('#exampleBody'), /onboarding films/)
    assert.equal(await p.innerText('#miniSteps div:first-child strong'), '2')
  },
)
step('R010 | 长表单要求鼠标提交 | 组合键复用输入校验 | 错误先定位再用键盘直接进入策略', async (p) => {
  await p.press('#brief', 'Control+Enter')
  assert.equal(await focus(p), 'url')
  await p.click('#sample')
  await p.press('#goal', 'Control+Enter')
  assert(await p.isVisible('#toDrafts'))
})
step('R011 | 试改简介容易弄丢修改 | 可取消改写并回到原草稿 | 保留自定义正文和原目标', async (p) => {
  await p.click('#explore')
  await p.fill('#draft-website', edited)
  await p.click('#edit')
  await p.fill('#goal', 'Book 99 demos')
  await p.click('#cancel')
  assert.equal(await p.inputValue('#draft-website'), edited)
  assert.match(await p.innerText('#objective'), /10/)
})
step(
  'R012 | 语言切换可能覆盖原作 | 界面切换与草稿语言独立 | 中英来回切换保留自定义正文',
  async (p) => {
    await p.click('#explore')
    await p.fill('#draft-website', edited)
    await p.click('#zh')
    assert.equal(await p.innerText('#download'), '下载计划')
    assert.equal(await p.inputValue('#draft-website'), edited)
    await p.click('#en')
    assert.equal(await p.inputValue('#draft-website'), edited)
  },
  390,
)
step('R013 | 下载后无法接着工作 | 新版计划文件可再次打开 | 清空再导入后正文一致', async (p) => {
  await p.click('#explore')
  await p.fill('#draft-website', edited)
  const file = await save(p)
  assert.equal(JSON.parse(file.buffer).workbook.version, 2)
  await p.click('#clear')
  await p.setInputFiles('#workFile', file)
  await p.waitForSelector('#draft-website')
  assert.equal(await p.inputValue('#draft-website'), edited)
})
step(
  'R014 | 共享文件可能带入错误的渠道和发布状态 | 只恢复允许的私密草稿结构 | 异常文件被拒绝且不影响现有修改',
  async (p) => {
    await p.click('#explore')
    const file = await save(p)
    const data = JSON.parse(file.buffer)
    data.drafts[0].status = 'published'
    await p.fill('#draft-website', edited)
    await p.setInputFiles('#workFile', { ...file, buffer: Buffer.from(JSON.stringify(data)) })
    await p.waitForSelector('#fileError')
    assert.equal(await p.inputValue('#draft-website'), edited)
  },
)
step(
  'R015 | 交接只提供机器文件 | 给同事导出单独文本简报 | 包括私密标识和已编辑内容且不带预算',
  async (p) => {
    await p.click('#explore')
    await p.fill('#draft-website', edited)
    await p.click('#prices')
    await p.click('#value .sv-fold:has([data-sx-field=budget]) > summary')
    await p.fill('[data-sx-field=budget]', '7531')
    await p.click('#nextTask')
    await p.click('[data-rh=complete-1]')
    const file = await save(p, '#handoff'),
      text = file.buffer.toString()
    assert(file.name.endsWith('.txt'))
    assert.match(text, /Schedule.*?\n\n\d{4}-\d{2}-\d{2}.*?Done/)
    await p.click('[data-view=drafts]')
    await p.fill('#draft-website', 'Fully certified, guaranteed growth')
    await p.click('#handoff')
    assert.match(await p.innerText('#exportNote'), /claims/)
    assert.equal(JSON.parse((await save(p)).buffer).drafts[0].body, 'Fully certified, guaranteed growth')
    assert(text.includes(edited) && text.includes('PRIVATE CAMPAIGN BRIEF') && !text.includes('7531'))
  },
)
step(
  'R016 | 进入长日历才看得到下一步 | 顶部常驻进度和下一项行动 | 完成首项后跨视图提示前进',
  async (p) => {
    await p.click('#explore')
    const old = await p.innerText('#next')
    await p.click('#nextTask')
    await p.click('[data-rh=complete-1]')
    await p.click('[data-view=strategy]')
    assert.match(await p.innerText('#next'), /^1\/30/)
    assert.notEqual(await p.innerText('#next'), old)
  },
)
step(
  'R017 | 恢复文件后运营记录和采购参数可能丢失 | 任务和估算与计划一起保存 | 重新打开后保留完成数和工时字段',
  async (p) => {
    await p.click('#explore')
    await p.click('#nextTask')
    await p.click('[data-rh=complete-1]')
    await p.click('#prices')
    await p.fill('#volume', '')
    await p.fill('[data-sx-field=before]', '48')
    const file = await save(p)
    await p.click('#clear')
    await p.setInputFiles('#workFile', file)
    await p.waitForSelector('#draft-website')
    assert.match(await p.innerText('#next'), /^1\/30/)
    await p.click('#prices')
    assert.equal(await p.inputValue('[data-sx-field=before]'), '48')
    assert.equal(await p.inputValue('#volume'), '')
    assert.doesNotMatch(await p.innerText('#quoteAnswer'), /Solo|Team|Agent/)
  },
)
step(
  'R018 | 采购方要先生成计划才能对比套餐 | 允许先估算再带入项目 | 保留自填工时和用量并定位单一试用入口',
  async (p) => {
    await p.click('#prices')
    await p.fill('#volume', '29')
    await p.fill('[data-sx-field=before]', '62')
    await p.click('#zh')
    await p.click('#explore')
    await p.click('#prices')
    assert.equal(await p.inputValue('[data-sx-field=before]'), '62')
    assert.match(await p.innerText('#quoteAnswer'), /Team · \$199/)
    await p.click('#seeTrial')
    assert.equal(await focus(p), 'register')
    assert.equal(p.url(), root)
  },
)
step('R019 | 键盘跨区移动费时 | 方向键与首尾键切换四个工作区 | 四区循环且焦点跟随选中项', async (p) => {
  await p.click('#explore')
  await p.focus('[data-view=drafts]')
  for (const [key, area] of [
    ['ArrowRight', 'calendar'],
    ['End', 'measure'],
    ['ArrowRight', 'strategy'],
    ['ArrowLeft', 'measure'],
    ['Home', 'strategy'],
  ]) {
    await p.keyboard.press(key)
    assert.equal(await p.locator('#sections :focus').getAttribute('data-view'), area)
    assert.equal(await p.getAttribute('[data-view=' + area + ']', 'aria-pressed'), 'true')
  }
})
step(
  'R020 | 清空可能误删未导出的编辑 | 先确认再清除此页与报价 | 取消时保留修改确认后无残留',
  async (p) => {
    await p.click('#explore')
    await p.fill('#draft-website', edited)
    await p.click('#prices')
    await p.click('#value .sv-fold:has([data-sx-field=budget]) > summary')
    await p.fill('[data-sx-field=budget]', '5471')
    p.once('dialog', (d) => d.dismiss())
    await p.click('#clear')
    assert.equal(await p.inputValue('#draft-website'), edited)
    p.once('dialog', (d) => d.accept())
    await p.click('#clear')
    assert.equal(await p.locator('#content textarea').count(), 0)
    assert.equal(await p.inputValue('[data-sx-field=budget]'), '')
    assert.equal(await p.inputValue('#proof'), '')
    assert(await p.evaluate(() => !localStorage.length && !sessionStorage.length))
  },
)
