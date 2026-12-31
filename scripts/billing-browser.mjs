// npm run build && node --import tsx --test scripts/billing-browser.mjs
// Real ShareX UI + Worker + Stripe SDK. All Stripe HTTP and hosted pages are
// in-process fixtures. Never connect to a running workspace, Chrome profile or Stripe.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { chromium } from 'playwright'
import Stripe from 'stripe'
import worker from '../src/index.ts'
import { amounts } from '../src/shared.ts'

function database(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const dir = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    sql.exec(readFileSync(new URL(file, dir), 'utf8'))
  return {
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
        run() {
          return { meta: { changes: stmt.run(...args).changes } }
        },
      }
    },
    async batch(statements) {
      sql.exec('BEGIN')
      try {
        const rows = statements.map((stmt) => stmt.run())
        sql.exec('COMMIT')
        return rows
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
}

// A random local port avoids conflicts with existing Wrangler processes. Serve
// only built application assets, never .env, .dev.vars, local credentials or logs.
async function localApp(t, env, failures) {
  const dist = new URL(process.env.RC02_WEB === '1' ? '../.local/ops/rc02-web/' : '../dist/', import.meta.url)
  const assets = new Map([['/', [readFileSync(new URL('index.html', dist)), 'text/html; charset=utf-8']]])
  for (const file of readdirSync(new URL('assets/', dist)).filter((f) => /\.(?:js|css)$/.test(f)))
    assets.set('/assets/' + file, [
      readFileSync(new URL('assets/' + file, dist)),
      file.endsWith('.js') ? 'text/javascript' : 'text/css',
    ])
  for (const [route, file, type] of [
    ['/en', 'en.html', 'text/html; charset=utf-8'],
    ['/launch-tracker', 'launch-tracker.html', 'text/html; charset=utf-8'],
    ['/tracker.js', 'tracker.js', 'text/javascript'],
    ['/examples.js', 'examples.js', 'text/javascript'],
    ['/desk.js', 'desk.js', 'text/javascript'],
    ['/english.js', 'english.js', 'text/javascript'],
    ['/launch', 'launch.html', 'text/html; charset=utf-8'],
    ['/launch.css', 'launch.css', 'text/css'],
    ['/launch.js', 'launch.js', 'text/javascript'],
    ['/mark.svg', 'mark.svg', 'image/svg+xml'],
  ])
    assets.set(route, [readFileSync(new URL(file, dist)), type])
  env.ASSETS = {
    fetch: async (req) => {
      const asset = assets.get(new URL(req.url).pathname)
      return asset
        ? new Response(asset[0], { headers: { 'content-type': asset[1] } })
        : new Response(null, { status: 404 })
    },
  }
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin)
      assert.equal(url.origin, origin)
      assert.equal(req.headers.host, url.host)
      if (
        !['/', '/en', '/zh', '/launch'].includes(url.pathname) &&
        !url.pathname.startsWith('/api/') &&
        !url.pathname.startsWith('/r/')
      ) {
        const asset = assets.get(url.pathname)
        if (!asset) return res.writeHead(404).end()
        return res.writeHead(200, { 'content-type': asset[1] }).end(asset[0])
      }
      const body = []
      for await (const chunk of req) body.push(chunk)
      const response = await worker.fetch(
        new Request(url, {
          method: req.method,
          headers: req.headers,
          body: body.length ? Buffer.concat(body) : undefined,
        }),
        env,
      )
      const headers = Object.fromEntries(response.headers)
      if (url.pathname.startsWith('/r/') && headers.location?.startsWith('https://sharex.us/?start=1'))
        headers.location = headers.location.replace('https://sharex.us', origin)
      res.writeHead(response.status, headers)
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (e) {
      failures.push(e)
      res.writeHead(500).end()
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return origin
}

test('Browser · signup, leave and resume one Solo checkout, signed payment, billing portal and return', (t) =>
  journey(t, false))
test('Browser · recover a paid checkout on return before the signed webhook arrives', (t) => journey(t, true))

test('Browser · website preview, attribution, two private drafts, payment and activation', (t) =>
  journey(t, false, true))
test('Browser · English GTM preview, trial, payment, sign-in and delivery readback', (t) =>
  journey(t, false, true, true))
test('Browser · US homepage, Solo inquiry and no-card trial without a preview or checkout', (t) =>
  journey(t, false, true, true, true))
test('Browser · AI studio example to two edited private trial drafts without generation', (t) =>
  journey(t, false, true, true, false, true))
test('Browser · Chinese studio Team trial to confirmed monthly membership, drafts retained', t =>
  journey(t, true, true, false, false, true))
for (const entry of ['save','pricing','zh'])
  test('Browser · handwritten preview via '+entry+' to private trial', t =>
    journey(t, false, true, true, false, false, entry))
async function journey(t, delayedWebhook, website = false, english = false, direct = false, studio = false, handwritten = null) {
  const team = studio && !english
  const tier = team ? 'Team' : 'Solo'
  const cents = amounts[tier]
  assert.equal(cents,team ? 19900 : 3900)
  const config = {
    mode: 'test',
    key: 'rk_test_browser',
    secret: 'whsec_' + randomBytes(24).toString('hex'),
    prices: { Solo: 'price_BrowserSolo', Team: 'price_BrowserTeam', Agent: 'price_BrowserAgent' },
    portal: 'bpc_Browser',
  }
  const env = {
    DB: database(t),
    VAULT_KEY: randomBytes(32).toString('base64'),
    STRIPE_CONFIG: JSON.stringify(config),
  }
  const failures = []
  const origin = await localApp(t, env, failures)
  const checkout = 'https://checkout.stripe.com/c/pay/cs_test_browser'
  const portal = 'https://billing.stripe.com/p/session/test_browser'
  const confirmUrl = checkout + '/simulate'
  const customer = 'cus_test_browser'
  const subscription = 'sub_test_browser'
  const session = {
    id: 'cs_test_browser',
    object: 'checkout.session',
    url: checkout,
    customer,
    mode: 'subscription',
    status: 'open',
    payment_status: 'unpaid',
    livemode: false,
  }
  const invoice = { id: 'in_browser', status: 'paid', customer, currency: 'usd', amount_paid: cents }
  const expires = Math.floor(Date.now() / 1000) + 30 * 86400
  const requests = []
  let success,
    cancel,
    back,
    events = 0
  function returnUrl(params, field, action) {
    assert.equal(params.get(field), 'https://sharex.us/?billing=' + action)
    return origin + '/?billing=' + action
  }
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const route = request.method + ' ' + url.pathname
    const form = request.method === 'GET' ? url.searchParams : new URLSearchParams(await request.text())
    requests.push(route)
    try {
      assert.equal(url.origin, 'https://api.stripe.com')
      assert.equal(request.headers.get('authorization'), 'Bearer ' + config.key)
      if (route === 'POST /v1/customers') return Response.json({ id: customer })
      if (route === 'POST /v1/checkout/sessions') {
        assert.equal(form.get('mode'), 'subscription')
        assert.equal(form.get('line_items[0][price]'), config.prices[tier])
        assert.equal(form.get('line_items[0][quantity]'), '1')
        assert.equal(form.get('customer'), customer)
        assert.notEqual(form.get('automatic_tax[enabled]'), 'true')
        session.client_reference_id = form.get('client_reference_id')
        assert.ok(session.client_reference_id)
        assert.equal(form.get('subscription_data[metadata][sharex_checkout]'), session.client_reference_id)
        success = returnUrl(form, 'success_url', 'success')
        cancel = returnUrl(form, 'cancel_url', 'cancel')
        return Response.json(session)
      }
      if (route === 'GET /v1/checkout/sessions/' + session.id) return Response.json(session)
      if (route === 'GET /v1/subscriptions/' + subscription) {
        assert.equal(session.payment_status, 'paid')
        return Response.json({
          id: subscription,
          customer,
          livemode: false,
          status: 'active',
          metadata: { sharex_checkout: session.client_reference_id },
          cancel_at_period_end: false,
          latest_invoice: invoice,
          items: {
            data: [
              {
                quantity: 1,
                current_period_end: expires,
                price: {
                  id: config.prices[tier],
                  currency: 'usd',
                  unit_amount: cents,
                  recurring: { interval: 'month', interval_count: 1 },
                },
              },
            ],
          },
        })
      }
      if (route === 'POST /v1/billing_portal/sessions') {
        assert.equal(form.get('customer'), customer)
        assert.equal(form.get('configuration'), config.portal)
        back = returnUrl(form, 'return_url', 'return')
        return Response.json({ url: portal })
      }
      assert.fail('Unexpected SDK route: ' + route)
    } catch (e) {
      failures.push(e)
      return Response.json({ error: { message: 'Fixture rejected request' } }, { status: 400 })
    }
  })
  async function deliverPayment() {
    const payload = JSON.stringify({
      object: 'event',
      id: 'evt_' + randomUUID(),
      type: 'checkout.session.completed',
      livemode: false,
      data: { object: session },
    })
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: config.secret })
    const result = await worker.fetch(
      new Request(origin + '/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
        body: payload,
      }),
      env,
    )
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { received: true })
    events++
  }

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  t.after(() => browser.close())
  const context = await browser.newContext({
    locale: english ? 'en-US' : 'zh-CN',
    viewport: { width: 1400, height: 960 },
    serviceWorkers: 'block',
  })
  const hosted = []
  await context.route('**/*', async (r) => {
    const req = r.request()
    const url = req.url()
    if (new URL(url).origin === origin) return r.continue()
    const html = (body) =>
      r.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><title>Local Stripe fixture</title>' + body,
      })
    try {
      if (new URL(url).pathname === '/favicon.ico') return r.fulfill({ status: 204 })
      assert.ok(req.isNavigationRequest(), 'Unexpected external resource')
      hosted.push(url)
      if (url === checkout) {
        assert.ok(cancel && success)
        return html(
          '<h1>模拟结账 · '+(cents/100)+' USD / 月</h1><a href="' +
            cancel +
            '">取消并返回</a><a href="' +
            confirmUrl +
            '">模拟确认付款</a>',
        )
      }
      if (url === confirmUrl) {
        assert.equal(session.status, 'open')
        Object.assign(session, { subscription, status: 'complete', payment_status: 'paid' })
        if (!delayedWebhook) await deliverPayment()
        return html('<a href="' + success + '">付款后返回</a>')
      }
      if (url === portal) {
        assert.ok(back)
        return html('<h1>模拟账单门户</h1><a href="' + back + '">返回原工作区</a>')
      }
      assert.fail('Unexpected external navigation')
    } catch (e) {
      failures.push(e)
      return r.abort()
    }
  })

  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', (error) => failures.push(error))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const link = (name) => page.getByRole('link', { name, exact: true })
  async function returnAndSync(name, destination, expectedRequest) {
    const offset = requests.length
    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => r.url() === origin + '/api/billing/sync' && r.request().method() === 'POST',
      ),
      link(name).click(),
    ])
    await page.waitForURL(destination)
    assert.equal(response.status(), 200)
    assert.ok(
      requests.slice(offset).includes(expectedRequest),
      'Expected reconciliation via ' + expectedRequest,
    )
  }
  const state = async () => {
    const response = await page.request.get(origin + '/api/state', { maxRedirects: 0 })
    assert.equal(response.status(), 200)
    return response.json()
  }
  async function confirmOrder() {
    const dialog = page.getByRole('dialog', { name: '确认订阅方案' })
    await dialog.waitFor()
    const text = await dialog.innerText()
    assert.match(text, /本地订阅验证/)
    assert.match(text, /月付/)
    assert.ok(text.includes(String(cents/100)))
    await dialog.getByRole('button', { name: '前往 Stripe 结账' }).click()
    await page.waitForURL(checkout)
    await page.getByText('模拟结账 · '+(cents/100)+' USD / 月').waitFor()
  }
  try {
    const campaign = '6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
    if (website) {
      await env.DB.prepare("INSERT INTO workspaces VALUES('operator','site','hashed',0)").run()
      await env.DB.prepare(
        "INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,destination) VALUES(?,'operator','other','launch',0,'done',0,0,0,'https://sharex.us/?start=1')",
      )
        .bind(campaign)
        .run()
      if (english) {
        page.setDefaultTimeout(5500)
        await page.goto(origin)
        assert.equal(await page.locator('html').getAttribute('lang'), 'en')
        if (handwritten) {
          const calls=[]
          page.on('request', r=>{if(r.method()==='POST')calls.push(new URL(r.url()).pathname)})
          await page.setViewportSize({width:375,height:812})
          if(handwritten==='save'){
            await page.goto(origin+'/zh')
            await page.getByText('文案会直接发到账号吗？').click()
            await page.getByText(/微信公众号需另建文章/).waitFor()
            await page.goto(origin+'/en')
            await page.getByText('Can I publish to LinkedIn or WeChat?').click()
            await page.getByText(/authorized personal profile/).waitFor()
            await page.getByText(/permanent cover image ID/).waitFor()
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          }
          if(handwritten==='zh'){
            await page.goto(origin+'/zh')
            await page.getByText('免费试用结束后会扣费吗？').click()
            const terms = page.locator('details').filter({ hasText: '免费试用结束后会扣费吗？' })
            assert.match(await terms.innerText(), /Solo.*39.*Team.*199/)
            assert.doesNotMatch(await terms.innerText(), /499/)
            await page.locator('[data-edit=linkedin]').click()
            await page.locator('article textarea').fill('')
            await page.locator('[data-edit=linkedin]').click()
            await page.locator('#save').click()
            await page.getByText(/请先补全两篇草稿/).waitFor()
            assert.equal(await page.locator('#linkedin').textContent(),'')
            for(const [id,copy] of [['linkedin','Edited by studio'],['xiaohongshu','工作室新稿']]){
              await page.locator('[data-edit='+id+']').click()
              await page.locator('article textarea').last().fill(copy)
              await page.locator('[data-edit='+id+']').click()
            }
            await page.locator('#save').click()
            await page.locator('[name=importPreview]').waitFor()
            assert.ok(await page.locator('[name=importPreview]').isChecked())
            assert.equal(await page.locator('dialog [name=consent]').isChecked(),false)
            await page.locator('dialog [name=name]').fill('本地工作室')
            await page.locator('dialog [name=consent]').check()
            await button('开始免费试用').click()
            await page.locator('.wc-secret code').waitFor()
            await button('我已保存，进入工作区').click()
            await page.locator('.rowItem').first().waitFor()
            const result=await state()
            assert.deepEqual(result.posts.map(p=>p.content).sort(),['Edited by studio','工作室新稿'].sort())
            assert.ok(result.posts.every(p=>p.status==='draft'&&!p.connection))
            assert.equal(result.billing.status,'trial')
            assert.deepEqual(calls,['/api/signup'])
            assert.equal(requests.length,0)
            return
          }
          const enter=()=>handwritten==='save'?page.locator('#save').click():button('Try Team free').click()
          await page.locator('#linkedin').fill('Handwritten studio update')
          await page.locator('#xiaohongshu').fill('')
          await enter()
          await page.getByText(/Fill in both drafts/).waitFor()
          assert.ok(await page.locator('#dialog').isHidden())
          await page.locator('#xiaohongshu').fill('工作室手写稿')
          await enter()
          await page.locator('#name').fill('Isolated workspace')
          assert.ok(await page.locator('#consent').isChecked()===false)
          assert.match(await page.locator('#import').innerText(),/2 private drafts/)
          assert.match(await page.locator('#trialTerms').innerText(),handwritten==='save'?/Solo costs .39/:/Team costs .199/)
          assert.deepEqual(calls,[])
          await page.locator('#consent').check()
          await page.locator('#submit').click()
          await page.locator('#secret').waitFor()
          await page.locator('#recovery input').check()
          await button('Enter workspace').click()
          await page.locator('#trialValue').getByText(/2 private drafts/).waitFor()
          const result=await state()
          assert.deepEqual(result.posts.map(p=>p.content).sort(),['Handwritten studio update','工作室手写稿'].sort())
          assert.ok(result.posts.every(p=>p.status==='draft'&&!p.connection))
          assert.equal(result.billing.status,'trial')
          assert.equal(result.billing.pending,null)
          assert.deepEqual(calls,['/api/signup'])
          assert.equal(requests.length,0)
          return
        }
        if (studio) {
          const calls = []
          page.on('request', r => { if (r.method() === 'POST') calls.push(new URL(r.url()).pathname) })
          await page.setViewportSize({ width: 375, height: 812 })
          await page.goto(origin + '/zh')
          await page.locator('[data-example=studio]').click()
          await page.locator('#goal').fill('预约剪辑演示')
          await page.locator('#save').click()
          await page.locator('[name=importPreview]').waitFor()
          assert.equal(await page.locator('[name=goal]').inputValue(),'预约剪辑演示')
          await page.goto(origin + '/en')
          await page.locator('[data-example=studio]').click()
          assert.match(await page.locator('#linkedin').inputValue(), /AI studio/)
          const note = await page.locator('#xiaohongshu').inputValue()
          assert.match(note, /工作室/)
          await page.locator('#goal').fill('Request a cut')
          await page.locator('#linkedin').fill('')
          await page.locator('#save').click()
          await page.getByText(/Fill in both drafts/).waitFor()
          assert.deepEqual(calls, [])
          await page.locator('#linkedin').fill('Request a cut for your next video.')
          await page.locator('#save').click()
          await page.locator('#import').getByText(/Ready to save 2 private drafts/).waitFor()
          assert.ok(await button('Start trial & save 2 drafts').isVisible())
          await page.screenshot({path:'output/weekly-20261228/import.png'})
          await page.locator('#name').fill('Studio fixture')
          const redirects = []
          page.on('request',r=>{ if(new URL(r.url()).pathname.startsWith('/r/')) redirects.push(1) })
          await button('Review drafts before signup').click()
          assert.equal(await page.locator('#linkedin').inputValue(),'Request a cut for your next video.')
          assert.equal(await page.locator('#linkedin').evaluate(el=>el===document.activeElement),true)
          assert.deepEqual(calls,[])
          await page.locator('#save').click()
          await page.locator('#name').waitFor()
          assert.equal(await page.locator('#name').inputValue(),'Studio fixture')
          assert.deepEqual(redirects,[])
          assert.equal(await page.locator('#consent').isChecked(),false)
          assert.equal(await page.locator('#goal').inputValue(),'Request a cut')
          assert.deepEqual(calls, [])
          await page.locator('#consent').check()
          await page.locator('#submit').click()
          await page.locator('#secret').waitFor()
          await page.locator('#recovery input').check()
          await button('Enter workspace').click()
          await page.locator('#saved article').first().waitFor()
          const result = await state()
          assert.equal(result.billing.status,'trial')
          assert.deepEqual(result.posts.map(p=>p.content).sort(),[note,'Request a cut for your next video.'].sort())
          assert.ok(result.posts.every(p=>p.status==='draft'))
          assert.deepEqual(calls,['/api/signup'])
          const progress=page.locator('#trialValue')
          await progress.getByText(/without connecting an account/).waitFor()
          const sample=result.posts[0]
          for(const [status,detail,label,hint] of [
            ['unknown','授权已到期，未发送。请更新连接并重新审核，或手动发布。','Verify on platform before retrying','Result unknown'],
            ['manual','','Finish manual sharing','Ready to share manually'],
            ['failed','原渠道已断开或更换，请确认账号并重新排期','Review failed posts','disconnected or replaced'],
            ['failed','平台拒绝授权，请检查凭据、发帖权限及令牌有效期','Review failed posts','platform denied access'],
            ['failed','授权已到期，未发送。请更新连接并重新审核，或手动发布。','Review failed posts','Authorization expired before sending']
          ]){
            await env.DB.prepare('UPDATE posts SET status=?,detail=? WHERE id=?').bind(status,detail,sample.id).run()
            await page.reload()
            await progress.getByText(label+' (1)',{exact:true}).click()
            await page.waitForFunction(expected=>document.querySelector('#tools select')?.value===expected,status)
            const card=page.locator('#saved article:visible')
            assert.equal(await card.count(),1)
            assert.ok((await card.innerText()).includes(hint))
            if(status==='unknown')assert.equal(await card.getByText('Review channel settings').count(),0)
          }
          await page.locator('#saved').getByText('Review channel settings').click()
          await page.locator('#tools details').first().waitFor()
          assert.deepEqual(calls,['/api/signup'])
          await env.DB.prepare('UPDATE posts SET status=?,detail=? WHERE id=?').bind(sample.status,sample.detail,sample.id).run()
          await page.reload()
          await progress.getByText(/2 private drafts/).waitFor()
          const days=page.locator('.dayStrip button')
          assert.equal(await days.count(),7)
          await days.first().click()
          await page.getByLabel('Filter by status').selectOption('failed')
          assert.equal(await page.locator('#saved article:visible').count(),0)
          await page.getByText('Clear filters',{exact:true}).click()
          assert.equal(await page.locator('#saved article:visible').count(),2)
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          await page.locator('#tabs').getByText('Channels', {exact:true}).click()
          const fake = 'offline-only-token-123'
          const panel = id => page.locator('#tools details').filter({has:page.locator('summary').filter({hasText:id+' ·'})})
          for(const [id, invalid, valid, message] of [
            ['linkedin','urn:li:organization:fake','urn:li:person:fixture',/personal URN/],
            ['wechat','https://invalid.example','cover_fixture',/permanent cover/],
            ['wecom','https://invalid.example','https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=offline-test-123456',/group bot webhook/]
          ]){
            const d=panel(id)
            await d.locator(':scope > summary').click()
            await d.getByLabel('Account label').fill('Fixture '+id)
            if(id!=='wecom')await d.getByLabel(/access token/).fill(fake)
            const field=d.getByLabel(/URN|cover media ID|webhook/)
            await field.fill(invalid)
            const save=d.getByText('Save connection',{exact:true})
            const count=calls.length
            await save.click()
            await d.getByRole('alert').filter({hasText:message}).waitFor()
            assert.equal(calls.length,count)
            await field.fill(valid)
            if(id!=='wecom'){
              await save.click()
              await d.getByRole('alert').filter({hasText:/Confirm posting permission/}).waitFor()
              assert.equal(calls.length,count)
              await d.getByText('How to authorize or share manually').click()
              await d.getByText(/No one-click sign-in/).waitFor()
              await d.getByLabel('Do you have the required permission?').selectOption('No or unsure')
              await d.getByText(/Until then select Manual/).waitFor()
              await save.click()
              await d.getByText(/Permission missing/).waitFor()
              assert.equal(calls.length,count)
              await d.getByLabel('Do you have the required permission?').selectOption('Yes, authorized')
              const expiry=d.getByLabel(/Authorization cutoff/)
              await expiry.fill('2020-01-01T00:00')
              await save.click()
              await d.getByText(/Use a future cutoff/).waitFor()
              assert.equal(calls.length,count)
              await expiry.fill('2099-01-01T00:00')
            }
            await save.click()
            await d.locator(':scope > summary').filter({hasText:'Fixture '+id}).waitFor()
            assert.equal(calls.length,count+1)
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
          }
          const linked=await state()
          assert.equal(linked.connections.length,3)
          assert.doesNotMatch(JSON.stringify(linked), /offline-only-token|cover_fixture|offline-test-123456/)
          assert.ok(linked.posts.every(p=>p.status==='draft'&&!p.connection))
          await page.locator('#tabs').getByText('Analytics',{exact:true}).click()
          for (const title of ['Workspace membership','Content delivery','Customer orders'])
            await page.locator('#tools').getByRole('heading',{name:title,exact:true}).waitFor()
          await page.getByText(/trial · Access enabled/).waitFor()
          await page.locator('#tools').getByText(/0 orders/).waitFor()
          await page.locator('#tabs').getByText('Drafts',{exact:true}).click()
          const card=page.locator('#saved article').filter({hasText:'Request a cut'}).first()
          await card.getByText('Edit & schedule').click()
          assert.equal(await card.getByLabel('Delivery').inputValue(),'Manual')
          await card.getByLabel('Delivery').selectOption({index:1})
          let confirmation=''
          page.once('dialog',async d=>{confirmation=d.message();await d.dismiss()})
          await card.getByText('Approve schedule').click()
          assert.match(confirmation,/Public text post on a personal LinkedIn profile/)
          assert.ok((await state()).posts.every(p=>p.status==='draft'&&!p.connection))
          await page.setViewportSize({width:1400,height:920})
          await page.goto(origin+'/?lang=zh')
          await page.locator('.calendarSummary').getByText(/待处理/).or(page.locator('.calendarSummary')).first().waitFor()
          await page.getByText('效果追踪',{exact:true}).first().click()
          await page.locator('.gt-separation').getByText(/试用中/).waitFor()
          await page.locator('.gt-separation').getByText(/0 单/).waitFor()
          await page.getByText('渠道管理',{exact:true}).first().click()
          for(const [id,hint] of [['linkedin','w_member_social'],['wechat','永久素材'],['wecom','企业微信群']]){
            await page.locator('.ex-card').filter({hasText:'Fixture '+id}).getByText('管理连接').click()
            const form=page.locator('.ex-form')
            await form.getByText(hint,{exact:false}).first().waitFor()
            assert.equal(await form.locator('input[type=password]').first().inputValue(),'')
            if(id==='linkedin'){
              await form.locator('[name=author]').fill('urn:li:organization:invalid')
              await form.locator('[name=token]').fill(fake)
              await form.getByText('首次授权与手动发布').click()
              await form.locator('[name=permission]').selectOption('missing')
              await form.getByText('更新连接',{exact:true}).click()
              await form.getByText(/权限未确认/).waitFor()
              await form.locator('[name=permission]').selectOption('ready')
              await form.getByText('更新连接',{exact:true}).click()
              await form.locator('.ex-error').filter({hasText:/格式/}).waitFor()
            }
            await form.getByText('取消',{exact:true}).click()
          }
          assert.deepEqual(calls,['/api/signup',...Array(3).fill('/api/connect')])
          return
        }
        if (direct) {
          await page.setViewportSize({ width: 375, height: 812 })
          await page.locator('#save').click()
          await page.locator('#name').fill('Direct trial')
          assert.match(await page.locator('#import').innerText(),/empty workspace/)
          assert.ok(await page.locator('#reviewImport').isHidden())
          assert.ok(await button('Create free workspace').isVisible())
          await button('Ask about this plan').click()
          await page.locator('#email').fill('fixture@example.invalid')
          await page.locator('#message').fill('Does Solo include tracking links?')
          await button('Send request').click()
          assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM support_requests').first('n'), 0)
          await page.locator('#ticket input[type=checkbox]').check()
          await button('Send request').click()
          await page.getByText(/Request received/).waitFor()
          const ticket = await env.DB.prepare(
            "SELECT id FROM support_requests WHERE workspace IS NULL AND category='billing'",
          ).first()
          assert.ok((await page.locator('#ticketStatus').innerText()).includes(ticket.id))
          await page.locator('#dismiss').click()
          await page.locator('#consent').check()
          await page.locator('#submit').click()
          await page.locator('#recovery input').check()
          await button('Enter workspace').click()
          await button('Subscribe to Solo').waitFor()
          const trial = await state()
          assert.equal(trial.billing.status, 'trial')
          assert.equal(trial.profile.plan, 'Solo')
          assert.equal(trial.posts.length, 0)
          await button('Set plan preference').click()
          const choice=page.getByLabel('Preferred monthly plan')
          assert.equal(await choice.locator('option[value=Agent],option[value=Platform]').count(), 0)
          for(const [plan,price] of [['Solo',39],['Team',199]]){
            await choice.selectOption(plan)
            await page.locator('#tools').getByText(plan+' · $'+price+' USD/month',{exact:false}).waitFor()
          }
          await button('Save settings').click()
          await page.locator('#plans article').filter({hasText:'Team'}).getByText(/Your preference/).waitFor()
          await page.reload()
          await page.locator('#plans article').filter({hasText:'Team'}).getByText(/Your preference/).waitFor()
          assert.equal((await state()).profile.plan,'Team')
          assert.deepEqual((await state()).billing,trial.billing)
          const preview=page.locator('#trialValue details')
          await preview.getByText('Preview Team · $199 USD/month').click()
          await preview.getByText(/Up to 40 AI requests/).waitFor()
          await preview.getByText(/Opening this preview does not start checkout/).waitFor()
          await page.screenshot({path:'output/rc02/team-preview.png'})
          await preview.getByText('Review Team plan').click()
          assert.equal(new URL(page.url()).hash,'#plan-Team')
          assert.equal(await page.locator('#plan-Team h2').innerText(),'Team')
          assert.deepEqual((await state()).billing,trial.billing)
          assert.equal(requests.length,0)
          assert.equal(hosted.length,0)
          let selectedOffer=''
          page.once('dialog',async d=>{selectedOffer=d.message();await d.dismiss()})
          await button('Subscribe to Team').click()
          assert.match(selectedOffer,/Team · \$199 USD per month/)
          await page.getByText('Create your first draft',{exact:true}).click()
          await page.locator('#tools h2').getByText('Compose',{exact:true}).waitFor()
          assert.equal(requests.length, 0)
          assert.equal(hosted.length, 0)
          return
        }
        await page.locator('#zh').click()
        await page.locator('.siteTry').waitFor()
        await page.goto(origin)
        assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
        await page.goto(origin + '/launch-tracker')
        await page.locator('#page').fill('https://example.com/?utm_source=old&view=all')
        await button('Build links').click()
        const linkValue = new URL(await page.locator('#linkedin').innerText())
        assert.equal(linkValue.searchParams.get('utm_source'), 'linkedin')
        assert.equal(linkValue.searchParams.get('view'), 'all')
        await page.locator('#v0').fill('200')
        await page.locator('#s0').fill('8')
        await page.locator('#rates').getByText(/4.00%/).waitFor()
        await page.goto(origin + '/zh')
        await page.locator('[data-example=shop]').click()
        assert.match(await page.locator('#linkedin').innerText(), /strainer/)
        await page.goto(origin + '/en')
        for (const width of [1440, 375]) {
          await page.setViewportSize({ width, height: 900 })
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
          if (process.env.SITE_PREVIEW === '1') await page.screenshot({ path: '.local/en-' + width + '.png' })
        }
        await page.locator('[data-example=saas]').click()
        assert.match(await page.locator('#linkedin').inputValue(), /CSV/)
        await page.locator('#save').click()
        await page.locator('#name').waitFor()
        assert.match(await page.locator('#update').inputValue(), /CSV/)
        await page.goto(origin + '/en')
        await page.locator('#sample').click()
        await page.locator('#generate').click()
        await page.getByText('Your editable drafts').waitFor()
        await page.locator('#save').click()
        await page.locator('#name').fill('Local trial')
        assert.match(await page.locator('#trialTerms').innerText(), /Solo costs \$39 USD per month/)
        await button('Ask about this plan').click()
        assert.equal(await page.locator('#category').inputValue(), 'billing')
        assert.equal(await page.locator('#message').inputValue(), '')
        await page.locator('#dismiss').click()
        assert.equal(await page.locator('#name').inputValue(), 'Local trial')
        await page.locator('#destination').fill('http://example.com/')
        await page.locator('#consent').check()
        await page.locator('#submit').click()
        await page.getByText(/leave the website blank/).waitFor()
        await page.locator('#destination').fill('example.com/')
        await page.locator('#consent').check()
        await page.locator('#submit').click()
        await page.locator('#secret').waitFor()
        const key = await page.locator('#secret').innerText()
        await page.locator('#recovery input').check()
        await button('Enter workspace').click()
        await page.locator('#saved article').first().waitFor()
        const before = await state()
        assert.equal(before.billing.status, 'trial')
        assert.equal(before.profile.destination, 'https://example.com/')
        await page.locator('#trialValue').getByText(/2 private drafts/).waitFor()
        await page.getByText('Review private drafts',{exact:true}).click()
        assert.equal(await page.locator('#saved article:visible').count(),2)
        assert.equal(before.posts.length, 2)
        assert.ok(before.posts.every((p) => p.status === 'draft'))
        page.on('dialog', (d) => d.accept())
        await button('Subscribe to Solo').click()
        await link('模拟确认付款').click()
        await link('付款后返回').click()
        await page.getByText(/Solo subscription active/).waitFor()
        assert.equal(await page.locator('#trialValue').isVisible(),false)
        await button('Sign out').click()
        await button('Sign in').first().click()
        await page.locator('#key').fill(key)
        await page.locator('#submit').click()
        await page.getByText(/Solo subscription active/).waitFor()
        assert.equal((await state()).workspace.id, before.workspace.id)
        assert.equal((await state()).billing.access, true)
        assert.equal(await page.locator('#saved article').count(), 2)
        for (const name of [
          'Drafts',
          'Compose',
          'GTM Agent',
          'Growth team',
          'Analytics',
          'Channels',
          'API keys',
          'Settings',
          'Calendar',
        ]) {
          await page.locator('#tabs').getByRole('button', { name, exact: true }).click()
          await page.locator('#tools h2').getByText(name, { exact: true }).waitFor()
          if (name === 'Growth team') await page.locator('#tools details').first().waitFor()
          assert.equal(await page.locator('#notice').isVisible(), false)
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        }
        await button('Approve for manual sharing').first().click()
        await page.locator('#saved article').getByText('Scheduled for manual sharing',{exact:true}).waitFor()
        const scheduled=(await state()).posts.filter(p=>p.status==='scheduled')
        assert.equal(scheduled.length,1)
        assert.equal(scheduled[0].connection,null)
        const row = await env.DB.prepare('SELECT source_post,first_paid_live FROM members').first()
        assert.equal(row.source_post, campaign)
        assert.equal(row.first_paid_live, 0)
        assert.equal(events, 1)
        return
      }
      await page.goto(origin)
      await page.locator('.siteTry').click()
      await page.waitForURL(origin + '/launch')
      for (const width of [1400, 375]) {
        await page.setViewportSize({ width, height: 900 })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        if (process.env.SITE_PREVIEW === '1')
          await page.screenshot({ path: '.local/site-' + width + '.png', fullPage: false })
      }
      if (team) {
        await page.locator('[data-example=studio]').click()
        await page.locator('#goal').fill('预约工作室演示')
      } else {
        await page.locator('#sample').click()
        await page.locator('#generate').click()
        await page.getByText('你的两版草稿').waitFor()
        await page.locator('[data-edit="xiaohongshu"]').click()
        await page.locator('article textarea').fill('已核实的预约工具文案')
      }
      await page.locator('#save').click()
      await page.locator('[name=importPreview]').waitFor()
      assert.match(await page.locator('[name=prompt]').inputValue(), team ? /AI 工作室/ : /改期/)
      await page.setViewportSize({ width: 1400, height: 960 })
    } else if (delayedWebhook) {
      await page.goto(origin + '/?trial=1')
      await button('联系询价').click()
      const inquiry = page.getByRole('dialog', { name: 'Platform 企业询价' })
      await inquiry.locator('[name=email]').fill('demo@example.invalid')
      await inquiry.locator('[name=message]').fill('测试多品牌接入')
      await inquiry.locator('[name=agree]').check()
      await button('提交询价').click()
      await button('完成').click()
      const request = await env.DB.prepare("SELECT message FROM support_requests WHERE workspace IS NULL AND category='billing'").first()
      assert.ok(request.message.startsWith('[Platform 企业询价]'))
      assert.equal(requests.length, 0)
      await page.locator('.plans > div').filter({hasText:'团队运营'}).getByRole('button').click()
      await page.locator('.wc-chip').filter({hasText:'AI Agent'}).click()
      assert.match(await page.locator('.wc-pricing').innerText(), /Team 每月 \$199/)
    } else await page.goto(origin + '/?start=1')
    await page.locator('.wc-form').waitFor()
    for (const [name, value] of Object.entries({
      name: '本地订阅验证',
      prompt: '为设计团队准备预约工具。',
      audience: '设计团队',
      goal: '预约演示',
      destination: 'https://example.org/demo',
    }))
      if (!website || ['name', 'destination'].includes(name))
        await page.locator('dialog [name=' + name + ']').fill(value)
    const agentEntry = !website && !delayedWebhook
    assert.equal(await page.locator('dialog [name=consent]').isChecked(),false)
    assert.equal(await page.locator('dialog [name=plan]').count(), 0)
    if (agentEntry) await page.locator('.wc-start label').filter({hasText:'连接 Agent'}).click()
    await page.locator('dialog [name=consent]').check()
    await page.locator('dialog').getByRole('button', {name: '开始免费试用'}).click()
    await page.locator('.wc-secret code').waitFor()
    await button(agentEntry ? '我已保存，去连接 Agent' : '我已保存，进入工作区').click()
    if (agentEntry) {
      await page.getByText('https://sharex.us/mcp', { exact: true }).waitFor()
      await button('创建密钥').click()
      await page.locator('dialog [name=name]').fill('report-only')
      await page.locator('dialog [name=scope]').selectOption('report')
      await button('生成密钥').click()
      await button('已保存').click()
      await page.locator('.keyLine').getByText('report-only').waitFor()
    } else if (website) {
      await page.locator('.rowItem').first().waitFor()
      await page.reload()
    } else await page.locator('.wc-starter').waitFor()
    const before = await state()
    assert.equal(before.profile.plan, !website && delayedWebhook ? 'Team' : 'Solo')
    if(team){
      assert.equal(before.profile.goal,'预约工作室演示')
      assert.equal(before.posts.length,2)
      assert.ok(before.posts.every(p=>p.status==='draft' && !p.connection))
      await page.locator('.wc-starter').getByText(/私密草稿 2 篇/).waitFor()
      await page.screenshot({path:'output/rc01-readiness/zh-studio.png'})
    } else if (website) {
      const starter=page.locator('.wc-starter')
      await starter.getByText(/无需连接账号即可准备私密草稿/).waitFor()
      await starter.getByText(/私密草稿 2 篇/).waitFor()
      const setStatus=(post,status)=>env.DB.prepare('UPDATE posts SET status=? WHERE id=?').bind(status,post.id).run()
      await setStatus(before.posts[0],'unknown')
      await setStatus(before.posts[1],'failed')
      await page.reload()
      await starter.getByText(/待核实 1 篇，发送失败 1 篇/).waitFor()
      await starter.getByText(/先到原平台核实结果/).waitFor()
      await page.screenshot({path:'output/buyer-lifecycle/trial-zh.png'})
      await button('管理渠道').click()
      for(const [platform,key,value] of [['LinkedIn','author','urn:li:person:fixture'],['公众号','thumbMediaId','cover_fixture']]){
        const card=page.locator('.ex-card').filter({has:page.locator('strong').filter({hasText:platform})}).first()
        await card.getByText('连接账号').click({timeout:4500})
        const form=page.locator('.ex-form')
        await form.locator('[name=label]').fill('fixture')
        await form.locator('[name=token]').fill('offline-only-token-123')
        await form.locator('[name='+key+']').fill(value)
        const permission=form.locator('[name=permission]')
        assert.ok(await permission.isVisible())
        assert.equal(await permission.inputValue(),'check')
        await form.getByText('保存连接',{exact:true}).click()
        await form.getByRole('alert').filter({hasText:'权限未确认'}).waitFor({timeout:4500})
        await permission.selectOption('ready')
        await form.locator('[name=expiresAt]').fill('2020-01-01T00:00')
        await form.getByText('保存连接',{exact:true}).click()
        await form.getByRole('alert').filter({hasText:'请填写未来'}).waitFor({timeout:4500})
        await form.locator('button[type=button]').last().click()
        assert.equal((await state()).connections.length,0)
      }
      await button('发布日历').click()
      for(const post of before.posts)await setStatus(post,post.status)
      await page.reload()
      await starter.getByText(/私密草稿 2 篇/).waitFor()
      assert.equal(before.posts.length, 2)
      assert.equal(before.posts.find((p) => p.channel === 'xiaohongshu').content, '已核实的预约工具文案')
      assert.ok(before.posts.every((x) => x.status === 'draft' && !x.connection))
      assert.equal((await env.DB.prepare('SELECT source_post FROM members').first()).source_post, campaign)
    }
    assert.equal(before.billing.status, 'trial')
    assert.equal(before.billing.mode, 'test')
    assert.equal(requests.length, 0)
    await button(team?'升级方案':'方案与价格').click()
    await page.getByText(/Stripe 测试环境/).waitFor()
    await button('选择 ' + tier).click()
    await confirmOrder()
    await link('取消并返回').click()
    await page.waitForURL(cancel)
    await button('继续 Stripe 结账').waitFor()
    const abandoned = await state()
    assert.equal(abandoned.workspace.id, before.workspace.id)
    assert.equal(abandoned.billing.pending, tier)
    assert.equal(abandoned.billing.paidUntil, 0)
    assert.equal(events, 0)
    await button('继续 Stripe 结账').click()
    await confirmOrder()
    assert.equal(requests.filter((x) => x === 'POST /v1/checkout/sessions').length, 1)
    await link('模拟确认付款').click()
    if (delayedWebhook) {
      await returnAndSync('付款后返回', success, 'GET /v1/checkout/sessions/' + session.id)
    } else {
      await link('付款后返回').click()
      await page.waitForURL(success)
    }
    await page
      .locator('.pricePage [role=status]')
      .filter({ hasText: '当前工作区的 Stripe 订阅已生效。' })
      .waitFor()
    assert.equal(events, delayedWebhook ? 0 : 1)
    const paid = await state()
    assert.equal(paid.workspace.id, before.workspace.id)
    if (website) {
      const row = await env.DB.prepare(
        'SELECT source_post,first_paid_live,first_paid_cents,first_paid_invoice FROM members',
      ).first()
      assert.equal(row.source_post, campaign)
      assert.equal(row.first_paid_live, 0)
      assert.equal(row.first_paid_cents, cents)
      assert.equal(row.first_paid_invoice, invoice.id)
    }
    assert.equal(paid.billing.status, 'active')
    assert.equal(paid.billing.paidUntil, expires * 1000)
    assert.equal(paid.billing.plan, tier)
    assert.equal(paid.billing.access, true)
    assert.equal(paid.billing.portal, true)
    assert.equal(paid.billing.pending, null)
    if (agentEntry) assert.deepEqual(paid.keys, before.keys)
    assert.ok(await button('当前方案').isDisabled())
    if (delayedWebhook) await deliverPayment()
    assert.equal(events, 1)
    await button('管理订阅、发票与付款方式').click()
    await page.waitForURL(portal)
    await returnAndSync('返回原工作区', back, 'GET /v1/subscriptions/' + subscription)
    await button('管理订阅、发票与付款方式').waitFor()
    await button('Agent API').click()
    await button('创建密钥').waitFor()
    assert.doesNotMatch(await page.locator('.keyArea').innerText(), /升级解锁|\$499/)
    await button('方案与价格').click()
    const after = await state()
    assert.equal(after.workspace.id, before.workspace.id)
    assert.equal(after.billing.status, 'active')
    if(team){
      assert.equal(after.billing.plan,'Team')
      assert.deepEqual(after.posts,before.posts)
      assert.deepEqual(after.connections,[])
      await page.screenshot({path:'output/rc01-readiness/zh-active.png'})
    }
    assert.deepEqual(hosted, [checkout, checkout, confirmUrl, portal])
    assert.deepEqual(
      requests.filter((x) => x.startsWith('POST ')),
      ['POST /v1/customers', 'POST /v1/checkout/sessions', 'POST /v1/billing_portal/sessions'],
    )
  } finally {
    if (failures.length) throw new AggregateError(failures, 'Failed isolated billing checks')
  }
}
