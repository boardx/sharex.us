import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { scheduledStep } from './edge.mjs'
import { growthFiles } from './growth.mjs'
import { journal } from './kernel.mjs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'

test('cloud execution defaults off', async () => {
  assert.equal(await scheduledStep({}), 'disabled')
  assert.equal(await scheduledStep({ COMPANY_LANE: 'live', COMPANY_SANDBOX: {} }), 'disabled')
})
test(
  'workerd scheduled handler, local D1 isolation, no public endpoint or duplicate run',
  { skip: process.env.SHAREX_TEST_D1 !== '1' },
  async (t) => {
    const result = await build({
      entryPoints: [fileURLToPath(new URL('./edge.mjs', import.meta.url))],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'neutral',
      target: 'es2022',
      external: ['node:*'],
    })
    const files = Object.fromEntries(
      growthFiles.map((f) => [f, readFileSync(new URL('../../public/' + f, import.meta.url), 'utf8')]),
    )
    let attempted = 0
    const mf = new Miniflare(
      convertV4MiniflareOptions({
        host: '127.0.0.1',
        port: 0,
        modules: true,
        script: result.outputFiles[0].text,
        d1Databases: ['COMPANY_SANDBOX'],
        cf: false,
        telemetry: { enabled: false },
        compatibilityDate: '2026-12-25',
        compatibilityFlags: ['nodejs_compat'],
        bindings: { COMPANY_LANE: 'offline-fixture', SITE_FIXTURE: files },
        unsafeEphemeralDurableObjects: true,
        outboundService: () => {
          attempted++
          return new Response(null, { status: 403 })
        },
      }),
    )
    t.after(() => mf.dispose())
    const db = await mf.getD1Database('COMPANY_SANDBOX')
    await db.prepare('CREATE TABLE sharex_fixture_input(id INTEGER PRIMARY KEY,payload TEXT NOT NULL)').run()
    const snapshot = {
      asOf: '2026-12-23T12:00:00.000Z',
      mode: 'simulation',
      signups: 1,
      paid: 0,
      trials: 1,
      drafts: 0,
    }
    await db.prepare('INSERT INTO sharex_fixture_input VALUES(1,?)').bind(JSON.stringify(snapshot)).run()
    assert.equal((await mf.dispatchFetch('https://local.invalid/')).status, 404)
    const worker = await mf.getWorker()
    await worker.scheduled()
    await worker.scheduled()
    const s = await (await journal(db, 'simulation')).read()
    assert.equal(s.total, 1)
    assert.ok(s.last.tasks.every((t) => t.status === 'completed'))
    assert.equal(s.last.output.strategy.focus, 'activation')
    assert.equal(s.last.output.governance.release.allowed, false)
    assert.equal(s.last.output.product.plans[0].schedule.length, 30)
    assert.equal(s.last.output.review.production, false)
    assert.equal(s.last.output.review.preview, false)
    assert.equal(s.last.output.strategy.advice.source, 'rules')
    assert.equal(s.last.output.strategy.advice.reason, 'binding-absent')
    assert.equal(attempted, 0)
  },
)
