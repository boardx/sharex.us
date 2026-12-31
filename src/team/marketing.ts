import { getChannel } from '../channels'
import { day, type Post } from '../shared'
import type { Staff } from './types'

const video = new Set(['tiktok', 'douyin', 'bilibili', 'youtube', 'kuaishou'])
const campaign = (p: Post) => p.campaign?.trim() || ''
const platform = (p: Post) => getChannel(p.channel)?.name || '该渠道'
const text = (p: Post) => p.content.replace(/https?:\/\/[^\s，。！？]+/giu, ' ').trim()
const clip = (s: string, n = 15) => Array.from(s.replace(/\s+/g, ' ')).slice(0, n).join('')
const label = (p: Post) => clip(campaign(p)) || platform(p)
const launch = (p: Post) =>
  /首发|上线|新品发布|正式推出|\b(?:launch(?:es|ing|ed)?|now available)\b/i.test(text(p))
function group(posts: Post[], key: (p: Post) => string) {
  const buckets = new Map<string, Post[]>()
  for (const p of posts) {
    const name = key(p)
    if (!name) continue
    const list = buckets.get(name) ?? []
    list.push(p)
    buckets.set(name, list)
  }
  return [...buckets.values()]
}
function adapt(p: Post) {
  switch (p.channel) {
    case 'xiaohongshu':
      return '按小红书的收藏场景，改成痛点标题和实用清单。'
    case 'linkedin':
      return '给 LinkedIn 补上团队工作场景，开头点明一个业务影响。'
    case 'x':
      return '给 X 保留一个清晰观点，去掉背景铺垫。'
    case 'wechat':
      return '给公众号加上独立标题，正文拆成步骤。'
    case 'zhihu':
      return '按知乎问答改写，先直接回答，再展示推理过程。'
    default:
      return video.has(p.channel)
        ? `给${platform(p)}写镜头提示和口播稿。`
        : `针对${platform(p)}的读者重写开头，保留相同的产品事实。`
  }
}
function key(p: Post) {
  const content = text(p).normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()
  return campaign(p) && content.length >= 12 ? JSON.stringify([campaign(p), content]) : ''
}
type Gap = { p: Post; typical: number; idle: number }
function cadence(rows: Post[], now: number): Gap | undefined {
  // Rows are in descending planning time. Collapse posts with the exact same timestamp.
  const times = [...new Set(rows.map((p) => p.due))]
  if (times.length < 4) return
  const gaps = times
    .slice(1)
    .map((time, i) => (times[i] - time) / day)
    .sort((a, b) => a - b)
  const mid = Math.floor(gaps.length / 2)
  const typical = (gaps[mid] + gaps[Math.floor((gaps.length - 1) / 2)]) / 2
  const idle = (now - times[0]) / day
  if (idle >= Math.max(3, typical * 2)) return { p: rows[0], typical, idle }
}

export const marketing: Staff = {
  id: 'marketing',
  name: '市场经理',
  mission: '按活动安排预热、首发与跟进，选出适合各渠道的下一篇内容。',
  run(state, now) {
    // All time windows use planned dates. No assumption about actual publication or follower counts.
    const published = state.posts
      .filter((p) => ['done', 'sent'].includes(p.status) && p.due <= now && p.due >= now - 30 * day)
      .sort((a, b) => b.due - a.due)
    const schedule = state.posts
      .filter((p) => p.status === 'scheduled' && p.due >= now)
      .sort((a, b) => a.due - b.due)
    const drafts = state.posts.filter((p) => p.status === 'draft' || p.status === 'manual')
    const current = [...published, ...schedule, ...drafts]
    const campaigns = group(current, campaign)
    const history = new Set(published)
    const future = new Set(schedule)
    // Index matching material once even when every post belongs to one campaign.
    const lastFaq = new Map<string, number>()
    const lastFollow = new Map<string, number>()
    for (const p of current) {
      const name = campaign(p)
      if (!name) continue
      if (/答疑|常见问题|\bFAQ\b|\bQ&A\b/i.test(text(p))) {
        const at = history.has(p) ? p.due : Infinity
        lastFaq.set(name, Math.max(at, lastFaq.get(name) ?? -Infinity))
      }
      const at = history.has(p) || future.has(p) ? p.due : Infinity
      lastFollow.set(name, Math.max(at, lastFollow.get(name) ?? -Infinity))
    }
    const runway = schedule.filter(
      (p) =>
        campaign(p) &&
        launch(p) &&
        p.due >= now + 2 * day &&
        p.due <= now + 7 * day &&
        !current.some(
          (other) =>
            other !== p &&
            campaign(other) === campaign(p) &&
            other.due >= p.due - 7 * day &&
            other.due <= p.due - day,
        ),
    )
    const first = runway[0]
    const regional =
      state.profile?.segment === 'crossborder'
        ? campaigns.filter((group) => {
            const regions = new Set(group.map((p) => getChannel(p.channel)?.region).filter(Boolean))
            return regions.size === 1
          })
        : []
    const regionalPost = regional[0]?.find((p) => getChannel(p.channel))
    const language = regionalPost && getChannel(regionalPost.channel)?.region === 'cn' ? '英文' : '中文'
    const questions = published.filter(
      (p) => campaign(p) && /[?？]/.test(text(p)) && (lastFaq.get(campaign(p)) ?? -Infinity) < p.due,
    )
    const question = questions[0]
    const questionText = question
      ? text(question)
          .split(/[?？]/, 1)[0]
          .trim()
          .split(/[。！!\n]|\.\s+/)
          .at(-1)
      : ''
    const promo = published.filter((p) =>
      /折扣|促销|限时|立即购买|优惠码|\b(?:buy now|promo|discount|limited offer|sale)\b/i.test(text(p)),
    )
    const percent = published.length ? Math.round((promo.length / published.length) * 100) : 0
    const last = new Map<string, number>()
    const collisions = schedule.flatMap((p) => {
      const prev = last.get(p.channel)
      last.set(p.channel, p.due)
      return prev !== undefined && p.due - prev < 90 * 60000
        ? [{ p, minutes: Math.floor((p.due - prev) / 60000) }]
        : []
    })
    const near = collisions[0]
    const gaps = group(published, (p) => p.channel)
      .filter((rows) => !last.has(rows[0].channel))
      .map((rows) => cadence(rows, now))
      .filter((g) => g !== undefined)
      .sort((a, b) => b.idle / b.typical - a.idle / a.typical)
    const gap = gaps[0]
    const withVideo = new Set(current.filter((p) => video.has(p.channel)).map(campaign))
    const source = published
      .filter((p) => campaign(p) && !withVideo.has(campaign(p)) && (p.clicks ?? 0) >= 10)
      .sort((a, b) => (b.clicks ?? 0) - (a.clicks ?? 0))[0]
    const repeats = group(current, key)
      .filter((rows) => new Set(rows.map((p) => p.channel)).size > 1)
      .map((rows) => rows.find((p) => future.has(p)) || rows.find((p) => !history.has(p)))
      .filter((p) => p !== undefined)
    const repeat = repeats[0]
    const follow = published.filter(
      (p) =>
        campaign(p) &&
        launch(p) &&
        p.due <= now - 2 * day &&
        p.due >= now - 7 * day &&
        (lastFollow.get(campaign(p)) ?? -Infinity) < p.due + day,
    )
    const after = follow[0]
    const five = published.slice(0, 5)
    const invites = five.filter((p) =>
      /留言|评论区|投票|你会|你更|回复|\b(?:reply|vote|comment|what do you|would you|share your)\b/i.test(
        text(p),
      ),
    )
    return [
      {
        id: 131,
        title: '给上线活动留出预热',
        metric: '未来 2 至 7 天缺少预热的上线帖',
        evidence: first
          ? `${runway.length} 篇上线帖缺少提前 1 至 7 天的同活动稿件，先看「${label(first)}」。`
          : '暂未发现未来 2 至 7 天有上线预热缺口。',
        priority: first ? 2 : 0,
        next: '在首发前留一个独立日期，只讲要解决的问题，发布日再展示做法。',
        action: 'compose',
        draft: `为「${first ? label(first) : '新活动'}」写预热稿，描述一个受众正在经历的问题。不要预告未经确认的功能、日期或折扣。`,
      },
      {
        id: 132,
        title: '补齐出海活动的渠道',
        metric: '单一区域覆盖的出海活动数',
        evidence: regionalPost
          ? `${regional.length} 个出海活动只覆盖一个区域，「${label(regionalPost)}」可测试${language}版。`
          : '未识别到只覆盖一个区域的出海活动。',
        priority: regionalPost ? 1 : 0,
        next: `挑一个${language}渠道测试当地场景，提前确认产品可在当地使用。`,
        action: 'compose',
        draft: `给「${regionalPost ? label(regionalPost) : '出海活动'}」准备${language}版。用当地读者熟悉的日常任务开头，保留原产品规格，不自行换算价格。`,
      },
      {
        id: 133,
        title: '从旧帖问题延伸答疑',
        metric: '未匹配后续答疑稿的提问帖数',
        evidence: question
          ? `近 30 天交付帖中有 ${questions.length} 篇提问可扩写，先看「${label(question)}」。`
          : '近 30 天未发现需扩写的活动提问。',
        priority: question ? 1 : 0,
        next: '从原帖选一个真实问题，补充适用条件和可重复的解法。',
        action: 'compose',
        draft: `以原帖问题「${questionText ? clip(questionText, 120) : '读者的问题'}」为题写答疑。先给最短答案，再给一个可自查的步骤。缺少资料时列出待核对点。`,
      },
      {
        id: 134,
        title: '平衡促销与教学选题',
        metric: '近 30 天促销关键词命中率',
        evidence: published.length
          ? `${published.length} 篇交付稿中 ${promo.length} 篇含促销词，占 ${percent}%。`
          : '近 30 天没有已交付稿件。',
        priority: published.length >= 4 && promo.length * 3 >= published.length * 2 ? 2 : 0,
        next: '当至少四篇中有三分之二涉及促销时，下一篇安排独立教程。',
        action: 'compose',
        draft: '给新手写一份可独立完成的小教程，说明准备、操作与检查结果的方法。删去促销措辞。',
      },
      {
        id: 135,
        title: '错开同渠道密集排期',
        metric: '相邻排期不足 90 分钟的次数',
        evidence: near
          ? `${collisions.length} 对排期较密，${platform(near.p)}有两篇相隔 ${near.minutes} 分钟。`
          : `共 ${schedule.length} 篇未来排期，未发现同渠道相邻不足 90 分钟。`,
        priority: near ? 2 : 0,
        next: '核对是否为连载。若两篇各自独立，把后一篇调整到其他时段。',
        ...(near ? { action: 'post' as const, postId: near.p.id } : { action: 'calendar' as const }),
      },
      {
        id: 136,
        title: '按原有频率发现断更',
        metric: '超过两倍历史间隔且无排期的渠道',
        evidence: gap
          ? `${platform(gap.p)}近 30 天排期间隔中位数 ${+gap.typical.toFixed(2)} 天，距最近交付计划日 ${+gap.idle.toFixed(1)} 天。`
          : '没有同时满足四个已交付时点、间隔偏长和无排期的渠道。',
        priority: gap ? 2 : 0,
        next: '翻看这个渠道的历史栏目，确认是否需要补排一次固定更新。',
        action: 'calendar',
      },
      {
        id: 137,
        title: '从点击选短视频题材',
        metric: '未拍视频的活动中单帖最高点击',
        evidence: source
          ? `近 30 天「${label(source)}」在${platform(source)}的单帖累计 ${source.clicks} 次点击，活动未见视频渠道稿。`
          : '未见达到 10 次点击且缺少视频渠道稿的同活动选题。',
        priority: source ? 1 : 0,
        next: '把高点击选题改编成镜头和口播，拍摄完成后在视频平台手动发布。',
        action: 'compose',
        draft: `将图文改成短视频拍摄提纲，按问题、操作演示和结果核验设计口播与镜头。只使用已确认的事实。参考原文「${source ? clip(text(source), 140) : '待补充'}」。`,
      },
      {
        id: 138,
        title: '改编跨平台同稿',
        metric: '多渠道同稿且仍可调整的活动稿组',
        evidence: repeat
          ? `${repeats.length} 组跨平台文案去除链接后相同，先改${platform(repeat)}的版本。`
          : '同一活动中未发现待发的跨渠道同稿。',
        priority: repeat ? 1 : 0,
        next: repeat ? adapt(repeat) : '每个平台保留独立的开场和表达形式。',
        ...(repeat ? { action: 'post' as const, postId: repeat.id } : { action: 'calendar' as const }),
      },
      {
        id: 139,
        title: '跟进已发布的新品',
        metric: '上线后 2 至 7 天缺少后续稿的帖子',
        evidence: after
          ? `${follow.length} 篇上线帖未见后续稿，「${label(after)}」距计划日 ${Math.floor((now - after.due) / day)} 天。`
          : '当前跟进窗口未发现缺少后续稿的上线帖。',
        priority: after ? 2 : 0,
        next: '在发布后第一周补一个新手实际操作示例，沿用首发活动名。',
        action: 'compose',
        draft: `为「${after ? label(after) : '新品'}」写首发后跟进稿，展示第一次使用时的一项任务和完成标志，不虚构用户评价。`,
      },
      {
        id: 140,
        title: '用投票邀请读者参与',
        metric: '最近五篇的回应邀请次数',
        evidence: `近 30 天最近 ${five.length} 篇交付稿中，${invites.length} 篇匹配留言或投票邀请词。`,
        priority: five.length === 5 && !invites.length ? 1 : 0,
        next: '将下一篇改成两个选项的提问，用读者回复选择下一期题目。',
        action: 'compose',
        draft: '围绕受众经常面临的选择写一条投票帖。给出两个可对比的选项，邀请读者补充自己的理由。',
      },
    ]
  },
}
