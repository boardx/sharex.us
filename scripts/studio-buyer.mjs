// Test only. No listening socket, real gateway, credentials or external requests.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
const pageSource=readFileSync(new URL('../test/fixtures/studio-buyer/index.html',import.meta.url),'utf8')
const fixture='LinkedIn\nPlans changed? Choose a new appointment on the booking page, without an email exchange.\n\n微信公众号\n临时有事，预约怎么改？\n打开预约页，选择新的空闲时段，确认即可完成改期。'
import {store,ttl} from '../test/fixtures/studio-buyer/orders.mjs'
const catalog={launch:fixture, followup:'LinkedIn\nCheck your appointment time in one tap.\n微信公众号\n预约提醒：打开预约页查看时间。'}
const proof={event:'evt1',order:'launch',owner:'buyer-A',currency:'usd',cents:2500,status:'paid',scope:'merchant'}
test('synthetic buyer: membership, wrong amount, currency or buyer never unlock content',()=>{
 const s=store(catalog)
 for(const change of [{order:'followup'},{event:''},{owner:'buyer-B'},{status:'pending'},{cents:2499},{currency:'eur'},{scope:'platform'}])assert.equal(s.accept('buyer-A','launch',{...proof,...change}),false)
 assert.deepEqual(s.receipt('buyer-A','launch'),{state:'unpaid'})
 assert.ok(s.accept('buyer-A','launch',proof))
 assert.equal(s.accept('buyer-A','launch',proof),false)
 assert.deepEqual(s.receipt('buyer-B','launch'),{state:'unpaid'})
 assert.equal(s.size(),1)
})
test('independent grants: exact expiry, replay, explicit renewal and final revocation',()=>{
 let time=0
 const s=store(catalog,()=>time)
 const add=(p)=>s.accept('buyer-A',p.order,p)
 const get=()=>s.receipt('buyer-A','launch')
 assert.ok(add(proof))
 time=ttl-1
 assert.equal(get().text,fixture)
 assert.equal(add({...proof,order:'followup'}),false)
 assert.ok(add({...proof,order:'followup',event:'evt2'}))
 assert.equal(s.renew('buyer-A','launch'),false)
 time=ttl
 assert.deepEqual(get(),{state:'expired'})
 assert.equal(add({...proof,event:'late'}),false)
 assert.equal(s.renew('buyer-B','launch'),false)
 assert.ok(s.renew('buyer-A','launch'))
 assert.equal(get().text,fixture)
 assert.ok(s.revoke('buyer-A','launch'))
 assert.equal(add(proof),false)
 assert.equal(s.renew('buyer-A','launch'),false)
 assert.deepEqual(get(),{state:'revoked'})
 assert.equal(s.receipt('buyer-A','followup').text,catalog.followup)
 assert.equal(s.size(),2)
})
test('mobile order, cancel, simulated payment, lost response, access isolation and file readback',async t=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
 t.after(()=>browser.close())
 let time=Date.UTC(2026,11,28)
 const s=store(catalog,()=>time)
 let charges=0, interrupt=false
 let release
 const paused=new Promise(resolve=>{release=resolve})
 async function open(owner,lost=false){
   const page=await browser.newPage({viewport:{width:375,height:812},serviceWorkers:'block'})
   page.setDefaultTimeout(5000)
   await page.route('**/*',async route=>{
    const req=route.request()
    const url=new URL(req.url())
    if(url.origin!=='https://studio.invalid')return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:pageSource})
    const order=url.searchParams.get('order')
    if(!Object.hasOwn(catalog,order))return route.fulfill({status:404})
    if(url.pathname==='/simulate'&&req.method()==='POST'){
      if(s.accept(owner,order,{...proof,owner,order,event:owner+order}))charges++
      if(lost)return route.abort()
      return route.fulfill({json:{ok:true}})
    }
    if(url.pathname==='/receipt'&&req.method()==='GET'){
      if(interrupt){
        interrupt=false
        await paused
        return route.abort()
      }
      return route.fulfill({json:s.receipt(owner,order)})
    }
    return route.abort()
   })
   await page.goto('https://studio.invalid/')
   await page.getByText(/未确认付款/).waitFor()
   return page
 }
 const a=await open('buyer-A')
 const b=await open('buyer-B',true)
 await a.getByRole('button',{name:'核对订单'}).click()
 await a.getByText('取消',{exact:true}).click()
 assert.equal(charges,0)
 assert.equal(await a.locator('#copy').textContent(),'')
 for(const page of [a,b]){
   await page.getByRole('button',{name:'核对订单'}).click()
   await page.getByText('模拟支付 US$25').click()
   if(page===b){
     await b.getByText(/状态待核/).waitFor()
     assert.ok(await b.locator('#pay').isHidden())
     await b.getByRole('button',{name:'查询交付状态'}).click()
   }
   await page.getByText('文案包已交付').waitFor()
   assert.equal(await page.locator('#copy').textContent(),fixture)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   if(page===a){
     await b.getByRole('button',{name:'查询交付状态'}).click()
     assert.equal(await b.locator('#copy').textContent(),'')
     await a.screenshot({path:'output/buyer-lifecycle/delivery.png',fullPage:true})
     const file=a.waitForEvent('download')
     await a.getByText('下载双语文案').click()
     assert.equal(readFileSync(await (await file).path(),'utf8'),fixture)
   }
   await page.reload()
   await page.getByText('文案包已交付').waitFor()
 }
 assert.equal(charges,2)
 time+=1000
 const select=async id=>a.locator('#order').selectOption(id)
 await select('followup')
 await a.getByRole('button',{name:'核对订单'}).click()
 await a.getByText('模拟支付 US$25').click()
 await a.getByText('文案包已交付').waitFor()
 assert.equal(await a.locator('#copy').textContent(),catalog.followup)
 await select('launch')
 await a.getByText('文案包已交付').waitFor()
 const deny=async reason=>{
   await a.locator('#download').click()
   await a.getByText(reason).waitFor()
   assert.equal(await a.locator('#copy').textContent(),'')
   for(const id of ['review','pay','download'])assert.ok(await a.locator('#'+id).isHidden())
 }
 time+=ttl-1000
 await deny(/领取已过期/)
 assert.ok(s.renew('buyer-A','launch'))
 await a.locator('#refresh').click()
 await a.getByText('文案包已交付').waitFor()
 assert.ok(s.revoke('buyer-A','launch'))
 await deny(/领取已撤销/)
 await a.screenshot({path:'output/buyer-lifecycle/revoked.png',fullPage:true})
 await select('followup')
 await a.getByText('文案包已交付').waitFor()
 assert.equal(await a.locator('#copy').textContent(),catalog.followup)
 interrupt=true
 const started=a.waitForRequest(r=>r.url().endsWith('/receipt?order=followup'))
 await a.locator('#download').click()
 await started
 assert.ok(await a.locator('#order').isDisabled())
 assert.equal(await a.locator('#copy').textContent(),'')
 release()
 await a.getByText(/状态待核/).waitFor()
 assert.ok(await a.locator('#review').isHidden())
 assert.ok(await a.locator('#download').isHidden())
 await a.locator('#refresh').click()
 await a.getByText('文案包已交付').waitFor()
 assert.equal(await a.locator('#copy').textContent(),catalog.followup)
 assert.equal(charges,3)
})
