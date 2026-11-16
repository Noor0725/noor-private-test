# PR #15 · 项目标题随章节滚动与加载检查

预览：**https://a8681bca.noor-private-test.pages.dev/#/projects**。当前 PR 保持草稿，未合并；待修复首帧项目数据与 Ethan 明确同意。

## 已完成

- 项目区是相对定位，标题块 `position:absolute; top:0; left:0`，跟随章节滚动；相邻「待我审批」中看不到项目标题。标题字形、贴角坐标、菜单、列表中心及行距保留。
- 旧项目画框 HTML 已从项目标题模板移除，旧标题擦入动画 JS、项目专用相关 CSS 删除；加载数据期间项目区也生成 Background Transform 结构，不先生成旧项目版式。空数据读取期间不显示“暂无符合条件”误提示。
- 在初始 HTML 加入项目专用首屏标题和照片，避免脚本加载期间出现旧的“项目”小标题或浅色空页面；保留现有 Cosmic Solace 字体 preload。初始画面仅对动态项目路由启用。
- 保留鼠标悬停、触屏点按、原图背景和详情入口。浏览器测试覆盖项目列表区域与相邻章节；Chromium 18 组、WebKit 9 组布局对比通过；32 项相关测试、本地构建和 Pages 构建通过。

## 未完成的验收项

**初始 HTML 尚不包含真实项目列表。** 现有初始 HTML 与工作区数据分离；数据从示例 JSON 或当前用户的本地/云端工作区异步读取。现在首屏可显示标题与背景，列表在读取后显示。不能宣称“首帧即含真实三列项目行”或“四种入口均完全无闪烁”；同时首屏的字体在慢网络下仍可能有字体替换，尚未证明完全消除。

为避免把示例数据写入本人工作区首屏，不能把固定示例列表伪装成当前用户项目。要满足该项，需要继续设计与验证按当前工作区提供真实首屏数据的方式，且保持权限和指定后端资源不变。

## 预览截图

- [1440×900 项目区](project-background-transform/first-frame/1440-project.png) / [1440×900 相邻板块](project-background-transform/first-frame/1440-neighbor.png)
- [390×844 项目区](project-background-transform/first-frame/390-project.png) / [390×844 相邻板块](project-background-transform/first-frame/390-neighbor.png)
- 刷新后过程：[0](project-background-transform/first-frame/1440-0.png)、[约 0.5s](project-background-transform/first-frame/1440-500.png)、[约 1s](project-background-transform/first-frame/1440-1000.png)、[约 2s](project-background-transform/first-frame/1440-2000.png)、[加载后](project-background-transform/first-frame/1440-project.png)。测试对工作区数据请求额外延迟 2 秒，以暴露加载中的状态；截图操作与等待会造成时间偏差，[实际采样时刻](project-background-transform/first-frame/snapshots.json)记录在案，不能把文件名当成精确秒表。

截图为 Chromium 浏览器仿真，非实体 iPhone。项目区和相邻区截图在数据加载完成后截取。

本轮未改其它首页区块、资料库、工作流、上传/备份、worker、D1、R2 或权限。
