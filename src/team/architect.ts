import { offline } from '../offline'
import { getChannel } from '../channels'
import { day } from '../shared'
import type { Staff } from './types'

// Local hints only. Never put a source excerpt, credential value or key name into a finding.
export const looksPrivate =
  /\b(?:Bearer\s+[a-z0-9._~-]{16,}|(?:[sr]k_(?:live|test)_|whsec_|sx_|sxa_|sk-)[a-z0-9_-]{16,}|(?:api[_-]?key|access_token|client_secret)["']?\s*[:=]\s*["']?[a-z0-9._/~%+-]{12,})|https:\/\/(?:hooks\.slack\.com\/services|discord\.com\/api\/webhooks|open\.feishu\.cn\/open-apis\/bot\/v2\/hook|qyapi\.weixin\.qq\.com\/cgi-bin\/webhook)\//iu
const hasSecret = (data?: object | null) =>
  !!data && Object.values(data).some((v) => typeof v === 'string' && looksPrivate.test(v))
const reviewDays = 3
const rotationDays = 90

export const architect: Staff = {
  id: 'architect',
  name: 'AI 技术架构师',
  mission: '检查模型输入、起草任务和外部 Agent 的访问权限。',
  run({ profile, routine, keys = [], posts, billing }, now) {
    const brief = routine?.brief ?? profile
    const missing = [
      brief?.prompt?.trim() ? '' : '事实原文',
      brief?.audience?.trim() ? '' : '受众',
      brief?.goal?.trim() ? '' : '行动目标',
    ].filter(Boolean)
    const drafts = posts.filter((p) => p.status === 'draft')
    const privateDrafts = drafts.filter(
      (p) => looksPrivate.test(p.content) || looksPrivate.test(p.destination ?? ''),
    )
    const privateRoutine = hasSecret(routine?.brief)
    const privateProfile = hasSecret(profile)
    const privateTarget = !privateRoutine && !privateProfile && privateDrafts[0]
    const privateLocation = privateRoutine ? '周期简报' : privateProfile ? '工作区档案' : ''
    const last = routine?.last_result ?? ''
    const fallback = last.includes('本地模板')
    const delayed = routine && now - routine.next_run >= 5 * 60_000
    const paused = billing?.access === false
    const oldDrafts = drafts
      .filter((p) => now - p.updated >= reviewDays * day)
      .sort((a, b) => a.updated - b.updated)
    // This is the same deterministic formatter used when the model cannot return a safe result.
    const clipped: string[] = []
    let invalid = false
    if (routine) {
      for (const channel of routine.brief.channels) {
        const info = getChannel(channel)
        if (!info || !routine.brief.prompt.trim() || !['zh', 'en', 'auto'].includes(routine.brief.language)) {
          invalid = true
        } else if (offline({ ...routine.brief, channels: [channel] }).note.includes('已截短'))
          clipped.push(info.name)
      }
    }
    const wantsAgent = profile?.segment === 'agent' || billing?.plan === 'Agent' || keys.length > 0
    const hasDraft = keys.some((k) => k.scope === 'draft')
    const full = keys.length >= 20
    const duplicates =
      keys.length -
      new Set(keys.map((k) => k.scope + '/' + k.name.normalize('NFKC').trim().toLowerCase())).size
    const aged = keys.filter((k) => now - k.created >= rotationDays * day)
    return [
      {
        id: 141,
        title: '补全 AI 简报',
        metric: '简报完整度',
        evidence: (routine ? '周期计划' : '工作区') + '已填写 ' + (3 - missing.length) + ' / 3 项',
        priority: missing.length ? (brief ? 2 : 1) : 0,
        next: missing.length
          ? '补充' + missing.join('、') + '，把写作要求与可引用的事实分开。'
          : '再次生成前确认简报中的事实仍有效。',
        action: routine ? 'routine' : 'compose',
      },
      {
        id: 142,
        title: '检查疑似凭据',
        metric: '敏感输入提示数',
        evidence:
          (privateLocation ? privateLocation + '含疑似凭据' : '简报未命中常见凭据格式') +
          '，另有 ' +
          privateDrafts.length +
          ' 份草稿命中',
        priority: privateLocation || privateTarget ? 3 : 0,
        next:
          privateLocation || privateTarget
            ? (privateRoutine ? '暂停周期计划，' : privateProfile ? '先编辑工作区档案，' : '') +
              '删除疑似凭据再生成或送审。若确已泄露，请立即轮换。'
            : '输入原文前移除密钥、访问令牌和内部链接。',
        ...(privateTarget
          ? { action: 'post', postId: privateTarget.id }
          : { action: privateRoutine ? 'routine' : 'compose' }),
      },
      {
        id: 143,
        title: '预检模板截断',
        metric: '降级时超长渠道数',
        evidence: invalid
          ? '当前周期简报不再满足生成要求'
          : routine
            ? '按当前简报模拟，本地模板会截短 ' +
              clipped.length +
              ' / ' +
              routine.brief.channels.length +
              ' 个渠道'
            : '尚未设置周期简报',
        priority: invalid || clipped.length ? 2 : 0,
        next: invalid
          ? '检查周期简报原文并重新选择目标语言和可用渠道。'
          : clipped.length
            ? '缩短周期原文，优先检查 ' + clipped.join('、') + ' 的结尾和短链。'
            : '保存周期计划前检查最短渠道的篇幅。',
        action: 'routine',
      },
      {
        id: 144,
        title: '识别生成降级',
        metric: '最近一次起草来源',
        evidence: fallback
          ? last.includes('未通过')
            ? 'AI 输出未通过检查'
            : last.includes('不可用')
              ? 'AI 暂时不可用'
              : last.includes('次数已用完')
                ? '本次起草时 AI 额度已用完'
                : '采用本地模板'
          : last.includes('AI 草稿已生成')
            ? '最近一次使用 AI 生成'
            : last.includes('正在生成')
              ? '正在生成草稿'
              : '暂无已完成的生成记录',
        priority: fallback ? 2 : 0,
        next: fallback
          ? '模板保留原文语言。核对各渠道的目标语言和事实，必要时人工翻译。'
          : '定期抽查生成草稿的语言和数字。',
        action: 'routine',
      },
      {
        id: 145,
        title: '排查周期延误',
        metric: '周期起草延迟',
        evidence: routine
          ? delayed
            ? '计划已延迟 ' +
              Math.floor((now - routine.next_run) / 60_000) +
              ' 分钟' +
              (paused ? '，当前权益已暂停' : '')
            : '下一次起草未超过五分钟宽限'
          : '暂无自动起草计划',
        priority: delayed ? 2 : 0,
        next: delayed
          ? paused
            ? '先核对工作区权益，恢复后检查下一次执行时间。'
            : '刷新后若仍延误，向支持提交计划时间，避免重复创建。'
          : '按审核能力设置每日或每周起草。',
        action: delayed ? (paused ? 'billing' : 'support') : 'routine',
      },
      {
        id: 146,
        title: '清理滞留草稿',
        metric: '三天未更新草稿',
        evidence: oldDrafts.length + ' 份草稿至少 ' + reviewDays + ' 天没有更新',
        priority: oldDrafts.length ? 2 : 0,
        next: oldDrafts.length
          ? '先复核最早搁置的草稿，确认事实、活动日期与发布账号。'
          : '为每批草稿留出人工审核时间。',
        ...(oldDrafts.length ? { action: 'post', postId: oldDrafts[0].id } : { action: 'calendar' }),
      },
      {
        id: 147,
        title: '隔离外部起草权限',
        metric: '起草专用密钥数',
        evidence:
          '已有 ' +
          keys.filter((k) => k.scope === 'draft').length +
          ' 把起草密钥，共使用 ' +
          keys.length +
          ' / 20 个名额',
        priority: wantsAgent && !paused && !hasDraft ? 1 : 0,
        next: paused
          ? '接入外部 Agent 前核对工作区权益。'
          : hasDraft
            ? '用起草密钥创建草稿，保留人工批准。'
            : full
              ? '先清理闲置名额，再签发起草密钥。'
              : '如需接入外部 Agent，只授予起草权限，保留人工批准。',
        action: paused ? 'billing' : 'keys',
      },
      {
        id: 148,
        title: '辨认重复授权',
        metric: '同名同权限额外密钥',
        evidence: '合并大小写与首尾空格后有 ' + duplicates + ' 把重名同权密钥',
        priority: duplicates ? 2 : 0,
        next: duplicates
          ? '按创建时间核对使用方。确认迁移完成后再撤销旧密钥。'
          : '密钥命名时标注使用方和环境，按用途分开授权。',
        action: 'keys',
      },
      {
        id: 149,
        title: '安排凭据轮换',
        metric: '达到建议复核周期的密钥',
        evidence: aged.length + ' 把密钥已创建至少 ' + rotationDays + ' 天',
        priority: aged.length ? 1 : 0,
        next: paused
          ? '核实当前权限并撤销闲置密钥，恢复接入前再安排轮换。'
          : aged.length
            ? (full ? '先核实并清理闲置名额。' : '') + '创建同权限新密钥，验证切换成功后撤销旧密钥。'
            : '每 90 天复核一次使用方和最小权限。',
        action: 'keys',
      },
      {
        id: 150,
        title: '复核暂停期间的外部授权',
        metric: '权益暂停时保留的密钥',
        evidence: paused
          ? 'MCP 和 API 访问已暂停，仍保留 ' + keys.length + ' 把密钥'
          : '工作区权益正常，MCP 和 API 可按授权使用',
        priority: paused && keys.length ? 2 : 0,
        next:
          paused && keys.length
            ? '请撤销不再使用的密钥，续订后保留的授权会恢复。'
            : '变更方案或移交工作区时复查外部接入。',
        action: 'keys',
      },
    ]
  },
}
