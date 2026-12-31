import {chromium} from 'playwright'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir='output/panel-continuation/'
const report=process.argv[2]==='report'
const pageName=report?'report':'ShareX-preview'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
const results=[]
try{
for(const [width,lang] of [[1366,'en'],[390,'zh'],[320,'en']]){
 const errors=[],ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(4200)
 p.on('pageerror',e=>{errors.push(e.name);console.log(e.message.slice(0,100))})
 p.on('console',e=>{if(e.type()==='error'){console.log(e.text().slice(0,140));errors.push('console')}})
 await ctx.route(/^https?:/,r=>{errors.push('unexpected');return r.abort()})
 await p.goto(pathToFileURL(resolve(dir+pageName+'.html')).href)
 const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width)
 await fits()
 if(!report){
  await p.click('#'+lang)
  assert(!await p.getAttribute('#register','href'))
  await p.click('#explore')
  await p.waitForSelector('#draft-linkedin')
  await p.click('#reviewJump')
  await p.fill('#volume','8')
  assert.match(await p.innerText('#sx-summary'),/Solo/)
  await p.click('#sx-api summary')
  await p.click('[data-api-run]')
  assert.match(await p.innerText('#sx-api output'),/match|相符/)
  await fits()
  await p.click('#sx-api summary')
  for(const item of await p.locator('.ed-grid article').all()){
   for(const key of ['facts','permission'])await item.locator('[data-review='+key+']').check()
   await item.locator('[data-editor=mark]').click()
  }
  await p.click('#sx-review summary')
  await p.check('[data-review-confirm]')
  const [check]=await Promise.all([p.waitForEvent('download'),p.click('[data-review-export]')])
  assert.doesNotMatch(read(await check.path(),'utf8'),/https?:|@/)
  await p.click('#sx-review summary')
  await p.click('#sx-decision summary')
  await p.check('[data-required=approval]')
  assert.equal(await p.getAttribute('#sx-decision output','data-status'),'gates')
  await p.locator('#sx-summary').evaluate(e=>e.scrollIntoView({block:'start'}))
 }else{
  assert.equal(await p.locator('tbody tr').count(),10)
  await p.selectOption('#round','8')
  await p.selectOption('#role','1')
  assert.match(await p.innerText('#correction'),/499/)
  await p.selectOption('#round','10')
 }
 await fits()
 await p.screenshot({path:dir+pageName+'-'+width+'.png'})
 assert.deepEqual(errors,[])
 results.push({pageName,width,errors:0,requests:0})
 await ctx.close()
}
write(dir+pageName+'-checks.json',JSON.stringify(results,null,2))
console.log('offline file OK',pageName,results.length)
}finally{await browser.close()}
