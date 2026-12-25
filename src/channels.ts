/** Public metadata. Limits are editorial caps in Unicode code points. */
export type Channel = {
  id: string
  name: string
  region: 'cn' | 'global'
  limit: number
  url: string
  fields: { key: string; label: string; placeholder: string; secret?: boolean }[]
  linkPolicy?: 'direct' | 'restricted' | 'article'
  gtmTip?: string
}

type Field = Channel['fields'][number]
const webhook = (placeholder: string): Field => ({
  key: 'webhook',
  label: 'Webhook 地址',
  placeholder,
  secret: true,
})
const token = (label: string, placeholder: string): Field => ({
  key: 'token',
  label,
  placeholder,
  secret: true,
})
const cn = (id: string, name: string, limit: number, url: string, ...fields: Field[]): Channel => ({
  id,
  name,
  limit,
  url,
  region: 'cn',
  fields,
})
const globalChannel = (
  id: string,
  name: string,
  limit: number,
  url: string,
  ...fields: Field[]
): Channel => ({ id, name, limit, url, region: 'global', fields })

export const channels: Channel[] = [
  cn('xiaohongshu', '小红书', 1000, 'https://creator.xiaohongshu.com/publish/publish'),
  cn(
    'wechat',
    '微信公众号',
    4000,
    'https://mp.weixin.qq.com/',
    {
      key: 'thumbMediaId',
      label: '固定封面 · 永久素材 ID',
      placeholder: '同一公众号的 thumb_media_id',
      secret: true,
    },
    token('公众号访问令牌 · 需发布权限', '有效期内直发，首行写标题，换行写正文'),
  ),
  cn('weibo', '微博', 140, 'https://weibo.com/'),
  cn('douyin', '抖音', 1000, 'https://creator.douyin.com/creator-micro/content/upload'),
  cn('bilibili', '哔哩哔哩', 1000, 'https://member.bilibili.com/platform/upload/video/frame'),
  cn('zhihu', '知乎', 4000, 'https://zhuanlan.zhihu.com/write'),
  cn('kuaishou', '快手', 500, 'https://cp.kuaishou.com/'),
  cn(
    'wecom',
    '企业微信',
    512,
    'https://work.weixin.qq.com/',
    webhook('https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…'),
  ),
  cn(
    'feishu',
    '飞书',
    3000,
    'https://www.feishu.cn/',
    webhook('https://open.feishu.cn/open-apis/bot/v2/hook/…'),
    {
      key: 'signingSecret',
      label: '机器人签名密钥',
      placeholder: '在飞书机器人中启用签名校验并复制密钥',
      secret: true,
    },
  ),
  cn('dingtalk', '钉钉', 1000, 'https://www.dingtalk.com/'),
  globalChannel(
    'x',
    'X',
    140,
    'https://x.com/compose/post',
    token('用户访问令牌', 'OAuth 2.0 · 需 tweet.write 权限'),
  ),
  globalChannel(
    'linkedin',
    'LinkedIn',
    3000,
    'https://www.linkedin.com/feed/',
    { key: 'author', label: '个人账号 URN · 公开发布', placeholder: 'urn:li:person:…' },
    token('用户访问令牌', '需 w_member_social 权限'),
  ),
  globalChannel('instagram', 'Instagram', 2200, 'https://www.instagram.com/'),
  globalChannel('tiktok', 'TikTok', 2200, 'https://www.tiktok.com/tiktokstudio/upload'),
  globalChannel(
    'threads',
    'Threads',
    500,
    'https://www.threads.com/',
    { key: 'userId', label: 'Threads 用户 ID', placeholder: '数字 ID' },
    token('用户访问令牌', '需 threads_content_publish 权限'),
  ),
  globalChannel(
    'facebook',
    'Facebook',
    4000,
    'https://business.facebook.com/',
    { key: 'pageId', label: 'Facebook 公共主页 ID', placeholder: '数字 ID' },
    token('公共主页访问令牌', '需 pages_manage_posts 等权限'),
  ),
  globalChannel('youtube', 'YouTube', 4000, 'https://studio.youtube.com/'),
  globalChannel(
    'bluesky',
    'Bluesky',
    300,
    'https://bsky.app/',
    { key: 'handle', label: 'Bluesky 账号', placeholder: 'name.bsky.social' },
    { key: 'appPassword', label: '专用应用密码', placeholder: 'xxxx-xxxx-xxxx-xxxx', secret: true },
  ),
  globalChannel(
    'mastodon',
    'Mastodon',
    500,
    'https://mastodon.social/publish',
    token('mastodon.social 用户令牌', '需 write:statuses 权限 · 公开发布'),
  ),
  globalChannel(
    'telegram',
    'Telegram',
    4096,
    'https://web.telegram.org/',
    { key: 'chatId', label: '群组或频道', placeholder: '@channel 或数字 ID' },
    token('机器人令牌', '由 BotFather 提供'),
  ),
  globalChannel(
    'discord',
    'Discord',
    2000,
    'https://discord.com/channels/@me',
    webhook('https://discord.com/api/webhooks/…'),
  ),
  globalChannel(
    'slack',
    'Slack',
    3000,
    'https://app.slack.com/',
    webhook('https://hooks.slack.com/services/…'),
  ),
  globalChannel('reddit', 'Reddit', 4000, 'https://www.reddit.com/submit'),
  globalChannel('pinterest', 'Pinterest', 500, 'https://www.pinterest.com/pin-creation-tool/'),
  globalChannel('other', '其他平台', 4000, ''),
]

const channelTips: Record<string, { linkPolicy: 'direct' | 'restricted' | 'article'; gtmTip: string }> = {
  xiaohongshu: {
    linkPolicy: 'restricted',
    gtmTip: '正文直放外链易受限流，建议用清单标题吸引收藏或私信，外链置于获准的组件或简介。',
  },
  wechat: {
    linkPolicy: 'article',
    gtmTip: '首行 32 字内写痛点标题，换行写正文；外链可同时配置在公众号后台「阅读原文」。',
  },
  douyin: {
    linkPolicy: 'restricted',
    gtmTip: '短视频文案限挂非授权外链，建议口播引导主页置顶或合规留资入口。',
  },
  kuaishou: {
    linkPolicy: 'restricted',
    gtmTip: '外链请通过平台合规挂载组件承接，正文聚焦 30 秒核心痛点。',
  },
  instagram: {
    linkPolicy: 'restricted',
    gtmTip: '普通图文正文外链不可点击，建议引导点击个人主页 Link-in-bio 并保留专属参数。',
  },
  tiktok: {
    linkPolicy: 'restricted',
    gtmTip: '正文链接通常不可直点，建议结合主页链接与固定活动口令归因。',
  },
  x: {
    linkPolicy: 'direct',
    gtmTip: '含追踪链接时正文净预算仅 82 字，只保留一个鲜明观点与行动号召。',
  },
  weibo: {
    linkPolicy: 'direct',
    gtmTip: '含追踪链接时正文净预算 82 字，突出一句话新闻点。',
  },
  linkedin: {
    linkPolicy: 'direct',
    gtmTip: '适合 B2B Team 与 Agent 获客，先讲业务代价或团队启示，结尾附预约链接。',
  },
  zhihu: {
    linkPolicy: 'article',
    gtmTip: '以问题拆解与方法论为主，确认专栏等级允许外链后再附追踪地址。',
  },
  reddit: {
    linkPolicy: 'direct',
    gtmTip: '遵守所在 Subreddit 自荐版规，以工程复盘或同行请教切入，避免硬广口吻。',
  },
}
for (const c of channels) {
  const extra = channelTips[c.id]
  if (extra) Object.assign(c, extra)
  else c.linkPolicy = 'direct'
}

export function getChannel(id: string): Channel | undefined {
  return channels.find((channel) => channel.id === id)
}

// Exact URL grammars also exclude fragments, extra query values, ports, userinfo,
// encoded characters and alternate hosts. No user-supplied origin is supported.
const patterns: Record<string, RegExp> = {
  'wecom.webhook': /^https:\/\/qyapi\.weixin\.qq\.com\/cgi-bin\/webhook\/send\?key=[a-zA-Z0-9_-]{16,128}$/,
  'wechat.thumbMediaId': /^[a-zA-Z0-9_-]{8,256}$/,
  'feishu.webhook': /^https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[a-zA-Z0-9_-]{16,128}$/,
  'feishu.signingSecret': /^[a-zA-Z0-9_-]{12,128}$/,
  'discord.webhook': /^https:\/\/discord\.com\/api\/webhooks\/[0-9]{15,22}\/[a-zA-Z0-9._-]{20,200}$/,
  'slack.webhook':
    /^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]{6,32}\/[A-Z0-9]{6,32}\/[a-zA-Z0-9_-]{12,128}$/,
  'telegram.token': /^[1-9][0-9]{4,15}:[a-zA-Z0-9_-]{24,128}$/,
  'telegram.chatId': /^(?:@[a-zA-Z0-9_]{4,32}|-?[1-9][0-9]{0,15})$/,
  'linkedin.author': /^urn:li:person:[a-zA-Z0-9_-]{1,128}$/,
  'threads.userId': /^[1-9][0-9]{0,24}$/,
  'facebook.pageId': /^[1-9][0-9]{0,24}$/,
  'bluesky.handle': /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i,
  'bluesky.appPassword': /^[a-z0-9]{4}(?:-[a-z0-9]{4}){3}$/i,
}

export function validateCredentials(id: string, credentials: Record<string, string>): void {
  const channel = getChannel(id)
  if (!channel?.fields.length) throw new Error('此渠道不支持自动发布')
  if (
    !credentials ||
    typeof credentials !== 'object' ||
    Array.isArray(credentials) ||
    Object.keys(credentials).some((key) => !channel.fields.some((field) => field.key === key))
  ) {
    throw new Error('请仅提供此渠道所需的凭据')
  }
  for (const field of channel.fields) {
    const value = credentials[field.key]
    const pattern =
      patterns[`${id}.${field.key}`] ?? (field.key === 'token' ? /^[a-zA-Z0-9._~+/%=-]{12,4096}$/ : undefined)
    if (
      !Object.hasOwn(credentials, field.key) ||
      typeof value !== 'string' ||
      value.length > 4096 ||
      !pattern?.test(value)
    ) {
      throw new Error(`请检查${channel.name}的${field.label}格式`)
    }
  }
}

export function directContentError(id: string, text: string): string | undefined {
  if (id === 'feishu' && /<\s*at\b/i.test(text)) return '飞书消息不支持 @ 提醒标签，请删除标签后重试'
  if (id === 'wechat') {
    const [title, ...lines] = text.trim().split(/\r?\n/)
    if ([...title.trim()].length > 32 || !lines.join('').trim()) {
      return '公众号文章首行请写不超过 32 字的标题，换行后填写正文'
    }
  }
}
