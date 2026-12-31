# ShareX 模拟采购评审 03–10

本轮给 B09、B13、B14、B15 补充产品与验证记录，延用原有十个虚构岗位。没有雇主或真人参与。第一、二轮取自 output/experience/panel，十轮累计 100 份模型回答，同一批角色重复模拟，不构成独立客户样本。没有触发付款、发帖、发信、客户访问、真实授权或生产发布。

## 使用

先打开 output/panel-continuation/report.html，点选轮次或岗位。点击“打开离线产品”可用同目录的 ShareX-preview.html。切换中文后，先点示例，再点顶部“体验购买评估”。输入每天 8 次，核对每天试用缺口 3 次。展开时间测算，填 20 天、每天 20 分钟、每小时 30 美元、接入 50 美元、月额外费用 10 美元、预算 60 美元。本地示例应显示首月 99 美元、后续每月 49 美元，建议先解决首月超预算。再勾选组织审批，查看采购暂缓原因。

模型仅收到产品范围说明和虚构任务，没有给模型传浏览器数据或界面截图。对照基线为 f6ade797 的价格和权限假设，其他会话的价格修改未混入。第 3 轮开始调整了评审指令，后续每轮增加一个经过验证的可用能力。相同系统的生成波动及提示差异足以改变答案。不能据此宣称实际转化提升。

## 复核与撤回

所有下列命令只读取已有结果，不使用模型。最后两条需要本地 Chrome。离线预览、报告、evidence.json 三个文件应放在同一目录，适合解压后直接使用。

```sh
node --import tsx --test integrations/panel-continuation/*.test.mjs
node integrations/panel-continuation/standalone.mjs
node integrations/panel-continuation/report.mjs
node integrations/panel-continuation/verify-file.mjs
node integrations/panel-continuation/verify-file.mjs report
```

原 5 个规划器构件位于 .local/panel-continuation/base，原始摘要对应 output/english-start/local/build.json。每次独立生成的只读镜像留在 .local/panel-continuation/rN。第 9 轮后端测试沿用 .local/ops/first-draft/src 的隔离 Worker 和内存数据库。检查通过时可在 output/panel-continuation/rN/build.json 看到构件摘要及两种界面测试结果。R03–10 的未格式化开发中间文件不作重新构建依据，以实测镜像和摘要为准。复核不需要再次付费。回退只需停止使用离线文件，原生产资产与并行定价工作均未改动。

真实的价格、权限、买方采购和首单交付仍需单独核实。离线报价不能当作合同或当前价格。个人核对清单可以复核内容版本，不能证明他人身份、多人审批或防篡改审计。选择“试用”并不代表额度足以覆盖实际负载。
