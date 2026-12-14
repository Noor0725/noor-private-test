# NOOR Business 模块与状态

[治理进度与任务池](PROGRESS.md) · [架构决策](DECISIONS.md)

## 部署与依赖

```mermaid
flowchart LR
  shell[noor-shell.html] --> compile[compile-shells]
  compile --> build[build-showcase / bundle-chapters]
  compile --> framework[build-shell / 框架模块]
  build --> assets[Pages 静态资源]
  assets --> app[工作台 app.js]
  assets --> letters[信件 connect.js]
  app -->|同源 API| pages[worker/showcase.mjs]
  letters --> pages
  cli[noor-upload.py] -->|Bearer| pages
  pages --> service[工作区命令与查询]
  pages --> upload[派单、上传和活动]
  pages --> connect[Connect 会话与文字]
  pages --> reduction[云端论文任务]
  cron[reduction-schedule.mjs] --> reduction
  reduction --> service
  reduction --> supplier[xiezuogou-client]
  upload --> model[共享领域规则]
  service --> commands[workspace-commands]
  commands --> model
  connect --> model
  service --> store[workspace-store]
  store --> storage[(D1 与 R2)]
  service -->|文件| storage
  upload --> storage
  connect --> storage
  local[本机与旧框架入口] --> model
```

| 入口 | 职责与边界 |
| --- | --- |
| `worker/showcase.mjs` | Cloudflare Pages 高级模式，区分 Business、Connect、上传、签名预览和静态资源。正式构建为 `npm run build:showcase`。 |
| `worker/reduction-schedule.mjs` | 定时继续云端任务，与请求侧共用 cloud-reduction。供应商协议和稿件解析分别由 xiezuogou-client、manuscript-text 管理。 |
| `worker/index.ts`、`app/`、`worker/private-policy.mjs` | 框架与私有适配入口。状态、公开读写和签名机器协议有各自的可见性与授权测试。Pages 关闭的路径以 showcase 路由为准。 |
| `public/js/`、`public/connect/` | 浏览器原生 ES 模块。工作台按页面挂载，信件根据封面、来源和本地模式按需载入。共享领域模块也由 Worker 导入。 |
| `scripts/`、`vendor/`、`components/ui/` | esbuild 生成页面、动效和 Worker。参考工程片段由对应生成脚本消费。UI 组件库属于框架适配面。保留来源授权与生成方式。 |
| `db/`、`drizzle/`、`status-migrations/` | D1 结构和历史迁移。两个 0002 前缀及单独的状态迁移各有历史，变更以实际部署库和迁移记录为依据。 |

## 状态所有权

| 概念 | 权威位置 | 写入与读取 |
| --- | --- | --- |
| 项目、任务、产物、审批 | personal-workspace、workflow-model、input-context | service 执行命令，personal-schema 校验，项目状态按当前版本和来源计算。 |
| 轮次、定稿、降重 | project-rounds、paper-reduction | 派单与交件关联 jobId，终版锁定轮次。每次处理按 attemptId 关联，人工重试保留费用确认。 |
| 资料和附件 | workspace-model、local-files、multipart | 引用固定到 versionId。D1 存元数据，R2 存对象。备份走 manifest-format，签名访问走 letter-preview。 |
| 授权与活动 | connect-auth、agent-upload、lib/status | 会话、上传 Bearer 和带签名的来源上报独立。审计事件和自报各有来源，展示时合入视图。 |
| 云端写入 | noor_workspaces、noor_operations | owner_id 划分记录，expectedRevision 检查并发，operationId 标记重放。上传成功事件和工作区更新在同一批次落库。 |
| 本机与草稿 | local-project-workspace、local-disk-store、form-drafts | 浏览器键、本机 revision、暂存表单各自管理，切页时保留草稿和选择。 |
| 导航与界面 | detail-navigation、project-route、dynamic-stream、page-theme-config | URL 决定页面与选中项。页面保存滚动和焦点，CSS 管理视觉，生命周期函数释放监听。 |
| 缓存与发布 | build-visual-cache、bundle-chapters、visual-cache-sw-runtime | 素材按内容寻址，历史归档校验摘要。API 和私有数据沿用各自缓存策略，静态预取限于展示资源。 |

## 并行开发

调整规则从领域函数和输入输出测试开始。接口变更同步核对命令字段、授权入口和消费者。页面改动集中在所属渲染器、样式和挂载函数，保持 URL 与历史记录可回读。修改生成物时从输入模板或生成器进入。相同文件的改动由一位提交者整合。

| 修改范围 | 入口与接口 | 回归位置 |
| --- | --- | --- |
| 工作区操作 | `lib/noor/workspace-commands.mjs` 的 `workspaceCommand` 注册字段、权限和处理函数。传输与回执由 `service.mjs` 处理。 | `tests/cloud/workspace-commands.test.mjs`、`tests/showcase/` |
| 当前审批与资料绑定 | `public/js/input-context.js` 管理模板、签名、当前审核、可送审类型。展示与命令读取同一结果。 | `tests/platform/review-context.test.mjs`、`tests/cloud/agent-work.test.mjs` |
| 资料检索与详情 | `library-index.js` 按工作区快照建立只读索引。新快照重建，`library-loop-view.js` 生成历史版本链接。 | `tests/platform/library-directory.test.mjs`、`tests/browser/workspace.mjs` |
| 上传与活动 | `public/js/upload-contract.js` 给出身份、目标、活动 ID 和错误码。`lib/noor/agent-upload.mjs` 校验凭据，`upload-workspace.mjs` 负责落库。 | `tests/cloud/upload-contract.test.mjs`、`src/test/agent-upload.test.js` |
| 备份、恢复与下载 | `local-files.js` 管理分片和格式上限，`manifest-format.js` 管理 v2 索引，`manifest-offline.mjs` 输出流，`service.mjs` 核对回执、所有者与版本。 | `tests/upload/`、`tests/maintenance/` |
| 动效与界面 | `markup.js` 负责转义、文本节点与表单按钮，`interaction-motion.js` 读取偏好，挂载函数清理订阅和动画。 | `tests/platform/flow-ui.test.mjs`、`tests/platform/snap-motion.test.mjs` |
| 信件与项目返回 | `letter-state.js` 排序并合成视图。云端适配器 `letter-inbox.js` 校验回执，本机适配器 `letter-local.js` 处理磁盘版本。 | `tests/platform/letter-inbox.test.mjs`、`tests/platform/connect-ui.test.mjs` |

## 运行配置与故障处理

| 范围 | 权威位置与边界 |
| --- | --- |
| 通用工作区 | `workspace-store.mjs` 从 DB 读取快照，通过 revision 条件更新并按 owner 和 operationId 对账。服务端机器命令遇到可重试冲突最多尝试三次。供应商调用位于重试之外。 |
| Pages 绑定 | `wrangler.showcase.jsonc` 与 `tests/cloudflare/bindings.test.mjs` 对照。工作区使用 DB、BUCKET，上传适配器使用 NOOR_DB、NOOR_UPLOADS。绑定名称按接口保留。 |
| 身份与权限 | `worker/showcase.mjs` 根据域名选择共享业务入口或本人会话入口，包括信件。上传凭据、来源上报和 Office 临时链接独立校验。`write-policy.mjs` 是维护副本的编译期开关。 |
| 状态与来源 | `lib/status/host-policy.mjs` 从维护模式派生框架开关，注册表与存储绑定决定服务可用性。Pages 对关闭的路由使用单独响应。 |
| 重试与错误 | `bytes.mjs` 负责流上限、取消和读取锁释放，调用方保留原状态码及外部错误格式。浏览器重试分片时复核内容摘要。失效回执、版本冲突和未知提交结果分别验收。 |
| 日志与观测 | `cloud-reduction.mjs` 按阶段和 attemptId 记录任务。上传活动、人工操作记录、来源签名事件分别持久化，由 `audit-record.js` 等读取。日志避免写入凭据和稿件正文。 |
| 资源与缓存 | `scripts/compat/releases.json` 登记归档摘要。版本目录只接受当前构建输入与登记的历史资源。新增静态版本时核对旧工作台和信封仍可能加载的 URL。 |

## 需要区分的实现

| 发现 | 处置依据 |
| --- | --- |
| 上传身份、事件 ID、失败码在服务端与页面重复 | 提取无网络依赖的共享契约。展示角色与授权清单分开。 |
| 页面 HTML 转义、哈希链接和文件映射多处复制 | 对照空值、路径编码、MIME 优先级和调用上下文后归并。 |
| 轮次派单与论文任务都读取历史 revision | 重放、冲突重试和供应商扣费各自核对。 |
| 存量活动列表、静态页面、旧客户端 | 追溯实际入口，保留 URL、受支持的构建和不可变资源。 |
| 两套状态开关断言、旧视觉与路由测试 | 以当前入口的执行行为、交付约定和真实渲染验证，保留对数据、访问隔离及可操作性的测试。 |

## 可执行依赖图

`npm run architecture` 读取 Git 已跟踪和未忽略的自有 JS、TS、CSS。用 `node scripts/architecture.mjs --json` 取得逐文件依赖、共享模块清单、包引用、非字面量导入及相同函数体候选。静态导入、再导出、字面量懒加载、require、CSS 相对引用和 @/ 别名计入图。信封的动态加载目标来自打包器。构建生成的页面和 Worker 标为叶节点，参考素材、第三方包、归档、Python、SQL 及脚本内嵌的打包入口按上面的运行图核对。

CI 检查环、丢失的模块、服务端访问页面、公共模块访问服务端、领域模块引入传输和展示，以及运行代码引用测试或构建脚本。新增可共享模块时检查 `scripts/architecture.mjs` 的 shared 集合和服务端打包结果。

图中的 entries 记录三个页面模板和打包器补入的浏览器根节点。浏览器源文件从这些根节点遍历，测试单独引用的孤立文件会使检查失败。edges 为模块间的有向边，packages 记录外部包与使用者。duplicateBodies 按至少 65 个字符的相同函数体定位复核对象，排除测试目录。参考源 `vendor/case-transitions/engine.ts` 在入场和回退分别重置其余网格，生成文件保留两处回调。

完整检查由 [Business contracts](../../.github/workflows/business.yml) 运行。依赖反例测试覆盖跨层导入、动态环、共享域访问网络、失联样式和不可达页面代码。验证独立采用构建后 Worker、临时数据库、只读副本和浏览器记录。
