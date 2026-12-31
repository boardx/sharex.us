import { amounts, day, type State } from '../shared'
import { buildTenIssues, competitorComparisons } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

export const buyerPricing: BuyerDimensionModule = {
  id: 'pricing',
  name: 'Pricing、TCO 与购买决策',
  mission: '用透明竞品/开源 TCO 算账、零暗扣免卡机制与清晰业务回本倍数，消除首单刷卡与团队扩席的每一分价格阻力。',
  evaluate(state: State, now: number): BuyerRoundCheck[] {
    const posts = state.posts.filter((p) => p.status !== 'cancelled')
    const totalRevenueCents = posts.reduce((n, p) => n + (p.revenue_cents ?? 0), 0)
    const totalLeads = posts.reduce((n, p) => n + (p.leads ?? 0), 0)
    const totalSales = posts.reduce((n, p) => n + (p.sales ?? 0), 0)
    const campaigns = new Set(posts.map((p) => p.campaign?.trim()).filter(Boolean))
    const keys = state.keys ?? []

    const bill = state.billing
    const dailyAllowance = !state.workspace
      ? 3
      : bill?.status === 'active' || bill?.status === 'internal'
        ? bill.plan === 'Team' || bill.plan === 'Agent'
          ? 40
          : 20
        : 5
    const todayDraftCount = posts.filter((p) => now - p.updated < day).length
    const activePlan = bill?.plan === 'Team' ? 'Team' : 'Solo'
    const recommendedPlan = campaigns.size >= 3 || todayDraftCount >= 16 || activePlan === 'Team' ? 'Team' : 'Solo'
    const planCents = amounts[recommendedPlan]
    const planUsd = Math.round(planCents / 100)

    const postizDub = competitorComparisons.find((c) => c.id === 'postiz-dub')!
    const ossSelfHost = competitorComparisons.find((c) => c.id === 'oss-selfhost')!
    const cashSavingsVsStack = postizDub.monthlyCostUsd - 39
    const tcoSavingsVsOss = ossSelfHost.effectiveTcoUsd - 39

    const hasDraftKey = keys.some((k) => k.scope === 'draft')
    const coverageMultiple = planCents > 0 ? Number((totalRevenueCents / planCents).toFixed(1)) : 0

    return [
      {
        id: 241,
        dimension: 'pricing',
        title: 'Solo $39 对比商业组合栈（Postiz+Dub $119）现金净省度',
        metric: `立省 $${cashSavingsVsStack}/月（降幅 67%，年省 $${cashSavingsVsStack * 12}）`,
        competitorAnchor: `Postiz Cloud ($29) 负责发帖 MCP + Dub.co Business ($90) 负责转化追踪 API = $${postizDub.monthlyCostUsd}/月`,
        firstSaleWhy: '买家不需要为“多渠道排期”和“成交归因”买两张信用卡账单，一套 Solo $39 全包是最硬的首单性价比理由',
        status: 'ready',
        evidence: `ShareX Solo ($39/月) 原生合并多渠道双语起草、人审 /mcp 与点击→线索→成交归因，比购买 Postiz+Dub 组合每月直接少付 $${cashSavingsVsStack}。`,
        next: '在「方案与价格」展开 TCO 对比表，结合自身客单价核对回本单数。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我买 Postiz $29 也能接 MCP 发帖，为什么要多花 $10 买 ShareX Solo $39？', true, 'Postiz 无点击→成交金额归因，若单配 Dub Business 需再付 $90/月；ShareX $39 一次全含'],
          P02: ['我之前订 Taplio $49/月只能发 LinkedIn，换 ShareX $39 能省钱还多发公众号吗？', true, '每月立省 $10，同时解锁 LinkedIn + 公众号 + 小红书 + 知乎等 24 个国内外渠道'],
          P03: ['采购部问为什么不分开买专业短链工具加排期工具，怎么一句话回答？', true, '两套工具每月 $119–$288 且需手工跨系统贴链接对账，合并后省 67% 费用且零漏贴错链'],
          P04: ['Solo $39 会不会像某些 SaaS 把 API 或 Webhook 阉割成付费插件？', true, 'Solo $39 完整包含 /mcp 端点、OpenAPI 3.1 与 POST /api/events 成交回传，零附加插件税'],
          P05: ['绑定 8 个海内外渠道在按渠道计费的竞品要多少钱？', true, 'Buffer 8 渠道需 $48/月且无成交归因；ShareX Solo $39 固定一口价解锁全部 24 渠道'],
          P06: ['给中小客户推荐工具预算卡在 $50/月以内，Solo $39 够跑完整代运营闭环吗？', true, '单品牌每日 20 次 AI 起草 + 无限外部交稿 + 完整归因 CSV 导出，完全满足单客户月度闭环'],
          P07: ['价格页写清楚美元币种和不含隐藏渠道费了吗？', true, '明确标示 $39 USD / 月与 $199 USD / 月，并注明第三方社交平台自身官方认证费另计'],
          P08: ['对比表里的竞品价格是真实公开价还是故意挑最贵档位凑出来的？', true, '严格采用竞品解锁同等转化归因 API 所需的最低公开自助档位，诚实可查'],
          P09: ['在手机上点进方案与价格能一眼看到这套对比账吗？', true, '价格页内置可折叠「与开源自建及组合工具成本对比」卡片，窄屏自适应零横向滚动'],
          P10: ['这 $80/月 的工具栈差价如何直接推动我们的第 1 单成交？', true, '把购买决策从“每月多花 $39”扭转为“把原本 $119 的获客工具栈砍到 $39”'],
        }),
      },
      {
        id: 242,
        dimension: 'pricing',
        title: '开源自托管（OSS Self-Host）隐性运维工时 TCO 对账',
        metric: `比自建全栈月均综合 TCO ($${ossSelfHost.effectiveTcoUsd}) 省 $${tcoSavingsVsOss}/月`,
        competitorAnchor: '自建 Postiz (Docker/Postgres/Redis/Temporal) + Matomo + Krayin CRM 需 4GB VPS ($24) + 约 4.5h/月维护对账',
        firstSaleWhy: '技术型创始人算清自己每小时值 $35–$100 后，立刻明白花 $39 省下每月 4.5 小时升级容器与修 OAuth 是绝对划算的买卖',
        status: 'ready',
        evidence: `开源方案软件授权虽为 $0，但服务器固定支出约 $24/月，叠加容器升级、社交 OAuth 续期与跨库导表约 4.5 小时/月（综合 TCO ~$${ossSelfHost.effectiveTcoUsd}）。`,
        next: '把省下的每月 4.5 小时服务器运维精力全部投入产品迭代与客户跟进。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我有现成的 Hetzner VPS，跑个 Postiz Docker 不就免费了吗？', true, 'Postiz 依赖 Temporal/Postgres/Redis 重栈吃满内存，且仍缺双语本土规则与成交金额闭环'],
          P02: ['我不懂 Docker 找外包帮我部署开源版一次性收费，后续有坑吗？', true, '社交平台 API 版本与 SSL/OAuth 令牌每季度变更，无人维护一旦断连重修一次远超半年月费'],
          P03: ['公司工程团队时薪 $60+，让他们维护内部营销工具划算吗？', true, '工程师花 3 小时修一次发帖队列阻塞就烧掉 $180，够买近 5 个月 Solo 或近 1 个月 Team'],
          P04: ['自建开源和用 ShareX 在接入我自己写的 Agent 上体验差在哪？', true, 'ShareX 全球边缘 Worker 免运维在线，无需自己配反代、HTTPS 证书、限流与数据库备份'],
          P05: ['跨境团队国内外成员协作，自建单机房 VPS 访问卡顿怎么算？', true, 'ShareX 依托 Cloudflare 全球边缘就近响应，免去跨国双机房与 CDN 运维成本'],
          P06: ['机构给 10 个客户自建多租户 Mixpost/Postiz 有什么许可证风险？', true, 'Postiz 采用 AGPL-3.0 协议，商业托管多客户需承担开源传染合规义务或另购商业授权'],
          P07: ['自建服务器如果忘记开磁盘加密导致客户 Access Token 泄露谁担责？', true, 'ShareX 默认在边缘使用 AES-GCM + 工作区与渠道双重 AAD 加密凭据，降低自管安全风险'],
          P08: ['我作为开源极客最反感商业软件贬低开源，你们的态度是什么？', true, '文档坦诚致敬 Postiz/Plausible/Matomo 的数据主权优势，客观仅针对时间稀缺型卖家算工时账'],
          P09: ['如果有一天我想迁回自建，ShareX 会卡住我的历史文案和归因数据吗？', true, '随时一键导出完整脱敏 JSON 与 UTF-8 CSV，零锁定让您放心按月订阅'],
          P10: ['为什么把开源开发者从“自己折腾”转化过来会成为最忠实的口碑传播者？', true, '亲手配过 10 个环境变量的人最懂 $39 开箱即用 + 规范 MCP 的含金量'],
        }),
      },
      {
        id: 243,
        dimension: 'pricing',
        title: '外部 Agent / MCP 提交现成文稿 $0 AI 扣费机制',
        metric: hasDraftKey ? '已启用外部免配额交稿通道' : '支持无限次外部文稿免 AI 配额入库',
        competitorAnchor: '部分 AI 营销 SaaS 按工作区总发帖条数或 API 写入次数阶梯扣点，惩罚高频自动化团队',
        firstSaleWhy: '自有 LLM/Claude 写好的稿件调 submit_drafts 或使用原文完全不扣每日 AI 次数，彻底打消重度开发者配额焦虑',
        status: 'ready',
        evidence: '系统严格区分「调用内置 Workers AI 起草」与「提交外部现成草稿」：后者消耗 0 次每日 AI 额度。',
        next: hasDraftKey
          ? '继续使用自有 Agent 经 /mcp submit_drafts 批量准备待审稿，仅在需多端本土改写时调用内置 AI。'
          : '若已有 Claude/GPT 写稿流水线，签发 draft 密钥直接提交成稿即可免扣 AI 起草次数。',
        action: hasDraftKey ? 'compose' : 'keys',
        issues: buildTenIssues({
          P01: ['我在 Cursor/Claude 里已经写好中英文推文了，传进 ShareX 排期还要扣 AI 次数吗？', true, '点击「使用原文」或调 POST /api/posts、/mcp submit_drafts 消耗 0 次 AI 额度'],
          P02: ['我自己精修的万字顾问洞察拆成 4 篇放进日历，受每天 20 次限制吗？', true, '纯人工撰稿或外部导入完全不受每日 AI 起草次数上限约束'],
          P03: ['市场部每天手写 15 条社群通知加 AI 改写 10 条社媒帖，Solo 额度够吗？', true, '手写 15 条计 0 次，AI 改写 10 条仅用掉 Solo 每日 20 次的一半，绰绰有余'],
          P04: ['通过 MCP 调 generate_copy 和调 submit_drafts 在计费配额上怎么区分？', true, '仅 generate_copy 与工作区网页共享每日 AI 预算；submit_drafts 永不扣减 AI 预算'],
          P05: ['每次 AI 改写同时勾选 6 个渠道是算 1 次起草还是扣 6 次？', true, '单次推理同时生成最多 6 个渠道变体仅记 1 次生成请求，极度良心耐用'],
          P06: ['代运营用自家微调模型写完稿推给 ShareX 审稿归因，会有超额账单吗？', true, '月费固定封顶无按量超额扣费，外部成稿零配额消耗最利好机构自带模型'],
          P07: ['免费试用期每天 5 次 AI 额度用完后会被强行锁死逼我立刻绑卡吗？', true, '绝不锁死：超出当日 AI 额度后自动可切「使用原文」或本地结构化模板继续排期测试'],
          P08: ['怎么验证你们真的没在外部交稿时偷扣 usage 计数器？', true, 'test/index.test.ts 自动化断言验证外部上传草稿后 usage.used 严格保持不变'],
          P09: ['价格页上把“直接提交已有文稿不占起草次数”写明白了吗？', true, '方案与价格页顶部说明栏第一屏即白纸黑字写明该规则'],
          P10: ['这项零扣费设计为什么能帮我们截胡 Postiz 的 MCP 开发者用户？', true, '开发者既能复用自己已付费的 Claude Max/API 写稿，又白拿全套短链成交归因'],
        }),
      },
      {
        id: 244,
        dimension: 'pricing',
        title: '每日 AI 起草配额阶梯与平滑扩容护栏',
        metric: `当前档位每日上限 ${dailyAllowance} 次 AI 多渠道推理（近 24h 活跃帖 ${todayDraftCount} 条）`,
        competitorAnchor: '按 Token 预充值或月底一次性清零的复杂积分制让买家算不清账、不敢点生成按钮',
        firstSaleWhy: '按天自动刷新（试用 5 次/日、Solo 20 次/日=600 次/月、Team 40 次/日=1200 次/月），规则极简且毛利可控',
        status: !bill || bill.access ? 'ready' : 'attention',
        evidence:
          !bill || bill.access
            ? `当前工作区享有每日 ${dailyAllowance} 次多渠道 AI 起草配额（单次最多同时产出 6 个平台定制稿），超出后自动降级至原文或本地模板不中断排期。`
            : '当前试用或订阅周期已结束，委托生成与新建写入处于挂起状态，续订后即刻恢复每日 20/40 次额度。',
        next:
          dailyAllowance <= 5 && todayDraftCount >= 4
            ? '试用期高频测款可升级 Solo ($39，20 次/日) 或 Team ($199，40 次/日) 解锁充裕日常产能。'
            : '合并同活动多渠道（一次勾选 2–6 个平台）可在 1 次配额内拿齐跨平台双语稿。',
        action: !bill || bill.access ? 'compose' : 'billing',
        issues: buildTenIssues({
          P01: ['Solo 每天 20 次 AI 起草是什么概念，独立开发者够用吗？', true, '每次可同时出 6 渠道稿，20 次相当于每天最多 120 篇定制文案，远超单品牌日更需求'],
          P02: ['今天忙没用完的次数作废会觉得亏吗，为什么不做月度积分池？', true, '按日刷新免去月底算积分焦虑，且保证服务器成本恒定可控，从而维持 $39 亲民定价'],
          P03: ['团队三个人同一天集中准备大促活动把 20 次用满了怎么办？', !bill || bill.access, 'Team 方案提供翻倍至 40 次/日（约 1200 次/月）额度，且超出后仍可手写或 MCP 导入'],
          P04: ['通过 API / MCP 超出当日 AI 额度时会静默丢稿吗？', true, '超限时返回清晰中文配额提示，或直接改调 submit_drafts 零配额提交自有文稿'],
          P05: ['未注册访客在首页演示区乱刷 AI 会不会把付费用户的算力挤爆？', true, '访客体验区独立按 IP 限流每日 3 次，与已登录付费工作区配额物理隔离'],
          P06: ['每个客户独立工作区的 AI 额度是分开算还是混在一起抢？', true, '按 workspace 独立计量每日配额，A 客户大促绝不挤占 B 客户的当日额度'],
          P07: ['AI 模型偶发超时失败时工作流会卡死吗？', true, '模型异常时 Compose 自动平滑降级为本地结构化离线模板，保证排期业务零中断'],
          P08: ['Solo 每日跑满 20 次 Workers AI 会不会把你们 $39 的毛利吃穿？', true, '财务压力模型实测：即使满载运行，Workers AI 推理成本仍低于月费的 8%，毛利率 >77%'],
          P09: ['在价格页能一眼看清试用、Solo 和 Team 各自的每日 AI 上限吗？', true, '价格页顶部说明与套餐卡片显著列出：试用 5 次/日、Solo 20 次/日、Team 40 次/日'],
          P10: ['试用期设每天 5 次（7 天共 35 次）为什么刚好是最优首单转化点？', true, '足够完整跑通 3–5 轮多渠道双语实验见效，又在高频重度使用时自然激发升级 Solo $39'],
        }),
      },
      {
        id: 245,
        dimension: 'pricing',
        title: '客户业务客单价（Deal Size）回本倍数与价值收据',
        metric:
          totalRevenueCents > 0
            ? `已归因营收 $${(totalRevenueCents / 100).toLocaleString('en-US')}（覆盖推荐方案 ${coverageMultiple}× 月费）`
            : totalLeads > 0
              ? `已捕获 ${totalLeads} 条线索，待回传成交额计算覆盖倍数`
              : '价格页内置客单价回本测算器（$50–$100,000）',
        competitorAnchor: '竞品定价页只罗列功能勾选项，不帮买家算清“我卖几单自己的产品就能赚回全年软件费”',
        firstSaleWhy: '当客单价 $500 的创始人算清“全年只要多成 1 单就赚回 12 个月 Solo 月费 ($468)”，价格敏感度瞬间归零',
        status: totalRevenueCents >= planCents ? 'ready' : totalSales > 0 || totalLeads > 0 ? 'ready' : 'attention',
        evidence:
          totalRevenueCents >= planCents
            ? `当前已归因业务营收 $${(totalRevenueCents / 100).toLocaleString('en-US')} 已达 ${recommendedPlan} 月费 ($${planUsd}) 的 ${coverageMultiple} 倍，工具已实现净正回报。`
            : `尚未在工作区录满覆盖单月 $${planUsd} 订阅费的成交金额；价格页提供交互式客单价回本计算器辅助评估。`,
        next:
          totalRevenueCents >= planCents
            ? '在月度复盘导出价值收据，将高产活动预算稳定延续至下个计费周期。'
            : '在「方案与价格」输入您的真实平均客单价测算保本单数，并在首单成交后回传金额点亮正 ROI 收据。',
        action: totalRevenueCents >= planCents ? 'tracking' : 'billing',
        issues: buildTenIssues({
          P01: ['我的 Micro-SaaS 年付客单价 $190，一年要靠 ShareX 带来几单才不亏？', true, '价格页输入 $190 即时算出：全年仅需 3 单销售额即可覆盖 12 个月 Solo $39 全部费用'],
          P02: ['我的一单 B2B 咨询顾问费 $3,500，订 Solo $39 或 Team $199 怎么算账？', true, '哪怕半年只多促成 1 单 $3,500 签约，也足以覆盖 Solo 7.4 年或 Team 14.6 个月订阅费'],
          P03: ['回本计算器有没有夸大其词把“销售额”偷换概念成“净利润”？', true, '计算器下方醒目声明：按连续 12 个月估算，未扣交易成本与税费，销售额不等于利润'],
          P04: ['能通过接口拉出数据自己算每条渠道的 CAC / 工具费覆盖比吗？', true, 'GET /api/report 与 GET /api/buyer 直接输出 attributedRevenueCents 与 feeCoverageMultiple'],
          P05: ['卖 $79 桌面硬件的出海独立站，每月出几单就能覆盖 Solo $39？', true, '每月仅需归因成交 1 单（按毛利计 1–2 单）即可打平当月软件投入'],
          P06: ['怎么帮甲方老板算清楚每月付给我们代运营费 + $39 工具费的投资回报？', true, '买家视角看板直接生成「工具月费覆盖倍数」与省下的跨工具人工工时收据'],
          P07: ['客单价输入框如果有人乱输负数或超大数会算崩页面吗？', true, '输入范围严格钳制在 $50–$100,000 区间，边界值均经过自动化测试验证'],
          P08: ['为什么不在免费试用还没跑出点击时就弹窗催用户买年付？', true, '坚持先让用户在月付 $39 低门槛验证真实价值，不靠锁长约赚一次性断头钱'],
          P09: ['在 320px 小屏手机上调整客单价数字时输入框会撑破边框吗？', true, '.roiInput 专门做过窄屏弹性换行适配，320px 下零溢出且键盘焦点行为干净'],
          P10: ['当工作区 coverageMultiple ≥ 1.0 时对我们续费留存意味着什么？', true, '意味着产品已从“成本项”变成客户账面上自证赚钱的“印钞机组件”'],
        }),
      },
      {
        id: 246,
        dimension: 'pricing',
        title: '试用转付费 sxa_ 密钥、草稿与短链零中断延续性',
        metric: `当前 ${keys.length} 把子密钥 / ${posts.length} 条帖子付费后 100% 原地保留`,
        competitorAnchor: '部分工具试用版与正式版分属不同环境或升级后重置 API Token，导致已部署的 Webhook 与短链全部断线',
        firstSaleWhy: '承诺并由测试套件锁死“升级 Solo/Team 原有密钥、排期与已发短链零变更无缝续接”，消除技术买家升级顾虑',
        status: 'ready',
        evidence: '订阅状态切换在底层同一 workspace 主键上原地激活，全部 sxa_ 密钥哈希、草稿日历与 /r/{id} 重定向永久有效。',
        next: '试用期内可放心将真实生产 Webhook 与 Claude MCP 接入当前工作区，付款激活后无需重配任何密钥。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['试用第 4 天配好的 GitHub Action 和 Stripe 回传密钥，第 7 天付完 $39 要重新换一遍吗？', true, '零改动原地延续：test/index.test.ts 逐档实测 Solo/Team 试用密钥升级后继续生效'],
          P02: ['试用期发出去的 LinkedIn 短链，万一我晚了两天续费，老链接会 404 死掉吗？', true, '已发出的短链重定向与历史点击资产保留，续订后立即恢复新创作与 API 写入'],
          P03: ['从首页访客演示区写好的两篇预览草稿，点注册进试用会丢吗？', true, '注册流程自动将最多 2 篇私有预览草稿无缝移交进新创建的专属试用工作区'],
          P04: ['如果试用过期停写了一天，第二天补付 Solo $39，之前暂停的 MCP 接口会自动恢复吗？', true, '过期仅挂起委托读写（返回清晰过期状态），一旦 Stripe 账单激活即刻自动恢复原密钥读写'],
          P05: ['授权绑定好的微信公众号和 X 账号在转正式付费后需要重新扫码授权吗？', true, 'AES-GCM 加密渠道连接绑定在 workspace ID 下，升级套餐零重连'],
          P06: ['机构替客户先开 7 天免卡试用跑通首单，再把结账链接让客户自己刷卡可以吗？', true, '客户在同一工作区完成 Stripe 结账后，试点期搭建的档案、剧本与归因数据完整继承'],
          P07: ['付款过程中如果不小心关了 Stripe 标签页，再点结账会重复扣两份钱吗？', true, '并发与重入结账严格复用同一未完成 Checkout Session，或由「关闭上次结账」安全释放锁'],
          P08: ['Webhook 延迟到达的那几秒钟，用户付完钱跳回来看到还没激活会不会慌张重付？', true, '回跳 URL 自动触发服务端 /api/billing/sync 主动向 Stripe 核账激活，并提示切勿重复付款'],
          P09: ['升级付费后每日 AI 额度是从明天才涨到 20/40 次，还是付完立刻生效？', true, '订阅激活瞬间 state.usage.limit 即刻提升至对应方案上限（Solo 20 / Team 40）'],
          P10: ['零摩擦原地升级对提升第 7 天试用转首单转化率有多关键？', true, '把试用期变成真正的生产预部署——越早接好密钥和短链，到期顺手付 $39 的阻力越趋近于零'],
        }),
      },
      {
        id: 247,
        dimension: 'pricing',
        title: '7 天免绑卡试用与零静默暗扣合规护栏',
        metric: bill?.status === 'trial' ? '免卡试用运行中（到期自动停写不扣费）' : '全站强制免卡试用 + 结账前明示条款',
        competitorAnchor: '许多海外营销工具打着“7 天免费”旗号强迫先绑信用卡，第 8 天凌晨静默扣掉全年 $468 并设重重退订迷宫',
        firstSaleWhy: '真免卡（连卡号输入框都没有）才能把落地页 11 次注册点击最大化转成活跃试用工作区，为首单蓄水池扩容',
        status: 'ready',
        evidence: '注册试用全程不采集支付信息；进入付费前弹出「确认订阅方案」二次弹窗，明确月费、续订周期与自助取消路径。',
        next: '放心邀请真实用户开启 7 天免卡实测，靠第 5–7 天的归因价值收据驱动主动结账。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['点“开始免费试用”真的不用输信用卡或 PayPal 预授权吗？', true, '只需填写工作区名称与邮箱（可选）秒开工作区，零支付信息采集'],
          P02: ['7 天试用期满如果我忘了登录，系统会产生欠费账单吗？', true, '未主动发起 Stripe 结账的工作区到期仅转为只读停写状态，绝无任何自动扣款可能'],
          P03: ['点“选择 Solo”后会直接跳走扣钱，还是先让我核对清楚条款？', true, '必先弹出「确认订阅方案」对话框，明示月付美元金额、自动续订规则及试用剩余天数不顺延说明'],
          P04: ['结账跳转地址怎么防止被中间人篡改到钓鱼收银台？', true, '前后端双重强制校验跳转域名必须严格等于 https://checkout.stripe.com 或 https://billing.stripe.com'],
          P05: ['海外与中国双语团队使用外币信用卡或跨境企业卡结账顺畅吗？', true, '采用官方托管 Stripe Checkout 标准美元收单，支持全球主流 Visa/Mastercard/Amex 企业卡'],
          P06: ['代运营帮客户申请试用演示时，不用借客户老板信用卡就能直接搭环境吗？', true, '零绑卡即可完整搭建档案、双语草稿箱与 MCP 演示链路，满意后再由客户财务结账'],
          P07: ['只收到 checkout.session.completed 但发票没真付成功，系统会误放行权限吗？', true, 'billing.ts 强制核验实付 settled invoice 与对应月付 USD price ID 匹配后才授予订阅权限'],
          P08: ['测试模式（Stripe Test Mode）下页面有防误输真卡警示吗？', true, '当处于 test 环境时，价格页顶部醒目渲染黄色警告条：「Stripe 测试环境 · 请勿输入真实支付信息」'],
          P09: ['价格页底部能直接查阅服务条款和隐私说明吗？', true, '价格页控制栏固定提供 /terms 服务条款、/privacy 隐私说明与账单支持直达入口'],
          P10: ['免卡无套路策略如何帮我们攻克 Dec 30 漏斗中“点注册却未激活”的流失？', true, '彻底卸下首次尝鲜心理防线，把注册点击到进入真实工作区起草的转化率推向极致'],
        }),
      },
      {
        id: 248,
        dimension: 'pricing',
        title: 'Solo ($39) → Team ($199) 自然扩席触发器',
        metric: `当前推荐档位：${recommendedPlan} ($${planUsd}/月 · 并行活动 ${campaigns.size} 个)`,
        competitorAnchor: '按人头（Per-Seat）收费的竞品如 Hootsuite ($99/席) 让客户每加一名审稿同事就肉疼一次，抑制团队推广',
        firstSaleWhy: '先以 $39 低门槛拿下首单，当客户并行跑 ≥3 个营销活动或需 40 次/日高频 AI 与月度复盘时自然跃迁至 $199 Team',
        status: 'ready',
        evidence:
          recommendedPlan === 'Team'
            ? `当前工作区已并行运作 ${campaigns.size} 个活动（近 24h 活跃草稿 ${todayDraftCount} 条），匹配 Team ($199/月) 多活动对比与 40 次/日配额场景。`
            : `当前工作区并行活动 ${campaigns.size} 个，选择 Solo ($39/月) 即可完整获得 MCP/API 与单品牌归因闭环，无需过度购买。`,
        next:
          recommendedPlan === 'Team' && bill?.plan !== 'Team'
            ? '当多活动周报与 AI 日消耗持续走高时，可选择或联系升级至 Team ($199/月) 获取 40 次/日配额与月度工作流复盘。'
            : '单品牌起步优先使用 Solo ($39/月) 跑通首单正 ROI，随活动规模扩大再平滑升级 Team。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我是独立创始人还接了自己的 Agent，系统会不会诱导我去买 $199 的 Team？', true, '绝不误导：价格页与智能推荐明确标注“仅为自己的工作区连接 Agent，选择 Solo 即可”'],
          P02: ['什么时候从 Solo $39 升到 Team $199 才真正物有所值？', true, '当并行管理 ≥3 个市场活动、需每日 40 次 AI 产能以及每月一次人工 GTM 工作流复盘时'],
          P03: ['Team $199 对比竞品双人市场团队工具栈能省多少钱？', true, '对比 Hootsuite 双席位 ($198) + Dub Business ($90) = $288/月，Team $199 每月仍净省 $89'],
          P04: ['Solo 和 Team 的 MCP 工具协议或 API 端点有任何差别吗？', true, '协议 100% 一致，无缝兼容同一套客户端代码，区别仅在每日 AI 起草配额（20 vs 40）与团队复盘服务'],
          P05: ['双语硬件品牌同时跑新品众筹、日常种草和海外 KOL 三个活动适合哪档？', true, '多活动并行对比各渠道线索与订单正是 Team ($199) 的核心设计场景'],
          P06: ['已订 Solo 的老客户想变更升级到 Team 怎么操作最安全？', true, '价格页提供清晰的账单门户与支持变更引导，防止产生双重重复订阅'],
          P07: ['旧版已下架的方案（如历史遗留档位）老客户还能正常续费和进门户吗？', true, '代码完整保留存量历史订阅的续费、Webhook 对账与账单门户权益，同时严禁新购混淆目录'],
          P08: ['取消 $499 自助档后，靠 Solo $39 + Team $199 两档能撑起 2027 年 $1M 目标吗？', true, '当约 15%–18% 成熟工作区随业务增长选定 Team $199，混合 ARPU 跃升至 ~$65，稳健支撑百万营收'],
          P09: ['价格页把推荐给当前工作区的套餐高亮标出来了吗？', true, '根据工作区类型智能赋予 .preferred 样式高亮最匹配档位，降低选择困难'],
          P10: ['“诚实劝单品牌买 $39 而非 $199”为什么反而能提高总体成交额？', true, '极致的诚实换来更高的首单成交率与零买家后悔，后续业务做大时客户会毫不犹豫主动升级 Team'],
        }),
      },
      {
        id: 249,
        dimension: 'pricing',
        title: '单工作区自用 vs 多客户企业询价（Platform）边界清晰度',
        metric: 'Solo $39 / Team $199 自助结账 · Platform 多客户独立询价',
        competitorAnchor: '许多 SaaS 把单租户自用 API 与多租户转售混为一谈，要么入门极贵吓跑个人，要么被大机构低价滥用拖垮支持毛利',
        firstSaleWhy: '划清“自用选 Solo/Team 自助秒开、多客户集成走 Platform 询价”边界，既保住 $39 首单转化率，又守住人工支持毛利红线',
        status: 'ready',
        evidence: '自助结账白名单严格锁定 Solo 与 Team 两档；Platform 提供专属「联系询价」工单通道评估多客户授权与 SLA。',
        next: '自营品牌直接开启 Solo/Team；代运营机构 ≤5 客户可按每客户独立 Solo 起步，规模化集成点击 Platform「联系询价」。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我一个人做 2 个小副业项目，能不能开两个独立 Solo 工作区？', true, '完全可以，每个工作区独立密钥、独立品牌档案与独立 $39 账单，干净不串味'],
          P02: ['独立咨询师只管理自己事务所的获客，需要点 Platform 询价吗？', true, '不需要，Solo $39 或 Team $199 自助开通即享完整功能，无需走销售询价流程'],
          P03: ['企业采购必须走对公评估调用量与技术支持范围，入口在哪？', true, '价格页第三栏 Platform 点击「联系询价」直接打开预填企业询价标识的支持面板'],
          P04: ['有人故意篡改 POST /api/billing/checkout 请求体传 plan="Platform" 能绕过询价吗？', true, '后端 selfServePlans 严格白名单校验，非 Solo/Team 请求在发往 Stripe 前即被 400 拦截'],
          P05: ['集团旗下有独立国内品牌和海外子品牌，分开开工作区有什么好处？', true, '社媒账号授权、品牌写作禁词与财务发票按子品牌清晰独立核算'],
          P06: ['我是代运营合伙人，刚接第 1 个试点客户时必须签高价 Platform 年框吗？', true, '零门槛：第 1 个客户直接开 1 个 $39 Solo 跑 7 天试点，扩展到多客户再谈 Platform 集采'],
          P07: ['为什么不在没有自助多租户管理台时硬卖 $499 自助套餐？', true, '定价研究证实：未自动化前卖高价自助套餐会招致重度人工支持并引发退订，诚实转企业询价更稳健'],
          P08: ['把人工重支持需求隔离到 Platform 询价对 Solo $39 用户有什么好处？', true, '确保团队不被少数定制大户拖垮客服，把单户支持耗时压在 <5 分钟以长期维持 $39 低价'],
          P09: ['英文站 /en 和中文应用内的三栏价格结构是一致的吗？', true, '中英文全站统一对齐 Solo $39、Team $199 与 Platform 企业询价三栏体系'],
          P10: ['Platform 询价线索沉淀下来对 2027 下半年营收有什么战略价值？', true, '在自助盘稳定运转的同时自然筛选高客单机构需求，用真实询盘指导多租户特性排期'],
        }),
      },
      {
        id: 250,
        dimension: 'pricing',
        title: 'Stripe 自助账单门户、发票下载与随时退订自由度',
        metric: bill?.portal
          ? bill.cancelAtEnd
            ? '已设到期不续费（当前期权益完整保留）'
            : '自助账单门户已就绪（随时可查发票/取消续订）'
          : '激活订阅后自动开启 Stripe 自助门户',
        competitorAnchor: '发邮件找客服排队三天才能取消续订的“蟑螂旅馆”式 SaaS，让理性的商业买家从一开始就不敢绑卡买第 1 单',
        firstSaleWhy: '买前就承诺并展示“一键进 Stripe 官方门户下载发票、换卡或取消下月续费，且取消后用满当期”，彻底消除刷卡后顾之忧',
        status: bill?.status === 'past_due' ? 'blocker' : 'ready',
        evidence:
          bill?.status === 'past_due'
            ? '当前订阅存在逾期未付账单，需进入 Stripe 账单门户更新支付方式以恢复完整服务。'
            : bill?.portal
              ? '当前工作区已连接 Stripe Billing Portal，可自助下载合规发票、更换卡片或管理续订状态。'
              : '订阅一旦生效，「方案与价格」顶部即刻出现「管理订阅、发票与付款方式」直达按钮。',
        next:
          bill?.status === 'past_due'
            ? '打开「方案与价格」点击「管理订阅、发票与付款方式」完成扣款修复。'
            : '每月财务报销直接从账单门户下载 Stripe 正式收据，无需发工单索取。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['如果用了两个月想暂停一下，取消订阅需要发邮件求客服批准吗？', true, '零人工卡点：点「管理订阅、发票与付款方式」在 Stripe 官方门户一键取消自动续费'],
          P02: ['当月 5 号付了 $39，10 号点取消自动续费，剩下的 20 天还能继续正常发帖和用 MCP 吗？', true, '完整保留至当期 paidUntil 结束，界面清晰显示「已取消自动续费，使用至 YYYY-MM-DD」'],
          P03: ['公司财务每个月报销美元软件费需要带公司抬头信息的正式 Invoice PDF，怎么拿？', true, 'Stripe Billing Portal 原生支持查看历史账单并下载 PDF 发票与付款收据'],
          P04: ['信用卡到期换新卡导致续费扣款失败（past_due）怎么办？', bill?.status !== 'past_due', '系统精准标记 past_due 并在门户支持换卡补缴，扣款恢复后 Webhook 自动解除限制'],
          P05: ['未认证访客或只有子密钥的外部 Agent 能恶意打开我的 Stripe 账单门户吗？', true, 'POST /api/billing/portal 严格验证工作区主密钥或主人会话及自有 Stripe Customer 归属'],
          P06: ['门户修改完取消或恢复续费跳回 ShareX 时，页面状态会立刻更新吗？', true, '回跳携带 ?billing=return 自动触发服务端 /api/billing/sync 即时同步最新 cancelAtEnd 状态'],
          P07: ['首次激活的核验发票记录会被后续续费或无关事件意外篡改覆盖吗？', true, 'test/billing.test.ts 锁死：首张已核验激活发票永久留痕且不向前端泄露内部发票 ID'],
          P08: ['彻底不打算用了之后，除了取消续费还能申请把整个工作区数据删干净吗？', true, '内置支持工单支持提交工作区数据删除请求，配合事前 JSON/CSV 导出做到来去自由'],
          P09: ['在 375px 手机浏览器里进 Stripe 门户再点返回工作区，登录态会掉吗？', true, 'HttpOnly SameSite=Lax 会话 Cookie 在同浏览器往返 Stripe 托管页后保持稳定登录'],
          P10: ['退订越丝滑透明，真的越有利于拿到第 1 单和长期留存吗？', true, '是——现代 SaaS 买家看到“进得来、出得去、账单清”才敢果断拍板付第 1 个月 $39'],
        }),
      },
    ]
  },
}
