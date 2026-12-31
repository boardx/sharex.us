// Opens only registered static ShareX planner assets. All interaction is offline, with a built-in sample.
import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {pickCopy} from './public/copy.mjs'
const dir='output/company-cloud/'
const origin='https://sharex.us'
const allowed=['/plan/','/plan/app.js','/plan/style.css','/plan/plan.mjs','/plan/copy.mjs']
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
const cases=[]
try{
 for(const [width,lang] of [[1366,'en'],[390,'zh']]){
 const context=await browser.newContext({locale:'en-US',viewport:{width,height:940},serviceWorkers:'block',acceptDownloads:true,userAgent:'ShareXPreview'})
 const requests=[], errors=[]
 await context.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url())
   if(r.method()!=='GET'||u.origin!==origin||u.search||!allowed.includes(u.pathname)){
    errors.push('unexpected path')
    return route.abort()
   }
   requests.push(u.pathname)
   return route.continue()
 })
 const page=await context.newPage()
 page.on('pageerror',()=>errors.push('JS error'))
 page.setDefaultTimeout(12000)
 await page.goto(origin+'/plan/',{waitUntil:'load'})
 await page.waitForSelector('#generate:enabled')
 assert.equal(await page.locator('html').getAttribute('lang'),'en')
 const variant=await page.locator('html').getAttribute('data-copy')
 assert.match(variant,/^[ABC]$/)
 assert.equal(await page.getAttribute('#register','href'),'/r/6f98c362-2bfc-4da8-848e-b1e5ca1aa103')
 await context.setOffline(true)
 await page.click('#'+lang)
 assert.equal(await page.innerText('h1'),pickCopy(variant,lang).title)
 await page.screenshot({path:dir+'live-'+lang+'.png',fullPage:true})
 await page.click('#sample')
 for(const value of ['wechat','linkedin','xiaohongshu'])await page.check('input[value='+value+']')
 await page.click('#generate')
 await page.waitForSelector('#ready')
 await page.click('#quote > summary')
 await page.fill('#volume','5')
 assert.match(await page.innerText('#quoteAnswer'),/Solo · \$39/)
 await page.fill('#volume','25')
 assert.match(await page.innerText('#quoteAnswer'),/Team · \$199/)
 await page.check('#apiNeed')
 assert.match(await page.innerText('#quoteAnswer'),/Team · \$199/)
 await page.fill('#volume','0')
 assert.match(await page.innerText('#quoteAnswer'),/Solo · \$39/)
 assert.equal(await page.getAttribute('#quoteAnswer a','href'),lang==='zh'?'/agents':'/agent-api')
 assert.deepEqual(await page.locator('#tiers dt').allTextContents(),['Solo','Team','Platform'])
 assert.doesNotMatch(await page.innerText('#quote'),/\$499|仅 Agent/)
 assert.equal(await page.getAttribute('#tiers a','href'),lang==='zh'?'/?support=1&platform=1&lang=zh':'/en?support=1&platform=1')
 await page.fill('#volume','41')
 assert.equal(await page.locator('#tiers .matched').count(),0)
 await page.click('#quote > summary')
 await page.click('[data-view=calendar]')
 assert.equal(await page.locator('#content article').count(),30)
 await page.click('[data-view=drafts]')
 assert.equal(await page.locator('#content textarea').count(),4)
 await page.click('[data-select-draft=linkedin]')
 assert(await page.locator('#draft-linkedin').evaluate(el=>el.selectionStart===0&&el.selectionEnd===el.value.length&&el.value.length>0))
 await page.screenshot({path:dir+'result-'+lang+'.png',fullPage:true})
 const [download]=await Promise.all([page.waitForEvent('download'),page.click('#download')])
 const result=JSON.parse(readFileSync(await download.path(),'utf8'))
 await download.delete()
 assert.equal(result.lang,lang)
 assert.equal(result.schedule.length,30)
 assert.equal(result.drafts.length,4)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await page.click('#clear')
 assert.equal(await page.inputValue('#brief'),'')
 assert.deepEqual(errors,[])
 assert.deepEqual(requests.sort(),[...allowed].sort())
 cases.push({width,lang,variant,assets:requests.length,days:30,drafts:4,signupClicked:false,exported:true,charges:0,checkedPlans:3})
 await context.close()
 }
 writeFileSync(dir+'browser.json',JSON.stringify({at:new Date().toISOString(),cases},null,2))
 console.log(cases)
}finally{await browser.close()}
