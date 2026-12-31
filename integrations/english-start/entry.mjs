// The two-post preview must still pass through its original validation and consent flow.
export function replaceOne(text, before, after) {
  if (text.split(before).length !== 2) throw Error('Unexpected base for ' + before.slice(0, 36))
  return text.replace(before, () => after)
}
export function entryPatch(source, html) {
  const intro = html.match(/<h1>One update[\s\S]*?<\/p>/)?.[0]
  if (!intro) throw Error('Landing changed')
  html = replaceOne(
    html,
    intro,
    `<h1>Start with <em>one product update.</em></h1>
        <p>Preview an English LinkedIn post and a Chinese Xiaohongshu post. Edit both for free.</p>
        <div class="firstActions">
          <button class="primary" id="beginTrial">Start a free trial</button>
          <a href="/plan/#linkedin" id="onePost" target="_blank" rel="noopener noreferrer">Just LinkedIn ↗</a>
        </div>
        <small>7 days · No card required · Nothing posts automatically</small>`,
  )
  html = replaceOne(
    html,
    'Solo is free for 7 days. No card required. Subscribe for $39/month only if you choose.',
    'Your 7-day trial ends without charge. Solo costs $39/month if you subscribe.',
  )
  html = replaceOne(
    html,
    '</head>',
    `<style>
    .intro .firstActions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:10px 22px;margin:20px 0 6px}
    #onePost{color:#5137be;text-decoration:underline;text-underline-offset:4px;font-weight:600;padding:10px 0}
    .intro small{line-height:1.45;display:block;text-align:center}
    @media(max-width:540px){
      .intro .firstActions{gap:6px 14px;font-size:14px;margin:14px 0 7px}
      #beginTrial{width:auto;padding:13px 15px;font-size:14px}
      .intro small{font-size:12px}
    }
    </style></head>`,
  )
  const save = "$('save').onclick = async (e) => {"
  source = replaceOne(
    source,
    save,
    `$('beginTrial').onclick = () => {
    if (state.workspace) return
    if (generated || fields.some(id=>value(id))) {
      if (!generated) {
        say('Your brief has not been saved. Draft both posts first, or clear the brief to start an empty workspace.')
        $('update').focus()
        return
      }
      if (!draftsReady()) return
      $('save').focus()
      set('feedback','Review your posts. Sign up below to keep both as private drafts.')
      $('preview').scrollIntoView()
      return
    }
    $('save').click()
  }
` + save,
  )
  return { source, html }
}
