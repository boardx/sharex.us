import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { dispatch } from '../src/scheduler'
import { seal, unseal } from '../src/vault'

const now = 1_800_000_000_000
const master = btoa('m'.repeat(32))
const credentials = { token: 'synthetic-test-token' }

async function fixture(t: TestContext) {
  const sqlite = new DatabaseSync(':memory:')
  const original = globalThis.fetch
  const outgoing: Request[] = []
  let respond = async () => Response.json({ data: { id: '123' } })
  globalThis.fetch = async (input, init) => {
    outgoing.push(new Request(input, init))
    return respond()
  }
  t.after(() => {
    globalThis.fetch = original
    sqlite.close()
  })
  sqlite.exec(readFileSync(new URL('../migrations/0001_studio.sql', import.meta.url), 'utf8'))
  sqlite.exec(readFileSync(new URL('../migrations/0003_gtm.sql', import.meta.url), 'utf8'))
  sqlite.exec("INSERT INTO workspaces VALUES('a','A','ha',0), ('b','B','hb',0)")
  sqlite
    .prepare("INSERT INTO connections VALUES ('c','a','x','test',?)")
    .run(await seal(master, 'a', 'x', credentials))
  let queries = 0
  // Execute the real D1 statements against SQLite. Yields between queries simulate overlapping ticks.
  const unsupported = (): never => {
    throw new Error('Unexpected database operation')
  }
  const db: D1Database = {
    exec: unsupported,
    batch: unsupported,
    withSession: unsupported,
    dump: unsupported,
    prepare(sql: string) {
      queries++
      const statement = sqlite.prepare(sql)
      let parameters: SQLInputValue[] = []
      return {
        raw: unsupported,
        all: unsupported,
        bind(...values: SQLInputValue[]) {
          parameters = values
          return this
        },
        async first<T>() {
          return (statement.get(...parameters) ?? null) as T | null
        },
        async run<T>(): Promise<D1Result<T>> {
          const changes = Number(statement.run(...parameters).changes)
          return {
            success: true,
            results: [],
            meta: {
              changes,
              changed_db: changes > 0,
              duration: 0,
              rows_read: 0,
              rows_written: changes,
              size_after: 0,
              last_row_id: 0,
            },
          }
        },
      }
    },
  }
  function add(
    id: string,
    {
      workspace = 'a',
      channel = 'x',
      status = 'scheduled',
      updated = now,
      due = now,
      next = now,
      connection = 'c' as string | null,
    } = {},
  ) {
    sqlite
      .prepare(
        `INSERT INTO posts
      (id,workspace,channel,content,status,connection,due,next_try,updated,created)
      VALUES(?,?,?,'周六见',?,?,?,?,?,?)`,
      )
      .run(id, workspace, channel, status, connection, due, next, updated, now)
  }
  function row(id: string) {
    const result = sqlite.prepare('SELECT * FROM posts WHERE id=?').get(id)
    assert.ok(result)
    return result
  }
  return {
    sqlite,
    db,
    row,
    add,
    outgoing,
    queries: () => queries,
    answer: (cb: typeof respond) => {
      respond = cb
    },
  }
}

test('vault uses fresh nonces, scopes the ciphertext, and fails closed', async () => {
  const cipher = await seal(master, 'a', 'x', credentials)
  assert.notEqual(cipher, await seal(master, 'a', 'x', credentials))
  assert.ok(!cipher.includes(credentials.token))
  assert.deepEqual(await unseal(master, 'a', 'x', cipher), credentials)
  await assert.rejects(unseal(master, 'b', 'x', cipher))
  await assert.rejects(unseal(master, 'a', 'threads', cipher))
  await assert.rejects(unseal(btoa('n'.repeat(32)), 'a', 'x', cipher))
  await assert.rejects(unseal(master, 'a', 'x', cipher.slice(0, -4) + 'AAAA'))
  await assert.rejects(seal(btoa('z'.repeat(16)), 'a', 'x', credentials))
})

test('concurrent ticks claim once, guard cancellation, and record one receipt', async (t) => {
  const f = await fixture(t)
  f.add('post')
  f.add('later', { due: now + 1000 })
  f.add('deferred', { next: now + 1000 })
  f.add('cancelled', { status: 'cancelled' })
  f.add('draft', { status: 'draft' })
  let cancellations = -1
  f.answer(async () => {
    cancellations = Number(
      f.sqlite.prepare("UPDATE posts SET status='cancelled' WHERE id='post' AND status='scheduled'").run()
        .changes,
    )
    return Response.json({ data: { id: '123' } })
  })
  await Promise.all([dispatch(f.db, master, now), dispatch(f.db, master, now)])
  assert.equal(cancellations, 0)
  assert.equal(f.outgoing.length, 1)
  assert.equal(f.outgoing[0].headers.get('Idempotency-Key'), 'post')
  assert.deepEqual(await f.outgoing[0].json(), { text: '周六见' })
  assert.equal(f.row('post').attempts, 1)
  assert.equal(f.row('post').status, 'sent')
  assert.equal(f.row('post').remote_id, '123')
  for (const other of ['cancelled', 'draft', 'deferred', 'later']) assert.equal(f.row(other).attempts, 0)
})

test('manual handoff, missing or replaced accounts and workspace boundaries never send', async (t) => {
  const f = await fixture(t)
  f.add('manual', { connection: null })
  f.add('waiting', { connection: null, due: now + 1000 })
  f.add('otherWorkspace', { workspace: 'b' })
  f.add('otherChannel', { channel: 'mastodon' })
  f.add('oldAccount', { connection: 'old' })
  f.add('missing', { connection: 'deleted' })
  await dispatch(f.db, master, now)
  assert.equal(f.row('manual').status, 'manual')
  assert.equal(f.row('manual').attempts, 0)
  assert.equal(f.row('waiting').status, 'scheduled')
  for (const id of ['otherWorkspace', 'otherChannel', 'oldAccount', 'missing'])
    assert.equal(f.row(id).status, 'failed')
  f.add('noKey')
  await dispatch(f.db, undefined, now)
  f.add('badKey')
  await dispatch(f.db, 'BAD', now)
  for (const id of ['noKey', 'badKey']) assert.equal(f.row(id).status, 'failed')
  assert.equal(f.outgoing.length, 0)
})

test('explicit throttling honors retry-after and stops after three attempts', async (t) => {
  const f = await fixture(t)
  f.add('post')
  f.answer(async () => new Response('', { status: 429, headers: { 'Retry-After': '180' } }))
  await dispatch(f.db, master, now)
  const next = Number(f.row('post').next_try)
  assert.ok(next >= now + 180_000)
  assert.equal(f.row('post').status, 'scheduled')
  await dispatch(f.db, master, next - 1)
  assert.equal(f.outgoing.length, 1)
  await dispatch(f.db, master, next)
  await dispatch(f.db, master, Number(f.row('post').next_try))
  await dispatch(f.db, master, now + 86_400_000)
  assert.equal(f.outgoing.length, 3)
  assert.equal(f.row('post').attempts, 3)
  assert.equal(f.row('post').status, 'failed')
})

test('a lost receipt or interrupted send remains unknown on future ticks', async (t) => {
  const f = await fixture(t)
  f.add('lost')
  f.add('interrupted', { status: 'sending', updated: now - 300_000 })
  f.add('recent', { status: 'sending', updated: now - 500 })
  f.answer(async () => {
    throw new Error('synthetic test disconnect')
  })
  await dispatch(f.db, master, now)
  assert.equal(f.row('recent').status, 'sending')
  for (const id of ['lost', 'interrupted']) assert.equal(f.row(id).status, 'unknown')
  await dispatch(f.db, master, now + 360_000)
  assert.equal(f.outgoing.length, 1)
  assert.equal(f.row('recent').status, 'unknown')
})

test('bounds each tick even with a backlog', async (t) => {
  const f = await fixture(t)
  for (let i = 0; i < 50; i++) {
    f.add('direct-' + i)
    f.add('manual-' + i, { connection: null })
    f.add('stale-' + i, { status: 'sending', updated: 0 })
  }
  await dispatch(f.db, master, now)
  const count = (status: string) =>
    f.sqlite.prepare('SELECT count(*) AS n FROM posts WHERE status=?').get(status)?.n
  assert.equal(count('manual'), 40)
  assert.equal(count('unknown'), 20)
  assert.equal(count('sent'), 8)
  assert.equal(f.outgoing.length, 8)
  assert.ok(f.queries() <= 26)
})

test('time-limited connections are incompatible with the legacy sender after rollback', async () => {
  for (const channel of ['linkedin', 'wechat']) {
    const plain = await seal(master, 'studio', channel, credentials)
    assert.ok(plain.startsWith('v1.'))
    assert.deepEqual(await unseal(master, 'studio', channel, plain), credentials)
    const grant = { ...credentials, __expiresAt: String(now + 60000) }
    const limited = await seal(master, 'studio', channel, grant)
    assert.ok(limited.startsWith('v2.'))
    assert.deepEqual(await unseal(master, 'studio', channel, limited), grant)
    await assert.rejects(unseal(master, 'studio', channel, 'v1.' + limited.slice(3)))
    await assert.rejects(unseal(master, 'other', channel, limited))
  }
})
