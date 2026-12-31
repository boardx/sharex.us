import { getChannel } from '../channels'
import type { Post, State } from '../shared'
import { buildTenIssues } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

export const buyerGtm: BuyerDimensionModule = {
  id: 'gtm',
  name: 'GTM 获客与首单推进',
  mission: '打通从「双变体发帖 → 落地页 sx_post 捕获 → 线索跟进 → 首笔核实成交回传」的完整增长飞轮。',
  evaluate(state: State): BuyerRoundCheck[] {
    const posts = state.posts.filter((p) => p.status !== 'cancelled')
    const delivered = posts.filter((p) => p.status === 'sent' || p.status === 'done')
    const tracked = posts.filter((p) => !!p.destination)
    const deliveredTracked = delivered.filter((p) => !!p.destination)

    const totalClicks = posts.reduce((n, p) => n + (p.clicks ?? 0), 0)
    const totalLeads = posts.reduce((n, p) => n + (p.leads ?? 0), 0)
    const totalSales = posts.reduce((n, p) => n + (p.sales ?? 0), 0)
    const totalRevenueCents = posts.reduce((n, p) => n + (p.revenue_cents ?? 0), 0)

    const hasEventKey = (state.keys ?? []).some((k) => k.scope === 'event')
    const hasDraftOrReportKey = (state.keys ?? []).some(
      (k) => k.scope === 'draft' || k.scope === 'report',
    )
    const attributionVerified = totalLeads > 0 || totalSales > 0

    // R232: utm_content variant pair under same campaign + destination
    const variantsByPair = new Map<string, Post[]>()
    for (const p of tracked) {
      const key = (p.campaign || '默认活动') + '|' + p.destination
      variantsByPair.set(key, [...(variantsByPair.get(key) ?? []), p])
    }
    const multiVariantGroups = [...variantsByPair.values()].filter((g) => g.length >= 2)

    // R233: Dark-social restricted share
    const restrictedPosts = posts.filter((p) => getChannel(p.channel)?.linkPolicy === 'restricted')
    const restrictedRatio = posts.length ? restrictedPosts.length / posts.length : 0

    // R234: Minimum 10-click experiment sample
    const campaignStats = new Map<
      string,
      { clicks: number; leads: number; sales: number; revenueCents: number; posts: Post[] }
    >()
    for (const p of posts) {
      const key = p.campaign || '未命名活动'
      const cur = campaignStats.get(key) ?? { clicks: 0, leads: 0, sales: 0, revenueCents: 0, posts: [] }
      cur.clicks += p.clicks ?? 0
      cur.leads += p.leads ?? 0
      cur.sales += p.sales ?? 0
      cur.revenueCents += p.revenue_cents ?? 0
      cur.posts.push(p)
      campaignStats.set(key, cur)
    }
    const sampledCampaigns = [...campaignStats.entries()].filter(([, v]) => v.clicks >= 10)
    const clickLeakCampaign = [...campaignStats.entries()].find(([, v]) => v.clicks >= 15 && v.leads === 0 && v.sales === 0)
    const leadStallCampaign = [...campaignStats.entries()].find(([, v]) => v.leads > 0 && v.sales === 0)

    // R237: Channel concentration risk
    const activeChannels = new Set(posts.map((p) => p.channel))
    const hasCn = [...activeChannels].some((id) => getChannel(id)?.region === 'cn')
    const hasGlobal = [...activeChannels].some((id) => getChannel(id)?.region === 'global' && id !== 'other')

    // R238: Winner post amplification
    const winnerPost = [...posts]
      .filter((p) => (p.sales ?? 0) > 0 || (p.leads ?? 0) > 0)
      .sort((a, b) => (b.revenue_cents ?? 0) - (a.revenue_cents ?? 0) || (b.leads ?? 0) - (a.leads ?? 0))[0]
    const winnerAmplified =
      !!winnerPost &&
      posts.some(
        (p) =>
          p.id !== winnerPost.id &&
          p.campaign === winnerPost.campaign &&
          p.due > winnerPost.due,
      )

    return [
      {
        id: 231,
        dimension: 'gtm',
        title: '落地页 sx_post 捕获与转化回传就绪度',
        metric: attributionVerified
          ? `已捕获 ${totalLeads} 线索 / ${totalSales} 成交`
          : hasEventKey
            ? '已备好 event 密钥待首笔回传'
            : '待签发 event 密钥或登记首笔转化',
        competitorAnchor: 'Dub Business ($90/月) 才开放转化追踪 API，ShareX Solo ($39/月) 开箱即带 POST /api/events 与一键代码复制',
        firstSaleWhy: '落地页一旦接通 sx_post 回传，买家看到第一条真实注册/订单落到具体帖子上，续费意愿立刻锁定',
        status: attributionVerified ? 'ready' : deliveredTracked.length > 0 && !hasEventKey ? 'attention' : hasEventKey ? 'ready' : 'attention',
        evidence: attributionVerified
          ? `工作区已成功归因 ${totalLeads} 条线索与 ${totalSales} 笔成交，前后端转化闭环已跑通。`
          : hasEventKey
            ? '已创建仅限 event 权限的转化回传密钥，可在效果追踪页一键复制接入代码嵌入注册/支付回调。'
            : '尚未签发 event 回传密钥，也未手动登记任何线下转化，目前仅能统计到短链点击层。',
        next: attributionVerified
          ? '持续核对服务端支付回调的幂等 event_id，确保每笔成交金额准确落库。'
          : '前往「效果追踪」展开「接入落地页自动归因（3 步）」复制浏览器 sx_post 存储脚本并签发 event 密钥。',
        action: hasEventKey ? 'tracking' : 'keys',
        issues: buildTenIssues({
          P01: ['我的 SaaS 用 Next.js + Stripe，接通 sx_post 到付款回传要改多少行代码？', hasEventKey || attributionVerified, '前端 4 行脚本存 sessionStorage.sx_post，Stripe webhook 1 次 POST /api/events 即闭环'],
          P02: ['没有独立开发者的咨询师用飞书表单/Calendly 怎么记转化？', true, '无需写代码，收到预约后在帖子详情「手动登记转化」3 秒补录线索与签约额'],
          P03: ['浏览器端能不能直接带密钥调 /api/events 回传转化？', true, '接入向导明确禁止前端直调：sx_post 随表单发回客户后端，由服务端核实后再回传'],
          P04: ['Webhook 网络抖动重试两次会把一笔 $39 订单算成 $78 吗？', true, '服务端按 (post_id, kind, event_id) 联合唯一键幂等去重，重复回传返回 deduplicated: true'],
          P05: ['用户点完短链逛了三个商品页才下单，sx_post 会丢吗？', true, '接入代码第一时间将 URL 中的 sx_post 持久化至 sessionStorage/Cookie 跨页保留'],
          P06: ['替客户部署落地页埋点时怎么验证参数确实带过去了？', true, '用帖子详情「核对跳转归因参数」零点击预览完整 URL 参数结构'],
          P07: ['event 密钥万一在客户后端泄露，攻击者能偷看报表或乱发帖吗？', true, 'event 权限严格只写转化计数，访问草稿或报表接口一律 403 拒绝'],
          P08: ['为什么不用第三方像素脚本自动抓全站访客？', true, '零第三方监控像素，既不被浏览器隐私拦截插件屏蔽，又完全符合 GDPR 最小采集原则'],
          P09: ['手机上谈成一笔微信转账订单，能当场记到那篇小红书帖上吗？', true, '移动端打开该帖详情填入金额点「记录转化」，看板即时刷新 ROI'],
          P10: ['跑通首笔归因事件为什么是 ShareX 自己的首单转化拐点？', true, '一旦客户业务系统接上 /api/events，替换成本远高于每月 $39 订阅费'],
        }),
      },
      {
        id: 232,
        dimension: 'gtm',
        title: 'utm_content 双变体对比归因分辨率',
        metric: `双变体实验组 ${multiVariantGroups.length} 组`,
        competitorAnchor: '手工贴 Bitly 短链最容易多条帖子共用同一个链接，月底知道总点击却永远不知道哪条文案赢了',
        firstSaleWhy: '每条帖子强制独立 utm_content={post.id}，同一落地页跑两条不同切入文案就能直接分出高下',
        status: multiVariantGroups.length > 0 ? 'ready' : 'attention',
        evidence: multiVariantGroups.length
          ? `已有 ${multiVariantGroups.length} 组「同活动 + 同落地页」运行 ≥2 条独立 utm_content 变体，可直接对比单帖转化率。`
          : '当前每个活动落地页仅关联了 0–1 条帖子，尚未形成同页多变体对比实验。',
        next: multiVariantGroups.length
          ? '在效果追踪页展开活动明细，淘汰高点击零线索变体，放大高成交变体。'
          : '保持同一活动名与落地页，切换 B 版角度再建 1 条对比帖，自动靠 utm_content 分辨优劣。',
        action: multiVariantGroups.length > 0 ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['同一个注册页同时在 X 和 Reddit 发帖，GA/Plausible 里也能看清具体哪一帖吗？', true, '302 跳转自动注入 utm_source={channel} 与 utm_content={post.id}，双端账目一致'],
          P02: ['同一天在 LinkedIn 上午发提问版、下午发清单版，能分开统计预约数吗？', multiVariantGroups.length > 0, '每条帖子拥有独立 UUID 短链，预约回传精准挂到具体那一条帖子'],
          P03: ['市场团队忘填 UTM 命名规范导致大小写混乱怎么办？', true, '系统由服务端统一规范化写入 utm_source / utm_medium=social / utm_campaign / utm_content'],
          P04: ['通过 GET /api/report?campaign=... 拉报表能拿到每条变体的独立 ROI 吗？', true, '报表接口返回 posts 数组含每条帖子的 clicks、leads、sales 与 revenue_cents'],
          P05: ['小红书种草图和抖音短视频指向同一预售页，能比谁客单价高吗？', multiVariantGroups.length > 0, '成效页按帖子并列展示线索数、成交单数与累计成交金额'],
          P06: ['怎么给甲方做最直观的周度文案赛马汇报？', multiVariantGroups.length > 0, '同一 campaign 下 A/B 两条帖子同屏PK，胜出者一目了然'],
          P07: ['落地页原本自带的 ?ref=partner 参数会被 UTM 冲掉吗？', true, 'URL 解析器保留全部非 UTM 原有查询参数与 #hash 锚点'],
          P08: ['为什么不在短链里做 301 永久缓存提速？', true, '强制 302 + Cache-Control: private, no-store，防止运营商/浏览器缓存吞掉真实点击统计'],
          P09: ['点「再用此角度创作」时会生成全新的短链 ID 吗？', true, '每次新建分配全新 UUID，与上一轮历史归因数据干净隔离'],
          P10: ['跑出第一组 A 胜 B 败的数据对客户意味着什么？', true, '意味着客户从“盲目发帖碰运气”升级为可复制的科学获客实验'],
        }),
      },
      {
        id: 233,
        dimension: 'gtm',
        title: '暗社媒（Dark Social）漏斗补盲机制',
        metric:
          restrictedPosts.length === 0
            ? '当前以开放外链渠道为主'
            : `受限外链帖占比 ${Math.round(restrictedRatio * 100)}%（${restrictedPosts.length} 条）`,
        competitorAnchor: '纯短链归因工具在小红书/微信/IG 生态会丢失 40%–70% 口碑搜索成交，导致误砍核心种草渠道',
        firstSaleWhy: '承认纯短链边界并提供「主页专属链 + 口令自报 + 3 秒补录」完整方案，切中中国与跨境卖家最大归因痛点',
        status: restrictedRatio > 0.6 && !attributionVerified ? 'attention' : 'ready',
        evidence:
          restrictedRatio > 0.6 && !attributionVerified
            ? `当前 ${Math.round(restrictedRatio * 100)}% 帖子集中在受限外链平台且尚无转化记录，若只靠正文外链极易产生归因盲区。`
            : '当前渠道结构平衡，或已结合主页短链/手动与服务端事件补齐暗社媒转化记录。',
        next:
          restrictedRatio > 0.6 && !attributionVerified
            ? '在受限平台个人简介挂载专属 /r/{id} 短链，并在成交后用帖子详情「手动登记转化」或口令 API 记账。'
            : '结合开放外链平台（X / LinkedIn / Reddit）与种草平台协同测试。',
        action: restrictedRatio > 0.6 && !attributionVerified ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['很多用户看完小红书直接百度/Google 搜我品牌名注册，怎么归功给那篇笔记？', true, '注册页加选填“从哪看到我们/暗号”，后端或人工按暗号归入对应笔记'],
          P02: ['老客户把我的公众号文章截图发进微信群带来咨询，短链没被点过能记账吗？', true, '支持对任意已发布帖子直接手动补录核实线索与成交金额'],
          P03: ['市场预算复盘怎么避免把高种草价值的暗社媒渠道误判为 0 产出？', !(restrictedRatio > 0.6 && !attributionVerified), 'R233 在受限渠道高占比且零归因时主动预警，指导双轨回收数据'],
          P04: ['API /api/events 支持不经过 /r/{id} 点击也直接给指定 post_id 记一笔线索吗？', true, '只要 post 处于已交付状态，服务端凭有效 event 密钥与幂等 ID 即可直接记账'],
          P05: ['抖音橱窗或私信成交怎么和海外独立站短链成交放在一张表里看？', true, '成效追踪统一折算汇总各渠道线索、订单数与美元计价业务营收'],
          P06: ['代运营主做小红书+微信矩阵，这套暗社媒补盲怎么写进给客户的服务SOP？', true, '为每篇重点种草帖配置独立简介短链或专属咨询口令，每周五统一核账入库'],
          P07: ['手动补录的转化和 API 回传的转化会破坏幂等审计吗？', true, '手动补录同样生成唯一 manual-* event_id 写入 conversions 审计表防重'],
          P08: ['为什么坦诚告诉用户“短链抓不到截图转发”反而更专业？', true, '诚实交代技术物理边界并给出可落地的口令+补录解法，比虚假承诺全网追踪更可信'],
          P09: ['手机端补录一笔暗社媒微信成交需要几步？', true, '点开日历对应帖子 → 输入成交金额 → 点「记录转化」，全程不超过 5 秒'],
          P10: ['这套机制怎么帮 ShareX 赢下 Taplio 和 Buffer 拿不下的中国出海客户？', true, '唯一同时懂国内私域/受限外链生态与海外标准 UTM/MCP 闭环的轻量工具'],
        }),
      },
      {
        id: 234,
        dimension: 'gtm',
        title: '7 天实验最小有效点击样本阈值（≥10 次）',
        metric: `达标样本活动 ${sampledCampaigns.length} / ${campaignStats.size} 个（总点击 ${totalClicks}）`,
        competitorAnchor: '许多创始人发了 1 条推文只有 2 次点击就宣布“社媒获客没用”，缺乏最小样本纪律',
        firstSaleWhy: '引导买家在 7 天试用期内至少跑满 10 次真实点击样本，才能看见统计有意义的线索转化并爽快付费',
        status: sampledCampaigns.length > 0 ? 'ready' : deliveredTracked.length > 0 ? 'attention' : 'attention',
        evidence: sampledCampaigns.length
          ? `已有 ${sampledCampaigns.length} 个活动突破 10 次有效点击门槛，具备可靠的角度优劣判断样本。`
          : `当前累计有效点击 ${totalClicks} 次（已排除主流社交预览爬虫），尚未达到单活动 10 次点击的最小复盘阈值。`,
        next: sampledCampaigns.length
          ? '针对已满 10 次点击的活动计算点击→线索率，决定下周加倍投入还是切换受众。'
          : '将已排期帖子分享到目标买家聚集的 2 个核心社区/社群，先拿满前 10 次真实人类点击。',
        action: sampledCampaigns.length > 0 ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['发完帖只有 3 次点击，我该立刻改落地页还是先扩分发？', sampledCampaigns.length > 0, '未满 10 次真实点击前不忙改落地页，先用第二切入角度补足分发样本'],
          P02: ['我把链接发到 Telegram/Slack 群，机器人抓取预览会虚增这 10 次点击吗？', true, 'redirect UA 过滤器自动剔除 Slackbot/TelegramBot/Facebot/Twitterbot 等预览爬虫'],
          P03: ['为什么把周期创作进化和实验复盘的门槛都定在 10 次点击？', true, '兼顾早期小团队 7 天可达性与最低信噪比，避免被单次偶然点击带偏'],
          P04: ['能不能通过 API 自动轮询哪个活动刚满 10 次点击触发复盘通知？', true, 'GET /api/report?campaign=... 实时返回 totals.clicks，方便外部 Agent 监听达标'],
          P05: ['海外冷启动新号粉丝为 0，怎么在 7 天内拿到前 10 次精准点击？', true, '组合 Reddit 垂直板块干货帖 + LinkedIn 精准同行动态 + 小红书搜索长尾词'],
          P06: ['机构给新客户做首周冷启动，承诺什么交付指标最稳妥？', true, '承诺首周上线 2 组双角度实验、跑满 ≥20 次去重真人点击并输出首份漏斗诊断'],
          P07: ['同一个好奇路人连刷 5 次短链怎么办？', true, '结合点击到注册线索的真实后端事件核验，杜绝纯点击虚荣指标误导预算'],
          P08: ['Dec 30 真实基线数据给我们什么启示？', true, '176 次访问带来 11 次注册点击——只有穿透到已验证线索与首单才算真闭环'],
          P09: ['在日历卡片上不用点进报表就能看到哪篇帖子有点击了吗？', true, '日历与追踪列表直接徽标展示单帖点击、线索与成交数'],
          P10: ['试用期第 5 天帮用户突破 10 次点击对第 7 天转付费有多大拉动？', true, '有真实点击与归因跳动的工作区，试用转 Solo $39 付费意愿显著高于零点击空号'],
        }),
      },
      {
        id: 235,
        dimension: 'gtm',
        title: '点击→线索（Click-to-Lead）落地页承接断层诊断',
        metric: clickLeakCampaign
          ? `活动「${clickLeakCampaign[0]}」${clickLeakCampaign[1].clicks} 点击 / 0 线索`
          : totalClicks > 0
            ? `整体点击→线索率 ${Math.round(((totalLeads + totalSales) / totalClicks) * 100)}%`
            : '待产生点击样本',
        competitorAnchor: '传统社媒工具看到高点击就报喜，完全不管落地页是不是挂了、太慢了或者没装归因埋点',
        firstSaleWhy: '帮买家精准指出“帖子写对了（有点击），但落地页承接或埋点漏了（零线索）”，体现专业增长顾问价值',
        status: clickLeakCampaign ? 'blocker' : totalLeads > 0 || totalSales > 0 ? 'ready' : 'attention',
        evidence: clickLeakCampaign
          ? `活动「${clickLeakCampaign[0]}」已有 ${clickLeakCampaign[1].clicks} 次点击却 0 线索 0 成交：请核查落地页首屏承诺匹配度或 sx_post 回传是否漏接。`
          : totalClicks > 0
            ? `当前 ${totalClicks} 次点击已转化 ${totalLeads} 条线索与 ${totalSales} 笔成交，落地页承接链路正常。`
            : '尚无点击流量进入落地页。',
        next: clickLeakCampaign
          ? '先检查落地页表单是否已携带 sx_post 调通 POST /api/events，再核对首屏标题是否兑现帖文承诺。'
          : '持续将点击→线索率稳定在 B2B/SaaS 健康基准（5%–12%）以上。',
        action: 'tracking',
        issues: buildTenIssues({
          P01: ['推文拿了 30 个点击但一个注册都没有，问题出在哪？', !clickLeakCampaign, 'R235 优先指导排查两件事：① sx_post 埋点是否接通 ② 落地页首屏是否要绑信用卡吓退访客'],
          P02: ['咨询预约页点击不少却没人填表，怎么快速止血？', !clickLeakCampaign, '将 8 个必填字段砍到“邮箱+核心痛点”两项，并兑现帖文承诺的 20 分钟诊断清单'],
          P03: ['市场和产品互相甩锅“流量不准 vs 页面太差”，怎么用数据定责？', !clickLeakCampaign, '同落地页若 A 帖转化 10%、B 帖 0% 是文案受众问题；若双帖高点击均 0% 则是落地页/埋点问题'],
          P04: ['能不能写个测试事件确认是不是我的 /api/events 回调写错了？', true, '可用 curl 或后端测试单发一次带测试 event_id 的请求验证 200 响应与计数'],
          P05: ['海外访客点进国内备案慢速落地页首屏加载 6 秒，会影响这个指标吗？', true, '高点击零线索能第一时间暴露跨洋落地页加载慢或支付方式水土不服'],
          P06: ['代运营遇到甲方自己官网表单坏了不转化，怎么体面预警？', !clickLeakCampaign, '直接导出 R235 承接断层诊断证据，推动甲方修复落地页而非盲目加发帖量'],
          P07: ['排查断层时需要 ShareX 爬取客户落地页源码吗？', true, '绝不主动抓取客户站点，完全基于一等点击与回传漏斗比率做无侵入诊断'],
          P08: ['为什么 clicks ≥ 15 且 0 转化要标为 blocker 最高优先级？', true, '因为流量已经在烧，不修好承接漏斗再发 100 条帖子也是白忙活'],
          P09: ['手机端能在效果追踪页直接看每个活动的点击到线索漏斗吗？', true, '移动端追踪页按活动卡片清晰汇总点击、线索、订单与转化率'],
          P10: ['ShareX 自己 Dec 30 的 11 次注册点击→1 个未验证账号是怎么修的？', true, '精简免卡注册路径、明确备份工作区密钥提示并用端到端套件锁死注册激活闭环'],
        }),
      },
      {
        id: 236,
        dimension: 'gtm',
        title: '线索→付费首单（Lead-to-Sale）临门跟进闭环',
        metric: leadStallCampaign
          ? `活动「${leadStallCampaign[0]}」已有 ${leadStallCampaign[1].leads} 条线索待促单`
          : totalSales > 0
            ? `已转化 ${totalSales} 笔成交（$${(totalRevenueCents / 100).toFixed(0)}）`
            : '待获取首条高意向线索',
        competitorAnchor: '获客软件大多止步于“表单提交成功”，把线索到真实收款这最值钱的最后一公里丢进黑盒',
        firstSaleWhy: '督促买家趁热在 24 小时内跟进已归因线索并回传首笔 sale 金额，当看板跳出第一笔美元营收时工具立刻值回票价',
        status: totalSales > 0 ? 'ready' : leadStallCampaign ? 'attention' : 'attention',
        evidence: totalSales > 0
          ? `已完成从线索到真实付费成交的完整闭环，累计归因成交 ${totalSales} 笔、业务营收 $${(totalRevenueCents / 100).toLocaleString('en-US')}。`
          : leadStallCampaign
            ? `活动「${leadStallCampaign[0]}」已收获 ${leadStallCampaign[1].leads} 条有效线索但尚无成交落库，正处于首单临门一脚阶段。`
            : '当前尚无已入库线索或成交事件。',
        next: totalSales > 0
          ? '复盘成交帖子的渠道与切入角度，将其设为下月主力扩量模板。'
          : leadStallCampaign
            ? '在 24 小时黄金窗口内跟进这批线索，并在 Stripe/合同收款后回传 kind=sale 与 amount 金额。'
            : '先通过带追踪短链的首轮双角度帖子获取第一批试用或预约线索。',
        action: 'tracking',
        issues: buildTenIssues({
          P01: ['有人通过我的 X 推文注册了免费试用，接下来怎么把他变成首单付费客户？', totalSales > 0, '在其完成核心动作时触发价值收据提醒，并在 Stripe invoice.paid 时回传 kind=sale'],
          P02: ['咨询线索填完表超过 24 小时才回复，签约率会掉多少？', !leadStallCampaign, 'B2B 咨询响应超 24h 接通率断崖下跌；R236 专门高亮有线索零成交活动督促及时跟进'],
          P03: ['销售在线下签了年框合同，怎么把合同金额关联回最初那篇 LinkedIn 帖？', true, '凭 CRM 记录的 sx_post 调 POST /api/events 传 kind=sale & amount=3500，或在帖子详情手动补录'],
          P04: ['同一用户先记了一次 lead、三天后付款再记一次 sale，两个计数都会保留吗？', true, 'conversions 表按 (post_id, kind, event_id) 独立记账，1 条线索 + 1 笔成交清晰并存'],
          P05: ['预售定金和尾款两次收款能分别回传累加到同一篇帖子的成交额吗？', true, '传入不同订单阶段 event_id 即可安全累加 revenue_cents，单次上限支持 $1,000,000'],
          P06: ['机构替客户拿到线索但客户销售不跟进导致没成交，怎么厘清责任？', true, '报表清晰分离市场交付的核实 leads 数与销售跟进后的 sales 数，边界一目了然'],
          P07: ['回传的客户成交额会不会被误算进 ShareX 平台自己的订阅收入？', true, '效果追踪顶部醒目隔离声明：业务归因营收与 ShareX 自身订阅账单物理分表、绝不混计'],
          P08: ['成交金额存储用浮点数还是整数美分？', true, '底层 D1 统一使用整数 revenue_cents 存储，彻底杜绝浮点精度漂移'],
          P09: ['CSV 导出报表里包含每条帖子的线索数、成交单数和美元金额吗？', true, '一键导出的 UTF-8 BOM CSV 完整包含点击、线索、订单与营收列，直通周会 Excel'],
          P10: ['看见看板上跳出第一笔 >$39 的归因成交，为什么客户就绝不会退订了？', true, '因为 1 单业务成交已覆盖数月甚至全年 $39 工具费，ROI 变成无需争辩的客观事实'],
        }),
      },
      {
        id: 237,
        dimension: 'gtm',
        title: '跨平台渠道抗风险与双引擎布局',
        metric: `已布局 ${activeChannels.size} 个渠道${hasCn && hasGlobal ? '（国内+海外双引擎）' : ''}`,
        competitorAnchor: '单平台垂直工具（如仅限 LinkedIn 的 Taplio 或仅限 X 的排期器）一旦遇到平台算法波动或封号即全线停摆',
        firstSaleWhy: '利用 24 渠道统一工作台建立「1 国内深度种草 + 1 海外精准直链」双引擎，既防单号限流又无需买两套软件',
        status: activeChannels.size >= 2 ? 'ready' : 'attention',
        evidence:
          activeChannels.size >= 2
            ? `工作区已覆盖 ${activeChannels.size} 个不同渠道${hasCn && hasGlobal ? '，且横跨国内外双市场' : ''}，具备良好的渠道容灾与对比基础。`
            : activeChannels.size === 1
              ? '当前所有内容 100% 押注在单一社交渠道，存在算法波动与单平台触达天花板风险。'
              : '尚未选择任何分发渠道。',
        next:
          activeChannels.size >= 2
            ? '每月保留表现前 2 名的主力转化渠道深耕，砍掉连续两周零点击边缘渠道。'
            : '在下次新建时同时勾选 2–3 个互补渠道（如 X + LinkedIn + 小红书），一次生成多端测试稿。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['单靠 X 发版流量忽高忽低，搭哪两个渠道对独立开发者性价比最高？', activeChannels.size >= 2, 'X + LinkedIn + Reddit/小红书同发一份产品事实，东方不亮西方亮'],
          P02: ['专业顾问主做微信公众号，同步发 LinkedIn 和知乎要多花很多时间吗？', activeChannels.size >= 2, '同一份简报一次 AI 推理同时产出公众号长文、知乎回答体与 LinkedIn 观点帖'],
          P03: ['是不是把 24 个渠道一次性全勾上群发效果最好？', true, 'Compose 硬限单次最多 6 个渠道，鼓励深耕 2–4 个高意向阵地而非铺摊子制造垃圾'],
          P04: ['通过 API /api/posts 一次批量提交的渠道列表也受白名单校验吗？', true, '服务端与 OpenAPI 严格锁定 24 个受支持渠道枚举与各自字符上限'],
          P05: ['跨境硬件新品首发怎么组合视觉种草渠道和直链拔草渠道？', activeChannels.size >= 2, '小红书/IG 负责场景种草，X/YouTube/公众号阅读原文负责直链收单'],
          P06: ['客户原本只买单平台代运营，怎么用多渠道对比帮机构扩单升级？', activeChannels.size >= 2, '顺手用同一简报跑出第二渠道真实线索数据，自然说服客户升级多渠道全案'],
          P07: ['未接入 API 直发的渠道也能纳入统一排期与归因对比吗？', true, '所有 24 个渠道均支持零授权手动发布流，到期复制带专属短链文案即可同等归因'],
          P08: ['对比 Buffer 按每个渠道 $6/月叠加收费，ShareX 多渠道怎么计费？', true, 'Solo $39 与 Team $199 均不按渠道数加钱，24 个平台全解锁无渠道税'],
          P09: ['窄屏手机选渠道时点开 24 个列表会不会密密麻麻选错？', true, '默认折叠展示最常用 8 大核心渠道，点击「全部渠道」才展开完整网格'],
          P10: ['不收“渠道数量税”对我们拿下多平台创作者首单有多大杀伤力？', true, '绑定 7 个渠道在 Buffer 需 $42/月且无归因，ShareX Solo $39 全包还送 MCP 与成交追踪'],
        }),
      },
      {
        id: 238,
        dimension: 'gtm',
        title: '历史赢家帖子（Winner）复利放大机制',
        metric: !winnerPost
          ? '待跑出首条带转化赢家帖'
          : winnerAmplified
            ? `赢家活动「${winnerPost.campaign || '默认'}」已完成二次放大`
            : `赢家帖已产出转化，待二次复投放大`,
        competitorAnchor: '大多数团队跑出一条带单好帖后就随手翻篇去想新点子，白白浪费已经验证过买单意愿的黄金切入点',
        firstSaleWhy: '跑出首条带线索/成交的帖子后一键「再用此角度创作」换渠道或换案例复投，是把 1 单变成 10 单的最短路径',
        status: winnerPost && winnerAmplified ? 'ready' : 'attention',
        evidence: !winnerPost
          ? '当前工作区尚未产生带线索或成交的赢家帖子，处于首轮测款寻优阶段。'
          : winnerAmplified
            ? `已围绕带来转化的赢家活动「${winnerPost.campaign || '默认'}」持续追加后续排期，形成正向复利。`
            : `帖子（${winnerPost.channel}）已带来真实转化，但尚未围绕该胜出活动继续排期放大。`,
        next: !winnerPost
          ? '先发出首组双角度带链测试帖并跟进回传首条线索。'
          : '在「效果追踪」点击高转化活动旁的「再用此角度创作」，将该切入点扩展至相邻渠道。',
        action: winnerPost ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['哪条推文带来了真实付费，我怎么最快顺着这个痛点再写三篇？', Boolean(winnerPost && winnerAmplified), '效果追踪页自动置顶最佳转化内容，点「再用此角度创作」直接带入原活动与落地页'],
          P02: ['LinkedIn 上验证成功的话题搬到公众号/小红书再发一遍算不算高效复利？', true, '跨语境复用已验证的商业痛点，只需让 AI 按本土体裁重写表达即可二次收割'],
          P03: ['周会复盘怎么防止团队每周从零拍脑袋想选题？', Boolean(winnerPost && winnerAmplified), '建立“70% 产能复投上周赢家角度 + 30% 产能测新角度”的标准增长纪律'],
          P04: ['外部 Agent 能自动读取上周最高 ROI 帖子作为本周生成 Prompt 的参考吗？', true, '调用 GET /api/report 按 revenue_cents / leads 排序即可提取最佳样本喂给自有 Agent'],
          P05: ['爆款种草笔记过了两周热度掉下来后该怎么续命？', true, '保留核心痛点与同一落地页，补充首批买家真实反馈做第二波跟进拆解帖'],
          P06: ['怎么向甲方展示代运营不是“每天凑字数”而是有策略演进？', true, '在月度复盘拉出同一 campaign 从首测帖到二轮放大帖的线索成本下降曲线'],
          P07: ['复用赢家角度会篡改原赢家帖的历史转化归因账本吗？', true, '新帖分配独立 post.id 与新短链，历史老帖营收账目永久冻结只增不乱'],
          P08: ['内置的周期创作（Routine）也会自动学习这些赢家帖吗？', true, 'routine.ts 自动检索同活动近 30 天高转化帖摘要作为下轮生成正面范例'],
          P09: ['在手机上看完报表点「再用此角度创作」能直接跳出预填好的编辑框吗？', true, '一键回填 campaign、destination 与参考正文种子，两步即可排期下轮'],
          P10: ['为什么“赢家放大”是客户从月付 $39 升级到 Team $199 的自然推手？', true, '当单个赢家角度扩成多渠道多活动矩阵时，团队自然需要 40 次/日 AI 额度与多活动复盘'],
        }),
      },
      {
        id: 239,
        dimension: 'gtm',
        title: '开发者与 MCP 自动化获客飞轮接入',
        metric: hasDraftOrReportKey ? '已启用 MCP/API 自动化密钥' : '待接入外部 Agent / CI 发版触发器',
        competitorAnchor: 'Postiz 虽支持 MCP 但无点击→成交归因；Dub 有归因无多渠道人审草稿箱；ShareX 把两者合进同一 /mcp 端点',
        firstSaleWhy: '开发者把 GitHub Release、Claude Desktop 或内部 CRM 接进 /mcp 自动交待审稿后，ShareX 就嵌入了其每日生产流水线',
        status: hasDraftOrReportKey ? 'ready' : 'attention',
        evidence: hasDraftOrReportKey
          ? '工作区已签发 draft 或 report 权限密钥，具备由外部 Agent 自动交稿与拉取 ROI 报表的飞轮能力。'
          : '当前仅使用网页手动起草，尚未连接 Claude Code / Cursor / n8n 等外部 Agent 工作流。',
        next: hasDraftOrReportKey
          ? '将每次产品发版或客户案例脱敏摘要自动推送到 /mcp submit_drafts，人工每日花 2 分钟审稿排期。'
          : '在「高级设置 → API 与权限密钥」签发一把 draft+report 密钥，体验外部 Agent 零 AI 扣费交稿。',
        action: 'keys',
        issues: buildTenIssues({
          P01: ['每次 GitHub 发完新版我都懒得写宣发帖，能让 CI 自动推草稿进日历吗？', hasDraftOrReportKey, 'GitHub Action 用 draft 密钥调 POST /api/posts 或 /mcp submit_drafts，发版即备好待审双语稿'],
          P02: ['我在 Claude Desktop 里整理完客户访谈笔记，能一句话推成下周三篇待审稿吗？', hasDraftOrReportKey, '配置 https://sharex.us/mcp 远程 MCP 后，直接对话即可把草稿塞进 ShareX 日历待审'],
          P03: ['市场部用飞书多维表格/Notion 管选题，能自动同步过来排期吗？', hasDraftOrReportKey, '通过 n8n/Make 调用标准 OpenAPI 3.1 接口，零摩擦把选题推入审核流且带回归因数据'],
          P04: ['自有 Agent 调 submit_drafts 提交 50 篇草稿会消耗我每天 20 次的 AI 额度吗？', true, '外部已成稿调用 submit_drafts 消耗 0 次 ShareX AI 额度，仅调用 generate_copy 才计入配额'],
          P05: ['电商上新 ERP 能在商品上架时自动生成各平台待审种草稿吗？', hasDraftOrReportKey, 'ERP Webhook 调 /api/posts 传入新品 URL 与卖点，运营只需打开手机核对点排期'],
          P06: ['机构自己研发了行业垂直写稿 Agent，能把 ShareX 当合规分发与归因底座吗？', true, '用 ShareX 现成的 24 渠道规则、加密直发与 /r/{id} 归因，省掉数月底座研发成本'],
          P07: ['给外部自动化平台配的密钥怎么防止越权删帖或改账单？', true, 'sxa_ 作用域密钥物理隔离，绝无删除历史归因帖、查看渠道凭据或操作 Stripe 账单的权限'],
          P08: ['为什么 Solo $39 就完整开放 MCP 与 REST API，而不是像竞品锁在企业版？', true, '开发者与技术型创始人是我们的首单先锋客群，开放 MCP 直接形成极高切换壁垒与口碑传播'],
          P09: ['忘了 MCP 请求头和 JSON-RPC 工具参数格式去哪查？', true, '公开 /openapi.json 与密钥面板一键复制 MCP 配置片段，3 分钟调通首次握手'],
          P10: ['这套 Agent 生态如何支撑 2027 年 $1,000,000 ARR 目标？', true, '把每个接入 /mcp 的开发者与代运营工作流变成持续高频留存的自动化订阅节点'],
        }),
      },
      {
        id: 240,
        dimension: 'gtm',
        title: '首单成交归因铁证（Order #1 Proof）完备度',
        metric:
          totalSales > 0 && totalRevenueCents > 0
            ? `已验证 ${totalSales} 单 · $${(totalRevenueCents / 100).toLocaleString('en-US')}`
            : '冲刺首笔核实成交归因中',
        competitorAnchor: '绝大多数社媒 SaaS 试用结束时只能发一封“您本月发了 12 条帖子”的虚荣邮件，用户在账单日毫不犹豫取消',
        firstSaleWhy: '当工作区在试用期内跑通哪怕 1 笔真实归因订单（或高意向预约线索），第 1 单付费与次月续订就成了顺理成章的投资',
        status: totalSales > 0 && totalRevenueCents > 0 ? 'ready' : totalLeads > 0 ? 'attention' : 'attention',
        evidence:
          totalSales > 0 && totalRevenueCents > 0
            ? `已斩获首单归因铁证：累计核实 ${totalSales} 笔订单、创造 $${(totalRevenueCents / 100).toLocaleString('en-US')} 业务营收。`
            : totalLeads > 0
              ? `已捕获 ${totalLeads} 条核实线索，距离首笔带金额的成交归因仅差最后一步收款回传。`
              : '当前尚未产生首笔带金额的成交归因记录。',
        next:
          totalSales > 0 && totalRevenueCents > 0
            ? '在效果追踪页导出归因 CSV 留档，并评估开启订阅锁住当前工作区密钥与周期任务。'
            : '聚焦最有把握的 1 个核心痛点活动，走完「双语发帖 → 短链点击 → 线索跟进 → 首单金额入库」全链路。',
        action: totalSales > 0 ? 'billing' : 'tracking',
        issues: buildTenIssues({
          P01: ['对我这样的独立创始人来说，什么信号出现的那一刻我会立刻刷卡买 Solo $39？', totalSales > 0 || totalLeads > 0, '亲眼看到某条 X 或小红书帖名下跳出第 1 个真实注册线索或首笔订阅入账'],
          P02: ['咨询周期长达两周，7 天试用内还没签合同怎么评估工具值不值 $39？', totalLeads > 0 || totalSales > 0, '只要 7 天内归因到 1 个合格的 20 分钟诊断预约（按历史成交率折算即远超 $39），即具备明确正 ROI'],
          P03: ['市场总监拿着什么截图去跟 CEO 批 Team $199/月预算最快获批？', totalSales > 0 && totalRevenueCents > 0, '直接截效果追踪页「已归因业务营收 + 单次点击产值 + 胜出活动对比表」'],
          P04: ['测试时我回传了一笔模拟订单，正式上线前怎么区分真实业务与沙盒演练？', true, '建议生产工作区仅在真实 Stripe/CRM 结算成功后回传 event，沙盒联调用独立测试工作区'],
          P05: ['首单成交如果是人民币 ¥299 或欧元 €49，回传时怎么填金额？', true, 'API 文档明确约定统一折算为美元（USD）数值传入，确保跨国多市场 ROI 汇总口径一致'],
          P06: ['机构给客户做完 7 天付费试点，交付什么终局成果最容易签下全年代理单？', totalSales > 0 || totalLeads > 0, '交付首笔带 post.id 溯源的真实询盘/订单凭证 + 导出的 CSV 账本 + 下月扩量日历'],
          P07: ['财务审计如果要核查看板上这笔 $500 成交来自哪个订单号，有据可查吗？', true, 'conversions 表持久化每次回传的唯一 event_id、时间戳、类型与美分金额，支持交叉对账'],
          P08: ['为什么 ShareX 不靠限制导出或强绑信用卡逼我付第 1 单？', true, '靠真实归因产出说话：不绑卡、随时可导出，用硬核投资回报率赢得自愿长期付费'],
          P09: ['首单跑通后去点开通 Solo $39，整个结账和状态同步要多久？', true, '点击前往 Stripe 结账，支付回跳自动触发 /api/billing/sync 服务端强校验秒级激活'],
          P10: ['从第 1 个付费客户到 2027 年 $1,000,000 营收的核心可复制单元是什么？', true, '就是这一个标准闭环单元：7 天跑出归因铁证 → 自助转 Solo $39 → 赢家放大自然扩 Team $199'],
        }),
      },
    ]
  },
}
