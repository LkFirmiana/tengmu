# 部署说明

## 一、在线地址

| 项 | 值 |
|---|---|
| 系统名称 | 榫卯智构 TengMu Studio |
| 课堂演示 | https://lkfirmiana.github.io/tengmu/ |
| 豆包原址 | https://lcnsi6iclcuo.doubao.link/app/app_17kyzx9edb4 |
| 应用 ID | `app_17kyzx9edb4` |
| 代码仓库 | https://github.com/LkFirmiana/tengmu（公开仓库，未登录可访问） |
| 发布方式 | 单文件 HTML 发布，产物即 `index.html` |
| 当前版本 | [V4.1 源码](../index.html) · 2026-12-15，按原任务单统计分工，进度看板只显示有任务的状态 |
| 历史发布 | 2026-12-14 V4.0 覆盖发布完成，release `7719140094620667119` 状态 `finished`，无错误日志 |

> 可见范围：已放开为「任何人可查看」（`link_share_entity = anyone_readable`），任课教师凭链接即可打开，无需登录。

## 二、本地运行

系统是单文件网页，没有构建步骤，也没有依赖：

1. 双击 `index.html`，用 Chrome / Edge / Firefox 任意现代浏览器打开即可。
2. 不需要联网，不需要本地服务器，不需要安装 Node 或 Python。
3. V4.1 使用系统字体，木纹和图标在本地绘制。页面运行无需外部字体、模型或脚本。

## 三、验证与本地数据

在项目根目录运行 `npm test`，再用浏览器打开 `index.html`。切换四种榫型，改变荷载，在「智能设计」中运行优化。审批后对照工坊和导出的参数，二者的荷载与截面应和获批方案相同。

浏览器用 `tmstudio.v2` 保存当前方案、模板、快照、看板和审批记录。只读链接不会写入本机方案。多窗口编辑发生冲突时，先导出当前方案，再刷新页面。

## 四、更新演示站与原应用

GitHub Pages 从 `gh-pages` 分支根目录发布，站点只包含 `index.html`。更新时取 `main` 已验收版本中的同一文件，提交到 `gh-pages`，确认两个分支的 `index.html` 文件哈希一致。原应用单独更新。两个网址的本地存储相互独立，转移设计请使用项目 JSON。

使用对原应用有发布权限的飞书用户身份，在仓库根目录执行。先核实预览中只有一个文件。以下命令对应飞书 CLI 1.0.101。

```powershell
lark-cli apps +html-publish --app-id app_17kyzx9edb4 --as user --path ./index.html --dry-run
lark-cli apps +html-publish --app-id app_17kyzx9edb4 --as user --path ./index.html
```

如返回发布编号，用 `lark-cli apps +release-get --app-id app_17kyzx9edb4 --as user --release-id <release_id>` 查询完成状态。打开原地址确认版本、模型和导出功能，保留原有可见范围。需要回退时，从已验证的 Git 版本单独取出原有网页并发布到同一应用。

## 五、运行环境

- 本地验证使用 Windows 11、Edge、Node v24.21.0。Node 仅用于自动测试。
- 手机布局通过触屏模拟检查。不同设备的字体、WebView 下载和离线文件权限可能有差异。

## 六、已知限制

- 承载力为手册公式估算，不替代有限元分析。
- 节点类型只覆盖直榫、透榫、燕尾榫、格肩榫四种，材种七种。
- 没有账号体系，模板、配方、快照、评论、协同看板、知识组件只存在本机浏览器里，换机器不带过去（可用页面上的导出 / 导入按钮交换）。
- DXF 导出只做过结构校验，未在 CAD 软件中实测。
