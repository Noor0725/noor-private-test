# PR #15 · 固定贴角标题预览（demo 坐标待核对）

新预览：**https://46dbc96b.noor-private-test.pages.dev/#/projects**

实现提交：`9a10163`。PR：https://github.com/Noor0725/noor-private-test/pull/15 。**未合并，等待 Ethan 明确同意。**

**尚未完成的验收项：官方 demo 标题坐标与 ≤2px 误差。** 已重新在 1440×900、390×844 访问官方 `#/bg-transform`，均跳转至 `#/` 首页，页面中没有 Background Transform 标题。附件原版也没有左上标题元素。不能把首页 logo、页面容器或原版 padding 当成所要求标题的 getBoundingClientRect() 值。已请求提供有效 demo 链接或两组实际坐标。

当前 `(0,0)` 是“贴死左上角”的候选定位，**不是照抄官方实测值**。它作为待核对预览保留在同一个草稿 PR 中。

## 本轮实现

- 整个标题块改为 `position:fixed`，候选 `top:0; left:0`，不再依赖章节 Grid 的位置。
- 标题及其父容器的 padding、margin 清零；章节左右和底部 padding 清零，无导航避让或 safe-area 偏移。项目文字仍使用原行内边距，列表整体位置不变。
- PROJECTS 行高为 `0.82`，`margin-top:-0.04em`，取消小字下方原 24px 间距；字号、字体和颜色不变。
- 菜单按钮仍为 `(left:1394, top:8)` / `(left:344, top:8)`、38×38px，标题宽度限制在菜单左侧，不重叠。
- 将原先控制列表位置的 Grid 轨道与标题高度解耦，保留上一预览的列表中心、宽度、高度与行距。移动标题不移动列表。
- 固定标题只在项目章节内显示，滚动离开项目章节后隐藏，避免覆盖首页其它区块或资料库。

## getBoundingClientRect() 实测对照

测量对象是整个标题块 `#chapter-projects > .demo-heading`，同时核对内部 `.demo-title`；每项均来自浏览器 DOM 测量。

| 视口 | 官方 demo 标题 top / left | 当前预览标题 top / left | 与 demo 的误差 |
| --- | --- | --- | --- |
| 1440×900 | 无法测量，路由跳回首页 | 0px / 0px | 无法验证 |
| 390×844 | 无法测量，路由跳回首页 | 0px / 0px | 无法验证 |

不能把此表解释为已满足 ≤2px。取得有效参考后，只需校准独立的标题坐标，不必再移动列表。

## 截图

| 视口 | 初始背景 | 悬停 / 手机首次点按 |
| --- | --- | --- |
| 1440×900 | [桌面标题贴角](project-background-transform/fixed-title/1440-idle.png) | [桌面悬停](project-background-transform/fixed-title/1440-warm.png) |
| 390×844 | [手机标题贴角](project-background-transform/fixed-title/390-idle.png) | [手机点按](project-background-transform/fixed-title/390-warm.png) |

[WebKit 390×844 点按截图](project-background-transform/fixed-title/webkit-390-warm.png)。所有截图来自新预览，尺寸未缩放或裁切。

## 已通过的检查

- Chromium 18 组、WebKit 9 组「窗口高度 × 1/2/6 行」与上一预览记录逐项对比：列表 top、left、width、height、中心坐标偏差均小于 1px。标题固定坐标为 `(0,0)`，滚动时保持不变。
- 导航位置/尺寸不变，标题不与菜单或列表重叠；标题与章节 padding/margin 为 0，行高/负 margin 正确，无横向溢出。
- 新预览的 Chromium 桌面/手机、WebKit 手机触摸仿真通过既有交互检查：悬停、整行点击、首次预览/再次进入、点空白恢复、筛选/搜索、新建原只读提示、返回与离开章节清理。固定标题离开项目区后隐藏。非实体 iPhone 真机测试。
- 本地与 Cloudflare Pages 构建成功；32 项相关单元/边界/缓存检查通过。
- 产品变更仅项目 CSS 和项目组件中固定标题的显示/清理逻辑。没有修改其它首页区块、资料库、工作流、上传/备份、worker、D1、R2 或权限。

记录：[Chromium 坐标](project-background-transform/fixed-title/layout-chromium.json)、[WebKit 坐标](project-background-transform/fixed-title/layout-webkit.json)、[Chromium 交互](project-background-transform/fixed-title/chromium-verification.json)、[WebKit 交互](project-background-transform/fixed-title/webkit-verification.json)、[demo 桌面访问结果](project-background-transform/fixed-title/demo-1440.json)、[demo 手机访问结果](project-background-transform/fixed-title/demo-390.json)。

复现：设置 `PREVIEW_URL=https://46dbc96b.noor-private-test.pages.dev/`，运行 `node scripts/verify-project-layout.cjs` 与 `node scripts/verify-project-background-transform.cjs`。通过 `BROWSER=webkit` 切换引擎；可设置 `PLAYWRIGHT_MODULE` 和 `BROWSER_EXECUTABLE` 指向本机安装位置。
