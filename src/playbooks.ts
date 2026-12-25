import type { Plan } from './shared'

export type PersonaId = 'saas' | 'consulting' | 'crossborder' | 'agent'

export type Persona = {
  id: PersonaId
  name: string
  workspaceName: string
  plan: Plan
  acvUsd: number
  summary: string
  audience: string
  goal: string
  prompt: string
  brand: string
  destination: string
  channels: string[]
}

export type Playbook = {
  id: string
  title: string
  persona: PersonaId
  plan: Plan
  campaign: string
  audience: string
  goal: string
  tone: string
  brand: string
  channels: string[]
  prompt: string
  metricFocus: string
}

export type ExperimentAngle = {
  id: string
  label: string
  tonePatch: string
  hint: string
}

export const personas: Persona[] = [
  {
    id: 'saas',
    name: '独立 SaaS 创始人',
    workspaceName: 'PulseFlow SaaS',
    plan: 'Solo',
    acvUsd: 468,
    summary: '一人或小微产品团队，用中英文多渠道发版与痛点帖获取免卡试用用户。',
    audience: '缺少专职运营的独立开发者与小型 SaaS 创始人',
    goal: '开通 7 天免卡试用',
    prompt:
      '我们上线了自动化客户跟进面板，把散落在表单和邮件里的试用线索汇总成每日待办，配置只需 5 分钟。',
    brand: '直接说明具体省时场景，避免夸张形容词，不虚构客户数字',
    destination: 'https://example.com/start',
    channels: ['x', 'linkedin', 'xiaohongshu', 'reddit'],
  },
  {
    id: 'consulting',
    name: 'B2B 咨询与服务团队',
    workspaceName: 'NorthStar B2B 增长咨询',
    plan: 'Team',
    acvUsd: 2388,
    summary: '有顾问或销售跟进的专业服务团队，按活动对比各渠道带来的有效预约与签约额。',
    audience: '年营收 200 万至 2000 万美元的 B2B 企业市场与销售负责人',
    goal: '预约 20 分钟诊断演示',
    prompt:
      '本周整理了 B2B 官网线索流失的三个常见环节：表单字段过多、缺少来源标记、首次响应超过 24 小时。我们提供一套两周可落地的跟进诊断清单。',
    brand: '专业克制，围绕业务流程与可核查的方法论展开',
    destination: 'https://example.com/book-diagnosis',
    channels: ['linkedin', 'wechat', 'zhihu', 'feishu'],
  },
  {
    id: 'crossborder',
    name: '双语出海品牌团队',
    workspaceName: ' AeroCraft 出海工作室',
    plan: 'Team',
    acvUsd: 2388,
    summary: '同步运营国内与海外社媒矩阵，追踪每次新品活动在不同市场的点击、询盘和订单。',
    audience: '关注轻量化办公与差旅效率的海内外远程工作者',
    goal: '领取首发体验名额并下单',
    prompt:
      '新款桌面扩展坞采用全铝合金散热结构，单线连接双 4K 显示器并支持 100W 供电，现已开放首批体验订购。',
    brand: '突出真实硬件规格与使用场景，中英文符合当地母语习惯',
    destination: 'https://example.com/launch',
    channels: ['xiaohongshu', 'douyin', 'instagram', 'x'],
  },
  {
    id: 'agent',
    name: 'AI Agent 与系统集成商',
    workspaceName: 'RelayAgent 自动化平台',
    plan: 'Agent',
    acvUsd: 5988,
    summary: '用受限 API 将内容起草、人工审核、CRM 转化回传和 ROI 报表嵌入自有 Agent 工作流。',
    audience: '构建营销或销售自动化产品的 AI 工程师与技术负责人',
    goal: '阅读 API 文档并申请集成评测',
    prompt:
      '通过三把分权限密钥，外部 Agent 可以自动提交多渠道待审草稿、回传服务端核实的订单事件，并按活动拉取转化报表，发布权始终留在人工编辑手中。',
    brand: '技术边界清晰，强调最小权限、幂等回传与人工终审',
    destination: 'https://example.com/developers',
    channels: ['x', 'linkedin', 'bluesky', 'discord'],
  },
]

export const playbooks: Playbook[] = [
  {
    id: 'demo-booking',
    title: '痛点切入 · 预约 20 分钟演示',
    persona: 'consulting',
    plan: 'Team',
    campaign: 'Q1-诊断预约实验',
    audience: '需要提升线索转化率的 B2B 业务与销售负责人',
    goal: '预约 20 分钟产品或方案演示',
    tone: '专业简洁',
    brand: '只讲一个具体业务卡点与核查步骤，不承诺未经验证的收益数字',
    channels: ['linkedin', 'wechat', 'zhihu'],
    prompt:
      '很多团队每周都在发内容，却说不清哪条帖子真正带来了销售预约。我们把渠道起草、专属追踪链接和成交归因放在同一个工作台，7 天内就能跑完一轮双角度对比实验。',
    metricFocus: '重点观察点击 → 有效预约线索转化率（目标 ≥ 8%）',
  },
  {
    id: 'indie-launch',
    title: '独立产品首发 · 免卡试用获客',
    persona: 'saas',
    plan: 'Solo',
    campaign: '产品首发免卡试用',
    audience: '独立开发者、顾问与一人公司创始人',
    goal: '注册并开始 7 天免费试用',
    tone: '自然亲切',
    brand: '像同行交流一样交代解决的具体问题，结尾只放一个行动引导',
    channels: ['x', 'xiaohongshu', 'linkedin', 'reddit'],
    prompt:
      '做完产品最难的往往不是写代码，而是持续把产品带到第一批客户面前。写下你的受众和落地页，一次生成中英文多平台草稿，审核后用专属链接追踪真实注册。',
    metricFocus: '重点观察首周试用激活率与单次点击注册成本',
  },
  {
    id: 'case-study',
    title: '流程复盘拆解 · 前后对比获客',
    persona: 'consulting',
    plan: 'Team',
    campaign: '工作流复盘拆解',
    audience: '正在优化获客流程的中小企业运营与市场主管',
    goal: '下载复盘清单并提交咨询表单',
    tone: '专业简洁',
    brand: '客观对比手工表格与闭环归因的流程差异，不编造客户背书',
    channels: ['wechat', 'linkedin', 'xiaohongshu'],
    prompt:
      '过去每次活动结束，市场和销售要花半天核对不同平台的短链和表格。现在每条审核发布的帖子自动带上独立归因参数，线索和订单按活动汇总，周会直接看哪条内容值得复投。',
    metricFocus: '重点对比长图文与短帖带来的高意向商机占比',
  },
  {
    id: 'cross-border',
    title: '双语同步上新 · 海内外双市场测款',
    persona: 'crossborder',
    plan: 'Team',
    campaign: '双语新品测款',
    audience: '关注实用设计与效率工具的国内外早期买家',
    goal: '访问新品页完成预订或留资',
    tone: '轻松有趣',
    brand: '中文侧重真实体验细节，英文侧重团队或日常效率场景，严格保持规格一致',
    channels: ['xiaohongshu', 'instagram', 'x', 'tiktok'],
    prompt:
      '同一款新品面向国内和海外用户时，直接机翻往往水土不服。我们用同一份产品事实，按平台习惯分别生成小红书种草稿与海外社媒帖，并对比两地的真实下单转化。',
    metricFocus: '分地区比较客单价与点击到下单转化率',
  },
  {
    id: 'workshop-invite',
    title: '闭门直播 / 工作坊招募',
    persona: 'consulting',
    plan: 'Solo',
    campaign: '闭门工作坊报名',
    audience: '希望搭建可复用获客系统的创业者与增长负责人',
    goal: '提交工作坊报名表',
    tone: '温暖叙事',
    brand: '交代清楚活动时间、讨论议题与适合人群，不制造虚假紧迫感',
    channels: ['xiaohongshu', 'wechat', 'linkedin', 'telegram'],
    prompt:
      '本周四晚我们将举办一场 45 分钟线上实操分享，现场演示如何用一个落地页加两条不同切入角度的帖文，在 7 天内跑通从点击到真实预约的闭环测试。',
    metricFocus: '追踪报名线索成本与到场后的二次转化',
  },
  {
    id: 'changelog-value',
    title: '功能更新转客户场景 · 唤醒潜客',
    persona: 'saas',
    plan: 'Solo',
    campaign: '月度功能场景更新',
    audience: '曾关注产品但尚未激活或付费的潜在用户',
    goal: '回到工作区体验新工作流',
    tone: '专业简洁',
    brand: '不罗列内部技术名词，把每项更新翻译成用户能少做的一步操作',
    channels: ['x', 'linkedin', 'bluesky', 'feishu'],
    prompt:
      '本次更新新增了获客剧本模板、落地页归因代码向导和成效 CSV 导出。原本需要跨三个工具核对的渠道转化数据，现在在单页即可完成复盘并生成下一轮实验清单。',
    metricFocus: '观察老访客回流激活率与试用转付费率',
  },
  {
    id: 'objection-faq',
    title: '买前顾虑拆解 · 临门一脚促单',
    persona: 'consulting',
    plan: 'Team',
    campaign: '买前常见问题解答',
    audience: '已有点击访问但仍在犹豫接入成本与安全边界的决策者',
    goal: '确认方案细节并开启试用或订阅',
    tone: '专业简洁',
    brand: '坦诚说明产品能做与不能做的边界，靠透明赢得信任',
    channels: ['linkedin', 'zhihu', 'wechat'],
    prompt:
      '采购获客工具前最常被问到的三个问题：AI 会不会未经审核乱发帖？外部链接会不会混入客户隐私？没有专职开发能不能统计成交？我们在架构上把人工终审和匿名事件去重设为了硬约束。',
    metricFocus: '针对高点击零成交活动，提升线索到付费成交率',
  },
  {
    id: 'agent-workflow',
    title: 'Agent 自动化接入 · 开发者生态获客',
    persona: 'agent',
    plan: 'Agent',
    campaign: 'Agent-API-开发者招募',
    audience: '开发垂直行业 Agent、CRM 插件与自动化工作流的工程师',
    goal: '获取 OpenAPI 规范并创建测试工作区',
    tone: '专业简洁',
    brand: '准确描述 draft / event / report 三权分立与幂等机制',
    channels: ['x', 'linkedin', 'discord', 'reddit'],
    prompt:
      '如果你正在开发营销或销售 Agent，不必从零编写 24 个渠道的字数规则、排期状态机和转化归因。接入 ShareX OpenAPI，让你的 Agent 负责起草与回传事件，客户在可视化日历中完成合规终审。',
    metricFocus: '追踪开发者文档访问、Agent 密钥创建率与 $499 套餐留存',
  },
]

export const experimentAngles: ExperimentAngle[] = [
  {
    id: 'question',
    label: 'A 版 · 痛点提问开场',
    tonePatch: '自然亲切',
    hint: '用目标受众日常遇到的一个具体卡点提问开场，降低阅读门槛。',
  },
  {
    id: 'workflow',
    label: 'B 版 · 具体场景对比',
    tonePatch: '专业简洁',
    hint: '保持同一落地页和行动目标，只把开头换成真实工作场景前后对比，用于 7 天双帖测试。',
  },
  {
    id: 'checklist',
    label: '清单干货结构',
    tonePatch: '专业简洁',
    hint: '把核心事实拆成 2 至 3 条可收藏的核查要点，适合小红书、知乎与 LinkedIn。',
  },
  {
    id: 'objection',
    label: '回应买前顾虑',
    tonePatch: '温暖叙事',
    hint: '针对已有点击但未转化的受众，正面解答一个接入或决策顾虑。',
  },
]

export function getPersona(id?: string | null): Persona {
  return personas.find((p) => p.id === id) ?? personas[0]
}
