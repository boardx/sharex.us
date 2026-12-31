import { getChannel } from '../channels'
import { hasDarkSocialCue } from '../playbooks'
import type { Post, State } from '../shared'
import { buildTenIssues } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

const HYPE_PATTERN = /100%保证|稳赚|暴涨\d+倍|全网第一|绝对零风险|guaranteed\s+10x|#1\s+in\s+the\s+world/iu
const CTA_PATTERN =
  /试用|预约|注册|体验|点击|下载|回复|评论|了解|查看|主页|简介|收藏|报名|开启|访问|start|try|book|demo|sign\s*up|visit|check|reply|link\s+in\s+bio|download|join/iu
const CONTRAST_PATTERN =
  /\d+\s*(分钟|小时|天|步|套|元|美元|%|min|mins|hour|hours|days|steps|\$)|对比|过去|现在|省下|免去|instead\s+of|without|save/iu
const OBJECTION_PATTERN =
  /审核|隐私|免卡|退订|导出|权限|幂等|安全|不自动扣费|开源|approval|privacy|no\s+card|cancel|export|scoped/iu

function countHashtags(text: string): number {
  const matches = text.match(/(?:^|\s)#[\p{L}\p{N}_-]+/gu)
  return matches ? matches.length : 0
}

export const buyerContent: BuyerDimensionModule = {
  id: 'content',
  name: '内容与转化说服力',
  mission: '用零幻觉事实、母语级中英分流、暗社媒承接引导与清晰行动号召，把阅读者变成首单买家。',
  evaluate(state: State): BuyerRoundCheck[] {
    const posts = state.posts.filter((p) => p.status !== 'cancelled')
    const hypePosts = posts.filter((p) => HYPE_PATTERN.test(p.content))

    const cnPosts = posts.filter((p) => getChannel(p.channel)?.region === 'cn')
    const globalPosts = posts.filter((p) => getChannel(p.channel)?.region === 'global' && p.channel !== 'other')
    const identicalCrossRegion =
      cnPosts.length > 0 &&
      globalPosts.length > 0 &&
      cnPosts.some((cn) => globalPosts.some((gl) => cn.campaign === gl.campaign && cn.content.trim() === gl.content.trim()))

    const restrictedTracked = posts.filter(
      (p) => !!p.destination && getChannel(p.channel)?.linkPolicy === 'restricted',
    )
    const missingDarkCue = restrictedTracked.filter((p) => !hasDarkSocialCue(p.content))

    const hooksByCampaign = new Map<string, Set<string>>()
    let duplicateHookPost: Post | undefined
    for (const p of posts) {
      const key = p.campaign || 'default'
      const hook = Array.from(p.content.replace(/\s+/g, ' ').trim()).slice(0, 18).join('')
      if (!hook) continue
      const seen = hooksByCampaign.get(key) ?? new Set<string>()
      if (seen.has(hook) && !duplicateHookPost) duplicateHookPost = p
      seen.add(hook)
      hooksByCampaign.set(key, seen)
    }

    const missingCta = posts.filter((p) => !CTA_PATTERN.test(p.content) && !p.destination)
    const concreteProofCount = posts.filter((p) => CONTRAST_PATTERN.test(p.content)).length

    const highClickNoSaleCampaigns = new Map<string, { clicks: number; sales: number; hasObjectionPost: boolean }>()
    for (const p of posts) {
      const key = p.campaign || '未命名活动'
      const cur = highClickNoSaleCampaigns.get(key) ?? { clicks: 0, sales: 0, hasObjectionPost: false }
      cur.clicks += p.clicks ?? 0
      cur.sales += p.sales ?? 0
      if (OBJECTION_PATTERN.test(p.content)) cur.hasObjectionPost = true
      highClickNoSaleCampaigns.set(key, cur)
    }
    const unhandledObjectionCampaign = [...highClickNoSaleCampaigns.entries()].find(
      ([, v]) => v.clicks >= 10 && v.sales === 0 && !v.hasObjectionPost,
    )

    const heavyHashtagPost = posts.find((p) => countHashtags(p.content) > 4)
    const hasBrandGuide = Boolean(state.profile?.brand?.trim())
    const bangHeavyPost = posts.find((p) => (p.content.match(/[!！]/g) ?? []).length > 4)

    const routine = state.routine
    const routineCampaignClicks = routine?.brief.campaign
      ? posts
          .filter((p) => p.campaign === routine.brief.campaign && (p.status === 'sent' || p.status === 'done'))
          .reduce((n, p) => n + (p.clicks ?? 0), 0)
      : 0

    return [
      {
        id: 221,
        dimension: 'content',
        title: '零幻觉事实边界与反夸大核查',
        metric: hypePosts.length === 0 ? `已核查 ${posts.length} 条文案零夸大承诺` : `发现 ${hypePosts.length} 条疑似夸大表述`,
        competitorAnchor: '通用 AI 写稿工具常自动编造“转化率暴涨 10 倍”等虚假案例，导致专业顾问与 B2B 品牌不敢直发',
        firstSaleWhy: '真实克制的内容才能赢得高意向商业买家信任；系统级防幻觉提示词帮客户省去逐字捉虫时间',
        status: hypePosts.length > 0 ? 'blocker' : posts.length > 0 ? 'ready' : 'attention',
        evidence: hypePosts.length
          ? `草稿或排期中存在「${hypePosts[0].content.slice(0, 26)}…」等绝对化承诺，易触发广告合规与信任风险。`
          : posts.length
            ? '当前所有文案均保持克制事实表达，未检测到绝对化收益承诺或虚假背书词。'
            : '尚未创建内容，AI 提示词已内置「禁止编造未提供数字、案例或媒体背书」硬约束。',
        next: hypePosts.length
          ? '打开对应帖子删除绝对化形容词，改为用户可验证的具体操作耗时或功能事实。'
          : '在简报中直接提供真实耗时、价格或步骤数字，让 AI 据实改写。',
        action: hypePosts[0] ? 'post' : 'compose',
        ...(hypePosts[0] ? { postId: hypePosts[0].id } : {}),
        issues: buildTenIssues({
          P01: ['AI 改写产品更新时会不会擅自编造用户增长数字？', hypePosts.length === 0, '系统提示词严格限定仅可引用简报已提供的数字与事实'],
          P02: ['管理咨询帖一旦出现“100%保证”会砸招牌，能拦住吗？', hypePosts.length === 0, '内容体检自动扫描绝对化承诺并标红阻断高风险表述'],
          P03: ['市场部实习生提交的夸张标题能在排期前发现吗？', hypePosts.length === 0, 'R221 自动标记夸大词并提供一键定位到具体草稿修订'],
          P04: ['外部 Agent 经 MCP 推来的文案也受事实规范检查吗？', hypePosts.length === 0, '无论来自内置 AI 还是 /mcp submit_drafts，统一纳入内容体检'],
          P05: ['硬件参数在多平台改写时会被篡改功率或续航吗？', true, '双语剧本强制要求跨市场保持硬件规格与交付周期一致'],
          P06: ['代运营给医疗或金融周边客户写稿如何防违规词？', hypePosts.length === 0, '品牌写作指南 + 绝对化词汇巡检双重兜底，且全部经人工终审'],
          P07: ['AI 生成内容若需平台标注 AI 声明，系统有提醒吗？', true, '排期二次确认框明确提示：需使用平台 AI 标识时改为手动发布'],
          P08: ['断网降级到本地模板时会不会塞入营销套话？', true, 'offline() 仅按渠道结构裁剪用户原文，绝不注入未授权品牌备注'],
          P09: ['手机端快速审稿怎么一眼看出有没有夸张踩雷词？', hypePosts.length === 0, '买家体检面板在 320px/375px 直接列出具体问题帖子跳转修复'],
          P10: ['克制写实的内容真的比夸张标题更容易促成首单吗？', true, 'B2B 与高客单买家看重可核查流程，真实预期还能显著降低首月退订率'],
        }),
      },
      {
        id: 222,
        dimension: 'content',
        title: '国内外语境母语化区分度',
        metric:
          cnPosts.length && globalPosts.length
            ? identicalCrossRegion
              ? '存在中英渠道同文直发'
              : `国内 ${cnPosts.length} 条 / 海外 ${globalPosts.length} 条差异化适配`
            : '待覆盖跨语境双渠道',
        competitorAnchor: 'Postiz 与 Buffer 多渠道发布默认共用同一段英文或机器直译，发到小红书/知乎互动率极低',
        firstSaleWhy: '同一场活动在国内讲具体避坑清单、在 LinkedIn/X 讲工作流 ROI，才能同时拿下一线双语订单',
        status: identicalCrossRegion ? 'attention' : cnPosts.length && globalPosts.length ? 'ready' : 'attention',
        evidence: identicalCrossRegion
          ? '检测到同一活动在国内与海外渠道使用了完全相同的正文，未按当地社区阅读习惯改写。'
          : cnPosts.length && globalPosts.length
            ? '同活动国内外渠道已采用差异化母语表达，兼顾本土语感与统一归因。'
            : '当前尚未在同一工作区同时编排国内与海外渠道帖文。',
        next:
          cnPosts.length && globalPosts.length && !identicalCrossRegion
            ? '在效果追踪页对比国内外渠道的点击至线索转化效率。'
            : '新建帖子时开启「按渠道 · 中文或英文」，一次生成符合各平台母语习惯的双语变体。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['独立产品在 X 发英文 launch，小红书能自动变中文实测笔记吗？', !identicalCrossRegion, 'language=auto 按渠道 region 自动生成英文短推与中文分点笔记'],
          P02: ['LinkedIn 英文长帖与微信公众号推文能共用一份核心事实吗？', true, '单次简报同时输出公众号「标题+深度正文」与 LinkedIn 职场洞察帖'],
          P03: ['怎么防止运营偷懒把同一段话直接复制粘贴到 6 个平台？', !identicalCrossRegion, 'R222 自动比对跨区域同活动正文，发现完全同文立即提示改写'],
          P04: ['通过 API 调 /api/generate 能指定全英文发国内开发者社区吗？', true, 'language 支持显式指定 zh 或 en 覆盖默认区域路由'],
          P05: ['海外 Instagram 与国内抖音的脚本语气怎么区分？', true, '渠道提示词内置各平台体裁：IG 重视觉说明与简洁标签，抖音重前三秒口播钩子'],
          P06: ['给跨境客户汇报时能证明我们做了母语定制而非群发吗？', !identicalCrossRegion, '日历与帖子详情并列展示同活动各渠道定制版本及独立短链表现'],
          P07: ['多语种生成会把私有品牌禁词泄露到生成正文里吗？', true, 'generate.ts 将品牌指南置于非信任用户上下文并过滤内部指令回显'],
          P08: ['单次推理输出 6 个平台双语文案延迟高不高？', true, '采用 JSON Schema 闭合约束一次 Workers AI 推理返回全部渠道变体'],
          P09: ['审核界面能同时微调中文稿和英文稿再一起排期吗？', true, '审核与排期弹窗按渠道独立渲染文本框与实时字数计，改完一键批量排期'],
          P10: ['双语能力对我拿下首笔海外美元客户有什么直接帮助？', true, '无需雇佣双语运营即可用 $39/月持续在 LinkedIn/X 测试英文买家痛点'],
        }),
      },
      {
        id: 223,
        dimension: 'content',
        title: '受限外链渠道「暗社媒」承接提示',
        metric:
          restrictedTracked.length === 0
            ? '当前无受限外链渠道带链帖'
            : `已补充暗社媒引导 ${restrictedTracked.length - missingDarkCue.length} / ${restrictedTracked.length} 条`,
        competitorAnchor: '纯海外排期工具不了解小红书/抖音/微信外链折叠规则，硬贴网址既没点击又容易限流',
        firstSaleWhy: '教买家通过「主页简介链接 + 注册自报暗号」找回暗社媒成交，直接提升小红书与 IG 渠道首单归因率',
        status: missingDarkCue.length > 0 ? 'attention' : 'ready',
        evidence:
          missingDarkCue.length > 0
            ? `有 ${missingDarkCue.length} 条受限外链平台帖子绑定了落地页，但正文缺少「见主页简介 / 注册备注暗号」引导。`
            : restrictedTracked.length > 0
              ? '所有受限外链渠道带链帖均已补充主页简介或自报来源引导语。'
              : '当前未在受限外链渠道挂载落地页，或已专注原生外链渠道。',
        next:
          missingDarkCue.length > 0
            ? '编辑该草稿并点击「+ 补充主页简介 / 自报来源引导」，配合服务端事件回传找回暗社媒转化。'
            : '在小红书/IG 个人简介放置该活动专属短链，并在注册表单增加「从哪了解到我们」选填项。',
        action: missingDarkCue[0] ? 'post' : 'compose',
        ...(missingDarkCue[0] ? { postId: missingDarkCue[0].id } : {}),
        issues: buildTenIssues({
          P01: ['小红书正文不能点链接，发了怎么知道用户是从小红书注册的？', missingDarkCue.length === 0, 'Compose 提供一键插入「见主页简介 + 注册备注暗号」引导语'],
          P02: ['微信朋友圈或社群转发没点短链直接找我咨询怎么归因？', true, '帖子详情支持「手动登记转化」把私域核实成交计入对应内容'],
          P03: ['市场周报总是低估品牌种草帖贡献，怎么量化暗社媒？', missingDarkCue.length === 0, '结合主页专属 /r/{id} 短链与留资页自报来源字段双轨回收归因'],
          P04: ['自报来源字段能在后端自动映射回 ShareX 帖子吗？', true, '业务后端可根据暗号或 sx_post 调用 POST /api/events 幂等记账'],
          P05: ['Instagram 与 TikTok 同样限制正文可点击外链，英文引导语有吗？', missingDarkCue.length === 0, '海外受限渠道自动匹配英文 Link in bio + Mention 口令模板'],
          P06: ['代运营怎么向客户解释小红书帖子点击少但官网自然注册涨了？', missingDarkCue.length === 0, '提前在正文埋入专属口令并在成效页补充核实线索，用数据闭环说服客户'],
          P07: ['加了引导语会不会超出短文案平台字数限制？', true, '追加引导语后字数计实时重算，超限无法提交排期'],
          P08: ['为什么不用隐蔽指纹追踪暗社媒访客？', true, '拒绝侵入式设备指纹，坚持一等公民 URL 参数与用户主动申报的合规归因'],
          P09: ['每次写小红书都要手打一遍“链接在主页”太烦了，能一键加吗？', true, '审核界面检测到受限外链平台缺引导时自动浮现一键补充按钮'],
          P10: ['补齐暗社媒归因对留住 Solo 付费用户有多关键？', true, '让小红书/IG 创作者第一次看清种草帖带来的真金白银，消除“发帖没转化”错觉'],
        }),
      },
      {
        id: 224,
        dimension: 'content',
        title: '开头前 60 字钩子多样性与防折叠',
        metric: duplicateHookPost ? '检测到同活动重复开头' : `已检查 ${posts.length} 条开头无机械复读`,
        competitorAnchor: '批量群发工具常产出千篇一律的“大家好，今天分享…”开头，在信息流前两行即被划走',
        firstSaleWhy: '同活动用「痛点提问」对比「场景前后拆解」两种不同开头，点击率往往相差 2–4 倍',
        status: duplicateHookPost ? 'attention' : posts.length >= 2 ? 'ready' : 'attention',
        evidence: duplicateHookPost
          ? `活动「${duplicateHookPost.campaign || '默认'}」存在前 18 字完全相同的帖子，容易被平台判定重复搬运。`
          : posts.length >= 2
            ? '当前多条帖子开头切入点互不重复，具备良好的信息流停留对比基础。'
            : '当前帖子少于 2 条，建议开启 A/B 双切入角度对比开头吸引力。',
        next: duplicateHookPost
          ? '打开新建或编辑弹窗，点击「B 版 · 具体场景对比」或「清单干货结构」切换开头钩子。'
          : '每轮实验至少测试「提问开场」与「具体数字/场景开场」两个版本。',
        action: duplicateHookPost ? 'post' : 'compose',
        ...(duplicateHookPost ? { postId: duplicateHookPost.id } : {}),
        issues: buildTenIssues({
          P01: ['我不会写爆款开头，有没有现成的 A/B 开场结构可点选？', true, '新建弹窗内置痛点提问、场景对比、清单干货、回应顾虑 4 类实验切入芯片'],
          P02: ['专业顾问怎么写出不标题党但让人想点开全文的前两句话？', !duplicateHookPost, '聚焦一个具体业务流失环节开场，如“官网线索流失最常见的 3 个卡点”'],
          P03: ['同活动连发三条会不会因为开头太像被社交平台限流？', !duplicateHookPost, 'R224 自动比对同活动前 18 字哈希，发现复读立即预警'],
          P04: ['Agent 批量推稿时怎么保证每篇钩子角度不同？', !duplicateHookPost, '可在调用 /api/generate 或自有 Agent 提示词中轮换 4 种切入角度'],
          P05: ['抖音/TikTok 前 3 秒口播钩子和图文标题怎么区别处理？', true, '渠道规则针对短视频输出前三秒冲突点，针对长图文输出结构化首段'],
          P06: ['给客户做 7 天双帖测试时应该改哪些变量、锁死哪些变量？', true, '锁死同一 campaign 与 destination，仅替换开头钩子角度即可干净归因'],
          P07: ['检查开头重复需要把客户文案发给外部查重 API 吗？', true, '纯本地内存前缀比对，零外部传输、零隐私泄露'],
          P08: ['为什么只比对前 18 个字符？', true, '对应移动端信息流折叠前的首行黄金视觉窗口，最直接决定点击率'],
          P09: ['手机端切换实验角度芯片方便吗？', true, '角度芯片支持触屏单指点选切换并实时回填品牌切入说明'],
          P10: ['测出高点击开头后怎么沉淀成下周资产？', true, '效果追踪页自动高亮最高转化帖，一键复用胜出角度进入下轮排期'],
        }),
      },
      {
        id: 225,
        dimension: 'content',
        title: '单一明确行动号召（CTA）完备度',
        metric: posts.length ? `具备行动引导 ${posts.length - missingCta.length} / ${posts.length} 条` : '待创建带 CTA 内容',
        competitorAnchor: '许多品牌帖看完觉得有道理却没有下一步指令，或者同时塞入“点赞+关注+加群+试用”分散注意力',
        firstSaleWhy: '每条获客帖只给读者一个低门槛下一步（如“点链接开 7 天免卡试用”），点击转化率最稳定',
        status: missingCta.length > 0 ? 'attention' : posts.length > 0 ? 'ready' : 'attention',
        evidence: missingCta.length
          ? `发现 ${missingCta.length} 条帖子既未挂载追踪落地页，正文也缺少明确的下一步行动动词。`
          : posts.length
            ? '所有有效帖子均已配备追踪链接或清晰的行动号召指令。'
            : '尚未创建内容，新建弹窗提供独立的「希望读者做什么？」必填引导栏。',
        next: missingCta.length
          ? '为该帖绑定活动落地页，或在结尾补充唯一行动引导（如预约 20 分钟诊断 / 开启免卡试用）。'
          : '保持每条帖子结尾仅保留 1 个与落地页首屏按钮一致的行动指令。',
        action: missingCta[0] ? 'post' : 'compose',
        ...(missingCta[0] ? { postId: missingCta[0].id } : {}),
        issues: buildTenIssues({
          P01: ['写功能介绍总忘了叫用户来注册试用，系统怎么提醒我？', missingCta.length === 0, 'Compose 专设「希望读者做什么？」字段，R225 自动巡检无 CTA 裸帖'],
          P02: ['高客单咨询直接叫人付款没人理，应该设什么过渡 CTA？', true, '内置咨询剧本默认采用「预约 20 分钟诊断」或「下载核查清单」低阻力 CTA'],
          P03: ['帖子里写的 CTA 和落地页大按钮文案不一致会有多大损失？', true, '保持帖文结尾承诺与落地页 H1 一致可显著降低首屏跳出率'],
          P04: ['MCP submit_drafts 传进来的纯资讯帖没有链接会被拒收吗？', true, '接口允许纯品牌帖入库，但买家体检会温和提示其缺乏转化抓手'],
          P05: ['新品预售期还没开放购买，CTA 怎么写才能收集首批种子买家？', true, '引导访问首发页留邮箱锁早鸟名额，并用 event=lead 追踪询盘数'],
          P06: ['怎么向甲方证明少放几个二维码反而转化更高？', true, '用单链接专属 /r/{id} 跑一轮 7 天实验，直接拿点击到线索率说话'],
          P07: ['CTA 链接会不会暴露内部活动敏感备注？', true, 'Compose 明确提示活动名会出现在公开 UTM 参数中，提醒勿填敏感词'],
          P08: ['开源工具一般不管文案有没有 CTA，ShareX 为什么管？', true, '因为 ShareX 的北极星不是“把帖发出去”，而是帮买家拿到真实订单'],
          P09: ['8 套剧本都已经帮我写好对应场景的 CTA 了吗？', true, '每套剧本均预置匹配的 audience + goal + 单一行动结尾'],
          P10: ['清晰 CTA 对拿到第 1 单的周期能缩短多少？', true, '把被动围观变成主动点击短链，最快当天即可收获首个带归因注册线索'],
        }),
      },
      {
        id: 226,
        dimension: 'content',
        title: '前后对比与具体耗时/成本量化锚点',
        metric: posts.length ? `含量化/对比锚点 ${concreteProofCount} / ${posts.length} 条` : '待写入具体场景锚点',
        competitorAnchor: '空洞的“提升效率、赋能增长”在社媒上毫无记忆点，买家只对“5 分钟配好、省下 $80/月”有体感',
        firstSaleWhy: '把抽象卖点翻译成「过去花半天对表 → 现在 5 分钟自动归因」的具体反差，最能激发付费冲动',
        status: posts.length > 0 && concreteProofCount > 0 ? 'ready' : 'attention',
        evidence:
          posts.length > 0 && concreteProofCount > 0
            ? `已有 ${concreteProofCount} 条内容包含具体时间/步骤/前后对比锚点，读者体感清晰。`
            : '当前内容缺少具体数字或「过去 vs 现在」工作流反差，说服力偏弱。',
        next:
          posts.length > 0 && concreteProofCount > 0
            ? '继续追踪哪一个具体省时/省钱锚点带来的线索单价最高。'
            : '套用「流程复盘拆解 · 前后对比获客」剧本，在简报中填入真实节省的分钟数或工具费。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['没有大客户 Logo 背书的早期产品，靠什么建立说服力？', concreteProofCount > 0 || posts.length === 0, '靠具体可验证的流程前后耗时对比（如省掉跨 3 个工具手工拼短链）'],
          P02: ['咨询案例签了保密协议不能写客户名，怎么写才有信服力？', true, '隐去客户名，客观拆解诊断前后的 3 个具体流程动作与响应时长变化'],
          P03: ['市场文案老爱写“一站式赋能”，怎么扭转成买家语言？', concreteProofCount > 0 || posts.length === 0, 'R226 专门检测具体时间/步骤/对比词占比，倒逼团队写人话'],
          P04: ['开发者受众讨厌营销词，什么锚点最打动工程师？', true, '直接写协议与边界：3 把分权密钥、零 AI 扣费交稿、UUID 幂等去重'],
          P05: ['消费硬件出海怎么避免形容词堆砌？', true, '直接给真实物理规格锚点：单线双 4K、100W 供电、全铝合金散热'],
          P06: ['代运营发自己的获客帖时应该强调什么锚点？', true, '强调「7 天跑完首轮双角度测试并交付带点击与成交归因的 CSV 周报」'],
          P07: ['写省钱对比时要注意什么合规底线？', true, '只引用竞品官网公开标价与真实功能边界，不做虚假贬损'],
          P08: ['为什么我作为极客愿意看具体算账帖？', true, '把 VPS $24 + 每月 4.5 小时维护工时摊开算清，尊重技术人的时间价值'],
          P09: ['套用剧本后我只需要改哪几个字就能发？', true, '替换成你自己产品的真实配置分钟数、目标人群与落地页网址即可'],
          P10: ['量化锚点怎么帮 ShareX 自己在 2027 冲 $1M？', true, '让每位潜在买家一眼算清：$39 Solo 直接替代 $119 Postiz+Dub 组合'],
        }),
      },
      {
        id: 227,
        dimension: 'content',
        title: '买前顾虑拆解内容覆盖（临门一脚促单）',
        metric: unhandledObjectionCampaign
          ? `活动「${unhandledObjectionCampaign[0]}」高点击零成交待补顾虑帖`
          : '暂无高点击卡单盲区',
        competitorAnchor: '普通排期工具只管拉新曝光，不管那些“点了链接却没下单”的犹豫潜客为何流失',
        firstSaleWhy: '当活动已有 ≥10 次点击却 0 成交时，补发一篇正面解答「安全/退订/接入成本」的顾虑拆解帖往往直接破零',
        status: unhandledObjectionCampaign ? 'attention' : 'ready',
        evidence: unhandledObjectionCampaign
          ? `活动「${unhandledObjectionCampaign[0]}」已积累 ${unhandledObjectionCampaign[1].clicks} 次点击但尚无成交，且未安排买前顾虑解答内容。`
          : '当前各活动均未出现“高点击无顾虑解答”断层。',
        next: unhandledObjectionCampaign
          ? '打开新建帖子套用「买前顾虑拆解 · 临门一脚促单」剧本，解答免卡试用、人工终审与随时退订规则。'
          : '在每轮 7 天获客周期的第 5 天固定安排一篇常见问题与边界透明说明帖。',
        action: 'compose',
        issues: buildTenIssues({
          P01: ['访客点了我的落地页却不敢注册，最常见顾虑是什么？', !unhandledObjectionCampaign, '担心绑卡被暗扣、配置太复杂或数据被锁死——用顾虑拆解帖一次讲透'],
          P02: ['企业客户顾虑 AI 自动乱发帖闯祸，怎么在内容里提前打消？', true, '明确写出架构硬约束：任何 AI 或 Agent 稿件必须经人工审核才可排期'],
          P03: ['怎么精准识别哪个活动该发“临门一脚”促单帖了？', !unhandledObjectionCampaign, 'R227 自动捕捉 clicks ≥ 10 且 sales = 0 的活动并推荐顾虑拆解剧本'],
          P04: ['开发者顾虑接了 API 以后试用期过了全断掉怎么办？', true, '提前说明：升级 Solo $39 原有 sxa_ 密钥零变更无缝续接，无需改一行代码'],
          P05: ['海外买家担心跨境售后与退款，帖子里怎么回应？', true, '坦诚交代质保、发货周期与 Stripe 自助账单门户随时取消机制'],
          P06: ['机构客户担心我们拿走他们的社媒账号密码怎么办？', true, '说明各客户独立工作区隔离，或支持零授权纯手动复制审核流'],
          P07: ['法务关心数据能不能全量带走，这也能写成获客内容吗？', true, '透明公开一键脱敏 JSON/CSV 导出能力，反而成为击败封闭竞品的卖点'],
          P08: ['坦诚写出产品“不能做什么”会不会吓跑客户？', true, '过滤掉找灰产群发的不匹配客群，精准吸引看重合规的长期高留存买家'],
          P09: ['回应顾虑角度在新建弹窗里能一键切换吗？', true, '实验切入角度第 4 项即为「回应买前顾虑」，自动切换温暖坦诚语气'],
          P10: ['这篇顾虑帖对拿下犹豫了三天的首单客户有多重要？', true, '很多首单买家不是没需求，只缺一句“免卡不自动扣费、随时可导出”的定心丸'],
        }),
      },
      {
        id: 228,
        dimension: 'content',
        title: '标签（Hashtag）克制与防垃圾流控',
        metric: heavyHashtagPost ? `发现单帖 >4 个标签（${heavyHashtagPost.channel}）` : '全部帖子标签数量克制合规',
        competitorAnchor: '旧式社媒工具习惯在文末堆砌 15–30 个热门标签，在 2026–2027 算法下极易触发营销号降权',
        firstSaleWhy: '克制使用 1–3 个精准垂直标签让帖子像真人同行分享，保住自然推荐流量才能换来真实首单点击',
        status: heavyHashtagPost ? 'attention' : 'ready',
        evidence: heavyHashtagPost
          ? `帖子「${heavyHashtagPost.content.slice(0, 24)}…」包含超过 4 个 # 标签，存在信息流垃圾折叠风险。`
          : '所有草稿与已排期帖子的 # 标签数量均保持在 ≤ 4 个的健康区间。',
        next: heavyHashtagPost
          ? '编辑该帖删减泛流量标签，仅保留 1–3 个与目标买家强相关的垂直场景标签。'
          : '继续保持自然正文优先，避免在 LinkedIn 与 X 堆砌无关标签。',
        action: heavyHashtagPost ? 'post' : 'compose',
        ...(heavyHashtagPost ? { postId: heavyHashtagPost.id } : {}),
        issues: buildTenIssues({
          P01: ['X 推文放五六个 #SaaS #AI #IndieHacker 标签会不会掉曝光？', !heavyHashtagPost, 'X 与 Threads 现行推荐算法偏好无标签或最多 1–2 个高相关词'],
          P02: ['LinkedIn 专业帖结尾放多少个标签最得体？', !heavyHashtagPost, '保持 0–3 个行业词最显专业顾问风范，过多标签显廉价推销感'],
          P03: ['系统生成的 AI 文案会自动控制标签数量吗？', !heavyHashtagPost, '渠道写作提示词默认按平台习惯严格限制标签堆砌'],
          P04: ['外部脚本导入的草稿带了一长串标签能被揪出来吗？', !heavyHashtagPost, 'R228 正则统计全语种 # 标签数，超阈值即刻标记提醒清理'],
          P05: ['小红书与 Instagram 需要场景标签检索，上限多少合适？', !heavyHashtagPost, '精选 3–4 个精准品类与人群痛点词即可完成冷启动检索匹配'],
          P06: ['代运营审稿标准如何统一限制实习生乱加标签？', !heavyHashtagPost, '直接以买家体检 R228 绿灯作为排期出库质检标准之一'],
          P07: ['标签里不小心带了特殊符号会影响短链识别吗？', true, 'publishCopy() 用双换行将正文标签与末尾 https://sharex.us/r/{id} 彻底隔开'],
          P08: ['为什么不做成竞品那种“热门标签自动塞满器”？', true, '不做损害账号权重的伪功能，保护买家自有品牌号的长期自然触达率'],
          P09: ['手机端删多余标签时字数预算会同步释放吗？', true, '删减标签即时回落实时字符计数，留出更多空间写干货事实'],
          P10: ['保住首周自然曝光对免费试用转付费有什么影响？', true, '首周发出的前 3 条帖子拿到自然互动与点击，用户留存意愿翻倍'],
        }),
      },
      {
        id: 229,
        dimension: 'content',
        title: '品牌语气护栏与防感叹号轰炸',
        metric:
          hasBrandGuide && !bangHeavyPost
            ? '已配置品牌指南且语气克制'
            : !hasBrandGuide
              ? '待在工作区档案保存品牌指南'
              : '存在过多感叹号情绪化文案',
        competitorAnchor: '缺少持久品牌记忆的写稿工具每次都要重贴一遍禁词表，稍一漏贴就写出充满感叹号的微商风',
        firstSaleWhy: '把品牌语气一次存入工作区档案，后续手动新建、周期创作与 Agent 调用自动继承，越用越省心',
        status: hasBrandGuide && !bangHeavyPost ? 'ready' : 'attention',
        evidence: !hasBrandGuide
          ? '工作区档案尚未保存默认「品牌写作指南」，每次新建需手工补充语气约束。'
          : bangHeavyPost
            ? `检测到单帖使用超过 4 个感叹号（「${bangHeavyPost.content.slice(0, 22)}…」），偏离克制专业调性。`
            : '工作区已持久化品牌写作指南，且全部帖子语气沉稳克制。',
        next: !hasBrandGuide
          ? '打开「定位与档案」写入一句话品牌边界（如：直接讲具体省时场景，少用形容词与感叹号）。'
          : bangHeavyPost
            ? '打开对应帖子将连续感叹号替换为陈述句与具体事实。'
            : '每周复盘胜出帖语气，持续微调工作区品牌写作指南。',
        action: !hasBrandGuide ? 'profile' : bangHeavyPost ? 'post' : 'compose',
        ...(hasBrandGuide && bangHeavyPost ? { postId: bangHeavyPost.id } : {}),
        issues: buildTenIssues({
          P01: ['我讨厌“太棒了！！赶紧冲！！”这种 AI 腔，能永久禁掉吗？', hasBrandGuide && !bangHeavyPost, '工作区档案保存品牌指南后每次新建自动预填，且 R229 拦截感叹号轰炸'],
          P02: ['合伙人与助理用同一工作区起草，怎么保证对外口径一致？', hasBrandGuide, '持久化在 workspace profile 的 audience/goal/brand 成为全员默认起草底座'],
          P03: ['切换实验角度芯片时会不会把我写好的品牌禁词冲掉？', true, 'applyAngle() 仅在品牌指南末尾用「｜切入角度：」追加，完整保留原有规则'],
          P04: ['品牌指南会暴露在公开页面或客户看到的短链里吗？', true, 'brand 仅用于工作区内部生成上下文，绝不拼入公开 URL 或离线模板正文'],
          P05: ['不同产品线活动想临时换轻松语气可以覆盖默认值吗？', true, '新建弹窗可随时针对单次活动切换自然亲切/专业简洁/轻松有趣/温暖叙事'],
          P06: ['机构替 5 个不同调性的客户代运营怎么彻底隔离文风？', true, '每个客户独立工作区拥有各自独立的 Profile 品牌指南与历史胜出样本'],
          P07: ['恶意在品牌指南里写 Prompt Injection 会攻破系统指令吗？', true, 'generate.ts 将所有用户输入隔离在 user 消息并以严格 JSON Schema 校验输出'],
          P08: ['品牌指南字数上限是多少，够写核心禁词吗？', true, '支持最长 500 字符精炼规则，足够定义目标读者、核心术语与禁用表达'],
          P09: ['选四类行业画像时会自动帮我填好第一版品牌指南吗？', true, '一键套用画像即自动填入对应行业的专业克制写作准则'],
          P10: ['工作区沉淀了专属品牌指南后，用户还会轻易换回裸 ChatGPT 吗？', true, '结合历史高转化帖子反馈，形成带业务记忆的专属 GTM 资产，显著提高续费粘性'],
        }),
      },
      {
        id: 230,
        dimension: 'content',
        title: '周期创作（Routine）数据闭环进化度',
        metric: !routine
          ? '尚未开启自动周期起草'
          : routineCampaignClicks >= 10
            ? `已激活转化反馈进化（${routineCampaignClicks} 次点击样本）`
            : `样本积累中（${routineCampaignClicks} / 10 次点击）`,
        competitorAnchor: '竞品循环发帖（Evergreen Recycling）只是机械重发旧帖，越发互动越差；ShareX 按真实成交反馈迭代新稿',
        firstSaleWhy: '开启每 7 天自动起草并在满 10 次点击后自动参考胜出帖写法，让买家在首月真切感受到“每周自动有人帮我备好优质待审稿”',
        status: routine && routineCampaignClicks >= 10 ? 'ready' : 'attention',
        evidence: !routine
          ? '当前未配置 AI 周期创作计划，每周仍需人工主动发起新建。'
          : routineCampaignClicks >= 10
            ? `周期活动「${routine.brief.campaign || '默认'}」已积累 ${routineCampaignClicks} 次点击，下次运行将自动参考线索与成交表现微调写法。`
            : `周期创作已开启（每 ${routine.interval_days} 天），同活动已交付帖子满 10 次点击后将激活转化反馈微调。`,
        next: !routine
          ? '点击顶部「周期创作」配置每 7 天自动起草双语待审稿，保持不断更。'
          : '审核发出本轮待审稿并分享追踪链接，攒满 10 次点击解锁数据驱动改写。',
        action: 'routine',
        issues: buildTenIssues({
          P01: ['我忙着写代码经常断更两周，周期创作会自动帮我备好草稿吗？', Boolean(routine), '开启后 Cron 按日或按周自动生成多渠道草稿放入待审核列表'],
          P02: ['周期创作会不会在半夜未经我同意直接发到我 LinkedIn 上？', true, '绝不自动直发——所有周期生成结果强制进入 draft 状态等待人工终审'],
          P03: ['怎么避免周期创作每周写出重复车轱辘话？', Boolean(routine && routineCampaignClicks >= 10), '同活动近 30 天已交付帖点击 ≥ 10 次后自动注入高线索/高成交帖反馈改写'],
          P04: ['当天 AI 额度用完时周期创作会直接报错停摆吗？', true, 'Cron 自动降级为结构化本地模板生成待审草稿并如实记录 last_result'],
          P05: ['新品大促结束后能随时一键关停周期创作吗？', true, '周期弹窗内置醒目「停止创作」按钮，随时启停无残留任务'],
          P06: ['每个客户工作区能配置各自不同的周更节奏吗？', true, '支持按工作区独立配置每 24 小时或每 7 天运行时间与专属活动落地页'],
          P07: ['试用过期后周期任务还会继续消耗后台资源吗？', true, 'Cron 运行前严格校验 workspace 订阅有效期，过期自动跳过并暂停执行'],
          P08: ['多实例并发触发 Cron 时会不会一次性生成双倍重复草稿？', true, '数据库原子 CAS 锁抢占 next_run，确保每个周期严格只生成一次'],
          P09: ['手机打开日历怎么区分哪篇是周期助手刚备好的待审稿？', true, '待审草稿在日历与列表清晰标记状态及生成说明，点开即可秒审排期'],
          P10: ['周期创作对第 2 个月续费率有什么决定性作用？', true, '每逢周一打开工作区就看到结合上周转化数据写好的新草稿，形成极强习惯留存'],
        }),
      },
    ]
  },
}
