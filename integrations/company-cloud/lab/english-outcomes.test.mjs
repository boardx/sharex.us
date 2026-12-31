// Synthetic English briefs. Run the same builder and local-file recovery as the planner.
import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPlan, loadPlan, handoff } from '../public/workbook.mjs'

const brief = 'Our consulting team helps software teams price their products.'
function build(goal, description = brief, overrides = {}) {
  return buildPlan({
    lang: 'en',
    url: 'https://example.org',
    brief: description,
    goal,
    channels: ['website', 'linkedin', 'wechat', 'xiaohongshu'],
    ...overrides,
  })
}

function consistent(p, type, target, cta, metric) {
  assert.equal(p.goalType, type)
  assert.equal(p.measurement.target, target)
  assert.equal(p.measurement.value, null)
  assert.equal(p.measurement.qualityValue, null)
  assert.equal(p.strategy.cta, cta)
  assert.match(p.measurement.metric, metric)
  for (const day of [7, 14, 27]) assert.ok(p.schedule[day - 1].task.includes(p.measurement.metric))
  for (const day of [10, 18]) assert.ok(p.schedule[day - 1].task.includes(cta))
  for (const day of [21, 28]) assert.ok(p.schedule[day - 1].task.includes(p.measurement.quality))
  for (const draft of p.drafts.slice(0, 3)) assert.ok(draft.body.includes(cta))
  assert.ok(handoff(p).includes(p.measurement.metric))
  const reopened = loadPlan(JSON.stringify(p))
  assert.deepEqual(reopened.measurement, p.measurement)
  assert.deepEqual(reopened.strategy, p.strategy)
}

test('EN03 · free registrations count signups, not inquiries, purchases or trial starts', () => {
  for (const goal of [
    'Get 50 free registrations in 30 days',
    'Gain 50 new free registrations',
    'Reach 50 free sign-ups',
  ]) {
    const p = build(goal, 'We host a virtual event about customer research.')
    consistent(p, 'trial', 50, 'Sign up', /confirmed registrations/i)
    assert.doesNotMatch(p.schedule.map((d) => d.task).join(' '), /trial|demo bookings/i)
    assert.ok(p.measurement.checkpoint.includes('12 by day 7'))
  }
  const trial = build('Start 10 free trials')
  consistent(trial, 'trial', 10, 'Start a trial', /trial workspaces/i)
  assert.equal(build('Get 3–5 free registrations').measurement.target, null)
  assert.equal(build('Get 10.5 free registrations').measurement.target, null)
  assert.equal(build('Get 3 paid registrations').goalType, 'purchase')
})

test('EN03 · a service for software teams keeps consultation language from the headline through delivery', () => {
  for (const [goal, n, cta] of [
    ['Book 10 discovery calls', 10, 'Book a discovery call'],
    ['Book 8 consultations in 30 days', 8, 'Book a consultation'],
    ['Schedule 3 strategy calls', 3, 'Book a strategy call'],
  ]) {
    const p = build(goal)
    consistent(p, 'booking', n, cta, /confirmed (?:discovery calls|consultations|strategy calls)/i)
    assert.equal(p.segment, 'service')
    assert.equal(p.strategy.audience, 'software teams')
    assert.match(p.strategy.evidence, /deliverable/)
    assert.match(p.experiment.a, /first conversation/)
    assert.doesNotMatch(handoff(p), /demo|trial terms|first saved result|setup step/i)
  }
  const demo = build('Book 6 product demos', 'Our software helps consulting teams share project notes.')
  assert.equal(demo.segment, 'saas')
  assert.equal(demo.strategy.audience, 'consulting teams')
  consistent(demo, 'booking', 6, 'Request a demo', /demo bookings/i)
  assert.equal(build('Book 6 demos, not 10 discovery calls').measurement.target, 6)
  assert.equal(build('Convert 5 discovery calls into 2 paid orders').goalType, 'purchase')
  assert.equal(
    build('Get 12 signups', 'We provide product updates for team leads.').strategy.audience,
    'team leads',
  )
  assert.equal(
    build('Get 12 signups', 'We make software for marketers to help designers.').strategy.audience,
    'marketers',
  )
  assert.equal(
    build('Get 12 signups', brief, { audience: 'Pricing directors' }).strategy.audience,
    'Pricing directors',
  )
})

test('EN04 · email consent and subscriptions have distinct evidence requirements', () => {
  const product = 'We provide weekly product updates for team leads.'
  for (const goal of [
    'Get 10 email subscribers',
    'Get 10 email subscribers to our launch list',
    'Get 10 new email sign-ups in 30 days',
    'Get 10 free e-mail subscriptions',
    'Get 10 email subscribers, not 2 paid customers',
  ]) {
    const p = build(goal, product)
    consistent(p, 'interest', 10, 'Subscribe to email updates', /confirmed email subscriptions/i)
    assert.match(p.measurement.source, /opt-ins/)
    assert.match(p.measurement.quality, /opt-outs/)
    assert.doesNotMatch(p.schedule.map((d) => d.task).join(' '), /trial|paid orders|refund|renewal/i)
    assert.ok(p.schedule[25].task.includes('unsubscribe'))
  }
  const excluded = build('Do not count 10 email subscribers', product)
  assert.equal(excluded.measurement.target, null)
  assert.doesNotMatch(excluded.measurement.metric, /paid/i)
  const paid = build('Get 4 paid newsletter subscribers', product)
  consistent(paid, 'purchase', 4, 'Review the offer', /paid subscriptions/i)
  assert.doesNotMatch(paid.strategy.cta, /subscribe to email/i)
  assert.match(paid.measurement.source, /payment/i)
  const outgoing = build('Convert 8 email subscribers into 3 paid customers', product)
  consistent(outgoing, 'purchase', 3, 'Review the offer', /first-time paying customers/i)
  const reversed = build('Convert 12 paid customers into 3 email subscribers', product)
  consistent(reversed, 'interest', 3, 'Subscribe to email updates', /confirmed email subscriptions/i)
})

test('EN04 · count first-time paying customers once, not once per order', () => {
  const product = 'Our software helps sales teams plan follow-ups.'
  for (const [goal, n] of [
    ['Get our first paying customer', 1],
    ['Win our first paying customer to fund development', 1],
    ['Find the first paid customer in 30 days', 1],
    ['Win our first 3 paying customers in 30 days', 3],
    ['Get 3 first paid customers', 3],
    ['Get 3 first-time paying customers', 3],
    ['Acquire 3 new paying customers, not email subscribers', 3],
  ]) {
    const p = build(goal, product)
    consistent(p, 'purchase', n, 'Review the offer', /first-time paying customers/i)
    assert.match(p.measurement.source, /once/)
    assert.match(p.measurement.source, /payment/)
    assert.match(p.measurement.quality, /refunds/)
    assert.doesNotMatch(p.schedule.map((d) => d.task).join(' '), /paid orders|fulfilled orders|trial terms/i)
  }
  assert.equal(build('Get our first paid customers').measurement.target, null)
  assert.equal(build('Win 2–4 paying customers').measurement.target, null)
  assert.equal(build('Get 2.5 paying customers').measurement.target, null)
  assert.equal(build('Get 5 paid orders').measurement.metric, 'Verified first paid orders')
  assert.equal(build('Get 7 annual renewals from paying customers').goalType, 'return')
})

test('EN03 · creative work for software founders is about the deliverable, not software setup', () => {
  const brief = 'We turn screen recordings into short launch films for solo software founders.'
  const p = build('Book 10 discovery calls', brief, { channels: ['linkedin'], noSite: true })
  assert.equal(p.segment, 'studio')
  assert.equal(p.drafts[0].title, 'Turn screen recordings into short launch films')
  assert.match(p.drafts[0].body, /one scene/)
  assert.ok(p.drafts[0].body.includes(brief))
  assert.doesNotMatch(p.drafts[0].body, /setup step|first run|workflow|https?:/i)
  assert.equal(p.strategy.cta, 'Book a discovery call')
  assert.equal(
    build('Start 10 free trials', 'Our software turns screen recordings into videos.').segment,
    'saas',
  )
  assert.equal(loadPlan(JSON.stringify(p)).drafts[0].title, p.drafts[0].title)
})
