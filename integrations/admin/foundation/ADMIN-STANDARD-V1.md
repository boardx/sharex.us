# Admin Foundation 1.0.0 · A1 本地候选

冻结入口为 manifest.json、sdk.mjs、types.d.ts、worker.mjs 与 summary.schema.json。将这些文件作为独立目录复制到项目本地测试树。按项目 ID 绑定 projectWorker(project, lookup, read)。lookup 只接受该项目已验证的 Access 身份并逐次查询本项目角色。read 只读取已产生的去标识快照，返回 project_id、area、state 和 count。无项目管理员或预算证据时保持未挂载。绝不转发中央管理员权限。页面、静态文件、API 和预览均须同一项目独立保护。

九模块按 manifest 顺序固定。第一版只读接口 GET /admin/api/{area}。未配置的模块返回 unknown 和 null。中央只允许独立服务身份调用本地 validateSummary，契约 admin/status/decision-summary/v1。禁止将对象、正文、标识、证据、令牌或任意 URL 发给中央。现有十类事件完全独立。中央链接仅允许来自已批准静态映射，当前为空。合成样例不能冒充生产集成。

每项目唯一的 dispatcher 和 durable outbox 保留。JobX 复用原 drain。队列只作唤醒，丢失通知从原持久 ID 恢复，完成或不确定时仅对账。所有真实审批、预算、远程命令和出站操作关闭。schema.sql 仅作示例，不远程执行。
