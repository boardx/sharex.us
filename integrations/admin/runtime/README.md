# ShareX A3 · 2026-12-27 12:28:38 北京时间

负责人 ShareX 项目 Agent。正式入口 https://sharex.us/admin 。独立 Worker sharex-admin 版本 39015f3a-bcc9-4e31-83ba-8a2eae435fb6，流量 100%。主站 sharex-studio 仍为 3d458c38-4594-4213-939f-b4da212feef4。独立验收方 Dot 尚未签收。生产已限定发布，未启用实时采集、真实审批、执行器或外联。

## 信任边界

Chrome、Wrangler 及 Access 目录核实指定本人已有活跃席位，用户明确授权仅本人只读。Access 应用 ShareX Admin 仅覆盖 sharex.us/admin 及子路径，唯一邮件地址 Allow，应用会话 30 分钟。Access 目录显示 5/50。只使用独立应用的受众与组织密钥，未共享中央登录令牌。Worker 无 Assets、无 D1、无支付和邮件权限，workers.dev 与预览均关闭。只挂载两个 HTTPS 路由，无根域改动。生产复用冻结 SDK 的 modules 与 authorize。不同于 A2 模拟入口，生产直接通过 jose 验证 Access assertion，无伪造 ctx。校验只接受受信组织、专属唯一受众、RS256、有效期限、非空人类主体及已授权单人邮箱。ADMIN_EMAIL、SHAREX_AUD 和脱敏 HISTORY 通过独立 Worker 绑定提供，不入仓。拒绝所有非 GET、越界路径和项目覆盖。身份缺失或验证失败即拒绝。

## 回读与证据

从项目根目录运行 node --test integrations/admin/adapter.test.mjs integrations/admin/runtime/worker.test.mjs 。独立依赖使用 npm ci --prefix integrations/admin/runtime --ignore-scripts。12/12 项本地验证通过。output/admin-a3 保存 before.json、deployed.json、tests.txt、anonymous.json 和 owner-readback.json。原应用回归检查 /en、/zh、/api/health 各 200。匿名、无效身份头、未登录 POST 共 13 次跳转到预期 Access 组织。未在真实身份下发送写请求。原业务和首单迭代未重新部署。

项目侧 Chrome 真实登录看见 Owner · Read only，逐个打开九个 JSON 链接，项目与模块一致。浏览器验证响应正文，未单独捕获已认证网络状态码。页面回放 03:59 UTC 的历史聚合，API 在五分钟后统一返回 unknown/null。历史 5 项有值，另 4 项缺证据。独立验收需另用已授权本人浏览器访问入口和九个链接，检查 HTTP 与 JSON 字段，并以无会话环境复核拒绝。不要传递或保存 cookie、JWT 或登录重定向参数。

## 费用与恢复

Cloudflare Workers & Pages 账户面板 12:29 北京时间显示请求 548.46k / 10M，CPU 3.31M / 30M 毫秒。另一个 31 天 Analytics 窗口请求 1,303,490，CPU 8,855,975,410 微秒。两组计量窗口不同，不相加。沿用现有席位及额度，未增加付费订阅，本次预计新增现金成本为 0 美元，实际结算待账单。配置最多 50 ms CPU/请求，无计费外部模型或定时任务。

紧急暂停时先将该单独应用设为拒绝，保留边缘保护。核对当前路由和 before.json，确认两个 HTTPS 管理路由仍属于 sharex-admin 后仅解绑这两条，验证主站版本及两条原路由不变，确认无后台内容可读，最后按需撤销本次单独 Access 应用和未被其他应用引用的专属策略。不得删除共享组织或原有路由。无需 D1 回滚。
