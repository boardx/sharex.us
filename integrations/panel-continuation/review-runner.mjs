// Model-only purchasing study. The client bundle never imports this file.
// Prior raw usage is never loaded. Only fixed fictional tasks and a curated public product description leave this machine.
import {readFileSync as read,writeFileSync as write,existsSync,mkdirSync,readdirSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=data=>createHash('sha256').update(data).digest('hex')
const rounds=Number(process.argv[2])
assert(Number.isInteger(rounds)&&rounds>=3&&rounds<=10)
const dir='output/panel-continuation/', budget='.local/panel-continuation/usage/'
const here='integrations/panel-continuation/'
const json=f=>JSON.parse(read(f))
const roles=json(here+'roles.json')
assert.equal(hash(JSON.stringify(roles)),'246d9c05880bc9de025d5de267697a38eabfecec9d4edead5bdb15debb2f4267')
const ids=process.argv.slice(3).length?process.argv.slice(3).map(Number):roles.map((_,i)=>i+1)
assert(ids.every(id=>Number.isInteger(id)&&id>=1&&id<=10)&&new Set(ids).size===ids.length)
const previous='.local/experience/budget/'
const prior=readdirSync(previous).filter(n=>/^\d+$/.test(n))
assert.equal(prior.length,28)
for(const file of prior)assert.equal(json(previous+file).maxYuan,0.5)
const specs=json(here+'specs.json')
const stages=specs.slice(0,rounds-2)
assert.equal(stages.length,rounds-2)
const summary=stages.map(x=>x.scope).join(' ')
assert(!/@|https?:|\/Users|\.env|\bs[kx]_|[a-z0-9]{24}/i.test(summary))
const baseline='ShareX。免费规划器用本地规则写官网、LinkedIn、微信公众号和小红书的私稿，能编辑、排日历、导出和重开计划、自填目标及计时对比；免费页不调用AI，不发布。注册另开工作区，现有稿件要手动粘贴。7天免卡试用，每工作区每UTC日最多5次AI，到期无扣款。按美元月付 Solo $39 每天20次，Team $199 每天40次，Agent $499 每天80次。该版本付费档只有Agent提供API密钥。受共享容量限制，不能靠多成员叠加。工作区可保存和管理私稿、安排任务；外发另需渠道权限。没有证据证明跨品牌权限隔离、组织审批、强制审计、团队实时同步、自动归因或收益。'
const release=json(dir+'r'+rounds+'/build.json')
assert.equal(release.verified,true)
assert.equal(release.inputs,hash(JSON.stringify(stages)))
for(let n=3;n<rounds;n++){
 for(let i=1;i<=10;i++)assert.equal(json(dir+'r'+n+'/buyer-'+i+'.json').simulation,true)
}
const model='qwen4-max'
const system='扮演给定岗位的一个虚构买方，独立作购买决定，无真实雇主或购买授权。仅依据下列公开功能与虚构任务。当前评估的是逐步改进的离线候选，假设按描述交付。不能把试用当永久免费、本地操作当云服务、容量匹配当收益。可不买，禁止虚构操作或交易。'
function requestFor(i) {
 const {role,task}=roles[i-1]
 const messages=[{role:'system',content:system},{role:'user',content:role+'。'+task+'\n'+baseline+'\n候选规划器当前提供：'+summary+'\n只选一个今天的决定。buy表示目前就愿按月付费，trial表示先试用再判断，free表示继续用免费规划器，reject表示放弃。仅buy时tier填Solo、Team或Agent，其他一律none。reason给决定依据，gap写最关键的拒付原因或风险，test写会影响购买的可验证条件，revisit写明天再用的理由或无。每项简体中文最多45字。严格返回单个JSON对象，字段名为decision、tier、reason、gap、test、revisit，值均为字符串。不要提真实公司。'}]
 const body=JSON.stringify({model,messages,enable_thinking:false,max_tokens:660,temperature:0.25,response_format:{type:'json_object'}})
 assert(Buffer.byteLength(body)<12000)
 return body
}
for(const id of ids)requestFor(id)
mkdirSync(budget,{recursive:true})
if(process.env.PANEL_EXEC!=='yes'){console.log('dry run only',rounds,ids.length);process.exit(0)}
const env=parseEnv(read('/Users/shenyanbin/Documents/workspacex/cn.local.env','utf8'))
assert(/^https:\/\/[a-z0-9-]+\.cn-beijing\.maas\.aliyuncs\.com\/compatible-mode\/v1\/?$/.test(env.DASHSCOPE_BASE_URL)&&!!env.DASHSCOPE_API_KEY)
const endpoint=env.DASHSCOPE_BASE_URL.replace(/\/$/,'')+'/chat/completions'
const filename=id=>dir+'r'+rounds+'/buyer-'+id+'.json'
function reserve(id,digest){
 const all=readdirSync(budget).filter(n=>/^[0-9]+\.json$/.test(n))
 assert(all.length<120 && 14+0.25*(all.length+1)<=50)
 assert(all.filter(n=>{const x=json(budget+n);return x.round===rounds&&x.id===id}).length<3)
 const path=budget+all.length+'.json'
 const info={id,round:rounds,digest,ceilingCny:0.25,at:new Date().toISOString()}
 write(path,JSON.stringify(info),{flag:'wx',mode:0o600})
 return (usage)=>write(path,JSON.stringify({...info,usage}))
}
let stop=false
async function evaluate(id){
 if(existsSync(filename(id)))return
 const body=requestFor(id)
 const digest=hash(body),record=reserve(id,digest)
 try{
  const result=await fetch(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.DASHSCOPE_API_KEY},body,signal:AbortSignal.timeout(65000)})
  if(!result.ok){stop=true;console.log('HTTP',result.status,id);return}
  const data=await result.json()
  const {prompt_tokens:input,completion_tokens:output}=data.usage
  assert(Number.isSafeInteger(input)&&input>0&&Number.isSafeInteger(output)&&output>0)
  const usage={input,output,estimatedCny:(10*input+30*output)/1e6}
  record(usage)
  if(usage.estimatedCny>0.25||!/^qwen4-max(?:-\d{4}-\d\d-\d\d)?$/.test(data.model)){stop=true;console.log('model or usage requires review',id);return}
  let response=JSON.parse(data.choices[0].message.content)
  if(Array.isArray(response)&&response.length===1)response=response[0]
  const row={}
  for(const key of ['decision','tier','reason','gap','test','revisit']){
    const val=response[key]
    assert(typeof val==='string'&&val.trim().length>0&&val.length<=210)
    row[key]=val.trim()
  }
  row.decision=row.decision.toLowerCase()
  assert(['buy','trial','free','reject'].includes(row.decision))
  if(row.decision==='buy')assert(['Solo','Team','Agent'].includes(row.tier))
  else assert(row.tier.toLowerCase()==='none')
  write(filename(id),JSON.stringify({simulation:true,model:data.model,round:rounds,id,role:roles[id-1].role,asOf:new Date().toISOString(),digest,build:release.digest,response:row,usage},null,2),{flag:'wx'})
  console.log(rounds,id,row.decision,row.tier)
 }catch(e){console.log('unresolved',id,e.name)}
}
for(let i=0;i<ids.length&&!stop;i+=4)await Promise.all(ids.slice(i,i+4).map(evaluate))
const missing=ids.filter(id=>!existsSync(filename(id)))
if(missing.length){console.log('missing',missing);process.exitCode=1}
