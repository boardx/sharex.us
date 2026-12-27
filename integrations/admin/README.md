# ShareX · Admin Foundation 1.0.0 · A2

后续生产状态见 [A3 单独 Worker](runtime/README.md)。本页仅记录 A2 时点。

负责人 ShareX 项目 Agent。只读候选未挂载。2026-12-27 12:15 北京时间只读检查 ShareX Worker 绑定名称，未发现 ADMIN_EMAIL 密钥。wrangler.jsonc 未配置同名变量。本项目未发现已验证的个人角色目录，边缘 Access 策略状态未知。中央管理员、工作区密钥、内部 Inbox 和请求头均不构成项目管理员授权。

## 本地复验

- 在项目根目录运行 `node --test integrations/admin/adapter.test.mjs`。测试使用合成身份和计数。五份底座文件原样复制自中央 integrations/admin-foundation，哈希见 output/admin-a2/foundation.sha256。仅合成汇总在内存 receiver 验证，无网络传输。
- 运行 `node integrations/admin/browser.mjs` 需要原工作区的 public 资源、output/m6/20261227-noon.json、.local/ops/m6/growth.log、Playwright 和 Chrome。浏览器所有请求都被拦截。加载现有 /en#workspace，确认仅有工作区仍被拒绝。模拟本项目授权后访问 /admin 和财务直链，切换角色重试。截图为测试夹具，生产没有管理员链接或页面。
- 11:59 北京时间历史证据以观测时钟回放。概览为健康检查 HTTP 200 路径数，客户为注册工作区，GTM 为工具页请求，财务为 D1 首付工作区，支持为未结工单。Agent 失败、分配额度、待审和审计均未知。首付计数不代表平台实收或商家 GMV。投诉、交付、真实收入、成本与净贡献没有单独证据。真实时钟下五分钟以上的旧值隐藏。来源时间留在本地，接口只输出冻结字段。
- 身份按每次请求重新检查。调用方必须提供可信的 ctx.access 和项目内既有角色查询。当前没有生产组装代码。所有写入、审批、真实执行、导出均拒绝，未实现或验证真实审批 CAS、过期和执行器。不能以只读测试替代审批验收。

## 发布条件

等待项目既有身份与权限映射、可用预算证据、受保护页面与直连验证、独立安全验收及可恢复的精确生产版本。全项通过再审阅增量构建，排除首单、邮件等未发布改动。先保留上一版本与路由记录，灰度异常时撤回挂载并将流量恢复到该版本，复核官网、计费、工单。无数据库迁移。当前无需生产回滚。通用采集保持关闭。
