// Synthetic checks for the read-only review panel. No credentials, persistent storage or network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectReview, confirmReview, reviewChecklist, compareChecklist } from './review.mjs'
import { buildPlan, presets, loadPlan } from '../company-cloud/public/workbook.mjs'
import { draftBlocker, handoffBlocker, checkDraft } from '../company-cloud/public/editor.mjs'

function mock(lang = 'en') {
  const plan = buildPlan({ ...presets(lang)[0], channels: ['website', 'linkedin', 'wechat', 'xiaohongshu'] })
  const checked = () => ({ facts: true, permission: true, checked: true })
  const session = { matches: () => true, reviews: plan.drafts.map(checked) }
  const editor = {
    session: () => session,
    buildPlan,
    draftBlocker,
    handoffBlocker,
    findingsFor: (plan, post) => checkDraft(post, plan.site, plan.workbook.input.brief),
  }
  return { plan, session, editor, checked }
}
test('R07 / both languages, equal-length substitutions, Unicode deltas and reopen', () => {
  for (const lang of ['en', 'zh']) {
    const { plan, editor } = mock(lang)
    const source = JSON.stringify(plan)
    const initial = inspectReview(plan, editor)
    assert(initial.ready)
    assert.equal(initial.rows.length, 4)
    assert(initial.rows.every((x) => !x.bodyChanged && !x.headlineChanged))
    assert.equal(JSON.stringify(plan), source)
    plan.drafts[1].body = '🚲' + plan.drafts[1].body
    plan.drafts[2].title = 'x' + plan.drafts[2].title.slice(1)
    const test = loadPlan(JSON.stringify(plan))
    const rows = inspectReview(test, { ...editor, session: () => undefined }).rows
    assert.equal(rows[1].bodyDelta, 1)
    assert.equal(rows[2].headlineDelta, 0)
    assert.equal(rows[2].headlineChanged, true)
    assert(rows.every((x) => !x.checked))
    assert.equal(confirmReview(test, { ...editor, session: () => undefined }), null)
  }
})
test('R07 / each original validation remains mandatory even against contradictory flags', () => {
  for (const change of ['permission', 'facts', 'checked']) {
    const { plan, editor, session } = mock()
    session.reviews[0][change] = false
    assert(!inspectReview(plan, editor).ready)
    assert.equal(confirmReview(plan, editor), null)
  }
  for (const marker of [
    'Guaranteed success.',
    'https://other.example/',
    'draft@example.org',
    'x'.repeat(4000),
  ]) {
    const { plan, editor } = mock()
    plan.drafts[1].body = marker
    const report = inspectReview(plan, editor)
    assert(!report.ready)
    assert(report.rows[1].flags > 0)
    assert(!JSON.stringify(report).includes(marker))
    assert.equal(confirmReview(plan, editor), null)
  }
})
test('R07 / fail closed on unknown channels or absent checking capabilities', () => {
  const { plan, editor } = mock()
  assert.equal(inspectReview(plan, {}), null)
  assert.equal(inspectReview(null, editor), null)
  assert.equal(confirmReview(plan, { ...editor, draftBlocker: () => true }), null)
  assert.equal(confirmReview(plan, { ...editor, handoffBlocker: () => true }), null)
  plan.drafts[1].channel = 'anything'
  assert.equal(inspectReview(plan, editor), null)
})
test('R08 / explicit confirmation required, checklist is anonymous and has no grant', async () => {
  const { plan, editor } = mock()
  assert.equal(await reviewChecklist(plan, editor, null), null)
  const token = confirmReview(plan, editor)
  const report = await reviewChecklist(plan, editor, token)
  assert.equal(report.approvalGranted, false)
  assert.equal(report.versions.length, 4)
  const text = JSON.stringify(report, null, 2)
  assert(!text.includes(plan.site))
  for (const p of plan.drafts) {
    assert(!text.includes(p.title))
    assert(!text.includes(p.body.split('\n')[0]))
  }
  assert(!text.includes(plan.workbook.input.brief))
  assert.doesNotMatch(text, /https?:|@|password|token|secret|example\.com/)
  assert(await compareChecklist(text, plan, editor, token))
  assert(!(await compareChecklist(text.replace('false', 'true'), plan, editor, token)))
  assert(!(await compareChecklist('x'.repeat(4097), plan, editor, token)))
})
test('R08 / edits, revocation, undo, replacement and mid-export changes invalidate handoff', async () => {
  const { plan, editor, session, checked } = mock()
  const first = confirmReview(plan, editor)
  const previous = JSON.stringify(await reviewChecklist(plan, editor, first), null, 2)
  assert(!first(structuredClone(plan)))
  session.reviews[0].checked = false
  assert(!first(plan))
  session.reviews[0] = checked()
  assert(!first(plan))
  const lock = confirmReview(plan, editor)
  const pending = reviewChecklist(plan, editor, lock)
  plan.drafts[0].title = 'z' + plan.drafts[0].title.slice(1)
  assert.equal(await pending, null)
  assert(!(await compareChecklist(previous, plan, editor, confirmReview(plan, editor))))
  const changed = confirmReview(plan, editor)
  // Undo uses a fresh editor review object, even if the same words reappear.
  session.reviews[0] = checked()
  assert(!changed(plan))
  session.matches = () => false
  assert.equal(confirmReview(plan, editor), null)
})
