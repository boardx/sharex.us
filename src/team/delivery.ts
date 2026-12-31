import { getChannel } from '../channels'
import { day, type Post } from '../shared'
import type { Staff } from './types'

const minute = 60_000
const due = (a: Post, b: Post) => a.due - b.due
const byUpdate = (a: Post, b: Post) => a.updated - b.updated
const runnableAt = (p: Post) => Math.max(p.due, p.next_try)
const canCancel = (p: Post) => !p.clicks && !p.leads && !p.sales
const inspect = (p?: Post) =>
  p ? { action: 'post' as const, postId: p.id } : { action: 'calendar' as const }

// Do not infer delivery from clicks, reuse remote error text, or replay jobs.
function failureAdvice(p?: Post) {
  if (!p) return '若有拒绝回执，先查明原因和原平台状态再决定是否重排。'
  if (p.channel === 'wechat' && p.detail.includes('草稿'))
    return '到公众号后台检查原草稿和发布记录，避免重复建稿。'
  if (/限流/.test(p.detail)) return '平台限流后已停止重试。核对冷却时间和原平台记录，再决定是否重排。'
  if (/授权|登录失败|凭据|权限|账号|连接/.test(p.detail))
    return '核对平台授权、目标账号和权限。确认未发出后再重新审核排期。'
  return '查看拒绝详情，检查平台规则、内容与目标账号。确认未发出后再重排。'
}

// Scan by ascending due time, returning each later collision once even within a cluster.
function collisions(queue: Post[]) {
  const last = new Map<string, number>()
  return queue.filter((p) => {
    const text = p.content.normalize('NFKC').trim().replace(/\s+/gu, ' ')
    if (!text) return false
    const key = p.channel + '\n' + text
    const prior = last.get(key)
    last.set(key, p.due)
    return prior !== undefined && p.due - prior <= 10 * minute
  })
}

export const delivery: Staff = {
  id: 'delivery',
  name: '发布运营',
  mission: '检查排期、渠道授权和回执，减少漏发与重复发送。',
  run({ posts, connections }, now) {
    const queue = posts.filter((p) => p.status === 'scheduled').sort(due)
    // The scheduler pins a specific connection at approval; reconnecting does not repair old jobs.
    const detached = queue.filter(
      (p) =>
        p.connection !== null && !connections.some((c) => c.id === p.connection && c.channel === p.channel),
    )
    const waiting = [
      ...new Set(
        posts
          .filter(
            (p) =>
              p.status === 'draft' &&
              getChannel(p.channel)?.fields.length &&
              !connections.some((c) => c.channel === p.channel),
          )
          .map((p) => p.channel),
      ),
    ]
    const retry = queue
      .filter((p) => p.connection && p.attempts > 0 && p.next_try > now)
      .sort((a, b) => a.next_try - b.next_try)
    const late = queue
      .filter((p) => now - runnableAt(p) >= 5 * minute)
      .sort((a, b) => runnableAt(a) - runnableAt(b))
    const stale = posts.filter((p) => p.status === 'sending' && now - p.updated >= 5 * minute).sort(byUpdate)
    const unknown = posts.filter((p) => p.status === 'unknown').sort(byUpdate)
    // Failed rows are historical and cannot be closed like manual tasks. Surface the newest incident.
    const failed = posts.filter((p) => p.status === 'failed').sort((a, b) => byUpdate(b, a))
    const manual = posts.filter((p) => p.status === 'manual').sort(due)
    const upcoming = queue.filter((p) => !p.connection && p.due > now && p.due <= now + day)
    const repeated = collisions(queue)
    return [
      {
        id: 151,
        title: '核对原发布账号',
        metric: '原连接失效排期',
        evidence: detached.length + ' 条排期找不到审核时指定的账号连接',
        priority: detached.length ? (detached[0].due <= now + day ? 3 : 2) : 0,
        next: detached.length
          ? canCancel(detached[0])
            ? '先取消原排期，确认账号后重新审核。新连接不会自动接管旧排期。'
            : '原排期已有回流，先核对平台记录并联系支持。'
          : '更换账号时一并检查原有排期。',
        ...inspect(detached[0]),
      },
      {
        id: 152,
        title: '准备直发渠道',
        metric: '可直发但未连接的草稿渠道',
        evidence: '当前草稿涉及 ' + waiting.length + ' 个可直发但未连接的渠道',
        priority: waiting.length ? 1 : 0,
        next: waiting.length
          ? '如需自动发布，先连接 ' + getChannel(waiting[0])?.name + ' 并核对账号。也可以保留手动发布。'
          : '使用直发前核对账号与平台发布权限。',
        action: 'channels',
      },
      {
        id: 153,
        title: '跟进自动重试',
        metric: '等待退避结束的任务',
        evidence: retry.length
          ? retry.length +
            ' 条正在等待重试，最近一条约 ' +
            Math.ceil((retry[0].next_try - now) / minute) +
            ' 分钟后可重试'
          : '没有正在等待自动重试的排期',
        priority: retry.length ? 1 : 0,
        next: retry.length
          ? '等待自动重试后刷新回执，不要另建重复排期。'
          : '若平台限流，请留出自动重试时间。',
        ...inspect(retry[0]),
      },
      {
        id: 154,
        title: '检查排期延误',
        metric: '可执行后滞留五分钟',
        evidence: late.length
          ? late.length +
            ' 条已到执行时间，最长延迟 ' +
            Math.floor((now - runnableAt(late[0])) / minute) +
            ' 分钟'
          : '没有超过五分钟宽限的待执行排期',
        priority: late.length ? 3 : 0,
        next: '刷新日历，确认排期是否已执行。仍延迟时联系支持检查调度，避免重复提交。',
        ...inspect(late[0]),
      },
      {
        id: 155,
        title: '排查发送中断',
        metric: '发送状态超过五分钟',
        evidence: stale.length + ' 条发送中的任务已至少五分钟未更新',
        priority: stale.length ? 3 : 0,
        next: '刷新任务并核实原平台记录。不要手动重发，仍无变化时联系支持。',
        ...inspect(stale[0]),
      },
      {
        id: 156,
        title: '核实未知回执',
        metric: '平台结果不明数',
        evidence: unknown.length + ' 条任务缺少明确的提交结果',
        priority: unknown.length ? 3 : 0,
        next: '逐条核实原平台的发布记录。已发布才标记完成，未查明前请勿重发。',
        ...inspect(unknown[0]),
      },
      {
        id: 157,
        title: '处理失败记录',
        metric: '失败回执数',
        evidence: failed.length + ' 条发送失败记录，需对照原平台和后续排期',
        priority: failed.length ? 2 : 0,
        next: failureAdvice(failed[0]),
        ...inspect(failed[0]),
      },
      {
        id: 158,
        title: '清理人工待办',
        metric: '等待人工确认的任务',
        evidence: manual.length
          ? manual.length +
            ' 条待办，最早一条已到期 ' +
            Math.max(0, Math.floor((now - manual[0].due) / minute)) +
            ' 分钟'
          : '暂无人工发布待办',
        priority: manual.length ? (now - manual[0].due >= day ? 3 : 2) : 0,
        next:
          manual.length && !canCancel(manual[0])
            ? '该任务已有回流。请先核实平台记录，已发布再标记完成。'
            : '先核对原平台记录，未发布的内容需人工发布，成功后标记完成。',
        ...inspect(manual[0]),
      },
      {
        id: 159,
        title: '安排人工值守',
        metric: '未来一天手动排期',
        evidence: '未来 24 小时有 ' + upcoming.length + ' 条排期需要人工发布',
        priority: upcoming.length ? (upcoming[0].due - now <= 60 * minute ? 2 : 1) : 0,
        next: '确认值守人、目标账号和素材，按计划时间到原平台操作。',
        ...inspect(upcoming[0]),
      },
      {
        id: 160,
        title: '排查重复排期',
        metric: '同渠道十分钟内同文排期',
        evidence: '同一渠道十分钟内疑似重复的后续排期有 ' + repeated.length + ' 条',
        priority: repeated.length ? (repeated[0].due <= now + day ? 3 : 2) : 0,
        next:
          repeated.length && !canCancel(repeated[0])
            ? '该排期已有回流，请核对链接、时间和平台记录，联系支持处理。'
            : '比对账号、落地页和投放时间。仅在确认误排后取消后续重复项。',
        ...inspect(repeated[0]),
      },
    ]
  },
}
