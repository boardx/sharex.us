// Local preview only. Do not change the RC02, recovery, cached assets or live Studio.
import { mkdirSync, cpSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { publicFiles } from '../company-cloud/assets.mjs'
import { entryPatch, replaceOne } from './entry.mjs'
import { signupPatch } from './signup.mjs'
import { workspacePatch } from './workspace.mjs'
const base = '.local/ops/gtm-1912/r10/'
const out = '.local/ops/english-start/'
const planner = '.local/english-start/current/'
const evidence = 'output/english-start/local/'
for (const dir of [planner, evidence, out]) mkdirSync(dir, { recursive: true })
const hash = (s, mode = 'hex') => createHash('sha256').update(s).digest(mode)
const records = { planner: {}, workspace: {} }
for (const [k, data] of Object.entries(publicFiles())) {
  writeFileSync(planner + k, data)
  records.planner[k] = hash(data)
}
const old = 'desk-1ef8147a84a6facb4b28.js'
const original = readFileSync(base + 'assets/' + old, 'utf8')
const before = readFileSync(base + 'en.html', 'utf8')
if (!before.includes('sha256-' + hash(original, 'base64')) || !old.includes(hash(original).slice(0, 20)))
  throw Error('Base digest')
records.workspace.base = { html: hash(before), js: hash(original) }
for (let stage = 6; stage <= 10; stage++) {
  let { source, html } = entryPatch(original, before)
  ;({ source, html } = signupPatch(source, html, stage))
  if (stage >= 9) ({ source, html } = workspacePatch(source, html, stage))
  const dest = out + 'r' + stage + '/'
  cpSync(base, dest, { recursive: true })
  const file = 'desk-' + hash(source).slice(0, 20) + '.js'
  html = replaceOne(replaceOne(html, old, file), hash(original, 'base64'), hash(source, 'base64'))
  writeFileSync(dest + 'assets/' + file, source)
  writeFileSync(dest + 'en.html', html)
  records.workspace[stage] = { html: hash(html), js: hash(source), file }
}
writeFileSync(evidence + 'build.json', JSON.stringify(records, null, 2))
