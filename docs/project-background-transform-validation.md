# 项目 Background Transform 验收

PR: https://github.com/Noor0725/noor-private-test/pull/15

已验证的不可变预览（实现提交 `fa88f76`）：https://5b02685b.noor-private-test.pages.dev/#/projects

分支预览：https://feat-projects-background-tra.noor-private-test.pages.dev/#/projects

**等待 Ethan 明确同意；未合并，未启用自动合并。**

## 来源与尺寸

左侧运行用户附件解压后的原版 Vite 工程，未修改源码、样式、数据或交互；右侧为上述 Cloudflare PR 预览。截图各自完整保留 1440×900 / 390×844 像素，未缩放、未裁切；拼接图上方额外 44px 仅用于标注。

两份源文件与附件逐字节相同，保留于 [vendor/bg-transform](../vendor/bg-transform/PORT.md)。项目列表使用站点当前 `d.projects`，不引入附件 demo 名称或图片。匿名预览仍显示站点原有的示例工作区数据；本人云端/本地项目继续使用原有数据入口，未改数据、权限或后端。

| 参数 | 原版 | PR 预览 |
|---|---|---|
| 桌面首行左上角 | 24, 360 | 24, 360 |
| 桌面列表宽 / 字号 / 行高 | 1392 / 15 / 44px | 相同 |
| 手机首行左上角 | 16, 180 | 16, 180 |
| 手机列表宽 / 字号 | 358 / 13px | 相同 |
| 背景 | fixed / cover / center top | 相同 |
| 背景过渡 | opacity .4s ease; scale 1.045→1 .85s ease | 相同 |
| 遮罩 / 反色横带 | .35s / 18px、.18s | 相同 |

真实简介较长时自然换行，不删减数据。配色和字体族沿用现有站点。按需求，未选中时恢复站点原背景；原版未选中时仍保留第一张图片。

## 同尺寸截图

桌面悬停（左原版，右预览）：

![1440×900 悬停对比](project-background-transform/desktop-active.png)

桌面初始状态：

![1440×900 初始对比](project-background-transform/desktop-idle.png)

手机初始状态：

![390×844 初始对比](project-background-transform/mobile-idle.png)

手机**实际点按**首项后的对比：原版有 `(max-width:900px), (hover:none)` 隐藏背景规则，且链接直接跳详情；因此左侧如实呈现原版详情页，右侧呈现新增的点按背景。没有用手机尺寸下的鼠标悬停冒充触摸验证。

![390×844 点按对比](project-background-transform/mobile-active.png)

预览恢复行为（左选中，右离开/点空白恢复）：

![桌面恢复](project-background-transform/desktop-reset.png)

![手机恢复](project-background-transform/mobile-reset.png)

## 验证结果

- Chromium 1440×900：悬停首项、切换项目、离开恢复；背景尺寸等于视口，15px 字号、无横向溢出。
- Chromium 与 WebKit 390×844、`isMobile:true`、`hasTouch:true`：通过 touchscreen tap 点按首项、同项恢复、切换另一项、点空白恢复；13px 字号，无横向溢出。
- 桌面和触摸滚动离开项目区进入资料库/工作流：项目背景透明度归零，其它板块可见。
- 两种引擎：六个背景全部加载成功且互不重复；Escape 清除；详情入口可用、打开时背景清除；零页面 JS 异常。
- 手机验证为浏览器触摸仿真和 WebKit 引擎，非实体 iPhone 真机测试。
- `npm run build:showcase` 通过；Cloudflare Pages 构建成功。
- 32 项项目图片选择/安全转义/空数据、展示权限边界及缓存相关测试通过。
- 变更限于项目 renderer、项目 CSS/控制器、其导入/挂载入口及证据/测试。worker、D1、R2、上传/备份、权限、资料库与工作流实现没有变更。

机器记录：[Chromium](project-background-transform/chromium-verification.json)、[WebKit](project-background-transform/webkit-verification.json)。

复现：在附件工程启动 `npm run dev -- --port 4174`，安装可用的 Playwright/Chromium 后运行 `PREVIEW_URL=https://5b02685b.noor-private-test.pages.dev/ REFERENCE_URL=http://127.0.0.1:4174/ node scripts/verify-project-background-transform.cjs`。自定义浏览器路径可通过 `CHROMIUM_PATH` 指定；输出默认在忽略的 `qa/project-background-transform`。
