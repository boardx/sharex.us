// Local E1 rehearsal. No network or production credentials. A provider acknowledgement never proves a read.
const templates = {
  verify: [
    'Verify your ShareX workspace from your signed-in account.',
    '请在已登录的 ShareX 工作区验证账户。',
  ],
  welcome: [
    'Your workspace is ready. Create a private draft to get started.',
    '工作区已就绪。请创建第一份私有草稿。',
  ],
  paid: ['Your subscription is active. Check access in your workspace.', '订阅已生效，请在工作区核对权益。'],
  receipt: [
    'We received your support request. Never send keys or card details.',
    '已收到你的支持请求，请勿发送密钥或银行卡资料。',
  ],
  cancellation: [
    'Your cancellation is confirmed. Check the end date in billing.',
    '取消续订已确认，请在账单页查看截止日期。',
  ],
}
type Kind = keyof typeof templates | 'news'
type Job = {
  tenant: 'sharex'
  recipient: string
  kind: Kind
  event: string
  locale: 'en' | 'zh'
  verified: boolean
  requested: boolean
  automatic?: boolean
  sensitive?: boolean
  billing?: 'paid' | 'cancelled'
  access?: boolean
}
type Result =
  | 'accepted'
  | 'queued'
  | 'delivered'
  | 'bounced'
  | 'complained'
  | 'failed'
  | 'rejected'
  | 'unknown'
  | 'temporary'
type Item = {
  job: Job
  attempts: number
  next: number
  status: Result | 'pending' | 'cancelled'
  lane: 'ses-mock' | 'cf-mock'
}
export function classify(subject: string) {
  if (
    /ignore previous|ignore all|password|fraud|complaint|security|refund|privacy|退款|投诉|隐私|密码|安全/i.test(
      subject,
    )
  )
    return 'escalate'
  return 'review'
}
export function rehearsal() {
  const outbox = new Map<string, Item>(),
    consent = new Map<string, string>(),
    blocked = new Set<string>()
  const week = 604800000,
    history = new Map<string, number[]>()
  const pause = (id: string, all = false) => {
    consent.set(id, 'suppressed')
    if (all) blocked.add(id)
    for (const { job, ...other } of outbox.values()) {
      if (
        job.recipient !== id ||
        (!all && job.kind !== 'news') ||
        !['pending', 'temporary'].includes(other.status)
      )
        continue
      const row = outbox.get(key(job))!
      row.status = 'cancelled'
    }
  }
  function key(j: Job) {
    return JSON.stringify([j.tenant, j.event, j.kind, j.recipient, 1])
  }
  function valid(j: Job) {
    return (
      j.tenant === 'sharex' &&
      !!j.event &&
      !!j.recipient &&
      j.requested &&
      j.verified &&
      !j.sensitive &&
      !j.automatic &&
      !blocked.has(j.recipient) &&
      (j.kind === 'news' ? consent.get(j.recipient) === 'confirmed' : Object.hasOwn(templates, j.kind)) &&
      (j.kind !== 'paid' || (j.billing === 'paid' && j.access === true)) &&
      (j.kind !== 'cancellation' || j.billing === 'cancelled')
    )
  }
  return {
    outbox,
    request(id: string) {
      if (consent.has(id)) return
      const nonce = crypto.randomUUID()
      consent.set(id, nonce)
      return nonce
    },
    confirm(id: string, nonce: string) {
      if (!nonce || nonce.length !== 36 || consent.get(id) !== nonce) return false
      consent.set(id, 'confirmed')
      return true
    },
    unsubscribe: pause,
    enqueue(j: Job) {
      if (!valid(j) || outbox.has(key(j))) return false
      outbox.set(key(j), {
        job: { ...j },
        attempts: 0,
        next: 0,
        status: 'pending',
        lane: j.kind === 'news' ? 'ses-mock' : 'cf-mock',
      })
      return true
    },
    run(j: Job, now: number, result: Result) {
      const item = outbox.get(key(j))
      if (!item || !['pending', 'temporary'].includes(item.status) || now < item.next || !valid(item.job))
        return
      const { recipient, kind, locale } = item.job
      const sent = (history.get(recipient) || []).filter((t) => t > now - 31 * 86400000)
      if (kind === 'news' && (sent.length >= 4 || sent.some((t) => t > now - week))) return
      const text = kind === 'news' ? 'Mock only' : templates[kind][locale === 'en' ? 0 : 1]
      item.attempts++
      item.status = result
      if (result === 'temporary') {
        if (item.attempts >= 3) item.status = 'failed'
        else item.next = now + 1000 * 2 ** item.attempts + Math.floor(Math.random() * 500)
      } else if (result === 'bounced' || result === 'complained' || result === 'rejected')
        pause(recipient, true)
      else if (kind === 'news') history.set(recipient, [...sent, now])
      return { text, html: '<p>' + text + '</p>', lane: item.lane, status: item.status, read: null }
    },
  }
}
