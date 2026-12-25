# 发布渠道与开通清单

首版支持 24 个具名平台和一个通用文案出口。**6 个社交账号接口、5 个群组或频道接口支持授权后发送文字，微信公众号支持提交图文文章**，另有 12 个平台由编辑在官方后台完成。群机器人只发往配置的群或频道。所有直发适配器都经过模拟回执测试，上线前仍需用获授权的目标账号逐一验证。

## 直发前的准备

请由账号负责人在平台侧创建应用或机器人，确认目标账号、内容可见范围、权限、应用审核和配额，再在本项目的渠道连接界面输入凭据。保存时只验证格式。此版依赖已签发的令牌，不提供 OAuth 授权回调或自动续期。更换凭据会使原连接的排期失效，需重新审核排期。

### 微信公众号文章提交

1. 准备已认证、在后台确认具备[新建草稿](https://developers.weixin.qq.com/doc/service/api/draftbox/draftmanage/api_draft_add)和[发布草稿](https://developers.weixin.qq.com/doc/service/api/public/api_freepublish_submit)权限的公众号。由管理员提供短期有效的公众号访问令牌和同账号已上传的固定封面永久素材 ID。仅安排令牌有效期内的任务。后台要求来源 IP 白名单时需核实出站网络条件，无法满足时使用人工发布。
2. 首行是标题，最长 32 字。换行后写正文，发布适配器仅转换换行和转义特殊字符，保留纯文字。预先确认固定封面及其使用权，当前不上传新素材。需编辑配图或添加平台专属声明时请改用人工流程。
3. 审核后，系统先建立一篇图文草稿，再用平台返回的草稿 ID 提交发布。**平台接收任务不代表审核通过或已经公开。** `remote_id` 为发布任务 `publish_id`。请负责人到公众号后台核实文章状态和最终链接。此版没有自动回查审核结果，不向粉丝群发。
4. 如果提交受限或结果不明，请先在平台核查原草稿及发布记录。适配器在拿到草稿 ID 后不会自动重建草稿。

微信开发文档在本次核对中无法直接读取，接口约定另经[腾讯云开发者社区的草稿示例](https://developer.cloud.tencent.com/article/2384722?policyId=1004)、[发布接口说明](https://www.xbcit.com/docs/8ad635kc8ld1.html)及[平台可用性调研](https://mskazemi.com/reachweaver/research/regional-api-feasibility/)交叉核对。请在实际账号后台复核最新准入、权限与配额。

### 其他社交账号与群组

| 社交平台 | 需准备的资源 | 发布范围 |
| --- | --- | --- |
| [X](https://docs.x.com/x-api/posts/create-post) | 有发帖权限及配额的开发者应用，通过 [OAuth 2.0 用户授权](https://docs.x.com/fundamentals/authentication/oauth-2-0/user-access-token)取得含 `tweet.write` 等所需权限的用户令牌 | 发到授权账号，按账号可见性设置展示 |
| [LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin) | 开通 Share on LinkedIn，`w_member_social` 用户令牌以及同一人的 `urn:li:person:…` | 个人账号公开发帖，不含公司主页 |
| [Facebook](https://developers.facebook.com/documentation/pages-api/posts) | 公共主页数字 ID，具备创建内容权限的管理员授权取得的主页令牌。按项目申请 `pages_manage_posts`、`pages_read_engagement` 等权限 | 发布到公共主页，不支持个人动态 |
| [Threads](https://developers.facebook.com/documentation/threads/posts) | Threads 数字 ID 和具有 `threads_basic`、`threads_content_publish` 权限的令牌。面向外部用户前需完成平台审核 | 使用[纯文字自动发布选项](https://developers.facebook.com/documentation/threads/reference/publishing)。保存平台返回的 ID，展示情况需在账号核对 |
| [Bluesky](https://docs.bsky.app/docs/advanced-guides/posts) | 由 bsky.social 托管的账号、可撤销的专用应用密码。请勿输入主密码 | 使用[登录会话](https://raw.githubusercontent.com/bluesky-social/atproto/main/lexicons/com/atproto/server/createSession.json)核对账号后[创建记录](https://raw.githubusercontent.com/bluesky-social/atproto/main/lexicons/com/atproto/repo/createRecord.json)，仅支持 did:plc。每次发布需建立会话，适合低频使用 |
| [Mastodon](https://docs.joinmastodon.org/methods/statuses/#create) | mastodon.social 上具备 `write:statuses` 的用户令牌 | 仅此实例，公开发帖 |

| 群组或频道 | 需准备的资源 | 发布范围 |
| --- | --- | --- |
| [企业微信](https://cloud.tencent.com/document/product/1759/128391) | 在目标群配置自定义消息推送并复制[机器人 Webhook](https://developer.work.weixin.qq.com/document/path/91770) | 群文字消息，不能发到微信公众号或朋友圈 |
| [飞书](https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot?lang=zh-CN) | 自定义机器人 v2 Webhook，启用签名校验并提供签名密钥。配置关键词的群还需要文案包含允许的词 | 群文字消息，拒绝含提醒标签的内容 |
| [Telegram](https://core.telegram.org/bots/api#sendmessage) | BotFather 机器人令牌和目标频道用户名或数字聊天 ID，授予机器人发言权限 | 指定聊天或频道 |
| [Discord](https://docs.discord.com/developers/resources/webhook#execute-webhook) | 在目标文字频道创建 Incoming Webhook 并复制完整地址 | 文字频道，关闭提及通知，等待消息回执 |
| [Slack](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) | 获得工作区安装许可，创建关联指定频道的 Incoming Webhook | 指定频道，转义特殊标记 |

渠道的长度限制是编辑预算，按 Unicode 码点保守计数，例如 X 为照顾[中英文权重差异](https://docs.x.com/fundamentals/counting-characters)预留 140 个码点，企业微信预留 512 个。平台仍可能根据链接、表情、审核或账号策略拒绝文案。当前不上传图片、音频和视频。需要主动标记 AI 内容或使用发布界面专属设置时，由编辑在官方界面处理。

## 人工发布

- 国内平台包括小红书、微博、抖音、哔哩哔哩、知乎、快手和钉钉。[微博开放平台的接口公告](https://www.weibo.com/ttarticle/p/show?id=2309404090685249727364)将 `statuses/share` 定位为第三方链接分享，通用文本排期不使用这个接口。
- 海外平台包括 Instagram、TikTok、YouTube、Reddit 和 Pinterest。
- “其他平台”提供文案复制。通用入口不会调用未知网站的接口。

编辑在发布前检查账号和素材，复制定稿并前往平台完成发布。视频和图片平台需要编辑自行补充媒体、封面、声明等。使用平台自身的审核状态核实最终结果。需要增加自动化时，先用客户授权的开发者应用确认可用权限和测试账号，再实现上传、审核回调、撤销、令牌续期和回执核对。不要收集用户的浏览器 Cookie。

## 验收与异常处理

1. 使用明确获授权的测试账号或内部测试群。首条文案加唯一测试编号，先确认文本、目标、可见范围和时间。单次测试只选一个渠道。
2. 在平台核实唯一测试编号及实际收到的条数。渠道负责人记录时间、平台消息 ID 或截图及结果，凭据不入截图。正式运营前再做撤销授权、过期令牌与限流测试。
3. `sent` 表示平台返回了已接收的回执，不承诺内容通过后续审核或获得曝光。`failed` 表示提交前校验失败或平台明确拒绝。修复原因后核对原平台，再重新排期。
4. `retry` 仅用于明确的限流响应。发送适配器返回建议等待秒数，重试次数由调度器决定。X 与 Mastodon 同时提交任务编号作为幂等键，是否生效由平台决定。
5. `unknown` 表示请求超时、服务端故障、重定向或缺失预期回执。禁止直接自动重发，先在平台查找原文、时间和账号，避免重复。Webhook 和令牌泄露时立即在平台撤销并轮换。

运维端请保持发布请求追踪关闭。机器人接口的 URL 可能含密钥，[Cloudflare 的出站请求追踪](https://developers.cloudflare.com/workers/observability/traces/spans-and-attributes/)可记录完整 URL。不要在日志、测试报告或客服工单中粘贴完整地址、请求体或响应体。适配器仅接受指定平台域名和路径，禁用重定向，过滤未经验证的回执字段。

渠道元数据见 [channels.ts](../src/channels.ts)，服务端发送逻辑见 [publish.ts](../src/publish.ts)，本地执行 `node --import tsx --test test/publish.test.ts` 可复核模拟请求与异常处理，不会产生实际外发。
