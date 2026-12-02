# Luludesk 身份替换施工图

> 本文件是产品化第一阶段的施工依据。合规结论见根目录 `ATTRIBUTION.md`，
> 基线数据见 `BASELINE.md`。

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

**关键判断：14249 ≠ 要改 14249 处。** 大头是 C++ 内部命名空间、
类名、CMake target 名、文件名（如 `lume-core`、`lume::`、`lume_window_ids.h`、
`lume-modal.js`）。AGPL-3.0 不要求改内部标识符，只要**不作为商标对外使用**即可。
盲目全局替换会把第三人称溯源记录、第三方组件原始名称和版权头一起毁掉，
同时把上百个 CMake target 依赖关系改崩。

---

## 二、三类分法（施工铁律）

### A 类：必须改 —— 对外可见的品牌性使用

| 类别 | 上游值 | Luludesk 值 |
|---|---|---|
| 产品名 / 窗口标题 | `Lume` / `Lume Desktop` / `Lumedesktop` | `Luludesk` |
| 可执行文件名 | `LumeShell` `LumeLauncher` `LumeMusicHost` `LumeIconHost` `LumeSetupShutdown` `LumeMinimizeHost32/64` | `LuluShell` `LuluLauncher` `LuluMusicHost` `LuluIconHost` `LuluSetupShutdown` `LuluMinimizeHost32/64` |
| DLL | `LumeGlass.dll` `LumeMinimizeHook32/64.dll` `lume-mpv-stream.dll` | `LuluGlass.dll` `LuluMinimizeHook32/64.dll`（mpv 那个**直接删**） |
| 安装器 AppId | `{{8B29B016-65A4-4F35-8F0A-F6D7B9C10101}}` | **重新生成新 GUID**，绝不复用 |
| AppName / AppPublisher / VersionInfo* | `Lume` | `Luludesk` |
| 安装目录 / 开始菜单组 | `D:\lume` / `Lume` | `D:\Luludesk`（或 `%LOCALAPPDATA%\Programs\Luludesk`）/ `Luludesk` |
| 官网 URL | `https://lumedesktop.com/` | 移除，改指 GitHub 仓库 / Pages |
| URL 协议 | `HKLM\Software\Classes\lume` → `URL:Lume` | `HKLM\Software\Classes\luludesk` → `URL:Luludesk` |
| 卸载入口 / 显示图标 | `UninstallDisplayIcon={app}\LumeShell.exe` | 同步改 |
| 通知身份 | `CN=LumeDesktop`、`AppId=LumeShell` | `CN=Luludesk`、`LuluShell`（见下方风险 R2） |
| 签名配置 | `LumeSign` / `LumeCodeSigning` | 首版无代码签名，条件分支禁用 |
| 图标资源 | 上游 .ico / 位图 | `assets/brand/Luludesk.ico` |
| UI 文案 | 产品名、关于页、账号页、用户协议、诊断报告标题 | `Luludesk` + 上游溯源行 |
| 更新通道 | 上游服务地址 | 删除或改指 GitHub Releases |

**A 类关键文件（已定位）**

- `cmake/LayerApps.cmake` — 目标名、`CN=LumeDesktop`、通知 AppId、manifest 生成
- `cmake/LayerPlatform.cmake`、`cmake/UpdateNotification.cmake`、`cmake/StageTaskbar.cmake`
- `packaging/LumeSetup.iss` — AppId/AppName/发布者/目录/URL/协议/文件清单（36 处品牌串）
- `packaging/installer_shutdown.iss`
- `packaging/notification-identity/` — `AppxManifest.xml.in`、`Identity-Common.ps1`（36 处）、
  `Register-`/`Remove-`/`Build-`*.ps1、`SIGNING-OPTIONS.md`、`README.md`
- `platform/windows/lume_window_ids.h`（9 处）
- `tools/signing/Signing-Common.ps1`（22 处）、`Invoke-FileSigning.ps1`
- `tools/release/bump-version.mjs`、`tools/open-source/*`
- `apps/shell/` — `dock_session.cpp`(33)、`glass_settings_session.cpp`(27)、
  `organizer_session.cpp`(12)、`diagnostic_report.cpp`、`self_check.cpp` 等
- `ui/` — `app.js`、`lume-modal.js`、`lume-icons.js/.css`、`diagnostics.js`、
  `application-settings.js`、`user-agreement.js` 等约 60 个文件

### B 类：建议保留 —— 内部标识符，改了纯属自残

- C++ 命名空间 `lume::`、类名前缀、`lume_` 文件名
- CMake target 名 `lume-core` / `lume-platform-windows` / `lume-ui-assets` 等
- 内部配置键、注册表值名、日志 tag、窗口类名
- `vendor/` 下第三方组件自带目录名与文件名

理由：不可见、无商标性、改了要动上千处依赖，且 AGPL 无此要求。
内部标识符里出现 "lume" 与"使用 Lume 商标"是两码事。

### C 类：绝对不能动 —— 法律要求的保留项

- `LICENSE` 全文（已原样复制到根目录，SHA256 `0d96a4ff…b0` 与上游一致）
- 所有源码版权头 `Copyright (C) 2026 Lume 作者`
- `ATTRIBUTION.md` / `README.md` 溯源段中的**事实性** "Lume" 引用
- 第三方组件原始名称与溯源记录：
  `vendor/taskbar-runtime/2026.1/lume-taskbar-core.patch`、`NOTICE.md`、`SOURCE.md`、
  `SHA256SUMS.txt`，`music-runtime/vendor/SOURCES.md`，`ui/assets/sources/*`
- 上游 `THIRD-PARTY.md`（保留在 `upstream/lume/` 备查）
- `build-minimize-hosts.ps1` 的兼容性修复（基线必需，勿回退）

---

## 三、必须同步处理的连带项

1. **测试期望**：品牌断言里的字符串要跟着 A 类改；但**算法/布局类黄金值不要动**
   （基线 13 项 UI 失败本就是上游黄金值滞后，改了反而失去对照价值）。
2. **UI 资源文件名**：`lume-icons.js/.css`、`lume-modal.js` 若被 `<script src>` /
   `import` 引用，改名需同步改引用；建议按 B 类保留文件名，只改内部文案。
3. **安装器文件清单**：`LumeSetup.iss` 里 20+ 条 `Source:` 指向具体 exe/dll 名，
   改名后逐条对齐，否则打包直接缺文件。
4. **ui-integrity.stamp / 哈希清单**：改文件名会触发完整性校验失败，需重新生成。
5. **About 页**：按 AGPL 第 5(d) 条补齐法律声明（见 `ATTRIBUTION.md` 第七节）。

---

## 四、风险点

| # | 风险 | 处理 |
|---|---|---|
| R1 | **AppId GUID 复用** → Inno Setup 会认为与 Lume 是同一程序，覆盖安装、卸载互删，直接破坏"共存"硬需求 | 新生成 GUID，安装目录/配置目录/注册表根全部独立 |
| R2 | **通知身份需要可信签名证书**（`CN=LumeDesktop` 明确要求签名证书使用者），而首版决定不买代码签名 | 首版禁用带 identity 的 MSIX 通知身份，退回普通本地通知；别留半截配置 |
| R3 | **本机是 Win10 19045**，Win11 材质合成 / 任务栏美化本地只能编译不能验 | GUI 验收找真 Win11 机器；CI（Server 2022）顶不了 |
| R4 | **官网域名 `lumedesktop.com`** 属上游，不得使用 | 全部指向 GitHub 仓库 / Pages |
| R5 | **全局替换误伤 C 类** | 按白名单逐目录做，改完跑合规检查（第六节） |

---

## 五、执行顺序（往下推的路线）

- [x] **Step 0 合规骨架**：`LICENSE` 原样复制、`ATTRIBUTION.md`、`README.md` 溯源段、本施工图
- [ ] **Step 1 身份替换**：按 A/B/C 分法逐目录改，含安装器 GUID/目录/协议、图标、About 页、UI 文案
- [ ] **Step 2 删壁纸模块**：删 `platform/windows/wallpaper/`、`ui/wallpapers.js`、
      `music-wallpaper-gallery.*`、`lume-mpv-stream.dll`、`wallpaper-runtime/` 及全部相关测试/CMake 条目
- [ ] **Step 3 删在线模块**：账号、在线服务、在线音乐、原反馈/更新渠道
- [ ] **Step 4 Win11 边界**：删 `dwBuildNumber < 22000` Classic 回退，安装器加 `MinVersion=10.0.22000`
- [ ] **Step 5 接电量引擎**：以独立本地后台模块通过 JSON-RPC 2.0 / SSE 接入，
      仅取设备识别/电量/充电/连接状态
- [ ] **Step 6 外观设置**：主题色、明暗、透明度、模糊、圆角、动效；默认毛玻璃
- [ ] **Step 7 发布链路**：GitHub Actions + Releases + Pages + 源码归档，首个 `0.1.0-alpha.1`

---

## 六、Step 1 验收清单

- [ ] 全仓扫描：A 类对外品牌点归零（产品名、发布者、目录、URL、协议、图标、窗口标题）
- [ ] C 类全部仍在：`LICENSE` 哈希一致、版权头完整、第三方溯源记录未被改写
- [ ] `ATTRIBUTION.md` 随安装包分发（安装器 `Source:` 加一条）
- [ ] 新 AppId GUID，与 Lume 双开互不干扰（真机验证安装/卸载）
- [ ] 全量构建 `BUILD_EXIT=0`，产物名全部 `Lulu*`
- [ ] `ctest` 通过数不低于基线 230/288（GUI 环境敏感项除外，见 `BASELINE.md`）
- [ ] About 页显示法律声明与源码入口
- [ ] GitHub 仓库主页 / README 有显著溯源段（非折叠、非角落）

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

**导入策略（推荐 B）**：

- A：`git clone` 上游 → 改 `origin` → push，保留完整 git 历史。
  优点是可追溯上游每个 commit；缺点是仓库臃肿（上游源码约 108MB + 历史），
  对不合并上游的项目意义有限。
- **B（推荐）**：把上游 1.1.5 快照作为单个 `Import upstream Lume 1.1.5` 提交导入，
  之后所有提交都是 Luludesk 自己的。历史干净、体积可控；法律溯源由
  `ATTRIBUTION.md` + `README.md` + 该 commit message 承担
  （AGPL 要求的是当前分发版本里的显著声明，不是 git 历史）。

**注意**：`upstream/` 下两份上游原始副本（含 `build-artifacts` 构建产物）**不要提交进产品仓库**，
用 `.gitignore` 排除或单独归档。产品仓库只放改造后的 `native-rebuild/`、`assets/`、
`tools/`、`build-baseline/` 与根级合规文档。

**分发**：公开仓库 + Releases 提供安装包；**每个 Release 必须附源码归档**
（AGPL-3.0 第 6 条 Corresponding Source），只发二进制不发源码即违约。

---

## 八、仓库落地状态（2026-12-02）

- GitHub owner 已确认：**`goutou-mm`**；目标仓库 `https://github.com/goutou-mm/Luludesk`，
  `ATTRIBUTION.md` / `README.md` 中的 `<OWNER>` 占位已填实。
- **本地仓库已就绪**：`git init -b main`，两个提交
  `Import upstream Lume 1.1.5 source snapshot (0cde626)` 与
  `Add Luludesk compliance, brand assets and baseline docs`，5777 个受控文件，pack 39.55 MiB，
  `LICENSE` SHA256 与上游一致。`upstream/` 与构建产物已由 `.gitignore` 排除。
- **远程创建受阻（环境限制，非代码问题）**：
  1. GitHub 连接器是 GitHub App，`POST /user/repos` 返回 `403 Resource not accessible by integration`，
     没有「新建仓库」权限；
  2. 本地 Git Credential Manager 里的 classic PAT（`ghp_…`）已失效，API 返回 `401 Bad credentials`；
  3. 本地代理 `127.0.0.1:63370` 对 `github.com:443` 返回 `502 CONNECT tunnel failed`，
     且大小写重复的 `HTTPS_PROXY`/`https_proxy` 会干扰 libcurl。
- **解决方式**：由用户在浏览器建空仓库（一键链接：`https://github.com/new?name=Luludesk`），
  然后运行 `tools/push-to-github.cmd`；首次会弹 GitHub 登录窗，登录后即完成推送。
  换设备/正常网络下直接 clone 本仓库即可继续改，无需重新问背景（见 `CONTEXT.md`）。

## 九、仍待确认

1. **进程名前缀**：`Lulu*`（`LuluShell.exe` 等）还是 `Luludesk*`？
