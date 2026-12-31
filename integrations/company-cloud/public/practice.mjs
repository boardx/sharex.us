// Self-reported practice runs. Never open or observe a workspace or another tab.
// Persist only completed durations in the optional private download, never timestamps or approval.
const duration = n => Number.isSafeInteger(n) && n>0 && n<=86400 ? n : null
export function practiceRows(data) {
 return Array.from({length:3},(_,i)=>({usual:duration(data?.[i]?.usual),trial:duration(data?.[i]?.trial)}))
}
const active=new WeakMap()
export function mountPractice(box,plan,{lang,changed,apply}){
 box.hidden=!plan
 box.replaceChildren()
 if(!plan){box.open=false;return}
 const t=(en,zh)=>lang==='zh'?zh:en
 let state=active.get(plan)
 if(!state){
  state={clock:null,matched:false}
  active.set(plan,state)
  plan.practice=practiceRows(plan.practice)
 }
 const el=(where,tag,label='')=>{const node=document.createElement(tag);node.textContent=label;where.append(node);return node}
 el(box,'summary',t('Is the workspace faster? Time three drafts','工作区能省多少时间？对照三次起草'))
 el(box,'p',t('Use the same public brief and channel twice. First write, review, save and reopen a draft as usual. Then use workspace AI in the trial to do the same. Include copying and corrections. Alternate which method goes first.','同一份公开简介、同一渠道，分别用原流程和试用工作区 AI 完成起草、核对、保存、重新打开。把复制和返工时间也算上，每组轮换先后顺序。'))
 el(box,'p',t('Leave this page open. In the trial use private drafts only. No publishing or social account required. Enter whole seconds or use the timer. It counts breaks until you stop it.','请保留此页面。试用时只保存私密草稿，无需发布或绑定社交账号。可直接填整数秒，或点击计时再切换标签页；直到停止前，离开页面的时间也计入。'))
 const trial=el(box,'button',t('Find the free trial ↓','查看免费试用入口 ↓'))
 trial.onclick=()=>document.getElementById('register').focus()
 const grid=el(box,'div')
 grid.className='pairGrid'
 const fields=[]
 const number=(n)=>Math.round(n*100)/100
 for(const [idx,row] of plan.practice.entries()){
  const group=el(grid,'fieldset')
  el(group,'legend',t('Draft ','草稿 ')+(idx+1))
  for(const k of ['usual','trial']){
   const label=t(k==='usual'?'Usual · seconds':'Trial · seconds',k==='usual'?'原流程 · 秒':'试用 · 秒')
   const line=el(group,'div')
   const field=el(line,'label',label)
   const input=el(field,'input')
   input.dataset.pair=k+'-'+idx
   input.type='number';input.min=1;input.max=86400;input.step=1;input.inputMode='numeric';input.autocomplete='off'
   input.placeholder='—'
   input.value=row[k]??''
   const button=el(line,'button')
   fields.push({button,input,k,idx,label})
   button.onclick=()=>{
    const clock=state.clock
    if(clock){
     if(clock.idx!==idx||clock.k!==k)return
     const seconds=duration(Math.round((Date.now()-clock.start)/1000))
     state.clock=null
     if(!seconds){paint();summary.textContent=t('Outside 1–86,400 seconds. Try again.','需在 1 到 86400 秒之间，请重新计时。');return}
     input.value=seconds
     input.dispatchEvent(new Event('input'))
    }else{
     state.clock={idx,k,start:Date.now()}
     paint()
    }
   }
   input.oninput=()=>{
    row[k]=duration(input.valueAsNumber)
    input.setAttribute('aria-invalid',String(input.validity.badInput||!!input.value&&row[k]===null))
    state.matched=false
    match.checked=false
    paint()
    changed()
   }
  }
 }
 const confirmation=el(box,'label')
 const match=el(confirmation,'input')
 match.type='checkbox';match.id='sameQuality'
 match.checked=state.matched
 confirmation.append(t(' I reopened the private drafts and checked that the quality and scope match.',' 我已重新打开私密草稿，核实任务范围和交付质量一致。'))
 const summary=el(box,'p')
 summary.setAttribute('role','status')
 const use=el(box,'button',t('Use averages in the cost comparison','把平均耗时带入套餐测算'))
 use.id='useTiming'
 el(box,'p',t('Your own small sample, not verified by ShareX. The private JSON retains seconds only. Reconfirm quality after reopening.','仅供个人复盘，ShareX 未验证结果。下载的私密计划仅保存计时秒数，重新打开时需再次核对质量。'))
 const complete=()=>plan.practice.filter(r=>r.usual&&r.trial)
 const mean=k=>number(complete().reduce((s,r)=>s+r[k],0)/180)
 function paint(){
  for(const {button,input,k,idx,label} of fields){
   const running=state.clock?.k===k&&state.clock.idx===idx
   button.textContent=running?t('Stop','停止'):t('Time','计时')
   button.setAttribute('aria-label',(idx+1)+' · '+label+' · '+button.textContent)
   button.disabled=!!state.clock&&!running
   input.disabled=running
  }
  const n=complete().length
  match.disabled=n<3||!!state.clock
  use.disabled=match.disabled||!state.matched
  summary.textContent=state.clock?t('Timing now. Stop the timer here when you finish.','计时中。完成后请回到本页停止计时。'):n<3?n+t('/3 complete · Enter 1–86,400 seconds for both methods.','/3 组已完成，每格填写 1 至 86400 秒。'):!state.matched?t('Check the quality before comparing cost.','请先核对质量，再比较成本。'):t('Average minutes per draft · Usual ','每稿平均分钟数 · 原流程 ')+mean('usual')+t(' · Trial ',' · 试用 ')+mean('trial')
 }
 match.onchange=()=>{state.matched=match.checked;paint()}
 use.onclick=()=>{if(!use.disabled)apply(mean('usual'),mean('trial'))}
 paint()
}
