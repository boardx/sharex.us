// Build an isolated offline product, not a production deployment. Inline resources are hash-pinned.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
const dir='output/panel-continuation/',src='.local/panel-continuation/r10/'
const m=JSON.parse(read(dir+'r10/build.json'))
assert(m.verified)
const sha=(text,enc='hex')=>createHash('sha256').update(text).digest(enc)
for (const [file,digest] of Object.entries(m.digests))assert.equal(sha(read(src+file)),digest)
const boot=`
const jump=document.querySelector('#reviewJump')
function lang(){
 const zh=document.documentElement.lang==='zh'
 document.querySelector('#sandboxNote').textContent=zh?'离线体验 · 旧套餐示例，仅供评估，无法注册或付款':'Offline preview · Historical pricing. Signup and checkout are disabled.'
 jump.textContent=zh?'体验购买评估 ↓':'Try the buying guide ↓'
}
jump.onclick=()=>{
 const box=document.getElementById('quote')
 box.open=true
 document.getElementById('volume').focus({preventScroll:true})
 box.scrollIntoView()
}
const reg=document.getElementById('register')
reg.removeAttribute('href')
reg.removeAttribute('target')
reg.tabIndex=-1
reg.setAttribute('aria-disabled','true')
document.addEventListener('click',ev=>{
 const a=ev.target.closest('a')
 if(a&&!(a.download&&a.href.startsWith('blob:')))ev.preventDefault()
},true)
lang()
new MutationObserver(lang).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
`
const variant=process.argv.includes('--proof') ? (await import('./proof/build.mjs')).candidate(src,m) : null
const script=buildSync({...(variant?.entry??{entryPoints:[src+'app.js']}),bundle:true,write:false,platform:'browser',format:'iife',target:'es2022',minify:true,legalComments:'none'}).outputFiles[0].text+'\n;(()=>{'+boot+'})();'
const css=read(src+'style.css','utf8')+(variant?.css??'')+`
#sandboxTop{display:flex;align-items:center;justify-content:center;gap:9px 24px;padding:11px 18px;background:#241f45;color:#fff;font-size:14px;flex-wrap:wrap;text-align:center}
#reviewJump{padding:8px 14px;color:#241f45;background:#f1eeff;border-radius:9px;border:0}
#register{opacity:.5;cursor:default}
`
assert(!/<\/script/i.test(script)&&!/<\/style/i.test(css))
const policy="default-src 'none'; script-src 'sha256-"+sha(script,'base64')+"'; style-src 'sha256-"+sha(css,'base64')+"'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'"
const html=read(src+'index.html','utf8')
 .replace(/<meta\s+http-equiv="Content-Security-Policy"[\s\S]*?<\/script>/,()=>'<meta http-equiv="Content-Security-Policy" content="'+policy+'"><style>'+css+'</style>')
 .replace('<body>','<body><div id="sandboxTop"><span id="sandboxNote"></span><button id="reviewJump" type="button">Try the buying guide</button>'+(variant?.button??'')+'</div>')
 .replace('</body>',()=>'<script>'+script+'</script></body>')
 .replace('href="/r/6f98c362-2bfc-4da8-848e-b1e5ca1aa103"','aria-disabled="true"')
assert(html.includes(policy)&&html.includes(script)&&!html.includes('href="/r/'))
if(variant)assert(html.includes(variant.button))
write(dir+(variant?.file??'ShareX-preview.html'),html)
console.log('standalone preview',sha(html).slice(0,12))
