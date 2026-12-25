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
  Bot,
} from 'lucide-react'
import type { State, Post, AgentScope, BillingInterval } from '../src/shared'
import { Modal, api, message, toast } from './ui'
import './gtm.css'

const scopes: Record<AgentScope, string> = {
  draft: '生成并提交新草稿',
  report: '只读成效报表',
  event: '回传线索与成交',
}

const landingCaptureSnippet = `<!-- 放在客户落地页：捕获 sx_post 并写入隐藏表单字段，不存第三方 Cookie -->
<script>
(() => {
  const id = new URLSearchParams(location.search).get('sx_post');
  if (id && /^[0-9a-f-]{36}$/i.test(id)) sessionStorage.setItem('sx_post', id);
  const saved = sessionStorage.getItem('sx_post');
  if (!saved) return;
  document.querySelectorAll('form').forEach((form) => {
    if (form.querySelector('input[name="sx_post"]')) return;
    const input = Object.assign(document.createElement('input'), {
      type: 'hidden', name: 'sx_post', value: saved,
    });
    form.appendChild(input);
  });
})();
</script>`

const serverEventSnippet = `// 服务端核实表单或订单后回传（切勿在浏览器前端暴露 SHAREX_EVENT_KEY）
await fetch('https://sharex.us/api/events', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + process.env.SHAREX_EVENT_KEY,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    postId: req.body.sx_post,
    eventId: 'sale:' + verifiedOrder.id, // 工作区内幂等去重，不含姓名邮箱
    type: 'sale',
    valueCents: verifiedOrder.amountUsdCents,
  }),
});`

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
  const needsUpgrade = !!(state.billing?.plan && state.billing.plan !== 'Agent')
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
    if (!busy) {
      setToken('')
      setAdd(false)
    }
  }
  return (
    <section className="keyArea stack">
      <div className="line spread">
        <h2>接入其他 Agent</h2>
        <div className="line">
          <button className="btn" onClick={() => setShowKit(!showKit)}>
            <CodeXml size={15} />
            {showKit ? '收起归因代码' : '落地页归因向导'}
          </button>
          <a href="/agents" className="btn">
            开发文档 <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
      <p>
        每个密钥只给一种权限。将密钥放入运行环境的密钥管理器，切勿粘贴到提示词、网页或公共仓库。外部 Agent
        无权审核或发布帖子。
      </p>
      {needsUpgrade && (
        <div className="startBar">
          <div>
            <strong>升级至 Agent API 套餐以启用外部自动化密钥</strong>
            <p>
              当前工作区为 {state.billing?.plan} 套餐。升级至 Agent API（$499/月 或 $4,990/年）即可签发最多 20
              把分权限密钥，并将每日 AI 起草额度提升至 80 次。
            </p>
          </div>
          {upgrade && (
            <button className="btn primary" onClick={upgrade}>
              查看升级方案
            </button>
          )}
        </div>
      )}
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
          onClick={() => (needsUpgrade && upgrade ? upgrade() : state.workspace ? setAdd(true) : login())}
        >
          <KeyRound size={15} />
          {needsUpgrade ? '升级解锁密钥' : state.workspace ? '创建密钥' : '登录后创建密钥'}
        </button>
      </div>
      {!state.keys?.length && (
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
              <p>创建后立即生效，有效期持续到手动撤销。请为不同 Agent 和用途分别创建密钥。</p>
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
  return (
    <div className="sxNote stack">
      {p.campaign && <b>活动 · {p.campaign}</b>}
      {p.destination && <span className="sxCode">落地页 · {p.destination}</span>}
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
    name: '超级个体',
    icon: UserRound,
    price: 39,
    annualPrice: 390,
    who: '独立开发者、顾问和一人公司',
    items: ['按产品和目标受众起草', '多渠道日历与周期创作', '追踪每条帖子的点击与线索'],
  },
  {
    id: 'Team',
    name: '企业团队',
    icon: Building2,
    price: 199,
    annualPrice: 1990,
    who: '有落地页和销售跟进人的企业',
    items: ['包含个人版的内容工作流', '分活动比较线索、成交额与导出复盘', '每月 30 分钟运营复盘'],
  },
  {
    id: 'Agent',
    name: 'Agent API',
    icon: Bot,
    price: 499,
    annualPrice: 4990,
    who: '开发者、集成商和 Agent 产品',
    items: ['通过 API 提交待审草稿', '只读报告与转化事件幂等回传', '每月 90 分钟接入支持'],
  },
]
export function Pricing({
  state,
  apply,
  refresh,
  support,
  login,
}: {
  state: State
  apply: (plan: string) => void
  refresh: () => Promise<void>
  support: () => void
  login: () => void
}) {
  const bill = state.billing
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [interval, setIntervalCycle] = useState<BillingInterval>('month')
  const [dealSize, setDealSize] = useState(1200)
  const [selected, confirm] = useState<(typeof plans)[number]>()
  const returning = new URLSearchParams(location.search).get('billing')
  const isOwner = bill?.status === 'internal'
  const active = bill?.status === 'active'
  const paid = active || bill?.status === 'past_due'
  const annualAvailable = !bill || !!bill.annualReady
  const date = (time: number) => new Date(time).toLocaleDateString('zh-CN')
  const summary = !bill
    ? '免费试用 7 天，无需信用卡。试用到期后，你可以选择按月或按年（省 2 个月）订阅。'
    : isOwner
      ? '内部工作区已开通。此工作区不收费，可退出后注册独立客户工作区。'
      : active
        ? bill.plan +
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
    if (!bill || !returning || returning === 'cancel' || (active && returning === 'success')) return
    let n = 0
    const id = setInterval(() => {
      if (++n >= 6) clearInterval(id)
      refresh().catch(() => fail('无法刷新账单，请稍后再试'))
    }, 2500)
    return () => clearInterval(id)
  }, [bill?.status, returning])
  async function run(
    action: 'checkout' | 'portal' | 'abandon' | 'refresh',
    plan?: string,
    cycle: BillingInterval = interval,
  ) {
    if (busy) return
    setBusy(true)
    fail('')
    try {
      if (action === 'refresh') await refresh()
      else if (action === 'abandon') {
        await api('/api/billing/abandon', {})
        history.replaceState(null, '', '/?trial=1')
        await refresh()
      } else {
        const payload = plan ? (cycle === 'year' ? { plan, interval: 'year' } : { plan }) : {}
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
      <div className="line spread">
        <h2>{bill ? '方案与订阅' : '从一条帖子，追踪到一笔成交'}</h2>
        <div className="tabs" role="group" aria-label="计费周期">
          <button
            className={interval === 'month' ? 'on' : ''}
            aria-pressed={interval === 'month'}
            onClick={() => setIntervalCycle('month')}
          >
            按月计费
          </button>
          <button
            className={interval === 'year' ? 'on' : ''}
            aria-pressed={interval === 'year'}
            onClick={() => setIntervalCycle('year')}
          >
            按年预付 · 省 2 个月
          </button>
        </div>
      </div>
      <p>{summary}</p>
      {bill?.mode === 'test' && <div className="warning">Stripe 测试环境 · 请勿输入真实支付信息。</div>}
      {!bill && returning && (
        <button className="btn" onClick={login}>
          登录原工作区核对订阅
        </button>
      )}
      {returning === 'cancel' && !paid && (
        <div className="sxNote">已离开结账页。可继续上次结账，或关闭它后更换套餐。</div>
      )}
      {returning === 'success' && bill && !isOwner && (
        <div role="status" className="sxNote">
          {active ? 'Stripe 已确认付款，订阅已生效。' : '等待 Stripe 确认。请不要重复付款。'}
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
          const { id, name, icon: Icon, price, annualPrice, who, items } = p
          const yearLocked = interval === 'year' && !!bill && bill.ready && !annualAvailable
          const label = !bill
            ? '开始免费试用'
            : isOwner
              ? '内部工作区'
              : paid
                ? bill.plan === id
                  ? '当前方案'
                  : '请在账单门户管理'
                : !bill.ready
                  ? '暂未开放收款'
                  : yearLocked
                    ? '年付待开通 · 请切回月付'
                    : bill.pending === id
                      ? '继续 Stripe 结账'
                      : bill.pending
                        ? '已有待完成结账'
                        : '选择 ' + name
          const shownPrice = interval === 'year' ? annualPrice : price
          const breakEvenDeals = Math.max(
            1,
            Math.ceil((interval === 'year' ? annualPrice : price * 12) / Math.max(50, dealSize)),
          )
          return (
            <div key={id} className={id === (bill?.plan || state.profile?.plan || 'Solo') ? 'preferred' : ''}>
              <Icon size={26} />
              <h3>{name}</h3>
              <p>{who}</p>
              <div>
                <strong>${shownPrice.toLocaleString('en-US')}</strong>{' '}
                {interval === 'year' ? 'USD / 年' : 'USD / 月'}
                {interval === 'year' && (
                  <small className="saveTag">
                    折合 ${(annualPrice / 12).toFixed(1)}/月 · 年省 ${price * 2}
                  </small>
                )}
              </div>
              {items.map((x) => (
                <span className="line" key={x}>
                  <Check size={15} />
                  {x}
                </span>
              ))}
              <span>每日 AI 起草上限 {id === 'Solo' ? 20 : id === 'Team' ? 40 : 80} 次</span>
              <small className="roiHint">
                按客单价 ${dealSize.toLocaleString('en-US')} 估算，全年仅需成交 {breakEvenDeals} 单即可覆盖年成本
              </small>
              <button
                className="btn primary"
                disabled={
                  busy ||
                  !!(
                    bill &&
                    (!bill.ready || paid || isOwner || yearLocked || (bill.pending && bill.pending !== id))
                  )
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
      </div>
      <div className="sxNote roiBox">
        <div className="line spread">
          <span className="line">
            <Calculator size={16} />
            <b>订阅回本门槛速算</b>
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
        <p>
          测算仅用于评估工具投入产出门槛，不构成任何获客数量或成交承诺。建议在 7
          天免卡试用内先跑通「同一落地页 + 双角度帖文」的首轮真实预约测试。
        </p>
      </div>
      <p>
        开始试用可体验 Agent API，每日最多 5 次 AI 起草，额度用完后提供模板。付费后只有 Agent API
        套餐可创建和调用外部 Agent 密钥。各套餐均需自行授权渠道，平台费用另计。
      </p>
      <p>
        24 个平台中，12 个可授权发送或提交，12 个需要到平台后台完成。线索和成交需手动登记或通过 API 回传。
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
              {state.workspace?.name} · {selected.name}（{interval === 'year' ? '年付' : '月付'}）
            </b>
            <p>
              你将前往 Stripe 结账。确认付款后立即开始计费，
              {interval === 'year'
                ? `每年自动续订，年费为 ${selected.annualPrice} 美元（较按月节省 ${selected.price * 2} 美元）。`
                : `每月自动续订，月费为 ${selected.price} 美元。`}
              最终金额和税费以 Stripe 结账页为准。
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
