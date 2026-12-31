import { publishCopy } from './shared'
import { publish, type PublishResult } from './publish'
import { unseal } from './vault'

type Job = {
  id: string
  workspace: string
  channel: string
  connection: string
  content: string
  destination: string
  attempts: number
  updated: number
}

const maxAttempts = 3
const staleAfter = 5 * 60_000

async function deliver(
  db: D1Database,
  master: string | undefined,
  job: Job,
  clock: () => number,
  countRead: () => void,
): Promise<PublishResult> {
  // The connection ID is pinned at approval. Never substitute a replacement account.
  const connection = await db
    .prepare(
      `
    SELECT cipher FROM connections WHERE id = ? AND workspace = ? AND channel = ?
  `,
    )
    .bind(job.connection, job.workspace, job.channel)
    .first<{ cipher: string }>()
  if (!connection) return { status: 'failed', detail: '原渠道已断开或更换，请确认账号并重新排期' }
  if (!master) return { status: 'failed', detail: '渠道密钥未配置，请联系管理员' }
  let credentials: Record<string, string>
  try {
    credentials = await unseal(master, job.workspace, job.channel, connection.cipher)
  } catch {
    return { status: 'failed', detail: '无法解密渠道凭据，请重新连接' }
  }
  let end = Infinity
  if (Object.hasOwn(credentials, '__expiresAt')) {
    end = Number(credentials.__expiresAt)
    if (!Number.isSafeInteger(end) || end <= clock()) {
      return { status: 'failed', detail: '授权已到期，未发送。请更新连接并重新审核，或手动发布。' }
    }
    delete credentials.__expiresAt
  }
  // Re-check the approved account and claim immediately before each provider
  // request. A WeChat draft and the submission are separate side effects.
  async function current() {
    if (clock() >= end) return false
    countRead()
    try {
      const row = await db
        .prepare(
          `
        SELECT 1 AS ok FROM connections c JOIN posts p ON p.connection=c.id
          AND p.workspace=c.workspace AND p.channel=c.channel
        WHERE p.id=? AND p.workspace=? AND p.channel=? AND p.connection=?
          AND p.status='sending' AND p.attempts=? AND p.updated=? AND c.cipher=?
      `,
        )
        .bind(
          job.id,
          job.workspace,
          job.channel,
          job.connection,
          job.attempts,
          job.updated,
          connection!.cipher,
        )
        .first<{ ok: number }>()
      return row?.ok === 1 && clock() < end
    } catch {
      return false
    }
  }
  const guard = job.channel === 'wechat' || job.channel === 'linkedin' ? current : undefined
  return publish(job.channel, credentials, publishCopy(job), job.id, guard)
}

/** Run on a one-minute Cron. At most 26 D1 statements and 16 outgoing fetches per tick. */
export async function dispatch(
  db: D1Database,
  master: string | undefined,
  now: number,
  mode: 'normal' | 'hold-direct' = 'normal',
): Promise<void> {
  const started = Date.now()
  const clock = () => now + Math.max(0, Date.now() - started)
  // A crash could have happened after a platform accepted the post. Never replay blindly.
  await db
    .prepare(
      `
    UPDATE posts SET status = 'unknown', updated = ?, detail = '任务中断，请在原平台核实是否已发送'
    WHERE id IN (
      SELECT id FROM posts WHERE status = 'sending' AND updated <= ? ORDER BY updated LIMIT 20
    )
  `,
    )
    .bind(now, now - staleAfter)
    .run()

  await db
    .prepare(
      `
    UPDATE posts SET status = 'manual', updated = ?, detail = '请复制文案并前往原平台发布'
    WHERE id IN (
      SELECT id FROM posts WHERE status = 'scheduled' AND connection IS NULL
        AND next_try <= ? AND due <= ? ORDER BY next_try, id LIMIT 40
    )
  `,
    )
    .bind(now, now, now)
    .run()

  // The recovery build cannot claim any direct jobs, including pending retries.
  if (mode === 'hold-direct') return
  let remaining = 24
  for (let index = 0; index < 8 && remaining >= 3; index++) {
    const extra =
      remaining >= 5
        ? ''
        : remaining === 4
          ? "AND channel != 'wechat'"
          : "AND channel NOT IN ('wechat','linkedin')"

    // One atomic statement arbitrates between cancellation and concurrent dispatchers.
    const job = await db
      .prepare(
        `
      UPDATE posts SET status = 'sending', attempts = attempts + 1, updated = ?, detail = '正在发送'
      WHERE id = (
        SELECT id FROM posts WHERE status = 'scheduled' AND connection IS NOT NULL ${extra}
          AND next_try <= ? AND due <= ? ORDER BY next_try, id LIMIT 1
      )
      RETURNING id, workspace, channel, connection, content, destination, attempts, updated
    `,
      )
      .bind(clock(), now, now)
      .first<Job>()
    if (!job) break

    remaining -= 3
    const result = await deliver(db, master, job, clock, () => {
      remaining--
    })
    const finished = clock()
    const retry = result.status === 'retry' && job.attempts < maxAttempts
    const status = result.status === 'retry' ? (retry ? 'scheduled' : 'failed') : result.status
    const detail =
      result.status === 'retry' && !retry ? '平台持续限流，已停止重试，请重新排期' : result.detail
    const backoff = Math.max(result.retryAfter ?? 0, 60 * job.attempts) * 1000
    await db
      .prepare(
        `
      UPDATE posts SET status = ?, detail = ?, remote_id = ?, updated = ?, next_try = ?
      WHERE id = ? AND status = 'sending' AND attempts = ? AND updated = ?
    `,
      )
      .bind(
        status,
        detail,
        result.remoteId ?? null,
        finished,
        retry ? finished + backoff : finished,
        job.id,
        job.attempts,
        job.updated,
      )
      .run()
  }
}
