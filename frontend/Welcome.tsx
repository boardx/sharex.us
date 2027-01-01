import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Bot,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  CircleCheck,
  Copy,
  Download,
  FilePenLine,
  KeyRound,
  Link2,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { amounts, day, landing, normalizeLandingInput, type State, type Profile } from '../src/shared'
import { personas, type Persona } from '../src/playbooks'
import { api, Modal } from './ui'
import './welcome.css'

type WelcomeProps = {
  close: () => void
  registered: (workspaceId: string, connectAgent: boolean) => Promise<void>
  initialPlan: 'Solo' | 'Team'
  initialPersona?: string
}
type Signup = { token: string; profile: Profile; workspaceId: string }
const startingPoints = [
  { id: 'web', title: '在网页起草', label: '编辑与排期', Icon: FilePenLine },
  { id: 'agent', title: '连接 Agent', label: '通过 MCP 或 API', Icon: Bot },
] as const

function readPreview() {
  if (new URLSearchParams(location.search).get('sx_post') !== '6f98c362-2bfc-4da8-848e-b1e5ca1aa103') return
  try {
    const d = JSON.parse(sessionStorage.getItem('sx-launch') || 'null')
    if (
      d?.expires > Date.now() &&
      ['prompt', 'audience', 'goal', 'xiaohongshu', 'linkedin'].every(
        (k) => typeof d[k] === 'string' && d[k].trim(),
      )
    )
      return d as Record<string, string>
    sessionStorage.removeItem('sx-launch')
  } catch {
    /* storage disabled */
  }
}

export function Welcome({ close, registered, initialPlan, initialPersona }: WelcomeProps) {
  const [preview, setPreview] = useState(readPreview)
  const [signup, setSignup] = useState<Signup>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedFile, setSavedFile] = useState(false)
  const [activePersona, setActivePersona] = useState(initialPersona ?? '')
  const [error, setError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const [start, setStart] = useState<'web' | 'agent'>('web')

  useEffect(() => {
    if (!signup) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [signup])

  function applyPersona(p: Persona) {
    const form = formRef.current
    if (!form) return
    setPreview(undefined)
    setActivePersona(p.id)
    setError('')
    const setVal = (name: string, value: string) => {
      const field = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null
      if (field) field.value = value
    }
    setVal('name', p.workspaceName)
    setVal('prompt', p.prompt)
    setVal('audience', p.audience)
    setVal('goal', p.goal)
    setVal('destination', p.destination)
    setVal('brand', p.brand)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || signup) return
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    const name = text('name'),
      audience = text('audience') || '潜在客户与早期买家',
      prompt = text('prompt') || `${name} · 准备首次产品与服务发布`,
      goal = text('goal') || '访问页面了解并开始试用',
      brand = text('brand')
    if (!name) return setError('请填写工作区名称。')
    if (!data.has('consent')) return setError('请阅读并同意服务条款与隐私政策。')
    setBusy(true)
    setError('')
    try {
      const normalizedDest = normalizeLandingInput(text('destination'))
      const destField = event.currentTarget.elements.namedItem('destination') as HTMLInputElement | null
      if (destField && normalizedDest) destField.value = normalizedDest
      const destination = landing(normalizedDest)
      const result = await api<Signup>('/api/signup', {
        name,
        plan: initialPlan,
        prompt,
        audience,
        goal,
        destination,
        ...(brand ? { brand } : {}),
        ...(activePersona ? { segment: activePersona } : {}),
        ...(preview && data.has('importPreview')
          ? { preview: { xiaohongshu: preview.xiaohongshu, linkedin: preview.linkedin } }
          : {}),
        sourcePost: new URLSearchParams(location.search).get('sx_post'),
        consent: true,
      })
      if (!result.token || !result.profile) throw new Error('未收到完整登录信息，请先核对工作区状态。')
      try {
        sessionStorage.removeItem('sx-launch')
      } catch {
        /* storage disabled */
      }
      setSignup(result)
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : '没有收到注册结果。请检查网络连接和工作区状态。',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!signup) return
    setError('')
    try {
      await navigator.clipboard.writeText(signup.token)
      setCopied(true)
    } catch {
      setError('浏览器无法复制。请选中上方完整密钥并手动复制到密码管理器。')
    }
  }

  function downloadKey() {
    if (!signup) return
    const slug = signup.profile.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '-').slice(0, 24) || 'workspace'
    const text = [
      'ShareX GTM 工作区登录密钥备份（仅限本人密码库保管）',
      '工作区：' + signup.profile.name,
      '套餐偏好：' + signup.profile.plan + '（7 天免费试用，未订阅）',
      '登录地址：https://sharex.us',
      '工作区密钥：' + signup.token,
      '安全提示：请勿将此文件提交到代码库、聊天窗口或转交第三方 Agent。',
    ].join('\r\n')
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `sharex-key-${slug}.txt`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setSavedFile(true)
  }

  async function enter() {
    if (!signup || busy) return
    setBusy(true)
    setError('')
    try {
      await registered(signup.workspaceId, start === 'agent')
    } catch {
      setError('会话已改变或网络不可用。请先保存密钥，再重试或返回登录。')
    } finally {
      setBusy(false)
    }
  }

  if (signup)
    return (
      <Modal key="key" title="保存工作区登录密钥" close={() => {}}>
        <div className="wc-key">
          <span className="wc-line wc-created">
            <CircleCheck size={18} />
            {signup.profile.name} 已创建
          </span>
          <p>
            <strong>密钥只显示这一次。</strong>
            下次登录需要完整密钥。没有邮箱或密码找回方式，丢失后将无法重新登录。
          </p>
          <div className="wc-secret">
            <code aria-label="工作区登录密钥" tabIndex={0} translate="no">
              {signup.token}
            </code>
            <div className="wc-secretBtns">
              <button type="button" className="btn" onClick={copy}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? '已复制' : '复制密钥'}
              </button>
              <button type="button" className="btn" onClick={downloadKey}>
                {savedFile ? <Check size={15} /> : <Download size={15} />}
                {savedFile ? '已下载备份' : '下载备份卡'}
              </button>
            </div>
          </div>
          <div className="wc-line wc-safety">
            <KeyRound size={17} />
            <span>
              请将密钥保存到密码管理器。持有密钥的人可以管理整个工作区，请勿发送给其他人或交给 Agent。
            </span>
          </div>
          {error && (
            <div role="alert" className="wc-error">
              {error}
            </div>
          )}
          <button className="btn primary" disabled={busy} onClick={enter}>
            {busy ? '正在进入…' : start === 'agent' ? '我已保存，去连接 Agent' : '我已保存，进入工作区'}{' '}
            <ArrowRight size={16} />
          </button>
          {error && (
            <button className="btn" onClick={close}>
              我已备份，返回登录
            </button>
          )}
        </div>
      </Modal>
    )

  return (
    <Modal
      key="signup"
      title="创建工作区"
      close={() => {
        if (!busy) close()
      }}
    >
      <form ref={formRef} className="wc-form" onSubmit={submit} autoComplete="off" noValidate>
        <div className="wc-line wc-trial">
          <Sparkles size={17} />
          <strong>免费试用 7 天</strong>
          <span>无需信用卡</span>
        </div>
        <div className="wc-presets" aria-label="行业画像快速填入">
          <small>一键填入示例</small>
          <div className="wc-presetRow">
            {personas.map((p) => (
              <button
                type="button"
                key={p.id}
                className={'wc-chip ' + (activePersona === p.id ? 'on' : '')}
                aria-pressed={activePersona === p.id}
                onClick={() => applyPersona(p)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <label>
          工作区名称
          <input
            name="name"
            defaultValue={preview ? '我的发布工作区' : ''}
            maxLength={50}
            required
            placeholder="品牌、团队或项目名称"
          />
        </label>
        {preview && (
          <label className="wc-line">
            <input type="checkbox" name="importPreview" defaultChecked />
            将刚才的两篇文案保存到草稿箱，不自动发布
          </label>
        )}
        <fieldset>
          <legend>你想怎样开始？</legend>
          <div className="wc-start">
            {startingPoints.map(({ id, title, label, Icon }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="start"
                  value={id}
                  checked={start === id}
                  disabled={busy}
                  onChange={() => setStart(id)}
                />
                <span>
                  <Icon size={17} />
                  {title}
                </span>
                <small>{label}</small>
                <Check className="wc-tick" size={14} />
              </label>
            ))}
          </div>
          <p className="wc-pricing">
            试用期间每天最多 5 次 AI 起草，可随时切换方式。{initialPlan} 每月 ${amounts[initialPlan] / 100}
            ，含 MCP 和 API，确认订阅后才收费。
          </p>
        </fieldset>
        <label>
          产品介绍 <small>选填，可进入后补充</small>
          <textarea
            name="prompt"
            defaultValue={preview?.prompt}
            maxLength={1800}
            rows={3}
            placeholder="例如，我们为小团队提供在线预约工具，支持多时区排班和自动提醒。"
          />
        </label>
        <div className="wc-pair">
          <label>
            目标受众 <small>选填</small>
            <input
              name="audience"
              defaultValue={preview?.audience}
              maxLength={240}
              placeholder="例如，独立咨询顾问"
            />
          </label>
          <label>
            推广目标 <small>选填</small>
            <input
              name="goal"
              defaultValue={preview?.goal}
              maxLength={160}
              placeholder="例如，预约产品演示"
            />
          </label>
        </div>
        <label>
          落地页网址 <small>选填</small>
          <input
            name="destination"
            maxLength={1500}
            type="url"
            inputMode="url"
            spellCheck={false}
            autoCapitalize="none"
            placeholder="https://example.com/demo"
            onBlur={(e) => {
              const next = normalizeLandingInput(e.currentTarget.value)
              if (next !== e.currentTarget.value) e.currentTarget.value = next
            }}
          />
        </label>
        <input type="hidden" name="brand" />
        <div className="wc-agree">
          <input id="wc-consent" type="checkbox" required name="consent" />
          <label htmlFor="wc-consent">
            我已阅读并同意
            <a target="_blank" rel="noreferrer" href="/terms">
              服务条款
            </a>
            和
            <a target="_blank" rel="noreferrer" href="/privacy">
              隐私政策
            </a>
            。工作区资料可用于 AI 起草，请勿填写密码或敏感信息。
          </label>
        </div>
        {error && (
          <div role="alert" className="wc-error">
            {error}
          </div>
        )}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? '正在创建…' : '开始免费试用'} <ArrowRight size={16} />
        </button>
      </form>
    </Modal>
  )
}

type StarterProps = {
  state: State
  profile: Profile
  create: () => void
  channels: () => void
  report: () => void
  billing: () => void
  keys: () => void
  editProfile?: () => void
  quickDraft?: () => Promise<void>
  openBuyer?: () => void
  hide: () => void
}

export function Starter({
  state,
  profile,
  create,
  channels,
  report,
  billing,
  keys,
  editProfile,
  quickDraft,
  openBuyer,
  hide,
}: StarterProps) {
  const [drafting, setDrafting] = useState(false)
  const active = state.posts.filter((p) => p.status !== 'cancelled')
  const count = (status: string) => active.filter((p) => p.status === status).length
  const submitted = active.some((p) => p.status === 'sent' || p.status === 'done')
  const scheduled = active.some((p) => p.status === 'scheduled' || p.status === 'sending')
  const manual = active.some((p) => p.status === 'manual')
  const result = active.some((p) => p.clicks || p.leads || p.sales || p.revenue_cents)
  const links = state.connections.length
  const expires = Math.max(0, Math.ceil((profile.trialEnd - Date.now()) / day))
  const steps = [
    {
      Icon: FilePenLine,
      title: '创建首份草稿',
      done: !!active.length,
      go: create,
      note: active.length ? '已创建 ' + active.length + ' 条内容' : '用产品资料生成双角度文案',
    },
    {
      Icon: Link2,
      title: '连接发布渠道',
      done: links > 0,
      go: channels,
      note: links ? '已连接 ' + links + ' 个渠道' : '手动发布可跳过',
    },
    {
      Icon: Send,
      title: '审核并发布',
      done: submitted,
      go: create,
      note: submitted
        ? '已提交或手动完成'
        : manual
          ? '请到原平台完成发布'
          : scheduled
            ? '已排期，等待回执'
            : '核对文案与目标账号',
    },
    {
      Icon: ChartNoAxesCombined,
      title: '查看效果',
      done: result,
      go: report,
      note: result ? '已有点击或转化记录' : '追踪点击、线索与成交',
    },
  ]
  const complete = steps.filter((step) => step.done).length
  return (
    <section className="wc-starter" aria-label="工作区入门">
      <div className="wc-head wc-line">
        <strong>开始使用 ShareX</strong>
        <span className="wc-count" aria-label={'已完成 ' + complete + ' 项，共 4 项'}>
          {complete} / 4
        </span>
        {editProfile && (
          <button className="textBtn" onClick={editProfile}>
            受众：{profile.audience.slice(0, 14)}
            {profile.audience.length > 14 ? '…' : ''} · 编辑定位
          </button>
        )}
        <div className="wc-line wc-membership">
          <span>{expires ? '试用剩余 ' + expires + ' 天' : '试用已结束'}</span>
          <button className="textBtn" onClick={billing}>
            升级方案
          </button>
        </div>
        <button className="icon" aria-label="收起入门引导" title="收起入门引导" onClick={hide}>
          <X size={16} />
        </button>
      </div>
      <p>
        近 500 条帖子中，私密草稿 {active.filter((p) => p.status === 'draft').length} 篇，平台接收{' '}
        {active.filter((p) => p.status === 'sent').length} 篇，人工确认{' '}
        {active.filter((p) => p.status === 'done').length} 篇，追踪点击{' '}
        {active.every((p) => Number.isSafeInteger(p.clicks))
          ? active.reduce((n, p) => n + (p.clicks ?? 0), 0)
          : '待核'}{' '}
        次。试用期间每天最多请求 AI 5 次，受可用额度限制，到期不自动扣款。
      </p>
      {!links && <p>无需连接账号即可准备私密草稿，也可以在原平台手动发布。</p>}
      {count('unknown') + count('failed') + count('manual') > 0 && (
        <p role="status">
          待核实 {count('unknown')} 篇，发送失败 {count('failed')} 篇，待手动发布 {count('manual')} 篇。
          {count('unknown')
            ? '请先到原平台核实结果，避免重复发布。'
            : count('failed')
              ? '请查看失败原因并核对渠道权限。'
              : '请在原平台发布后再标记完成。'}
        </p>
      )}
      <div className="wc-steps">
        {steps.map(({ Icon, title, note, done, go }) => (
          <button className={done ? 'wc-complete' : ''} key={title} onClick={go}>
            <span className="wc-icon">{done ? <CircleCheck size={17} /> : <Icon size={17} />}</span>
            <span>
              <strong>{title}</strong>
              <small>{note}</small>
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
      </div>
      <div className="wc-quickRow">
        {!active.length && quickDraft && (
          <button
            type="button"
            className="btn primary wc-quickBtn"
            disabled={drafting}
            onClick={() => {
              if (drafting) return
              setDrafting(true)
              quickDraft().finally(() => setDrafting(false))
            }}
          >
            <Sparkles size={15} />
            {drafting ? '正在生成首组草稿…' : '一键生成首组双语草稿'}
          </button>
        )}
        <button type="button" className="wc-line wc-api" onClick={keys}>
          <Bot size={16} />
          {state.keys?.length ? '管理 Agent 密钥' : '通过 MCP 或 API 连接 Agent'}
          <ChevronRight size={14} />
        </button>
        {openBuyer && (
          <button type="button" className="wc-line wc-api" onClick={openBuyer}>
            <ChartNoAxesCombined size={15} />
            买家价值与回本体检
            <ChevronRight size={14} />
          </button>
        )}
      </div>
    </section>
  )
}
