// Test-only databases. No configuration discovery, production identifiers or remote storage.
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'

const directory = new URL('../../migrations/', import.meta.url)
const migrations = readdirSync(directory)
  .filter((n) => /^\d+_\w+\.sql$/.test(n))
  .sort()
  .map((n) => readFileSync(new URL(n, directory), 'utf8'))

// Standard node --test works without opening sockets. This implements the D1 subset
// used by ShareX, including the atomic batch required for a two-draft handoff.
function sqlite(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const sql of migrations) db.exec(sql)
  return {
    prepare(query) {
      const stmt = db.prepare(query)
      const bind = (...args) => ({
        first(column) {
          const row = stmt.get(...args)
          return (column ? row?.[column] : row) ?? null
        },
        all: () => ({ results: stmt.all(...args) }),
        run: () => ({ meta: { changes: stmt.run(...args).changes } }),
      })
      return { ...bind(), bind }
    },
    batch(batch) {
      db.exec('BEGIN')
      try {
        const rows = batch.map((s) => s.run())
        db.exec('COMMIT')
        return rows
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

// Opt-in workerd run binds a disposable local D1 through the loopback-only
// Miniflare process. All ShareX Worker calls remain in-process in both modes.
async function openDB(t, useD1) {
  if (!useD1) return sqlite(t)
  const { Miniflare, convertV4MiniflareOptions } = await import('miniflare')
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      host: '127.0.0.1',
      port: 0,
      modules: true,
      script: 'export default { fetch() { return new Response(null, {status:404}) } }',
      d1Databases: ['DB'],
      cf: false,
      telemetry: { enabled: false },
      unsafeEphemeralDurableObjects: true,
      outboundService: () => new Response(null, { status: 403 }),
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  // Preserve trigger bodies. Existing files only contain CREATE and ALTER.
  const statements = migrations.flatMap((sql) =>
    sql
      .replace(/^--.*$/gm, '')
      .trim()
      .split(/\n(?=CREATE |ALTER )/),
  )
  if (!statements.every((s) => /^(CREATE|ALTER) /.test(s))) throw Error('Review local migration shape')
  await db.batch(statements.map((s) => db.prepare(s)))
  return db
}

// Only the factory's fresh local databases are eligible for the test-only adapter.
// Bind an event to its reconciled billing period at insertion time. A historical
// event cannot subsequently authorize another month by changing the period argument.
const databases = new WeakSet()
export const isFixtureDB = (db) => databases.has(db)
export async function fixtureDB(t, useD1) {
  const db = await openDB(t, useD1)
  await db.batch([
    db.prepare(`CREATE TABLE fixture_paid_periods (
      event_id TEXT PRIMARY KEY REFERENCES billing_events(event_id),
      workspace TEXT NOT NULL, period_end INTEGER NOT NULL, plan TEXT NOT NULL)`),
    db.prepare(`CREATE TRIGGER fixture_capture_period AFTER INSERT ON billing_events
      WHEN NEW.kind IN ('checkout.session.completed','invoice.paid')
      BEGIN
        INSERT INTO fixture_paid_periods(event_id,workspace,period_end,plan)
        SELECT NEW.event_id,m.workspace,m.paid_until,m.plan FROM members m
        WHERE m.workspace=NEW.workspace AND m.status='active' AND m.paid_until>NEW.created
          AND m.first_paid_live=0 AND m.first_paid_cents>0 AND m.first_paid_invoice IS NOT NULL;
      END;`),
    db.prepare(`CREATE TABLE fixture_private_deliveries (
      workspace TEXT NOT NULL, period_end INTEGER NOT NULL, channel TEXT NOT NULL,
      post_id TEXT UNIQUE NOT NULL, checksum TEXT NOT NULL, checked INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(workspace,period_end,channel))`),
  ])
  databases.add(db)
  t.after(() => databases.delete(db))
  return db
}
