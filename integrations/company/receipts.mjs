import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { root } from './archive.mjs'
import { rounds } from './rounds.mjs'
export const sha = (body) => createHash('sha256').update(body).digest('hex')
// The identifier covers this isolated extension, not the repository or release package.
export const manifest = () => {
  const path = join(root, 'integrations/company')
  return Object.fromEntries(
    readdirSync(path, { recursive: true, withFileTypes: true })
      .filter((s) => s.isFile() && /\.(?:m?js|json|css|html)$/.test(s.name))
      .map((s) => join(s.parentPath, s.name))
      .sort()
      .map((p) => [p.slice(root.length), sha(readFileSync(p))]),
  )
}
const logDirectory = join(root, 'output/company-v1')
export function checkedReceipts() {
  try {
    const data = JSON.parse(readFileSync(join(logDirectory, 'acceptance.json'), 'utf8'))
    if (
      data.scope !== 'local-only' ||
      data.project !== 'sharex' ||
      !data.unchanged ||
      data.version !== sha(JSON.stringify(manifest()))
    )
      return null
    for (const r of rounds) {
      const s = data.results[r.group]
      if (
        s.round !== r.round ||
        !s.child.length ||
        !s.child.every(
          (c) => /^[a-z-]+\.log$/.test(c.log) && sha(readFileSync(join(logDirectory, c.log))) === c.sha256,
        )
      )
        return null
    }
    return data
  } catch {
    return null
  }
}
