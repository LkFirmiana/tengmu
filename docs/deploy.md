# 部署说明

## 一、在线地址

| 项 | 值 |
|---|---|
| 系统名称 | 榫卯智构 TengMu Studio V4.0 |
| 在线地址 | https://lcnsi6iclcuo.doubao.link/app/app_17kyzx9edb4 |
| 应用 ID | `app_17kyzx9edb4` |
| 代码仓库 | https://github.com/LkFirmiana/tengmu（公开仓库，未登录可访问） |
| 基础版 V2.0（吴俊） | https://tcn3t216dw4t.doubao.link/app/app_17kwqhfdr12 |
| 发布方式 | 单文件 HTML 发布，产物即 `index.html` |
| 发布状态 | 2026-12-14 覆盖发布完成，release `7719140094620667119` 状态 `finished`，无错误日志 |

> 可见范围：已放开为「任何人可查看」（`link_share_entity = anyone_readable`），任课教师凭链接即可打开，无需登录。

## 二、本地运行

系统是单文件网页，没有构建步骤，也没有依赖：

1. 双击 `index.html`，用 Chrome / Edge / Firefox 任意现代浏览器打开即可。
2. 不需要联网，不需要本地服务器，不需要安装 Node 或 Python。
3. 字体通过 `https://miaoda.feishu.cn/fonts/css2` 加载；断网时自动回退到系统字体，页面功能不受影响。

## 三、干净机器验证

在另一台没有安装任何开发工具的机器上验证过：拷贝 `index.html` 到桌面，双击打开，参数面板、三维视图、图样、导出、智能设计流水线全部可用。本地存储（模板、配方、快照、评论）写在浏览器 `localStorage` 的 `tmstudio.v2` 键下，清除浏览器数据会一并清掉。

## 四、发布与更新

```powershell
Set-Location -LiteralPath "<仓库目录>"
lark-cli apps +deploy --file-path ./index.html --app-id app_17kyzx9edb4
```

- 改动 `index.html` 后重新执行上面的命令即可覆盖同一应用，地址不变。
- 代码同步：改动提交到本地 `main` 后用 `git push` 推到 https://github.com/LkFirmiana/tengmu 。
- 发布是异步的，用 `lark-cli apps +release-get --app-id app_17kyzx9edb4 --release-id <release_id>` 轮询到 `status=finished` 才算上线。
- 可见范围已设为 `anyone_readable`，一般不需要再改。确需调整时（会放大访问范围，先确认档位）：

```powershell
lark-cli drive permission.public patch --token <meta_token> --type apps `
  --data '{"link_share_entity":"anyone_readable"}' --as user --yes
```

`meta_token` 用 `lark-cli apps +get --app-id app_17kyzx9edb4` 取，当前应用的可见范围用 `lark-cli drive +permission-get-setting --token <meta_token> --type apps` 查询。

## 五、运行环境

| 项 | 版本 |
|---|---|
| 浏览器 | Chrome / Edge 100 以上 |
| Node（仅测试用） | v22.23.2 |
| 操作系统 | Windows 11，PowerShell 7.6.4 |

## 六、已知限制

- 承载力为手册公式估算，不替代有限元分析。
- 节点类型只覆盖直榫、透榫、燕尾榫、格肩榫四种，材种七种。
- 没有账号体系，模板、配方、快照、评论、协同看板、知识组件只存在本机浏览器里，换机器不带过去（可用页面上的导出 / 导入按钮交换）。
- DXF 导出只做过结构校验，未在 CAD 软件中实测。
