// All scenarios below use invented budgets and timings. No external services.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mountSavings, savings } from './return.mjs'
const solo = { daily: 8, planPrice: 39, days: 20, minutes: 20, hourly: 30 }
const full = { ...solo, setup: 50, extras: 10, budget: 60 }

test('R05 · the daily threshold uses active days rather than a full 30-day month', () => {
  const r = savings(solo)
  assert.equal(r.monthlyValue, 200)
  assert.equal(r.feeMinutes, 3.9)
  assert.equal(r.feeNet, 161)
  assert.equal(r.firstNet, null)
  assert.equal(r.regularNet, null)
  assert.equal(savings({ ...solo, days: 4 }).feeMinutes, 19.5)
  assert.equal(savings({ ...solo, days: 3, hourly: 17 }).feeMinutes, 45.89)
})
test('R05 · explicit zero, lost review time and exact break-even remain distinct', () => {
  assert.equal(savings({ ...solo, hourly: 0 }).feeMinutes, null)
  assert.equal(savings({ ...solo, hourly: 0 }).feeNet, -39)
  assert.equal(savings({ ...solo, minutes: -7.5 }).feeNet, -114)
  assert.equal(savings({ ...solo, minutes: 3.9 }).feeNet, 0)
})
test('R05 · missing, invalid or unquoted figures never become free service or savings', () => {
  for (const patch of [
    { days: 0 },
    { days: 32 },
    { days: 1.25 },
    { minutes: NaN },
    { minutes: '' },
    { minutes: 1441 },
    { hourly: -1 },
    { daily: null },
    { daily: -5 },
    { planPrice: null },
    { planPrice: Infinity },
    { planPrice: '39' },
  ])
    assert.equal(savings({ ...solo, ...patch }).feeNet, null)
  assert.ok(Object.values(savings({})).every((v) => v === null))
})
test('R06 · a viable monthly fee can exceed a first-month cap after setup', () => {
  const r = savings(full)
  assert.deepEqual([r.firstCost, r.regularCost], [99, 49])
  assert.deepEqual([r.firstNet, r.regularNet], [101, 151])
  assert.deepEqual([r.firstMinutes, r.regularMinutes], [9.9, 4.9])
  assert.equal(r.firstBudgetFits, false)
  assert.equal(r.budgetFits, true)
  assert.equal(r.stressFirstNet, 1)
})
test('R06 · missing setup, other costs and budget are not treated as zero', () => {
  const r = savings({ ...full, setup: null, budget: null })
  assert.equal(r.regularNet, 151)
  for (const key of [
    'firstNet',
    'firstCost',
    'firstMinutes',
    'firstBudgetFits',
    'budgetFits',
    'stressFirstNet',
  ])
    assert.equal(r[key], null)
  const missing = savings({ ...full, extras: null })
  assert.equal(missing.budgetFits, null)
  assert.equal(missing.regularNet, null)
  assert.equal(missing.firstNet, null)
  assert.equal(savings({ ...full, extras: 0, setup: 0, budget: 39 }).firstBudgetFits, true)
  assert.equal(savings({ ...full, extras: 0, setup: 0, budget: 0 }).firstBudgetFits, false)
})
test('R06 · stress case does not improve losses, counts overhead once, and compares cents', () => {
  const r = savings({ ...full, minutes: -7 })
  assert.equal(r.stressFirstNet, -169)
  assert.equal(r.stressFirstNet, r.firstNet)
  const tight = savings({ ...full, extras: 10.01, setup: 0.02, budget: 49.02 })
  assert.equal(tight.regularNet, 150.99)
  assert.equal(tight.firstNet, 150.97)
  assert.equal(tight.firstBudgetFits, false)
  assert.equal(tight.budgetFits, true)
  assert.equal(savings({ ...full, extras: 10.01, setup: 0.02, budget: 49.03 }).firstBudgetFits, true)
})

// Minimal native-control fixture for the local event wiring. Browser evidence is collected separately.
function controls(round, lang) {
  const all = []
  const make = (tag) => {
    const element = {
      tag,
      ownerDocument: { createElement: make },
      dataset: {},
      validity: {},
      value: '',
      append() {},
      replaceChildren() {},
      setAttribute(k, v) {
        this[k] = v
      },
      addEventListener(k, fn) {
        this[k] = fn
      },
    }
    all.push(element)
    return element
  }
  const price = { daily: 8, planPrice: 39 }
  const refresh = mountSavings(make('section'), { lang, round, getPrice: () => price })
  const field = (name) => all.find((n) => n.dataset.return === name)
  const set = (name, v) => {
    const f = field(name)
    f.value = v === null ? '' : String(v)
    f.valueAsNumber = v
    f.input()
  }
  const fill = (r) => {
    for (const [k, v] of Object.entries(r)) if (field(k)) set(k, v)
  }
  const result = (name) => all.find((n) => n.dataset.returnResult === name)?.textContent
  const advice = () => all.find((n) => n.role === 'status').textContent
  const confirm = all.find((n) => n.dataset.returnCheck === 'measured')
  return { set, fill, result, advice, field, confirm, price, refresh }
}
test('R05 · only the incremental time test appears, stale fees clear on quote changes', () => {
  const ui = controls(5, 'en')
  assert.equal(ui.field('setup'), undefined)
  ui.fill(solo)
  assert.equal(ui.result('feeMinutes'), '3.90')
  assert.equal(ui.result('feeNet'), '$161.00')
  ui.price.planPrice = null
  ui.refresh()
  assert.equal(ui.result('feeNet'), 'Unknown')
  ui.price.free = true
  ui.refresh()
  assert.match(ui.advice(), /free planner/)
})
test('R06 · English and Chinese recommendations require evidence and reset it after changes', () => {
  for (const lang of ['en', 'zh']) {
    const ui = controls(6, lang)
    ui.fill(full)
    assert.match(ui.advice(), /over budget|首月超预算/)
    ui.set('budget', 120)
    assert.match(ui.advice(), /assumptions|假设/)
    ui.confirm.checked = true
    ui.confirm.change()
    assert.match(ui.advice(), /pilot|试用/)
    ui.price.api = true
    ui.refresh()
    assert.equal(ui.confirm.checked, false)
    ui.confirm.checked = true
    ui.set('minutes', 19)
    assert.equal(ui.confirm.checked, false)
    assert.match(ui.advice(), /Half|减半/)
    ui.set('days', 35)
    assert.equal(ui.field('days')['aria-invalid'], 'true')
    assert.equal(ui.result('monthlyValue'), lang === 'en' ? 'Unknown' : '未知')
    ui.set('days', 20)
    ui.confirm.checked = true
    ui.price.planPrice = 199
    ui.refresh()
    assert.equal(ui.confirm.checked, false)
    assert.match(ui.advice(), /exceed|超预算/)
  }
})

test('R06 · an over-budget fee stops the decision even when extra costs are unknown', () => {
  const ui = controls(6, 'en')
  ui.set('budget', 30)
  assert.equal(ui.result('firstCost'), 'Unknown')
  assert.match(ui.advice(), /fee alone exceeds/)
})
