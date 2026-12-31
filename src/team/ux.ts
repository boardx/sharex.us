import { getChannel } from '../channels'
import type { Post } from '../shared'
import type { Staff, TeamTask } from './types'

// Editorial preview only. Estimate 18 CJK or 36 Latin characters per line, not actual browser layout.
function lines(text: string) {
  let units = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!
    units += code < 0x2e80 ? 1 : 2
    if (code > 0xffff) i++
  }
  return Math.ceil(units / 36)
}

function longestRun(text: string) {
  let count = 0,
    longest = 0,
    end = 0
  const symbol =
    /\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]*)*/gu
  for (const icon of text.matchAll(symbol)) {
    count = icon.index === end ? count + 1 : 1
    end = icon.index + icon[0].length
    longest = Math.max(longest, count)
  }
  return longest
}

function numbered(line: string) {
  if (!/\d/.test(line)) return 0
  let previous = 0,
    run = 0,
    best = 0
  for (const match of line.matchAll(/(?:^|[\s：:；;])([1-9]\d?)(?:[、）)]|\.(?!\d))/g)) {
    const n = Number(match[1])
    run = previous + 1 === n ? run + 1 : 1
    previous = n
    best = Math.max(best, run)
  }
  return best
}

function localeHint(text: string, destination?: string) {
  if (!destination) return ''
  let prefix
  try {
    prefix = new URL(destination).pathname.split('/')[1]?.split('-')[0]?.toLowerCase()
  } catch {
    return ''
  }
  if (prefix !== 'en' && prefix !== 'zh') return ''
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
  const latin = text.match(/[a-z]/gi)?.length ?? 0
  if (prefix === 'en' && han >= 12 && han * 2 > latin) return '汉字为主，链接路径标为 en'
  if (prefix === 'zh' && latin >= 24 && latin > han * 3) return '拉丁字母为主，链接路径标为 zh'
  return ''
}

function inspect(post: Post) {
  const channel = getChannel(post.channel)
  const urls = /https?:\/\/[^\s<>，。！？、]+/gi
  const links = Number(Boolean(post.destination)) + (post.content.match(urls)?.length ?? 0)
  const text = post.content.replace(urls, ' ').trim()
  const rows = text.split(/\r?\n/)
  const first = rows[0].split(/[。！？!?]|\.(?:\s|$)/)[0]
  const vague =
    /(?:^|[\n。！？.!?])[ \t]*(?:请?点(?:击)?这里|详情见链接|点击链接|click here|read more)[\s！!.。:：👇]*$/iu
  const direct =
    /(?:点击|点开|戳)(?:下方|下面|正文|文末|这个)?(?:的)?链接|(?:tap|click) (?:the )?link (?:below|in (?:the )?(?:post|caption))/i
  return {
    post,
    channel: channel?.name ?? '草稿',
    lead: lines(first),
    wall: rows.reduce((n, line) => Math.max(n, lines(line)), 0),
    list: rows.reduce((n, line) => Math.max(n, numbered(line)), 0),
    tags: text.match(/^(?:#[\p{L}\p{N}_]+\s*)+/u)?.[0].match(/#/g)?.length ?? 0,
    icons: longestRun(text),
    vague: links > 0 && vague.test(text),
    links,
    restricted: channel?.linkPolicy === 'restricted' && direct.test(text),
    qr:
      !links &&
      /扫码|扫(?:描)?二维码|scan (?:the )?qr/i.test(text) &&
      !/长按|相册|主页|私信|long[- ]press|bio/i.test(text),
    locale: localeHint(text, post.destination),
  }
}

type Preview = ReturnType<typeof inspect>

export const ux: Staff = {
  id: 'ux',
  name: 'UI/UX 设计师',
  mission: '从手机首屏到落地页，检查读者能否顺利完成下一步。',
  run(state) {
    const drafts = state.posts.filter((p) => p.status === 'draft').map(inspect)
    function check(
      id: number,
      title: string,
      metric: string,
      score: (p: Preview) => number,
      detail: (p: Preview) => string,
      next: string,
      priority: 1 | 2,
    ): TeamTask {
      let target: Preview | undefined
      let count = 0
      for (const item of drafts) {
        if (score(item) <= 0) continue
        count++
        if (!target || score(item) > score(target)) target = item
      }
      const editable = target && state.billing?.access !== false
      return {
        id,
        title,
        metric,
        next,
        priority: editable ? priority : 0,
        evidence: !drafts.length
          ? '暂无草稿可检查'
          : target
            ? `${count}/${drafts.length} 份草稿需复核 · ${target.channel} · ${detail(target)}`
            : `已检查 ${drafts.length} 份草稿，未发现此情况`,
        ...(editable && target ? { action: 'post', postId: target.post.id } : { action: 'calendar' }),
      }
    }
    return [
      check(
        161,
        '首屏先给结论',
        '首句估算行数',
        (p) => p.lead - 3,
        (p) => `首句约 ${p.lead} 行，每行按 18 个汉字估算`,
        '把读者关心的结果放进前三行。背景材料另起一句。',
        2,
      ),
      check(
        162,
        '拆开大段正文',
        '最长段估算行数',
        (p) => p.wall - 8,
        (p) => `单段约 ${p.wall} 行，每行按 18 个汉字估算`,
        '在话题转换处换行，每段只解释一个要点，再用手机预览。',
        2,
      ),
      check(
        163,
        '把操作步骤分行',
        '同一行连续编号数',
        (p) => p.list - 2,
        (p) => `一行放了 ${p.list} 个连续编号`,
        '每步单独成行，序号后先写动作，方便读者边看边做。',
        1,
      ),
      check(
        164,
        '将话题标签移到文末',
        '起始话题标签数',
        (p) => p.tags - 1,
        (p) => `开头有 ${p.tags} 个话题标签`,
        '先写一行与读者有关的内容，把必要的话题标签移到末尾。',
        1,
      ),
      check(
        165,
        '减轻屏幕朗读负担',
        '连续表情数',
        (p) => p.icons - 2,
        (p) => `连续出现 ${p.icons} 个表情`,
        '保留一个提示图标，重要信息同时用文字表达。',
        1,
      ),
      check(
        166,
        '写清点击后得到什么',
        '含糊链接提示数',
        (p) => +p.vague,
        () => '结尾只给了通用点击提示',
        '把“点这里”改成实际结果，例如“查看可预约的时间”，再核对目标页。',
        2,
      ),
      check(
        167,
        '减少竞争入口',
        '单稿链接数',
        (p) => p.links - 1,
        (p) => `${p.post.destination ? '含附加追踪链接' : '正文'}共计 ${p.links} 个入口`,
        '检查正文网址和自动追加的链接。重复的只留追踪入口，辅助资料可放在落地页。',
        2,
      ),
      check(
        168,
        '核对平台点击路径',
        '受限渠道直点提示数',
        (p) => +p.restricted,
        () => '文案要求直点链接，渠道可能限制外链',
        '在平台预览测试链接。若正文不可点击，改用获准的主页或挂载入口并写明路径。',
        2,
      ),
      check(
        169,
        '给扫码读者同机入口',
        '扫码备选缺失数',
        (p) => +p.qr,
        () => '未识别到同机备选路径',
        '在手机上试走一遍流程。若平台支持，补充长按识别或从相册打开的步骤。',
        1,
      ),
      check(
        170,
        '核对落地页语言',
        '跨语言路径提示数',
        (p) => +!!p.locale,
        (p) => p.locale,
        '仅依据网址路径提示。请预览实际页面，必要时改用与读者语言一致的版本。',
        1,
      ),
    ]
  },
}
