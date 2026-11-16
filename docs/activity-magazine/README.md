# 活动记录卡片区域：Magazine Timeline 验证

PR #14，目标分支 `cf-public-showcase`。用户于 2026-11-16 明确授权：仅替换「活动记录 6」下方卡片，恢复原有标题、图片和遮罩过渡，修改验证完成即可上线。

代码预览（`0f75ae0`）：https://017afb74.noor-private-test.pages.dev/#/activity

## 改动边界

- 原有 WORK IN TIME 大标题、活动记录标题、字体、尺寸、位置、片头图片/媒体、遮罩、智能体→活动记录的 sticky 过渡及「活动记录 6」行均保留。
- `reference-activity.css` 开头完整保留正式站原文件，后面只追加卡片容器样式；`dynamic-stream.js` 对正式站仅增加时间轴挂载和清理，不改标题或定位逻辑。
- 杂志时间轴、canvas 刻度、颗粒和乱码入场仅在记录卡片区域运行。图片继续打开已有产物/版本页；空记录不创建时间轴。
- 其它首页区块、资料库、工作流、上传/备份、worker、D1、R2 和权限未修改。

## 原有标题与过渡对照

以下左侧为修改前正式站，右侧为 PR 预览。两种尺寸均自动对比标题/片头/列表标题的坐标、尺寸、字体、颜色、padding、margin、transform、clip-path、mask 及章节过渡属性，结果一致。测量详情见 preservation-results.json。

![桌面标题保留对照](preserved-heading-1440.png)

![手机标题保留对照](preserved-heading-390.png)

![手机过渡保留对照](preserved-transition-390.png)

## 与附件原版同尺寸对比

左侧为附件原版，右侧为卡片区域预览；每侧均保持标注的原始 viewport 大小，无缩放。在线 demo 链接检查时返回工作室 Services 页面，因此原版由附件源码直接运行。原版手机入场按钮被其 CSS 隐藏；原版手机截图先在桌面使用原有无声进入按钮，再切换 viewport，未改源码。

![1440×900 并排对比](comparison-1440.png)

![390×844 并排对比](comparison-390.png)

![WebKit 390×844 卡片区域](webkit-390.png)

## 验证

- Chromium 1440×900 与 390×844：保留原有标题、鼠标/触摸拖动、松手阻尼惯性、拖动不误开详情、滚轮、方向键、canvas 重绘、单条真实记录循环、图片进入现有详情、筛选为空时无 carousel/canvas/noise；无未捕获页面异常。手机触摸使用 CDP touchStart/touchMove/touchEnd。
- WebKit 390×844：卡片区域布局、拖动和图片详情通过；浏览器模拟，非实体 iPhone 验证。
- `node --test tests/platform/activity-magazine.test.mjs tests/platform/presentation-boundary.test.mjs`：11/11 通过。
- Cloudflare Pages 构建成功。附件五份源文件逐字节保留，引擎可重复生成且无 diff。
- 先前已在目标分支 `79300d7` 确认两组旧导航测试的 7 项既有失败（1 项旧路由预期、6 项 fixture 缺失 window.CustomEvent），本次未扩大范围修改。
- 公开预览仍使用站点已有的 6 条固定示例活动，没有引入附件 demo 文案/图片。本人数据仍由原有登录和数据入口提供。
