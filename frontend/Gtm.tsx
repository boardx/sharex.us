import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  Calculator,
  Check,
  ChevronRight,
  CodeXml,
  Copy,
  KeyRound,
  MousePointerClick,
  Plus,
  ShoppingBag,
  Sparkles,
  UsersRound,
  UserRound,
  Building2,
  Network,
} from 'lucide-react'
import { competitorComparisons } from '../src/buyer/personas'
import { getChannel } from '../src/channels'
import {
  buildEventCurlSnippet,
  buildMcpClientConfigs,
  buildRestrictedBioPack,
  computeTrialAssetReceipt,
  landingCaptureSnippet,
  serverEventSnippet,
} from '../src/kits'
import { amounts, previewTargetUrl, type State, type Post, type AgentScope } from '../src/shared'
import { Modal, api, message, toast } from './ui'
import './gtm.css'

const mcpUrl = 'https://sharex.us/mcp'
const mcpConfigs = buildMcpClientConfigs()
const scopes: Record<AgentScope, string> = {
  draft: '生成并提交新草稿',
  report: '只读成效报表',
  event: '回传线索与成交',
}

export function KeyManager({
  state,
  login,
  refresh,
  upgrade,
}: {
  state: State
  login: () => void
  refresh: () => Promise<void>
  upgrade?: () => void
}) {
  const [add, setAdd] = useState(false)
  const [showKit, setShowKit] = useState(false)
  const [token, setToken] = useState('')
  const [busy, lock] = useState(false)
  const paused = state.billing?.access === false
  async function change(data: { name: string; scope: string } | { id: string }) {
    if (busy) return
    lock(true)
    try {
      if ('id' in data) await api('/api/keys/revoke', data)
      else {
        const r = await api<{ token: string }>('/api/keys', data)
        setToken(r.token)
      }
      await refresh()
    } catch (e) {
      toast(message(e))
    } finally {
      lock(false)
    }
  }
  const close = () => {
    if (!busy || token) {
      setToken('')
      setAdd(false)
    }
  }
  return (
    <section className="keyArea stack">
      <div className="line spread">
        <h2>连接 Agent</h2>
        <div className="line billControls">
          <button className="btn" onClick={() => setShowKit(!showKit)}>
            <CodeXml size={15} />
            {showKit ? '收起归因代码' : '落地页归因向导'}
          </button>
          <a href="/agents" className="btn">
            开发文档 <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
      <div className="sxNote stack sxMcp">
        <b>MCP 服务器 · Streamable HTTP</b>
        <div className="line spread">
          <code>{mcpUrl}</code>
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard
                .writeText(mcpUrl)
                .then(() => toast('已复制 MCP 地址'))
                .catch(() => toast('请手动复制地址'))
            }
          >
            <Copy size={15} />
            复制地址
          </button>
        </div>
        <p>
          在客户端的安全设置中配置请求头 <code>Authorization: Bearer &lt;专用密钥&gt;</code>。MCP 和 REST API
          使用同一套分权限密钥。请勿使用工作区登录密钥，或在对话、网页和公共代码中填写密钥。
        </p>
        <details className="sxLinkPreview">
          <summary>展开 Claude Code / Codex / Cursor 一键接入配置</summary>
          <div className="stack" style={{ marginTop: 8 }}>
            <div className="line spread">
              <small>Claude Code CLI</small>
              <button
                type="button"
                className="textBtn"
                onClick={() =>
                  navigator.clipboard
                    .writeText(mcpConfigs.claudeCode)
                    .then(() => toast('已复制 Claude Code MCP 命令'))
                    .catch(() => toast('请手动选中命令复制'))
                }
              >
                复制命令
              </button>
            </div>
            <pre className="sxSnippet">{mcpConfigs.claudeCode}</pre>
            <div className="line spread">
              <small>Codex CLI</small>
              <button
                type="button"
                className="textBtn"
                onClick={() =>
                  navigator.clipboard
                    .writeText(mcpConfigs.codexCli)
                    .then(() => toast('已复制 Codex MCP 命令'))
                    .catch(() => toast('请手动选中命令复制'))
                }
              >
                复制命令
              </button>
            </div>
            <pre className="sxSnippet">{mcpConfigs.codexCli}</pre>
            <div className="line spread">
              <small>Cursor / 标准 JSON mcpServers</small>
              <button
                type="button"
                className="textBtn"
                onClick={() =>
                  navigator.clipboard
                    .writeText(mcpConfigs.cursorJson)
                    .then(() => toast('已复制 mcpServers JSON 配置'))
                    .catch(() => toast('请手动选中配置复制'))
                }
              >
                复制 JSON
              </button>
            </div>
            <pre className="sxSnippet">{mcpConfigs.cursorJson}</pre>
          </div>
        </details>
      </div>
      <p>
        试用、Solo 和 Team 均含 MCP 和 API。直接提交已有文稿不占 AI 起草次数。外部 Agent
        只能按授权操作，不能批准或发布帖子。
      </p>
      {paused && <p className="warning">试用或订阅已到期，外部调用暂停。你仍可撤销已有密钥。</p>}
      {showKit && (
        <div className="sxNote stack" aria-label="落地页归因与回传代码模板">
          <div className="line spread">
            <b>1. 落地页捕获 sx_post（前端零依赖脚本）</b>
            <button
              className="btn"
              onClick={() =>
                navigator.clipboard
                  .writeText(landingCaptureSnippet)
                  .then(() => toast('已复制落地页捕获脚本'))
                  .catch(() => toast('请手动选中代码复制'))
              }
            >
              <Copy size={14} />
              复制前端脚本
            </button>
          </div>
          <pre className="sxSnippet">{landingCaptureSnippet}</pre>
          <div className="line spread">
            <b>2. 服务端幂等回传线索或成交（Node.js / Workers）</b>
            <button
              className="btn"
              onClick={() =>
                navigator.clipboard
                  .writeText(serverEventSnippet)
                  .then(() => toast('已复制服务端回传示例'))
                  .catch(() => toast('请手动选中代码复制'))
              }
            >
              <Copy size={14} />
              复制服务端代码
            </button>
          </div>
          <pre className="sxSnippet">{serverEventSnippet}</pre>
        </div>
      )}
      <div className="sxScopes">
        {(Object.keys(scopes) as AgentScope[]).map((x) => (
          <div key={x}>
            <code>{x}</code>
            <b>{scopes[x]}</b>
            <p>
              {
                {
                  draft: '提交至草稿箱，等待工作区审核。',
                  report: '按帖子或活动读取成效，不含原始文案。',
                  event: '从网站或 CRM 写入去重的转化事件。',
                }[x]
              }
            </p>
          </div>
        ))}
      </div>
      <div className="line spread">
        <h3>访问密钥</h3>
        <button
          className="btn primary"
          onClick={() => (paused ? upgrade?.() : state.workspace ? setAdd(true) : login())}
        >
          <KeyRound size={15} />
          {paused ? '查看订阅' : state.workspace ? '创建密钥' : '登录后创建密钥'}
        </button>
      </div>
      {!paused && !state.keys?.length && (
        <p className="sxNote">还没有密钥。建议先创建一把起草密钥，让你的 Agent 提交第一份文案。</p>
      )}
      {state.keys?.map((k) => (
        <div className="line keyLine" key={k.id}>
          <KeyRound size={16} />
          <div>
            <b>{k.name}</b>
            <p>
              {scopes[k.scope]} · {new Date(k.created).toLocaleDateString()}
            </p>
          </div>
          <button
            className="btn danger push"
            disabled={busy}
            onClick={() => {
              if (window.confirm('撤销后，使用此密钥的应用将立即失去访问权限。确认撤销？'))
                void change({ id: k.id })
            }}
          >
            撤销
          </button>
        </div>
      ))}
      <a className="textBtn" href="/openapi.json">
        <CodeXml size={16} />
        查看 OpenAPI 接口定义
      </a>
      {add && (
        <Modal title={token ? '仅显示一次，请安全保存' : '创建 Agent 密钥'} close={close}>
          {token ? (
            <div className="stack">
              <code className="sxNote sxCode">{token}</code>
              <div className="actions">
                <button
                  className="btn"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(token)
                      .then(() => toast('已复制'))
                      .catch(() => toast('请手动选择并复制密钥'))
                  }
                >
                  <Copy size={15} />
                  复制密钥
                </button>
                <button className="btn primary push" onClick={close}>
                  已保存
                </button>
              </div>
            </div>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                void change({ name: String(f.get('name')), scope: String(f.get('scope')) })
              }}
            >
              <label>
                用途名称
                <input name="name" required maxLength={48} placeholder="例如：新品发布助手" />
              </label>
              <label>
                权限
                <select name="scope">
                  {Object.entries(scopes).map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <p>每把密钥只授予一种权限，仅在试用或订阅有效时可用。转化回传密钥只交给核实过订单的服务端。</p>
              <button disabled={busy} className="btn primary">
                生成密钥
              </button>
            </form>
          )}
        </Modal>
      )}
    </section>
  )
}

export function Outcomes({
  p,
  guest,
  saved,
}: {
  p: Post
  guest: boolean
  saved: (next: Post) => Promise<void>
}) {
  const [type, setType] = useState<'lead' | 'sale'>()
  const [busy, lock] = useState(false)
  const [eventId, setEventId] = useState('')
  const allowed = ['manual', 'done', 'sent', 'unknown'].includes(p.status)
  async function record(amount: string) {
    if (!type || busy) return
    const cents = type === 'sale' ? Math.round(Number(amount) * 100) : 0
    if (type === 'sale' && (!Number.isSafeInteger(cents) || cents < 1 || cents > 100000000))
      return toast('请填写有效美元金额')
    lock(true)
    try {
      if (!guest) await api('/api/events', { type, postId: p.id, eventId, valueCents: cents })
      const next = {
        ...p,
        leads: (p.leads ?? 0) + Number(type === 'lead'),
        sales: (p.sales ?? 0) + Number(type === 'sale'),
        revenue_cents: (p.revenue_cents ?? 0) + cents,
      }
      await saved(next)
      setType(undefined)
      toast(guest ? '已更新演示数据' : '已保存转化记录')
    } catch (e) {
      toast(message(e))
    } finally {
      lock(false)
    }
  }
  const resolvedPreview = previewTargetUrl(p)
  const isRestricted = getChannel(p.channel)?.linkPolicy === 'restricted'
  return (
    <div className="sxNote stack">
      {p.campaign && <b>活动 · {p.campaign}</b>}
      {p.destination && <span className="sxCode">落地页 · {p.destination}</span>}
      {resolvedPreview && (
        <details className="sxLinkPreview">
          <summary>核对跳转归因参数（预览不增加点击数）</summary>
          <code className="sxCode">{resolvedPreview}</code>
          {!guest && allowed && (
            <div className="line" style={{ marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="textBtn"
                onClick={() =>
                  navigator.clipboard
                    .writeText(buildEventCurlSnippet(p.id))
                    .then(() => toast('已复制此帖服务端转化回传 curl 示例'))
                    .catch(() => toast('请前往 Agent API 页面查看示例'))
                }
              >
                复制服务端回传 curl 示例
              </button>
              {isRestricted && (
                <button
                  type="button"
                  className="textBtn"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(buildRestrictedBioPack(p).copyText)
                      .then(() => toast('已复制主页简介专属短链与自报暗号'))
                      .catch(() => toast('请手动复制专属短链'))
                  }
                >
                  复制主页简介短链与暗号
                </button>
              )}
            </div>
          )}
        </details>
      )}
      {allowed && p.destination && !(p.clicks || 0) && (
        <small>
          尚未记录真实点击：上方静态参数预览不计点击；在原平台发出后可打开一次短链确认落地页正常可达。
        </small>
      )}
      <div className="line sxValues">
        <span>点击 {p.clicks || 0}</span>
        <span>线索 {p.leads || 0}</span>
        <span>成交 {p.sales || 0}</span>
        <b>${((p.revenue_cents || 0) / 100).toFixed(2)}</b>
      </div>
      {allowed && !type && (
        <div className="line">
          <button
            className="btn"
            onClick={() => {
              setEventId(crypto.randomUUID())
              setType('lead')
            }}
          >
            <Plus size={14} />
            登记线索
          </button>
          <button
            className="btn"
            onClick={() => {
              setEventId(crypto.randomUUID())
              setType('sale')
            }}
          >
            <Plus size={14} />
            登记成交
          </button>
        </div>
      )}
      {type && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void record(String(new FormData(e.currentTarget).get('amount')))
          }}
        >
          <p>
            {guest ? '仅修改本地演示数据。' : '只登记尚未通过接口回传的转化，以免重复统计。'}
            {type === 'lead' ? '本次增加 1 条线索。' : '本次增加 1 笔成交，线索数不变。'}
          </p>
          {type === 'sale' && (
            <label>
              成交金额（美元）
              <input name="amount" type="number" min="0.01" max="1000000" step="0.01" required />
            </label>
          )}
          <div className="actions">
            <button type="button" className="btn" disabled={busy} onClick={() => setType(undefined)}>
              取消
            </button>
            <button className="btn primary" disabled={busy}>
              确认登记
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

const plans = [
  {
    id: 'Solo',
    name: '个人创作',
    icon: UserRound,
    price: amounts.Solo / 100,
    daily: 20,
    who: '独立开发者、顾问和一人公司',
    items: ['Agent MCP 和 API 调用', '多渠道排期与周期创作', '按帖追踪点击、线索与成交'],
  },
  {
    id: 'Team',
    name: '团队运营',
    icon: Building2,
    price: amounts.Team / 100,
    daily: 40,
    who: '有落地页和销售跟进人的企业',
    items: ['Agent MCP 和 API 调用', '包含 Solo 的全部能力', '每月 30 分钟运营复盘'],
  },
] as const
export function Pricing({
  state,
  apply,
  refresh,
  support,
  inquire,
  login,
}: {
  state: State
  apply: (plan: (typeof plans)[number]['id']) => void
  refresh: () => Promise<void>
  support: () => void
  inquire: () => void
  login: () => void
}) {
  const bill = state.billing
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [dealSize, setDealSize] = useState(1200)
  const [selected, confirm] = useState<(typeof plans)[number]>()
  const returning = new URLSearchParams(location.search).get('billing')
  const isOwner = bill?.status === 'internal'
  const active = bill?.status === 'active'
  const paid = active || bill?.status === 'past_due'
  const assetReceipt = computeTrialAssetReceipt(state)
  const preferred = bill?.plan ?? (state.profile?.plan === 'Team' ? 'Team' : 'Solo')
  const date = (time: number) => new Date(time).toLocaleDateString('zh-CN')
  const summary = !bill
    ? '免费试用 7 天，无需信用卡。选择月付后才会开始计费，未订阅不会扣款。'
    : isOwner
      ? '内部工作区已开通。此工作区不收费，可退出后注册独立客户工作区。'
      : active
        ? (bill.plan === 'Agent' ? 'Agent（旧版订阅）' : bill.plan) +
          ' · ' +
          (bill.cancelAtEnd ? '已取消自动续费，使用至 ' : '当前计费期至 ') +
          date(bill.paidUntil)
        : bill.status === 'past_due'
          ? '账单尚未支付，请在 Stripe 更新支付方式。'
          : bill.status === 'trial'
            ? '7 天免费试用 · 到期日 ' + date(bill.trialEnd) + '，未订阅不会扣款。'
            : bill.status === 'pending'
              ? '正在等待 Stripe 确认付款。'
              : '试用或订阅已结束。续订后可以恢复创作和发布。'
  useEffect(() => {
    if (!bill || isOwner || !(returning === 'return' || (returning === 'success' && !active))) return
    let stopped = false
    if (bill.ready) {
      api('/api/billing/sync', {})
        .then(() => {
          if (!stopped) return refresh()
        })
        .catch(() => {
          // Webhook and state polling can still complete a concurrent update.
        })
    }
    let n = 0
    const id = setInterval(() => {
      if (++n >= 6) clearInterval(id)
      refresh().catch(() => fail('无法刷新账单，请稍后再试'))
    }, 2500)
    return () => {
      stopped = true
      clearInterval(id)
    }
  }, [bill?.status, bill?.ready, returning])
  async function run(
    action: 'checkout' | 'portal' | 'abandon' | 'refresh',
    plan?: (typeof plans)[number]['id'],
  ) {
    if (busy) return
    setBusy(true)
    fail('')
    try {
      if (action === 'refresh') {
        if (bill?.ready && !isOwner) await api('/api/billing/sync', {})
        await refresh()
      } else if (action === 'abandon') {
        await api('/api/billing/abandon', {})
        history.replaceState(null, '', '/?trial=1')
        await refresh()
      } else {
        const payload = plan ? { plan } : {}
        const { url } = await api<{ url: string }>('/api/billing/' + action, payload)
        if (
          new URL(url).origin !==
          (action === 'checkout' ? 'https://checkout.stripe.com' : 'https://billing.stripe.com')
        )
          throw Error('付款地址异常，请联系支持')
        location.assign(url)
      }
    } catch (e) {
      fail(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="pricePage stack">
      <h2>{bill ? '方案与订阅' : '每个工作区都能连接自己的 Agent'}</h2>
      <p>{summary}</p>
      <p className="sxNote">
        试用、Solo 和 Team 都包含 MCP 和 API。网页与 Agent 共享工作区的 AI 起草额度，试用每天最多 5
        次。直接提交已有文稿不占起草次数，发布前由你审核。
      </p>
      {bill?.status === 'trial' && assetReceipt.hasActiveAssets && (
        <div className="sxNote trialAssetReceipt" role="status">
          <b>当前试用已沉淀资产：</b>
          已配置 {assetReceipt.trackedPosts} 条归因短链内容 · 累计 {assetReceipt.totalClicks} 次点击 ·{' '}
          {assetReceipt.scopedKeysCount} 把受限 MCP/API 密钥。开启 Solo 或 Team 订阅后，原有短链、草稿与密钥原地保留零中断。
        </div>
      )}
      {assetReceipt.feeCoverageMultiple >= 1 && (
        <div className="sxNote" role="status">
          <b>价值回本凭证：</b>当前工作区已归因业务销售额已达月费的{' '}
          <b>{assetReceipt.feeCoverageMultiple.toFixed(1)}×</b>。
        </div>
      )}
      {bill?.mode === 'test' && <div className="warning">Stripe 测试环境 · 请勿输入真实支付信息。</div>}
      {!bill && returning && (
        <button className="btn" onClick={login}>
          登录原工作区核对订阅
        </button>
      )}
      {bill?.pending === 'Agent' && !paid ? (
        <div className="sxNote">旧版方案已停止新购。请先关闭上次结账，再选择其他方案。</div>
      ) : (
        returning === 'cancel' &&
        !paid && <div className="sxNote">已离开结账页。可继续上次结账，或关闭它后更换套餐。</div>
      )}
      {returning === 'success' && bill && !isOwner && (
        <div role="status" className="sxNote">
          {active ? '当前工作区的 Stripe 订阅已生效。' : '等待 Stripe 确认。请不要重复付款。'}
        </div>
      )}
      {bill && !isOwner && (
        <div className="line billControls">
          {bill.portal && (
            <button className="btn primary" disabled={busy} onClick={() => run('portal')}>
              管理订阅、发票与付款方式
            </button>
          )}
          {bill.pending && (
            <button className="btn" disabled={busy} onClick={() => run('abandon')}>
              关闭上次结账
            </button>
          )}
          <button className="btn" disabled={busy} onClick={() => run('refresh')}>
            刷新状态
          </button>
          <button className="textBtn" onClick={support}>
            联系支持
          </button>
        </div>
      )}
      {bill && !isOwner && !bill.ready && (
        <div className="warning">Stripe 收款暂未开放。当前不会扣款，你仍可查看工作区和订阅状态。</div>
      )}
      {error && !selected && (
        <div role="alert" className="warning">
          {error}
        </div>
      )}
      <div className="sxScopes plans">
        {plans.map((p) => {
          const { id, name, icon: Icon, price, daily, who, items } = p
          const label = !bill
            ? '开始免费试用'
            : isOwner
              ? '内部工作区'
              : paid
                ? bill.plan === id
                  ? '当前方案'
                  : '变更方案请联系支持'
                : !bill.ready
                  ? '暂未开放收款'
                  : bill.pending === id
                    ? '继续 Stripe 结账'
                    : bill.pending
                      ? '已有待完成结账'
                      : '选择 ' + id
          const breakEvenDeals = Math.max(1, Math.ceil((price * 12) / Math.max(50, dealSize)))
          return (
            <div key={id} className={id === preferred ? 'preferred' : ''}>
              <h3 className="line">
                <Icon size={22} />
                {id} <small>{name}</small>
              </h3>
              <p>{who}</p>
              <div>
                <strong>${price}</strong> USD / 月
              </div>
              {items.map((x) => (
                <span className="line" key={x}>
                  <Check size={15} />
                  {x}
                </span>
              ))}
              <span className="line">
                <Check size={15} />
                每日 AI 起草上限 {daily} 次
              </span>
              <small className="roiHint">
                按客单价 ${dealSize.toLocaleString('en-US')} 估算，{breakEvenDeals} 单的销售额可覆盖 12
                个月月费。
              </small>
              <button
                className="btn primary"
                disabled={
                  busy ||
                  !!(bill && (!bill.ready || paid || isOwner || (bill.pending && bill.pending !== id)))
                }
                onClick={() => {
                  if (!bill) apply(id)
                  else {
                    fail('')
                    confirm(p)
                  }
                }}
              >
                {label}
              </button>
            </div>
          )
        })}
        <div>
          <h3 className="line">
            <Network size={22} />
            Platform
          </h3>
          <p>为多个客户提供服务的企业与集成商</p>
          <div>
            <strong>企业询价</strong>
          </div>
          {['评估客户数量与授权需求', '核对调用量与技术支持范围', '按集成需求单独报价'].map((item) => (
            <span className="line" key={item}>
              <Check size={15} />
              {item}
            </span>
          ))}
          <small className="roiHint">仅为自己的工作区连接 Agent，选择 Solo 即可。</small>
          <button className="btn" onClick={inquire}>
            联系询价
          </button>
        </div>
      </div>
      <div className="sxNote roiBox">
        <div className="line spread">
          <span className="line">
            <Calculator size={16} />
            <b>订阅费用与销售额对比</b>
          </span>
          <label className="roiInput">
            你的平均客单价（USD）
            <input
              type="number"
              min={50}
              max={100000}
              step={50}
              value={dealSize}
              onChange={(e) => setDealSize(Math.max(50, Math.min(100000, Number(e.target.value) || 50)))}
            />
          </label>
        </div>
        <p>按月费连续支付 12 个月估算，未扣除交易成本和税费。销售额不等于利润，实际成交取决于你的业务。</p>
      </div>
      <details className="sxNote">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          与开源自建及组合工具成本对比（月度综合 TCO）
        </summary>
        <div className="stack" style={{ marginTop: 10 }}>
          {competitorComparisons.map((item) => (
            <div key={item.id} style={{ paddingTop: 8, borderTop: '1px solid var(--line, rgba(127,127,127,0.18))' }}>
              <div className="line spread" style={{ flexWrap: 'wrap', gap: 6 }}>
                <strong>{item.label}</strong>
                <span>
                  月现金 <b>${item.monthlyCostUsd}</b> · 综合 TCO <b>${item.effectiveTcoUsd}/月</b>
                  {item.hiddenOpsHoursPerMonth > 0 ? `（含约 ${item.hiddenOpsHoursPerMonth}h 运维/对账）` : ''}
                </span>
              </div>
              <small style={{ display: 'block', marginTop: 4 }}>{item.verdict}</small>
            </div>
          ))}
          <small style={{ display: 'block', paddingTop: 8, borderTop: '1px dashed var(--line, rgba(127,127,127,0.2))' }}>
            代运营与顾问多客户建议：1–5 家客户可直接按每家独立 Solo（$39 USD / 月）工作区物理隔离即开即用；6 家以上或平台集成请点击上方 Platform「联系询价」。
          </small>
        </div>
      </details>
      <p className="sxNote">
        支持 Visa / Mastercard / Amex 美元结算。订阅生效后可随时在 Stripe 账单门户自助下载正式 PDF Invoice 报销凭证，或取消下期自动续订。
      </p>
      <p>
        24 个平台中，12 个可授权发送或提交，12
        个需要到平台后台完成。各渠道需自行授权，平台费用另计。线索和成交可手动登记或通过 API 回传。
      </p>
      <div className="line billControls">
        <a href="/terms" target="_blank" rel="noreferrer">
          服务条款
        </a>
        <a href="/privacy" target="_blank" rel="noreferrer">
          隐私说明
        </a>
        <button className="textBtn" onClick={support}>
          账单与使用帮助
        </button>
      </div>
      {selected && (
        <Modal
          title="确认订阅方案"
          close={() => {
            if (!busy) {
              confirm(undefined)
              fail('')
            }
          }}
        >
          <div className="stack">
            <b>
              {state.workspace?.name} · {selected.id} {selected.name}（月付）
            </b>
            <p>
              含 MCP 和 API，每天最多 {selected.daily} 次 AI 起草。你将前往 Stripe
              结账。确认付款后立即开始计费，每月自动续订，月费为 {selected.price} 美元。 最终金额和税费以
              Stripe 结账页为准。
            </p>
            <p>
              下次续费前可在「方案与价格」中管理订阅并取消自动续费。未使用的免费试用天数不会顺延到订阅之后。
            </p>
            {error && (
              <p role="alert" className="warning">
                {error}
              </p>
            )}
            <button className="btn primary" disabled={busy} onClick={() => run('checkout', selected.id)}>
              {busy ? '正在打开…' : '前往 Stripe 结账'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Pulse({ state, show }: { state: State; show: () => void }) {
  const sum = (k: 'clicks' | 'leads' | 'sales') => state.posts.reduce((s, p) => s + (p[k] || 0), 0)
  const clicks = sum('clicks')
  const leads = sum('leads')
  const sales = sum('sales')
  const conv = clicks ? ((leads / clicks) * 100).toFixed(1) + '%' : '—'
  return (
    <button className="pulse" onClick={show}>
      <b>GTM 成效{!state.workspace ? ' · 示例' : ''}</b>
      <span>
        <MousePointerClick size={15} />
        点击 <strong>{clicks.toLocaleString()}</strong>
      </span>
      <span>
        <UsersRound size={15} />
        线索 <strong>{leads.toLocaleString()}</strong>
      </span>
      <span>
        <ShoppingBag size={15} />
        成交 <strong>{sales.toLocaleString()}</strong>
      </span>
      <span>
        <Sparkles size={15} />
        点击转线索 <strong>{conv}</strong>
      </span>
      <small className="push">
        {state.workspace ? '最近 500 条 · ' : ''}查看详情 <ChevronRight size={14} />
      </small>
    </button>
  )
}
