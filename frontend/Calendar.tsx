import { useState } from 'react'
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  SlidersHorizontal,
  Ellipsis,
  CalendarPlus,
  Search,
  X,
} from 'lucide-react'
import type { Post } from '../src/shared'
import { getChannel, channels } from '../src/channels'
import { Art, Platform, StatusLabel, clock, dateAt, dateKey, monday, statusNames } from './ui'

type Callbacks = { open: (post: Post) => void; create: (date?: Date) => void }
const days = ['一', '二', '三', '四', '五', '六', '日']
const isToday = (d: Date) => dateKey(d) === dateKey(new Date())
const dateText = (d: Date) => d.getFullYear() + '年' + (d.getMonth() + 1) + '月'
function Card({ p, open }: { p: Post; open: (p: Post) => void }) {
  return (
    <button className="postCard" onClick={() => open(p)}>
      <div className="cardTop">
        <Platform id={p.channel} size={23} />
        <time>{clock(p.due)}</time>
        <Ellipsis className="more" size={16} />
      </div>
      {p.art !== undefined && <Art n={p.art} />}
      <div className="cardCopy">{p.content}</div>
      <StatusLabel p={p} />
    </button>
  )
}
export function Rows({
  posts,
  open,
  create,
  filterable = false,
}: { posts: Post[]; filterable?: boolean } & Callbacks) {
  const [q, setQ] = useState('')
  const [ch, setCh] = useState('')
  const [camp, setCamp] = useState('')
  const campaigns = [...new Set(posts.map((p) => p.campaign).filter((x): x is string => !!x))]
  const filtered = filterable
    ? posts.filter(
        (p) =>
          (!ch || p.channel === ch) &&
          (!camp || p.campaign === camp) &&
          [p.content, p.campaign, p.destination].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
      )
    : posts
  return (
    <div className="stack">
      {filterable && posts.length > 0 && (
        <div className="filterBar">
          <div className="query">
            <Search size={16} />
            <input
              value={q}
              aria-label="搜索草稿或活动"
              placeholder="搜索草稿、活动或链接"
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select aria-label="按渠道筛选草稿" value={ch} onChange={(e) => setCh(e.target.value)}>
            <option value="">全部渠道（{posts.length}）</option>
            {channels
              .filter((c) => posts.some((p) => p.channel === c.id))
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          {campaigns.length > 0 && (
            <select aria-label="按活动筛选草稿" value={camp} onChange={(e) => setCamp(e.target.value)}>
              <option value="">全部活动</option>
              {campaigns.map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {(q || ch || camp) && (
            <button
              className="icon"
              title="清除草稿筛选"
              onClick={() => {
                setQ('')
                setCh('')
                setCamp('')
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
      )}
      <div className="rows">
        {filtered.length ? (
          filtered.map((p) => (
            <button className="rowItem" key={p.id} onClick={() => open(p)}>
              <Platform id={p.channel} size={28} />
              <strong>{getChannel(p.channel)?.name}</strong>
              <div className="summary">
                {p.campaign ? `【${p.campaign}】` : ''}
                {p.content}
              </div>
              <span>
                {dateKey(new Date(p.due))} · {clock(p.due)}
              </span>
              <StatusLabel p={p} />
              <ChevronRight size={15} />
            </button>
          ))
        ) : (
          <div className="empty">
            <CalendarPlus />
            <b>{posts.length ? '没有匹配筛选条件的草稿' : '暂时没有内容'}</b>
            <button
              className="btn"
              onClick={() => {
                if (posts.length) {
                  setQ('')
                  setCh('')
                  setCamp('')
                } else create()
              }}
            >
              {posts.length ? '重置筛选' : '新建帖子'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
type Props = {
  posts: Post[]
  date: Date
  setDate: (d: Date) => void
  channel: string
  setChannel: (s: string) => void
} & Callbacks
export function Calendar({ posts, date, setDate, create, open, channel, setChannel }: Props) {
  const [view, setView] = useState<'week' | 'month' | 'list'>(window.innerWidth < 730 ? 'list' : 'week')
  const [status, setStatus] = useState('')
  const [filter, showFilter] = useState(false)
  const [q, setQ] = useState('')
  const month = view === 'month'
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const start = monday(month ? first : date)
  const last = dateAt(new Date(date.getFullYear(), date.getMonth() + 1, 1), -1)
  const count = month ? Math.round((+monday(last) - +start) / 604800000 + 1) * 7 : 7
  const dates = Array.from({ length: count }, (_, i) => dateAt(start, i))
  const visible = posts
    .filter(
      (p) =>
        (!channel || p.channel === channel) &&
        (!status ? p.status !== 'cancelled' : p.status === status) &&
        p.content.toLowerCase().includes(q.trim().toLowerCase()),
    )
    .sort((a, b) => a.due - b.due)
  const period = visible.filter(p => p.due >= +start && p.due < +dateAt(start, count))
  const move = (dir: number) =>
    setDate(month ? new Date(date.getFullYear(), date.getMonth() + dir, 1) : dateAt(date, dir * 7))
  const active = !!channel || !!status || !!q
  return (
    <div className="calendar">
      <div className="tools">
        <div className="period">
          <h2>{dateText(date)}</h2>
          <div className="arrows">
            <button className="icon" aria-label="上一页" onClick={() => move(-1)}>
              <ChevronLeft size={17} />
            </button>
            <button className="icon" aria-label="下一页" onClick={() => move(1)}>
              <ChevronRight size={17} />
            </button>
          </div>
          <button className="btn todayBtn" onClick={() => setDate(new Date())}>
            今天
          </button>
        </div>
        <div className="views">
          <button
            className={'btn toolFilter ' + (active || filter ? 'active' : '')}
            onClick={() => showFilter(!filter)}
          >
            <SlidersHorizontal size={15} />
            筛选{active ? ' · ' + [channel, status, q].filter(Boolean).length : ''}
          </button>
          <div className="tabs">
            {(
              [
                ['week', CalendarRange, '周'],
                ['month', CalendarDays, '月'],
                ['list', List, '列表'],
              ] as const
            ).map(([key, Icon, label]) => (
              <button className={view === key ? 'on' : ''} onClick={() => setView(key)} key={key}>
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="calendarSummary" role="status">
        {Intl.DateTimeFormat().resolvedOptions().timeZone} · 当前范围 {period.length} 条 · 已排期 {period.filter(p=>p.status==='scheduled').length} 条 · 待处理 {period.filter(p=>['manual','failed','unknown'].includes(p.status)).length} 条
      </p>
      {(filter || active) && (
        <div className="filterBar">
          <div className="query">
            <Search size={16} />
            <input value={q} placeholder="搜索文案" onChange={(e) => setQ(e.target.value)} />
          </div>
          <select aria-label="筛选渠道" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">全部渠道</option>
            {channels.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select aria-label="筛选状态" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部状态</option>
            {Object.entries(statusNames).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          <button
            className="icon"
            title="清除筛选"
            onClick={() => {
              setQ('')
              setStatus('')
              setChannel('')
              showFilter(false)
            }}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {view === 'list' ? (
        <div className="listView">
          <p>
            {dateKey(start)} 至 {dateKey(dates[6])}
          </p>
          <Rows
            posts={visible.filter((p) => p.due >= +start && p.due < +dateAt(start, 7))}
            open={open}
            create={create}
          />
        </div>
      ) : (
        <div className="scrollCalendar">
          <div className={'board ' + view}>
            {dates.slice(0, 7).map((d, i) => (
              <div key={i} className={'dayHeading ' + (isToday(d) && !month ? 'current' : '')}>
                <span>周{days[i]}</span>
                {!month && <b>{d.getDate()}</b>}
              </div>
            ))}
            {dates.map((d) => {
              const list = visible.filter((p) => dateKey(new Date(p.due)) === dateKey(d))
              return (
                <div
                  key={dateKey(d)}
                  className={
                    'column ' +
                    (isToday(d) ? 'current ' : '') +
                    (month && d.getMonth() !== date.getMonth() ? 'outside' : '')
                  }
                >
                  {month && (
                    <button
                      className="dayNumber"
                      onClick={() => {
                        setDate(d)
                        setView('week')
                      }}
                    >
                      {d.getDate()}
                    </button>
                  )}
                  {list.map((p) =>
                    month ? (
                      <button className="monthPost" key={p.id} onClick={() => open(p)}>
                        <Platform id={p.channel} size={17} />
                        {clock(p.due)} <span>{p.content}</span>
                      </button>
                    ) : (
                      <Card key={p.id} p={p} open={open} />
                    ),
                  )}
                  <button
                    className={'addSlot ' + (list.length ? '' : 'blank')}
                    aria-label={dateKey(d) + ' 添加帖子'}
                    onClick={() => create(dateAt(d, 0, 10))}
                  >
                    <Plus size={17} />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
