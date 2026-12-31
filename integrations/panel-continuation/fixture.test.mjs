import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fixture,matches} from './api.mjs'
import {fit} from './fit.mjs'
import {trialPlan} from './trial.mjs'
test('R03 · no AI, trial, paid and out of range stay separate',()=>{
 assert.equal(fit(0).free,true)
 assert.equal(fit(0,true).plan,'Agent')
 assert.equal(fit(5).gap,0)
 assert.equal(fit(8).gap,3)
 assert.equal(fit(21).plan,'Team')
 assert.equal(fit(81).plan,null)
 for(const n of [null,NaN,-1,3.2])assert.equal(fit(n),null)
})
test('R04 · seven-day capacity cannot be multiplied by channel count',()=>{
 const a=trialPlan(fit(8),['website','website','linkedin'])
 assert.deepEqual(a,{count:2,checks:3,extra:2,shortfall:21})
 assert.equal(trialPlan(fit(5),['wechat']).shortfall,0)
 assert.equal(trialPlan(fit(2),[]),null)
})
test('R09 · privately saved status requires the right channel, id and campaign',()=>{
 const f=fixture()
 const {id,channel,campaign}=f.body.items[0]
 const p={id,channel,campaign,status:'draft'}
 assert(matches(f,{posts:[p]}))
 for(const key of Object.keys(p))assert(!matches(f,{posts:[{...p,[key]:'unrelated'}]}))
 assert.equal(matches(f,null),false)
 for(const channel of ['linkedin','wechat','xiaohongshu','other'])assert.equal(fixture({channel}).body.items[0].connection,null)
})

import {verdict} from './decision.mjs'
test('R10 · unverified controls, missing data or budget always prevent a positive pilot',()=>{
 const ok={firstBudgetFits:true,budgetFits:true,firstNet:80,regularNet:90,stressFirstNet:2}
 const f=fit(8)
 assert.equal(verdict(f,ok,[],true),'pilot')
 assert.equal(verdict(f,ok,[],false),'trial')
 assert.equal(verdict(f,{...ok,stressFirstNet:-4},[],true),'weak')
 assert.equal(verdict(f,{...ok,firstBudgetFits:false},[],true),'budget')
 assert.equal(verdict(f,ok,['brands'],true),'gates')
 assert.equal(verdict(fit(0),ok,[],true),'free')
 assert.equal(verdict(fit(8,true),ok,[],true),'api')
 assert.equal(verdict(fit(81),ok,[],true),'limit')
})
