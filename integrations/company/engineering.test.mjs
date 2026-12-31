import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  appendFile,
  cp,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { engineer, stageCandidate } from './engineering.mjs'
import { auditSite, buildGrowth } from './growth.mjs'

const source = fileURLToPath(new URL('../../public/', import.meta.url))
async function temp(t) {
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'sharex-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}
async function entries(dir) {
  const files = await readdir(dir)
  return Object.fromEntries(await Promise.all(files.map(async (f) => [f, await readFile(join(dir, f))])))
}
async function sandbox(t) {
  const path = await temp(t)
  const dir = join(path, 'integrations', 'company')
  await mkdir(dir, { recursive: true })
  for (const file of ['growth.mjs', 'engineering.mjs'])
    await copyFile(new URL(file, import.meta.url), join(dir, file))
  const pub = join(path, 'public')
  await cp(source, pub, { recursive: true })
  return {
    pub,
    ...(await import(pathToFileURL(join(dir, 'growth.mjs')).href)),
    ...(await import(pathToFileURL(join(dir, 'engineering.mjs')).href)),
  }
}

test('Fresh private tree contains only two local editions and a restored selector; guide is the sole diff', async (t) => {
  const s = await sandbox(t)
  const root = await temp(t)
  // Reproduce at least one missing link even if the real source catches up.
  const guide = join(s.pub, 'llms.txt')
  await writeFile(guide, '# Fixture guide')
  const growth = await s.buildGrowth()
  const report = await s.stageCandidate(root, growth)
  assert.equal(report.state, 'rehearsed')
  assert.equal(report.published, false)
  assert.deepEqual((await readdir(root)).sort(), ['baseline', 'candidate', 'current.json'])
  const selector = JSON.parse(await readFile(join(root, 'current.json'), 'utf8'))
  assert.deepEqual(selector, { edition: 'baseline', sha256: report.rollback.sha256 })
  assert.equal(report.promotion.verified, true)
  assert.notEqual(report.promotion.sha256, selector.sha256)
  assert.equal(report.rollback.restored, true)
  assert.equal(report.checks.driftDetected, true)
  const candidate = await entries(join(root, 'candidate')),
    base = await entries(join(root, 'baseline'))
  assert.deepEqual(base, await entries(s.pub))
  assert.deepEqual(Object.keys(base).sort(), Object.keys(candidate).sort())
  assert.deepEqual(
    Object.keys(base).filter((k) => !candidate[k].equals(base[k])),
    ['llms.txt'],
  )
  const lines = growth.audit.proposedGuideLines
  assert.equal(candidate['llms.txt'].toString(), '# Fixture guide\n' + lines.join('\n') + '\n')
  const actual = auditSite(Object.fromEntries(Object.entries(candidate).map(([f, b]) => [f, b.toString()])))
  assert.deepEqual(actual.issues, [])
  assert.equal(report.checks.before, growth.audit.passed)
  assert.equal(report.checks.after, actual.passed)
  assert.equal(actual.passed - actual.issues.length - report.checks.before, lines.length)
  await assert.rejects(s.stageCandidate(root, growth))
  assert.deepEqual(base, await entries(join(root, 'baseline')))
})
test('Engineering self-check is deterministic and compact, including in parallel, with untouched sources', async () => {
  const snapshot = await entries(source)
  const growth = await buildGrowth()
  const [one, two] = await Promise.all([engineer(growth), engineer(growth)])
  assert.deepEqual(one, two)
  assert.ok(['rehearsed', 'unchanged'].includes(one.state))
  assert.ok(JSON.stringify(one).length < 8000)
  assert.equal(one.checks.after, growth.audit.checked)
  assert.deepEqual(await entries(source), snapshot)
})
test('An already-complete guide stays unchanged and never selects a candidate', async (t) => {
  const s = await sandbox(t)
  const initial = await s.buildGrowth()
  await appendFile(join(s.pub, 'llms.txt'), '\n' + initial.audit.proposedGuideLines.join('\n') + '\n')
  const result = await s.engineer(await s.buildGrowth())
  assert.equal(result.state, 'unchanged')
  assert.deepEqual(result.changes, [])
  assert.equal(result.promotion, null)
})
test('Reject stale hashes, inappropriate scope and untrusted lines without reflecting caller content', async (t) => {
  const root = await temp(t)
  const growth = await buildGrowth()
  const audit = growth.audit
  const payload = 'private-marker@invalid.example'
  for (const bad of [
    { ...growth, scope: 'other' },
    { ...growth, published: true },
    { ...growth, permittedActions: ['local-review', 'deploy'] },
    { ...growth, audit: { ...audit, sourceHash: 'stale' } },
    ...[
      '- [x](https://sharex.us/../private)',
      '- [x](https://example.org)',
      '- [x](https://sharex.us/en)\n' + payload,
    ].map((line) => ({
      ...growth,
      audit: { ...audit, proposedGuideLines: [line, ...audit.proposedGuideLines.slice(1)] },
    })),
  ]) {
    const result = await engineer(bad)
    assert.equal(result.state, 'blocked')
    assert.equal(result.promotion, null)
    assert.ok(!JSON.stringify(result).includes(payload))
    await assert.rejects(stageCandidate(root, bad))
    assert.deepEqual(await readdir(root), [])
  }
})
test('Caller path, alias, pre-existing marker or writable ancestor outside the temp scope cannot select files', async (t) => {
  const a = await temp(t),
    b = await temp(t)
  const growth = await buildGrowth()
  const alias = join(a, 'alias')
  await symlink(b, alias)
  for (const path of ['.', source, '../public', a + '/../' + b.split('/').at(-1), alias]) {
    await assert.rejects(stageCandidate(path, growth))
  }
  await symlink(b, join(a, 'current.json'))
  await assert.rejects(stageCandidate(a, growth))
  assert.deepEqual(await readdir(b), [])
})
test('Source drift, unexpected files and symlinks fail closed even when the proposal is genuine', async (t) => {
  const s = await sandbox(t)
  const growth = await s.buildGrowth()
  const extra = join(s.pub, 'notes.tmp')
  await writeFile(extra, 'temporary')
  assert.equal((await s.engineer(growth)).state, 'blocked')
  await unlink(extra)
  const guide = join(s.pub, 'llms.txt')
  await appendFile(guide, '\nchanged')
  assert.equal((await s.engineer(growth)).state, 'blocked')
  await unlink(guide)
  await symlink(join(source, 'llms.txt'), guide)
  assert.equal((await s.engineer(growth)).state, 'blocked')
})
