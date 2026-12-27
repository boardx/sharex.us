import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Miniflare } from 'miniflare'
import { readFileSync, readdirSync } from 'node:fs'
import { campaignId } from './queries.mjs'
import { query } from './nerve-query.mjs'
test('internal RPC via named binding with local D1, default HTTP stays private', async (t) => {
  const bundle = await build({
    entryPoints: ['integrations/admin/runtime/entry.mjs'],
    bundle: true,
    write: false,
    format: 'esm',
    external: ['cloudflare:workers'],
  })
  const workerConfig = (name, contents, env) => ({
    config: {
      name,
      compatibilityDate: '2026-12-25',
      env,
      manifest: { mainModule: 'index.mjs', modules: { 'index.mjs': { type: 'esm', contents } } },
    },
  })
  const mf = new Miniflare({
    workers: [
      workerConfig(
        'central',
        `export default {async fetch(req,env){try{return Response.json(await env.NERVE_SHAREX.read(...await req.json()))}catch{return new Response(null,{status:400})}}}`,
        { NERVE_SHAREX: { type: 'worker', worker: 'sharex-admin', exportName: 'NerveSummary' } },
      ),
      workerConfig('sharex-admin', bundle.outputFiles[0].text, { DB: { type: 'd1', id: 'isolated' } }),
    ],
  })
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB', 'sharex-admin')
  const rpc = (args = []) =>
    mf.dispatchFetch('https://example.invalid/', { method: 'POST', body: JSON.stringify(args) })
  for (const f of readdirSync('migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    for (const stmt of readFileSync('migrations/' + f, 'utf8')
      .replace(/^--.*$/gm, '')
      .split(/;(?=\s*(?:CREATE|ALTER|INSERT|UPDATE|DROP|PRAGMA|$))/i)
      .map((x) => x.trim())
      .filter(Boolean))
      await db.prepare(stmt).run()
  }
  assert.equal((await rpc(['other'])).status, 400)
  assert.deepEqual((await (await rpc()).json()).groups, [])
  await db.prepare("INSERT INTO workspaces VALUES('operator','site','private',0)").run()
  await db
    .prepare(
      "INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,destination) VALUES(?,'operator','other','private',0,'done',0,0,0,'private')",
    )
    .bind(campaignId)
    .run()
  await db.prepare("INSERT INTO site_daily VALUES(1,'launch',31)").run()
  const meta = (await db.prepare(query).all()).meta
  assert.equal(meta.rows_written, 0)
  const a = await (await rpc()).json()
  assert.equal(a.project_id, 'sharex')
  assert.equal(a.groups[0].metrics.requests, 31)
  assert.equal(a.groups[0].metrics.registered, 0)
  assert.doesNotMatch(JSON.stringify(a), /private|operator|Cents/)
  assert.deepEqual((await (await rpc()).json()).groups[0].metrics, a.groups[0].metrics)
  const worker = await mf.getWorker('sharex-admin')
  assert.equal((await worker.fetch('https://sharex.us/admin/api/nerve')).status, 403)
  await db
    .prepare(
      "WITH RECURSIVE x(n) AS (VALUES(2) UNION ALL SELECT n+1 FROM x WHERE n<101) INSERT INTO site_daily SELECT n,'launch',1 FROM x",
    )
    .run()
  assert.deepEqual((await (await rpc()).json()).groups, [])
})
