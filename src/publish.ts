import { directContentError, getChannel, validateCredentials } from './channels'

export type PublishResult = {
  status: 'sent' | 'failed' | 'unknown' | 'retry'
  detail: string
  remoteId?: string
  retryAfter?: number
}

type Credentials = Record<string, string>
type Data = Record<string, unknown>
type Delivery = { url: string; body: Data | URLSearchParams; headers?: Record<string, string> }
type Reply = { status: number; headers: Headers; data: Data; okText: boolean }

function object(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {}
}

const failed = (detail: string): PublishResult => ({ status: 'failed', detail })
const unknown = (): PublishResult => ({
  status: 'unknown',
  detail: '无法确认是否送达，请先到原平台核对，避免重复发布',
})
const sent = (remoteId?: string): PublishResult => ({
  status: 'sent',
  detail: '平台已确认接收',
  ...(remoteId ? { remoteId } : {}),
})

// Webhook URLs may contain credentials. Do not log requests, error objects, or
// provider responses. Do not follow redirects, even to another HTTPS origin.
async function request({ url, body, headers }: Delivery): Promise<Reply> {
  const form = body instanceof URLSearchParams
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json', ...headers },
    body: form ? body.toString() : JSON.stringify(body),
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  })
  const reply: Reply = { status: response.status, headers: response.headers, data: {}, okText: false }
  const reader = response.body?.getReader()
  if (!reader) return reply

  const decoder = new TextDecoder()
  let raw = ''
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > 128 * 1024) {
        await reader.cancel()
        return reply
      }
      raw += decoder.decode(part.value, { stream: true })
    }
    raw += decoder.decode()
    if (raw.trim() === 'ok') reply.okText = true
    else reply.data = object(JSON.parse(raw))
  } catch {
    // Preserve HTTP status on invalid, truncated or non-JSON responses.
  }
  return reply
}

function throttled(reply: Reply): PublishResult {
  const { headers, data } = reply
  const seconds = headers.get('retry-after')
  const headerDelay =
    seconds && !Number.isFinite(Number(seconds)) ? (Date.parse(seconds) - Date.now()) / 1000 : Number(seconds)
  const delays = [
    headerDelay,
    Number(data.retry_after),
    Number(object(data.parameters).retry_after),
    Number(headers.get('x-rate-limit-reset')) - Date.now() / 1000,
  ].filter((delay) => Number.isFinite(delay) && delay > 0)
  const retryAfter = delays.length ? Math.ceil(Math.max(...delays)) : 60
  if (retryAfter > 86400) return failed('平台限流超过 24 小时，请稍后重新排期')
  return { status: 'retry', retryAfter, detail: '平台限流，稍后重试' }
}

function checkHttp(reply: Reply): PublishResult | undefined {
  const { status } = reply
  if (status === 429) return throttled(reply)
  if (status >= 200 && status < 300) return
  if (status >= 400 && status < 500 && status !== 408) {
    return failed(
      status === 401 || status === 403
        ? '平台拒绝授权，请检查凭据、发帖权限及令牌有效期'
        : `平台拒绝请求（HTTP ${status}），请检查内容、目标账号或接口配额`,
    )
  }
  return unknown()
}

async function bluesky(c: Credentials, text: string): Promise<Delivery | PublishResult> {
  const authFailure = failed('Bluesky 登录失败，请检查账号和应用密码')
  try {
    const session = await request({
      url: 'https://bsky.social/xrpc/com.atproto.server.createSession',
      body: { identifier: c.handle, password: c.appPassword },
    })
    if (session.status === 429) return throttled(session)
    const { did, accessJwt, handle, active } = session.data
    if (
      session.status !== 200 ||
      active === false ||
      typeof handle !== 'string' ||
      handle.toLowerCase() !== c.handle.toLowerCase() ||
      typeof did !== 'string' ||
      !/^did:plc:[a-z2-7]{24}$/.test(did) ||
      typeof accessJwt !== 'string' ||
      !/^[a-zA-Z0-9_.-]+$/.test(accessJwt)
    )
      return authFailure
    const collection = 'app.bsky.feed.post'
    return {
      url: 'https://bsky.social/xrpc/com.atproto.repo.createRecord',
      body: {
        repo: did,
        collection,
        record: { $type: collection, text, createdAt: new Date().toISOString() },
      },
      headers: { Authorization: `Bearer ${accessJwt}` },
    }
  } catch {
    // No createRecord request was attempted.
    return authFailure
  }
}

async function feishuSignature(secret: string) {
  const timestamp = String(Math.floor(Date.now() / 1000))
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${timestamp}\n${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign('HMAC', key, new Uint8Array())
  return { timestamp, sign: btoa(String.fromCharCode(...new Uint8Array(mac))) }
}

// This is a two-step API. Save one news article with a previously uploaded
// cover, then submit that exact draft for platform review. Never create another
// draft automatically after the first one has been acknowledged.
type GrantCheck = () => Promise<boolean>
const stopped = () => failed('渠道授权或任务状态无法确认，未发送，请重新核对')

async function wechat(c: Credentials, text: string, current?: GrantCheck): Promise<PublishResult> {
  const [headline, ...lines] = text.trim().split(/\r?\n/)
  const escaped = lines
    .join('\n')
    .trim()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  const content = '<p>' + escaped.replaceAll('\n', '<br>') + '</p>'
  if (content.length >= 20_000) return failed('公众号文章排版后过长，请减少换行和特殊字符')
  const articles = [{ article_type: 'news', title: headline.trim(), content, thumb_media_id: c.thumbMediaId }]
  const params = new URLSearchParams({ access_token: c.token })
  if (current && !(await current())) return stopped()
  let draft: Reply
  try {
    draft = await request({
      url: `https://api.weixin.qq.com/cgi-bin/draft/add?${params}`,
      body: { articles },
    })
  } catch {
    return failed('公众号草稿创建结果不明，未提交发布，请先核查草稿箱')
  }
  if (draft.status === 429) return throttled(draft)
  const { media_id, errcode } = draft.data
  if (
    draft.status !== 200 ||
    (errcode !== undefined && errcode !== 0) ||
    typeof media_id !== 'string' ||
    !/^[a-zA-Z0-9_-]{8,256}$/.test(media_id)
  ) {
    return failed('未确认公众号草稿，未提交发布。请核查草稿箱、令牌有效期、权限和封面素材')
  }
  const uncertain: PublishResult = {
    status: 'unknown',
    detail: '公众号已建草稿，提交结果不明，请在公众号后台核对后再操作',
  }
  if (current && !(await current()))
    return failed('公众号已建草稿，授权或任务状态无法确认，未提交发布。请先核对草稿箱')
  let submission: Reply
  try {
    submission = await request({
      url: `https://api.weixin.qq.com/cgi-bin/freepublish/submit?${params}`,
      body: { media_id },
    })
  } catch {
    return uncertain
  }
  const http = checkHttp(submission)
  const code = submission.data.errcode
  if (http?.status === 'unknown') return uncertain
  if (http || (typeof code === 'number' && code !== 0)) {
    return failed('公众号已建草稿，平台拒绝提交。请检查发布权限和配额，在后台处理原草稿')
  }
  const id = submission.data.publish_id
  if (code !== 0 || typeof id !== 'string' || !/^\d{1,32}$/.test(id)) return uncertain
  return { status: 'sent', remoteId: id, detail: '公众号已提交发布，最终审核结果请到公众号后台确认' }
}

async function prepare(
  id: string,
  c: Credentials,
  text: string,
  jobId: string,
  current?: GrantCheck,
): Promise<Delivery | PublishResult> {
  const bearer = { Authorization: `Bearer ${c.token}` }
  const dedup = { ...bearer, 'Idempotency-Key': jobId }
  switch (id) {
    case 'x':
      return { url: 'https://api.x.com/2/tweets', headers: dedup, body: { text } }
    case 'mastodon':
      return {
        url: 'https://mastodon.social/api/v1/statuses',
        headers: dedup,
        body: { status: text, visibility: 'public' },
      }
    case 'bluesky':
      return bluesky(c, text)
    case 'linkedin':
      return {
        url: 'https://api.linkedin.com/v2/ugcPosts',
        headers: { ...bearer, 'X-Restli-Protocol-Version': '2.0.0' },
        body: {
          author: c.author,
          lifecycleState: 'PUBLISHED',
          specificContent: {
            'com.linkedin.ugc.ShareContent': { shareCommentary: { text }, shareMediaCategory: 'NONE' },
          },
          visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
        },
      }
    case 'facebook':
      return {
        url: `https://graph.facebook.com/v27.0/${c.pageId}/feed`,
        headers: bearer,
        body: { message: text },
      }
    case 'threads':
      return {
        url: `https://graph.threads.com/v1.0/${c.userId}/threads`,
        body: new URLSearchParams({
          text,
          media_type: 'TEXT',
          auto_publish_text: 'true',
          access_token: c.token,
        }),
      }
    case 'wecom':
      return { url: c.webhook, body: { msgtype: 'text', text: { content: text } } }
    case 'wechat':
      return wechat(c, text, current)
    case 'feishu':
      return {
        url: c.webhook,
        body: { ...(await feishuSignature(c.signingSecret)), msg_type: 'text', content: { text } },
      }
    case 'telegram':
      return { url: `https://api.telegram.org/bot${c.token}/sendMessage`, body: { chat_id: c.chatId, text } }
    case 'discord':
      return { url: `${c.webhook}?wait=true`, body: { content: text, allowed_mentions: { parse: [] } } }
    case 'slack': {
      const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      return {
        url: c.webhook,
        body: { text: escaped, mrkdwn: false, unfurl_links: false, unfurl_media: false },
      }
    }
    default:
      return failed('请复制文案并到原平台完成发布')
  }
}

function receipt(id: string, reply: Reply): PublishResult {
  const { data, status, headers } = reply
  const httpError = checkHttp(reply)
  if (httpError) return httpError

  switch (id) {
    case 'wecom':
    case 'feishu': {
      const code = id === 'wecom' ? data.errcode : data.code
      if (code === 0) return sent()
      if (id === 'feishu' && code === 11232) return throttled(reply)
      if (typeof code !== 'number' || !Number.isSafeInteger(code)) return unknown()
      return failed(`群机器人拒绝请求（${code}），请检查地址、内容和安全设置`)
    }
    case 'telegram': {
      if (data.ok === false)
        return data.error_code === 429 ? throttled(reply) : failed('机器人发送失败，请检查目标频道及发言权限')
      const messageId = object(data.result).message_id
      if (
        data.ok === true &&
        typeof messageId === 'number' &&
        Number.isSafeInteger(messageId) &&
        messageId > 0
      )
        return sent(String(messageId))
      return unknown()
    }
    case 'slack':
      return reply.okText ? sent() : unknown()
    case 'linkedin': {
      const urn = headers.get('x-restli-id')
      return status === 201 && urn && /^urn:li:(?:share|ugcPost):\d{1,30}$/.test(urn) ? sent(urn) : unknown()
    }
    case 'bluesky':
      return typeof data.uri === 'string' &&
        /^at:\/\/did:plc:[a-z2-7]{24}\/app\.bsky\.feed\.post\/[a-z2-7]{13}$/.test(data.uri)
        ? sent(data.uri)
        : unknown()
    default: {
      const remoteId = id === 'x' ? object(data.data).id : data.id
      const format = id === 'facebook' ? /^\d{1,30}(?:_\d{1,30})?$/ : /^\d{1,30}$/
      return typeof remoteId === 'string' && format.test(remoteId) ? sent(remoteId) : unknown()
    }
  }
}

/** Call only for a claimed, approved delivery. An ambiguous result must not auto-retry. */
export async function publish(
  id: string,
  credentials: Credentials,
  text: string,
  jobId: string,
  current?: GrantCheck,
): Promise<PublishResult> {
  let delivery: Delivery | PublishResult
  try {
    validateCredentials(id, credentials)
    const channel = getChannel(id)
    if (!channel || !text.trim() || [...text].length > channel.limit)
      return failed('文案为空或超出平台长度限制')
    const issue = directContentError(id, text)
    if (issue) return failed(issue)
    if (!/^[a-zA-Z0-9.:_-]{1,255}$/.test(jobId)) return failed('任务编号无效')
    delivery = await prepare(id, credentials, text, jobId, current)
    if ('status' in delivery) return delivery
  } catch {
    return failed('请检查渠道凭据和连接设置')
  }
  try {
    if (current && !(await current())) return stopped()
    return receipt(id, await request(delivery))
  } catch {
    return unknown()
  }
}
