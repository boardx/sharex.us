import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summary, projection, render } from './operations.mjs'
import { sql, campaignSQL } from './queries.mjs'
import { campaignSQL as source } from '../../../scripts/acquisition.mjs'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
test('fixed aggregate reads and new registration, exclusion, entitlement and lost access', async (t) => {
  assert.equal(source, campaignSQL)
  const dir = new URL('../../../migrations/', import.meta.url)
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort())
    db.exec(readFileSync(new URL(f, dir), 'utf8'))
  const d = {
    prepare(q) {
      assert.ok(sql.includes(q))
      assert.doesNotMatch(q, /\b(update|insert|delete|drop|alter|attach|pragma)\b/i)
      return db.prepare(q)
    },
    batch(stmts) {
      return stmts.map((s) => ({ success: true, results: s.all() }))
    },
  }
  db.exec(`INSERT INTO workspaces VALUES('operator','site','hash',0),('test','customer','test',0),('qa','qa','qa',0);
 INSERT INTO posts(id,workspace,channel,content,due,status,next_try,updated,created,destination) VALUES('6f98c362-2bfc-4da8-848e-b1e5ca1aa103','operator','other','test',0,'done',0,0,0,'https://sharex.us/?start=1');
 INSERT INTO members(workspace,profile,trial_end,joined,source_post) VALUES('qa','{}',9999999999999,1,'internal:checkout-qa')`)
  assert.equal((await summary(d)).counts.all_signups, 0)
  db.exec("INSERT INTO members(workspace,profile,trial_end,joined) VALUES('test','{}',9999999999999,1)")
  let x = await summary(d)
  assert.equal(projection(x).metrics.trials, 1)
  db.exec(
    "UPDATE members SET subscription='fixture',status='active',plan='Solo',paid_until=9999999999999,first_paid_live=1,first_paid_at=2,first_paid_plan='Solo',first_paid_cents=3900,first_paid_invoice='fixture' WHERE workspace='test'",
  )
  x = await summary(d)
  assert.equal(x.counts.all_paid_and_active, 1)
  assert.equal(projection(x).metrics.members, 1)
  const html = render(x, 'a'.repeat(32), true)
  assert.equal(html.match(/data-round=/g).length, 20)
  assert.match(html, /D1 · read on page load/)
  assert.doesNotMatch(html, /internal:checkout-qa|first_paid_invoice/)
  db.exec("UPDATE members SET status='canceled' WHERE workspace='test'")
  const final = await summary(d)
  assert.equal(final.counts.all_paid, 1)
  assert.equal(final.counts.all_paid_and_active, 0)
})
