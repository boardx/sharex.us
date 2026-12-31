import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCheck,
  ChevronRight,
  CirclePlus,
  Compass,
  Copy,
  Cpu,
  Handshake,
  HeartHandshake,
  Layers3,
  Megaphone,
  PenTool,
  RefreshCw,
  Rocket,
  Sparkles,
  Undo2,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { State } from '../src/shared'
import { getPersona } from '../src/playbooks'
import { day } from '../src/shared'
import { runTeam, outline, transition } from '../src/team'
import type { Assignment, Phase, RecordRow, TeamAction, TeamReport, WorkBrief } from '../src/team/types'
import { api, message, toast } from './ui'
import './team.css'

const icons: Record<string, LucideIcon> = {
  strategy: Compass,
  finance: Wallet,
  brand: PenTool,
  marketing: Megaphone,
  architect: Cpu,
  delivery: Rocket,
  ux: Layers3,
  success: HeartHandshake,
  sales: Handshake,
  analytics: BarChart3,
}
const labels: Record<TeamAction, string> = {
  compose: '起草帖子',
  post: '查看帖子',
  tracking: '查看效果',
  channels: '管理渠道',
  routine: '查看 AI 计划',
  keys: '管理 API',
  billing: '查看方案',
  signup: '免费试用',
  support: '联系支持',
  calendar: '查看日历',
}
const views = ['优先处理', '本周工作', '已处理', '全部'] as const
type View = (typeof views)[number]
type Props = {
  state: State
  act: (action: TeamAction, t?: Assignment) => void
  demoId: string
  refresh: () => Promise<void>
}
const dayLabel = (time: number) =>
  new Date(time).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
function markKey(t: Assignment) {
  return { id: t.id, revision: t.revision, target: t.postId ?? null, level: t.priority }
}
function demoRecords(key: string): RecordRow[] {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    if (Array.isArray(data)) return data.filter((r) => r && typeof r.id === 'number')
  } catch {
    /* optional demo memory */
  }
  return []
}
function glyph(role: string) {
  const Icon = icons[role] ?? UsersRound
  return (
    <span className={'tmGlyph tm-' + role}>
      <Icon size={17} />
    </span>
  )
}
function shortlist(tasks: Assignment[]) {
  const seen = new Set<string>()
  return tasks.filter((t) => {
    if (t.phase !== 'open' || !t.priority || (seen.has(t.role) && t.priority < 3)) return false
    seen.add(t.role)
    return true
  })
}

export default function TeamBoard({ state, act, demoId, refresh }: Props) {
  const scope = state.workspace?.id ?? null
  const key = 'sharex-team-demo-' + demoId
  const [records, memory] = useState(() => demoRecords(key))
  const [server, receive] = useState<TeamReport>()
  const [error, fail] = useState('')
  const [view, filter] = useState<View>('优先处理')
  const [selected, choose] = useState<number>()
  const [role, focus] = useState('')
  const [busy, lock] = useState(false)
  const [pending, setPending] = useState(false)
  const [draft, show] = useState<{ signature: string; value: WorkBrief }>()
  const [limit, more] = useState(10)
  const [version, reload] = useState(0)
  const detail = useRef<HTMLElement>(null)
  const demo = useMemo(() => {
    if (scope) return undefined
    const persona = getPersona(demoId)
    return runTeam({ ...state, profile: { ...persona, plan: 'Solo', trialEnd: 0 } }, Date.now(), records)
  }, [scope, state, records, demoId])
  const report = scope ? server : demo
  useEffect(() => {
    if (!scope) return
    let live = true
    api<TeamReport>('/api/team')
      .then((data) => {
        if (!live) return
        if (data.scope !== scope) throw Error('工作区已切换，请刷新页面。')
        receive(data)
        fail('')
      })
      .catch((e) => {
        if (live) fail(message(e))
      })
    return () => {
      live = false
    }
  }, [state, scope, version])
  if (error)
    return (
      <div className="warning" role="alert">
        {error}
        <button className="textBtn" onClick={() => reload((v) => v + 1)}>
          重新读取
        </button>
      </div>
    )
  if (!report) return <p role="status">正在整理团队建议…</p>
  const { tasks, counts, roles } = report
  const tooLate = state.billing?.access === false
  const working = tasks.filter((t) => t.phase === 'working'),
    done = tasks.filter((t) => t.phase === 'done')
  const groups = { 优先处理: shortlist(tasks), 本周工作: working, 已处理: done, 全部: tasks }
  const list = role ? tasks.filter((t) => t.role === role) : groups[view]
  const current = list.find((t) => t.id === selected) ?? list[0]
  const owner = roles.find((r) => r.id === current?.role)
  const signature = current ? JSON.stringify([markKey(current), current.evidence, current.next]) : ''
  const result = draft?.signature === signature ? draft.value : undefined
  const welcome = !scope
  const templateOnly = welcome || (current?.role === 'success' && current.id >= 177)
  function selectView(next: View, staff = '') {
    focus(staff)
    filter(next)
    choose(undefined)
    more(10)
  }
  function selectTask(task: Assignment) {
    choose(task.id)
    if (window.matchMedia('(max-width: 820px)').matches)
      requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'start' }))
  }
  async function save(t: Assignment, phase: Phase) {
    lock(true)
    try {
      if (scope) {
        await api('/api/team/work', { ...markKey(t), phase })
        reload((v) => v + 1)
      } else {
        const next = [...records.filter((r) => r.id !== t.id), transition(t, phase, counts, Date.now())]
        memory(next)
        try {
          sessionStorage.setItem(key, JSON.stringify(next))
        } catch {
          /* in-memory demo */
        }
      }
      toast(
        phase === 'done'
          ? '已记录，七天后重新检查'
          : phase === 'working'
            ? '已加入本周工作，保存了当前数据'
            : '已重新打开',
      )
      if (phase === 'working') {
        selectView('本周工作')
        choose(t.id)
      } else if (phase === 'open') {
        selectView('全部', t.role)
        choose(t.id)
      } else choose(undefined)
    } catch (e) {
      toast(message(e))
      reload((v) => v + 1)
    } finally {
      lock(false)
    }
  }
  async function prepare(t: Assignment) {
    setPending(true)
    try {
      const value = !templateOnly ? await api<WorkBrief>('/api/team/brief', markKey(t)) : outline(t)
      show({ signature, value })
    } catch (e) {
      toast(message(e))
      reload((v) => v + 1)
    } finally {
      setPending(false)
    }
  }
  async function copy(content: string) {
    try {
      await navigator.clipboard.writeText(content)
      toast('已复制工作稿')
    } catch {
      toast('请选中工作稿手动复制')
    }
  }
  return (
    <div className="tm">
      <div className="tmLead">
        <div>
          <h2>{dayLabel(report.at)} · 增长例会</h2>
          <p>
            {welcome
              ? '演示数据 · 进度仅在当前标签页保留'
              : '最近更新的 ' + report.total + ' 条帖子 · 最多分析 500 条'}
            。以下为平台已接收或手动完成帖子的累计数据。
          </p>
        </div>
        <div className="tmActions">
          <button className="btn" onClick={() => refresh().catch((e) => toast(message(e)))}>
            <RefreshCw size={15} />
            重新分析
          </button>
          {welcome && (
            <button className="btn primary" onClick={() => act('signup')}>
              用我的数据 <ArrowUpRight size={15} />
            </button>
          )}
        </div>
      </div>
      <div className="tmCounts">
        {(
          [
            ['已交付', counts.delivered],
            ['链接点击', counts.clicks],
            ['线索', counts.leads],
            ['成交', counts.sales],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value.toLocaleString('zh-CN')}</strong>
          </div>
        ))}
      </div>
      <div className="tmRoles" role="group" aria-label="查看岗位的十项工作">
        {roles.map((r) => (
          <button
            key={r.id}
            aria-pressed={role === r.id}
            onClick={() => selectView(role === r.id ? '优先处理' : '全部', role === r.id ? '' : r.id)}
          >
            {glyph(r.id)}
            <span>{r.name}</span>
          </button>
        ))}
      </div>
      <div className="tmFilters" role="group" aria-label="工作进度">
        {views.map((v) => (
          <button key={v} aria-pressed={!role && view === v} onClick={() => selectView(v)}>
            {v} <span>{groups[v].length}</span>
          </button>
        ))}
        {role && (
          <button className="tmClear" onClick={() => selectView('优先处理')}>
            {owner?.name} ×
          </button>
        )}
      </div>
      {list.length && current && owner ? (
        <div className="tmColumns">
          <div className="tmList">
            {list.slice(0, limit).map((t) => (
              <button
                key={t.id}
                className="tmRow"
                aria-pressed={current.id === t.id}
                onClick={() => selectTask(t)}
              >
                {glyph(t.role)}
                <span className="tmRowText">
                  <b>{t.title}</b>
                  <small>
                    {roles.find((r) => r.id === t.role)?.name}
                    <em className={t.phase === 'open' ? 'tmP' + t.priority : ''}>
                      {t.phase === 'done'
                        ? '已处理'
                        : t.revisit
                          ? '到期复盘'
                          : t.phase === 'working'
                            ? '本周工作'
                            : ['观察', '建议', '重点', '优先'][t.priority]}
                    </em>
                  </small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            {list.length > limit && (
              <button className="btn tmMore" onClick={() => more((v) => v + 10)}>
                再看 10 项
              </button>
            )}
          </div>
          <section className="tmDetail" ref={detail} aria-label="工作详情">
            <div className="tmHead">
              {glyph(owner.id)}
              <div>
                <b>{owner.name}</b>
                <p>{owner.mission}</p>
              </div>
            </div>
            <h3>{current.title}</h3>
            <div className="tmEvidence">
              <b>{current.metric}</b>
              <p>{current.evidence}</p>
            </div>
            <p className="tmNext">{current.next}</p>
            {current.since && current.baseline && (
              <div className="tmDelta">
                <b>
                  {current.phase === 'done' ? '已记录' : dayLabel(current.since + 7 * day) + ' 复盘'} ·{' '}
                  {dayLabel(current.since)} 起
                </b>
                <p>全工作区计数变化（含帖子移出样本的影响，无法归因于本项工作）</p>
                {(['clicks', 'leads', 'sales'] as const).map((field, i) => (
                  <span key={field}>
                    {['点击', '线索', '成交'][i]}{' '}
                    {(counts[field] - current.baseline![field]).toLocaleString('zh-CN', {
                      signDisplay: 'always',
                    })}
                  </span>
                ))}
              </div>
            )}
            <div className="tmActions">
              <button className="btn primary" onClick={() => act(current.action, current)}>
                {labels[current.action]}
                <ArrowRight size={15} />
              </button>
              {!tooLate && current.phase === 'open' && (
                <button className="btn" disabled={busy} onClick={() => save(current, 'working')}>
                  <CirclePlus size={15} />
                  加入本周
                </button>
              )}
              {!tooLate && current.phase !== 'done' && (
                <button className="btn" disabled={busy} onClick={() => save(current, 'done')}>
                  <Check size={15} />
                  标记完成
                </button>
              )}
              {!tooLate && current.phase !== 'open' && (
                <button className="btn" disabled={busy} onClick={() => save(current, 'open')}>
                  <Undo2 size={15} />
                  重新打开
                </button>
              )}
            </div>
            {!tooLate && (
              <div className="tmBrief">
                <div className="tmActions">
                  <button className="btn ai" disabled={pending} onClick={() => prepare(current)}>
                    <Sparkles size={15} />
                    {pending
                      ? '正在生成…'
                      : templateOnly
                        ? '预览工作稿'
                        : result
                          ? '重新生成'
                          : '生成 AI 工作稿'}
                  </button>
                  {result && (
                    <button
                      className="textBtn"
                      onClick={() =>
                        copy([current.title, result.proposal, result.deliverable, result.review].join('\n\n'))
                      }
                    >
                      <Copy size={14} />
                      复制工作稿
                    </button>
                  )}
                </div>
                {result ? (
                  <div aria-live="polite">
                    <small>
                      {result.source === 'ai'
                        ? 'Workers AI 草稿 · 请核实后使用'
                        : welcome
                          ? '演示模板 · 注册后可使用 AI'
                          : templateOnly
                            ? '账单工作模板'
                            : '规则模板 · 本次未取得可用的 AI 结果'}{' '}
                      · 离开本页前请复制
                    </small>
                    <b>执行建议</b>
                    <p>{result.proposal}</p>
                    <b>工作稿</b>
                    <p>{result.deliverable}</p>
                    <b>如何复盘</b>
                    <p>{result.review}</p>
                  </div>
                ) : (
                  <small>
                    {welcome
                      ? '演示使用规则模板，注册后可生成专属工作稿。'
                      : templateOnly
                        ? '此项使用账单模板，不调用 AI。'
                        : '使用今日 AI 额度。诊断、简报及相关编辑片段交给 Workers AI 处理。'}
                    仅供审核，不会自动发布。
                  </small>
                )}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="tmEmpty">
          <CheckCheck size={30} />
          <b>
            {view === '已处理'
              ? '还没有已处理的工作'
              : view === '本周工作'
                ? '为本周选择一项工作'
                : '暂无优先事项'}
          </b>
          <button className="btn" onClick={() => selectView('全部')}>
            查看全部工作
          </button>
        </div>
      )}
    </div>
  )
}
