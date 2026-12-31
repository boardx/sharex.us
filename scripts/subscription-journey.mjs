// node --import tsx --test scripts/subscription-journey.mjs
// All service calls go through the real Worker. Only the SDK's outbound HTTP
// transport is simulated. Nothing uses production credentials or a network.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import Stripe from 'stripe'
import worker from '../src/index.ts'
import { dispatch } from '../src/scheduler.ts'

const origin = 'https://sharex.us'
const start = Date.UTC(2027, 0, 3, 10)
const end = Date.UTC(2027, 1, 3, 10)
const renewal = Date.UTC(2027, 2, 3, 10)
const day = 86400000
const journeys = [
  { plan: 'Solo', amount: 3900, channel: 'linkedin', manual: true },
  { plan: 'Solo', amount: 3900, channel: 'linkedin', manual: false },
  { plan: 'Team', amount: 19900, channel: 'wechat', manual: true },
  { plan: 'Team', amount: 19900, channel: 'wechat', manual: false },
]

function memory(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  const dir = new URL('../migrations/', import.meta.url)
  for (const name of readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .sort()) {
    sql.exec(readFileSync(new URL(name, dir), 'utf8'))
  }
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
        const results = statements.map((s) => s.run())
        sql.exec('COMMIT')
        return results
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
}

for (const { plan, amount, channel, manual } of journeys) {
  test(
    plan + ' monthly · ' + (manual ? 'manual' : channel) + ' · trial → draft → Checkout → paid → portal → failed renewal → recovery → cancellation',
    async (t) => {
      let now = start
      t.mock.method(Date, 'now', () => now)
      const config = {
        mode: 'test',
        key: 'rk_test_journey',
        secret: 'whsec_' + randomBytes(20).toString('hex'),
        prices: { Solo: 'price_TestSolo', Team: 'price_TestTeam' },
        portal: 'bpc_TestPortal',
      }
      const env = {
        DB: memory(t),
        STRIPE_CONFIG: JSON.stringify(config),
        VAULT_KEY: randomBytes(32).toString('base64'),
      }
      const customer = 'cus_test_' + plan
      const subscription = 'sub_test_' + plan
      const session = 'cs_test_' + plan
      const checkoutUrl = 'https://checkout.stripe.com/c/pay/' + session
      const portalUrl = 'https://billing.stripe.com/p/session/test_' + plan
      const calls = []
      const deliveries=[]
      let denied=0, simulateRevoked=false
      let latest
      t.mock.method(globalThis, 'fetch', async (input, init) => {
        const req = new Request(input, init)
        const url = new URL(req.url)
        const route = req.method + ' ' + url.pathname
        if(simulateRevoked && ['https://api.linkedin.com','https://api.weixin.qq.com'].includes(url.origin)){
          denied++
          return Response.json({message:'private-provider-message'},{status:401})
        }
        if(url.origin==='https://api.linkedin.com'){
          assert.equal(route,'POST /v2/ugcPosts')
          const payload=await req.json()
          assert.equal(payload.author,'urn:li:person:fixture')
          deliveries.push('personal')
          return new Response(null,{status:201,headers:{'X-RestLi-Id':'urn:li:share:432'}})
        }
        if(url.origin==='https://api.weixin.qq.com'){
          const payload=await req.json()
          if(route==='POST /cgi-bin/draft/add'){
            assert.equal(payload.articles[0].thumb_media_id,'cover_fixture')
            deliveries.push('draft')
            return Response.json({media_id:'draft_123'})
          }
          assert.equal(route,'POST /cgi-bin/freepublish/submit')
          assert.equal(payload.media_id,'draft_123')
          deliveries.push('submitted')
          return Response.json({errcode:0,publish_id:'100000001'})
        }
        const params = req.method === 'GET' ? url.searchParams : new URLSearchParams(await req.text())
        calls.push({ route, params, idempotency: req.headers.get('idempotency-key') })
        assert.equal(url.origin, 'https://api.stripe.com')
        assert.equal(req.headers.get('authorization'), 'Bearer ' + config.key)
        if (route === 'POST /v1/customers') return Response.json({ id: customer })
        if (route === 'POST /v1/checkout/sessions') return Response.json({ id: session, url: checkoutUrl })
        if (route === 'POST /v1/billing_portal/sessions') return Response.json({ url: portalUrl })
        if (route === 'GET /v1/subscriptions/' + subscription) {
          assert.equal(params.get('expand[0]'), 'latest_invoice')
          return Response.json(latest)
        }
        return Response.json({ error: { message: 'Unexpected outbound request' } }, { status: 400 })
      })

      let cookie = '',
        workspace = 'guest'
      async function call(route, data, status = 200, agent) {
        const post = data !== undefined
        const response = await worker.fetch(
          new Request(origin + '/api/' + route, {
            method: post ? 'POST' : 'GET',
            headers: {
              ...(agent ? { Authorization: 'Bearer ' + agent } : { Cookie: cookie }),
              ...(post
                ? { Origin: origin, 'Content-Type': 'application/json', 'X-ShareX-Workspace': workspace }
                : {}),
            },
            body: JSON.stringify(data),
          }),
          env,
        )
        const result = await response.json()
        assert.equal(response.status, status, route + ' ' + (result.error ?? ''))
        if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
        return result
      }
      const billing = async () => (await call('state')).billing
      async function event(type, object, id = 'evt_' + randomUUID(), valid = true) {
        const payload = JSON.stringify({ id, type, object: 'event', livemode: false, data: { object } })
        const signature = Stripe.webhooks.generateTestHeaderString({
          payload,
          secret: valid ? config.secret : 'whsec_invalid',
          timestamp: Math.floor(now / 1000),
        })
        const response = await worker.fetch(
          new Request(origin + '/api/stripe/webhook', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature },
            body: payload,
          }),
          env,
        )
        assert.equal(response.status, valid ? 200 : 400, type)
        if (valid) assert.deepEqual(await response.json(), { received: true })
      }
      const profile = {
        name: 'Offline workspace',
        plan,
        consent: true,
        prompt: '面向独立顾问的预约日历。',
        audience: '独立顾问',
        goal: '预约演示',
        destination: 'https://example.org/demo',
      }
      const created = await call('signup', profile)
      workspace = created.workspaceId
      assert.ok(workspace)
      assert.match(cookie, /^sx_session=/)
      assert.equal(created.profile.trialEnd, start + day * 7)
      const trial = await billing()
      assert.equal(trial.status, 'trial')
      assert.equal(trial.ready, true)
      assert.equal(trial.mode, 'test')
      assert.equal(trial.plan, null)
      const trialKey = await call('keys', { name: 'Trial reporting', scope: 'report' })
      const delegatedReport = (status = 200) => call('report', undefined, status, trialKey.token)
      assert.deepEqual((await delegatedReport()).posts, [])
      const draft = await call('generate', {
        ...profile,
        channels: [channel],
        brand: '',
        tone: '专业',
        language: 'zh',
      })
      const item = {
        id: randomUUID(),
        channel,
        content: channel==='wechat'?'预约工具更新\n'+draft.variants[channel]:draft.variants[channel],
        due: now + 3600000,
        connection: null,
        destination: profile.destination,
      }
      await call('posts', { approved: false, items: [item] })
      const saved = (await call('state')).posts[0]
      assert.equal(saved.status, 'draft')
      assert.equal(saved.content, item.content)
      assert.equal(calls.length, 0, 'Trial does not create a Stripe customer')

      const order = { plan, interval: 'month' }
      await call('billing/checkout', { plan: 'Agent' }, 400)
      await call('billing/checkout', { plan: 'Platform' }, 400)
      assert.equal(calls.length, 0)
      const open = await call('billing/checkout', order)
      assert.equal(open.url, checkoutUrl)
      assert.deepEqual(await call('billing/checkout', order), open)
      assert.deepEqual(
        calls.map((c) => c.route),
        ['POST /v1/customers', 'POST /v1/checkout/sessions'],
      )
      const { params, idempotency } = calls[1]
      const ref = params.get('client_reference_id')
      assert.ok(ref)
      assert.equal(idempotency, 'sharex-checkout-' + ref)
      assert.equal(params.get('customer'), customer)
      assert.equal(params.get('mode'), 'subscription')
      assert.equal(params.get('line_items[0][price]'), config.prices[plan])
      assert.equal(params.get('line_items[0][quantity]'), '1')
      assert.equal(params.get('subscription_data[metadata][sharex_checkout]'), ref)
      assert.notEqual(params.get('automatic_tax[enabled]'), 'true')
      assert.equal(params.get('success_url'), origin + '/?billing=success')
      assert.equal(params.get('cancel_url'), origin + '/?billing=cancel')
      assert.equal((await billing()).pending, plan)
      assert.equal((await call('state?billing=success')).billing.paidUntil, 0)
      await call('billing/portal', {}, 409)

      const checkout = {
        id: session,
        mode: 'subscription',
        status: 'complete',
        payment_status: 'paid',
        customer,
        client_reference_id: ref,
        subscription,
      }
      const price = {
        id: config.prices[plan],
        currency: 'usd',
        unit_amount: amount,
        recurring: { interval: 'month', interval_count: 1 },
      }
      const invoice = {
        id: 'in_first',
        customer,
        status: 'paid',
        amount_paid: amount,
        currency: 'usd',
        parent: { subscription_details: { subscription } },
      }
      latest = {
        id: subscription,
        customer,
        livemode: false,
        status: 'active',
        metadata: { sharex_checkout: ref },
        cancel_at_period_end: false,
        items: { data: [{ quantity: 1, current_period_end: end / 1000, price }] },
        latest_invoice: invoice,
      }
      await event('checkout.session.completed', checkout, 'evt_invalid', false)
      assert.equal((await billing()).paidUntil, 0)
      await event('checkout.session.completed', checkout, 'evt_first')
      await event('checkout.session.completed', checkout, 'evt_first')
      assert.equal(calls.length, 3, 'Duplicate event must not request a second lookup')
      const paid = await billing()
      assert.equal(paid.status, 'active')
      assert.equal(paid.paidUntil, end)
      assert.equal(paid.pending, null)
      assert.equal(paid.plan, plan)
      assert.equal(paid.portal, true)
      // Paying for the studio never approves delivery or creates a merchant sale.
      const post = async () => (await call('state')).posts[0]
      const sale = { postId: item.id, type: 'sale', eventId: randomUUID(), valueCents: 12500 }
      assert.equal((await post()).status, 'draft')
      assert.equal((await post()).sales, 0)
      await call('events', sale, 404)
      if(!manual){
        const token='offline-only-token-123'
        const credentials=channel==='wechat'?{token,thumbMediaId:'cover_fixture'}:{token,author:'urn:li:person:fixture'}
        const auth={channel,credentials,label:'Fixture'}
        for(const expiresAt of [now,now-1,'invalid',null]) await call('connect',{...auth,expiresAt},400)
        await call('connect',{...auth,credentials:{...credentials,__expiresAt:'0'}},400)
        await call('connect',{...auth,expiresAt:item.due+10000})
        item.connection=(await call('state')).connections[0].id
      }
      assert.deepEqual(deliveries,[])
      await call('posts', { edit: true, updated: saved.updated, approved: true, items: [item] })
      await call('events', sale, 404)
      now = item.due + 100
      await dispatch(env.DB, env.VAULT_KEY, now)
      await dispatch(env.DB,env.VAULT_KEY,now+60000)
      assert.deepEqual(deliveries,manual?[]:channel==='wechat'?['draft','submitted']:['personal'])
      if(manual){
        assert.equal((await post()).status,'manual')
        await call('action',{id:item.id,action:'done'})
      }else{
        assert.equal((await post()).status,'sent')
        assert.equal((await post()).remote_id,channel==='wechat'?'100000001':'urn:li:share:432')
      }
      assert.equal((await post()).sales,0)
      assert.equal((await call('events', sale)).duplicate, false)
      assert.equal((await call('events', sale)).duplicate, true)
      assert.equal((await post()).sales, 1)
      assert.equal((await post()).revenue_cents, 12500)
      assert.deepEqual(await billing(), paid)
      assert.equal(calls.length, 3)

      if(!manual){
        const token='offline-only-token-123'
        const credentials=channel==='wechat'?{token,thumbMediaId:'cover_fixture'}:{token,author:'urn:li:person:fixture'}
        const renew=expiresAt=>call('connect',{channel,credentials,label:'Reauthorized',expiresAt})
        const count=deliveries.length
        for(const scenario of ['expiry','disconnect','replacement','provider']){
          const due=now+1000
          await renew(scenario==='expiry'?due:due+600000)
          const connection=(await call('state')).connections[0].id
          const id=randomUUID()
          await call('posts',{approved:true,items:[{...item,id,connection,due}]})
          if(scenario==='disconnect')await call('disconnect',{channel})
          if(scenario==='replacement')await renew(due+600000)
          simulateRevoked=scenario==='provider'
          now=due
          await dispatch(env.DB,env.VAULT_KEY,now)
          await dispatch(env.DB,env.VAULT_KEY,now+180000)
          const blocked=(await call('state')).posts.find(p=>p.id===id)
          assert.equal(blocked.status,'failed',scenario)
          assert.equal(blocked.content,item.content)
          assert.equal(blocked.sales,0)
          assert.doesNotMatch(blocked.detail,/private-provider|offline-only-token/)
          assert.equal(denied,simulateRevoked?1:0)
          assert.equal(deliveries.length,count)
          assert.deepEqual(await billing(),paid)
        }
      }
      await call('billing/checkout', order, 409)
      assert.equal((await call('billing/portal', {})).url, portalUrl)
      assert.equal(calls.at(-1).params.get('configuration'), config.portal)
      assert.equal(calls.at(-1).params.get('customer'), customer)
      assert.equal(calls.at(-1).params.get('return_url'), origin + '/?billing=return')

      now = start + 8 * day
      const login = () => call('login', { token: created.token })
      await login()
      assert.equal((await billing()).access, true, 'Paid access outlasts trial')
      await call('keys', { name: 'Reporting', scope: 'report' })
      assert.equal((await delegatedReport()).posts.find(p => p.id === item.id).sales, 1)
      now = end + 1000
      await login()
      const overdue = { ...invoice, id: 'in_renew', status: 'open', amount_paid: 0 }
      latest.items.data[0].current_period_end = renewal / 1000
      latest.latest_invoice = overdue
      latest.status = 'past_due'
      await event('invoice.payment_failed', overdue)
      const failed = await billing()
      assert.equal(failed.status, 'past_due')
      assert.equal(failed.paidUntil, end)
      assert.equal(failed.access, false)
      await delegatedReport(402)
      await call('posts', { items: [{ ...item, id: randomUUID(), due: now + 3600000 }] }, 402)
      latest.status = 'active'
      latest.latest_invoice = { ...invoice, id: 'in_renew' }
      await event('invoice.paid', latest.latest_invoice)
      assert.equal((await billing()).paidUntil, renewal)
      assert.equal((await billing()).access, true)
      await delegatedReport()
      latest.cancel_at_period_end = true
      await event('customer.subscription.updated', latest)
      const canceling = await billing()
      assert.equal(canceling.cancelAtEnd, true)
      assert.equal(canceling.access, true)
      await delegatedReport()
      now = renewal + 1000
      latest.status = 'canceled'
      latest.cancel_at_period_end = false
      await event('customer.subscription.deleted', latest)
      await login()
      const final = await call('state')
      assert.equal(final.billing.status, 'canceled')
      assert.equal(final.billing.access, false)
      await delegatedReport(402)
      await call('keys/revoke', { id: trialKey.id })
      await delegatedReport(401)
      assert.equal(final.posts.length, manual?1:5)
      const delivered = final.posts.find(p=>p.id===item.id)
      assert.equal(delivered.id, item.id)
      assert.equal(delivered.revenue_cents, 12500)
      assert.equal(delivered.status, manual?'done':'sent')
      assert.equal(calls.filter((c) => c.route.startsWith('POST ')).length, 3)
      assert.equal(calls.filter((c) => c.route === 'GET /v1/subscriptions/' + subscription).length, 5)
    },
  )
}
