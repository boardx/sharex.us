# ShareX 英文体验 · EN01–10

本轮属于 B09、B13、B14。验收记录在 `output/english-start/report.html` 与 `output/english-start/evidence.json`。只读浏览器凭据、业务数据及原始客户内容均不属于测试输入。

## 两个范围

- EN01–05 的规划器源码位于 `integrations/company-cloud/public`。生产 Worker 为 `sharex-plan`，本次只有 `/plan/index.html`、`/plan/app.js`、`/plan/style.css` 的内容改变。单篇入口为 [LinkedIn](https://sharex.us/plan/#linkedin)。现有工作区可手工粘贴。规划器无自动传稿功能。
- EN06–10 是工作区的本地增量。入口、注册与首稿分别通过 `entry.mjs`、`signup.mjs`、`workspace.mjs` 构造。基线为既有隔离版本，保留原身份验证和后端。生成物不进入规划器资产目录。不可将这些镜像当成生产的完整部署包。

## 本机复验

在已有工作区根目录运行。需要当前项目已有的 Chrome、Node 22、依赖及本机冻结夹具。测试服务仅监听回环地址，数据存于内存。每个场景使用独立浏览器上下文，允许的本地写入仅为注册和私稿保存。

```sh
node --test integrations/company-cloud/lab/*.test.mjs
SHAREX_LANDING_BROWSER=1 SHAREX_TEST_D1=1 node --import tsx --test scripts/subscription-journey.mjs integrations/company/fulfilment.test.mjs integrations/company-cloud/*.test.mjs
node integrations/english-start/build.mjs
node integrations/english-start/harness.mjs
WIDTH=390 node --import tsx .local/ops/english-start/journey.mjs 6 7 8 9 10
WIDTH=320 node --import tsx .local/ops/english-start/journey.mjs 10
WIDTH=1366 node --import tsx .local/ops/english-start/journey.mjs 10
ENGINE=chromium WIDTH=375 node --import tsx .local/ops/english-start/journey.mjs 10
node integrations/english-start/signup-cases.mjs 8
```

基线依赖为 `.local/ops/gtm-1912/r10`、该目录上级的 `journey.mjs`、`.local/ops/first-draft/src` 和本项目 migrations。缺少这些文件时，应使用本轮验收记录，不能自行以当前线上版本替换冻结镜像。旧规划器只读基线位于 `.local/english-start/live`。本机可用 `.local/english-start/buyers.mjs` 与 `.local/english-start/preflight.mjs` 进行最终双语本地检查。复验会刷新本地截图，发布时的计数保存在 `output/english-start/local/checks`。

## 发布和撤回

规划器本轮为 `f6ade797-25ca-4ad8-896a-2d0a57123d24`。如需撤回，先核当前版本仍与本轮一致，再仅将 sharex-plan 恢复到 `418177ef-3633-443d-b04b-9996589bd99b`，核对路由、原资源摘要及主站健康。旧规划器不能保证重开无站点的新文件，撤回前应保留原下载文件。未做真实回滚演练。

工作区保持原部署。移除预览只需停用该本地构建，既有工作区与业务库未写入。正式上线需完整生产清单、历史构件与隐私清理兼容的回退包、旧标签和混合缓存复核。已离线且完全缓存的旧标签无法依靠新脚本远程清除。此轮没有更新注册事件采集、定时任务、付款、发信、外联和渠道权限。
