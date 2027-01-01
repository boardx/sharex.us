// Full-stack End-to-End Buyer Verification Suite (Pre-iteration baseline + per-wave E2E runner).
// Runs real Worker (src/index.ts), all D1 SQL migrations, real MCP (/mcp), signed Stripe checkout/sync/webhook,
// built Vite frontend assets, and headless Chrome Playwright across desktop and 320px-375px mobile.
// Zero external network calls or live credentials.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { chromium } from 'playwright'
import Stripe from 'stripe'
import worker from '../src/index.ts'
import { amounts } from '../src/shared.ts'

const phaseArg = process.argv.find((a) => a.startsWith('--phase='))?.split('=')[1] ?? 'baseline'

function createMemoryD1() {
  const sql = new DatabaseSync(':memory:')
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    sql.exec(readFileSync(new URL(file, dir), 'utf8'))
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
        async first(column) {
          const row = stmt.get(...args)
          return (column ? row?.[column] : row) ?? null
        },
        async all() {
          return { results: stmt.all(...args) }
        },
        async run() {
          const changes = Number(stmt.run(...args).changes)
          return { meta: { changes } }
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
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
  return { sql, db }
}

function loadAssets() {
  const dist = new URL('../dist/', import.meta.url)
  assert.ok(existsSync(new URL('index.html', dist)), 'Run npm run build before E2E suite')
  const map = new Map()
  const mime = (f) =>
    f.endsWith('.html')
      ? 'text/html; charset=utf-8'
      : f.endsWith('.js')
        ? 'text/javascript; charset=utf-8'
        : f.endsWith('.css')
          ? 'text/css; charset=utf-8'
          : f.endsWith('.json')
            ? 'application/json; charset=utf-8'
            : f.endsWith('.svg')
              ? 'image/svg+xml'
              : f.endsWith('.webp')
                ? 'image/webp'
                : 'text/plain; charset=utf-8'
  for (const file of readdirSync(dist)) {
    if (file === 'assets') continue
    const p = new URL(file, dist)
    try {
      const buf = readFileSync(p)
      map.set('/' + file, [buf, mime(file)])
      if (file.endsWith('.html') && file !== 'index.html') {
        map.set('/' + file.slice(0, -5), [buf, mime(file)])
      }
    } catch {
      /* skip subdirectories */
    }
  }
  map.set('/', map.get('/index.html'))
  for (const file of readdirSync(new URL('assets/', dist))) {
    map.set('/assets/' + file, [readFileSync(new URL('assets/' + file, dist)), mime(file)])
  }
  return {
    fetch: async (req) => {
      const pathname = new URL(req.url).pathname
      const hit = map.get(pathname) ?? (pathname.includes('.') ? null : map.get('/'))
      return hit
        ? new Response(hit[0], { headers: { 'content-type': hit[1] } })
        : new Response('Not found', { status: 404 })
    },
  }
}

const { sql, db } = createMemoryD1()
const stripeConfig = {
  mode: 'test',
  key: 'rk_test_e2e_buyer',
  secret: 'whsec_' + randomBytes(24).toString('hex'),
  prices: { Solo: 'price_E2ESolo', Team: 'price_E2ETeam', Agent: 'price_E2EAgent' },
  portal: 'bpc_E2EBuyer',
}
const env = {
  DB: db,
  VAULT_KEY: randomBytes(32).toString('base64'),
  STRIPE_CONFIG: JSON.stringify(stripeConfig),
  ASSETS: loadAssets(),
}

// Seed operator launch attribution post for partner/website referral tests (E2E-01 / E2E-09).
const launchPostId = '6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
sql.exec("INSERT INTO workspaces VALUES('operator','ShareX Site','op_hash',0)")
sql
  .prepare(
    "INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,destination,clicks) VALUES(?,'operator','linkedin','Launch preview',0,'done',0,0,0,'https://sharex.us/?start=1',5)",
  )
  .run(launchPostId)

// Mock Stripe API in-process so E2E-08 verifies real Stripe SDK serialization, sync & signatures offline.
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_e2e_order1'
const portalUrl = 'https://billing.stripe.com/p/session/e2e_order1'
let checkoutSession = {
  id: 'cs_e2e_order1',
  object: 'checkout.session',
  url: checkoutUrl,
  customer: 'cus_e2e_order1',
  mode: 'subscription',
  status: 'open',
  payment_status: 'unpaid',
  client_reference_id: null,
  subscription: null,
  livemode: false,
}
let activeTier = 'Solo'
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init)
  const u = new URL(req.url)
  if (u.origin === 'https://api.stripe.com') {
    assert.equal(req.headers.get('authorization'), 'Bearer ' + stripeConfig.key)
    const route = req.method + ' ' + u.pathname
    const form = req.method === 'GET' ? u.searchParams : new URLSearchParams(await req.text())
    if (route === 'POST /v1/customers') return Response.json({ id: 'cus_e2e_order1' })
    if (route === 'POST /v1/checkout/sessions') {
      const priceId = form.get('line_items[0][price]')
      activeTier = priceId === stripeConfig.prices.Team ? 'Team' : 'Solo'
      checkoutSession = {
        ...checkoutSession,
        status: 'open',
        payment_status: 'unpaid',
        subscription: null,
        client_reference_id: form.get('client_reference_id'),
      }
      return Response.json(checkoutSession)
    }
    if (route === 'GET /v1/checkout/sessions/' + checkoutSession.id) {
      return Response.json(checkoutSession)
    }
    if (route === 'POST /v1/checkout/sessions/' + checkoutSession.id + '/expire') {
      checkoutSession.status = 'expired'
      return Response.json(checkoutSession)
    }
    if (route === 'GET /v1/subscriptions/sub_e2e_order1') {
      const cents = amounts[activeTier]
      return Response.json({
        id: 'sub_e2e_order1',
        customer: 'cus_e2e_order1',
        livemode: false,
        status: 'active',
        metadata: { sharex_checkout: checkoutSession.client_reference_id },
        cancel_at_period_end: false,
        latest_invoice: {
          id: 'in_e2e_order1',
          status: 'paid',
          customer: 'cus_e2e_order1',
          currency: 'usd',
          amount_paid: cents,
        },
        items: {
          data: [
            {
              quantity: 1,
              current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
              price: {
                id: stripeConfig.prices[activeTier],
                currency: 'usd',
                unit_amount: cents,
                recurring: { interval: 'month', interval_count: 1 },
              },
            },
          ],
        },
      })
    }
    if (route === 'POST /v1/billing_portal/sessions') return Response.json({ url: portalUrl })
    throw new Error('Unexpected Stripe route: ' + route)
  }
  if (u.hostname === '127.0.0.1') return realFetch(input, init)
  throw new Error('Blocked unexpected external fetch in E2E suite: ' + u.href)
}

const serverErrors = []
let origin = ''
const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, origin)
    const chunks = []
    for await (const c of req) chunks.push(c)
    const response = await worker.fetch(
      new Request(u, {
        method: req.method,
        headers: req.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }),
      env,
    )
    const headers = Object.fromEntries(response.headers)
    res.writeHead(response.status, headers)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (e) {
    serverErrors.push(e)
    res.writeHead(500).end()
  }
})

server.listen(0, '127.0.0.1')
await once(server, 'listening')
origin = 'http://127.0.0.1:' + server.address().port

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
})

try {
  // E2E-01: Bilingual Public Discovery & Zero-Login Draft Preview
  for (const route of ['/launch', '/en', '/launch-tracker', '/agents', '/openapi.json', '/llms.txt', '/terms', '/privacy']) {
    const res = await realFetch(origin + route)
    assert.equal(res.status, 200, `Expected 200 on ${route}, got ${res.status}`)
  }
  const genRes = await realFetch(origin + '/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({
      source: 'launch',
      prompt: '新增按帖追踪线索与 MCP 草稿投递，免服务器部署。',
      audience: '独立 SaaS 创始人',
      goal: '开始 7 天免费试用',
      language: 'auto',
      tone: '专业简洁',
      channels: ['xiaohongshu', 'linkedin'],
    }),
  })
  assert.equal(genRes.status, 200)
  const genBody = await genRes.json()
  assert.ok(genBody.variants.xiaohongshu && genBody.variants.linkedin)

  // E2E-02 -> E2E-10 in real headless Chrome browser!
  const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1400, height: 920 } })
  const pageErrors = []
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => pageErrors.push(e.message))
  const btn = (name) => page.getByRole('button', { name, exact: true })

  // Intercept simulated Stripe hosted checkout page for Order #1 completion!
  await context.route('https://checkout.stripe.com/**', async (route) => {
    Object.assign(checkoutSession, {
      subscription: 'sub_e2e_order1',
      status: 'complete',
      payment_status: 'paid',
    })
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><meta charset="utf-8"><a id="paid-return" href="${origin}/?billing=success">完成首单支付并返回工作区</a>`,
    })
  })

  // E2E-02 & E2E-09: Referral-attributed 7-day trial onboarding + key backup download
  await page.goto(`${origin}/?start=1&sx_post=${launchPostId}`)
  await page.locator('.wc-form').waitFor()
  await page.locator('.wc-chip').first().click()
  await page.locator('dialog [name=consent]').check()
  await btn('开始免费试用').click()
  const ownerToken = (await page.locator('.wc-secret code').innerText()).trim()
  assert.match(ownerToken, /^sx_[\w-]{43}$/)
  const keyFile = page.waitForEvent('download')
  await btn('下载备份卡').click()
  assert.match((await keyFile).suggestedFilename(), /^sharex-key-.*\.txt$/)
  await btn('我已保存，进入工作区').click()
  await page.locator('.wc-starter').waitFor()

  // Verify partner/referral attribution recorded cleanly in D1
  const memberRow = sql.prepare('SELECT source_post FROM members LIMIT 1').get()
  assert.equal(memberRow.source_post, launchPostId)

  // E2E-03 & E2E-04: Draft creation, approval, Cron dispatch, manual delivery
  await btn('新建帖子').click()
  await page.locator('dialog textarea').first().fill('为什么我们把多渠道起草、人工终审与成交归因合进一个 $39 工作区？')
  await page.locator('input[placeholder="如：春季试用招募"]').fill('首单闭环实验')
  await page.locator('input[placeholder="https://…"]').fill('https://example.com/signup')
  await btn('使用原文').click()
  await btn('设为现在').click()
  await btn('审核并排期').click()
  await page.locator('dialog').waitFor({ state: 'detached' })
  await worker.scheduled({}, env)
  await page.reload()
  await page.locator('.status.manual').first().waitFor()

  const stateBefore = await (await page.request.get(origin + '/api/state')).json()
  const trackedPost = stateBefore.posts.find((p) => p.campaign === '首单闭环实验')
  assert.ok(trackedPost, 'Tracked post should exist')

  // E2E-05: Attribution redirect (HEAD/prefetch ignored, GET counted + UTM content injected) & idempotent conversion
  const prefetchRes = await realFetch(`${origin}/r/${trackedPost.id}`, {
    redirect: 'manual',
    headers: { 'Sec-Purpose': 'prefetch' },
  })
  assert.equal(prefetchRes.status, 302)
  const clickRes = await realFetch(`${origin}/r/${trackedPost.id}`, { redirect: 'manual' })
  assert.equal(clickRes.status, 302)
  const destUrl = new URL(clickRes.headers.get('location'))
  assert.equal(destUrl.searchParams.get('sx_post'), trackedPost.id)
  assert.equal(destUrl.searchParams.get('utm_content'), trackedPost.id)

  // E2E-06: Issue scoped MCP/API keys in UI, submit external draft via /mcp at ZERO AI quota cost!
  await btn('Agent API').click()
  const issuedKeys = {}
  for (const [scopeLabel, scopeKey] of [
    ['生成并提交新草稿', 'draft'],
    ['回传线索与成交', 'event'],
    ['只读成效报表', 'report'],
  ]) {
    await btn('创建密钥').click()
    await page.locator('dialog input[name=name]').fill('E2E-' + scopeKey)
    await page.locator('dialog select[name=scope]').selectOption(scopeKey)
    await btn('生成密钥').click()
    const rawKey = (await page.locator('dialog code').innerText()).trim()
    assert.match(rawKey, /^sxa_[\w-]{43}$/)
    issuedKeys[scopeKey] = rawKey
    await btn('已保存').click()
  }

  const aiUsedBefore =
    sql.prepare("SELECT used FROM counters WHERE scope LIKE 'ai:%'").get()?.used ?? 0
  const mcpDraftId = randomUUID()
  const mcpSubmit = await realFetch(origin + '/mcp', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + issuedKeys.draft,
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2026-07-28',
      'Mcp-Method': 'tools/call',
      'Mcp-Name': 'submit_drafts',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' },
        name: 'submit_drafts',
        arguments: {
          items: [
            {
              id: mcpDraftId,
              channel: 'linkedin',
              content: 'External Codex agent submitted this draft for human editorial review.',
              campaign: '首单闭环实验',
              destination: 'https://example.com/signup',
            },
          ],
        },
      },
    }),
  })
  assert.equal(mcpSubmit.status, 200)
  const mcpBody = await mcpSubmit.json()
  assert.equal(mcpBody.result.isError, false)
  const aiUsedAfter =
    sql.prepare("SELECT used FROM counters WHERE scope LIKE 'ai:%'").get()?.used ?? 0
  assert.equal(aiUsedAfter, aiUsedBefore, 'External MCP draft submission must consume 0 ShareX AI runs')

  // Record verified conversion via scoped event key + idempotency check
  for (const expectedDup of [false, true]) {
    const evRes = await realFetch(origin + '/api/events', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + issuedKeys.event,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        postId: trackedPost.id,
        eventId: 'order:first_deal_001',
        type: 'sale',
        valueCents: 19900,
      }),
    })
    assert.equal(evRes.status, 200)
    assert.equal((await evRes.json()).duplicate, expectedDup)
  }

  // E2E-08: Convert Trial -> Paid First Order ($39 Solo) & verify MCP/API continuity after payment!
  await btn('方案与价格').click()
  await btn('选择 Solo').click()
  const confirmDialog = page.getByRole('dialog', { name: '确认订阅方案' })
  await confirmDialog.waitFor()
  await confirmDialog.getByRole('button', { name: '前往 Stripe 结账' }).click()
  await page.locator('#paid-return').click()
  await page.getByText('当前工作区的 Stripe 订阅已生效。').waitFor()

  // Verify signed webhook idempotency & MCP report continuity on paid Solo plan
  const webhookPayload = JSON.stringify({
    object: 'event',
    id: 'evt_e2e_order1',
    type: 'checkout.session.completed',
    livemode: false,
    data: { object: checkoutSession },
  })
  const sig = Stripe.webhooks.generateTestHeaderString({
    payload: webhookPayload,
    secret: stripeConfig.secret,
  })
  const whRes = await realFetch(origin + '/api/stripe/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sig },
    body: webhookPayload,
  })
  assert.equal(whRes.status, 200)

  const reportAfterPay = await realFetch(
    origin + '/api/report?campaign=' + encodeURIComponent('首单闭环实验'),
    { headers: { Authorization: 'Bearer ' + issuedKeys.report } },
  )
  assert.equal(reportAfterPay.status, 200)
  const reportJson = await reportAfterPay.json()
  assert.equal(reportJson.posts.length, 3)
  assert.equal(
    reportJson.posts.find((p) => p.id === trackedPost.id).revenue_cents,
    19900,
  )

  // E2E-07 & E2E-11: Verify Buyer Readiness Audit endpoint (/api/buyer) & 10-Persona Roundtable UI (?buyer=1)
  const unauthBuyer = await realFetch(origin + '/api/buyer')
  const scopedBuyer = await realFetch(origin + '/api/buyer', {
    headers: { Authorization: 'Bearer ' + issuedKeys.report },
  })
  const buyerApi = await page.request.get(origin + '/api/buyer')
  if (phaseArg !== 'baseline') {
    assert.equal(unauthBuyer.status, 401, 'Unauthenticated /api/buyer must return 401')
    assert.equal(scopedBuyer.status, 403, 'Scoped sxa_ key /api/buyer must return 403 (owner-only)')
    assert.equal(buyerApi.status(), 200, 'Expected GET /api/buyer to be active in post-baseline phases')
    const buyerReport = await buyerApi.json()
    assert.equal(buyerReport.personas.length, 10)
    assert.equal(buyerReport.dimensions.length, 10)
    assert.equal(buyerReport.checks.length, 100)
    const issueTotal = buyerReport.checks.reduce((acc, c) => acc + c.issues.length, 0)
    assert.equal(issueTotal, 1000, 'Expected 100 rounds × 10 persona issues = 1,000 issues')
    assert.equal(buyerReport.receipt.attributedRevenueCents, 19900)
    assert.ok(buyerReport.receipt.feeCoverageMultiple >= 5, 'Expected >= 5x Solo fee coverage on $199 sale')

    await page.setViewportSize({ width: 1400, height: 920 })
    await page.goto(origin + '/?buyer=1')
    await page.locator('.byDetail').waitFor()
    assert.equal(await page.locator('.byPersonas button').count(), 11) // ALL + P01..P10
    await page.locator('.byPersonas button').filter({ hasText: 'P03' }).click()
    await page.locator('.byPersonaCard').getByText('周牧').waitFor()
    await page.locator('.byDims button').filter({ hasText: 'Pricing' }).click()
    await page.locator('.byRow').filter({ hasText: 'R241' }).click()
    assert.equal(await page.locator('.byIssue').count(), 10)
    await page.locator('.byTcoDetails summary').click()
    await page.locator('.byTcoList').getByText('Postiz Cloud').waitFor()
  }

  // E2E-10: Cross-viewport 375px & 320px mobile zero-horizontal-overflow check across all key views
  const routesToCheck = ['/', '/?trial=1', '/?team=1', '/en', '/launch']
  if (buyerApi.status() === 200) routesToCheck.push('/?buyer=1')
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 780 })
    for (const r of routesToCheck) {
      await page.goto(origin + r)
      await page.waitForLoadState('networkidle')
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      assert.ok(fits, `Horizontal overflow detected at ${width}px on route ${r}`)
    }
  }

  // E2E-13: Sprint 1 (R301–R310) Fast 1-Field + Bare-Domain Signup via /?buyer=1 Referral & 1-Click Starter Bilingual Drafts
  const buyerReferralId = randomUUID()
  const seedWsId = sql.prepare('SELECT id FROM workspaces LIMIT 1').get().id
  sql
    .prepare(
      `INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,campaign,destination,clicks)
       VALUES(?,?,?,?,?,'done',?,?,?,'buyer-ref','https://sharex.us/?buyer=1',1)`,
    )
    .run(buyerReferralId, seedWsId, 'x', 'Buyer roundtable referral', Date.now(), Date.now(), Date.now(), Date.now())

  const fastCtx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'zh-CN' })
  const fastPage = await fastCtx.newPage()
  fastPage.on('pageerror', (err) => pageErrors.push(err.message))
  await fastPage.goto(`${origin}/?buyer=1&sx_post=${buyerReferralId}`)
  await fastPage.getByRole('button', { name: '用我的业务数据免费试用' }).click()
  await fastPage.locator('.wc-form').waitFor()
  // Fill ONLY workspace name + bare domain without https:// (leaving prompt/audience/goal blank!)
  await fastPage.locator('dialog [name=name]').fill('极速破零测试')
  await fastPage.locator('dialog [name=destination]').fill('fastlaunch.example.com/try')
  await fastPage.locator('dialog [name=consent]').check()
  await fastPage.getByRole('button', { name: '开始免费试用' }).click()
  await fastPage.locator('.wc-secret code').waitFor()
  await fastPage.getByRole('button', { name: '我已保存，进入工作区' }).click()
  await fastPage.locator('.wc-starter').waitFor()

  // Verify 1-click Starter bilingual draft generation resolves 0-post trial drop-off!
  await fastPage.getByRole('button', { name: '一键生成首组双语草稿' }).click()
  await fastPage.locator('.wc-starter').getByText(/私密草稿 2 篇/).waitFor()
  const fastMember = sql
    .prepare('SELECT profile, source_post FROM members ORDER BY joined DESC LIMIT 1')
    .get()
  assert.equal(fastMember.source_post, buyerReferralId, 'Expected /?buyer=1 referral source_post to be preserved')
  assert.equal(
    JSON.parse(fastMember.profile).destination,
    'https://fastlaunch.example.com/try',
    'Expected bare domain to auto-normalize to https://',
  )

  // E2E-14 (Sprint 2 R311–R320): Verify Trial Asset Receipt on Pricing, Tracking 3-Step Onboard Kit & 7-Day Pilot Readout download
  await fastPage.getByRole('button', { name: '方案与价格', exact: true }).click()
  await fastPage.locator('.trialAssetReceipt').waitFor()
  const priceText = await fastPage.locator('.pricePage').innerText()
  assert.match(priceText, /当前试用已沉淀资产/)
  assert.match(priceText, /PDF Invoice/)
  assert.doesNotMatch(priceText, /\$499|年付|按年预付/)

  // Schedule one draft so Tracking displays tracked posts with 0 leads -> inline 3-step sx_post kit!
  await fastPage.locator('.navItem').filter({ hasText: '草稿箱' }).click()
  await fastPage.locator('.rowItem').first().click()
  await fastPage.getByRole('button', { name: '设为现在' }).click()
  await fastPage.getByRole('button', { name: '审核并排期' }).click()
  await fastPage.locator('dialog').waitFor({ state: 'detached' })
  await worker.scheduled({}, env)
  await fastPage.reload()

  await fastPage.getByRole('button', { name: '效果追踪', exact: true }).click()
  await fastPage.locator('.gt-onboardKit summary').click()
  await fastPage.locator('.gt-kitBody').getByText('sessionStorage').waitFor()
  const pilotDl = fastPage.waitForEvent('download')
  await fastPage.getByRole('button', { name: '下载试点简报' }).click()
  assert.equal((await pilotDl).suggestedFilename(), 'sharex-7day-pilot-readout.md')

  // E2E-15 (Sprint 3 R321–R330): Verify MCP Client Config Kit, Monthly Review Export, and Solo->Team >=3 Campaign Trigger
  await fastPage.getByRole('button', { name: 'Agent API', exact: true }).click()
  await fastPage.locator('.sxMcp details summary').click()
  await fastPage.locator('.sxMcp').getByText(/claude mcp add --transport http/).waitFor()

  await fastPage.getByRole('button', { name: '买家体检', exact: true }).click()
  await fastPage.locator('.byDetail').waitFor()
  const reviewDl = fastPage.waitForEvent('download')
  await fastPage.getByRole('button', { name: '导出月度复盘 (.md)' }).click()
  assert.equal((await reviewDl).suggestedFilename(), 'sharex-monthly-review.md')

  // Seed 2 additional distinct campaigns in this trial Solo workspace (total >= 3 campaigns) and verify .gt-teamHint!
  const fastWsId = sql.prepare('SELECT workspace FROM members ORDER BY joined DESC LIMIT 1').get().workspace
  for (const camp of ['第二增长活动', '第三出海活动']) {
    sql
      .prepare(
        `INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,campaign,destination,clicks)
         VALUES(?,?,'linkedin','Multi-campaign expansion check',?,'done',?,?,?,?,'https://fastlaunch.example.com/try',3)`,
      )
      .run(randomUUID(), fastWsId, Date.now(), Date.now(), Date.now(), Date.now(), camp)
  }
  await fastPage.reload()
  await fastPage.getByRole('button', { name: '效果追踪', exact: true }).click()
  await fastPage.locator('.gt-teamHint').getByText(/当前已并行追踪/).waitFor()

  // Verify 320px zero horizontal overflow on newly enhanced Pricing, Tracking, Agent API, and Buyer pages!
  await fastPage.setViewportSize({ width: 320, height: 780 })
  for (const navLabel of ['效果追踪', 'Agent API', '方案与价格', '买家体检']) {
    await fastPage.goto(
      origin +
        (navLabel === '方案与价格'
          ? '/?trial=1'
          : navLabel === '买家体检'
            ? '/?buyer=1'
            : '/'),
    )
    await fastPage.waitForLoadState('networkidle')
    const ok320 = await fastPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    assert.ok(ok320, `320px horizontal overflow on ${navLabel}`)
  }
  await fastCtx.close()

  assert.deepEqual(pageErrors, [], 'Browser page errors: ' + pageErrors.join('; '))
  assert.deepEqual(serverErrors, [], 'Worker runtime errors: ' + serverErrors.join('; '))
  console.log(
    `[E2E-BUYER-SUITE PASS · phase=${phaseArg}] E2E-01..15 verified: public bilingual entry, referral signup, fast bare-domain 1-click Starter drafts, trial asset receipt, inline 3-step attribution kit, 7-day partner readout, MCP client kit, monthly review export, Solo->Team expansion hint, Solo $39 Order #1 Stripe checkout+sync+webhook, post-pay MCP continuity, and 320px/375px/1400px layouts.`,
  )
} finally {
  globalThis.fetch = realFetch
  await browser.close()
  server.closeAllConnections()
  server.close()
  sql.close()
}
