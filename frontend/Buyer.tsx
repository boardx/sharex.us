import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BadgeDollarSign,
  CheckCircle2,
  Clock3,
  Download,
  Layers3,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import {
  runBuyerAudit,
  type BuyerAction,
  type BuyerAuditReport,
  type BuyerDimensionId,
  type BuyerPersonaId,
  type BuyerRoundCheck,
} from '../src/buyer'
import { buildMonthlyReviewMarkdown } from '../src/kits'
import type { State } from '../src/shared'
import { api, toast } from './ui'
import './buyer.css'

const actionLabels: Record<BuyerAction, string> = {
  compose: '去起草内容',
  post: '打开该帖子',
  tracking: '查看效果追踪',
  channels: '配置渠道连接',
  routine: '配置周期创作',
  keys: '管理 API 密钥',
  billing: '查看方案与订阅',
  signup: '开启 7 天免卡试用',
  support: '联系支持',
  calendar: '打开排期日历',
  profile: '完善定位与档案',
}

const statusLabels = {
  ready: '已就绪',
  attention: '待优化',
  blocker: '首单阻塞',
} as const

const formatUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (cents: number) => formatUsd.format(cents / 100)

type StatusFilter = 'all' | 'todo' | 'ready'

export default function BuyerBoard({
  state,
  act,
}: {
  state: State
  act: (action: BuyerAction, check?: BuyerRoundCheck) => void
}) {
  const localReport = useMemo(() => runBuyerAudit(state), [state])
  const [remoteReport, setRemoteReport] = useState<BuyerAuditReport | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [personaFilter, setPersonaFilter] = useState<BuyerPersonaId | 'ALL'>('ALL')
  const [dimFilter, setDimFilter] = useState<BuyerDimensionId | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [selectedId, setSelectedId] = useState<number>(201)

  useEffect(() => {
    if (!state.workspace) {
      setRemoteReport(null)
      return
    }
    let cancelled = false
    setSyncing(true)
    api<BuyerAuditReport>('/api/buyer')
      .then((res) => {
        if (!cancelled) setRemoteReport(res)
      })
      .catch(() => {
        // Fallback to deterministic local audit on same state
      })
      .finally(() => {
        if (!cancelled) setSyncing(false)
      })
    return () => {
      cancelled = true
    }
  }, [state.workspace?.id, state.posts.length, state.keys?.length, state.billing?.status])

  const report = state.workspace && remoteReport?.scope === state.workspace.id ? remoteReport : localReport
  const { receipt, personas, dimensions, comparisons, checks } = report
  const activePersona = personaFilter === 'ALL' ? null : personas.find((p) => p.id === personaFilter) ?? null

  const filteredChecks = useMemo(() => {
    return checks.filter((c) => {
      if (dimFilter !== 'all' && c.dimension !== dimFilter) return false
      if (statusFilter === 'ready' && c.status !== 'ready') return false
      if (statusFilter === 'todo' && c.status === 'ready') return false
      return true
    })
  }, [checks, dimFilter, statusFilter])

  const selected =
    filteredChecks.find((c) => c.id === selectedId) ??
    filteredChecks[0] ??
    checks.find((c) => c.id === selectedId) ??
    checks[0]

  const personaUnresolvedCount = useMemo(() => {
    if (!activePersona) return 0
    return checks.reduce((acc, c) => {
      const issue = c.issues.find((i) => i.personaId === activePersona.id)
      return acc + (issue && !issue.resolved ? 1 : 0)
    }, 0)
  }, [checks, activePersona])

  return (
    <div className="byPage">
      <header className="byHero">
        <div className="byHeroTop">
          <div>
            <span className="byKicker">
              <ShieldCheck size={15} />
              R201–R300 付费买家第一视角 · 10 虚拟角色 × 100 轮（1,000 项质询）
            </span>
            <h2>首单转化与 2027 价值体检圆桌{!state.workspace ? ' · 演示预览' : ''}</h2>
            <p>
              从 10 类真实买单决策人的挑剔视角，实时核对您的双语内容、归因短链、MCP 权限与工具回本倍数。
            </p>
          </div>
          <div className="byHeroActions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                const md = buildMonthlyReviewMarkdown(
                  report,
                  state.workspace?.name ?? state.profile?.name ?? '演示工作区',
                )
                const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
                const link = document.createElement('a')
                link.href = URL.createObjectURL(blob)
                link.download = 'sharex-monthly-review.md'
                link.click()
                setTimeout(() => URL.revokeObjectURL(link.href), 1000)
                toast('已导出月度 GTM 体检复盘报告')
              }}
            >
              <Download size={14} />
              导出月度复盘 (.md)
            </button>
            {!state.workspace ? (
              <button className="btn primary" onClick={() => act('signup')}>
                <Sparkles size={15} />
                用我的业务数据免费试用
              </button>
            ) : (
              <button
                className="btn"
                disabled={syncing}
                onClick={() => {
                  setSyncing(true)
                  api<BuyerAuditReport>('/api/buyer')
                    .then(setRemoteReport)
                    .finally(() => setSyncing(false))
                }}
              >
                <RefreshCw size={14} />
                {syncing ? '正在核验…' : '重新扫描'}
              </button>
            )}
          </div>
        </div>

        <div className="byReceipt" aria-label="买家价值与 TCO 收据">
          <div>
            <small>首单闭环就绪度</small>
            <strong>{receipt.firstOrderReadinessPct}%</strong>
            <span>
              已就绪 {receipt.readyCount} · 待优化 {receipt.attentionCount} · 阻塞 {receipt.blockerCount}
            </span>
          </div>
          <div>
            <small>已归因业务销售额</small>
            <strong>{money(receipt.attributedRevenueCents)}</strong>
            <span>
              点击 {receipt.totalClicks} · 线索 {receipt.verifiedLeads} · 成交 {receipt.verifiedSales} 单
            </span>
          </div>
          <div>
            <small>单次点击产值（EPC）</small>
            <strong>{receipt.totalClicks ? money(receipt.revenuePerClickCents) : '—'}</strong>
            <span>
              单线索均产值 {receipt.verifiedLeads ? money(receipt.revenuePerLeadCents) : '—'}
            </span>
          </div>
          <div>
            <small>推荐方案月费覆盖</small>
            <strong>{receipt.feeCoverageMultiple}×</strong>
            <span>
              推荐 {receipt.recommendedPlan} (${receipt.monthlyPriceUsd}/月) · 比组合栈省 $
              {receipt.stackSavingsVsPostizDubUsd}/月
            </span>
          </div>
        </div>
      </header>

      <section className="bySection" aria-label="十位虚拟付费买家角色圆桌">
        <div className="byBarTitle">
          <span className="line">
            <UsersRound size={16} />
            <b>选择虚拟付费买家角色视角（10 人圆桌）</b>
          </span>
          <small>点击角色高亮其最关心的买单触发点与一票否决项</small>
        </div>
        <div className="byPersonas" role="group" aria-label="买家角色筛选">
          <button
            type="button"
            className={personaFilter === 'ALL' ? 'on' : ''}
            aria-pressed={personaFilter === 'ALL'}
            onClick={() => setPersonaFilter('ALL')}
          >
            全部 10 角色
          </button>
          {personas.map((p) => (
            <button
              type="button"
              key={p.id}
              className={personaFilter === p.id ? 'on' : ''}
              aria-pressed={personaFilter === p.id}
              onClick={() => setPersonaFilter(p.id)}
            >
              <b>{p.id}</b> {p.name} · {p.role}
            </button>
          ))}
        </div>
        {activePersona && (
          <div className="byPersonaCard">
            <div className="byPersonaHead">
              <strong>
                {activePersona.id} {activePersona.name}（{activePersona.role}）
              </strong>
              <span className="byBadge">
                匹配 {activePersona.targetPlan} · 预算 ${activePersona.monthlyBudgetUsd}/月 · 待解疑问{' '}
                {personaUnresolvedCount} / 100
              </span>
            </div>
            <div className="byPersonaGrid">
              <p>
                <b>对比替代方案：</b>
                {activePersona.alternatives}
              </p>
              <p>
                <b>立即买单触发点：</b>
                {activePersona.payTrigger}
              </p>
              <p>
                <b>一票否决红线：</b>
                {activePersona.dealbreaker}
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="bySection" aria-label="十大商业与产品维度">
        <div className="byDims" role="tablist" aria-label="迭代维度筛选">
          <button
            type="button"
            role="tab"
            aria-selected={dimFilter === 'all'}
            className={dimFilter === 'all' ? 'on' : ''}
            onClick={() => setDimFilter('all')}
          >
            <span>全部维度</span>
            <small>{receipt.readyCount}/100</small>
          </button>
          {dimensions.map((d) => (
            <button
              type="button"
              role="tab"
              key={d.id}
              aria-selected={dimFilter === d.id}
              className={dimFilter === d.id ? 'on' : ''}
              onClick={() => {
                setDimFilter(d.id)
                const firstInDim = checks.find((c) => c.dimension === d.id)
                if (firstInDim) setSelectedId(firstInDim.id)
              }}
            >
              <span>{d.name}</span>
              <small>
                {d.ready}/{d.total}
              </small>
            </button>
          ))}
        </div>

        <div className="byStatusRow">
          <div className="tabs" role="group" aria-label="检查状态筛选">
            {(
              [
                ['all', `全部（${checks.length}）`],
                ['todo', `待处理（${receipt.attentionCount + receipt.blockerCount}）`],
                ['ready', `已就绪（${receipt.readyCount}）`],
              ] as const
            ).map(([k, label]) => (
              <button
                type="button"
                key={k}
                className={statusFilter === k ? 'on' : ''}
                aria-pressed={statusFilter === k}
                onClick={() => setStatusFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
          <small className="byTimeHint">
            <Clock3 size={13} /> 预计每月为您省下约 {receipt.estimatedHoursSavedMonthly} 小时手工跨工具对账工时
          </small>
        </div>

        <div className="byWorkspace">
          <div className="byList" role="list" aria-label="百轮体检清单">
            {filteredChecks.length === 0 ? (
              <div className="byEmpty">
                当前筛选下没有待处理问题。
                <button type="button" className="btn" onClick={() => setStatusFilter('all')}>
                  查看全部 100 轮
                </button>
              </div>
            ) : (
              filteredChecks.map((item) => {
                const personaIssue = activePersona
                  ? item.issues.find((i) => i.personaId === activePersona.id)
                  : null
                return (
                  <button
                    type="button"
                    role="listitem"
                    key={item.id}
                    className={'byRow ' + (selected?.id === item.id ? 'active ' : '') + item.status}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="byRowTop">
                      <span className="byRoundId">R{item.id}</span>
                      <b>{item.title}</b>
                      <span className={'byPill ' + item.status}>{statusLabels[item.status]}</span>
                    </div>
                    <small className="byMetric">{item.metric}</small>
                    {personaIssue && (
                      <small className={'byPersonaFocus ' + (personaIssue.resolved ? 'ok' : 'warn')}>
                        {activePersona?.name}：{personaIssue.question}
                      </small>
                    )}
                  </button>
                )
              })
            )}
          </div>

          {selected && (
            <article className="byDetail" aria-label="当前轮次体检与十人圆桌讨论">
              <div className="byDetailHead">
                <div>
                  <span className="byRoundTag">
                    <Layers3 size={14} /> R{selected.id} ·{' '}
                    {dimensions.find((d) => d.id === selected.dimension)?.name}
                  </span>
                  <h3>{selected.title}</h3>
                </div>
                <span className={'byPill ' + selected.status}>{statusLabels[selected.status]}</span>
              </div>

              <div className="byMetaCards">
                <div>
                  <small>当前工作区实测指标</small>
                  <strong>{selected.metric}</strong>
                  <p>{selected.evidence}</p>
                </div>
                <div>
                  <small>竞品与开源基准参照</small>
                  <p>{selected.competitorAnchor}</p>
                  <small className="byWhy">
                    <b>首单与百万美金推进理由：</b>
                    {selected.firstSaleWhy}
                  </small>
                </div>
              </div>

              <div className="byNextBox">
                <div>
                  <strong>下一步闭环建议</strong>
                  <p>{selected.next}</p>
                </div>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => act(selected.action, selected)}
                >
                  {actionLabels[selected.action]}
                  <ArrowRight size={15} />
                </button>
              </div>

              <div className="byRoundtable">
                <h4>
                  10 位虚拟付费买家本轮圆桌质询（已解答{' '}
                  {selected.issues.filter((i) => i.resolved).length} / 10）
                </h4>
                <div className="byIssues">
                  {selected.issues.map((issue) => {
                    const p = personas.find((x) => x.id === issue.personaId)!
                    const highlighted = personaFilter === issue.personaId
                    return (
                      <div
                        key={issue.personaId}
                        className={
                          'byIssue ' +
                          (issue.resolved ? 'resolved ' : 'open ') +
                          (highlighted ? 'highlight' : '')
                        }
                      >
                        <div className="byIssueTop">
                          <span>
                            {issue.resolved ? (
                              <CheckCircle2 size={15} className="okIcon" />
                            ) : (
                              <AlertTriangle size={15} className="warnIcon" />
                            )}
                            <b>
                              {p.id} {p.name}
                            </b>{' '}
                            <small>（{p.role}）</small>
                          </span>
                          <small>{issue.resolved ? '已闭环' : '待完善'}</small>
                        </div>
                        <p className="byQuestion">问：{issue.question}</p>
                        <p className="byAnswer">答：{issue.resolution}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </article>
          )}
        </div>
      </section>

      <details className="bySection byTcoDetails">
        <summary>
          <BadgeDollarSign size={16} />
          展开核对：与商业竞品组合及开源自建（Postiz / Dub / Taplio / Buffer）月度 TCO 全景对账
        </summary>
        <div className="byTcoList">
          {comparisons.map((c) => (
            <div key={c.id} className="byTcoItem">
              <div className="byTcoTop">
                <strong>{c.label}</strong>
                <span>
                  月费 <b>${c.monthlyCostUsd}</b> · 综合 TCO <b>${c.effectiveTcoUsd}/月</b>
                </span>
              </div>
              <p>{c.verdict}</p>
              <small>
                双语本土合规：{c.hasBilingualCnGlobal ? '支持' : '缺失'} ｜ 人审 MCP：{c.hasHumanApprovedMcp ? '支持' : '缺失'} ｜ 成交金额归因：{c.hasRevenueAttribution ? '支持' : '缺失'}
              </small>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
