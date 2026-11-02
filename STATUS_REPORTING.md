# NOOR v0.5.3 r2：来源状态与部署适配

当前仅为本地候选。未读取真实凭据、未部署，托管状态开关保持关闭。详细契约、迁移、保护证据与凭据通道限制见 [PLATFORM_ADAPTATION.md](PLATFORM_ADAPTATION.md)。

## 存储与身份

- 状态适配器复用既有 DB，只读写 noor_status_events / noor_status_heads。追加托管迁移是 drizzle/0002_status_tables.sql；不新增 STATUS_DB 或数据库资源。
- owner、source、任务范围、证据枚举、有效期及容量由服务端注册表固定。来源 HMAC 只证明持有该来源材料，不证明真实 Agent 执行；verifiedAgent 始终为 false。
- 事件主键含 owner/source/event，序号唯一键含 owner/source/task/sequence；重复事件幂等，乱序历史不覆盖新状态。observedAt 与 receivedAt 分别保留。
- owner 读取和状态备份仍要求受验证的用户身份；Sites passage 不提供用户身份，不替代 owner/source 检查。
- 共用数据库的隔离属于应用鉴权与固定表范围，不是数据库权限隔离。客户 .noor2 与状态事件备份互不包含。

## r2 单次程序

scripts/report-status.mjs 是显式单次入口。凭据对象从 FD3、操作从 FD4 输入；--test-local 使用公开合成夹具，--https 是已有真实 HTTPS 代码入口。本轮只运行合成测试，未使用 --https 访问线上。程序不自行查找真实凭据、不启动常驻采集或自动重试。

来源分别持久保存队列、eventId、sequence 和回执；重试需显式发起并沿用原事件。传输固定站点及路径、验证 TLS、拒绝跳转、限制超时及响应大小。应用输出不回显签名材料或响应正文。

FD3 本地管道的合成测试通过，并不等于官方工具返回真实 token 后可以安全到达 FD3。当前工具声明没有“不进入工具日志/对话”的端到端保证；不把“不显式打印”当作安全隔离。

## 兼容只读维护

node scripts/create-maintenance.mjs 只向新的同级 NOOR_v0.5.3_r2_platform_maintenance 生成候选，不覆盖已存在目录。维护开关编译为 true；请求参数不能关闭它。客户写入、来源提交、队列提交/重试和事件恢复均被拒绝，兼容的客户读取、附件下载与只读备份保留。

HOSTED_STATUS_ENABLED=false 时，编译维护版的 owner 状态视图返回 enabled:false/readOnly:true，状态备份返回 503。另以同一个本地 DB 的测试注入验证已启用状态存储的读取、隔离和备份，不能据此声称线上真实状态服务已开启。

旧 status-migrations/0001_status_only.sql 仅保留作本地隔离 SQLite/离线恢复夹具；托管迁移采用新的 Drizzle 追加项。原 r2 候选、原维护版和交付保留为基线，生产迁移及发布需后续明确指令。
