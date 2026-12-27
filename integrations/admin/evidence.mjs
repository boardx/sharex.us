import { readFileSync } from 'node:fs'
import { snapshot } from './adapter.mjs'
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const noon = JSON.parse(read('output/m6/20261227-noon.json'))
const growth = read('.local/ops/m6/growth.log')
const tickets = growth.includes('生产 D1 · 2026-12-27T03:59:03.000Z')
  ? growth.match(/未结工单 (\d+)。/)?.[1]
  : undefined
export const history = snapshot({
  project_id: noon.project,
  observed: noon.observed,
  health200: noon.health200,
  counts: noon.counts,
  openTickets: tickets === undefined ? null : Number(tickets),
})
