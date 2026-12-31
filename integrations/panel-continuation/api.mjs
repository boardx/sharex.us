// A fixed example only. No user inputs, network, browser storage or account identifiers.
const channelNames=['linkedin','wechat','xiaohongshu','other']
export function fixture({lang='en',channel='linkedin',now=Date.now()}={}){
 if(!channelNames.includes(channel)||!Number.isSafeInteger(now)||now<1)throw Error('invalid example')
 const text=lang==='en'?'Release notes\nTeams can now save a draft for review.':'产品更新\n团队现在可以保存草稿以供审核。'
 const sample={channel,content:text,campaign:'example-pilot',connection:null,destination:'',id:'501c130c-dcc2-4bc8-9d7d-574e7ce4127a',due:now}
 const query='?campaign=example-pilot&status=draft&channel='+channel
 return {path:'/api/posts',body:{approved:false,items:[sample]},query:'/api/report'+query}
}
export function matches(example,report){
 const target=example.body.items[0]
 return Array.isArray(report?.posts)&&report.posts.some(p=>p?.channel===target.channel&&p.status==='draft'&&p.id===target.id&&p.campaign===target.campaign)
}
export function mountApi(node,{lang}){
 const t=(en,zh)=>lang==='en'?en:zh
 const add=(tag,text,parent=panel)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el}
 const panel=document.createElement('details')
 node.append(panel)
 add('summary',t('Can my agent save a private draft?','我的 Agent 能写入私稿吗？'))
 add('p',t('Local rehearsal with fictional content. Nothing goes to an account. This demonstrates a request format, not access to an API.','使用虚构稿件在本地演示请求格式。不会请求任何账号，不能证明有 API 权限。'))
 const select=add('select')
 select.setAttribute('aria-label',t('Example channel','演示渠道'))
 for (const [i,name] of ['LinkedIn',t('WeChat','微信公众号'),t('Xiaohongshu','小红书'),t('Other','其他')].entries())select.add(new Option(name,channelNames[i]))
 const run=add('button',t('Rehearse a save','演练私稿保存'))
 const clear=add('button',t('Simulate a missing record','模拟查无记录'))
 run.type=clear.type='button'
 run.dataset.apiRun=''
 clear.dataset.apiMiss=''
 const result=add('output')
 result.setAttribute('aria-live','polite')
 const body=add('pre')
 const notes=add('p')
 let example
 function refresh(){
   example=fixture({lang,channel:select.value})
   body.textContent='1 · draft\nPOST '+example.path+'\n'+JSON.stringify(example.body,null,2)+'\n\n2 · report\nGET '+example.query
   result.textContent=t('No live request. Choose a scenario above.','尚未请求线上服务。请在上方选择演练方式。')
   notes.textContent=t('Draft and report access are separate. Use a fresh ID for each new draft. After an uncertain save, look up the existing ID before retrying. A report cannot verify the full text.','私稿与报表权限分开。每篇新稿使用新编号。保存结果未知时，先查询原编号，不要盲目重试。报表不核对全文。')
 }
 function replay(found){
  const {id,channel,campaign}=example.body.items[0]
  const report={posts:found?[{id,channel,campaign,status:'draft'}]:[]}
  result.textContent=matches(example,report)?t('Simulation · Draft ID, channel and status match. No scheduling or sharing.','模拟结果 · 私稿编号、渠道和状态相符。未排程、未外发。'):t('Simulation · Save unconfirmed. Do not resubmit. Check the original draft ID in the workspace.','模拟结果 · 无法确认保存。不要重复提交。请在工作区核对原稿编号。')
 }
 run.onclick=()=>replay(true)
 clear.onclick=()=>replay(false)
 select.onchange=refresh
 refresh()
}
