# NOOR 工作台与智能体上传

Mac 工作台读取本机工作区。业务站读取共享云端工作区。业务站的「智能体 → 上传活动」使用 GitHub 所有者会话；上传者使用各自的 Bearer Token。上传成功后，记录出现在上传活动中。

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

## 下一轮字段映射

| 去向 | 上传来源 | 目标记录 |
| --- | --- | --- |
| 文字交接 | `agent`、`title`、`text_content`、`summary`、`created_at` | 智能体、任务名、指令正文或结果正文、说明、提交时间。结果需要明确的既有任务 ID |
| 项目产物 | `project_id`、`title`、`summary`、正文或文件引用 | 关联实际项目，登记产物及版本。追加版本需要明确的既有产物 ID |
| 资料库 | `title`、`agent`、正文或文件引用、可选 `project_id` | 资料名、来源、资料版本及可选项目引用 |

三个去向均以 `agent_uploads.id` 关联落地后的记录和版本。文件引用保留 `r2_key/file_name/file_mime/size_bytes/sha256`。下一轮处理成功后记录目标 ID，供重试时复用。上传状态与业务审批状态独立。
