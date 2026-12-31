// Public action space is three fixed bilingual headings. No message or site content from AI is rendered.
import {pickCopy} from './public/copy.mjs'
import {model} from './model.mjs'
const safe=v=>v==='B'||v==='C'?v:'A'
const active='SELECT status,summary FROM sx_runs WHERE EXISTS (SELECT 1 FROM sx_policy WHERE id=1 AND running=1 AND ai_enabled=1) ORDER BY slot DESC LIMIT 1'
const windowMs=7*3600000
const recent=(s,now)=>typeof s==='string'&&Number.isSafeInteger(Date.parse(s))&&new Date(Date.parse(s)).toISOString()===s&&Date.parse(s)<=now&&now-Date.parse(s)<=windowMs
export async function variant(db,now=Date.now()){
 try{
  const row=await db.prepare(active).first()
  if(row?.status!==1||typeof row.summary!=='string'||row.summary.length>8000)return 'A'
  const r=JSON.parse(row.summary)
  if(r.v!==1||r.scope!=='sharex-only'||r.held!==false||r.status!=='ok'||
    !recent(r.sourceAt,now)||!recent(r.at,now)||Date.parse(r.sourceAt)>Date.parse(r.at)||
    Date.parse(r.at)-Date.parse(r.sourceAt)>300000||
    !Number.isSafeInteger(r.heartbeatAgeSec)||r.heartbeatAgeSec<0||r.heartbeatAgeSec>900||
    r.quality?.checked!==12||r.quality.passed!==12||
    r.ai?.model!==model||!['used','cached'].includes(r.ai.status)||r.ai.choice!==r.arm)return 'A'
  return safe(r.arm)
 }catch{return 'A'}
}
export function renderVariant(html,arm){
 const key=safe(arm)
 if(key==='A')return html
 const {title,subtitle}=pickCopy(key,'en')
 return html.replace('data-copy="A"','data-copy="'+key+'"')
    .replace('<h1 data-i="title">Plan your next 30 days of growth.</h1>','<h1 data-i="title">'+title+'</h1>')
    .replace('<p data-i="subtitle">Use a public product description to prepare a private launch plan in this browser.</p>','<p data-i="subtitle">'+subtitle+'</p>')
}
export async function page(request,env){
 const url=new URL(request.url)
 if(url.origin!=='https://sharex.us'||url.pathname!=='/plan/'||!['GET','HEAD'].includes(request.method))
   return env.ASSETS.fetch(request)
 const original=await env.ASSETS.fetch(new Request('https://sharex.us/plan/'))
 if(original.status!==200)return original
 const headers=new Headers(original.headers)
 for(const name of ['etag','last-modified','content-length','content-encoding','accept-ranges','content-range'])headers.delete(name)
 headers.set('Cache-Control','private, no-store')
 if(request.method==='HEAD')return new Response(null,{headers})
 let arm='A',timer
 try{
   arm=safe(await Promise.race([env.COPY.read(),new Promise(resolve=>{timer=setTimeout(()=>resolve('A'),700)})]))
 }catch{}finally{clearTimeout(timer)}
 return new Response(renderVariant(await original.text(),arm),{headers})
}
