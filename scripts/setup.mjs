import { randomBytes, createHash, randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const [mode, slug = 'owner', label = 'ShareX Studio'] = process.argv.slice(2)
if (
  !['local', 'remote', 'key'].includes(mode) ||
  !/^[a-z0-9-]{1,40}$/.test(slug) ||
  !label.trim() ||
  label.length > 50 ||
  /[\u0000-\u001f]/.test(label)
) {
  throw Error('node scripts/setup.mjs local|remote|key [slug] [workspace-name]')
}
mkdirSync('.local', { recursive: true, mode: 0o700 })
function create(path, text) {
  writeFileSync(path, text, { flag: 'wx', mode: 0o600 })
}
if (mode === 'key') {
  create('.local/vault.json', JSON.stringify({ VAULT_KEY: randomBytes(32).toString('base64') }))
  console.log(
    'New vault key saved in .local/vault.json. Back up securely. Never regenerate for a running service.',
  )
} else {
  const path = '.local/' + mode + '-' + slug + '.txt'
  if (!existsSync(path)) create(path, 'sx_' + randomBytes(32).toString('base64url') + '\n')
  const token = readFileSync(path, 'utf8').trim()
  if (!/^sx_[a-zA-Z0-9_-]{43}$/.test(token)) throw Error('Invalid token file')
  const hash = createHash('sha256').update(token).digest('hex')
  if (mode === 'local') {
    if (!existsSync('.dev.vars'))
      create('.dev.vars', 'VAULT_KEY=' + randomBytes(32).toString('base64') + '\n')
    const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
    delete config.ai
    // Local HTTP must keep its loopback host instead of the production HTTPS redirect.
    delete config.routes
    writeFileSync('wrangler.local.json', JSON.stringify(config, null, 2))
  }
  const sql =
    "INSERT OR IGNORE INTO workspaces(id,name,token_hash,created) VALUES('" +
    randomUUID() +
    "','" +
    label.replaceAll("'", "''") +
    "','" +
    hash +
    "'," +
    Date.now() +
    ')'
  execFileSync('node_modules/.bin/wrangler', ['d1', 'execute', 'DB', '--' + mode, '--command', sql], {
    stdio: 'inherit',
  })
  console.log('Access key file (private): ' + path)
}
