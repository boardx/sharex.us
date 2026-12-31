// Local evidence only. Fixed commands, no shell, cloud CLI, credentials or provider transport.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, mkdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { sha, manifest } from './receipts.mjs'
import { root } from './archive.mjs'
import { rounds } from './rounds.mjs'
const modulePath = 'integrations/company/'
const dir = join(root, 'output/company-v1')
mkdirSync(dir, { recursive: true })
const inputs = manifest()
const version = sha(JSON.stringify(inputs))
const files = (...s) => s.map((n) => modulePath + n + '.test.mjs')
const product = modulePath + 'product/browser.mjs',
  dashboard = modulePath + 'browser.mjs'
const groups = {
  evidence: files('evidence'),
  kernel: files('kernel'),
  strategy: files('strategy', 'adviser'),
  product: files('product/plan'),
  growth: files('growth'),
  commerce: [
    ...files('commerce', 'fulfilment'),
    'scripts/subscription-journey.mjs',
    'test/mail-policy.test.ts',
  ],
  governance: [
    ...files('governance'),
    'integrations/admin/pilot.test.mjs',
    'integrations/resources/ledger.test.mjs',
    'integrations/resources/self-service.test.mjs',
  ],
  ui: files('service'),
  edge: files('engineering', 'edge'),
  acceptance: files('acceptance'),
}
const env = Object.fromEntries(
  ['HOME', 'TMPDIR', 'TMP', 'TEMP', 'PATH', 'LANG', 'USER', 'LOGNAME', 'SHELL', 'SYSTEMROOT']
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
)
Object.assign(env, {
  SHAREX_TEST_D1: '1',
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
  WRANGLER_SEND_METRICS: 'false',
  NO_COLOR: '1',
})
const now = () => new Date().toISOString()
const results = {},
  start = now()
let passedTests = 0,
  totalTests = 0,
  successful = 0
function run(name, args, tap = false) {
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    cwd: root,
    env,
    timeout: 90000,
    maxBuffer: 2_000_000,
  })
  const log = [result.stdout, result.stderr, result.error?.code]
    .filter(Boolean)
    .join('\n')
    .replaceAll(root, './')
    .replaceAll(env.HOME || '__NOHOME__', '~')
  writeFileSync(join(dir, name + '.log'), log, { mode: 0o600 })
  const counters = {}
  if (tap) {
    for (const field of ['tests', 'pass', 'fail', 'skipped', 'cancelled', 'todo'])
      counters[field] = Number(log.match(new RegExp('^# ' + field + ' (\\d+)', 'm'))?.[1] ?? -1)
    totalTests += Math.max(counters.tests, 0)
    passedTests += Math.max(counters.pass, 0)
  }
  const passed =
    result.status === 0 &&
    (!tap ||
      (counters.tests > 0 &&
        counters.tests === counters.pass &&
        ['fail', 'skipped', 'cancelled', 'todo'].every((k) => counters[k] === 0)))
  if (!passed) console.error(name + ' failed. Check output/company-v1/' + name + '.log')
  return { log: name + '.log', command: ['node', ...args], sha256: sha(log), passed, ...counters }
}
for (const { group, round, backlog, title, criteria } of rounds) {
  const child = [run(group, ['--import', 'tsx', '--test', '--test-reporter=tap', ...groups[group]], true)]
  if (group === 'product') child.push(run('product-browser', ['--import', 'tsx', product]))
  if (group === 'ui') child.push(run('console-browser', ['--import', 'tsx', dashboard]))
  if (group === 'acceptance') {
    child.push(run('types', ['node_modules/typescript/bin/tsc', '--noEmit']))
    child.push(run('types-web', ['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.web.json']))
    const previous = readdirSync(join(root, 'test'))
      .filter((n) => n.endsWith('.test.ts') && n !== 'mail-policy.test.ts')
      .sort()
      .map((n) => 'test/' + n)
    child.push(
      run('existing-regression', ['--import', 'tsx', '--test', '--test-reporter=tap', ...previous], true),
    )
  }
  const passed = child.every((c) => c.passed)
  results[group] = { round, backlog, title, criteria, at: now(), passed, child }
  if (passed) successful++
  console.log(
    'R' + String(round).padStart(2, '0'),
    title,
    passed ? 'PASS' : 'FAIL',
    child.map((c) => (c.tests ? c.pass + '/' + c.tests : c.log)).join(' '),
  )
}
const unchanged = version === sha(JSON.stringify(manifest()))
const complete = successful === 10 && unchanged
const evidence = {
  at: now(),
  started: start,
  scope: 'local-only',
  project: 'sharex',
  node: process.version,
  version,
  unchanged,
  successful,
  roundCount: rounds.length,
  passedTests,
  totalTests,
  complete,
  productionRelease: false,
  realOrdersVerified: null,
  verifiedAutonomousDays: 0,
  results,
  inputs,
}
const temp = join(dir, 'receipt-' + process.pid + '.tmp')
writeFileSync(temp, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600 })
renameSync(temp, join(dir, 'acceptance.json'))
console.log({ version: version.slice(0, 12), successful, passedTests, totalTests, unchanged, complete })
process.exitCode = complete ? 0 : 1
