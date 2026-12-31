import { rounds } from './rounds.mjs'
const escape = (v) =>
  String(v ?? '待核').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
function page(title, sub, body) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} · ShareX</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f7f9;color:#192d37;font:15px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}nav,main{max-width:1110px;margin:auto;padding:22px clamp(16px,4vw,46px)}nav{border-bottom:1px solid #d4dee1;display:flex;flex-wrap:wrap;gap:16px;align-items:center}a{color:#126b63;font-weight:650;text-decoration:none}a:hover{text-decoration:underline}nav b{margin-right:auto;font-size:21px}h1{font-size:clamp(30px,4vw,46px);line-height:1.2;margin:22px 0 14px}h2{font-size:22px;margin:32px 0 12px}h3{margin:6px 0;font-size:18px}p{margin:8px 0;color:#455966}article,details{background:white;border-radius:14px;border:1px solid #dce3e5;padding:18px;margin:8px 0}small,summary{color:#14665d;font-weight:650}summary{cursor:pointer}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,295px),1fr));gap:10px}.block{padding:18px;background:#e2efe9;border-radius:12px}.block b{font-size:18px}ol{padding-left:24px}li{padding:5px}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>
<nav><b>ShareX</b><a href="/">控制台</a><a href="/work">岗位交付</a><a href="/product/">生成计划</a><a href="/landing">官网预览</a><a href="/backlog">迭代验收</a></nav>
<main><small>本机隔离运行　/　未发布</small><h1>${escape(title)}</h1><p>${escape(sub)}</p>${body}</main></html>`
}
export function work(r) {
  if (!r.cycle) return page('等待第一轮完整结果', '部分任务未完成。请检查运行状态。', '')
  const { strategy, team, review, product } = r
  const e = review.engineering
  return page(
    '本轮经营交付',
    '历史证据时间 ' + r.asOf + '。岗位建议来自自营草稿规则，未联系客户，未授权正式上线。',
    `
 <section class="block"><b>${escape(strategy.reason)}</b><p>${escape(strategy.experiment.action)}</p>
  <span>对照　${escape(strategy.experiment.control)}</span></section>
 <h2>经营里程碑</h2>
 <section class="grid">${strategy.mandate.gates
   .map(
     (g) => `<article><small>${escape(g.by)}　·　待独验</small>
 <h3>${g.customers} 位外部付费客户</h3><p>${g.inquiries ? '10 个合格咨询 · 首笔实付与自动交付' : '至少 ' + g.repeat + ' 次复购'}${g.id === 'positive-contribution' ? ' · 连续 30 天正贡献' : ''}</p></article>`,
   )
   .join('')}</section>
 <p>2027 年订阅服务收入目标 100 万美元。按单一套餐、全年满期、无退款推算所需客户数　${strategy.mandate.scenario.steady.map((r) => escape(r.tier) + ' ' + r.fullYearAccounts).join('　/　')}。仅作规模参照。</p>
 <h2>Cloudflare Workers AI 实验建议</h2>
 <article>${strategy.advice?.source === 'cloudflare-playground' ? '<small>' + escape(strategy.advice.model) + ' · Cloudflare Playground 合成示例回放，非账户实时调用</small><h3>' + escape(strategy.advice.choice) + '</h3><p>' + escape(strategy.advice.hypothesis) + '</p><p>' + escape(strategy.advice.stop) + '</p>' : '规则模式。此轮没有采用模型建议。'}<p>只供实验设计参考，缺少分组和可比样本时不判断胜负。</p></article>
 ${product.experimentBrief ? '<section class="block"><b>本地实验</b><p>' + escape(product.experimentBrief.activity) + '</p><p>指标　' + escape(product.experimentBrief.measure) + '　·　复核时间　' + escape(product.experimentBrief.due) + '</p><a href="/product/">试用双语规划器 →</a></section>' : ''}
 <h2>官网改进与回退</h2>
 <article><b>${escape(e.state)}</b> · ${escape(e.checks?.before)} → ${escape(e.checks?.after)} / ${escape(e.checks?.total)} 项<br>
 <p>只在临时目录核对官网静态文件。回退到原摘要　${e.rollback?.restored ? '通过' : '待核'}。没有修改公开站点。</p>
 <pre>${escape(r.growth.audit.proposedGuideLines.join('\n'))}</pre></article>
 <h2>自营 GTM 计划</h2>
 ${
   product.held
     ? '需先核实证据，实验已暂停。'
     : product.plans
         .map(
           (p) => `<details><summary>${escape(p.lang.toUpperCase())} · ${escape(p.goal)}　/　30 天</summary>
 <p>${escape(p.strategy.audience)}</p><b>${escape(p.drafts[0].title)}</b><p>${escape(p.drafts[0].body)}</p><ol>${p.schedule.map((day) => '<li>' + escape(day.task) + '</li>').join('')}</ol></details>`,
         )
         .join('')
 }
 <h2>十个岗位的内部工作稿</h2><p>由 ${team.rules} 条已有规则筛选，每个岗位展示优先一项。这些是内部建议，任务执行情况见控制台。</p>
 <section class="grid">${team.work
   .map(
     (w) => `<article><small>R${escape(w.rule)}　${escape(w.name)}</small>
 <h3>${escape(w.title)}</h3><p>${escape(w.proposal)}</p><p>${escape(w.deliverable)}</p><small>${escape(w.metric)}</small></article>`,
   )
   .join('')}</section>
 <h2>本地执行日志</h2>${r.operations.audit
   .slice()
   .reverse()
   .map((a) => `<p>${escape(a.at)}　${escape(a.role)}　${escape(a.event)}</p>`)
   .join('')}`,
  )
}
export function backlog(receipts) {
  const count = receipts?.successful
  return page(
    '自治经营 · 十轮验收',
    '对应 Nerve Center 现有 B01–B15。这里只展示本地验收范围，不改变中央状态。',
    `
 <section class="block">${receipts ? '<b>' + escape(count) + ' / 10 轮 · ' + escape(receipts.passedTests) + ' / ' + escape(receipts.totalTests) + ' 项测试</b><p>本地构件 ' + escape(receipts.version.slice(0, 12)) + '　·　' + escape(receipts.at) + '</p>' : '验收文件缺失、发生更改或尚在复验。'}</section>
 <p>真实首单、30 天贡献与无人运营仍需独立证据。下列结果包括已有回归，浏览器与类型检查单列。</p>
 ${rounds
   .map((r) => {
     const receipt = receipts?.results?.[r.group]
     const child = receipt?.child ?? []
     const test = child.reduce((n, x) => n + (x.tests || 0), 0)
     const passed = child.reduce((n, x) => n + (x.pass || 0), 0)
     return `<article><small>R${String(r.round).padStart(2, '0')}　${escape(r.backlog)}　·　${receipt?.passed ? '本地复验通过' : receipt ? '需修复' : '待复验'}</small><h3>${escape(r.title)}</h3><p>${escape(r.criteria)}</p>
    ${receipt ? '<details><summary>查看证据　' + escape(passed) + ' / ' + escape(test) + '</summary>' + child.map((c) => '<p>' + escape(c.log) + '　·　' + (c.passed ? '通过' : '未通过') + '　·　SHA256 ' + escape(c.sha256.slice(0, 12)) + '</p>').join('') + '</details>' : ''}</article>`
   })
   .join('')}`,
  )
}
