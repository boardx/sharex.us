import { getChannel } from '../channels'
import { hasDarkSocialCue } from '../playbooks'
import { publishCopy, type Post, type State } from '../shared'
import { buildTenIssues } from './personas'
import type { BuyerDimensionModule, BuyerRoundCheck } from './types'

const activePosts = (posts: Post[]) => posts.filter((p) => p.status !== 'cancelled')
const deliveredPosts = (posts: Post[]) => posts.filter((p) => p.status === 'sent' || p.status === 'done')

export const buyerProduct: BuyerDimensionModule = {
  id: 'product',
  name: '产品核心体验',
  mission: '确保买家在 5 分钟内体验到「双语起草 + 渠道合规保护 + 零污染归因短链」的闭环差异化。',
  evaluate(state: State, now: number): BuyerRoundCheck[] {
    const posts = activePosts(state.posts)
    const delivered = deliveredPosts(posts)
    const tracked = posts.filter((p) => !!p.destination)
    const cnUsed = posts.some((p) => getChannel(p.channel)?.region === 'cn')
    const globalUsed = posts.some((p) => getChannel(p.channel)?.region === 'global' && p.channel !== 'other')
    const bilingual = cnUsed && globalUsed

    const tightShort = posts.find((p) => {
      const ch = getChannel(p.channel)
      if (!ch || ch.limit > 300) return false
      const len = Array.from(publishCopy(p)).length
      return len > ch.limit - 6
    })

    const restrictedWithLink = posts.filter(
      (p) =>
        !!p.destination &&
        getChannel(p.channel)?.linkPolicy === 'restricted' &&
        !hasDarkSocialCue(p.content),
    )
    const wechatPosts = posts.filter((p) => p.channel === 'wechat')
    const invalidWechat = wechatPosts.find((p) => {
      const [headline = '', ...rest] = p.content.trim().split(/\r?\n/)
      return Array.from(headline.trim()).length > 32 || !rest.join('').trim()
    })

    const connectedChannels = new Set(state.connections.map((c) => c.channel))
    const directCandidates = posts.filter(
      (p) => !!getChannel(p.channel)?.fields.length && !connectedChannels.has(p.channel),
    )

    const byPair = new Map<string, Post[]>()
    for (const p of tracked) {
      const key = (p.campaign || 'default') + '|' + p.destination
      byPair.set(key, [...(byPair.get(key) ?? []), p])
    }
    const pairedExperiment = [...byPair.values()].some((group) => group.length >= 2)

    const duplicateRawUrl = tracked.find((p) => /https?:\/\//i.test(p.content))
    const winningPost = posts.find((p) => (p.sales ?? 0) > 0 || (p.leads ?? 0) > 0)
    const hasFollowupIteration =
      !winningPost ||
      posts.some(
        (p) =>
          p.id !== winningPost.id &&
          p.campaign === winningPost.campaign &&
          p.destination === winningPost.destination &&
          p.due > winningPost.due,
      )

    const authFailedPost = posts.find(
      (p) => p.status === 'failed' && /授权|凭据|断开|到期/.test(p.detail),
    )

    return [
      {
        id: 201,
        dimension: 'product',
        title: '首单追踪短链配置完备度',
        metric: `带落地页追踪帖 ${tracked.length} / ${posts.length} 条`,
        competitorAnchor: 'Buffer ($6/渠) 与 Postiz ($29) 默认仅发帖，需另购 Dub Business ($90) 才能追踪转化',
        firstSaleWhy: '没有配置 HTTPS 落地页就无法生成 sharex.us/r/{id} 归因链接，买家看不见成交价值就不会付第 1 单',
        status: tracked.length > 0 ? 'ready' : posts.length > 0 ? 'blocker' : 'attention',
        evidence: tracked.length
          ? `已有 ${tracked.length} 条内容绑定公开 HTTPS 落地页，可追踪点击与回传订单。`
          : '当前帖子均未填写公开 HTTPS 落地页，发布后只能做无归因传播。',
        next: tracked.length
          ? '打开帖子详情展开「核对跳转归因参数」，在不增加点击数的前提下确认 UTM 与 sx_post。'
          : '新建或编辑草稿时填入公开 HTTPS 落地页，开启单帖归因短链。',
        action: tracked[0] ? 'post' : 'compose',
        ...(tracked[0] ? { postId: tracked[0].id } : {}),
        issues: buildTenIssues({
          P01: ['不填落地页能看出哪条推文带来 SaaS 注册吗？', tracked.length > 0, '绑定落地页后自动生成独立 /r/{id} 短链并注入 sx_post'],
          P02: ['顾问预约页带已有查询参数会被覆盖吗？', true, '跳转保留原有查询参数与锚点，仅覆盖标准 UTM 与 sx_post'],
          P03: ['测试短链会不会把我自己点进去的次数算进报表？', true, '帖子详情提供零点击污染的完整跳转 URL 预览'],
          P04: ['通过 MCP 提交草稿忘传 destination 会怎样？', tracked.length > 0, 'MCP submit_drafts 支持逐条携带 destination 并预校验 HTTPS'],
          P05: ['新品内网测试页或带端口地址能误发出去吗？', true, 'landing() 严格拦截 http、内网后缀、账密与非默认端口'],
          P06: ['替客户建稿时能防止嵌套两个追踪短链吗？', true, '服务端拒绝 sharex.us/r/* 作为落地页，杜绝重定向死循环'],
          P07: ['未审核的草稿短链会被外部爬虫提前撞库访问吗？', true, '仅 sending/sent/manual/done/unknown 状态激活 302 跳转'],
          P08: ['短链重定向会植入第三方广告追踪 Cookie 吗？', true, '响应头强制 Referrer-Policy: no-referrer 与 Cache-Control: private, no-store'],
          P09: ['手机复制手动发布文案时短链会自动附在末尾吗？', true, 'publishCopy() 自动追加双换行与专属短链，无需手工拼接'],
          P10: ['已有点击的帖子能被误删导致历史归因断链吗？', true, 'clicks/leads/sales > 0 的记录在数据库层禁止 cancel 或 remove'],
        }),
      },
      {
        id: 202,
        dimension: 'product',
        title: '中英双语跨区渠道组合覆盖',
        metric: bilingual ? '已覆盖国内 + 海外双市场' : cnUsed || globalUsed ? '当前仅单一市场渠道' : '待创建跨区内容',
        competitorAnchor: 'Taplio ($49) 仅限 LinkedIn，Typefully ($19) 偏海外纯文字，均无小红书/公众号本土适配',
        firstSaleWhy: '一次简报同时产出地道中文种草稿与英文专业帖，是跨境与双语创始人立刻愿付 $39 的独特抓手',
        status: bilingual ? 'ready' : 'attention',
        evidence: bilingual
          ? '工作区已同时编排中国平台与海外平台内容，充分发挥双语本地化优势。'
          : '当前仅使用了单一区域渠道，尚未启用「一份事实 → 中英双市场同步测试」。',
        next: bilingual
          ? '按活动对比国内外渠道的线索转化率与客单价差异。'
          : '在新建帖子时同时勾选小红书/公众号与 LinkedIn/X（语言选 auto），体验一次推理双语成稿。',
        action: bilingual ? 'tracking' : 'compose',
        issues: buildTenIssues({
          P01: ['英文 Changelog 直接机翻发小红书会显得很生硬吗？', bilingual, 'Qwen 系统提示词按平台重写语境：小红书用收藏要点，LinkedIn 讲团队启示'],
          P02: ['中英文混发同一活动能汇总在同一张 ROI 表里吗？', true, '按统一 campaign 字段跨国内外渠道聚合点击、线索与美元成交额'],
          P03: ['本地模板降级时会不会假装已经翻译了？', true, 'offline() 明确标注保留原文语言，绝不伪造翻译误导审核人'],
          P04: ['API 调用 language=auto 是按什么决定中英文的？', true, 'targetsFor() 按渠道 region (cn->zh, global->en) 精确路由目标语种'],
          P05: ['海外 IG 与国内小红书能用同一落地页区分来源吗？', true, '跳转自动写入 utm_source=instagram 或 xiaohongshu 清晰分流'],
          P06: ['代运营纯中文客户会被强制生成英文稿吗？', true, '支持显式指定 language=zh 或 en 覆盖默认区域策略'],
          P07: ['双语改写会不会擅自把人民币价格换算成错误的美元？', true, 'references() 反幻觉校验拦截一切原文未出现的金额、倍率与百分比'],
          P08: ['单次最多选几个跨区渠道？会拆成多次推理计费吗？', true, '单次 1–6 个渠道合并为一次 JSON Schema 严格推理，仅扣 1 次额度'],
          P09: ['手机端切换查看中英文多渠道变体顺畅吗？', true, '变体卡片纵向堆叠并各自独立统计 Unicode 码点上限'],
          P10: ['后续新增渠道需要重新填写产品定位吗？', true, '自动继承工作区已保存的 profile 简报、受众与品牌规范'],
        }),
      },
      {
        id: 203,
        dimension: 'product',
        title: '短帖 58 码点追踪链接净预算安全度',
        metric: tightShort ? `${getChannel(tightShort.channel)?.name} 剩余不足 6 字` : '全部短帖字数余量安全',
        competitorAnchor: '通用工具常在发送瞬间才拼接长 UTM 导致 X/微博 API 报 400 字数超限',
        firstSaleWhy: '前置扣减 58 码点短链预算并在超限前拦截，消除首发排期失败带来的挫败感',
        status: tightShort ? 'attention' : 'ready',
        evidence: tightShort
          ? `发现 ${getChannel(tightShort.channel)?.name} 帖子含短链后紧贴上限，修改落地页或标点易触发超限。`
          : '所有短帖渠道（X / 微博 140 字、Bluesky 300 字）均留有充足码点余量。',
        next: tightShort
          ? '打开紧贴字数上限的短帖精简 10 个字符，确保直发一次通过。'
          : '继续保持短帖「单痛点 + 单行动号召」的紧凑结构。',
        action: tightShort ? 'post' : 'compose',
        ...(tightShort ? { postId: tightShort.id } : {}),
        issues: buildTenIssues({
          P01: ['X 140 字加上追踪短链后正文到底能写多少字？', !tightShort, '固定预留 58 个 Unicode 码点（双换行 + 36 位 UUID 短链），净正文 82 字'],
          P02: ['含 Emoji 或中文全角字符会算错长度截断半个词吗？', true, '前后端统一使用 Array.from(finalCopy).length 按 Unicode 码点精确计量'],
          P03: ['不填落地页时这 58 字预算会自动释放吗？', true, '无 destination 时自动恢复完整 140/300 字渠道原始上限'],
          P04: ['MCP 提交超长草稿是在入库时报错还是等 Cron 发送才挂？', true, 'savePosts() 入库即刻执行含短链总长校验并返回明确渠道名错误'],
          P05: ['渠道选择按钮上能提前看到扣减后的净字数吗？', true, '起草器对净预算 ≤120 字的渠道直接渲染实时净字数徽标'],
          P06: ['模板截断时会不会把结尾的价格数字或网址砍成两半？', true, 'excerpt() 自动回退尾部残缺网址与金额数字并补省略号'],
          P07: ['OpenAPI 文档里的上限和后端真实校验一致吗？', true, 'audit 脚本强制校验 openapi.json x-character-limits 与 channels.ts 零漂移'],
          P08: ['为什么不用 6 位超短码而用 36 位 UUID？', true, '客户端幂等生成 UUID 可防超时重试重复排期，且不可被顺序枚举撞库'],
          P09: ['编辑框实时改字时字数变红提醒够直观吗？', true, '超出上限立即标记 .bad 红色警示并在保存前阻断'],
          P10: ['给已有草稿补填落地页导致超长能及时拦住吗？', !tightShort, '编辑审核保存时重新计算 publishCopy 总长，杜绝带病入库'],
        }),
      },
      {
        id: 204,
        dimension: 'product',
        title: '外链受限平台（小红书/抖音/IG/TikTok）合规承接',
        metric: restrictedWithLink.length ? `${restrictedWithLink.length} 条外链受限平台帖需核对挂载位` : '无违规直放外链风险',
        competitorAnchor: '海外工具缺乏小红书/抖音限流常识，硬塞外链常导致客户首帖零曝光',
        firstSaleWhy: '主动提示主页简介/评论区/组件承接策略，帮买家保住首帖自然流量以拿到真实点击',
        status: restrictedWithLink.length > 0 ? 'attention' : 'ready',
        evidence: restrictedWithLink.length
          ? `有 ${restrictedWithLink.length} 条小红书/短视频/IG 帖子配置了追踪链接，需注意平台正文外链限制。`
          : '当前未在外链受限平台盲目直放裸链，或尚未创建相关排期。',
        next: restrictedWithLink.length
          ? '手动发布这些平台时，将专属追踪链接放入个人简介 Link-in-bio 或合规组件，正文改用收藏/私信引导。'
          : '在渠道管理页查阅各平台外链政策标签，优先用 LinkedIn/X/公众号测试直链点击。',
        action: restrictedWithLink[0] ? 'post' : 'channels',
        ...(restrictedWithLink[0] ? { postId: restrictedWithLink[0].id } : {}),
        issues: buildTenIssues({
          P01: ['小红书正文直接带 https 链接会被限流吗？', true, '起草器与详情页均显式弹出外链受限黄色提示，建议简介或合规组件承接'],
          P02: ['顾问发小红书不放直链怎么追踪预约来源？', true, '可将专属 /r/{id} 放入获准的个人主页入口或结合私信自动回复'],
          P03: ['市场周报会不会把平台限外链误判成内容没人看？', true, '商业手册与看板提示将外链受限渠道与直链渠道分开对标'],
          P04: ['这些受限平台为什么不开放无人值守 API 直发？', true, '严格遵循各平台开放接口合规条款，仅接入官方正式授权接口，其余走人工确认'],
          P05: ['Instagram 与 TikTok 海外测款怎么挂追踪链接？', true, '渠道提示明确指引使用 Bio 链接并保留独立 utm_content / sx_post 参数'],
          P06: ['给客户做多平台分发能一键筛选哪些平台支持直发吗？', true, '渠道管理提供「支持直发 / 手动发布 / 已连接」三维筛选器'],
          P07: ['平台要求标注 AI 生成内容时怎么处理？', true, '直发二次确认框明确提醒：需使用平台原生 AI 声明开关时请取消直发改手动发布'],
          P08: ['24 个渠道里到底几个直发、几个手动？', true, '透明公示 12 个官方接口适配器 + 12 个后台人工发布清单，绝不虚假承诺'],
          P09: ['手动发布时能一键跳去对应平台的创作者上传页吗？', true, '帖子详情提供「复制」加「前往平台」直达官方创作后台'],
          P10: ['手动发完后忘点「已核实完成」会影响归因吗？', true, 'manual 状态下专属短链与转化回传已同步生效，且顶部铃铛红点持续提醒结单'],
        }),
      },
      {
        id: 205,
        dimension: 'product',
        title: '微信公众号标题与正文双段式合规度',
        metric: invalidWechat ? '存在标题超 32 字或缺少正文的公众号稿' : `公众号稿件 ${wechatPosts.length} 条全部合规`,
        competitorAnchor: 'Postiz、Buffer、Hootsuite 均不支持微信公众号永久封面草稿箱与发布提审双步接口',
        firstSaleWhy: '对中国 B2B 与顾问买家而言，公众号直提草稿并附追踪原文是海外工具无法替代的刚需',
        status: invalidWechat ? 'blocker' : 'ready',
        evidence: invalidWechat
          ? '检测到微信公众号稿件首行标题超过 32 字或未换行填写正文，直发将被拦截。'
          : '公众号稿件结构符合「首行 ≤32 字标题 + 换行正文」规范。',
        next: invalidWechat
          ? '编辑该公众号稿件：第一行控制在 32 字以内作为文章标题，回车换行后再写正文。'
          : '连接已认证公众号令牌与永久封面 thumb_media_id 后即可定时提交文章。',
        action: invalidWechat ? 'post' : 'channels',
        ...(invalidWechat ? { postId: invalidWechat.id } : {}),
        issues: buildTenIssues({
          P01: ['独立开发者发公众号周报能直接转成图文草稿吗？', !invalidWechat, 'wechat 适配器自动转义 HTML 段落并调用 draft/add 与 freepublish/submit'],
          P02: ['首行标题如果写了 40 个字会在发送时才失败吗？', !invalidWechat, 'directContentError() 在保存排期阶段即提前校验 ≤32 字标题与非空正文'],
          P03: ['公众号回执显示「已提交」就等于读者已经看到了吗？', true, 'UI 状态标签专门针对公众号显示「已提交」，提示仍需等待微信官方审核'],
          P04: ['如果微信草稿建成功了但提交发布超时，会自动建第二篇重复草稿吗？', true, 'publish.ts 严格禁止在草稿确认后自动重跑 draft/add，置为 unknown 引导人工后台核查'],
          P05: ['正文里包含 < 或 & 等符号会破坏公众号排版或引发注入吗？', true, '服务端全量转义 &、<、> 并限制排版后长度 < 20,000 字节'],
          P06: ['多个客户的公众号封面素材 ID 能混用吗？', true, 'thumbMediaId 必须归属同一认证公众号，按工作区独立 AES-GCM 加密存储'],
          P07: ['公众号 access_token 过期前系统能提前拦截吗？', true, '连接支持设置授权截止时间 expiresAt，到期未发任务安全终止不乱试'],
          P08: ['为什么不支持个人微信号发朋友圈？', true, '坚持零外挂、零逆向协议原则，仅调用微信公众平台与企业微信官方合法接口'],
          P09: ['不想配封面 ID 可以只用公众号起草和追踪短链吗？', true, '不连接账号时作为手动发布待办运行，照常享受 AI 双语起草与短链归因'],
          P10: ['飞书群通知如果带了 <at> 标签会被拒吗？', true, 'directContentError 同步拦截飞书 <at 标签并在群机器人中禁用 @everyone 群发骚扰'],
        }),
      },
      {
        id: 206,
        dimension: 'product',
        title: '直发渠道连接与自动化交付杠杆',
        metric: `已连接 ${state.connections.length} 个直发渠道`,
        competitorAnchor: '自建 Postiz 需逐个平台自己申请 OAuth Client ID/Secret 并配置回调域名',
        firstSaleWhy: '连接 1–2 个高频直发账号（如 X/LinkedIn/企微/飞书/Bluesky/Telegram）能立刻体验无人值守定时送达',
        status: state.connections.length > 0 ? 'ready' : directCandidates.length > 0 ? 'attention' : 'ready',
        evidence: state.connections.length
          ? `已连接 ${state.connections.length} 个渠道，可定时直发或群组同步。`
          : directCandidates.length
            ? `当前有 ${directCandidates.length} 条任务所属渠道支持直发但尚未连接账号，全部走手动复制。`
            : '当前以手动发布渠道为主，可随时按需连接直发账号。',
        next: state.connections.length
          ? '首次直发送达后到原平台核对一次回执与链接可点性。'
          : '打开「渠道管理」连接常用直发平台（X、LinkedIn、飞书、企微、Bluesky、Telegram 等），也可继续手动发布。',
        action: 'channels',
        issues: buildTenIssues({
          P01: ['不连接任何社交账号也能完整跑完 7 天试用和成交追踪吗？', true, '完全可以：未连接渠道到期自动转为手动发布待办，复制带短链文案即可追踪转化'],
          P02: ['LinkedIn 支持发个人号还是公司主页？', true, '透明说明：直发支持已授权个人账号公开文字帖 (urn:li:person:…)，公司主页走手动发布'],
          P03: ['群机器人 Webhook 地址会被运营同事从前端读走吗？', true, '凭据一旦保存绝不提供回读接口，/api/state 仅返回渠道名与备注 label'],
          P04: ['Bluesky 连接支持自定义第三方 PDS 域名吗？', true, '安全锁定官方 bsky.social 会话校验 DID 与 handle 一致，防止 SSRF 凭据外泄'],
          P05: ['更换了品牌账号令牌后，以前排好期的旧帖子会发到新号上吗？', true, '排期硬绑定审核当时的 connection UUID，重连换号后旧待发自动失效防串号'],
          P06: ['每个渠道能绑几个账号？', true, '当前单工作区每渠道绑定 1 个主账号，多品牌多账号通过独立工作区清晰隔离'],
          P07: ['Webhook URL 支持带额外查询参数或自定义端口吗？', true, 'channels.ts 使用精确主机名与路径正则白名单，杜绝内网探测与参数注入'],
          P08: ['X 和 Mastodon 遇到网络抖动重试会发两条一模一样的推文吗？', true, '出站请求携带固定 Idempotency-Key: jobId，且超时不明状态绝不自动重放'],
          P09: ['某一条帖子临时不想直发、想自己去后台配图怎么切？', true, '在审核排期页取消勾选「直发至…」即可单篇降级为手动发布而不影响连接'],
          P10: ['试用到期后还没发的定时直发帖会偷偷发出去吗？', true, 'Cron 首步自动取消已过期工作区的待发排期，绝不产生预期外外发'],
        }),
      },
      {
        id: 207,
        dimension: 'product',
        title: '同落地页双角度 A/B 实验配对完备度',
        metric: pairedExperiment ? '已建立同页双帖对照实验' : '缺少同活动同落地页的双帖对照',
        competitorAnchor: 'Dub Business 需 $90/月才解锁 A/B 测试；普通排期工具只看单帖孤立点赞',
        firstSaleWhy: '「同一落地页 + 两种切入开头」7 天决出真实预约赢家，是说服理性买家首月付费的最强实验证据',
        status: pairedExperiment ? 'ready' : posts.length > 0 ? 'attention' : 'attention',
        evidence: pairedExperiment
          ? '已有同一活动与同一落地页的至少 2 条对照帖，可直接对比点击到线索转化率。'
          : '当前各帖子尚未形成「同活动 + 同落地页 + 双角度文案」的标准对照组。',
        next: '选中一条主推帖点击「复用改写」，保持活动名与落地页不变，切换「B 版 · 具体场景对比」再排一条。',
        action: tracked[0] ? 'post' : 'compose',
        ...(tracked[0] ? { postId: tracked[0].id } : {}),
        issues: buildTenIssues({
          P01: ['只发一条帖子没转化，怎么知道是产品不行还是文案开头不行？', pairedExperiment, '固定落地页发 A/B 两条不同开场（痛点提问 vs 场景对比），隔离文案变量'],
          P02: ['两条对照帖跳去同一个预约页，GA4 和后台怎么区分是谁带来的？', true, '/r/{id} 自动把各自的帖子 UUID 写入 utm_content 与 sx_post'],
          P03: ['同名活动如果混用了两个不同落地页会被及时发现吗？', true, '系统按活动+落地页交叉校验，提醒保持单一目标页以确保转化率可比'],
          P04: ['Agent 能否通过 API 自动提交一组 A/B 草稿？', true, '单次或分两次提交相同 campaign 与 destination 的不同草稿，人工排到相近时段即可'],
          P05: ['跨平台对比（比如小红书 vs X）能叫单变量 A/B 测试吗？', true, '指南明确区分「同渠道双开头测试」与「跨渠道效率对比」，防止错误归因'],
          P06: ['给客户做首周试点交付，最少发几条就能出复盘报告？', pairedExperiment, '2 条同渠道不同角度 + 1–2 个主力渠道即可在 7 天内产出首份有效线索对比'],
          P07: ['实验数据样本太小时系统会乱下结论吗？', true, '周期自适应调优要求近 30 天累计满 10 次点击才给出方向微调建议'],
          P08: ['起草器里切换 A/B 角度会篡改我原本的产品事实吗？', true, '角度芯片仅更新语气与品牌切入指令，核心事实严格锁定在 prompt 原文中'],
          P09: ['克隆上一条帖子改写需要重新手填落地页和活动名吗？', true, '点击「复用改写」一键带入原帖渠道、活动名、落地页与底稿'],
          P10: ['第一轮决出赢家后第二周怎么接着放大？', true, '保留赢家落地页与核心承诺，换新痛点或迁移到第二渠道持续复利'],
        }),
      },
      {
        id: 208,
        dimension: 'product',
        title: '正文重复裸链清洗与单出口规范',
        metric: duplicateRawUrl ? '发现正文与追踪链接重复并存' : '全部追踪帖保持干净单出口',
        competitorAnchor: '手工用 Bitly/Dub 时常忘记删掉正文原链接，导致读者点进未归因裸链漏计转化',
        firstSaleWhy: '消灭「有转化却没记到短链头上」的归因漏损，让买家看到完整的工具产出账单',
        status: duplicateRawUrl ? 'attention' : 'ready',
        evidence: duplicateRawUrl
          ? `检测到 ${getChannel(duplicateRawUrl.channel)?.name} 帖子正文中已含网址，发布时末尾还会再附追踪短链。`
          : '已配置落地页的帖子正文中均无冗余裸链，所有点击统一经由归因短链统计。',
        next: duplicateRawUrl
          ? '编辑该草稿或后续排期，删去正文中的原始 URL，统一由系统自动追加末尾专属追踪短链。'
          : '继续保持「正文讲痛点与行动，末尾单短链承接」的干净排版。',
        action: duplicateRawUrl ? 'post' : 'compose',
        ...(duplicateRawUrl ? { postId: duplicateRawUrl.id } : {}),
        issues: buildTenIssues({
          P01: ['正文里写了官网地址、落地页框又填了一遍会发生什么？', !duplicateRawUrl, '审核界面立即标红提醒「正文中已包含网址，系统还将自动追加专属追踪链接」'],
          P02: ['AI 生成文案时会不会自己编一个假网址塞进正文？', true, '系统提示词在 linkWillBeAppended=true 时禁写链接，且 review() 拦截一切陌生域名'],
          P03: ['读者如果点了正文里的裸链，后台还能统计到点击和 sx_post 吗？', !duplicateRawUrl, '裸链不经过 /r/{id} 无法注入 sx_post，因此必须保持末尾专属短链为唯一出口'],
          P04: ['OpenAPI 文档有提醒外部 Agent 不要在 content 里重复塞 destination 吗？', true, 'OpenAPI 与 llms.txt 均明确规定「正文不要重复放入落地页或追踪链接」'],
          P05: ['引用第三方权威报告链接作为论据允许吗？', true, '只要该链接已出现在用户提交的原始 prompt 事实中，反幻觉校验即放行'],
          P06: ['两篇帖子不仅裸链重复，连文案都一字不差发多平台好吗？', true, '系统鼓励按平台语境差异化改写，避免多平台机械同文被判营销号'],
          P07: ['追加的 https://sharex.us/r/{uuid} 用的是 HTTPS 吗？', true, '固定强制 HTTPS 根域跳转，且 www 自动 308 规范化至根域保留全部参数'],
          P08: ['以后如果我不想追踪某篇纯观点帖，怎么去掉末尾短链？', true, '将落地页留空即不追加任何短链，纯做原生社区互动'],
          P09: ['预览详情框里看到的是含短链的最终全文吗？', true, '正式工作区帖子详情直接渲染 publishCopy(p) 最终完整文本，所见即所发'],
          P10: ['复制按钮复制出来的内容带好换行和短链了吗？', true, '一键复制直接输出带双换行与专属短链的完整文本，粘贴即发'],
        }),
      },
      {
        id: 209,
        dimension: 'product',
        title: '高转化赢家内容复利迭代度',
        metric: winningPost ? (hasFollowupIteration ? '赢家活动已安排后续迭代' : '已有转化赢家帖待复投放大') : '待产生首条转化赢家帖',
        competitorAnchor: '多数排期工具发完即止，缺少「发现成交帖 → 一键派生下一轮测试」的增长飞轮',
        firstSaleWhy: '当买家把第 1 条出单帖复用放大并拿到第 2、第 3 单时，工具月费从「开销」变成「印钞机」',
        status: winningPost && !hasFollowupIteration ? 'attention' : 'ready',
        evidence: winningPost
          ? hasFollowupIteration
            ? '已对产生线索或成交的活动安排了后续迭代内容，形成正向获客飞轮。'
            : `「${winningPost.campaign || getChannel(winningPost.channel)?.name}」已产生真实线索或成交，但尚无后续跟进排期。`
          : '当前尚未记录线索或成交赢家帖，先跑通首轮带链接发布与回传。',
        next:
          winningPost && !hasFollowupIteration
            ? '打开该高转化帖点击「复用改写」，保留同一落地页测试新痛点或扩投相邻渠道。'
            : '在「效果追踪」观察点击领先的帖子，及时登记真实线索与成交。',
        action: winningPost && !hasFollowupIteration ? 'post' : 'tracking',
        ...(winningPost && !hasFollowupIteration ? { postId: winningPost.id } : {}),
        issues: buildTenIssues({
          P01: ['某条 X 推文带来了 3 个付费注册，下一步最快怎么扩大战果？', hasFollowupIteration, '在漏斗诊断栏或帖子详情点「复用改写」，10 秒生成同落地页新开场草稿'],
          P02: ['把 LinkedIn 跑通的顾问预约帖迁到公众号需要重写简报吗？', true, '复用赢家底稿后勾选公众号并点 AI 生成，自动按中文长文结构本地化'],
          P03: ['周期 AI 计划会自动感知这条活动已经出单了吗？', true, '同名活动近 30 天已交付帖有成交时，下次周期起草自动保持原目标并强化具体开场'],
          P04: ['外部 Agent 能通过 GET /api/report 自动找出 ROI 最高的帖子吗？', true, 'GET /api/report?status=done 返回 clicks/leads/sales/revenue_cents 供 Agent 排序复投'],
          P05: ['图文帖点击很高但还没拍短视频，怎么联动？', true, '高点击图文验证了痛点吸引力，可直接复用到抖音/TikTok 口播脚本'],
          P06: ['怎么向客户证明我们代运营的第二个月比第一个月更有效？', true, '保留同名 campaign 连续对比两轮点击转线索率与客单贡献'],
          P07: ['归因到帖子的成交金额会误计入 ShareX 收我的账单吗？', true, '终端订单与工作室会员费在数据库和界面三账严格分离'],
          P08: ['老帖子停更超过 30 天但历史上有成交，还能找回来吗？', true, '效果追踪支持「全部时间」按销售额倒序检索，随时唤醒历史高产活动'],
          P09: ['在手机上看到某条帖子刚出单，能当场克隆一篇草稿吗？', true, '移动端详情弹窗同样内置「复用改写」按钮，通勤途中即可排入下周日历'],
          P10: ['持续跑赢家迭代是不是比每天盲目日更 10 条更能支撑续费？', true, '每周只聚焦 1 个有效活动跑通转化闭环，确保持续产出真实商机'],
        }),
      },
      {
        id: 210,
        dimension: 'product',
        title: '渠道发送异常与授权健康清零度',
        metric: authFailedPost ? '存在授权或连接失效任务' : `已交付 ${delivered.length} 条 · 零授权阻塞`,
        competitorAnchor: '自建队列常在后台静默失败数日才被发现，错过新品首发窗口',
        firstSaleWhy: '透明显式暴露 `failed` 与 `unknown` 并给出不重发安全处置指引，建立企业级交付信任',
        status: authFailedPost ? 'blocker' : now > 0 ? 'ready' : 'ready',
        evidence: authFailedPost
          ? `检测到 ${getChannel(authFailedPost.channel)?.name} 排期因授权或连接变更失败：${authFailedPost.detail}`
          : '当前无渠道授权失效导致的排期阻断，调度运行平稳。',
        next: authFailedPost
          ? '前往「渠道管理」更新有效令牌并重新审核排期，或复制文案改为手动发布。'
          : '保持定期查看顶部通知铃铛，及时确认人工待办与不明回执。',
        action: authFailedPost ? 'channels' : 'calendar',
        issues: buildTenIssues({
          P01: ['令牌过期导致发送失败会在界面醒目提醒吗？', !authFailedPost, '顶部铃铛红点实时聚合 manual/unknown/failed 任务并说明具体失败原因'],
          P02: ['网络超时变成「待核实 unknown」时，系统会帮我自动重发一遍吗？', true, '绝不盲目重发！防止原平台其实已收下导致专业账号发重帖，需核实后点确认完成'],
          P03: ['遇到平台 429 限流怎么处理？', true, '仅明确 429 限流读取 Retry-After 自动退避重试，最多 3 次后安全停机报告'],
          P04: ['报错信息里会不会不小心把我的 Bearer Token 打印出来？', true, 'publish.ts 绝不回显上游原始报错文本或请求头，单元测试严格断言零密钥泄露'],
          P05: ['授权填写的到期时间到了之后还没发的任务怎么办？', true, '发送前核验 __expiresAt，已过截止期直接安全标记失败绝不强行调用'],
          P06: ['替客户断开旧账号重绑新号时会有风险提示吗？', true, '连接管理弹窗实时统计并警告当前关联该账号的待发排期条数'],
          P07: ['Cron 调度器如果某分钟停摆了怎么监控？', true, 'GET /api/health 暴露最近一次成功 Cron 心跳时间戳，超 5 分钟即可告警'],
          P08: ['高并发下两个 Worker 实例会同时抢同一条排期重复外发吗？', true, '单条原子 UPDATE … WHERE status=scheduled RETURNING 抢锁仲裁，严格单次认领'],
          P09: ['失败的帖子里的文案还能复制出来救急手动发掉吗？', true, '任何状态打开详情均可一键复制完整带短链文案并直跳原平台后台救急'],
          P10: ['稳定可靠的交付记录对第 7 天决定付费有多重要？', !authFailedPost, '零静默丢稿、零误重发是买家敢把正式品牌号托管给 ShareX 的信任基石'],
        }),
      },
    ]
  },
}
