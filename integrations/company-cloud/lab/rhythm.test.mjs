import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createPlan } from '../public/plan.mjs'
import {
  rhythmState,
  restoreRhythm,
  revise,
  timeline,
  progress,
  monthCells,
  selectTasks,
  calendarIcs,
  localDay,
} from '../public/rhythm.mjs'
const plan = createPlan({
  url: 'https://example.org',
  brief: 'An independent software studio.',
  goal: 'Book 3 demos',
  lang: 'en',
  channels: ['website', 'linkedin', 'wechat', 'xiaohongshu'],
})
const source = plan.schedule
const start = '2027-01-01',
  monday = '2027-01-04'
const base = rhythmState(start)
const rows = (state = base, today = monday) => timeline(plan, state, today)
const change = (state, type, day, details = {}) => revise(state, { type, day, ...details }, monday)
const completed = change(base, 'complete', 1)
const collision = change(base, 'date', 2, { due: start })
test('R041 | 三十项没有日期 | 按设备日历将任务落到指定起始日 | 跨年仍逐日连续', () => {
  assert.ok(source.every((x) => !x.due))
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
  assert.deepEqual(
    rhythmState('2026-12-31')
      .tasks.slice(0, 2)
      .map((x) => x.due),
    ['2026-12-31', start],
  )
  assert.throws(() => rhythmState('2027-02-29'))
})
test('R042 | 计划无法避开双休日 | 可选每日、工作日或一三五节奏 | 重排保留已完成日期', () => {
  assert.equal(base.tasks[1].due, '2027-01-02')
  assert.equal(rhythmState(start, 'weekday').tasks[1].due, monday)
  const res = rhythmState('2027-01-03', 'mwf', completed)
  assert.equal(res.tasks[0].due, start)
  assert.ok(res.tasks.slice(1).every((x) => [1, 3, 5].includes(new Date(x.due).getUTCDay())))
})
test('R043 | 周段列表无法按日检索 | 可翻月并点选日期筛任务 | 闰日与三月任务准确分组', () => {
  assert.equal(source.filter((x) => x.due === '2028-02-29').length, 0)
  const list = rows(rhythmState('2028-02-27'))
  const feb = monthCells(list, '2028-02'),
    mar = monthCells(list, '2028-03')
  assert.equal(feb.length % 7, 0)
  assert.equal(feb.filter((x) => x?.total).length, 3)
  assert.equal(mar.filter((x) => x?.total).length, 27)
  assert.deepEqual(
    selectTasks(list, { date: '2028-02-29' }).map((x) => x.day),
    [3],
  )
})
test('R044 | 每次都要寻找当天工作 | 今日视图根据设备日期聚焦 | 换日自动使用下一天任务', () => {
  assert.equal(source.filter((x) => x.today).length, 0)
  assert.deepEqual(
    selectTasks(rows(), { scope: 'today' }).map((x) => x.day),
    [4],
  )
  assert.equal(selectTasks(rows(base, '2027-01-05'), { scope: 'today' })[0].day, 5)
})
test('R045 | 固定七项分组和周会错位 | 以周一到周日生成本周计划 | 周五启动后首个完整周从第四项开始', () => {
  assert.deepEqual(
    source.slice(0, 7).map((x) => x.day),
    [1, 2, 3, 4, 5, 6, 7],
  )
  assert.deepEqual(
    selectTasks(rows(), { scope: 'week' }).map((x) => x.day),
    [4, 5, 6, 7, 8, 9, 10],
  )
})
test('R046 | 延误与完成事项混排 | 仅标出过期且未完成事项 | 已完成和今天的任务排除在外', () => {
  assert.equal(source.filter((x) => x.late).length, 0)
  assert.deepEqual(
    selectTasks(rows(completed), { scope: 'late' }).map((x) => x.day),
    [2, 3],
  )
})
test('R047 | 多渠道需要逐条浏览 | 渠道与时段交叉筛选 | 仅返回本周公众号任务', () => {
  assert.equal(source.length, 30)
  assert.deepEqual(
    selectTasks(rows(), { channel: 'wechat', scope: 'week' }).map((x) => x.day),
    [7],
  )
})
test('R048 | 单项无法调期 | 单独指定日期并按新日期排序 | 只改指定任务且非法日期无效', () => {
  const next = change(base, 'date', 1, { due: '2027-01-31' })
  assert.equal(rows()[0].day, 1)
  assert.equal(rows(next).at(-1).day, 1)
  assert.deepEqual(next.tasks.slice(1), base.tasks.slice(1))
  assert.equal(change(next, 'date', 3, { due: '2027-02-30' }), next)
  const marked = ['teaser', 'reminder', 'event', 'recap'].reduce(
    (s, tag, i) => change(s, 'tag', [8, 13, 14, 15][i], { tag }),
    base,
  )
  const shifted = change(change(marked, 'defer', 8), 'defer', 8)
  assert.deepEqual(
    selectTasks(rows(shifted), { scope: 'milestones' }).map((x) => x.due),
    ['2027-01-10', '2027-01-15', '2027-01-16', '2027-01-17'],
  )
  assert.equal(new Set(rows(shifted).map((x) => x.day)).size, 30)
})
test('R049 | 上游延期需逐个改动后续日程 | 一次顺延后续未完成任务 | 跳过完成项和非工作日', () => {
  const original = change(rhythmState(start, 'weekday'), 'complete', 2)
  const moved = change(original, 'defer', 1)
  assert.equal(original.tasks[0].due, start)
  assert.equal(moved.tasks[0].due, monday)
  assert.deepEqual(moved.tasks[1], original.tasks[1])
  assert.equal(moved.tasks[2].due, '2027-01-06')
})
test('R050 | 漏做任务堆积 | 从今天起补排逾期及后续事项 | 保留历史并避免同日积压', () => {
  assert.equal(progress(rows(completed)).late, 2)
  const back = change(completed, 'catchup')
  assert.equal(progress(rows(back)).late, 0)
  assert.equal(back.tasks[0].due, start)
  assert.equal(new Set(back.tasks.map((x) => x.due)).size, 30)
})
test('R051 | 只能查看提案 | 勾选完成后可撤回并重开 | 视图切换后状态仍可还原', () => {
  assert.ok(source.every((x) => x.status === 'proposed'))
  const saved = restoreRhythm(JSON.parse(JSON.stringify(completed)))
  assert.deepEqual(
    selectTasks(rows(saved), { scope: 'done' }).map((x) => x.day),
    [1],
  )
  assert.deepEqual(change(saved, 'complete', 1), base)
})
test('R052 | 无法区分待办和整体进度 | 完成比例保留任务总分母 | 筛选后总量仍为三十且空集不虚报完成', () => {
  assert.equal(progress(rows()).percentage, 0)
  assert.equal(progress(rows(completed)).percentage, 3)
  assert.equal(selectTasks(rows(completed), { scope: 'open' }).length, 29)
  assert.equal(progress(rows(completed)).total, 30)
  assert.equal(progress([]).percentage, null)
})
test('R053 | 各环节没有负责岗位 | 按阶段自动分派并可手动换岗 | 只允许固定岗位且不存个人资料', () => {
  assert.ok(source.every((x) => !x.role))
  assert.equal(base.tasks[6].role, 'review')
  const next = change(base, 'assign', 7, { role: 'growth' })
  assert.equal(next.tasks[6].role, 'growth')
  assert.equal(change(next, 'assign', 7, { role: 'somebody' }), next)
  assert.deepEqual(restoreRhythm({ ...next, staff: 'private' }), next)
  const handoff = ['research', 'editorial', 'signoff'].reduce(
    (s, tag, i) => change(s, 'tag', i + 1, { tag }),
    next,
  )
  assert.deepEqual(
    selectTasks(rows(restoreRhythm(handoff)), { scope: 'milestones' }).map((x) => x.milestone),
    ['research', 'editorial', 'signoff'],
  )
})
test('R054 | 交接时难以提取分工 | 岗位筛选可与待办组合 | 已完成事项不会进入岗位待办', () => {
  const before = selectTasks(rows(), { role: 'strategy', scope: 'open' })
  const after = selectTasks(rows(completed), { role: 'strategy', scope: 'open' })
  assert.deepEqual(
    after.map((x) => x.day),
    before.map((x) => x.day).slice(1),
  )
})
test('R055 | 同一岗位日程重叠不可见 | 标出同岗同日的未完成冲突 | 换岗后冲突消失', () => {
  assert.equal(progress(rows()).conflicts, 0)
  assert.deepEqual(
    selectTasks(rows(collision), { scope: 'conflicts' }).map((x) => x.day),
    [1, 2],
  )
  assert.equal(progress(rows(change(collision, 'assign', 1, { role: 'growth' }))).conflicts, 0)
})
test('R056 | 资源冲突需逐项处理 | 一键错开同岗未完成事项 | 只调整冲突事项并保持三十项', () => {
  const leveled = change(collision, 'level')
  assert.equal(progress(rows(collision)).conflicts, 2)
  assert.equal(progress(rows(leveled)).conflicts, 0)
  assert.equal(leveled.tasks.length, 30)
  assert.deepEqual(leveled.tasks.slice(2), collision.tasks.slice(2))
})
test('R057 | 等待审核仍可被误标完成 | 受阻状态锁定完成操作 | 解除受阻后才能完成', () => {
  assert.equal(change(base, 'complete', 2).tasks[1].done, true)
  const blocked = change(base, 'block', 2)
  assert.equal(change(blocked, 'complete', 2), blocked)
  assert.deepEqual(
    selectTasks(rows(blocked), { scope: 'blocked' }).map((x) => x.day),
    [2],
  )
  assert.ok(change(change(blocked, 'block', 2), 'complete', 2).tasks[1].done)
})
test('R058 | 导入日历可能夹带正文或无关任务 | 导出仅含筛选内可执行事项的私密全天提醒 | 无发信、正文和受阻事项', () => {
  const partial = change(completed, 'block', 2)
  const visible = selectTasks(rows(partial), { scope: 'late' })
  assert.equal(visible.length, 2)
  const file = calendarIcs(
    visible.map((x) => ({ ...x, task: 'private text\r\nATTENDEE:unsafe' })),
    'zh',
    new Date('2026-12-25T12:00:00Z'),
    'trial',
  )
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 1)
  assert.match(file, /CLASS:PRIVATE/)
  assert.match(file, /UID:trial-3@sharex\.us\r\nSEQUENCE:0\r\n/)
  assert.throws(() => calendarIcs(visible, 'zh', new Date(), 'trial', '1\r\nATTENDEE:unsafe'))
  assert.match(file, /DTSTART;VALUE=DATE:20270103\r\nDTEND;VALUE=DATE:20270104/)
  assert.match(file, /DTSTAMP:20261225T120000Z/)
  assert.ok(file.split('\r\n').every((x) => Buffer.byteLength(x) <= 75))
  assert.doesNotMatch(file, /ATTENDEE|private text|MAILTO|ORGANIZER|METHOD:/)
  assert.match(calendarIcs(rows(change(base, 'tag', 1, { tag: 'event' })), 'zh'), /活动/)
})
test('R059 | 批量误排无法回退 | 为调整保留多步撤回 | 手机和桌面均恢复上一步并可全量下载', async (t) => {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })
  t.after(() => browser.close())
  const get = (name) => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8')
  const script = get('rhythm.mjs')
  const css = get('style.css') + '\n' + get('rhythm.css')
  for (const [width, lang] of [
    [310, 'zh'],
    [950, 'en'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 800 },
      serviceWorkers: 'block',
      acceptDownloads: true,
    })
    const page = await ctx.newPage()
    const calls = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    await ctx.route('**/*', (route) => {
      if (route.request().url() === 'https://calendar.invalid/') {
        return route.fulfill({
          contentType: 'text/html;charset=utf-8',
          body:
            '<!doctype html><html lang="' +
            lang +
            '"><style>' +
            css +
            '</style><div id="content"></div><script type="module">' +
            script +
            '\nlet plan=' +
            JSON.stringify(plan) +
            '; window.remount = (key) => {' +
            'if(key) plan = {...structuredClone(plan), calendarKey:key,sequence:81};' +
            'mountRhythm(document.querySelector("#content"),plan,{lang:"' +
            lang +
            '",changed(){document.body.dataset.change=Number(document.body.dataset.change||0)+1}})}; window.remount()</script>',
        })
      }
      calls.push('network')
      return route.abort()
    })
    page.setDefaultTimeout(3500)
    await page.goto('https://calendar.invalid/')
    await ctx.setOffline(true)
    const at = (k) => page.locator('[data-rh="' + k + '"]')
    await at('complete-1').waitFor()
    assert.equal(await page.locator('#content article').count(), 30)
    assert.equal(await at('undo').count(), 0)
    await at('complete-1').click()
    await at('manage-2').click()
    await at('tag-2').selectOption('teaser')
    assert.equal(await at('milestones').count(), 1)
    const original = await at('date-2').inputValue()
    await at('defer-2').click()
    assert.notEqual(await at('date-2').inputValue(), original)
    await at('undo').click()
    assert.equal(await at('date-2').inputValue(), original)
    assert.equal(await at('complete-1').isChecked(), true)
    await at('undo').click()
    assert.equal(await at('milestones').count(), 0)
    await at('undo').click()
    assert.equal(await at('complete-1').isChecked(), false)
    assert.equal(await page.locator('body').getAttribute('data-change'), '6')
    const exported = async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), at('ics').click()])
      const file = readFileSync(await download.path(), 'utf8')
      await download.delete()
      assert.equal(file.match(/BEGIN:VEVENT/g).length, 30)
      const ids = file.match(/^UID:.+/gm)
      assert.equal(new Set(ids).size, 30)
      return { ids, revisions: file.match(/^SEQUENCE:.+/gm), dates: file.match(/^DTSTART.+/gm) }
    }
    const first = await exported()
    await page.evaluate(() => window.remount())
    await at('manage-2').click()
    await at('defer-2').click()
    const updated = await exported()
    assert.deepEqual(updated.ids, first.ids)
    assert.notEqual(updated.dates[1], first.dates[1])
    assert.deepEqual(first.revisions, Array(30).fill('SEQUENCE:0'))
    assert.deepEqual(updated.revisions, Array(30).fill('SEQUENCE:1'))
    assert.match(await page.locator('.rh-status').textContent(), /avoid duplicates|请勿重复导入/)
    assert.match(await page.locator('.rh-export').textContent(), /new IDs|新编号/)
    // A new plan object cannot take over the previous calendar by supplying its key.
    await page.evaluate((key) => window.remount(key), first.ids[0].slice(4).split('-1@')[0])
    const reopened = await exported()
    assert.equal(reopened.ids.some((id) => first.ids.includes(id)), false)
    assert.deepEqual(reopened.revisions, Array(30).fill('SEQUENCE:0'))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(errors, [])
    assert.deepEqual(calls, [])
    await ctx.close()
  }
})
test('R060 | 恢复文件可能带入重复任务或无效日期 | 白名单重建三十项且拒绝冲突状态 | 损坏文件回到干净日期表，合法修改可保留', () => {
  const bad = structuredClone(completed)
  bad.tasks[0].blocked = true
  bad.tasks[1].due = '2027-02-30'
  bad.tasks[2].day = 8
  assert.deepEqual(restoreRhythm(bad, start), base)
  const valid = structuredClone(completed)
  valid.tasks[0].comment = 'sensitive content'
  assert.deepEqual(restoreRhythm(valid), completed)
})
