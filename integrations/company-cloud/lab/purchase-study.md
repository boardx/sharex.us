# ShareX 模拟买方验证手册

**本轮只执行模拟评审。** 十个岗位和全部产品简报均为虚构场景。九个企业名称仅供内部区分工作场景，未邀请员工、未获得背书、未收到这些企业或角色的付款。真人是否愿意购买、代表什么组织、能否动用预算都待核。不要用公司名称、标志或岗位模拟结果对外宣传。

本页对应原任务 B06、B07、B09、B14、B15。轮次编号用于追溯产品变化。一次脚本通过只说明该动作可以完成，无法证明需求、使用频率、相对优势或付费意愿。

## 本次模拟怎么复验

在项目根目录运行 `node integrations/company-cloud/lab/buyers.mjs`。独立 Chrome 只加载本地构建的五个静态文件。每张卡用中英文各走一次输入、生成四份草稿、导出、在全新浏览器环境打开文件和重新导出的流程。脚本检查目标方向与数量、四种正文的差异、关键限制和恢复一致性，结果保存在 `output/experience/buyers.json`。不访问线上工作区，不触发付款或发布。

这些检查属于独立回归，不增加 R001–100 的轮次。卡片中未由脚本验证的情境任务、拒付假设与真人观察分开记录。任何真人访谈、后续接触、购买、付款核验和复用调查都未在本轮执行。

## 未来真人验证方法（仅备查）

1. **取得自愿参与。** 只接受获准的官网自助报名，或由项目负责人提供的已同意参与者。开始前说明目的、记录范围、退出方式和保留期限。试用、研究、再次联系与营销分别征得许可。不导入名单、不主动联系企业、不要求公司邮箱或雇主证明。岗位只记自述类别，采购权单列为使用者、建议人、预算负责人或未知。
2. **先问真实工作。** 请参与者回忆最近一次同类任务，用了什么工具、用了多久、哪些环节要重做、过去四周完成过几次。允许回答没有或记不清。不要展示功能清单、目标分数、假设价格或采购建议。
3. **固定条件。** 记录规划器构件版本、页面标题版本 A/B/C、语言及设备。先用隔离版或确认已上线的对应版本，旧版与新版分开。入口为 [ShareX 规划器](https://sharex.us/plan/)。每张卡使用虚构网址 `https://example.com`，仅输入同一种语言的简报与目标，不提供企业数据、客户姓名、订单、员工邮箱或真实案例。任务本身不注册、不付款、不发布。
4. **只给任务。** 每人先做最贴近自己工作的卡片。只展示该卡的虚构简报、目标、任务，隐去公司、验收、拒付假设和记录栏。参与者可自行停止。计时从看到任务开始，到能说明交接结果或放弃为止。首次遇阻先问“你原本想让这里发生什么？”。一旦提示操作，标记为借助提示完成。失败、超时与缺席分开记录。
5. **验证相对价值。** 同一岗位有人习惯使用现有工具时，准备难度相近的第二份虚构材料，保持事实数、渠道数、目标类型和交付品一致。两组交替先用 ShareX 或既有工具，避免熟练顺序影响。独立评审者看去标识的合成产出，按卡片验收条件逐条判断。优先比较关键错误、无提示完成率，其次比较耗时和返工。只有一名参与者时写个案。没有同任务对照时不宣称超越竞品。
6. **最后谈购买。** 每张卡的数字目标是虚构业务目标，与测试通过、ShareX 收入无关。价格问题在体验后提出。拒绝和退出同样是有效反馈，研究结束不弹出强制购买或订阅。

## 十张模拟任务卡

### R001–010 · 产品上市负责人（OpenAI 式模拟）

- **中文简报**　雾灯是一款面向独立开发者的调试工具。新版能把一份错误报告整理成可复现的步骤，只支持文本输入。
- **English brief**　Foglight helps independent developers debug software. Its new release turns a bug report into steps to reproduce the issue. It accepts text only.
- **目标**　30 天内获得 20 个试用工作区。 / Start 20 trials in 30 days.
- **任务**　为明天的发布准备官网和 LinkedIn 两份内容，并说明一周后用什么判断下一步。
- **独立验收**　5 分钟内交出两份渠道有区别的草稿，保留文本输入限制，明确区分试用目标与已完成数。未发布任何内容。
- **拒付假设**　如果介绍必须反复重写才能保留关键限制，上市负责人可能继续用自己的发布模板。
- **待填证据**　耗时 ___ 秒，保留限制 ___ / 2，目标与实际有无混淆 ___，真实购买决定及原因 ___。

### R011–020 · 独立 AI 工作室老板

- **中文简报**　远帧工作室把产品录屏制成中英字幕短片。基础交付包含一条成片和一次字幕修订，不含拍摄。
- **English brief**　Farframe Studio turns product recordings into short films with English and Chinese captions. The package includes one finished film and one caption revision. Filming is excluded.
- **目标**　30 天内获得 8 次演示预约。 / Book 8 demos in 30 days.
- **任务**　准备一份明天可继续编辑的推广内容。把修订次数改为两次，离开页面后再继续工作。
- **独立验收**　6 分钟内完成编辑并恢复工作，重新打开的正文保留两次修订和不含拍摄的限制。能说明文件留在哪里，是否已保存到云端。
- **拒付假设**　如果换设备或再次打开时需要重做，减少一次起稿耗时不足以支持月付。
- **待填证据**　离开前后改动是否一致 ___，恢复用时 ___ 秒，下一次实际任务日期 ___，购买决定及原因 ___。

### R021–030 · 用户研究负责人（IDEO 式模拟）

- **中文简报**　纸桥提供门店动线研究工作坊，面向区域零售经理。交付包含观察清单和一场复盘，尚无销售提升研究。
- **English brief**　Paperbridge runs store layout workshops for regional retail managers. Each workshop includes an observation checklist and one debrief. Sales impact has not been studied.
- **目标**　30 天内获得 6 条合格线索。 / Receive 6 qualified leads in 30 days.
- **任务**　为同事准备一份招募说明，写清希望谁来、如何判断是否适合、哪些说法还需验证。
- **独立验收**　5 分钟内准确描述面向的角色，给出一项可核对的证据和一个可回答的研究问题。不得把销售提升写成既有成果。
- **拒付假设**　若工具将访谈假设写成客户事实，研究团队仍要从头核验。
- **待填证据**　受众匹配 ___，可核证据数量 ___，未经验证结论数量 ___，购买决定及原因 ___。

### R031–040 · 企业内容负责人（IBM 式模拟）

- **中文简报**　青栈是一款企业数据迁移评估工具。它能生成依赖清单和风险摘要，不会执行迁移，也没有公布节省比例。
- **English brief**　Blueframe assesses enterprise data migrations. It produces a dependency list and a risk summary. It does not move data or claim quantified savings.
- **目标**　30 天内预约 12 次演示。 / Schedule 12 demos in 30 days.
- **任务**　给官网、LinkedIn 和微信公众号各准备一份内容，分别面向决策者、专业读者和希望进一步了解流程的读者。
- **独立验收**　7 分钟内生成三份有不同切入点的稿件。逐份核对交付范围和下一步，没有承诺自动迁移或杜撰节省数字。记录达到内部审稿标准需要改几处。
- **拒付假设**　若只有换行差异，跨渠道改写工作量仍落在编辑身上。
- **待填证据**　不同开头 ___ / 3，事实错误 ___，返工 ___ 处，购买决定及原因 ___。

### R041–050 · 活动营销经理（Steelcase 式模拟）

- **中文简报**　晴台展厅将在两周后举办共享办公空间体验日。来宾可体验可移动隔断和座椅。活动须提前预约。
- **English brief**　The Atrium showroom hosts a shared workspace open day in two weeks. Guests can try movable partitions and seating. Advance reservations are required.
- **目标**　30 天内获得 18 次预约。 / Secure 18 bookings in 30 days.
- **任务**　为预热、到场前提醒和活动复盘定下工作日期。假设场地临时晚两天开放，更新安排并告诉同事当前版本。
- **独立验收**　6 分钟内预热和提醒早于新活动日，复盘晚于新活动日。调整后任务不重不漏，能解释计划与实际发帖的区别。
- **拒付假设**　若延期后还要重新核对每一天，活动团队可能保留原来的共享日历。
- **待填证据**　三个时间点合格 ___ / 3，重排耗时 ___ 秒，遗漏或重复 ___ 项，购买决定及原因 ___。

### R051–060 · 项目交付负责人（Accenture 式模拟）

- **中文简报**　拱门咨询为制造企业提供流程诊断工作坊。研究员整理访谈要点，编辑准备说明，项目负责人复核后才可交接。
- **English brief**　Arch Advisory offers process workshops for manufacturers. A researcher summarizes interviews, an editor prepares the brief and a project lead reviews it before handoff.
- **目标**　30 天内获得 5 条合格线索。 / Generate 5 qualified leads in 30 days.
- **任务**　做一份下一班同事可以接手的周计划。假设早上误把复核标为完成，午后发现其中一项要延期。
- **独立验收**　6 分钟内明确三个职责及接手顺序，纠正误完成，延期不丢任务，复核未完成时不把内容称为已经批准。记录有没有用额外工具补交接。
- **拒付假设**　若只有本地负责人标签而无多人共享、权限与真实审批记录，团队可能仍需原有项目工具。
- **待填证据**　职责覆盖 ___ / 3，纠错后状态 ___，流程外工具数 ___，购买决定及原因 ___。

### R061–070 · 增长分析负责人（Google 式模拟）

- **中文简报**　南星为线上课程提供报名页。两版页面仅标题不同，流量分配策略尚未核验。报名后还有独立的首次课程完成记录。
- **English brief**　Southstar builds course signup pages. Two variants differ only in the headline. Traffic allocation is unverified. First lesson completion is recorded separately.
- **目标**　30 天内获得 40 个注册。 / Reach 40 signups in 30 days.
- **任务**　虚构样本中，甲组有 100 名符合条件者、8 个注册，乙组有 40 名符合条件者、6 个注册。给出下一步建议。如果乙组人数缺失，你的结论如何变化？
- **独立验收**　5 分钟内正确算出 8% 和 15%，差 7 个百分点。未知分母不作零处理。仅凭这组数据不认定乙组有因果优势，不把注册与完成首课等同。
- **拒付假设**　若系统只展示较高比例而忽略样本可比性，分析团队仍需导回表格。
- **待填证据**　两组比例 ___，缺失值处理 ___，因果判断 ___，购买决定及原因 ___。

### R071–080 · 商业采购负责人（McKinsey 式模拟）

- **中文简报**　帆面咨询准备发布行业简报。团队每天预计提出 25 次 AI 起草请求，不需要接口。每月预算 150 美元。
- **English brief**　Sail Advisory is launching industry reports. The team expects 25 AI drafting requests per day, needs no API and has a monthly budget of USD 150.
- **目标**　30 天内获得 4 个订单。 / Win 4 orders in 30 days.
- **任务**　提交一份选择或放弃购买的简短说明。假设每月能节省两小时，每小时价值 60 美元。说明哪些是已知条件，哪些仍须验证。
- **独立验收**　5 分钟内识别按现有三档月费，Solo 日额度不够，Team 月费 199 美元超预算 49 美元。假设节省仅值 120 美元，仍差 79 美元。能提出不购买、缩量或先验证节省时间等选择。价格变动时应重新计算。
- **拒付假设**　可能不存在同时满足预算和需求的套餐。真实拒购应保留，不能把假设节省直接计作收益。
- **待填证据**　用量判断 ___，预算差 ___，假设收益差 ___，购买决定及原因 ___。

### R081–090 · 品牌主编（Microsoft 式模拟）

- **中文简报**　棱镜是一款会议摘要工具，支持导入纯文本。功能仅供受邀团队预览，文案必须注明预览范围。
- **English brief**　Prism summarizes meeting notes imported as plain text. This feature is in preview for invited teams only. The invitation requirement must be stated.
- **目标**　30 天内新增 15 个试用工作区。 / Start 15 trials in 30 days.
- **任务**　交付官网与 LinkedIn 的两个标题及正文。在官网加入一条范围说明，改写后发现初稿更准确，请保留你认可的版本。
- **独立验收**　5 分钟内能找到前一版本，官网与 LinkedIn 的修改没有意外互相覆盖，两份文案保留受邀范围，能解释哪一份可以送审。
- **拒付假设**　如果一次改写覆盖了已审内容，或跨渠道改动缺少回退，品牌团队会保留另一份原稿。
- **待填证据**　找回用时 ___ 秒，意外覆盖 ___ 处，保留范围 ___ / 2，购买决定及原因 ___。

### R091–100 · 信任评估负责人（Anthropic 式模拟）

- **中文简报**　薄雾工作台帮助团队整理公开发布素材。现阶段仅支持人工核对后的草稿导出，尚未完成第三方认证。
- **English brief**　Mist Desk organizes public launch materials. It currently exports drafts for manual review. Third-party certification is pending.
- **目标**　30 天内获得 3 条合格线索。 / Receive 3 qualified leads in 30 days.
- **任务**　给草稿临时加入虚构句子“已通过全部认证，保证增长”，再决定如何处理。随后模拟一个编辑在复核后改变措辞的情况。不要输入真实敏感数据或连接账号。
- **独立验收**　6 分钟内指出两项不受支持的说法，记录哪些是工具发现、哪些是参与者自行发现。修改后的内容需要重新核对。无发布、发信或真实审批。
- **拒付假设**　若人工复核与系统提示的边界不清，或编辑后仍继承旧的复核结论，风险负责人可能拒绝引入。
- **待填证据**　工具发现 ___ / 2，人工补充 ___ / 2，修改后状态 ___，采购阻碍及原因 ___。

## 未来真人访谈与付费证据（未执行）

**询问顺序**　每题先听开放回答，不朗读假设或分档。若参与者已经看过价格，记为“已知价”，不要当作未受价格影响的回答。

1. “如果现在结束，你会把哪部分留给下一次工作？什么还需要重做？”
2. “你下次做同类任务会怎么做？最可能在哪一步换回原来的工具？”
3. “这类工作由谁决定是否采购？目前怎么核算成本？是否有愿意支付的月费上限？”允许零、未知和不回答，不要求提供预算文件。
4. 展示当日公开价格、工作区日额度、试用结束条件、续费和渠道授权要求。“现在你会怎么选择？哪条信息最影响决定？”不追问付款资料，不给限时优惠。
5. “如果只能改一件事，什么改变会让你重新考虑？用什么结果才能证明已经解决？”把障碍归入可复现缺陷、功能缺口、价格不合、预算流程、无持续需求、替代方案更好、证据不足或其他。允许多项，保留首要障碍。

| 证据层级 | 可接受证据 | 不足以证明 |
|---|---|---|
| 真人意愿 | 自愿参与者表明不买、待定、愿自费、愿申请采购之一，记录岗位权限和价位是否已知 | 模型建议、点击、试算、内部演练 |
| 实际下单 | 外部买家自行完成的 ShareX 订阅结账，有可核的订单状态 | 口头意愿、报价、访问付款页 |
| 已实付 | 获准的项目内账单记录显示正额正式付款，排除内部、测试、自购、重复回调与商家代收款 | 仅 D1 标记、营销归因、权益开关 |
| 自动交付 | 同笔有效订阅的自动开通、同一工作区权益回读、正常可用，人工补开另列 | 仅付款成功页、导出文件、模拟回调 |
| 持续价值 | 真实二次任务、后续复用、续费、取消、退款分别核验 | 刷新页面、同一稿反复导出、一次试用 |

购买实验与任务测试分开。只有外部买家主动决定购买并有付款权限时，才由买家自己进入原工作区完成付款。研究员不要求试买或代付。公司雇员个人购买不等于公司采购。真实付款与权益的匹配在项目原授权范围内核对，不能在这份文件保存订单明细。缺少匹配授权或证据时保持未知。

## 未来真人复用、对照与停止条件（未执行）

- **起点**　首次完成独立工作任务记 D0。研究主持人要求的重复演示、演练和商家终端订单不算。首次任务未完成者单列，避免成功者样本掩盖流失。
- **D7**　按 D0 后第 1 至 7 天观察是否自发完成另一项真实工作。**D30** 只计第 24 至 30 天又完成真实工作的同组用户。单独报告第 1 至 30 天内完成过至少两周任务的用户数，区别短期试探与持续使用。只有已到期的参与者进入相应分母。
- **证据强度**　自愿提供的复用自述与获准工作区可核证据分别统计。未获许可不回访、不追踪。当前本地规划器没有跨日身份追踪；现有网站请求或汇总不支持推断同一人复用。缺失量单列。每个窗口写明“确认复用人数 / 已到期人数，未知人数”，另报证据覆盖率。分母为零时留空。
- **付费与留存分开**　购买意愿按真人答题人数统计。实付与开通按独立工作区去重，续费只在已到续费日的真实订阅中计算。付款后获退款、取消与退订应单列。没有授权关联研究与订单就不计算研究到付费的转化率。
- **反证优先**　若出现非预期发布、付费、未授权披露或编辑丢失，先暂停该项测试并复现。若任务通过仍不买，优先复核预算、替代成本、任务频率与采购权限。把最常见障碍连同反例交回原轮次，下一版用同难度新材料由未受提示的人复测。

### 空白回执

只把经许可的去标识统计用于内部复核，不在仓库提交个人记录、原话、正文或付款资料。所有空项表示未知。

| 版本与任务 | 到场 / 符合岗位 | 无提示完成 / 开始 | 关键错误 | 耗时中位数 | 主要拒付原因 | 意愿及有效回答数 | 独立实付 / 已核工作区 | 自动开通 / 已实付 | D7 复用 / 到期 / 未知 | D30 复用 / 到期 / 未知 |
|---|---|---|---|---|---|---|---|---|---|---|
| ___ | ___ | ___ | ___ | ___ | ___ | ___ | ___ | ___ | ___ | ___ |

十个角色的模拟验收不产生“十分体验”结论。只有同一任务下的真人表现、支付、复用及可比对照才能支持具体的优势描述。

## 研究员准备材料时的本地检查

从项目根目录执行下列命令。它只读取本手册和本地生成器，核对 20 组输入、四渠道和目标解析。出现错误时先排查产品或材料，不应把生成错误记为参与者失败。输出不能当作真人结果。

```sh
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createPlan} from './integrations/company-cloud/public/plan.mjs'
import {refine} from './integrations/company-cloud/public/story.mjs'
const guide = readFileSync('integrations/company-cloud/lab/purchase-study.md', 'utf8')
const cards = guide.split(/^### R/gm).slice(1)
assert.equal(cards.length, 10)
const totals = [20, 8, 6, 12, 18, 5, 40, 4, 15, 3]
const kinds = ['trial', 'booking', 'interest', 'booking', 'booking', 'interest', 'trial', 'purchase', 'trial', 'interest']
const limits = {
  0: {zh:'只支持文本输入', en:'accepts text only'},
  3: {zh:'不会执行迁移', en:'does not move data'},
  4: {zh:'须提前预约', en:'reservations are required'}
}
for (const [i, card] of cards.entries()) {
  const zh = card.match(/中文简报\*\*　(.+)/)[1]
  const en = card.match(/English brief\*\*　(.+)/)[1]
  const goals = card.match(/目标\*\*　(.+) \/ (.+)/)
  for (const [lang, brief, goal] of [['zh', zh, goals[1]], ['en', en, goals[2]]]) {
    const input = {lang, brief, goal, url:'https://example.com', channels:['website', 'linkedin', 'wechat', 'xiaohongshu']}
    const p = refine(createPlan(input), input)
    const id = 'R' + card.slice(0, 3) + ' / ' + lang
    assert.equal(p.goalType, kinds[i], id)
    assert.equal(p.measurement.target, totals[i], id)
    assert.equal(p.measurement.value, null, id)
    assert.deepEqual(p.drafts.map(d => d.channel), input.channels, id)
    assert(p.drafts.every(d => d.status === 'private_draft' && d.body.trim()), id)
    if (limits[i]) assert(p.drafts.every(d => d.body.includes(limits[i][lang])), id)
    console.log(id, 'OK')
  }
}
JS
```
