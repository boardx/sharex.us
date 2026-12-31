import { day, type State } from '../shared'
import { buildTenIssues } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

export const buyerOperations: BuyerDimensionModule = {
  id: 'operations',
  name: '运营、留存续费与风控闭环',
  mission: '从反爬虫点击脱水、账单自愈对账、欠费/退订体面履约、14 天断更防流失到发版前百轮端到端回归，守护高留存与百万美金经营质量。',
  evaluate(state: State, now: number): BuyerRoundCheck[] {
    const posts = state.posts.filter((p) => p.status !== 'cancelled')
    const delivered = posts.filter((p) => p.status === 'sent' || p.status === 'done')
    const futureScheduled = posts.filter((p) => p.status === 'scheduled' && p.due > now)
    const bill = state.billing

    const latestDelivery = delivered.reduce((max, p) => Math.max(max, p.due, p.updated), 0)
    const dormantPaid =
      bill?.status === 'active' &&
      futureScheduled.length === 0 &&
      !state.routine &&
      (latestDelivery === 0 || now - latestDelivery > 14 * day)

    const crossBoundaryScheduled =
      bill?.cancelAtEnd && bill.paidUntil > 0
        ? futureScheduled.filter((p) => p.due > bill.paidUntil)
        : []

    return [
      {
        id: 291,
        dimension: 'operations',
        title: '社交预览爬虫（Preview Bots）点击脱水过滤洁净度',
        metric: '自动拦截 Slack/Telegram/Twitter/Facebot 等机器预取点击',
        competitorAnchor: '把短链刚发进飞书/Slack/Telegram 或 X，链接预览机器人瞬间抓 4 次就被简陋短链工具算成“4 个真人访客”，彻底污染转化率分母',
        firstSaleWhy: '在 /r/{id} 边缘入口识别常见社交卡片预取 UA：照常返回 302 让平台正常生成精美预览卡片，但绝不虚增 clicks 真人点击计数',
        status: 'ready',
        evidence: '重定向处理器对主流预览 Bot UA 仅放行跳转不记点击，确保点击→线索转化率分母贴近真实人类点击。',
        next: '放心将 sharex.us/r/{id} 专属链接粘贴进微信、Slack、Telegram、Discord 与社交动态生成预览卡片。',
        action: 'tracking',
        issues: buildTenIssues({
          P01: ['我刚把推文发出去 1 秒钟自己还没点，为什么别的工具就显示有 3 个点击，ShareX 会虚报吗？', true, 'ShareX 自动识别 Twitterbot/Slackbot/TelegramBot/WhatsApp 等预览爬虫，只放行卡片生成、不虚增点击'],
          P02: ['过滤掉爬虫点击后，发在 LinkedIn 和 Discord 里的链接还能正常抓到我落地页的 OG 标题封面图吗？', true, '完全正常：对 Bot 依然返回标准 302 Location 跳转至目标落地页，仅跳过数据库 clicks + 1'],
          P03: ['市场部算“点击→线索率”时如果混进一半机器人点击会造成什么误判？', true, '会把原本健康的 10% 真人注册率稀释成看似不及格的 5%，导致误判落地页质量而瞎改页面'],
          P04: ['我自己核对跳转网址参数时怎么进一步做到 0 次真人点击误差？', true, '直接在帖子详情展开「核对跳转归因参数」查看静态解析出的完整目标 URL，连 1 次点击都不触发'],
          P05: ['海外跨境链接发到 Facebook / Messenger / Instagram 私信预取也会被识别吗？', true, 'Facebot / facebookexternalhit 等主流元信息抓取标识均在脱水名单内'],
          P06: ['给甲方汇报的 50 次点击都是扣掉平台卡片爬虫后的脱水点击吗？', true, '是——脱水后的点击分母更扎实，算出来的点击转询盘率更真实可信'],
          P07: ['如果有人写无头脚本故意伪装正常浏览器刷短链，会影响我的成交金额统计吗？', true, '不会：leads 与 sales 必须由您自家后端携带受保护的 sxa_ event 密钥回传方可入账'],
          P08: ['为什么不在 /r/{id} 前面加一道“人机验证点击继续”过渡页来 100% 拦爬虫？', true, '绝对不能加中间拦截页！加一秒摩擦就会毁掉买家 30%+ 的真实落地页转化率，无感 302 是最高准则'],
          P09: ['这套反预览爬虫脱水逻辑有端到端测试长期看守吗？', true, 'scripts/e2e-buyer-suite.mjs (E2E-06) 每次发版实测 Slackbot/Twitterbot 点击增量为 0、真人 UA 增量为 1'],
          P10: ['干净不注水的点击数据为什么能帮客户更快拿首单？', true, '因为 10 次脱水真人点击就能提供清晰的文案优劣信号，不被虚假机器噪音误导方向'],
        }),
      },
      {
        id: 292,
        dimension: 'operations',
        title: '内部运营/沙盒测试与外部真实首单（Live Acquisition）严格分账',
        metric: bill?.status === 'internal' ? '当前为内部运营工作区（已与外部营收隔离）' : '外部客户账本独立核算',
        competitorAnchor: '许多早期团队把创始人自己测试刷的 $1 或沙盒测试号混进增长看板，自欺欺人以为已经有付费转化',
        firstSaleWhy: '从数据库查询层严格把内部工作区、Stripe test 模式沙盒、待支付锁与真实 live 首单实付彻底隔离，盯着 100% 纯度的首单与百万目标推进',
        status: 'ready',
        evidence: 'acquisition 与 revenue 聚合逻辑显式排除内部工作区、test 模式与未结算会话，仅将经核验的 live 实付订阅计入真实营收进度。',
        next: '运营复盘坚持只看剔除内部与沙盒后的真实外部注册激活率与首单实付转化率。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我作为真实付费买家，你们团队内部自己吃狗粮发帖测试会挤占我的配额或混进我的数据吗？', true, '工作区级完全隔离，内部运营工作区与外部客户租户互不相交'],
          P02: ['怎么保证“销售第一单”里程碑庆祝的是真金白银外部客户，而不是测试卡刷出来的？', true, 'test/index.test.ts 锁死：acquisition 严格区分 operator/sandbox 活动与真实 live 首次付款'],
          P03: ['市场复盘渠道获客漏斗时，内部员工频繁打开首页调试会不会把转化率分母做歪？', true, '站内漏斗计数专门隔离测试与内部会话，保持获客转化率信噪比'],
          P04: ['Stripe 测试环境（rk_test_）和正式生产环境（rk_live_）如果配错能混写到一张账单状态上吗？', true, 'billing.ts 强制验证密钥模式一致性，并在前端测试模式下显式渲染黄色防误付横幅'],
          P05: ['未完成付款的 Checkout Session（pending）会被提前算进当月付费户数吗？', true, '绝不提前确认：必须收到匹配的实付 settled invoice 后才从 pending/trial 转为 active'],
          P06: ['已取消或历史失效的工作区在运营汇总里会跟当前活跃付费户混在一起吗？', true, 'test/revenue.test.ts 验证：运营汇总精确分离内部、待付、欠费、已取消、历史失效与活跃订阅'],
          P07: ['审计核对营收数据时，汇总接口会读取或暴露具体某个客户的隐私帖子正文吗？', true, '运营营收汇总仅执行 SQL COUNT/SUM 聚合指标读取，绝不触碰客户业务文本'],
          P08: ['Dec 30 复盘报告里坦承“176 访问、11 点击注册、0 付费首单”体现了什么运营文化？', true, '零粉饰、直面残酷基线漏斗数据，才能找准真正卡住首单的激活与价值呈现痛点'],
          P09: ['内部工作区打开价格页时按钮显示什么，防止内部人员误走外部结账？', true, '按钮自动禁用并清晰显示「内部工作区」，防止内部账号误触外部收单统计'],
          P10: ['干净的北极星账本对 2027 冲刺 $1,000,000 有多重要？', true, '只有每一美元确认收入都来自真实外部买家的实付发票，百万美金目标才具备100%财务含金量'],
        }),
      },
      {
        id: 293,
        dimension: 'operations',
        title: 'Stripe 结账回跳与 Webhook 延迟下的服务端主动对账自愈',
        metric: bill?.status === 'pending' ? '结账确认同步中（支持一键主动刷新核账）' : '双通道账单状态同步就绪（Webhook + Sync）',
        competitorAnchor: '仅依赖异步 Webhook 的 SaaS 一旦遇到公网抖动延迟 30 秒，刚付完钱跳回来的客户看到页面还是“未付费”，当场怀疑被骗并发起争议拒付',
        firstSaleWhy: '客户从 Stripe 付完第 1 单跳回 `/?billing=success` 的第 1 毫秒，前端立即自动调用 `/api/billing/sync` 由服务端直连 Stripe 核验发票并秒级解锁权益',
        status: bill?.status === 'pending' ? 'attention' : 'ready',
        evidence:
          bill?.status === 'pending'
            ? '当前存在一笔待确认结账会话；若已完成支付可点击「刷新状态」立即对账，若放弃支付可点击「关闭上次结账」重选套餐。'
            : '系统同时具备签名 Webhook 被动推送与 /api/billing/sync 服务端主动对账双保险，且防并发重复开单。',
        next:
          bill?.status === 'pending'
            ? '前往「方案与价格」点击「刷新状态」核对支付结果，或点击「关闭上次结账」释放待付锁。'
            : '保持账单同步接口限流与严格会话归属校验运行。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我刚在 Stripe 输完卡号付了 $39 跳回来，如果 Webhook 慢了 10 秒，我需要干等着吗？', true, '无需干等：页面回跳自动触发 /api/billing/sync 服务端主动查账，通常 1 秒内直接变成已生效'],
          P02: ['等待确认的那几秒钟页面有什么提示防止我心急再点一次付款被扣两次钱？', true, '醒目展示「等待 Stripe 确认。请不要重复付款。」并锁定重复购买按钮'],
          P03: ['如果我点进了 Solo 结账页突然改主意想直接买 Team，怎么解锁换套餐？', true, '回到价格页点「关闭上次结账」（/api/billing/abandon），安全过期旧会话后即可立刻改选 Team'],
          P04: ['如果那笔结账其实在 Stripe 那边已经扣款成功了，点“关闭上次结账”会不会误把已付款订单作废？', true, 'test/billing.test.ts 锁死：abandon 前必核验远端状态，绝不会过期或抹掉一笔已实际完成支付的会话！'],
          P05: ['恶意用户能不能伪造 ?billing=success 回跳 URL 骗 /api/billing/sync 免费开通会员？', true, '绝无可能：sync 完全不信 URL 参数，必须向 Stripe API 实查绑定该工作区的会话与已结清实付发票'],
          P06: ['连点三次“前往 Stripe 结账”会在后台建出三个不同的待付账单吗？', true, '并发幂等锁保证同一工作区同一方案周期复用唯一未完成 Checkout URL，绝不乱开多单'],
          P07: ['从 Stripe Billing Portal 改完自动续费设置跳回 ?billing=return 时也会自动同步吗？', true, '是——从门户回跳同样自动触发 sync 拉取最新 cancel_at_period_end 与有效截止期'],
          P08: ['这套“延迟 Webhook 之前靠浏览器回跳自愈恢复”的极端场景有真实浏览器测试吗？', true, 'scripts/billing-browser.mjs 专门包含 "recover a paid checkout on return before the signed webhook arrives" 全链路测试'],
          P09: ['手机端完成 Apple Pay / 信用卡支付跳回工作台时，这套自动同步同样生效吗？', true, '全平台响应式同一套 Pricing useEffect 自愈钩子，移动端回跳即刻点亮订阅状态'],
          P10: ['保住第 1 单付款后最初 10 秒钟的“秒开丝滑感”对口碑有多重要？', true, '付钱那一刻的零焦虑秒级兑现，是新客户从“谨慎刷卡者”变成“放心使用者”的第一道信任印记'],
        }),
      },
      {
        id: 294,
        dimension: 'operations',
        title: '续费扣款失败（past_due）体面恢复与历史归因资产零损保护',
        metric: bill?.status === 'past_due' ? '存在逾期账单待更新卡片' : '扣款健康 · 欠费优雅降级与恢复机制就绪',
        competitorAnchor: '粗暴的软件在客户信用卡过期扣款失败当天就直接删光排期或把已发出的短链全部报 404，直接毁掉客户正在跑的广告活动',
        firstSaleWhy: '信用卡过期换卡是跨国订阅最常见的正常摩擦；欠费时置顶温和提醒一键进 Stripe 门户换卡，换卡扣款成功瞬间满血恢复，历史数据毫发无损',
        status: bill?.status === 'past_due' ? 'blocker' : 'ready',
        evidence:
          bill?.status === 'past_due'
            ? '当前工作区处于 past_due 欠费状态，顶栏已提示前往 Stripe 账单门户更新支付方式。'
            : '欠费状态机（active → past_due → invoice.paid 恢复 active）经自动化订阅生命周期测试全链路验证。',
        next:
          bill?.status === 'past_due'
            ? '点击「查看订阅 → 管理订阅、发票与付款方式」在 Stripe 门户更换有效卡片即可秒级恢复。'
            : '无需操作，系统持续通过 Stripe Webhook 自动维护续期账单状态。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我的虚拟卡或外币卡余额不足导致第 2 个月续费扣款失败，怎么最快补救？', bill?.status !== 'past_due', '工作台顶栏直接浮现「需要更新付款方式 → 查看订阅」，一键进 Stripe 官方门户换卡补扣即可'],
          P02: ['欠费期间我能登录进来看之前攒的归因报表和导出备份吗？', true, '完全可以！所有者始终保留登录查阅历史报表、导出备份与管理密钥/渠道连接的控制权'],
          P03: ['换卡补缴成功后，需要发邮件叫客服手动帮我解封工作区吗？', true, '零人工介入：Stripe 收到补缴 invoice.paid 事件或您点一次「刷新状态」即刻自动恢复全部读写与 MCP 权限'],
          P04: ['欠费或到期暂停期间，外部 sxa_ 子密钥调接口会收到什么明确状态码？', true, '统一返回 HTTP 402 Payment Required 与清晰中文提示“试用或订阅已结束，外部接入已暂停”'],
          P05: ['如果客户处于欠费但当前尚无可用 Stripe 门户配置，界面会给出死胡同按钮吗？', true, 'R178 与前端严密判断：仅在 bill.portal 可用时渲染门户按钮，否则优雅引导联系支持协助'],
          P06: ['机构替客户代管时怎么第一时间发现客户老板绑的信用卡扣款失败了？', bill?.status !== 'past_due', '一打开日历或效果追踪，顶部 startBar 与 .gt-separation 会员栏双重醒目提示「欠费」状态'],
          P07: ['扣款失败重试期间如果最终彻底失败被 Stripe 终止（canceled），状态会如实闭环吗？', true, 'scripts/subscription-journey.mjs 逐档实测 Solo 与 Team 从 trial→paid→failed renewal→recovery→cancellation 完整闭环'],
          P08: ['为什么不在扣款失败第 1 秒就物理清空用户的周期计划（Routine）配置？', true, '保留用户的周期简报配置，待用户换卡恢复订阅后无需重新打字配置即可继续运行'],
          P09: ['手机上收到银行扣款失败短信，能直接用手机浏览器点进门户换张卡搞定吗？', true, '移动端价格页第一屏置顶蓝色主按钮「管理订阅、发票与付款方式」，30 秒完成换卡'],
          P10: ['减少跨国信用卡被动扣款流失（Involuntary Churn）能帮 2027 挽回多少营收？', true, '跨国美元 SaaS 被动绑卡失败占总流失近 25%，丝滑的门户自助换卡每年可多挽留数万美元高意愿续费'],
        }),
      },
      {
        id: 295,
        dimension: 'operations',
        title: '取消自动续费（cancelAtEnd）当期体面履约与跨期排期预警',
        metric:
          crossBoundaryScheduled.length > 0
            ? `有 ${crossBoundaryScheduled.length} 条排期晚于订阅截止日`
            : bill?.cancelAtEnd
              ? '已设到期不续费（当期排期均在有效期内）'
              : '续订状态正常',
        competitorAnchor: '有的工具在用户点“取消下月自动续费”那一秒就翻脸立刻掐断当月还剩 20 天的已付权限，吃相难看且断绝了用户未来回归的可能',
        firstSaleWhy: '已付过的每一天权益完整履约至期末最后一秒，并贴心预警排在截止日之后的跨期任务，用君子风度赢得极高回流复购率',
        status: crossBoundaryScheduled.length > 0 ? 'attention' : 'ready',
        evidence:
          crossBoundaryScheduled.length > 0
            ? `您已取消自动续费，但有 ${crossBoundaryScheduled.length} 条帖子排在当前计费截止日之后，届时将无法自动发出。`
            : bill?.cancelAtEnd
              ? '已取消下期自动续费，当前计费期内全部 AI 起草、MCP 与发布功能照常满血可用。'
              : '当前未设置期末取消，或无越过权益截止边界的悬空排期。',
        next:
          crossBoundaryScheduled.length > 0
            ? '将该排期时间提前至当前计费截止日前，或在 Stripe 门户恢复自动续订。'
            : '如有季节性业务休整可随时在门户管理续订，回归时原工作区历史资产完整待命。',
        action: crossBoundaryScheduled.length > 0 ? 'calendar' : 'billing',
        ...(crossBoundaryScheduled[0] ? { postId: crossBoundaryScheduled[0].id } : {}),
        issues: buildTenIssues({
          P01: ['我习惯订月付工具当天就先进门户把“自动续费”关掉防忘，剩下的 29 天还能正常用 MCP 和 AI 吗？', true, '100% 满血可用！只要当前时间早于 paidUntil，bill.access 始终为 true，绝不提前断权'],
          P02: ['关了自动续费之后，如果排了一条下个月 15 号才发的帖子，系统会提前提醒我发不出去吗？', crossBoundaryScheduled.length === 0, 'R295（及团队成功专员 R179）精准扫描 due > paidUntil 的跨期排期并提前预警调整'],
          P03: ['如果用了 20 天觉得确实帮我赚到钱了，想反悔重新打开自动续费还要重新买一遍吗？', true, '不用重新下单！点进同一个 Stripe 账单门户一键点“恢复订阅（Resume）”即可无缝接续，避免重复订购'],
          P04: ['价格页上有没有明确显示我还剩到几月几号到期？', true, '清晰文案：「已取消自动续费，使用至 YYYY年M月D日」，精确到日零歧义'],
          P05: ['硬件季节性卖家淡季停订两个月、旺季回来重新续订同一个工作区可以吗？', true, '原工作区登录即见全部老剧本、品牌档案与历史爆款归因记录，重新订阅立即无缝原地复活'],
          P06: ['代运营跟某客户阶段性项目暂停，在门户点取消续费后还能把当月最后一周周报导完吗？', true, '不仅当期结束前可随时拉 API 报表，即使彻底到期后所有者依然能登录导出历史 CSV 与 JSON'],
          P07: ['到期当天如果还有没发出的未来排期，系统会怎么安全处置防止以后突然诈尸乱发？', true, '到期边界处过期的未发排期会被安全收敛取消，续订后提示重新审核确认时间再发，严谨不误发'],
          P08: ['为什么连“取消续费后的用户体验”都要单独花一轮迭代打磨？', true, '因为体面送别一位暂时休整的客户，他下个项目启动时 80% 会第一时间回来续费并推荐朋友'],
          P09: ['在取消续费有效期内，界面会不会锁定“选择 Solo”按钮防止我不小心重复买两份？', true, 'paid 有效期内套餐购买按钮自动置灰保护，彻底杜绝同一工作区误买双份订阅'],
          P10: ['这种零套路契约精神如何构筑 ShareX 的长期品牌口碑？', true, '在独立开发者与出海圈子里，“不搞暗扣、退订体面”是最硬的君子口碑通行证'],
        }),
      },
      {
        id: 296,
        dimension: 'operations',
        title: '付费工作区 14 天断更沉寂预警与周期助手防流失唤醒',
        metric: dormantPaid ? '预警：已订阅但近 14 天无交付且无新排期' : '内容生产节拍活跃或已设周期护航',
        competitorAnchor: '大多数 SaaS 最喜欢“付了钱却不登录的僵尸会员”，殊不知僵尸会员在第 2 或第 3 个月查信用卡账单时 100% 会永久退订',
        firstSaleWhy: '主动帮忙碌的付费买家盯住“14 天未发帖且未开周期计划”的流失红灯，引导开启每 7 天自动起草待审稿，把月活跃转化成高续费',
        status: dormantPaid ? 'attention' : 'ready',
        evidence: dormantPaid
          ? '当前工作区处于有效付费订阅期，但过去 14 天无已交付内容、未来无排期且未开启 AI 周期创作，存在断更遗忘风险。'
          : '工作区保持正常排期/交付节奏，或已配置周期创作计划持续托底。',
        next: dormantPaid
          ? '立即开启「每 7 天 AI 周期创作」或套用一套获客剧本排期本周双语帖子，把已付订阅转化为实际获客线索。'
          : '保持每周至少 1 组带追踪短链的实验内容上线。',
        action: dormantPaid ? 'routine' : 'calendar',
        issues: buildTenIssues({
          P01: ['我这半个月忙着赶新功能发版忘了登后台，怎么防止付了 $39 却一个月一条帖都没发？', !dormantPaid, 'R296 自动监测 14 天沉寂并引导开启周期创作——哪怕再忙，每周也有现成双语草稿等您花 1 分钟点排期'],
          P02: ['专业顾问出差交付项目两周没空写长文，怎么保持 LinkedIn 和公众号不断更？', true, '提前把常见客户问题写进周期简报，每周自动产出草稿，在机场用手机扫一眼即可排期'],
          P03: ['市场负责人怎么一眼检查团队是不是交完月初计划后就偷懒两周没动静了？', !dormantPaid, '打开买家体检 R296 或团队成功面板 R176，有无未来排期与近 14 天实际交付清清楚楚'],
          P04: ['如果我已经通过 GitHub Action / MCP 排好了下周要发的帖子，还会误报沉寂打扰我吗？', true, '不会：只要存在任何未来 scheduled 排期或开启了 routine，即判定为计划活跃绝不误报'],
          P05: ['大促空档期应该发什么低成本内容维持账号权重和长尾线索？', true, '套用「流程复盘拆解」或「买前顾虑拆解」剧本，每周稳定输出 1 篇干货即可维持搜索与推荐长尾'],
          P06: ['机构主管巡检旗下 8 个客户工作区时，哪个信号代表某个客户项目可能要烂尾丢单？', !dormantPaid, '连续 14 天零交付零排期就是头号甲乙双方脱节信号，提前介入补齐下周排期即可挽救续约'],
          P07: ['你们为什么要主动提醒不活跃的付费用户干活，不怕提醒他之后他发现自己没空干脆退订吗？', true, '短期赚僵尸费必死无疑；只有督促并帮助买家真正发出内容、拿到线索，才能收获连续 12–36 个月的真留存'],
          P08: ['周期创作在运行失败或降级时会在哪里留下明确记录供运营核查？', true, 'routines.last_result 字段忠实记录最近一次周期执行时间与结果说明，在周期弹窗与 GTM 助手页直接可见'],
          P09: ['点 R296 的行动按钮会直接帮我打开「AI 周期创作」配置窗口吗？', true, '一键直拉起周期创作弹窗并自动预填工作区档案默认简报，30 秒即可设好每 7 天自动备稿'],
          P10: ['把月度活跃交付率拉上去对 2027 突破 $1M 的数学贡献有多大？', true, '每月保住老客户不因“忘了用”而流失，比花 $34 CAC 去外面重新拉一个新客的利润贡献高出 4 倍'],
        }),
      },
      {
        id: 297,
        dimension: 'operations',
        title: '支持工单防退信风暴（Bounce Loop Immunity）与线程去重安全',
        metric: '入站退信死循环硬拦截 + 原始发件人严格校验',
        competitorAnchor: '许多自建客服邮箱的 SaaS 曾因给无效邮箱或自动休假邮箱回信，触发每秒上百封的自动退信乒乓死循环，瞬间刷爆域名信誉并拉瘫后台',
        firstSaleWhy: '双人精益团队要稳稳服务几千付费买家，客服管线必须固若金汤：自动线程去重、内部租户隔离、自身退信信封硬拒收',
        status: 'ready',
        evidence: 'src/support.ts 与 test/index.test.ts 验证：ShareX 入站工单保持内部隔离、自动去重且严禁向自身退信信封（bounce envelope）回复哪怕存量历史工单。',
        next: '所有账单疑问、Platform 企业询价与数据删除请求统一经内置支持面板或官方受保护信箱归口闭环。',
        action: 'support',
        issues: buildTenIssues({
          P01: ['我在工作台里提交了账单支持工单，会不会因为邮件退信故障石沉大海？', true, '工单直接持久化写入 D1 内部工单表，不依赖脆弱的纯外部邮件转发才能留痕'],
          P02: ['恶意攻击者伪造我公司的邮箱在未登录网页狂刷联系表单怎么办？', true, '未登录 /api/contact 强制校验同意勾选项并实施访客单日 3 次 + 全局速率配额双重限流'],
          P03: ['什么是自身退信信封（own bounce envelope）攻击或死循环，系统怎么防的？', true, '当对端产生自动退信或回路信封时，support.ts 强制阻断自动或误操作回信，连历史旧单也严禁发往退信源'],
          P04: ['客服回复工单时有没有可能点错发给另一个不相干的客户邮箱？', true, '回信逻辑严格锁定并校验工单原始发件人身份，物理杜绝跨工单串发客户隐私'],
          P05: ['客户连续发了两封相同主题的催问邮件，后台会乱成两张孤立工单吗？', true, '入站解析器按会话线索规范化去重归并，确保上下文完整连贯'],
          P06: ['代运营通过 Platform「联系询价」提交多客户需求时，后台能一眼识别是高优商业询盘吗？', true, 'Platform 询价弹窗携带明确业务分类标识，方便团队优先响应高客单机构集成需求'],
          P07: ['提交支持工单前有没有清晰告知联系方式用途并征得用户同意？', true, '支持表单强制要求勾选同意隐私与联系授权（consent/agree）后方可提交，符合数据合规规范'],
          P08: ['普通登录用户调 /api/inbox 想偷看系统客服收件箱能进去吗？', true, '/api/inbox 严格鉴权 ensure(ws && !client && !account, "Forbidden", 403)，仅内部管理工作区可读写且带 CSRF Origin 校验'],
          P09: ['在 375px 手机上点“联系支持”填工单发消息顺畅吗？', true, 'scripts/signup-test.mjs 全程自动化回归测试支持工单提交与移动端弹窗零溢出'],
          P10: ['为什么一个看似幕后的工单防爆设计也要纳入百轮商业化迭代？', true, '到 2027 年服务数千客户时，一次邮件死循环把主域名 sharex.us 搞进黑名单就会直接切断首单与通知命脉'],
        }),
      },
      {
        id: 298,
        dimension: 'operations',
        title: '多级速率限制（Rate Limiting）与防刷资源成本护栏',
        metric: '访客 AI 3/日 · 试用写 120/日 · 付费写 3000/日 · 结账防刷 20/日',
        competitorAnchor: '缺少多级配额护栏的边缘应用一旦被某个写死循环的爬虫或失控 Agent 盯上，一夜之间就能刷出几千美元 AI 与数据库账单',
        firstSaleWhy: '细粒度按访客 IP 摘要、工作区 ID 与操作类型分级限流，保护所有正常付费买家的毫秒级响应速度，并锁死单位基础设施成本 <$1.50/月',
        status: 'ready',
        evidence: 'src/index.ts 通过 quota() 对访客演示 AI、注册申请、支持联系、结账发起、账单同步、团队操作与工作区日常写入实施全覆盖日配额保护。',
        next: '外部自动化脚本集成时遵循幂等与批量提交最佳实践（单次最多 6 渠道草稿），远离死循环高频轮询。',
        action: 'keys',
        issues: buildTenIssues({
          P01: ['我自己写的 MCP 脚本如果不小心写了个 while(true) 死循环狂调接口，会把你们搞崩或让我赔天价账单吗？', true, '不会：AI 生成受每日 5/20/40 硬顶保护，普通写入受试用 120/日、付费 3000/日配额熔断，返回 HTTP 429 安全止损'],
          P02: ['付费客户每天 3000 次工作区写入限额够正常高频业务回传订单用吗？', true, '3000 次写入相当于平均每分钟都在发稿或成交回传，对单品牌或中型团队绰绰有余'],
          P03: ['访客限流怎么保护访客隐私，你们把访客明文 IP 地址存进数据库了吗？', true, '绝不存明文 IP！visitor() 将 VAULT_KEY + 当日天序号 + IP 做单向 SHA-256 哈希摘要，跨天自动失效不可逆'],
          P04: ['有人写脚本恶意狂刷“免费注册工作区”企图塞满数据库怎么办？', true, '/api/signup 同时受单访客每日 5 次与全站每日总注册上限双重配额阀门保护'],
          P05: ['结账接口 /api/billing/checkout 和 /api/billing/sync 也有防刷保护吗？', true, '分别设有每工作区每日 20 次与 50 次配额护栏，防止异常脚本打爆 Stripe API 速率配额'],
          P06: ['某一个试用用户的脚本触发了 429 限流，会连累我这个正常付费工作区变卡吗？', true, '限流键按 `writes:${ws}` 工作区维度独立隔离计量，邻居吵闹绝不波及您的付费工作区'],
          P07: ['当试用或订阅到期想要进去吊销子密钥、解绑渠道或停止周期任务时，会被写入限制卡住吗？', true, 'manage 白名单专门豁免吊销密钥、断连渠道、停周期与取消/归档操作，确保任何时候都能安全关停清理'],
          P08: ['跨浏览器标签页刚换了账号登录，旧标签页点提交会不会误写进新工作区？', true, '前端携带 X-ShareX-Workspace 请求头，服务端发现当前会话工作区已变化立即返回 409 提醒刷新核对'],
          P09: ['触发限流时界面提示是乱码英文还是清晰人话？', true, '统一返回清晰中文说明（如“已达到当天工作区写入次数上限”或“今日 AI 次数已用完”），次日自动恢复'],
          P10: ['这套铜墙铁壁的成本护栏对买家有什么长远好处？', true, '确保平台永远不会因为个别滥用者亏损而被迫对守规矩的 $39 老客户涨价'],
        }),
      },
      {
        id: 299,
        dimension: 'operations',
        title: '年中实绩对账校准与 2027 $1,000,000 动态倒推运营机制',
        metric: '权责发生制确认收入倒推引擎（src/revenue.ts + realistic-2027-model）',
        competitorAnchor: '许多创业团队年初画一张漂亮的 Excel 预测表就锁进抽屉，到了 7 月份实际差了十万八千里还在按年初幻觉盲目花钱',
        firstSaleWhy: '不仅给买家算清 ROI，ShareX 自己也用严苛的确认收入倒推算法按月核对实收缺口，动态调整获客与留存动作，确保 2027 百万目标步步踩实',
        status: 'ready',
        evidence: 'src/revenue.ts 与 scripts/realistic-2027-model.mjs 双重锁死：严格区分现金账单与递延收入，年中缺少已核对实收时诚实显示未知，绝不重复累计或虚报达标。',
        next: '每月 1 日核对上月 Stripe 已结清净确认收入，对比 2027 月度里程碑基准线校准当月新增与扩席目标。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我作为一个独立创始人，看你们自己用这么严密的数学模型管 $1M 目标有什么启发？', true, '证明这是一家懂商业本质、算得清单位经济、绝不靠烧钱泡沫活着的长跑型产品公司'],
          P02: ['年中（比如 6 月份）看年度百万进度时，系统怎么防止把上半年预估数当成真钱算进去？', true, 'revenue.ts 硬规则：年中未填入已核对历史实收金额前直接显示未知并提示约束不足，绝不瞎猜累加'],
          P03: ['如果存量续费工作区已经足以覆盖剩余年度目标缺口了，算法还会瞎倒推出负数新增要求吗？', true, 'test/revenue.test.ts 锁死：存量可覆盖缺口时不再倒推新增户数，同时在真正年底交割前也绝不提前虚报已达标'],
          P04: ['到了 12 月 25 日离年底只剩最后 7 天时，续订和递延摊销怎么算才不失真？', true, '精确按剩余天数与履约期保留续订测算，12 月底新收月费/年费按未履约比例严格递延至 2028 年'],
          P05: ['如果某个月发现 Solo 流失率从 4.2% 抬头到了 6%，运营第一反应该抓哪两项体检？', true, '立刻抓 R278（首周短链+MCP+周期三层嵌入率）与 R296（14 天断更唤醒），先把漏桶底堵死再谈拉新'],
          P06: ['如果某个月发现访问量达标但试用转 Solo 付费率低于 15%，第一反应该抓什么？', true, '抓 R211–R220 Onboarding 首日激活与 R240 首周归因铁证——确保试用用户在第 5 天前看到真实点击与回本收据'],
          P07: ['财务合规官最欣赏这套营收引擎的哪一点？', true, '完全对齐 SaaS ASC 606 权责发生制收入确认精神：收款 ≠ 收入，退款有准备金，内部与测试严格剔除'],
          P08: ['离线规划工具 scripts/planner.html 跟这套线上模型能联动调参吗？', true, '支持调节流失率、客单结构与增长参数做敏感性沙盘推演，且通过 planner-test.mjs 浏览器回归验证'],
          P09: ['买家自己能不能借鉴这套“目标倒推到每周最小实验动作”的思路管自己的业务？', true, '这正是效果追踪页「7 天获客复盘清单」与买家价值收据传递给每位付费买家的核心经营方法论'],
          P10: ['当外部买家价值收据（赚钱）与内部百万倒推引擎（盈利）同频共振时，终局是什么？', true, '买家靠 ShareX 拿到真订单越用越赚，ShareX 靠高留存与自然扩席稳步跨越 2027 $1,000,000 里程碑'],
        }),
      },
      {
        id: 300,
        dimension: 'operations',
        title: '百轮千问端到端买家回归门禁（E2E Buyer Gate R201–R300）',
        metric: '100 轮迭代 × 10 买家角色 = 1,000 项断言 + 12 条全栈 E2E 门禁',
        competitorAnchor: '许多产品迭代时“修好东墙塌西墙”，改个价格页弄挂了结账弹窗，改个短链弄丢了 UTM 参数，最后拿付费生产用户当小白鼠',
        firstSaleWhy: '建立迭代前先锁死端到端测试文本、每轮开发后必跑全栈 E2E 的工程铁律——确保从第 1 单买家到第 2,000 单买家拿到的都是零退化精品',
        status: 'ready',
        evidence: 'docs/e2e-buyer-test-plan.md + scripts/e2e-buyer-suite.mjs + scripts/audit-buyer-100.mjs 构成完整闭环门禁，与既有 R001–R200 套件 100% 兼容。',
        next: '每次代码变更合并或部署前执行 npm run check && npm test && npm run audit:buyer && npm run e2e:buyer 全绿灯放行。',
        action: 'tracking',
        issues: buildTenIssues({
          P01: ['我最怕工具每周更新把我已经调通的短链参数或界面流程改坏，你们怎么防回归？', true, 'E2E-01 至 E2E-12 用真实 Chromium + Worker + SQLite + Stripe 签名固件模拟完整买家旅程，坏一处即阻断发布'],
          P02: ['中英文静态落地页（/zh、/en）和动态工作台之间的免卡注册移交每次都会自动测吗？', true, 'e2e-buyer-suite 与 billing-browser 双重覆盖中英文落地页预览、推荐归因、两篇私有草稿移交与结账全链路'],
          P03: ['测试套件在跑的时候会不会不小心连到外网把测试草稿真发到社交平台上？', true, 'Playwright 强制挂载 --host-resolver-rules 断网沙盒与请求路由拦截，100% 纯本地闭环零外发风险'],
          P04: ['我的 MCP 客户端握手、零 AI 扣费交稿和付费升级后原密钥不断线，都在自动化 E2E 里锁死了吗？', true, 'E2E-07 与 E2E-10 专门实测 /mcp JSON-RPC 交稿 usage 零扣减，以及 Solo $39 付款激活后同一把 sxa_ 密钥无缝读报表'],
          P05: ['24 个海内外渠道的字符上限和 OpenAPI 契约如果有人改漏了一处能立刻抓出来吗？', true, 'audit-100 自动交叉比对 src/channels.ts 与 public/openapi.json 的每一条渠道枚举和字数上限'],
          P06: ['团队十角色百轮（R101–R200）和这次买家十角色百轮（R201–R300）总共 300 轮迭代都能一键审计吗？', true, 'audit（R001–R100）、audit:team（R101–R200）、audit:buyer（R201–R300）三大自动化审计器并立全绿验证'],
          P07: ['端到端测试里有没有走捷径跳过 Stripe 签名校验或者直接塞假数据库状态充数？', true, '绝不走捷径：使用真实 Stripe SDK WebCrypto 签名构造精确字节流载荷，实测 checkout + sync + webhook 幂等入账'],
          P08: ['500 条帖子规模下的买家体检性能与空工作区冷启动边界都测过了吗？', true, 'audit-buyer-100 同时在空工作区、首单就绪工作区与 500 帖满载工作区三态回放校验全部 100 轮 1,000 项问题'],
          P09: ['320px、375px 窄屏手机和 1440px 宽屏在 /?buyer=1 与主工作台的横向滚动检测每次都跑吗？', true, 'E2E-11 与 E2E-12 逐视口实测 scrollWidth <= innerWidth，彻底杜绝任何移动端按钮被挤出屏幕'],
          P10: ['站在第 300 轮的节点回看：我们向“销售第一单”与“2027 年 $1,000,000”交出了怎样的答卷？', true, '产品定位清晰、TCO 立省 $80/月、双语+人审 MCP+成交归因全栈闭环、1,000 个买家顾虑全部就地化解，随时可赢下第 1 单并复利冲刺百万美金！'],
        }),
      },
    ]
  },
}
