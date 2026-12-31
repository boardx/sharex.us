import {chooseStrategy} from '../company/strategy.mjs'
import {mandate} from '../company/mandate.mjs'
import {createPlan} from './public/plan.mjs'
import {pickCopy} from './public/copy.mjs'
import {readFunnel} from './observe.mjs'
import {readCommerce} from './commerce.mjs'
import {pickExperiment} from './model.mjs'
const period=21600000
const iso=ms=>new Date(ms).toISOString()
const campaign={
 A:['Build a 30-day launch calendar','制定三十天发布日历'],
 B:['Write a first private draft','完成第一份私稿'],
 C:['Define a measurable launch goal','定义可衡量的发布目标']
}
function toHistory(row){
 const r=JSON.parse(row.summary)
 if(r?.v!==1||r.status!=='ok'||!r.sourceAt||!r.experiment)return null
 const {paidAndActive,...fields}=r.counts
 const snapshot={...fields,mode:'live',asOf:r.sourceAt}
 return {snapshot,arm:r.held?null:r.ai?.choice,strategy:{mode:'live',asOf:r.sourceAt,focus:r.focus,experiment:r.experiment,learning:{decision:r.decision}}}
}
// No recent trial is a measured cohort, not an unknown. Continue acquiring
// after the last trial ages out, without dropping the lifetime owner totals.
export function planForWindow(snapshot,history,at){
 const dormant=s=>s.mode==='live' && s.signups>0 && s.paid===0 && s.trials===0 && s.drafts===0 &&
   (s.siteSignups===null || s.siteSignups<=s.signups)
 if(!dormant(snapshot))return chooseStrategy(snapshot,history,at)
 // The 7-day population is exactly empty, hence it has no attributed signups either.
 const recent=s=>({...s,signups:s.trials,siteSignups:0})
 const plan=chooseStrategy(recent(snapshot),history.filter(row=>dormant(row.snapshot))
   .map(row=>({...row,snapshot:recent(row.snapshot)})),at)
 return {...plan,reason:'近七天没有新增试用。',reasonEn:'No new trials in the last seven days.',scope:'last-seven-days'}
}
function pack(arm){
 return ['en','zh'].map((lang,i)=>{
   const {title,subtitle}=pickCopy(arm,lang)
   const plan=createPlan({url:'https://sharex.us',lang,brief:subtitle,goal:campaign[arm][i],channels:['website']})
   return {title,subtitle,plan}
 })
}
const checks=plans=>plans.flatMap(({title,plan,subtitle})=>[
 Boolean(title)&&Boolean(subtitle),plan.status==='draft',plan.drafts.length===1,
 plan.drafts.every(x=>x.channel==='website'&&x.status==='private_draft'),
 plan.schedule.length===30,plan.measurement.value===null])
export async function operate(event,env,clock=Date.now){
 const {OPS,STUDIO}=env
 const now=clock(), stamp=event?.scheduledTime
 if(!OPS||!STUDIO||OPS===STUDIO||env.PROJECT!=='sharex'||env.CRON!==event?.cron||
     !Number.isSafeInteger(stamp)||stamp>now+5000||now-stamp>900000)return 'disabled'
 // Cloudflare can move the actual trigger by a few seconds within its scheduled
 // minute. Compare cron minutes so this does not accidentally skip the next cycle.
 const minute=Math.floor(stamp/60000)*60000
 const slot=Math.floor(minute/period)
 // The scheduled trigger is the only caller. Claim before reading even one source.
 const result=await OPS.prepare('INSERT OR IGNORE INTO sx_runs(slot,started) SELECT ?,? WHERE EXISTS(SELECT 1 FROM sx_policy WHERE id=1 AND running=1) AND NOT EXISTS(SELECT 1 FROM sx_runs WHERE slot>=? OR started>=?)').bind(slot,stamp,slot,minute-period+60000).run()
 if(result.meta?.changes!==1)return 'idle'
 try{
   const policy=await OPS.prepare('SELECT running,ai_enabled FROM sx_policy WHERE id=1').first()
   if(policy?.running!==1)throw Error('paused')
   const [funnel,commerce,rows]=await Promise.all([readFunnel(STUDIO),readCommerce(STUDIO),
      OPS.prepare('SELECT summary FROM sx_runs WHERE status=1 ORDER BY slot DESC LIMIT 46').all()])
   const at=clock()
   const consistent=funnel.fresh&&funnel.source==='d1'&&funnel.cohort==='7d'&&commerce.state==='ok'&&
     funnel.snapshot.paid===commerce.paid&&Math.abs(Date.parse(commerce.asOf)-Date.parse(funnel.asOf))<60000
   const snapshot=funnel.snapshot??{mode:'live',asOf:iso(at)}
   const counts=Object.fromEntries(['requests','clicks','signups','siteSignups','trials','drafts','paid','tickets'].map(k=>[k,snapshot[k]??null]))
   counts.paidAndActive=consistent?commerce.paidAndActive:null
   const history=rows.results.map(toHistory).filter(Boolean)
   const strategy=planForWindow(consistent?snapshot:{mode:'live',asOf:iso(at)},history,at)
   const goal=mandate(snapshot,strategy,at)
   const halt=!consistent||strategy.constraints.pauseExperiment||funnel.heartbeatAgeSec==null||funnel.heartbeatAgeSec>900
   const previous=history[0]
   const exclude=strategy.learning.decision==='rotate'?previous?.arm??null:
     previous?.strategy.experiment.id===strategy.experiment.id?previous.strategy.experiment.exclude??null:null
   const ai=await pickExperiment(env,halt?0:policy.ai_enabled,strategy.focus,clock,exclude)
   const preferred=strategy.focus==='activation'?'B':strategy.focus==='checkout'?'C':'A'
   const arm=halt?null:(ai.choice??preferred)
   const plans=arm?pack(arm):[]
   const tests=checks(plans)
   const quality={checked:tests.length,passed:tests.filter(Boolean).length}
   const held=halt||tests.length!==12||!tests.every(Boolean)
   const summary={v:1,at:iso(clock()),sourceAt:funnel.asOf,status:consistent?'ok':'hold',counts,focus:strategy.focus,
    action:!consistent?'汇总不完整或首付记录不一致，暂缓增长实验。':halt&&!strategy.constraints.pauseExperiment?'主站调度心跳未核，暂停生成。':strategy.experiment.action,
    hypothesis:strategy.experiment.hypothesis,metric:strategy.experiment.metric,decision:strategy.learning.decision,ai,arm,quality,heartbeatAgeSec:funnel.heartbeatAgeSec,held,
    experiment:{id:strategy.experiment.id,startedAt:strategy.experiment.startedAt,reviewAt:strategy.experiment.reviewAt,exclude},
    verifiedCashCents:null,independentCustomers:null,delivered:null,scope:'sharex-only',published:false}
   const brief=JSON.stringify({goal:goal.objective,priorities:goal.ordered,segment:strategy.segment,plans:held?[]:plans})
   if(brief.length>48000)throw Error('size')
   const finish=await OPS.prepare('UPDATE sx_runs SET summary=?,brief=?,status=1 WHERE slot=? AND status=0 AND EXISTS(SELECT 1 FROM sx_policy WHERE id=1 AND running=1)').bind(JSON.stringify(summary),brief,slot).run()
   if(finish.meta?.changes!==1)throw Error('write stopped')
   await OPS.prepare('DELETE FROM sx_runs WHERE slot<?').bind(slot-124).run()
   await OPS.prepare('DELETE FROM sx_quota WHERE day<?').bind(iso(now-32*86400000).slice(0,10)).run()
   return held?'held':'complete'
 }catch{
   await OPS.prepare('UPDATE sx_runs SET status=2 WHERE slot=? AND status=0').bind(slot).run()
   return 'failed'
 }
}
