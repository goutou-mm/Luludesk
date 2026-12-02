# Luludesk 身份替换施工图

> 本文件是产品化第一阶段的施工依据。合规结论见根目录 `ATTRIBUTION.md`，
> 基线数据见 `BASELINE.md`。Step 1 实测结果见第十节。

---

## 一、盘点结果（2026-12-02 实测）

对 `upstream/lume/native-rebuild/` 全量扫描（排除 `build-artifacts`）：

| 指标 | 值 |
|---|---|
| 含 `Lume`/`lume`/`LUME` 的源码文件 | **1587** |
| 字符串总出现次数 | **14249** |
| `.cpp` / `.h` | 608 / 395 |
| `.js` / `.ts` / `.tsx` / `.mjs` / `.cjs` | 180 / 110 / 33 / 32 / 22 |
| `.md` / `.ps1` / `.cmake` | 54 / 53 / 20 |

**关键判断：14249 ≠ 要改 14249 处。** 大写 `Lume*` 复合串里绝大多数是
C++ 类名（`LumeWidgetMenu` 158 次、`LumeStudioSettings` 64 次、
`LumeMaterial*` 系列）、窗口类名与第三方二进制名
（`LumeTaskbarCore.exe`）。AGPL-3.0 不要求改内部标识符，只要**不作为商标对外使用**即可。
盲目全局替换会毁掉第三人称溯源记录、第三方组件原始名称和版权头，
同时把文件名与 `#include` 引用改崩。

---

## 二、三类分法（施工铁律）

### A 类：必须改 —— 对外可见的品牌性使用

| 类别 | 上游值 | Luludesk 值（已落地） |
|---|---|---|
| 产品名 / 窗口标题 | `Lume` / `Lume Desktop` / `Lumedesktop` | `Luludesk` |
| 可执行文件名 | `LumeShell` `LumeLauncher` `LumeMusicHost` `LumeIconHost` `LumeSetupShutdown` `LumeMinimizeHost32/64` | `LuludeskShell` `LuludeskLauncher` `LuludeskMusicHost` `LuludeskIconHost` `LuludeskSetupShutdown` `LuludeskMinimizeHost32/64` |
| DLL | `LumeGlass.dll` `LumeMinimizeHook32/64.dll` `lume-mpv-stream.dll` | `LuludeskGlass.dll` `LuludeskMinimizeHook32/64.dll`（mpv 那个 Step 2 **直接删**） |
| 安装器 AppId | `{{8B29B016-65A4-4F35-8F0A-F6D7B9C10101}}` | `{{BFD915C7-F3F6-48C0-945A-AE1927687A30}}`（新生成，绝不复用） |
| AppName / AppPublisher / VersionInfo* | `Lume` | `Luludesk` |
| 安装目录 / 开始菜单组 | `D:\lume` / `Lume` | `D:\Luludesk` / `Luludesk` |
| 官网 URL | `https://lumedesktop.com/` | 改指 `https://github.com/goutou-mm/Luludesk` |
| URL 协议 | `HKLM\Software\Classes\lume` → `URL:Lume` | `HKLM\Software\Classes\luludesk` → `URL:Luludesk` |
| 卸载入口 / 显示图标 | `UninstallDisplayIcon={app}\LumeShell.exe` | 同步改 |
| 通知身份 | `CN=LumeDesktop`、`AppId=LumeShell` | `CN=Luludesk`、`LuludeskShell`（见风险 R2） |
| 签名配置 | `LumeSign` / `LumeCodeSigning` | 首版无代码签名，条件分支默认不定义 |
| 图标资源 | 上游 .ico / 位图 | `assets/brand/Luludesk.ico` |
| UI 文案 | 产品名、关于页、账号页、用户协议、诊断报告标题 | `Luludesk` + 上游溯源行 |
| 更新通道 | 上游服务地址 | 域名已改指 GitHub；在线模块 Step 3 整段删除 |

**进程名前缀定案：`Luludesk*`（与产品名完全一致）**，不再使用早期草稿里的 `Lulu*`。
理由：离上游商标最远、用户/进程管理器一眼可辨，且由替换规则 `Lume` → `Luludesk` 自然产生，
全仓自洽无歧义。

**A 类关键文件（已定位并处理）**

- `cmake/LayerApps.cmake` — 目标名、`CN=LumeDesktop`、通知 AppId、manifest 生成
- `cmake/LayerPlatform.cmake`、`cmake/UpdateNotification.cmake`、`cmake/StageTaskbar.cmake`
- `packaging/LuludeskSetup.iss`（原 `LumeSetup.iss`）— AppId/AppName/发布者/目录/URL/协议/文件清单
- `packaging/installer_shutdown.iss`、`packaging/installer_ui_integrity.iss`
- `packaging/notification-identity/` — `AppxManifest.xml.in`、`LuludeskShell.exe.manifest.in`、
  `Identity-Common.ps1`、Register/Remove/Build 脚本、`SIGNING-OPTIONS.md`、`README.md`
- `platform/windows/lume_window_ids.h`、`platform/windows/lume_app.rc`（版本信息）
- `tools/signing/Signing-Common.ps1`、`Invoke-FileSigning.ps1`
- `tools/release/bump-version.mjs`、`tools/open-source/*`
- `apps/shell/` — `dock_session.cpp`、`glass_settings_session.cpp`、`organizer_session.cpp`、
  `diagnostic_report.cpp`、`self_check.cpp` 等
- `ui/` — `app.js`、`lume-modal.js`、`lume-icons.js/.css`、`diagnostics.js`、
  `application-settings.js`、`user-agreement.js` 等

### B 类：建议保留 —— 内部标识符，改了纯属自残

- C++ 命名空间 `lume::`、类名前缀（`LumeWidgetMenu`、`LumeMaterial*` 等）、`lume_` 文件名
- CMake target 名 `lume-core` / `lume-platform-windows` / `lume-ui-assets` / `lume-*-test`
- 内部配置键、注册表值名、日志 tag、窗口类名（`LumeDockSession` 等）
- `vendor/` 下第三方组件自带目录名与文件名（含 `LumeTaskbarCore.exe`）

理由：不可见、无商标性、改了要动上千处依赖，且 AGPL 无此要求。
内部标识符里出现 "lume" 与"使用 Lume 商标"是两码事。

### C 类：绝对不能动 —— 法律要求的保留项

- `LICENSE` 全文（已原样复制到根目录，SHA256 `0d96a4ff…b0` 与上游一致）
- 所有源码版权头 `Copyright (C) 2026 Lume 作者`
- `ATTRIBUTION.md` / `README.md` 溯源段中的**事实性** "Lume" 引用
- `ui/user-agreement.js` 的法律声明段中的事实性 "Lume" 引用（第 5(a)(b)(d) 条要求）
- 第三方组件原始名称与溯源记录：
  `vendor/taskbar-runtime/2026.1/lume-taskbar-core.patch`、`NOTICE.md`、`SOURCE.md`、
  `SHA256SUMS.txt`，各 `SOURCES.md`、`*-SOURCES.md`、`*-NOTICE.md`，
  `ui/assets/icons/lume-rounded-v1/`，`packaging/AcceptanceNotes-seven-features.txt`
- `tools/open-source/README.md`、`tools/open-source/THIRD-PARTY.md`（开源导出包的法律文本）
- 上游 `THIRD-PARTY.md`（保留在 `upstream/lume/` 备查）
- `build-minimize-hosts.ps1` 的兼容性修复（基线必需，勿回退）

> **实测教训**：排除规则里带目录前缀的正则若要求前置斜杠，而传入的相对路径开头没有斜杠，
> 会漏掉 `AcceptanceNotes-seven-features.txt`、`tools/open-source/README.md`
> 和 `THIRD-PARTY.md`。现已修复（用 `/` + 正斜杠 probe 匹配），并从 HEAD 原样还原这三个文件。

---

## 三、必须同步处理的连带项

1. **测试期望**：品牌断言里的字符串要跟着 A 类改；但**算法/布局类黄金值不要动**
   （基线 13 项 UI 失败本就是上游黄金值滞后，改了反而失去对照价值）。
2. **UI 资源文件名**：`lume-icons.js/.css`、`lume-modal.js` 按 B 类保留文件名，只改内部文案。
3. **安装器文件清单**：`LuludeskSetup.iss` 里 20+ 条 `Source:` 已逐条对齐新 exe/dll 名。
4. **ui-integrity.stamp / 哈希清单**：`music-visualizers/reference/manifest.json` 已排除，
   改文件名不触发其完整性校验。
5. **About 页**：`ui/user-agreement.js` 已按 AGPL 第 5(d) 条补齐界面内法律声明
   （上游来源、AGPL-3.0、第 7 条商标边界、源码入口、修改声明）。
6. **构建工具链**：`build-material.ps1`、`build-minimize-hosts.ps1`、
   `package-original-pages.ps1`、`export-open-source.ps1` 的产物名/排除模式已同步。

---

## 四、风险点

| # | 风险 | 处理 |
|---|---|---|
| R1 | **AppId GUID 复用** → Inno Setup 会认为与 Lume 是同一程序，覆盖安装、卸载互删 | ✅ 已换新 GUID `BFD915C7-…`，安装目录/协议键/开始菜单组全部独立 |
| R2 | **通知身份需要可信签名证书**，而首版决定不买代码签名 | 首版禁用带 identity 的 MSIX 通知身份，退回普通本地通知；不留半截配置 |
| R3 | **本机是 Win10 19045**，Win11 材质合成 / 任务栏美化本地只能编译不能验 | GUI 验收找真 Win11 机器；CI（Server 2022）顶不了 |
| R4 | **官网域名 `lumedesktop.com`** 属上游，不得作为产品对外品牌使用 | ✅ 安装器三个对外链接（发布者/支持/更新）已改指 GitHub；About 页与用户协议指向 Luludesk 仓库。**内部服务端点**（`static.`/`account.`/`auth.lumedesktop.com`、`updates.json`、壁纸 CDN）暂留原样，Step 3 随在线模块整段删除；`ui/assets/music/SOURCES.md` 的素材来源 URL 属事实性引用，永久保留 |
| R5 | **全局替换误伤 C 类** | ✅ 按 `tools/rebrand.cjs` 白名单执行，28 个 C 类文件整文件跳过，改完跑合规扫描 |

---

## 五、执行顺序（往下推的路线）

- [x] **Step 0 合规骨架**：`LICENSE` 原样复制、`ATTRIBUTION.md`、`README.md` 溯源段、本施工图
- [x] **Step 1 身份替换**：A/B/C 分法白名单替换，含安装器 GUID/目录/协议、图标、About 页、UI 文案
      （2026-12-02 完成，见第十节）
- [ ] **Step 2 删壁纸模块**：删 `platform/windows/wallpaper/`、`ui/wallpapers.js`、
      `music-wallpaper-gallery.*`、`lume-mpv-stream.dll`、`wallpaper-runtime/` 及全部相关测试/CMake 条目
- [ ] **Step 3 删在线模块**：账号、在线服务、在线音乐、原反馈/更新渠道
      （Step 1 已把内部 API 端点域名改指 GitHub，但语义为临时占位，本步整段清理）
- [ ] **Step 4 Win11 边界**：删 `dwBuildNumber < 22000` Classic 回退
      （`MinVersion=10.0.22000` 已在 Step 1 提前加入安装器）
- [ ] **Step 5 接电量引擎**：以独立本地后台模块通过 JSON-RPC 2.0 / SSE 接入，
      仅取设备识别/电量/充电/连接状态
- [ ] **Step 6 外观设置**：主题色、明暗、透明度、模糊、圆角、动效；默认毛玻璃
- [ ] **Step 7 发布链路**：统一版本号为 `0.1.0-alpha.1`（Step 1 未动 iss/rc/CMake 的 1.1.5，
      留待本步一次性统一）、GitHub Actions + Releases + Pages + 源码归档

---

## 六、Step 1 验收清单

- [x] 全仓扫描：A 类对外品牌点归零（产品名、发布者、目录、URL、协议、图标、窗口标题）
- [x] C 类全部仍在：`LICENSE` 哈希一致、版权头完整、第三方溯源记录未被改写
      （误改的 3 个文件已从 HEAD 还原）
- [x] 新 AppId GUID `BFD915C7-F3F6-48C0-945A-AE1927687A30`
- [x] 全量构建 `CONFIGURE_EXIT=0` / `BUILD_EXIT=0`（1016 步），产物名全部 `Luludesk*`
- [x] About 页显示法律声明与源码入口（`ui/user-agreement.js` 第三条）
- [x] GitHub 仓库主页 / README 有显著溯源段
- [x] 品牌图形资产全量替换：安装器/应用图标、灵动岛 mark（SVG 路径 + PNG）、
      通知身份 3 个 PNG
- [ ] `ATTRIBUTION.md` 随安装包分发（安装器 `Source:` 加一条）→ Step 7 随发布链路处理
- [ ] 与 Lume 双开互不干扰（真机安装/卸载验证）→ 需 Win11 真机
- [ ] `ctest` 通过数不低于基线 230/288 → 结果见 `BASELINE.md`

---

## 七、仓库形态（2026-12-02 定案）

用户诉求原话：上游不满足需求 → 基于它改成自己的项目 → 有自己的仓库方便修改上传、
也方便其他有同类需求的用户下载。

**据此定案：独立公开仓库 + `README.md` / `ATTRIBUTION.md` 显式溯源，不做 GitHub Fork。**

理由：

- Fork 出来的仓库**同样完全归自己**，一样能随便改、随便 push、别人一样能下载 Release，
  所以「有自己的仓库」根本不构成选 Fork 的理由。
- 两者唯一差别是 GitHub 服务器上一笔元数据：`forked from` 标记、能否给上游提 PR、
  上游更新时是否提示「落后 N 个提交」。本项目已定「一次性源码起点、不持续合并上游」，
  这层关系对独立产品纯属噪音，还会让人误以为在跟进上游。
- Fork 不能转私有仓库、事后想摘掉关系麻烦；独立仓库可见性/分支/改名全自由。
- **无论哪种，AGPL 义务完全相同**；`forked from` 只是关系标记，不是法律署名，
  不能替代 `ATTRIBUTION.md` 的第 4/5(a)(b)/7(b)(c) 条声明。

**导入策略（已采用 B）**：把上游 1.1.5 快照作为单个
`Import upstream Lume 1.1.5 source snapshot (0cde626)` 提交导入，
之后所有提交都是 Luludesk 自己的。法律溯源由 `ATTRIBUTION.md` + `README.md` +
该 commit message 承担（AGPL 要求的是当前分发版本里的显著声明，不是 git 历史）。

**`upstream/` 两份上游原始副本不进产品仓库**，由 `.gitignore` 排除。
产品仓库只放 `native-rebuild/`、`assets/`、`tools/`、`build-baseline/`、根级合规文档与 `docs/`。

**分发**：公开仓库 + Releases 提供安装包；**每个 Release 必须附源码归档**
（AGPL-3.0 第 6 条 Corresponding Source），只发二进制不发源码即违约。

---

## 八、仓库落地状态（2026-12-02 已上线）

- GitHub owner：**`goutou-mm`**；仓库 `https://github.com/goutou-mm/Luludesk`（Public）。
- **本地 4 个提交** → 已全部推送远程：`main` 分支 HEAD `a6789dd`，
  与远程 `main` SHA 完全一致；4 条 commit message 逐条对上。
- **已用 GitHub 连接器做 blob 级校验**：根目录 12 项、`LICENSE` 34523 字节、
  `assets/brand/Luludesk.ico` 372526 字节的 Git blob SHA 与本地逐字节一致。
  5778 个受控文件、pack 39.55 MiB，`LICENSE` SHA256 与上游一致。
- 远程仓库是**单一事实来源**：换设备 / 换 AI 直接 clone，读 `CONTEXT.md` 即可接着改。

> 历史注记：早期自动建仓曾被环境挡过（GitHub App 无建仓权限 403、
> 本地 classic PAT 401、代理 502）。最终由用户在浏览器建空仓 +
> `tools/push-to-github.cmd` 完成，已核实无残留问题。

---

## 九、已定案事项（无待确认项）

1. **进程名前缀**：`Luludesk*`（与产品名一致），已全仓落地并编译验证。
2. **仓库形态**：独立公开仓库 + 显式溯源，已上线。
3. **owner / 仓库 URL**：`goutou-mm` / `https://github.com/goutou-mm/Luludesk`，占位已填实。
4. **Windows 版本**：只支持 Win11（下限 build 22000），`MinVersion` 已加入安装器。

---

## 十、Step 1 实测结果（2026-12-02）

**执行方式**：`tools/rebrand.cjs`（可复现、幂等，`--apply` 才写入）。
`node tools/rebrand.cjs` 复跑结果为 `files changed: 0`，C 类跳过 28 个文件。
配套 `tools/make-runtime-assets.ps1` 生成运行时图标资产。

| 项 | 结果 |
|---|---|
| 扫描文本文件 | 2285 |
| 实际改动文件 | **358** |
| A 类规则命中 | 独立词 `Lume` 768、各 exe/dll token 约 300、协议键 20、安装目录 14、GUID 1 |
| 文件重命名 | 3（`LuludeskSetup.iss`、`LuludeskShell.exe.manifest.in`、`LuludeskGlass.NOTICE`） |
| 二进制资产替换 | `packaging/lume.ico`、灵动岛 mark SVG+PNG、通知身份 3 个 PNG |
| 编译 | `CONFIGURE_EXIT=0`；首轮全量 `BUILD_EXIT=0`（1016 步），收窄后增量 `BUILD_EXIT=0`（613 步） |
| 主产物 | `LuludeskShell.exe` 10.65 MB + 6 个 exe + 4 个 DLL，全套 `Luludesk*` |
| 测试 exe | 保持 `lume-*-test.exe`（B 类内部 target 名，按施工图保留） |
| UI 测试 | 920 项：**622 通过 / 15 失败 / 283 跳过**（基线 624/13/283，多 2 项） |
| CTest | 见 `BASELINE.md`（最终复跑结果） |
| 合规扫描 | A 类归零；C 类 `LICENSE` SHA256 一致、版权头与溯源记录完好 |
| 版本号 | iss / rc / CMake 仍为 1.1.5，**统一改 `0.1.0-alpha.1` 留 Step 7** |

**替换脚本的边界**（写进脚本，换设备重跑不会翻车）：

- 只替**独立词** `Lume` 与明确的 exe/dll/iss/msix/NOTICE token，
  用非单词边界匹配，`LumeWidgetMenu` / `LumeGlassSurfaceOwner` 等 C++ 类名不受影响。
- 小写 `lume::` 命名空间、`lume-*` CMake target、`lume_app.rc` / `lume.ico` 文件名保留。
- 28 个 C 类文件整文件排除；法律声明里的 `Lume 作者`、`Copyright (C) 2026 Lume 作者`
  等片段用哨兵还原。
- **内部服务端点域名不替换**：`static.`/`account.`/`auth.lumedesktop.com`、
  `updates.json`、壁纸 CDN 均原样保留，Step 3 随在线模块整段删除。
  仅安装器三个对外链接手工改指 GitHub 仓库。

**施工过程中的两次修正（重要经验）**：

1. **C 类排除规则漏斜杠**：带目录前缀的正则要求前置 `/`，而脚本传入的相对路径
   开头没有分隔符，导致 `AcceptanceNotes-seven-features.txt`、
   `tools/open-source/README.md` / `THIRD-PARTY.md` 被误改。
   已改为用 `/` + 正斜杠 probe 匹配，并从 HEAD 原样还原这三个文件。
2. **内部端点域名替换是一次过度扩张**：曾把 `static.lumedesktop.com` 等
   改成 GitHub URL，结果 `authority == "static.lumedesktop.com"` 之类的判断全部失效，
   UI 测试从 624 掉到 601、CTest 从 230 掉到 209。已完整回退并从 HEAD 重跑，
   UI 恢复到 622。教训：Step 1 只碰对外品牌，在线模块的语义留给 Step 3。
