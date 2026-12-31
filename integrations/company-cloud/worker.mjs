import {owner} from './owner.mjs'
import {operate} from './run.mjs'
export default {
 fetch(request,env){return owner(request,{OPS:env.OPS,OWNER_SHA256:env.OWNER_SHA256,SHAREX_AUD:env.SHAREX_AUD})},
 async scheduled(event,env){
   event.noRetry()
   const result=await operate(event,env)
   if(result==="failed")throw Error('ShareX scheduled job did not complete')
 }
}
