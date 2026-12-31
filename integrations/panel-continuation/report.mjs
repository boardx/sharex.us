import {readFileSync as read,readdirSync as ls,writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {fit} from './fit.mjs'
const root='output/panel-continuation/',src='integrations/panel-continuation/',meter='.local/panel-continuation/usage/'
const json=f=>JSON.parse(read(f))
const hash=(d,e='hex')=>createHash('sha256').update(d).digest(e)
const prior=json('output/experience/evidence.json').review
const roles=json(src+'roles.json'),stages=json(src+'specs.json')
const ledger=ls(meter).filter(f=>f.endsWith('.json')).map(f=>json(meter+f))
const loads=[12,8,4,30,12,38,3,28,22,15]
const fixed={
 '5/5':'该岗位每天 12 次，Solo 上限 20 次。付费档用量不足这一说法与样例不符，跨团队同步仍未核实。',
 '8/1':'499 美元低于 500 美元上限，余量为 1 美元。超预算的理由不成立，接入和其他成本仍需单独核实。',
 '8/4':'免费规划器不调用 AI。每日 5 次属于试用工作区，并非免费规划器的额度。',
 '10/2':'该角色要求双语内容与省时，未把 API 写成硬要求。不能以 API 价格直接否决 Solo。',
 '10/9':'每天 22 次超出试用上限 5 次。可分开验证编辑质量和用量上限，不可用增加成员绕过限制。'
}
const summaries=[]
const rows=[]
for(let r=1;r<=10;r++){
 const release=r>=3?json(root+'r'+r+'/build.json'):null
 const title=r<3?['初始体验','前一批产品改进后'][r-1]:stages[r-3].title
 const counts={buy:0,trial:0,free:0,reject:0}
 if(release){
   assert.equal(release.inputs,hash(JSON.stringify(stages.slice(0,r-2))))
   assert(release.verified&&release.cases.length===2&&release.cases.every(x=>!x.errors&&!x.externalRequests))
 }
 for(let i=1;i<=10;i++){
   const file=r<3?'output/experience/panel/'+(r===1?'before':'after')+'-'+i+'.json':root+'r'+r+'/buyer-'+i+'.json'
   const buyer=json(file)
   const role=roles[i-1]
   assert(buyer.simulation&&buyer.model==='qwen4-max'&&role.role===buyer.role)
   if(release){
     assert(buyer.round===r&&buyer.id===i&&buyer.build===release.digest)
     const entry=ledger.find(x=>x.id===i&&x.round===r&&x.digest===buyer.digest&&x.usage?.output===buyer.usage.output)
     assert(entry&&entry.usage.input===buyer.usage.input)
   }else assert.equal(role.task,buyer.task)
   const answer=buyer.response
   assert(Object.hasOwn(counts,answer.decision))
   counts[answer.decision]++
   const price=fit(loads[i-1],i===1)
   const note=[]
   if(r===2)note.push(prior.results[i-1].assessment)
   if(fixed[r+'/'+i])note.push(fixed[r+'/'+i])
   if(i===7&&answer.decision==='free')note.push('免费模式可手工处理本地稿件。若仍需要每天 3 次 AI，该选择没有满足原工作量。')
   if(i===1)note.push('只有该角色明确以 API 为必要条件。本地模拟试用已验证私稿与报表接口，未验证其实际发布系统。')
   if(answer.decision==='trial'&&price.gap)note.push('试用可抽查流程，无法验证每日满负荷。')
   rows.push({round:r,id:i,role:role.role,task:role.task,price,model:buyer.model,answer,notes:note,when:buyer.asOf,source:file,receipt:hash(read(file))})
 }
 summaries.push({r,title,scope:r>=3?stages[r-3].scope:'前两轮原始记录，保留旧评审口径。',counts,build:release?.digest??null})
}
assert.equal(new Set(summaries.slice(2).map(s=>s.build)).size,8)
const total=t=>summaries.slice(2).reduce((n,x)=>n+x.counts[t],0)
const cap=14+ledger.length*.25
assert(cap<=50 && ledger.every(x=>x.ceilingCny===.25&&x.usage))
const usage=ledger.reduce((n,x)=>[n[0]+x.usage.input,n[1]+x.usage.output],[0,0])
const cost={model:'qwen4-max',newCalls:ledger.length,accepted:80,incompleteFormats:ledger.length-80,inputs:usage[0],outputs:usage[1],estimateCny:(usage[0]*10+usage[1]*30)/1e6,priorValidCny:prior.validEstimateCny,priorUpperCny:14,reservedTotalCny:cap,capCny:50,invoiceCny:null,rate:'https://help.aliyun.com/zh/model-studio/qwen4-max'}
const data={simulation:true,scope:'ShareX · planning candidate · B09 / B13 / B14 / B15',base:'f6ade797-25ca-4ad8-896a-2d0a57123d24',deployment:false,productionConversion:null,realPurchases:null,preview:hash(read(root+'ShareX-preview.html')),cost,summaries,rows}
write(root+'evidence.json',JSON.stringify(data,null,2))
const totalled=[total('buy'),total('trial'),total('free'),total('reject')]
console.log('R03–R10',totalled,cost)
const escape=s=>s.replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
const app=`const data=${escape(JSON.stringify(data))}
const $=id=>document.getElementById(id)
const labels={trial:'先试用',free:'继续免费',reject:'拒绝',buy:'立即购买'}
function draw(){
 const r=Number($('round').value),id=Number($('role').value)
 const x=data.rows.find(v=>v.round===r&&v.id===id)
 const show=(key,value)=>$(key).textContent=value
 show('task',x.task)
 show('change',data.summaries[r-1].scope)
 show('result',labels[x.answer.decision])
 show('facts','需求 '+x.price.daily+' 次 / 日　·　试用缺口 '+x.price.gap+' 次 / 日　·　按历史报价匹配 '+x.price.plan+' $'+x.price.planPrice+' / 月')
 for(const k of ['reason','gap','test','revisit'])show(k,x.answer[k])
 show('correction',x.notes.join(' ')||'用量匹配不能替代权限、流程或实际价值证明。上述发言仅代表虚构岗位的模型输出。')
 show('source','R'+r+' · '+x.when+' · '+x.receipt.slice(0,12))
 $('timeline').replaceChildren()
 for (const other of data.rows.filter(y=>y.id===id)){
  const b=document.createElement('button')
  b.type='button'
  b.textContent=other.round+' '+labels[other.answer.decision]
  b.setAttribute('aria-pressed',String(other.round===r))
  b.onclick=()=>{$('round').value=other.round;draw()}
  $('timeline').append(b)
 }
 for(const b of document.querySelectorAll('[data-round]'))b.setAttribute('aria-pressed',String(Number(b.dataset.round)===r))
}
$('role').onchange=draw
$('round').onchange=draw
for(const b of document.querySelectorAll('[data-round]'))b.onclick=()=>{$('round').value=b.dataset.round;draw();$('detail').scrollIntoView()}
draw()`
const css=`*{box-sizing:border-box}body{margin:0;background:#f7f7fc;color:#1e1b38;font:16px/1.67 system-ui,sans-serif}main{max-width:1080px;margin:auto;padding:22px 26px 70px}header,.buttons,.line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}header{border-bottom:1px solid #dcdbe8;padding-bottom:12px}header b{font-size:26px;letter-spacing:-.05em;color:#5133cb}small{font-size:13px;color:#625f7c}h1,h2,h3{line-height:1.25;letter-spacing:-.035em;text-wrap:balance}h1{font-size:clamp(31px,4.6vw,52px);margin:30px 0 13px}h2{font-size:23px;margin:0 0 10px}h3{font-size:16px;margin:15px 0 3px}a,button{color:#4d34b4}p{margin:4px 0 10px;color:#524e6e}section,.tile{border:1px solid #dfdfe9;border-radius:19px;background:white;padding:26px;margin-top:21px}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.tile{font-size:14px;padding:16px 20px}.tile b{display:block;font-size:36px;line-height:1.25;font-variant-numeric:tabular-nums}.tile:first-child{color:white;background:#302952}.tile:nth-child(2){background:#edebff;color:#4732ad}.tile:last-child{background:#ffefea;color:#943620}.buttons{justify-content:flex-start}.buttons a{display:block;font-weight:600;background:#5336c6;color:white;border-radius:10px;padding:10px 16px;text-decoration:none}.buttons a+a{background:#eae8ff;color:#4b32ac}table{width:100%;border-collapse:collapse;font-size:14px;margin-bottom:10px}th,td{font-variant-numeric:tabular-nums;padding:8px 4px;text-align:center;border-bottom:1px solid #ebeaf2}th:first-child,td:first-child{text-align:left;width:42%}button,select{font:inherit;font-size:14px;padding:7px 10px;background:white;border:1px solid #d9d6ee;border-radius:8px;max-width:100%;cursor:pointer}button:hover,button[aria-pressed=true]{background:#ebe7ff;border-color:#735bd2}td button{text-align:left;color:#33235c;font-weight:600;border-color:transparent}tr:nth-child(2){border-bottom:2px solid #bab3d7}tr:last-child{background:#f4f2ff}.track{display:flex;width:100%;height:9px;border-radius:5px;overflow:hidden;background:#f8f7fb}.track i{display:block;flex:1}.trial{background:#7158d5}.free{background:#c7c4d9}.reject{background:#e9936e}.buy{background:#009c80}#timeline{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:18px}#timeline button{font-size:12px;padding:5px 9px}.filters{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0}label{min-width:0}select{margin-top:4px;display:block;width:100%;font-size:16px}#detail{scroll-margin-top:10px}.seal{border-radius:9px;color:#4e32a6;background:#eeebff;padding:5px 12px}.note{border-radius:12px;background:#fff5e4;padding:13px 17px;margin:16px 0}.note p{color:#724c22}.note h3{margin-top:0}#facts{background:#f2f0ff;padding:12px;border-radius:10px;color:#382781;font-size:14px}#source{overflow-wrap:anywhere}footer{padding:20px 0;font-size:13px}li{margin-bottom:10px}ul{padding-left:20px}strong{color:#312557}@media(max-width:690px){main{padding:18px 13px 45px}.cards{grid-template-columns:repeat(2,1fr);gap:7px;margin-top:16px}.tile{margin:0;padding:14px}.tile b{font-size:28px}section{padding:18px 14px}.filters{grid-template-columns:1fr}th,td{font-size:13px;padding:8px 2px}td button{font-size:12px;padding:3px;line-height:1.45}.track,td:last-child,th:last-child{display:none}th:first-child{width:38%}.buttons a{font-size:14px}body{font-size:15px}}`
const opts=arr=>arr.map((s,i)=>'<option value="'+(i+1)+'">'+s+'</option>').join('')
const table=summaries.map(({r,title,counts:c})=>`<tr><td><button data-round="${r}">${String(r).padStart(2,'0')}　${title}</button></td><td>${c.buy}</td><td>${c.trial}</td><td>${c.free}</td><td>${c.reject}</td><td><div class="track">${Object.entries(c).map(([k,n])=>('<i class="'+k+'"></i>').repeat(n)).join('')}</div></td></tr>`).join('')
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash(app,'base64')}'; style-src 'sha256-${hash(css,'base64')}'; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>ShareX · 模拟买方评审</title><style>${css}</style><main>
<header><b>ShareX</b><small>模拟购买评审　 /　 QWEN4-MAX　 /　 2026.12.30</small></header>
<h1>为何愿意试用却不买？</h1>
<p>第 10 轮，七个模拟角色愿意试用。没有角色选择立即购买。个人工作室要求看见省时证据，企业交付与安全岗位需要能独立复核的权限与审计机制。</p>
<div class="buttons"><a href="ShareX-preview.html">打开离线产品</a><a href="#detail">查看角色原话</a></div>
<div class="cards">${['立即购买','先试用','继续免费','拒绝'].map((x,i)=>'<div class="tile"><b>'+[0,7,1,2][i]+' / 10</b>'+x+'　·　第 10 轮</div>').join('')}</div>
<section><h2>每轮的十个选择</h2><p>点选轮次查看对应的评价。本次补做第 3–10 轮，合计 ${totalled[1]} 次试用、${totalled[2]} 次继续免费、${totalled[3]} 次拒绝、${totalled[0]} 次立即购买。重复情景不计为独立客户。</p>
<table><thead><tr><th>轮次与变化</th><th>购买</th><th>试用</th><th>免费</th><th>拒绝</th><th>选择分布</th></tr></thead><tbody>${table}</tbody></table>
<small>前两轮沿用原始结果。第 3 轮起补充了产品事实和约束，评审提示也有变化。相邻结果可能受模型波动影响，不能据此推断某项功能提升了实际转化。</small></section>
<section id="detail"><div class="line"><h2>模拟角色与原始意见</h2><b class="seal" id="result"></b></div>
<div class="filters"><label>轮次<select id="round">${opts(summaries.map(x=>x.r+' · '+x.title)).replace('value="10"','value="10" selected')}</select></label>
<label>模拟角色<select id="role">${opts(roles.map(x=>x.role)).replace('value="2"','value="2" selected')}</select></label></div>
<div id="timeline"></div><h3>模拟需求</h3><p id="task"></p><p id="facts"></p><h3>本轮新增</h3><p id="change"></p><h3>决定理由</h3><p id="reason"></p><h3>最关键的顾虑</h3><p id="gap"></p><h3>什么可能改变选择</h3><p id="test"></p><h3>再次使用的动机</h3><p id="revisit"></p>
<div class="note"><h3>事实核对</h3><p id="correction"></p></div><small id="source"></small></section>
<section><h2>最接近首单的验证</h2><p><strong>先验证个人 AI 工作室的双语交付。</strong> 以同一份公开简报各做三次双语起草、修改、保存和重开。将复制、核稿和返工全部计时。该角色给出的门槛是每天净省 20 分钟，质量不能下降。试用每天最多 5 次，无法完整模拟每天 8 次的负载。</p>
<p>以每月用 20 天、每小时 30 美元为假设，覆盖历史 Solo 月费 39 美元需每天节省 3.90 分钟。买方要求高于算术回本点，不能用估算替代实测。</p>
<p><strong>两项拒付条件。</strong> 项目交付负责人需要多客户隔离与可复验的团队权限。信任与安全评估负责人需要可追溯的审批和审计证据。本地清单只能核对版本。增长分析师继续使用免费版，自动归因与留存证据仍缺。</p></section>
<section><h2>测试、口径与费用</h2><ul>
<li>80 份新增有效判断，和以前 20 份组成同一组 10 个角色的十轮记录。每份都由 qwen4-max 基于功能说明和虚构任务作答。浏览器验收另行执行。没有公司员工参与、真实购买或企业背书。</li>
<li>固定规划器版本 f6ade797 的历史报价来比较。开发中的定价变更未混入本轮，也没有改线上套餐、权限或数据。预览为独立离线文件，注册与支付已禁用。</li>
<li>八个构建各通过英文桌面、中文手机两条检查。自动化用例 22 项通过，含四种渠道格式在内存数据库的保存与状态回读。交接清单不签名，不证明审批人身份。</li>
<li>新增 ${cost.newCalls} 次调用，含 ${cost.incompleteFormats} 次格式不符。用量为 ${cost.inputs} 输入与 ${cost.outputs} 输出 token，按<a href="${cost.rate}">百炼北京公开价</a>估算 ¥${cost.estimateCny.toFixed(4)}。前两轮有效结果约 ¥0.20。前两轮按 ¥14 保守预留，新增按每次 ¥0.25 预留，累计上界 ¥${cap.toFixed(2)}，低于 ¥50，实际账单未核。</li></ul><a href="evidence.json">打开逐条证据</a></section><footer>ShareX · B09 / B13 / B14 / B15　　模拟评审与真实收入分开记录</footer></main><script>${app}</script></html>`
assert.deepEqual(Object.values(summaries.at(-1).counts),[0,7,1,2])
write(root+'report.html',html)
