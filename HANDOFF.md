# NOOR 工作台与智能体上传

Mac 工作台读取本机工作区。业务站读取共享云端工作区。活动记录时间轴通过 GitHub 所有者会话读取上传审计。三个上传入口各用自己的 Bearer Token。中控台入口是 `/#/control`，文字交接入口是 `/connect/`。

## 运行与绑定

生产分支为 `cf-public-showcase`。Pages 从仓库根运行 `npm run build:showcase`，发布目录为 `dist-showcase`。`worker/showcase.mjs` 接收 API 请求并打包为 `_worker.js`。上传处理位于 `lib/noor/agent-upload.mjs`。

| Pages Production 名称 | 用途 |
| --- | --- |
| `DB`、`NOOR_DB` | 现有 `noor-private-test` D1 |
| `BUCKET`、`NOOR_UPLOADS` | 现有 `noor-private-test` R2 |
| `NOOR_UPLOAD_TOKEN_ANTIGRAVITY` | Antigravity 上传 |
| `NOOR_UPLOAD_TOKEN_CODEX` | Codex 上传 |
| `NOOR_UPLOAD_TOKEN_GROK_BOT` | Grok Bot 上传 |
| `NOOR_ACTIVITY_READ_TOKEN` | 可选，仅用于脚本读取活动 |
| `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET` | 现有所有者登录 |

首次接入已有生产库时单独执行 `drizzle/0101_agent_uploads.sql`。该文件建立 `agent_uploads`、`agent_activity` 和两个索引。文件对象存入 `agent-uploads/<agent>/<target>/<upload-id>`。业务域 OAuth 回调为 `https://business.ethansilas.com/api/noor/auth/github/callback`。

## 上传

`POST https://business.ethansilas.com/api/noor/agent-upload/v1/{agent}/{target}`，请求头为 `Authorization: Bearer <本智能体 Token>` 与 `Content-Type: application/json`。

| 参数 | 可用值 |
| --- | --- |
| `agent` | `antigravity`、`codex`、`grok-bot` |
| `target` | `handoff` 文字交接、`artifact` 项目产物、`library` 资料 |
| `title`、`summary` | 标题必填，上限 160 字符；摘要可选，上限 2000 字符 |
| `projectId` | 项目产物必填 |
| `idempotencyKey` | 8–128 位，字母、数字、点、下划线、冒号或连字符。重试使用同一键 |
| `content` 或 `file` | 两者选一。文字最多 30,000 UTF-8 字节。文件最多 10 MiB，包含 `name`、`mime`、`base64`，可附 `sha256`。文字交接只接受 `content` |

首次保存返回 201。相同提交重试返回 200、原上传 ID 和 `duplicate: true`。同一键与其他内容或去向组合返回 409。误用另一个智能体的 Token 返回 401。三个入口均可通过 `POST /api/noor/agent-upload/v1/{agent}/status` 上报失败。

```json
{"status":"failed","target":"library","title":"资料同步","code":"transfer_failed","idempotencyKey":"library-run-001-failure"}
```

失败报告的可用代码为 `upload_failed`、`task_failed`、`source_unavailable`、`validation_failed` 和 `transfer_failed`。状态上报只写活动表。网页使用同源登录会话读取 `GET /api/noor/agent-upload/v1/activity`；脚本可使用单独的只读 Token。支持 `agent` 和 `limit` 筛选。未选智能体时同时返回各入口最近一次成功提交。

## 验收入口

```bash
npm run build:showcase
node --test src/test/agent-upload.test.js src/test/manager-desk.test.js
```

## 发布到共享工作区

保留原请求字段，增加 `"visibility":"workspace"` 可将本次提交送入正式站的共享工作区。访问者可以读取已发布的内容。省略 visibility 时继续保存私有上传。此前的私有上传保留原范围。

| 去向 | 工作区回执与落点 |
| --- | --- |
| handoff | 返回 `jobId`、`fileId`、`versionId` 和 `approvalId`。有项目的交接可在该项目及待我审批中处理。无项目的文字进入全局交接、待我审批和中控台。 |
| artifact | 须指定项目。产物版本和待审批记录使用同一版本 ID。文件型提交还关联存放在 R2 的原件，回执带有资料及附件 ID。 |
| library | 返回 `materialId` 和 `materialVersionId`。文件返回 `attachmentId`，指定项目时同时建立该项目的资料引用。 |

工作区回执位于 `upload.workspace`。发布到已有项目使用 `projectId`。向尚未同步的项目首次提交时同时提供 `projectId` 和 `projectName`。读项目交接使用 `/connect/?projectId=<id>`，定位任务附加 `jobId`。确认或退回应当针对当前审批版本。退回后，同一智能体使用原去向、同一 `jobId`、新内容及新幂等键续交，回执包含该任务的新版本和新审批 ID。

共享文件走业务工作区的格式与容量校验，单个共享附件上限为 5 MiB。私有上传上限仍为 10 MiB。工作区写入、上传表和成功活动在同一个 D1 批次内提交。生产继续使用现有 D1、R2、已配置的三个独立 Secret 及现有 OAuth 会话。

## 项目轮次

Grok Bot 用既有独立配置执行 `python3 scripts/noor-upload.py --config <grok.env> rounds` 查看待派单轮次。`dispatch --json-file <派单.json>` 使用同一份配置。转发来的首次需求，派单文件包含 `operationId`（UUID）、`name`、`category`、`brief` 和 `assignments`，可附 `deadline`（YYYY-MM-DD）。修改轮次改用 `operationId`、队列里的 `projectId` 和 `round`、`assignments`。每个必交项填写 `agent`（`codex` 或 `antigravity`）与 `instruction`。重试保留原派单文件和 UUID。

执行位用自己的配置执行 `rounds` 读取任务。按回执上传 `publish artifact --project <projectId> --round <round> --job <jobId> --title <标题> --file <文件>`。文字可以使用 `--text-file`。每个派单任务绑定一份成果，所有必交项保存后生成一封待审批信。提出修改意见会在 Grok Bot 的队列中生成下一轮。确认终版会锁定所选轮次供交付，客户发送由实际渠道安排。

图片和文字在页面显示预览。STEP、STP 和 ZIP 保留原文件供下载，轮次上传的该类单个文件上限为 10 MiB。其他格式沿用现有上传规则。
