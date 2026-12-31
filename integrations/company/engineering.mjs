// Node-only offline rehearsal. The caller cannot supply files, code, commands or destinations.
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  realpath,
  rename,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditSite } from './growth.mjs'

const project = fileURLToPath(new URL('../../', import.meta.url))
const source = join(project, 'public')
const guide = 'llms.txt'
// Same input order as buildGrowth. Only the public-source tree is in scope,
// not Worker modules, customer databases, a live artifact or production flags.
const auditFiles = [
  'en.html',
  'launch.html',
  'launch-playbook.html',
  'launch-tracker.html',
  'agent-api.html',
  'agents.html',
  'robots.txt',
  guide,
  'sitemap.xml',
]
const names = [
  ...auditFiles,
  '_headers',
  'desk.js',
  'english.js',
  'examples.js',
  'launch.css',
  'launch.js',
  'mark.svg',
  'openapi.json',
  'policies-en.html',
  'privacy.html',
  'studio.webp',
  'terms.html',
  'tracker.js',
].sort()
const sha = (v) => createHash('sha256').update(v).digest('hex')
const digest = (files) => sha(JSON.stringify(names.map((name) => [name, sha(files[name])])))
const projectAudit = (files) =>
  Object.fromEntries(auditFiles.map((name) => [name, files[name].toString('utf8')]))
const createOnly = { flag: 'wx', mode: 0o600 }

function requireSafe(ok) {
  if (!ok) throw Error('Unsafe or inconsistent local candidate')
}
async function tempBase() {
  const dir = await realpath(tmpdir())
  requireSafe(dir !== sep && !(dir + sep).startsWith(project))
  return dir
}
// Only a newly created private child of the system temp directory is accepted.
// Validate before making any additions. Refuse symlinks and caller-controlled pointers.
async function privateRoot(root) {
  requireSafe(typeof root === 'string' && isAbsolute(root) && resolve(root) === root)
  const parent = await tempBase()
  requireSafe([parent, resolve(tmpdir())].includes(dirname(root)))
  const actual = join(parent, basename(root))
  const stat = await lstat(actual)
  requireSafe(stat.isDirectory() && !(stat.mode & 0o077) && (process.getuid?.() ?? stat.uid) === stat.uid)
  requireSafe((await readdir(actual)).length === 0)
  return actual
}
async function loadFile(path) {
  const descriptor = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const st = await descriptor.stat()
    requireSafe(st.isFile() && st.nlink === 1 && st.size > 0 && st.size <= 2_000_000)
    return await descriptor.readFile()
  } finally {
    await descriptor.close()
  }
}
class PackageDrift extends Error {}
async function readPackage(root) {
  requireSafe((await realpath(root)) === root)
  const paths = (await readdir(root)).sort()
  if (paths.length !== names.length || names.some((name, i) => paths[i] !== name)) throw new PackageDrift()
  return Object.fromEntries(
    await Promise.all(names.map(async (name) => [name, await loadFile(join(root, name))])),
  )
}
async function materialize(root, edition, files) {
  const dir = join(root, edition)
  await mkdir(dir, { mode: 0o700 })
  for (const name of names) await writeFile(join(dir, name), files[name], createOnly)
  const actual = await readPackage(dir)
  requireSafe(digest(actual) === digest(files))
  return actual
}
async function choose(root, edition, expectedHash) {
  requireSafe(edition === 'baseline' || edition === 'candidate')
  requireSafe(digest(await readPackage(join(root, edition))) === expectedHash)
  const current = join(root, 'current.json'),
    tmp = join(root, '.next')
  const marker = JSON.stringify({ edition, sha256: expectedHash })
  await writeFile(tmp, marker, createOnly)
  await rename(tmp, current)
  requireSafe((await loadFile(current)).toString() === marker)
  requireSafe(digest(await readPackage(join(root, edition))) === expectedHash)
}

function proposed(input, baseline) {
  // Compare against a fresh audit. Never append text supplied by the caller.
  const files = projectAudit(baseline)
  const report = auditSite(files)
  const expected = report.proposedGuideLines
  const audit = input?.audit
  requireSafe(
    input?.scope === 'sharex.us' &&
      input.published === false &&
      input.permittedActions?.length === 1 &&
      input.permittedActions[0] === 'local-review',
  )
  requireSafe(audit?.sourceHash === sha(JSON.stringify(files)).slice(0, 16))
  requireSafe(
    Array.isArray(audit.proposedGuideLines) &&
      audit.proposedGuideLines.length === expected.length &&
      expected.every((line, i) => audit.proposedGuideLines[i] === line),
  )
  requireSafe(
    report.issues.every((issue) => issue.id === 'machine-guide') && report.issues.length === expected.length,
  )
  return report
}

const local = Object.freeze({ scope: 'isolated-local', published: false })
// Caller owns this temporary directory and can independently inspect both complete
// bundles after the exercise. The final local selection must be the baseline.
async function rehearse(root, growth) {
  const base = await readPackage(source)
  const before = proposed(growth, base)
  const lines = before.proposedGuideLines
  root = await privateRoot(root)
  const oldGuide = base[guide]
  const nextGuide = Buffer.concat([
    oldGuide,
    Buffer.from((oldGuide.at(-1) === 10 ? '' : '\n') + lines.join('\n') + '\n'),
  ])
  const baseline = await materialize(root, 'baseline', base)
  const originalHash = digest(baseline)
  await choose(root, 'baseline', originalHash)
  if (!lines.length)
    return {
      ...local,
      state: 'unchanged',
      changes: [],
      checks: { before: before.passed, after: before.passed, total: before.checked },
      promotion: null,
      rollback: null,
    }

  const candidate = await materialize(root, 'candidate', { ...base, [guide]: nextGuide })
  const changed = names.filter((name) => !base[name].equals(candidate[name]))
  requireSafe(changed.length === 1 && changed[0] === guide)
  const after = auditSite(projectAudit(candidate))
  requireSafe(
    after.checked === before.checked &&
      after.passed === after.checked &&
      after.passed - before.passed === lines.length &&
      !after.proposedGuideLines.length,
  )
  const newHash = digest(candidate)
  requireSafe(digest(await readPackage(source)) === originalHash)
  let driftDetected = false
  // Inject only in the private rehearsal. A damaged selection must fail
  // verification before restoring the prior pointer. Do not serve these files.
  const drift = join(root, 'candidate', 'probe.tmp')
  try {
    await choose(root, 'candidate', newHash)
    await writeFile(drift, 'local integrity test', createOnly)
    try {
      await readPackage(join(root, 'candidate'))
    } catch (error) {
      if (!(error instanceof PackageDrift)) throw error
      driftDetected = true
    }
  } finally {
    await choose(root, 'baseline', originalHash)
  }
  requireSafe(driftDetected)
  await unlink(drift)
  requireSafe(
    digest(await readPackage(join(root, 'candidate'))) === newHash &&
      digest(await readPackage(source)) === originalHash,
  )
  return {
    ...local,
    state: 'rehearsed',
    changes: [{ file: guide, addedLines: lines.length }],
    checks: {
      before: before.passed,
      after: after.passed,
      total: after.checked,
      fileCount: names.length,
      changedFiles: changed.length,
      sourceUnchanged: true,
      driftDetected,
    },
    promotion: { selected: 'candidate', sha256: newHash, verified: true },
    rollback: { selected: 'baseline', sha256: originalHash, restored: true },
  }
}

// Fail closed and redact exceptions, including any paths in filesystem errors.
export async function stageCandidate(root, growth) {
  try {
    return await rehearse(root, growth)
  } catch {
    throw Error('Local engineering rehearsal blocked')
  }
}
export async function engineer(growth) {
  try {
    const root = await mkdtemp(join(await tempBase(), 'sharex-review-'))
    try {
      return await stageCandidate(root, growth)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  } catch {
    return { ...local, state: 'blocked', changes: [], checks: null, promotion: null, rollback: null }
  }
}
