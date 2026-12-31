// Reuse the audited in-memory SQLite + Worker harness without changing the frozen candidate.
// The launcher exits if it cannot find the approved request allowlist or the loopback network guard.
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
const root = '.local/ops/english-start/'
mkdirSync(root, { recursive: true })
const s = read('.local/ops/gtm-1912/journey.mjs', 'utf8')
if (
  !s.includes("globalThis.fetch=()=>{throw new Error('Outbound blocked')}") ||
  !s.includes("!['/api/signup','/api/posts'].includes(u.pathname)")
)
  throw Error('Harness changed')
const prefix = s
  .slice(0, s.indexOf('  if(process.env.CONTROL==='))
  .replace("const build=process.env.FINAL==='1'?'r10':'r'+n", "const build=n<6?'../gtm-1912/r10':'r'+n")
  .replace('const page=await context.newPage()', 'let page=await context.newPage()')
  .replace(
    'viewport: { width: 1400, height: 960 }',
    'viewport: {width:Number(process.env.WIDTH||375),height:812}',
  )
  .replace(
    '  env.ASSETS = {',
    `
  const planner=Number(build.slice(1))>=6?'.local/english-start/current/':'.local/english-start/live/plan/'
  for(const f of ['index.html','app.js','plan.mjs','copy.mjs','style.css']){
    const type=f.endsWith('html')?'text/html':f.endsWith('css')?'text/css':'text/javascript'
    assets.set('/plan/'+(f==='index.html'?'':f),[readFileSync(planner+f),type+'; charset=utf-8'])
  }
  env.ASSETS = {`,
  )
const body = read('integrations/english-start/flow.js', 'utf8')
write(root + 'journey.mjs', prefix + body + '\n})\n')
