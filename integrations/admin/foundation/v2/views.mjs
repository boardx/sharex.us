export const version = '2.0.2'
export const modules = [
  'overview',
  'customers',
  'gtm',
  'finance',
  'agents',
  'support',
  'resources',
  'decisions',
  'audit',
]
// Area, bilingual title and strictly enumerated aggregate keys.
export const views = [
  [0, 'Request trend|请求趋势', { requests: 'Requests|请求量' }],
  [
    0,
    'Acquisition funnel|获客漏斗',
    {
      visitors: 'Visitors|访客',
      leads: 'Inquiries|咨询',
      qualified: 'Qualified|合格咨询',
      buyers: 'Buyers|买家',
    },
  ],
  [
    0,
    'First order|首单进展',
    {
      quotes: 'Quotes|报价',
      checkout: 'Checkouts|结账',
      independentOrders: 'Independent orders|独立订单',
    },
  ],
  [
    0,
    'Service health|服务健康',
    {
      healthy: 'Healthy checks|健康检查通过',
      checks: 'Checks|检查总数',
      errors: 'Errors|错误',
      p95ms: 'P95 ms|响应 P95 毫秒',
      heartbeatAgeSec: 'Heartbeat age (s)|心跳间隔（秒）',
    },
  ],
  [
    1,
    'Activation|客户激活',
    {
      registered: 'Registered|注册',
      activated: 'Activated|激活',
      firstResult: 'First result|首次成果',
    },
  ],
  [
    1,
    'Membership|会员生命周期',
    {
      trials: 'Trials|试用',
      members: 'Active members|活跃会员',
      cancelled: 'Cancelled|取消',
    },
  ],
  [
    1,
    'Daily usage|每日使用',
    {
      dailyRequests: 'Requests · UTC day|当日请求 UTC',
      dailyUsers: 'Users · UTC day|当日用户 UTC',
    },
  ],
  [
    2,
    'Conversion|转化比率',
    { eligible: 'Eligible cohort|合格群体', converted: 'Converted|已转化' },
  ],
  [
    2,
    'Content delivery|内容发布',
    {
      queued: 'Queued|待发布',
      published: 'Published|已发布',
      channels: 'Channels|渠道',
    },
  ],
  [
    3,
    'Pricing model|产品与计费',
    {
      subscriptions: 'Subscriptions|订阅',
      oneTime: 'One-time orders|一次性订单',
    },
  ],
  [
    3,
    'Settlement & delivery|收款与履约',
    {
      paid: 'Paid orders|实付订单',
      delivered: 'Delivered|已交付',
      retrieved: 'Retrieved|已取件',
      refunds: 'Refunds|退款笔数',
      settledCents: 'Settled|已结算金额',
      refundCents: 'Refunded|已退金额',
    },
  ],
  [3, 'Annual scenario|年度收入模拟', {}],
  [
    4,
    'Team execution|团队任务',
    {
      tasks: 'Planned|计划',
      completed: 'Completed|完成',
      failed: 'Failed|失败',
    },
  ],
  [
    4,
    'Agent evidence|Agent 执行证据',
    {
      runs: 'Runs|实际执行',
      retries: 'Retries|重试',
      interventions: 'Human interventions|人工介入',
      delaySec: 'Schedule lag (s)|调度延迟（秒）',
    },
  ],
  [
    5,
    'Support|客服与投诉',
    {
      tickets: 'Open tickets|待处理工单',
      complaints: 'Complaints|投诉',
      resolved: 'Resolved|已解决',
    },
  ],
  [
    5,
    'Email consent|邮件许可',
    {
      confirmed: 'Confirmed|已确认',
      unsubscribed: 'Unsubscribed|已退订',
      suppressed: 'Suppressed|已抑制',
    },
  ],
  [
    6,
    'Project capacity|项目资源容量',
    {
      used: 'Consumed units|已用单位',
      quota: 'Allocated units|分配单位',
      remaining: 'Remaining units|剩余单位',
    },
  ],
  [
    6,
    'Project economics|项目经营成本',
    {
      creditedCents: 'Credited|已到账额度',
      offsetCents: 'Verified offset|已核抵扣',
      billedCents: 'Invoiced|已开票',
      cashCents: 'Cash paid|实际支出',
      netCents: 'Net contribution|净贡献',
    },
  ],
  [
    7,
    'Human decisions|人类决策',
    {
      pending: 'Pending|待决策',
      urgent: 'Urgent|紧急',
      overdue: 'Overdue|已逾期',
      oldestSec: 'Oldest (s)|最久等待（秒）',
      obligations: 'Durable obligations|持久履约义务',
    },
  ],
  [
    8,
    'Access & evidence|权限与审计',
    {
      auditEvents: 'Audit events|审计事件',
      denied: 'Denied|拒绝访问',
      changes: 'Role changes|角色变化',
    },
  ],
]
