import { DatabaseSync } from 'node:sqlite'
export function localDB(path = ':memory:') {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL')
  return {
    close: () => db.close(),
    prepare(sql) {
      const stmt = db.prepare(sql)
      const bound = (values) => ({
        run() {
          return { meta: { changes: stmt.run(...values).changes } }
        },
        first() {
          return stmt.get(...values) ?? null
        },
      })
      return { ...bound([]), bind: (...v) => bound(v) }
    },
  }
}
