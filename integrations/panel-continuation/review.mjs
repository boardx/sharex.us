// Read only. The editor owns its safety checks, live session and review decisions.
// The file is a local comparison aid. It cannot restore a review or confer approval.
const labels = {
  linkedin: ['LinkedIn','LinkedIn'],
  website: ['Website','官网'],
  wechat: ['WeChat','微信公众号'],
  xiaohongshu: ['Xiaohongshu','小红书'],
}
const limits = { linkedin:3000, website:4000, wechat:4000, xiaohongshu:1000 }
const size = s=>Array.from(s).length
const valid = p=>p?.status==='private_draft' && Object.hasOwn(labels,p.channel) &&
  ['title','body'].every(k=>typeof p[k]==='string'&&p[k].length<=12000)
const compare = (post,original)=>({
  headlineChanged:post.title!==original.title,
  bodyChanged:post.body!==original.body,
  headlineDelta:size(post.title)-size(original.title),
  bodyDelta:size(post.body)-size(original.body)
})

export function inspectReview(plan, editor) {
  try {
    if(!plan?.workbook?.input || plan.status!=='draft' || !Array.isArray(plan.drafts) ||
      !plan.drafts.length || plan.drafts.length>4 || !plan.drafts.every(valid))return null
    // Rebuild from the validated brief. A reopened workbook's current copy is not its baseline.
    const source=editor.buildPlan(plan.workbook.input)
    if(source.site!==plan.site || source.drafts.length!==plan.drafts.length ||
      new Set(plan.drafts.map(p=>p.channel)).size!==plan.drafts.length ||
      source.drafts.some((p,i)=>!valid(p)||p.channel!==plan.drafts[i].channel))return null
    const session=editor.session(plan)
    const reviews=session?.matches()===true ? session.reviews : []
    const blocked=!!(editor.draftBlocker(plan)||editor.handoffBlocker(plan))
    const rows=plan.drafts.map((post,i)=>{
      const findings=editor.findingsFor(plan,post,i)
      if(!Array.isArray(findings))throw Error('Checks unavailable')
      const length=size(post.title.trim())+size(post.body.trim())+(post.channel==='wechat'?1:2)
      const flags=findings.length+Number(length>limits[post.channel])
      const review=reviews[i]
      const facts=review?.facts===true
      const permission=review?.permission===true
      const checked=!flags && facts && permission && review?.checked===true
      return {channel:post.channel,...compare(post,source.drafts[i]),flags,facts,permission,checked}
    })
    return {rows,ready:!blocked&&rows.every(x=>x.checked)}
  }catch{return null}
}

// Keep an ephemeral copy only while a valid, fully checked selection is confirmed.
// A subsequent edit invalidates the confirmation even if the character count stays the same.
export function confirmReview(plan,editor){
  const inspection=inspectReview(plan,editor)
  if(!inspection?.ready)return null
  const session=editor.session(plan)
  const approvals=[...session.reviews]
  const texts=plan.drafts.map(({title,body})=>[title,body])
  return current=>current===plan && session===editor.session(plan) &&
    approvals.every((r,i)=>r===session.reviews[i]) &&
    texts.every(([title,body],i)=>title===plan.drafts[i]?.title&&body===plan.drafts[i]?.body) &&
    JSON.stringify(inspectReview(plan,editor))===JSON.stringify(inspection)
}

export async function reviewChecklist(plan,editor,confirmed) {
  if(!confirmed?.(plan))return null
  const status=inspectReview(plan,editor)
  if(!status?.ready)return null
  const versions=await Promise.all(status.rows.map(async(row,i)=>{
    const {channel,headlineChanged,bodyChanged,headlineDelta,bodyDelta}=row
    const draft=plan.drafts[i]
    const input=JSON.stringify(['sharex-draft-v1',channel,draft.title,draft.body])
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
    const version=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
    return {channel,headlineChanged,bodyChanged,headlineDelta,bodyDelta,version}
  }))
  if(!confirmed(plan))return null
  return {
    format:'sharex-review-v1',
    scope:'local-self-check-only',
    approvalGranted:false,
    recheck:['facts-and-evidence','channel-permission','draft-version'],
    versions
  }
}

// Exact comparison with our own canonical output. Never parse or render untrusted fields,
// never use a historical file to set any checkbox or to bypass the editor.
export async function compareChecklist(text,plan,editor,confirmed) {
  if(typeof text!=='string'||text.length>4096)return false
  const current=await reviewChecklist(plan,editor,confirmed)
  return !!current && text===JSON.stringify(current,null,2)
}

export function mountReview(node,{round,lang,getPlan,editor}){
  const t=(en,zh)=>lang==='zh'?zh:en
  const el=(container,tag,text)=>{
    const element=node.ownerDocument.createElement(tag)
    if(text!==undefined)element.textContent=text
    if(tag==='button')element.type='button'
    container.append(element)
    return element
  }
  const box=el(node,'details')
  el(box,'summary',t('Which drafts still need a check?','哪些稿件还需要核对？'))
  el(box,'p',t('Compare with the first draft generated from this brief. Counts show the change in characters. Each reviewer checks the facts and channel permissions separately.','与当前简报重新生成的初稿比较，数字为字符数量变化。每位复核者都需自行确认事实与渠道许可。'))
  const total=el(box,'output')
  total.setAttribute('aria-live','polite')
  const list=el(box,'div')
  const jump=(key)=>{
    const doc=node.ownerDocument
    if(!getPlan()||!node.isConnected)return
    doc.querySelector('[data-view="drafts"]')?.click()
    doc.querySelector('[data-jump="'+key+'"]')?.click()
  }
  let confirmation,download,checkFile,load,result,proof=null,epoch=0,stamp
  if(round>=8){
    el(box,'p',t('This file contains channel names, change counts and version fingerprints. It excludes the copy. Compare privately after your own checks. A match does not establish authorship, approval or publishing rights.','文件仅含渠道、改动统计和版本摘要等核对信息，不含文案。请私下传递，独立核对后再比对。相符不代表来源可信、团队审批或发布许可。'))
    const label=el(box,'label')
    confirmation=el(label,'input')
    confirmation.type='checkbox'
    confirmation.autocomplete='off'
    confirmation.dataset.reviewConfirm=''
    el(label,'span',t('I checked these versions and will recheck after edits.','我已核对当前版本，修改后将重新检查。'))
    download=el(box,'button',t('Download the checklist','下载核对清单'))
    download.dataset.reviewExport=''
    load=el(box,'button',t('Compare a previous checklist','比对此前的清单'))
    checkFile=el(box,'input')
    checkFile.type='file'
    checkFile.accept='.json,application/json'
    checkFile.hidden=true
    checkFile.dataset.reviewFile=''
    load.onclick=()=>checkFile.click()
    result=el(box,'p')
    result.setAttribute('role','status')
    confirmation.onchange=()=>{
      epoch++
      proof=confirmation.checked?confirmReview(getPlan(),editor):null
      result.textContent=''
      refresh()
    }
    async function perform(file){
      const claim=proof,plan=getPlan(),ticket=++epoch
      const stillValid=()=>ticket===epoch&&node.isConnected&&claim&&proof===claim&&claim(getPlan())
      if(!stillValid()){refresh();return}
      result.textContent=''
      try{
        if(file){
          const matches=file.size<=4096&&await compareChecklist(await file.text(),plan,editor,claim)
          if(!stillValid())return
          result.textContent=matches?t('Versions match this checklist. Keep your own evidence.','当前版本与清单相符。请保留自己的核对证据。'):t('Mismatch or invalid file. Recheck the current drafts.','版本不符或文件无效。请重新核对当前稿件。')
        }else{
          const record=await reviewChecklist(plan,editor,claim)
          if(!record||!stillValid())return
          const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}))
          const a=node.ownerDocument.createElement('a')
          a.href=url
          a.download='sharex-review-checklist.json'
          try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
          result.textContent=t('Download requested. Recheck each revision before sharing.','已请求下载。每次修订后请重新核对。')
        }
      }catch{
        if(stillValid())result.textContent=t('Comparison unavailable. Check drafts manually.','无法比对，请手动核对稿件。')
      }finally{if(ticket===epoch)refresh()}
    }
    download.onclick=()=>perform()
    checkFile.onchange=()=>{
      const f=checkFile.files?.[0]
      checkFile.value=''
      if(f)void perform(f)
    }
  }
  function refresh(){
    const plan=getPlan()
    const status=inspectReview(plan,editor)
    if(confirmation){
      if(proof&&(!status?.ready||!proof(plan))){
        ++epoch
        proof=null
        result.textContent=t('An edit or revoked check cleared your confirmation. Review again.','修改或撤销核对已使确认失效。请重新检查。')
      }
      confirmation.checked=!!proof
      confirmation.disabled=!status?.ready
      download.disabled=load.disabled=checkFile.disabled=!proof
    }
    const current=JSON.stringify([status,!!plan])
    if(current===stamp)return
    stamp=current
    list.replaceChildren()
    if(!status){
      total.textContent=plan?t('Checks unavailable. Review the drafts in the editor.','无法核对，请在编辑器中复核草稿。'):t('Create a plan or open a saved plan first.','请先生成或打开一份计划。')
      return
    }
    const done=status.rows.filter(x=>x.checked).length
    const edits=status.rows.filter(x=>x.headlineChanged||x.bodyChanged).length
    total.textContent=t(done+'/'+status.rows.length+' checked in this tab · '+edits+' changed',done+'/'+status.rows.length+' 已在本页核对 · '+edits+' 篇有改动')
    for(const row of status.rows){
      const card=el(list,'div')
      card.dataset.reviewChannel=row.channel
      const channel=t(...labels[row.channel])
      const delta=(changed,n)=>!changed?t('unchanged','未改'):n===0?t('reworded','等长修改'):(n>0?'+':'')+n
      el(card,'h4',channel)
      el(card,'p',t('Headline ','标题 ')+delta(row.headlineChanged,row.headlineDelta)+t(' · Body ',' · 正文 ')+delta(row.bodyChanged,row.bodyDelta))
      const missing=[]
      if(row.flags)missing.push(t('resolve '+row.flags+' warning(s)','处理 '+row.flags+' 项提示'))
      if(!row.facts)missing.push(t('verify evidence','核对证据'))
      if(!row.permission)missing.push(t('check channel rights','确认渠道许可'))
      if(!row.checked&&!missing.length)missing.push(t('mark reviewed','标为已核对'))
      el(card,'p',missing.length?t('Next · ','待办 · ')+missing.join(' · '):t('Self-check complete','个人核对完成'))
      const go=el(card,'button',t('Review '+channel,'核对'+channel))
      go.dataset.reviewJump=row.channel
      go.onclick=()=>jump(row.channel)
    }
  }
  refresh()
  return refresh
}
