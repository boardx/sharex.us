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
try{setLang(sessionStorage.getItem('sx-admin-lang')==='zh'?'zh':'en')}catch{}
lang.onclick=()=>{
 setLang(document.documentElement.lang==='en'?'zh':'en')
 try{sessionStorage.setItem('sx-admin-lang',document.documentElement.lang)}catch{}
}
const inputs=[...document.querySelectorAll('.planner input')]
function update(){
 const amounts=inputs.map(el=>el.valueAsNumber)
 const valid=amounts.every(n=>Number.isInteger(n)&&n>=0&&n<=100000)
 const total=valid?amounts.reduce((sum,n,i)=>sum+n*[39,199,499][i]*12,0):0
 document.getElementById('run').textContent=valid?'$'+total.toLocaleString('en-US'):'—'
 document.getElementById('progress').value=total
 document.getElementById('fraction').textContent=valid?(total/10000).toFixed(2)+'%':'—'
}
inputs.forEach(el=>el.oninput=update)
`
