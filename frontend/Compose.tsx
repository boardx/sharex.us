import { useState } from 'react'
import {
  Check,
  WandSparkles,
  Sparkles,
  CalendarClock,
  ArrowLeft,
  Clock3,
  BookTemplate,
  FlaskConical,
} from 'lucide-react'
import { channels, getChannel, directContentError } from '../src/channels'
import { type Brief, type Generation, offline } from '../src/offline'
import { playbooks, experimentAngles, darkSocialCues, hasDarkSocialCue, type Playbook } from '../src/playbooks'
import { type State, type Item, type Post, landing, normalizeLandingInput, publishCopy } from '../src/shared'
import { Platform, Modal, api, toast, message, when } from './ui'

type Props = {
  remove: () => void
  state: State
  close: () => void
  done: (items: Item[], approved: boolean) => Promise<void>
  initial?: Date
  edit?: Post
  seed?: Partial<Brief>
  routine: boolean
  refresh: () => Promise<void>
  login: () => void
  preset: string
}
const ordered = [
  'xiaohongshu',
  'wechat',
  'x',
  'instagram',
  'douyin',
  'linkedin',
  'weibo',
  'tiktok',
  'bilibili',
  'youtube',
  'facebook',
  'threads',
]
const targets = [...ordered.map((id) => getChannel(id)!), ...channels.filter((c) => !ordered.includes(c.id))]
const trackingLength = '\n\nhttps://sharex.us/r/'.length + 36

export function Compose({
  remove,
  state,
  close,
  done,
  initial,
  edit,
  seed,
  routine,
  refresh,
  login,
  preset,
}: Props) {
  const rule = routine ? state.routine : null
  const [brief, update] = useState<Brief>(
    rule?.brief ?? {
      prompt: edit?.content ?? seed?.prompt ?? state.profile?.prompt ?? '',
      audience: seed?.audience ?? state.profile?.audience ?? '',
      goal: seed?.goal ?? state.profile?.goal ?? '',
      campaign:
        edit?.campaign ?? seed?.campaign ?? (state.profile ? state.profile.name + ' · 获客' : ''),
      destination: edit?.destination ?? seed?.destination ?? state.profile?.destination ?? '',
      channels: edit
        ? [edit.channel]
        : seed?.channels?.length
          ? seed.channels
          : preset
            ? [preset]
            : ['xiaohongshu', 'x'],
      language: seed?.language ?? 'auto',
      tone: seed?.tone ?? '自然亲切',
      brand: seed?.brand ?? state.profile?.brand ?? '',
    },
  )
  const [due, schedule] = useState(
    when(initial ?? (rule ? new Date(rule.next_run) : new Date(Date.now() + 3600000))),
  )
  const [days, setDays] = useState(rule?.interval_days ?? 7)
  const [generation, review] = useState<Generation | null>(
    edit ? { variants: { [edit.channel]: edit.content }, source: 'template', note: edit.detail } : null,
  )
  const [busy, loading] = useState(false)
  const [manual, toggle] = useState<string[]>(['wechat', 'wecom', 'linkedin'])
  const [ids] = useState(() =>
    Object.fromEntries(channels.map((c) => [c.id, edit?.id ?? crypto.randomUUID()])),
  )
  const [confirm, setConfirm] = useState(false)
  const [expand, showAll] = useState(false)
  const [showPlaybooks, togglePlaybooks] = useState(false)
  const [activeAngle, setActiveAngle] = useState('')
  const [error, fail] = useState('')
  const guest = !state.workspace
  const order = brief.channels

  function applyPlaybook(pb: Playbook) {
    update({
      ...brief,
      prompt: pb.prompt,
      audience: pb.audience,
      goal: pb.goal,
      campaign: pb.campaign,
      tone: pb.tone,
      brand: pb.brand,
      channels: edit ? [edit.channel] : pb.channels.slice(0, 6),
    })
    togglePlaybooks(false)
    toast('已套用「' + pb.title + '」剧本')
  }

  function applyAngle(id: string) {
    const angle = experimentAngles.find((a) => a.id === id)
    if (!angle) return
    const nextId = activeAngle === id ? '' : id
    setActiveAngle(nextId)
    if (nextId) {
      const cleanBrand = brief.brand.replace(/｜切入角度：.*$/u, '').trim()
      update({
        ...brief,
        tone: angle.tonePatch,
        brand: (cleanBrand ? cleanBrand + '｜' : '') + '切入角度：' + angle.hint,
      })
    }
  }

  function choose(id: string) {
    if (edit) return
    if (!order.includes(id) && order.length >= 6) return toast('一次最多选择 6 个渠道')
    update({ ...brief, channels: order.includes(id) ? order.filter((k) => k !== id) : [...order, id] })
  }
  async function run(work: () => Promise<void>) {
    if (busy) return
    loading(true)
    fail('')
    try {
      await work()
    } catch (e) {
      fail(message(e))
    } finally {
      loading(false)
    }
  }
  const link = (id: string) => state.connections.find((c) => c.channel === id)
  const auto = (id: string) => !manual.includes(id) && link(id)
  const items = (): Item[] => {
    const cleanDest = normalizeLandingInput(brief.destination ?? '')
    return order.map((id) => ({
      id: ids[id],
      channel: id,
      campaign: brief.campaign?.trim() || '',
      destination: cleanDest,
      content: generation!.variants[id].trim(),
      due: new Date(due).getTime(),
      connection: auto(id) ? link(id)!.id : null,
    }))
  }
  async function save(approved: boolean) {
    const batch = items()
    for (const p of batch) {
      landing(p.destination || '')
      if (!p.content || [...publishCopy(p)].length > getChannel(p.channel)!.limit)
        throw Error('请检查文案是否为空或超出长度限制')
      if (approved && p.connection) {
        const issue = directContentError(p.channel, p.content)
        if (issue) throw Error(issue)
      }
    }
    if (!due || (approved && batch[0].due < Date.now() - 60000)) throw Error('请选择有效的发布时间')
    if (approved && !confirm && batch.some((p) => p.connection)) {
      setConfirm(true)
      return
    }
    if (!guest) await api('/api/posts', { approved, items: batch, edit: !!edit, updated: edit?.updated })
    await done(batch, approved)
  }
  async function config(stop: boolean) {
    if (!state.workspace) return login()
    const cleanDest = normalizeLandingInput(brief.destination ?? '')
    if (!stop) landing(cleanDest)
    await api('/api/routine', stop ? { stop: true } : { ...brief, destination: cleanDest, next: +new Date(due), days })
    await refresh()
    close()
    requestAnimationFrame(() => toast(stop ? '周期创作已停止' : '周期创作已开启，生成结果将在草稿箱等待审核'))
  }
  async function draft(ai: boolean) {
    const cleanDest = normalizeLandingInput(brief.destination ?? '')
    if (cleanDest !== (brief.destination ?? '')) update({ ...brief, destination: cleanDest })
    landing(cleanDest)
    const variants = Object.fromEntries(order.map((id) => [id, brief.prompt]))
    if (!ai) {
      review({ source: 'template', note: '按渠道编辑文案。', variants })
      return
    }
    try {
      review(await api<Generation>('/api/generate', brief))
    } catch {
      const local = offline(brief)
      review({ ...local, note: '未连接到 AI 服务。' + local.note })
    }
  }
  const ready = !!brief.prompt.trim() && !!order.length && !busy
  const hasDestination = !!brief.destination?.trim()
  const restrictedSelected = hasDestination
    ? order
        .map((id) => getChannel(id))
        .filter((c): c is NonNullable<typeof c> => c?.linkPolicy === 'restricted')
    : []
  const fields = (
    <div className="line two">
      <label>
        营销活动
        <input
          placeholder="如：春季试用招募"
          maxLength={80}
          value={brief.campaign ?? ''}
          onChange={(e) => {
            update({ ...brief, campaign: e.target.value })
            setConfirm(false)
          }}
        />
      </label>
      <label>
        落地页（可选）
        <input
          type="url"
          maxLength={1500}
          placeholder="https://…"
          value={brief.destination ?? ''}
          onChange={(e) => {
            update({ ...brief, destination: e.target.value })
            setConfirm(false)
          }}
          onBlur={(e) => {
            const clean = normalizeLandingInput(e.currentTarget.value)
            if (clean !== brief.destination) update({ ...brief, destination: clean })
          }}
        />
      </label>
    </div>
  )
  const timefield = (
    <label className="timefield">
      <Clock3 size={16} />
      {routine ? '首次运行' : '发布时间'}
      <input
        aria-label="发布时间"
        type="datetime-local"
        value={due}
        onChange={(e) => {
          schedule(e.target.value)
          setConfirm(false)
        }}
      />
    </label>
  )
  return (
    <Modal
      title={routine ? 'AI 周期创作' : generation ? (edit ? '编辑草稿' : '审核与排期') : '新建帖子'}
      close={() => {
        if (!busy) close()
      }}
      wide
    >
      {generation ? (
        <div className="stack">
          {fields}
          {hasDestination && (
            <p className="hint">
              {guest
                ? '演示区只预览，不生成有效追踪链接。'
                : '每条帖子末尾会附上独立追踪链接（预留 58 字符）。请确认该渠道允许外链，并删除正文中重复的网址。'}
              活动名会在落地页网址中公开，请勿填写敏感信息。
            </p>
          )}
          {restrictedSelected.length > 0 && (
            <p className="notice">
              渠道外链提示：{restrictedSelected.map((c) => c.name).join('、')} 对正文直放外链有限制，建议结合主页简介或合规挂载位使用。
            </p>
          )}
          {generation.note && <p className="hint">{generation.note}</p>}
          {order.map((id) => {
            const c = getChannel(id)!,
              copy = generation.variants[id],
              count = [...publishCopy({ id: ids[id], content: copy, destination: brief.destination?.trim() })]
                .length,
              duplicateUrl = hasDestination && /https?:\/\//i.test(copy)
            return (
              <div className="variant" key={id}>
                <div className="variantTitle">
                  <Platform id={id} />
                  <strong>{c.name}</strong>
                  {link(id) ? (
                    <label>
                      <input
                        type="checkbox"
                        checked={!!auto(id)}
                        onChange={() => {
                          toggle(manual.includes(id) ? manual.filter((k) => k !== id) : [...manual, id])
                          setConfirm(false)
                        }}
                      />
                      {id === 'linkedin' ? '个人主页公开发布至' : id === 'wechat' ? '提交公众号审核至' : id === 'wecom' ? '发送至企业微信群' : '直发至'} {link(id)!.label}
                    </label>
                  ) : (
                    <small>手动发布</small>
                  )}
                  <small className={count > c.limit ? 'bad' : ''}>
                    {count} / {c.limit}
                  </small>
                </div>
                <textarea
                  aria-label={c.name + ' 文案'}
                  rows={4}
                  value={copy}
                  onChange={(e) => {
                    review({ ...generation, variants: { ...generation.variants, [id]: e.target.value } })
                    setConfirm(false)
                  }}
                />
                {(c.gtmTip || duplicateUrl) && (
                  <small className={'variantTip ' + (duplicateUrl ? 'bad' : '')}>
                    {duplicateUrl
                      ? '正文中已包含网址，系统还将自动追加专属追踪链接，请核对是否重复。'
                      : c.gtmTip}
                  </small>
                )}
                {hasDestination && c.linkPolicy === 'restricted' && !hasDarkSocialCue(copy) && (
                  <div className="line">
                    <button
                      type="button"
                      className="textBtn"
                      onClick={() => {
                        const cue = c.region === 'cn' ? darkSocialCues.zh : darkSocialCues.en
                        review({
                          ...generation,
                          variants: { ...generation.variants, [id]: copy.trimEnd() + '\n' + cue },
                        })
                        setConfirm(false)
                      }}
                    >
                      + 补充主页简介 / 自报来源引导（防暗社媒漏算）
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          <div className="line spread">
            {timefield}
            <button
              className="textBtn"
              onClick={() => {
                schedule(when(new Date()))
                setConfirm(false)
              }}
            >
              设为现在
            </button>
          </div>
          <p className={confirm ? 'notice' : 'hint'}>
            {guest
              ? '演示排期仅保存在此浏览器，不会对外发送。'
              : confirm
                ? '请最后核对账号和授权。需使用平台 AI 标识时，请取消勾选并手动发布。勾选的内容将到时直发。'
                : order.some((id) => !auto(id))
                  ? '手动发布的任务到期后需复制文案，在原平台完成。'
                  : '时间使用本地时区。发布任务每分钟检查一次。'}
          </p>
          {error && (
            <div role="alert" className="bad">
              {error}
            </div>
          )}
          <div className="actions">
            {edit && (
              <button className="textBtn bad" onClick={remove}>
                删除草稿
              </button>
            )}
            {!edit && (
              <button
                className="icon"
                aria-label="返回修改"
                onClick={() => {
                  review(null)
                  setConfirm(false)
                  fail('')
                }}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <button className="btn push" disabled={busy} onClick={() => run(() => save(false))}>
              保存草稿
            </button>
            <button className="btn primary" disabled={busy} onClick={() => run(() => save(true))}>
              <CalendarClock size={16} />
              {confirm ? '确认授权并排期' : guest ? '模拟排期' : '审核并排期'}
            </button>
          </div>
        </div>
      ) : (
        <div className="stack">
          {routine && (
            <p className="hint">
              按天或按周起草。相同活动近 30 天已交付帖子的点击达到 10
              次后，助手会参考线索和成交情况调整下轮写法。每篇仍需审核。
              {rule?.last_result}
            </p>
          )}
          {!edit && (
            <div className="playbookBar">
              <div className="line spread">
                <span className="line">
                  <BookTemplate size={15} />
                  <small>套用获客剧本或切换 A/B 测试角度</small>
                </span>
                <button type="button" className="textBtn" onClick={() => togglePlaybooks(!showPlaybooks)}>
                  {showPlaybooks ? '收起剧本库' : '选择获客剧本（8）'}
                </button>
              </div>
              {showPlaybooks && (
                <div className="playbookGrid">
                  {playbooks.map((pb) => (
                    <button
                      type="button"
                      key={pb.id}
                      className="playbookCard"
                      onClick={() => applyPlaybook(pb)}
                    >
                      <strong>{pb.title}</strong>
                      <small>{pb.metricFocus}</small>
                    </button>
                  ))}
                </div>
              )}
              <div className="angleChips" role="group" aria-label="对比实验切入角度">
                <FlaskConical size={14} />
                {experimentAngles.map((a) => (
                  <button
                    type="button"
                    key={a.id}
                    aria-pressed={activeAngle === a.id}
                    className={'miniChip ' + (activeAngle === a.id ? 'on' : '')}
                    onClick={() => applyAngle(a.id)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label>
            {routine ? '长期主题与可用事实' : '想发布什么？'}
            <textarea
              value={brief.prompt}
              maxLength={2400}
              rows={4}
              placeholder="写下主题、产品资料或原始文案，AI 将按渠道分别改写…"
              onChange={(e) => update({ ...brief, prompt: e.target.value })}
            />
          </label>
          <div className="line two">
            <label>
              目标受众
              <input
                placeholder="例如，独立咨询师"
                maxLength={240}
                value={brief.audience ?? ''}
                onChange={(e) => update({ ...brief, audience: e.target.value })}
              />
            </label>
            <label>
              希望读者做什么？
              <input
                placeholder="例如，预约产品演示"
                maxLength={160}
                value={brief.goal ?? ''}
                onChange={(e) => update({ ...brief, goal: e.target.value })}
              />
            </label>
          </div>
          {fields}
          <div>
            <div className="line spread">
              <strong>发布渠道 · {order.length} / 6</strong>
              <button className="textBtn" onClick={() => showAll(!expand)}>
                {expand ? '收起' : '全部渠道'}
              </button>
            </div>
            <div className="choices">
              {targets
                .filter((c, i) => expand || i < 8 || order.includes(c.id))
                .map((c) => {
                  const netCap = hasDestination ? Math.max(0, c.limit - trackingLength) : c.limit
                  return (
                    <button
                      className={'choice ' + (order.includes(c.id) ? 'chosen' : '')}
                      aria-pressed={order.includes(c.id)}
                      title={c.name + ' · 正文预算 ' + netCap + ' 字'}
                      key={c.id}
                      onClick={() => choose(c.id)}
                    >
                      <Platform id={c.id} size={19} />
                      {c.name}
                      {order.includes(c.id) && netCap <= 120 && <small className="capBadge">{netCap}</small>}
                      {order.includes(c.id) && <Check size={13} />}
                    </button>
                  )
                })}
            </div>
          </div>
          <div className="line two">
            <label>
              语言
              <select
                value={brief.language}
                onChange={(e) => update({ ...brief, language: e.target.value as Brief['language'] })}
              >
                <option value="auto">按渠道 · 中文或英文</option>
                <option value="zh">简体中文</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              语气
              <select value={brief.tone} onChange={(e) => update({ ...brief, tone: e.target.value })}>
                {['自然亲切', '专业简洁', '轻松有趣', '温暖叙事'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            品牌写作指南（可选）
            <input
              value={brief.brand}
              maxLength={500}
              placeholder="如：面向户外爱好者，少用形容词"
              onChange={(e) => update({ ...brief, brand: e.target.value })}
            />
          </label>
          {routine && (
            <div className="line spread">
              {timefield}
              <select
                aria-label="创作间隔"
                style={{ width: 100 }}
                value={days}
                onChange={(e) => setDays(+e.target.value)}
              >
                <option value="1">每 24 小时</option>
                <option value="7">每 7 天</option>
              </select>
            </div>
          )}
          <p className="hint">
            使用 AI 时，简报将提交至 Cloudflare Workers AI。请勿输入私密资料。
            {guest ? '体验额度为每天 3 次，超出后可用本地模板。' : ''}
          </p>
          {error && (
            <div role="alert" className="bad">
              {error}
            </div>
          )}
          <div className="actions">
            {routine ? (
              <>
                {rule && (
                  <button className="btn danger" onClick={() => run(() => config(true))}>
                    停止创作
                  </button>
                )}
                <button
                  className="btn primary push"
                  disabled={!guest && !ready}
                  onClick={() => run(() => config(false))}
                >
                  <Sparkles size={16} />
                  {guest ? '登录工作区启用' : rule ? '更新计划' : '开启计划'}
                </button>
              </>
            ) : (
              <>
                <button className="btn push" disabled={!ready} onClick={() => run(() => draft(false))}>
                  使用原文
                </button>
                <button className="btn primary" disabled={!ready} onClick={() => run(() => draft(true))}>
                  <WandSparkles size={16} />
                  {busy ? '正在改写…' : 'AI 生成文案'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
