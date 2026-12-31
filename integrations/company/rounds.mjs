// Work breakdown for the portfolio's existing ShareX entries. No second source of completion state.
export const rounds = [
  ['B01 B06 B14', '经营目标和证据', '将历史漏斗映射为隔离的经营输入，拒绝来源越界或未知冒充零', 'evidence'],
  ['B05 B12 B13', '持久化经营循环', '原子租约、幂等、暂停、失败重试、崩溃与失效恢复', 'kernel'],
  ['B05 B06 B14', 'CEO 与战略', '客群假设、瓶颈排序、目标拆解、分配岗位和复盘停损', 'strategy'],
  ['B06 B09 B14', '自助 GTM 交付', '公开产品描述生成双语策略、草稿与 30 天计划，浏览器可导出', 'product'],
  ['B06 B14', '自营增长', '官网静态审计、搜索内容、两组草案与可复核的试验假设', 'growth'],
  [
    'B07 B08 B09 B14 B15',
    '销售、履约和留存',
    '报价、合成付款事件、权益与交付回读、重放及退款处理',
    'commerce',
  ],
  [
    'B05 B10 B11 B12 B13',
    '资源与决策',
    '限制自动执行范围，付费默认拒绝，持久保存例外及恢复证据',
    'governance',
  ],
  ['B02 B03 B04 B05', '本地经营界面', '连接实际任务和历史，岗位工作包、决策、中文与英文入口', 'ui'],
  ['B05 B12 B13', '自主候选验证与恢复', '在隔离环境生成、校验、切换及恢复本地候选，验证本地 D1', 'edge'],
  ['B13 B14 B15', '端到端与经营验收', '时间推进、失败重启、浏览器流程、真实证据门槛和发布差距', 'acceptance'],
].map(([backlog, title, criteria, group], i) => ({ round: i + 1, backlog, title, criteria, group }))
