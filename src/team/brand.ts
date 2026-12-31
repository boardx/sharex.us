import { day, type Post } from '../shared'
import type { Staff, TeamTask } from './types'

type Copy = { p: Post; text: string }
type Hint = [RegExp, string, string]
const jargon: Hint[] = [
  [/赋能/, '赋能', '帮助谁完成哪一步'],
  [/抓手/, '抓手', '具体方法'],
  [/打通闭环/, '打通闭环', '从哪一步到哪一步'],
  [/\bleverage\b/i, 'leverage', 'use'],
  [/\bsynergize\b/i, 'synergize', 'work together'],
]
const concise: Hint[] = [
  [/进行复盘/, '进行复盘', '复盘'],
  [/在此期间内/, '在此期间内', '期间'],
  [/有关于/, '有关于', '关于'],
  [/\bin order to\b/i, 'in order to', 'to'],
  [/\bdue to the fact that\b/i, 'due to the fact that', 'because'],
  [/\bat this point in time\b/i, 'at this point in time', 'now'],
]
function hint(rows: Copy[], options: Hint[]) {
  const hits = rows.filter(({ text }) => options.some(([re]) => re.test(text)))
  const pair = options.find(([re]) => hits[0] && re.test(hits[0].text))
  return { hits, edit: pair ? `把「${pair[1]}」改成「${pair[2]}」，读一遍确认原意没变。` : '' }
}
function promises(text: string) {
  const positive = text.replace(
    /(?:不|无法|难以)(?:能|会)?保证|\b(?:no|never|not|cannot|can't|don't)\s+guarantee[d]?\b/gi,
    '',
  )
  return /(?:保证|必定|一定能|100%)(?:让你|实现|会)?(?:翻倍|获客|盈利|赚钱|增长|增收|成交)|\bguaranteed?\s+(?:sales|growth|income|profits?|results|leads)\b/i.test(
    positive,
  )
}
function unqualified(text: string) {
  return text
    .split(/[。!?！？\n]|\.\s+/u)
    .some(
      (s) =>
        /(?:提升|增长|提高|降低|减少|节省|缩短|\b(?:grew|rose|increased|reduced|saved|cut|boosted|up|down)\b)\s*(?:by\s+|了|达)?\d+(?:\.\d+)?\s*[%倍]/i.test(
          s,
        ) &&
        !/(?:样本|实测|数据来源|例如|假设|目标|预计|\bn\s*=\s*\d|\b(?:sample|source|target|example|estimate)\b)/i.test(
          s,
        ),
    )
}
function trial(text: string) {
  const match = text.match(
    /(?:免费|免卡)?试用(?:期|时长)?\s*(\d{1,3})\s*天|(\d{1,3})\s*天(?:免费|免卡)?试用|\b(\d{1,3})[- ]days? (?:free )?trial\b|\btrial (?:for )?(\d{1,3}) days?\b/i,
  )
  return match?.slice(1).find(Boolean)
}
function speaker(text: string) {
  const author = text.replace(/「[^」\n]*」|“[^”\n]*”|"[^"\n]*"/g, '')
  return (
    /我(?!们)|\b(?:I|my|me|mine)\b/i.test(author) &&
    /我们|\b(?:we|our|us|ours)\b/i.test(author.replace(/\bUS\b/g, ''))
  )
}
function opening(text: string) {
  const phrase = text
    .split(/[。！？?!\n]|\.\s/, 1)[0]
    .replace(/[\p{P}\p{Z}]/gu, '')
    .toLowerCase()
  return phrase.length >= (/[\p{Script=Han}]/u.test(phrase) ? 10 : 24) ? phrase : ''
}

// A finding links back to editable or scheduled copy. Prior delivery provides context only.
export const brand: Staff = {
  id: 'brand',
  name: '品牌负责人',
  mission: '逐篇核对中英文文案中的承诺、名称和语气。',
  run(state, now) {
    const queued = (p: Post) => p.status === 'draft' || p.status === 'scheduled' || p.status === 'manual'
    const soon = (p: Post) => p.status === 'scheduled' && p.due <= now + day
    const rows = state.posts
      .filter(
        (p) => queued(p) || (['sent', 'done'].includes(p.status) && p.due >= now - 30 * day && p.due <= now),
      )
      .map((p) => ({ p, text: p.content.normalize('NFKC').replace(/https?:\/\/[^\s，。！？]+/giu, ' ') }))
    const pending = rows
      .filter(({ p }) => queued(p))
      .sort((a, b) => Number(soon(b.p)) - Number(soon(a.p)) || a.p.due - b.p.due)
    const terms = new Map<string, Map<string, Set<string>>>()
    const offers = new Map<string, Map<string, Set<string>>>()
    const openings = new Map<string, number>()
    const group = (p: Post) => JSON.stringify([p.campaign, p.destination || ''])
    const lead = ({ p, text }: Copy) => p.channel + ' ' + opening(text)
    function collect(index: Map<string, Map<string, Set<string>>>, key: string, name: string, value: string) {
      const values = index.get(key) ?? new Map<string, Set<string>>()
      const set = values.get(name) ?? new Set<string>()
      set.add(value)
      values.set(name, set)
      index.set(key, values)
    }
    for (const row of rows) {
      const { p, text } = row
      const opener = lead(row)
      if (opener.length > p.channel.length + 1) openings.set(opener, (openings.get(opener) ?? 0) + 1)
      if (!p.campaign) continue
      const days = trial(text)
      if (days) collect(offers, group(p), p.channel, days)
      for (const word of text.match(/\b[a-zA-Z]{4,24}\b/g) ?? []) {
        if (/[a-z][A-Z]/.test(word)) collect(terms, p.campaign, word.toLowerCase(), word)
      }
    }
    // Only retain spelling variants of product-like names, not the full workspace vocabulary.
    for (const { p, text } of rows) {
      const names = p.campaign && terms.get(p.campaign)
      if (!names) continue
      for (const word of text.match(/\b[a-zA-Z]{4,24}\b/g) ?? []) {
        names.get(word.toLowerCase())?.add(word)
      }
    }
    let daysPair = ''
    const mismatched = pending.filter(({ p, text }) => {
      const current = trial(text)
      const all = offers.get(group(p))
      if (!current || !all) return false
      for (const [channel, days] of all) {
        if (channel === p.channel) continue
        const other = [...days].find((n) => n !== current)
        if (other) {
          daysPair ||= `${current} 天与 ${other} 天`
          return true
        }
      }
      return false
    })
    let termPair = ''
    const casing = pending.filter(({ p, text }) => {
      if (!p.campaign) return false
      const names = terms.get(p.campaign)
      if (!names) return false
      for (const word of text.match(/\b[a-zA-Z]{4,24}\b/g) ?? []) {
        const namesakes = names.get(word.toLowerCase())
        if (!namesakes || namesakes.size < 2) continue
        const [branded, alternate] = namesakes
        termPair ||= branded + ' / ' + alternate
        return true
      }
      return false
    })
    const style = state.profile?.brand?.trim() || state.routine?.brief.brand || ''
    const restrained = /克制|严肃|正式|\b(?:formal|restrained)\b/i.test(style)
    const noEmoji = /(?:不要|无|不使用|禁用|避免|no |avoid |without )(?:表情|emoji)/i.test(style)
    const styleHits = pending.filter(
      ({ text }) =>
        (restrained && /!{2,}/.test(text)) || (noEmoji && /\p{Extended_Pictographic}/u.test(text)),
    )
    const buzz = hint(pending, jargon),
      short = hint(pending, concise)
    function review(
      id: number,
      title: string,
      metric: string,
      hits: Copy[],
      severity: 1 | 2,
      reason: string,
      next: string,
    ): TeamTask {
      const p = hits[0]?.p
      return {
        id,
        title,
        metric,
        evidence: p
          ? `${pending.length} 篇待发稿中 ${hits.length} 篇${reason}`
          : `${pending.length} 篇待发稿中，当前规则命中 0 篇`,
        priority: !p ? 0 : severity === 2 && soon(p) ? 3 : severity,
        next: p
          ? next
          : pending.length
            ? '发布前由作者核对原意和原始资料。'
            : '有新文案时再检查，先起草一篇。',
        ...(p ? { action: 'post', postId: p.id } : { action: 'compose' }),
      }
    }
    return [
      review(
        121,
        '核对绝对效果承诺',
        '承诺风险稿数',
        pending.filter(({ text }) => promises(text)),
        2,
        '含确定性结果措辞',
        '删除保证收益的说法，换成用户可以实际验证的一步。',
      ),
      review(
        122,
        '补全增长数字依据',
        '缺少样本说明的稿数',
        pending.filter(({ text }) => unqualified(text)),
        2,
        '提到增减幅度，同句未见样本说明',
        '补充时间窗、分母和数据来源。无法核实就删去增减幅度。',
      ),
      review(
        123,
        '核对跨渠道试用期',
        '试用期有分歧的稿数',
        mismatched,
        2,
        `与同活动同落地页的其他渠道有差异，${daysPair}`,
        '按当前套餐核对试用期。若为不同优惠，请写明各自适用对象。',
      ),
      review(
        124,
        '统一产品名大小写',
        '混用拼写的稿数',
        casing,
        1,
        `在同活动中有大小写差异，${termPair}`,
        '先查产品页上的官方拼写，再逐一更正同一活动里的名称。',
      ),
      review(
        125,
        '填好双语模板空位',
        '残留占位稿数',
        pending.filter(({ text }) =>
          /\{\{[^{}\n]{1,60}\}\}|[\[【](?:产品名(?:称)?|公司名|填写[^\]\n]{1,20}|链接|your (?:brand|product|company|link)|insert [^\]\n]{1,30})[\]】]|\bTODO\b/i.test(
            text,
          ),
        ),
        2,
        '仍有疑似模板标记',
        '用正式名称和核准的事实填入空位，删掉编辑备注。',
      ),
      review(
        126,
        '改写重复首句',
        '同渠道重复开头稿数',
        pending.filter((row) => (openings.get(lead(row)) ?? 0) > 1),
        1,
        '与同渠道待发稿或近 30 天交付稿首句重复',
        '换成读者的具体问题或工作场景开头，保留原文事实。',
      ),
      review(127, '把行话改成动作', '含抽象术语的稿数', buzz.hits, 1, '含可替换的抽象词', buzz.edit),
      review(
        128,
        '落实品牌语气约定',
        '与语气约定冲突的稿数',
        styleHits,
        1,
        '与语气约定可能不符',
        noEmoji && styleHits[0] && /\p{Extended_Pictographic}/u.test(styleHits[0].text)
          ? '按品牌要求移除表情，用一句具体细节表达情绪。'
          : '按克制语气把连续感叹号改成句号。',
      ),
      review(129, '精简双语冗长表达', '可压缩表达稿数', short.hits, 1, '包含冗长表达', short.edit),
      review(
        130,
        '核对作者叙述人称',
        '混用人称稿数',
        pending.filter(({ text }) => speaker(text)),
        1,
        '在引语外同时用个人和团队口吻',
        '个人经历用「我」或 I，团队立场用「我们」或 we。切换时交代说话者。',
      ),
    ]
  },
}
