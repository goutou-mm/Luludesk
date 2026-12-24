# 构建说明（Luludesk）

## 在不同电脑上发布

1. 修改版本号，运行 `node --test native-rebuild/ui/tests/version-consistency.test.js`。在 `native-rebuild/releases/<版本号>.md` 写中文更新说明并提交到 main。
2. 从 GitHub Actions 选择 Luludesk release，分支选 main。也可以使用 `gh workflow run release.yml --ref main -f publish=false`。默认生成草稿，可下载到真实 Windows 桌面验证。云端构建不运行依赖交互桌面的首屏与安装测试。
3. 在草稿检查版本、提交、说明、完整包、源码、files.json 和 update.json。上版文件索引兼容时还有差分包。用 `gh release edit v<版本号> --draft=false --latest` 发布已验证草稿。正式发布后续版本也可用 publish=true 在附件校验后自动发布。

签名仅在 GitHub 的 release-signing 环境执行。密钥 LULUDESK_SIGNING_PKCS8 只用于签署更新清单，公钥在 native-rebuild/apps/updater/manifest-public.xml。保护 main 的写权限及发布脚本。不要删除或覆盖环境密钥，GitHub 不提供私钥明文导出。换钥前应先发布能信任新密钥的过渡版本。

仅 1.5.1 需要旧设备为草稿追加签名。下载草稿附件，在旧机用 PowerShell 7 运行 `./native-rebuild/tools/sign-update.ps1 -Directory <附件目录> -Bridge150`，替换草稿 update.json，再用 1.5.0 更新器验证后发布。跳过此版本的 1.5.0 用户需手动覆盖安装一次。

> 本文件沿用上游 Lume 1.1.5 的 `BUILDING.md` 工具链要求原文，上游原文备份在
> `docs/upstream-README.md` 与 `build-baseline/BASELINE.md`。
>
> **Luludesk 差异**：支持 **Windows 10 22H2 / Windows 11 x64**，
> 安装器最低要求 build 19045。材质和任务栏效果按系统能力启用。
> 完整编译环境配方（代理变量清理、SDK `PATH`/`LIB`/`INCLUDE` 补齐、
> 32 位最小化宿主构建脚本修复）与已知环境敏感测试见
> `CONTEXT.md` 和 `build-baseline/BASELINE.md`。

---

只支持在 Windows x64 上构建，产物是 x64 程序。以下版本是官方构建实际使用的版本；更新的版本通常也可以，
但不保证与官方安装包逐字节一致。

## 1. 环境

| 工具 | 官方构建版本 | 说明 |
|---|---|---|
| Windows | 10 / 11 x64 | |
| Visual Studio 2022 Build Tools | MSVC 14.44（cl 19.44.35227） | 安装“使用 C++ 的桌面开发”工作负载，包括 MSVC x64/x86 生成工具、Windows SDK、C++ CMake 工具 |
| Windows SDK | 10.0.26100.0 | 需包含 C++/WinRT 头文件（`cppwinrt/winrt/Windows.Graphics.Capture.h`），材质模块要用 |
| CMake | 3.25 或更高（官方用 4.3.2） | |
| Ninja | 1.13.2 | 或使用 Build Tools 自带的 Ninja |
| PowerShell | Windows PowerShell 5.1 或 PowerShell 7 | 构建材质 DLL、打包脚本 |
| Node.js | 24.x（官方用 24.15.0） | 只用于运行界面测试和重新生成音乐特效包（可选） |
| Inno Setup | 6.x | 只用于生成安装程序（可选） |
| innounp | 任意版本 | 打包脚本用它解开安装包做校验（可选） |

首次配置时 CMake 会从 nuget.org 下载固定版本的 WebView2 SDK（1.0.2903.40，校验 SHA-256），
需要能访问网络；下载后缓存在 `build-artifacts/dependencies/`。如果代理或防火墙导致下载失败
（例如报 `SSL peer certificate ... was not OK`），可以手动下载
`https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg`，
改名为 `sdk.zip` 放到 `build-artifacts/dependencies/webview2-1.0.2903.40/`，CMake 会校验它的 SHA-256。
客户端界面使用的第三方源码与资源随仓库提供。

## 2. 编译

在 “x64 Native Tools Command Prompt for VS 2022”（或先运行 `vcvars64.bat`）里，进入本仓库根目录：

```bat
chcp 65001
cd native-rebuild
cmake --preset windows-release
cmake --build --preset windows-release
```

`chcp 65001` 让 Ninja 正确识别中文系统下编译器的依赖输出，建议保留。

产物在 `build-artifacts/native-rebuild/release/`（与 `native-rebuild/` 同级）。主要文件：

- `LuludeskShell.exe`：主程序；`LuludeskLauncher.exe`：启动器
- `LuludeskMusicHost.exe`、`LuludeskIconHost.exe`、`LuludeskMinimizeHost*.exe`：辅助进程
- `LuludeskGlass.dll`：材质
- `ui/`：界面网页资源；`taskbar-runtime/`：任务栏核心

直接运行 `LuludeskShell.exe` 即可启动。

## 3. 测试

```bat
ctest --preset windows-release
```

界面测试（在 `native-rebuild/ui/` 下）：

```bat
node --test tests/*.test.js
```

部分测试依赖桌面环境（真实窗口、显卡、Edge），在无桌面的环境中会失败或跳过。

## 4. 生成安装程序（可选）

本地音乐由原生 LuludeskMusicHost 播放。安装包已移除四个平台的在线适配器运行库及下载清单。

需要 Inno Setup 6 和 innounp。默认在 `%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe` 和 WinGet 的 innounp 位置查找，
也可以用环境变量 `LUME_ISCC`、`LUME_INNOUNP` 指定。使用 `-LocalAcceptance` 可生成本机验收包，通知身份注册需要另行提供受信签名的 MSIX。

打包脚本要求源码在一个干净的 git 工作区里（它记录源码提交号）。从已克隆的仓库根目录运行：

```bat
cd native-rebuild
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\scripts\package-original-pages.ps1 ^
  -LocalAcceptance -VerificationMode Quick -OutputDirectory <输出目录>
```

## 5. 重新生成音乐特效包（可选）

`native-rebuild/ui/music-visualizers/vendor/`、`ui/music-effects/reference/` 等目录里的 `.js`
是由同目录 `source/` 下的原始源码用 esbuild 0.25.12 生成的，生成脚本在 `native-rebuild/ui/tools/`。
直接使用已生成的文件即可构建；要修改特效时：

```bat
set LUME_ESBUILD_PATH=<esbuild 0.25.12 的 node_modules/esbuild 目录>
node tools/extract-music-3d.mjs
node tools/extract-music-3d.mjs --check
```

各目录的 `manifest.json` 记录了所有输入和输出的 SHA-256，`--check` 会逐字节核对。

## 6. 目录结构

| 目录 | 内容 |
|---|---|
| `native-rebuild/apps/` | 各程序入口：shell（主程序）、launcher、music-host 等 |
| `native-rebuild/core/` | 与平台无关的模型与逻辑 |
| `native-rebuild/platform/windows/` | Windows 实现：窗口、壁纸、任务栏、组件、材质、音乐协议 |
| `native-rebuild/ui/` | 设置与音乐界面（WebView2 页面，原生 ES 模块，无需打包） |
| `native-rebuild/music-runtime/` | 在线音乐运行库、固定依赖清单与 Folia 适配器源码 |
| `native-rebuild/vendor/` | 随附的第三方代码与运行时 |
| `native-rebuild/tests/` | 单元测试与打包脚本 |
| `native-rebuild/packaging/` | Inno Setup 安装脚本 |
| `native-rebuild/cmake/` | CMake 模块 |
