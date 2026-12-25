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

async function deliver(db: D1Database, master: string | undefined, job: Job): Promise<PublishResult> {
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
  return publish(job.channel, credentials, publishCopy(job), job.id)
}

/** Run on a one-minute Cron. At most 26 D1 statements and 16 outgoing fetches per tick. */
export async function dispatch(db: D1Database, master: string | undefined, now: number): Promise<void> {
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

  for (let index = 0; index < 8; index++) {
    // One atomic statement arbitrates between cancellation and concurrent dispatchers.
    const job = await db
      .prepare(
        `
      UPDATE posts SET status = 'sending', attempts = attempts + 1, updated = ?, detail = '正在发送'
      WHERE id = (
        SELECT id FROM posts WHERE status = 'scheduled' AND connection IS NOT NULL
          AND next_try <= ? AND due <= ? ORDER BY next_try, id LIMIT 1
      )
      RETURNING id, workspace, channel, connection, content, destination, attempts, updated
    `,
      )
      .bind(clock(), now, now)
      .first<Job>()
    if (!job) break

    const result = await deliver(db, master, job)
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
