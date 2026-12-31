// In-memory overlay only. Require the exact independently archived R10 source.
import {readFileSync, mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

export function candidate(src, m) {
  assert.equal(m.digests['app.js'],'096afb249d8eb204d5252221170d2fd287202969c3b5c41c4bb4ba9a8df8276d')
  let contents = readFileSync(src+'app.js','utf8')
  function swap(match, insertion) {
    const before = contents
    contents = contents.replace(match, () => insertion)
    assert.notEqual(before, contents, String(match))
  }
  // Replace the legacy self-timing / imported ROI surfaces, including the memo's independent reader.
  swap(/  mountValue\(\$\("value"\)[\s\S]*?\n\}\nfunction localize/, '  mountExercise($("practice"),createPlan2,lang);\n}\nfunction localize')
  swap('subscribe(mountSavings(slot("return"), params));','subscribe(mountCosts(slot("return"), params, savings));')
  swap('const measured = parent.querySelector("[data-return-check]").checked;', 'const measured = false; costs.minutes = null;')
  swap('Open the three-task comparison', 'Compare manual and Agent drafts')
  swap('go.type = "button";', 'go.type = "button"; if (lang2 === "zh") go.textContent = "对照实测英文私稿";')
  const path = resolve('integrations/panel-continuation/proof')
  const entry = {stdin:{contents:'import {mountExercise,mountCosts} from "trial-proof";\n'+contents,
    resolveDir:resolve(src),loader:'js'},alias:{'trial-proof':resolve(path,'ui.mjs')}}
  mkdirSync('output/panel-continuation/proof',{recursive:true})
  return {entry,css:readFileSync(resolve(path,'trial.css'),'utf8'),file:'proof/ShareX-trial.html',
    button:'<button type="button" id="timeJump">Time your first draft ↓</button>'}
}
