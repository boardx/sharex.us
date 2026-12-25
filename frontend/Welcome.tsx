import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Bot,
  Building2,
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
  UserRound,
  X,
} from 'lucide-react'
import { day, landing, type State, type Profile } from '../src/shared'
import { personas, type Persona } from '../src/playbooks'
import { api, Modal } from './ui'
import './welcome.css'

type WelcomeProps = {
  close: () => void
  registered: (key: string, profile: Profile) => Promise<void>
  initialPlan: string
  initialPersona?: string
}
type Signup = { token: string; profile: Profile }
const plans = [
  { id: 'Solo', label: '个人创作 · $39', Icon: UserRound },
  { id: 'Team', label: '团队运营 · $199', Icon: Building2 },
  { id: 'Agent', label: '接入 API · $499', Icon: Bot },
] as const

export function Welcome({ close, registered, initialPlan, initialPersona }: WelcomeProps) {
  const [signup, setSignup] = useState<Signup>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedFile, setSavedFile] = useState(false)
  const [activePersona, setActivePersona] = useState(initialPersona ?? '')
  const [error, setError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const selected = plans.find((p) => p.id === initialPlan)?.id ?? 'Solo'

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
    const radios = form.querySelectorAll<HTMLInputElement>('input[name="plan"]')
    radios.forEach((r) => {
      r.checked = r.value === p.plan
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || signup) return
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? '').trim()
    const name = text('name'),
      audience = text('audience'),
      prompt = text('prompt'),
      goal = text('goal'),
      brand = text('brand')
    if (!name || !audience || !prompt || !goal)
      return setError('请填写工作区名称、目标受众、产品介绍和目标。')
    if (!data.has('consent')) return setError('请阅读并同意服务条款与隐私政策。')
    setBusy(true)
    setError('')
    try {
      const destination = landing(text('destination'))
      const result = await api<Signup>('/api/signup', {
        name,
        plan: text('plan'),
        prompt,
        audience,
        goal,
        destination,
        ...(brand ? { brand } : {}),
        ...(activePersona ? { segment: activePersona } : {}),
        sourcePost: new URLSearchParams(location.search).get('sx_post'),
        consent: true,
      })
      if (!result.token || !result.profile) throw new Error('未收到完整登录信息，请先核对工作区状态。')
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
      '方案：' + signup.profile.plan + '（7 天免费试用）',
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
      await registered(signup.token, signup.profile)
    } catch {
      setError('工作区已创建，暂时无法进入。请保管好密钥，检查网络后重试。')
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
            {busy ? '正在进入…' : '我已保存，进入工作区'} <ArrowRight size={16} />
          </button>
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
      <form ref={formRef} className="wc-form" onSubmit={submit} autoComplete="off">
        <div className="wc-line wc-trial">
          <Sparkles size={17} />
          <strong>免费试用 7 天</strong>
          <span>无需信用卡</span>
        </div>
        <div className="wc-presets" aria-label="行业画像快速填入">
          <small>一键带入画像示例：</small>
          <div className="wc-presetRow">
            {personas.map((p) => (
              <button
                type="button"
                key={p.id}
                className={'wc-chip ' + (activePersona === p.id ? 'on' : '')}
                onClick={() => applyPersona(p)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <label>
          工作区名称
          <input name="name" maxLength={50} required placeholder="品牌、团队或项目名称" />
        </label>
        <fieldset>
          <legend>主要用途</legend>
          <div className="wc-plans">
            {plans.map(({ id, label, Icon }) => (
              <label key={id}>
                <input type="radio" name="plan" value={id} defaultChecked={selected === id} required />
                <span>
                  <Icon size={17} />
                  {id}
                </span>
                <small>{label}</small>
                <Check className="wc-tick" size={14} />
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          产品介绍
          <textarea
            name="prompt"
            required
            maxLength={1800}
            rows={3}
            placeholder="例如，我们为小团队提供在线预约工具，支持多时区排班和自动提醒。"
          />
        </label>
        <div className="wc-pair">
          <label>
            目标受众
            <input name="audience" maxLength={240} required placeholder="例如，独立咨询顾问" />
          </label>
          <label>
            推广目标
            <input name="goal" maxLength={160} required placeholder="例如，预约产品演示" />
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
  hide,
}: StarterProps) {
  const active = state.posts.filter((p) => p.status !== 'cancelled')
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
          <span>
            {profile.plan} · {expires ? '试用剩余 ' + expires + ' 天' : '试用已结束'}
          </span>
          <button className="textBtn" onClick={billing}>
            升级方案
          </button>
        </div>
        <button className="icon" aria-label="收起入门引导" title="收起入门引导" onClick={hide}>
          <X size={16} />
        </button>
      </div>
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
      {profile.plan === 'Agent' && (
        <button className="wc-line wc-api" onClick={keys}>
          <Bot size={16} />
          {state.keys?.length ? '管理 Agent API 密钥' : '为 Agent 创建专用 API 密钥'}
          <ChevronRight size={14} />
        </button>
      )}
    </section>
  )
}
