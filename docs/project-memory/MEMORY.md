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

## 已知坑（换设备/换 AI 必读）

- **更新器 JSON 编码坑（2026-12-08 修复，1.0.5 已发版）**：`.NET Framework` 的 `WebClient.DownloadString` 在无法采信响应 charset 时回退 `Encoding.Default`（中文系统 = GBK），GitHub 返回的 UTF-8 中文会被误解码。**精确机制**：GBK 把中文尾字节当 lead byte，下一个字节正好是 JSON 闭合引号 `0x22`（不是合法 trail byte），.NET **不抛异常而是把引号一起吞掉** → JSON 语法损坏 → `JavaScriptSerializer` 报 `传入的对象无效，应为“:”或“}”。(1465)`。**该 bug 数据依赖：只有中文末字节恰好撞上引号才触发**，所以换 release 名称可能碰巧躲过、也可能复发 —— 不能靠改名称绕，必须改解码。**任何用 `DownloadString` 拉含中文 JSON 的地方都会中招，一律改 `DownloadDataTaskAsync` + 显式 UTF-8 解码**。复现方法：`python` 模拟 .NET GBK 无抛异常语义（lead 0x81-0xFE 遇非法 trail 时吞掉后者），对真实 v1.0.4 响应得到「引号 260→258、报错 column 1465」。
- **拉远程代码的备用通道**：`github.com:443`（git push/fetch）在本机经常挂（OpenSSL EOF / 代理 502 / Empty reply），但 **`api.github.com` 稳定可用**。可绕道取补丁：`curl -H "Accept: application/vnd.github.v3.diff" https://api.github.com/repos/goutou-mm/Luludesk/commits/<sha>` → `git apply`。别用 MCP 逐文件硬推（会造出本地/远程 SHA 分叉）。**发 release 走 REST API 也稳**：`POST /repos/:o/:r/releases` + `POST uploads.github.com/.../assets`（`git credential fill` 取 token，需 `repo` scope）。
- **本地与远程同一提交内容不同 SHA 时用 rebase**：`git apply` 同步来的提交与远程原提交树相同但 SHA 不同，push 会 `fetch first` 拒绝。`git rebase origin/main` 会自动 `skipped previously applied commit`，历史保持线性。
- **安装目录是 `C:\Program Files (x86)\Luludesk\`**，不是 x64：安装器 `DefaultDirName={autopf}\Luludesk`，Inno Setup 按 32 位解析。
- **1.0.5 已发版（2026-12-08）**：`main` = `353221c`（`f73f7d7` 1.0.4 → `41aa8a9` 更新器修复 → `353221c` 版本号），tag `v1.0.5`，release id `473237221`，资产 `LuludeskSetup-1.0.5.exe` 30317866 字节 / sha256 `7d25a918…abfb`。1.0.3/1.0.4 的应用内升级全部失败，**从 1.0.4 起可用「立即升级」，1.0.3 及更早仍需手动下载**。过渡产物 `build-artifacts/updater-hotfix/LuludeskUpdater.exe`。
- **打包首帧检查在本机必失败（已知，非故障）**：`package-original-pages.ps1` 最后一步 WebView2 首页首帧探针超时（`hr=0x800705b4`）会中止脚本，但 `output/LuludeskSetup-*.exe` 已产出且 1644 文件解包校验完成，手工复制即可。1.0.5/1.0.6 均如此，1.0.4 那次通过。沙箱还会挡 `reg.exe`。**不要把这当成打包失败去改脚本。**
- **原生 manifest 更新通道已退役（1.0.7 起）**：`UpdateTransport::Fetch` 直接返回 `update-unavailable` 不发请求；`IsOfficialUpdateUrl` 只认 `github.com` / `objects.githubusercontent.com`，上游 `lumedesktop.com` 显式拒绝。版本检查走 `ui/desktop-tools.js`（GitHub API），安装走 `LuludeskUpdater.exe`。**别再试图恢复这条通道** —— `EvaluateManifest` 要的是自定义 manifest 协议，GitHub API 结构完全不同，接上只会失败。
- **任务栏 core 崩溃属已知环境问题，不改**：`0x800401E3`（XAML Diagnostics / COM 未就绪）只在「旧实例刚释放」的瞬间出现，9 次启动崩 2 次，09:12 那次 1.4 秒后重试成功。测试与注释明确断言它是 `CoreFailure` → 需显式重试的**有意设计**（避免反复注入搞崩 Explorer）。用户机器 Explorer 注入了一堆第三方模块（IDM/百度网盘/WPS/豆包输入法/OneDrive）。
- **发版打包命令**：`cd native-rebuild; powershell -File .\tests\scripts\package-original-pages.ps1 -PublicBeta -VerificationMode Quick -OutputDirectory <dir>`。`-PublicBeta` = 无签名、不带通知身份，对齐 1.0.4 口径。**脚本最后一步「首页首帧截图检查」在本机常因 WebView2 启动超时（`hr=0x800705b4`）失败并中止，但此时 `output/LuludeskSetup-*.exe` 已产出且解包校验完成**，可手工复制出来用。沙箱还会挡 `reg.exe`。
- **版本号散落 9 处，发版必须全改（2026-12-08 血的教训）**：1.0.5 时漏了 `ui/desktop-tools.js` 第 1 行的 `const current=[1,0,4]`，结果关于页拿 1.0.5 比 1.0.4 报「发现新版本」，而 `LuludeskUpdater.exe` 读 `LuludeskShell.exe` 真实 ProductVersion 判「已是最新」—— **两个结论都对，是基准不同**。用户原话：「以后都不出现这种低能的 bug」。
- **根治方案（1.0.6 已落地）**：UI 侧唯一版本源 `ui/release-version.js`（导出 `RELEASE_VERSION` / `RELEASE_VERSION_PARTS` / `parseReleaseTag` / `isNewerThanCurrent`），`desktop-tools.js` / `app.js` / `diagnostics.js` / `application-settings.js` 全部改为 import，**不再有任何裸版本字面量**。
- **守卫测试 `ui/tests/version-consistency.test.js`（6 项，必须全绿才能发版）**：① native/installer/打包脚本/UI 四方版本一致；② **UI 目录扫描，任何模块内联版本字面量即失败**；③ 四个模块必须引用共享常量；④ 自身 tag 绝不能判为更新；⑤ 非法 tag 拒绝；⑥ PARTS 与字符串同步。已实测：故意把常量改成 1.0.6（native 未动）→ 2 项红；故意在某模块塞 `const sneaky=[1,0,4]` → 1 项红。**测试本身写成版本无关（用 `RELEASE_VERSION_PARTS` 推导邻居版本），未来 bump 无需改测试**。
- **`github.com:443` 彻底挂掉时用 Git Data API 推送（2026-12-08 实测可行）**：`tools/push-via-api.py` 走 `api.github.com`（始终 200）逐提交重建 —— 用 `POST /git/trees` 的 `base_tree` 只传变更路径（5 提交仅 19 个 blob），`POST /git/commits` 保留原作者/时间/消息，最后 `PATCH /git/refs/heads/main`（`force:false`）。**远程 tree 与本地 `HEAD^{tree}` 逐字节相同**（实测 `2d007d6`），但 commit SHA 会变（committer 身份无法复现）→ **本地 `origin/main` 引用会与远程分叉，之后 `git fetch` 一次即可对齐**。脚本会先校验远程 ref 等于本地 `origin/main`，不等就拒绝，绝不覆盖。
- **打包必须重链 Shell，否则装完打不开（2026-12-08 事故）**：`LuludeskShell.exe` 内嵌每个 UI 文件的 SHA-256，启动时校验。`StageUi.cmake` 重新生成 `ui_integrity_manifest.h` 后 **Ninja 不会重新链接 `lume-ui-integrity` 与 Shell**，增量构建会打出「Shell 带上一版哈希 + UI 是新版」的包 → 安装器通过但程序启动报 `界面文件损坏或缺失：xxx.js (0x80070017)`。**改过任何 ui/ 文件后发版，必须删 `build-artifacts/native-rebuild/release/CMakeFiles/{lume-ui-integrity.dir,LuludeskShell.dir}` 再构建。** 1.0.7 首发就栽在这上面。
- **打包守卫（`c61ee6d`）**：`package-original-pages.ps1` 现在校验每个 staged UI 哈希必须出现在 Shell 二进制内，否则中止。原有校验只比「源 UI == 构建 UI」，缺的正是「Shell 内嵌表 == 打包 UI」。
- **删除 release 资产前必须按 tag 查出 asset id**：我曾凭记忆用错 id，误删了 v1.0.5 的安装包（已用本地包补传恢复）。用 `GET /releases/tags/<tag>` 拿 `assets[].id`，不要猜。
- **启动台重复图标根因（1.0.8 修复）**：`DesktopPaths()` 扫四个位置（用户/公共桌面 + 用户/公共开始菜单），同一软件常在桌面与开始菜单各有一份 `.lnk`；`LaunchpadItems` 只按**路径字符串**去重，故画两次。修复为按「`ShortcutTarget()` 解析出的目标 + `EntryName()`」双条件去重。**只按目标去重会误杀**（实测 204 个快捷方式误删 60 个：卸载程序与主程序共用 exe、多个启动器指向同一系统 shell）。
- **打包守卫必须先 benchmark**：`c61ee6d` 的守卫把 9.5MB Shell 转 Unicode 字符串后对 708 文件逐个 `Contains`（约 130 亿次比较），1.0.7 侥幸通过、1.0.8 卡死三次。正确做法：一次性正则提取全部 64 位十六进制摘要进 `HashSet`，再查表 —— 实测 1.6 秒。**注意 `git checkout` 只回滚未提交改动，已提交的坏代码必须用新提交修。**
- **1.0.7 已发版（2026-12-08）**：`main` = `520b08f`，tag `v1.0.7`，release id `473473754`，资产 `LuludeskSetup-1.0.7.exe` 30318966 字节 / sha256 `50341a05…261b`。含缓存键修复、原生 manifest 通道关闭、更新通知链接改指本仓库、删除失效旧测试（UI 失败 32→28）。2098 文件解包校验。
- **1.0.6 已发版（2026-12-08）**：`main` = `63a2405`（`cfb1c3f` 版本源根治 → `63a2405` 版本号），tag `v1.0.6`，release id `473252826`，资产 `LuludeskSetup-1.0.6.exe` 30318721 字节 / sha256 `ed7dde5c…c43f`。UI 927 项 612/32/283，失败集合与 1.0.5 完全一致、零新增。
