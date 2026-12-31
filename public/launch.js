const el = (id) => document.getElementById(id)
let result = null
const editors = new Map()
const draft = (key) => editors.get(key)?.value.trim() ?? el(key).textContent.trim()
function finish(key) {
  const editor = editors.get(key)
  if (!editor) return
  el(key).textContent = editor.value.trim()
  el(key).hidden = false
  editor.remove()
  editors.delete(key)
  document.querySelector('[data-edit="' + key + '"]').textContent = '修改'
}
for (const b of document.querySelectorAll('.edit'))
  b.onclick = () => {
    const key = b.dataset.edit
    if (editors.has(key)) {
      finish(key)
      return
    }
    const text = document.createElement('textarea')
    text.value = draft(key)
    text.oninput = () => {
      if (member || result) return
      result = {
        prompt: el('update').value.trim() || '准备首次发布',
        audience: el('audience').value.trim() || '潜在客户',
        goal: el('goal').value.trim() || '试用产品',
      }
      el('caption').textContent = '手写草稿'
      el('save').textContent = '注册并保存两篇草稿 →'
    }
    text.rows = 6
    text.maxLength = key === 'linkedin' ? 2900 : 920
    text.setAttribute('aria-label', b.getAttribute('aria-label'))
    el(key).hidden = true
    el(key).after(text)
    editors.set(key, text)
    b.textContent = '完成'
    text.focus()
  }
const fields = ['update', 'audience', 'goal']
const reset = () => {
  result = null
  el('save').textContent = '免费创建工作区 →'
  el('save').href = '/r/6f98c362-2bfc-4da8-848e-b1e5ca1aa103'
  el('transfer').textContent = ''
  if (el('caption').textContent === '你的两版草稿') el('caption').textContent = '上一次生成的草稿'
}
let member = false
const checkSession = fetch('/api/state', { redirect: 'error' })
  .then((r) => r.json())
  .then((s) => {
    member = !!s.workspace
    if (member) {
      el('save').href = '/'
      el('save').textContent = '回到我的工作区 →'
      el('transfer').textContent = '已登录。请复制草稿到工作区自行审核。'
    }
  })
  .catch(() => {})
el('sample').onclick = () => {
  el('update').value = '预约页新增自助改期。客户可以自己选新时段，顾问不用来回发消息确认。'
  el('audience').value = '独立顾问'
  el('goal').value = '试用自助改期'
  el('update').dispatchEvent(new Event('input'))
  el('update').focus()
}
fields.forEach(
  (id) =>
    (el(id).oninput = () => {
      if (member) return
      if (!result) return reset()
      result.prompt = el('update').value.trim() || '准备首次发布'
      result.audience = el('audience').value.trim() || '潜在客户'
      result.goal = el('goal').value.trim() || '试用产品'
      el('feedback').textContent = '简报已修改。可保存当前两篇草稿，或按新简报重新生成。'
    }),
)
el('brief').onsubmit = async (e) => {
  e.preventDefault()
  const prompt = el('update').value.trim()
  if (!prompt) {
    el('feedback').textContent = '请先写一句产品更新。'
    el('update').focus()
    return
  }
  const audience = el('audience').value.trim() || '正在了解这款产品的人'
  const goal = el('goal').value.trim() || '试用产品'
  for (const id of [...fields, 'generate', 'sample']) el(id).disabled = true
  el('feedback').textContent = '正在为两个渠道起草文案…'
  el('generate').textContent = '正在起草…'
  try {
    const r = await fetch('/api/generate', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        source: 'launch',
        prompt,
        audience,
        goal,
        language: 'auto',
        channels: ['xiaohongshu', 'linkedin'],
        tone: '具体、简洁、自然',
        brand: '仅用已有事实。不虚构经历、链接或效果。没有提供链接时，不要说点击链接或查看简介。',
      }),
    })
    const data = await r.json()
    if (!r.ok || !data.variants?.xiaohongshu || !data.variants.linkedin) throw Error()
    const { xiaohongshu, linkedin } = data.variants
    for (const b of document.querySelectorAll('.edit')) {
      finish(b.dataset.edit)
      b.hidden = false
    }
    el('xiaohongshu').textContent = xiaohongshu
    el('linkedin').textContent = linkedin
    el('caption').textContent = '你的两版草稿'
    el('type').textContent = data.source === 'ai' ? 'Workers AI' : '原文模板'
    el('feedback').textContent =
      data.source === 'ai'
        ? '发布前请核实功能、数字和承诺。'
        : '本次使用原文模板，未自动翻译。请自行改写后再使用。'
    await checkSession
    if (!member) {
      result = { prompt, goal, audience, xiaohongshu, linkedin }
      el('save').textContent = '注册并保存两篇草稿 →'
    }
    if (matchMedia('(max-width:800px)').matches) el('preview').scrollIntoView({ block: 'start' })
  } catch {
    el('feedback').textContent = '未能生成。原文已保留，请稍后重试。'
  } finally {
    for (const id of [...fields, 'generate', 'sample']) el(id).disabled = false
    el('generate').textContent = '重新生成两版草稿 ↗'
  }
}
for (const b of document.querySelectorAll('.copy'))
  b.onclick = async () => {
    const p = el(b.dataset.key)
    try {
      await navigator.clipboard.writeText(draft(b.dataset.key))
      el('feedback').textContent = '已复制这篇文案。'
    } catch {
      const selection = getSelection()
      if (editors.has(b.dataset.key)) editors.get(b.dataset.key).select()
      else selection.selectAllChildren(p)
      el('feedback').textContent = '已选中文案，请手动复制。'
    }
  }
el('save').onclick = (e) => {
  if (member) return
  if (result) {
    if (!draft('linkedin') || !draft('xiaohongshu')) {
      e.preventDefault()
      el('feedback').textContent = '请先补全两篇草稿，修改内容仍在本页。'
      return
    }
    for (const key of ['xiaohongshu', 'linkedin']) {
      finish(key)
      result[key] = draft(key)
    }
  }
  try {
    sessionStorage.removeItem('sx-launch')
    if (result)
      sessionStorage.setItem('sx-launch', JSON.stringify({ ...result, expires: Date.now() + 1800000 }))
  } catch {
    if (result) {
      e.preventDefault()
      reset()
      el('transfer').textContent = '浏览器未允许临时保存，请先复制文案，再点击免费创建工作区。'
    }
  }
}
for (const btn of document.querySelectorAll('[data-example]'))
  btn.onclick = async () => {
    if (el('generate').disabled) return
    if ((el('update').value.trim() || result) && !confirm('用示例替换当前简报与草稿？')) return
    const demo = launchExamples[btn.dataset.example]
    fields.forEach((key, i) => (el(key).value = demo.zh[i]))
    for (const key of ['xiaohongshu', 'linkedin']) {
      finish(key)
      el(key).textContent = demo[key]
    }
    for (const b of document.querySelectorAll('.edit')) b.hidden = false
    el('caption').textContent = '你的两版草稿'
    el('type').textContent = '可编辑示例'
    el('feedback').textContent = '请根据实际产品修改示例，可直接保存，无需调用 AI。'
    if (innerWidth < 801) el('preview').scrollIntoView()
    if (!member) {
      const [prompt, audience, goal] = demo.zh
      result = { prompt, audience, goal, xiaohongshu: demo.xiaohongshu, linkedin: demo.linkedin }
      el('save').textContent = '注册并保存两篇草稿 →'
    }
  }
