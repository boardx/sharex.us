import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir='output/company-cloud/'
const read=f=>JSON.parse(readFileSync(dir+f+'.json'))
const {checks}=read('site-after'),{cases}=read('browser')
const {runs,quota,settings}=read('cloud-run'),after=read('after')
const code='integrations/company-cloud/'
const hashes={}
for(const file of readdirSync(code,{recursive:true}).sort())if(statSync(code+file).isFile())
 hashes[file]=createHash('sha256').update(readFileSync(code+file)).digest('hex')
const tests=readFileSync('.local/company-cloud/release-tests.log','utf8').split('\n')
const suite={type:'Local isolated verification',pass:tests.filter(x=>x.startsWith('ok ')).length,total:Number(tests.find(x=>x.startsWith('# tests '))?.split(' ')[2]),tests:tests.filter(x=>x.startsWith('ok '))}
assert(suite.total>0&&suite.pass===suite.total)
assert(after.unchanged&&checks.every(x=>x.pass)&&cases.length===2)
assert(after['sharex-operator'].schedules.length===1)
const variants=checks.filter(x=>x.variant).map(x=>x.variant)
const s=runs?.summary
const result={at:new Date().toISOString(),project_id:'sharex',versions:Object.fromEntries(
 ['sharex-operator','sharex-plan','sharex-admin','sharex-studio'].map(k=>[k,after[k].versions[0].version_id])),
 cron:after['sharex-operator'].schedules[0],settings,source:s?.sourceAt??null,focus:s?.focus??null,decision:s?.decision??null,
 agentRun:s?.status??null,model:s?.ai??null,quota,quality:s?.quality??null,
 officialSite:variants[0]??null,officialBrowsers:cases.map(c=>c.variant),siteChecks:checks.length,tests:[suite.pass,suite.total],
 inferences:{independentCustomers:null,settledRevenueCents:null,confirmedDeliveries:null,conversionLift:null},hashes}
writeFileSync(dir+'tests.json',JSON.stringify(suite,null,2))
writeFileSync(dir+'receipt.json',JSON.stringify(result,null,2))
console.log(JSON.stringify({...result,hashes:undefined}))
