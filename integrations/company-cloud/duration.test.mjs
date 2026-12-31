// Local time-travel rehearsal of the exact cloud job. Nothing in this file can use a remote DB.
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {operate} from './run.mjs'
import {variant} from './banner.mjs'

test('synthetic 36 days: 144 single claims, no double reads, switch channel focus, hold at first payment, bounded retention', async t=>{
 const cron='14 5,11,17,23 * * *', start=Date.UTC(2027,0,1,5,14), step=21600000
 t.mock.timers.enable({apis:['Date'],now:start})
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'))
 db.exec('UPDATE sx_policy SET ai_enabled=1')
 const OPS={prepare(sql){
  const s=db.prepare(sql)
  const binder=(...a)=>({bind:binder,first:async()=>s.get(...a),all:async()=>({results:s.all(...a)}),run:async()=>({meta:s.run(...a)})})
  return binder()
 }}
 let reads=0,calls=0
 const AI={async run(id,body){calls++;return {response:body.messages[0].content.endsWith('from A, C.')?'C':'B',usage:{prompt_tokens:95,completion_tokens:2}}}}
 const STUDIO={prepare(sql){
  assert.match(sql.trim(),/^(WITH|SELECT)/)
  return {async first(){
    reads++
    const at=Date.now(),day=Math.floor((at-start)/86400000), paid=+(day>=34)
    if(sql.includes('current_paid'))return {observed:new Date(at).toISOString(),scanned:1,paid,current_paid:paid}
    return {seen:at/1000,cron:at-3000,requests:day*20,clicks:day*4,signups:day>=30?2:1,
      siteSignups:0,trials:+(day<7||day>=30),drafts:+(day>=30),paid,tickets:0}
  }}
 }}
 const env={OPS,STUDIO,AI,PROJECT:'sharex',CRON:cron}
 for(let i=0;i<144;i++){
  const day=Math.floor(i/4),at=start+i*step
  const event={scheduledTime:at+(i%2===0?52000:1000),cron}
  t.mock.timers.setTime(event.scheduledTime)
  const held=(day>=21&&day<30)||day>=34
  assert.equal(await operate(event,env),held?'held':'complete','day '+day+' slot '+i)
  assert.equal(await operate(event,env),'idle')
  assert.equal(reads,(i+1)*2)
  const r=JSON.parse(db.prepare('SELECT summary FROM sx_runs ORDER BY slot DESC LIMIT 1').get().summary)
  assert.equal(r.focus,day<7?'activation':day<30?'acquisition':day<34?'checkout':'reconcile')
  assert.equal(r.counts.signups,day>=30?2:1)
  assert.equal(r.verifiedCashCents,null)
  assert.equal(r.delivered,null)
  assert.equal(await variant(OPS,event.scheduledTime),held?'A':day>=14&&day<21?'C':'B')
  if(day===14&&i%4===0)assert.equal(r.decision,'rotate')
 }
 assert.equal(calls,25)
 assert.equal(db.prepare('SELECT count(*) AS n FROM sx_runs').get().n,125)
 assert(db.prepare('SELECT count(*) AS n FROM sx_quota').get().n<=33)
})
