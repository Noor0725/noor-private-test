# PR #15 · 最终预览验证

预览：https://92deda42.noor-private-test.pages.dev/#/projects （实现 `78e712e`）。标题大字 PROJECTS 在上，章节小字在下；标题以 `position:absolute; top:0; left:0` 相对项目章节定位，滚动离开后不覆盖其它章节。项目列表、照片和状态栏保留先前预览；同步 `cf-public-showcase` 至 `a56bbfe`，保留 PR #20 的活动页。

滚动期间使用 passive `scroll` 监听与 150ms 时间窗忽略合成 enter/leave；停止后使用最后的鼠标坐标 `elementFromPoint` 选择对应项目或恢复背景。鼠标实际移动时立即更新。未新增 wheel 监听、滚动阻止或滚动指令；原触摸第一次点击预览仍沿用原有路由处理。

- [1440×900 项目](project-background-transform/release-check/1440-project.png) / [相邻活动](project-background-transform/release-check/1440-activity.png)
- [390×844 项目](project-background-transform/release-check/390-project.png) / [相邻活动](project-background-transform/release-check/390-activity.png)
- [Chromium 记录](project-background-transform/release-check/verification-chromium.json) / [WebKit 记录](project-background-transform/release-check/verification-webkit.json)

本地及预览构建成功；38 项相关测试通过。Chromium 桌面和触摸仿真、WebKit 触摸仿真检查标题顺序、位置、照片切换、滚动中项目稳定、停止后落点及相邻章节不显示标题；页面没有 JS 异常。刷新采样未见旧预览框或旧标题闪出。现有项目数据仍在工作区请求后显示，并非所有真实项目行都包含在初始 HTML；慢网络下不保证列表首帧出现。

**实体 Mac 触控板惯性滚动尚未验证。** 当前环境是 Linux，已用浏览器连续滚动模拟，但不可将其冒充 Mac 真机结果；已请求用户协助验证。未更改其它首页区块、资料库、工作流、上传/备份、worker、D1、R2 和权限。

上一生产部署参照：`240ea4f7-1a5d-450b-ad35-d276b4dda52b`，提交 `a56bbfe`；上线前 `ethansilas.com/` 的 HTML 与该部署一致。
