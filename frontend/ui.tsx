import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Globe2, X } from 'lucide-react'
import {
  siX,
  siXiaohongshu,
  siWechat,
  siSinaweibo,
  siTiktok,
  siBilibili,
  siZhihu,
  siKuaishou,
  siInstagram,
  siThreads,
  siFacebook,
  siYoutube,
  siBluesky,
  siMastodon,
  siTelegram,
  siDiscord,
  siReddit,
  siPinterest,
} from 'simple-icons'
import { getChannel } from '../src/channels'
import type { Post, Status } from '../src/shared'
const logos: Record<string, { path: string; hex: string }> = {
  x: siX,
  xiaohongshu: siXiaohongshu,
  wechat: siWechat,
  weibo: siSinaweibo,
  douyin: siTiktok,
  bilibili: siBilibili,
  zhihu: siZhihu,
  kuaishou: siKuaishou,
  instagram: siInstagram,
  tiktok: siTiktok,
  threads: siThreads,
  facebook: siFacebook,
  youtube: siYoutube,
  bluesky: siBluesky,
  mastodon: siMastodon,
  telegram: siTelegram,
  discord: siDiscord,
  reddit: siReddit,
  pinterest: siPinterest,
}
const bg: Record<string, string> = {
  x: '#131316',
  wechat: '#14bf60',
  xiaohongshu: '#ff2444',
  weibo: '#e5262b',
  linkedin: '#0a75bf',
  instagram: 'radial-gradient(circle at 26% 105%,#ffd152 4%,#ff7133 25%,#f42861 47%,#bd25b6 69%,#6552db 91%)',
  tiktok: '#111',
  douyin: '#111',
  wecom: '#2387ed',
  feishu: '#2876eb',
  slack: '#542357',
  dingtalk: '#238bff',
  youtube: '#f12',
}
export function Platform({ id, size = 22 }: { id: string; size?: number }) {
  const logo = logos[id]
  return (
    <span
      title={getChannel(id)?.name}
      className={'platform ' + id}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        background: bg[id] || (logo ? '#' + logo.hex : '#77788c'),
        fontSize: size * 0.63,
      }}
    >
      {logo ? (
        <svg
          width={size * (id === 'xiaohongshu' ? 0.94 : 0.69)}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d={logo.path} />
        </svg>
      ) : id === 'other' ? (
        <Globe2 size={size * 0.7} />
      ) : (
        ({ linkedin: 'in', wecom: '企', feishu: '飞', dingtalk: '钉', slack: '#' } as Record<string, string>)[
          id
        ]
      )}
    </span>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) {
          const r = e.currentTarget.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="modalHead">
        <h2>{title}</h2>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X size={19} />
        </button>
      </div>
      <section className="modalBody">{children}</section>
      <div className="insideToast" aria-live="polite" />
    </dialog>,
    document.body,
  )
}
export async function api<T = { ok: true }>(url: string, payload?: unknown): Promise<T> {
  const response = await fetch(
    url,
    payload === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-ShareX-Workspace':
              document.querySelector<HTMLElement>('[data-workspace]')?.dataset.workspace ?? 'guest',
          },
          body: JSON.stringify(payload),
        },
  )
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || '操作未完成，请稍后重试')
  return result
}
export const statusNames: Record<Status, string> = {
  sent: '已接收',
  done: '已发布',
  draft: '草稿',
  scheduled: '已排期',
  sending: '发送中',
  manual: '待手动发布',
  failed: '发布失败',
  unknown: '待核实',
  cancelled: '已取消',
}
export function StatusLabel({ p }: { p: Post }) {
  return (
    <span className={'status ' + p.status}>
      <i />
      {p.status === 'sent' && p.channel === 'wechat' ? '已提交' : statusNames[p.status]}
    </span>
  )
}
export function Art({ n }: { n: number }) {
  return (
    <div
      className="art"
      role="img"
      aria-label="示例配图"
      style={{ backgroundPosition: (n % 3) * 50 + '% ' + Math.floor(n / 3) * 50 + '%' }}
    />
  )
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const dateKey = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
export const clock = (n: number) => new Date(n).toTimeString().slice(0, 5)
export const when = (d: Date) => dateKey(d) + 'T' + clock(+d)
export const dateAt = (d: Date, n: number, h = 0, m = 0) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h, m)
export const monday = (d: Date) => dateAt(d, -(d.getDay() + 6) % 7)
export function toast(message: string) {
  const el =
    Array.from(document.querySelectorAll<HTMLDivElement>('dialog[open] .insideToast')).pop() ||
    document.querySelector<HTMLDivElement>('#toast')!
  el.innerText = message
  el.classList.add('on')
  window.setTimeout(() => {
    if (el.innerText === message) el.classList.remove('on')
  }, 3800)
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : '请稍后重试'
}
