import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'

const cron = '9 1,7,13,19 * * *'
const fixture = `
  CREATE TABLE members (workspace,source_post,joined,first_paid_live,first_paid_cents,
    first_paid_invoice,first_paid_at,first_paid_plan,status,plan,subscription,paid_until);
  CREATE TABLE posts (workspace,id,clicks);
  CREATE TABLE site_daily (event,hits);
  CREATE TABLE support_requests (resolved);
  CREATE TABLE mail_tickets (status);
  CREATE TABLE health (key,ts);
  INSERT INTO health VALUES ('cron',(unixepoch()-5)*1000);
  INSERT INTO site_daily VALUES ('launch',10);
  INSERT INTO members (workspace,joined) VALUES ('fake-studio',(unixepoch()-60)*1000);
`

async function apply(db, sql) {
  const list = sql.split(';').map(s => s.trim()).filter(Boolean)
  await db.batch(list.map(s => db.prepare(s)))
}

test('local workerd uses a single scheduled claim, private two-language plans, and separate stores',
  { skip: process.env.SHAREX_TEST_D1 !== '1' }, async t => {
    const result = await build({
      entryPoints: [fileURLToPath(new URL('./worker.mjs', import.meta.url))],
      bundle: true, write: false, format: 'esm', platform: 'neutral',
      target: 'es2022', external: ['node:*'],
    })
    let attempted = 0
    const mf = new Miniflare(convertV4MiniflareOptions({
      host: '127.0.0.1', port: 0, modules: true, script: result.outputFiles[0].text,
      d1Databases: ['OPS', 'STUDIO'], cf: false, telemetry: { enabled: false },
      compatibilityDate: '2026-12-25', compatibilityFlags: ['nodejs_compat'],
      bindings: { PROJECT: 'sharex', CRON: cron, SHAREX_AUD: 'a'.repeat(64), OWNER_SHA256: 'b'.repeat(64) },
      unsafeEphemeralDurableObjects: true,
      outboundService: () => {
        attempted++
        return new Response(null, { status: 403 })
      },
    }))
    t.after(() => mf.dispose())
    const studio = await mf.getD1Database('STUDIO')
    const ops = await mf.getD1Database('OPS')
    await apply(studio, fixture)
    await apply(ops, readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
    const count = async () => (await ops.prepare('SELECT count(*) AS n FROM sx_runs').first()).n
    const worker = await mf.getWorker()
    const scheduledTime = Date.now() - 1000
    await worker.scheduled({ cron: '* * * * *', scheduledTime })
    await worker.scheduled({ cron, scheduledTime: scheduledTime - 1000000 })
    for (const path of ['/', '/admin/agent']) {
      const response = await mf.dispatchFetch('https://sharex.us' + path)
      assert.equal(response.status, 403)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
    }
    assert.equal(await count(), 0)
    await ops.prepare('UPDATE sx_policy SET running=0').run()
    await worker.scheduled({ cron, scheduledTime })
    assert.equal(await count(), 0)
    await ops.prepare('UPDATE sx_policy SET running=1').run()
    await Promise.all([worker.scheduled({cron,scheduledTime}),worker.scheduled({cron,scheduledTime})])
    assert.equal(await count(),1)
    const row = await ops.prepare('SELECT status,summary,brief FROM sx_runs').first()
    assert.equal(row.status, 1)
    const summary = JSON.parse(row.summary)
    assert.equal(summary.status, 'ok')
    assert.equal(summary.focus, 'activation')
    assert.equal(summary.held, false)
    assert.equal(summary.ai.status, 'off')
    assert.equal(summary.published, false)
    assert.equal(summary.counts.trials, 1)
    assert.equal(summary.counts.drafts, 0)
    assert.equal(summary.counts.paid, 0)
    assert.equal(summary.verifiedCashCents, null)
    assert.equal(summary.delivered, null)
    assert.deepEqual(summary.quality, { checked: 12, passed: 12 })
    assert.doesNotMatch(row.summary + row.brief, /fake-studio/)
    const { plans } = JSON.parse(row.brief)
    assert.equal(plans.length, 2)
    assert.notEqual(plans[0].title, plans[1].title)
    for (const { plan } of plans) {
      assert.equal(plan.schedule.length, 30)
      assert.equal(plan.drafts.length, 1)
      assert.equal(plan.drafts[0].status, 'private_draft')
      assert.equal(plan.drafts[0].channel, 'website')
    }
    assert.equal((await ops.prepare('SELECT count(*) AS n FROM sx_quota').first()).n, 0)
    assert.equal((await studio.prepare('SELECT count(*) AS n FROM posts').first()).n, 0)
    assert.equal((await studio.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name LIKE 'sx_%'").first()).n, 0)
    assert.equal(attempted, 0)
  })

test('an empty seven-day trial cohort resumes acquisition while ambiguous counts and first payment still hold', async()=>{
 const {planForWindow}=await import('./run.mjs')
 const at=Date.now()
 const row={mode:'live',asOf:new Date(at).toISOString(),signups:3,siteSignups:2,trials:0,drafts:0,paid:0}
 const plan=planForWindow(row,[],at)
 assert.equal(plan.focus,'acquisition')
 assert.equal(plan.scope,'last-seven-days')
 assert.equal(row.signups,3)
 assert.equal(row.siteSignups,2)
 for(const delta of [{trials:null},{drafts:null},{siteSignups:4},{drafts:1},{paid:1},{paid:null}]){
  assert.equal(planForWindow({...row,...delta},[],at).focus,'reconcile')
 }
 assert.equal(planForWindow({...row,trials:1},[],at).focus,'activation')
 assert.equal(planForWindow({...row,trials:1,drafts:1},[],at).focus,'checkout')
})
