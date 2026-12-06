<div align="center">

<img src="./sanguo-pozhen/src/assets/logo/emblem.png" alt="Three Kingdoms · Pozhen" width="128" height="128" />

# Three Kingdoms · Pozhen (Sanguo-Pozhen)

Instant-play semi-realistic 3D Three Kingdoms Musou action game in a single offline HTML file.

[![Vue 3](https://img.shields.io/badge/Vue-3.5-42b883.svg)](https://vuejs.org)
[![Three.js](https://img.shields.io/badge/Three.js-r186-black.svg)](https://threejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6.svg)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646cff.svg)](https://vite.dev)
[![Pinia](https://img.shields.io/badge/Pinia-3.0-ffd859.svg)](https://pinia.vuejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-d69d3a.svg)](LICENSE)

[中文](README.md) · [English](README_en.md)

[Features](#features) · [Versions](#versions) · [Play](#play) · [Build from source](#build-from-source) · [Controls](#controls) · [Gameplay](#gameplay) · [Directory](#directory) · [Acknowledgements](#acknowledgements)

</div>

Command seven legendary Han-dynasty generals across four iconic 3D battlefields—**Hulao Gate, Changban Slope, Red Cliffs (Chibi), and Mount Dingjun**—in **Story Campaign (4 Chapters, 9 Routes)**, **Musou Trials (3 Endurance & Boss Challenges)**, and **Free Battle**. Chain `N1–N6` normal attacks into `C1–C6` charge finishers, air juggles, i-frame dodges, sworn-brother team-ups, and multi-camera cinematic **Musou Ultimates** to carve through hundreds of opposing troops.

The project ships both a **standard static web bundle (`sanguo-pozhen/dist-web/`)** and a **single self-contained offline HTML artifact (`sanguo-pozhen/dist/`, synced to `docs/index.html` for GitHub Pages, ~`18.07 MB`)** with zero external CDN, font, texture, or audio requests. Double-click via `file://` or host statically on desktop, gamepad, tablet, or mobile.

<img src="./pic/main-menu-en.webp" alt="Three Kingdoms · Pozhen Main Menu (War-Camp Dais)" width="960" />

## Features

- **Three Core Modes × 4 Chapters (9 Routes) × 3 Musou Trials**:
  - **Story Campaign**: Relive **Chapter I · Hulao Gate** (Liu Bei / Guan Yu / Zhang Fei), **Chapter II · Changban Slope** (Zhao Yun / Zhang Fei), **Chapter III · Red Cliffs** (Zhuge Liang / Zhao Yun), and **Chapter IV · Mount Dingjun** (Huang Zhong / Zhao Yun), complete with ink-scroll prologues, dynamic officer dialogue, live battlefield set-pieces, and historical epilogues.
  - **Musou Trials**: Test your mastery in **Thousand Slain** (1,000 KOs in 3 minutes), **Hold the Bridge** (4-minute defense of Changban Bridge against Cao Cao's full assault), and **The Gauntlet** (back-to-back boss rush: Xiahou Yuan → Zhang Liao → Cao Cao → Lü Bu).
  - **Free Battle**: Open sandbox across all 4 3D battlefields with any unlocked general and endless reinforcements.
- **7 Playable Generals × 60 Hz Deterministic Musou Combat**:
  - Play as **Liu Bei** (Twin Swords), **Guan Yu** (Green Dragon Crescent Blade), **Zhang Fei** (Serpent Spear), **Zhao Yun** (Dragon Spear), **Zhuge Liang** (Feather Fan & Eastern Wind), **Huang Zhong** (Bow with over-the-shoulder charged sniping), and **Lü Bu** (Sky Piercer Halberd, unlocked by clearing Hulao Gate).
  - Full `N1–N6` / `C1–C6` movesets, dash strikes, air combos, i-frame rolls, soft/hard lock-on, smooth `0.42s` single-arc Musou camera exit blending, and **sworn-brother aggro-sharing** during Hulao Gate's Three Heroes vs. Lü Bu showdown.
- **Semi-Realistic 3D Assets & Dynamic Procedural Battlefields**:
  - **16 Meshopt-compressed GLBs** (7 character rigs + 9 bespoke weapons) with grip-calibrated hand mounts, clearance deflection, and 15 character/unit visual recipes (including shield-blocking/bashing troopers, super-armor Cao Cao, shockwave Xiahou Dun, and poise-armored captains).
  - **4 3D Procedural Maps**: Interactive castle gates, collapsible Changban bridge, dynamic Eastern Wind & blazing Chibi fleet fire, near-field skinned soldier pool + mid/far `InstancedMesh` crowd batching, zero-CDN procedural HDR PMREM IBL, offscreen 3D officer portraits, and priority-protected `FloatingCombatCanvas` damage numbers.
- **Mobile Thermal Power-Save & Multi-Platform Controls**:
  - Dedicated smartphone thermal profile defaulting 6/8-core phones to **Low Quality** + **Thermal Power-Save Mode** (toggleable in Settings): caps battle rendering at **30 FPS** while keeping deterministic physics at a true **60 Hz** via `GameClock` (~50% GPU heat reduction with zero gameplay slowdown), throttles menus to **24 FPS**, disables mobile 4× MSAA, and applies adaptive thermal DPR scaling.
  - Seamless 3-way input: Desktop KB+M (safe first-click pointer lock + `Esc` pause/resume), standard dual-stick Gamepad (`Start` pause/resume + reconnect safety), and mobile floating touch joystick + skill wheel with left/right handedness swap and 90° software portrait/landscape rotation calibration.
- **Dual-Track Battle Records & Dynamic Procedural War Audio**:
  - Versioned `localStorage` persistence (with automatic in-memory fallback) archives **both victories and defeats** immediately into the Records Archive—showing stage clear ranks, attempt/defeat stats, recent sortie logs, and unlock progress.
  - Zero-CDN 3-bus Web Audio procedural war-drum/guzheng synthesizer paired with embedded blade/impact samples that dynamically escalate across Menu, Battle, Boss, and Musou phases.
- **10-Gate Engineering Pipeline & Full Bilingual AST Audit**:
  - Single-command `npm run gate` runs asset build/contract checks, static code & formatting audit, TypeScript-AST i18n check (221 ZH/EN UI keys + 461 sim bilingual entries, zero hardcoded CJK or inline ternaries), 5 prebuild checks, `vue-tsc`, 32 Vitest tests + 6 deterministic sim regressions, dual web/single-file builds, and SHA-256 offline verification.

## Versions

Full changelog in [CHANGELOG.md](CHANGELOG.md).

| Version | Date | Highlights |
| --- | --- | --- |
| 1.0.0 (Experience & Thermal Polish) | 2026-12-06 | Dual-track win/defeat Records Archive sync & recent sortie log; Chapter I Hulao Gate Lü Bu rebalancing & sworn-brother aggro sharing; mobile Low-thermal default, 30/24 FPS Thermal Power-Save mode & adaptive DPR guard; full codebase audit fixes (2s defeat sequence, defeat result animation, isolated session event bus, `Esc`/`Start` pause-resume) and AST-enforced bilingual i18n governance. |
| 1.0.0 (Visual & Camera Polish) | 2026-12-05 | Left-docked Three Kingdoms result scroll; fixed Huang Zhong 5th-shot Musou camera pull-back and eye-pupil tint; precision palm-grip calibration across all 7 heroes' GLB weapons. |
| 1.0.0 (Initial Release) | 2026-12-01 | Complete Vue 3 + TypeScript + Pinia + Three.js r186 architecture, 60 Hz deterministic Musou kernel, 4 chapters (9 routes), 3 trials, 16 runtime GLBs, and single-file offline HTML delivery. |

## Play

- **Play Online (GitHub Pages)**: Open [https://zhoujun94511.github.io/Sanguo-Pozhen/](https://zhoujun94511.github.io/Sanguo-Pozhen/) directly in any modern browser (served from `docs/index.html`).
- **Offline Single-File Download (Releases)**: Download `sanguo-pozhen-<version>-<timestamp>.html` from [GitHub Releases](https://github.com/zhoujun94511/Sanguo-Pozhen/releases) and double-click to play offline with zero installation or network requests (local source builds emit to `sanguo-pozhen/dist/` and mirror byte-identically to `docs/index.html`).

Save records, sortie logs, unlocks, and graphics/thermal/audio/language/touch preferences persist in `localStorage` with transparent in-memory fallback when storage is restricted.

## Build from source

Run inside `sanguo-pozhen/` with Node.js 18+ (Node 22 recommended):

```bash
cd sanguo-pozhen
npm install
npm run gate
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite local dev server |
| `npm run prepare:assets` | Re-compress raw GLBs when local source assets exist; otherwise reuse pre-compressed `src/assets/` |
| `npm run check:assets` | Validate runtime asset contracts, joint skeletons, and required animation clips |
| `npm run audit` | Run formatting, static safety, disposal, and hot-loop audit across 111 source files |
| `npm run i18n:check` | AST-verify ZH/EN `UI_TEXT` parity, zero hardcoded CJK, zero inline ternaries, and 461 sim bilingual objects |
| `npm run check` | Run 5 prebuild gates (0 circular imports, zero-CDN offline purity, dual manifests, hot-loop checks, content quotas) |
| `npm run type-check` | Run `vue-tsc --noEmit` strict type checking |
| `npm test` | Run 32 Vitest unit/whitebox tests + 6 deterministic Node simulation regressions |
| `npm run build` | Build standard static web output to `dist-web/` |
| `npm run build:single` | Build single-file offline HTML to `dist/` and sync to `../docs/index.html` |
| `npm run verify:single` | Verify bundle size budget, SHA-256 sync, zero external links, GLB deduplication, and inline script syntax |
| `npm run gate` | Execute the entire 10-stage verification & release pipeline |

## Controls

| Platform | Input | Action |
| --- | --- | --- |
| **Desktop KB + Mouse** | `WASD` / Arrow keys | Move relative to camera |
| | Mouse move / `Q` `E` | Orbit camera (click canvas to lock pointer; first click never misfires attack) |
| | Left Click / `J` | Normal Attack (`N1–N6` chain) |
| | Right Click / `K` | Charge Attack (`C1–C6`; hold for Huang Zhong charged bow aim) |
| | `Space` | Jump / Air Attack & Air Charge |
| | `Shift` / `L` | Dodge Roll (brief i-frames & animation cancel) |
| | `I` | Unleash Musou Ultimate (requires ≥ 1 full gauge bar) |
| | `R` | Lock / Cycle nearby enemy officer |
| | `Esc` | Pause / Press `Esc` again to resume immediately |
| **Gamepad** | Left / Right Stick | Move / Camera orbit & pitch |
| | `X` / `Y` / `A` / `B(RB)` | Attack / Charge / Jump / Dodge |
| | `RT(LT)` / `LB` / `Start` | Musou / Lock-on / Pause & Resume |
| **Mobile / Tablet** | Floating Virtual Joystick + Skill Cluster | Multi-touch `pointerId`-isolated movement, combos, aim-drag & camera drag with left/right swap and auto 90° rotation calibration |

**Mobile Portrait Menu & Touch Controls Showcase:**

<div align="center">
<img src="./pic/mobile-menu-en.webp" alt="Three Kingdoms · Pozhen Mobile Main Menu" width="260" />
&nbsp;&nbsp;
<img src="./pic/mobile-gameplay-en.webp" alt="Three Kingdoms · Pozhen Mobile Touch Joystick & Skill Cluster" width="260" />
</div>

## Gameplay

### Commander Dais & Story Campaign (4 Chapters, 9 Routes)

<img src="./pic/story-mode-en.webp" alt="Three Kingdoms · Pozhen Story Campaign Hero Select" width="960" />

| Chapter | Map | Playable Officers | Signature Set-Pieces & Unlocks |
| --- | --- | --- | --- |
| Chapter I · Hulao Gate | `hulao` | Liu Bei / Guan Yu / Zhang Fei | Slay Hua Xiong before the wine cools, gorge ambush, Zhang Liao & Gao Shun, **Three Heroes vs. Lü Bu** (with sworn-brother aggro sharing); unlocks **Lü Bu** |
| Chapter II · Changban Slope | `changban` | Zhao Yun / Zhang Fei | Lone rescue through Cao Cao's ranks, Changban Bridge stand & bridge collapse; unlocks **Hold the Bridge** trial |
| Chapter III · Red Cliffs | `chibi` | Zhuge Liang / Zhao Yun | Summon the Eastern Wind & ignite Cao Cao's chained fleet |
| Chapter IV · Mount Dingjun | `dingjun` | Huang Zhong / Zhao Yun | Mountain ridge assault & Huang Zhong's decisive strike on Xiahou Yuan; unlocks **The Gauntlet** trial |

### Mass-Crowd 3D Musou Combat

Clash against hundreds of armored enemy soldiers alongside allied troops—featuring shield-blocking troopers, poise-armored captains, ground threat telegraphs, and live offscreen 3D officer portraits.

<img src="./pic/battle-gameplay-en.webp" alt="Three Kingdoms · Pozhen 3D Musou Battlefield Action" width="960" />

### Musou Trials & Difficulty Tiers

- **Musou Trials**: `Thousand Slain` (1,000 KOs in 3:00), `Hold the Bridge` (4:00 bridgehead defense), and `The Gauntlet` (Xiahou Yuan → Zhang Liao → Cao Cao → Lü Bu boss rush).
- **4 Difficulty Tiers**: `Easy`, `Normal`, `Hard` (clearing any battle on Hard unlocks Chaos), and `Chaos` (armored officers & max rank bonus).

## Directory

```text
.
├── docs/index.html                GitHub Pages copy synced with the latest single-file build
├── pic/                           Lossless WebP bilingual desktop & mobile screenshots
├── sanguo-pozhen/                 Frontend source, compressed runtime assets, build scripts & test suite
│   ├── checks/
│   │   └── sim-regression.mjs     6 deterministic 60 Hz simulation regression checks
│   ├── scripts/                   GLB compressor, asset/static/i18n/prebuild gates & single-HTML verifier
│   ├── tests/                     32 Vitest unit, whitebox-chain & bilingual audit tests
│   └── src/
│       ├── assets/                Compressed runtime GLBs, emblem/wordmark, WAV samples & subset font
│       ├── components/game/       Vue 3 UI & touch controls (Title/Select/HUD/Touch/Result/Records/Settings)
│       ├── stores/                Pinia reactive UI store & command bridge (useGameStore.ts)
│       └── game/
│           ├── assets/            Dual web/single manifests, ref-counted AssetManager, weapon & accessory factories
│           ├── audio/             3-bus Web Audio war music & combat SFX engine
│           ├── config/            Quality presets, mobile thermal DPR rules & render constants
│           ├── core/              BattleRuntime (single WebGLRenderer, RAF pacing, thermal guard) & GameClock
│           ├── effects/           CameraShaker, HitStopController & priority-protected FloatingCombatCanvas
│           ├── i18n/              221 ZH/EN dictionary keys & orientation coordinate helpers
│           ├── input/             Unified KB+M / Gamepad / Touch InputAdapter
│           ├── render/            OfficerView, CrowdView, CameraRig, VfxSystem & PortraitRenderer
│           ├── session/           Isolated BattleSession & dual-track ProgressStore
│           ├── sim/               Zero-cycle 60 Hz deterministic Musou simulation (7 heroes / 4 maps / 4 chapters / 3 trials)
│           ├── types/             Strict TypeScript & simulation contracts
│           └── world/             Procedural 3D terrain, interactive set-pieces & PBR texture generator
├── CHANGELOG.md
├── LICENSE
├── README.md
└── README_en.md
```

## Acknowledgements

- [Three.js r186](https://threejs.org/) (MIT License)
- [Vue 3](https://vuejs.org/) & [Pinia](https://pinia.vuejs.org/) (MIT License)
- [Vite](https://vite.dev/) & [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile) (MIT License)
- [Vitest](https://vitest.dev/) & [Meshoptimizer](https://meshoptimizer.org/) (MIT License)
- Gameplay & Deterministic Musou Simulation Reference: [voxel-musou](https://github.com/mike007jd/voxel-musou) (MIT License)

## License

[MIT License](LICENSE)
