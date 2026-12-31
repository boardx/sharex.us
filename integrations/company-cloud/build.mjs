// Build two completely separate deployment roots. Never bundle the studio or its configuration.
import {readFileSync, writeFileSync, mkdirSync, readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const base='.local/company-cloud/'
const dst=base+'assets/'
import {publicFiles} from './assets.mjs'
const built=publicFiles()
const text=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(text(p))
const save=(name,obj)=>writeFileSync(base+name+'.json',JSON.stringify(obj,null,2)+'\n',{mode:0o600})
const files=['app.js','copy.mjs','index.html','plan.mjs','style.css']
const zone_name='sharex.us'
const routes=paths=>paths.map(path=>({pattern:'https://'+zone_name+path,zone_name}))
const config={compatibility_date:'2026-12-25',workers_dev:false,preview_urls:false,observability:{enabled:false}}
mkdirSync(dst+'plan',{recursive:true})
for(const name of files)writeFileSync(dst+'plan/'+name,built[name])
const prior=json('output/company-cloud/site-before.json')
for(const name of ['sitemap.xml','llms.txt']){
 const src=text(base+name)
 assert.equal(createHash('sha256').update(src).digest('hex'),prior[name].sha256)
 assert(!src.includes('https://sharex.us/plan/'))
 const next=name==='sitemap.xml'?src.replace('</urlset>','<url><loc>https://sharex.us/plan/</loc></url>\n</urlset>'):
 src+'\n- [Free 30-day launch planner · 免费 30 天发布计划](https://sharex.us/plan/) runs in the browser and prepares editable private drafts.\n'
 assert(next!==src)
 writeFileSync(dst+name,next)
}
writeFileSync(dst+'_headers',`/plan/*
  Cache-Control: no-store
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
`)
assert.deepEqual(readdirSync(dst,{recursive:true}).sort(),['_headers','llms.txt','plan','sitemap.xml',...files.map(f=>'plan/'+f)].sort())
const dynamic=process.argv[3]==='--heading'
const plan={...config,name:'sharex-plan',routes:routes(['/plan','/plan/*','/sitemap.xml','/llms.txt']),
 assets:{directory:'./assets',html_handling:'auto-trailing-slash',not_found_handling:'none'}}
if(dynamic){
 plan.main='../../integrations/company-cloud/site.mjs'
 plan.assets.binding='ASSETS'
 plan.assets.run_worker_first=['/plan/']
 plan.limits={cpu_ms:10}
 plan.services=[{binding:'COPY',service:'sharex-operator',entrypoint:'PlanHeading'}]
}
save('plan',plan)
const {SHAREX_AUD, OWNER_SHA256}=json(base+'id.json')
const {database_name,database_id}=json('wrangler.jsonc').d1_databases[0]
const ops=text(base+'create.log').match(/"database_id":\s*"([\da-f-]{36})"/)[1]
assert(database_name.startsWith('sharex') && database_id && ops!==database_id)
assert([SHAREX_AUD,OWNER_SHA256].every(s=>/^[0-9a-f]{64}$/.test(s)))
const cron=process.argv[2]
assert(/^(?:[0-9]|[1-5][0-9]) [0-5](?:,\d{1,2}){3} \* \* \*$/.test(cron))
const hours=cron.split(' ')[1].split(',').map(Number)
assert(hours.every((n,i)=>n===hours[0]+6*i))
save('operator',{...config,name:'sharex-operator',main:'../../integrations/company-cloud/'+(dynamic?'entry':'worker')+'.mjs',compatibility_flags:['nodejs_compat'],
 limits:{cpu_ms:100},routes:routes(['/admin/agent']),triggers:{crons:[cron]},
 vars:{PROJECT:'sharex',CRON:cron,SHAREX_AUD,OWNER_SHA256},
 d1_databases:[{binding:'OPS',database_name:'sharex-operator-db',database_id:ops},{binding:'STUDIO',database_name,database_id}],
 ai:{binding:'AI'}})
console.log('Public files verified. Two separate configs. Cron UTC',cron)
