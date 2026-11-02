# 上报状态：当前可用范围与接入契约

## 身份边界

当前入口供已登录的 NOOR 浏览器会话主动提交。owner 来自现有受验证访客身份；不从请求 body 接收 owner，也不将 Agent 名称视为已验证身份。页面明确显示「Agent 自报 · 已登录会话提交 · 未经独立核验」。后台仍未连接。

HERMES / CODEX / GROK BOT / DEEPSEEK HARNESS 是四个自报来源标签。没有 Gemini Agent。人工任务登记目前限定 HERMES / CODEX。所有验收自报均为 Codex 填写的本机合成内容，四个外部应用都没有实际调用本接口。

## 现有命令通道

在已登录的同源网页中，通过现有 cloudCommand('agentReport', args, revision) 提交到 POST /api/noor/command。命令包沿用 operationId、expectedRevision、action、args；同源请求标识与凭据由现有网页客户端处理。不要复制 Cookie、访问令牌或伪造身份头。未提供独立 Bot 密钥通道。

args 字段：

| 字段 | 约束 |
| --- | --- |
| agent | HERMES、CODEX、GROK BOT、DEEPSEEK HARNESS |
| projectId | 本人工作区中进行中的项目 |
| externalTaskId | 同一 Agent 内稳定的原任务标识，不能跨项目挪用 |
| title | 任务标题，最多200字 |
| reportId | 稳定事件标识；重试相同事件保持标识及内容一致 |
| status | queued、running、blocked、completed、failed、cancelled |
| observedAt | 实际事件时间，ISO8601；拒绝超过当前时间30秒的未来事件 |
| summary | 必填证据或错误说明，最多4000字 |
| taskUrl | 可空；人工提供的 HTTPS 原任务入口，不带访问密钥 |
| materialId / versionId | 可空；必须成对指向本人工作区已有资料及版本 |

服务端另记 receivedAt。同一事件相同内容重复提交不增加事件，不同内容复用事件标识会拒绝。乱序旧事件保留历史，不覆盖较新的状态、实际发生时间或项目资料引用。未知字段、越权资料、移动任务所属项目、伪造 verified/live 状态会被拒绝。

## 审批与原任务入口

自报完成不自动创建产物、审批或外部任务。只有主动「提交文字结果待审核」才生成确定版本和人工审批记录；确认只保存结论，不派发或交付。退回、重试和再次送审保留旧版本及旧意见。

原任务链接只保存用户提供的 HTTPS 地址。测试未提供真实原任务链接；没有伪造 Mac 应用深链。手机及 Mac 仍受目标应用登录和访问权限限制，尚未进行实机跳转验收。

## 后续真实接入

需要分别验证各来源的原生登录方式与上报发起能力，再做小范围真实事件往返。Sites 服务访问 bypass 不包含访客身份，不能把它当成 owner；不应为方便测试增加全局共享密钥、伪造访客或降低鉴权。本候选没有执行以上接入步骤。
