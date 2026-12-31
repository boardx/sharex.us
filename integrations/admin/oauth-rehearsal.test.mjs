// Strictly offline, no provider endpoints, sessions, tokens or production binding.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

function rehearsal() {
  const pending = new Map()
  const required = { linkedin: ['w_member_social'], wechat: ['draft', 'publish'] }
  return {
    begin(owner, provider, now) {
      if (!Object.hasOwn(required,provider) || !owner) throw Error('unsupported')
      const state = randomUUID()
      pending.set(state, {owner, provider, deadline:now+300000})
      return state
    },
    complete({state,owner,provider,grants,declined},now) {
      const row=pending.get(state)
      if(!row || row.owner!==owner || row.provider!==provider) return 'blocked'
      pending.delete(state)
      if(now>=row.deadline || declined) return 'manual'
      if(!Array.isArray(grants)||!required[provider].every(k=>grants.includes(k))) return 'missing permission'
      return 'review only'
    }
  }
}
for(const [provider,grants] of [['wechat',['draft','publish']],['linkedin',['w_member_social']]]){
 test(provider+' synthetic consent: wrong workspace, provider, replay and no auto-post',()=>{
   const flow=rehearsal()
   const ok={state:flow.begin('A',provider,0),owner:'A',provider,grants}
   assert.equal(flow.complete({...ok,owner:'B'},1),'blocked')
   assert.equal(flow.complete({...ok,provider:'other'},1),'blocked')
   assert.equal(flow.complete(ok,2),'review only')
   assert.equal(flow.complete(ok,3),'blocked')
 })
 test(provider+' synthetic refusal, expiry and insufficient permissions',()=>{
   const flow=rehearsal()
   const begin=()=>({state:flow.begin('A',provider,0),owner:'A',provider,grants})
   assert.equal(flow.complete({...begin(),declined:true},1),'manual')
   assert.equal(flow.complete(begin(),300000),'manual')
   const partial=begin()
   assert.equal(flow.complete({...partial,grants:grants.slice(1)},1),'missing permission')
   assert.equal(flow.complete(partial,2),'blocked')
 })
}
