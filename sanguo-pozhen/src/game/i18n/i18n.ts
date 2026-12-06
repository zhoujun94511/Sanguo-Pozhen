import type { DifficultyId, GameMode, Locale, OrientationMode, QualityTier, StageId } from '../types/contracts';

export const UI_TEXT = {
  zh: {
    brandTitle: '三国·破阵',
    brandSub: 'THREE KINGDOMS · THREE.JS 3D ACTION',
    brandKicker: '3D 无双动作 · 纯前端单文件直玩',
    brandTagline: '烽火燃夜营 · 登坛点将 · 一骑破千军',
    ariaGameModes: '游戏模式',
    ariaUtilities: '快捷功能',
    modeBadgeStory: '主线',
    modeBadgeTrial: '极限',
    modeBadgeFree: '演武',
    modeEnter: '进入',
    modeTitleStory: '剧情战役',
    modeTitleTrial: '无双试炼',
    modeTitleFree: '自由演武',
    modeDescStory: '虎牢关 · 长坂坡 · 赤壁 · 定军山（四章九线）',
    modeDescTrial: '千人斩 · 死守长坂桥 · 过关斩将',
    modeDescFree: '四张立体战场任选 · 无限补兵自由练招',
    navRecords: '战绩录',
    navControls: '操作说明',
    navSettings: '设置',
    navCredits: '署名许可',
    storageRestrictedNote: '当前浏览器环境限制本地存储，本局战绩将在本次会话内暂存。',
    dragTip: '拖动画面旋转武将',
    btnStory: '剧情模式',
    btnTrial: '试炼模式',
    btnFree: '自由模式',
    btnRecords: '战绩记录',
    btnSettings: '设置与说明',
    btnBack: '返回',
    btnResume: '继续战斗',
    btnRestart: '重新开始',
    btnSwitchHero: '更换武将 / 关卡',
    btnBackTitle: '返回主界面',
    btnClose: '关闭',
    btnRetry: '重试',
    btnBeginBattle: '开始破阵',
    btnEnterBattle: '立即出战',
    btnNextChapter: '下一章',
    btnResetRecords: '重置所有战绩记录',
    btnConfirmReset: '确认清空所有进度',
    btnResetHint: '将清除所有关卡评分、最快时间与武将解锁记录。',

    selectTitleStory: '剧情模式 · 选将出征',
    selectTitleTrial: '试炼模式 · 极限挑战',
    selectTitleFree: '自由模式 · 随意破阵',
    labelSelectHero: '选择武将',
    labelSelectStage: '选择关卡',
    labelSelectMap: '战场地图',
    labelDifficulty: '战斗难度',
    labelLocked: '待解锁',
    labelUnlocked: '已开放',
    labelFreeTag: '自由',
    btnDeploying: '整军中...',
    btnDeployBattle: '出阵迎敌',
    statAtk: '武力',
    statDef: '防卫',
    statSpd: '身法',
    statRng: '范围',
    labelCompleted: '已破关',
    labelBest: '最佳',
    labelMusou: '无双奥义',
    labelUnlockReq: '解锁条件',
    unlockHintLubu: '攻克第一章「虎牢关」后解锁吕布',

    diffEasy: '新兵',
    diffNormal: '百战',
    diffHard: '虎将',
    diffChaos: '无双',

    stageLabelStory: '主线战役',
    stageLabelTrial: '极限试炼',
    stageLabelFree: '自由沙盒',

    hudChapter: '战场',
    hudObjective: '当前目标',
    hudKos: '击破',
    hudCombo: '连击',
    hudMusouReady: '无双就绪',
    hudMusouReadyKey: '无双就绪 · 按 I',
    hudMusouShort: '无双',
    hudMusouBurst: '无双爆发',
    hudBowAim: '蓄弦瞄准',
    hudBossWarn: '强敌蓄力！注意闪避',
    hudBossIncoming: '重击预警 · 闪避',
    hudPoise: '架势',
    hudSfx: '音效',
    hudMute: '静音',
    hudFoeShort: '敌',
    hudAllyShort: '友',
    hudChargeKeyDesktop: '右键/K',
    comboC2: 'C2 挑空',
    comboC3: 'C3 破防眩晕',
    comboC4: 'C4 横扫吹飞',
    comboC5: 'C5 震地浮空',
    comboC6: 'C6 破阵终结',
    dlgDefaultSeal: '军',
    bossSealGeneral: '主将',
    bossSealOfficer: '敌将',
    bossSealShort: '将',
    musouCopyFallback1: '一骑当千',
    musouCopyFallback2: '破阵无双',
    hudPause: '暂停',
    hudSettings: '设置',
    hudAimCharging: '蓄力瞄准 · 松手齐射 · 闪避取消',
    hudMinimapSelf: '我方',
    hudMinimapAlly: '友军',
    hudMinimapFoe: '敌军',
    hudMinimapGoal: '目标',
    desktopHint: '点击画面锁定视角 · WASD 移动 · 左键/J 普攻 · 右键/K 蓄力 · Space 跃 · Shift/L 闪避 · I 无双 · R 回正 · Esc 暂停',

    touchMove: '移动',
    touchAttack: '普攻',
    touchCharge: '蓄力',
    touchJump: '跃',
    touchDodge: '闪避',
    touchMusou: '无双',
    touchTarget: '回正',

    pauseTitle: '战斗已暂停',
    pauseSub: '随时可调整设置、重开本战或更换武将',
    pauseSound: '音效',
    pauseSoundOn: '开启',
    pauseSoundOff: '静音',
    pauseSwap: '控杆布局',
    pauseSwapNormal: '左摇杆 / 右技能',
    pauseSwapSwapped: '右摇杆 / 左技能',
    pauseOrientation: '屏幕方向',
    pauseQuickSettings: '打开完整设置',

    settingsTitle: '设置与说明',
    settingsSubtitle: '偏好设置会自动保存至本地浏览器',
    setLanguage: '界面语言',
    setLangZh: '简体中文',
    setLangEn: 'English',
    setQuality: '3D 渲染画质',
    setQualityLow: '低（流畅省电）',
    setQualityMed: '中（均衡推荐）',
    setQualityHigh: '高（光影拉满）',
    setPowerSave: '省电降温模式',
    setPowerSaveOn: '开启（30帧低发热）',
    setPowerSaveOff: '关闭（60帧流畅）',
    setPowerSaveHint: '手机默认开启：限帧降温、关闭高耗阴影与动态降分辨率，大幅缓解发烫。',
    setAudio: '游戏音效与配乐',
    setAudioOn: '已开启',
    setAudioOff: '已静音',
    setWarBgm: '战乐 BGM',
    setCombatSfx: '打击音效',
    setTouchSection: '中小屏触控与横竖屏设置',
    setTouchModeLabel: '虚拟摇杆与技能键',
    setTouchAuto: '自动（仅中小屏/触屏）',
    setTouchOn: '始终开启',
    setTouchOff: '关闭（PC 键鼠）',
    setTouchActiveBadge: '当前已启用虚拟方向按键',
    setTouchStandbyBadge: '桌面宽屏模式（缩窄或触屏时自动启用）',
    setHandedness: '左右控杆布局',
    setHandLeftStick: '左手摇杆 · 右手技能',
    setHandRightStick: '右手摇杆 · 左手技能',
    setOrientation: '横竖屏切换',
    setOrientAuto: '自动跟随',
    setOrientLandscape: '横屏模式',
    setOrientPortrait: '竖屏模式',
    setOrientTip: '支持系统方向锁定及全屏自适应视图旋转，摇杆与视角拖拽会自动校准方向。',
    setControlsTitle: '键鼠与触控操作',
    helpDesktopLabel: '桌面键鼠：',
    helpGamepadLabel: '游戏手柄：',
    helpGamepadBody: '左摇杆移动，右摇杆旋转视角，X/□ 普攻，Y/△ 蓄力，A/× 跳跃，B/○ 或 RB 闪避，RT/LT 无双，LB 回正，Start 暂停。支持断线重连后自动恢复。',
    helpTouchLabel: '手机与平板触屏：',
    setControlsDesktop: 'WASD / 方向键移动｜鼠标或 Q/E 旋转视角｜左键 / J 普攻连招｜右键 / K 蓄力派生（黄忠中立长按瞄准）｜Space 跳跃｜Shift / L 闪避｜I 释放无双｜R 回正视角｜Esc 暂停',
    setControlsTouch: '左侧（或切换至右侧）浮动虚拟摇杆控制八向移动；空白区单指滑动旋转镜头；技能簇支持一键普攻、蓄力、跳、闪避、锁敌与无双爆发。',
    setCreditsTitle: '开源与资产署名',
    creditsFeaturesLabel: '核心特性：',
    creditsFeaturesBody: '自研 60 Hz 三维无双动作战斗、四大历史名关九条武将分支剧情、三项无双试炼，以及纯前端单文件离线打包运行。',
    creditsLibsLabel: '开源基础库与字体许可：',
    webglLostTitle: '图形设备中断提示',
    setCreditsBody: '基于 Three.js、Vue 3、Pinia 与 TypeScript 构建。三维武将及地形经纯前端 Draco/GLB 管线与程序化材质合成，单文件打包即可离线畅玩。',

    loadingTitle: '整军备战中',
    loadingErrorTitle: '战场加载失败',
    loadingFailedPrefix: '资源加载失败：',
    prologueKicker: '战前序幕',
    prologueSkipHint: '点击按钮或按空格键进入战场',

    resultVictory: '破阵大捷',
    resultDefeat: '败退整军',
    resultDefeatSeal: '败',
    resultRank: '战评',
    resultRankUp: '战评刷新',
    resultNewBestBanner: '刷新本战役个人最高战绩纪录！',
    resultChangeHero: '返回选将',
    resultKbdRetry: '再战',
    resultKbdTitle: '主界面',
    resultFreePrefix: '自由演武',
    rankCaptionS: '无双神将',
    rankCaptionA: '威震三军',
    rankCaptionB: '克敌制胜',
    rankCaptionC: '力战克敌',
    rankCaptionLose: '折戟沉沙',
    resultVictoryFallback: '凯旋而归',
    resultKos: '击破数',
    resultTime: '用时',
    resultMaxCombo: '最高连击',
    resultDamage: '承伤',
    resultNewRecord: '新纪录',
    resultUnlocks: '新解锁',
    resultTestAssistNote: '测试辅助模式不计入正式战绩档案',

    recordsTitle: '战绩档案馆',
    recordsSub: '记录各战役最高战评、击破与通关耗时',
    recordsTabStory: '主线战役',
    recordsTabTrial: '极限试炼',
    recordsNoRecord: '暂无通关记录',
    recordsTotalKos: '累计击破',
    recordsCleared: '已破关数',
    recordsUnlockedHeroes: '已解锁武将',
    recordsBestRank: '最佳战评',
    recordsBestTime: '最快用时',
    recordsBestKos: '最高击破',
    recordsTabHistory: '近期出征记录（胜 / 败同步）',
    recordsAttempts: '总出征',
    recordsWinLoss: '胜 / 败',
    recordsVictoryBadge: '凯旋',
    recordsDefeatBadge: '败北',
    recordsNotClearedYet: '未破关',
    recordsTriedFmt: '已挑战',
    recordsDefeatsFmt: '败',
    recordsNoHistory: '暂无出征记录，战役凯旋或败阵后都将自动同步归档。',
    recordsKoUnit: '击破',

    unitSec: '秒',
    unitMin: '分',
    contextLostMessage: 'WebGL 图形上下文意外中断，请等待恢复或点击重开本局。',
    combatBlock: '格挡',
    combatOfficerKo: '讨取!',
    bootSplashLoading: '正在装载 3D 武将与古战场…',
    bootSplashReady: '点将台就绪，鸣鼓开阵！',
  },
  en: {
    brandTitle: 'Three Kingdoms · Pozhen',
    brandSub: 'THREE KINGDOMS · THREE.JS 3D ACTION',
    brandKicker: '3D Musou Action · Single-File Offline Play',
    brandTagline: 'War drums thunder at twilight · Choose your battlefield and cleave through ten thousand',
    ariaGameModes: 'Game Modes',
    ariaUtilities: 'Utilities',
    modeBadgeStory: 'MAIN',
    modeBadgeTrial: 'TRIAL',
    modeBadgeFree: 'SANDBOX',
    modeEnter: 'Enter',
    modeTitleStory: 'Story Campaign',
    modeTitleTrial: 'Musou Trials',
    modeTitleFree: 'Free Practice',
    modeDescStory: 'Hulao · Changban · Chibi · Dingjun (4 Chapters, 9 Routes)',
    modeDescTrial: '1,000 KOs · Hold Changban Bridge · Boss Gauntlet',
    modeDescFree: 'Any 3D Battlefield · Pick Any Unlocked Officer',
    navRecords: 'Records',
    navControls: 'Controls',
    navSettings: 'Settings',
    navCredits: 'Credits',
    storageRestrictedNote: 'Local storage is restricted in this browser; records will persist for this session only.',
    dragTip: 'Drag to orbit hero',
    btnStory: 'Story Mode',
    btnTrial: 'Trial Mode',
    btnFree: 'Free Battle',
    btnRecords: 'Records',
    btnSettings: 'Settings & Guide',
    btnBack: 'Back',
    btnResume: 'Resume Battle',
    btnRestart: 'Restart',
    btnSwitchHero: 'Switch Hero / Stage',
    btnBackTitle: 'Main Menu',
    btnClose: 'Close',
    btnRetry: 'Retry',
    btnBeginBattle: 'Deploy',
    btnEnterBattle: 'Enter Battle',
    btnNextChapter: 'Next Chapter',
    btnResetRecords: 'Reset All Records',
    btnConfirmReset: 'Confirm Clear All Data',
    btnResetHint: 'Clears all stage ranks, best times, and hero unlocks.',

    selectTitleStory: 'Story · Select Hero & Stage',
    selectTitleTrial: 'Trial · Endurance & Gauntlet',
    selectTitleFree: 'Free Battle · Open Sandbox',
    labelSelectHero: 'Heroes',
    labelSelectStage: 'Stage',
    labelSelectMap: 'Battlefield',
    labelDifficulty: 'Difficulty',
    labelLocked: 'Locked',
    labelUnlocked: 'Unlocked',
    labelFreeTag: 'Free',
    btnDeploying: 'Deploying...',
    btnDeployBattle: 'Deploy to Battle',
    statAtk: 'ATK',
    statDef: 'DEF',
    statSpd: 'SPD',
    statRng: 'RNG',
    labelCompleted: 'Cleared',
    labelBest: 'Best',
    labelMusou: 'Musou Art',
    labelUnlockReq: 'Unlock Condition',
    unlockHintLubu: 'Clear Chapter I · Hulao Gate to unlock Lu Bu',

    diffEasy: 'Recruit',
    diffNormal: 'Veteran',
    diffHard: 'General',
    diffChaos: 'Chaos',

    stageLabelStory: 'Campaign',
    stageLabelTrial: 'Trials',
    stageLabelFree: 'Sandbox',

    hudChapter: 'Stage',
    hudObjective: 'Objective',
    hudKos: 'KOs',
    hudCombo: 'Hits',
    hudMusouReady: 'MUSOU READY',
    hudMusouReadyKey: 'MUSOU READY · I',
    hudMusouShort: 'MUSOU',
    hudMusouBurst: 'MUSOU ACTIVE',
    hudBowAim: 'BOW AIM',
    hudBossWarn: 'Enemy Charge! Evade Now',
    hudBossIncoming: 'INCOMING · DODGE',
    hudPoise: 'POISE',
    hudSfx: 'SFX',
    hudMute: 'Mute',
    hudFoeShort: 'Foe',
    hudAllyShort: 'Ally',
    hudChargeKeyDesktop: 'RMB/K',
    comboC2: 'C2 Launch',
    comboC3: 'C3 Stun Break',
    comboC4: 'C4 Sweep Knock',
    comboC5: 'C5 Shock Launch',
    comboC6: 'C6 Finisher',
    dlgDefaultSeal: '★',
    bossSealGeneral: 'GEN',
    bossSealOfficer: 'FOE',
    bossSealShort: 'GEN',
    musouCopyFallback1: 'UNRIVALED',
    musouCopyFallback2: 'PEERLESS',
    hudPause: 'Pause',
    hudSettings: 'Settings',
    hudAimCharging: 'Aiming · Release to Volley · Dodge to Cancel',
    hudMinimapSelf: 'You',
    hudMinimapAlly: 'Ally',
    hudMinimapFoe: 'Foe',
    hudMinimapGoal: 'Goal',
    desktopHint: 'Click to lock look · WASD Move · LMB/J Attack · RMB/K Charge · Space Jump · Shift/L Dodge · I Musou · R Center · Esc Pause',

    touchMove: 'MOVE',
    touchAttack: 'ATK',
    touchCharge: 'CHG',
    touchJump: 'JMP',
    touchDodge: 'EVD',
    touchMusou: 'MUSOU',
    touchTarget: 'CTR',

    pauseTitle: 'Battle Paused',
    pauseSub: 'Adjust controls, restart, or switch hero anytime',
    pauseSound: 'Audio',
    pauseSoundOn: 'On',
    pauseSoundOff: 'Muted',
    pauseSwap: 'Control Layout',
    pauseSwapNormal: 'Left Stick / Right Skills',
    pauseSwapSwapped: 'Right Stick / Left Skills',
    pauseOrientation: 'Orientation',
    pauseQuickSettings: 'Open Full Settings',

    settingsTitle: 'Settings & Guide',
    settingsSubtitle: 'Preferences are saved locally in your browser',
    setLanguage: 'Language',
    setLangZh: '简体中文',
    setLangEn: 'English',
    setQuality: '3D Graphics Quality',
    setQualityLow: 'Low (Performance)',
    setQualityMed: 'Medium (Balanced)',
    setQualityHigh: 'High (Full Effects)',
    setPowerSave: 'Thermal Power-Save',
    setPowerSaveOn: 'On (30 FPS Cool)',
    setPowerSaveOff: 'Off (60 FPS Full)',
    setPowerSaveHint: 'Enabled on mobile by default: 30 FPS cap, shadow off & adaptive DPR to reduce phone heat.',
    setAudio: 'Sound & Music',
    setAudioOn: 'Enabled',
    setAudioOff: 'Muted',
    setWarBgm: 'War BGM',
    setCombatSfx: 'Combat SFX',
    setTouchSection: 'Compact Screen Touch & Orientation',
    setTouchModeLabel: 'Virtual Joystick & Skill Keys',
    setTouchAuto: 'Auto (Mobile/Tablet)',
    setTouchOn: 'Always On',
    setTouchOff: 'Off (PC)',
    setTouchActiveBadge: 'Virtual Controls Active',
    setTouchStandbyBadge: 'Desktop Wide Mode (Auto-enabled on compact/touch screens)',
    setHandedness: 'Virtual Stick Handedness',
    setHandLeftStick: 'Left Stick · Right Skills',
    setHandRightStick: 'Right Stick · Left Skills',
    setOrientation: 'Screen Orientation',
    setOrientAuto: 'Auto',
    setOrientLandscape: 'Landscape',
    setOrientPortrait: 'Portrait',
    setOrientTip: 'Uses native orientation lock when supported, with automatic full-stage viewport rotation and recalibrated touch axes.',
    setControlsTitle: 'Controls Guide',
    helpDesktopLabel: 'Keyboard & Mouse:',
    helpGamepadLabel: 'Gamepad:',
    helpGamepadBody: 'Left Stick Move | Right Stick Orbit | X/Square Attack | Y/Triangle Charge | A/Cross Jump | B/Circle or RB Dodge | RT/LT Musou | LB Center Camera | Start Pause.',
    helpTouchLabel: 'Touch & Compact Screens:',
    setControlsDesktop: 'WASD/Arrows Move | Mouse or Q/E Orbit | LMB/J Attack | RMB/K Charge (Hold for Huang Zhong Bow) | Space Jump | Shift/L Dodge | I Musou | R Center Camera | Esc Pause',
    setControlsTouch: 'Drag the floating virtual stick to move in 8 directions. Swipe open space to orbit camera. Tap skill cluster for Attack, Charge, Jump, Dodge, Lock-on, and Musou.',
    setCreditsTitle: 'Open Source & Credits',
    creditsFeaturesLabel: 'Core Features:',
    creditsFeaturesBody: '60 Hz 3D Musou action combat, four historical chapters with nine hero routes, three Musou trials, and full offline single-file HTML packaging.',
    creditsLibsLabel: 'Open Source Libraries & Font:',
    webglLostTitle: 'WebGL Context Interrupted',
    setCreditsBody: 'Built with Three.js, Vue 3, Pinia, and TypeScript. Procedural 3D battlefields and hero rigs run fully client-side and ship as a standalone offline HTML bundle.',

    loadingTitle: 'Preparing Battlefield',
    loadingErrorTitle: 'Failed to Load Stage',
    loadingFailedPrefix: 'Asset load failed: ',
    prologueKicker: 'Prologue',
    prologueSkipHint: 'Tap button or press Space to enter battle',

    resultVictory: 'Victory',
    resultDefeat: 'Defeat',
    resultDefeatSeal: '✕',
    resultRank: 'Rank',
    resultRankUp: 'RECORD UP',
    resultNewBestBanner: 'New personal best achieved on this route!',
    resultChangeHero: 'Change Hero',
    resultKbdRetry: 'Retry',
    resultKbdTitle: 'Title',
    resultFreePrefix: 'Free',
    rankCaptionS: 'PEERLESS',
    rankCaptionA: 'VALIANT',
    rankCaptionB: 'VICTORIOUS',
    rankCaptionC: 'SURVIVED',
    rankCaptionLose: 'DEFEATED',
    resultVictoryFallback: 'VICTORY',
    resultKos: 'KOs',
    resultTime: 'Time',
    resultMaxCombo: 'Max Combo',
    resultDamage: 'Damage Taken',
    resultNewRecord: 'NEW',
    resultUnlocks: 'Unlocked',
    resultTestAssistNote: 'Test-assist sessions are not saved to official records',

    recordsTitle: 'Battle Records',
    recordsSub: 'Best ranks, KO totals, and clear times across campaigns',
    recordsTabStory: 'Campaign',
    recordsTabTrial: 'Trials',
    recordsNoRecord: 'Not cleared yet',
    recordsTotalKos: 'Total KOs',
    recordsCleared: 'Stages Cleared',
    recordsUnlockedHeroes: 'Heroes Unlocked',
    recordsBestRank: 'Best Rank',
    recordsBestTime: 'Best Time',
    recordsBestKos: 'Best KOs',
    recordsTabHistory: 'Recent Sorties (Wins & Defeats)',
    recordsAttempts: 'Sorties',
    recordsWinLoss: 'W / L',
    recordsVictoryBadge: 'VICTORY',
    recordsDefeatBadge: 'DEFEAT',
    recordsNotClearedYet: 'Not cleared',
    recordsTriedFmt: 'Tried',
    recordsDefeatsFmt: 'L',
    recordsNoHistory: 'No sorties archived yet. Every victory or defeat syncs here automatically.',
    recordsKoUnit: 'KOs',

    unitSec: 's',
    unitMin: 'm',
    contextLostMessage: 'WebGL graphics context was interrupted. Waiting for GPU recovery or restart battle.',
    combatBlock: 'BLOCK',
    combatOfficerKo: 'OFFICER KO!',
    bootSplashLoading: 'Loading 3D officers & battlefields…',
    bootSplashReady: 'War camp ready — sound the drums!',
  },
} as const;

export type UiTextKey = keyof typeof UI_TEXT.zh;

export function tText(locale: Locale, key: UiTextKey): string {
  return UI_TEXT[locale][key] ?? UI_TEXT.zh[key];
}

export function pickBi(locale: Locale, zh: string | undefined | null, en: string | undefined | null): string {
  if (locale === 'en') return (en && en.trim()) || zh || '';
  return (zh && zh.trim()) || en || '';
}

export function formatDuration(locale: Locale, sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (locale === 'en') {
    return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
  }
  return m > 0 ? `${m}分${String(r).padStart(2, '0')}秒` : `${r}秒`;
}

export function difficultyLabel(locale: Locale, diff: DifficultyId): string {
  const map: Record<DifficultyId, UiTextKey> = {
    easy: 'diffEasy',
    normal: 'diffNormal',
    hard: 'diffHard',
    chaos: 'diffChaos',
  };
  return tText(locale, map[diff]);
}

export function modeLabel(locale: Locale, mode: GameMode): string {
  if (mode === 'story') return tText(locale, 'btnStory');
  if (mode === 'trial') return tText(locale, 'btnTrial');
  return tText(locale, 'btnFree');
}

export function qualityLabel(locale: Locale, q: QualityTier): string {
  if (q === 'low') return tText(locale, 'setQualityLow');
  if (q === 'medium') return tText(locale, 'setQualityMed');
  return tText(locale, 'setQualityHigh');
}

export function stageProgressText(locale: Locale, mode: GameMode, stageId: StageId, kos: number, timerLeftSec: number | null): string {
  if (mode === 'trial' && stageId === 'slay') {
    return locale === 'en' ? `${kos} / 1000 KOs` : `${kos} / 1000 击破`;
  }
  if (mode === 'trial' && stageId === 'hold' && typeof timerLeftSec === 'number') {
    const left = Math.max(0, Math.ceil(timerLeftSec));
    return locale === 'en' ? `${left}s Left` : `剩余 ${left} 秒`;
  }
  return '';
}

/**
 * Computes software CSS viewport rotation angle (degrees clockwise: 0 or 90)
 * when the user requests Landscape or Portrait on a viewport whose physical
 * aspect does not match (e.g. desktop narrow window or mobile browser where
 * native screen.orientation.lock is unavailable).
 */
export function computeSoftwareRotationDeg(
  mode: OrientationMode,
  viewportW: number,
  viewportH: number
): 0 | 90 {
  if (mode === 'auto' || viewportW <= 0 || viewportH <= 0) return 0;
  const isCurrentlyLandscape = viewportW >= viewportH;
  if (mode === 'landscape' && !isCurrentlyLandscape) return 90;
  if (mode === 'portrait' && isCurrentlyLandscape) return 90;
  return 0;
}

/**
 * Converts a physical screen pointer delta (dx, dy) into local stage delta
 * when the root stage container is rotated clockwise by `rotationDeg` (0 | 90).
 *
 * When CSS applies `transform: rotate(90deg)`:
 *   local +X points toward physical +Y
 *   local +Y points toward physical -X
 * Therefore:
 *   localDx = +physicalDy
 *   localDy = -physicalDx
 */
export function rotateScreenDelta(
  physicalDx: number,
  physicalDy: number,
  rotationDeg: 0 | 90
): { dx: number; dy: number } {
  if (rotationDeg === 90) {
    return { dx: physicalDy, dy: -physicalDx };
  }
  return { dx: physicalDx, dy: physicalDy };
}

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface VirtualControlsProbe {
  mode: TouchControlsMode;
  stageWidth: number;
  stageHeight: number;
  pointerFine: boolean;
  pointerCoarse: boolean;
  hoverHover: boolean;
}

/**
 * Strict screen-size & primary-input gate for Virtual Joystick + Skill Buttons:
 * - Desktop / Large PC screens (width >= 900 && height >= 520 with fine hover mouse pointer) NEVER
 *   auto-spawn touch controls — even on touch-capable Windows laptops reporting maxTouchPoints > 0.
 * - Small & medium viewports (phones portrait/landscape, portrait tablets: width < 900 or low-height < 500)
 *   AND pure touch-first tablets (pointer: coarse without fine hover mouse, e.g. iPad landscape) auto-enable.
 */
export function shouldShowVirtualControls(probe: VirtualControlsProbe): boolean {
  if (probe.mode === 'on') return true;
  if (probe.mode === 'off') return false;

  const isSmallOrMediumViewport =
    probe.stageWidth < 900 || (probe.stageHeight < 500 && probe.stageWidth < 1024);
  if (isSmallOrMediumViewport) return true;

  // Pure touch-primary tablet (e.g., iPad 1024x768 landscape without mouse)
  const isTouchPrimaryDevice = probe.pointerCoarse && (!probe.pointerFine || !probe.hoverHover);
  return isTouchPrimaryDevice;
}

