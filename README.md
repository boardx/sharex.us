# ShareX GTM Agent

[免费新品发布文案工具](https://sharex.us/launch) · [站内首单复盘](docs/first-customer.md) · 运营端使用 `npm run acquisition` 核对获客和正式首付汇总。


[打开工作台](https://sharex.us) · [月付方案](https://sharex.us/?trial=1) · [MCP 与 Agent API](https://sharex.us/agents#mcp) · [Platform 企业询价](https://sharex.us/?support=1&platform=1)

独立创业者和企业可从受众与目标开始，生成多渠道帖子，复核后发布，按活动追踪链接、线索和成交。开发者可用受限密钥编排起草、事件回传和效果分析。产品参考了 [Postiz 公开功能说明](https://github.com/gitroomhq/postiz-app)中的多渠道排期、自动化与分析概念。应用实现、接口适配器、表结构和页面均在空仓库独立编写，未引入 Postiz 代码、SDK 或素材。

Solo 每月 $39，Team 每月 $199，按工作区计费。两档和 7 天免卡试用均含 MCP 及 Agent API。Platform 通过企业询价评估集成需求，不提供自助结账。正式方案以[订阅说明](docs/billing.md)为准，历史测算中的 Agent 报价不再适用于新订阅。

## 第一次使用

1. 直接访问工作台体验演示日历。示例配图和模拟排期只保存在当前浏览器，重置入口在「使用帮助」。点击 AI 生成时会把输入提交给 Workers AI，避免输入秘密。点击「使用原文」可以跳过模型。
2. 新用户从[免费试用](https://sharex.us/?start=1)选择行业模板，填写产品、受众、目标与可选的落地页，确认同意服务条款和隐私说明。立即保存登录密钥到安全的密码管理器。再次使用时点击「登录工作区」。部署者的内部工作区使用本机私密文件 `.local/remote-owner.txt`，不可发给客户。登录后数据属于远程工作区，演示区和正式数据分开。浏览器会话有效期 12 小时。
3. 「AI 计划」按固定 24 小时或 7 天间隔生成草稿。自用工作区已有一项每周试点计划，点击「AI 计划」可更新或停止。到草稿箱检查事实、对照翻译，逐篇保存或审核。关闭页面也会继续运行云端任务，暂停计划不影响已经审核的帖子。
4. 「渠道管理」可为每个渠道保存一个账号的凭据。务必使用合法授权的业务或测试账号。保存仅验证格式，实际有效性需在平台复核。见[渠道资源和验收步骤](docs/channels.md)。
5. 「新建帖子」可选 1 至 6 个渠道。审核前检查文案、渠道、账号备注、平台 AI 内容标识和时间。已连接的渠道勾选直发后需二次确认。时间按当前设备所在时区输入，服务器保存绝对时间。未连接或取消勾选的渠道只会生成待办。在铃铛或日历中复制内容，到官方后台补充素材、声明和发布，再标记完成。
6. 在「新建帖子」填入目标受众、希望读者采取的行动、活动名和 HTTPS 落地页。发布文案会附上专属链接。使用外链前请确认平台允许，手动发布时复制含该链接的完整文案。链接参数按渠道和活动标记，落地页用 `sx_post` 识别帖子。
7. 在「效果追踪」切换渠道和活动，打开帖子手动登记已核实的线索、成交和美元金额。手动录入和 API 回传选一种，避免重复。统计展示最近更新的 500 条任务的累计值。点击即跳转请求，可能包含预览或重复访问。平台原生曝光、点赞、评论及商户结算仍需另行核对。演示区为模拟数据。
8. 登录后在「Agent API」按需创建起草、报表或转化密钥。每个用途单独保管和撤销，密钥只显示一次。第三方 Agent 不能批准发布或设置账号。通过 [MCP 配置](docs/api.md#连接-mcp-服务器)连接 Codex，或参考[开发指南](https://sharex.us/agents)和[机器可读规范](https://sharex.us/openapi.json)使用 REST API。
9. 每周计划按同名活动近 30 天计划发布且已交付的帖子累计表现选择写作方向。若累计点击达到 10 次，系统会根据线索与订单情况调整下一次起草的提示。只将写作建议提供给模型，最后由人复核。
10. 试用 7 天，无需银行卡。通过[方案与价格](https://sharex.us/?trial=1)主动订阅月付，结账时核对费用、收款方和续订说明。已订阅的用户可从原工作区打开 Stripe 门户查看发票、更新付款方式及取消续费。[账单说明](docs/billing.md)提供配置和验证步骤。[联系支持](https://sharex.us/?support=1)可处理身份核对与账单问题。

## 十名数字员工

打开[增长团队](https://sharex.us/?team=1)查看十个岗位的建议。先选择一项加入本周，按需生成工作稿，一周后对照计数复盘。[十岗首周交付与中英文草稿](docs/kickoff.md) · [使用说明和首周行动](docs/team.md) · [R101–R200 迭代总账](docs/iterations-200.md) · [自营年收目标复盘](docs/growth.md)。

运行 `npm run audit:team` 执行新增 100 项岗位行为测试和两组数据回放。使用 `npm run team:browser` 验证本地工作流。生产端通过 `npm run team:report` 查看自营工作区十个岗位的汇总，`npm run growth` 检查全站订阅及预算模型。

## 资源与商业运营

- [100 轮五维增长迭代总账](docs/iterations-100.md) · 覆盖用户画像、GTM、产品、商业模式与可用性各 20 轮独立维度迭代，运行 `npm run audit` 自动核验 100 轮交付物、营收模型与测试契约。
- [定价、年度营收假设、获客漏斗、预算与人员](docs/business.md) · [离线测算页](docs/planner.html) · `npm run model` 复算 2027 年十种情景（含年付预收、PLG 阶梯增购、精益双人高效与伙伴分销四条百万美元路径）。修改 `scripts/forecast.mjs` 中的假设后，用 `npm run model -- --html` 同步测算页。使用 `node scripts/planner-test.mjs` 在本机 Chrome 验证十种情景、输入和导出。
- [生产记录与域名回退](docs/release.md) · `npm run health` 验证双域名、Cron、接入指南及接口规范。用 `npm run metrics` 读取不含联系人和文案的远程汇总。试点联系人仅由有权限的负责人在 D1 的 leads 表查看。
- 本机已安排周一 09:00 的运营复盘，需本机 Codex 能运行。Cloudflare 每分钟发布调度与每周文案创作独立于本机。持续核对收入、获客、续费与服务交付成本需要补充订单及结算数据。
- [演示图制作记录](docs/art.md)。品牌图标来自 simple-icons 及本地文字标记。图标仅用于识别第三方平台，不表示任何合作关系。

## 本地开发

需要 Node.js 22.18 以上、npm 和 Chrome。应用采用 React、TypeScript、Vite、Workers 静态资源、Workers AI、D1 和 Cron。Wrangler 从锁文件安装。首次使用执行以下命令。

```sh
npm ci
npm run types
npm run check
npm test
npm run dev -- --ip 127.0.0.1 --port 8817
```

本地命令在编译完成后迁移本地 D1，生成 `.dev.vars` 与 `.local/local-owner.txt`，然后使用本地配置启动 Wrangler，AI 使用明确标注的本地模板。打开 http://127.0.0.1:8817。在另一个终端运行 `npm run browser`，使用专用的空白本地测试数据，覆盖草稿、排期、本地 Cron、手动完成、退出、手机、效果追踪、月付方案与 API 密钥的创建和撤销。该测试会在本地工作区创建任务，请勿给本地测试工作区连接真实账号。

## 部署与运维

当前配置指向正式数据库及两个域名。新环境请先替换服务名、域名、数据库和脚本中的正式地址。不要在其他账户复用现有密钥。Cloudflare 运行时绑定类型由 Wrangler 生成。

首次在独立环境部署时，先 `wrangler login` 并通过 `wrangler whoami` 确认账户。用 `npx wrangler d1 create <新的库名>` 新建数据库，替换 wrangler.jsonc 中 DB 的 ID 和名称。在控制台为目标域名配置代理记录，或为没有旧记录的主机名配置 Custom Domain。再执行下列命令。

```sh
node scripts/setup.mjs key
npx wrangler d1 migrations apply DB --remote
node scripts/setup.mjs remote owner "ShareX Studio"
npm run build
npx wrangler deploy --dry-run --secrets-file .local/vault.json
npx wrangler deploy --secrets-file .local/vault.json
```

加密主密钥仅在首次初始化时创建。已有线上环境使用 `npm run dry-run` 核对，记录云端 D1 恢复点、应用新增迁移（至 0006），再使用 `npm run deploy`。已有密钥由 Worker 保存，禁止重新生成并覆盖。登录密钥与主密钥备份由负责人放入受控密码库。

客户通过自助注册创建受试用和订阅权限控制的工作区。`scripts/setup.mjs` 仅用于内部免计费工作区，使用唯一 slug。脚本将随机密钥存入相应的本机私密文件，仅将摘要写入 D1。同一文件存在时重用，删除本地文件不会撤销远程权限。若需停用，先取消待发任务、停止周期计划并断开连接，再由管理员仅针对对应工作区更改 token_hash，旧会话随即失效，0004 的数据库触发器同时撤销该工作区的所有 Agent 密钥。生产版本尚无自助密钥重置、精细角色或自动 OAuth 刷新，按客户隔离工作区。

## 工程边界

- 静态资源通过 ASSETS 提供。Worker 的接口只接收同源 JSON，外部自动化使用受限 Bearer 密钥。详见 [API 与状态定义](docs/api.md)。
- 文案模型使用 [Workers AI Qwen](https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/)。体验区每日每地址最多 3 次、合计 25 次，自助试用每日每工作区 5 次，全部试用合计 120 次。Solo、Team 每日分别 20、40 次，网页、周期计划、工作稿、MCP 与 REST API 共用工作区额度，UTC 重置。直接提交已有稿件不消耗 AI 起草次数。模型不具备发布权限。结构、语言、长度、外链、数字检查未通过或服务不可用时返回保留原语言的模板。自动检查不能保证事实准确。
- Worker 每分钟最多处理 40 条人工待办、8 条直发和 1 个周期计划。积压时后续分钟处理。首版适合试点，扩容前需压测并引入队列、分区配额与平台限速。连续超过 5 分钟未收到心跳应检查触发器与 Worker 日志。
- 平台凭据以 AES-GCM 加密保存，附带工作区与渠道上下文。任务关联审核当时的连接 ID。撤销或更换账号后，旧排期不会改投其他账号。单条已开始的发送无法保证撤销。仅明确限流才有自动重试，最多三次尝试。回执不明先人工确认。
- 定期检查费用、D1 恢复点、AI 服务可用性、平台审核与令牌期限。正式扩大销售前需验证权限策略、真实渠道、支持与删除流程、隐私告知、商户收款与支出预算。
