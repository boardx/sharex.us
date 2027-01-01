// node --import tsx scripts/api-test.mjs
// Real Worker handlers and migrations, in-memory SQLite, no provider requests.
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import worker from '../src/index.ts'
import { publishCopy } from '../src/shared.ts'

const origin = 'https://studio.example'
const brief = {
  prompt: '设计工作坊周六在深圳举行。主题是可持续包装。',
  channels: ['xiaohongshu', 'linkedin'],
  tone: '轻松',
  language: 'auto',
  brand: '',
}

function fixture(t, publisher) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const migrations = new URL('../migrations/', import.meta.url)
  for (const name of readdirSync(migrations)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    sql.exec(readFileSync(new URL(name, migrations), 'utf8'))
  }
  const noNetwork = t.mock.method(
    globalThis,
    'fetch',
    publisher ??
      (async () => {
        throw new Error('Network is disabled in this test')
      }),
  )
  t.after(() => assert.equal(noNetwork.mock.callCount(), publisher ? 1 : 0, 'Unexpected provider request'))

  const key = () => 'sx_' + randomBytes(32).toString('base64url')
  const alice = key(),
    bob = key()
  for (const [id, token] of [
    ['a', alice],
    ['b', bob],
  ]) {
    const digest = createHash('sha256').update(token).digest('hex')
    sql
      .prepare('INSERT INTO workspaces(id,name,token_hash,created) VALUES(?,?,?,?)')
      .run(id, id.toUpperCase(), digest, Date.now())
  }
  // Model the D1 statement methods used by this Worker. Each batch commits as a unit.
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query)
      let args = []
      return {
        bind(...values) {
          args = values
          return this
        },
        async first(column) {
          const row = statement.get(...args)
          return (column ? row?.[column] : row) ?? null
        },
        async all() {
          return { results: statement.all(...args) }
        },
        run() {
          return { meta: { changes: statement.run(...args).changes } }
        },
      }
    },
    async batch(statements) {
      sql.exec('BEGIN')
      try {
        const results = statements.map((stmt) => stmt.run())
        sql.exec('COMMIT')
        return results
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    },
  }
  const env = { DB, VAULT_KEY: randomBytes(32).toString('base64') }
  async function call(path, { data, token, cookie, status = 200, headers = {} } = {}) {
    const request = new Request(origin + '/api/' + path, {
      method: data !== undefined ? 'POST' : 'GET',
      headers: {
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(data !== undefined ? { Origin: origin, 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: JSON.stringify(data),
    })
    const result = await worker.fetch(request, env)
    assert.ok([status].flat().includes(result.status), `${path}: expected ${status}, got ${result.status}`)
    assert.equal(result.headers.get('cache-control'), 'no-store')
    const body = await result.json()
    if (result.status >= 400) assert.ok(body.error)
    return { body, cookie: result.headers.get('set-cookie') }
  }
  const state = async (token) => (await call('state', { token })).body
  const send = (path, data, status = 200, token = alice) => call(path, { data, status, token })
  const tick = () => worker.scheduled({}, env)
  return { sql, env, alice, bob, call, state, send, tick }
}

function item(channel = 'xiaohongshu') {
  return { id: randomUUID(), due: Date.now(), channel, content: '周六深圳设计工作坊见。', connection: null }
}

test('login, logout, guest access, content type and same-origin enforcement', async (t) => {
  const { alice, bob, call, state, send } = fixture(t)
  assert.deepEqual(await state(), { workspace: null, connections: [], posts: [], routine: null })
  for (const path of ['posts', 'connect', 'disconnect', 'action', 'routine']) {
    await call(path, { data: {}, status: 401 })
  }
  await call('login', { data: { token: 'invalid' }, status: 401 })
  await call('login', { data: { token: alice }, headers: { Origin: 'https://other.example' }, status: 403 })
  await call('login', { data: { token: alice }, headers: { 'Content-Type': 'text/plain' }, status: 415 })
  await send('generate', { ...brief, prompt: 'x'.repeat(120000) }, 413)

  const login = await call('login', { data: { token: alice } })
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(login.cookie.includes(flag))
  assert.ok(!login.cookie.includes(alice))
  const cookie = login.cookie.split(';')[0]
  // Invalid agent credentials cannot downgrade to a guest or fall through to the owner cookie.
  const unknown = 'sxa_' + randomBytes(32).toString('base64url')
  for (const token of ['sxa_invalid', unknown]) {
    await call('state', { token, status: 401 })
    await call('state', { token, cookie, status: 401 })
    await call('generate', { token, data: brief, status: 401 })
    await call('report', { token, status: 401 })
    await call('keys', { token, data: { name: 'Test', scope: 'draft' }, status: 401 })
  }
  await call('report', { status: 401 })
  assert.equal((await state('sx_' + randomBytes(32).toString('base64url'))).workspace, null)
  const signedIn = await call('state', { cookie })
  assert.deepEqual(signedIn.body.workspace, { id: 'a', name: 'A' })
  assert.ok(!JSON.stringify(signedIn.body).includes(alice))
  assert.equal((await state(bob)).workspace.id, 'b')
  const logout = await call('logout', { cookie, data: {} })
  assert.match(logout.cookie, /Max-Age=0/)
  assert.equal((await call('state', { cookie: logout.cookie.split(';')[0] })).body.workspace, null)
  assert.equal((await call('state', { cookie })).body.workspace, null)
  assert.equal((await state(alice)).workspace.id, 'a')
})

test('opaque sessions expire server-side and honor key rotation and credential boundaries', async (t) => {
  let now = Date.UTC(2027, 0, 2, 9)
  t.mock.method(Date, 'now', () => now)
  const { sql, alice, bob, call, state, tick } = fixture(t)
  const signin = async (token, cookie) =>
    (await call('login', { data: { token }, cookie })).cookie.split(';')[0]
  const read = async (cookie) => (await call('state', { cookie })).body.workspace
  const first = await signin(alice)
  const session = first.slice('sx_session='.length)
  const row = sql.prepare('SELECT * FROM sessions').get()
  assert.ok(!JSON.stringify(row).includes(session))
  assert.ok(!JSON.stringify(row).includes(alice))
  assert.equal(row.session_hash, createHash('sha256').update(session).digest('hex'))
  assert.equal(row.expires, now + 12 * 3600000)
  assert.equal(await read('sx_session=' + alice), null)
  assert.equal((await state(session)).workspace, null)
  assert.equal((await call('state', { token: bob, cookie: first })).body.workspace.id, 'b')
  const second = await signin(alice, first)
  assert.ok(first !== second)
  assert.equal(await read(first), null)
  assert.equal((await read(second)).id, 'a')
  const other = await signin(bob)
  sql.prepare('UPDATE workspaces SET token_hash=? WHERE id=?').run('rotated', 'a')
  assert.equal(await read(second), null)
  assert.equal((await state(alice)).workspace, null)
  assert.equal((await read(other)).id, 'b')
  await tick()
  assert.equal((await read(other)).id, 'b')
  now = row.expires
  assert.equal(await read(other), null)
  await tick()
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 0)
})

test('brief checks, draft review, tenant isolation and atomic duplicate prevention', async (t) => {
  const { alice, bob, call, state, send, tick } = fixture(t)
  const { body } = await call('generate', { data: brief })
  assert.equal(body.source, 'template')
  assert.deepEqual(Object.keys(body.variants).sort(), [...brief.channels].sort())
  await send('generate', { ...brief, channels: ['x', 'x'] }, 400)
  await send('generate', { ...brief, channels: ['unsupported'] }, 400)
  const draft = { ...item(), content: body.variants.xiaohongshu }
  await send('posts', { items: [draft] })
  // The first insert in a failed batch must also roll back.
  await send('posts', { items: [item('linkedin'), draft] }, 409)
  await tick()
  const {
    posts: [post, ...others],
  } = await state(alice)
  assert.equal(others.length, 0)
  assert.equal(post.status, 'draft')
  assert.equal(post.connection, null)
  assert.deepEqual((await state(bob)).posts, [])
  const approval = { items: [draft], edit: true, approved: true, updated: post.updated }
  await send('posts', approval, 409, bob)
  await send('action', { action: 'remove', id: post.id }, 409, bob)
  await send('posts', { ...approval, updated: post.updated - 1 }, 409)
  await send('posts', approval)
  await send('posts', approval, 409)
  assert.equal((await state(alice)).posts[0].status, 'scheduled')
  await send('action', { id: post.id, action: 'cancel' }, 409, bob)
  await tick()
  const handoff = (await state(alice)).posts[0]
  assert.equal(handoff.status, 'manual')
  assert.equal(handoff.attempts, 0)
  assert.equal(handoff.remote_id, null)
  await send('action', { id: post.id, action: 'done' })
  assert.equal((await state(alice)).posts[0].status, 'done')
  await send('action', { id: post.id, action: 'cancel' }, 409)
  assert.ok((await call('health')).body.cron > 0)
})

test('cancellation, cleanup and invalid inputs cannot trigger publication', async (t) => {
  const { send, state, alice, tick } = fixture(t)
  const post = item('x')
  for (const invalid of [{ due: 1 }, { content: '长'.repeat(141) }, { id: 'not-a-uuid' }, { content: ' ' }]) {
    await send('posts', { items: [{ ...post, ...invalid }], approved: true }, 400)
  }
  await send('posts', { items: [post], approved: true })
  await send('action', { id: post.id, action: 'cancel' })
  await tick()
  assert.equal((await state(alice)).posts[0].status, 'cancelled')
  await send('action', { id: post.id, action: 'remove' })
  assert.deepEqual((await state(alice)).posts, [])
})

test('connected accounts stay private and re-authorization invalidates old approvals', async (t) => {
  const { sql, alice, bob, send, state, tick } = fixture(t)
  const config = { channel: 'x', label: 'Test', credentials: { token: 'synthetic-grant-token' } }
  await send('connect', { ...config, credentials: { token: '' } }, 400)
  await send('connect', config)
  const first = await state(alice)
  const [link] = first.connections
  assert.deepEqual(Object.keys(link).sort(), ['channel', 'id', 'label'])
  assert.ok(!JSON.stringify(first).includes(config.credentials.token))
  const cipher = sql.prepare('SELECT cipher FROM connections').get().cipher
  assert.ok(cipher && !cipher.includes(config.credentials.token))
  assert.deepEqual((await state(bob)).connections, [])
  const connected = { ...item('x'), connection: link.id }
  const approval = { approved: true, items: [connected] }
  await send('posts', approval, 409, bob)
  await send('posts', approval)
  await send('connect', config)
  const [replacement] = (await state(alice)).connections
  assert.notEqual(replacement.id, link.id)
  await tick()
  assert.equal((await state(alice)).posts[0].status, 'failed')
  await send('posts', { approved: true, items: [{ ...item('x'), connection: replacement.id }] })
  await send('disconnect', { channel: 'x' })
  await tick()
  const current = await state(alice)
  assert.deepEqual(current.connections, [])
  assert.deepEqual(
    current.posts.map((p) => p.status),
    ['failed', 'failed'],
  )
})

test('a recurring brief produces review-only drafts once, stays private and can be stopped', async (t) => {
  const { alice, bob, send, state, tick } = fixture(t)
  const next = Date.now() - 1000
  await send('routine', { ...brief, next, days: 2 }, 400)
  await send('routine', { ...brief, next, days: 7 })
  await tick()
  await tick()
  const current = await state(alice)
  assert.deepEqual(current.routine.brief, brief)
  assert.equal(current.routine.next_run, next + 7 * 86400000)
  assert.deepEqual(current.posts.map((p) => p.channel).sort(), [...brief.channels].sort())
  for (const post of current.posts) {
    assert.equal(post.status, 'draft')
    assert.equal(post.connection, null)
    assert.equal(post.attempts, 0)
  }
  assert.equal((await state(bob)).routine, null)
  assert.deepEqual((await state(bob)).posts, [])
  await send('routine', { stop: true })
  assert.equal((await state(alice)).routine, null)
})

test('trial signup requires consent and limits requests without duplicating a lead', async (t) => {
  const { call, sql } = fixture(t)
  const data = { email: 'Demo@example.org', plan: 'Solo', consent: true }
  await call('access', { data: { ...data, consent: false }, status: 400 })
  for (let n = 0; n < 4; n++) await call('access', { data })
  await call('access', { data, status: 429 })
  const leads = sql.prepare('SELECT email FROM leads').all()
  assert.deepEqual(
    leads.map((row) => row.email),
    ['demo@example.org'],
  )
})

test('routine drafts and interactive generation share a daily per-workspace budget', async (t) => {
  const now = Date.UTC(2027, 0, 1, 12)
  t.mock.method(Date, 'now', () => now)
  const { sql, env, alice, bob, send, state, tick } = fixture(t)
  env.AI = {
    run: t.mock.fn(async () => ({
      response: {
        xiaohongshu: '周六深圳设计工作坊',
        linkedin: 'Join a design workshop in Shenzhen this Saturday.',
      },
    })),
  }
  sql
    .prepare('INSERT INTO counters(day,scope,used) VALUES (?,?,?)')
    .run(Math.floor(now / 86400000), 'ai:a', 39)
  await send('routine', { ...brief, next: now, days: 1 })
  await tick()
  assert.equal(env.AI.run.mock.callCount(), 1)
  assert.equal((await send('generate', brief)).body.source, 'template')
  await send('routine', { ...brief, next: now, days: 1 })
  await tick()
  const result = await state(alice)
  assert.match(result.routine.last_result, /AI 次数已用完.*本地模板/)
  assert.equal(result.posts.filter((p) => p.detail === result.routine.last_result).length, 2)
  assert.equal(env.AI.run.mock.callCount(), 1)
  assert.equal((await send('generate', brief, 200, bob)).body.source, 'ai')
  assert.equal(env.AI.run.mock.callCount(), 2)
})

function campaignPost() {
  return {
    ...item(),
    campaign: '深圳设计 2027',
    destination: 'https://example.org/visit?ticket=early&utm_source=old#signup',
  }
}

test('campaign links preserve the original copy, validate targets and count only active redirects', async (t) => {
  const { send, env, sql, state, alice, tick } = fixture(t)
  const post = campaignPost()
  const visit = async (id, status, opts) => {
    const response = await worker.fetch(new Request(origin + '/r/' + id, opts), env)
    assert.equal(response.status, status)
    assert.match(response.headers.get('cache-control'), /no-store/)
    if (status === 404) assert.equal(response.headers.get('location'), null)
    else return new URL(response.headers.get('location'))
  }
  const copy = publishCopy(post)
  assert.ok(copy.startsWith(post.content))
  assert.ok(copy.endsWith('https://sharex.us/r/' + post.id))
  assert.equal(publishCopy({ ...post, destination: '' }), post.content)
  for (const destination of [
    'http://example.org',
    '/private',
    'https://localhost/',
    'https://127.0.0.1/',
    'https://user:pass@example.org/',
    'https://sharex.us/r/' + post.id,
  ]) {
    await send('posts', { items: [{ ...post, destination }] }, 400)
  }
  await send('posts', { items: [{ ...post, campaign: 'X'.repeat(81) }] }, 400)
  await send('posts', { items: [{ ...post, channel: 'x', content: 'X'.repeat(140) }], approved: true }, 400)
  await visit(randomUUID(), 404)
  await send('posts', { items: [post], approved: false })
  const [draft] = (await state(alice)).posts
  assert.equal(draft.content, post.content)
  assert.equal(draft.campaign, post.campaign)
  assert.equal(draft.destination, post.destination)
  await visit(post.id, 404)
  await send('posts', { items: [post], edit: true, updated: draft.updated, approved: true })
  await visit(post.id, 404)
  await tick()
  await visit(post.id, 302, { method: 'HEAD' })
  await visit(post.id, 302, { headers: { 'Sec-Purpose': 'prefetch' } })
  await visit(post.id, 404, { method: 'POST' })
  assert.equal((await state(alice)).posts[0].clicks, 0)
  const location = await visit(post.id, 302)
  assert.equal(location.origin + location.pathname, 'https://example.org/visit')
  assert.equal(location.hash, '#signup')
  assert.deepEqual(location.searchParams.getAll('utm_source'), [post.channel])
  assert.equal(location.searchParams.get('utm_medium'), 'social')
  assert.equal(location.searchParams.get('utm_campaign'), post.campaign)
  assert.equal(location.searchParams.get('sx_post'), post.id)
  assert.equal(location.searchParams.get('ticket'), 'early')
  assert.equal((await state(alice)).posts[0].clicks, 1)
  await send('action', { id: post.id, action: 'done' })
  await visit(post.id, 302)

  // Cover delivery states without issuing provider requests.
  for (const status of ['sending', 'sent', 'unknown', 'failed', 'cancelled']) {
    sql.prepare('UPDATE posts SET status=? WHERE id=?').run(status, post.id)
    await visit(post.id, ['failed', 'cancelled'].includes(status) ? 404 : 302)
  }
  assert.equal((await state(alice)).posts[0].clicks, 5)
  const plain = item()
  await send('posts', { items: [plain], approved: true })
  await tick()
  await visit(plain.id, 404)
})

test('an approved direct job sends the tracking link once without altering the draft text', async (t) => {
  const deliveries = []
  const { send, state, alice, tick } = fixture(t, async (url, init) => {
    deliveries.push(await new Request(url, init).json())
    return Response.json({ data: { id: '123' } })
  })
  await send('connect', { channel: 'x', label: 'Test', credentials: { token: 'synthetic-grant-token' } })
  const [connection] = (await state(alice)).connections
  const post = { ...campaignPost(), channel: 'x', connection: connection.id }
  await send('posts', { items: [post], approved: true })
  await tick()
  await tick()
  assert.deepEqual(deliveries, [{ text: publishCopy(post) }])
  const [saved] = (await state(alice)).posts
  assert.equal(saved.content, post.content)
  assert.equal(saved.status, 'sent')
})

test('event idempotency, eligibility, integer cents and cross-workspace accounting', async (t) => {
  const { send, call, sql, state, alice, bob, tick } = fixture(t)
  const first = campaignPost(),
    second = campaignPost()
  const lead = { postId: first.id, eventId: randomUUID(), type: 'lead' }
  const sale = { postId: first.id, eventId: randomUUID(), type: 'sale', valueCents: 10000 }
  await call('events', { data: lead, status: 401 })
  await send('posts', { items: [first], approved: true })
  await send('posts', { items: [second], approved: true }, 200, bob)
  const ineligible = 404
  await send('events', lead, ineligible)
  await tick()
  await send('events', lead, ineligible, bob)
  await send('events', { ...lead, postId: second.id }, ineligible)
  await send('events', { ...lead, type: 'refund' }, 400)
  await send('events', { ...lead, valueCents: 100 }, 400)
  await send('events', { ...lead, eventId: ' ' }, 400)
  for (const valueCents of [undefined, 0, 1.5, -5, '1099', 100_000_001]) {
    await send('events', { ...sale, valueCents }, 400)
  }
  assert.equal((await send('events', lead)).body.duplicate, false)
  assert.equal((await send('events', lead)).body.duplicate, true)
  const pair = await Promise.all([send('events', sale), send('events', sale)])
  assert.deepEqual(pair.map((result) => result.body.duplicate).sort(), [false, true])
  await send('events', { ...sale, valueCents: 9900 }, 409)
  assert.equal(
    sql.prepare('SELECT COALESCE(SUM(first_paid_cents),0) n FROM members WHERE first_paid_live=1').get().n,
    0,
  )
  // Two workspaces may independently receive the same provider event identifier.
  await send('events', { ...sale, postId: second.id, valueCents: 599 }, 200, bob)
  const metrics = async (token) => {
    const [{ leads, sales, revenue_cents }] = (await state(token)).posts
    return [leads, sales, revenue_cents]
  }
  assert.deepEqual(await metrics(alice), [1, 1, 10000])
  assert.deepEqual(await metrics(bob), [0, 1, 599])
  for (const status of ['draft', 'sending', 'failed', 'cancelled']) {
    sql.prepare('UPDATE posts SET status=? WHERE id=?').run(status, first.id)
    await send('events', { ...lead, eventId: randomUUID() }, ineligible)
  }
  assert.deepEqual(await metrics(alice), [1, 1, 10000])
  for (const status of ['done', 'sent', 'unknown']) {
    sql.prepare('UPDATE posts SET status=? WHERE id=?').run(status, first.id)
    await send('events', { ...lead, eventId: randomUUID() })
  }
  assert.deepEqual(await metrics(alice), [4, 1, 10000])
})

test('scoped agent keys enforce least privilege and can only be revoked by their workspace', async (t) => {
  const { sql, call, send, state, alice, bob, tick } = fixture(t)
  const denied = [401, 403]
  const issue = async (scope) => {
    const { body } = await send('keys', { scope, name: 'Test ' + scope })
    assert.ok(body.id && body.token.startsWith('sxa_'))
    const stored = sql.prepare('SELECT * FROM agent_keys WHERE id=?').get(body.id)
    assert.ok(stored && !JSON.stringify(stored).includes(body.token))
    assert.ok(!JSON.stringify(await state(alice)).includes(body.token))
    return body
  }
  await send('keys', { scope: 'owner', name: 'Test' }, 400)
  await call('keys', { data: { scope: 'report', name: 'Test' }, status: 401 })
  const draft = await issue('draft'),
    report = await issue('report'),
    event = await issue('event')
  const keys = [draft, report, event]
  assert.equal(new Set(keys.map((key) => key.token)).size, 3)
  const post = campaignPost(),
    other = campaignPost()
  const data = { items: [post], approved: false }
  const approval = { items: [post], approved: true }
  const lead = { postId: post.id, eventId: randomUUID(), type: 'lead' }
  const login = await call('login', { data: { token: alice } })
  const cookie = login.cookie.split(';')[0]
  for (const { token } of keys) {
    await call('state', { token, status: denied })
    await call('state', { token, cookie, status: denied })
    await call('login', { data: { token }, status: denied })
    await send('keys', { scope: 'event', name: 'Unexpected' }, denied, token)
    await send('keys/revoke', { id: report.id }, denied, token)
    await send('routine', { stop: true }, denied, token)
    await send('disconnect', { channel: 'x' }, denied, token)
    await send('posts', approval, denied, token)
    await send('posts', { items: [{ ...post, connection: randomUUID() }] }, denied, token)
    if (token !== draft.token) {
      await send('posts', data, denied, token)
      await send('generate', brief, denied, token)
    }
    if (token !== report.token) await call('report', { token, status: denied })
    if (token !== event.token) await send('events', lead, denied, token)
  }
  assert.equal((await send('generate', brief, 200, draft.token)).body.source, 'template')
  await send('posts', data, 200, draft.token)
  const [created] = (await state(alice)).posts
  assert.equal(created.status, 'draft')
  assert.equal(created.connection, null)
  const edit = { ...approval, edit: true, updated: created.updated }
  await send('posts', edit, denied, draft.token)
  await send('posts', { ...edit, approved: false }, denied, draft.token)
  await send('action', { action: 'remove', id: post.id }, denied, draft.token)
  await send('posts', edit)
  await send('posts', { items: [other], approved: true }, 200, bob)
  await tick()
  await send('events', { ...lead, postId: other.id }, 404, event.token)
  await send('events', lead, 200, event.token)
  await send('keys/revoke', { id: report.id }, 404, bob)
  const reportData = (await call('report', { token: report.token })).body
  assert.equal(reportData.posts.length, 1)
  assert.equal(reportData.posts[0].id, post.id)
  assert.equal(reportData.posts[0].leads, 1)
  assert.ok(!Object.hasOwn(reportData.posts[0], 'content'))
  assert.ok(!Object.hasOwn(reportData.posts[0], 'destination'))
  assert.ok(!JSON.stringify(reportData).includes(post.content))
  for (const { token, id } of keys) {
    await send('keys/revoke', { id })
    await call('state', { token, status: denied })
  }
  await send('posts', { items: [item()], approved: false }, denied, draft.token)
  await send('events', { ...lead, eventId: randomUUID() }, denied, event.token)
  await call('report', { token: report.token, status: denied })
})

test('stale workspace forms cannot write into another account and rotation revokes scoped keys', async (t) => {
  const { call, send, sql, alice, bob, state } = fixture(t)
  const cookie = (await call('login', { data: { token: bob } })).cookie.split(';')[0]
  const data = { name: 'Integration', scope: 'report' }
  await call('keys', { cookie, headers: { 'X-ShareX-Workspace': 'a' }, data, status: 409 })
  const delegated = (await send('keys', data)).body.token
  const second = (await call('keys', { cookie, headers: { 'X-ShareX-Workspace': 'b' }, data })).body.token
  assert.equal((await state(bob)).keys.length, 1)
  await call('report', { token: delegated })
  sql.prepare("UPDATE workspaces SET token_hash='rotated' WHERE id='a'").run()
  await call('report', { token: delegated, status: 401 })
  await call('report', { token: second })
  assert.equal((await state(alice)).workspace, null)
})

test('preserve referrals and conversions through cancellation attempts, attribute pilot applications separately', async (t) => {
  const { send, sql, env, tick, alice, state } = fixture(t)
  const p = { ...item(), destination: 'https://sharex.us/?trial=1' }
  const q = { ...item('linkedin'), destination: p.destination }
  await send('posts', { items: [p, q], approved: true })
  await tick()
  await send('action', { id: q.id, action: 'cancel' })
  await send('action', { id: q.id, action: 'remove' }, 409)
  const link = await worker.fetch(new Request('https://sharex.us/r/' + p.id), env)
  assert.equal(link.status, 302)
  await send('action', { id: p.id, action: 'cancel' }, 409)
  const consent = { plan: 'Team', consent: true }
  await send('access', { ...consent, email: 'first@example.org', sourcePost: p.id })
  await send('access', { ...consent, email: 'second@example.org', sourcePost: q.id })
  assert.equal(
    sql.prepare("SELECT source_post FROM leads WHERE email='first@example.org'").get().source_post,
    p.id,
  )
  assert.equal(
    sql.prepare("SELECT source_post FROM leads WHERE email='second@example.org'").get().source_post,
    null,
  )
  assert.equal((await state(alice)).posts.find((x) => x.id === p.id).leads, 0)
  const manual = item()
  await send('posts', { items: [manual], approved: true })
  await tick()
  await send('events', { type: 'sale', postId: manual.id, eventId: 'order-001', valueCents: 900 })
  await send('action', { id: manual.id, action: 'cancel' }, 409)
  await send('action', { id: manual.id, action: 'remove' }, 409)
  assert.equal((await state(alice)).posts.find((x) => x.id === manual.id).revenue_cents, 900)
})

const signupData = {
  name: '深圳设计组',
  plan: 'Solo',
  prompt: '面向设计团队的产品包装工作坊，周六在深圳举行。',
  audience: '品牌设计师',
  goal: '预约体验课',
  destination: 'https://example.org/registration',
  consent: true,
}
const trialWeek = 7 * 86400000

test('signup creates an isolated seven-day trial with a one-time key and an opaque login session', async (t) => {
  const start = Date.UTC(2027, 1, 12, 8)
  t.mock.method(Date, 'now', () => start)
  const { call, state, alice, sql, send } = fixture(t)
  const existing = await state(alice)
  assert.equal(existing.profile, null)
  assert.equal(existing.billing.status, 'internal')
  assert.equal(existing.billing.access, true)
  const created = await call('signup', { data: signupData })
  const { profile, token } = created.body
  assert.ok(/^sx_[\w-]{43}$/.test(token))
  assert.equal(profile.trialEnd, start + trialWeek)
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(created.cookie.includes(flag))
  assert.ok(!created.cookie.includes(token))
  const cookie = created.cookie.split(';')[0]
  const trial = (await call('state', { cookie })).body
  assert.equal(trial.workspace.name, signupData.name)
  assert.deepEqual(trial.profile, profile)
  assert.deepEqual((await state(token)).workspace, trial.workspace)
  assert.equal(trial.billing.status, 'trial')
  assert.equal(trial.billing.access, true)
  assert.equal(trial.billing.ready, false)
  assert.equal(trial.billing.plan, null)
  const owner = sql.prepare('SELECT token_hash FROM workspaces WHERE id=?').get(trial.workspace.id)
  assert.equal(owner.token_hash, createHash('sha256').update(token).digest('hex'))
  const visible = JSON.stringify(trial)
  assert.ok(!visible.includes(token) && !visible.includes(owner.token_hash))
  assert.doesNotMatch(visible, /stripe_(?:customer|subscription)|customerId|subscriptionId|secret_hash/i)

  // Identical display names must not merge workspaces or turn signup into a key recovery endpoint.
  const second = await call('signup', {
    data: { ...signupData, plan: 'Team', destination: undefined, prompt: '独立开发者的演示活动。' },
  })
  const other = await state(second.body.token)
  assert.notEqual(other.workspace.id, trial.workspace.id)
  assert.ok(second.body.token !== token)
  assert.ok(!JSON.stringify(other).includes(signupData.prompt))
  const privatePost = item()
  await send('posts', { items: [privatePost] }, 200, token)
  assert.ok((await state(token)).posts.some((post) => post.id === privatePost.id))
  for (const key of [alice, second.body.token]) {
    const different = await state(key)
    assert.ok(!different.posts.some((post) => post.id === privatePost.id))
    assert.ok(!JSON.stringify(different).includes(signupData.prompt))
  }
  assert.equal((await state()).workspace, null)
})

test('signup requires explicit consent and a complete brief before provisioning', async (t) => {
  const { call, sql } = fixture(t)
  const count = () => sql.prepare('SELECT count(*) AS n FROM workspaces').get().n
  const initial = count()
  const invalid = [
    { consent: false },
    { name: ' ' },
    { plan: 'internal' },
    { prompt: '' },
    { audience: '' },
    { goal: '' },
    { destination: 'http://example.org/register' },
  ]
  for (const [i, fields] of invalid.entries()) {
    const headers = { 'CF-Connecting-IP': '192.0.2.' + (i + 1) }
    const result = await call('signup', { data: { ...signupData, ...fields }, headers, status: 400 })
    assert.equal(result.cookie, null)
    assert.ok(!Object.hasOwn(result.body, 'token'))
  }
  assert.equal(count(), initial)
})

test('signup limits successful workspaces per IP and UTC day without blocking another IP', async (t) => {
  let now = Date.UTC(2027, 1, 12, 23, 59, 58)
  t.mock.method(Date, 'now', () => now)
  const { call, sql } = fixture(t)
  const count = () => sql.prepare('SELECT count(*) AS n FROM workspaces').get().n
  const initial = count()
  const signup = (ip, status = 200) =>
    call('signup', {
      data: { ...signupData, name: '设计组 ' + count(), plan: 'Team' },
      headers: { 'CF-Connecting-IP': ip },
      status,
    })
  for (let i = 0; i < 5; i++) await signup('192.0.2.10')
  const blocked = await signup('192.0.2.10', 429)
  assert.equal(blocked.cookie, null)
  assert.equal(count(), initial + 5)
  await signup('192.0.2.11')
  now += 3000
  await signup('192.0.2.10')
  assert.equal(count(), initial + 7)
})

test('billing fails closed when Stripe is unavailable and support tickets stay private', async (t) => {
  const { call, send, state, alice } = fixture(t)
  const { token } = (await call('signup', { data: signupData })).body
  const draft = (await send('keys', { name: 'Draft bot', scope: 'draft' }, 200, token)).body
  for (const [path, data] of [
    ['billing/checkout', { plan: 'Team' }],
    ['billing/portal', {}],
  ]) {
    await call(path, { data, status: 401 })
    await send(path, data, 403, draft.token)
    await send(path, data, 503, token)
  }
  await call('stripe/webhook', { data: {}, status: 503 })
  const after = await state(token)
  assert.equal(after.billing.status, 'trial')
  assert.equal(after.billing.plan, null)
  const ticket = {
    category: 'help',
    email: 'customer@example.org',
    message: '请协助核对该工作区内的试用截止时间。',
  }
  await call('support', { data: ticket, status: 401 })
  await send('support', ticket, 403, draft.token)
  for (const patch of [{ email: 'invalid' }, { message: ' ' }, { category: 'owner' }]) {
    await send('support', { ...ticket, ...patch }, 400, token)
  }
  for (const category of ['help', 'billing', 'delete'])
    await send('support', { ...ticket, category }, 200, token)
  const other = JSON.stringify(await state(alice))
  assert.ok(!other.includes(ticket.message) && !other.includes(ticket.email))
})

test('expired trial blocks delegated access but preserves owner reporting and shutdown controls', async (t) => {
  let now = Date.UTC(2027, 1, 12, 8)
  t.mock.method(Date, 'now', () => now)
  const { call, send, state, tick, alice } = fixture(t)
  const { token, profile } = (await call('signup', { data: signupData })).body
  const issue = async (scope) => (await send('keys', { name: 'Trial ' + scope, scope }, 200, token)).body
  const draft = await issue('draft')
  const report = await issue('report')
  const event = await issue('event')
  const config = { channel: 'x', label: 'Trial', credentials: { token: 'synthetic-grant-token' } }
  await send('connect', config, 200, token)
  const completed = item()
  await send('posts', { items: [completed], approved: true }, 200, token)
  await tick()
  await send('action', { id: completed.id, action: 'done' }, 200, token)
  const upcoming = { ...item(), due: profile.trialEnd + 86400000 }
  await send('posts', { items: [upcoming], approved: true }, 200, token)
  const routine = { ...brief, days: 7, next: now + 60000 }
  await send('routine', routine, 200, token)
  now = profile.trialEnd - 1
  assert.equal((await state(token)).billing.access, true)
  await send('posts', { items: [item()], approved: false }, 200, draft.token)
  const before = await state(token)
  now = profile.trialEnd
  const expired = await state(token)
  assert.equal(expired.billing.status, 'expired')
  assert.equal(expired.billing.access, false)
  assert.equal(expired.workspace.id, before.workspace.id)
  await call('report', { token: report.token, status: 402 })
  const { posts } = (await call('report', { token })).body
  assert.ok(posts.some((post) => post.id === completed.id))
  assert.ok(!JSON.stringify(posts).includes(signupData.prompt))
  const lead = { type: 'lead', eventId: randomUUID(), postId: completed.id }
  for (const key of [token, draft.token]) {
    await send('generate', brief, 402, key)
    await send('posts', { items: [item()], approved: false }, 402, key)
  }
  for (const key of [token, event.token]) await send('events', lead, 402, key)
  await send('posts', { items: [item()], approved: true }, 402, token)
  await send('keys', { name: 'Blocked', scope: 'draft' }, 402, token)
  await send('routine', { ...routine, next: now + 60000 }, 402, token)
  await send('connect', config, 402, token)
  const after = await state(token)
  assert.deepEqual(after.posts, before.posts)
  assert.deepEqual(after.connections, before.connections)
  assert.deepEqual(after.keys, before.keys)
  await send('action', { id: upcoming.id, action: 'cancel' }, 200, token)
  await send('routine', { stop: true }, 200, token)
  await send('disconnect', { channel: 'x' }, 200, token)
  await send('keys/revoke', { id: report.id }, 200, token)
  await call('report', { token: report.token, status: 401 })
  const final = await state(token)
  assert.equal(final.routine, null)
  assert.equal(final.connections.length, 0)
  assert.equal(final.posts.find((post) => post.id === upcoming.id).status, 'cancelled')
  const cookie = (await call('login', { data: { token } })).cookie.split(';')[0]
  await call('logout', { cookie, data: {} })
  assert.equal((await call('state', { cookie })).body.workspace, null)
  await send('posts', { items: [item()] }, 200, alice)
})

test('Cron skips expired workspaces without interrupting unaffected workspaces', async (t) => {
  let now = Date.UTC(2027, 1, 12, 8)
  t.mock.method(Date, 'now', () => now)
  const { call, send, state, tick, alice } = fixture(t)
  const { token, profile } = (await call('signup', { data: signupData })).body
  const config = { channel: 'x', label: 'Trial', credentials: { token: 'synthetic-grant-token' } }
  await send('connect', config, 200, token)
  const trial = await state(token)
  const [connection] = trial.connections
  const direct = { ...item('x'), connection: connection.id }
  const manual = item()
  const active = item()
  await send('posts', { items: [direct, manual], approved: true }, 200, token)
  await send('posts', { items: [active], approved: true }, 200, alice)
  await send('routine', { ...brief, next: now, days: 7 }, 200, token)
  await send('routine', { ...brief, next: now + 60000, days: 7 }, 200, alice)
  // Simulate a backlog whose scheduled minute is already past at the time of dispatch.
  now = profile.trialEnd + 1
  await tick()
  await tick()
  const expired = await state(token)
  assert.equal(expired.posts.length, trial.posts.length + 2)
  for (const id of [direct.id, manual.id]) {
    const saved = expired.posts.find((p) => p.id === id)
    assert.ok(!['manual', 'sending', 'sent', 'done'].includes(saved.status))
    assert.equal(saved.attempts, 0)
  }
  const internal = await state(alice)
  assert.equal(internal.posts.find((p) => p.id === active.id).status, 'manual')
  assert.equal(internal.posts.filter((p) => p.status === 'draft').length, brief.channels.length)
})

test('client-supplied membership fields cannot grant access or expose payment and support internals', async (t) => {
  const { call, sql, state, send, alice } = fixture(t)
  const data = {
    ...signupData,
    workspace: 'a',
    status: 'active',
    paidUntil: Date.now() + trialWeek * 4,
    trialEnd: Date.now() + trialWeek * 4,
    billing: { access: true, status: 'active', plan: 'Agent' },
  }
  const { token, profile } = (await call('signup', { data })).body
  const mine = await state(token)
  assert.notEqual(mine.workspace.id, 'a')
  assert.ok(profile.trialEnd < data.trialEnd)
  assert.equal(mine.billing.status, 'trial')
  assert.equal(mine.billing.paidUntil, 0)
  assert.equal(mine.billing.plan, null)
  assert.equal((await state(alice)).billing.status, 'internal')
  const id = mine.workspace.id
  const markers = [
    'cus_private',
    'sub_private',
    'cs_private',
    'https://example.org/private-session',
    'private-key',
  ]
  sql
    .prepare(
      'UPDATE members SET customer=?,subscription=?,checkout_id=?,checkout_url=?,checkout_key=? WHERE workspace=?',
    )
    .run(...markers, id)
  for (const visible of [await state(token), await state(alice), (await call('report', { token })).body]) {
    assert.ok(markers.every((value) => !JSON.stringify(visible).includes(value)))
  }
  const ticket = {
    category: 'billing',
    email: 'user@example.org',
    message: '请核对试用截止日期。',
    workspace: 'a',
  }
  for (let n = 0; n < 5; n++) await send('support', ticket, 200, token)
  await send('support', ticket, 429, token)
  const rows = sql.prepare('SELECT workspace FROM support_requests').all()
  assert.equal(rows.length, 5)
  assert.ok(rows.every((row) => row.workspace === id))
})

test('workspace GTM profile editing, report query filtering and utm_content variant attribution', async (t) => {
  let now = Date.UTC(2027, 2, 10, 9)
  t.mock.method(Date, 'now', () => now)
  const { call, send, state, env, tick } = fixture(t)
  const { token, profile } = (
    await call('signup', {
      data: { ...signupData, brand: '保持克制事实表达', segment: 'consulting' },
    })
  ).body
  assert.equal(profile.brand, '保持克制事实表达')
  assert.equal(profile.segment, 'consulting')

  // Delegated Agent keys cannot modify workspace GTM profile.
  const draftKey = (await send('keys', { name: 'Draft', scope: 'draft' }, 200, token)).body
  const reportKey = (await send('keys', { name: 'Report', scope: 'report' }, 200, token)).body
  await send('profile', { ...signupData, name: 'Hijack' }, 403, draftKey.token)
  await call('profile', { data: signupData, status: 401 })

  // Owner updates GTM positioning and default HTTPS destination.
  const updatedProfile = {
    name: 'NorthStar 增长团队',
    prompt: '为 B2B 团队搭建双角度社媒实验与线索归因看板。',
    audience: 'B2B 销售与市场负责人',
    goal: '预约 20 分钟诊断',
    destination: 'https://example.org/diagnosis',
    brand: '不夸大承诺，突出 7 天对比实验',
  }
  await send('profile', { ...updatedProfile, destination: 'http://insecure.example' }, 400, token)
  await send('profile', updatedProfile, 200, token)
  const refreshed = await state(token)
  assert.equal(refreshed.workspace.name, 'NorthStar 增长团队')
  assert.equal(refreshed.profile.goal, '预约 20 分钟诊断')
  assert.equal(refreshed.profile.brand, '不夸大承诺，突出 7 天对比实验')
  assert.equal(refreshed.profile.segment, 'consulting')

  // Create two campaign posts and verify utm_content + filtered GET /api/report.
  const postA = {
    ...item('linkedin'),
    campaign: 'Q1-B2B',
    destination: 'https://example.org/diagnosis',
  }
  const postB = {
    ...item('xiaohongshu'),
    campaign: 'Q1-Creator',
    destination: 'https://example.org/diagnosis?utm_content=custom_slot',
  }
  await send('posts', { items: [postA, postB], approved: true }, 200, token)
  await tick()
  const redirA = await worker.fetch(new Request(origin + '/r/' + postA.id), env)
  assert.equal(new URL(redirA.headers.get('location')).searchParams.get('utm_content'), postA.id)
  const redirB = await worker.fetch(new Request(origin + '/r/' + postB.id), env)
  assert.equal(new URL(redirB.headers.get('location')).searchParams.get('utm_content'), 'custom_slot')

  const byCampaign = (await call('report?campaign=Q1-B2B', { token: reportKey.token })).body
  assert.equal(byCampaign.posts.length, 1)
  assert.equal(byCampaign.posts[0].id, postA.id)
  assert.equal(byCampaign.posts[0].clicks, 1)

  const byChannel = (await call('report?channel=xiaohongshu&status=manual', { token: reportKey.token })).body
  assert.equal(byChannel.posts.length, 1)
  assert.equal(byChannel.posts[0].id, postB.id)
  await call('report?channel=invalid', { token: reportKey.token, status: 400 })
  await call('report?status=invalid', { token: reportKey.token, status: 400 })

  // Expired trial blocks profile modification.
  now = profile.trialEnd + 1000
  await send('profile', updatedProfile, 402, token)
})

test('Agent use defaults to Solo and neither retired nor quote-only plans are self-serve', async (t) => {
  const { call, sql, state, send } = fixture(t)
  const data = { ...signupData, segment: 'agent', plan: undefined }
  const { token, workspaceId, profile } = (await call('signup', { data })).body
  assert.equal(profile.plan, 'Solo')
  assert.equal(profile.segment, 'agent')
  const contact = { consent: true, email: 'studio@example.org' }
  for (const plan of ['Agent', 'Platform']) {
    await call('signup', { data: { ...data, plan }, status: 400 })
    await call('access', { data: { ...contact, plan }, status: 400 })
    await send('profile', { ...data, plan }, 400, token)
    for (const interval of ['month', 'year']) {
      await send('billing/checkout', { plan, interval }, 400, token)
    }
  }
  await call('contact', { data: { ...contact, category: 'help', message: 'Platform 企业询价' } })
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM support_requests WHERE workspace IS NULL').get().n, 1)
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM members').get().n, 1)
  const status = (await state(token)).billing
  assert.equal(status.plan, null)
  assert.equal(status.pending, null)
  // A historical preference must not surface as a price or change an existing paid subscription.
  sql
    .prepare("UPDATE members SET profile=?,plan='Agent',status='active',paid_until=? WHERE workspace=?")
    .run(JSON.stringify({ ...profile, plan: 'Agent' }), Date.now() + trialWeek * 2, workspaceId)
  const legacy = await state(token)
  assert.equal(legacy.profile.plan, 'Solo')
  assert.equal(legacy.billing.plan, 'Agent')
  assert.equal(legacy.billing.access, true)
  await send('profile', data, 200, token)
  assert.equal((await state(token)).billing.plan, 'Agent')
})

test('uploading external drafts costs no AI runs and delegated generation shares each workspace budget', async (t) => {
  const now = Date.UTC(2027, 2, 10, 9)
  t.mock.method(Date, 'now', () => now)
  const { sql, env, call, send } = fixture(t)
  env.AI = {
    run: t.mock.fn(async () => ({
      response: {
        xiaohongshu: '周六深圳设计工作坊',
        linkedin: 'Join a design workshop in Shenzhen this Saturday.',
      },
    })),
  }
  for (const [plan, budget] of [
    [null, 5],
    ['Solo', 20],
    ['Team', 40],
    ['Agent', 80],
  ]) {
    const { token, workspaceId } = (await call('signup', { data: signupData })).body
    if (plan) {
      sql
        .prepare("UPDATE members SET plan=?,status='active',paid_until=? WHERE workspace=?")
        .run(plan, now + trialWeek * 2, workspaceId)
    }
    const key = (await send('keys', { name: 'Drafting', scope: 'draft' }, 200, token)).body
    sql
      .prepare('INSERT INTO counters(day,scope,used) VALUES(?,?,?)')
      .run(Math.floor(now / 86400000), 'ai:' + workspaceId, budget - 1)
    const before = env.AI.run.mock.callCount()
    await send('posts', { items: [item()] }, 200, key.token)
    assert.equal(env.AI.run.mock.callCount(), before)
    assert.equal((await send('generate', brief, 200, key.token)).body.source, 'ai')
    assert.equal((await send('generate', brief, 200, token)).body.source, 'template')
    assert.equal((await send('generate', brief, 200, key.token)).body.source, 'template')
    assert.equal(env.AI.run.mock.callCount(), before + 1)
  }
})

for (const plan of ['Solo', 'Team', 'Agent']) {
  test(
    plan + ' keeps trial keys, permits new scoped keys, and suspends delegated reads and writes at expiry',
    async (t) => {
      let now = Date.UTC(2027, 1, 12, 8)
      t.mock.method(Date, 'now', () => now)
      const { call, sql, state, send, tick } = fixture(t)
      const { token, workspaceId } = (await call('signup', { data: signupData })).body
      assert.ok(workspaceId)
      assert.equal((await state(token)).workspace.id, workspaceId)
      const issue = async (scope) => (await send('keys', { name: scope, scope }, 200, token)).body
      const reporting = await issue('report')
      const drafting = await issue('draft')
      const events = await issue('event')
      await call('report', { token: reporting.token })
      sql
        .prepare("UPDATE members SET plan=?,status='active',paid_until=? WHERE workspace=?")
        .run(plan, now + trialWeek * 2, workspaceId)
      now += trialWeek + 1
      const post = item()
      await send('posts', { items: [post], approved: true }, 200, token)
      await tick()
      await send('events', { type: 'lead', eventId: randomUUID(), postId: post.id }, 200, events.token)
      const report = (await call('report', { token: reporting.token })).body
      assert.equal(report.posts[0].leads, 1)
      await send('generate', brief, 200, drafting.token)
      await send('posts', { items: [item()] }, 200, drafting.token)
      await send('posts', { items: [item()], approved: true }, 403, drafting.token)
      await call('report', { token: drafting.token, status: 403 })
      await send('generate', brief, 403, events.token)
      for (const scope of ['report', 'draft', 'event']) assert.ok((await issue(scope)).token)
      await call('billing/check', { token, status: 403 })
      now += trialWeek
      await call('report', { token: reporting.token, status: 402 })
      await send('posts', { items: [item()] }, 402, drafting.token)
      await send('events', { type: 'lead', eventId: randomUUID(), postId: post.id }, 402, events.token)
      await send('keys', { name: 'Report', scope: 'report' }, 402, token)
      await call('report', { token })
      await send('keys/revoke', { id: reporting.id }, 200, token)
      await call('report', { token: reporting.token, status: 401 })
    },
  )
}

test('ten-role team is owner-only, isolated and has no account secrets', async (t) => {
  const { call, send, alice, bob, sql } = fixture(t)
  await call('team', { status: 401 })
  await call('team/brief', { data: {}, status: 401 })
  const report = (await call('team', { token: alice })).body
  assert.equal(report.scope, 'a')
  assert.equal(report.roles.length, 10)
  assert.equal(report.tasks.length, 100)
  for (const scope of ['report', 'event', 'draft']) {
    const { token } = (await send('keys', { scope, name: 'please do not echo this name' })).body
    await call('team', { token, status: 403 })
    await send('team/work', {}, 403, token)
    await send('team/brief', {}, 403, token)
    const visible = JSON.stringify((await call('team', { token: alice })).body)
    for (const secret of [alice, bob, token, 'please do not echo this name'])
      assert.ok(!visible.includes(secret))
  }
  assert.equal(sql.prepare('select count(*) n from team_work').get().n, 0)
})
function job(t) {
  return { id: t.id, target: t.postId ?? null, level: t.priority, revision: t.revision }
}
test('team progress uses compare-and-set, original baseline and a seven-day review', async (t) => {
  let now = Date.UTC(2027, 0, 1)
  t.mock.method(Date, 'now', () => now)
  const { call, send, alice, bob, sql } = fixture(t)
  const read = async (token = alice) => (await call('team', { token })).body.tasks.find((t) => t.id === 101)
  const original = job(await read())
  const work = { ...original, phase: 'working' }
  await send('team/work', { ...work, id: 500 }, 400)
  await send('team/work', { ...work, phase: 'published' }, 400)
  await send('team/work', { ...work, target: 'other-post' }, 409)
  await send('team/work', { ...work, level: 99 }, 409)
  await call('team/work', { token: bob, data: work, headers: { 'X-ShareX-Workspace': 'a' }, status: 409 })
  await send('team/work', { ...work, baseline: { sales: 999 }, scope: 'b', started: 1 })
  await send('team/work', work, 409)
  assert.equal((await read(bob)).phase, 'open')
  const current = await read()
  assert.deepEqual(current.baseline, { delivered: 0, clicks: 0, sales: 0, leads: 0 })
  assert.equal(current.phase, 'working')
  assert.equal(current.since, now)
  now += 7 * 86400000
  assert.equal((await read()).revisit, true)
  await send('team/work', { ...job(current), phase: 'done' })
  assert.equal((await read()).since, current.since)
  assert.equal((await read()).phase, 'done')
  now += 7 * 86400000
  assert.equal((await read()).phase, 'open')
  assert.equal(sql.prepare('select count(*) n from team_work').get().n, 1)
  assert.equal(sql.prepare('select count(*) n from posts').get().n, 0)
})
test('AI work products use trusted role selection, validate output and share daily trial allowance', async (t) => {
  const { call, send, env, sql } = fixture(t)
  const { token } = (await call('signup', { data: signupData })).body
  const task = (await call('team', { token })).body.tasks.find((t) => t.id === 101)
  const data = { ...job(task), next: 'FORGED REQUEST', role: 'FORGED ROLE' }
  let n = 0
  env.AI = {
    run: async (_model, input) => {
      n++
      const prompt = JSON.stringify(input)
      assert.ok(!prompt.includes(token) && !prompt.includes('FORGED'))
      const deliverable = n === 2 ? 'https://example.org/bad' : '请描述上一次排期时遇到的问题。'
      return { response: { proposal: '访谈一位自愿参与者。', deliverable, review: '一周后核对收到的回复。' } }
    },
  }
  for (let i = 1; i <= 6; i++) {
    const result = (await send('team/brief', data, 200, token)).body
    assert.equal(result.source, i === 2 || i === 6 ? 'rule' : 'ai')
    assert.ok(!JSON.stringify(result).includes('example.org/bad'))
  }
  assert.equal(n, 5)
  assert.equal(sql.prepare('select count(*) n from team_work').get().n, 0)
  assert.equal(sql.prepare('select count(*) n from posts').get().n, 0)
  sql.prepare('UPDATE members SET trial_end=0').run()
  await send('team/brief', data, 402, token)
  await send('team/work', { ...data, phase: 'working' }, 402, token)
  const report = (await call('team', { token })).body
  assert.equal(report.tasks.find((t) => t.id === 180).priority > 0, true)
})

test('team exploration and direct signup preserve a clicked ShareX referral only', async (t) => {
  const { send, call, sql, env, tick } = fixture(t)
  for (const [index, query] of ['start=1', 'team=1', 'trial=1', 'buyer=1', 'start=1&untrusted=1'].entries()) {
    const p = { ...item(), destination: 'https://sharex.us/?' + query }
    await send('posts', { items: [p], approved: true })
    await tick()
    const redirect = await worker.fetch(new Request(origin + '/r/' + p.id), env)
    const landing = new URL(redirect.headers.get('location'))
    assert.equal(landing.searchParams.get('sx_post'), p.id)
    const { workspaceId } = (await call('signup', { data: { ...signupData, sourcePost: p.id } })).body
    const stored = sql.prepare('SELECT source_post FROM members WHERE workspace=?').get(workspaceId)
    assert.equal(stored.source_post, index === 4 ? null : p.id)
  }
})

test('website tool hands off only two private drafts and preserves the source through signup', async (t) => {
  const { env, sql, call, state, send, tick } = fixture(t)
  const website = { ...item('other'), destination: 'https://sharex.us/?start=1', campaign: '站内' }
  await send('posts', { approved: true, items: [website] })
  await tick()
  const redirect = await worker.fetch(new Request(origin + '/r/' + website.id), env)
  assert.equal(redirect.status, 302)
  const sourcePost = new URL(redirect.headers.get('location')).searchParams.get('sx_post')
  const preview = (await call('generate', { data: { ...brief, source: 'launch' } })).body.variants
  assert.equal(sql.prepare("SELECT sum(hits) n FROM site_daily WHERE event='template'").get().n, 1)
  await call('signup', { data: { ...signupData, preview: { linkedin: 'missing fields' } }, status: 400 })
  const result = await call('signup', {
    data: { ...signupData, sourcePost, preview: { ...preview, approved: true, connection: 'fake' } },
  })
  await tick()
  const s = await state(result.body.token)
  assert.equal(s.posts.length, 2)
  for (const p of s.posts) {
    assert.equal(p.content, preview[p.channel])
    assert.equal(p.status, 'draft')
    assert.equal(p.connection, null)
  }
  assert.equal(
    sql.prepare('SELECT source_post FROM members WHERE workspace=?').get(s.workspace.id).source_post,
    website.id,
  )
})

test('acquisition separates operator and sandbox activity from a live first payment and active access', async (t) => {
  const { campaignId, campaignSQL } = await import('./acquisition.mjs')
  const { sql, call } = fixture(t)
  const read = () => sql.prepare(campaignSQL).get()
  const owner = await call('signup', { data: signupData })
  const mark = sql.prepare('UPDATE members SET source_post=? WHERE workspace=?')
  mark.run('internal:checkout-qa', owner.body.workspaceId)
  assert.equal(read().all_signups, 0)
  const signup = await call('signup', { data: signupData })
  mark.run(campaignId, signup.body.workspaceId)
  assert.equal(read().site_signups, 1)
  sql
    .prepare(
      "UPDATE members SET subscription='sub_s',first_paid_live=0,first_paid_cents=3900,first_paid_invoice='in_s',first_paid_at=joined,first_paid_plan='Solo',status='active',paid_until=joined+9999999 WHERE workspace=?",
    )
    .run(signup.body.workspaceId)
  assert.equal(read().site_paid, 0)
  sql.exec('UPDATE members SET first_paid_live=1')
  assert.equal(read().site_paid_and_active, 1)
  sql.exec("UPDATE members SET status='canceled'")
  assert.equal(read().site_paid, 1)
  assert.equal(read().site_paid_and_active, 0)
})

test('ShareX inbound tickets stay internal, deduplicate and reply only to original sender', async (t) => {
  const { env, call, alice, bob, sql, send } = fixture(t)
  const campaign = '6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
  await send('posts', { items: [{ ...item('other'), id: campaign }], approved: false })
  const incoming = async (subject, to = 'hello') => {
    const raw =
      'From: reader@example.com\r\nSubject: ' +
      subject +
      '\r\nMessage-ID: <' +
      subject +
      '@example.com>\r\nContent-Type: text/plain\r\n\r\nHello'
    return worker.email(
      {
        to: to + '@sharex.us',
        from: to === 'support' ? 'supporter@example.com' : 'reader@example.com',
        headers: new Headers(),
        raw,
        rawSize: raw.length,
        setReject: () => assert.fail(),
      },
      env,
    )
  }
  await incoming('subscribe')
  await incoming('subscribe')
  await incoming('unsubscribe')
  await incoming('question', 'support')
  await call('inbox', { status: 403, token: bob })
  const { tickets, preferences } = (await call('inbox', { token: alice })).body
  assert.equal(tickets.length, 3)
  assert.equal(preferences[0].choice, 'unsubscribed')
  const id = tickets.find((t) => t.mailbox === 'support').id
  const data = { id, action: 'reply', body: 'Test only', confirm: true, to: 'other@example.com' }
  const headers = { 'X-ShareX-Workspace': 'a' }
  const sent = []
  env.MAIL = { send: async (m) => sent.push(m) }
  await call('inbox', { token: alice, data, status: 403 })
  await call('inbox', { token: alice, data, headers, status: 403 })
  env.MAIL_REPLY_ENABLED = 'true'
  await call('inbox', { token: alice, data, headers })
  await call('inbox', { token: alice, data, headers, status: 409 })
  assert.deepEqual(
    sent.map((m) => [m.from.email, m.to]),
    [['support@sharex.us', 'supporter@example.com']],
  )
  assert.equal(sql.prepare('SELECT count(*) n FROM mail_tickets').get().n, 3)
})

test('own bounce envelope cannot receive a support reply, even for a legacy open ticket', async (t) => {
  const { env, sql, send, call, alice } = fixture(t)
  await send('posts', {
    items: [{ ...item('other'), id: '6f98c362-2bfc-4da8-848e-b1e5ca1aa103' }],
    approved: false,
  })
  const raw =
    'From: hello@sharex.us\r\nReply-To: other@example.com\r\nSubject: Subscribe\r\n\r\nInternal fixture'
  const message = {
    to: 'support@sharex.us',
    from: 'fixture@cf-bounce.sharex.us',
    headers: new Headers(),
    raw,
    rawSize: raw.length,
    setReject: () => assert.fail(),
  }
  await worker.email(message, env)
  const row = sql.prepare('SELECT id,status FROM mail_tickets').get()
  assert.equal(row.status, 'automated')
  sql.exec("UPDATE mail_tickets SET status='open'")
  env.MAIL_REPLY_ENABLED = 'true'
  await call('inbox', {
    token: alice,
    headers: { 'X-ShareX-Workspace': 'a' },
    data: { id: row.id, action: 'reply', body: 'Example', confirm: true },
    status: 409,
  })
})

function mcpFixture(t) {
  const f = fixture(t)
  const request = async (key, message, { status = 200, method = 'POST', headers = {}, query = '' } = {}) => {
    const res = await worker.fetch(
      new Request(origin + '/mcp' + query, {
        method,
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(key ? { authorization: 'Bearer ' + key } : {}),
          ...headers,
        },
        ...(method === 'GET'
          ? {}
          : { body: typeof message === 'string' ? message : JSON.stringify(message) }),
      }),
      f.env,
    )
    assert.equal(res.status, status)
    assert.match(res.headers.get('cache-control'), /no-store/)
    if (status === 202) return assert.equal(await res.text(), '')
    if (status === 401) assert.match(res.headers.get('www-authenticate'), /^Bearer /)
    const rpc = await res.json()
    assert.equal(rpc.jsonrpc, '2.0')
    if (key) assert.ok(!JSON.stringify(rpc).includes(key))
    return rpc
  }
  const rpc = (key, method, params = {}, options) =>
    request(key, { jsonrpc: '2.0', id: 0, method, params }, options)
  const use = (key, name, args, options) => rpc(key, 'tools/call', { name, arguments: args }, options)
  const make = async (owner, scope) => (await f.send('keys', { name: 'Connection', scope }, 200, owner)).body
  return { ...f, request, rpc, use, make }
}

test('MCP · stateless HTTP negotiation, origin, version headers, notifications and scope discovery', async (t) => {
  const { alice, request, make, rpc } = mcpFixture(t)
  const { token } = await make(alice, 'draft')
  await request(null, {}, { method: 'GET', status: 405 })
  for (const key of [null, alice]) await rpc(key, 'tools/list', {}, { status: 401 })
  await rpc(token, 'initialize', {}, { status: 403, headers: { Origin: 'https://other.example' } })
  await rpc(token, 'initialize', {}, { status: 400, query: '?key=private' })
  await request(token, '{', { status: 400 }).then((x) => assert.equal(x.error.code, -32700))
  await request(token, [], { status: 400 }).then((x) => assert.equal(x.error.code, -32600))
  await request(token, 'wrong', { status: 415, headers: { 'content-type': 'text/plain' } })
  await request(token, 'x'.repeat(120001), { status: 413 })
  const init = await rpc(token, 'initialize', {
    protocolVersion: '2025-06-18',
    clientInfo: { name: 'client', version: '1' },
    capabilities: {},
  })
  assert.equal(init.result.protocolVersion, '2025-06-18')
  assert.equal(init.result.serverInfo.name, 'sharex')
  await request(token, { jsonrpc: '2.0', method: 'notifications/initialized' }, { status: 202 })
  assert.deepEqual((await rpc(token, 'ping')).result, {})
  assert.equal((await rpc(token, 'unrecognized')).error.code, -32601)
  const headers = { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': 'server/discover' }
  const _meta = {
    'io.modelcontextprotocol/protocolVersion': '2026-07-28',
    'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' },
    'io.modelcontextprotocol/clientCapabilities': {},
  }
  const discovery = await rpc(token, 'server/discover', { _meta }, { headers })
  assert.equal(discovery.result.resultType, 'complete')
  assert.ok(discovery.result.supportedVersions.includes('2026-07-28'))
  assert.equal((await rpc(token, 'tools/list', { _meta }, { headers, status: 400 })).error.code, -32020)
  assert.equal(
    (await rpc(token, 'tools/list', {}, { headers: { 'MCP-Protocol-Version': '1900-01-01' }, status: 400 }))
      .error.code,
    -32022,
  )
  const result = await rpc(
    token,
    'tools/list',
    { _meta },
    { headers: { ...headers, 'Mcp-Method': 'tools/list' } },
  )
  assert.deepEqual(
    result.result.tools.map((x) => x.name),
    ['generate_drafts', 'submit_drafts'],
  )
  const params = { _meta, name: 'generate_drafts', arguments: brief }
  const h = { ...headers, 'Mcp-Method': 'tools/call', 'Mcp-Name': params.name }
  assert.equal(
    (await rpc(token, 'tools/call', params, { headers: h })).result.structuredContent.source,
    'template',
  )
  await rpc(token, 'tools/call', params, { headers: { ...h, 'Mcp-Name': 'submit_drafts' }, status: 400 })
})

for (const plan of ['Solo', 'Team']) {
  test(
    'MCP · ' +
      plan +
      ' trial handoff, workspace-scoped tools, shared AI budget, reports, verified conversion and revoke',
    async (t) => {
      const { call, send, env, sql, state, make, rpc, use, bob } = mcpFixture(t)
      const { token: owner, workspaceId } = (await call('signup', { data: signupData })).body
      const draft = await make(owner, 'draft'),
        report = await make(owner, 'report'),
        event = await make(owner, 'event')
      const { token: foreign } = await make(bob, 'report')
      for (const [key, names] of [
        [report, ['get_report']],
        [event, ['record_conversion']],
        [draft, ['generate_drafts', 'submit_drafts']],
      ]) {
        assert.deepEqual(
          (await rpc(key.token, 'tools/list')).result.tools.map((x) => x.name),
          names,
        )
      }
      const doc = {
        id: randomUUID(),
        channel: 'linkedin',
        content: 'Private copy',
        campaign: 'Launch 1',
        destination: 'https://example.org/',
      }
      const submit = (items) => use(draft.token, 'submit_drafts', { items })
      for (const forbidden of [{ connection: 'x' }, { approved: true }, { edit: true }]) {
        assert.equal((await submit([{ ...doc, ...forbidden }])).error.code, -32602)
        assert.equal(
          (await use(draft.token, 'submit_drafts', { items: [doc], ...forbidden })).error.code,
          -32602,
        )
      }
      assert.equal((await use(report.token, 'submit_drafts', { items: [doc] })).error.code, -32602)
      assert.equal((await use(draft.token, 'get_report', {})).error.code, -32602)
      assert.equal((await use(event.token, 'get_report', {})).error.code, -32602)
      assert.equal((await state(owner)).posts.length, 0)
      sql
        .prepare("UPDATE members SET plan=?,status='active',trial_end=0,paid_until=? WHERE workspace=?")
        .run(plan, Date.now() + trialWeek, workspaceId)
      env.AI = {
        run: t.mock.fn(async () => ({
          response: {
            xiaohongshu: '周六深圳设计工作坊',
            linkedin: 'Join a design workshop in Shenzhen this Saturday.',
          },
        })),
      }
      const saved = await submit([doc])
      assert.deepEqual(saved.result.structuredContent.draftIds, [doc.id])
      assert.equal(env.AI.run.mock.callCount(), 0)
      assert.equal((await state(owner)).posts[0].status, 'draft')
      assert.equal((await submit([doc])).result.isError, true)
      assert.equal((await state(owner)).posts.length, 1)
      const read = async (key, filter = {}) =>
        (await use(key, 'get_report', filter)).result.structuredContent.posts
      assert.deepEqual(await read(foreign), [])
      assert.deepEqual(await read(report.token, { campaign: 'other' }), [])
      const rows = await read(report.token, { campaign: 'Launch 1', status: 'draft' })
      assert.equal(rows.length, 1)
      assert.equal(rows[0].content, undefined)
      assert.equal(rows[0].destination, undefined)
      const sale = { postId: doc.id, type: 'sale', eventId: 'shop.12', valueCents: 12500 }
      assert.equal((await use(event.token, 'record_conversion', sale)).result.isError, true)
      sql.prepare("UPDATE posts SET status='done' WHERE workspace=? AND id=?").run(workspaceId, doc.id)
      for (const duplicate of [false, true])
        assert.equal(
          (await use(event.token, 'record_conversion', sale)).result.structuredContent.duplicate,
          duplicate,
        )
      assert.equal((await read(report.token))[0].revenue_cents, 12500)
      sql
        .prepare('INSERT INTO counters(day,scope,used) VALUES(?,?,?)')
        .run(Math.floor(Date.now() / 86400000), 'ai:' + workspaceId, plan === 'Solo' ? 19 : 39)
      assert.equal((await use(draft.token, 'generate_drafts', brief)).result.structuredContent.source, 'ai')
      assert.equal((await send('generate', brief, 200, owner)).body.source, 'template')
      assert.equal(env.AI.run.mock.callCount(), 1)
      await send('keys/revoke', { id: draft.id }, 200, owner)
      await rpc(draft.token, 'tools/list', {}, { status: 401 })
      sql.prepare('UPDATE members SET paid_until=0 WHERE workspace=?').run(workspaceId)
      await use(report.token, 'get_report', {}, { status: 402 })
      await use(event.token, 'record_conversion', sale, { status: 402 })
      await send('keys/revoke', { id: event.id }, 200, owner)
    },
  )
}
