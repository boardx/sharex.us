# ShareX GTM Agent 与工作区 API

根地址为 https://sharex.us 。使用 HTTPS 和 JSON，失败响应含 `error`。写入采用 POST，浏览器只接受同源请求。工作区管理端通过 HttpOnly 会话或管理员密钥访问。工作台写入时携带 `X-ShareX-Workspace`，若页面工作区与登录会话不符将返回 409，刷新并核对后再提交。

## 其他 Agent 怎么接入

Solo（$39/月）、Team（$199/月）和 7 天免卡试用均可使用 Agent API 与 MCP。试用转这两档后，工作区原有的受限密钥继续生效。试用或付费使用权到期后，委托读写暂停，所有者仍可撤销密钥。Platform 通过[企业询价](https://sharex.us/?support=1&platform=1)评估需求。

登录「Agent API」创建密钥，最多 20 把，每把只授予一个权限，令牌仅显示一次。密钥放在服务端的受控环境变量中，通过 `Authorization: Bearer <AGENT_KEY>` 调用。不要向模型、网页或日志提供密钥。详见[接入指南](https://sharex.us/agents)、[OpenAPI](https://sharex.us/openapi.json) 和 [llms.txt](https://sharex.us/llms.txt)。

| 权限 | 可用接口 | 限制 |
| --- | --- | --- |
| draft | POST /api/generate、POST /api/posts | 生成或新建待审草稿。不能传已连接账号、批准发布或编辑已有帖子 |
| event | POST /api/events | 以帖子编号回传线索和成交，无读取权限 |
| report | GET /api/report | 最近更新的 500 条任务的渠道、时间、活动、状态和累计计数（支持 `campaign`、`channel`、`status` 查询过滤），不含正文、链接和账号 |

工作区所有者通过 POST /api/keys 提交 `name` 与 `scope`，通过 POST /api/keys/revoke 提交 `id` 撤销。轮换所有者密钥时所有委托密钥同时失效。管理员脚本[每周计划](../scripts/launch.mjs)仅用于自用工作区，无参数只检查状态，`--start` 仅在没有计划时初始化，`--pivot` 仅更新内容和时间均匹配初始设置的旧计划。

## 连接 MCP 服务器

服务器地址为 `https://sharex.us/mcp`，传输方式为 Streamable HTTP。每个连接通过 `Authorization: Bearer <sxa_...>` 传入一把受限密钥。使用受信任客户端的密钥配置，禁止把密钥写入网址、聊天、工具参数或代码。工作区所有者登录密钥不能用于 MCP。

使用 Codex CLI 时，先从密钥管理器将草稿密钥注入启动 Codex 的环境变量 `SHAREX_DRAFT_KEY`，再运行下面的命令。变量名保持原样。

```sh
codex mcp add sharex --url https://sharex.us/mcp --bearer-token-env-var SHAREX_DRAFT_KEY
```

在同一环境打开新会话。先通过 `tools/list` 核对授权范围，再由客户端通过 `tools/call` 调用对应工具。需要报表时，另建 `report` 密钥，使用不同的连接名和变量名。事件回传只用于已经核实业务数据的系统。

| 所需密钥 | 工具 | 参数与效果 |
| --- | --- | --- |
| draft | `generate_drafts` | 必填 `prompt` 和 `channels`，`tone` 默认 Clear，`language` 默认 auto，其余参数同 `POST /api/generate`。仅生成，不自动保存。与工作台和周期任务共享 AI 起草额度 |
| draft | `submit_drafts` | 只传 `items`，每条包含唯一小写 UUID `id`、`channel`、`content` 和可选 `due`、`campaign`、`destination`。MCP 省略 Unix 毫秒时间时使用当前时间。只保存待审稿，返回 `draftIds`。不能传 `approved`、`edit` 或 `connection`。不消耗 AI 起草额度 |
| report | `get_report` | 可选 `campaign`、`channel`、`status`，按条件查询最近更新的最多 500 条任务 |
| event | `record_conversion` | 同 `POST /api/events`，以工作区和事件编号去重，重试时复用原编号和载荷 |

## 管理端接口

| 路径 | 内容 |
| --- | --- |
| GET /api/health | Worker、AI 绑定和上次成功调度的时间戳，无法代替真实推理或平台交付测试 |
| GET /api/team | 仅工作区所有者。基于同一工作区快照返回 roles、tasks、counts 和分析时间，最多 500 条最近更新的帖子。每项含当前目标、指标、证据、动作及 revision |
| POST /api/team/work | 提交 id、revision、target（关联 postId 或 null）、level（当前 priority）、phase（working、done 或 open）。按版本保存基线和进度，过时操作返回 409 |
| POST /api/team/brief | 提交与进度操作相同的 id、revision、target 和 level。服务端重新计算岗位和任务，返回 proposal、deliverable、review 和 source（ai 或 rule），不自动保存、外发或改状态。与起草共用 AI 配额 |
| GET /api/state | 当前工作区、最近 500 条任务、连接和密钥摘要、周期计划。未登录返回空数据，页面自行载入独立的演示内容 |
| POST /api/login 与 /api/logout | 提交 token 建立最长 12 小时的 HttpOnly 会话，退出提交空对象并撤销对应会话 |
| POST /api/signup 与 /api/profile | 自助开通 7 天免卡试用并返回一次性工作区密钥。注册时可通过 preview 提供 xiaohongshu 和 linkedin 两个非空字符串，作为两份待审草稿原子保存，不排期或发送。登录后可通过 `/api/profile` 更新工作区名称、默认简报、目标受众、核心目标、公开 HTTPS 落地页与品牌规范 |
| POST /api/billing/sync | 工作区所有者可在付款返回或刷新时核对当前订阅。请求体为 `{}`，服务端只读取当前工作区绑定的 Stripe 记录。成功响应表示核对完成，权益以重新读取的工作区状态为准。 |
| POST /api/billing/checkout、/portal、/abandon | 新建 Stripe 月付仅限 Solo $39 或 Team $199。Platform 仅询价。历史订阅继续使用账单门户，详情见[订阅运维](billing.md) |
| POST /api/generate | 提交 prompt、channels、tone、language、brand，可选 audience、goal、campaign、destination。language 取 auto、zh、en。返回 variants、source 和 note。无发布副作用 |
| POST /api/routine | 同生成参数，另传 days 为 1 或 7，next 为首次运行的 Unix 毫秒数。覆盖当前计划。只提交 stop 为 true 则停止 |
| POST /api/connect 与 /api/disconnect | 连接提交 channel、label、credentials，字段见 [渠道定义](../src/channels.ts)。断开仅提交 channel。连接凭据不提供回读 |
| POST /api/posts | 批量提交 1 至 6 条不同渠道的 items。仅 approved 为布尔值 true 时进入调度，否则保存为草稿。编辑时仅提交一条草稿，并传 edit 为 true 和草稿原 updated 时间戳，防止覆盖其他编辑 |
| POST /api/action | 传 id 和 action。cancel 用于取消尚未执行的排期或人工待办，done 用于确认已人工发布或核实不明回执，已有点击或转化的待办不可取消。remove 仅移除草稿或无追踪链接的已取消任务 |
| POST /api/access | 试点申请传 email、plan 和 consent，需明确同意且 plan 为 Solo 或 Team，可选 sourcePost 用于试点申请来源统计。不会开通账号或扣款 |
| POST /api/contact | 未登录时的企业询价与支持入口。传 email、category（help 或 billing）、message 和 consent。不会开通订阅或扣款 |

每个 item 需有客户端生成的唯一 UUID、channel、content、due 和 connection。due 使用 Unix 毫秒。connection 必须为用户核对的连接 ID，值为 null 时只生成手动发布待办。若提交超时，先用同一 UUID 核对 state，禁止换一个新 UUID 盲目重发。以下请求只保存草稿，时间戳仅作示例。

```json
{
  "items": [
    {
      "id": "62dc9ac7-711b-4c64-a18b-f06a0036fd3c",
      "channel": "xiaohongshu",
      "content": "周六深圳工作坊，主题是可持续包装。",
      "campaign": "春季活动",
      "destination": "https://example.org/signup",
      "due": 1800000000000,
      "connection": null
    }
  ],
  "approved": false
}
```

## 状态

- draft 等待编辑，scheduled 排期中，sending 已被调度器领取，cancelled 已取消。
- manual 需编辑到平台完成，done 为人工核实完成。
- sent 有接口回执，微信仅表示提交审核。failed 为平台拒绝或校验失败。unknown 代表超时、回执不符或发送中断，需在原平台核对。
- AI 只能起草。持有工作区密钥的程序有发布权限，请不要把此密钥交给模型或未受信任的第三方。

## 归因口径

设置活动名（至多 80 字符）和公开 HTTPS 落地页（至多 1500 字符）后，发送或复制时在正文末尾自动追加两次换行和帖子专属链接，合计预留 58 字符。无落地页则不追加。链接只在发送中、收到回执、待核实、手动发布或确认完成时可用。GET /r/{id} 返回 302 并写入 utm_source、utm_medium、utm_campaign、utm_content（原链接未指定时设为帖子 ID）和 sx_post，其他查询参数保留。HEAD 与声明 prefetch 的请求不计数，普通请求可能来自预览服务或重复访问。

订单或表单系统需先保存 sx_post。服务端仅凭业务记录核对后，向 POST /api/events 提交 postId、eventId、type。eventId 为同一工作区内唯一的 1 至 100 位匿名编号，由英文字母、数字和 `:_.-` 组成。type 为 lead 或 sale，后者必须有 1 至 100000000 的整数美分 valueCents。仅接受 manual、done、sent 和 unknown 的任务。相同编号和载荷重试返回 duplicate，内容冲突为 409。不同来源需共享业务去重规则。禁止将姓名、联系方式、卡号等放进事件编号或追踪链接。客户活动成交总额不计入 ShareX 订阅收入。

ShareX 自用试点落地页设为 `https://sharex.us/?trial=1`。申请时校验来源帖子、状态、点击和目标页，仅保存首份申请的有效来源，无法核对时作为未归因。来访参数可能被改写，试点意向需人工跟进确认，不会直接写入客户转化或支付记录。


增长团队的三个管理端接口均拒绝委托密钥。来源注册仅关联已产生点击、处于可归因状态、且目标是 ShareX 精确试用、团队或方案入口（start=1、team=1、trial=1）的帖子。试用或订阅失效后可查看工作区，写入进度与生成 AI 工作稿返回 402。工作台使用 X-ShareX-Workspace 核对当前工作区，切换工作区后原页面写入返回 409。团队写入和工作稿请求合计每个工作区每日上限 350 次。详见[团队说明](team.md)。
