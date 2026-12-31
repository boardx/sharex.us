// Synthetic editing on an offline, in-memory origin. No customer account, real clipboard or network.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8')
let browser, page
const base = 'https://editor.invalid'
const failures = []
before(async () => {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const html = `<!doctype html><meta charset="utf-8"><style>${read('style.css')}\n${read('editor.css')}</style>
 <main id="content"></main><script type="module">
 import {mountEditor,draftBlocker,handoffBlocker} from '/editor.mjs'
 import {createPlan} from '/plan.mjs'
 window.load=(lang,channels)=>{
   const plan=createPlan({url:'https://example.org',brief:'Studio designs product videos to explain new workflows.',goal:'Book 2 demos',channels,lang})
   for (const d of plan.drafts)d.alternatives=['What could you launch this week?', 'First look · '+d.name]
   window.plan=plan
   window.beforePlan=structuredClone(plan)
   window.count=0
   window.blocked=()=>draftBlocker(plan)
   window.handoff=()=>handoffBlocker(plan)
   window.paint=()=>mountEditor(document.querySelector('#content'),plan,{lang,changed:()=>window.count++})
   window.paint()
   window.clip=''
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{window.clip=s}}})
 }
 </script>`
  const files = new Map([
    ['/', html],
    ['/editor.mjs', read('editor.mjs')],
    ['/plan.mjs', read('plan.mjs')],
  ])
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url())
    if (u.origin !== base || !files.has(u.pathname)) {
      failures.push('blocked')
      return r.abort()
    }
    return r.fulfill({
      contentType: (u.pathname === '/' ? 'text/html' : 'text/javascript') + '; charset=utf-8',
      body: files.get(u.pathname),
    })
  })
  page = await ctx.newPage()
  page.setDefaultTimeout(2500)
  page.on('pageerror', (e) => failures.push(e.message))
  await page.goto(base + '/')
  await page.waitForFunction(() => typeof window.load === 'function')
  await ctx.setOffline(true)
})
after(async () => {
  await browser?.close()
  assert.deepEqual(failures, [])
})
const channels = ['website', 'linkedin', 'wechat', 'xiaohongshu']
async function fresh(lang = 'en', width = 750, formats = channels) {
  await page.setViewportSize({ width, height: 850 })
  await page.evaluate(([lang, channels]) => window.load(lang, channels), [lang, formats])
  assert.equal(await page.locator('#content textarea').count(), formats.length)
}
const item = (s, key = 'website') => page.locator('article[data-channel=' + key + '] ' + s)
const action = (name, key) => item('[data-editor=' + name + ']', key)
const body = (key) => item('textarea', key)
const title = (key) => item('[id^=title-]', key)
const at = (i) => page.evaluate((i) => window.plan.drafts[i], i)
const issues = () => page.evaluate(() => window.blocked())
const focus = () => page.evaluate(() => document.activeElement.id)
const review = async (key) => {
  for (const k of ['facts', 'permission']) await item('[data-review=' + k + ']', key).check()
  await action('mark', key).click()
}
const toolbar = (name) => page.locator('button[data-editor=' + name + ']')
const fits = async () =>
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
test('R081 | 只能改正文 | 加入可编辑的渠道标题 | 保存新标题且保留正文和其他渠道', async () => {
  await fresh()
  const [a, b] = await Promise.all([at(0), at(1)])
  await title().fill('A better story <b>without markup</b>')
  assert.equal((await at(0)).title, 'A better story <b>without markup</b>')
  assert.equal((await at(0)).body, a.body)
  assert.deepEqual(await at(1), b)
  assert.equal(await page.locator('article b').count(), 0)
  assert.equal(await page.evaluate(() => window.count), 1)
})
test('R082 | 标题灵感要手动搬运 | 利用备选标题切换角度 | 切换后保留已编辑的私稿正文', async () => {
  await fresh()
  await body().fill('My edited version.')
  await item('.ed-options summary').click()
  await action('headline').first().click()
  assert.equal(await title().inputValue(), 'What could you launch this week?')
  assert.equal((await at(0)).body, 'My edited version.')
})
test('R083 | 不清楚长文阅读成本 | 跟随编辑更新中英字数和阅读时长估算 | 改长稿触发计数和标题精简提示', async () => {
  await fresh('zh', 310)
  const before = await item('.ed-stats').innerText()
  await body().fill('内容'.repeat(350))
  await title().fill('题'.repeat(73))
  assert.notEqual(await item('.ed-stats').innerText(), before)
  assert.match(await item('.ed-stats').innerText(), /正文 700 字.*3 分钟/)
  assert(await item('[data-issue=length]').isVisible())
  await fits()
})
test('R084 | 粘贴内容夹带多余空行 | 一键整理行内空格和段间距 | 保留原句与段落结构', async () => {
  await fresh()
  await body().fill('  First   line   \n\n\n\n Second line.   ')
  await item('.ed-tools summary').click()
  await action('tidy').click()
  assert.equal((await at(0)).body, 'First line\n\nSecond line.')
  assert(await action('tidy').isDisabled())
})
test('R085 | 核心卖点埋在结尾 | 将选中句移到首段 | 同一信息只出现一次且不丢其他句子', async () => {
  await fresh()
  await body().fill('First sentence. A surprise.')
  await item('.ed-tools summary').click()
  await body().evaluate((n) => {
    n.focus()
    n.setSelectionRange(16, n.value.length)
  })
  await action('lead').click()
  assert.equal((await at(0)).body, 'A surprise.\n\nFirst sentence.')
})
test('R086 | 多渠道改名易误改链接 | 预览匹配数并勾选同步范围 | 仅替换选中渠道且保留网址', async () => {
  await fresh('zh', 320)
  for (const id of channels) await body(id).fill('Studio · Studio https://example.org/Studio')
  await page.click('.ed-batch summary')
  await page.fill('#sx-find', 'Studio')
  await page.fill('#sx-replace', 'Lab')
  await page.uncheck('[data-include=linkedin]')
  assert.match(await page.locator('[data-include=website] + span').textContent(), /· 2$/)
  await toolbar('replace').click()
  assert.equal((await at(0)).body, 'Lab · Lab https://example.org/Studio')
  assert.equal((await at(1)).body, 'Studio · Studio https://example.org/Studio')
  assert.equal((await at(2)).body, 'Lab · Lab https://example.org/Studio')
  await toolbar('undo').click()
  assert.equal((await at(2)).body, 'Studio · Studio https://example.org/Studio')
  await fits()
})
test('R087 | 改稿后找不到基准稿 | 展示初稿和当前版本 | 页面内重新挂载仍可逐段对照', async () => {
  await fresh()
  const original = (await at(0)).body
  await body().fill('Visible revision.')
  await page.evaluate(() => window.paint())
  await item('.ed-tools summary').click()
  assert((await item('.ed-compare p').first().textContent()).includes(original))
  assert((await item('.ed-compare p').last().textContent()).includes('Visible revision.'))
  assert(!JSON.stringify(await at(0)).includes(original))
})
test('R088 | 恢复单篇需重新生成整套 | 恢复本渠道初稿 | 不改其他已编辑渠道', async () => {
  await fresh()
  const a = await at(0)
  await body().fill('A changed.')
  await title().fill('New title')
  await body('wechat').fill('B changed.')
  await item('.ed-tools summary').click()
  await action('restore').click()
  assert.deepEqual(await at(0), a)
  assert.equal((await at(2)).body, 'B changed.')
})
test('R089 | 修改无法反悔 | 加入多步撤销和重做 | 分支编辑使旧重做失效', async () => {
  await fresh()
  await body().fill('A')
  await body().fill('B')
  await toolbar('undo').click()
  assert.equal((await at(0)).body, 'A')
  await toolbar('redo').click()
  assert.equal((await at(0)).body, 'B')
  await toolbar('undo').click()
  await body().fill('C')
  assert(await toolbar('redo').isDisabled())
})
test('R090 | 标题与正文要分开复制 | 按渠道格式复制且提供权限拒绝回退 | 公众号首行为标题并能选中正文', async () => {
  await fresh('zh', 375)
  const post = await at(2)
  await action('copy', 'wechat').click()
  assert.equal(await page.evaluate(() => window.clip), post.title + '\n' + post.body)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error('offline')
    }
  })
  await action('copy', 'wechat').click()
  assert(await body('wechat').evaluate((n) => n.selectionStart === 0 && n.selectionEnd === n.value.length))
  await item('[data-select-draft=wechat]', 'wechat').click()
  assert.match(await item('.ed-tip', 'wechat').innerText(), /不需要绑定社交账号/)
  await fits()
})
test('R091 | 空白标题或正文可能交接 | 识别缺项并定位输入框 | 阻止空稿通过编辑器交接检查', async () => {
  await fresh()
  assert.equal(await issues(), null)
  await title().fill('  ')
  assert.equal(await issues(), 'website')
  await item('[data-issue=title] button').click()
  assert.equal(await focus(), 'title-website')
  await title().fill('Restored')
  await body().fill('   ')
  await item('[data-issue=body] button').click()
  assert.equal(await focus(), 'draft-website')
  assert(await action('select').isDisabled())
})
test('R092 | 改稿时可能夹带客户联系方式 | 识别并清除邮箱和电话号码 | 清除前禁复制且不在对照区复述敏感值', async () => {
  await fresh()
  await body().fill('Contact mock@example.invalid or +1 555 010 1234 today')
  assert.equal(await issues(), 'website')
  assert(await action('copy').isDisabled())
  assert(!(await item('.ed-compare').textContent()).includes('mock@'))
  await item('[data-issue=contact] button').click()
  assert.equal(await issues(), null)
  assert.doesNotMatch((await at(0)).body, /mock@|555/)
})
test('R093 | 移除访问凭据后可能被撤销恢复 | 高风险内容不保留编辑历史 | 修复后无法从撤销栈取回合成敏感值', async () => {
  await fresh()
  await title().fill('Edited title')
  await body().fill('Notes API key=example-only')
  assert.equal(await issues(), 'website')
  await item('[data-issue=secret] button').click()
  assert.equal(await issues(), null)
  assert.doesNotMatch((await at(0)).body, /example-only/)
  assert(await toolbar('undo').isDisabled())
})
test('R094 | 误贴第三方或带参数的网址 | 按简介来源检查链接并定向移除 | 保留同域安全链接且不会访问网址', async () => {
  await fresh()
  await body().fill('Go https://example.org/ok or https://other.invalid/next or https://example.org/?s=1')
  assert.equal(await issues(), 'website')
  await item('[data-issue=link] button').click()
  const text = (await at(0)).body
  assert.match(text, /example\.org\/ok/)
  assert.doesNotMatch(text, /other|\?s/)
  assert.equal(await issues(), null)
})
test('R095 | 夸大宣传未提醒 | 检出绝对化承诺并选中原句 | 未改承诺前不得标记已核对', async () => {
  await fresh('zh')
  await body().fill('已通过全部认证，保证增长。')
  await item('[data-issue=certification] button').click()
  assert.equal(
    await body().evaluate((n) => n.value.slice(n.selectionStart, n.selectionEnd)),
    '已通过全部认证',
  )
  await item('[data-issue=claim] button').click()
  assert.equal(await body().evaluate((n) => n.value.slice(n.selectionStart, n.selectionEnd)), '保证增长')
  await item('[data-review=facts]').check()
  await item('[data-review=permission]').check()
  assert(await action('mark').isDisabled())
  assert(await action('copy').isDisabled())
  assert.equal(await issues(), null)
  assert.equal(await page.evaluate(() => window.handoff()), 'website')
  await action('select').click()
  assert(await body().evaluate((n) => n.selectionStart === 0 && n.selectionEnd === n.value.length))
  assert.match(await item('.ed-tip').innerText(), /复核/)
  assert.match(await item('.ed-issues').innerText(), /一键复制/)
  await body().fill('第三方认证仍在审核。')
  assert(await action('copy').isEnabled())
  assert.equal(await page.evaluate(() => window.handoff()), null)
  await body('linkedin').fill('Our product is fully certified.')
  assert(await action('copy', 'linkedin').isDisabled())
  assert.equal(await page.evaluate(() => window.handoff()), 'linkedin')
  await body('linkedin').fill('Guaranteed growth.')
  assert(await action('copy', 'linkedin').isDisabled())
  assert.equal(await issues(), null)
})
test('R096 | 草稿中有隐藏字符和未填内容 | 定位占位符并移除文本方向控制符 | 清除不可见字符后仍提示待填内容', async () => {
  await fresh()
  await body().fill('Check \u202E [insert date]')
  await item('[data-issue=hidden] button').click()
  assert.doesNotMatch((await at(0)).body, /\u202E/)
  await item('[data-issue=marker] button').click()
  assert.equal(await body().evaluate((n) => n.value.slice(n.selectionStart, n.selectionEnd)), '[insert date]')
})
test('R097 | 不同平台授权混淆 | 各渠道独立核对授权 | 核对微信封面权不会替代其他渠道许可', async () => {
  await fresh('zh')
  assert.match(await item('.ed-review', 'wechat').innerText(), /封面使用权/)
  await item('[data-review=permission]', 'wechat').check()
  assert(!(await item('[data-review=permission]', 'linkedin').isChecked()))
  assert(await action('mark', 'wechat').isDisabled())
})
test('R098 | 缺少可撤销的人工审稿标记 | 事实和渠道许可两项核对后才能确认 | 可单独撤销且永不更改私稿状态', async () => {
  await fresh()
  await review('website')
  assert.equal(await item('.ed-badge').innerText(), 'Reviewed')
  assert.equal((await at(0)).status, 'private_draft')
  await action('mark').click()
  assert(!(await item('[data-review=facts]').isChecked()))
  assert.equal(await item('.ed-badge').innerText(), 'Private draft')
})
test('R099 | 审稿后改文仍可能沿用旧结论 | 版本变动自动使复核失效 | 撤销编辑也不能恢复过往核对权限', async () => {
  await fresh()
  await review('website')
  await body().fill('A fresh change')
  assert(!(await item('[data-review=permission]').isChecked()))
  await toolbar('undo').click()
  assert(await action('mark').isDisabled())
  assert.equal((await at(0)).status, 'private_draft')
  for (const [lang, limited, wide, waived] of [
    ['zh', '仅限受邀团队预览。', '现在已向所有人开放。', '无需邀请。'],
    ['en', 'Preview for invited teams only.', 'Now open to everyone.', 'No invitation required.'],
  ]) {
    await fresh(lang, 375, ['website'])
    await page.evaluate((limited) => {
      window.plan.workbook = { input: { brief: limited } }
      window.plan.drafts[0].body = limited
      window.paint()
    }, limited)
    await review('website')
    await body().fill(wide)
    assert(await item('[data-issue=eligibility]').isVisible())
    assert(await action('copy').isDisabled())
    assert(await action('select').isEnabled())
    assert.equal(await issues(), null)
    assert.equal(await page.evaluate(() => window.handoff()), 'website')
    await body().fill(limited)
    await title().fill(wide)
    assert(await action('copy').isDisabled())
    await title().fill('Prism')
    assert(await action('copy').isEnabled())
    assert(await action('mark').isDisabled())
    assert.equal(await page.evaluate(() => window.handoff()), null)
    await body().fill(waived)
    assert(await action('copy').isDisabled())
    await page.evaluate((waived) => {
      window.plan.workbook.input.brief = waived
      window.paint()
    }, waived)
    assert(await action('copy').isEnabled())
    assert.equal(await page.evaluate(() => window.handoff()), null)
  }
})
test('R100 | 多渠道遗漏待复核项 | 汇总本次会话进度并跳转待核渠道 | 全部核对后停止跳转且新计划不继承状态', async () => {
  await fresh('en', 310, ['website', 'linkedin'])
  await review('website')
  await toolbar('next').click()
  assert.equal(
    await page.evaluate(() => document.activeElement.closest('article')?.dataset.channel),
    'linkedin',
  )
  await review('linkedin')
  assert(await toolbar('next').isDisabled())
  assert.match(await page.locator('.ed-top strong').innerText(), /2 \/ 2/)
  await fits()
  await fresh('en', 310, ['website'])
  assert.match(await page.locator('.ed-top strong').innerText(), /0 \/ 1/)
  assert(!(await toolbar('next').isDisabled()))
})
