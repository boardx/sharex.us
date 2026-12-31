import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { memberLimit, readCommerce } from './commerce.mjs'

const unavailable = { independentCustomers: null, verifiedCashCents: null, delivered: null }
function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const dir = new URL('../../migrations/', import.meta.url)
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    db.exec(readFileSync(new URL(f, dir), 'utf8'))
  const seen = []
  const binding = {
    prepare(sql) {
      seen.push(sql)
      return { first: () => db.prepare(sql).get() }
    },
  }
  let index = 0
  function member(changes = {}) {
    const i = ++index
    const row = {
      workspace: 'fixture-' + i,
      profile: '{}',
      joined: 1,
      trial_end: 2,
      first_paid_live: 1,
      first_paid_at: 3,
      first_paid_plan: 'Team',
      first_paid_cents: 19900,
      first_paid_invoice: 'receipt-' + i,
      status: 'active',
      plan: 'Team',
      subscription: 'subscription-' + i,
      paid_until: Date.UTC(2099, 0),
      ...changes,
    }
    db.prepare("INSERT INTO workspaces VALUES(?, 'synthetic', ?, 1)").run(row.workspace, 'dummy-' + i)
    db.prepare(
      'INSERT INTO members(' +
        Object.keys(row).join(',') +
        ') VALUES(' +
        Object.keys(row)
          .map(() => '?')
          .join(',') +
        ')',
    ).run(...Object.values(row))
  }
  return { db, binding, member, seen }
}
test('empty migrated membership table returns known zero counts and unknown commercial proof', async (t) => {
  const { db, binding, seen } = fixture(t)
  db.exec('PRAGMA query_only=ON')
  const r = await readCommerce(binding)
  assert.equal(seen.length, 1)
  assert.equal(new Date(r.asOf).toISOString(), r.asOf)
  assert.deepEqual(r, { state: 'ok', asOf: r.asOf, paid: 0, paidAndActive: 0, ...unavailable })
  assert.doesNotMatch(
    seen[0],
    /\b(profile|email|customer|workspace|posts|support_requests|events|join|insert|delete|update)\b/i,
  )
})
test('count paid workspaces separately from current access, including non-renewing active terms', async (t) => {
  const { member, db, binding } = fixture(t)
  member()
  member({ source_post: '6f98c362-2bfc-4da8-848e-b1e5ca1aa103', cancel_end: 1, plan: 'Agent' })
  member({ status: 'past_due' })
  member({ status: 'canceled' })
  member({ paid_until: 5 })
  member({ subscription: null })
  member({ plan: null })
  db.exec('PRAGMA query_only=ON')
  const result = await readCommerce(binding)
  assert.equal(result.paid, 7)
  assert.equal(result.paidAndActive, 2)
  assert.deepEqual(result, { state: 'ok', asOf: result.asOf, paid: 7, paidAndActive: 2, ...unavailable })
})
test('skip internal, test, partial, zero-value, future and malformed records even with active trial access', async (t) => {
  const { member, binding } = fixture(t)
  for (const invalid of [
    { first_paid_live: 0 },
    { first_paid_live: null },
    { first_paid_invoice: ' ' },
    { first_paid_invoice: null },
    { first_paid_at: 1, joined: 2 },
    { first_paid_at: Date.UTC(2099, 0) },
    { first_paid_cents: null },
    { first_paid_cents: 0 },
    { first_paid_cents: -1 },
    { first_paid_cents: 'bad' },
    { first_paid_plan: 'unknown' },
    { source_post: 'internal:checkout-qa' },
    { source_post: 'internal:owner' },
    { source_post: 'test:fixture' },
    { source_post: '-'.repeat(36) },
  ])
    member(invalid)
  const result = await readCommerce(binding)
  assert.deepEqual(result, { state: 'ok', asOf: result.asOf, paid: 0, paidAndActive: 0, ...unavailable })
})
test('the extra sentinel bounds the scan before filtering and discards truncated counts', async (t) => {
  const { member, db, binding, seen } = fixture(t)
  for (let i = 0; i < memberLimit; i++) member({ source_post: 'internal:checkout-qa' })
  assert.equal((await readCommerce(binding)).state, 'ok')
  for (let i = 0; i < 500; i++) member()
  let touched = 0
  db.function('count_read', (n) => {
    touched++
    return n
  })
  db.exec(`CREATE TEMP VIEW members AS SELECT count_read(first_paid_live) AS first_paid_live,
    first_paid_invoice,first_paid_plan,first_paid_cents,first_paid_at,joined,source_post,status,plan,
    subscription,paid_until FROM main.members`)
  db.exec('PRAGMA query_only=ON')
  const result = await readCommerce(binding)
  assert.equal(touched, memberLimit + 1)
  assert.equal(seen.length, 2)
  assert.equal(seen[0], seen[1])
  assert.deepEqual(result, {
    state: 'overflow',
    asOf: result.asOf,
    paid: null,
    paidAndActive: null,
    ...unavailable,
  })
})
test('missing binding, missing migration, driver error, malformed or impossible counts return unknown', async (t) => {
  const { db, binding } = fixture(t)
  db.exec('DROP TABLE members')
  const ok = { scanned: 1, paid: 1, current_paid: 1, observed: '2027-01-24T00:00:00.000Z' }
  const malformed = [
    null,
    { ...ok, paid: 2 },
    { ...ok, paid: 0 },
    { ...ok, scanned: '1' },
    { ...ok, observed: 'invalid' },
    { ...ok, current_paid: -1 },
  ].map((row) => ({ prepare: () => ({ first: () => row }) }))
  for (const store of [
    undefined,
    binding,
    {
      prepare() {
        throw Error('synthetic error details')
      },
    },
    ...malformed,
  ]) {
    assert.deepEqual(await readCommerce(store), {
      state: 'unknown',
      asOf: null,
      paid: null,
      paidAndActive: null,
      ...unavailable,
    })
  }
})
