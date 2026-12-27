export const style = `
*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:#182740;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;--blue:#365ddf;--dim:#60708a;--line:#e0e6ef}
[hidden],html[lang=en] span[lang=zh],html[lang=zh] span[lang=en]{display:none!important}
a{text-decoration:none;color:inherit}button,input{font:inherit;color:inherit}button,summary{cursor:pointer}
:focus-visible{outline:3px solid #54bdff;outline-offset:3px}
aside{background:#101d35;color:#c1cde0;position:fixed;inset:0 auto 0 0;width:216px;display:flex;flex-direction:column;overflow:auto;padding:0 15px}
.logo,.identity,nav a,header,header div,.title,.label,.legend,.row,footer,.rings,.flex,.event{display:flex;align-items:center;gap:10px}
.logo{font-size:24px;color:white;font-weight:750;letter-spacing:-1px;height:82px;flex-shrink:0;padding:0 11px}
nav small{display:block;font-size:10px;text-transform:uppercase;letter-spacing:1.4px;color:#94a8c8;font-weight:650;margin:24px 12px 9px}
nav a{border-radius:8px;padding:11px 12px;margin-bottom:4px;font-size:14px;font-weight:500;gap:13px}
nav a[aria-current]{background:#2a405f;color:#fff}nav a[aria-current] svg{color:#72eed0}nav a:hover{background:#253752}
.identity{margin-top:auto;padding:22px 11px;color:white;border-top:1px solid #30415a}.identity svg{color:#71e7cc}
.identity small{display:block;color:#aebed5}
main{margin-left:216px;padding:0 clamp(22px,3vw,54px) 22px}
header{border-bottom:1px solid var(--line);height:64px;justify-content:space-between;font-size:13px;color:#526682}
header button,.api{padding:6px 13px;background:white;border:1px solid #dbe2ed;border-radius:8px;font-weight:550;font-size:13px}
.title{justify-content:space-between;margin:26px 0 20px}
h1,h2,h3,p{margin:0}h1{font-size:clamp(25px,2.3vw,34px);letter-spacing:-.045em;line-height:1.3}
h2{font-size:17px;letter-spacing:-.025em;margin-bottom:18px}h3{font-size:22px;line-height:1.3;letter-spacing:-.025em;margin:9px 0}
article,header,.foot{max-width:1420px;margin-inline:auto}
.grid{display:grid;grid-template-columns:minmax(0,1.32fr) minmax(0,1fr);gap:18px}
.panel,.metrics>div{background:white;border-radius:15px;border:1px solid var(--line);box-shadow:0 2px 4px #23345204;min-width:0}
.panel{padding:clamp(17px,1.7vw,27px);display:flex;flex-direction:column}
.metrics,.full{grid-column:1/-1}.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.metrics>div{padding:18px 20px}.metrics strong{font-size:33px;display:block;letter-spacing:-1.2px;margin:6px 0 1px;line-height:1.25}
.label{font-size:13px;color:#465977;font-weight:550}
.label i{width:30px;height:30px;display:grid;place-items:center;border-radius:9px;color:#4264e8;background:#edf1ff;flex:none}
.metrics>div:nth-child(2) i{background:#eee9ff;color:#754bc8}
.metrics>div:nth-child(3) i{background:#e4f7f2;color:#068267}
.metrics>div:nth-child(4) i{background:#fff2de;color:#b66612}
small,.note,.foot,footer{font-size:12px;color:var(--dim)}.note{font-size:13px;line-height:1.55;margin:10px 0 0}
.legend{font-size:12px;color:#536580}.legend small{margin-left:auto}.legend i{width:9px;height:9px;border-radius:50%;background:var(--blue)}
.chart{margin:auto 0}.chart svg{width:100%;max-height:244px;display:block;overflow:visible;margin-top:9px}
.chart text{fill:#687893;font-size:13px;text-anchor:middle}.chart .num{font-size:16px;font-weight:650;fill:#1e3f99}
.bar{display:grid;grid-template-columns:116px 1fr 24px;gap:10px;align-items:center;font-size:13px;padding:9px 0}
.bar b{text-align:right}.track{background:#eff2f8;border-radius:4px;overflow:hidden;height:10px}.track i{display:block;height:100%;border-radius:4px}
.jump{display:block;color:var(--blue);font-size:13px;font-weight:650;padding-top:14px;margin-top:auto;align-self:start}
.jump:hover,.api:hover{color:#1833a3;text-decoration:underline}
.accent{background:linear-gradient(116deg,#132c52,#183967);color:white;position:relative;overflow:hidden;isolation:isolate}
.accent:before{content:"";position:absolute;inset:0;background:repeating-radial-gradient(ellipse at 112% 100%,transparent 0 11px,#79f9dc16 12px 13px);z-index:-1}
.accent h2{color:#84f6d8;font-size:13px}.accent .note,.accent small{color:#c8d8f0}.accent .jump{color:#88ffdf}.action{max-width:88%}
.flex{gap:24px;margin:auto 0;flex-wrap:wrap}.ring{width:112px;aspect-ratio:1;border-radius:50%;background:conic-gradient(var(--c) var(--p),#edf1f7 0);display:grid;place-items:center;position:relative}
.ring:before{content:"";position:absolute;inset:10px;background:white;border-radius:50%}.ring strong{position:relative;font-size:21px;letter-spacing:-.04em}
.row,footer{justify-content:space-between;border-top:1px solid #e8ecf4;padding:13px 0}.row b{text-align:right}.row>span{color:#4c607d}
.foot{padding-top:18px}.rings{justify-content:space-around;text-align:center;flex-wrap:wrap;margin:8px 0 22px}.rings .ring{margin:0 auto 9px;width:98px}.rings strong{font-size:18px}
.split,.planner{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:30px}.planner{grid-template-columns:1fr 1fr 1fr}
.planner label{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px}.planner input{border:1px solid #d6deee;border-radius:7px;padding:7px;width:90px;background:#f7faff}progress{accent-color:#098873;width:100%;display:block;margin-bottom:7px}
.event{align-items:start;padding:12px 0;border-bottom:1px solid var(--line)}.event time{color:var(--blue);font-weight:600;margin-right:6px}
details{border-bottom:1px solid var(--line);padding:14px 0}summary{font-weight:600}
@media(max-width:1130px){aside{width:184px;padding:0 10px}main{margin-left:184px}.metrics>div{padding:14px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.bar{grid-template-columns:106px 1fr 23px}.metrics{gap:10px}.planner{grid-template-columns:1fr 1fr}.planner>div:first-child{grid-column:1/-1}.label{font-size:12px;gap:6px}}
@media(max-width:940px){aside{position:sticky;top:0;z-index:5;width:auto;display:block;padding:0 14px}.logo{height:50px;font-size:21px}.logo svg{width:27px}nav{display:flex;overflow:auto;gap:4px;padding-bottom:5px}nav a{white-space:nowrap;padding:8px;gap:6px;font-size:13px}nav small,.identity small{display:none}.identity{position:absolute;right:11px;top:0;padding:14px;border:0;font-size:12px}main{margin:0;padding:0 16px 24px}header{height:50px;font-size:12px}.title{margin:17px 0}.panel{padding:18px}.grid{gap:12px}article{scroll-margin-top:152px}}
@media(max-width:730px){.grid,.split,.planner{grid-template-columns:minmax(0,1fr)}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.metrics>div{padding:13px}.metrics strong{font-size:28px}.label i{width:23px;height:23px}.label svg{width:15px}header div{gap:5px}.ring{width:92px}.flex{gap:16px}.split,.planner{gap:15px}.action{max-width:100%}.chart text{font-size:18px}.chart .num{font-size:21px}.legend{font-size:11px;gap:5px}.legend small{font-size:10px}.row{font-size:13px}.rings .ring{width:78px}.rings strong{font-size:15px}.rings .ring:before{inset:6px}.rings{font-size:12px}.api{white-space:nowrap}}
@media(max-width:385px){main{padding-inline:10px}.label{font-size:11px}.metrics>div{padding:10px}.metrics small{font-size:11px}.panel{padding:15px}header svg{display:none}}
`
