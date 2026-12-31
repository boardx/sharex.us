// Compare byte-for-byte with approved public resources. Never open the tracked signup link.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {renderVariant} from './banner.mjs'
const out = 'output/company-cloud/'
const main='https://sharex.us'
const assets = ['/plan/', '/plan/app.js','/plan/copy.mjs','/plan/plan.mjs','/plan/style.css','/sitemap.xml','/llms.txt']
const sha = b => createHash('sha256').update(b).digest('hex')
const checks=await Promise.all([...assets,'/plan','/admin','/admin/agent','/api/health'].map(async path=>{
 const r=await fetch(main+path,{redirect:'manual',headers:{'User-Agent':'ShareXPreview'},signal:AbortSignal.timeout(15000)})
 const target=r.headers.get('location')
 const info={path,status:r.status,type:r.headers.get('content-type')?.split(';')[0]}
 if(path.startsWith('/admin')){
  info.access=!!target&&new URL(target,main).origin==='https://boardx.cloudflareaccess.com'
  return {...info,pass:r.status===302&&info.access}
 }
 if(path==='/plan')return {...info,pass:[301,302,307,308].includes(r.status)&&!!target&&new URL(target,main).href===main+'/plan/'}
 if(path==='/api/health'){
  const {ok,ai,billing,cron}=await r.json()
  return {...info,ok,ai,billing,lastCron:new Date(cron).toISOString(),pass:r.ok&&ok===true}
 }
 info.sha256=sha(Buffer.from(await r.arrayBuffer()))
 const bytes=readFileSync('.local/company-cloud/assets'+path+(path.endsWith('/')?'index.html':''))
 if(path==='/plan/')info.variant=['A','B','C'].find(arm=>sha(renderVariant(bytes.toString(),arm))===info.sha256)
 const local=info.variant?sha(renderVariant(bytes.toString(),info.variant)):sha(bytes)
 const csp=String(r.headers.get('content-security-policy'))
 info.pass=r.ok&&local===info.sha256&&(!path.endsWith('js')||/javascript/.test(info.type))&&(!path.endsWith('/')||csp.includes("frame-ancestors 'none'"))
 return info
}))
console.table(checks.map(({sha256,...r})=>r))
writeFileSync(out+'site-after.json',JSON.stringify({at:new Date().toISOString(),checks},null,2))
assert(checks.every(c=>c.pass))
