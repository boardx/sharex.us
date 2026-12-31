// Offline evidence for B09 / B13 / B14. Production assertions come from the release receipts only.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'output/english-start/'
const json = (f) => JSON.parse(readFileSync(base + f))
const before = json('before/cloud.json'),
  after = json('after/cloud.json')
const http = json('after/site-after.json'),
  browser = json('after/browser.json')
const buyer = json('local/buyers.json'),
  hashes = json('local/build.json')
assert.deepEqual(hashes.planner, buyer.assetHashes)
assert.equal(buyer.passed, 20)
assert(browser.cases.length === 3 && browser.cases.every((c) => !c.signupClicked && c.noSite))
assert(http.checks.length === 11 && http.checks.every((x) => x.pass))
for (const name of ['sharex-studio', 'sharex-admin', 'sharex-operator'])
  assert.deepEqual(before[name], after[name])
assert.deepEqual(
  before.routes.map((x) => JSON.stringify(x)).sort(),
  after.routes.map((x) => JSON.stringify(x)).sort(),
)
const version = (obj, key = 'sharex-plan') => obj[key].versions[0].version_id
assert.equal(version(after), 'f6ade797-25ca-4ad8-896a-2d0a57123d24')
assert.equal(after['sharex-plan'].versions[0].percentage, 100)
for (const file of ['app.js', 'style.css', 'copy.mjs', 'plan.mjs'])
  assert.equal(http.checks.find((x) => x.path === '/plan/' + file).sha256, hashes.planner[file])
function run(name, passes) {
  const s = readFileSync(base + 'local/checks/' + name + '.tap', 'utf8')
  assert(s.includes('# pass ' + passes + '\n# fail 0') && s.includes('# skipped 0'))
  return s
}
run('plan', 112)
run('regression', 55)
const flow = [320, 375, 390, 1366].map((width) => {
  const tap = run(width, width === 375 ? 1 : 5)
  assert(tap.includes('one unconnected private draft, reopen and reload verified'))
  const num = (name) => Number(tap.match(new RegExp(name + ' CTA bottom ([0-9]+)'))[1])
  const fields = [num('post'), num('workspace'), num('save')]
  assert(fields.every((x) => x <= 812))
  return { width, height: 812, engine: tap.match(/engine (.+)/)[1], buttonBottomPx: fields }
})
const forms = [0, 7, 8].map((n) => json('local/checks/' + n + '-cases.json').results)
const screens = forms[0].map(({ width, height, scroll }) => {
  const check = forms[2].find((x) => x.width === width)
  assert(
    check.actionVisible && check.focus === 'name' && check.storageGuardsTested && check.signupGuardsTested,
  )
  return { width, height, before: scroll, after: check.scroll }
})
const rounds = [
  [
    '单篇起草',
    '从 30 天计划里找 LinkedIn 草稿',
    '从专用入口开始，一次只生成一篇。可选示例或自填，起草后光标直接进入正文。',
    '正式直达页与四种视口',
  ],
  [
    '没有网站也能试',
    '先填有效域名',
    '勾选 No website yet 即可跳过。换语言或载入示例仍保留选择，导出不写入占位地址。',
    '双语 150 组样例与渠道组合',
  ],
  [
    '识别业务和下一步',
    '为软件创业者制作发布短片的服务被归到软件类',
    '按交付内容写短片稿。区分预约咨询、免费注册和产品试用，保留用户原始事实。',
    '短片样例从失败到通过，含重开',
  ],
  [
    '区分订阅和实付',
    '邮件订阅可能被识别成付款',
    '把邮件订阅、首次付费客户与续购分开。目标数字不填入实际业绩。',
    '英文目标测试与旧文件兼容检查',
  ],
  [
    '带走一篇稿件',
    '需导出整份计划或手动选取正文',
    '可下载标题和正文组成的单篇文本。遇到未核实的保证性宣传先提醒修改。线上工作区仍需粘贴。',
    '中英文下载及内容核对',
  ],
  [
    '试用入口',
    '访客要先经过双语编辑与示例',
    '首屏可选免费试用或只写 LinkedIn。已输入简介时先提示保留编辑，沿用原注册入口。',
    '合成访问与未提交内容保护',
  ],
  [
    '注册表单',
    '小屏要在弹窗内继续滚动才能提交',
    '先聚焦工作区名称，网站选填，保留显式同意。说明试用期限与付费条件，纠错不丢稿。',
    '320、375、1280 像素宽度',
  ],
  [
    '保管登录凭证',
    '保管步骤和下一步不够清楚',
    '明确第二步和保存位置。可选择、隐藏，切走自动遮盖。确认后进入工作区。',
    '合成凭证，不记录内容或截图',
  ],
  [
    '引导首稿',
    '空工作区先显示零值统计，正文排在七项设置之后',
    '试用页突出第一篇私稿。进入编辑器即可填写正文、套用示例、保存，其他设置移到下方。',
    '四种视口检查按钮位置',
  ],
  [
    '保存后核对',
    '新用户需自己判断保存是否成功',
    '本地候选可选择单篇文件，手写内容不会被覆盖。主动保存后核对工作区、稿件标识、正文、渠道与私稿状态，允许直接重开。',
    '内存数据库核查仅一篇私稿，刷新后仍一致',
  ],
].map(([name, prior, now, proof], i) => ({
  id: 'EN' + String(i + 1).padStart(2, '0'),
  stage: i < 5 ? 'production' : 'isolated',
  name,
  prior,
  now,
  proof,
}))
const evidence = {
  project: 'ShareX',
  scope: ['B09', 'B13', 'B14'],
  verifiedAt: browser.at,
  rounds,
  planner: {
    release: version(after),
    previous: version(before),
    files: ['app.js', 'style.css', 'index.html'],
    http: http.checks.length,
    productionChecks: browser.cases,
  },
  workspace: {
    deployed: false,
    current: version(after, 'sharex-studio'),
    build: hashes.workspace[10],
    blocked: 'B13 · full production source and privacy-safe rollback remain unverified',
  },
  forms: screens,
  flow,
  local: {
    product: 112,
    regression: 55,
    syntheticJourneys: 20,
    localWritesPerFullFlow: ['signup', 'posts'],
    signupInProduction: false,
  },
  conversionLift: null,
  realPaidCustomersFromChange: null,
}
writeFileSync(base + 'evidence.json', JSON.stringify(evidence, null, 2))
const img = (f) => 'data:image/png;base64,' + readFileSync(base + f + '.png').toString('base64')
const compare = (title, id, desc) =>
  `<section><h2>${title}</h2><p>${desc}</p><div class="split">${[
    ['before', '原版'],
    ['local', '本地候选'],
  ]
    .map(
      ([folder, alt]) =>
        `<figure><figcaption>${alt} · 390 × 812</figcaption><img alt="${title} · ${alt}" width="390" height="812" src="${img(folder + '/' + id + '-390')}"></figure>`,
    )
    .join('')}</div></section>`
const rows = (start) =>
  rounds
    .slice(start, start + 5)
    .map(
      (x) =>
        `<article><b>${x.id}</b><div><h3>${x.name}</h3><p>${x.prior}。</p><strong>${x.now}</strong><small>${x.proof}</small></div></article>`,
    )
    .join('')
const doc = `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'"><title>ShareX · 英文客户体验验收</title>
<style>*{box-sizing:border-box}body{margin:auto;background:#f5f5fc;color:#201e39;font:16px/1.65 system-ui,sans-serif;max-width:1020px;padding:4vw 22px 70px}b,a,small{color:#5137c4}small{display:block;margin-top:8px}header{display:flex;justify-content:space-between;border-bottom:1px solid #cbc8e2;padding-bottom:14px}header b{letter-spacing:-.04em;font-size:24px}h1{font-size:clamp(32px,5vw,52px);line-height:1.2;letter-spacing:-.045em}h2{font-size:24px;line-height:1.4;margin:0 0 12px}h3{font-size:18px;margin:0}p{margin:5px 0 8px;color:#595874}section{background:#fff;border:1px solid #dedcf0;border-radius:19px;padding:clamp(17px,3.2vw,36px);margin:23px 0}article{display:flex;align-items:baseline;gap:20px;padding:19px 0;border-bottom:1px solid #ebeaf5}article:last-child{border:none;padding-bottom:0}article p{font-size:14px}article b{font-size:13px;letter-spacing:.06em}strong{font-weight:520}.live{color:#106455}.split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}figure{margin:0;text-align:center}figcaption{font-size:14px;color:#585778;padding:10px}img{width:100%;max-width:390px;display:block;margin:auto;border:1px solid #d7d6ef;border-radius:15px;height:auto}.lead{display:grid;grid-template-columns:1.3fr 1fr;align-items:center;gap:24px}.lead img{max-width:299px}.cta{margin:12px 0;display:inline-block;border-radius:10px;background:#5035bf;color:white;padding:10px 18px;text-decoration:none}.num{font-weight:730;font-size:29px;letter-spacing:-.04em}code{overflow-wrap:anywhere;font-size:13px}th,td{font-size:14px;padding:10px 6px;text-align:left;border-bottom:1px solid #ddd}table{width:100%;border-collapse:collapse}summary{cursor:pointer;color:#5137c4;font-weight:650}details{margin:15px 0}.warn{background:#fff8e8;border-color:#ecdbaf}nav{display:flex;flex-wrap:wrap;gap:15px}a{font-weight:600;text-underline-offset:4px}section,figure{break-inside:avoid}@media(max-width:650px){.lead,.split{grid-template-columns:1fr}article{gap:10px}header{flex-wrap:wrap}th,td{font-size:12px}body{padding:18px 13px}.lead img{max-width:270px}}</style>
<header><b>ShareX</b><small>ENGLISH EXPERIENCE　 /　 ${browser.at.slice(0, 10)}</small></header>
<h1>英文客户的第一篇稿</h1>
<nav><a href="#plan">规划器</a><a href="#trial">注册与工作区</a><a href="#visual">前后对照</a><a href="#tests">测试与边界</a></nav>
<section class="lead"><div><b class="live">5 项已上线　 /　 5 项本地通过</b><h2>从一个产品变化开始</h2><p>选择单篇 LinkedIn，描述变化和预期行动。没有官网也能起草。下载文本后，可粘贴到现有工作区保存。</p><a class="cta" href="https://sharex.us/plan/#linkedin">打开英文单篇模式 ↗</a><p>图中为正式页面加载后断网填写的英文示例。没有注册、付费或发布。</p><hr><p class="num">316 px → 0 px</p><p>在 320 × 640 的模拟视口里，注册表单展示提交按钮所需的额外滚动。此项只在本地工作区验证。</p></div><img src="${img('after/linkedin-375')}" alt="英文规划器正式页面"></section>
<section id="plan"><b class="live">Cloudflare · sharex-plan</b><h2>可直接使用的五项改进</h2>${rows(0)}</section>
<section id="trial"><b>隔离候选 · 未发布到工作区</b><h2>从试用到找回第一篇稿</h2>${rows(5)}</section>
<div id="visual"></div>${compare('更早看到试用和单篇入口', '06-landing', '旧版与候选均来自隔离工作区，使用同样的英文浏览器设置。')}${compare('不滚动也能看到注册按钮', '07-signup', '保留条款同意，试用不会自动收费。')}${compare('第一次登录先做一件事', '09-workspace', '不要求先连接社交账号。')}${compare('正文与私稿保存移到前面', '10-compose', '选择文件后可修改，仍需主动保存。')}
<section id="tests"><h2>可复验结果</h2><p>本地产品 112/112，服务及模拟订阅回归 55/55，双语合成使用情景 20/20。正式站点 11/11 项只读检查。不同套件有交叉，不相加计算客户。</p>
<table><thead><tr><th>视口</th><th>起草</th><th>创建首稿</th><th>保存私稿</th></tr></thead><tbody>${flow.map((x) => `<tr><td>${x.width} × 812</td>${x.buttonBottomPx.map((n) => '<td>' + n + ' px</td>').join('')}</tr>`).join('')}</tbody></table>
<p>数字为三个按钮在对应页面进入后距视口顶部的下边缘位置。起草使用无网站模式。Chrome 与 Chromium 桌面模拟无法验证真实软键盘、系统文件选择器或密码管理器。</p>
<details><summary>注册弹窗的额外滚动距离</summary>${screens.map((x) => '<p>' + x.width + ' × ' + x.height + '　' + x.before + ' px → ' + x.after + ' px</p>').join('')}</details>
<details><summary>发布与回退记录</summary><p>规划器版本 <code>${version(after)}</code></p><p>前一版本 <code>${version(before)}</code></p><p>主站保持 <code>${version(after, 'sharex-studio')}</code>。只发布了规划器的 HTML、JS 和 CSS，路由、其他三个服务及定时配置未切换。回退仅限规划器前一版本。</p></details></section>
<section class="warn"><h2>仍待验证</h2><p>工作区上线前需核对完整生产文件及保留会话清理的回退包。已缓存且离线的旧标签无法被远程清空。</p><p>真实注册率、付费转化和留存变化未知。本轮无客户订单、账号授权或真实发布测试。下一步应看真实新工作区中，24 小时内保存并重开首篇私稿的比例。若现有汇总没有重开证据，此项保持未知。</p></section></html>`
writeFileSync(base + 'report.html', doc)
console.log('evidence complete', rounds.length, version(after), browser.cases.length)
