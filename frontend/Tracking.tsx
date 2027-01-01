import { useState } from 'react'
import {
  BadgeDollarSign,
  ChevronRight,
  ClipboardList,
  Download,
  Lightbulb,
  Link2,
  Megaphone,
  MousePointerClick,
  Plus,
  Repeat2,
  Search,
  ShoppingBag,
  UsersRound,
  X,
} from 'lucide-react'
import { getChannel } from '../src/channels'
import {
  buildPartnerPilotReadout,
  computeTrialAssetReceipt,
  landingCaptureSnippet,
  serverEventSnippet,
} from '../src/kits'
import type { Post, State } from '../src/shared'
import { Analytics } from './Extras'
import { dateAt, dateKey, Platform, StatusLabel, toast } from './ui'
import './tracking.css'

type TrackingProps = {
  state: State
  open: (p: Post) => void
  create: () => void
  iterate?: (p: Post) => void
}
type Group = 'channel' | 'campaign'
type Metric = 'clicks' | 'leads' | 'sales' | 'revenue_cents'
const metrics: Record<Metric, string> = {
  clicks: '点击',
  leads: '线索',
  sales: '成交',
  revenue_cents: '销售额',
}
const formatUSD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (cents: number) => formatUSD.format(cents / 100)
const count = (value: number) => value.toLocaleString('zh-CN')
const ratio = (a: number, b: number) =>
  b ? (a / b).toLocaleString('zh-CN', { style: 'percent', maximumFractionDigits: 2 }) : '—'
const channel = (id: string) => getChannel(id)?.name ?? id
const groupTitle = (by: Group, key: string) => (by === 'channel' ? channel(key) : key || '未命名活动')
const tracked = (post: Post) =>
  !!(
    post.clicks ||
    post.leads ||
    post.sales ||
    post.revenue_cents ||
    ((post.campaign || post.destination) && !['draft', 'cancelled'].includes(post.status))
  )

function totals(posts: Post[]) {
  const result = { clicks: 0, leads: 0, sales: 0, revenue_cents: 0 }
  for (const post of posts) {
    result.clicks += post.clicks ?? 0
    result.leads += post.leads ?? 0
    result.sales += post.sales ?? 0
    result.revenue_cents += post.revenue_cents ?? 0
  }
  return result
}

function csvCell(v: string | number) {
  const s = String(v).replaceAll('"', '""')
  return /[",\r\n]/.test(s) ? `"${s}"` : s
}

function exportAttributionCsv(posts: Post[]) {
  const header = [
    'post_id',
    'channel',
    'campaign',
    'status',
    'due_date',
    'clicks',
    'leads',
    'sales',
    'revenue_usd',
    'click_to_lead_pct',
    'lead_to_sale_pct',
  ]
  const lines = [
    header.join(','),
    ...posts.map((p) => {
      const c = p.clicks ?? 0
      const l = p.leads ?? 0
      const s = p.sales ?? 0
      const r = ((p.revenue_cents ?? 0) / 100).toFixed(2)
      return [
        p.id,
        channel(p.channel),
        p.campaign || '未命名活动',
        p.status,
        dateKey(new Date(p.due)),
        c,
        l,
        s,
        r,
        c ? ((l / c) * 100).toFixed(2) : '0.00',
        l ? ((s / l) * 100).toFixed(2) : '0.00',
      ]
        .map(csvCell)
        .join(',')
    }),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'sharex-attribution.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  toast('已导出成效归因 CSV')
}

function downloadPilotReadout(state: State, posts: Post[], adviceText: string) {
  const md = buildPartnerPilotReadout(state, posts, adviceText)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'sharex-7day-pilot-readout.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  toast('已下载 7 天试点汇报简报')
}

async function copyChecklist(posts: Post[], adviceText: string) {
  const sum = totals(posts)
  const byChannel = new Map<string, Post[]>()
  for (const p of posts) {
    byChannel.set(p.channel, [...(byChannel.get(p.channel) ?? []), p])
  }
  const topChannel = [...byChannel.entries()]
    .map(([k, list]) => ({ name: channel(k), ...totals(list) }))
    .sort((a, b) => b.revenue_cents - a.revenue_cents || b.leads - a.leads || b.clicks - a.clicks)[0]
  const report = [
    '# ShareX 7 天获客复盘与下一轮测试清单',
    `- 统计范围：${posts.length} 条追踪帖子｜点击 ${sum.clicks}｜线索 ${sum.leads}（${ratio(sum.leads, sum.clicks)}）｜成交 ${sum.sales}｜销售额 ${money(sum.revenue_cents)}`,
    topChannel
      ? `- 当前主力渠道：${topChannel.name}（点击 ${topChannel.clicks} / 线索 ${topChannel.leads} / 成交 ${topChannel.sales} / ${money(topChannel.revenue_cents)}）`
      : '- 当前主力渠道：待积累样本',
    `- 漏斗诊断建议：${adviceText}`,
    '- 下一轮 7 天双帖对比动作：保留表现最佳的同一 HTTPS 落地页与目标受众，仅替换开场提问或行动号召（A/B 双角度），7 天后再次核对有效线索成本。',
  ].join('\n')
  try {
    await navigator.clipboard.writeText(report)
    toast('已复制下一轮获客复盘清单')
  } catch {
    toast('无法自动复制，请检查浏览器剪贴板权限')
  }
}

function insight(posts: Post[]) {
  const sorted = [...posts].sort((a, b) => (b.clicks ?? 0) - (a.clicks ?? 0))
  const top = sorted[0]
  const where = (p: Post) => channel(p.channel) + (p.campaign ? '「' + p.campaign + '」' : '')
  const check = sorted.find((p) => (p.leads ?? 0) > (p.clicks ?? 0) || (p.sales ?? 0) > (p.leads ?? 0))
  const gap = sorted.find((p) => p.clicks && !p.leads)
  const active = sorted.find((p) => p.leads && !p.sales)
  if (check)
    return {
      post: check,
      text: where(check) + ' 的线索或成交多于上一环节。请核对线下补录和接口回传是否重复，再比较转化表现。',
    }
  if (gap)
    return {
      post: gap,
      text:
        where(gap) +
        ' 的一条帖子有 ' +
        count(gap.clicks!) +
        ' 次点击，尚无线索。先测试落地页表单能否正确回传，再调整行动提示。',
    }
  if (active)
    return {
      post: active,
      text:
        where(active) +
        ' 的一条帖子记录了 ' +
        count(active.leads!) +
        ' 条线索，尚无成交。先核对跟进进度，再确认订单是否已回传。',
    }
  if (top.clicks) {
    const best = [...sorted].sort((a, b) => (b.revenue_cents ?? 0) - (a.revenue_cents ?? 0))[0]
    return {
      post: best,
      text:
        where(best) +
        ' 的一条帖子记录了 ' +
        count(best.sales ?? 0) +
        ' 笔成交。可以复用同一落地页，只替换开场文案，比较两版的线索与成交。',
    }
  }
  const linked = sorted.find((p) => p.destination)
  return linked
    ? {
        post: linked,
        text: '暂未记录点击。发布后请在原平台检查专属链接能否正常打开，测试请求也会计入点击次数。',
      }
    : {
        post: top,
        text: '这些帖子尚未填写落地页。下次创建帖子时添加落地页地址，生成专属链接后即可追踪点击。',
      }
}

function Funnel({
  posts,
  planCents,
  open,
  iterate,
}: Pick<TrackingProps, 'open' | 'iterate'> & { posts: Post[]; planCents: number }) {
  const { clicks, leads, sales, revenue_cents } = totals(posts)
  const advice = insight(posts)
  const epc = clicks ? money(revenue_cents / clicks) : '—'
  const leadValue = leads ? money(revenue_cents / leads) : '—'
  const coverage = planCents > 0 ? (revenue_cents / planCents).toFixed(1) + '×' : '—'
  const stages = [
    { icon: MousePointerClick, name: '链接点击', value: count(clicks), note: posts.length + ' 条追踪帖子' },
    { icon: UsersRound, name: '新增线索', value: count(leads), note: '线索 / 点击  ' + ratio(leads, clicks) },
    { icon: ShoppingBag, name: '成交笔数', value: count(sales), note: '成交 / 线索  ' + ratio(sales, leads) },
    {
      icon: BadgeDollarSign,
      name: '销售额 · USD',
      value: money(revenue_cents),
      note: '客单价  ' + (sales ? money(revenue_cents / sales) : '—'),
    },
  ]
  return (
    <section className="gt-box" aria-label="转化漏斗">
      <div className="gt-funnel">
        {stages.map(({ icon: Icon, name, value, note }, i) => (
          <div key={name}>
            <span>
              <Icon size={17} />
              {name}
            </span>
            <strong className={value.length > 11 ? 'gt-long' : ''}>{value}</strong>
            <small>{note}</small>
            {i < 3 && <ChevronRight className="gt-arrow" size={18} />}
          </div>
        ))}
      </div>
      <div className="gt-units" aria-label="买家单位经济指标">
        <span>
          单次点击产值（EPC） <b>{epc}</b>
        </span>
        <span>
          单条线索均产值 <b>{leadValue}</b>
        </span>
        <span>
          方案月费覆盖参考 <b>{coverage}</b>
        </span>
      </div>
      <div className="gt-insight">
        <Lightbulb size={17} />
        <p>{advice.text}</p>
        {iterate && (
          <button onClick={() => iterate(advice.post)}>
            <Repeat2 size={14} />
            复用改写
          </button>
        )}
        <button onClick={() => open(advice.post)}>
          查看帖子
          <ChevronRight size={15} />
        </button>
      </div>
    </section>
  )
}

function Comparison({ posts, open }: Pick<TrackingProps, 'open'> & { posts: Post[] }) {
  const [by, group] = useState<Group>('channel')
  const [sort, rank] = useState<Metric>(() =>
    posts.some((p) => p.revenue_cents) ? 'revenue_cents' : 'clicks',
  )
  const [selected, filter] = useState<string | null>(null)
  const [query, search] = useState('')
  const [limit, show] = useState(8)
  const [visible, more] = useState(6)
  const groups = new Map<string, Post[]>()
  for (const post of posts) {
    const key = post[by] ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(post)
  }
  const rows = Array.from(groups, ([key, items]) => ({ key, n: items.length, ...totals(items) })).sort(
    (a, b) => b[sort] - a[sort] || b.clicks - a.clicks,
  )
  const max = rows[0][sort]
  const valid = selected !== null && groups.has(selected)
  const candidates = valid ? groups.get(selected)! : posts
  const filtered = candidates
    .filter((p) =>
      [p.content, p.destination, p.channel, channel(p.channel), p.campaign]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => (b[sort] ?? 0) - (a[sort] ?? 0) || b.due - a.due)
  const reset = () => {
    filter(null)
    search('')
    show(8)
  }
  return (
    <>
      <section className="gt-box">
        <div className="gt-row gt-title">
          <h2>表现对比</h2>
          <div className="tabs" role="group" aria-label="对比方式">
            {(['channel', 'campaign'] as const).map((k) => (
              <button
                key={k}
                className={by === k ? 'on' : ''}
                aria-pressed={by === k}
                onClick={() => {
                  group(k)
                  reset()
                  more(6)
                }}
              >
                {k === 'channel' ? '按渠道' : '按活动'}
              </button>
            ))}
          </div>
          <select
            value={sort}
            aria-label="按指标排名"
            onChange={(event) => {
              rank(event.target.value as Metric)
              reset()
              more(6)
            }}
          >
            {Object.entries(metrics).map(([key, label]) => (
              <option key={key} value={key}>
                {label}优先
              </option>
            ))}
          </select>
        </div>
        <div className="gt-grid gt-head">
          <span>{by === 'channel' ? '渠道' : '活动'} · 选择后筛选帖子</span>
          {Object.entries(metrics).map(([key, label]) => (
            <span key={key} className={key === sort ? 'gt-focus' : ''}>
              {label}
            </span>
          ))}
        </div>
        {rows.slice(0, visible).map((row) => (
          <button
            key={row.key}
            className="gt-grid gt-group"
            aria-pressed={selected === row.key}
            onClick={() => {
              reset()
              filter(row.key === selected ? null : row.key)
            }}
          >
            <span className="gt-name">
              {by === 'channel' ? <Platform id={row.key} size={24} /> : <Megaphone size={17} />}
              <b title={groupTitle(by, row.key)}>{groupTitle(by, row.key)}</b>
              <small>{row.n} 条</small>
              <span className="gt-meter">
                <i style={{ width: max ? (100 * row[sort]) / max + '%' : 0 }} />
              </span>
            </span>
            {Object.entries(metrics).map(([key, label]) => (
              <span key={key} data-title={label} className={key === sort ? 'gt-focus' : ''}>
                {key === 'revenue_cents' ? money(row.revenue_cents) : count(row[key as Metric])}
              </span>
            ))}
          </button>
        ))}
        {rows.length > visible && (
          <button className="gt-more" onClick={() => more(visible + 12)}>
            查看更多{by === 'channel' ? '渠道' : '活动'}
          </button>
        )}
      </section>
      <section className="gt-box">
        <div className="gt-row gt-title">
          <h2>
            帖子明细 <small>{filtered.length}</small>
          </h2>
          {valid && (
            <button className="gt-chip" onClick={reset}>
              <span>{groupTitle(by, selected)}</span>
              <X size={13} />
            </button>
          )}
          <label className="gt-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="搜索帖子、活动或链接"
              aria-label="搜索帖子、活动或链接"
              value={query}
              onChange={(event) => {
                search(event.target.value)
                show(8)
              }}
            />
          </label>
        </div>
        <div className="gt-grid gt-head">
          <span>帖子 · 点击查看详情</span>
          {Object.entries(metrics).map(([key, label]) => (
            <span key={key}>{label}</span>
          ))}
        </div>
        {filtered.slice(0, limit).map((post) => (
          <button key={post.id} className="gt-grid gt-post" onClick={() => open(post)}>
            <span className="gt-name">
              <Platform id={post.channel} size={28} />
              <span className="gt-content">
                <b>{post.content}</b>
                <small>
                  {dateKey(new Date(post.due))} · {post.campaign || '未命名活动'}
                </small>
              </span>
              <StatusLabel p={post} />
            </span>
            {Object.entries(metrics).map(([key, label]) => (
              <span key={key} data-title={label}>
                {key === 'revenue_cents' ? money(post.revenue_cents ?? 0) : count(post[key as Metric] ?? 0)}
              </span>
            ))}
          </button>
        ))}
        {!filtered.length && (
          <div className="gt-empty">
            没有找到匹配的帖子
            <button className="btn" onClick={reset}>
              清除筛选
            </button>
          </div>
        )}
        {filtered.length > limit && (
          <button className="gt-more" onClick={() => show(limit + 12)}>
            查看更多帖子
          </button>
        )}
      </section>
    </>
  )
}

export function Tracking({ state, open, create, iterate }: TrackingProps) {
  const [analytics, show] = useState(false)
  const [days, period] = useState(0)
  const all = state.posts.slice(0, 500).filter(tracked)
  const today = new Date()
  const posts = days ? all.filter((p) => p.due >= +dateAt(today, 1 - days) && p.due < +dateAt(today, 1)) : all
  return (
    <div className="gt-page">
      <section className="gt-separation" aria-label="会员、发布与订单">
        <div><strong>工作室会员</strong>
          <p>{state.workspace && state.billing ? (state.billing.plan ?? state.profile?.plan ?? 'ShareX')+' · '+({trial:'试用中',active:'订阅中',pending:'待付款',expired:'已到期',past_due:'欠费',canceled:'已取消',internal:'内部'}[state.billing.status])+' · '+(state.billing.access?'权益有效':'权益暂停') : '演示工作区'}</p>
        </div>
        <div><strong>内容交付</strong>
          <p>近 500 条帖子 · 平台接收 {state.posts.filter(p=>p.status==='sent').length} · 人工确认 {state.posts.filter(p=>p.status==='done').length} · 待核实 {state.posts.filter(p=>p.status==='unknown').length}</p>
        </div>
        <div><strong>终端订单</strong>
          <p>近 500 条帖子 · {totals(all).sales} 单 · {money(totals(all).revenue_cents)}。仅为归因记录，不能证明实收或履约。</p>
        </div>
      </section>
      <div className="gt-row">
        <div className="tabs" role="group" aria-label="统计类型">
          <button className={!analytics ? 'on' : ''} aria-pressed={!analytics} onClick={() => show(false)}>
            转化表现
          </button>
          <button className={analytics ? 'on' : ''} aria-pressed={analytics} onClick={() => show(true)}>
            发布统计
          </button>
        </div>
        {!analytics && (
          <div className="gt-actions">
            {posts.length > 0 && (
              <>
                <button
                  className="btn"
                  onClick={() => void copyChecklist(posts, insight(posts).text)}
                >
                  <ClipboardList size={15} />
                  复制复盘清单
                </button>
                <button className="btn" onClick={() => exportAttributionCsv(posts)}>
                  <Download size={15} />
                  导出成效 CSV
                </button>
                <button
                  className="btn"
                  onClick={() => downloadPilotReadout(state, posts, insight(posts).text)}
                >
                  <Download size={15} />
                  下载试点简报
                </button>
              </>
            )}
            <select
              aria-label="按计划发布时间筛选"
              value={days}
              onChange={(event) => period(Number(event.target.value))}
            >
              <option value={0}>全部时间</option>
              <option value={7}>近 7 天</option>
              <option value={30}>近 30 天</option>
              <option value={90}>近 90 天</option>
            </select>
          </div>
        )}
      </div>
      {analytics ? (
        <Analytics state={state} />
      ) : (
        <>
          <p className="gt-explain">
            {!state.workspace && <b>演示数据</b>}按计划发布时间筛选，最多统计最近更新的 500
            条记录，显示所选帖子的累计数据。点击按专属链接的请求次数统计，未去重。线索与成交包括接口回传和手动录入，可能超过点击次数。
          </p>
          {posts.length ? (
            <>
              <Funnel
                posts={posts}
                planCents={state.billing?.plan === 'Team' ? 19900 : 3900}
                open={open}
                iterate={iterate}
              />
              {totals(posts).leads + totals(posts).sales === 0 && (
                <details className="gt-box gt-onboardKit">
                  <summary>3 步接入落地页 sx_post 自动归因（免第三方 Cookie）</summary>
                  <div className="gt-kitBody">
                    <div className="gt-row">
                      <b>第 1 步：落地页捕获 sx_post 写入隐藏表单</b>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(landingCaptureSnippet)
                            .then(() => toast('已复制落地页捕获脚本'))
                            .catch(() => toast('请前往 Agent API 页面手动复制'))
                        }
                      >
                        复制前端脚本
                      </button>
                    </div>
                    <pre>{landingCaptureSnippet}</pre>
                    <div className="gt-row">
                      <b>第 2 步：服务端核实注册或付款后幂等回传（需 event 密钥）</b>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          navigator.clipboard
                            .writeText(serverEventSnippet)
                            .then(() => toast('已复制服务端回传代码'))
                            .catch(() => toast('请前往 Agent API 页面手动复制'))
                        }
                      >
                        复制服务端代码
                      </button>
                    </div>
                    <pre>{serverEventSnippet}</pre>
                  </div>
                </details>
              )}
              {computeTrialAssetReceipt(state).shouldSuggestTeamUpgrade && (
                <div className="gt-box gt-teamHint" role="status">
                  当前已并行追踪 <b>{computeTrialAssetReceipt(state).activeCampaignCount}</b> 个营销活动。若团队需要每日 40 次 AI 起草配额与每月 30 分钟运营复盘，可在「方案与价格」了解 Team（$199/月）。
                </div>
              )}
              <Comparison key={(state.workspace?.id ?? 'demo') + days} posts={posts} open={open} />
            </>
          ) : (
            <div className="gt-box gt-empty">
              <Link2 size={30} />
              <h2>{all.length ? '所选时段内暂无追踪帖子' : '开始追踪第一条帖子'}</h2>
              {all.length ? (
                <button className="btn" onClick={() => period(0)}>
                  查看全部时间
                </button>
              ) : (
                <>
                  <p>
                    创建帖子时填写活动名称和落地页地址。发布后，用专属链接记录点击，再通过接口或手动登记线索与成交。
                  </p>
                  <button className="btn primary" onClick={() => create()}>
                    <Plus size={16} />
                    新建帖子
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
