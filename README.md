# NOOR v0.5.3 本地状态上报候选

以保留的 v0.5.2 候选交付为基线；不改变正式工程、线上数据或私人访问方式。本轮没有发布，也没有真实 Agent、凭据或外网提交。

新增服务端固定来源映射、独立事件库、幂等/冲突/时序保护、单次合成提交程序和经模拟测试的真实 HTTPS 适配器。托管接口默认关闭；程序当前只开放合成模式。功能边界、真实启用缺口和维护回退说明见 [STATUS_REPORTING.md](STATUS_REPORTING.md)。原有用户登录自报方式说明保留在 [AGENT_REPORTING.md](AGENT_REPORTING.md)。

## 检查与构建

需要 Node.js >=22.13.0；轻量工程包不含依赖。已有依赖时运行：

```sh
npm test
npm run status:test-once
npm run build
```

完整测试包括既有 70 项、来源协议与单次程序、模拟 HTTPS、v0.5.2 兼容维护验证。测试仅使用合成内容和公开占位值；合成状态文件在 qa 下，不纳入源工程包。

## 独立维护构建

```sh
npm run maintenance:create
```

只创建新的同级 NOOR_v0.5.3_readonly_maintenance，不覆盖已有目录。进入该目录运行 npm test 和 npm run build，验证编译后的强制只读开关。维护构建保留新字段和独立事件，不回退/替换数据库。测试夹具仅为保留的 v0.5.2 合成导出，内含 196 字节合成附件。

## 本地页面（本轮未启动）

如需另行验收页面，可运行 npm run db:init:local、npm run preview:local，地址为 http://127.0.0.1:4194/ 。仅使用本机模拟身份，不暴露开发服务。现有 v0.5.2 界面和视觉证据保留，本轮不重复视觉改造。

本轮结果与限制见交付目录中的 ACCEPTANCE.md；未启用项以 STATUS_REPORTING.md 为准。真实凭据注入、独立托管库、Agent 调用、线上端到端验证及部署均待后续授权。
