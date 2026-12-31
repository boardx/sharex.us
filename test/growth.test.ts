import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { demo, growthReport, snapshotSQL } from '../scripts/growth-model.mjs'
import { results } from '../scripts/forecast.mjs'
import { amounts, day } from '../src/shared'

const empty = (asOf = Date.UTC(2026, 11, 1)) =>
  Object.fromEntries(Object.keys(demo).map((key) => [key, key === 'asOf' ? asOf : 0]))

test('运营汇总只读取聚合指标，区分内部、待付、欠费、取消、历史失效和客户成交', () => {
  const db = new DatabaseSync(':memory:')
  const now = Date.UTC(2027, 6, 1)
  try {
    db.function('unixepoch', (_arg) => now / 1000)
    const migrations = new URL('../migrations/', import.meta.url)
    for (const file of readdirSync(migrations)
      .filter((f) => f.endsWith('.sql'))
      .sort())
      db.exec(readFileSync(new URL(file, migrations), 'utf8'))
    assert.deepEqual({ ...db.prepare(snapshotSQL).get() }, empty(now))
    function add(id: string, age: number, plan = '', status = 'none', until = 0, cancel = 0) {
      db.prepare("INSERT INTO workspaces VALUES(?, 'private-data',?,0)").run(id, id)
      if (id === 'internal') return
      db.prepare(
        `INSERT INTO members(workspace,profile,trial_end,joined,plan,subscription,status,paid_until,cancel_end)
        VALUES(?,'private-data',?,?,?,?,?,?,?)`,
      ).run(
        id,
        now - (age - 7) * day,
        now - age * day,
        plan,
        plan ? id : null,
        status,
        now + until * day,
        cancel,
      )
    }
    add('internal', 12)
    add('operator-qa', 1)
    db.exec("UPDATE members SET source_post='internal:checkout-qa' WHERE workspace='operator-qa'")
    add('trial', 6)
    add('pay', 7, 'Team', 'active', 7)
    // Never suppress actual subscriptions, even when the acquisition tag is internal.
    db.exec("UPDATE members SET source_post='internal:checkout-qa' WHERE workspace='pay'")
    add('lost', 28, 'Solo', 'canceled', -3)
    add('cancel', 35, 'Agent', 'active', 8, 1)
    add('due', 10, 'Team', 'past_due', 2)
    add('expired', 30, 'Solo', 'active', 0)
    add('unmatched', 31, 'Other', 'active', 1)
    db.exec(`
      UPDATE members SET checkout_id='waiting',checkout_until=9999999999999 WHERE workspace='trial';
      INSERT INTO posts (id,workspace,channel,content,due,status,next_try,updated,created,destination,revenue_cents)
      VALUES('p','pay','x','private-data',0,'sent',0,0,0,'https://example.org',12345000),
            ('q','pay','x','private-data',0,'done',0,0,0,'https://example.org',333300),
            ('r','lost','x','private-data',0,'sent',0,0,0,'',99),
            ('s','due','x','private-data',0,'draft',0,0,0,'https://example.org',99);
      INSERT INTO support_requests VALUES('ct',NULL,'billing','private-data','private-data',0,NULL)
    `)
    const snapshot = db.prepare(snapshotSQL).get()
    const r = growthReport(snapshot)
    assert.deepEqual(
      [r.funnel.fresh, r.funnel.cohort, r.funnel.tracked, r.funnel.paid, r.funnel.both],
      [1, 3, 1, 1, 1],
    )
    assert.deepEqual(
      [r.risk.pending, r.risk.pastDue, r.risk.stale, r.risk.unmatched, r.risk.support],
      [1, 1, 1, 1, 1],
    )
    assert.deepEqual([r.mrr, r.atRiskMRR, r.coreMRR], [698, 499, 199])
    assert.equal(r.earned, null)
    assert.equal(r.gap, null)
    assert.doesNotMatch(JSON.stringify(r), /private-data|12345000/)
    assert.ok(r.actions.some((a) => a.includes('核对')))
  } finally {
    db.close()
  }
})

test('开年前从零倒推，基准曲线按公司定价复算，整户上取整后可覆盖目标', () => {
  const r = growthReport(empty())
  assert.equal(r.phase, 'before')
  assert.equal(r.gap, null)
  assert.equal(r.schedule.length, 12)
  assert.deepEqual(
    r.tiers.map((x) => x.price),
    Object.values(amounts).map((n) => n / 100),
  )
  assert.ok(Math.abs(r.scale * results[0].summary.revenue - 1_000_000) < 1e-6)
  assert.ok(r.forecast >= 1_000_000)
  assert.equal(r.schedule[0].newSales, 34)
  assert.equal(r.schedule[0].visits, 3400)
  assert.equal(r.schedule[0].trials, 340)
  assert.equal(r.schedule[0].activations, 162)
  assert.ok(r.schedule.every((x) => x.byTier.every(Number.isInteger)))
})

test('年中缺少已核对收入时显示未知，填入金额后不重复累计历史收入，约束不足必须提示', () => {
  const trial = growthReport(demo)
  const r = growthReport(demo, { earned: 153129, budget: 1000, sales: 120, support: 120 })
  assert.equal(trial.gap, null)
  assert.equal(r.gap, 846871)
  assert.equal(r.phase, 'during')
  assert.equal(r.schedule.length, 6)
  assert.ok(r.acquisition < trial.acquisition)
  assert.ok(r.forecast + 153129 >= 1_000_000)
  assert.ok(r.schedule[0].joinFraction > 0 && r.schedule[0].joinFraction < 1)
  assert.deepEqual(
    r.limits.map((x) => x.exceeded),
    [true, true, true],
  )
  assert.ok(r.actions.some((a) => a.includes('暂停')))
})

test('存量可覆盖缺口时不再倒推出新增，也不宣称已达标', () => {
  const r = growthReport(demo, { earned: 999999.99 })
  assert.equal(r.gap, 0.01)
  assert.equal(r.scale, 0)
  assert.equal(r.acquisition, 0)
  assert.equal(r.phase, 'during')
  assert.ok(r.forecast > 0)
})

test('年底只剩 7 天时保留续订测算，报告售前窗口不足。跨年后停止推演', () => {
  const dec = growthReport({ ...demo, asOf: Date.UTC(2027, 11, 25) }, { earned: 10000 })
  assert.equal(dec.scale, null)
  assert.equal(dec.schedule[0].newSales, 0)
  assert.ok(dec.forecast > 0)
  assert.ok(dec.actions.some((a) => a.includes('窗口')))
  const after = empty(Date.UTC(2028, 0, 1))
  assert.equal(growthReport(after).phase, 'closed')
  assert.equal(growthReport(after).schedule.length, 0)
  assert.equal(growthReport(after, { earned: 1_000_000 }).phase, 'reached')
  assert.equal(growthReport(demo, { earned: 1_010_000 }).gap, 0)
  assert.equal(growthReport(demo, { earned: 1_010_000 }).acquisition, 0)
})

test('拒绝负预算、非数字收入、开年前虚构收入和不完整快照', () => {
  for (const input of [
    { earned: NaN },
    { earned: -1 },
    { budget: -0.01 },
    { support: Infinity },
    { sales: -1 },
  ])
    assert.throws(() => growthReport(demo, input))
  assert.throws(() => growthReport(empty(), { earned: 100 }))
  assert.throws(() => growthReport({}))
})

test('命令行演练仅用合成数据，非法参数和冲突模式不触发远程连接', () => {
  function run(...argv: string[]) {
    return execFileSync(process.execPath, ['scripts/growth.mjs', '--demo', ...argv], {
      encoding: 'utf8',
      stdio: 'pipe',
    })
  }
  const data = JSON.parse(run('--json', '--earned=153129'))
  assert.equal(data.source, '演示')
  assert.equal(data.gap, 846871)
  assert.match(run(), /尚未核对/)
  for (const arg of ['--local', '--budget=', '--earned=123.999', '--sales=oops', '--support=-1'])
    assert.throws(() => run(arg))
})
