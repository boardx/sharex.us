import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import normal from '../src/index'
import recovery from '../src/recovery'
import { seal } from '../src/vault'
import { dispatch } from '../src/scheduler'

const now = Date.UTC(2026, 11, 28, 11, 15)
const master = btoa('r'.repeat(32))
async function setup(t: TestContext, channel: string, until = now + 600000) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const dir = new URL('../migrations/', import.meta.url)
  for (const name of readdirSync(dir)
    .filter((x) => x.endsWith('.sql'))
    .sort())
    db.exec(readFileSync(new URL(name, dir), 'utf8'))
  db.exec("INSERT INTO workspaces VALUES('a','fixture','test',0),('b','other','other-test',0)")
  const key = await seal(master, 'a', channel, {
    token: 'fixture-token-99999',
    __expiresAt: String(until),
    ...(channel === 'wechat' ? { thumbMediaId: 'cover_fixture' } : { author: 'urn:li:person:fixture' }),
  })
  db.prepare("INSERT INTO connections VALUES('c','a',?,'private-label',?)").run(channel, key)
  const add = (id: string, owner = 'a', connection: string | null = 'c') =>
    db
      .prepare(
        "INSERT INTO posts(id,workspace,channel,content,status,connection,due,next_try,updated,created) VALUES(?,?,?,?,'scheduled',?,?,?,?,?)",
      )
      .run(id, owner, channel, 'fixture-title\nprivate-body', connection, now, now, now, now)
  add('job')
  const read = (id = 'job') =>
    db.prepare('SELECT attempts,status,detail,next_try FROM posts WHERE id=?').get(id)!
  let reads = 0,
    time = now
  t.mock.method(Date, 'now', () => time)
  const DB = {
    prepare: (sql: string) => {
      reads++
      return {
        bind: (...args: any[]) => ({
          first: () => db.prepare(sql).get(...args),
          run: () => db.prepare(sql).run(...args),
        }),
      }
    },
  } as unknown as D1Database
  const calls: string[] = []
  let respond = () => Response.json({ media_id: 'fixture_media' })
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(new URL(url).pathname)
    return respond()
  })
  const tick = (handler: typeof normal | typeof recovery) =>
    handler.scheduled({} as ScheduledController, { DB, VAULT_KEY: master } as Env, {} as ExecutionContext)
  return {
    db,
    read,
    add,
    calls,
    DB,
    tick,
    advance: (n: number) => {
      time = n
    },
    answer: (fn: typeof respond) => {
      respond = fn
    },
    reads: () => reads,
  }
}
for (const channel of ['wechat', 'linkedin']) {
  test(
    channel + ' recovery holds due jobs, preserves manual work, then refuses expired and foreign grants',
    async (t) => {
      const f = await setup(t, channel, now + 100)
      f.add('other', 'b')
      f.add('manual', 'a', null)
      await Promise.all([f.tick(recovery), f.tick(recovery)])
      assert.equal(f.read().status, 'scheduled')
      assert.equal(f.read().attempts, 0)
      assert.equal(f.read('manual').status, 'manual')
      f.advance(now + 100)
      await Promise.all([f.tick(normal), f.tick(normal)])
      for (const id of ['job', 'other']) {
        assert.equal(f.read(id).status, 'failed')
        assert.equal(f.read(id).attempts, 1)
        assert.doesNotMatch(String(f.read(id).detail), /fixture|private|token/i)
      }
      assert.match(String(f.read().detail), /到期/)
      assert.match(String(f.read('other').detail), /断开/)
      assert.deepEqual(f.calls, [])
    },
  )
  test(channel + ' throttled attempt held across rollback, revoked before retry', async (t) => {
    const f = await setup(t, channel)
    f.answer(() => new Response('', { status: 429, headers: { 'retry-after': '65' } }))
    await Promise.all([f.tick(normal), f.tick(normal)])
    assert.equal(f.calls.length, 1)
    assert.equal(f.read().status, 'scheduled')
    f.advance(Number(f.read().next_try))
    await f.tick(recovery)
    assert.equal(f.read().attempts, 1)
    f.db.exec('DELETE FROM connections')
    await Promise.all([f.tick(normal), f.tick(normal)])
    await f.tick(normal)
    assert.equal(f.read().attempts, 2)
    assert.equal(f.read().status, 'failed')
    assert.equal(f.calls.length, 1)
  })
}
for (const cause of ['revoked', 'expired']) {
  test('WeChat stops between draft and submit when ' + cause, async (t) => {
    const f = await setup(t, 'wechat')
    f.answer(() => {
      if (cause === 'revoked') f.db.exec('DELETE FROM connections')
      else f.advance(now + 600000)
      return Response.json({ media_id: 'fixture_media' })
    })
    await f.tick(normal)
    await f.tick(normal)
    assert.deepEqual(f.calls, ['/cgi-bin/draft/add'])
    assert.equal(f.read().status, 'failed')
    assert.match(String(f.read().detail), /已建草稿.*未提交/)
    assert.doesNotMatch(String(f.read().detail), /fixture|private|token/i)
  })
}
test('two-step guard keeps the original dispatch budget under backlog', async (t) => {
  const f = await setup(t, 'wechat')
  for (let i = 0; i < 10; i++) f.add('q' + i)
  f.answer(() =>
    f.calls.length % 2
      ? Response.json({ media_id: 'fixture_media' })
      : Response.json({ errcode: 0, publish_id: '1234' }),
  )
  await dispatch(f.DB, master, now)
  assert.equal(f.calls.length, 8)
  assert.ok(f.reads() <= 26)
  assert.equal(f.read().status, 'sent')
})

test('authorized LinkedIn resumes once after a short hold across competing ticks', async (t) => {
  const f = await setup(t, 'linkedin')
  await f.tick(recovery)
  assert.equal(f.calls.length, 0)
  f.advance(now + 60000)
  f.answer(() =>
    Response.json({ id: 'urn:li:share:12' }, { status: 201, headers: { 'x-restli-id': 'urn:li:share:12' } }),
  )
  await Promise.all([f.tick(normal), f.tick(normal)])
  await f.tick(normal)
  assert.equal(f.read().attempts, 1)
  assert.equal(f.read().status, 'sent')
  assert.equal(f.calls.length, 1)
})

test('revocation after reading the cipher blocks the first LinkedIn request', async (t) => {
  const f = await setup(t, 'linkedin')
  const original = f.DB.prepare.bind(f.DB)
  t.mock.method(f.DB, 'prepare', (sql: string) => {
    const statement = original(sql)
    if (!sql.includes('SELECT cipher FROM connections')) return statement
    return {
      bind: (...args: unknown[]) => ({
        first: async () => {
          const found = await statement.bind(...args).first()
          f.db.exec('DELETE FROM connections')
          return found
        },
      }),
    }
  })
  await f.tick(normal)
  assert.equal(f.read().status, 'failed')
  assert.deepEqual(f.calls, [])
})
