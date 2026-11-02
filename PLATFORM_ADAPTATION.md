# NOOR v0.5.3 r2 本地部署适配

日期：2026-10-25（Asia/Shanghai）。范围仅为既有 r2 的平台存储适配与本地合成验证；不新增产品功能，不浏览线上，不读取真实凭据，不应用生产迁移，不部署。

## 平台契约与适配结论

采用既有 `DB`，在其中追加 `noor_status_events`、`noor_status_heads` 两张状态表及一个唯一索引。`.openai/hosting.json` 仍为 `{"d1":"DB","r2":"BUCKET"}`，没有新增数据库或第二绑定。

当前已安装 Sites 1.1.2 的可读取契约依据：

- [Storage 文档](/Users/caoyuxuan/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/skills/sites/references/storage.md:7)：manifest 使用逻辑 `d1`、`r2` 绑定名并保留既有名称；第 13–20 行要求 schema 生成、只改结构的有界迁移、历史不可修改及禁止请求内建表。
- [官方 starter 配置](/Users/caoyuxuan/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/skills/sites/templates/vinext-starter/vite.config.ts:21)：由一个 `d1` 值生成一个 D1 binding。
- 这些材料没有给出第二 D1 binding 的明确托管支持证据。这里的结论是“不依赖未获证实的第二绑定”，并非声称平台在所有情形下绝不支持多数据库。

`lib/status/runtime.mjs` 与维护候选均使用 `env.DB`；删除类型声明中的 `STATUS_DB`。所有状态查询仍仅涉及固定的 `noor_status_*` 表，注册表绑定 owner/source，事件与序号键包含 owner/source。`HOSTED_STATUS_ENABLED=false` 保持不变。正向状态保存/读取使用本地测试注入；正式构建没有开启真实上报。

物理数据库共用意味着应用持有同一数据库权限；这是表与应用鉴权层的隔离，不是数据库账号权限级别的强隔离。客户数据和状态导出仍分别处理。

## 迁移与回退

已运行官方 `npm run db:generate -- --name status_tables`，生成 `drizzle/0002_status_tables.sql`、`drizzle/meta/0002_snapshot.json` 并追加 journal 第 3 项。SQL 仅含两条 CREATE TABLE 与一条 CREATE UNIQUE INDEX；没有 ALTER、DROP、数据回填、触发器或客户表引用。旧 0000/0001 SQL、快照和 journal 前两项逐项核验。

旧 `status-migrations/0001_status_only.sql` 保留为隔离本地 SQLite 测试/离线恢复夹具，不用于新的托管迁移。历史双库单元夹具仅检验各组件；新的 `tests/platform/shared-db.test.mjs` 和维护 Worker 测试检验同库部署前提。

原 r2、原只读维护、旧交付与正式工程都作为回退基线保留。新维护候选为同级 `NOOR_v0.5.3_r2_platform_maintenance`，编译 `READ_ONLY_MAINTENANCE=true`，禁止写入、队列重试与恢复；仍能兼容读取客户工作区及附件。回退不删除新表、不反向执行迁移、不用旧工作区备份覆盖状态表。普通 `.noor2` 不包含状态事件；状态备份也不带客户工作区。离线事件恢复只建立新的本地 SQLite 文件。

## 本轮失败修复

原专项日志 `qa/platform-tests.txt` 保留。失败是测试只传 `DB`、缺少 `BUCKET`；实际 HTTP 503，正文为 `{"error":"云端存储尚未就绪"}`，因此没有 `maintenanceReadOnly` 字段。补全合成绑定，先断言 HTTP 200 再检查内容；新增缺失 BUCKET 仍必须 503 的回归断言。没有改动应用的存储就绪检查或任何鉴权/隔离条件。

## 验证结果

| 检查 | 实际结果 | 证据 |
| --- | --- | --- |
| 同库部署专项 | 7/7 通过 | [专项日志](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_candidate/qa/platform-tests-fixed.txt) |
| 正常版完整测试 | 122/122 通过，0 跳过 | [最终日志](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_candidate/qa/full-tests-final.txt) |
| 正常构建 | 完成 | [构建日志](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_candidate/qa/build.txt) |
| 生成维护版完整适用测试 | 21/21 通过，0 跳过 | [维护日志](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_maintenance/qa/full-tests.txt) |
| 维护构建 | 完成 | [构建日志](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_maintenance/qa/build.txt) |
| 实际编译维护 Worker | 11/11 检查通过 | [结构化结果](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_maintenance/qa/built-worker-result.json) |
| 原目录保护 | 1017 项 SHA-256 全部一致，0 缺失、0 改动 | [保护核验](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_candidate/qa/preservation-final.json) |

保护范围为原 r2 候选 422 个文件、原 r2 维护版 393 个文件、r2 交付报告 1 个文件、正式工程 201 个源文件。未覆盖这些原目录中的任何文件。新候选相对保留源文件只修改适配器、类型、schema/journal、版本与测试/维护生成脚本、说明文档；新增迁移、专项测试和 QA 证据。产品页面源文件保持原样。

实际 workerd 测试仅有一个 DB 绑定和一个 BUCKET 绑定，在七张客户表中分别放入非空合成记录后执行追加迁移。比较包括每张表的 SQL 定义、索引、列信息及全部记录：

- 迁移前、迁移后、全部接口检查后的客户快照 SHA-256 均为 `2cd6b8397075cbe109f7aede4eb858ff371da8cfa1251a3b3ca9512173c5749b`。
- 状态事件与最新状态表在维护检查前后摘要均为 `c51bb9f6d6b4a70dbbe88716c83e238f24bbf4e725f6f015362e9512558cf05c`。
- 维护读取与 `.noor2` 导出保留 v0.5.2 夹具中的 5 个任务、5 个自报、2 次交付、2 条审批和附件内容摘要；客户写入、旧恢复、来源提交返回 423。无用户身份读取返回 401。
- 同库专项使用四个合成来源、两个 owner，验证保存、按 owner/source 读取、无关 owner 空结果、错误来源签名和冒用来源拒绝、幂等及两种时间字段。维护模式下拒绝提交且仍可通过测试注入读取/备份。缺少迁移返回 503，不在请求内建表。
- 编译维护 Worker 的托管开关仍为 false，因此真实编译路由只验证关闭状态（视图 enabled:false/readOnly:true，状态备份 503），没有把它声称为已启用的真实上报验收。
- 本地 Worker 出站请求尝试为 0，临时运行时已销毁。没有持久测试服务。

两份构建均只声明 DB/BUCKET；manifest 与追加迁移摘要相同。普通 Worker 摘要为 `6d2474e5735afe8b05aa4145d4c43f1eb89e28375fcfbb68a55a630eb0a724e8`，维护 Worker 为 `a0a3e15638f9c9c2facb2d1d27515c58878e197cb5d7288edaf3b22536298711`。

## 凭据传递能力：确定结论

**当前执行器未获文档保证，不能确认“官方工具返回 token → 进程内 → FD3，且不进入工具日志或对话”这一端到端安全通道受到支持。没有获取真实 token 作验证。**

已证实的局部能力：本地 Node 子进程可通过匿名管道 FD3 接收合成凭据、FD4 接收事件；现有测试验证合成值不被应用 stdout/stderr、队列和回执回显。`functions.exec` 可以在 isolate 变量中暂存工具返回值并不显式 `text()`；这仅代表不主动打印，不代表底层工具结果不会进入会话或审计记录。

只读声明快照见 [capability-contracts.json](/Users/caoyuxuan/Documents/Codex/2026-10-23/workflow-mac-mac-mac/outputs/NOOR_v0.5.3_r2_platform_candidate/qa/capability-contracts.json)。官方 [stdin helper](/Users/caoyuxuan/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/scripts/site-workflow.mjs:247) 只说明隐藏终端输入并避免 argv/history；它没有承诺工具调用记录不含输入，也不是 Sites token 到 FD3 的原生桥接。

接口限制：官方 `generate_siwc_bypass_token` 将明文 token 放在 `CallToolResult` 字符串字段；它会创建/轮换 token，故本轮只检查声明而不调用。`functions.exec` 没有文件系统/进程 API；`exec_command` 的 shell 文本、`write_stdin` 的 chars、Node REPL 的 code 都属于工具调用输入。声明中没有从 Sites 返回值到子进程 FD 的不透明秘密句柄或“不记录工具参数/结果”的保证。隐藏终端回显、少打印结果、设 `is_secret:true` 均不能补足这一保证；后者只约束环境变量返回值。

[Identity and Secrets](/Users/caoyuxuan/.codex/plugins/cache/openai-curated-remote/sites/1.1.2/skills/sites/references/identity-and-secrets.md:25) 说明 passage 由 Dispatch 消耗、不提供用户身份或应用同意，并要求保留更窄授权、不为测试创建/轮换凭据。现有 HMAC、owner/source 校验不因 passage 而省略。

未修改 Keychain、系统权限或真实环境变量。未验证真实 TLS/Dispatch/用户身份往返；本报告只确认本地实现和合成测试。

## 完成状态

本次本地部署适配已完成，结果停在候选与报告。后续真实凭据通道、生产迁移、托管开关启用及发布均未执行；本报告不授权这些操作。
