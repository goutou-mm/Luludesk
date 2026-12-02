# 来源、许可与修改声明

本文件是 Luludesk 的溯源与合规声明，随源码和每一个发行版一同分发。

---

## 一、上游来源

Luludesk 是 [Lume / Lumedesktop](https://github.com/HloongDev/Lumedesktop) 的**修改版（衍生作品）**，
起点为该项目的 **1.1.5 客户端源码快照**。

| 项 | 值 |
|---|---|
| 上游仓库 | `https://github.com/HloongDev/Lumedesktop` |
| 上游版本 | 1.1.5（客户端源码，安装包发布另行进行） |
| 使用的源码快照提交 | `0cde626d00cde7c924d6947496ff1a226c0ad42b`（`chore: publish Lume 1.1.5 source`，2026-11-30T18:32:55Z） |
| 快照内记录的原始源码提交 | `69e0f845e961e98418aa1ef852da5c18a49bacb7` |
| 源码导出时间 | 2026-11-30 20:39:49 +08:00 |
| 归档 SHA256 | `A8A69432F2DE8645110AD9BA9101F45B2E1B7CCBA1942A8926D5A9EF6540CFDC` |
| 原版权声明 | `Copyright (C) 2026 Lume 作者` |
| 上游许可 | AGPL-3.0 + 第 7 条附加的商标保留条款 |

> **标签陷阱（已核实）**：上游 Git 标签 `v1.1.5` 与 `v1.1.4` 指向同一提交
> `6ac25870348604d2d397320685490076f5991130`，并非 1.1.5 源码快照。
> 本产品以上表所列的源码快照提交为准，不使用该标签。

上游是 Luludesk 的**一次性源码起点**。Luludesk 不持续合并上游后续更新，
两者独立运营、各自发布。

---

## 二、显著修改声明（AGPL-3.0 第 5(a) 条）

本作品自 **2026-12-02** 起基于上述快照修改，**不是上游的原始版本**，
与上游作者无关联，也未获得其背书、支持或授权。主要修改：

1. **产品身份全量替换**：名称、图标、窗口标题、可执行文件名、产品 ID（GUID）、
   发布者、安装目录、配置目录、卸载入口、URL 协议名、About 页、通知身份标识。
2. **删除整个壁纸模块**：本地壁纸、在线壁纸、壁纸预览/画廊、`lume-mpv-stream.dll`
   及 mpv 播放运行时。
3. **删除账号与在线服务、在线音乐、原在线反馈/更新渠道**。
4. **集成本地设备电量模块**（见第五节），仅使用设备识别、电量、充电状态、连接状态。
5. **外观设置收敛**为主题色、明暗模式、透明度、模糊强度、圆角、动效强度；
   默认毛玻璃材质，明暗跟随系统；不开放任意 CSS 或完整主题包。
6. **目标平台限定为 Windows 11**（下限 build 22000 / 21H2），
   移除 `dwBuildNumber < 22000` 的 Classic 回退分支，安装器增加 `MinVersion` 校验。
7. **构建脚本兼容性修复**：32 位最小化宿主构建脚本改为多行 `.cmd`，
   修正引号与 `%PATH%` 预展开问题。

**实施进度（2026-12-02）**：上表是产品化路线，**当前已实际完成第 1、7 项，
以及第 6 项中的安装器 `MinVersion=10.0.22000`、About 页第 5(d) 条法律声明、
全部品牌图形资产替换**。第 2 项已移除打包链路中的桌面壁纸播放器载荷，主程序已停用壁纸会话和管理页入口。
新诊断报告已移除壁纸历史数据导出。遗留设置和源码仍待清理。
第 3–5 项及第 6 项剩余部分为后续步骤。
逐项变更与日期以本仓库 Git 提交历史为准，施工与验收记录见
`build-baseline/IDENTITY-MAP.md`、`build-baseline/BASELINE.md`。

---

## 三、许可声明（AGPL-3.0 第 4 / 5(b) / 5(c) 条）

- 本作品**整体**以 **GNU Affero General Public License 第 3 版（AGPL-3.0）** 授权，
  全文见 [`LICENSE`](LICENSE)（与上游 `LICENSE` 逐字节一致，未作修改）。
- 本作品**同时受上游依据第 7 条附加的条件约束**（见第四节）；
  不得以其他许可重新授权本作品整体。
- 源码中全部原有版权声明、许可声明、第三方声明保持完整（"keep intact all notices"）。
- 第三方组件按各自原有许可使用，清单见 [`THIRD-PARTY.md`](THIRD-PARTY.md)。

---

## 四、上游第 7 条附加条款：商标保留（必须遵守）

上游 `README.md` 明确声明：

> AGPL-3.0 第 7 条允许保留商标条款：本授权不包括使用 "Lume" 名称、标志和图标的权利。
> 分发修改版时，请使用你自己的名称和图标。

AGPL-3.0 `LICENSE` 第 7 条 e) 原文：

> e) Declining to grant rights under trademark law for use of some
> trade names, trademarks, or service marks; or

该条属于第 7 条**明确列举允许**的附加条款，不属于同条末段所称
"All **other** non-permissive additional terms" 的 "further restrictions"，
因此**不能**被下游当作可删除的进一步限制而移除；且依第 5(c) 条
"This License will therefore apply, along with any applicable section 7 additional terms,
to the whole of the work"，该条件随作品整体向下游传递。
第 8 条规定，违反本许可的传播或修改行为无效，并**自动终止**本许可下的全部权利。

**据此，Luludesk 的边界是：**

- ❌ **不**以 "Lume" 作为产品名、窗口标题、发布者、图标、安装目录名、进程名、
  产品 ID、URL 协议名、域名，或任何商业/宣传标识；不使用上游的截图、
  宣传语、Logo 与官网域名。
- ✅ 本文件、源码版权头、第三方组件原始名称、上游溯源段中出现的 "Lume" 字样，
  **仅用于事实性标注来源和保留版权声明**，不构成商标性使用，
  也不表示与上游存在合作、授权或从属关系。
- ⚠️ **上游内部服务端点**（`static.`/`account.`/`auth.lumedesktop.com`、
  `updates.json`、壁纸 CDN）目前仍作为在线模块的内部常量留在源码中，
  **不用作产品对外标识**；安装器的发布者 / 支持 / 更新链接已改指 Luludesk 仓库。
  这些在线模块将在 Step 3 整段删除，最终发行版不含它们。
  `ui/assets/music/SOURCES.md` 中记录素材来源的 URL 属事实性引用，永久保留。
- ✅ 本产品使用自有名称 **Luludesk** 与自有图标（白底深墨色 "Lu" 字标，
  见 `assets/brand/`）。
- ✅ **品牌图形资产已全量替换**：安装器与应用图标
  （`native-rebuild/packaging/lume.ico`，文件名作为内部路径保留）、
  灵动岛工具栏标志（`lume-mark-white.svg` / `.png`，改为自有 "Lu" 字标路径轮廓）、
  通知身份的三个 PNG（44/150/50）。上游几何 Logo 不再出现在任何可分发文件中。
- ✅ **在 GitHub 上标明来源本身是必须做的**（第 4、5(a)、5(b)、7(b)(c) 条），
  但它只满足"不得冒充原作者"这一半义务，**换不来商标使用权**。
  署名与商标授权是两件事，不能互相替代。

> 另注：名称与图标还可能受商标法、反不正当竞争法及著作权法（图标作为美术作品）
> 的独立保护，这与 AGPL-3.0 是两套法律，署名声明同样不能豁免。

---

## 五、第三方组件（要点）

| 组件 | 许可 | 来源 | 在本产品中的用途 |
|---|---|---|---|
| Lumedesktop 1.1.5 自有代码 | AGPL-3.0 | `github.com/HloongDev/Lumedesktop` | 源码起点（见第一节） |
| myfinder-device-battery v1.4.1 | **AGPL-3.0-only** | `github.com/wushuai0802/myfinder-device-battery` | 本地设备电量后台模块；改编自 HaloBattery 的部分保留其 MIT 声明 |
| Folia Major | AGPL-3.0 | `chthollyphile/folia-major` | 本地音乐可视化、歌词特效、材质 |
| Mineradio | GPL-3.0 | `XxHuberrr/Mineradio` | 星河粒子特效 |
| TranslucentTB 2026.1 | GPL-3.0 | 任务栏运行时 vendor 目录 | Windows 11 任务栏核心（独立进程） |
| Three.js / PixiJS / React / nlohmann/json 等 | MIT / ISC / BSD / Apache-2.0 | 各 vendor 目录 | 见 `THIRD-PARTY.md` |
| WebView2 SDK | 微软 WebView2 SDK 许可 | nuget.org（构建时） | WebView 运行时 |

当前安装包配方已移除上游用于桌面壁纸验收的 mpv / FFmpeg / libplacebo
（GPL-2.0+ / LGPL）载荷及 `lume-mpv-stream.dll`。Folia 音乐的 HiFi 运行时代码仍在仓库中。

完整清单、许可原文位置与再分发义务见 [`THIRD-PARTY.md`](THIRD-PARTY.md)；
上游原始清单保留在 `upstream/lume/THIRD-PARTY.md` 备查。

---

## 六、Corresponding Source 获取（第 6 / 13 条）

- 公开源码仓库：`https://github.com/goutou-mm/Luludesk`
- **每一个 Release 必须附完整源码归档**（source tarball / zip），
  与所发布二进制一一对应；仅给二进制不给源码即违反 AGPL-3.0。
- 构建与复现方式见 `BUILDING.md` 与 `build-baseline/BASELINE.md`。
- 若将来提供任何网络交互服务，依第 13 条须向远程用户提供 Corresponding Source。
  首版为纯本地桌面产品，不触发该场景。

---

## 七、界面内法律声明（第 5(d) 条）

"关于 / 设置 > 用户协议" 页（`native-rebuild/ui/user-agreement.js`）**已实现**
Appropriate Legal Notices，第三条包含：

1. 上游来源 `Based on Lume 1.1.5` + 独立衍生作品与无背书声明；
2. `AGPL-3.0` 许可声明、第 6 / 13 条义务与 `LICENSE` 入口；
3. 第 7 条商标保留边界（不使用 "Lume" 名称与标志）；
4. 源码仓库 `https://github.com/goutou-mm/Luludesk` 与每个 Release 的源码归档；
5. 本协议与许可证冲突时以许可证为准（不减损 AGPL 授予的权利）；
6. 第九条指向 `ATTRIBUTION.md` / `THIRD-PARTY.md` / `LICENSE` 与上游版权声明保留。

安装器随附 `ATTRIBUTION.md` 一条待 Step 7 发布链路补齐。

---

## 八、免责

本程序按现状提供，不提供任何担保。基于本项目的修改版本及其使用，
由修改者和使用者自行负责。
