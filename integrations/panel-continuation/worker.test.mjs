// Only in-memory fixtures. The mock auth values never leave this process or appear in evidence.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import worker from '../../.local/ops/first-draft/src/index.ts'
import {fixture,matches} from './api.mjs'
function database(t){
 const sqlite=new DatabaseSync(':memory:')
 t.after(()=>sqlite.close())
 for(const f of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+f,'utf8'))
 return {prepare(query){
  const s=sqlite.prepare(query)
  let args=[]
  return {bind(...a){args=a;return this},async first(key){const row=s.get(...args);return (key?row?.[key]:row)??null},async all(){return {results:s.all(...args)}},run(){return {meta:{changes:s.run(...args).changes}}}}
 },async batch(ss){sqlite.exec('BEGIN');try{const r=ss.map(s=>s.run());sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}}
}
for(const channel of ['linkedin','wechat','xiaohongshu','other']) test('R09 · fixture to Worker and back · '+channel,async t=>{
 const env={DB:database(t),VAULT_KEY:randomBytes(32).toString('base64')}
 const prev=globalThis.fetch
 let outbound=0
 globalThis.fetch=()=>{outbound++;throw Error('outbound blocked')}
 t.after(()=>globalThis.fetch=prev)
 async function request(path,auth,body,expected=200){
  const req=new Request('https://worker.invalid'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},body:body?JSON.stringify(body):undefined})
  const response=await worker.fetch(req,env)
  assert.equal(response.status,expected,path)
  return response.json()
 }
 const user=await request('/api/signup',null,{name:'Example',consent:true,plan:'Solo',prompt:'Demo only',audience:'Founders',goal:'Trial',destination:''})
 const key=async scope=>(await request('/api/keys',user.token,{scope,name:'Local rehearsal'})).token
 const draft=await key('draft'),report=await key('report')
 const ex=fixture({channel})
 assert(!matches(ex,await request(ex.query,report)))
 await request(ex.path,draft,ex.body)
 const back=await request(ex.query,report)
 assert.equal(back.posts.length,1)
 assert(matches(ex,back))
 assert(!('content' in back.posts[0]))
 const state=await request('/api/state',user.token)
 assert.equal(state.posts.length,1)
 assert.equal(state.posts[0].connection,null)
 assert.equal(state.posts[0].content,ex.body.items[0].content)
 assert.equal(state.posts[0].status,'draft')
 assert.equal(outbound,0)
})
