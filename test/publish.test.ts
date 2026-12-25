import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { channels, getChannel, validateCredentials } from '../src/channels'
import { publish } from '../src/publish'

// No test should send traffic. All credentials below are synthetic.
const token = 'test-only-token-value'
const fakeKey = '00000000-0000-0000-0000-000000000000'
const credentials: Record<string, Record<string, string>> = {
  wechat: { token: 'test/access+token=', thumbMediaId: 'authorized_cover_1' },
  wecom: { webhook: 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=' + fakeKey },
  feishu: {
    webhook: 'https://open.feishu.cn/open-apis/bot/v2/hook/' + fakeKey,
    signingSecret: 'test-signing-secret',
  },
  telegram: { token: '123456:' + 'a'.repeat(35), chatId: '@tests' },
  discord: { webhook: 'https://discord.com/api/webhooks/123456789123456789/' + fakeKey },
  slack: { webhook: 'https://hooks.slack.com/services/TABCDEF/BABCDEF/' + fakeKey },
  linkedin: { token, author: 'urn:li:person:fake-id' },
  facebook: { token, pageId: '123' },
  threads: { token, userId: '456' },
  x: { token },
  mastodon: { token },
  bluesky: { handle: 'demo.bsky.social', appPassword: 'xxxx-xxxx-xxxx-xxxx' },
}
const job = 'job-456'
const did = 'did:plc:' + 'a'.repeat(24)
const postUri = 'at://' + did + '/app.bsky.feed.post/3ludimlzjzz22'

async function send(id: string, replies: (Response | Error)[], text = '原文', c = credentials[id]) {
  const original = globalThis.fetch
  const calls: Request[] = []
  try {
    globalThis.fetch = async (input, init) => {
      calls.push(new Request(input, init))
      const response = replies.shift()
      if (!response || response instanceof Error) throw response ?? new Error('unexpected request')
      return response
    }
    const result = await publish(id, c, text, job)
    for (const request of calls) {
      assert.equal(request.redirect, 'manual')
      assert.equal(request.method, 'POST')
      assert.equal(
        request.headers.get('content-type'),
        id === 'threads' ? 'application/x-www-form-urlencoded' : 'application/json',
      )
    }
    return { result, calls }
  } finally {
    globalThis.fetch = original
  }
}

test('direct entries correspond to tested adapters and reject invalid or extraneous fields', () => {
  assert.equal(new Set(channels.map((c) => c.id)).size, channels.length)
  assert.deepEqual(
    channels
      .filter((c) => c.fields.length)
      .map((c) => c.id)
      .sort(),
    Object.keys(credentials).sort(),
  )
  for (const channel of channels) {
    if (channel.id !== 'other') assert.equal(new URL(channel.url).protocol, 'https:')
    assert.throws(() => validateCredentials(channel.id, {}))
    if (channel.fields.length) {
      validateCredentials(channel.id, credentials[channel.id])
      assert.throws(() =>
        validateCredentials(channel.id, { ...credentials[channel.id], url: 'https://example.org' }),
      )
    }
  }
  assert.equal(getChannel('toString'), undefined)
})

test('no outgoing request for malformed credentials, arbitrary destinations or invalid copy', async () => {
  for (const id of ['wecom', 'feishu', 'discord', 'slack']) {
    const valid = credentials[id]
    for (const webhook of [
      'http://127.0.0.1/a',
      valid.webhook.replace('.com/', '.com.evil/').replace('.cn/', '.cn.evil/'),
      valid.webhook + '&x=1',
      valid.webhook + '#',
      valid.webhook + '\n',
      valid.webhook.replace('https://', 'https://evil@'),
      valid.webhook + '/..',
    ]) {
      const { result, calls } = await send(id, [], 'a', { ...valid, webhook })
      assert.equal(result.status, 'failed')
      assert.equal(calls.length, 0)
    }
  }
  for (const text of ['', '    ', '一'.repeat(141)]) {
    assert.equal((await send('x', [], text)).calls.length, 0)
  }
  assert.equal((await send('feishu', [], '<at user_id="all">group</at>')).calls.length, 0)
  assert.equal((await send('xiaohongshu', [])).calls.length, 0)
  assert.equal((await send('facebook', [], 'a', { pageId: '../x', token })).calls.length, 0)
  assert.equal((await send('x', [], 'a', { token: token + '\r\nInjected: 1' })).calls.length, 0)
})

test('WeCom and Feishu require provider success codes and Feishu uses a signed payload', async () => {
  const wecom = await send('wecom', [Response.json({ errcode: 0 })])
  assert.equal(wecom.result.status, 'sent')
  assert.deepEqual(await wecom.calls[0].json(), { msgtype: 'text', text: { content: '原文' } })
  const feishu = await send('feishu', [Response.json({ code: 0 })])
  assert.equal(feishu.result.status, 'sent')
  const payload = JSON.parse(await feishu.calls[0].text())
  const mac = createHmac('sha256', payload.timestamp + '\n' + credentials.feishu.signingSecret).digest(
    'base64',
  )
  assert.deepEqual(payload, {
    msg_type: 'text',
    content: { text: '原文' },
    timestamp: payload.timestamp,
    sign: mac,
  })
  assert.equal((await send('wecom', [Response.json({ errcode: 40001 })])).result.status, 'failed')
  assert.equal((await send('feishu', [Response.json({ code: 19024 })])).result.status, 'failed')
  assert.equal((await send('feishu', [Response.json({ code: 11232 })])).result.status, 'retry')
  assert.equal((await send('feishu', [Response.json({ StatusCode: 0 })])).result.status, 'unknown')
})

test('WeChat converts reviewed plain text to one escaped article and records submission only', async () => {
  const { result, calls } = await send(
    'wechat',
    [
      Response.json({ media_id: 'draft_123' }),
      Response.json({ errcode: 0, publish_id: '100000001', msg_data_id: '123' }),
    ],
    '测试标题\r\n\r\nA & B\n<script>bad()</script>',
  )
  assert.equal(result.status, 'sent')
  assert.equal(result.remoteId, '100000001')
  assert.match(result.detail, /已提交.*审核/)
  assert.equal(calls.length, 2)
  assert.deepEqual(
    calls.map((r) => new URL(r.url).pathname),
    ['/cgi-bin/draft/add', '/cgi-bin/freepublish/submit'],
  )
  for (const call of calls) {
    const url = new URL(call.url)
    assert.equal(url.origin, 'https://api.weixin.qq.com')
    assert.deepEqual([...url.searchParams], [['access_token', credentials.wechat.token]])
  }
  assert.deepEqual(await calls[0].json(), {
    articles: [
      {
        article_type: 'news',
        title: '测试标题',
        content: '<p>A &amp; B<br>&lt;script&gt;bad()&lt;/script&gt;</p>',
        thumb_media_id: 'authorized_cover_1',
      },
    ],
  })
  assert.deepEqual(await calls[1].json(), { media_id: 'draft_123' })
})

test('WeChat requires a valid draft and never repeats it after a submission error', async () => {
  const text = '题目\n正文'
  for (const invalid of ['缺少正文', '一'.repeat(33) + '\n正文']) {
    assert.equal((await send('wechat', [], invalid)).calls.length, 0)
  }
  for (const draft of [
    new Error('offline'),
    Response.json({ errcode: 40001, media_id: 'draft_456' }),
    Response.json({}),
  ]) {
    const { calls, result } = await send('wechat', [draft], text)
    assert.equal(calls.length, 1)
    assert.equal(result.status, 'failed')
  }
  for (const reply of [
    new Error('timeout'),
    Response.json({ errcode: 0 }),
    new Response(null, { status: 503 }),
  ]) {
    const { result } = await send('wechat', [Response.json({ media_id: 'draft_456' }), reply], text)
    assert.equal(result.status, 'unknown')
  }
  for (const reply of [Response.json({ errcode: 48001 }), new Response(null, { status: 429 })]) {
    const { result } = await send('wechat', [Response.json({ media_id: 'draft_456' }), reply], text)
    assert.equal(result.status, 'failed')
    assert.match(result.detail, /原草稿/)
  }
})

test('Telegram, Discord and Slack require receipts and avoid mass notifications', async () => {
  const telegram = await send('telegram', [Response.json({ ok: true, result: { message_id: 45 } })])
  assert.equal(telegram.result.remoteId, '45')
  assert.deepEqual(await telegram.calls[0].json(), { chat_id: '@tests', text: '原文' })
  const discord = await send('discord', [Response.json({ id: '78' })], '@everyone')
  assert.equal(discord.result.remoteId, '78')
  assert.equal(discord.calls[0].url, credentials.discord.webhook + '?wait=true')
  assert.deepEqual(await discord.calls[0].json(), { content: '@everyone', allowed_mentions: { parse: [] } })
  const slack = await send('slack', [new Response('ok')], '<!channel>')
  assert.equal(slack.result.status, 'sent')
  assert.equal(JSON.parse(await slack.calls[0].text()).text, '&lt;!channel&gt;')
  assert.equal((await send('slack', [new Response('not ok')])).result.status, 'unknown')
})

test('X and Mastodon send the same idempotency key on repeated calls for a job', async () => {
  for (const id of ['x', 'mastodon']) {
    for (let i = 0; i < 2; i++) {
      const { result, calls } = await send(id, [
        Response.json(id === 'x' ? { data: { id: '42' } } : { id: '42' }),
      ])
      assert.equal(result.remoteId, '42')
      assert.equal(calls.length, 1)
      assert.equal(calls[0].headers.get('idempotency-key'), job)
      assert.equal(calls[0].headers.get('authorization'), 'Bearer ' + token)
      assert.equal(new URL(calls[0].url).hostname, id === 'x' ? 'api.x.com' : 'mastodon.social')
    }
  }
})

test('LinkedIn personal posts, Facebook Pages and Threads use distinct endpoints and receipts', async () => {
  const linked = await send('linkedin', [
    new Response(null, { status: 201, headers: { 'X-RestLi-Id': 'urn:li:share:432' } }),
  ])
  assert.equal(linked.result.remoteId, 'urn:li:share:432')
  assert.equal(JSON.parse(await linked.calls[0].text()).author, credentials.linkedin.author)
  const fb = await send('facebook', [Response.json({ id: '123_456' })])
  assert.equal(fb.result.remoteId, '123_456')
  assert.match(fb.calls[0].url, /^https:\/\/graph\.facebook\.com\/v[0-9.]+\/123\/feed$/)
  assert.deepEqual(await fb.calls[0].json(), { message: '原文' })
  const threads = await send('threads', [Response.json({ id: '789' })])
  assert.equal(threads.result.remoteId, '789')
  assert.equal(threads.calls[0].url, 'https://graph.threads.com/v1.0/456/threads')
  assert.deepEqual(Object.fromEntries(new URLSearchParams(await threads.calls[0].text())), {
    text: '原文',
    media_type: 'TEXT',
    auto_publish_text: 'true',
    access_token: token,
  })
})

test('Bluesky verifies the identity and never delegates writes to a supplied PDS URL', async () => {
  const session = {
    did,
    handle: credentials.bluesky.handle,
    accessJwt: 'a.b.c',
    didDoc: { serviceEndpoint: 'https://example.org/' },
  }
  const { calls, result } = await send('bluesky', [Response.json(session), Response.json({ uri: postUri })])
  assert.equal(result.remoteId, postUri)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].url, 'https://bsky.social/xrpc/com.atproto.repo.createRecord')
  assert.equal(calls[1].headers.get('authorization'), 'Bearer a.b.c')
  assert.equal(JSON.parse(await calls[1].text()).record.text, '原文')
  const wrong = await send('bluesky', [Response.json({ ...session, handle: 'other.bsky.social' })])
  assert.equal(wrong.calls.length, 1)
  assert.equal(wrong.result.status, 'failed')
  assert.equal((await send('bluesky', [new Error('timeout')])).result.status, 'failed')
})

test('only explicit rate limits get automatic retry suggestions, no secret echo', async () => {
  const limited = await send('telegram', [
    Response.json({ parameters: { retry_after: 120 } }, { status: 429, headers: { 'Retry-After': '10' } }),
  ])
  assert.equal(limited.result.retryAfter, 120)
  assert.equal(limited.result.status, 'retry')
  assert.equal(
    (await send('discord', [Response.json({ retry_after: 4.25 }, { status: 429 })])).result.retryAfter,
    5,
  )
  assert.equal((await send('x', [new Response(null, { status: 401 })])).result.status, 'failed')
  for (const reply of [
    new Response(token, { status: 503 }),
    new Response(null, { status: 408 }),
    new Response(null, { status: 204 }),
    new Error('fetch ' + token),
    new Response(null, { status: 307, headers: { Location: 'https://example.org/' } }),
    Response.json({ data: { id: token } }),
    Response.json({ data: { id: '123' }, padding: 'x'.repeat(131072) }),
  ]) {
    const { result, calls } = await send('x', [reply])
    assert.equal(calls.length, 1)
    assert.equal(result.status, 'unknown')
    assert(!JSON.stringify(result).includes(token))
  }
})
