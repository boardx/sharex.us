import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  UsersRound,
  BookOpen,
  CodeXml,
  BadgeDollarSign,
  CalendarDays,
  ChartNoAxesCombined,
  FilePenLine,
  PanelLeft,
  Bell,
  ChevronsUpDown,
  Link2,
  Plus,
  Sparkles,
  Clock3,
  CircleHelp,
  LogIn,
  LogOut,
  Check,
  Copy,
  ArrowUpRight,
  ChevronRight,
  Menu,
  CircleUserRound,
  WandSparkles,
  CalendarClock,
  X,
  Globe2,
  Download,
  Sliders,
  Repeat2,
  ClipboardList,
} from 'lucide-react'
import { getChannel } from '../src/channels'
import { type Brief, offline as offlineDraft } from '../src/offline'
import { personas, playbooks, getPersona, type PersonaId } from '../src/playbooks'
import { landing, normalizeLandingInput, publishCopy, type State, type Post, type Item } from '../src/shared'
import { Platform, Modal, api, toast, message, Art, StatusLabel, dateAt } from './ui'
import { Calendar, Rows } from './Calendar'
import { Compose } from './Compose'
import { Welcome, Starter } from './Welcome'
import { Support } from './Support'
import { Tracking } from './Tracking'
import { KeyManager, Outcomes, Pricing, Pulse } from './Gtm'
import { ChannelPage } from './Extras'
import { samplePosts } from './sample'
import './style.css'
const TeamBoard = lazy(() => import('./Team'))
const BuyerBoard = lazy(() => import('./Buyer'))
const nav = [
  ['calendar', '发布日历', CalendarDays],
  ['drafts', '草稿箱', FilePenLine],
  ['agent', 'GTM 助手', WandSparkles],
  ['team', '增长团队', UsersRound],
  ['buyer', '买家体检', ClipboardList],
  ['analytics', '效果追踪', ChartNoAxesCombined],
  ['channels', '渠道管理', Link2],
  ['keys', 'Agent API', CodeXml],
  ['pricing', '方案与价格', BadgeDollarSign],
] as const
type Page = (typeof nav)[number][0]
type Panel =
  'compose' | 'routine' | 'account' | 'profile' | 'access' | 'support' | 'platform' | 'detail' | 'inbox' | 'help' | ''
const storage = 'sharex-demo-v1'
const personaStorage = 'sharex-persona-v1'
const guest: State = { workspace: null, posts: [], connections: [], routine: null }
function storedPersona(): PersonaId {
  try {
    const saved = localStorage.getItem(personaStorage)
    if (saved && personas.some((p) => p.id === saved)) return saved as PersonaId
  } catch {
    // Ignore restricted storage.
  }
  return 'saas'
}
function demoData(persona: PersonaId = storedPersona()): State {
  const defaults = samplePosts(persona)
  let posts: Post[]
  try {
    const saved = JSON.parse(localStorage.getItem(storage) ?? 'null') as Post[] | null
    if (!saved) posts = defaults
    else {
      const custom = saved.filter((p) => !p.id.startsWith('sample-'))
      const matchingSamples = saved.filter((p) => p.id.startsWith('sample-' + persona + '-'))
      posts = [...custom, ...(matchingSamples.length ? matchingSamples : defaults)]
    }
  } catch {
    posts = defaults
  }
  return {
    ...guest,
    posts: posts.map((p) =>
      p.id.startsWith('sample-') && p.campaign === undefined
        ? (defaults.find((t) => t.id === p.id) ?? p)
        : p.status === 'scheduled' && !p.id.startsWith('sample-') && p.due <= Date.now()
          ? { ...p, status: 'manual' }
          : p,
    ),
  }
}
function notify(text: string) {
  requestAnimationFrame(() => toast(text))
}
function App() {
  const [demoPersona, setDemoPersona] = useState<PersonaId>(storedPersona)
  const [plan, pickPlan] = useState<'Solo' | 'Team'>('Solo')
  const [page, setPage] = useState<Page>(() =>
    new URLSearchParams(location.search).get('trial') === '1' ||
    new URLSearchParams(location.search).has('billing')
      ? 'pricing'
      : new URLSearchParams(location.search).get('team') === '1'
        ? 'team'
        : new URLSearchParams(location.search).get('buyer') === '1'
          ? 'buyer'
          : 'calendar',
  )
  const [state, setState] = useState<State>(() => demoData(storedPersona()))
  const [panel, show] = useState<Panel>(() => {
    const params = new URLSearchParams(location.search)
    return params.get('support') === '1' ? (params.get('platform') === '1' ? 'platform' : 'support') : ''
  })
  const [hideStarter, setHideStarter] = useState(false)
  const [hydrated, hydrate] = useState(false)
  const started = useRef(false)
  const disabled = state.billing?.access === false
  const [selected, select] = useState<Post>()
  const [edit, setEdit] = useState<Post>()
  const [seed, setSeed] = useState<Partial<Brief>>()
  const [date, setDate] = useState(new Date())
  const [initial, init] = useState<Date>()
  const [channel, setChannel] = useState('')
  const [sidebar, toggle] = useState(window.innerWidth > 1100)
  const [offline, setOffline] = useState(false)
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState(0)
  const generation = useRef(0)
  const isDemo = !state.workspace
  const currentPersona = getPersona(demoPersona)
  const rule = state.routine
  const close = () => show('')
  const login = () => show('account')
  const actionItems = state.posts.filter((p) => ['manual', 'unknown', 'failed'].includes(p.status))
  const drafts = state.posts.filter((p) => p.status === 'draft')
  const listed = [
    ...new Set([
      ...state.connections.map((c) => c.channel),
      ...(isDemo
        ? ['xiaohongshu', 'wechat', 'douyin', 'instagram', 'x', 'linkedin']
        : state.posts.map((p) => p.channel)),
    ]),
  ].slice(0, 6)

  function switchPersona(next: PersonaId) {
    setDemoPersona(next)
    try {
      localStorage.setItem(personaStorage, next)
    } catch {
      // Ignore restricted storage.
    }
    if (isDemo) {
      const custom = state.posts.filter((p) => !p.id.startsWith('sample-'))
      const nextPosts = [...custom, ...samplePosts(next)]
      try {
        localStorage.setItem(storage, JSON.stringify(nextPosts))
      } catch {
        // Ignore restricted storage.
      }
      setState({ ...guest, posts: nextPosts })
      setKey((v) => v + 1)
    }
  }

  async function refresh() {
    const id = ++generation.current
    const result = await api<State>('/api/state')
    if (generation.current !== id) return
    setOffline(false)
    hydrate(true)
    if (!started.current) {
      started.current = true
      if (!result.workspace && new URLSearchParams(location.search).get('start') === '1') show('access')
    }
    setState(result.workspace ? result : demoData())
  }
  function reload() {
    refresh().catch(() => setOffline(true))
  }
  useEffect(() => {
    reload()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) reload()
    }, 45000)
    return () => window.clearInterval(interval)
  }, [])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
      const el = e.target as HTMLElement | null
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        create()
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault()
        go('drafts')
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault()
        go('analytics')
      } else if (e.key === '?') {
        e.preventDefault()
        show('help')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  function go(p: Page) {
    const url = new URL(location.href)
    if (p === 'team' || url.searchParams.has('team')) {
      if (p === 'team') {
        url.searchParams.set('team', '1')
        for (const query of ['buyer', 'trial', 'start', 'support', 'platform', 'billing'])
          url.searchParams.delete(query)
      } else url.searchParams.delete('team')
      history.replaceState(history.state, '', url)
    }
    if (p === 'buyer' || url.searchParams.has('buyer')) {
      if (p === 'buyer') {
        url.searchParams.set('buyer', '1')
        for (const query of ['team', 'trial', 'start', 'support', 'platform', 'billing'])
          url.searchParams.delete(query)
      } else url.searchParams.delete('buyer')
      history.replaceState(history.state, '', url)
    }
    setPage(p)
    setChannel('')
    if (innerWidth <= 1100) toggle(false)
    close()
  }
  function create(d?: Date, draft?: Post, presetBrief?: Partial<Brief>) {
    if (disabled) {
      go('pricing')
      return
    }
    setEdit(draft)
    setSeed(presetBrief)
    init(
      d && +d > Date.now()
        ? d
        : d && d.toDateString() !== new Date().toDateString()
          ? dateAt(new Date(), 1, 10)
          : new Date(Date.now() + 3600000),
    )
    show('compose')
  }
  function clonePost(source: Post) {
    create(undefined, undefined, {
      prompt: source.content,
      campaign: source.campaign || '',
      destination: source.destination || '',
      channels: [source.channel],
      tone: '专业简洁',
      brand:
        (state.profile?.brand ? state.profile.brand + '｜' : '') + '保持同一落地页，换一个开场角度做对比测试',
    })
  }
  function exportWorkspace() {
    const payload = {
      exportedAt: new Date().toISOString(),
      workspace: state.workspace?.name ?? currentPersona.workspaceName,
      profile: state.profile ?? null,
      channelsLinked: state.connections.map((c) => ({ channel: c.channel, label: c.label })),
      posts: state.posts.map((item) => ({
        id: item.id,
        channel: item.channel,
        status: item.status,
        due: item.due,
        campaign: item.campaign ?? '',
        destination: item.destination ?? '',
        clicks: item.clicks ?? 0,
        leads: item.leads ?? 0,
        sales: item.sales ?? 0,
        revenueCents: item.revenue_cents ?? 0,
        content: item.content,
      })),
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'sharex-workspace-backup.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    toast('已导出不含密钥的工作区数据备份')
  }
  function open(p: Post) {
    if (p.status === 'draft') return create(new Date(p.due), p)
    select(p)
    show('detail')
  }
  async function sync(posts?: Post[]) {
    if (posts) {
      localStorage.setItem(storage, JSON.stringify(posts))
      setState({ ...guest, posts })
    } else
      try {
        await refresh()
      } catch {
        setOffline(true)
      }
  }
  async function done(items: Item[], approved: boolean) {
    const created: Post[] = items.map((i) => ({
      ...i,
      updated: Date.now(),
      status: approved ? 'scheduled' : 'draft',
      remote_id: null,
      next_try: i.due,
      attempts: 0,
      detail: '演示内容，仅保存在本浏览器',
    }))
    await sync(
      isDemo ? [...created, ...state.posts.filter((p) => !items.some((i) => i.id === p.id))] : undefined,
    )
    go(approved ? 'calendar' : 'drafts')
    setDate(new Date(items[0].due))
    setKey((v) => v + 1)
    notify(approved ? (isDemo ? '已模拟排期，没有外发' : '已加入排期，任务每分钟执行一次') : '草稿已保存')
  }
  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } catch (e) {
      toast(message(e))
    } finally {
      setBusy(false)
    }
  }
  async function change(post: Post, action: 'cancel' | 'remove' | 'done') {
    if (!isDemo) await api('/api/action', { id: post.id, action })
    await sync(
      isDemo
        ? state.posts
            .filter((p) => p.id !== post.id || action !== 'remove')
            .map((p) => (p.id === post.id ? { ...p, status: action === 'done' ? 'done' : 'cancelled' } : p))
        : undefined,
    )
    close()
    notify(action === 'done' ? '已标记完成' : action === 'remove' ? '草稿已删除' : '排期已取消')
  }
  const p = selected
  const selectedChannel = p && getChannel(p.channel)
  const refreshSession = async () => {
    await refresh()
    setKey((v) => v + 1)
    setHideStarter(false)
    go(new URLSearchParams(location.search).has('billing') ? 'pricing' : 'calendar')
    setDate(new Date())
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return (
    <div data-workspace={state.workspace?.id ?? 'guest'} className={'layout ' + (sidebar ? 'expanded' : '')}>
      {sidebar && (
        <>
          <button aria-label="收起菜单" className="shade" onClick={() => toggle(false)} />
          <aside>
            <div className="brand">
              <img src="/mark.svg" alt="" />
              ShareX <span className="tag">GTM</span>
              <button className="icon push hideDesktop" onClick={() => toggle(false)}>
                <X size={19} />
              </button>
            </div>
            <button className="workspace" onClick={login}>
              <span className="workspacePic" />
              <span className="workspaceText">{state.workspace?.name || currentPersona.workspaceName}</span>
              {isDemo && <small>演示</small>}
              <ChevronsUpDown size={15} />
            </button>
            <div className="sideScroll">
              <nav>
                {nav.map(([id, label, Icon]) => (
                  <button
                    className={'navItem ' + (id === page ? 'selected' : '')}
                    onClick={() => go(id)}
                    key={id}
                  >
                    <Icon size={18} />
                    {label}
                    {id === 'drafts' && drafts.length > 0 && <span className="count">{drafts.length}</span>}
                    {id === 'agent' && rule && <i className="live" />}
                  </button>
                ))}
              </nav>
              <div className="channelNav">
                <div className="sideLabel">
                  {isDemo ? '示例渠道' : '我的渠道'}
                  <button aria-label="管理渠道" className="icon" onClick={() => go('channels')}>
                    <Plus size={16} />
                  </button>
                </div>
                {listed.map((id) => (
                  <button
                    className={'navItem ' + (channel === id ? 'selected' : '')}
                    key={id}
                    onClick={() => {
                      go('calendar')
                      setChannel(id === channel ? '' : id)
                    }}
                  >
                    <Platform id={id} size={21} />
                    {getChannel(id)?.name}
                    {channel === id && <Check size={15} className="push" />}
                  </button>
                ))}
                {listed.length === 0 && (
                  <button className="navItem" onClick={() => go('channels')}>
                    <Plus size={16} />
                    连接第一个渠道
                  </button>
                )}
              </div>
            </div>
            <div className="sideBottom">
              <a className="navItem" href="/agents">
                <BookOpen size={17} />
                接入文档
                <ArrowUpRight className="push" size={14} />
              </a>
              <button className="navItem" onClick={() => show('help')}>
                <CircleHelp size={17} />
                使用帮助
              </button>
              <button className="profile" onClick={login}>
                <CircleUserRound size={27} />
                <span>{isDemo ? '登录工作区' : state.workspace?.name}</span>
                <ChevronRight size={15} className="push" />
              </button>
            </div>
          </aside>
        </>
      )}
      <main>
        <header className="topbar">
          <button aria-label="切换导航" className="icon" onClick={() => toggle(!sidebar)}>
            {innerWidth > 740 ? <PanelLeft size={18} /> : <Menu size={20} />}
          </button>
          <div className="divider" />
          <h1>{nav.find(([id]) => id === page)?.[1]}</h1>
          <a
            href={
              '/?' +
              new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), lang: 'en' })
            }
            style={{ color: '#5843c5', fontSize: 13 }}
          >
            EN
          </a>
          <div className="rightButtons">
            <button className="icon bell" aria-label="通知" onClick={() => show('inbox')}>
              <Bell size={19} />
              {actionItems.length > 0 && <i />}
            </button>
            <div className="divider" />
            <button className="btn ai" onClick={() => show('routine')}>
              <Sparkles size={16} />
              AI 计划
            </button>
            <button className="btn primary" onClick={() => create()}>
              <Plus size={18} />
              新建帖子
            </button>
          </div>
        </header>
        {isDemo && (
          <div className="mobileDemo">
            <span>ShareX GTM · 演示工作区，不会外发</span>
            <button className="textBtn" onClick={login}>
              登录工作区
            </button>
          </div>
        )}
        {offline && (
          <div className="warning">
            连接失败，当前显示缓存内容。
            <button className="textBtn" onClick={reload}>
              重试
            </button>
          </div>
        )}
        <div className={'surface ' + page}>
          {page === 'calendar' && isDemo && hydrated && (
            <div className="startBar">
              <div className="startBarMain">
                <strong>把你的产品带到第一个客户面前</strong>
                <p>{currentPersona.summary}</p>
                <a className="siteTry" href="/launch">
                  免费试写小红书和 LinkedIn 发布稿 ↗
                </a>
                <div className="personaBar" role="group" aria-label="切换客户画像演示">
                  {personas.map((item) => (
                    <button
                      key={item.id}
                      aria-pressed={demoPersona === item.id}
                      className={'miniChip ' + (demoPersona === item.id ? 'on' : '')}
                      onClick={() => switchPersona(item.id)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>
              <button
                className="btn primary"
                onClick={() => show('access')}
              >
                免费试用 7 天 <ChevronRight size={16} />
              </button>
            </div>
          )}
          {page !== 'pricing' && (disabled || state.billing?.status === 'past_due') && (
            <div className="startBar">
              <div>
                <strong>{disabled ? '已暂停新发布，资料仍可查看' : '需要更新付款方式'}</strong>
                <p>
                  {disabled
                    ? '过期的排期已取消。续订后请重新审核，周期草稿会恢复。'
                    : '请在账单门户处理未付账单。'}
                </p>
              </div>
              <button className="btn" onClick={() => go('pricing')}>
                查看订阅
              </button>
            </div>
          )}
          {page === 'calendar' && state.profile && state.billing?.status === 'trial' && !hideStarter && (
            <Starter
              state={state}
              profile={state.profile}
              create={() => {
                const next =
                  state.posts.find((p) => p.status === 'manual') ??
                  drafts[0] ??
                  state.posts.find((p) => ['scheduled', 'sending', 'unknown'].includes(p.status))
                if (next) open(next)
                else create()
              }}
              channels={() => go('channels')}
              report={() => go('analytics')}
              billing={() => go('pricing')}
              keys={() => go('keys')}
              editProfile={() => show('profile')}
              openBuyer={() => go('buyer')}
              quickDraft={async () => {
                if (!state.profile) return
                const channels = ['xiaohongshu', 'linkedin']
                const seedBrief: Brief = {
                  prompt: state.profile.prompt,
                  audience: state.profile.audience,
                  goal: state.profile.goal,
                  campaign: state.profile.name + ' · 首周获客测试',
                  destination: state.profile.destination || '',
                  channels,
                  language: 'auto',
                  tone: '专业简洁',
                  brand: state.profile.brand || '',
                }
                try {
                  let generated: { variants: Record<string, string> }
                  try {
                    generated = await api<{ variants: Record<string, string> }>('/api/generate', seedBrief)
                  } catch {
                    generated = offlineDraft(seedBrief)
                  }
                  const due = Date.now() + 3600000
                  const batch: Item[] = channels.map((ch) => ({
                    id: crypto.randomUUID(),
                    channel: ch,
                    campaign: seedBrief.campaign || '',
                    destination: seedBrief.destination || '',
                    content: (generated.variants[ch] || seedBrief.prompt).trim(),
                    due,
                    connection: null,
                  }))
                  await api('/api/posts', { approved: false, items: batch })
                  await refresh()
                  notify('已生成 2 篇中英双语私密草稿，可在草稿箱或日历点击审核排期')
                } catch (err) {
                  notify(message(err))
                }
              }}
              hide={() => setHideStarter(true)}
            />
          )}
          {page === 'calendar' && <Pulse state={state} show={() => go('analytics')} />}
          {page === 'calendar' && (
            <Calendar
              key={key}
              posts={state.posts}
              date={date}
              setDate={setDate}
              channel={channel}
              setChannel={setChannel}
              create={create}
              open={open}
            />
          )}
          {page === 'team' && hydrated && (
            <Suspense fallback={<p>正在载入增长团队…</p>}>
              <TeamBoard
                key={state.workspace?.id ?? demoPersona}
                state={state}
                demoId={demoPersona}
                refresh={refresh}
                act={(action, t) => {
                  if (action === 'signup') return isDemo ? show('access') : go('pricing')
                  if (action === 'support' || action === 'routine') return show(action)
                  if (action === 'tracking') return go('analytics')
                  if (action === 'billing') return go('pricing')
                  if (action === 'post') {
                    const p = state.posts.find((p) => p.id === t?.postId)
                    if (p) return open(p)
                    reload()
                    return toast('帖子状态已变更，请刷新后再试')
                  }
                  if (action === 'compose') {
                    const reference = state.posts.find((p) => p.id === t?.postId)
                    const profile = state.profile ?? (isDemo ? currentPersona : undefined)
                    const instruction = t?.draft || t?.next || ''
                    return create(undefined, undefined, {
                      prompt: (reference?.content || profile?.prompt || rule?.brief.prompt || '').slice(
                        0,
                        2400,
                      ),
                      audience: profile?.audience ?? rule?.brief.audience,
                      goal: profile?.goal ?? rule?.brief.goal,
                      destination: reference?.destination ?? profile?.destination ?? rule?.brief.destination,
                      channels: reference
                        ? [reference.channel]
                        : isDemo
                          ? currentPersona.channels
                          : undefined,
                      campaign: reference?.campaign || t?.title,
                      brand: [instruction, profile?.brand].filter(Boolean).join(' · ').slice(0, 500),
                    })
                  }
                  go(action)
                }}
              />
            </Suspense>
          )}
          {page === 'buyer' && hydrated && (
            <Suspense fallback={<p>正在载入买家视角体检…</p>}>
              <BuyerBoard
                key={state.workspace?.id ?? demoPersona}
                state={state}
                act={(action, check) => {
                  if (action === 'signup') return isDemo ? show('access') : go('pricing')
                  if (action === 'support' || action === 'routine' || action === 'profile') return show(action)
                  if (action === 'tracking') return go('analytics')
                  if (action === 'billing') return go('pricing')
                  if (action === 'post') {
                    const p = state.posts.find((x) => x.id === check?.postId)
                    if (p) return open(p)
                    reload()
                    return toast('帖子状态已变更，请刷新后再试')
                  }
                  if (action === 'compose') return create()
                  go(action)
                }}
              />
            </Suspense>
          )}
          {page === 'drafts' && <Rows posts={drafts} open={open} create={create} filterable />}
          {page === 'channels' && <ChannelPage state={state} refresh={refresh} login={login} toast={toast} />}
          {page === 'analytics' && (
            <Tracking state={state} open={open} create={() => create()} iterate={clonePost} />
          )}
          {page === 'keys' && (
            <KeyManager
              key={state.workspace?.id}
              state={state}
              login={login}
              refresh={refresh}
              upgrade={() => go('pricing')}
            />
          )}
          {page === 'pricing' && (
            <Pricing
              key={state.workspace?.id ?? 'guest'}
              state={state}
              support={() => show('support')}
              inquire={() => show('platform')}
              refresh={refresh}
              login={login}
              apply={(id) => {
                pickPlan(id)
                show('access')
              }}
            />
          )}
          {page === 'agent' && (
            <div className="agentPage">
              <h2>
                <Sparkles /> 这次想让谁采取什么行动？
              </h2>
              <p>
                确定受众和行动目标，用同一活动名比较各渠道带来的线索和成交。外部 Agent 也可以接入这个工作区。
              </p>
              <div className="agentChoices">
                <article>
                  <WandSparkles />
                  <h3>创建获客活动</h3>
                  <p>输入产品、目标受众与落地页。一次起草最多 6 份中英文文案，每条使用独立追踪链接。</p>
                  <button className="btn primary" onClick={() => create()}>
                    开始创作
                  </button>
                </article>
                <article>
                  <CalendarClock />
                  <h3>周期创作</h3>
                  <p>
                    {rule
                      ? '下一次起草时间为 ' +
                        new Date(rule.next_run).toLocaleString() +
                        '。' +
                        rule.last_result
                      : '按天或按周生成待审稿件。相同活动有足够点击后，助手会根据转化表现调整下一轮写作重点。'}
                  </p>
                  <button className="btn" onClick={() => show('routine')}>
                    {rule ? '管理计划' : '创建计划'}
                  </button>
                </article>
              </div>
              <section className="agentPlaybooks" aria-label="行业获客剧本库">
                <div className="line spread">
                  <strong>8 套可复用的 7 天获客实验剧本</strong>
                  <button className="textBtn" onClick={() => go('drafts')}>
                    查看 {drafts.length} 份待审核草稿 →
                  </button>
                </div>
                <div className="playbookGrid">
                  {playbooks.map((pb) => (
                    <button
                      key={pb.id}
                      className="playbookCard"
                      onClick={() =>
                        create(undefined, undefined, {
                          prompt: pb.prompt,
                          audience: pb.audience,
                          goal: pb.goal,
                          campaign: pb.campaign,
                          tone: pb.tone,
                          brand: pb.brand,
                          channels: pb.channels,
                        })
                      }
                    >
                      <strong>{pb.title}</strong>
                      <small>{pb.metricFocus}</small>
                    </button>
                  ))}
                </div>
              </section>
              <Pulse state={state} show={() => go('analytics')} />
              <div className="agentChoices">
                <article>
                  <ChartNoAxesCombined />
                  <h3>比较渠道效果</h3>
                  <p>哪些帖子获得了点击，却没有留下线索？对照渠道表现，找出下一步需要改进的内容。</p>
                  <button className="btn" onClick={() => go('analytics')}>
                    查看效果
                  </button>
                </article>
                <article>
                  <CodeXml />
                  <h3>连接你的 Agent</h3>
                  <p>用 MCP 或 API 连接自己的 Agent。按用途授权起草、回传或读取报告，由你审核后发布。</p>
                  <button className="btn" onClick={() => go('keys')}>
                    管理 MCP 和 API
                  </button>
                </article>
              </div>
            </div>
          )}
        </div>
        <footer>
          <Globe2 size={13} />
          {timezone}
          <span className="push" />
          {isDemo ? (
            <>
              <span>演示工作区 · 不会外发</span>
              <button className="textBtn" onClick={() => show('access')}>
                免费试用
              </button>
            </>
          ) : (
            <>
              <Clock3 size={13} />
              <button className="textBtn" onClick={() => go('pricing')}>
                {state.billing?.status === 'trial'
                  ? '试用中 · 选择订阅'
                  : state.billing?.plan === 'Agent' ? '旧版订阅' : state.billing?.plan || '方案与订阅'}
              </button>
            </>
          )}
        </footer>
      </main>
      {(panel === 'compose' || panel === 'routine') && (
        <Compose
          state={state}
          preset={channel}
          refresh={refresh}
          login={login}
          edit={panel === 'compose' ? edit : undefined}
          seed={panel === 'compose' ? seed : undefined}
          routine={panel === 'routine'}
          initial={panel === 'compose' ? initial : undefined}
          close={close}
          done={done}
          remove={() => {
            if (edit && window.confirm('确认删除这份草稿？')) run(() => change(edit, 'remove'))
          }}
        />
      )}
      {panel === 'account' && (
        <Modal title={isDemo ? '登录工作区' : '工作区设置'} close={close}>
          {isDemo ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const token = new FormData(e.currentTarget).get('token')
                run(async () => {
                  await api('/api/login', { token })
                  await refreshSession()
                })
              }}
            >
              <p>登录后可以连接真实账号、保存云端草稿和开启定时发布。演示区的内容只存放在这台设备。</p>
              <label>
                工作区密钥
                <input
                  required
                  type="password"
                  name="token"
                  autoComplete="current-password"
                  placeholder="sx_…"
                />
              </label>
              <button className="btn primary" disabled={busy}>
                <LogIn size={16} />
                登录工作区
              </button>
              <button type="button" className="textBtn" onClick={() => show('access')}>
                还没有工作区？免费试用 7 天
              </button>
              <button className="textBtn" type="button" onClick={() => show('support')}>
                密钥遗失或账单问题
              </button>
            </form>
          ) : (
            <div className="stack">
              <b>{state.workspace?.name}</b>
              <p>
                当前已保存 {state.connections.length} 个渠道。工作区会话 12
                小时后到期，退出不会停止已审核的排期。
              </p>
              <button className="btn primary" onClick={() => go('pricing')}>
                方案与订阅管理
              </button>
              {state.profile && !disabled && (
                <button className="btn" onClick={() => show('profile')}>
                  <Sliders size={15} />
                  编辑获客定位与默认落地页
                </button>
              )}
              {state.billing?.status === 'trial' && (
                <button
                  className="btn"
                  onClick={() => {
                    setHideStarter(false)
                    go('calendar')
                  }}
                >
                  查看入门指引
                </button>
              )}
              <button className="btn" onClick={exportWorkspace}>
                <Download size={15} />
                导出工作区数据备份
              </button>
              <button className="btn" onClick={() => show('support')}>
                联系支持
              </button>
              <button
                className="btn"
                onClick={() =>
                  run(async () => {
                    await api('/api/logout', {})
                    await refreshSession()
                  })
                }
              >
                <LogOut size={16} />
                退出登录
              </button>
            </div>
          )}
        </Modal>
      )}
      {panel === 'profile' && state.workspace && state.profile && (
        <Modal title="编辑获客定位与默认简报" close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const txt = (k: string) => String(f.get(k) ?? '').trim()
              run(async () => {
                const destination = landing(normalizeLandingInput(txt('destination')))
                await api('/api/profile', {
                  name: txt('name'),
                  prompt: txt('prompt'),
                  audience: txt('audience'),
                  goal: txt('goal'),
                  destination,
                  brand: txt('brand'),
                })
                await refresh()
                close()
                notify('获客定位已保存，新建帖子将自动带入')
              })
            }}
          >
            <label>
              工作区名称
              <input name="name" required maxLength={50} defaultValue={state.workspace.name} />
            </label>
            <label>
              核心产品与卖点简报
              <textarea
                name="prompt"
                required
                maxLength={1800}
                rows={3}
                defaultValue={state.profile.prompt}
              />
            </label>
            <div className="line two">
              <label>
                目标受众画像
                <input name="audience" required maxLength={240} defaultValue={state.profile.audience} />
              </label>
              <label>
                核心行动目标
                <input name="goal" required maxLength={160} defaultValue={state.profile.goal} />
              </label>
            </div>
            <label>
              默认 HTTPS 落地页（选填）
              <input
                name="destination"
                type="url"
                maxLength={1500}
                defaultValue={state.profile.destination}
                placeholder="https://example.com/demo"
              />
            </label>
            <label>
              默认品牌写作规范（选填）
              <input
                name="brand"
                maxLength={500}
                defaultValue={state.profile.brand ?? ''}
                placeholder="如：避免夸张形容词，只陈述可核查事实"
              />
            </label>
            <div className="actions">
              <button type="button" className="btn push" onClick={close}>
                取消
              </button>
              <button className="btn primary" disabled={busy}>
                保存获客档案
              </button>
            </div>
          </form>
        </Modal>
      )}
      {panel === 'access' && (
        <Welcome
          initialPlan={plan}
          initialPersona={demoPersona}
          close={close}
          registered={async (workspaceId, connectAgent) => {
            const latest = await api<State>('/api/state')
            if (!latest.workspace || latest.workspace.id !== workspaceId || !latest.profile)
              throw Error('会话无效，请使用密钥重新登录')
            generation.current++
            setState(latest)
            setHideStarter(false)
            setKey((k) => k + 1)
            setDate(new Date())
            history.replaceState(null, '', '/')
            go(connectAgent ? 'keys' : latest.posts.some((p) => p.status === 'draft') ? 'drafts' : 'calendar')
          }}
        />
      )}
      {(panel === 'support' || panel === 'platform') && (
        <Support guest={isDemo} close={close} platform={panel === 'platform'} />
      )}
      {panel === 'inbox' && (
        <Modal title="待处理通知" close={close}>
          <div className="stack">
            {actionItems.length === 0 ? (
              <p>目前没有待手动发布或需要核实的任务。</p>
            ) : (
              actionItems.map((item) => (
                <button className="line inbox" key={item.id} onClick={() => open(item)}>
                  <Platform id={item.channel} />
                  <span className="summary">{item.content}</span>
                  <StatusLabel p={item} />
                </button>
              ))
            )}
          </div>
        </Modal>
      )}
      {panel === 'help' && (
        <Modal title="使用帮助" close={close}>
          <div className="stack">
            <b>1　创建帖子与双角度实验</b>
            <p>
              选择目标渠道，套用 8 套获客剧本或通过 AI 改写，分别检查事实和长度。请按平台要求完成 AI
              内容声明，需要平台标识时请手动发布。
            </p>
            <b>2　连接与排期</b>
            <p>
              登录后，在渠道管理中填写获授权的凭据。勾选的账号会在确认后定时直发。时间使用当前设备的{' '}
              {timezone} 时区。
            </p>
            <b>3　确认交付</b>
            <p>
              未连接的渠道请在通知中复制文案，前往原平台补充图片或视频，再标记完成。回执仅代表平台接收，最终状态以平台为准。日历中的示例图片不会发送。
            </p>
            <b>4　记录转化与快捷键</b>
            <p>
              填写活动名和 HTTPS 落地页即可附上专属链接并统计点击。在非输入框状态下按 <code>N</code>{' '}
              新建帖子、
              <code>D</code> 打开草稿箱、<code>A</code> 查看效果追踪、<code>?</code> 打开本帮助。
            </p>
            <button className="btn" onClick={() => go('channels')}>
              查看支持的渠道
            </button>
            {isDemo && (
              <button
                className="textBtn"
                onClick={() => {
                  if (window.confirm('清除本机演示草稿并恢复示例日历？')) {
                    localStorage.removeItem(storage)
                    setState(demoData(demoPersona))
                    go('calendar')
                  }
                }}
              >
                重置本机演示数据
              </button>
            )}
          </div>
        </Modal>
      )}
      {panel === 'detail' && p && selectedChannel && (
        <Modal title="帖子详情" close={close}>
          <div className="stack">
            <div className="line">
              <Platform id={p.channel} size={26} />
              <strong>{selectedChannel.name}</strong>
              <span className="push" />
              <StatusLabel p={p} />
            </div>
            {p.art !== undefined && <Art n={p.art} />}
            <div className="longCopy">{isDemo ? p.content : publishCopy(p)}</div>
            {selectedChannel.gtmTip && <p className="hint">{selectedChannel.gtmTip}</p>}
            <Outcomes
              key={p.id}
              p={p}
              guest={isDemo}
              saved={async (next) => {
                if (isDemo) {
                  await sync(state.posts.map((row) => (row.id === next.id ? next : row)))
                  select(next)
                } else {
                  const latest = await api<State>('/api/state')
                  if (latest.workspace) {
                    setState(latest)
                    select(latest.posts.find((row) => row.id === next.id) ?? next)
                  } else {
                    setState(demoData())
                    close()
                  }
                }
              }}
            />
            <p className="hint">
              {new Date(p.due).toLocaleString()} · {p.connection ? '已授权直发' : '手动发布'}
              <br />
              {p.detail}
              {p.remote_id && ' · 回执 ' + p.remote_id}
            </p>
            <div className="actions">
              <button
                className="btn"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(isDemo ? p.content : publishCopy(p))
                    toast('已复制文案')
                  })
                }
              >
                <Copy size={15} />
                复制
              </button>
              <button className="btn" onClick={() => clonePost(p)}>
                <Repeat2 size={15} />
                复用改写
              </button>
              {selectedChannel.url && (
                <a className="btn" href={selectedChannel.url} target="_blank" rel="noopener noreferrer">
                  前往平台 <ArrowUpRight size={14} />
                </a>
              )}
              {['scheduled', 'manual'].includes(p.status) && !p.clicks && !p.leads && !p.sales && (
                <button className="btn danger" onClick={() => run(() => change(p, 'cancel'))}>
                  取消排期
                </button>
              )}
              {['manual', 'unknown'].includes(p.status) && (
                <button className="btn primary" onClick={() => run(() => change(p, 'done'))}>
                  已核实完成
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
      <div id="toast" aria-live="polite" />
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
