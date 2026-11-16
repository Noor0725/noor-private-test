# PR #15 · 项目标题与列表位置验收

已验证预览：**https://ec5705c5.noor-private-test.pages.dev/#/projects**

实现提交：`bfd0d61`。后续提交仅更新截图和验收记录。PR：https://github.com/Noor0725/noor-private-test/pull/15 。**未合并，不启用自动合并；等待 Ethan 明确同意。**

## 本轮只调整两处位置

1. **左上标题块**：使用附件原版 `--bt-pad: clamp(16px, 2.2vw, 24px)`，1440px 下左边距 24px，390px 下为 16px。顶部状态栏原样保留（top 8px、高 38px）；标题从其底部下方 8px 开始，即 y=54px，替代此前桌面 y=100px / 手机 y=70px。小字、大字、字体、字号、颜色和两行之间的间距均未改动。
2. **项目列表居中**：移除原列表固定的 40px 上间距和 16px 下间距，使用 Grid 自适应布局。桌面两侧等分弹性轨道使整组列表在视口垂直居中，与项目数量无关。手机在标题下方的可用高度居中，保留当前字号与行距；列表过长时页面自然延展，可继续滚动，不裁切项目。

手机方案说明：390×844 中现有六行高约 629px，按整个视口几何居中会与保留的标题发生重叠。用户将方案选择交由我处理，因此采用标题下方可用空间居中，未压缩行距、字号或标题内部间距。

Chromium 目标尺寸实测：

| 尺寸 | 标题左 / 上 | 列表上 / 下 | 居中基准 |
| --- | --- | --- | --- |
| 1440×900 | 24px / 54px | 313px / 587px | 视口中心 y=450px |
| 390×844 | 16px / 54px | 约 178.27px / 807.02px | 标题下方可用区域中心 y≈492.65px |

## 同尺寸截图与原版对比

单幅截图均为 **1440×900 或 390×844**，直接截取，无缩放、无裁切；并排图仅增加 44px 标签栏。

| 尺寸 | 当前预览 | 附件原版 | 并排对比 |
| --- | --- | --- | --- |
| 1440×900 初始布局 | [预览](project-background-transform/layout/1440-idle.png) | [demo](project-background-transform/layout/demo-1440-idle.png) | [桌面对比](project-background-transform/layout/comparison-1440-idle.png) |
| 390×844 初始布局 | [预览](project-background-transform/layout/390-idle.png) | [demo](project-background-transform/layout/demo-390-idle.png) | [手机对比](project-background-transform/layout/comparison-390-idle.png) |
| 1440×900 悬停 | [预览](project-background-transform/layout/1440-warm.png) | [demo](project-background-transform/layout/demo-1440-active.png) | [悬停对比](project-background-transform/layout/comparison-1440-active.png) |
| 390×844 首次点按 | [预览](project-background-transform/layout/390-warm.png) | [demo](project-background-transform/layout/demo-390-active.png) | [点按对比](project-background-transform/layout/comparison-390-active.png) |

[WebKit 390×844 点按截图](project-background-transform/layout/webkit-390-warm.png)。

**参考来源说明：**本次访问 `https://createmategroup.com/#/bg-transform` 会跳回官网首页，无法取得该路由的有效 demo 截图。因此以上 demo 使用用户附件原版源码在本地运行后重新截图，未改动原版布局或数据。附件自身没有本站的 PROJECTS 标题，并使用 clamped main padding 放置列表；本轮 Grid 居中是用户的新要求，不能声称附件原 CSS 就采用居中布局。附件手机首次点按直接进入详情，当前预览则按已确认需求先切换背景，第二次才进入；两侧截图如实展示各自的点按结果。

## 验证结果与范围

- **布局**：Chromium 18 组、WebKit 9 组「窗口高度 × 项目数量」检查通过。覆盖桌面高度 700/900/1100、手机高度 667/844/1000，以及 1/2/6 行；检查 Grid 居中、标题边距、导航位置不变、无标题重叠、长列表不裁切、无横向溢出。
- **交互回归**：上述新预览的 Chromium 1440×900 / 390×844 和 WebKit 390×844 触摸仿真通过。悬停换图/离开恢复、整行点击、首次点按预览/再次进入、点空白恢复、返回、键盘、筛选/搜索、新建项目原匿名只读提示和离开章节清理均正常；零页面脚本异常。非实体 iPhone 测试。
- **保留原设计**：摄影池和初始照片、标题与项目字号、项目行距、磨砂横条滤镜/颜色/高度/过渡、手机隐藏横条、顶部菜单均与上一预览一致。
- **检查**：本地及 Cloudflare Pages 构建成功，32 项相关单元/展示边界/缓存检查通过。
- **范围**：相对上一预览代码 `8ec2b61`，产品代码仅改 `public/css/project-background-transform.css` 的项目布局规则。其余改动为布局验收脚本、来源说明与截图。没有修改其它首页区块、资料库、工作流、上传/备份、worker、D1、R2、权限或任何业务 JS。

原始记录：[Chromium 交互](project-background-transform/layout/chromium-verification.json)、[WebKit 交互](project-background-transform/layout/webkit-verification.json)、[Chromium 布局](project-background-transform/layout/layout-chromium.json)、[WebKit 布局](project-background-transform/layout/layout-webkit.json)、[demo 桌面尺寸](project-background-transform/layout/demo-1440.json)、[demo 手机尺寸](project-background-transform/layout/demo-390.json)。

复现：安装 Playwright 与浏览器后，设置 `PREVIEW_URL=https://ec5705c5.noor-private-test.pages.dev/`，分别运行 `node scripts/verify-project-layout.cjs` 和 `node scripts/verify-project-background-transform.cjs`。已有浏览器可设 `BROWSER_EXECUTABLE`，WebKit 通过 `BROWSER=webkit` 选择；默认输出为 `qa/project-background-transform`。此前各轮证据保留，以本页 `layout/` 证据为准。
