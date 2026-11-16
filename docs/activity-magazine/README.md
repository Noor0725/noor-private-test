# 活动记录 Magazine Timeline 验证

PR #14，目标分支 `cf-public-showcase`。未经用户明确同意不合并。

- 最终界面预览（代码 `5c9d622`）：https://6de8cc1c.noor-private-test.pages.dev/#/activity
- 完整交互检查（代码 `05dce40`）：https://deaf4390.noor-private-test.pages.dev/#/activity
- 两者仅差刻度日期起点对齐的 2 行 CSS。最终预览重新验证两种尺寸及 WebKit 的日期无遮挡，截图来自最终预览。

## 同尺寸对比

左为附件源码直接运行的原版，右为 PR 预览；截图未缩放，每侧尺寸如下。在线 https://createmategroup.com/#/magazine-timeline 在检查时返回工作室 Services 页面，未出现时间轴，因此以用户提供的源码为原版基准。原版手机入场按钮被其 CSS 隐藏；原版手机截图先在桌面单击原有无声进入按钮，再调整到手机尺寸，未改源码。

![1440×900 并排对比](comparison-1440.png)

![390×844 并排对比](comparison-390.png)

![WebKit 390×844](webkit-390.png)

## 已完成检查

- Chromium 1440×900 与 390×844：活动直达定位、鼠标/触摸拖动、松手阻尼惯性、拖动不误开详情、滚轮、方向键、canvas 重绘、单条真实记录循环无空白、单击真实图片进入既有产物详情、筛选为空时无 carousel/canvas/noise。无未捕获页面异常。完整结果见 interaction-results.json。
- 手机触摸通过 Chromium CDP touchStart/touchMove/touchEnd 验证。另用 WebKit 390×844 验证布局、拖动、图片详情和页面异常。这是浏览器模拟，不是实体 iPhone 测试。
- 站点公开预览已有 6 条固定示例活动；使用这些现有站点数据，未引入 Magazine demo 文案或图片。本人数据仍由站点原有登录/数据入口读取，未修改数据、权限或后端。
- `node --test tests/platform/activity-magazine.test.mjs tests/platform/presentation-boundary.test.mjs`：10/10 通过。
- `detail-navigation.test.mjs` 与 `stream-route-sync.test.mjs` 有 7 项既有失败：1 项旧路由预期，6 项 fixture 缺失 window.CustomEvent。在未修改的目标分支 `79300d7` 上复现相同 7 项失败，未扩大范围修改这些测试。
- Cloudflare Pages 构建成功；附件五份原文件逐字节校验相同。`node scripts/build-activity-timeline.mjs` 可重复生成引擎且无 diff。
- 改动限活动展示、其挂载/定位及源码和验证材料。其它首页区块、资料库、工作流、上传/备份、worker、D1、R2、权限代码均未修改。
