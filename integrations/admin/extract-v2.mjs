// Generate a non-deployable visual specimen for the central owner, from the approved commit only.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { modules } from './foundation/sdk.mjs'
const root = new URL('../../output/ops-pilot/layout/', import.meta.url)
mkdirSync(root, { recursive: true })
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const ref = git('rev-parse', '31e46e6^{commit}').trim()
const read = (name) => git('show', ref + ':integrations/admin/runtime/' + name + '.mjs')
const source = read('dashboard')
function part(text, start, end) {
  const i = text.indexOf(start),
    j = text.indexOf(end, i + start.length)
  assert.ok(i >= 0 && j > i)
  return text.slice(i, j)
}
const css = read('style')
const client =
  part(read('client'), 'export const client', 'const inputs=').replaceAll(
    'sx-admin-lang',
    'fixture-admin-lang',
  ) + '`'
const widgets = part(source, 'const tr =', 'function historyChart(')
  .replace('Acquisition|获客与内容', 'Acquisition|获客')
  .replace('Revenue|收入与交付', 'Finance|财务')
const shell = source
  .slice(source.indexOf('  return `<!doctype html>'))
  .replaceAll('ShareX', 'UI fixture')
  .replace(/<svg viewBox="0 0 32 32".*?<\/svg>/, '')
  .replace('Growth overview|增长总览', 'Overview|运营总览')
  .replace('Owner|管理员', 'Fixture|模拟身份')
  .replace('Snapshot|快照', 'Synthetic|合成示例')
  .replace(
    'Historical records · Live collection off · Dashes mean unverified',
    'Synthetic only · No live data',
  )
  .replace('历史记录 · 未启用实时采集 · 横线代表尚未核实', '仅合成示例 · 无真实数据')
  .replace(/<a href="\/admin\/api\/.*?<\/a>/, '')
assert.ok(shell.includes('UI fixture') && !shell.includes('/admin/api/'))
const example = modules.map((area, i) => ({
  v: 1,
  project_id: 'fixture',
  area,
  state: i < 3 ? 'verified' : 'unknown',
  count: i < 3 ? [7, 0, 3][i] : null,
}))
const contract = {
  source: ref,
  description:
    'Isolated rendering input only. Each sample follows the existing projectWorker response shape. No authentication logic. No central ingestion.',
  fixture: example,
}
const code = [
  css,
  client,
  'const modules=' + JSON.stringify(modules),
  widgets,
  `
export function specimen(rows) {
 if(!Array.isArray(rows)||rows.length!==modules.length) throw Error('incomplete fixture')
 const at='DEMO',nonce='fixtureOnly'
 const panels=modules.map((area,i)=>{
 const r=rows[i]
 if(!r||Object.getPrototypeOf(r)!==Object.prototype||Object.keys(r).sort().join()!=='area,count,project_id,state,v'||r.v!==1||r.project_id!=='fixture'||r.area!==area)throw Error('scope')
 if(!['unknown','redacted','verified'].includes(r.state)||(r.state==='verified'?!(Number.isSafeInteger(r.count)&&r.count>=0):r.count!==null))throw Error('invalid count')
 const value=r.state==='verified'?fmt(r.count):r.state==='redacted'?'Restricted|受限':'Unknown|未知'
 return card(i+1,names[i],row('Fixture count|合成计数',value)+note('Synthetic only|仅合成示例'),'full')+(i===0?card(10,'Bar|条形图',bar('Sample|示例',3,8))+card(11,'Ring|环形图',ring(37.5,'3 / 8','#4264e8')):'')
 })
`,
  shell,
].join('\n')
const files = { 'specimen.mjs': code, 'fixture.json': JSON.stringify(contract, null, 2) }
const { specimen } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const html = specimen(example)
files['preview.html'] = html.replace(
  '<head>',
  `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-fixtureOnly'; connect-src 'none'; base-uri 'none'; form-action 'none'">`,
)
assert.equal(html.match(/<article id=/g).length, 9)
assert.match(html, /<b>0<\/b>/)
assert.match(html, /Unknown/)
for (const change of [
  { project_id: 'sharex' },
  { count: -1 },
  { area: 'audit' },
  { v: 0 },
  { state: 'redacted' },
  { email: 'fixture' },
  { count: '<img>' },
]) {
  assert.throws(() => specimen([{ ...example[0], ...change }, ...example.slice(1)]))
}
assert.throws(() => specimen(example.slice(1)))
const manifest = []
for (const [file, data] of Object.entries(files)) {
  assert.doesNotMatch(
    data,
    /sharex|boardx|workers\.dev|ADMIN_EMAIL|HISTORY|JWT|cloudflare|stripe|https?:|\bSolo\b|\b499\b|\b199\b|2026-12-27|fetch\s*\(|548\.46|\baccess_token\b/i,
  )
  writeFileSync(new URL(file, root), data)
  manifest.push(createHash('sha256').update(data).digest('hex') + '  ' + file)
}
writeFileSync(new URL('SHA256SUMS', root), manifest.join('\n') + '\n')
console.log(
  'PASS · pinned layout, nine areas, mixed-scope and extra-field refusal, synthetic-only, no HTTP resources',
)
