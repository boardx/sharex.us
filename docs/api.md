# ShareX GTM Agent 与工作区 API

根地址为 https://sharex.us 。使用 HTTPS 和 JSON，失败响应含 `error`。写入采用 POST，浏览器只接受同源请求。工作区管理端通过 HttpOnly 会话或管理员密钥访问。工作台写入时携带 `X-ShareX-Workspace`，若页面工作区与登录会话不符将返回 409，刷新并核对后再提交。

## 其他 Agent 怎么接入

登录「Agent API」创建密钥，最多 20 把，每把只授予一个权限，令牌仅显示一次。密钥放在服务端的受控环境变量中，通过 `Authorization: Bearer <AGENT_KEY>` 调用。不要向模型、网页或日志提供密钥。详见[接入指南](https://sharex.us/agents)、[OpenAPI](https://sharex.us/openapi.json) 和 [llms.txt](https://sharex.us/llms.txt)。

| 权限 | 可用接口 | 限制 |
| --- | --- | --- |
| draft | POST /api/generate、POST /api/posts | 生成或新建待审草稿。不能传已连接账号、批准发布或编辑已有帖子 |
| event | POST /api/events | 以帖子编号回传线索和成交，无读取权限 |
| report | GET /api/report | 最近更新的 500 条任务的渠道、时间、活动、状态和累计计数（支持 `campaign`、`channel`、`status` 查询过滤），不含正文、链接和账号 |

工作区所有者通过 POST /api/keys 提交 `name` 与 `scope`，通过 POST /api/keys/revoke 提交 `id` 撤销。轮换所有者密钥时所有委托密钥同时失效。管理员脚本[每周计划](../scripts/launch.mjs)仅用于自用工作区，无参数只检查状态，`--start` 仅在没有计划时初始化，`--pivot` 仅更新内容和时间均匹配初始设置的旧计划。

## 管理端接口

| 路径 | 内容 |
| --- | --- |
| GET /api/health | Worker、AI 绑定和上次成功调度的时间戳，无法代替真实推理或平台交付测试 |
| GET /api/state | 当前工作区、最近 500 条任务、连接和密钥摘要、周期计划。未登录返回空数据，页面自行载入独立的演示内容 |
| POST /api/login 与 /api/logout | 提交 token 建立最长 12 小时的 HttpOnly 会话，退出提交空对象并撤销对应会话 |
| POST /api/signup 与 /api/profile | 自助开通 7 天免卡试用并返回一次性工作区密钥；登录后可通过 `/api/profile` 更新工作区名称、默认简报、目标受众、核心目标、公开 HTTPS 落地页与品牌规范 |
| POST /api/billing/checkout、/portal、/abandon | 创建或管理 Stripe 月付（Solo $39 / Team $199 / Agent $499）或年付（$390 / $1,990 / $4,990）订阅会话，仅配置有效受限密钥与价格 ID 时开放 |
| POST /api/generate | 提交 prompt、channels、tone、language、brand，可选 audience、goal、campaign、destination。language 取 auto、zh、en。返回 variants、source 和 note。无发布副作用 |
| POST /api/routine | 同生成参数，另传 days 为 1 或 7，next 为首次运行的 Unix 毫秒数。覆盖当前计划。只提交 stop 为 true 则停止 |
| POST /api/connect 与 /api/disconnect | 连接提交 channel、label、credentials，字段见 [渠道定义](../src/channels.ts)。断开仅提交 channel。连接凭据不提供回读 |
| POST /api/posts | 批量提交 1 至 6 条不同渠道的 items。仅 approved 为布尔值 true 时进入调度，否则保存为草稿。编辑时仅提交一条草稿，并传 edit 为 true 和草稿原 updated 时间戳，防止覆盖其他编辑 |
| POST /api/action | 传 id 和 action。cancel 用于取消尚未执行的排期或人工待办，done 用于确认已人工发布或核实不明回执，已有点击或转化的待办不可取消。remove 仅移除草稿或无追踪链接的已取消任务 |
| POST /api/access | 试点申请传 email、plan 和 consent，需明确同意且 plan 为 Solo、Team 或 Agent，可选 sourcePost 用于试点申请来源统计。不会开通账号或扣款 |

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
