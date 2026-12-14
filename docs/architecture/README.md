# NOOR Business 模块与状态

[治理进度与任务池](PROGRESS.md) · [架构决策](DECISIONS.md)

## 部署与依赖

```mermaid
flowchart LR
  shell[noor-shell.html] --> build[build-shell / bundle-chapters]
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
  service --> model
  connect --> model
  service --> storage[(D1 与 R2)]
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
