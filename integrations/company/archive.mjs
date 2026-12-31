import { readdirSync, readFileSync, lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { historical } from './evidence.mjs'
export const root = fileURLToPath(new URL('../../', import.meta.url))
export function readArchive(now = Date.now(), path = join(root, 'output'), allowed = null) {
  const result = []
  for (const day of readdirSync(path, { withFileTypes: true })
    .filter((e) => (!allowed || allowed.has(e.name)) && e.isDirectory() && /^daily-\d{8}$/.test(e.name))
    .map((e) => e.name)
    .sort()
    .slice(-45)) {
    for (const file of readdirSync(join(path, day))
      .filter((n) => (!allowed || allowed.get(day).has(n)) && /^(summary|\d{6}Z)\.json$/.test(n))
      .sort()) {
      const p = join(path, day, file),
        stat = lstatSync(p)
      if (!stat.isFile() || stat.size > 32000) continue
      const row = historical(JSON.parse(readFileSync(p, 'utf8')))
      if (row.asOf.slice(0, 10).replaceAll('-', '') !== day.slice(6) || Date.parse(row.asOf) > now)
        throw Error('archive date')
      if (file !== 'summary.json' && file.slice(0, 6) !== row.asOf.slice(11, 19).replaceAll(':', ''))
        throw Error('archive name')
      result.push(row)
    }
  }
  if (!result.length) throw Error('no approved aggregate available')
  const seen = new Map()
  for (const r of result) {
    if (seen.has(r.asOf) && JSON.stringify(seen.get(r.asOf)) !== JSON.stringify(r))
      throw Error('conflicting evidence')
    seen.set(r.asOf, r)
  }
  return [...seen.values()].sort((a, b) => a.asOf.localeCompare(b.asOf)).slice(-60)
}

// Pin rehearsal inputs so that real future changes cannot become synthetic browser traffic.
export function replaySource() {
  return readArchive(
    Date.parse('2026-12-29T16:00:00Z'),
    undefined,
    new Map([['daily-20261229', new Set(['summary.json', '043042Z.json', '070250Z.json'])]]),
  )
}
