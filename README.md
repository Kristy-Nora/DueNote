# 稿时贴 DueNote

一个小巧的桌面应用：打开就能看到 CCF-A / CCF-B 会议卡片，把想投的会议设为目标后显示秒级倒计时，点开卡片可以看到截止节点、文件格式、页数限制、投稿系统和投稿要求。支持 Windows 和 macOS。

## 功能

- 会议卡片墙：按剩余时间排序，7 天内标红、30 天内标黄
- 筛选：CCF-A / CCF-B、领域、“Agent 相关”预设、仅看未截稿、搜索
- 我的目标：点 ☆ 加星，置顶显示秒级倒计时
- 详情抽屉：各轮摘要/全文/rebuttal/录用通知时间，自动换算成本地时间（AoE = UTC-12）
- 投稿要求：模板、页数、匿名方式、投稿系统链接、关键规定（目前整理了 11 个 Agent 方向会议）
- 我的进度：准备中 / 已提交 / 放弃 + 备注
- 迷你置顶窗：右上角 ⊟，只显示目标会议倒计时
- 离线可用：启动时从 ccfddl 拉取最新数据，失败则用缓存或内置数据

## 开发环境

1. [Node.js](https://nodejs.org/) 20 或更高
2. [Rust](https://www.rust-lang.org/tools/install)（rustup 安装即可）
3. Windows：安装 [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)，勾选“使用 C++ 的桌面开发”；Win10/11 已自带 WebView2
4. macOS：`xcode-select --install`

详见 [Tauri 官方前置条件](https://tauri.app/start/prerequisites/)。

## 运行与打包

```bash
npm install
npm run tauri dev     # 开发模式，带热更新
npm run tauri build   # 打包安装包，输出在 src-tauri/target/release/bundle/
```

只想看界面也可以 `npm run dev` 用浏览器打开（这时不会联网同步，使用内置数据）。

## 数据

| 数据 | 来源 | 位置 |
| --- | --- | --- |
| 会议列表、CCF 等级、截稿时间 | [ccfddl/ccf-deadlines](https://github.com/ccfddl/ccf-deadlines)（MIT） | 运行时下载；内置快照在 `src/data/snapshot.yml` |
| 投稿要求 | 各会议官网 CFP，人工整理 | `src/data/requirements.json` |

补充某个会议的投稿要求：在 `requirements.json` 里按 ccfddl 的 `title`（如 `"CVPR"`）加一条，字段参考已有条目。每年规则会变，请写上 `verifiedAt` 和 `cfpUrl`。

## 项目结构

```
src/                 React 界面
  components/        卡片与详情抽屉
  lib/               数据解析、时区换算、本地存储
  data/              内置快照与投稿要求
src-tauri/           Rust 外壳（窗口、联网下载 ccfddl 数据）
.github/workflows/   推送 v* 标签后自动打包 Windows / macOS 安装包
```

## 发布到 GitHub

推送代码后打标签 `git tag v0.1.0 && git push --tags`，GitHub Actions 会构建安装包并生成一个草稿 Release。
