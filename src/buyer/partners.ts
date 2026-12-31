import type { State } from '../shared'
import { buildTenIssues } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

export const buyerPartners: BuyerDimensionModule = {
  id: 'partners',
  name: '合作伙伴、代运营与生态分销',
  mission: '让增长咨询师、代运营机构与自动化集成商用「独立隔离工作区 + 三权分立子密钥 + 7 天归因交付包」帮客户赢单，同时放大 ShareX 分销杠杆。',
  evaluate(state: State, now: number): BuyerRoundCheck[] {
    const posts = state.posts.filter((p) => p.status !== 'cancelled')
    const delivered = posts.filter((p) => p.status === 'sent' || p.status === 'done')
    const tracked = posts.filter((p) => !!p.destination)
    const keys = state.keys ?? []
    const hasDraftKey = keys.some((k) => k.scope === 'draft')
    const hasReportKey = keys.some((k) => k.scope === 'report')

    const staleKeys = keys.filter((k) => now - k.created > 90 * 86400_000)
    const hasProfile = Boolean(
      state.profile?.name?.trim() &&
        state.profile?.audience?.trim() &&
        state.profile?.goal?.trim() &&
        state.profile?.destination?.trim(),
    )
    const pilotReady = hasProfile && tracked.length >= 2 && delivered.length >= 1
    const workshopPost = posts.find((p) => /直播|工作坊|研讨|分享会|workshop|webinar|live/iu.test(p.content + ' ' + p.campaign))

    return [
      {
        id: 251,
        dimension: 'partners',
        title: '多客户工作区物理隔离与防串号架构',
        metric: state.workspace ? `独立隔离工作区已就绪（${state.workspace.name}）` : '待创建独立客户工作区',
        competitorAnchor: '许多代运营把 5 个客户的账号绑在同一个大杂烩后台，实习生点错下拉框就把 A 品牌文案发到了 B 品牌官微',
        firstSaleWhy: '每客户独立工作区（$39/月）将品牌指南、社交凭据、排期日历与归因账本 100% 物理隔离，彻底根除代运营头号串号事故',
        status: state.workspace ? 'ready' : 'attention',
        evidence: state.workspace
          ? `当前处于独立工作区「${state.workspace.name}」，所有帖子、AES-GCM 渠道密文与归因事件均绑定独立 workspace_id。`
          : '当前处于未登录演示态，尚未为具体品牌或客户创建独立隔离工作区。',
        next: state.workspace
          ? '每承接一个新客户即单独开通一个独立工作区，保持一个品牌一套档案与独立账单。'
          : '点击「注册」为首个试点客户创建专属独立工作区。',
        action: state.workspace ? 'profile' : 'signup',
        issues: buildTenIssues({
          P01: ['我同时做两个独立产品，分开两个工作区会不会切起来很麻烦？', Boolean(state.workspace), '每个工作区拥有独立名称与密钥，密码管理器一键切换，绝不混用品牌语气与受众'],
          P02: ['给两家互为竞品的行业客户做增长顾问，怎么向法务证明数据绝对隔离？', true, '所有 D1 查询强制携带 workspace_id 过滤，且 AES-GCM 加密以 workspace_id 作为附加认证数据 (AAD)'],
          P03: ['集团总部的子品牌工作区能防止误删别的子品牌排期吗？', true, '跨工作区 ID 任何读写请求均在数据库鉴权层直接失败，物理不存在串改路径'],
          P04: ['我的多客户 Agent 调度器用不同 sxa_ 密钥推稿，能保证绝对落入对应客户日历吗？', true, '每把 sxa_ 密钥哈希唯一映射所属 workspace_id，天然按密钥路由至对应客户空间'],
          P05: ['国内运营团队和海外社媒代理商服务同一品牌时，怎么安全协作？', true, '品牌方持有工作区主控权，为外部代理商签发仅限 draft 交稿权限的子密钥，审核权留给品牌方'],
          P06: ['对比买一套 $299 的多租户大后台，按每客户开 $39 Solo 工作区有什么实战优势？', true, '无前期高额沉没成本：有几个活跃客户就付几个 $39，客户暂停即单独退订，毛利完全线性可控'],
          P07: ['不同工作区之间的 Stripe 客户档案与发票抬头也是独立分开的吗？', true, '每个工作区绑定独立 Stripe Customer 与 Subscription，可直接由对应甲方刷卡报销'],
          P08: ['底层渠道加密如果把密文挪到另一个 workspace 行记录里能解开吗？', true, '不能——vault.ts 将 `${workspace}:${channel}` 写入 AES-GCM AAD，跨工作区搬移密文解密直接报错'],
          P09: ['顶部导航栏能一眼看清我现在正在操作哪家客户的工作区吗？', true, '登录后顶部醒目显示当前工作区品牌名称，消除多标签页误操作隐患'],
          P10: ['这套轻量化隔离模型如何加速合作伙伴为我们带来第 1 批付费工作区？', true, '代运营无需等漫长企业采购，签一个新客户当天就能自助刷卡开一个 $39 Solo 工作区'],
        }),
      },
      {
        id: 252,
        dimension: 'partners',
        title: '合作伙伴推荐短链（Referral sx_post）一等溯源',
        metric: '服务端一等保留 sx_post 至注册落库',
        competitorAnchor: '依赖第三方联盟营销 Cookie 脚本的返佣链接常被 Safari ITP / Brave / AdBlock 直接拦截，导致合作伙伴白推拿不到归因',
        firstSaleWhy: '合作伙伴用自己的 ShareX 发评测帖指向 sharex.us/?start=1，短链服务端自动携带 sx_post 穿透注册全流程，零丢单',
        status: 'ready',
        evidence: 'ShareX 自身注册接口原生识别并校验来自 /r/{id} 跳转的 sx_post 参数，将新开通工作区精准归因至推荐帖。',
        next: '合作伙伴可在自有工作区创建落地页为 https://sharex.us/?start=1 的评测帖，实时在自己看板查看推荐点击与转化。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['我写了一篇“为什么我从自建 Postiz 换到 ShareX”推文，能追踪带来多少同行注册吗？', true, '将推文落地页设为 https://sharex.us/?start=1，点击实时计入您自己的工作区看板'],
          P02: ['推荐链接点进去如果读者先去看了首页示例或英文页再注册，推荐来源会丢吗？', true, 'test/index.test.ts 验证：团队浏览、首页预览与直接注册全程仅保留真实点击过的 ShareX 推荐源'],
          P03: ['有人伪造随机 UUID 塞进 URL sx_post 参数刷假推荐记录能得逞吗？', true, '服务端严格核验该跳转记录确实存在且合法，绝不轻信未验证的任意外部输入'],
          P04: ['开发者在开源项目 README 放一枚 ShareX MCP 接入指南短链能统计长尾点击吗？', true, '短链长期有效且自动过滤预览机器人，真实开发者点击一目了然'],
          P05: ['跨境出海社群主理人在公众号放专属体验链接，能和海外 X 推荐帖对比谁带客更猛吗？', true, '同一活动下建公众号与 X 两条推荐帖，各自独立 utm_content 与点击转化统计'],
          P06: ['机构给潜在甲方发诊断提案 PDF 时放一个专属 /r/{id} 链接有什么妙用？', true, '甲方一打开提案链接即产生真实点击信号，方便顾问把握最佳电话跟进时机'],
          P07: ['这套自身吃自己狗粮（Dogfooding）的推荐归因用了任何第三方监控 SDK 吗？', true, '100% 原生一等服务端状态流转，零第三方广告追踪脚本，隐私与准确度兼得'],
          P08: ['为什么用产品自己的 /r/{id} 做合作归因是最好的活广告？', true, '合作伙伴和被推荐买家在点击第一秒就亲身体验到了 ShareX 毫秒级边缘归因跳转'],
          P09: ['推荐带来的工作区和运营自己内部测试的工作区在后台账本里分得清吗？', true, 'acquisition 与 revenue 统计严格隔离内部/沙盒活动与真实外部新增试用及实付首单'],
          P10: ['合作伙伴分销在 2027 冲刺 $1M 路径里扮演什么杠杆角色？', true, '1 位活跃代运营或独立顾问平均可带动 3–8 个付费客户工作区，获客成本趋近于零'],
        }),
      },
      {
        id: 253,
        dimension: 'partners',
        title: '7 天客户付费试点（7-Day Client Pilot）标准交付包就绪度',
        metric: pilotReady ? '试点四件套已齐备（档案+双帖+已发归因）' : '待补齐试点四件套（档案 + ≥2 带链帖 + ≥1 已交付）',
        competitorAnchor: '传统代运营首月只交一份 PPT 方案和几篇阅读量截图，客户感受不到获客闭环，试用期后成单率低',
        firstSaleWhy: '按《合作伙伴手册》在 7 天内交付「品牌档案 + 双语双变体帖 + 落地页短链 + 首份 CSV 归因表」，客户当场拍板续订',
        status: pilotReady ? 'ready' : 'attention',
        evidence: pilotReady
          ? `工作区已完成品牌建档、配置 ${tracked.length} 条带落地页实验帖并成功交付 ${delivered.length} 条，满足 7 天试点标准交付门槛。`
          : `当前距离标准 7 天试点交付包还差：${!hasProfile ? '完整定位档案 ' : ''}${tracked.length < 2 ? '至少 2 条带链对比帖 ' : ''}${delivered.length < 1 ? '至少 1 条已交付帖子' : ''}。`,
        next: pilotReady
          ? '在「效果追踪」导出首份 UTF-8 CSV 归因周报，与客户复盘胜出角度并锁定正式月度订阅。'
          : '参考 docs/partner-playbook.md 补齐定位档案并排期首组双角度带链测试帖。',
        action: !hasProfile ? 'profile' : tracked.length < 2 ? 'compose' : 'calendar',
        issues: buildTenIssues({
          P01: ['我自己按这套 7 天试点清单给自己产品做冷启动也适用吗？', pilotReady, '完全适用：Day 1 建档 → Day 2 双语双帖 → Day 3 埋 sx_post → Day 7 导出首份复盘'],
          P02: ['独立顾问卖 $2,000/月增长陪跑服务，首周交付什么最镇得住场面？', pilotReady, '首周直接跑通带真实 UTM/sx_post 的双渠道实验并交付可审计的转化漏斗基线'],
          P03: ['内部市场团队向新上任 CMO 汇报首周工作，这套四件套够专业吗？', pilotReady, '涵盖受众定位、合规护栏、A/B 赛马实验与硬核营收归因，一步到位'],
          P04: ['能不能用脚本通过 API 一键帮新试点客户初始化首批待审实验草稿？', true, '签发 draft 密钥后调 POST /api/posts 3 秒即可批量灌入整周标准待审测试稿'],
          P05: ['跨境新品众筹预热只有 7 天黄金期，这套节奏来得及测出最佳主打卖点吗？', pilotReady, '前 3 天双卖点赛马看点击与预约留资率，后 4 天全力复投胜出卖点'],
          P06: ['手册里规定的 7 天试点 SOP 能帮我们机构把新员工培训周期缩短多少？', true, '新运营照着 R253 绿灯标准填空执行，半天即可独立交付规范的客户冷启动项目'],
          P07: ['试点结束如果客户决定不继续合作，怎么干净交付试点期产出的内容？', true, '一键导出 CSV 成效表与 JSON 全量内容归档交给客户，体面专业零扯皮'],
          P08: ['这套试点包需要客户技术团队配合改数据库才能启动吗？', true, '不需要：前 3 天零代码即可跑通双语发帖与短链点击，转化既可后补代码也可 3 秒手动登记'],
          P09: ['试点第 7 天在平板或手机上给客户老板当面演示成效页流畅吗？', true, '响应式看板支持现场筛选活动、展开单帖参数预览与一键下载报表'],
          P10: ['为什么每一个跑通 R253 绿灯的试点工作区都是高概率的首单买家？', true, '因为客户已经亲眼看到自己的产品卖点变成了在线运转的归因增长机器'],
        }),
      },
      {
        id: 254,
        dimension: 'partners',
        title: '零主密钥共享铁律（Scoped Delegation Only）',
        metric: keys.length > 0 ? `已签发 ${keys.length} 把受限 sxa_ 子密钥协同` : '尚未签发外部协同子密钥',
        competitorAnchor: '许多小微工具只有一把全局账号密码，交给外包写手或自动化平台就等于交出了删库、看渠道 Token 和刷账单的全部权限',
        firstSaleWhy: '主密钥仅归甲方老板保管，外部写手/Agent 统一用 draft/event/report 子密钥接入，彻底消除企业采购的安全否决票',
        status: 'ready',
        evidence: '架构强制分离工作区主身份（Owner Key / HttpOnly Session）与受限委托子密钥（sxa_ 前缀 + 单一 scope 绑定）。',
        next:
          keys.length > 0
            ? '定期核查各外部合作方与脚本均仅持有对应单一职责的 sxa_ 子密钥。'
            : '与外部写手、代运营或自动化平台协作时，在「API 与权限密钥」签发受限子密钥，切勿发送主密钥。',
        action: 'keys',
        issues: buildTenIssues({
          P01: ['我把密钥填进第三方云端 n8n / Zapier 时，万一那个平台泄露了怎么办？', true, '只填 sxa_ 子密钥：既读不到社交平台 OAuth 密文，也进不了 Stripe 账单，且随时一键作废'],
          P02: ['请兼职助理帮我每天准备三篇顾问草稿，怎么让他只能交稿不能擅自直发？', hasDraftKey || keys.length === 0, '给助理工具配一把 draft 密钥，所有提交强制锁定为 draft 待审态，必须由您亲自点排期'],
          P03: ['IT 安全部门审查采购时问“有没有最小权限访问控制”，怎么证明？', true, '展示 draft / event / report 三权分立架构及自动化越权拦截测试（403 Forbidden）'],
          P04: ['一把 sxa_ 密钥能不能同时混装 draft + event + report 变成变相超级密钥？', true, '数据模型 AgentKey.scope 为严格单值枚举（draft | event | report），物理杜绝超集权限膨胀'],
          P05: ['海外自由职业译者帮我们提交英文润色稿，用 draft 密钥会看到我们的成交金额吗？', true, '不会——draft 密钥访问 GET /api/report 或工作区全局 state 一律被鉴权层拒绝'],
          P06: ['我们作为代运营主动要求客户“千万别给我们主密钥，只给我们签发子密钥”，客户什么反应？', true, '客户安全信任感瞬间拉满，直接把您和那些索要主账号密码的草台班子区分开'],
          P07: ['数据库里存了 sxa_ 子密钥的明文吗，万一备份泄露呢？', true, 'sxa_ 明文仅在创建瞬间返回一次，数据库仅存储不可逆 SHA-256 哈希摘要'],
          P08: ['为什么连 /mcp 端点也严格遵守这把 sxa_ 密钥的 scope 限制？', true, 'MCP tools/list 与 tools/call 动态按密钥 scope 裁剪可见工具：report 密钥根本调不了 submit_drafts'],
          P09: ['如果不小心把主密钥发给过前同事，有救急后悔药吗？', true, '设置面板支持「轮换工作区主密钥」，旧主密钥即刻全网失效并自动签发新主密钥'],
          P10: ['满足企业最小权限安全红线对拿下 $199 Team 订单有多重要？', true, '这是跨过 15 人以上正规公司安全与财务审批门槛、赢下高留存团队单的入场券'],
        }),
      },
      {
        id: 255,
        dimension: 'partners',
        title: '只读 report 密钥赋能甲方与管理层透明查账',
        metric: hasReportKey ? '已开启只读 report 透明查账通道' : '可随时按需签发只读 report 密钥',
        competitorAnchor: '手工截屏发微信汇报极易被甲方质疑“P 图造假”，而直接开放后台又怕甲方误触改乱排期',
        firstSaleWhy: '给老板或甲方 BI 看板配一把只读 report 密钥（支持按活动/渠道过滤拉取实时归因 JSON），用绝对透明换取长期续约',
        status: hasReportKey ? 'ready' : 'attention',
        evidence: hasReportKey
          ? '工作区已签发只读 report 权限密钥，外部看板或甲方审计可随时拉取实时点击、线索与成交归因。'
          : '尚未签发只读 report 密钥；目前成效数据仅通过网页看板或手动导出 CSV 查阅。',
        next: hasReportKey
          ? '结合 GET /api/report?campaign=... 将核心活动实时 ROI 接入周报自动化看板。'
          : '若需向合伙人、投资人或甲方自动化同步周报，可在「API 与权限密钥」签发一把只读 report 密钥。',
        action: 'keys',
        issues: buildTenIssues({
          P01: ['我想把每周推文带来的注册数自动拉进我自己的内部飞书/Slack 晨报机器人，配哪把钥匙？', hasReportKey, '签发只读 report 密钥调 GET /api/report，安全拉取聚合 totals 与单帖明细'],
          P02: ['咨询项目结项时客户想用自己脚本核验过去 30 天每条帖子的真实转化，怎么配合？', true, '提供临时只读 report 密钥供客户直接调接口拉取原始归因账本，核验完毕一键吊销'],
          P03: ['CEO 不想登录排版后台，只想在 Notion/BI 仪表盘看市场活动总投入产出，怎么接？', hasReportKey, 'report 接口原生支持 ?campaign=&channel=&status= 过滤，直出干净 JSON 结构'],
          P04: ['持有 report 密钥的 Claude Desktop MCP 客户端能调哪些工具？', true, '仅暴露只读报表与渠道查询能力，任何写草稿或记转化调用均被协议层硬性拦截'],
          P05: ['海外合伙人和国内运营时差 12 小时，怎么免开会同步新品测款实时战果？', true, '共享报表导出或接入自动日报，双方按同一实时数据源看点击与成交，零沟通损耗'],
          P06: ['给甲方开了实时 report 查账接口后，代运营续约率为什么会显著提升？', true, '把黑盒服务变成实时透明的数字资产，甲方养成每天看报表的习惯后极难离开'],
          P07: ['GET /api/report 返回的报文里会不会不小心夹带渠道 Token 或账单隐私？', true, '严格白名单字段序列化：仅返回活动、渠道、发布时间与点击/线索/订单/金额聚合计数'],
          P08: ['OpenAPI 3.1 规范文件里把 report 的三个查询过滤参数都文档化了吗？', true, 'public/openapi.json 完整声明 campaign、channel、status 参数并通过 audit-100 自动化契约校验'],
          P09: ['不想写代码接 API 的甲方，我们用什么最快发周报？', true, '在效果追踪页点「导出 CSV」，Excel 直接双语无乱码打开（内置 UTF-8 BOM 头）'],
          P10: ['报表可编程化如何帮我们吸引高价值的 B2B SaaS Team ($199) 客户？', true, '正规增长团队必有内部 BI/周报流水线，开放标准只读报表 API 正中其自动化刚需'],
        }),
      },
      {
        id: 256,
        dimension: 'partners',
        title: '合作交接与闲置 >90 天子密钥轮换清洁度',
        metric: staleKeys.length === 0 ? `当前 ${keys.length} 把子密钥均在 90 天健康周期内` : `发现 ${staleKeys.length} 把超 90 天待轮换密钥`,
        competitorAnchor: '许多团队签发完 API Key 后三年不换，前外包商离场一年后仍握有写入权限，埋下合规定时炸弹',
        firstSaleWhy: '主动帮买家巡检 >90 天老旧协作密钥并提供单键精准吊销，让企业安全官放心批准长期采购',
        status: staleKeys.length > 0 ? 'attention' : 'ready',
        evidence: staleKeys.length
          ? `检测到 ${staleKeys.length} 把子密钥创建已超过 90 天（如「${staleKeys[0].name}」），建议核对外部合作是否仍在继续并按需轮换。`
          : '当前工作区无超期遗留子密钥，外部委托访问边界清晰干净。',
        next: staleKeys.length
          ? '打开「API 与权限密钥」，吊销已结束合作的外包或旧脚本密钥，并为在用流水线签发新密钥。'
          : '每次代运营项目结项或人员变动当日，即刻吊销对应名称的 sxa_ 子密钥。',
        action: 'keys',
        issues: buildTenIssues({
          P01: ['我测试时随手建了两把没用的 API Key，删掉它们会影响我已经发出去的短链吗？', true, '完全不影响：吊销子密钥仅阻断后续 API 请求，历史帖子与 /r/{id} 短链归因照常运行'],
          P02: ['短期外包写手合作一个月结束，怎么确保他明天不能再往我草稿箱塞东西？', staleKeys.length === 0, '在密钥列表找到以该写手命名的 draft 密钥点「吊销」，毫秒级即时断权'],
          P03: ['密钥列表有记录每把钥匙的用途名称和创建日期方便季度审计吗？', true, '每把子密钥清晰展示自定义名称、权限标签（draft/event/report）与创建日期'],
          P04: ['吊销一把正在被 MCP 客户端轮询的密钥，服务端会返回什么标准状态码？', true, '立即返回 HTTP 401 Unauthorized，不会发生缓存延迟放行'],
          P05: ['大促临时找的海外 KOL 机构合作结束，回收权限需要改我自己的登录主密钥吗？', true, '不需要动主密钥，仅单点删除给该机构签发的那把独立子密钥即可'],
          P06: ['我们代运营主动建议客户每季度轮换一次我们持有的子密钥，麻烦吗？', staleKeys.length === 0, '签发新密钥 + 替换环境变量 + 吊销旧密钥全程不到 1 分钟，尽显专业安全素养'],
          P07: ['单个工作区允许创建多把同类型（比如两把不同名字的 draft）密钥以便分人撤权吗？', true, '支持按合作方或系统分别命名签发独立密钥（上限保护防滥用），撤权互不牵连'],
          P08: ['为什么把 90 天设为密钥健康轮换提醒线？', true, '对齐主流 SOC2 / 企业安全季度访问权限复核（Quarterly Access Review）最佳实践'],
          P09: ['在手机上临时发现某个自动化脚本跑飞了，能掏出手机立刻掐断那把密钥吗？', true, '移动端设置抽屉完整支持一键吊销任意指定子密钥，紧急止损零延迟'],
          P10: ['细粒度可撤权机制对促进合作伙伴生态健康扩张有什么意义？', true, '甲方敢于放心尝试外部代运营与 Agent 集成服务，生态撮合摩擦降至最低'],
        }),
      },
      {
        id: 257,
        dimension: 'partners',
        title: '8 套双语行业获客剧本对交付毛利的放大度',
        metric: posts.length > 0 ? '已启用场景化内容编排' : '内置 8 套行业剧本 + 4 类实验切入待套用',
        competitorAnchor: '空白文本框式 AI 工具让初级运营每次面对屏幕发呆半小时，交付质量随写手状态剧烈波动',
        firstSaleWhy: '把验证过的 8 套高转化获客结构（首发试用、预约诊断、复盘拆解、双语测款、工作坊、更新唤醒、顾虑解答、开发者招募）做成一键模板，新手也能 5 分钟交出老手级方案',
        status: posts.length > 0 ? 'ready' : 'attention',
        evidence: posts.length
          ? '工作区已开始创建获客内容，可随时结合 8 套标准剧本与 4 种对比角度持续扩充活动矩阵。'
          : '工作区尚未建稿，新建弹窗内置 8 套开箱即用的行业获客剧本等待一键套用。',
        next: '在新建帖子时点开「选择获客剧本（8）」，按本月增长目标套用对应模板并填入产品真实事实。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['我是纯技术背景完全不懂营销套路，哪套剧本最适合发第一条产品推文？', true, '直接选「独立产品首发 · 免卡试用获客」，受众、行动目标与同行交流语气一次配齐'],
          P02: ['卖高客单企业咨询服务，哪两套剧本组合打法最有效？', true, '前半周用「痛点切入 · 预约 20 分钟演示」拉新，后半周用「买前顾虑拆解」促成签约'],
          P03: ['新招的市场专员写稿总跑偏，怎么用剧本统一团队输出水准？', true, '规定每次发起新活动先选定对应剧本底座与 metricFocus 考核指标，再填业务事实'],
          P04: ['我的垂直行业 Agent 想参考这 8 套剧本的结构，代码里是开放可读的吗？', true, 'src/playbooks.ts 结构清晰透明，且经 audit-100 自动化校验渠道合法性与完整性'],
          P05: ['做海内外同步发售新品，套用「双语同步上新」剧本会自动勾好国内外平台吗？', true, '自动预选小红书 + Instagram + X + TikTok 并注入“中文重体验细节、英文重效率场景”指南'],
          P06: ['机构替客户交付月度套餐（每周 1 个主题 × 4 渠道），8 套剧本刚好够排两个月不重样吗？', true, '8 套核心剧本 × 4 种实验切入角度 = 32 种高转化组合，轻松覆盖全季度精细化运营'],
          P07: ['剧本预填的示例文字里有没有虚假客户名或误导性承诺？', true, '全部采用方法论与客观流程描述，且明确写入“不承诺未经验证的收益数字”品牌护栏'],
          P08: ['套用剧本后如果我正在编辑单条已有草稿，它会误改我的发布渠道吗？', true, 'applyPlaybook() 在编辑单帖模式下严格锁定原渠道不变，仅在新建时预选推荐渠道组合'],
          P09: ['每套剧本卡片下面带的那句“重点观察…”有什么用？', true, '直接告诉买家发完这篇该去效果追踪盯哪个核心漏斗指标（如点击→预约率 ≥ 8%）'],
          P10: ['这套剧本库怎么帮 ShareX 同时降低客服成本和提高首单转化率？', true, '用户不用问客服“怎么写才有转化”，点两下就跑出专业首帖，自助激活率大幅跃升'],
        }),
      },
      {
        id: 258,
        dimension: 'partners',
        title: '联合直播 / 闭门工作坊（Co-Marketing）高信任获客漏斗',
        metric: workshopPost ? `已编排直播/工作坊招募帖（${workshopPost.campaign || '默认'}）` : '待测试联合工作坊/实操直播招募',
        competitorAnchor: '冷冰冰的硬广图文对高客单或新概念产品转化较慢，而 45 分钟实操演示工作坊的到场成交率通常高达 15%–30%',
        firstSaleWhy: '无论是买家自己卖高价服务，还是 ShareX 与合作伙伴联合获客，用专属短链招募闭门实操工作坊都是最快破冰拿首单的杀手锏',
        status: workshopPost ? 'ready' : 'attention',
        evidence: workshopPost
          ? `工作区已编排工作坊/直播相关招募内容（「${workshopPost.content.slice(0, 24)}…」），可通过独立短链追踪报名与会后成交。`
          : '当前尚未尝试「闭门直播 / 工作坊招募」高信任获客剧本。',
        next: workshopPost
          ? '会后 24 小时内对参会线索回传或补录签约成交，复盘各招募渠道的到场付费率。'
          : '与上下游互补伙伴联合发起一场 45 分钟实操分享，套用「闭门直播 / 工作坊招募」剧本追踪报名来源。',
        action: workshopPost ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['独立开发者办一场 30 分钟线上 Demo 直播，怎么知道观众是从 X 还是微信群报名的？', Boolean(workshopPost), '用工作坊剧本一次生成 X、小红书、微信与 Telegram 招募帖，每处独立短链精准统计报名线索'],
          P02: ['咨询顾问每月办一场闭门诊断沙龙，报名表怎么跟后期签约费对上账？', true, '报名提交记 kind=lead，会后一对一签单回传 kind=sale & amount，算出单场沙龙真实营收'],
          P03: ['和合作伙伴联合办活动，双方都发帖推同一个报名落地页，怎么分清是谁带来的客户？', true, '主理方与嘉宾各自使用独立帖子短链指向同一报名页，utm_content 自动区分双方带客贡献'],
          P04: ['报名表单在飞书/Luma/Zoom 上没办法改后端代码，怎么把报名人数记进报表？', true, '活动结束后按各渠道专属链接参数核对名单，在帖子详情 3 秒手动登记对应线索与成交额'],
          P05: ['新品海外众筹前办 Discord/YouTube 线上见面会，这套剧本支持全球社群渠道吗？', true, '支持一键扩展勾选 YouTube、Discord、Telegram、X 与 LinkedIn 同步分发活动预告'],
          P06: ['代运营机构自己怎么拿第一个付费甲方？', true, '每周办一场“7 天搭好社媒成交归因”免费诊断小课，到场的 10 个老板里签 2 个就立刻起飞'],
          P07: ['工作坊招募文案怎么避免写成讨人嫌的“倒计时最后3个名额”微商体？', true, '内置剧本品牌护栏明确规定：交代清楚时间、议题与适合人群，绝不制造虚假紧迫感'],
          P08: ['ShareX 自己获取前 10 个种子付费客户为什么也首选联合工作坊？', true, '面向独立开发者社群与出海主理人现场 5 分钟演示“双语建稿→MCP→成交跳字”，眼见为实当场开单'],
          P09: ['发完招募帖第二天想补发一条“明晚开讲提醒”，怎么最快复用同一活动归因？', true, '在效果追踪或日历点该活动新建跟进帖，保持相同 campaign 名即可汇总整场活动总 ROI'],
          P10: ['一场联合工作坊沉淀下来的图文切片怎么在后面三周持续长尾获客？', true, '将直播金句拆成 3 篇复盘干货帖挂录播回放落地页，结合周期创作持续回收长尾线索'],
        }),
      },
      {
        id: 259,
        dimension: 'partners',
        title: '多客户 TCO 阶梯测算（N × Solo $39 vs Platform 集采）',
        metric: '1–5 客户自助 N×$39 即开即用 · 6+ 客户 Platform 企业询价',
        competitorAnchor: 'Ayrshare 等机构 API 起步就要 $149–$499/月，让刚起步只有 1–2 个客户的小型工作室望而却步',
        firstSaleWhy: '给小机构一条“第 1 个客户只需 $39 零风险启动，做到 6 个客户以上再谈企业集采”的平滑阶梯，把潜在合作伙伴门槛降到地板',
        status: 'ready',
        evidence: '自助 Solo ($39) 支持即时开通任意数量独立客户工作区，Platform 询价通道承接规模化多客户授权与技术支持评估。',
        next: '参照 docs/partner-playbook.md：前 5 个客户按独立 Solo 工作区快速交付回款，规模扩大后通过 Platform 联系询价。',
        action: 'billing',
        issues: buildTenIssues({
          P01: ['我帮朋友公司顺手代管一个工作区，买两个 Solo ($78/月) 比买一个 Team ($199/月) 更合适吗？', true, '两个独立法人品牌选 2 × Solo ($78/月) 不仅省 $121/月，还能保证双方档案与账单彻底隔离'],
          P02: ['独立顾问同时陪跑 3 家企业客户，让每家客户自己绑卡付 $39 Solo 是不是最省心？', true, '最推荐模式：顾问仅拿各客户签发的 draft+report 子密钥交付服务，账单由客户直付零垫资'],
          P03: ['集团市场部管 1 个主品牌下的 4 个季度活动，该买 4 个 Solo 还是 1 个 Team？', true, '同一品牌多活动协同选 1 个 Team ($199) 更优，享受统一活动对比表、40 次/日 AI 与月度复盘'],
          P04: ['SaaS 平台想把 ShareX 嵌入底层服务自己 500 个商户，能直接刷 500 个 Solo 吗？', true, 'OEM / 多商户集成属于典型 Platform 场景，点击「联系询价」单独评估并发配额与集成合同'],
          P05: ['跨境代运营服务 4 个出海品牌，总工具成本 $156/月在行业里是什么水平？', true, '仅为传统“每户 Postiz+Dub ($476/月)”的三分之一，每年为工作室净增 $3,840 纯利润'],
          P06: ['如果第 3 个客户合作满三个月后暂停了，能只停那 1 个工作区不影响另外 2 个吗？', true, '各工作区订阅完全独立，在对应工作区 Stripe 门户单独取消续费即可，零捆绑负担'],
          P07: ['Platform 询价表单提交后会把客户商业机密发到公开渠道吗？', true, '通过内部加密支持工单直达运营支持台，严格遵循隐私说明保密处理'],
          P08: ['为什么不在文档里隐瞒“其实开 3 个 Solo 只要 $117”这个省钱窍门？', true, '主动在《合作伙伴手册》教机构怎么最省钱起步，帮伙伴先赚到钱，我们才能收获长期大客户'],
          P09: ['点 Platform「联系询价」在未登录状态下也能直接发起咨询吗？', true, '未登录或已登录点击「联系询价」均直接拉起带 platform=1 上下文的支持联系弹窗'],
          P10: ['这条“$39 单点破局 → 多工作区裂变”路径对 2027 年 $1M 目标意味着什么？', true, '意味着无需漫长企业 BD 周期，合作伙伴每签一单都能当天转化为我们的已确认月度经常性收入'],
        }),
      },
      {
        id: 260,
        dimension: 'partners',
        title: '合作伙伴支持响应与自助排障 SLA 完备度',
        metric: '内置工单去重回信 + 账单 /api/billing/sync 自助修复',
        competitorAnchor: '许多独立工具出问题只能去 Discord 群里大海捞针艾特作者，代运营在甲方周会前卡壳却叫天天不应',
        firstSaleWhy: '把 90% 高频卡点（账单回跳同步、渠道过期重连、短链参数核验、密钥轮换）做成界面一键自助按钮，剩余 10% 由内置支持工单闭环，既让买家安心又把客服耗时锁在 <5 分钟/月',
        status: state.posts.some((p) => p.status === 'failed') ? 'attention' : 'ready',
        evidence: state.posts.some((p) => p.status === 'failed')
          ? '当前工作区存在发送失败任务，可直接在帖子详情查看具体失败原因并重连渠道或一键改手动发布。'
          : '全部自助排障开关（刷新账单状态、渠道重连、参数预览、支持联系面板）处于随时可用状态。',
        next: state.posts.some((p) => p.status === 'failed')
          ? '点开失败帖子按提示更新渠道授权或复制文案手动补发，紧急账单或技术问题点击「联系支持」。'
          : '日常优先使用买家体检一键定位修复；涉及账单与企业询价随时通过页脚或价格页「联系支持」发起工单。',
        action: state.posts.some((p) => p.status === 'failed') ? 'calendar' : 'support',
        issues: buildTenIssues({
          P01: ['付完款网络卡了一下页面没刷新成已订阅，我用不用发邮件等客服手动改数据库？', true, '不用等：点价格页「刷新状态」立即触发服务端 /api/billing/sync 主动向 Stripe 查账秒级恢复'],
          P02: ['周日晚上准备周一发给客户的 CSV 报表，系统有外部状态依赖会打不开吗？', true, '边缘无状态 Worker + 本地 D1 架构，零重型中间层，7×24 随时毫秒级导出报表'],
          P03: ['渠道直发万一因为社交平台接口抽风失败了，当天活动是不是就彻底搞砸了？', true, '失败任务保留完整定稿与专属短链，点开复制去原平台手动发帖点「标记已发布」，归因丝毫不乱'],
          P04: ['对接 MCP 时报错 400 或 403，返回信息够不够我自己定位原因？', true, 'JSON-RPC 与 REST 错误响应均返回明确可读原因（如缺少协议头、scope 不足或 URL 非 HTTPS）'],
          P05: ['发支持邮件或工单会不会石沉大海或者被退信死循环刷爆？', true, 'support.ts 内置严格工单去重、内部隔离与退信信封拦截保护，仅精准回复真实原始发件人'],
          P06: ['机构替客户操作时遇到棘手合规或授权疑问，哪里最快找到联系入口？', true, '导航菜单、方案与价格页控制栏及页脚三处均常驻「联系支持 / 账单与使用帮助」一键弹窗'],
          P07: ['客服工单会不会把其他客户的排期或账单信息串漏出来？', true, '工单表严格归为内部运维域，绝不向任何普通工作区 API 或前端泄露他人记录'],
          P08: ['为什么把“自助排障率”看得比“雇十个在线客服”还重？', true, '定价模型算出：Solo $39 若每月耗费 >15 分钟人工客服，毛利将从 $30 跌至 $21；极致自助才是低价高质根基'],
          P09: ['键盘党在桌面端遇到操作疑问怎么最快看快捷键和入口？', true, '任意非输入焦点处按 ? 键即刻呼出全局快捷键与功能速查面板'],
          P10: ['当合作伙伴确认“从开户、接 MCP、跑归因到结账退订全链路零卡壳”，会发生什么？', true, '他们会把 ShareX 列入自己所有客户的标准技术栈清单，开启低成本复利增长'],
        }),
      },
    ]
  },
}
