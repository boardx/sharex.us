import {savings} from './return.mjs'
const requirements=[
 ['brands','Isolated client workspaces','多客户工作区隔离','Prove separation on two test workspaces before adding client material.','先以两个合成工作区独立验证隔离，再考虑客户资料。'],
 ['approval','Required team approval and an audit trail','组织审批与可追溯审计','Confirm who can approve and test edits after sign-off. A checklist is only a self-check.','确认谁能批准，并核对签批后改稿的行为。个人清单只用于自查。'],
 ['sync','A shared live calendar','实时团队日历','Validate a reschedule on two devices. Calendar exports do not prove sync.','用两台设备核验改期。导出日历无法证明实时同步。'],
 ['attribution','Verified acquisition and retention','可验证的获客与留存','Reconcile a source, a unique customer and a return visit. A click alone proves none of these.','分别核对来源、去重客户和后续回访。点击不能证明成交或留存。'],
 ['privacy','Handling confidential inputs','处理保密资料','Use fictional inputs until privacy controls and retention are confirmed.','数据保护与保留期限未核实前，只使用虚构材料。']
]
export function verdict(price,r,required,measured){
 if(price.daily===null)return 'missing'
 if(required.length)return 'gates'
 if(price.free)return 'free'
 if(!price.plan)return 'limit'
 if(r.firstBudgetFits===false||r.budgetFits===false)return 'budget'
 if(price.api)return 'api'
 if(r.firstNet===null||r.firstBudgetFits===null||!measured)return 'trial'
 if(r.firstNet<=0||r.regularNet<=0||r.stressFirstNet<=0)return 'weak'
 return 'pilot'
}
export function mountDecision(node,{lang,getPrice}){
 const en=lang==='en'
 const t=(a,b)=>en?a:b
 const a=(parent,tag,text)=>{const item=document.createElement(tag);item.textContent=text||'';parent.append(item);return item}
 const d=a(node,'details')
 a(d,'summary',t('What would stop me from buying?','哪些要求会影响购买？'))
 a(d,'p',t('Mark only requirements that would rule out a purchase. None of these controls are verified by this planner.','只勾选购买的必要条件。规划器不能核实这些控制措施。'))
 const boxes=requirements.map(([key,x,y])=>{
  const label=a(d,'label')
  const input=a(label,'input')
  input.type='checkbox'
  input.dataset.required=key
  label.append(t(x,y))
  return input
 })
 const message=a(d,'output')
 const list=a(d,'ul')
 const dl=a(d,'button',t('Download decision notes','下载决策摘要'))
 dl.type='button'
 dl.dataset.decisionDownload=''
 a(d,'p',t('This file includes your cost estimates and selected requirements. Keep it private. It does not include post text, names or links.','文件只含估算和所选条件，不含正文、姓名或链接。请妥善保存。'))
 const quotes={
  missing:t('Enter daily AI demand first.','请先填写每日 AI 需求量。'),
  gates:t('Hold the purchase until your requirements are independently verified.','暂缓购买，先独立验证所需能力。'),
  free:t('Keep using the free planner for local drafts.','本地起草可继续免费使用。'),
  limit:t('No listed tier covers this daily workload.','当前档位无法覆盖每日用量。'),
  budget:t('Do not commit yet. First-month or recurring costs exceed your limit.','首月或后续投入超预算，建议暂缓购买。'),
  api:t('Verify draft and report access separately before subscribing. A simulation cannot prove entitlement.','付费前分别验证私稿写入和报表回读权限。模拟演练不能代替授权。'),
  trial:t('Measure the same task during a trial. Check the setup cost and spending limit.','先在试用期给同一任务计时，并核实接入成本和预算。'),
  weak:t('The projected benefit is fragile. Repeat the comparison before buying.','预计收益不稳，购买前请再做一次对照。'),
  pilot:t('Your estimates support a limited pilot. Verify quality and access before committing.','根据自填数据可考虑小范围试点。订阅前仍需核实质量和权限。')
 }
 function draw(){
  const price=getPrice()
  const chosen=requirements.filter((_,i)=>boxes[i].checked)
  const costs={daily:price.daily,planPrice:price.free?null:price.planPrice}
  const parent=node.parentElement.querySelector('#sx-return')
  for(const item of parent.querySelectorAll('[data-return]'))costs[item.dataset.return]=item.value&&item.validity.valid?item.valueAsNumber:null
  const measured=parent.querySelector('[data-return-check]').checked
  const r=savings(costs)
  const k=verdict(price,r,chosen,measured)
  message.textContent=quotes[k]
  message.dataset.status=k
  list.replaceChildren()
  if(!price.free&&price.plan)a(list,'li',t('Volume only · ','仅按用量匹配 · ')+price.plan+' · $'+price.planPrice+t('/month',' / 月'))
  for(const row of chosen)a(list,'li',t(row[3],row[4]))
  if(price.api&&k!=='api')a(list,'li',quotes.api)
  const money=n=>n===null?t('unknown','未知'):'$'+n.toFixed(2)
  const memo=[t('Offline scenario · Historical pricing · No purchase','离线模拟 · 历史报价 · 未购买'),quotes[k],...Array.from(list.children,x=>x.textContent),t('First month · ','首月成本 · ')+money(r.firstCost),t('Ongoing · ','后续成本 · ')+money(r.regularCost),t('Time value per month · ','每月省时价值 · ')+money(r.monthlyValue),t('First-month net value at half savings · ','节省减半时首月净值 · ')+money(r.stressFirstNet),t('Manual timing declared · ','自报已计时 · ')+(measured?t('yes','是'):t('no','否')),t('Recheck current prices and access. Estimates are not revenue.','购买前另行核对现价与权限。估算不计收入。')]
  return memo.join('\n')
 }
 for(const input of boxes)input.onchange=draw
 node.parentElement.querySelector('#sx-return').addEventListener('input',draw)
 dl.onclick=()=>{
    const url=URL.createObjectURL(new Blob([draw()],{type:'text/plain;charset=utf-8'}))
    const anchor=document.createElement('a')
    anchor.href=url;anchor.download='sharex-decision.txt'
    try{anchor.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
 }
 return draw
}
