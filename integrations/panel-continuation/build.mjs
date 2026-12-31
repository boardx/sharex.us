// Each candidate is built from the five verified planner assets. Pricing work in another session stays separate.
import {readFileSync as read,writeFileSync as write,existsSync,mkdirSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const here='integrations/panel-continuation/',local='.local/panel-continuation/'
const n=Number(process.argv[2]), out='output/panel-continuation/r'+n+'/',dest=local+'r'+n+'/'
const specs=JSON.parse(read(here+'specs.json')).slice(0,n-2)
assert(n>=3 && n<=10 && specs.length===n-2)
assert(!existsSync(out+'buyer-1.json'),'Reviewed stage must not change')
for (const dir of [dest,out]) mkdirSync(dir,{recursive:true})
const control=JSON.parse(read('output/english-start/local/build.json')).planner
const files={}
for(const [name,digest] of Object.entries(control)){
 const data=read(local+'base/'+name,'utf8')
 assert.equal(hash(data),digest)
 files[name]=data
}
let imports=`import {capacity,fit} from './fit.mjs'\n`
let mounts=''
for (const [r,path,fn] of [[4,'trial','mountTrial'],[5,'return','mountSavings'],[7,'review','mountReview'],[9,'api','mountApi'],[10,'decision','mountDecision']]){
 if(n<r)continue
 imports+="import {"+fn+"} from './"+path+".mjs'\n"
 mounts+="subscribe("+fn+"(slot('"+path+"'),params))\n"
}
const glue=imports+`
function attach(access){
 const byId=id=>document.getElementById(id)
 const root=document.createElement('section')
 root.id='sxFit'
 byId('quoteAnswer').after(root)
 let lastLang,lastPlan,callbacks=[],current
 const getPrice=()=>fit(byId('volume').valueAsNumber,byId('apiNeed').checked)||{daily:null,planPrice:null}
 function paint(){
 const lang=access.lang()
 const plan=access.plan()
 if(lastLang!==lang||lastPlan!==plan){
    lastLang=lang;lastPlan=plan;callbacks=[];root.replaceChildren()
    const slot=name=>{const block=document.createElement('div');block.id='sx-'+name;root.append(block);return block}
    current=slot('summary')
    const params={round:${n},lang,getPrice,getPlan:access.plan,editor:access.editor}
    const subscribe=f=>{if(typeof f==='function')callbacks.push(f)}
    ${mounts}
 }
 const p=getPrice()
 capacity(current,p.daily===null?null:p,(a,b)=>lang==='en'?a:b)
 for(const refresh of callbacks)refresh()
 }
 window.addEventListener('sx-view',paint)
 paint()
}
attach({lang:()=>lang,plan:()=>result,editor:{draftBlocker,handoffBlocker,findingsFor,buildPlan,session:plan=>sessions.get(plan)}})
`
const join=buildSync({stdin:{contents:glue,resolveDir:here},bundle:true,write:false,target:'es2022',format:'iife',platform:'browser'}).outputFiles[0].text
const dispatch='\n  queueMicrotask(()=>window.dispatchEvent(new Event("sx-view")));'
let code=files['app.js']
for(const fn of ['changed','showEstimate','localize','adopt','reset','refresh']){
 const token=code.match(new RegExp('function '+fn+'\\([^)]*?\\) \\{','g'))
 assert.equal(token?.length,1,fn)
 code=code.replace(token[0],token[0]+dispatch)
}
files['app.js']=code+'\n;'+join
files['style.css']+='\n'+read(here+'style.css','utf8')
const digests={}
for(const [file,data] of Object.entries(files)){
 assert(!/DASHSCOPE|\/Users\/|qwen4-max|cloudflare:workers|sk_live_|sk_test_/i.test(data))
 write(dest+file,data)
 digests[file]=hash(data)
}
write(out+'build.json',JSON.stringify({round:n,inputs:hash(JSON.stringify(specs)),digest:hash(JSON.stringify(digests)),digests,verified:false},null,2))
