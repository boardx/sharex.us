// Server-only selection from a bounded list. No free-form field, count or user content is sent.
export const model='@cf/ibm-granite/granite-4.0-h-micro'
const scenes={
  acquisition:'Help new founders understand the value of a private GTM plan.',
  activation:'Help a studio begin its first draft instead of facing a blank editor.',
  checkout:'Help a team with an existing draft evaluate its next launch.',
  retention:'Help an existing subscriber plan a follow-up campaign.'
}
const dayOf=t=>new Date(t).toISOString().slice(0,10)
const valid=k=>typeof k==='string'&&/^[ABC]$/.test(k)
const integer=n=>Number.isSafeInteger(n)&&n>=0?n:null
export function instructions(focus,exclude=null){
 if(!Object.hasOwn(scenes,focus))return null
 const available=['A','B','C'].filter(key=>key!==exclude)
 return 'As a product strategist, select one approved website headline. '+scenes[focus]+
 ' A: a 30-day launch calendar. B: an editable sample post. C: a measurable launch goal.'+
 (valid(exclude)?' The last internal selection was '+exclude+'. Try a different approach.':'')+
 ' Reply with one capital letter from '+available.join(', ')+'.'
}
export async function pickExperiment({OPS,AI},enabled,focus,clock=Date.now,exclude=null){
 const out=(status,choice=null)=>({model,status,choice})
 const prompt=instructions(focus,exclude)
 const cacheKey=valid(exclude)?focus+'-'+exclude:focus
 if(enabled!==1||!prompt||!AI||typeof AI.run!=='function')return out('off')
 const now=clock(), day=dayOf(now)
 if(dayOf(now+60000)!==day||new TextEncoder().encode(prompt).length>420)return out('declined')
 try{
   // One non-refundable reservation for the whole project per UTC day, including retries and timeouts.
   const hold=await OPS.prepare('INSERT OR IGNORE INTO sx_quota(day,at_ms,reserved,focus) SELECT ?,?,5,? WHERE EXISTS(SELECT 1 FROM sx_policy WHERE id=1 AND running=1 AND ai_enabled=1)').bind(day,now,cacheKey).run()
   if(hold.meta?.changes!==1){
     const row=await OPS.prepare('SELECT choice,focus FROM sx_quota WHERE day=? AND EXISTS(SELECT 1 FROM sx_policy WHERE id=1 AND running=1 AND ai_enabled=1)').bind(day).first()
     return row?.focus===cacheKey&&valid(row.choice)&&row.choice!==exclude?out('cached',row.choice):out('declined')
   }
   if(dayOf(clock()+60000)!==day)return out('declined')
   const result=await AI.run(model,{messages:[{role:'user',content:prompt}],max_tokens:12,temperature:0,stream:false},{signal:AbortSignal.timeout(19000)})
   const raw=result?.response??result?.choices?.[0]?.message?.content
   const verdict=typeof raw==='string'&&raw.length<=24?raw.trim().match(/^([ABC])[.!]?$/)?.[1]:null
   const inp=integer(result?.usage?.prompt_tokens),outp=integer(result?.usage?.completion_tokens)
   const over=(inp??0)>2048||(outp??0)>12
   const choice=!over&&valid(verdict)&&verdict!==exclude?verdict:null
   await OPS.prepare('UPDATE sx_quota SET choice=?, input_tokens=?, output_tokens=? WHERE day=? AND at_ms=?').bind(choice,inp,outp,day,now).run()
   if(over){
     await OPS.prepare('UPDATE sx_policy SET ai_enabled=0 WHERE id=1').run()
     return out('declined')
   }
   return choice?out('used',choice):out('declined')
 }catch{return out('unavailable')}
}
