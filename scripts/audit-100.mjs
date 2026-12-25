// Automated completeness & integrity verifier for the 100-round $1M/yr GTM iteration program.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { channels } from '../src/channels.ts'
import { personas, playbooks, experimentAngles } from '../src/playbooks.ts'
import { amounts, annualAmounts } from '../src/shared.ts'
import { results } from './forecast.mjs'

const root = resolve(import.meta.dirname, '..')
const docPath = resolve(root, 'docs/iterations-100.md')
assert.ok(existsSync(docPath), 'Missing docs/iterations-100.md')

const doc = readFileSync(docPath, 'utf8')
const expectedCycle = ['用户画像', 'GTM', '产品', '商业模式', '可用性']
const rows = [
  ...doc.matchAll(/^\|\s*(R\d{3})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/gmu),
]

assert.equal(rows.length, 100, `Expected exactly 100 iteration rounds, found ${rows.length}`)

const subDimensions = new Set()
const counts = Object.fromEntries(expectedCycle.map((k) => [k, 0]))
const referencedFiles = new Set()

rows.forEach((match, index) => {
  const [, id, pillar, subDimension, lever, filesCell] = match
  const expectedId = 'R' + String(index + 1).padStart(3, '0')
  assert.equal(id, expectedId, `Out-of-order round at index ${index}: expected ${expectedId}, got ${id}`)

  const expectedPillar = expectedCycle[index % 5]
  assert.equal(pillar, expectedPillar, `${id}: expected alternating pillar ${expectedPillar}, got ${pillar}`)
  counts[pillar]++

  assert.ok(subDimension.length >= 6, `${id}: sub-dimension too short`)
  assert.ok(!subDimensions.has(subDimension), `${id}: duplicate sub-dimension "${subDimension}"`)
  subDimensions.add(subDimension)

  assert.ok(lever.length >= 12, `${id}: revenue lever description too short`)

  const paths = [...filesCell.matchAll(/`([^`]+)`/g)].map((m) => m[1])
  assert.ok(paths.length >= 1, `${id}: must cite at least one concrete repository file`)
  for (const rel of paths) {
    const full = resolve(root, rel)
    assert.ok(existsSync(full), `${id}: referenced file does not exist: ${rel}`)
    referencedFiles.add(rel)
  }
})

for (const pillar of expectedCycle) {
  assert.equal(counts[pillar], 20, `Expected 20 rounds for ${pillar}, found ${counts[pillar]}`)
}
assert.equal(subDimensions.size, 100, 'All 100 sub-dimensions must be unique')

// Verify ICP personas, GTM playbooks, and experiment angles.
assert.equal(personas.length, 4, 'Expected 4 distinct ICP personas')
assert.equal(new Set(personas.map((p) => p.id)).size, 4)
assert.equal(playbooks.length, 8, 'Expected 8 distinct GTM playbooks')
assert.equal(new Set(playbooks.map((p) => p.id)).size, 8)
assert.ok(experimentAngles.length >= 4)
for (const pb of playbooks) {
  assert.ok(pb.channels.length >= 1 && pb.channels.length <= 6)
  for (const ch of pb.channels) {
    assert.ok(
      channels.some((c) => c.id === ch),
      `Playbook ${pb.id} references unknown channel ${ch}`,
    )
  }
}

// Verify pricing contract parity (annual = 10x monthly = save 2 months).
for (const plan of ['Solo', 'Team', 'Agent']) {
  assert.equal(annualAmounts[plan], amounts[plan] * 10, `${plan} annual pricing must equal 10x monthly`)
}

// Verify OpenAPI 3.1 contract parity with src/channels.ts and GET /api/report filters.
const openapi = JSON.parse(readFileSync(resolve(root, 'public/openapi.json'), 'utf8'))
const apiChannels = openapi.components.schemas.Channel.enum
const apiLimits = openapi.components.schemas.Channel['x-character-limits']
assert.deepEqual([...apiChannels].sort(), channels.map((c) => c.id).sort())
for (const c of channels) {
  assert.equal(apiLimits[c.id], c.limit, `OpenAPI character limit mismatch for ${c.id}`)
}
const reportParams = (openapi.paths['/api/report'].get.parameters ?? []).map((p) => p.name)
assert.deepEqual(reportParams.sort(), ['campaign', 'channel', 'status'])

// Verify Wrangler observability configuration (Logs + Traces enabled, query strings redacted).
for (const cfgFile of ['wrangler.jsonc', 'wrangler.local.json']) {
  const cfg = JSON.parse(readFileSync(resolve(root, cfgFile), 'utf8'))
  assert.equal(cfg.observability?.enabled, true, `${cfgFile}: observability.enabled must be true`)
  assert.equal(cfg.observability?.redact_query_string, true, `${cfgFile}: redact_query_string must be true`)
  assert.equal(
    cfg.observability?.traces?.enabled,
    true,
    `${cfgFile}: observability.traces.enabled must be true`,
  )
}

// Verify financial model paths to $1,000,000+/yr subscription revenue.
assert.equal(results.length, 10, 'Expected 10 financial scenarios')
const millionPaths = results.filter((r) => r.summary.revenue >= 1_000_000 && r.summary.operating > 0)
assert.ok(
  millionPaths.length >= 6,
  `Expected at least 6 profitable $1M+/yr scenarios (including stress test), got ${millionPaths.length}`,
)

console.log(
  JSON.stringify(
    {
      ok: true,
      roundsVerified: rows.length,
      pillars: counts,
      uniqueSubDimensions: subDimensions.size,
      referencedFilesVerified: referencedFiles.size,
      personas: personas.length,
      playbooks: playbooks.length,
      profitableMillionDollarScenarios: millionPaths.map((r) => ({
        name: r.scenario.name,
        revenue: Math.round(r.summary.revenue),
        operatingSurplus: Math.round(r.summary.operating),
        maxCashGap: Math.round(r.summary.maxCashGap),
      })),
    },
    null,
    2,
  ),
)
