import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { groupsFor, readSummary } from '../admin/runtime/nerve.mjs'
import { campaignId } from '../admin/runtime/queries.mjs'
import { observe, projectObservation, readFunnel } from './observe.mjs'

const now = Date.UTC(2026, 11, 29, 12)
const iso = (ms) => new Date(ms).toISOString()
const packet = (metrics, at = now) => ({
  v: 1,
  project_id: 'sharex',
  groups: [{ source: 'ledger', observed: iso(at), metrics }],
})
const binding = (data) => ({ read: async () => data })

test('bound RPC is read once with no arguments, matches admin projection and suppresses small cells', async () => {
  const metrics = {
    requests: 101,
    registered: 7,
    eligible: 5,
    trials: 2,
    converted: 5,
    subscriptions: 6,
    tickets: 0,
    heartbeatAgeSec: 3,
  }
  const data = packet(metrics)
  data.groups = groupsFor({ ...data.groups[0], project_id: 'sharex' }, now)
  const calls = []
  const res = await observe(
    {
      read(...args) {
        calls.push(args)
        return data
      },
    },
    now,
  )
  assert.deepEqual(calls, [[]])
  assert.equal(res.status, 'ok')
  assert.equal(res.fresh, true)
  assert.equal(res.source, 'ledger')
  assert.equal(res.cohort, 'active')
  assert.equal(res.asOf, iso(now))
  assert.equal(res.heartbeatAgeSec, 3)
  const { snapshot } = res
  assert.equal(snapshot.mode, 'live')
  assert.deepEqual(Object.fromEntries(Object.entries(snapshot).filter(([, v]) => v !== null)), {
    mode: 'live',
    asOf: iso(now),
    requests: 101,
    signups: 7,
    siteSignups: 5,
    tickets: 0,
  })
  for (const key of ['clicks', 'paid', 'drafts', 'delivered', 'verifiedCashCents'])
    assert.equal(snapshot[key], null)
  assert.deepEqual((await observe(binding(packet(metrics)), now)).snapshot, snapshot)
})

test('offline projection cannot grant live status and RPC uses strict five-minute source time', async () => {
  const data = packet({ requests: 0 })
  const raw = projectObservation(data, now)
  assert.equal(raw.status, 'untrusted')
  assert.equal(raw.fresh, false)
  assert.equal(raw.snapshot.mode, 'historical')
  assert.equal((await observe(binding(data), now + 299999)).fresh, true)
  const stale = await observe(binding(data), now + 300000)
  assert.equal(stale.status, 'stale')
  assert.equal(stale.snapshot.mode, 'historical')
  assert.equal(stale.asOf, iso(now))
  assert.equal((await observe(binding(data), now - 1)).status, 'invalid')
  assert.equal((await observe(binding(data), NaN)).fresh, false)
})

test('unknown, incomplete or withheld aggregates never become zero or trigger automatic fallbacks', async () => {
  const hidden = await observe(
    binding(packet({ registered: 1, eligible: 1, tickets: null, heartbeatAgeSec: 0 })),
    now,
  )
  assert.equal(hidden.fresh, false)
  assert.equal(hidden.snapshot.signups, null)
  assert.equal(hidden.snapshot.tickets, null)
  assert.equal(hidden.heartbeatAgeSec, 0)
  let calls = 0
  const failed = {
    read() {
      calls++
      throw Error('synthetic-diagnostic')
    },
  }
  for (const arg of [undefined, failed, binding({ ...packet({}), groups: [] })]) {
    const res = await observe(arg, now)
    assert.equal(res.status, 'unavailable')
    assert.equal(res.snapshot, null)
    assert.doesNotMatch(JSON.stringify(res), /synthetic-diagnostic/)
  }
  assert.equal(calls, 1)
})

test('other scopes, unexpected data, untrusted sources and invalid counts are discarded', async () => {
  const data = packet({ requests: 7 })
  for (const bad of [
    null,
    { ...data, project_id: 'other' },
    { ...data, v: 2 },
    { ...data, diagnostic: 'synthetic' },
    { ...data, groups: [...data.groups, ...data.groups] },
    { ...data, groups: [{ ...data.groups[0], source: 'snapshot' }] },
    { ...data, groups: [{ ...data.groups[0], observed: '2026-12-29 12:00:00' }] },
    ...[-1, 0.25, NaN, Number.MAX_SAFE_INTEGER + 1, 'synthetic'].map((requests) => packet({ requests })),
    packet({ registered: 5, eligible: 7 }),
    packet({ requests: 7, raw: 'synthetic' }),
    packet({ paid: 5 }),
    packet({ verifiedCashCents: 100 }),
  ]) {
    const res = await observe(binding(bad), now)
    assert.equal(res.status, 'invalid')
    assert.equal(res.snapshot, null)
    assert.doesNotMatch(JSON.stringify(res), /synthetic/)
  }
})

function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const dir = new URL('../../migrations/', import.meta.url)
  for (const name of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    db.exec(readFileSync(new URL(name, dir), 'utf8'))
  const statements = []
  const d1 = {
    prepare(sql) {
      statements.push(sql)
      return { first: () => db.prepare(sql).get() }
    },
  }
  const run = (q, ...args) => db.prepare(q).run(...args)
  const stamp = db.prepare('SELECT unixepoch()*1000 AS ms').get().ms
  const workspace = (id) => run("INSERT INTO workspaces VALUES(?, 'synthetic', ?, 1)", id, 'fixture-' + id)
  const member = (id, age = 1000, source = null) => {
    workspace(id)
    run(
      "INSERT INTO members(workspace,profile,joined,trial_end,source_post) VALUES(?, '{}', ?, ?, ?)",
      id,
      stamp - age,
      stamp + 86400000,
      source,
    )
  }
  const post = (id, ws) =>
    run(
      "INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,clicks) VALUES(?,?, 'sample', 'synthetic', 0,'draft',0,1,1,9)",
      id,
      ws,
    )
  workspace('owner')
  return { run, stamp, member, post, d1, statements }
}

test('actual NerveSummary and optional D1 use distinct cohorts without inferring money or delivery', async (t) => {
  const { run, stamp, member, post, d1, statements } = fixture(t)
  post(campaignId, 'owner')
  member('new', 1000, campaignId)
  member('other')
  member('earlier', 8 * 86400000)
  member('internal', 1000, 'internal:checkout-qa')
  post('synthetic-1', 'new')
  post('synthetic-2', 'new')
  post('synthetic-3', 'earlier')
  post('synthetic-4', 'internal')
  run(
    "UPDATE members SET first_paid_live=1, first_paid_at=?, first_paid_invoice='synthetic', first_paid_cents=3900, first_paid_plan='Solo' WHERE workspace IN ('other','internal')",
    stamp,
  )
  run("INSERT INTO site_daily(day,event,hits) VALUES(1,'launch',8),(2,'launch',2),(2,'ai',12)")
  run("INSERT INTO health(key,ts) VALUES('cron',?)", stamp - 2000)
  run(
    "INSERT INTO support_requests(id,category,email,message,created) VALUES('one','sample','synthetic','synthetic',1)",
  )
  run(
    "INSERT INTO mail_tickets(id,mailbox,sender,subject,body,created,touched,status) VALUES('one','support','synthetic','synthetic','synthetic',1,1,'open')",
  )
  const out = await readFunnel(d1)
  assert.equal(statements.length, 1)
  assert.equal(statements[0].match(/NOT INDEXED LIMIT 101/g).length, 6)
  assert.doesNotMatch(
    statements[0],
    /\b(?:INSERT|UPDATE|DELETE|DROP|body|sender|profile|content|email|message|subject)\b/i,
  )
  assert.equal(out.fresh, true)
  assert.equal(out.cohort, '7d')
  assert.equal(out.source, 'd1')
  assert.equal(out.heartbeatAgeSec, (Date.parse(out.asOf) - stamp) / 1000 + 2)
  const { asOf, mode, requests, clicks, signups, siteSignups, trials, drafts, paid, tickets, ...rest } =
    out.snapshot
  assert.deepEqual(
    { asOf, mode, requests, clicks, signups, siteSignups, trials, drafts, paid, tickets },
    {
      asOf: out.asOf,
      mode: 'live',
      requests: 10,
      clicks: 9,
      signups: 3,
      siteSignups: 1,
      trials: 2,
      drafts: 1,
      paid: 1,
      tickets: 2,
    },
  )
  assert.ok(Object.values(rest).every((x) => x === null))
  assert.doesNotMatch(JSON.stringify(out), /synthetic|owner|internal|workspace|invoice/)
  const rpc = await observe({ read: () => readSummary(d1) })
  assert.equal(rpc.status, 'ok')
  assert.equal(rpc.snapshot.requests, 10)
  assert.equal(rpc.snapshot.signups, null)
  assert.equal(rpc.snapshot.drafts, null)
  assert.equal(rpc.snapshot.tickets, null)
  assert.equal(rpc.cohort, 'active')
})

test('missing campaign, invalid first-payment flags and missing heartbeat are not imputed', async (t) => {
  const { run, stamp, member, d1 } = fixture(t)
  for (const [index, field] of [
    'first_paid_live=0',
    'first_paid_cents=0',
    'first_paid_invoice=NULL',
    'first_paid_at=0',
    "first_paid_plan='unknown'",
    'first_paid_at=' + (stamp + 86400000),
  ].entries()) {
    const id = 'sample-' + index
    member(id)
    run(
      "UPDATE members SET first_paid_live=1, first_paid_at=?, first_paid_invoice=?, first_paid_cents=3900, first_paid_plan='Solo' WHERE workspace=?",
      stamp,
      id,
      id,
    )
    run('UPDATE members SET ' + field + ' WHERE workspace=?', id)
  }
  const out = await readFunnel(d1)
  assert.equal(out.snapshot.signups, 6)
  assert.equal(out.snapshot.paid, 0)
  assert.equal(out.snapshot.clicks, null)
  assert.equal(out.heartbeatAgeSec, null)
  assert.equal(out.snapshot.verifiedCashCents, null)
})

for (const [table, dependencies] of Object.entries({
  members: ['signups', 'siteSignups', 'trials', 'drafts', 'paid'],
  posts: ['clicks', 'drafts'],
  site_daily: ['requests'],
  support_requests: ['tickets'],
  mail_tickets: ['tickets'],
  health: ['heartbeatAgeSec'],
})) {
  test(table + ' 100 rows retained, 101st suppresses dependent measures only', async (t) => {
    const { run, stamp, member, post, d1 } = fixture(t)
    if (table !== 'posts') post(campaignId, 'owner')
    if (table !== 'health') run("INSERT INTO health(key,ts) VALUES('cron',?)", stamp)
    const add = (i) =>
      ({
        members: () => member('member-' + i, 1000, 'internal:checkout-qa'),
        posts: () => post(i === 0 ? campaignId : 'post-' + i, 'owner'),
        site_daily: () => run("INSERT INTO site_daily(day,event,hits) VALUES(?,'ai',1)", i),
        support_requests: () =>
          run(
            "INSERT INTO support_requests(id,category,email,message,created,resolved) VALUES(?,'sample','synthetic','synthetic',1,2)",
            '' + i,
          ),
        mail_tickets: () =>
          run(
            "INSERT INTO mail_tickets(id,mailbox,sender,subject,body,created,touched,status) VALUES(?,'support','synthetic','synthetic','synthetic',1,1,'closed')",
            '' + i,
          ),
        health: () => run('INSERT INTO health(key,ts) VALUES(?,?)', i === 0 ? 'cron' : 'job-' + i, stamp),
      })[table]()
    for (let i = 0; i < 100; i++) add(i)
    const first = await readFunnel(d1)
    add(100)
    const second = await readFunnel(d1)
    assert.equal(first.status, 'ok')
    assert.equal(second.status, 'ok')
    for (const key of [
      'signups',
      'siteSignups',
      'trials',
      'drafts',
      'paid',
      'clicks',
      'requests',
      'tickets',
      'heartbeatAgeSec',
    ]) {
      const before = key === 'heartbeatAgeSec' ? first[key] : first.snapshot[key]
      const after = key === 'heartbeatAgeSec' ? second[key] : second.snapshot[key]
      assert.notEqual(before, null, key)
      assert.equal(after === null, dependencies.includes(key), key)
    }
  })
}

test('D1 unavailable, malformed or stale never yields live claims', async (t) => {
  const { d1, stamp } = fixture(t)
  const stale = await readFunnel(d1, stamp + 360000)
  assert.equal(stale.status, 'stale')
  assert.equal(stale.snapshot.mode, 'historical')
  assert.equal((await readFunnel(d1, stamp - 1)).fresh, false)
  for (const db of [
    null,
    {
      prepare() {
        throw Error('synthetic')
      },
    },
    { prepare: () => ({ first: () => ({ seen: stamp / 1000, raw: 'synthetic' }) }) },
  ]) {
    const res = await readFunnel(db)
    assert.equal(res.fresh, false)
    assert.equal(res.snapshot, null)
    assert.doesNotMatch(JSON.stringify(res), /synthetic/)
  }
})
