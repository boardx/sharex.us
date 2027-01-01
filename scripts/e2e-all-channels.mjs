// Full-Stack End-to-End Acceptance Suite for ALL 25 Channels (12 Direct-Publish + 13 Manual-Publish).
// Exercises real Chromium UI + Vite assets + Worker (src/index.ts) + SQLite D1 + AES-GCM Vault + Cron Scheduler + Provider Wire Mocks + Redirect Attribution + Events + Analytics.
// Zero external network traffic. Run: npm run e2e:channels
import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { chromium } from 'playwright'
import { channels } from '../src/channels.ts'
import worker from '../src/index.ts'

const directChannels = channels.filter((c) => c.fields.length > 0)
const manualChannels = channels.filter((c) => c.fields.length === 0)
assert.equal(channels.length, 25, 'Expected 25 total channel entries')
assert.equal(directChannels.length, 12, 'Expected 12 direct-publish channels')
assert.equal(manualChannels.length, 13, 'Expected 13 manual-publish channels')

const fakeUuid = '11111111-2222-4333-8444-555555555555'
const syntheticToken = 'synthetic-oauth-token-value-123456'
const syntheticDid = 'did:plc:' + 'a'.repeat(24)

const syntheticCredentials = {
  wechat: {
    thumbMediaId: 'wechat_permanent_cover_001',
    token: 'wechat_access_token_abc123456',
  },
  wecom: {
    webhook: `https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=${fakeUuid}`,
  },
  feishu: {
    webhook: `https://open.feishu.cn/open-apis/bot/v2/hook/${fakeUuid}`,
    signingSecret: 'feishuSigningSecret2027Test',
  },
  x: {
    token: syntheticToken,
  },
  linkedin: {
    author: 'urn:li:person:sharexE2eTester',
    token: syntheticToken,
  },
  threads: {
    userId: '98765432101',
    token: syntheticToken,
  },
  facebook: {
    pageId: '12345678901',
    token: syntheticToken,
  },
  bluesky: {
    handle: 'sharex-e2e.bsky.social',
    appPassword: 'abcd-efgh-ijkl-mnop',
  },
  mastodon: {
    token: syntheticToken,
  },
  telegram: {
    chatId: '@sharex_e2e_channel',
    token: '123456789:' + 'A'.repeat(35),
  },
  discord: {
    webhook: `https://discord.com/api/webhooks/123456789012345678/${fakeUuid}`,
  },
  slack: {
    webhook: `https://hooks.slack.com/services/T12345678/B12345678/abcdefghijklmnop1234`,
  },
}

// 1. Initialize in-memory D1 SQLite with all production migrations
const sql = new DatabaseSync(':memory:')
const migrationsDir = new URL('../migrations/', import.meta.url)
for (const file of readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  sql.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
}

const db = {
  prepare(query) {
    const stmt = sql.prepare(query)
    let args = []
    return {
      bind(...values) {
        args = values
        return this
      },
      async first(col) {
        const row = stmt.get(...args)
        return (col ? row?.[col] : row) ?? null
      },
      async all() {
        return { results: stmt.all(...args) }
      },
      async run() {
        return { meta: { changes: stmt.run(...args).changes } }
      },
    }
  },
  async batch(statements) {
    sql.exec('BEGIN')
    try {
      const out = []
      for (const s of statements) out.push(await s.run())
      sql.exec('COMMIT')
      return out
    } catch (err) {
      sql.exec('ROLLBACK')
      throw err
    }
  },
}

// 2. Load compiled dist/ static assets
const distDir = new URL('../dist/', import.meta.url)
const assets = new Map([['/', [readFileSync(new URL('index.html', distDir)), 'text/html; charset=utf-8']]])
for (const file of readdirSync(new URL('assets/', distDir)).filter((f) => /\.(?:js|css)$/.test(f))) {
  assets.set('/assets/' + file, [
    readFileSync(new URL('assets/' + file, distDir)),
    file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
  ])
}
for (const [route, file, type] of [
  ['/en', 'en.html', 'text/html; charset=utf-8'],
  ['/launch', 'launch.html', 'text/html; charset=utf-8'],
  ['/launch.css', 'launch.css', 'text/css; charset=utf-8'],
  ['/launch.js', 'launch.js', 'text/javascript; charset=utf-8'],
  ['/examples.js', 'examples.js', 'text/javascript; charset=utf-8'],
  ['/desk.js', 'desk.js', 'text/javascript; charset=utf-8'],
  ['/english.js', 'english.js', 'text/javascript; charset=utf-8'],
  ['/mark.svg', 'mark.svg', 'image/svg+xml'],
]) {
  assets.set(route, [readFileSync(new URL(file, distDir)), type])
}

const vaultKey = randomBytes(32).toString('base64')
const env = {
  DB: db,
  VAULT_KEY: vaultKey,
  ASSETS: {
    fetch: async (req) => {
      const hit = assets.get(new URL(req.url).pathname)
      return hit
        ? new Response(hit[0], { headers: { 'content-type': hit[1] } })
        : new Response('Not found', { status: 404 })
    },
  },
}

// 3. Intercept all 12 upstream social provider HTTP endpoints and verify wire contracts
const realFetch = globalThis.fetch
const providerCalls = new Map()
const recordCall = (ch, entry) => {
  providerCalls.set(ch, [...(providerCalls.get(ch) ?? []), entry])
}

globalThis.fetch = async (input, init) => {
  const req = input instanceof Request ? input : new Request(input, init)
  const u = new URL(req.url)
  if (u.hostname === '127.0.0.1') return realFetch(input, init)

  const bodyText = await req.text()
  const headers = Object.fromEntries(req.headers.entries())

  // 1) WeChat two-step: draft/add -> freepublish/submit
  if (u.origin === 'https://api.weixin.qq.com' && u.pathname === '/cgi-bin/draft/add') {
    assert.equal(u.searchParams.get('access_token'), syntheticCredentials.wechat.token)
    const json = JSON.parse(bodyText)
    assert.equal(json.articles[0].thumb_media_id, syntheticCredentials.wechat.thumbMediaId)
    recordCall('wechat', { step: 'draft', json })
    return Response.json({ media_id: 'wx_media_e2e_001' })
  }
  if (u.origin === 'https://api.weixin.qq.com' && u.pathname === '/cgi-bin/freepublish/submit') {
    const json = JSON.parse(bodyText)
    assert.equal(json.media_id, 'wx_media_e2e_001')
    recordCall('wechat', { step: 'submit', json })
    return Response.json({ errcode: 0, publish_id: '880001' })
  }

  // 2) WeCom group webhook
  if (u.origin === 'https://qyapi.weixin.qq.com') {
    const json = JSON.parse(bodyText)
    assert.equal(json.msgtype, 'text')
    recordCall('wecom', { json })
    return Response.json({ errcode: 0, errmsg: 'ok' })
  }

  // 3) Feishu signed group webhook
  if (u.origin === 'https://open.feishu.cn') {
    const json = JSON.parse(bodyText)
    const expectedSign = createHmac(
      'sha256',
      `${json.timestamp}\n${syntheticCredentials.feishu.signingSecret}`,
    ).digest('base64')
    assert.equal(json.sign, expectedSign, 'Feishu HMAC-SHA256 signature mismatch')
    assert.equal(json.msg_type, 'text')
    recordCall('feishu', { json })
    return Response.json({ code: 0, msg: 'success' })
  }

  // 4) X (Twitter) v2 tweets
  if (u.href === 'https://api.x.com/2/tweets') {
    assert.equal(headers.authorization, 'Bearer ' + syntheticCredentials.x.token)
    assert.ok(headers['idempotency-key'], 'X request must include Idempotency-Key')
    recordCall('x', { json: JSON.parse(bodyText), idempotencyKey: headers['idempotency-key'] })
    return Response.json({ data: { id: '1900000001' } })
  }

  // 5) LinkedIn ugcPosts
  if (u.href === 'https://api.linkedin.com/v2/ugcPosts') {
    assert.equal(headers['x-restli-protocol-version'], '2.0.0')
    const json = JSON.parse(bodyText)
    assert.equal(json.author, syntheticCredentials.linkedin.author)
    recordCall('linkedin', { json })
    return new Response(null, {
      status: 201,
      headers: { 'X-RestLi-Id': 'urn:li:ugcPost:77000001' },
    })
  }

  // 6) Threads form-urlencoded publish
  if (u.href === `https://graph.threads.com/v1.0/${syntheticCredentials.threads.userId}/threads`) {
    assert.match(headers['content-type'], /application\/x-www-form-urlencoded/)
    const params = Object.fromEntries(new URLSearchParams(bodyText))
    assert.equal(params.auto_publish_text, 'true')
    assert.equal(params.access_token, syntheticCredentials.threads.token)
    recordCall('threads', { params })
    return Response.json({ id: '33000001' })
  }

  // 7) Facebook Graph Page feed
  if (u.href === `https://graph.facebook.com/v27.0/${syntheticCredentials.facebook.pageId}/feed`) {
    assert.equal(headers.authorization, 'Bearer ' + syntheticCredentials.facebook.token)
    recordCall('facebook', { json: JSON.parse(bodyText) })
    return Response.json({ id: '12345678901_990001' })
  }

  // 8) Bluesky ATProto two-step: createSession -> createRecord
  if (u.href === 'https://bsky.social/xrpc/com.atproto.server.createSession') {
    const json = JSON.parse(bodyText)
    assert.equal(json.identifier, syntheticCredentials.bluesky.handle)
    recordCall('bluesky', { step: 'session', json })
    return Response.json({
      did: syntheticDid,
      handle: syntheticCredentials.bluesky.handle,
      accessJwt: 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.bsky.sig',
      active: true,
    })
  }
  if (u.href === 'https://bsky.social/xrpc/com.atproto.repo.createRecord') {
    const json = JSON.parse(bodyText)
    assert.equal(json.repo, syntheticDid)
    recordCall('bluesky', { step: 'record', json })
    return Response.json({
      uri: `at://${syntheticDid}/app.bsky.feed.post/3ludimlzjzz22`,
    })
  }

  // 9) Mastodon v1 statuses
  if (u.href === 'https://mastodon.social/api/v1/statuses') {
    assert.ok(headers['idempotency-key'], 'Mastodon request must include Idempotency-Key')
    const json = JSON.parse(bodyText)
    assert.equal(json.visibility, 'public')
    recordCall('mastodon', { json })
    return Response.json({ id: '55000001' })
  }

  // 10) Telegram Bot sendMessage
  if (u.href === `https://api.telegram.org/bot${syntheticCredentials.telegram.token}/sendMessage`) {
    const json = JSON.parse(bodyText)
    assert.equal(json.chat_id, syntheticCredentials.telegram.chatId)
    recordCall('telegram', { json })
    return Response.json({ ok: true, result: { message_id: 4096 } })
  }

  // 11) Discord webhook with wait=true & disabled mass mentions
  if (u.origin === 'https://discord.com' && u.pathname.startsWith('/api/webhooks/')) {
    assert.equal(u.searchParams.get('wait'), 'true')
    const json = JSON.parse(bodyText)
    assert.deepEqual(json.allowed_mentions, { parse: [] })
    recordCall('discord', { json })
    return Response.json({ id: '66000001' })
  }

  // 12) Slack incoming webhook returning 'ok'
  if (u.origin === 'https://hooks.slack.com') {
    const json = JSON.parse(bodyText)
    assert.equal(json.mrkdwn, false)
    recordCall('slack', { json })
    return new Response('ok', { status: 200 })
  }

  throw new Error('Unexpected outbound fetch in channel E2E sandbox: ' + req.url)
}

const serverErrors = []
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin)
    if (
      !['/', '/en', '/zh', '/launch'].includes(url.pathname) &&
      !url.pathname.startsWith('/api/') &&
      !url.pathname.startsWith('/r/') &&
      !url.pathname.startsWith('/mcp')
    ) {
      const hit = assets.get(url.pathname)
      if (!hit) return res.writeHead(404).end()
      return res.writeHead(200, { 'content-type': hit[1] }).end(hit[0])
    }
    const chunks = []
    for await (const c of req) chunks.push(c)
    const response = await worker.fetch(
      new Request(url, {
        method: req.method,
        headers: req.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }),
      env,
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (err) {
    serverErrors.push(err)
    res.writeHead(500).end()
  }
})

server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
})

function chunkArray(arr, size) {
  const out = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

try {
  const pageErrors = []
  const context = await browser.newContext({ viewport: { width: 1440, height: 940 }, locale: 'zh-CN' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => pageErrors.push(e.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })

  // Step 0: Fast trial workspace onboarding + issue event & report keys
  await page.goto(origin + '/?start=1')
  await page.locator('.wc-form').waitFor()
  await page.locator('dialog [name=name]').fill('全渠道验收工作区')
  await page.locator('dialog [name=consent]').check()
  await page.getByRole('button', { name: '开始免费试用' }).click()
  await page.locator('.wc-secret code').waitFor()
  await btn('我已保存，进入工作区').click()
  await page.locator('.wc-starter').waitFor()

  const issuedKeys = {}
  await btn('Agent API').click()
  for (const scope of ['event', 'report']) {
    await btn('创建密钥').click()
    await page.locator('dialog [name=name]').fill('all-ch-' + scope)
    await page.locator('dialog [name=scope]').selectOption(scope)
    await btn('生成密钥').click()
    issuedKeys[scope] = (await page.locator('dialog .sxCode').innerText()).trim()
    await btn('已保存').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
  }

  // PHASE 1: Channel Management Directory UI & Filter Audit (All 25 Cards)
  await btn('渠道管理').click()
  await page.locator('.ex-card').first().waitFor()
  assert.equal(await page.locator('.ex-card').count(), 25, 'All 25 channels must render on 渠道管理')

  // Region tabs: 中国 (10), 海外 (14, excluding 'other'), 全部 (25)
  await page.locator('.ex-tabs button').filter({ hasText: '中国' }).click()
  assert.equal(await page.locator('.ex-card').count(), 10)
  await page.locator('.ex-tabs button').filter({ hasText: '海外' }).click()
  assert.equal(await page.locator('.ex-card').count(), 14)
  await page.locator('.ex-tabs button').filter({ hasText: '全部' }).click()
  assert.equal(await page.locator('.ex-card').count(), 25)

  // Mode dropdown: 支持直发 (12), 手动发布 (13), 已连接（0）
  const modeSelect = page.getByLabel('连接状态和发布方式')
  await modeSelect.selectOption('direct')
  assert.equal(await page.locator('.ex-card').count(), 12)
  await modeSelect.selectOption('manual')
  assert.equal(await page.locator('.ex-card').count(), 13)
  await modeSelect.selectOption('linked')
  assert.equal(await page.locator('.ex-card').count(), 0)
  await modeSelect.selectOption('all')

  // Search aliases: Twitter -> X, 微信 -> 微信公众号 + 企业微信
  const searchInput = page.getByLabel('搜索平台或账号')
  await searchInput.fill('Twitter')
  assert.equal(await page.locator('.ex-card').count(), 1)
  assert.match(await page.locator('.ex-card strong').innerText(), /^X$/)
  await searchInput.fill('微信')
  assert.equal(await page.locator('.ex-card').count(), 2)
  await searchInput.fill('')
  assert.equal(await page.locator('.ex-card').count(), 25)

  // Verify every manual channel card displays exact limit & platform link (or 复制文案 for 'other')
  for (const ch of manualChannels) {
    const card = page
      .locator('.ex-card')
      .filter({ has: page.locator('strong', { hasText: new RegExp(`^${ch.name}$`) }) })
    assert.equal(await card.count(), 1, `Missing card for manual channel ${ch.id}`)
    assert.match(await card.innerText(), new RegExp(`${ch.limit.toLocaleString('zh-CN')} 字符`))
    if (ch.id === 'other') {
      assert.match(await card.innerText(), /复制文案/)
    } else {
      assert.equal(await card.locator('a.btn').getAttribute('href'), ch.url)
    }
  }

  // Verify zero horizontal overflow on 375px mobile viewport with all 25 channel cards rendered
  await page.setViewportSize({ width: 375, height: 812 })
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  assert.equal(mobileOverflow, false, '375px mobile viewport must not overflow horizontally on 渠道管理')
  await page.setViewportSize({ width: 1440, height: 940 })

  // PHASE 2: Connect ALL 12 Direct-Publish Channels through Browser UI & Verify AES-GCM Vault
  for (const ch of directChannels) {
    const card = page
      .locator('.ex-card')
      .filter({ has: page.locator('strong', { hasText: new RegExp(`^${ch.name}$`) }) })
    await card.getByRole('button', { name: '连接账号' }).click()
    await page.locator('dialog .ex-form').waitFor()
    await page.locator('dialog [name=label]').fill('E2E-' + ch.id)
    for (const field of ch.fields) {
      await page.locator(`dialog [name="${field.key}"]`).fill(syntheticCredentials[ch.id][field.key])
    }
    if (['wechat', 'linkedin'].includes(ch.id)) {
      await page.locator('dialog select[name=permission]').selectOption('ready')
    }
    await page.locator('dialog button[type=submit]').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
    await card.getByText(`已连接 · E2E-${ch.id}`).waitFor()
  }

  await modeSelect.selectOption('linked')
  assert.equal(await page.locator('.ex-card').count(), 12, 'All 12 direct channels must show as connected')
  await modeSelect.selectOption('all')

  // Verify raw SQLite connections table has 12 encrypted rows and leaks ZERO plaintext secrets
  const connRows = sql.prepare('SELECT channel, cipher FROM connections').all()
  assert.equal(connRows.length, 12)
  for (const row of connRows) {
    assert.ok(row.cipher.startsWith('v1.'), `Connection ${row.channel} must be AES-GCM v1 sealed`)
    for (const val of Object.values(syntheticCredentials[row.channel])) {
      assert.ok(!row.cipher.includes(val), `Plaintext leak detected in ${row.channel} vault cipher`)
    }
  }

  // Helper to compose & schedule a batch of channels (up to 6) through the real Compose UI
  async function composeBatch(channelIds, campaignName, destinationUrl, enableDirectAutoSend) {
    await btn('新建帖子').click()
    await page.locator('dialog').waitFor()
    const expandBtn = page.locator('dialog').getByRole('button', { name: '全部渠道' })
    if (await expandBtn.count()) await expandBtn.click()

    // Deselect default preselected channels ('xiaohongshu', 'x') first
    while ((await page.locator('dialog .choice.chosen').count()) > 0) {
      await page.locator('dialog .choice.chosen').first().click()
    }
    assert.equal(await page.locator('dialog .choice.chosen').count(), 0)

    // Select exact requested batch via unique title="${ch.name} · 正文预算 ..."
    for (const id of channelIds) {
      const ch = channels.find((c) => c.id === id)
      await page.locator(`dialog .choice[title^="${ch.name} · "]`).click()
    }
    assert.equal(await page.locator('dialog .choice.chosen').count(), channelIds.length)

    // 2-line copy satisfies WeChat <=32-char title + body, Feishu no-<at>, and X/Weibo 82-char net cap!
    await page
      .locator('dialog textarea')
      .first()
      .fill('全渠道端到端验收标题\n验证 25 渠道排期、直发或手动确认与成交归因闭环。')
    await page.locator('dialog input[placeholder="如：春季试用招募"]').fill(campaignName)
    await page.locator('dialog input[placeholder="https://…"]').fill(destinationUrl)
    await btn('使用原文').click()

    // If restricted channels are in this batch, verify restricted notice & 1-click dark-social cue work
    if (channelIds.some((id) => channels.find((c) => c.id === id).linkPolicy === 'restricted')) {
      await page.locator('dialog .notice').filter({ hasText: '渠道外链提示' }).waitFor()
    }

    if (enableDirectAutoSend) {
      // Ensure every connected channel (including wechat/wecom/linkedin which start unchecked) is checked for direct send
      for (const box of await page.locator('dialog .variantTitle input[type=checkbox]').all()) {
        if (!(await box.isChecked())) await box.check()
      }
    }

    await btn('设为现在').click()
    await btn('审核并排期').click()
    if (enableDirectAutoSend) {
      await btn('确认授权并排期').click()
    }
    await page.locator('dialog').waitFor({ state: 'detached' })
  }

  // Schedule ALL 12 Direct-Publish Channels in 2 batches of 6
  const directBatches = chunkArray(
    directChannels.map((c) => c.id),
    6,
  )
  for (const [idx, batchIds] of directBatches.entries()) {
    await composeBatch(
      batchIds,
      '全渠道直发验收',
      `https://example.com/direct-batch-${idx + 1}`,
      true,
    )
  }

  // Run Cron twice (scheduler claims up to 8 direct deliveries per tick -> 8 + 4 = 12!)
  await worker.scheduled({}, env)
  await worker.scheduled({}, env)

  // Verify ALL 12 Direct Channels hit their upstream provider endpoints & recorded status='sent'
  for (const ch of directChannels) {
    const calls = providerCalls.get(ch.id) ?? []
    const expectedCalls = ch.id === 'wechat' || ch.id === 'bluesky' ? 2 : 1
    assert.equal(
      calls.length,
      expectedCalls,
      `Expected ${expectedCalls} upstream HTTP call(s) for ${ch.id}, got ${calls.length}`,
    )
    const row = sql.prepare('SELECT id, status, remote_id FROM posts WHERE channel=?').get(ch.id)
    assert.ok(row, `Missing D1 post row for direct channel ${ch.id}`)
    assert.equal(row.status, 'sent', `Direct channel ${ch.id} failed delivery: status=${row.status}`)
    if (!['wecom', 'feishu', 'slack'].includes(ch.id)) {
      assert.ok(row.remote_id, `Expected remote_id receipt for ${ch.id}`)
    }
  }

  // PHASE 3: Schedule ALL 13 Manual-Publish Channels in 3 batches (5 + 5 + 3), Cron -> manual -> UI 已核实完成
  const manualBatches = chunkArray(
    manualChannels.map((c) => c.id),
    5,
  )
  for (const [idx, batchIds] of manualBatches.entries()) {
    await composeBatch(
      batchIds,
      '全渠道手动验收',
      `https://example.com/manual-batch-${idx + 1}`,
      false,
    )
  }

  await worker.scheduled({}, env)
  await page.reload()

  // Complete all 13 manual posts via the real Browser Notification Bell (.bell) -> 帖子详情 -> 已核实完成
  for (let i = 0; i < manualChannels.length; i++) {
    await page.locator('.bell').click()
    await page.locator('dialog .inbox').first().waitFor()
    await page.locator('dialog .inbox').first().click()
    await page.getByRole('dialog', { name: '帖子详情' }).waitFor()
    const copyText = await page.locator('dialog .longCopy').innerText()
    assert.match(copyText, /https:\/\/sharex\.us\/r\/[0-9a-f-]{36}/)
    await btn('已核实完成').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
  }

  // Bell badge must be clear now (0 remaining manual/unknown/failed tasks)
  assert.equal(await page.locator('.bell i').count(), 0, 'All manual tasks should be cleared from bell')

  // PHASE 4: All 25 Channels Redirect (/r/{id}) + Bot Dehydration + Events (/api/events) + Report & Dashboard UI
  const allPosts = sql.prepare('SELECT id, channel, status, destination FROM posts').all()
  assert.equal(allPosts.length, 25, 'Expected exactly 25 posts across all 25 channels')

  const previewBotUas = [
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'Twitterbot/1.0',
    'LinkedInBot/1.0 (compatible; Mozilla/5.0)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'TelegramBot (like TwitterBot)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'WhatsApp/2.24.4.76 A',
    'Bluesky Cardyb/1.0',
    'http.rb/5.1.1 (Mastodon/4.2.8; +https://mastodon.social/)',
    'LarkUrlPreview/1.0',
  ]

  for (const [idx, post] of allPosts.entries()) {
    // 1) Preview bot hit -> 302 redirect, 0 click increment
    const botRes = await realFetch(`${origin}/r/${post.id}`, {
      redirect: 'manual',
      headers: { 'User-Agent': previewBotUas[idx % previewBotUas.length] },
    })
    assert.equal(botRes.status, 302)

    // 2) Real buyer click -> 302 redirect with exact channel utm_source + sx_post, 1 click increment
    const humanRes = await realFetch(`${origin}/r/${post.id}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36' },
    })
    assert.equal(humanRes.status, 302)
    const loc = new URL(humanRes.headers.get('location'))
    assert.equal(loc.searchParams.get('utm_source'), post.channel, `utm_source mismatch on ${post.channel}`)
    assert.equal(loc.searchParams.get('utm_medium'), 'social')
    assert.equal(loc.searchParams.get('utm_content'), post.id)
    assert.equal(loc.searchParams.get('sx_post'), post.id)

    // 3) Verified server-side lead + $10.00 sale attribution
    for (const payload of [
      { postId: post.id, eventId: `lead:${post.channel}`, type: 'lead' },
      { postId: post.id, eventId: `sale:${post.channel}`, type: 'sale', valueCents: 1000 },
    ]) {
      const evRes = await realFetch(`${origin}/api/events`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + issuedKeys.event,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      assert.equal(evRes.status, 200, `Event attribution failed for channel ${post.channel}`)
    }
  }

  // Verify GET /api/report returns all 25 channels with clicks=1, leads=1, sales=1, revenue_cents=1000
  const repRes = await realFetch(`${origin}/api/report`, {
    headers: { Authorization: 'Bearer ' + issuedKeys.report },
  })
  assert.equal(repRes.status, 200)
  const repJson = await repRes.json()
  assert.equal(repJson.posts.length, 25)
  assert.equal(new Set(repJson.posts.map((p) => p.channel)).size, 25)
  for (const p of repJson.posts) {
    assert.equal(p.clicks, 1, `Channel ${p.channel} expected 1 dehydrated click`)
    assert.equal(p.leads, 1, `Channel ${p.channel} expected 1 lead`)
    assert.equal(p.sales, 1, `Channel ${p.channel} expected 1 sale`)
    assert.equal(p.revenue_cents, 1000, `Channel ${p.channel} expected 1000 revenue_cents`)
  }

  // Verify in Browser UI: 效果追踪 (转化表现 25/25/25/$250.00 + all 25 channel rows + 发布统计 12 直发 / 13 人工)
  await page.reload()
  await btn('效果追踪').click()
  await page.locator('.gt-funnel').waitFor()
  const funnelText = await page.locator('.gt-funnel').innerText()
  assert.match(funnelText, /\$250\.00/)
  assert.match(await page.locator('.gt-units').innerText(), /\$10\.00/)

  // Expand channel comparison table until all 25 channels are visible
  while ((await page.getByRole('button', { name: '查看更多渠道' }).count()) > 0) {
    await page.getByRole('button', { name: '查看更多渠道' }).click()
  }
  assert.equal(await page.locator('.gt-group').count(), 25, 'All 25 channels must render in 表现对比')

  // Switch to 发布统计 tab and verify 12 sent + 13 done across 25 channels
  await btn('发布统计').click()
  await page.locator('.ex-chart').waitFor()
  const chartText = await page.locator('.ex-page').innerText()
  assert.match(chartText, /25 个渠道 · 25 条任务/)
  assert.equal(await page.locator('.ex-row').count(), 25, 'All 25 channels must render in 渠道任务分布')

  assert.deepEqual(pageErrors, [], 'Browser page errors: ' + pageErrors.join('; '))
  assert.deepEqual(serverErrors, [], 'Worker runtime errors: ' + serverErrors.join('; '))

  console.log(
    JSON.stringify(
      {
        ok: true,
        suite: 'E2E-ALL-25-CHANNELS',
        totalChannelsVerified: 25,
        directChannelsSent: directChannels.map((c) => c.id),
        manualChannelsCompleted: manualChannels.map((c) => c.id),
        attributedTotals: { clicks: 25, leads: 25, sales: 25, revenueUsd: 250 },
      },
      null,
      2,
    ),
  )
} finally {
  globalThis.fetch = realFetch
  await browser.close()
  server.closeAllConnections()
  server.close()
  sql.close()
}
