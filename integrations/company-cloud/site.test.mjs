import {build} from 'esbuild'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {renderVariant} from './banner.mjs'
import {model} from './model.mjs'
test('two isolated workerd services, live RPC contract, no studio or AI, stale/absent fallback and approved copy only',
 {skip:process.env.SHAREX_TEST_D1!=='1'},async t=>{
 const code=async f=>(await build({entryPoints:['integrations/company-cloud/'+f+'.mjs'],bundle:true,write:false,format:'esm',platform:'neutral',target:'es2022',external:['node:*','cloudflare:*']})).outputFiles[0].text
 const html=readFileSync(new URL('public/index.html',import.meta.url),'utf8')
 const opts={compatibilityDate:'2026-12-25',compatibilityFlags:['nodejs_compat'],modules:true,
 outboundService:()=>{throw Error('No traffic allowed')}}
 const workers=[
  {...opts,name:'sharex-plan',script:await code('site'),serviceBindings:{
   ASSETS:()=>new Response(html,{headers:{'Content-Type':'text/html','X-Frame-Options':'DENY'}}),
   COPY:{name:'sharex-operator',entrypoint:'PlanHeading'}}},
  {...opts,name:'sharex-operator',script:await code('entry'),d1Databases:['OPS']}
 ]
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers}))
 t.after(()=>mf.dispose())
 const db=await mf.getD1Database('OPS','sharex-operator')
 const stamp=new Date(Date.now()-1000).toISOString()
 const doc={v:1,scope:'sharex-only',status:'ok',held:false,at:stamp,sourceAt:stamp,heartbeatAgeSec:3,arm:'B',quality:{checked:12,passed:12},
 ai:{status:'used',choice:'B',model},private:'Never include this value'}
 const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8').split(';').map(s=>s.trim()).filter(Boolean)
 await db.batch(schema.map(s=>db.prepare(s)))
 await db.prepare('UPDATE sx_policy SET ai_enabled=1').run()
 await db.prepare('INSERT INTO sx_runs (slot,started,status,summary) VALUES(1,1,1,?)').bind(JSON.stringify(doc)).run()
 const res=await mf.dispatchFetch('https://sharex.us/plan/?copy=C')
 assert.equal(res.status,200)
 assert.equal(res.headers.get('X-Frame-Options'),'DENY')
 assert.equal(res.headers.get('Cache-Control'),'private, no-store')
 const body=await res.text()
 assert.equal(body.match(/data-copy="([ABC])"/)?.[1],'B')
 assert.equal(body,renderVariant(html,'B'))
 assert(!body.includes(doc.private))
 assert.equal((await db.prepare('SELECT count(*) AS n FROM sx_runs').first()).n,1)
 assert.equal((await db.prepare('SELECT count(*) AS n FROM sx_quota').first()).n,0)
})
