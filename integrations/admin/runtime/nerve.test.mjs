import test from 'node:test'
import assert from 'node:assert/strict'
import { groupsFor, readSummary } from './nerve.mjs'
import { keys } from '../foundation/v2/contract.mjs'
const now = Date.now() - 1000
const input = {
  project_id: 'sharex',
  observed: new Date(now).toISOString(),
  metrics: { requests: 35, registered: 2, paid: 1, heartbeatAgeSec: 1, tasks: 0, completed: 0 },
  raw: 'private',
}
test('only approved metrics, no small cohorts or internal data', () => {
  const [g] = groupsFor(input, now)
  assert.deepEqual(Object.keys(g), ['source', 'observed', 'metrics'])
  assert.equal(g.metrics.requests, 35)
  assert.equal(g.metrics.registered, null)
  assert.equal(g.metrics.heartbeatAgeSec, 1)
  assert.equal(g.metrics.tasks, 0)
  assert.equal(g.metrics.subscriptions, null)
  assert.ok(Object.keys(g.metrics).every((k) => keys.includes(k) && !/Cents|used|quota|remaining/.test(k)))
  assert.doesNotMatch(JSON.stringify(g), /private|plans|all_paid|raw/)
})
test('unchanged observation cannot regain freshness, unavailable DB returns no groups', async () => {
  assert.deepEqual(groupsFor(input, now + 300000), [])
  assert.deepEqual(groupsFor(input, now - 1), [])
  assert.throws(() => groupsFor({ ...input, project_id: 'other' }, now))
  assert.deepEqual(
    await readSummary({
      prepare() {
        throw Error('private')
      },
    }),
    { v: 1, project_id: 'sharex', groups: [] },
  )
})
