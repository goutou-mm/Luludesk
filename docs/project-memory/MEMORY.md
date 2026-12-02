# Luludesk 项目长期记录

## 产品定位
- Luludesk 是独立公开运营的 Windows x64 桌面产品；Lume 1.1.5 仅作一次性源码起点，后续不持续合并 Lume 更新。
- **只支持 Windows 11**（下限 build 22000 / 21H2），不做 Win10 兼容；源码里 `dwBuildNumber < 22000` 的 Classic 回退分支可删，安装器加 MinVersion 校验。
- 独立品牌、产品 ID、进程、安装目录、配置和卸载入口；与 Lume 共存，不迁移其配置。
- 基于 AGPL-3.0 源码，持续保留原版权、许可、来源、修改说明和对应源码获取方式。
- AGPL-3.0 第 7 条保留商标：不含 "Lume" 名称/图标使用权，改名是分发前提，不是可选项。用户 2026-12-02 曾问「保留 Lume 商标、只在 GitHub 标明分支来源行不行」，**已核上游 README 与 LICENSE 第 7(e) 条原文，结论：不行**。署名是第 4/5(a)(b)(d)/7(b)(c) 条义务，换不来商标授权；第 7(e) 属明确列举的允许附加条款，不能当 further restrictions 删，违反则第 8 条自动终止授权。
- **合规边界定案**：对外品牌（名/图标/发布者/目录/进程/产品 ID/URL 协议/域名/截图宣传语）全用 Luludesk；**保留**版权头 `Copyright (C) 2026 Lume 作者`、LICENSE 全文、第三方组件原始名称、溯源段里的事实性 "Lume" 引用（不构成商标性使用）。落地文件：`LICENSE`（原样复制，SHA256 `0d96a4ff…b0`）、`ATTRIBUTION.md`、`README.md`、`build-baseline/IDENTITY-MAP.md`。
- 身份替换分 A/B/C 三类：A 对外品牌必改、B 内部标识符（`lume::`/CMake target/文件名）建议保留、C 法律保留项绝对不动。实测 1587 文件 / 14249 处品牌串，不等于要改 14249 处。AppId GUID 必须新生成（否则与 Lume 装同机互删）。
- **品牌定稿**：名称 `Luludesk`；图标白底 + 居中深墨色 `#14161A` 的 "Lu" 字标（Segoe UI Bold），无其他装饰。资产在 `assets/brand/`（ico 七尺寸 / 1024·512·256 PNG / SVG），生成脚本 `tools/make-brand-icon.ps1`。

## 首版范围
- 保留：核心桌面（Dock/启动台/任务栏）、效率组件、灵动岛与通知、本地音乐、设备电量。
- 删除：整个壁纸模块（含本地壁纸和 mpv）、账号与在线服务、在线音乐、原在线反馈/更新渠道。
- 电量仅含设备识别、电量、充电、连接状态；基于 myfinder-device-battery v1.4.1，不集成音频/DPI/皮肤。
- 电量引擎作为独立本地后台模块，通过本机 JSON-RPC 2.0/SSE 与 Luludesk 通信，不重写全部 HID 协议。

## 外观与发布
- 默认毛玻璃，明暗跟随系统；标准可视化自定义：主题色、透明度、模糊、圆角、动效。
- **仓库形态定案（2026-12-02）**：独立公开仓库 + README/ATTRIBUTION 显式溯源，**不做 GitHub Fork**。用户诉求是「上游不满足需求、要自己的仓库方便改和给别人下载」；Fork 出来的仓库同样归自己，多的只是元数据关系（forked from / PR / 同步提示），与「不持续合并上游」冲突。导入方式推荐单个 `Import upstream Lume 1.1.5` 提交（不保留上游完整 git 历史）；`upstream/` 原始副本不进产品仓库。
- GitHub 公开仓库 + Actions + Releases + Pages；首版 0 元基础设施，不先买域名/代码签名。每个 Release 必须附源码归档（AGPL 第 6 条）。
- **仓库落地（2026-12-02，已上线）**：owner `goutou-mm`，`https://github.com/goutou-mm/Luludesk`（Public）。`main` 分支 5 个提交、5778 受控文件、pack 39.55 MiB，`main` HEAD `cc30bd0` 与远程一致，blob SHA 逐字节校验通过。推送踩坑：Git OpenSSL EOF / 代理 502 / 直连超时均属通道波动，`api.github.com` 返回 200 即凭据有效，**保持 `git -c http.version=HTTP/1.1` 重试即可，别改认证方式**。早期自动建仓曾被环境挡住（GitHub App 403 / PAT 401 / 代理 502），最终由用户浏览器建空仓 + `tools/push-to-github.cmd` 完成。仓库自带 `CONTEXT.md` 作为换设备/换 AI 交接文档，是**单一事实来源**。
- **Step 1 身份替换已完成**：`tools/rebrand.cjs`（幂等白名单）+ `tools/make-runtime-assets.ps1`；进程名前缀 `Luludesk*`，新 AppId `BFD915C7-…`；358 文本文件改动、3 rename、28 个 C 类跳过；编译 `BUILD_EXIT=0`、产物全套 `Luludesk*`；UI 测试 622/15/283（基线 624/13/283）。**铁律：只替换独立词 `Lume` 与明确二进制 token，C++ 类名/`lume::`/CMake target/第三方名一律保留；内部在线端点域名不碰，留 Step 3 整段删**。详见 `build-baseline/IDENTITY-MAP.md` 第十节。
- 首个公开测试版本建议 0.1.0-alpha.1；以后可选同步电量引擎，不同步 Lume。
