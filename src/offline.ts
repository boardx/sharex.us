import { getChannel } from './channels'

export type Brief = {
  prompt: string
  channels: string[]
  tone: string
  language: 'auto' | 'zh' | 'en'
  brand: string
  campaign?: string
  destination?: string
  audience?: string
  goal?: string
}

export type Generation = {
  variants: Record<string, string>
  source: 'ai' | 'template'
  note: string
}

export function targetsFor(brief: Brief) {
  const { channels } = brief
  if (!brief.prompt.trim()) throw new Error('请填写创作主题或原文')
  if (!['auto', 'zh', 'en'].includes(brief.language)) throw new Error('不支持该语言')
  if (
    !Array.isArray(channels) ||
    !channels.length ||
    channels.length > 6 ||
    new Set(channels).size !== channels.length
  ) {
    throw new Error('请选择 1 至 6 个不同的平台')
  }
  return channels.map((id) => {
    const channel = getChannel(id)
    if (!channel) throw new Error('不支持该平台')
    const { name, region, limit } = channel
    const language = brief.language === 'auto' ? (region === 'cn' ? 'zh' : 'en') : brief.language
    return {
      id,
      name,
      limit: brief.destination ? limit - ('\n\nhttps://sharex.us/r/'.length + 36) : limit,
      language,
    }
  })
}

// Preserve the source language in local mode. Never present a template as a translation.
function adapt(brief: Brief, id: string) {
  const original = brief.prompt.trim().replace(/\r\n?/g, '\n')
  const zh = /\p{Script=Han}/u.test(original)
  const casual = /轻松|活泼|有趣|亲切|casual|playful|fun/i.test(brief.tone)
  const lines = original.split(/\n+|(?<=[。！？])\s*|(?<=[.!?])\s+/u).filter(Boolean)
  const [lead = original, ...details] = lines
  const split = details.length ? lead + '\n\n' + details.join('\n') : original
  const ask = (question: string) => (/[?？]$/.test(original) ? split : split + '\n\n' + question)

  switch (id) {
    case 'xiaohongshu':
      return (casual ? '✨ ' : '') + ask(zh ? '你最想先了解哪一点？' : 'What would you try first?')
    case 'linkedin':
      return ask(zh ? '这对你所在的团队意味着什么？' : 'How would this fit into your team’s workflow?')
    case 'instagram':
    case 'pinterest':
      return ask(zh ? '哪个细节最吸引你？' : 'Which detail caught your eye?')
    case 'tiktok':
    case 'douyin':
    case 'kuaishou':
      return ask(zh ? '下一条想看什么？' : 'What should we cover next?')
    case 'youtube':
    case 'bilibili':
      return ask(zh ? '希望下期展开聊哪一段？' : 'Which part deserves a deeper look?')
    case 'threads':
    case 'bluesky':
    case 'weibo':
      return ask(zh ? '你怎么看？' : 'What’s your take?')
    case 'wecom':
    case 'feishu':
    case 'dingtalk':
    case 'slack':
    case 'discord':
    case 'telegram':
      return [lead, ...details.map((line) => '• ' + line)].join('\n')
    case 'x':
      return original.replace(/\s+/g, ' ')
    default:
      return split
  }
}

// Catalog limits are Unicode code points. Avoid publishing half a link or amount.
function excerpt(text: string, limit: number) {
  const chars = Array.from(text)
  if (chars.length <= limit) return text
  const start = chars.slice(0, limit - 1).join('')
  const safe = start.replace(/(?:https?:\/\/|www\.)[^\s，。！？]*$|[\d.,¥$%]+$/iu, '').trimEnd()
  return safe + '…'
}

export function offline(brief: Brief): Generation {
  const shortened: string[] = []
  const variants = Object.fromEntries(
    targetsFor(brief).map(({ id, name, limit }) => {
      const draft = adapt(brief, id)
      const text = excerpt(draft, limit)
      if (text !== draft) shortened.push(name)
      return [id, text]
    }),
  )
  const warning = shortened.length ? shortened.join('、') + '的文案已截短。' : ''
  return { variants, source: 'template', note: '本地模板保留原文语言。' + warning + '请编辑并核对后发布。' }
}
