import {WorkerEntrypoint} from 'cloudflare:workers'
import {variant} from './banner.mjs'
export {default} from './worker.mjs'
// No arguments or analytics. Single-letter merchandising decision only.
// Coalesce simultaneous cold requests without sharing any request-scoped Promise.
let cached='A',expires=0,loadingUntil=0
export class PlanHeading extends WorkerEntrypoint {
 async read(...args){
  if(args.length!==0)return 'A'
  const now=Date.now()
  if(now<expires)return cached
  if(now<loadingUntil)return 'A'
  const deadline=now+3000
  loadingUntil=deadline
  try{
    const key=await variant(this.env.OPS,now)
    if(now+60000>expires){cached=key;expires=now+60000}
    return key
  }finally{if(loadingUntil===deadline)loadingUntil=0}
 }
}
