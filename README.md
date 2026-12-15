<div align="center">

<img src="public/icon.svg" width="112" alt="稿时贴 DueNote">

# 稿时贴 · DueNote

**把 CCF 截稿日贴在桌面上，让 DDL 从“突然袭击”变成“明牌”。**

[![Release](https://img.shields.io/github/v/release/Kristy-Nora/DueNote?include_prereleases&label=下载&color=f59e0b)](https://github.com/Kristy-Nora/DueNote/releases)
![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078d4?logo=windows)
![macOS](https://img.shields.io/badge/macOS-Intel%20%2B%20Apple%20芯片-black?logo=apple)
![Size](https://img.shields.io/badge/安装包-≈2.3%20MB-10b981)
![License](https://img.shields.io/badge/License-MIT-6366f1)

</div>

> 科研人的三大错觉：时间还多、实验能跑通、这次 Reviewer 2 会手下留情。
> 稿时贴治不了后两个，但第一个，它包了。

<img src="docs/images/shelf.png" alt="会议书架">

---

## 🤔 这是什么

一个**只有 2 MB 多**的桌面小工具：

- 把 CCF-A / B / C 会议像书一样摆上**书架**，书脊颜色就是紧迫程度，红了就是真的要冲了；
- 收藏想投的会议，倒计时**精确到秒**，AoE（地球上最后一个时区）自动换算成你的本地时间，再也不用掰手指算 “UTC-12 到底是几点”；
- 一键**贴到桌面**，变成一张液态玻璃便利贴，回到桌面就能看到 —— 主打一个时刻提醒、情绪稳定；
- 投稿要求、页数限制、模板、投稿系统一页看完，CFP 不用再翻 20 分钟。

DDL 是第一生产力，稿时贴负责让这份生产力**提前**到来。

## ✨ 功能亮点

### 📚 我的进度：从“准备中”一路走到“已录用”

<img src="docs/images/mine.png" alt="我的页面">

- **准备中 → 已提交 → Rebuttal → 录用 / 拒稿**，点一下前进一步，点错了再点一下就退回去（后悔药，管够）。
- **摘要 / 全文双倒计时**：卡片会告诉你现在追的是“距摘要”还是“距全文”，摘要一过自动切换。
- 进入 Rebuttal 填个日期，卡片就改成倒数 Rebuttal；录用的卡片会**变成金色**并盖个章 —— 这是你应得的高光时刻 🎉。

### 🧾 详情抽屉：CFP 浓缩成一页

<img src="docs/images/detail.png" alt="会议详情">

截止节点（本地时间 + AoE 原始时间对照）、模板下载、页数限制、双盲规则、投稿系统，全在这。抽屉**左边缘可以拖宽**，宽屏党狂喜；双击恢复默认宽度。

### ✅ 投稿检查清单：提交前的最后一道防线

<img src="docs/images/checklist.png" alt="投稿检查清单">

根据会议的真实要求生成清单：匿名了没、超页了没、可复现性检查表交了没……还能加自己的条目（比如“导师过目最后一版”）。卡片上的**进度环**会实时更新，离截稿 3 天还没勾完？它会变橙提醒你。

### 🔁 转投建议：被拒不是终点，是换乘站

<img src="docs/images/resubmit.png" alt="转投建议">

标记“拒稿”后，自动推荐**同方向、离截稿还有两周以上**的会议，按 CCF 等级排好，还告诉你“换成 ACL 模板、正文 8 页即可”。
心态别崩，paper 不会消失，只会转移。

### 🪟 桌面便利贴：11 种风格，总有一款适合你的壁纸

<img src="docs/images/notes.png" alt="桌面便利贴的几种风格">

- 液态玻璃、夜色、极光、日落、海盐、抹茶、樱花、葡萄、便签纸、极简……**11 种预设**，透明度、字号、大小随便调；
- 自带**待办清单**和**一句话备忘**，双击就能改，不想看可以分别关掉；
- 鼠标移开时按钮和提示全部隐藏，桌面清清爽爽，只留下最重要的数字；
- 贴在桌面层，不挡任何窗口；关掉主窗口它还在，**托盘右键「退出」才真正退出**。

### 🪶 轻到几乎感觉不到

- 安装包约 **2.3 MB**，只挂便利贴时内存约 **100 MB**（实测，Windows 11）；
- 关掉主窗口会自动把内存还给系统，后台每 5 分钟再整理一次；
- 断网也能用：内置离线数据，联网后自动同步最新截稿时间。

## 📥 下载安装

前往 **[Releases](https://github.com/Kristy-Nora/DueNote/releases)** 下载最新版本：

| 系统 | 文件 | 说明 |
| --- | --- | --- |
| Windows 10 / 11 | `DueNote_x.y.z_x64-setup.exe` | 安装版，双击一路下一步（推荐） |
| Windows 10 / 11 | `DueNote_x.y.z_x64_portable.zip` | 免安装版，解压后双击 `DueNote.exe` |
| macOS（Intel / Apple 芯片） | `DueNote_x.y.z_universal.dmg` | 打开后把 DueNote 拖进「应用程序」 |

<details>
<summary><b>Windows 弹出“Windows 已保护你的电脑”？</b></summary>

因为软件没有购买代码签名证书（一年好几千，学生党表示告辞）。点 **「更多信息」→「仍要运行」** 即可。代码全部开源，欢迎审阅。

界面依赖系统自带的 WebView2，Win10 / 11 基本都有；万一没有，安装版会自动下载。
</details>

<details>
<summary><b>macOS 提示“已损坏，无法打开”或“无法验证开发者”？</b></summary>

同理，没有苹果开发者签名（一年 99 美元，再次告辞）。把 DueNote 拖进「应用程序」后，打开「终端」运行一次：

```bash
xattr -cr /Applications/DueNote.app
```

之后就能正常打开了。也可以在「系统设置 → 隐私与安全性」里点「仍要打开」。
</details>

## 🗂 数据从哪来

| 数据 | 来源 |
| --- | --- |
| 会议列表、CCF 等级、截稿时间 | [ccfddl/ccf-deadlines](https://github.com/ccfddl/ccf-deadlines)（MIT License），启动时自动同步 |
| 投稿要求、检查清单 | 各会议官网 CFP，人工整理，见 [`src/data/requirements.json`](src/data/requirements.json) |

感谢 **ccfddl** 社区的维护者们 🙏 没有你们，就没有这么多准时的 DDL（和不那么准时的我们）。

> ⚠ 每年规则都可能变，投稿前请以会议官网 CFP 原文为准。
> 发现某个会议的要求过时了？欢迎提 Issue 或 PR，修改 `requirements.json` 并写上 `verifiedAt` 和 `cfpUrl` 即可。

**隐私**：你的收藏、进度、待办、备忘只保存在本机（Windows 在 `%APPDATA%\com.ccfcountdown.app\`），不上传任何服务器。

## 🛠 从源码构建

需要 [Node.js](https://nodejs.org/) 20+ 和 [Rust](https://www.rust-lang.org/tools/install)。Windows 还需要 [C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)（勾选“使用 C++ 的桌面开发”），macOS 需要 `xcode-select --install`。详见 [Tauri 前置条件](https://tauri.app/start/prerequisites/)。

```bash
npm install
npm run tauri dev                    # 开发模式，热更新
npm test                             # 单元测试（时区换算等）
npx tauri build --bundles nsis       # Windows 安装包 → src-tauri/target/release/bundle/nsis/
npx tauri build --no-bundle          # 只要 exe → src-tauri/target/release/duenote.exe
node scripts/snapshot.mjs            # 重新生成内置离线数据
node scripts/readme-shots.mjs        # 用演示数据重新生成 README 截图
```

时区说明：截止时间按会议官网的时区换算成本地时间。`AoE`、`UTC±N` 是固定偏移；`PT`（太平洋时间）、`ET` 等按美国夏令时自动切换（例如 VLDB 的 “5:00 PM Pacific Time” 冬季是 UTC-8，夏季是 UTC-7）。

推送 `v*` 标签（如 `git tag v0.1.0 && git push --tags`）后，GitHub Actions 会自动构建 Windows 和 macOS 安装包，并直接发布到 Releases 页面。

<details>
<summary>项目结构</summary>

```
src/                  React 界面（书架、详情抽屉、我的进度）
  widget/             桌面便利贴
  lib/                数据解析、时区换算、进度逻辑、本地存储
  data/               内置离线快照与投稿要求
src-tauri/            Rust 外壳（窗口、托盘、贴桌面、内存回收）
scripts/              数据快照与截图脚本
.github/workflows/    自动打包
```
</details>

## 📄 License

[MIT](LICENSE) © 2026 Gus

<div align="center">
<sub>愿你的每一篇 paper 都 accept，每一位 Reviewer 都是 Reviewer 1。</sub>
</div>
