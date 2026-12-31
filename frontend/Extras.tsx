import { useState, type FormEvent } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCheck,
  CircleAlert,
  ClipboardCheck,
  Link2,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { channels, validateCredentials, type Channel } from '../src/channels'
import type { State, Status } from '../src/shared'
import { Platform, Modal, api } from './ui'
import './extras.css'

type ChannelProps = {
  state: State
  refresh: () => Promise<void>
  login: () => void
  toast: (text: string) => void
}

const bots = new Set(['wecom', 'feishu', 'slack', 'discord', 'telegram'])
const scopes = { all: '全部', cn: '中国', global: '海外' }
const matching = (channel: Channel, filter: string) =>
  [channel.name, channel.id, channel.id === 'wechat' ? '微信' : '', channel.id === 'x' ? 'Twitter' : ''].some(
    (term) => term.toLowerCase().includes(filter.trim().toLowerCase()),
  )

function ConnectionForm({
  state,
  refresh,
  toast,
  channel,
  close,
}: Omit<ChannelProps, 'login'> & {
  channel: Channel
  close: () => void
}) {
  const link = state.connections.find((item) => item.channel === channel.id)
  const [disconnect, setDisconnect] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const affected =
    link && state.posts.filter((post) => post.connection === link.id && post.status === 'scheduled').length
  const action = disconnect ? '断开连接' : link ? '更新连接' : '保存连接'
  const destination = bots.has(channel.id) ? '指定群组或频道' : '指定的社交账号'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    const form = new FormData(event.currentTarget)
    const label = String(form.get('label') ?? '').trim()
    if (!disconnect && !label) return setError('请填写账号备注')
    const credentials = Object.fromEntries(
      channel.fields.map((field) => [field.key, String(form.get(field.key) ?? '').trim()]),
    )
    setBusy(true)
    try {
      if (disconnect) await api('/api/disconnect', { channel: channel.id })
      else {
        if (['linkedin', 'wechat'].includes(channel.id) && form.get('permission') !== 'ready') throw Error('权限未确认，请先使用手动发布')
        validateCredentials(channel.id, credentials)
        const cutoff = String(form.get('expiresAt') ?? '')
        const expiresAt = cutoff ? Date.parse(cutoff) : undefined
        if (expiresAt !== undefined && (!Number.isFinite(expiresAt) || expiresAt <= Date.now()))
          throw Error('请填写未来的到期时间，或留空')
        await api('/api/connect', { channel: channel.id, credentials, label, expiresAt })
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败，请稍后重试')
      setBusy(false)
      return
    }
    close()
    window.requestAnimationFrame(() =>
      toast(disconnect ? '已断开连接' : '已保存凭据，请在首次发布时核对回执'),
    )
    try {
      await refresh()
    } catch {
      toast('变更已保存，请刷新页面查看最新状态')
    }
  }

  return (
    <Modal
      title={disconnect ? '确认断开连接' : link ? '管理连接' : '连接渠道'}
      close={() => {
        if (!busy) close()
      }}
    >
      <form className="ex-form" autoComplete="off" onSubmit={submit}>
        <div className="ex-identity">
          <Platform id={channel.id} size={36} />
          <div>
            <strong>{channel.name}</strong>
            <p>
              {link?.label ||
                (channel.id === 'wechat' ? '审核后提交公众号文章' : '审核后可向' + destination + '直发文字')}
            </p>
          </div>
        </div>
        {link && (
          <div className="ex-warning">
            {affected ? `当前列表有 ${affected} 条排期关联此账号。` : ''}
            {disconnect ? '断开' : '更新'}
            后，旧连接的待发任务会失效，请重新排期。已开始发送的任务可能仍会送达。
          </div>
        )}
        {disconnect ? (
          <p>仅移除此工作区中的连接。如需撤销平台授权，请同时前往平台后台操作。</p>
        ) : (
          <>
            {channel.id === 'linkedin' && (
              <p>仅支持个人主页公开文字帖。请通过 LinkedIn 应用授权 w_member_social，填写同一成员的个人 URN 和访问令牌。公司主页请手动发布。</p>
            )}
            {channel.id === 'wecom' && (
              <p>仅向群机器人所在的企业微信群发送文字。请核对目标群，不支持个人微信、朋友圈或视频号直发。</p>
            )}
            {channel.id === 'wechat' && (
              <p>
                需已认证且有草稿和发布权限的公众号。首行标题不超过 32
                字，换行写正文。封面使用同一公众号的永久素材。请确保令牌在发送时有效，提交后到公众号后台确认审核结果。
              </p>
            )}
            <label>
              账号备注
              <input
                required
                name="label"
                maxLength={40}
                defaultValue={link?.label}
                placeholder="如「品牌官方账号」或「运营群」"
              />
            </label>
            {channel.fields.map((field) => (
              <label key={field.key}>
                {field.label}
                <input
                  required
                  name={field.key}
                  maxLength={4096}
                  type={field.secret ? 'password' : 'text'}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoComplete={field.secret ? 'new-password' : 'off'}
                  placeholder={field.placeholder}
                />
              </label>
            ))}
            {['wechat', 'linkedin'].includes(channel.id) && (
              <>
                <details>
                  <summary>首次授权与手动发布</summary>
                  <p>{channel.id === 'linkedin'
                    ? '在获准的 LinkedIn 应用内通过 OAuth 授权本人账号。确认个人主页与发帖范围一致，再手动配置。'
                    : '请由公众号管理员核对草稿与发布接口权限，并从自己的服务端获取接口令牌。'}</p>
                  <details>
                    <summary>权限不足或不确定怎么办？</summary>
                    <p>{channel.id === 'linkedin' ? '请应用管理员核对个人发帖权限 w_member_social。' : '请公众号管理员分别核对草稿和发布权限。'}暂时可取消连接，保留草稿并选择手动发布。</p>
                  </details>
                  <p>暂不提供一键授权或自动续期。没有令牌可取消连接，在排期时选择手动发布。请勿粘贴浏览器 Cookie 或应用密钥。</p>
                </details>
                <label>平台发帖权限
                  <select name="permission" defaultValue="check">
                    <option value="check">核对权限</option>
                    <option value="missing">没有权限或不确定</option>
                    <option value="ready">已获授权</option>
                  </select>
                </label>
                <label>授权截止时间（可选，本机时区）
                  <input type="datetime-local" name="expiresAt" />
                </label>
                <small>截止后停止新发送。留空时无法提前判断令牌是否过期。更新连接后需重新审核原排期。</small>
              </>
            )}
            <div className="ex-note">
              <ShieldCheck size={17} />
              <span>
                仅使用已获授权的凭据，并遵守平台条款。保存时只校验格式，凭据加密存储，到期前需手动更新。请勿填写账号登录密码。
              </span>
            </div>
          </>
        )}
        {error && (
          <div role="alert" className="ex-error">
            {error}
          </div>
        )}
        <div className="ex-actions">
          {link && !disconnect && (
            <button
              type="button"
              className="ex-disconnect"
              disabled={busy}
              onClick={() => {
                setError('')
                setDisconnect(true)
              }}
            >
              断开连接
            </button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={close}>
            取消
          </button>
          <button type="submit" disabled={busy} className={disconnect ? 'btn danger' : 'btn primary'}>
            {busy ? '处理中…' : action}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ChannelPage({ state, refresh, login, toast }: ChannelProps) {
  const [scope, setScope] = useState('all')
  const [mode, setMode] = useState('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Channel>()
  const links = new Map(state.connections.map((link) => [link.channel, link]))
  const filtered = channels
    .filter(
      (channel) =>
        (scope === 'all' || (channel.id !== 'other' && channel.region === scope)) &&
        (mode === 'all' ||
          (mode === 'linked'
            ? links.has(channel.id)
            : mode === 'direct'
              ? !!channel.fields.length
              : !channel.fields.length)) &&
        (matching(channel, query) ||
          links.get(channel.id)?.label.toLowerCase().includes(query.trim().toLowerCase())),
    )
    .sort((a, b) => Number(links.has(b.id)) - Number(links.has(a.id)))
  return (
    <div className="ex-page">
      <div className="ex-tools">
        <div className="ex-tabs" role="group" aria-label="按地区筛选">
          {Object.entries(scopes).map(([key, name]) => (
            <button key={key} aria-pressed={scope === key} onClick={() => setScope(key)}>
              {name}
            </button>
          ))}
        </div>
        <div className="ex-filter">
          <label className="ex-search">
            <Search size={16} />
            <input
              type="search"
              aria-label="搜索平台或账号"
              placeholder="搜索平台或账号"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select
            aria-label="连接状态和发布方式"
            value={mode}
            onChange={(event) => setMode(event.target.value)}
          >
            <option value="all">全部渠道</option>
            <option value="linked">已连接（{links.size}）</option>
            <option value="direct">支持直发</option>
            <option value="manual">手动发布</option>
          </select>
        </div>
      </div>
      <p className="ex-summary">
        连接账号后可定时发送已审核的文字。手动发布时，请复制文案，前往平台添加素材并完成发布。
      </p>
      <div className="ex-grid">
        {filtered.map((channel) => {
          const link = links.get(channel.id)
          const direct = !!channel.fields.length
          const modeLabel = !direct
            ? '手动发布'
            : channel.id === 'wechat'
              ? '提交公众号文章'
              : bots.has(channel.id)
                ? '群组或频道直发'
                : '账号直发'
          return (
            <article className="ex-card" key={channel.id}>
              <div className="ex-identity">
                <Platform id={channel.id} size={36} />
                <div>
                  <strong>{channel.name}</strong>
                  <p title={link?.label} className={link ? 'ex-linked' : ''}>
                    {link ? '已连接 · ' + link.label : modeLabel}
                    {channel.linkPolicy === 'restricted' ? ' · 外链受限' : ''}
                  </p>
                </div>
              </div>
              {channel.gtmTip && <p className="ex-summary">{channel.gtmTip}</p>}
              <div className="ex-bottom">
                <span>{channel.limit.toLocaleString('zh-CN')} 字符</span>
                {direct ? (
                  <button className="btn" onClick={() => (state.workspace ? setEditing(channel) : login())}>
                    <Link2 size={15} />
                    {link ? '管理连接' : '连接账号'}
                  </button>
                ) : channel.url ? (
                  <a href={channel.url} className="btn" target="_blank" rel="noreferrer">
                    前往平台
                    <ArrowUpRight size={15} />
                  </a>
                ) : (
                  <span>复制文案</span>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {!filtered.length && (
        <div className="ex-empty">
          没有符合条件的渠道
          <button
            className="btn"
            onClick={() => {
              setScope('all')
              setQuery('')
              setMode('all')
            }}
          >
            重置筛选
          </button>
        </div>
      )}
      {editing && state.workspace && (
        <ConnectionForm
          state={state}
          channel={editing}
          refresh={refresh}
          toast={toast}
          close={() => setEditing(undefined)}
        />
      )}
    </div>
  )
}

const segments: Array<{ title: string; statuses: Status[]; color: string }> = [
  { title: '直发回执', statuses: ['sent'], color: 'var(--primary)' },
  { title: '人工完成', statuses: ['done'], color: '#139a78' },
  { title: '排期与发送中', statuses: ['scheduled', 'sending'], color: '#639cf3' },
  { title: '待手动发布', statuses: ['manual'], color: '#e7a634' },
  { title: '异常', statuses: ['failed', 'unknown'], color: '#dc6277' },
  { title: '草稿', statuses: ['draft'], color: '#acb6ca' },
]

export function Analytics({ state }: { state: State }) {
  const [period, setPeriod] = useState(0)
  const today = new Date()
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - period + 1).getTime()
  const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime()
  const posts = state.posts.filter(
    (post) => post.status !== 'cancelled' && (!period || (post.due >= from && post.due < until)),
  )
  const count = (...statuses: Status[]) => posts.filter((post) => statuses.includes(post.status)).length
  const rows = channels
    .map((channel) => {
      const group = posts.filter((post) => post.channel === channel.id)
      const values = segments.map(
        (segment) => group.filter((post) => segment.statuses.includes(post.status)).length,
      )
      return { channel, total: group.length, values }
    })
    .filter((row) => row.total)
    .sort((a, b) => b.total - a.total)
  const metrics = [
    { title: '直发回执', icon: CheckCheck, value: count('sent'), detail: '平台已确认接收' },
    { title: '人工完成', icon: ClipboardCheck, value: count('done'), detail: '编辑已标记完成' },
    {
      title: '排期与发送中',
      icon: CalendarClock,
      value: count('scheduled', 'sending'),
      detail: `其中 ${count('sending')} 条正在发送`,
    },
    {
      title: '需核查',
      icon: CircleAlert,
      value: count('failed', 'unknown'),
      detail: `失败 ${count('failed')} · 回执不明 ${count('unknown')}`,
    },
  ]
  return (
    <div className="ex-page">
      <div className="ex-tools">
        <p className="ex-summary">
          {!state.workspace && '演示数据 · '}按计划发布时间统计，最多显示最近更新的 500 条，已排除取消的任务。
        </p>
        <select
          aria-label="统计时段"
          value={period}
          onChange={(event) => setPeriod(Number(event.target.value))}
        >
          <option value={0}>全部时间</option>
          <option value={7}>近 7 天</option>
          <option value={30}>近 30 天</option>
        </select>
      </div>
      <div className="ex-metrics">
        {metrics.map(({ title, icon: Icon, value, detail }) => (
          <div className="ex-card" key={title}>
            <span>
              <Icon size={16} />
              {title}
            </span>
            <strong>{value}</strong>
            <p>{detail}</p>
          </div>
        ))}
      </div>
      <section className="ex-chart">
        <div className="ex-tools">
          <strong>渠道任务分布</strong>
          <span>
            {rows.length} 个渠道 · {posts.length} 条任务
          </span>
        </div>
        <div className="ex-legend">
          {segments.map((segment) => (
            <span key={segment.title}>
              <i style={{ background: segment.color }} />
              {segment.title} <b>{count(...segment.statuses)}</b>
            </span>
          ))}
        </div>
        {rows.length ? (
          rows.map(({ channel, total, values }) => (
            <div className="ex-row" key={channel.id}>
              <div>
                <Platform id={channel.id} size={24} />
                {channel.name}
              </div>
              <div
                className="ex-bar"
                role="img"
                aria-label={segments.map(({ title }, index) => title + ' ' + values[index]).join('，')}
              >
                {segments.map((segment, index) =>
                  values[index] ? (
                    <span
                      key={segment.title}
                      title={segment.title + ' ' + values[index]}
                      style={{
                        width: (100 * values[index]) / rows[0].total + '%',
                        background: segment.color,
                      }}
                    />
                  ) : null,
                )}
              </div>
              <strong>{total}</strong>
            </div>
          ))
        ) : (
          <div className="ex-empty">所选时段内暂无任务</div>
        )}
      </section>
      <p className="ex-summary">
        每条任务对应一个渠道。直发回执包含群组和频道消息，平台接收后可能仍需审核。曝光与互动请前往各平台查看。
      </p>
    </div>
  )
}
