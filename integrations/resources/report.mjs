import { readFileSync } from 'node:fs'
import { inventory } from './ledger.mjs'
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const daily = JSON.parse(read('.local/ops/daily-20261227.json'))
const mail = JSON.parse(read('output/e2/result.json'))
if (mail.legs.length !== 2 || !mail.closedAt || mail.remaining !== 0 || mail.legs.some((x) => !x.readback))
  throw Error('incomplete E2')
const models = ['src/generate.ts', 'src/team/worker.ts'].map(
  (path) => read(path).match(/'(@cf\/[\w./-]+)'/)?.[1],
)
if (!models.every((m) => m === '@cf/qwen/qwen3.8-27b')) throw Error('review changed model configuration')
const outputs = read('.local/team-meeting.log')
  .split('\n')
  .filter((l) => l.trim().endsWith('Workers AI')).length
if (!outputs) throw Error('missing historical evidence')
const row = (counter, unit, value = null, source = 'missing', day = '2026-12-27') => ({
  project: 'sharex',
  counter,
  unit,
  value,
  source,
  basis: 'project',
  day,
})
const observations = inventory([
  row('sx.edge', 'requests'),
  row('sx.edge', 'cpu_ms'),
  row('sx.db', 'rows_read'),
  row('sx.db', 'rows_written'),
  row('sx.db', 'storage_bytes'),
  row('sx.ai', 'neurons'),
  row('sx.ai', 'team_outputs', outputs, 'internal_review', '2026-12-26'),
  row('sx.ai', 'guest_previews', daily.current.ai_previews, 'd1'),
  row('sx.mail', 'messages', mail.legs.length, 'internal_review'),
  row('sx.mail', 'readbacks', mail.legs.filter((l) => l.readback).length, 'internal_review'),
  row('sx.billing', 'first_paid_workspaces', daily.current.all_paid, 'd1'),
])
console.log(
  JSON.stringify(
    {
      project: 'sharex',
      scope: 'local historical evidence, not a central payload',
      asOf: daily.utc,
      exportEnabled: false,
      configuredModel: models[0],
      verifiedRuntimeModel: null,
      qualityScore: null,
      projectAllocation: null,
      actualCostUsd: null,
      creditReceivedUsd: null,
      creditAppliedUsd: null,
      expiry: null,
      region: null,
      observations,
    },
    null,
    2,
  ),
)
