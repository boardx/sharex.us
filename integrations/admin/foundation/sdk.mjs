// Admin Foundation v1. Standalone, no credentials, network calls or dependency on the events SDK.
export const version='1.0.0'
export const projects=Object.freeze(['leanx','edux','mallx','jobx','global-startup','ipagent','viewx','pinebrief','proofx','sharex'])
export const modules=Object.freeze(['overview','customers','gtm','finance','agents','support','resources','decisions','audit'])
export const categories=Object.freeze(['budget','quota','refund','contract','privacy','security','access','release','incident'])
export const roles=Object.freeze({
 owner:modules,ops:['overview','customers','gtm','agents','support','resources','decisions'],
 support:['overview','customers','support','decisions'],finance:['overview','finance','resources','decisions'],
 security:['overview','resources','decisions','audit'],reviewer:['overview','decisions','audit'],
 auditor:['overview','audit'],agent:[]
})
for(const r of Object.values(roles))Object.freeze(r)
export function ensure(ok,code='denied'){if(!ok)throw new Error(code)}
export function exact(x,fields){ensure(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k)),'shape')}
export function authorize(actor,project,area,operation='read',item){
 ensure(projects.includes(project)&&actor?.project===project&&actor?.verified===true&&actor.kind==='human'&&Object.hasOwn(roles,actor.role)&&roles[actor.role].includes(area))
 if(operation==='read')return true
 ensure(operation==='review'&&area==='decisions'&&item?.project_id===project&&item.requester_agent_id!==actor.id&&actor.id&&item.assignee===actor.id&&item.reviewer_role===actor.role)
 ensure(['owner','ops','finance','security','reviewer'].includes(actor.role)&&item.risk!=='critical'&&item.type!=='access'&&item.amount_cents===0,'manual_only')
 return true
}
export const summaryFields=['v','project_id','basis','source_version','observed_at','pending','urgent','overdue','approved','executing','failed','avg_age_s','max_age_s','interventions','budget_cents','claim_cents','revenue_cents','by_category','queue_count','queue_age_s','obligations','obligation_age_s']
export function validateSummary(raw,identity,now=Date.now()){
 exact(raw,summaryFields)
 ensure(identity?.kind==='service'&&identity.scope==='admin-summary:write'&&identity.verified===true&&identity.project===raw.project_id&&projects.includes(raw.project_id))
 ensure(raw.v===1&&raw.basis==='synthetic'&&Number.isSafeInteger(raw.source_version)&&raw.source_version>0)
 ensure(Number.isSafeInteger(raw.observed_at)&&raw.observed_at<=now&&now-raw.observed_at<=300000,'stale')
 exact(raw.by_category,categories)
 for(const n of [...summaryFields.slice(5).filter(k=>k!=='by_category').map(k=>raw[k]),...Object.values(raw.by_category)])ensure(n===null||(Number.isSafeInteger(n)&&n>=0))
 for(const k of ['overdue','urgent'])if(raw[k]!==null&&raw.pending!==null)ensure(raw[k]<=raw.pending)
 return structuredClone(raw)
}
export function receiver(){
 const latest=new Map(),rates=new Map()
 return (data,caller,now=Date.now())=>{
 const x=validateSummary(data,caller,now),p=x.project_id,old=latest.get(p)
 const window=Math.floor(now/60000),r=rates.get(p)
 const n=r?.window===window?r.n+1:1
 rates.set(p,{window,n});ensure(n<=30,'rate')
 if(old&&x.source_version===old.source_version){ensure(JSON.stringify(old)===JSON.stringify(x),'conflict');return 'duplicate'}
 ensure(!old||x.source_version>old.source_version&&x.observed_at>=old.observed_at,'stale')
 latest.set(p,x);return 'accepted'
 }
}
