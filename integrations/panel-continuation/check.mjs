import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const n=Number(process.argv[2])
const dir='output/panel-continuation/r'+n+'/'
const manifest=JSON.parse(read(dir+'build.json'))
const data={}
for (const [file,digest] of Object.entries(manifest.digests)){
 const buf=read('.local/panel-continuation/r'+n+'/'+file)
 assert.equal(createHash('sha256').update(buf).digest('hex'),digest)
 data[file]=buf
}
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']})
const results=[]
try{
 for(const [width,lang] of [[1320,'en'],[375,'zh']]){
  const ctx=await browser.newContext({viewport:{width,height:900},locale:'en-US',serviceWorkers:'block'})
  const errors=[],requests=[]
  await ctx.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url()),path=u.pathname.slice(6)||'index.html'
    if(u.origin!=='https://preview.invalid'||r.method()!=='GET'||u.search||!u.pathname.startsWith('/plan/')||!Object.hasOwn(data,path)){
      errors.push('non-local request')
      return route.abort()
    }
    requests.push(path)
    return route.fulfill({contentType:(path.endsWith('html')?'text/html':path.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8',body:data[path]})
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(3500)
  p.on('pageerror',e=>{console.log(e.message.slice(0,120));errors.push('script')})
  await p.goto('https://preview.invalid/plan/')
  await p.click('#'+lang)
  const en=lang==='en',l=s=>p.locator(s)
  await p.click('#explore')
  await p.waitForSelector('#draft-linkedin')
  await p.click('#quote > summary')
  const count=async s=>p.fill('#volume',String(s))
  const target=async s=>p.locator(s).evaluate(e=>e.scrollIntoView({block:'center'}))
  const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width)
  await p.waitForSelector('#sx-summary .sxCard')
  for(const [v,tier] of [[3,'Solo'],[8,'Solo'],[20,'Solo'],[21,'Team'],[40,'Team'],[41,'Agent'],[80,'Agent'],[81,null]]){
   await count(v)
   const actual=await p.innerText('#sx-summary')
   if(tier)assert(actual.includes(tier))
   else assert(!actual.includes('Agent'))
   if(v>5)assert(actual.includes(String(v-5)))
  }
  await count(0)
  assert.match(await p.innerText('#sx-summary'),/No AI needed|无需 AI/)
  await count(8)
  await p.check('#apiNeed')
  assert.match(await p.innerText('#sx-summary'),/Agent/)
  await p.uncheck('#apiNeed')
  await fits()
  let focus='#sx-summary'
  if(n>=4){
   focus='#sx-trial'
   await p.click('#sx-trial summary')
   assert.match(await p.innerText('#sx-trial output'),/21/)
   await l('#sx-trial input').first().check()
   assert.match(await p.innerText('#sx-trial output'),/1\/3/)
   await p.click('#sx-trial button')
   assert(await l('#practice').evaluate(el=>el.open))
   await count(12)
   assert.match(await p.innerText('#sx-trial output'),/0\/3.*49/)
   await count(8)
   if(n>4)await p.click('#sx-trial summary')
  }

  if(n>=5){
   focus='#sx-return'
   await p.click('#sx-return summary')
   const metric=k=>l('[data-return-result='+k+']').innerText()
   assert.match(await metric('monthlyValue'),/Unknown|未知/)
   for(const [key,val]of [['days','20'],['minutes','20'],['hourly','30']])await p.fill('[data-return='+key+']',val)
   assert.equal(await metric('monthlyValue'),'$200.00')
   assert.equal(await metric('feeMinutes'),'3.90')
   await p.fill('[data-return=minutes]','-3')
   assert.equal(await metric('monthlyValue'),'-$30.00')
   await p.fill('[data-return=minutes]','20')
   await count(28)
   assert.equal(await metric('feeMinutes'),'19.90')
   await count(8)
   if(n>6)await p.click('#sx-return summary')
  }

  if(n>=6){
    const metric=k=>l('[data-return-result='+k+']').innerText()
    if(n>6)await p.click('#sx-return summary')
    assert.match(await metric('firstNet'),/Unknown|未知/)
    for(const [key,val]of [['setup','50'],['extras','10'],['budget','60']])await p.fill('[data-return='+key+']',val)
    for(const [key,val]of [['firstCost','$99.00'],['regularCost','$49.00'],['firstNet','$101.00'],['stressFirstNet','$1.00']])assert.equal(await metric(key),val)
    assert.match(await metric('firstBudgetFits'),/No|否/)
    assert.match(await metric('budgetFits'),/Yes|是/)
    await p.check('[data-return-check=measured]')
    await p.check('#apiNeed')
    assert(!await l('[data-return-check=measured]').isChecked())
    await p.uncheck('#apiNeed')
    focus='.sx-return-results'
    if(n>6)await p.click('#sx-return summary')
  }

  if(n>=7){
   focus='#sx-review'
   await p.click('#sx-review summary')
   await p.waitForSelector('[data-review-channel=linkedin]')
   const before=await p.innerText('[data-review-channel=linkedin]')
   await p.click('[data-review-jump=linkedin]')
   await p.fill('#draft-linkedin',en?'This is an edited local example for a product update.':'这是一篇修改后的产品发布示例。')
   await p.waitForFunction(x=>document.querySelector('[data-review-channel=linkedin]').innerText!==x,before)
   assert.equal(await l('[data-review-channel]').count(),await l('.ed-grid article').count())
   await fits()
  }

  if(n>=8){
    const dl=l('[data-review-export]')
    assert(await dl.isDisabled())
    const all=l('.ed-grid article')
    for(let i=0;i<await all.count();i++){
     const item=all.nth(i)
     for(const kind of ['facts','permission'])await item.locator('[data-review='+kind+']').check()
     await item.locator('[data-editor=mark]').click()
    }
    await p.check('[data-review-confirm]')
    const [saved]=await Promise.all([p.waitForEvent('download'),dl.click()])
    const bytes=read(await saved.path())
    assert.doesNotMatch(bytes.toString(),/This is an edited|这是|https?:|@|secret|token/i)
    assert.equal(saved.suggestedFilename(),'sharex-review-checklist.json')
    const compare=async buffer=>p.setInputFiles('[data-review-file]',{name:'version.json',mimeType:'application/json',buffer})
    await compare(bytes)
    await p.getByText(/Versions match this checklist|当前版本与清单相符/).waitFor()
    await compare(Buffer.from('{}'))
    await p.getByText(/Mismatch or invalid file|版本不符或文件无效/).waitFor()
    await p.fill('#draft-linkedin',en?'Another changed post in English.':'又一次修改正文。')
    assert(await dl.isDisabled())
    assert(!await l('[data-review-confirm]').isChecked())
    focus='[data-review-confirm]'
    if(n>8)await p.click('#sx-review summary')
  }

  if(n>=9){
    focus='#sx-api'
    await p.click('#sx-api summary')
    for(const key of ['linkedin','wechat','xiaohongshu','other']){
      await p.selectOption('#sx-api select',key)
      await p.click('[data-api-run]')
      assert.match(await p.innerText('#sx-api output'),/match|相符/)
      const payload=await p.innerText('#sx-api pre')
      assert(payload.includes('"approved": false')&&payload.includes('"connection": null')&&payload.includes('channel='+key))
      assert.doesNotMatch(payload,/edited local|又一次|sxa_|Bearer/)
      await p.click('[data-api-miss]')
      assert.match(await p.innerText('#sx-api output'),/unconfirmed|无法确认/)
    }
    await p.selectOption('#sx-api select','linkedin')
    await p.click('[data-api-run]')
    if(n>=10)await p.click('#sx-api summary')
  }

  if(n===10){
    focus='#sx-decision'
    await p.click('#sx-decision summary')
    const status=()=>l('#sx-decision output').getAttribute('data-status')
    assert.equal(await status(),'budget')
    await p.click('#sx-return summary')
    await p.fill('[data-return=budget]','120')
    assert.equal(await status(),'trial')
    await p.check('[data-return-check=measured]')
    assert.equal(await status(),'pilot')
    await p.click('#sx-return summary')
    await p.check('[data-required=brands]')
    await p.check('[data-required=approval]')
    assert.equal(await status(),'gates')
    const [memo]=await Promise.all([p.waitForEvent('download'),p.click('[data-decision-download]')])
    const value=read(await memo.path(),'utf8')
    assert.doesNotMatch(value,/Another changed|又一次|https?:|@|Bearer/)
    assert.match(value,/isolation|separation|隔离/)
    assert.match(value,/\$99\.00/)
    assert.match(value,/\$49\.00/)
  }

  // STAGES
  await target(focus)
  await fits()
  await p.screenshot({path:dir+lang+'.png'})
  assert.deepEqual(requests.sort(),Object.keys(data).sort())
  assert.deepEqual(errors,[])
  results.push({width,lang,assets:requests.length,externalRequests:0,errors:0,round:n,focus})
  await ctx.close()
 }
 manifest.verified=true
 manifest.cases=results
 write(dir+'build.json',JSON.stringify(manifest,null,2))
 console.log('round',n,'en + zh passed',manifest.digest.slice(0,12))
}finally{await browser.close()}
