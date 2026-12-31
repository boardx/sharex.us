import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createPlan} from '../../../.local/panel-continuation/r10/plan.mjs'
import {comparison, matchesDraft} from './evidence.mjs'
import {savings} from '../return.mjs'
import {fit} from '../fit.mjs'
const manual='Startup founders, turn product demos into launch films. Request a demo at https://example.com'
const ok={facts:true,audience:true,action:true}
function setup(store, make=createPlan) {
  let time=0
  const run=comparison(make,store,()=>time)
  const advance=n=>{time+=n}
  function timed(duration) {
    const text=run.begin() || manual
    assert(run.save(text))
    assert.equal(run.reopen(),text)
    advance(duration)
    return run.complete(ok)
  }
  return {run,advance,timed}
}
test('Neither unreviewed inputs nor duplicate events create a receipt',()=>{
  const {run,advance}=setup()
  assert.equal(run.complete(ok),false)
  assert.equal(run.begin(),'')
  for(const raw of ['',null,'demo founders','founders demo https://example.com.invalid',manual+' https://example.com',manual.repeat(8)])assert(!run.save(raw))
  assert(run.save(manual))
  assert(!run.save(manual))
  assert(!run.complete(ok))
  assert.equal(run.reopen(),manual)
  assert.equal(run.reopen(),undefined)
  advance(30000)
  for(const key of Object.keys(ok))assert(!run.complete({...ok,[key]:false}))
  assert(!run.complete({...ok,action:'yes'}))
  assert(run.complete(ok))
  assert(!run.complete(ok))
  assert.equal(run.snapshot().delta,null)
  assert.equal(run.snapshot().stage,'baseline')
})
for(const [kind,agentMs,expected] of [['faster',10000,20000],['same',30000,0],['slower',45000,-15000]]){
  test('Single paired result · '+kind,()=>{
    const {run,timed}=setup()
    assert(timed(30000))
    assert(timed(agentMs))
    const result=run.snapshot()
    assert.equal(result.delta,expected)
    assert.deepEqual(result.manual.steps,['Write','Save','Reopen','Review'])
    assert.deepEqual(result.agent.steps,['Save','Reopen','Review'])
    assert(!JSON.stringify(result).includes('example.com'))
    assert.equal(run.begin(),undefined)
    assert.equal(run.complete(ok),false)
    assert.deepEqual(run.snapshot(),result)
  })
}
test('Editing requires fresh readback. Correction and review time count.',()=>{
  const {run,advance,timed}=setup()
  timed(9000)
  const text=run.begin()
  run.save(text)
  run.reopen()
  advance(4000)
  assert.equal(run.revise(),text)
  assert(!run.complete(ok))
  run.save(text+' Learn more.')
  assert(!run.complete(ok))
  run.reopen()
  advance(8000)
  assert(run.complete(ok))
  assert.equal(run.snapshot().delta,-3000)
  assert.equal(run.snapshot().agent.revisions,1)
  assert(run.snapshot().agent.steps.includes('Edit'))
})
test('Duplicate data or changed content, version, campaign, channel or publication state fails closed',()=>{
  const saved={id:'one',channel:'linkedin',campaign:'a',content:manual,status:'draft',connection:null}
  for (const diff of [{id:'other'},{campaign:'b'},{channel:'wechat'},{content:'other'},{status:'scheduled'},{connection:'linked'}]) {
    assert(!matchesDraft(saved,{...saved,...diff}))
  }
  for (const event of [undefined,null,{ok:true},{...saved,content:undefined}])assert(!matchesDraft(saved,event))
})
for(const failure of ['save','absent','read error','prior receipt','edited after reopening']) {
  test('No result on '+failure,()=>{
    let current,first,reads=0
    const store={
      save(draft) {current=draft; first??=draft;return {ok:current===first||failure!=='save'}},
      read() {
        if (current===first)return first
        reads++
        if(failure==='read error')throw Error()
        if(failure==='absent')return
        if(failure==='prior receipt')return first
        return reads===1?current:{...current,content:'different'}
      },clear() {}
    }
    const {run,advance,timed}=setup(store)
    timed(30000)
    const text=run.begin()
    run.save(text)
    run.reopen()
    advance(1000)
    assert(!run.complete(ok))
    assert.equal(run.snapshot().stage,'failed')
    assert.equal(run.snapshot().delta,null)
    assert(!run.begin())
  })
}
test('Clock boundaries and unmatched or missing generation cannot issue savings',()=>{
  for(const d of [-1,0,999,86400010,Infinity,NaN]) {
    const {run,timed}=setup()
    assert(!timed(d))
    assert.equal(run.snapshot().delta,null)
  }
  const {run,timed}=setup(undefined,()=>null)
  assert(timed(86400000))
  assert.throws(()=>run.begin())
  assert.equal(run.snapshot().delta,null)
})
test('No paid price for missing demand, excess usage or free local work. No time extrapolation.',()=>{
  for (const daily of [null,0,8,21,41,81]) {
    const p=fit(daily)
    const calc=savings({daily,planPrice:p?.free?null:p?.planPrice,setup:0,extras:0,budget:39})
    assert.equal(calc.firstCost,({8:39,21:199,41:499})[daily]??null)
    assert.equal(calc.monthlyValue,null)
    assert.equal(calc.firstNet,null)
    assert.equal(calc.stressFirstNet,null)
  }
})
test('Unknown and invalid costs stay missing. Setup, extras and budget use cents.',()=>{
  const input={daily:8,planPrice:39,extras:0.01,budget:39.01}
  for(const setup of [undefined,null,-1,0.001,Infinity,1000001]){
    assert.equal(savings({...input,setup}).firstCost,null)
  }
  const calc=savings({...input,setup:0.01})
  assert.equal(calc.budgetFits,true)
  assert.equal(calc.firstBudgetFits,false)
  assert.equal(calc.firstCost,39.02)
})
