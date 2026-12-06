<div align="center">

<img src="./sanguo-pozhen/src/assets/logo/emblem.png" alt="三国·破阵" width="128" height="128" />

# 三国·破阵（Sanguo-Pozhen）

烽火燃夜营 · 登坛点将 · 一骑破千军 — 双击即玩的轻写实 3D 三国无双动作游戏（纯前端单文件离线版）

[![Vue 3](https://img.shields.io/badge/Vue-3.5-42b883.svg)](https://vuejs.org)
[![Three.js](https://img.shields.io/badge/Three.js-r186-black.svg)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6.svg)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff.svg)](https://vite.dev)
[![Pinia](https://img.shields.io/badge/Pinia-3.0-ffd859.svg)](https://pinia.vuejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-d69d3a.svg)](LICENSE)

[中文](README.md) · [English](README_en.md)

[核心特性](#核心特性) · [版本沿革](#版本沿革) · [开始玩](#开始玩) · [从源码构建](#从源码构建) · [操作](#操作) · [玩法与内容](#玩法与内容) · [目录](#目录) · [致谢](#致谢)

</div>

执掌汉末七大传奇名将，踏入 **虎牢关、长坂坡、赤壁、定军山** 四大立体古战场，在 **剧情战役（四章九线）**、**无双试炼（三大极限挑战）** 与 **自由演武** 中迎战数百人大军围攻：通过 `N1–N6` 普攻、`C1–C6` 蓄力派生、空中连段、极限闪避、结义兄弟合战与多镜电影级 **无双乱舞** 横扫千军，重温「温酒斩华雄」「三英战吕布」「七进七出长坂坡」「借东风火烧赤壁」「斩夏侯渊于定军山」的热血史诗。

项目同时交付 **常规静态 Web 版（`sanguo-pozhen/dist-web/`）** 与 **单个自包含离线 HTML（`sanguo-pozhen/dist/` + 同步至 `docs/index.html` 用于 GitHub Pages，体积约 `18.07 MB`）**。无需安装、无需服务端、零外部 CDN / 字体 / 贴图 / 音频请求，双击（`file://`）或静态托管即可畅玩，全面适配桌面键鼠、主流手柄与手机横竖屏触控。

<img src="./pic/main-menu-zh.webp" alt="三国·破阵 中文主界面（烽火点将台）" width="960" />

## 核心特性

- **三大核心模式 × 四章九线剧情 × 三项极限试炼**：
  - **剧情战役（Story Campaign）**：按史实脉络串联 **第一章·虎牢关**（刘/关/张）、**第二章·长坂坡**（赵云/张飞）、**第三章·赤壁**（诸葛亮/赵云）与 **第四章·定军山**（黄忠/赵云），共 4 章 9 条专属人物路线，配备水墨行军卷轴序幕、动态对话、战场机关与凯旋史传结语。
  - **无双试炼（Musou Trials）**：开放 **千人斩**（3 分钟速攻千人）、**死守长坂桥**（4 分钟据守桥头迎击曹军总攻）与 **过关斩将**（连战夏侯渊、张辽、曹操、吕布四大头目）三项高燃竞速/守点模式。
  - **自由演武（Free Battle）**：四张立体古战场与已解锁名将自由组合，无限补兵随心练招试刀。
- **七大可操作名将 × 完整 60 Hz 真·无双动作内核**：
  - 收录 **刘备**（双股剑）、**关羽**（青龙偃月刀）、**张飞**（丈八蛇矛）、**赵云**（龙胆亮银枪）、**诸葛亮**（白羽扇·借东风法术）、**黄忠**（破军长弓·过肩蓄弦狙击）与 **吕布**（方天画戟·攻克虎牢关解锁）。
  - 每名武将具备独立 `N1–N6` 普攻、`C1–C6` 蓄力技、疾跑突进、空中连段、无敌闪避、锁敌镜头与专属多镜 **无双奥义**（含 0.42s 单弧平滑退镜防拉扯）；虎牢关更实装 **三英战吕布兄弟协同分担仇恨**，再现结义并肩破敌体验。
- **轻写实 3D 美术资产与立体动态战场**：
  - **16 份 Meshopt 离线压缩 GLB**（7 角色底模 + 9 把高精度美术武器），全员武器手掌握位经几何中心线精准校准，辅以防穿模偏转与 15 组角色/派生外观配方（含举盾格挡/盾击盾兵、霸体曹操、震波夏侯惇、据点队长等）。
  - **四张程序化立体战场**：实时驱动城门开启、断桥崩塌、借东风风向切换与赤壁连环战船冲天烈焰；采用近景蒙皮池 + 中远景 `InstancedMesh` 群兵批绘、程序化零 CDN HDR IBL 光照、独立离屏 3D 武将肖像与高优槽位保护飘字层（`FloatingCombatCanvas`）。
- **手机端深度降温与全端无缝操控**：
  - 针对 6/8 核智能手机专门优化默认 **低发热画质档** 与 **省电降温模式**（移动端默认开启、设置页可一键开关）：战斗渲染限帧 **30 FPS**（底层物理仿真仍通过 `GameClock` 严格维持 60 Hz 确定性步进，手感丝毫不降但 GPU 功耗直降约 50%），菜单待机自动降至 **24 FPS**，叠加动态温控自适应 DPR 缩放与移动免高耗 MSAA，显著缓解手机发烫。
  - 三端统一输入：桌面键鼠（首次点击安全锁指针防误攻 + `Esc` 暂停/恢复闭环）、标准双摇杆手柄（支持热插拔与 `Start` 暂停/恢复）、手机/平板浮动虚拟摇杆 + 技能轮盘（支持左右手互换与 90° 软件横竖屏自动坐标校准）。
- **双轨战绩档案馆与动态战乐音效**：
  - 版本化 `localStorage` 存档（自动兼容受限存储回退内存模式），**无论凯旋还是败北均实时同步归档**，提供关卡最佳战评、挑战/败北统计与近期出征战报列表，并串联吕布、试炼与修罗难度解锁体系。
  - 纯前端 Web Audio 三总线合成引擎 + 真人挥刀/打击采样，按点将台 / 激战 / 首领战与无双爆发动态演进配乐节奏。
- **工业级工程门禁与全量双语治理**：
  - 内置 `npm run gate` **10 道自动化门禁**：GLB 资产契约校验、静态安全与格式审计、AST 级多语言检测（221 条中英词条 100% 对齐 + 461 组模拟层双语校验 + Vue/核心层零硬编码）、构建前 5 项检查、`vue-tsc` 严格类型检查、32 项 Vitest 单测 + 6 项仿真基线回归、双端构建与单文件 SHA-256 离线纯度验收。

## 版本沿革

完整记录见 [CHANGELOG.md](CHANGELOG.md)。

| 版本 | 日期 | 核心亮点 |
| --- | --- | --- |
| 1.0.0（体验与降温打磨版） | 2026-12-06 | 新增胜/负双轨战绩档案同步与近期出征列表；调优第一章虎牢关吕布数值并实装「三英战吕布」结义兄弟仇恨分担；推出移动端默认低发热档、30/24 FPS 省电降温模式与动态温控 DPR 自适应；完成全项目代码走查审计修复（阵亡 2 秒演出守卫、败阵结算动画、事件总线会话隔离、`Esc`/`Start` 暂停闭环）及 AST 级多语言全量治理。 |
| 1.0.0（视觉与手感精修版） | 2026-12-05 | 左侧停驻式三国无双战报卷轴重构；根治黄忠无双第 5 镜退场视角拉扯与瞳仁白化；全员 7 将 GLB 美术武器手掌握位与防穿模校准。 |
| 1.0.0（初版） | 2026-12-01 | 完成 Vue 3 + TypeScript + Pinia + Three.js r186 架构落地、60 Hz 确定性无双模拟、4 章 9 线剧情、3 项试炼、16 份运行时 GLB 与单文件离线 HTML 交付闭环。 |

## 开始玩

- **在线即玩（GitHub Pages）**：直接访问 [https://zhoujun94511.github.io/Sanguo-Pozhen/](https://zhoujun94511.github.io/Sanguo-Pozhen/)（由仓库内同步的 `docs/index.html` 托管）。
- **离线单文件下载（Releases）**：前往 [GitHub Releases](https://github.com/zhoujun94511/Sanguo-Pozhen/releases) 下载 `sanguo-pozhen-<版本>-<时间>.html`，无需安装、无需联网，直接双击用浏览器打开即可畅玩（本地源码构建产物同样输出至 `sanguo-pozhen/dist/` 并自动同步至 `docs/index.html`）。

战绩记录、解锁进度、近期出征日志以及画质 / 省电降温 / 音效 / 语言 / 触控布局设置均保存在 `localStorage`；在隐私模式或受限存储环境下自动降级为内存会话模式。

## 从源码构建

在 `sanguo-pozhen/` 目录执行，需要 Node.js 18 及以上（推荐 Node 22）。Windows PowerShell 请逐条执行：

```powershell
cd sanguo-pozhen
npm install
npm run gate
```

| 脚本 | 作用 |
| --- | --- |
| `npm run dev` | 启动 Vite 本地开发服务器 |
| `npm run prepare:assets` | 若本地存在原始素材目录则重压 7 角色 + 9 武器运行时 GLB；否则直接复用 `src/assets/` 预压缩资产 |
| `npm run check:assets` | 校验表 1/2/3 运行时资产契约、骨架关节与动画剪辑完整性 |
| `npm run audit` | 执行 111 个源码文件的格式、静态安全、资源回收与热循环规范审计 |
| `npm run i18n:check` | 基于 TypeScript AST 校验中英词典对齐、零硬编码中文、零三元绕过与模拟层双语完整性 |
| `npm run check` | 运行构建前 5 道门禁（0 循环依赖、零 CDN 离线红线、资产双清单、热循环零分配、玩法完整度） |
| `npm run type-check` | 运行 `vue-tsc --noEmit` 严格类型检查 |
| `npm test` | 运行 32 项 Vitest 工程/白盒全链路测试 + 6 项 Node 确定性仿真基线回归 |
| `npm run build` | 构建标准静态 Web 发行包（输出至 `dist-web/`） |
| `npm run build:single` | 打包带版本号与时间戳的单文件离线 HTML（输出至 `dist/` 并同步至 `../docs/index.html`） |
| `npm run verify:single` | 校验单文件体积预算、SHA-256 一致性、零外链、GLB 去重与内联脚本语法 |
| `npm run gate` | 一键串联执行上述全部 10 道构建与验收门禁 |

## 操作

| 平台 | 输入 | 作用 |
| --- | --- | --- |
| **桌面键鼠** | `WASD` / 方向键 | 移动（结合相机方向自由走位） |
| | 鼠标移动 / `Q` `E` | 旋转镜头（战斗画面点击锁定指针，首次点击防误攻） |
| | 鼠标左键 / `J` | 普通攻击（`N1–N6` 连段） |
| | 鼠标右键 / `K` | 蓄力派生技（`C1–C6`；黄忠长按进入过肩蓄弦狙击） |
| | `Space` | 跳跃 / 空中攻击与空蓄 |
| | `Shift` / `L` | 闪避翻滚（带短暂无敌帧与打断取消） |
| | `I` | 释放无双乱舞（至少满 1 格无双槽） |
| | `R` | 锁定 / 切换附近敌将目标 |
| | `Esc` | 暂停 / 再次按 `Esc` 立即恢复战斗 |
| **游戏手柄** | 左摇杆 / 右摇杆 | 移动 / 镜头旋转与俯仰 |
| | `X` / `Y` / `A` / `B(RB)` | 普攻 / 蓄力 / 跳跃 / 闪避 |
| | `RT(LT)` / `LB` / `Start` | 无双乱舞 / 锁定目标 / 暂停与恢复 |
| **手机 / 平板** | 浮动虚拟摇杆 + 右侧技能轮盘 | `pointerId` 多点隔离移动、连招、蓄力拖拽瞄准与全屏空白区滑动转镜（支持左右手互换与横竖屏自适应） |

**移动端竖屏主界面与触控实机展示：**

<div align="center">
<img src="./pic/mobile-menu-zh.webp" alt="三国·破阵 移动端中文主界面" width="260" />
&nbsp;&nbsp;
<img src="./pic/mobile-gameplay-zh.webp" alt="三国·破阵 移动端竖屏虚拟摇杆与技能轮盘实机" width="260" />
</div>

## 玩法与内容

### 登坛点将与剧情战役（四章九线）

<img src="./pic/story-mode-zh.webp" alt="三国·破阵 剧情战役选将界面（刘备双剑登坛）" width="960" />

| 章节 | 战场 | 可选武将 | 经典桥段与战场机制 |
| --- | --- | --- | --- |
| 第一章 · 虎牢关 | `hulao` | 刘备 / 关羽 / 张飞 | 温酒斩华雄（关羽限时热酒）、峡谷伏兵李傕郭汜、破张辽高顺、**三英战吕布**（兄弟协同分担仇恨）；通关解锁 **吕布** |
| 第二章 · 长坂坡 | `changban` | 赵云 / 张飞 | 孤骑救主七进七出、据守长坂桥与断桥机关；通关解锁试炼 **死守长坂桥** |
| 第三章 · 赤壁 | `chibi` | 诸葛亮 / 赵云 | 祭坛借东风动态切风向、火烧曹军连环战船烈焰奇观 |
| 第四章 · 定军山 | `dingjun` | 黄忠 / 赵云 | 高低起伏山地强攻、黄忠百步穿杨狙击斩杀夏侯渊；通关解锁试炼 **过关斩将** |

### 千军破阵实机战场

数百名敌我兵团实时冲锋交错，盾兵举盾格挡反击、据点队长霸体横扫、红圈预警与离屏 3D 武将肖像同屏联动，带来爽快凌厉的割草与破阵体验。

<img src="./pic/battle-gameplay-zh.webp" alt="三国·破阵 千军万马 3D 无双实机激战" width="960" />

### 无双试炼 & 难度阶梯

- **无双试炼**：`千人斩`（3 分钟千人速攻）、`死守长坂桥`（4 分钟桥头防线坚守）、`过关斩将`（连续单挑夏侯渊 → 张辽 → 曹操 → 吕布）。
- **四档难度**：`容易`（新人横扫）、`普通`（沙场本色）、`困难`（高伤强压，通关任一关解锁修罗）、`修罗`（敌将霸体高压，最高战评加成）。

## 目录

```text
.
├── docs/index.html                与最新单文件构建同步的 GitHub Pages 页面副本
├── pic/                           中英文桌面与移动端无损 WebP 实机宣传图
├── sanguo-pozhen/                 前端源码、运行时压缩资产、脚本与自动化测试工程目录
│   ├── checks/
│   │   └── sim-regression.mjs     6 项 60 Hz 确定性仿真行为回归脚本
│   ├── scripts/                   资产压缩、资产/静态/i18n/构建前门禁与单文件验收脚本
│   ├── tests/                     32 项 Vitest 工程、白盒全链路与多语言测试
│   └── src/
│       ├── assets/                运行时压缩 GLB、Logo 徽记、音效采样与子集化书法字体
│       ├── components/game/       Vue 3 全界面与触屏控件（Title/Select/HUD/Touch/Result/Records/Settings）
│       ├── stores/                Pinia 响应式状态与指令桥（useGameStore.ts）
│       └── game/
│           ├── assets/            资产清单（web/single 双轨）、引用计数缓存、武器与配饰工厂
│           ├── audio/             三总线 Web Audio 合成战乐与打击音效引擎
│           ├── config/            画质档位、移动端温控 DPR 策略与渲染常量
│           ├── core/              BattleRuntime（单渲染器/主循环/省电限帧）与 GameClock
│           ├── effects/           镜头震动、顿帧（HitStop）与优先级飘字画布
│           ├── i18n/              221 条中英双语词典与横竖屏坐标换算
│           ├── input/             键鼠 / 手柄 / 虚拟触控三端统一输入适配器
│           ├── render/            OfficerView、CrowdView、CameraRig、VfxSystem、PortraitRenderer
│           ├── session/           BattleSession（隔离事件总线）与 ProgressStore（双轨战绩档案）
│           ├── sim/               零循环依赖纯 60 Hz 无双模拟层（7 将 / 4 图 / 4 章 / 3 试炼）
│           ├── types/             强类型契约与模拟接口定义
│           └── world/             程序化立体战场地形、建筑机关与 PBR 材质生成
├── CHANGELOG.md
├── LICENSE
├── README.md
└── README_en.md
```

## 致谢

- [Three.js r186](https://threejs.org/)（MIT License）
- [Vue 3](https://vuejs.org/) & [Pinia](https://pinia.vuejs.org/)（MIT License）
- [Vite](https://vite.dev/) & [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile)（MIT License）
- [Vitest](https://vitest.dev/) & [Meshoptimizer](https://meshoptimizer.org/)（MIT License）
- 玩法与确定性无双仿真参考：[voxel-musou](https://github.com/mike007jd/voxel-musou)（MIT License）

## 开源协议

[MIT License](LICENSE)
