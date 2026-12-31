export function trialPlan(p,channels){
 const count=new Set(channels.filter(x=>['linkedin','website','xiaohongshu','wechat'].includes(x))).size
 if(!p||!Number.isSafeInteger(p.daily)||p.daily<0||!count)return null
 const total=p.daily*7
 if(!Number.isSafeInteger(total))return null
 const checks=Math.min(3,p.daily)
 return {count,checks,extra:Math.min(p.daily,5)-checks,shortfall:Math.max(0,total-35)}
}
export function mountTrial(node,{lang,getPrice,getPlan}){
 const t=(en,zh)=>lang==='en'?en:zh
 const put=(parent,tag,text='')=>{const el=document.createElement(tag); el.textContent=text;parent.append(el);return el}
 const details=put(node,'details')
 put(details,'summary',t('What can I verify in seven days?','七天试用能验证什么？'))
 const heading=put(details,'p')
 const list=put(details,'ol')
 const result=put(details,'output')
 result.setAttribute('aria-live','polite')
 const go=put(details,'button',t('Open the three-task comparison','打开三次任务对照'))
 go.type='button'
 go.onclick=()=>{
  const element=document.getElementById('practice')
  if(!getPlan()||element.hidden)return
  element.open=true
  element.querySelector('summary').focus()
  element.scrollIntoView({block:'start'})
 }
 let previous
 return ()=>{
  const p=getPrice(),plan=getPlan()
  const schedule=trialPlan(p,(plan?.drafts??[]).map(x=>x.channel))
  const key=JSON.stringify([schedule,p.daily,p.api])
  if(previous===key)return
  previous=key
  go.hidden=!schedule||p.daily===0
  list.replaceChildren()
  if(!schedule||p.daily===0){
    heading.textContent=!plan?t('Create a draft first to build your test.','先生成草稿，再制定试用步骤。'):t('A trial comparison needs a positive daily workload.','请填写每天的 AI 请求量，至少一次。')
    result.hidden=true
    return
  }
  result.hidden=false
  heading.textContent=t('Plan for '+schedule.count+' formats. Use fictional material. This page cannot see your workspace.','验证 '+schedule.count+' 种格式。只用虚构材料，本页无法查看工作区。')
  const tasks=[
   t('Day 1 · Use up to '+schedule.checks+' AI requests for one public brief. Save privately, refresh and check the wording in Drafts.','第 1 天 · 使用最多 '+schedule.checks+' 次 AI 起草同一份公开简报。保存私稿并刷新，在草稿箱核对正文。'),
   t('Days 2–6 · Time three comparable tasks with and without workspace AI. Count edits, handoff and permission checks. Do not publish.','第 2–6 天 · 用现有流程和工作区 AI 分别完成三组同类任务，计入修改、交接和权限核对工时。无需发布。'),
   t('Day 7 · Compare time and quality. Export what you need before expiry. No card or automatic charge.','第 7 天 · 比较耗时与质量。到期前导出需要的内容。免绑卡，到期不扣款。')]
  for(const text of tasks){const label=put(put(list,'li'),'label');const box=put(label,'input');box.type='checkbox';label.append(document.createTextNode(text))}
  const draw=()=>{
    const done=list.querySelectorAll('input:checked').length
    result.textContent=t('Self-check '+done+'/3 · '+schedule.shortfall+' requests outside a seven-day trial at this pace.','个人自查 '+done+'/3 · 按此用量，七天试用共缺 '+schedule.shortfall+' 次。')+(p.api?t(' Confirm API access separately.','另行核实 API 授权。'):'')+t(' Checks stay in this tab.',' 仅本页有效。')
  }
  list.oninput=draw
  draw()
 }
}
