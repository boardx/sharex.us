# ShareX 2027 下一步迭代执行计划（R301–R330 · 从漏斗破零到销售第一单与百万美金飞轮）

制定日期：2026-12-31 23:18（UTC+8）｜完成时间：2027-01-01（UTC+8）｜状态：**Sprint 1–3（`R301–R330`）已全部实现并通过 `E2E-01..15` 全栈验收**｜冲刺总账：[iterations-330.md](iterations-330.md)

---

## 一、最新线上真实漏斗快照与头号卡点诊断（2026-12-31 15:15 UTC）

通过 `npm run acquisition && npm run metrics` 从生产库读取的只读脱敏聚合基线（不含任何个人隐私或正文）：

| 漏斗阶段 | 2026-12-30 基线 | 2026-12-31 最新实测 | 阶段转化率 | 真实根因诊断 |
| --- | --- | --- | --- | --- |
| 1. 落地页访问（`page_requests`） | 176 | **232**（+56） | — | 自然检索与直接访问持续增长，顶部流量入口健康 |
| 2. 站内草稿预览（`ai_previews + template_previews`） | 0 | **0** | 0% | 访客在 `/zh`、`/en` 更倾向直接往下滑点「免费创建工作区」，不愿在未建号前写长简报 |
| 3. 点击注册入口（`signup_link_requests`） | 11 | **14**（+3） | 6.0% | 购买/尝鲜意向达标（高于 B2B 工具首屏 4%–5% 基准） |
| 4. 完成站内归因注册（`site_signups` / `all_signups`） | 0 / 1 | **0 / 1** | **0%（头号断点 #1）** | 中文 `Welcome.tsx` 强制要求一次性手填 **4 个必填长字段**，且落地页输裸域名（如 `myapp.com` 未带 `https://`）直接被原生 `type="url"` 拦截（对比英文 `/en` 仅需填工作区名即可秒开） |
| 5. 试用期写出首帖（`wrote_posts`） | 0 | **0 / 1** | **0%（头号断点 #2）** | 直接注册进入工作区后日历无私密草稿（`0 篇`），`Starter` 缺少免弹窗「一键按当前定位生成首组双语草稿」极速激活按钮 |
| 6. 带追踪短链真实交付（`site_delivered`） | 0 | **0** | — | 受阻于上游第 4、5 步，尚未跑出首条外部客户 `sharex.us/r/{id}` 真人点击 |
| 7. 发起结账与正式首付（`entered_billing` / `all_paid`） | 0 / 0 | **0 / 0** | — | **2027 年 1 月唯一北极星：打穿第 4→5→6 步，拿下第 1 单外部实付 Solo \$39 / Team \$199** |

---

## 二、下一步三阶段迭代路线图（R301–R330 · 2027 Q1 冲刺）

遵循 [first-customer.md](first-customer.md) 的科学实验纪律（每周聚焦打穿当前损耗最大的唯一漏斗断点，全栈 E2E 门禁先行，零代付、零虚荣刷量）：

### Sprint 1（`R301–R310` · 本轮立即交付）：站内注册与首帖破零冲刺
解决 **`14 次注册点击 → 0 次站内完成注册`** 与 **`1 个试用号 → 0 篇首帖`** 两大直接阻塞：

- **R301 裸域名自动 HTTPS 补全（`normalizeLandingInput`）**：用户在注册、新建草稿或编辑档案输入 `example.com/demo` 时自动补全为 `https://example.com/demo`，同时完整保留 `landing()` 对非 HTTPS、内网后缀、端口与嵌套短链的安全阻断。
- **R302 中文注册弹窗极速免填论文模式**：对齐 `/en` 低摩擦体验——仅强制要求「工作区名称 + 条款同意」，未填产品介绍/受众/目标时自动按工作区名称兜底初始化（用户仍可一键点选 4 类行业画像或随时在档案细化），彻底消除 14→0 的表单弃填。
- **R303 试用入门条（`Starter`）一键首组双语草稿破零**：当新试用工作区为 `0` 篇内容时，在 `Starter` 直接提供「一键生成首组双语草稿（小红书 + LinkedIn）」按钮，调用 AI（无 AI 时平滑回退本地模板）2 秒落库首批待审双语草稿并自动绑定档案落地页。
- **R304 试用期第 1 天直通「买家价值与回本体检」**：在 `Starter` 内置直达 `/?buyer=1` 快捷入口，让试用用户在首日即看清 `\$39 vs \$119 (Postiz+Dub)` TCO 节省账与首单闭环清单。
- **R305 扩展站内与伙伴推荐归因白名单**：在 `src/membership.ts` 与 `src/index.ts` 中将 `https://sharex.us/?buyer=1` 与 `https://sharex.us/en?trial=1` 纳入一等 `source_post` 合法归因目标，确保分享买家体检页或英文试用页的短链不丢归因。
- **R306 编辑定位档案裸域名兼容**：在工作区「定位与档案」保存入口接入 `normalizeLandingInput`，消除老用户补填落地页时的格式报错。
- **R307 新建/编辑帖子落地页失焦自动规范化**：在 `Compose.tsx` 落地页输入框 `onBlur` 与保存前自动规范化裸域名，实时刷新短链字符预算（58 字预留）。
- **R308 零隐私漏斗瓶颈自动诊断器（`scripts/funnel-diagnose.mjs`）**：新增 `npm run funnel` 命令与纯函数引擎 `diagnoseFunnel()`，读取 8 级漏斗聚合指标自动定位头号流失环节、校验最小样本量（`≥ 10`）并输出当周唯一整改动作。
- **R309 冲刺专项单元与接口契约测试（`test/first-order-sprint.test.ts`）**：覆盖裸域名补全与恶意内网拦截、极速免长文注册、`/?buyer=1` 推荐溯源及漏斗诊断状态机。
- **R310 全栈浏览器 E2E 闭环扩充（`scripts/e2e-buyer-suite.mjs`）**：在真实 Chromium + Worker + SQLite 套件中新增极速注册 + 裸域名补全 + `Starter` 一键首组双语草稿破零验证。

---

### Sprint 2（`R311–R320` · 已完成交付与 `E2E-14` 验证）：首周归因见效与「销售第 1 单」结账冲刺
**线上观察门槛**：线上 `all_signups ≥ 5` 且 `wrote_posts / trials_7d ≥ 50%`。
- **R311–R313 单帖服务端回传 curl 生成、暗社媒简介暗号包与 0 点击核验提示**：在 [kits.ts](../src/kits.ts) 与 [Gtm.tsx](../frontend/Gtm.tsx) 提供单帖专属 `curl` 命令复制、小红书/IG 主页简介短链+`SX-XXXX` 暗号一键复制及已交付 0 点击区分提示。
- **R314–R316 试用已沉淀资产收据、零转化内联 3 步埋点向导与 ≥1.0× 回本状态条**：在价格页动态展示 `.trialAssetReceipt`（归因帖数、点击数、受限密钥数零中断保留承诺），在效果追踪零转化态直接内联前后端 `sx_post` 接入脚本复制。
- **R317–R320 美元企业卡 PDF Invoice 报销说明、结账放弃细分诊断与 `E2E-14` 门禁**：完善价格页财务报销说明、多客户 1–5 户 Solo 起步指引、`diagnoseFunnel()` 待结算/放弃结账细分诊断及全栈浏览器回归。

---

### Sprint 3（`R321–R330` · 已完成交付与 `E2E-15` 验证）：MCP 开发者生态、合作伙伴简报与 Solo→Team 扩席冲刺
**线上观察门槛**：已完成首笔真实外部付费且单户月均人工支持稳定 `< 5 分钟`。
- **R321–R323 Claude Code / Codex / Cursor 无桥接 MCP 一键接入包**：在工作区 `KeyManager`、[/agents](../public/agents.html)（严守 `default-src 'none'` 零脚本 CSP）、[/agent-api](../public/agent-api.html) 与 [llms.txt](../public/llms.txt) 同步提供标准 Streamable HTTP 一键命令与 JSON 配置。
- **R324–R325 合作伙伴 7 天试点客户汇报简报与月度 GTM 体检复盘导出**：在效果追踪新增 `sharex-7day-pilot-readout.md` 一键下载，在买家体检新增 `sharex-monthly-review.md` 一键导出，把 Team \$199 月度 30 分钟复盘标准化。
- **R326–R330 Solo 并行 ≥3 活动自然升级 Team (\$199) 提示与 330 轮四代联合门禁**：上线 `.gt-teamHint` 非侵入扩席提醒、[audit-sprint-330.mjs](../scripts/audit-sprint-330.mjs)（`npm run audit:sprint`）、[iterations-330.md](iterations-330.md) 及 `E2E-01..15` 全视口（320px/375px/1400px）验收。
