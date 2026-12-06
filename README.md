# Luludesk

> **基于 Lume 1.1.5 的独立修改版（衍生作品），与上游作者无关联、未获其背书。**
> 完整溯源、许可与修改声明见 [`ATTRIBUTION.md`](ATTRIBUTION.md)。

坏消息是缝合怪，好消息是都缝了

**Luludesk 是一款 Windows 桌面增强工具。** 你可以把常用软件拖到底部的 Dock，在屏幕顶部的灵动岛切歌、看耳机还剩多少电，也可以在桌面上直接查看天气和待办。各项功能可以按需开启。

**[下载 Windows x64 最新公开测试版](https://github.com/goutou-mm/Luludesk/releases/latest)** · 在发布页的 **Assets** 中选择 LuludeskSetup 开头的 .exe 安装包。

## 安装后可以做什么？

| 功能 | 日常用法 |
|---|---|
| 启动台与 Dock | 在启动台按系统软件、游戏、工具等分类找应用，再拖到底部 Dock 固定。「常用」保留近 30 天的使用记录，重启后也能找到。 |
| 灵动岛音乐控制 | 用支持系统媒体控制的播放器听歌时，在灵动岛暂停、继续或切换曲目。歌词能否显示取决于播放器和歌词来源。 |
| 外设电量 | 展开灵动岛，点击「外设电量」，用进度条查看耳机等设备的剩余电量。设备需要向 Windows 上报电量。 |
| 桌面文件收纳 | 在「桌面软件」和「桌面文件」组件中浏览桌面项目。双击图片会按 Windows 的默认图片关联打开。 |
| 天气与效率组件 | 天气可以自动定位，也可以手动选择预设城市。桌面还可放置时钟、日历、待办、番茄钟和倒计时。 |
| 桌面外观 | 在「全局外观」选择液态玻璃或磨砂玻璃，用滑杆调节组件玻璃透明度。任务栏可单独开启透明效果，效果取决于 Windows 版本。 |

**第一次使用**，从开始菜单打开 Luludesk，在功能首页启用 Dock，打开启动台，把每天都会用的软件拖到栏里即可。想先体验灵动岛的话，可以连接蓝牙耳机，再展开「外设电量」查看读数。

---

## 来源与许可（请先读这段）

Luludesk 的上游是 [HloongDev/Lumedesktop](https://github.com/HloongDev/Lumedesktop)，
起点为 **1.1.5 客户端源码快照**（提交 `0cde626d00cde7c924d6947496ff1a226c0ad42b`，
2026-11-30）。原版权 `Copyright (C) 2026 Lume 作者`。

- 本作品整体按 **AGPL-3.0** 授权，全文见 [`LICENSE`](LICENSE)。
- 上游依据 AGPL-3.0 **第 7 条 e)** 保留了商标条款：**本授权不包括使用 "Lume" 名称、
  标志和图标的权利，分发修改版时请使用自己的名称和图标**。
  因此本产品使用自有名称 **Luludesk** 与自有图标，不使用 Lume 的名称、图标、
  Logo、截图、宣传语与域名。文中出现的 "Lume" 仅用于事实性标注来源与保留版权声明。
- 第三方组件按各自许可使用，见 [`THIRD-PARTY.md`](THIRD-PARTY.md)。
- 每个 Release 附完整源码归档；源码仓库：`https://github.com/goutou-mm/Luludesk`。

> 上游是**一次性源码起点**，Luludesk 不持续合并上游更新，两者独立运营、可共存。

---

## 系统要求

| 项 | 要求 |
|---|---|
| 操作系统 | Windows 10 22H2（build 19045）及以上，含 Windows 11 |
| 架构 | x64 |
| 运行时 | WebView2 Runtime（Evergreen） |

Windows 10 可运行兼容功能。依赖 Windows 11 的桌面材质和任务栏效果按系统能力提供。

---

## 1.0.2 公开测试版

Luludesk 是一个由 AI 开发和维护的“缝合项目”。项目基于 Lume 1.1.5，并整合第三方组件；原作者、许可证和修改记录见 ATTRIBUTION.md 与 THIRD-PARTY.md。

本版调整了启动台分类、Dock 文件定位、全局玻璃材质和透明度，并在灵动岛中集成外设电量。音乐功能面向外部播放器，具体控制与歌词可用性取决于播放器。快捷翻译已移除。

本版按公开测试版发布。Win11 实机验证过普通快捷方式的目标定位和蓝牙耳机电量读取。

日常从开始菜单的 Luludesk 启动，实际程序为安装目录下的 LuludeskShell.exe。后续版本使用同一安装目录覆盖升级；GitHub 版本通知提示手动下载安装。运行日志保存在用户数据目录的 Diagnostics 子目录，默认路径为 %LOCALAPPDATA%\Luludesk\Diagnostics\lume.log。反馈问题时可附发生时间、操作步骤及相关日志片段。

## 灵动岛工具

在灵动岛的工具设置中可启用 Ctrl+Shift+V 打开剪贴板。

Claude Code 可通过可选的命令钩子向已运行的灵动岛发送「正在处理」「等待输入」「已完成」。将安装目录中 `agent-hooks/claude-settings.example.json` 的三项事件配置合并至 Claude Code 设置的 `hooks`，并将示例命令的脚本路径改为实际安装路径。该脚本仅发送状态和会话编号，原有钩子可以保留。

## 构建

见 `BUILDING.md` 与 `build-baseline/BASELINE.md`（含工具链版本、
环境变量配方与已知环境敏感测试说明）。

---

## 品牌资产

`assets/brand/` 下为白底深墨色 "Lu" 字标：`Luludesk.ico`（7 尺寸 DIB）、
`Luludesk-1024/512/256.png`、`Luludesk.svg`。
生成脚本 `tools/make-brand-icon.ps1`。
