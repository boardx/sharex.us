// Automated completeness & cross-generation verifier for R301–R330 (2027 Q1 First-Order, Activation, MCP & Partner Expansion Sprints).
// Run: node --import tsx scripts/audit-sprint-330.mjs [--write]
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

export const sprintRounds = [
  // Sprint 1: R301–R310 (站内注册与首帖破零冲刺)
  {
    id: 301,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '裸域名自动 HTTPS 补全与安全边界保留',
    targetBottleneck: '14 次注册点击输入裸域名被原生 type="url" 拦截弃填',
    files: ['src/shared.ts', 'test/first-order-sprint.test.ts'],
    verification: 'normalizeLandingInput 自动补全 https:// 且 landing() 严拒 HTTP/内网/端口/嵌套短链',
  },
  {
    id: 302,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '中文注册弹窗极速免长文模式（对齐 /en 低摩擦）',
    targetBottleneck: '未预览直接点创建工作区需手填 4 个长必填框导致 14→0 流失',
    files: ['frontend/Welcome.tsx', 'scripts/e2e-buyer-suite.mjs'],
    verification: '仅必填工作区名称与条款同意，留空简报字段自动智能兜底初始化（E2E-13）',
  },
  {
    id: 303,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '试用入门条（Starter）一键生成首组中英双语草稿',
    targetBottleneck: '新注册试用工作区 0 篇内容（wrote_posts=0）空日历流失',
    files: ['frontend/Welcome.tsx', 'frontend/main.tsx', 'frontend/welcome.css'],
    verification: '0 帖工作区点击一键生成小红书+LinkedIn 双语待审稿并自动绑定档案落地页（E2E-13）',
  },
  {
    id: 304,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '试用期首日直达买家价值与 TCO 回本体检快捷入口',
    targetBottleneck: '新试用用户未在首周感知 $39 vs $119 工具栈净省价值',
    files: ['frontend/Welcome.tsx', 'frontend/main.tsx'],
    verification: 'Starter 底栏直连 /?buyer=1 十角色圆桌与价值收据',
  },
  {
    id: 305,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '扩展一等推荐短链 source_post 归因目标白名单',
    targetBottleneck: '指向 /?buyer=1 或 /en?trial=1 的推荐短链注册丢失来源归因',
    files: ['src/membership.ts', 'src/index.ts', 'scripts/api-test.mjs'],
    verification: '白名单精确放行 /?buyer=1 与 /en?trial=1 并拦截带未信任参数的伪造来源',
  },
  {
    id: 306,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '工作区定位档案编辑裸域名自动规范化',
    targetBottleneck: '存量试用工作区补填落地页时漏写 https:// 报错受阻',
    files: ['frontend/main.tsx', 'src/shared.ts'],
    verification: '保存获客档案前自动执行 normalizeLandingInput + landing 双重校验',
  },
  {
    id: 307,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '起草与周期创作弹窗落地页失焦即时规范化',
    targetBottleneck: 'Compose 填写裸域名无法即时激活 58 字短链净字数预算',
    files: ['frontend/Compose.tsx', 'src/shared.ts'],
    verification: 'onBlur、draft、save 与 routine 配置全路径统一规范化 HTTPS 落地页',
  },
  {
    id: 308,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '零隐私 8 级漏斗头号瓶颈自动诊断器（npm run funnel）',
    targetBottleneck: '人工核对多张表难以快速锁定当周唯一最高损耗环节',
    files: ['scripts/funnel-diagnose.mjs', 'package.json'],
    verification: '只读聚合 D1 漏斗、校验最小样本量并输出唯一处方动作',
  },
  {
    id: 309,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '破零冲刺纯函数与安全边界单元测试套件',
    targetBottleneck: '防止放宽注册表单门槛时意外削弱 SSRF/内网 URL 安全护栏',
    files: ['test/first-order-sprint.test.ts'],
    verification: '验证裸域名补全、6 类恶意 URL 阻断与多阶段漏斗状态机断言',
  },
  {
    id: 310,
    sprint: 'Sprint 1 · 注册与首帖破零',
    title: '极速注册与一键首稿全栈浏览器 E2E 门禁（E2E-13）',
    targetBottleneck: '确保前端表单、Worker 注册接口与 D1 落库端到端零回归',
    files: ['scripts/e2e-buyer-suite.mjs'],
    verification: 'Playwright 实测 /?buyer=1 推荐进入 → 裸域名极速注册 → 一键生成 2 篇草稿',
  },

  // Sprint 2: R311–R320 (首周归因见效与第 1 单结账冲刺)
  {
    id: 311,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '单帖专属服务端转化回传 curl 命令一键生成器',
    targetBottleneck: '开发者核对 POST /api/events 时手工拼 postId 易出错',
    files: ['src/kits.ts', 'frontend/Gtm.tsx'],
    verification: 'Outcomes 参数预览内按当前 post.id 生成不含明文密钥的幂等 curl 示例',
  },
  {
    id: 312,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '受限外链平台（小红书/抖音/IG）简介短链与自报暗号包一键复制',
    targetBottleneck: '暗社媒渠道无法正文点外链导致种草带来的成交漏记',
    files: ['src/kits.ts', 'frontend/Gtm.tsx'],
    verification: 'buildRestrictedBioPack 按中英区域自动生成专属短链 + SX-XXXX 备注暗号包',
  },
  {
    id: 313,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '已交付带链帖 0 点击状态区分提示（静态预览 vs 首次可达核验）',
    targetBottleneck: '用户分不清静态参数预览与真实点击验证，或发出后未确认落地页可达',
    files: ['frontend/Gtm.tsx'],
    verification: '在已交付且 clicks=0 的带链帖详情渲染清晰零污染核验指引',
  },
  {
    id: 314,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '价格页「当前试用已沉淀资产收据」动态横幅',
    targetBottleneck: '试用第 5–7 天进入价格页时缺乏“升级保留已有短链与密钥”的具象获得感',
    files: ['src/kits.ts', 'frontend/Gtm.tsx'],
    verification: 'computeTrialAssetReceipt 实时汇总归因帖数、点击数与受限密钥数（E2E-14）',
  },
  {
    id: 315,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '效果追踪页零转化态内联「3 步接入落地页 sx_post 自动归因」向导',
    targetBottleneck: '有点击但 0 线索用户需跨页去 Agent API 找埋点脚本导致接入断层',
    files: ['frontend/Tracking.tsx', 'frontend/tracking.css', 'src/kits.ts'],
    verification: 'leads+sales=0 时在漏斗正下方内联可折叠前后端归因代码一键复制（E2E-14）',
  },
  {
    id: 316,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '价格页 ≥1.0× 月费覆盖回本实证状态条',
    targetBottleneck: '续费或转付费决策时未能将业务归因营收与 $39/$199 月费直观挂钩',
    files: ['src/kits.ts', 'frontend/Gtm.tsx'],
    verification: '当归因营收 ≥ 当前档位月费时自动展示 X.X× 价值回本凭证',
  },
  {
    id: 317,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '企业信用卡结算与 Stripe PDF Invoice 财务报销透明说明',
    targetBottleneck: 'B2B 顾问与企业团队因不确定能否自助开具美元报销发票而推迟刷卡',
    files: ['frontend/Gtm.tsx'],
    verification: '价格页明示 Visa/Mastercard/Amex 结算与门户 PDF Invoice 下载且不含禁用旧档词',
  },
  {
    id: 318,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '代运营与顾问 1–5 户独立 Solo 起步 vs 6+ 户 Platform 询价阶梯指引',
    targetBottleneck: '小型工作室误以为服务 2 个客户必须签高价企业年框而放弃首单',
    files: ['frontend/Gtm.tsx', 'docs/partner-playbook.md'],
    verification: 'TCO 对比卡内联明确多客户物理隔离 Solo 起步路径与 Platform 询价分界',
  },
  {
    id: 319,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '待结算会话（Pending）与结账放弃（Abandoned Checkout）细分诊断',
    targetBottleneck: '将“已进 Stripe 未付完”与“根本没进结账页”混为一谈误导排查方向',
    files: ['scripts/funnel-diagnose.mjs', 'test/first-order-sprint.test.ts'],
    verification: 'diagnoseFunnel 独立区分 pending_checkout_settlement 与 checkout_abandonment_recovery',
  },
  {
    id: 320,
    sprint: 'Sprint 2 · 归因见效与首单结账',
    title: '试用资产收据、内联埋点向导与发票说明浏览器 E2E 门禁（E2E-14）',
    targetBottleneck: '保障价格页与追踪页新增引导在桌面与 320px 窄屏下均零冲突零溢出',
    files: ['scripts/e2e-buyer-suite.mjs'],
    verification: 'Playwright 实测 .trialAssetReceipt、.gt-onboardKit 展开及价格页合规断言',
  },

  // Sprint 3: R321–R330 (MCP 开发者生态、合作伙伴简报与 Solo→Team 扩席冲刺)
  {
    id: 321,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: '工作区内 Claude Code / Codex / Cursor Streamable MCP 一键配置包',
    targetBottleneck: '开发者签发 sxa_ 密钥后仍需翻文档手敲不同客户端的 MCP 启动参数',
    files: ['src/kits.ts', 'frontend/Gtm.tsx'],
    verification: 'KeyManager 内联展开三类主流客户端无桥接远程 HTTP 配置与一键复制（E2E-15）',
  },
  {
    id: 322,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: '中英文公开开发者指南（/agents 与 /agent-api）多客户端配置升级',
    targetBottleneck: '外部开发者首次访问文档页需一眼确认零本地守护进程及零 AI 扣费交稿',
    files: ['public/agents.html', 'public/agent-api.html'],
    verification: '补充 Claude Code CLI 配置且严格保持 agents.html default-src none 零脚本 CSP',
  },
  {
    id: 323,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: 'llms.txt AI 检索入口同步无状态 MCP 命令与配额延续说明',
    targetBottleneck: '外部大模型检索推荐 MCP 营销工具时缺少标准 CLI 连接范式',
    files: ['public/llms.txt', 'test/first-order-sprint.test.ts'],
    verification: 'llms.txt 同步收录 Claude Code 与 Codex Streamable HTTP 命令及 Solo/Team 权益',
  },
  {
    id: 324,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: '合作伙伴 7 天试点客户归因成果简报（.md）一键下载',
    targetBottleneck: '顾问与代运营在第 7 天需花 1 小时手工整理脱敏数据向甲方汇报促长约',
    files: ['src/kits.ts', 'frontend/Tracking.tsx'],
    verification: '效果追踪一键下载 sharex-7day-pilot-readout.md 含脱水点击、EPC 与账目隔离声明（E2E-14）',
  },
  {
    id: 325,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: '买家体检看板月度 GTM 工作流复盘报告（.md）一键导出',
    targetBottleneck: '将 Team $199/月「每月 30 分钟运营复盘」标准化以锁定高贡献毛利率',
    files: ['src/kits.ts', 'frontend/Buyer.tsx', 'frontend/buyer.css'],
    verification: 'BuyerBoard 顶栏一键导出 sharex-monthly-review.md 汇总十维得分与高优整改项（E2E-15）',
  },
  {
    id: 326,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: 'Solo 工作区并行 ≥3 营销活动自然升级 Team ($199) 智能提示条',
    targetBottleneck: '下架 $499 后需依靠成熟多活动 Solo 用户向 Team $199 自然扩席闭合百万营收',
    files: ['src/kits.ts', 'frontend/Tracking.tsx', 'frontend/tracking.css'],
    verification: 'Solo 并行 ≥3 活动时渲染 .gt-teamHint，升级 Team 后自动消隐不打扰（E2E-15）',
  },
  {
    id: 327,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: 'R301–R330 三阶段冲刺自动化审计器与总账生成（npm run audit:sprint）',
    targetBottleneck: '确保新增 30 轮冲刺迭代与前 300 轮具备同等可审计性与文件溯源',
    files: ['scripts/audit-sprint-330.mjs', 'docs/iterations-330.md', 'package.json'],
    verification: '校验 30 轮唯一标题、引用文件真实存在、单测全绿与总账字节级一致',
  },
  {
    id: 328,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: '四代共 330 轮（R001–R330）跨阶段零冲突联合审计门禁',
    targetBottleneck: '防止新冲刺改动破坏 R001–R100、R101–R200 或 R201–R300 既有契约',
    files: ['scripts/audit-100.mjs', 'scripts/audit-team.mjs', 'scripts/audit-buyer-100.mjs', 'scripts/audit-sprint-330.mjs'],
    verification: 'audit、audit:team、audit:buyer、audit:sprint 四大审计套件联合执行 100% 通过',
  },
  {
    id: 329,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: 'Sprint 1–3 全函数与文档 CSP 契约测试集',
    targetBottleneck: '锁死 MCP JSON 格式、简报脱敏口径、扩席阈值及静态文档零脚本安全策略',
    files: ['test/first-order-sprint.test.ts'],
    verification: '覆盖 R301–R326 核心纯函数、漏斗分支与 public 开发者文档断言',
  },
  {
    id: 330,
    sprint: 'Sprint 3 · MCP 生态与伙伴扩席',
    title: 'E2E-01..15 全栈买家闭环与 320px 全新面板零横向溢出终验',
    targetBottleneck: '锁死从首次访问、极速破零、MCP 接入、首单支付到多活动扩席的完整端到端体验',
    files: ['scripts/e2e-buyer-suite.mjs', 'docs/next-iteration-plan-2027.md'],
    verification: '15 条全栈 Chromium + Worker + SQLite + Stripe E2E 链路与 320px/375px/1400px 验收全过',
  },
]

// 1. Structural assertions on R301–R330
assert.equal(sprintRounds.length, 30)
const expectedIds = Array.from({ length: 30 }, (_, i) => 301 + i)
assert.deepEqual(
  sprintRounds.map((r) => r.id),
  expectedIds,
)
assert.equal(new Set(sprintRounds.map((r) => r.title)).size, 30, 'All 30 sprint round titles must be unique')

for (const r of sprintRounds) {
  assert.ok(r.files.length >= 1, `R${r.id} must cite at least 1 repository file`)
  for (const rel of r.files) {
    if (rel === 'docs/iterations-330.md' && process.argv.includes('--write')) continue
    assert.ok(existsSync(resolve(root, rel)), `R${r.id} cites missing file: ${rel}`)
  }
}

// 2. Run first-order-sprint.test.ts via TAP and assert 0 failures
const tap = execFileSync(
  process.execPath,
  ['--import', 'tsx', '--test', '--test-reporter=tap', 'test/first-order-sprint.test.ts'],
  { cwd: root, encoding: 'utf8' },
)
assert.doesNotMatch(tap, /^not ok|# SKIP|# TODO/m, 'Sprint unit tests failed:\n' + tap)

// 3. Build & verify docs/iterations-330.md
const esc = (s) => String(s).replaceAll('|', '／')
const md = [
  '# ShareX 2027 Q1 首单破零与扩席三阶段冲刺总账 · R301–R330',
  '',
  '[2027 下一步迭代执行计划](next-iteration-plan-2027.md) · [R201–R300 付费买家百轮总账](iterations-300.md) · [R101–R200 团队百轮](iterations-200.md) · [R001–R100 基础百轮](iterations-100.md)',
  '',
  '本总账记录基于 2026-12-31 生产漏斗实测（`232` 访问 → `14` 注册点击 → `0` 站内注册 / `1` 试用 `0` 首帖）连续交付的 **3 个冲刺阶段共 30 轮迭代（`R301–R330`）**，至此与前序三套百轮共同构成 **330 轮（`R001–R330`）完整商业化与产品工程闭环**。',
  '',
  '运行 `npm run audit:sprint` 可自动核验全部 30 轮代码引用、CSP 安全契约与专项测试；运行 `npm run e2e:buyer` 执行 `E2E-01` 至 `E2E-15` 全栈 Chromium + Worker + SQLite + Stripe 端到端验收。',
  '',
  '| 轮次 | 所属冲刺 | 交付能力 | 解决的真实漏斗卡点 | 落地文件 | 自动化验收断言 |',
  '| --- | --- | --- | --- | --- | --- |',
  ...sprintRounds.map(
    (r) =>
      `| R${r.id} | ${esc(r.sprint)} | **${esc(r.title)}** | ${esc(r.targetBottleneck)} | ${r.files.map((f) => '`' + f + '`').join(' ')} | ${esc(r.verification)} |`,
  ),
  '',
]

const outPath = resolve(root, 'docs/iterations-330.md')
const expectedText = md.join('\n')
if (process.argv.includes('--write')) {
  writeFileSync(outPath, expectedText)
}
assert.ok(existsSync(outPath), 'Missing docs/iterations-330.md — run with --write first')
assert.equal(readFileSync(outPath, 'utf8'), expectedText, 'docs/iterations-330.md is out of sync')

console.log(
  JSON.stringify(
    {
      ok: true,
      range: 'R301-R330',
      roundsVerified: sprintRounds.length,
      sprints: ['Sprint 1 (R301-R310)', 'Sprint 2 (R311-R320)', 'Sprint 3 (R321-R330)'],
      cumulativeProgramRounds: 'R001-R330 (330 rounds)',
    },
    null,
    2,
  ),
)
