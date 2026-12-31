export function fit(daily,api=false) {
 if(!Number.isSafeInteger(daily)||daily<0||typeof api!=='boolean')return null
 const tier=[[20,'Solo',39],[40,'Team',199],[80,'Agent',499]].find(([cap,name])=>daily<=cap&&(!api||name==='Agent'))
 return {daily,api,trial:Math.min(daily,5),gap:Math.max(0,daily-5),free:!daily&&!api,plan:tier?.[1]??null,planPrice:tier?.[2]??null,cap:tier?.[0]??null}
}
export function capacity(host,f,t) {
 const add=(tag,text,cls='')=>{const n=document.createElement(tag); n.textContent=text;n.className=cls;host.append(n);return n}
 host.replaceChildren()
 if(!f){add('p',t('Enter a whole number of requests, starting at zero.','请填写非负整数。'));return}
 add('h3',t('Which tasks need a subscription?','哪些工作需要付费？'))
 const grid=add('div','','sxCards')
 const cells=[
 [t('Free planner','免费规划器'),t('Local drafts','本机私稿'),t('0 AI calls. Edit, plan and download without signing up.','不调用 AI。无需注册即可编辑、规划和下载。')],
 [t('7-day trial','7 天试用'),t(f.trial+' of '+f.daily+' / day',f.trial+' / '+f.daily+' 次每天'),f.gap?t(f.gap+' requests above the daily trial limit.', '每天缺 '+f.gap+' 次试用额度。'):t('Up to 5 AI requests per UTC day.','每个 UTC 日最多 5 次 AI。')],
 [t('Paid capacity','付费用量'),f.free?t('No AI needed','无需 AI'):f.plan?f.plan+' · $'+f.planPrice:t('No match','无匹配档'),f.free?t('Keep drafting locally if you only need files.','只需要本地文件可免费继续。'):f.plan?t('Per month for up to '+f.cap+' AI requests per day.','按月计费，每天最多 '+f.cap+' 次 AI。'):t('Your request exceeds the listed limits.','用量超出已列出的套餐。')]]
 for(const [label,big,description] of cells){
   const card=add('div','','sxCard')
   grid.append(card)
   for(const [tag,text] of [['small',label],['b',big],['p',description]]){
    const item=document.createElement(tag);item.textContent=text;card.append(item)
   }
 }
 add('p',t('One shared allowance per workspace, subject to capacity. A plan covers usage. Check workflow and access separately.','工作区共用额度，实际受容量限制。还需分别核实工作流程和权限。'),'sxFoot')
}
