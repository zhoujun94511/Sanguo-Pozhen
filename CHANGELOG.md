# 更新日志

本文件记录《三国·破阵（Sanguo-Pozhen）》对外交付版本。版本号对应 `package.json` 的 `version`。单文件离线构建产物位于 `dist/sanguo-pozhen-<版本>-<YYYYMMDD-HHmmss>.html`，每次构建仅保留最新一份并自动同步至 `docs/index.html`（SHA-256 字节级一致）。

## 1.0.0（体验、平衡与移动端降温打磨版） — 2026-12-06

围绕实机反馈与全项目代码功能链路审计，完成战绩档案双轨同步、第一章虎牢关吕布协同体验优化、移动端 GPU 深度降温与全链路健壮性加固。

### 玩家反馈专项升级

- **双轨战绩档案馆实时同步**：[progress.js](src/game/sim/core/progress.js)、[ProgressStore.ts](src/game/session/ProgressStore.ts)、[BattleSession.ts](src/game/session/BattleSession.ts)、[useGameStore.ts](src/stores/useGameStore.ts) 与 [RecordsModal.vue](src/components/game/RecordsModal.vue) 无损扩展 `v: 1` 存档新增 `history` 出征日志，无论凯旋还是败北均实时同步归档（败北绝不误解锁关卡），战绩档案馆新增顶部胜负/击破汇总卡、每关挑战与败北统计及「近期出征记录」列表。
- **第一章「虎牢关 · 三英战吕布」协同与难度调优**：[actors.js](src/game/sim/actors/actors.js)、[hulao.js](src/game/sim/story/hulao.js) 与 [lubu/kit.js](src/game/sim/chars/lubu/kit.js) 实装结义兄弟周期性分担 Boss 仇恨机制（不再 100% 死盯玩家）、结义兄弟支援时间从 `7 秒` 提前至 `2 秒`、战前回血提升至 `55%`，并将吕布血量/霸体/前摇与多段伤害调整至对手机与新手更友好的手感区间。
- **手机端 GPU 深度降温与省电限帧**：[qualityConfig.ts](src/game/config/qualityConfig.ts)、[BattleRuntime.ts](src/game/core/BattleRuntime.ts) 与 [SettingsCreditsModal.vue](src/components/game/SettingsCreditsModal.vue) 修正 6/8 核手机误判桌面高档画质的问题，移动端默认启用低发热画质档 + **省电降温模式**（战斗 30 FPS 渲染 + 60 Hz 物理仿真、菜单 24 FPS 待机节能、禁用高耗 MSAA、动态温控自适应 DPR 缩放），并在设置面板提供一键切换开关。

### 全链路审计修复与多语言治理

- **核心链路健壮性修复**：修复剧情/试炼模式 `hero:down` 因 `story.active` 缺失跳过 2 秒倒地演出的缺陷；修复战败结算 1 帧后 3D 武将误播 `'victory'` 姿态的问题；对齐吕布解锁提示文案与 `progress.js` 唯一事实源；`FloatingCombatCanvas` 改为绝对定位适配 90° 软件旋转并新增高优槽位（`crit`/`ko`）保护与普通伤害单帧节流；补齐 WebGL 恢复刷新 `previewScene`、`dispose()` 释放 `assetManager` 缓存、`Esc`/`Start` 暂停恢复闭环与 `BattleSession` 会话级事件总线隔离（移除全局 `clear()` 副作用）。
- **AST 级多语言全量治理**：新增 [check-i18n.mjs](scripts/check-i18n.mjs) 并接入 `npm run gate`，收口全仓 `UI_TEXT` 至 **221 条**中英 100% 对齐、校验模拟层 **461 组** `{ zh, en }` 数据，彻底清零 Vue 与 `src/game/core` 硬编码中文及内联三元绕过。
- **验证与构建**：Vitest 单元测试扩充至 **32 项**、`test:sim` **6 项**仿真基线回归全绿，最新单文件离线产物 `18,068,313 bytes`（≤ `20,000,000 bytes` 红线）。

---

## 1.0.0（视觉、武器握位与无双镜头精修版） — 2026-12-05

- **左侧停驻式三国无双战报卷轴**：重构 [ResultScreen.vue](src/components/game/ResultScreen.vue) 为左侧停驻战报卷轴，右侧完整留空呈现 3D 凯旋武将，新增最大连击、分级印章与 `Enter`/`Esc` 快捷键。
- **黄忠无双退镜平滑过渡与面部精修**：修复 [CameraRig.ts](src/game/render/CameraRig.ts) `rightVec` 符号反与切镜无过渡导致的黄忠第 5 镜偏移回拉问题，新增 `0.42s` 单弧平滑退场与回归单测；收紧 [accessories.ts](src/game/assets/accessories.ts) 白眉/长须 UV 掩码并增加双眼排除区，根治黄忠瞳仁变白。
- **全员 7 将美术武器握位校准**：实测 7 把美术 GLB 武器真实握把中心线，完善 [weaponFactory.ts](src/game/assets/weaponFactory.ts)、[OfficerView.ts](src/game/render/OfficerView.ts) 与 [skeletonUtils.ts](src/game/render/skeletonUtils.ts)，统一修正全员握位与绕拳心防穿模偏转；修复 [useGameStore.ts](src/stores/useGameStore.ts) 初始化阶段点击入口竞态。

---

## 1.0.0（初版交付） — 2026-12-01

首次完整可玩版本。基于 Vue 3 + TypeScript + Pinia + Vite + Three.js r186 落地轻写实 3D 三国无双核心闭环：包含 60 Hz 确定性无双动作模拟、7 位可操作武将、4 章 9 线剧情战役、3 项无双试炼、4 张程序化立体战场、16 份 Meshopt 压缩运行时 GLB、三端统一输入、程序化 Web Audio 战乐与标准 Web + 单文件离线 HTML 双端构建验收流水线。
