# ShareX 2027 Q1 首单破零与扩席三阶段冲刺总账 · R301–R330

[2027 下一步迭代执行计划](next-iteration-plan-2027.md) · [R201–R300 付费买家百轮总账](iterations-300.md) · [R101–R200 团队百轮](iterations-200.md) · [R001–R100 基础百轮](iterations-100.md)

本总账记录基于 2026-12-31 生产漏斗实测（`232` 访问 → `14` 注册点击 → `0` 站内注册 / `1` 试用 `0` 首帖）连续交付的 **3 个冲刺阶段共 30 轮迭代（`R301–R330`）**，至此与前序三套百轮共同构成 **330 轮（`R001–R330`）完整商业化与产品工程闭环**。

运行 `npm run audit:sprint` 可自动核验全部 30 轮代码引用、CSP 安全契约与专项测试；运行 `npm run e2e:buyer` 执行 `E2E-01` 至 `E2E-15` 全栈 Chromium + Worker + SQLite + Stripe 端到端验收。

| 轮次 | 所属冲刺 | 交付能力 | 解决的真实漏斗卡点 | 落地文件 | 自动化验收断言 |
| --- | --- | --- | --- | --- | --- |
| R301 | Sprint 1 · 注册与首帖破零 | **裸域名自动 HTTPS 补全与安全边界保留** | 14 次注册点击输入裸域名被原生 type="url" 拦截弃填 | `src/shared.ts` `test/first-order-sprint.test.ts` | normalizeLandingInput 自动补全 https:// 且 landing() 严拒 HTTP/内网/端口/嵌套短链 |
| R302 | Sprint 1 · 注册与首帖破零 | **中文注册弹窗极速免长文模式（对齐 /en 低摩擦）** | 未预览直接点创建工作区需手填 4 个长必填框导致 14→0 流失 | `frontend/Welcome.tsx` `scripts/e2e-buyer-suite.mjs` | 仅必填工作区名称与条款同意，留空简报字段自动智能兜底初始化（E2E-13） |
| R303 | Sprint 1 · 注册与首帖破零 | **试用入门条（Starter）一键生成首组中英双语草稿** | 新注册试用工作区 0 篇内容（wrote_posts=0）空日历流失 | `frontend/Welcome.tsx` `frontend/main.tsx` `frontend/welcome.css` | 0 帖工作区点击一键生成小红书+LinkedIn 双语待审稿并自动绑定档案落地页（E2E-13） |
| R304 | Sprint 1 · 注册与首帖破零 | **试用期首日直达买家价值与 TCO 回本体检快捷入口** | 新试用用户未在首周感知 $39 vs $119 工具栈净省价值 | `frontend/Welcome.tsx` `frontend/main.tsx` | Starter 底栏直连 /?buyer=1 十角色圆桌与价值收据 |
| R305 | Sprint 1 · 注册与首帖破零 | **扩展一等推荐短链 source_post 归因目标白名单** | 指向 /?buyer=1 或 /en?trial=1 的推荐短链注册丢失来源归因 | `src/membership.ts` `src/index.ts` `scripts/api-test.mjs` | 白名单精确放行 /?buyer=1 与 /en?trial=1 并拦截带未信任参数的伪造来源 |
| R306 | Sprint 1 · 注册与首帖破零 | **工作区定位档案编辑裸域名自动规范化** | 存量试用工作区补填落地页时漏写 https:// 报错受阻 | `frontend/main.tsx` `src/shared.ts` | 保存获客档案前自动执行 normalizeLandingInput + landing 双重校验 |
| R307 | Sprint 1 · 注册与首帖破零 | **起草与周期创作弹窗落地页失焦即时规范化** | Compose 填写裸域名无法即时激活 58 字短链净字数预算 | `frontend/Compose.tsx` `src/shared.ts` | onBlur、draft、save 与 routine 配置全路径统一规范化 HTTPS 落地页 |
| R308 | Sprint 1 · 注册与首帖破零 | **零隐私 8 级漏斗头号瓶颈自动诊断器（npm run funnel）** | 人工核对多张表难以快速锁定当周唯一最高损耗环节 | `scripts/funnel-diagnose.mjs` `package.json` | 只读聚合 D1 漏斗、校验最小样本量并输出唯一处方动作 |
| R309 | Sprint 1 · 注册与首帖破零 | **破零冲刺纯函数与安全边界单元测试套件** | 防止放宽注册表单门槛时意外削弱 SSRF/内网 URL 安全护栏 | `test/first-order-sprint.test.ts` | 验证裸域名补全、6 类恶意 URL 阻断与多阶段漏斗状态机断言 |
| R310 | Sprint 1 · 注册与首帖破零 | **极速注册与一键首稿全栈浏览器 E2E 门禁（E2E-13）** | 确保前端表单、Worker 注册接口与 D1 落库端到端零回归 | `scripts/e2e-buyer-suite.mjs` | Playwright 实测 /?buyer=1 推荐进入 → 裸域名极速注册 → 一键生成 2 篇草稿 |
| R311 | Sprint 2 · 归因见效与首单结账 | **单帖专属服务端转化回传 curl 命令一键生成器** | 开发者核对 POST /api/events 时手工拼 postId 易出错 | `src/kits.ts` `frontend/Gtm.tsx` | Outcomes 参数预览内按当前 post.id 生成不含明文密钥的幂等 curl 示例 |
| R312 | Sprint 2 · 归因见效与首单结账 | **受限外链平台（小红书/抖音/IG）简介短链与自报暗号包一键复制** | 暗社媒渠道无法正文点外链导致种草带来的成交漏记 | `src/kits.ts` `frontend/Gtm.tsx` | buildRestrictedBioPack 按中英区域自动生成专属短链 + SX-XXXX 备注暗号包 |
| R313 | Sprint 2 · 归因见效与首单结账 | **已交付带链帖 0 点击状态区分提示（静态预览 vs 首次可达核验）** | 用户分不清静态参数预览与真实点击验证，或发出后未确认落地页可达 | `frontend/Gtm.tsx` | 在已交付且 clicks=0 的带链帖详情渲染清晰零污染核验指引 |
| R314 | Sprint 2 · 归因见效与首单结账 | **价格页「当前试用已沉淀资产收据」动态横幅** | 试用第 5–7 天进入价格页时缺乏“升级保留已有短链与密钥”的具象获得感 | `src/kits.ts` `frontend/Gtm.tsx` | computeTrialAssetReceipt 实时汇总归因帖数、点击数与受限密钥数（E2E-14） |
| R315 | Sprint 2 · 归因见效与首单结账 | **效果追踪页零转化态内联「3 步接入落地页 sx_post 自动归因」向导** | 有点击但 0 线索用户需跨页去 Agent API 找埋点脚本导致接入断层 | `frontend/Tracking.tsx` `frontend/tracking.css` `src/kits.ts` | leads+sales=0 时在漏斗正下方内联可折叠前后端归因代码一键复制（E2E-14） |
| R316 | Sprint 2 · 归因见效与首单结账 | **价格页 ≥1.0× 月费覆盖回本实证状态条** | 续费或转付费决策时未能将业务归因营收与 $39/$199 月费直观挂钩 | `src/kits.ts` `frontend/Gtm.tsx` | 当归因营收 ≥ 当前档位月费时自动展示 X.X× 价值回本凭证 |
| R317 | Sprint 2 · 归因见效与首单结账 | **企业信用卡结算与 Stripe PDF Invoice 财务报销透明说明** | B2B 顾问与企业团队因不确定能否自助开具美元报销发票而推迟刷卡 | `frontend/Gtm.tsx` | 价格页明示 Visa/Mastercard/Amex 结算与门户 PDF Invoice 下载且不含禁用旧档词 |
| R318 | Sprint 2 · 归因见效与首单结账 | **代运营与顾问 1–5 户独立 Solo 起步 vs 6+ 户 Platform 询价阶梯指引** | 小型工作室误以为服务 2 个客户必须签高价企业年框而放弃首单 | `frontend/Gtm.tsx` `docs/partner-playbook.md` | TCO 对比卡内联明确多客户物理隔离 Solo 起步路径与 Platform 询价分界 |
| R319 | Sprint 2 · 归因见效与首单结账 | **待结算会话（Pending）与结账放弃（Abandoned Checkout）细分诊断** | 将“已进 Stripe 未付完”与“根本没进结账页”混为一谈误导排查方向 | `scripts/funnel-diagnose.mjs` `test/first-order-sprint.test.ts` | diagnoseFunnel 独立区分 pending_checkout_settlement 与 checkout_abandonment_recovery |
| R320 | Sprint 2 · 归因见效与首单结账 | **试用资产收据、内联埋点向导与发票说明浏览器 E2E 门禁（E2E-14）** | 保障价格页与追踪页新增引导在桌面与 320px 窄屏下均零冲突零溢出 | `scripts/e2e-buyer-suite.mjs` | Playwright 实测 .trialAssetReceipt、.gt-onboardKit 展开及价格页合规断言 |
| R321 | Sprint 3 · MCP 生态与伙伴扩席 | **工作区内 Claude Code / Codex / Cursor Streamable MCP 一键配置包** | 开发者签发 sxa_ 密钥后仍需翻文档手敲不同客户端的 MCP 启动参数 | `src/kits.ts` `frontend/Gtm.tsx` | KeyManager 内联展开三类主流客户端无桥接远程 HTTP 配置与一键复制（E2E-15） |
| R322 | Sprint 3 · MCP 生态与伙伴扩席 | **中英文公开开发者指南（/agents 与 /agent-api）多客户端配置升级** | 外部开发者首次访问文档页需一眼确认零本地守护进程及零 AI 扣费交稿 | `public/agents.html` `public/agent-api.html` | 补充 Claude Code CLI 配置且严格保持 agents.html default-src none 零脚本 CSP |
| R323 | Sprint 3 · MCP 生态与伙伴扩席 | **llms.txt AI 检索入口同步无状态 MCP 命令与配额延续说明** | 外部大模型检索推荐 MCP 营销工具时缺少标准 CLI 连接范式 | `public/llms.txt` `test/first-order-sprint.test.ts` | llms.txt 同步收录 Claude Code 与 Codex Streamable HTTP 命令及 Solo/Team 权益 |
| R324 | Sprint 3 · MCP 生态与伙伴扩席 | **合作伙伴 7 天试点客户归因成果简报（.md）一键下载** | 顾问与代运营在第 7 天需花 1 小时手工整理脱敏数据向甲方汇报促长约 | `src/kits.ts` `frontend/Tracking.tsx` | 效果追踪一键下载 sharex-7day-pilot-readout.md 含脱水点击、EPC 与账目隔离声明（E2E-14） |
| R325 | Sprint 3 · MCP 生态与伙伴扩席 | **买家体检看板月度 GTM 工作流复盘报告（.md）一键导出** | 将 Team $199/月「每月 30 分钟运营复盘」标准化以锁定高贡献毛利率 | `src/kits.ts` `frontend/Buyer.tsx` `frontend/buyer.css` | BuyerBoard 顶栏一键导出 sharex-monthly-review.md 汇总十维得分与高优整改项（E2E-15） |
| R326 | Sprint 3 · MCP 生态与伙伴扩席 | **Solo 工作区并行 ≥3 营销活动自然升级 Team ($199) 智能提示条** | 下架 $499 后需依靠成熟多活动 Solo 用户向 Team $199 自然扩席闭合百万营收 | `src/kits.ts` `frontend/Tracking.tsx` `frontend/tracking.css` | Solo 并行 ≥3 活动时渲染 .gt-teamHint，升级 Team 后自动消隐不打扰（E2E-15） |
| R327 | Sprint 3 · MCP 生态与伙伴扩席 | **R301–R330 三阶段冲刺自动化审计器与总账生成（npm run audit:sprint）** | 确保新增 30 轮冲刺迭代与前 300 轮具备同等可审计性与文件溯源 | `scripts/audit-sprint-330.mjs` `docs/iterations-330.md` `package.json` | 校验 30 轮唯一标题、引用文件真实存在、单测全绿与总账字节级一致 |
| R328 | Sprint 3 · MCP 生态与伙伴扩席 | **四代共 330 轮（R001–R330）跨阶段零冲突联合审计门禁** | 防止新冲刺改动破坏 R001–R100、R101–R200 或 R201–R300 既有契约 | `scripts/audit-100.mjs` `scripts/audit-team.mjs` `scripts/audit-buyer-100.mjs` `scripts/audit-sprint-330.mjs` | audit、audit:team、audit:buyer、audit:sprint 四大审计套件联合执行 100% 通过 |
| R329 | Sprint 3 · MCP 生态与伙伴扩席 | **Sprint 1–3 全函数与文档 CSP 契约测试集** | 锁死 MCP JSON 格式、简报脱敏口径、扩席阈值及静态文档零脚本安全策略 | `test/first-order-sprint.test.ts` | 覆盖 R301–R326 核心纯函数、漏斗分支与 public 开发者文档断言 |
| R330 | Sprint 3 · MCP 生态与伙伴扩席 | **E2E-01..15 全栈买家闭环与 320px 全新面板零横向溢出终验** | 锁死从首次访问、极速破零、MCP 接入、首单支付到多活动扩席的完整端到端体验 | `scripts/e2e-buyer-suite.mjs` `docs/next-iteration-plan-2027.md` | 15 条全栈 Chromium + Worker + SQLite + Stripe E2E 链路与 320px/375px/1400px 验收全过 |
