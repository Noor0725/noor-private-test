# NOOR Business

接单工作台和交接信件共用项目、资料、产物、审批与轮次数据。Cloudflare Pages 入口为 `worker/showcase.mjs`。本机工作区、框架适配器和定时降重 Worker 有各自的运行入口。

[模块与状态所有权](docs/architecture/README.md) · [架构决策](docs/architecture/DECISIONS.md) · [验证记录与任务池](docs/architecture/PROGRESS.md)

## 开发与验收

Node.js 22.13.0 或以上。Business CI 使用 Node 24。以下命令从干净检出运行。

```sh
npm ci --include=dev --include=optional
npm run architecture
npm run typecheck
npm run lint
npm test
npm run build:showcase
npm run test:showcase
npm run test:browser
```

`test:browser` 使用内存数据、构建后的 Worker 和 Chrome。浏览器可执行路径由 `CHROME_BIN` 指定。Pages 输出目录为 `dist-showcase/`，重复构建前先将已有产物移至独立目录。框架入口运行 `npm run build`。两种构建都从 `noor-shell.html` 编译。

## 本地适配器

| 目标 | 命令与入口 |
| --- | --- |
| 本机模拟身份预览 | `npm run db:init:local` 后运行 `npm run preview:local`，访问 http://127.0.0.1:4194/ |
| 只读维护副本 | 运行 `npm run build:shell` 和 `npm run maintenance:create`，再运行 `npm --prefix ../NOOR_v0.5.3_r2_platform_maintenance test`。目标同级目录须为新目录。 |
| 来源协议与合成上报 | `npm run status:test-once`。协议文档见 [STATUS_REPORTING.md](STATUS_REPORTING.md) 和 [AGENT_REPORTING.md](AGENT_REPORTING.md)。各运行入口的开关见[状态所有权](docs/architecture/README.md)。 |
