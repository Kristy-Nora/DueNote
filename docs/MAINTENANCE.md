# DueNote 维护手册

## 本次改动概览

分支 `fix/macos-compatibility` 基于 `main` 的 `aabe365`，项目版本仍为 `0.2.0`。本次修复了 Mac 上的开发启动和窗口问题，也调整了两端共用的便签、会议详情和软件更新功能。

**合并前**，请优先在 Windows 上复测主窗口、便签和托盘。**首次正式发布前**，请决定是否启用签名更新。未配置密钥时仍可发布手动安装包。

### macOS 窗口行为

| 使用场景 | 改动 | 代码位置 |
| --- | --- | --- |
| 主窗口和外观窗口 | 隐藏标题栏中重复的标题文字，保留系统窗口按钮。 | [窗口配置](../src-tauri/tauri.conf.json)、[窗口管理](../src-tauri/src/lib.rs) |
| 点击关闭或「贴到桌面」 | 隐藏主窗口并保留当前页面，切换到 `Accessory` 以隐藏 Dock 图标。通过菜单栏或便签重新打开时恢复 `Regular`。最小化不切换策略。修复启动后延迟显示逻辑把刚隐藏的窗口再次弹出的问题。 | [窗口管理](../src-tauri/src/lib.rs)、[启动入口](../src/main.tsx) |
| 菜单栏常驻 | 点击图标打开菜单。即使主窗口和便签都已收起，也能打开主窗口、显示桌面便签或退出。菜单中的「收起桌面便签」和便签关闭按钮共用保存逻辑。 | [菜单栏](../src-tauri/src/lib.rs)、[便签](../src/widget/Widget.tsx) |
| 点击桌面便签 | 允许未聚焦的便签响应第一次点击。调整外观时暂时取消便签置底，关闭外观窗口后恢复，便于实时预览。 | [窗口管理](../src-tauri/src/lib.rs) |

Windows 仍沿用关闭主窗口并回收内存的逻辑。macOS 保留主窗口会占用一些额外内存，换来重新打开时保留页面状态。

### 两端共用的改动

| 使用场景 | 改动 | 代码位置 |
| --- | --- | --- |
| 开发模式启动 | 修复 Mac 上运行 `npm run tauri dev` 时倒计时反复触发渲染的问题。`useNow` 保持订阅函数稳定，同一刷新间隔只在第一个订阅者加入时启动计时器，最后一个离开时停用。 | [hooks.ts](../src/hooks.ts) |
| 书架搜索与滚动 | 搜索、筛选和颜色图例固定在会议列表上方，换行时自动调整高度。更改查询条件会回到首条结果。限制外层页面滚动，书架、详情和便签等内容区各自滚动，到达边界时停止。 | [App.tsx](../src/App.tsx)、[App.css](../src/App.css)、[widget.css](../src/widget/widget.css) |
| 便签外观 | 齿轮打开独立窗口，按便签所在屏幕的可用空间和缩放比例定位，空间不足时换边。支持浅色和深色界面、11 种风格预览、即时调整和 Esc 关闭。收起便签时一并关闭外观窗口。 | [Appearance.tsx](../src/widget/Appearance.tsx)、[窗口定位](../src-tauri/src/appearance.rs)、[窗口权限](../src-tauri/capabilities/default.json) |
| 恢复默认外观 | 用「恢复默认外观」替换「完成」，恢复液态玻璃、50% 浓度、100% 字号。待办、备忘、显示开关和窗口位置保持原样。外观窗口只发送改动项，由便签统一写入数据，避免旧备忘覆盖新内容。 | [Appearance.tsx](../src/widget/Appearance.tsx)、[Widget.tsx](../src/widget/Widget.tsx) |
| 窄便签和浅色壁纸 | 会议名与状态优先显示，空间不足时倒计时另起一行。增强玻璃背景、文字阴影和状态标签的对比度，调整窄窗口留白和备忘区高度。 | [widget.css](../src/widget/widget.css) |
| 重启后便签变小 | 改为记录窗口实际物理像素尺寸。旧记录在 Retina 等高分屏上低于最小尺寸时沿用原生默认大小，避免便签缩小、备忘区被隐藏。 | [Widget.tsx](../src/widget/Widget.tsx) |
| 切换会议详情 | 按会议标识重新创建详情面板，避免沿用上一场会议的滚动位置和临时状态。 | [App.tsx](../src/App.tsx)、[Detail.tsx](../src/components/Detail.tsx) |
| 会议届次与投稿要求 | 校正 SIGMOD 2028 首尔会议的离线数据、2027 年投稿时间、CFP 与 CMT 链接。按会议届次匹配远端和内置要求。遇到明确的年份冲突，优先使用同届内置要求，缺失时展示通用清单并提示核对官网。 | [匹配逻辑](../src/lib/reqs.ts)、[投稿要求](../src/data/requirements.json)、[离线快照](../src/data/snapshot.json) |
| 新版本提示 | 启动时及运行期间每 6 小时检查 GitHub 正式版，也支持手动检查。侧栏显示 **NEW**，设置页显示当前版本。发布说明为空时尝试读取标签对应的提交摘要。 | [Updates.tsx](../src/components/Updates.tsx)、[releases.ts](../src/lib/releases.ts) |
| 一键更新 | 点击「更新」才开始下载，显示进度并阻止重复点击。核对版本与下载来源，校验签名后等待主窗口和已打开的便签保存，再安装并重启。保存失败会暂停更新，用户可重试或手动下载。 | [原生更新命令](../src-tauri/src/updates.rs)、[数据保存](../src/lib/persist.ts) |

## 验证记录与待测项

**已在 Mac 上验证**。前端构建通过，17 项前端测试和 3 项 Rust 测试通过。测试覆盖[届次匹配](../src/lib/__tests__/requirements.test.ts)、[正式版判断](../src/lib/__tests__/releases.test.ts)、窗口定位及更新包来源检查。

使用独立应用、临时密钥和本地更新源，先确认残缺包被拒绝，再完成 `0.2.0 → 0.2.1` 的下载、安装和自动重启。复测确认外观重置后显示开关、待办和备忘保留，Retina 窗口恢复正常大小。这些版本号仅用于本地测试，尚未通过 GitHub Actions 发布正式版。

**书架与后台交互复测**。在 Mac 测试副本中，将 337 场会议滚到列表底部并搜索 SIGMOD，搜索框与图例保持原位，外层页面没有移动。已验证隐藏主窗口、仅显示便签、收起便签、通过菜单栏恢复主窗口和退出时的行为。

- [ ] 在日常使用的 Mac 上点黄色按钮，确认主窗口确实最小化、Dock 和菜单栏图标都保留，再从 Dock 恢复。此次隔离测试中，修改前后调用最小化后系统均返回 `is_minimized() == false`，暂未验证该状态。

### Windows 回归清单

- [ ] 运行 `npm run tauri dev`，确认主窗口正常启动，倒计时持续刷新，修改前端文件后能看到变化。
- [ ] 将书架滚到底，确认搜索、筛选和图例始终可用。搜索后检查首条结果，清空条件，在列表两端继续滚动，确认整个应用不会跟着移动或露出空白。
- [ ] 收藏一场会议，点「贴到桌面」。确认主窗口关闭、便签留在桌面，通过托盘或便签可以重新打开主窗口，托盘「退出」能结束应用。
- [ ] 在屏幕边缘打开齿轮，切换风格、拉动浓度和字号，再点「恢复默认外观」。检查外观窗口没有超出屏幕，待办、备忘和显示开关保持原样。
- [ ] 缩窄便签并重启，检查会议名称、状态、倒计时和窗口尺寸。在不同缩放比例的屏幕上各试一次。
- [ ] 滚动一场会议的详情后切到另一场，确认从顶部开始。检查 SIGMOD 2028 的 CFP、投稿入口和首轮截止时间。
- [ ] 用前后两个带相同更新公钥的安装版测试升级，确认下载进度、安装程序、重启后的版本和数据。Windows 安装流程及 GitHub 正式发布链路尚待实测。

## 首次配置签名更新

如果已有发布密钥，请沿用原密钥。首次配置时，在项目根目录安装依赖后运行以下命令。Windows PowerShell 和 macOS 终端均可使用。

```sh
npm ci
npm run tauri signer generate -- -w "$HOME/duenote.key"
```

按提示设置密码，妥善备份私钥和密码。不要把私钥、密码或真实配置值写入仓库、文档或构建日志。后续版本需要使用与已安装客户端公钥匹配的私钥签名。详见 [Tauri 更新签名文档](https://v2.tauri.app/plugin/updater/)。

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中填写以下三项。密钥填写文件完整内容，不能只填文件路径。

| 配置位置 | 名称 | 值 |
| --- | --- | --- |
| Variables | `TAURI_SIGNING_PUBLIC_KEY` | `duenote.key.pub` 的内容 |
| Secrets | `TAURI_SIGNING_PRIVATE_KEY` | `duenote.key` 的内容 |
| Secrets | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 生成私钥时设置的密码 |

[配置脚本](../scripts/configure-updater.mjs) 在构建机器上为本次构建注入公钥并开启更新包生成。仓库中的 `pubkey` 默认留空，本地开发无需密钥。`npm run tauri dev` 可以查看版本提示，但不会安装更新。

| 配置状态 | 发布行为 |
| --- | --- |
| 公钥、私钥均未配置 | 工作流给出警告，继续发布手动安装包。 |
| 只配置其中一个 | 配置脚本报错，停止构建。 |
| 两者均已配置 | 校验标签与应用版本，构建并签名，再检查更新清单。 |

**首次切换到签名版时**，在发布说明中提醒旧版用户手动安装一次带公钥的版本。此后的签名版本才能从应用内直接升级。

## 每次发布

1. 在准备发布的提交中同步 [package.json](../package.json)、[Cargo.toml](../src-tauri/Cargo.toml) 和 [tauri.conf.json](../src-tauri/tauri.conf.json) 的版本号。同步更新 `package-lock.json` 和 `src-tauri/Cargo.lock`，检查变更后一起提交。
2. 在项目根目录运行以下检查。当前工作流会运行 `npm test`，Rust 测试需单独执行。

   ```sh
   npm ci
   npm test
   npm run build
   cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
   ```

3. 确认当前提交就是要发布的版本，再创建并推送对应的 `vX.Y.Z` 标签。以下以 `0.3.0` 为例，请替换为实际版本。**推送标签会触发正式发布。**

   ```sh
   git tag v0.3.0
   git push origin v0.3.0
   ```

4. 在 GitHub Actions 查看 [release 工作流](../.github/workflows/release.yml)。Windows 和 macOS 依次构建，向同一份草稿上传文件，避免同时改写 `latest.json`。macOS 构建通用包，Windows 更新优先使用 NSIS 安装包。
5. 启用签名时，发布任务会校验 `latest.json` 的版本，以及 `windows-x86_64`、`darwin-aarch64`、`darwin-x86_64` 三个条目的下载地址和签名是否齐全。检查通过后工作流自动公开草稿。检查失败时先排查缺失的构建产物，避免手动发布不完整的草稿。
6. 在 [Releases](https://github.com/Kristy-Nora/DueNote/releases) 核对安装包并补充面向用户的更新说明。启用签名时，再检查更新包、签名文件和 `latest.json`，用上一版已配置公钥的客户端点「检查更新」完成验证。
