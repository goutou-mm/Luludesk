# 换设备 / 换 AI 交接文档

clone 本仓库后按下面顺序读，就能直接接着改，不用把背景重新问一遍。

---

## 30 秒版

- 产品：**Luludesk**，支持按功能运行的 **Windows 10 22H2 / Windows 11**（安装下限 build 19045），x64，独立公开运营
- 来源：**Lume / Lumedesktop 1.1.5** 的**一次性源码快照**（`0cde626d00cde7c924d6947496ff1a226c0ad42b`），
  **不持续合并上游更新**
- 许可：**AGPL-3.0**。上游按第 7 条 e) 保留商标 → 必须使用自有名称与图标，
  **改名是分发前提，不是可选项**
- 合规文件：`LICENSE`（原样）、`ATTRIBUTION.md`（**必读第 4 节**）、`THIRD-PARTY.md`
- 当前阶段：两个上游项目的固定版本已拉取、编译、测试完基线；
  **Step 1 身份替换已完成**（2026-12-02：A 类对外品牌归零、C 类法律记录完好、
  新 AppId GUID、全套品牌图标、About 页法律声明、全量 + 增量编译均 `BUILD_EXIT=0`、
  产物全部 `Luludesk*`、UI 测试 622/920 通过）。Step 1 提交 `cc30bd0`
  已推送并经 GitHub 连接器复核，远程 `main` 与本地一致。
  施工脚本 `tools/rebrand.cjs` 幂等可复跑；**内部在线端点域名未改，留 Step 3 整段删**。
  **Step 2 删壁纸模块进行中**：打包脚本已移除桌面壁纸播放器载荷及专用验收参数，
  本机验收改用 `-LocalAcceptance`。主程序已停用桌面壁纸会话，首页改为桌面美化目录。
  启动自检、新诊断报告和通用设置已移除壁纸专用入口。音乐页默认打开本地曲库，
  主程序已断开在线曲库与音乐平台账号会话，安装包已移除其 Node 运行时。Folia 本地音乐宿主保留。
  Windows 10 已完成原生构建，原生全套测试 243/288 通过，45 项仍需分类复核。
  本地验收安装包可编译、解包并启动 WebView2 首页。已在 Windows 10 22H2 实测安装、主窗口响应、同版本不同构建覆盖安装和运行中卸载。卸载器先调用安装目录内的退出工具，再删除程序文件。
  Win11 安装、升级、卸载和桌面效果验收待补。应用已断开旧账号会话、更新检查和通知；遗留源码和界面仍需清理。
  施工图见 `build-baseline/IDENTITY-MAP.md` 第十一节
  （已定稿：98 个路径、CMake 深度耦合、Folia hifi mpv **必须保留**、
  `ATTRIBUTION.md` 存在早于代码的「已移除」预先声明需复核）。

---

## Win11 本机验收（2026-12-04）

在 Windows 11 Pro x64 build 26300、125% 显示缩放下，用 VS 2022 17.14 和 SDK 26100 完成 Release 构建。Git 基线为 17864bf1，验收包包含本地工作区改动。

- 全量 CTest 首轮 251/287 通过；之后按失败项修复并单独验证了任务栏载荷清单换行、自启动路径大小写测试和材质测试的 DPI 设置。完整结果在本机 build-artifacts/native-rebuild/win11-ctest.xml。
- 解包后的 WebView2 首页首帧、圆角检查通过。本地 Quick 验收包在 build-artifacts/win11-installer/。最终打包实际运行 5 项、复用 22 项、跳过 88 项。组件层级压力测试曾在解包环境失败，重试通过，仍需检查偶发的组件与玻璃层顺序。
- 安装、覆盖升级、运行中卸载仍待在 Win11 真机验证。

## 按顺序读

1. `README.md` — 产品定位、系统要求、首版范围
2. `ATTRIBUTION.md` — 合规红线、上游溯源、显著修改声明、第三方清单、About 页要求
3. `build-baseline/IDENTITY-MAP.md` — **当前施工图**：A/B/C 三类分法、关键文件、5 个风险、验收清单
4. `build-baseline/BASELINE.md` — 两个上游项目的固定版本、编译结果、测试基线、环境坑
5. `docs/project-memory/MEMORY.md` — 产品决策长期记录
6. `BUILDING.md` — 构建说明

---

## 硬约束（别推翻）

- 对外品牌一律 **Luludesk**；版权头 `Copyright (C) 2026 Lume 作者`、`LICENSE` 全文、
  第三方组件原始名称、溯源段里的事实性 "Lume" 引用**必须保留**（C 类）
- 内部标识符（`lume::` 命名空间、CMake target、`lume_*` 文件名）**建议保留**，别全局替换
- **AppId GUID 必须新生成**，否则与 Lume 装同一台机器会互相覆盖/卸载
- 首版不买域名、不买代码签名，0 元 GitHub 基础设施
- **每个 Release 必须附完整源码归档**（AGPL-3.0 第 6 条 Corresponding Source）
- 开发机是 **Windows 10 19045**：材质合成、DWM 玻璃、任务栏美化本地只能编译不能验，
  GUI 验收需真 Win11 机器；CI（Server 2022）也顶不了
- 上游 `v1.1.5` 与 `v1.1.4` 标签指向同一提交，**不代表 1.1.5 源码**，别拿标签当基线

---

## 编译环境配方（缺一步就报错）

见 `BASELINE.md` 第四节。顺序固定：

1. 清掉 `HTTPS_PROXY` / `https_proxy` 等大小写重复的代理变量
   （否则 `Enter-VsDevShell` 因 .NET 大小写不敏感字典直接抛异常）
2. `Import-Module Microsoft.VisualStudio.DevShell.dll` → `Enter-VsDevShell -arch=x64`
3. 手动补 Windows SDK 的 `bin` 到 `PATH`，`um`/`ucrt` 到 `LIB`，
   `ucrt`/`um`/`shared`/`winrt`/`cppwinrt` 到 `INCLUDE`
4. 用绝对路径 `cmake.exe` 构建

否则会依次撞上 `CMAKE_MT-NOTFOUND`、`LNK1104 kernel32.lib`、 `C1083 wrl/client.h`。
源码目录必须短（现为 `native-rebuild/` 层级），否则触发 250 字符对象路径上限告警。

---

## 仓库约定

- `upstream/` 与 `build-artifacts/` **不进仓库**（见 `.gitignore`）；
  来源、归档 SHA256 与复现方式记在 `BASELINE.md`
- 首个提交 `Import upstream Lume 1.1.5 source snapshot` 是**上游原样**，
  之后的提交才是 Luludesk 自己的改动 —— 方便一眼分清"哪些是我改的"
- 主分支 `main`，远程 `https://github.com/goutou-mm/Luludesk`
- 一键推送脚本 `tools/push-to-github.cmd`（首次会弹 GitHub 登录窗）
- 推送报 `OpenSSL unexpected eof` / 代理 `502 CONNECT tunnel failed` 时，
  先用 `api.github.com/user` 确认凭据有效（返回 200 即没问题），
  保持 `git -c http.version=HTTP/1.1` 通道**原样重试**即可；
  这是代理波动，不要改认证方式、更不要用 MCP 逐文件硬推
- `docs/upstream-README.md`、`docs/upstream-THIRD-PARTY.md`、
  `docs/UPSTREAM-SOURCE-REVISION.txt` 是上游原文备份，法律溯源用，**不要删**
- 品牌资产在 `assets/brand/`，生成脚本 `tools/make-brand-icon.ps1`；
  **ICO 必须是 DIB 帧**，改回 PNG 帧会让 `Icon.ToBitmap()` 抛异常
