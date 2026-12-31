const get = (id) => document.getElementById(id)
const sources = ['linkedin', 'xiaohongshu']
get('links').oninput = () => {
  get('error').textContent = ''
  for (const src of sources) get(src).textContent = ''
  for (const btn of document.querySelectorAll('[data-copy]')) btn.hidden = true
}
get('links').onsubmit = (e) => {
  e.preventDefault()
  try {
    const url = new URL(get('page').value)
    if (url.protocol !== 'https:' || url.username || url.password || url.searchParams.has('sx_post'))
      throw Error()
    for (const k of [...url.searchParams.keys()]) if (/^utm_/i.test(k)) url.searchParams.delete(k)
    url.searchParams.set('utm_medium', 'social')
    url.searchParams.set('utm_campaign', get('label').value)
    for (const src of sources) {
      url.searchParams.set('utm_source', src)
      get(src).textContent = url.href
    }
    for (const btn of document.querySelectorAll('[data-copy]')) btn.hidden = false
  } catch {
    get('error').textContent = 'Use an HTTPS destination without credentials or ShareX tracking IDs.'
  }
}
for (const btn of document.querySelectorAll('[data-copy]'))
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(get(btn.dataset.copy).textContent)
      get('error').textContent = 'Copied.'
    } catch {
      get('error').textContent = 'Select the link and copy it manually.'
    }
  }
for (const input of document.querySelectorAll('input[type=number]'))
  input.oninput = () => {
    get('rates').textContent = ['LinkedIn', 'Xiaohongshu']
      .map((name, i) => {
        const [v, s] = ['v', 's'].map((k) => get(k + i).valueAsNumber)
        if (Number.isNaN(v) || Number.isNaN(s)) return name + ' · Awaiting data'
        if (![v, s].every(Number.isSafeInteger) || s < 0 || v < 0 || s > v) return name + ' · Check counts'
        return name + ' · ' + (v ? ((100 * s) / v).toFixed(2) + '%' : 'No visitors')
      })
      .join('\n')
  }
