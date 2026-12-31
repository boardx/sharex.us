import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { auditSite, buildGrowth, growthFiles, growthFromFiles, renderLanding } from './growth.mjs'

const nowMs = Date.parse('2027-01-02T00:00:00Z')
const snapshot = Object.freeze({
  asOf: '2027-01-01T23:00:00Z',
  mode: 'simulation',
  requests: 900,
  clicks: 10,
  signups: 3,
  siteSignups: 0,
  trials: 3,
  drafts: 0,
  paid: 0,
})
const run = (focus, extra = {}, id = focus + '-1') =>
  buildGrowth({
    snapshot: { ...snapshot, ...extra },
    strategy: { focus, experiment: { id } },
    nowMs,
  })

test('audit real public templates and dry-run the guide patch in memory only', async () => {
  const path = new URL('../../public/llms.txt', import.meta.url)
  const before = await readFile(path, 'utf8')
  const { audit } = await run('acquisition')
  assert.equal(audit.scope, 'local-public-source')
  assert.equal(audit.checked, audit.checks.length)
  assert.ok(audit.passed > 0)
  assert.equal(audit.passed + audit.issues.length, audit.checked)
  assert.equal(audit.afterProposal.changed, audit.proposedGuideLines.length)
  assert.equal(audit.afterProposal.applied, false)
  for (const line of audit.proposedGuideLines) {
    assert.match(line, /^- \[.+\]\(https:\/\/sharex\.us\/[a-z-]+\)$/)
    assert.equal(before.includes(line), false)
  }
  assert.equal(await readFile(path, 'utf8'), before)
  assert.equal(audit.searchRank, null)
  assert.equal(audit.aiCitations, null)
})

test('missing source and broken canonical links do not become recommendations', () => {
  const files = {
    'en.html':
      '<title>ShareX</title><link rel="canonical" href="https://incorrect.invalid/en"><h1>x</h1><h1>y</h1>',
  }
  const a = auditSite(files)
  for (const id of ['canonical', 'heading', 'description', 'source-link', 'sitemap', 'alternate-en']) {
    assert.ok(
      a.issues.some((c) => c.id === id && c.path === '/en'),
      id,
    )
  }
  assert.deepEqual(a.proposedGuideLines, [])
  assert.equal(auditSite({}).passed, 0)
  assert.equal(JSON.stringify(a).includes('incorrect.invalid'), false)
})

test('six operating stages produce different drafts, matched bilingual buttons and KPIs', async () => {
  const ids = new Set(),
    metrics = new Set()
  for (const focus of ['acquisition', 'activation', 'checkout', 'delivery', 'retention', 'reconcile']) {
    const g = await run(focus)
    assert.equal(g.focus, focus)
    assert.equal(g.published, false)
    ids.add(g.experiment.id)
    metrics.add(g.experiment.metric)
    for (const [i, locale] of ['en', 'zh'].entries()) {
      const d = g.drafts[i]
      if (focus === 'checkout') {
        assert.match(JSON.stringify(d), /39.*199.*MCP.*API.*Platform/)
        assert.doesNotMatch(JSON.stringify(d), /499/)
      }
      assert.equal(d.locale, locale)
      assert.equal(d.steps.length, 3)
      assert.notEqual(d.control, d.cta)
      assert.deepEqual(
        g.experiment.variants.map((arm) => arm[locale]),
        [d.control, d.cta],
      )
    }
    if (focus === 'reconcile') assert.equal(g.experiment.status, 'paused')
    else {
      const other = await run(focus, {}, focus + '-2')
      assert.notEqual(other.experiment.id, g.experiment.id)
      assert.deepEqual(other.experiment.variants[0], g.experiment.variants[0])
      assert.notDeepEqual(other.experiment.variants[1], g.experiment.variants[1])
    }
  }
  assert.equal(ids.size, 6)
  assert.equal(metrics.size, 6)
})

test('stale data, unknowns and events never create inferred customers or experimental lift', async () => {
  const g = await run('activation', { mode: 'historical', asOf: '2026-12-01T14:00:00Z', clicks: -1 })
  assert.equal(g.attribution.linkRequests, null)
  assert.equal(g.attribution.siteSignups, 0)
  assert.equal(g.attribution.signups, 3)
  assert.equal(g.attribution.uniqueVisitors, null)
  assert.equal(g.attribution.conversionRate, null)
  for (const reason of ['not-live', 'source-time-unconfirmed', 'incomplete-attribution'])
    assert.ok(g.experiment.blockers.includes(reason))
  assert.equal(g.experiment.winner, null)
  assert.equal(g.experiment.assigned, null)
  const live = await run('acquisition', { mode: 'live', signups: 100, siteSignups: 100 })
  assert.equal(live.experiment.winner, null)
  assert.equal(live.published, false)
  assert.ok(live.experiment.blockers.includes('no-approved-arm-aggregates'))
})

test('only allowlisted fields reach static output, and review HTML has no external action', async (t) => {
  const trap = t.mock.method(globalThis, 'fetch', () => {
    throw Error('network forbidden')
  })
  const g = await run('__proto__', { raw: 'private-fixture', asOf: 'invalid' }, 'private-fixture')
  assert.equal(g.focus, 'reconcile')
  assert.equal(g.sourceAsOf, null)
  assert.equal(JSON.stringify(g).includes('private-fixture'), false)
  g.drafts[0].headline = '<img src=x onerror=alert(1)>'
  const html = renderLanding(g)
  assert.match(html, /&lt;img src=x/)
  assert.match(html, /default-src 'none'/)
  assert.match(html, /noindex,nofollow/)
  assert.doesNotMatch(html, /<(img|form|a|script|iframe|video|link)\b|url\s*\(|@import/i)
  assert.equal(trap.mock.callCount(), 0)
})

test('supplied public files and local adapter agree; strategy stop overrides eligible copy', async () => {
  const input = Object.fromEntries(
    await Promise.all(
      growthFiles.map(async (name) => [
        name,
        await readFile(new URL('../../public/' + name, import.meta.url), 'utf8'),
      ]),
    ),
  )
  const options = {
    snapshot,
    strategy: { focus: 'activation', constraints: { pauseExperiment: true } },
    nowMs,
  }
  const plan = growthFromFiles({ ...input, unlisted: 'not-for-review' }, options)
  assert.deepEqual(plan, await buildGrowth(options))
  assert.equal(plan.experiment.status, 'paused')
  assert.ok(plan.experiment.blockers.includes('review-only'))
  assert.equal(plan.experiment.winner, null)
})
