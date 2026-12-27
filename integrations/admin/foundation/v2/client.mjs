export const client = `
const pages=[...document.querySelectorAll('article')],tabs=[...document.querySelectorAll('nav a')]
function select(){
 const active=pages.find(el=>el.id===location.hash.slice(1))||pages[0]
 pages.forEach((el,i)=>{
 el.hidden=el!==active
 if(el===active){
 tabs[i].setAttribute('aria-current','page')
 tabs[i].scrollIntoView({block:'nearest',inline:'nearest'})
 }else tabs[i].removeAttribute('aria-current')
 })
 scrollTo(0,0)
}
window.addEventListener('hashchange',select)
select()
const lang=document.querySelector('#lang')
function setLang(code){
 document.documentElement.lang=code
 lang.textContent=code==='en'?'中文':'English'
}
try{setLang(sessionStorage.getItem('af-v2-lang')==='zh'?'zh':'en')}catch{}
lang.onclick=()=>{
 setLang(document.documentElement.lang==='en'?'zh':'en')
 try{sessionStorage.setItem('af-v2-lang',document.documentElement.lang)}catch{}
}
const inputs=[...document.querySelectorAll('.planner input')]
function update(){
 const total=inputs.reduce((sum,el)=>{
  const n=el.valueAsNumber
  return Number.isSafeInteger(n)&&n>=0&&n<=100000?sum+n*Number(el.dataset.cents)*Number(el.dataset.factor):NaN
 },0)
 const out=document.querySelector('#run')
 out.textContent=Number.isSafeInteger(total)?out.dataset.currency+' '+(total/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'—'
 const progress=document.querySelector('#finance progress[aria-label="Target"]')
 if(progress){
  if(Number.isSafeInteger(total)) progress.value=total
  else progress.removeAttribute('value')
  const ratio=(100*total/progress.max).toFixed(1)
  document.querySelector('#fraction').textContent=!Number.isSafeInteger(total)?'—':
   ratio==='100.0'&&total<progress.max?'<100%':
   ratio==='100.0'&&total>progress.max?'>100%':ratio+'%'
 }
}
inputs.forEach(el=>el.oninput=update)
if(inputs.length) update()
`
