# ShareX · 运营验证与 V2 界面交接

2026-12-27 北京时间 14:36。本文是本次实验记录，只读引用中央 portfolio-backlog.json 的 sharex 行。唯一进度由中央维护。项目试点负责人为 ShareX Agent，通用组件、导航和契约归中央 owner。线上基线为 31e46e6 和 Worker 1c90b0db-25f3-43de-acc5-9627c56c4c91。本次未改线上代码、权限、额度或真实采集。

## 运营边界

B03 中央签收覆盖本人访问与隔离，B08 覆盖自有域两个方向投递及工单回读。后台展示历史汇总。无法从正式页面提交审批或启动执行。首个操作阻塞在 B12 的持久审批与 B13 审计证据。B04 中央导航可独立推进。

项目本地通过 node --import tsx --test integrations/admin/{operations,pilot,verify-release}.test.mjs integrations/resources/ledger.test.mjs test/{mail-policy,growth,billing,scheduler,generate}.test.ts scripts/subscription-journey.mjs 。69 个测试全部通过，原始测试回执在 output/ops-pilot/rehearsal.txt。没有真实模型、外部信件与真实交易。该数字包含组件回归，不能计为 69 条线上旅程。

- B05 的 15 项 HTTP 检查和 D1 调度时间来自 output/admin-v2/history.json 的 12:34:53 快照。离线测试验证调度竞争、超时与未知回执。连续云端性能、Agent 时序和项目读量未验。
- B06 仅合成事件，重放去重、同意撤回、跨项目拒绝、剔除内部与商户成交。未证明真实访客身份与许可，G3 关闭。
- B07 真实 Worker 代码配模拟 Stripe，三档订阅的试用、结账、权益开通、续费失败恢复、取消已测。独立合成分账用例以美分复算 3900 − 500 − 143 − 100 = 3157。缺少费用明细时为未知。未向 Stripe 提交退款，真实结算和交付未验。
- B09 模拟营销退订、投诉转人工、补证停止执行以及事务模板。自有地址 E2 与客户实际送达分开。未开启外发或营销。
- B10、B11 仅本地模拟资源分配和质量判定，缺少预算即降级，禁止付费回退，保留履约额度。未实测模型质量、项目单价或真实抵扣。
- B12、B13 仅 Node 临时 SQLite 测试。双连接按版本、修订和动作摘要核验，使用独立幂等键，审批与审计同事务。唯一效果为测试库插入一条标记，模拟执行后回执未入队即中断，关闭再打开数据库并推进逻辑时钟 25 小时，仅对账一次。无回执保持未知，不盲重试。未实际等待 25 小时，未验证真实进程崩溃、分布式并发、正式审批、远程执行或计费账单。临时库测试结束清理。

15:00 由 ShareX 项目 Agent 复核统一账本与新增证据。中央冻结决策契约后预计 1 个工作日可把此次合成用例迁到中央适配器测试，在无外部副作用的环境复核独立进程故障与恢复。生产执行器和真实权限无启用时间。

## 给中央 owner 的界面提取说明

从项目根目录运行 node integrations/admin/extract-v2.mjs 和 node integrations/admin/specimen-browser.mjs 。输出 output/ops-pilot/layout/，唯一可复用的脱敏样本为 specimen.mjs、fixture.json 和 preview.html，以 SHA256SUMS 校验。截图为本地合成演示。未另建共享库，不把此样本挂载为线上后台。无真实身份、公开接口、真实快照、外部资源或网络调用。

- 原 runtime/dashboard.mjs 的导航与主区、侧栏、标题、9 个模块、网格和图标保留。可迁移 metrics、card、row、bar、ring、milestone、evidence、note 等表现组件。文本与 HTML 模板仅限受信静态文案，禁止将外部字段直接拼接为 HTML。runtime/style.mjs 的布局和断点沿用。runtime/client.mjs 仅保留片段导航、语言切换和标签页偏好。
- 保留九模块固定次序，复用中央 foundation/worker.mjs 的逐模块 GET 响应。fixture.json 中的数组仅为本地渲染样例。单项严格限定 v、project_id、area、state、count。未知与受限均用 null，已验证计数用非负安全整数。fixture 只接受 fixture 项目标记。其他项目必须使用自身服务端确认的 scope，并逐项鉴权，未授权模块不得传到客户端。
- 冻结接口只传单个计数，无法直接支持 20 个业务视图的趋势序列、采样时间、价格、收入目标、任务分母和额度口径。保留各项目的本地聚合映射，中央统一制定扩展前不增加线上字段。ShareX 历史点、价格、计算器、品牌、资源数值、时间、决策建议、身份、登录校验和业务执行均已从示例剥离。
- 预览使用固定演示 nonce 与合成身份，仅供离线比对。部署方必须使用真实受保护入口、项目专属受众与签名核验、逐请求 nonce 和 no-store。不要共享主站 Worker、令牌或任何真实数据。
- 本地 1440 和 375 像素、中英文、九模块共 36/36。未在其余九个项目运行，不代表它们已上线。中央可与源版本逐项比对后自行合入唯一底座。

## 2026-12-27 15:09 CST · B05/B06/B07/B13 项目侧验收

ShareX Agent 在原 sharex-admin 上增加具名 NerveSummary.read()，不接受参数，默认 HTTP 路由仍由原 owner JWT 校验。中央仅可在管理员按需读取时通过 NERVE_SHAREX 指向该入口。机器信任边界为同账户有权发布服务绑定的管理员。未开公网传输、定时轮询、通用采集、自动审批或任何写入。中央绑定与登录读回由中央独立验收。

- 生产版本 1422a62f-b190-4225-9158-c45483ac8e34 全量，路由不变，workers.dev 与预览关闭。异常先移除中央绑定，再将 sharex-admin 回退至 a10f3001-2dd5-4083-b85c-554c57da26e2。主业务 Worker 和 D1 无迁移。
- 复验使用 node --test integrations/admin/runtime/nerve*.test.mjs。隔离 Miniflare 两个 Worker 和本地 D1 覆盖无参 RPC、重复读取、错误参数、超界、匿名 HTTP、无业务源、过期和敏感字段剔除。生产固定 SQL 在 07:07:50 UTC 读取 29 行、写入 0 行，通过本地中央 reader.project 与 classify。每次最多扫描 8 × 101 条业务表源记录，另有主键查询和 SQLite 内部操作。任一表超过 100 行整组不可用，扩容前需要分表预算与复验。源记录上限与供应商计量行数不同。
- 共享账户近 31 天 GraphQL 估计 D1 读取 152856510，基于中央已核 Workers 已含额度核算。项目 token 无订阅账单接口权限，未单独验证实际发票。未向中央传资源量、金额、个人信息或 1–4 人的小样本。历史不回退，过期按原始 UTC 判断。以中央 2.0.2 字段及 operations-read v1 为准。
- requests 为累计工具请求，dailyRequests 为 UTC 当日。eligible、converted 为官网归因注册和其中有首付记录的工作区。registered、trials、members、subscriptions、cancelled 排除内部结账测试。queued、published、channels、tasks、completed 仅自营工作区，tickets 为当前站内加邮件未结工单，unsubscribed 为当前退订记录。heartbeatAgeSec 为最近一次调度距查询的秒数。无独立订单、自动交付或到账证明时不推算。源查询时点不表示发生了新交易。
- 本机证据位于 output/admin-rpc/ 下的 deployed.json、anonymous.json、tests.txt、usage.txt 和 check.json。项目侧通过不代表中央已可用。
