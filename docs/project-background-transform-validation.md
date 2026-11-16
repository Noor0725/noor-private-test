# PR #15 · 项目 Background Transform 修订验收

已验证预览：**https://1e9e0b84.noor-private-test.pages.dev/#/projects**

实现提交：`53fda50`。后续提交只完善测试和验收证据。PR： https://github.com/Noor0725/noor-private-test/pull/15 。**未合并，不启用自动合并；等待 Ethan 明确同意。**

## 本轮四项修改

1. 恢复线上 `ethansilas.com/#/projects` 的原有标题 DOM、PROJECTS / 项目 / 简介和 Cosmic Solace 字体规则。对照线上实际计算样式，英文标题在 1440px 为 83.52px、390px 为 46.8px。标题保留在左上方，列表在其下方；不再隐藏标题。
2. 移除项目区右上独立筛选按钮。顶部原有菜单 →「筛选项目」内提供业务类型、项目状态、搜索、新建项目。入口沿用 `#stream-menu` 按钮，面板使用现有菜单的颜色和边框。项目筛选入口只在项目板块显示，离开即隐藏。
3. 横条改为 `backdrop-filter: blur(14px) saturate(1.15) brightness(1.2)`（含 WebKit 前缀），叠加 `rgba(255,255,255,.12)`；无 difference。白字和轻微阴影位于横条上方，不被模糊。18px 高度、行中心跟随位置、0.18s opacity 过渡、0.16 暗色罩层均保留。宽度 ≤900px 隐藏横条，点按换背景继续工作。
4. 初始/恢复背景改回原剧场人群照片 `/assets/motion/projects-source-hq-20261028.jpg`；手机裁切取原照片左侧，让原标题清晰。删除从产物的图片 MIME、previewImage 或附件 URL 自动选择背景的逻辑。仅采用已核验摄影路径；当前项目无摄影封面时，依完整项目顺序使用未改动的 `WORKFLOW_BG_POOL` 十张原图。现有六个项目对应 bg-01 至 bg-06，无重复；原 NOOR 示意图已排除。

## 截图

以下单幅截图为预览地址直接截取的 **1440×900 / 390×844**，没有缩放或裁切。并排图只额外加了 44px 标签栏。

**暖橙照片与偏冷灰照片的横条对比：**

![暖橙／冷灰横条](project-background-transform/revised/warm-cool-comparison.png)

- [火星橙色，1440×900](project-background-transform/revised/1440-warm.png)
- [冷灰舱内，1440×900](project-background-transform/revised/1440-cool.png)
- [原剧场背景与恢复的大标题，1440×900](project-background-transform/revised/1440-idle.png)
- [顶部筛选面板，1440×900](project-background-transform/revised/1440-filters.png)

**手机点按：左为原背景，右为点按后；两侧均无横条。**

![手机初始／点按](project-background-transform/revised/mobile-tap-comparison.png)

- [手机初始，390×844](project-background-transform/revised/390-idle.png)
- [手机点按暖橙照片，390×844](project-background-transform/revised/390-warm.png)
- [手机点按冷灰照片，390×844](project-background-transform/revised/390-cool.png)
- [手机顶部筛选，390×844](project-background-transform/revised/390-filters.png)
- [WebKit 手机点按，390×844](project-background-transform/revised/webkit-390-warm.png)

原附件同尺寸对比：[桌面](project-background-transform/revised/source-comparison-1440.png)、[手机实际点按](project-background-transform/revised/source-comparison-390.png)。原附件手机点击会进入详情且禁用背景，左图如实显示该结果。本轮标题、摄影池、初始背景和横条变化遵循用户的修订要求。

## 验证结果与边界

- Chromium：1440×900 桌面悬停/离开，以及 390×844 真实触摸事件点按、再次点按、切换项目、点空白恢复均通过。
- WebKit：390×844 触摸仿真同样通过；不是实体 iPhone 真机测试。
- 两种引擎均验证：原标题字体、13–15px 项目字号、无横向溢出、所有背景加载、摄影池顺序、横条滤镜/颜色/高度/时长、手机不显示横条。
- 业务类型选择「文案」、状态选择「已归档」、搜索「NOOR」均正确筛选。新建项目使用原 `data-action="new-project"`；匿名预览仍显示原有只读提示，未绕过登录/本地工作区限制。
- 详情入口可用；离开项目区后固定背景及项目筛选入口清除，不遮挡资料库。零页面脚本异常。
- `npm run build:showcase`、Cloudflare Pages 构建成功。32 项相关单元/展示边界/缓存检查通过。
- 与最新 `cf-public-showcase` 比较，仅项目呈现代码、它的导入/挂载与样式入口，以及来源/证据/测试存在差异。未改其它首页区块、资料库、工作流、上传/备份、worker、D1、R2 或权限。已同步该分支已经合并的活动 PR，未重新改动活动内容。

记录：[Chromium](project-background-transform/revised/chromium-verification.json)、[WebKit](project-background-transform/revised/webkit-verification.json)。此前第一轮证据保留在同目录上层，以本页 `revised/` 的证据为准。

复现：安装 Playwright/Chromium 后，运行 `PREVIEW_URL=https://1e9e0b84.noor-private-test.pages.dev/ node scripts/verify-project-background-transform.cjs`。已有浏览器可设 `BROWSER_EXECUTABLE`；输出默认写入忽略的 `qa/project-background-transform`。WebKit 通过 `BROWSER=webkit` 选择。
