# PR #15 · 项目 Background Transform 最新验收

已验证预览：**https://776e47b1.noor-private-test.pages.dev/#/projects**

实现提交：`434577c`。后续提交仅更新验收记录和截图。PR：https://github.com/Noor0725/noor-private-test/pull/15 。**未合并，不启用自动合并；等待 Ethan 明确同意。**

## 本轮修改

- 项目列表删除行尾 ↗ 和独立详情入口。名称、简介、业务类型均为纯文字，整行只有一个原生操作控件，沿用现有项目详情路由。点击范围包含行内空白和两侧边缘，横条覆盖处都可以点击；无额外图标、按钮底色或边框。
- 桌面：悬停任意行切换背景，离开恢复，点击整行进入该项目。键盘聚焦可预览，Enter / Space 使用原生按钮行为进入详情。
- iPhone / 触屏：首次点一行预览背景；再次点同一行进入详情；改点另一行切换预览；点列表外空白恢复初始背景。针对 WebKit 的触摸兼容 mouse click，以实际 pointerdown 类型区分输入；首次点按在项目页内先于现有详情路由处理，不修改共享路由。
- 标题区只保留 `02 / 09  PROJECTS FOR A BIGGER TOMORROW` 和 `PROJECTS`。项目标题模板完全移除中文「项目」及「从故事到世界，在这里发生。」两行。英文标题沿用 Cosmic Solace、原字号与配色，并接管原来的可访问标题/导航焦点 ID。

上轮已确认的设计保持：原剧场照片为初始背景；项目背景仅使用已核验摄影图，无摄影封面时按完整项目顺序从原 `WORKFLOW_BG_POOL` 分配；顶部原有菜单内提供筛选、搜索、新建项目。横条仍是 `blur(14px) saturate(1.15) brightness(1.2)` + 12% 白色，18px 高、0.18s 淡入、0.16 暗罩；宽度 ≤900px 隐藏横条，保留背景切换。

## 最新预览截图

单幅截图直接截取自上述预览，尺寸为 **1440×900 / 390×844**，没有缩放或裁切。以下 `row-navigation/` 为本轮最终证据；旧轮次保留归档，不代表当前交互。

| 状态 | 1440×900 桌面 | 390×844 触屏 |
| --- | --- | --- |
| 初始背景、精简标题、无箭头列表 | [桌面初始](project-background-transform/row-navigation/1440-idle.png) | [手机初始](project-background-transform/row-navigation/390-idle.png) |
| 火星暖橙照片 | [鼠标悬停](project-background-transform/row-navigation/1440-warm.png) | [第一次点按](project-background-transform/row-navigation/390-warm.png) |
| 冷灰照片 | [鼠标换行](project-background-transform/row-navigation/1440-cool.png) | [点另一行](project-background-transform/row-navigation/390-cool.png) |
| 恢复初始背景 | [鼠标离开](project-background-transform/row-navigation/1440-reset.png) | [点空白](project-background-transform/row-navigation/390-reset.png) |
| 进入项目详情 | [点击整行](project-background-transform/row-navigation/1440-detail.png) | [第二次点同一行](project-background-transform/row-navigation/390-detail.png) |

- [1440×900 暖橙 / 冷灰横条并排](project-background-transform/row-navigation/warm-cool-comparison.png)
- [390×844 初始 / 首次点按 / 第二次点按并排](project-background-transform/row-navigation/mobile-tap-sequence.png)
- [WebKit 首次点按](project-background-transform/row-navigation/webkit-390-warm.png)、[WebKit 第二次点按详情](project-background-transform/row-navigation/webkit-390-detail.png)
- 原附件同尺寸并排：[桌面](project-background-transform/row-navigation/source-comparison-1440.png)、[手机实际点按](project-background-transform/row-navigation/source-comparison-390.png)。原附件手机首次点击直接进详情且不切背景；当前行为以用户明确要求的两次点按为准。

并排图仅添加 44px 标签栏，原始截图保持原尺寸。

## 验证结果

- Chromium：1440×900 桌面、390×844 触摸仿真通过；WebKit：390×844 触摸仿真通过。不是实体 iPhone 真机测试。
- 核对英文标题字号（桌面 83.52px、手机约 46.8px）、标题仅含两项、无中文介绍行、列表无箭头或嵌套链接、整行点击范围覆盖视口宽度、13–15px 项目字号、无横向溢出。
- 在行边缘空白处验证桌面悬停/点击、手机首次预览/再次进入；额外验证手机点名称预览后点同一行简介进入、点击另一行换图、点空白恢复、返回项目列表，以及桌面键盘 Enter 进入详情。
- 两种引擎均核对所有摄影图加载、摄影池顺序、原始背景恢复、横条滤镜/颜色/高度/时长、手机横条隐藏、离开项目区清理。零页面脚本异常。
- 原顶部菜单业务类型「文案」、状态「已归档」、搜索「NOOR」正常；新建项目沿用原匿名只读提示，未更改权限。
- 本地及 Cloudflare Pages 构建成功；32 项相关单元/展示边界/缓存检查通过。
- 本轮产品代码只修改项目列表/交互/样式，以及标题模板的 `id === 'projects'` 分支。共享标题模板的其它章节输出不变。上传/备份、worker、D1、R2、权限、其它首页区块、资料库、工作流均无新增改动。同步了目标分支已有的首页标语提交，本 PR 未修改该标语。

原始记录：[Chromium](project-background-transform/row-navigation/chromium-verification.json)、[WebKit](project-background-transform/row-navigation/webkit-verification.json)。

复现：安装 Playwright 与浏览器后运行 `PREVIEW_URL=https://776e47b1.noor-private-test.pages.dev/ node scripts/verify-project-background-transform.cjs`。已有浏览器可设 `BROWSER_EXECUTABLE`，WebKit 通过 `BROWSER=webkit` 选择；默认输出为 `qa/project-background-transform`。
