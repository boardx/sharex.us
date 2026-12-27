import {authorize,projects,modules} from './sdk.mjs'
const headers={'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const reply=(status,data={error:'denied'})=>Response.json(data,{status,headers})
// Project-specific deployment only. Bind the application and lookup at trusted composition time.
// No central identity inheritance. Adapter is intentionally read only.
export function projectWorker(project,lookup,read){
 return {async fetch(request,env,ctx){
 try{
 if(!projects.includes(project)||!ctx?.access?.getIdentity||!env?.ADMIN_EMAIL)return reply(403)
 const identity=await ctx.access.getIdentity()
 if(typeof identity?.email!=='string'||!identity.email||identity.email.toLowerCase()!==env.ADMIN_EMAIL.toLowerCase())return reply(403)
 const actor=await lookup(project,identity)
 const url=new URL(request.url)
 if(request.method!=='GET'||url.search)return reply(403)
 const area=modules.find(k=>url.pathname==='/admin/api/'+k)
 authorize(actor,project,area)
 const row=await read(project,area,actor)
 if(row?.project_id!==project||row.area!==area||!['unknown','redacted','verified'].includes(row.state))return reply(403)
 const count=row.count
 if(count!==null&&(!Number.isSafeInteger(count)||count<0))return reply(403)
 return reply(200,{v:1,project_id:project,area,state:row.state,count:row.state==='verified'?count:null})
 }catch{return reply(403)}
 }}
}
