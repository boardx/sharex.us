// Frozen Worker, transient SQLite, synthetic signup sessions. No API keys or provider bindings.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import worker from '../../../.local/ops/first-draft/src/index.ts'
import { fixture } from '../api.mjs'
import { matchesDraft } from './evidence.mjs'

function sandbox(t) {
  const network = t.mock.method(globalThis, 'fetch', () => { throw Error('Network disabled') })
  const sql = new DatabaseSync(':memory:')
  t.after(() => {
    sql.close()
    assert.equal(network.mock.callCount(), 0)
  })
  const dir = new URL('../../../migrations/', import.meta.url)
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort())
    sql.exec(readFileSync(new URL(file, dir), 'utf8'))
  const DB = {
    prepare(query) {
      const s = sql.prepare(query)
      let args = []
      return {
        bind(...values) { args = values; return this },
        async first(key) { const row = s.get(...args); return (key ? row?.[key] : row) ?? null },
        async all() { return { results: s.all(...args) } },
        run() { return { meta: { changes: s.run(...args).changes } } },
      }
    },
    async batch(statements) {
      sql.exec('BEGIN')
      try {
        const results = statements.map(s => s.run())
        sql.exec('COMMIT')
        return results
      } catch (err) {
        sql.exec('ROLLBACK')
        throw err
      }
    },
  }
  async function request(path, token, body, status = 200) {
    const response = await worker.fetch(new Request('https://worker.invalid/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body && JSON.stringify(body),
    }), { DB })
    assert.equal(response.status, status, path)
    return response.json()
  }
  return {
    signup: name => request('signup', null, {
      name, consent: true, plan: 'Solo', prompt: 'Example only', audience: 'Founders', goal: 'Trial',
      destination: '',
    }),
    state: (user, status) => request('state', user?.token, undefined, status),
    save: (user, draft, status) => request('posts', user.token, { approved: false, items: [draft] }, status),
    failReads: () => { DB.prepare = () => { throw Error('Synthetic outage') } },
  }
}

test('First private draft needs the saved content from a fresh state read', async t => {
  const app = sandbox(t), user = await app.signup('Example A'), [draft] = fixture().body.items
  const before = await app.state(user)
  assert.equal(before.posts.length, 0)
  const ack = await app.save(user, draft)
  assert.equal(ack.ok, true)
  assert.equal(matchesDraft(draft, ack), false)
  assert.equal(matchesDraft(draft, before.posts[0]), false)
  const after = await app.state(user)
  assert.equal(after.workspace.id, user.workspaceId)
  assert.equal(after.posts.length, 1)
  assert.equal(matchesDraft(draft, after.posts[0]), true)
  assert.deepEqual(after.keys, [])
})

test('Duplicate save conflicts, one original survives and a conflicting revision is unconfirmed', async t => {
  const app = sandbox(t), user = await app.signup('Example B'), [draft] = fixture().body.items
  await app.save(user, draft)
  await app.save(user, draft, 409)
  const edited = { ...draft, content: 'A different private revision' }
  await app.save(user, edited, 409)
  const { posts } = await app.state(user)
  assert.equal(posts.length, 1)
  assert.equal(matchesDraft(draft, posts[0]), true)
  assert.equal(matchesDraft(edited, posts[0]), false)
})

test('A second workspace, guest and failed read cannot confirm the first draft', async t => {
  const app = sandbox(t), a = await app.signup('Example C'), b = await app.signup('Example D')
  const [draft] = fixture().body.items
  await app.save(a, draft)
  await app.save(b, { ...draft, id: crypto.randomUUID() })
  const other = await app.state(b)
  assert.equal(other.workspace.id, b.workspaceId)
  assert.equal(other.posts.length, 1)
  assert.equal(matchesDraft(draft, other.posts[0]), false)
  assert.deepEqual((await app.state()).posts, [])
  assert.equal(matchesDraft(draft, (await app.state(a)).posts[0]), true)
  const log = t.mock.method(console, 'error', () => {})
  app.failReads()
  const failure = await app.state(a, 500)
  assert.equal(matchesDraft(draft, failure.posts?.[0]), false)
  assert.equal(log.mock.callCount(), 1)
  assert.deepEqual(JSON.parse(log.mock.calls[0].arguments[0]), { event: 'api_error', route: '/api/state', method: 'GET' })
})
