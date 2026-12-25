# ShareX GTM Agent · 迈向 $1,000,000/年 销售目标的 100 轮五维迭代总账

本总账记录围绕 **2027 自然年 $1,000,000+ 订阅销售收入** 开展的 **100 轮连续多维迭代**。每 5 轮构成一个完整闭环波次（共 20 个波次），严格按 **用户画像 → GTM → 产品 → 商业模式 → 可用性** 五大核心支柱交替推进，确保相邻任意两轮均切换主维度，且 **100 个细分维度 100% 互不重复**。每一轮均对应仓库中真实落地的代码、数据模型、商业测算或自动化验证。

## 五大支柱与百万美金增长杠杆映射

| 核心支柱 | 迭代轮次 | 核心增长公式杠杆 | 关键落地模块 |
| --- | --- | --- | --- |
| **用户画像** | 20 轮（R001, R006 … R096） | 精准锁定高付费意愿客群，提升 `有效访问 → 试用率` 与 `ARPU`（$39 / $199 / $499） | `src/playbooks.ts`、`frontend/sample.ts`、`frontend/Welcome.tsx` |
| **GTM** | 20 轮（R002, R007 … R097） | 缩短获客验证周期，提升 `试用 → 激活率`、`激活 → 付费率`，降低混合 `CAC` | `src/gtm.ts`、`frontend/Tracking.tsx`、`public/agents.html`、`public/llms.txt` |
| **产品** | 20 轮（R003, R008 … R098） | 打通起草、合规预检、排期直发与归因复盘闭环，支撑多渠道高频留存 | `src/index.ts`、`src/channels.ts`、`src/generate.ts`、`frontend/Compose.tsx` |
| **商业模式** | 20 轮（R004, R009 … R099） | 引入年付预收（10×月费）消除现金流缺口，借助 PLG 阶梯增购突破人力上限 | `src/billing.ts`、`src/membership.ts`、`scripts/forecast.mjs`、`docs/planner.html` |
| **可用性** | 20 轮（R005, R010 … R100） | 消除密钥遗失、误操作与移动端溢出摩擦，建立生产级日志与追踪可观测性 | `frontend/main.tsx`、`frontend/ui.tsx`、`wrangler.jsonc`、`scripts/audit-100.mjs` |

---

## 第 1–20 轮（波次 1–4）：精准画像锚定、免卡试用破冰与档案基座

| 轮次 | 核心维度 | 独立细分维度 | 百万美金营收杠杆与量化假设 | 落地实现与代码文件 |
| --- | --- | --- | --- | --- |
| R001 | 用户画像 | 独立 SaaS 创始人画像建模 | 锚定 Solo 档（$39/月·年贡献 1,950 单/$27.3 万）高频自助获客需求 | `src/playbooks.ts`、`frontend/sample.ts` |
| R002 | GTM | 注册弹窗一键画像带入 | 消除空白表单填写阻力，支撑有效访问 → 试用 10%+ 转化基线 | `frontend/Welcome.tsx`、`frontend/welcome.css` |
| R003 | 产品 | 工作区获客档案持久化更新接口 | 新增 `POST /api/profile`，支持试用与订阅期内持续迭代产品定位 | `src/membership.ts`、`src/index.ts` |
| R004 | 商业模式 | 双周期（月付/年付）价格契约定义 | 定义 Solo/Team/Agent 月付与 10 倍月费年付（$390/$1,990/$4,990）标准常数 | `src/shared.ts`、`src/membership.ts` |
| R005 | 可用性 | 一次性工作区密钥本地备份卡下载 | 提供离线 `.txt` 密钥卡片下载，降低无密码体系下次日失联流失 | `frontend/Welcome.tsx`、`frontend/welcome.css` |
| R006 | 用户画像 | B2B 咨询与高客单服务团队画像 | 锚定 Team 档（$199/月·年贡献 $46.9 万主力营收）线索预约跟进痛点 | `src/playbooks.ts`、`frontend/sample.ts` |
| R007 | GTM | 痛点切入型 20 分钟演示预约剧本 | 内置 B2B 诊断预约获客模板，缩短首条追踪帖发布时间至 5 分钟内 | `src/playbooks.ts`、`frontend/Compose.tsx` |
| R008 | 产品 | 演示工作区四类真实商业画像切换器 | 将原生活类示例升级为四类可切换商业日历，保留访客本地草稿不丢失 | `frontend/main.tsx`、`frontend/sample.ts` |
| R009 | 商业模式 | 内部工作区与自助会员权限双轨兼容 | 确保自用内部工作区免计费运行，同时对客户工作区严格执行试用与账期边界 | `src/membership.ts`、`scripts/api-test.mjs` |
| R010 | 可用性 | 工作区设置面板内联定位编辑器 | 在已登录工作区提供默认简报、受众、目标与落地页一站式修改弹窗 | `frontend/main.tsx` |
| R011 | 用户画像 | 双语出海与跨境硬件软件团队画像 | 覆盖海内外双市场测款客群，激活中英文跨区渠道组合高客单续费价值 | `src/playbooks.ts`、`frontend/sample.ts` |
| R012 | GTM | 演示画像至试用套餐自动映射承接 | 访客切换演示画像后点击试用自动预选对应 Solo/Team/Agent 方案 | `frontend/main.tsx`、`frontend/Welcome.tsx` |
| R013 | 产品 | 品牌写作规范跨帖子默认继承机制 | 将 `profile.brand` 自动注入新建帖子与周期计划简报，减少重复约束输入 | `frontend/Compose.tsx`、`src/membership.ts` |
| R014 | 商业模式 | 试用期四步激活里程碑与升级引导 | 在日历顶部量化展示「起草→连渠道→发布→追踪」进度与剩余试用天数 | `frontend/Welcome.tsx`、`frontend/main.tsx` |
| R015 | 可用性 | 320px–390px 移动端注册弹窗零溢出排版 | 针对小屏折叠画像标签与密钥操作组，确保手机端注册零横向滚动条 | `frontend/welcome.css`、`scripts/signup-test.mjs` |
| R016 | 用户画像 | AI Agent 开发商与垂直系统集成商画像 | 锚定 Agent API 档（$499/月·年流失仅 2%·首年累计贡献 $3,983）高留存客群 | `src/playbooks.ts`、`frontend/sample.ts` |
| R017 | GTM | GTM 助手页八大实战剧本直达矩阵 | 在 GTM 助手页集中陈列 8 套 7 天获客实验剧本，一键带入多渠道起草器 | `frontend/main.tsx`、`src/playbooks.ts` |
| R018 | 产品 | 获客档案服务端输入净化与协议校验 | 拦截控制字符、超长文本与非 HTTPS/内网落地页，拒绝受限密钥越权改档案 | `src/membership.ts`、`src/shared.ts`、`scripts/api-test.mjs` |
| R019 | 商业模式 | 按套餐分层每日 AI 推理配额阶梯 | 执行体验 3 次、试用 5 次、Solo 20 次、Team 40 次、Agent 80 次毛利保护墙 | `src/index.ts`、`frontend/Gtm.tsx` |
| R020 | 可用性 | 注册跳出拦截与密钥未保存防丢提醒 | 展示一次性密钥期间挂载 `beforeunload` 保护并隐藏右上角误关按钮 | `frontend/Welcome.tsx`、`frontend/welcome.css` |

---

## 第 21–40 轮（波次 5–8）：7 天双帖对比实验、全链路归因与自助接入

| 轮次 | 核心维度 | 独立细分维度 | 百万美金营收杠杆与量化假设 | 落地实现与代码文件 |
| --- | --- | --- | --- | --- |
| R021 | 用户画像 | 独立开发者免卡首发冷启动细分场景 | 针对有代码无流量的独立开发者提供同行交流式首发话术框架 | `src/playbooks.ts` |
| R022 | GTM | A/B 双切入角度一键切换芯片 | 在起草器提供痛点提问、场景对比、清单干货、顾虑解答四类实验角度 | `src/playbooks.ts`、`frontend/Compose.tsx` |
| R023 | 产品 | 已发布高转化帖一键复用改写工作流 | 在帖子详情与漏斗诊断栏提供「复用改写」，固定落地页快速生成下一轮变体 | `frontend/main.tsx`、`frontend/Tracking.tsx` |
| R024 | 商业模式 | 客户客单价回本门槛交互速算器 | 在方案页按客户客单价实时折算年回本所需成交单数，提升 $199/$499 成交率 | `frontend/Gtm.tsx`、`frontend/gtm.css` |
| R025 | 可用性 | 落地页前端零依赖 `sx_post` 捕获脚本生成 | 一键复制无第三方 Cookie 的 `sessionStorage` 隐藏表单注入代码，降低接入耗时 | `frontend/Gtm.tsx`、`frontend/gtm.css` |
| R026 | 用户画像 | 市场与销售协同型中小企业运营主管画像 | 围绕市场投放与销售跟进对账断层设计「流程复盘拆解」剧本 | `src/playbooks.ts` |
| R027 | GTM | 追踪短链自动注入 `utm_content` 帖子标识 | `/r/{id}` 跳转时自动补齐 `utm_content={postId}`，无缝兼容 GA4 与 PostHog | `src/gtm.ts`、`scripts/api-test.mjs` |
| R028 | 产品 | 服务端幂等转化回传代码模板向导 | 在 Agent API 页内嵌带 `SHAREX_EVENT_KEY` 规范的 Node/Workers 回传示例 | `frontend/Gtm.tsx`、`public/agents.html` |
| R029 | 商业模式 | Team 套餐月度复盘交付物自动化降本 | 一键生成标准化 7 天获客复盘清单，压缩人工售前与售后支持工时消耗 | `frontend/Tracking.tsx`、`scripts/forecast.mjs` |
| R030 | 可用性 | 兼容 Excel 中文编码的成效归因 CSV 导出 | 带 UTF-8 BOM 导出点击、线索、成交、销售额及两级转化率明细表 | `frontend/Tracking.tsx` |
| R031 | 用户画像 | 线上闭门直播与实操工作坊主办方画像 | 针对教培、咨询与社区型主理人提供无虚假紧迫感的报名招募剧本 | `src/playbooks.ts` |
| R032 | GTM | 漏斗断点自动诊断与下一步行动建议引擎 | 自动识别「高点击零线索」「有线索零成交」「重复记账异常」并定位到具体帖子 | `frontend/Tracking.tsx` |
| R033 | 产品 | `GET /api/report` 服务端多维查询过滤 | 支持按 `campaign`、`channel`、`status` 精确过滤报表，降低外部 Agent 轮询开销 | `src/index.ts`、`public/openapi.json`、`scripts/api-test.mjs` |
| R034 | 商业模式 | Solo/Team 付费工作区内嵌 Agent API 升档横幅 | 将原本被动触发的 HTTP 402 拦截转化为清晰的 $499 套餐权益升级入口 | `frontend/Gtm.tsx`、`frontend/main.tsx` |
| R035 | 可用性 | 日历顶部 GTM 成效脉搏条实时转化率展示 | 在日历与助手页展示累计点击、线索、成交及点击转线索率，一屏掌控漏斗 | `frontend/Gtm.tsx` |
| R036 | 用户画像 | 沉睡潜客唤醒与产品更新订阅者画像 | 将技术更新日志转化为客户省时场景，激活曾访问未付费的观望人群 | `src/playbooks.ts` |
| R037 | GTM | 买前顾虑拆解与合规边界透明化促单剧本 | 面向高客单采购决策者正面回应人工终审、隐私去重与接入成本三大顾虑 | `src/playbooks.ts`、`docs/business.md` |
| R038 | 产品 | 转化事件工作区内原子级去重与冲突检测 | 通过 SQL 唯一约束与触发器确保重试返回 `duplicate: true`，篡改金额返回 409 | `migrations/0003_gtm.sql`、`src/gtm.ts`、`scripts/api-test.mjs` |
| R039 | 商业模式 | 自用试点来源归因与客户业务成交严格分账 | `leads.source_post` 仅统计 ShareX 自身试点来源，绝不混入客户活动销售额 | `migrations/0004_access.sql`、`src/index.ts`、`docs/business.md` |
| R040 | 可用性 | 链接预取与 HEAD 探测流量免计费防虚高 | `/r/{id}` 过滤 `HEAD` 与 `Sec-Purpose: prefetch`，减少社交预览造成的虚假点击 | `src/gtm.ts`、`scripts/api-test.mjs` |

---

## 第 41–60 轮（波次 9–12）：多渠道合规预检、AI 反幻觉与高效编排

| 轮次 | 核心维度 | 独立细分维度 | 百万美金营收杠杆与量化假设 | 落地实现与代码文件 |
| --- | --- | --- | --- | --- |
| R041 | 用户画像 | 国内图文种草与私域沉淀运营者画像 | 针对小红书、微信公众号、知乎与企微/飞书组合提供本土化表达策略 | `src/channels.ts`、`src/generate.ts` |
| R042 | GTM | 24 渠道外链政策分级与限流规避指引 | 标注直链友好、外链受限（小红书/抖音/IG/TikTok）与长文专栏三类投放策略 | `src/channels.ts`、`frontend/Compose.tsx`、`frontend/Extras.tsx` |
| R043 | 产品 | 追踪链接 58 码点预算前置扣减与短帖徽标 | 填写落地页后自动为 X/微博等短帖动态显示 82 字净预算徽标，杜绝超长失败 | `src/offline.ts`、`frontend/Compose.tsx` |
| R044 | 商业模式 | 零外部 LLM 账单失控的本地模板优雅降级 | 配额耗尽或上游超时自动回退保留原语言的渠道化模板，锁定单客技术成本上限 | `src/generate.ts`、`src/offline.ts`、`src/index.ts` |
| R045 | 可用性 | 正文重复粘贴网址实时检测与防双链提醒 | 当已配置落地页且正文又出现 `http(s)://` 时高亮提示编辑删除重复链接 | `frontend/Compose.tsx` |
| R046 | 用户画像 | 海外开发者社区与技术买手受众画像 | 针对 X、LinkedIn、Bluesky、Reddit、Discord 定制无硬广口吻的同行讨论体 | `src/generate.ts`、`src/channels.ts` |
| R047 | GTM | 周期计划基于近 30 天真实转化表现的自适应调优 | 同活动满 10 次点击后按「零线索/零成交/已成交」三态自动切换下轮写作重心 | `src/index.ts`、`README.md` |
| R048 | 产品 | AI 输出数字、外链与 `@全体` 注入硬核拦截 | 校验模型输出中的网址与数字必须源于原始简报，阻断幻觉报价与群发骚扰标签 | `src/generate.ts`、`test/generate.test.ts` |
| R049 | 商业模式 | 外部 Agent 三权分立（起草/回传/报表）商业护城河 | 强制外部 Agent 只能递交待审草稿而不能直发，满足企业合规采购以支撑 $499 定价 | `src/gtm.ts`、`public/openapi.json`、`scripts/api-test.mjs` |
| R050 | 可用性 | 草稿箱按关键词、渠道与营销活动多维分拣 | 支持高产团队与 API 接入方在数百条待审稿中按活动快速筛选、复核与清理 | `frontend/Calendar.tsx`、`frontend/main.tsx` |
| R051 | 用户画像 | 微信公众号长图文深度内容创作者画像 | 适配公众号首行 32 字标题加换行正文结构及固定封面素材合规提审流 | `src/channels.ts`、`src/publish.ts`、`test/publish.test.ts` |
| R052 | GTM | `llms.txt` 与 OpenAPI 3.1 开发者生态自然获客 | 提供 AI 编程助手可直接读取的机器规范与 Node.js 零依赖示例，降低 API 获客成本 | `public/llms.txt`、`public/openapi.json`、`public/agents.html` |
| R053 | 产品 | 渠道凭据绑定快照与换绑旧排期自动熔断 | 排期锁定审核当时的 `connection` ID，账号重连或断开后旧任务绝不误投新号 | `src/scheduler.ts`、`scripts/api-test.mjs` |
| R054 | 商业模式 | 每分钟有界 Cron 批处理控制边缘计算成本 | 单次 Tick 严格限制最多 26 条 D1 语句与 8 次外部直发，保障高毛利多租户运行 | `src/scheduler.ts`、`test/scheduler.test.ts` |
| R055 | 可用性 | 直发二次授权确认与平台 AI 标识合规提醒 | 勾选直发账号提交排期前强制二次确认，提醒需挂 AI 声明的平台改用人工发布 | `frontend/Compose.tsx` |
| R056 | 用户画像 | 企业内部协同（企微/飞书/Slack/Telegram）运营画像 | 支持将获客动态与线索跟进清单同步至带 HMAC 签名或群机器人的内部频道 | `src/channels.ts`、`src/publish.ts`、`test/publish.test.ts` |
| R057 | GTM | 渠道管理页按海内外区域与直发能力精准检索 | 帮助跨国与本土客户 3 秒盘点已连接渠道、支持直发平台与手动发布入口 | `frontend/Extras.tsx`、`frontend/extras.css` |
| R058 | 产品 | 不明回执（`unknown`）防盲目重发保护状态机 | 网络中断或回执超时一律置为待核实而非自动重发，杜绝品牌账号重复发帖事故 | `src/publish.ts`、`src/scheduler.ts`、`test/scheduler.test.ts` |
| R059 | 商业模式 | 试用或订阅到期自动取消待发排期止损机制 | Cron 与接口双端拦截过期工作区写入与待发任务，同时保留历史报表促进续订唤醒 | `src/index.ts`、`scripts/api-test.mjs` |
| R060 | 可用性 | 待处理通知收件箱集中聚合人工与异常任务 | 顶部铃铛红点实时汇总 `manual`、`unknown`、`failed` 任务，一键跳转复核完成 | `frontend/main.tsx`、`scripts/browser-test.mjs` |

---

## 第 61–80 轮（波次 13–16）：年付现金流引擎、PLG 增购与百万美金路径推演

| 轮次 | 核心维度 | 独立细分维度 | 百万美金营收杠杆与量化假设 | 落地实现与代码文件 |
| --- | --- | --- | --- | --- |
| R061 | 用户画像 | 预算敏感但追求全年确定性的年付型个体户画像 | 年省 $78（$390/年）锁定独立顾问与创作者全年使用周期，消除月度短期流失 | `frontend/Gtm.tsx`、`public/terms.html` |
| R062 | GTM | 方案页「按年预付 · 省 2 个月」高对比切换器 | 直观展示折合月费与立省金额（省 $78 / $398 / $998），拉升首单年付选配率 | `frontend/Gtm.tsx`、`frontend/gtm.css` |
| R063 | 产品 | Stripe 双周期（月付/年付）受限配置校验器 | `configured()` 校验 6 个独立 `price_` ID 且互不重叠，未配年付时安全闭锁返回 503 | `src/billing.ts`、`test/billing.test.ts` |
| R064 | 商业模式 | 年付预收消除现金流峰值缺口模型（情景 7） | 45% 年付占比下全年确认收入 $104.0 万、净收款达 $194.2 万，资金缺口降至 $6,964 | `scripts/forecast.mjs`、`docs/business.md` |
| R065 | 可用性 | 结账幂等锁、防重复扣款与手动放弃恢复流程 | 36 分钟结账锁配合固定幂等键及「关闭上次结账」按钮，防止客户误开多笔订阅 | `src/billing.ts`、`frontend/Gtm.tsx`、`test/billing.test.ts` |
| R066 | 用户画像 | 从单人试水成长为多渠道团队的扩张型客户画像 | 识别 Solo 客户在跑通首单归因后向 Team 协同复盘升级的自然生命周期 | `docs/business.md`、`scripts/forecast.mjs` |
| R067 | GTM | 试点意向收集页（`/?trial=1`）低门槛留资转化 | 对暂不立即注册工作区的访客提供合规同意留资入口并记录首触点帖子归因 | `src/index.ts`、`docs/api.md`、`scripts/api-test.mjs` |
| R068 | 产品 | Webhook 拉取最新已结清账单强校验（拒绝伪造完成态） | 收到月付或年付事件后回查 `latest_invoice` 实付美分、币种与周期，防未付开通 | `src/billing.ts`、`test/billing.test.ts` |
| R069 | 商业模式 | PLG 阶梯增购百万美金路径模型（情景 8） | 仅需 88% 基准流量（新签 2,402 家），靠 3% 月增购率实现 $102.0 万收入与 $16.8 万盈余 | `scripts/forecast.mjs`、`docs/business.md` |
| R070 | 可用性 | Stripe 结账回跳自动轮询对账与状态即时反馈 | `/?billing=success` 自动短周期刷新最多 6 次并明确提示切勿重复付款 | `frontend/Gtm.tsx`、`scripts/signup-test.mjs` |
| R071 | 用户画像 | 建站机构、营销代运营与 SaaS 渠道伙伴画像 | 借助服务商伙伴联合演示切入 Team 与 Agent 客户，降低冷启动获客摩擦 | `docs/business.md`、`scripts/forecast.mjs` |
| R072 | GTM | 伙伴分销高转化低 CAC 获客组合（情景 10） | 流量降至 85%、激活×1.12、成交×1.15、CAC×0.8、年付 25%，实现 $111.6 万收入与 $31.0 万盈余 | `scripts/forecast.mjs`、`docs/business.md` |
| R073 | 产品 | 异步支付待确认锁定期保护（防二次下单冲突） | 银行转账等异步支付未结清前自动延长锁定期并屏蔽结账链接，待成败回执后再解锁 | `src/billing.ts`、`test/billing.test.ts` |
| R074 | 商业模式 | 精益双人售前高效百万美金路径（情景 9） | 售前上限锁死 2 人，靠自助剧本与归因向导压缩 45% 售前耗时，达成 $101.7 万年收入 | `scripts/forecast.mjs`、`docs/business.md` |
| R075 | 可用性 | 离线交互式营收测算页年付占比与增购率实时调节 | `docs/planner.html` 支持 10 种预设情景切换、双新增滑杆推演与月度 CSV 导出 | `scripts/planner.html`、`docs/planner.html`、`scripts/planner-test.mjs` |
| R076 | 用户画像 | 高合规要求企业采购与财务审计干系人画像 | 提供清晰的自动续费、取消生效边界、隐私数据用途与删除工单承诺 | `public/terms.html`、`public/privacy.html` |
| R077 | GTM | 公开演示区零门槛体验转正式工作区漏斗 | 未登录访客可完整体验周/月/列表日历、效果漏斗与本地排期，降低认知门槛 | `frontend/main.tsx`、`scripts/browser-test.mjs` |
| R078 | 产品 | 权责发生制递延收入与现金变动双分录自动配平 | `forecast.mjs` 对月付与年付分批核验 `期末现金 == 经营盈余 + 递延收入` 恒等式 | `scripts/forecast.mjs`、`scripts/revenue.mjs` |
| R079 | 商业模式 | 扣款逾期（`past_due`）宽限与续费恢复留存机制 | 账单失败不延长账期但引导前往 `billing.stripe.com` 门户补缴，补缴成功即时恢复权限 | `src/billing.ts`、`frontend/Gtm.tsx`、`test/billing.test.ts` |
| R080 | 可用性 | 跨工作区表单防串号（`X-ShareX-Workspace`）校验 | 多标签切换账号时拦截陈旧页面写入并返回 409 提示刷新，杜绝跨租户误操作 | `frontend/ui.tsx`、`src/index.ts`、`scripts/api-test.mjs` |

---

## 第 81–100 轮（波次 17–20）：极致可用性、数据可携、安全加固与可观测性

| 轮次 | 核心维度 | 独立细分维度 | 百万美金营收杠杆与量化假设 | 落地实现与代码文件 |
| --- | --- | --- | --- | --- |
| R081 | 用户画像 | 高频日更型全键盘效率运营者画像 | 针对每日排期多条帖子的重度付费用户优化无鼠标操作路径，提升周活跃留存 | `frontend/main.tsx` |
| R082 | GTM | 成效页「表现对比」按渠道与按活动双视角排行 | 支持按销售额、成交、线索或点击一键重排并下钻明细，快速锁定高 ROI 投放方向 | `frontend/Tracking.tsx`、`frontend/tracking.css` |
| R083 | 产品 | 全局键盘快捷键（`N`/`D`/`A`/`?`）及输入框防误触 | 非弹窗且非编辑态下一键唤起新建帖子、草稿箱、效果追踪与帮助面板 | `frontend/main.tsx` |
| R084 | 商业模式 | 脱敏工作区全量业务数据 JSON 导出降低采购顾虑 | 支持一键导出活动、排期与转化记录（不含任何密钥与凭据），消除企业锁定顾虑 | `frontend/main.tsx` |
| R085 | 可用性 | 生产级 Workers 结构化日志与分布式追踪（Traces）开启 | 启用 `observability.traces`（采样率 0.1）与查询串脱敏，统一 JSON 结构化日志输出 | `wrangler.jsonc`、`wrangler.local.json`、`src/index.ts` |
| R086 | 用户画像 | 跨时区远程协作与全球发行团队画像 | 自动识别当前设备时区并在底栏常驻提示，服务端统一以 UTC 毫秒绝对时间调度 | `frontend/main.tsx`、`frontend/Compose.tsx` |
| R087 | GTM | 发布统计页 7/30/90 天交付健康度可视化横条图 | 分渠道直观呈现直发回执、人工完成、排期中与异常占比，支撑每日运营巡检 | `frontend/Extras.tsx`、`frontend/extras.css` |
| R088 | 产品 | AES-GCM 渠道凭据工作区与渠道上下文绑定加密 | 密文附加 `['sharex.connection.v1', workspace, channel]` AAD，防跨租户密文移植 | `src/vault.ts`、`test/scheduler.test.ts` |
| R089 | 商业模式 | 旋转主密钥级联吊销会话与委托密钥安全止损 | 更新 `workspaces.token_hash` 即刻令旧 Cookie 会话失效并由触发器清空全部 Agent 密钥 | `migrations/0004_access.sql`、`src/index.ts`、`scripts/api-test.mjs` |
| R090 | 可用性 | 未登录与已登录双通道客户支持与删数工单闭环 | 支持无需登录提交账单/密钥求助、登录后申请数据删除，按 IP 与工作区限流防刷 | `frontend/Support.tsx`、`src/membership.ts`、`scripts/api-test.mjs` |
| R091 | 用户画像 | 移动端随时巡检排期与补录线下成交的创始销售画像 | 手机小屏自动切换列表日历与卡片式漏斗明细，支持外出面谈后即时登记成交额 | `frontend/Calendar.tsx`、`frontend/tracking.css`、`scripts/browser-test.mjs` |
| R092 | GTM | 零隐私泄露远程运营汇总脚本（`npm run metrics`） | 仅汇总近 7 天申请、渠道归因、任务状态与 Agent 权限计数，不触碰正文与联系人 | `scripts/metrics.mjs`、`README.md` |
| R093 | 产品 | 90 天过期账单事件、已结工单与线索自动清理巡检 | 每整点 Cron 自动清理过期会话、计数器及超 90 天留资记录，严守数据最小化承诺 | `src/index.ts`、`public/privacy.html` |
| R094 | 商业模式 | 严格 CSP、同源校验与 Stripe 域名白名单防钓鱼 | 静态页与 API 全量配置严格 CSP，结账与门户跳转强制核验 `*.stripe.com` 精确源 | `public/_headers`、`src/billing.ts`、`test/billing.test.ts` |
| R095 | 可用性 | 网络抖动离线缓存提示与防旧请求乱序覆盖保护 | 通过递增请求代数（`generation.current`）丢弃乱序响应，断网时保留缓存并提供重试 | `frontend/main.tsx` |
| R096 | 用户画像 | 多活动并行测试的精细化增长负责人画像 | 支持同一工作区并行推进新品、工作坊、案例拆解等多条独立 `campaign` 归因线 | `frontend/Tracking.tsx`、`frontend/Calendar.tsx` |
| R097 | GTM | 双域名健康探针与 Cron 心跳监控（`npm run health`） | 自动校验根域、`www` 308 保留参数跳转、OpenAPI、`llms.txt` 及 5 分钟内调度心跳 | `scripts/health.mjs`、`docs/release.md` |
| R098 | 产品 | OpenAPI 3.1 渠道上限与运行时目录零漂移一致性契约 | 确保 `public/openapi.json` 的 25 个渠道枚举与码点上限同 `src/channels.ts` 严格一致 | `public/openapi.json`、`src/channels.ts`、`scripts/audit-100.mjs` |
| R099 | 商业模式 | 五条百万美金年营收达标情景与压力测试矩阵闭环 | 覆盖基线月付、年付零缺口、PLG 增购、双人精益、伙伴低 CAC 及百万净盈余压力测试 | `scripts/forecast.mjs`、`docs/planner.html`、`docs/business.md` |
| R100 | 可用性 | 100 轮五维交付物、代码契约与财务恒等式自动化审计 | 通过 `npm run audit` 一键自动核验 100 轮维度唯一性、关联文件、OpenAPI 与营收模型 | `scripts/audit-100.mjs`、`package.json` |
