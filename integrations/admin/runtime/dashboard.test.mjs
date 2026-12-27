import test from 'node:test'
import assert from 'node:assert/strict'
import { dashboard } from './dashboard.mjs'
const input = {
  project_id: 'sharex',
  observed: '2026-12-27T04:34:00Z',
  health200: 15,
  counts: { page_requests: 16, signup_link_requests: 1, site_signups: 0, all_signups: 0, all_paid: 0 },
  ops: { web: 2, mail: 3, done: 30, working: 20 },
  plans: { solo: 2, team: 1, agent: 0 },
  days: [{ day: 20814, requests: 7 }],
}
const render = (patch = {}) => dashboard({ ...input, ...patch }, '2026-12-27 04:34', 'fixture')
const html = render()
const checks = [
  ['time-scaled traffic', '12:34', '442.44'],
  ['event and workspace funnel', 'Signup clicks', 'Site signups'],
  ['first customer action', 'without a trial', 'Review release decision'],
  ['service health', '15/15', 'HTTP checks'],
  ['activation', 'From website', 'With content'],
  ['membership', '7 days', 'Scheduled cancellations'],
  ['daily usage', '12-27', 'Template previews'],
  ['directional conversion', '6.3%', '0.0%'],
  ['owned publishing', 'Scheduled', 'Connected channels'],
  ['MRR excludes GMV', '$277', 'List price only'],
  ['cash vs delivery', 'Verified cash', 'Reconciliation needed'],
  ['annual scenario', '1,000,000', 'plan2'],
  ['task denominator', '30%', '50%'],
  ['agent evidence', 'Human interventions', 'Verified model calls'],
  ['support separation', 'Open website tickets', 'Qualified inquiries'],
  ['consent', 'Unsubscribed', 'Disabled'],
  ['account usage', '548.46k', '11.03%'],
  ['unknown economics', 'Billed costs', 'Net contribution'],
  ['decision milestones', '01/24', '03/25'],
  ['audit and provenance', 'Live collection', 'five minutes'],
]
for (const [i, [title, ...expected]] of checks.entries())
  test('Round ' + (i + 1) + ' · ' + title, () => {
    const section = html.split('data-round="' + (i + 1) + '"')[1].split('</section>')[0]
    for (const label of expected) assert.ok(section.includes(label), title + ' missing ' + label)
    assert.ok(section.includes('lang="zh"'))
  })
test('no unsafe text or invented next step for a paid workspace', () => {
  assert.throws(() => render({ ops: { web: '<script>' } }))
  assert.ok(render({ counts: { all_paid: 1, all_signups: 1 } }).includes('Reconcile the first invoice'))
  assert.ok(render({ observed: '2026-12-30T00:00Z' }).includes('No comparable snapshot'))
})
