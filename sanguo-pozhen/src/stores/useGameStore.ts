// Pinia store for serializable UI state & runtime commands.
// Zero Three.js scenes, mixers, textures, or crowd buffers ever enter reactive Pinia state!
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { detectDefaultPowerSave, detectDefaultQuality } from '../game/config/qualityConfig';
import { progressStore } from '../game/session/ProgressStore';
import {
  computeSoftwareRotationDeg,
  shouldShowVirtualControls,
  tText,
  type TouchControlsMode,
  type UiTextKey,
} from '../game/i18n/i18n';
import { CHAPTERS, chapterOpen } from '../game/sim/story/chapters.js';
import { TRIALS } from '../game/sim/story/trials.js';
import { CHARS, CHAR_ORDER } from '../game/sim/chars/index.js';
import { DIFFS, difficulty, setDifficulty } from '../game/sim/core/difficulty.js';
import type { BattleRuntime } from '../game/core/BattleRuntime';
import type {
  BattleEvent,
  BattleResultSummary,
  BattleStartRequest,
  CharacterId,
  DifficultyId,
  GameMode,
  HudSnapshot,
  Locale,
  MapId,
  OrientationMode,
  QualityTier,
  ScreenPhase,
  StageId,
} from '../game/types/contracts';

const PREFS_KEY = 'sanguo_pozhen_ui_prefs_v1';

interface SavedUiPrefs {
  locale?: Locale;
  swapTouchLayout?: boolean;
  orientationMode?: OrientationMode;
  touchControlsMode?: TouchControlsMode;
  quality?: QualityTier;
  powerSaveMode?: boolean;
  muted?: boolean;
  bgmEnabled?: boolean;
  sfxEnabled?: boolean;
}

function loadPrefs(): SavedUiPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedUiPrefs;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePrefs(prefs: SavedUiPrefs): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restriction errors in sandboxed iframes or file://
  }
}

function detectInitialLocale(): Locale {
  const saved = loadPrefs().locale;
  if (saved === 'zh' || saved === 'en') return saved;
  try {
    const lang = (navigator.language || '').toLowerCase();
    if (lang.startsWith('en')) return 'en';
  } catch {
    // ignore
  }
  return 'zh';
}

export interface PrologueState {
  stageId: StageId;
  charId: CharacterId;
  titleZh: string;
  titleEn: string;
  lines: string[];
  linesEn: string[];
  mapId: MapId;
}

export const useGameStore = defineStore('game', () => {
  // Non-reactive runtime reference (kept outside Pinia reactive proxy)
  let runtime: BattleRuntime | null = null;

  const initialPrefs = loadPrefs();

  const screen = ref<ScreenPhase>('title');
  const mode = ref<GameMode>('story');
  const selectedStageId = ref<StageId>('hulao');
  const selectedMapId = ref<MapId>('hulao');
  const selectedCharId = ref<CharacterId>('zhaoyun');
  const selectedDiff = ref<DifficultyId>((difficulty()?.id as DifficultyId) || 'normal');
  const locale = ref<Locale>(detectInitialLocale());
  const quality = ref<QualityTier>(
    initialPrefs.quality === 'low' || initialPrefs.quality === 'medium' || initialPrefs.quality === 'high'
      ? initialPrefs.quality
      : detectDefaultQuality()
  );
  const powerSaveMode = ref<boolean>(
    typeof initialPrefs.powerSaveMode === 'boolean' ? initialPrefs.powerSaveMode : detectDefaultPowerSave()
  );
  const muted = ref(Boolean(initialPrefs.muted));
  const bgmEnabled = ref(initialPrefs.bgmEnabled !== false);
  const sfxEnabled = ref(initialPrefs.sfxEnabled !== false);
  const swapTouchLayout = ref(Boolean(initialPrefs.swapTouchLayout));
  const orientationMode = ref<OrientationMode>(
    initialPrefs.orientationMode === 'landscape' || initialPrefs.orientationMode === 'portrait'
      ? initialPrefs.orientationMode
      : 'auto'
  );
  const touchControlsMode = ref<TouchControlsMode>(
    initialPrefs.touchControlsMode === 'on' || initialPrefs.touchControlsMode === 'off'
      ? initialPrefs.touchControlsMode
      : 'auto'
  );
  const showSettings = ref(false);
  const showCredits = ref(false);
  const showHelp = ref(false);

  // Responsive viewport telemetry updated by App.vue resize / media observers
  const viewportW = ref(typeof window !== 'undefined' ? window.innerWidth : 1280);
  const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 720);
  const pointerFine = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: fine)').matches
      : true
  );
  const pointerCoarse = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false
  );
  const hoverHover = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(hover: hover)').matches
      : true
  );
  const isCoarsePointer = computed(() => pointerCoarse.value && (!pointerFine.value || !hoverHover.value));

  // Effective stage rotation (0 or 90 deg) when user switches orientation on mismatched screen aspect
  const softwareRotationDeg = computed<0 | 90>(() =>
    computeSoftwareRotationDeg(orientationMode.value, viewportW.value, viewportH.value)
  );

  // Logical stage dimensions after applying software rotation
  const stageWidth = computed(() => (softwareRotationDeg.value === 90 ? viewportH.value : viewportW.value));
  const stageHeight = computed(() => (softwareRotationDeg.value === 90 ? viewportW.value : viewportH.value));
  const isCompactViewport = computed(
    () => stageWidth.value < 900 || (stageHeight.value < 500 && stageWidth.value < 1024)
  );
  const isSmallPhone = computed(() => stageWidth.value <= 480 || stageHeight.value <= 430);
  const isLandscapeStage = computed(() => stageWidth.value >= stageHeight.value);

  // Unified strict gate: ONLY small/medium screens or pure touch-primary tablets trigger virtual controls;
  // desktop large-screen PCs stay clean keyboard+mouse unless explicitly forced via Settings!
  const virtualControlsActive = computed(() =>
    shouldShowVirtualControls({
      mode: touchControlsMode.value,
      stageWidth: stageWidth.value,
      stageHeight: stageHeight.value,
      pointerFine: pointerFine.value,
      pointerCoarse: pointerCoarse.value,
      hoverHover: hoverHover.value,
    })
  );

  const loadingProgress = ref(0);
  const loadingStage = ref('');
  const loadingStageEn = ref('');
  const loadingError = ref<string | null>(null);
  const isDeploying = ref(false);
  let activeSessionId = 0;
  const prologue = ref<PrologueState | null>(null);
  const hud = ref<HudSnapshot | null>(null);
  const result = ref<BattleResultSummary | null>(null);
  const portraits = ref<Record<string, string>>({});
  const recordsRevision = ref(0);
  const contextLostMessage = ref<string | null>(null);
  const lastRequest = ref<BattleStartRequest | null>(null);

  function persistPrefs(): void {
    savePrefs({
      locale: locale.value,
      swapTouchLayout: swapTouchLayout.value,
      orientationMode: orientationMode.value,
      touchControlsMode: touchControlsMode.value,
      quality: quality.value,
      powerSaveMode: powerSaveMode.value,
      muted: muted.value,
      bgmEnabled: bgmEnabled.value,
      sfxEnabled: sfxEnabled.value,
    });
  }

  function t(key: UiTextKey): string {
    return tText(locale.value, key);
  }

  function updateViewportMetrics(): void {
    if (typeof window === 'undefined') return;
    viewportW.value = window.innerWidth || document.documentElement.clientWidth || 1280;
    viewportH.value = window.innerHeight || document.documentElement.clientHeight || 720;
    if (typeof window.matchMedia === 'function') {
      // Do NOT use navigator.maxTouchPoints > 0 here: touch-capable Windows PCs/laptops report maxTouchPoints >= 1
      // even when playing on a large desktop monitor with keyboard + mouse!
      pointerFine.value = window.matchMedia('(pointer: fine)').matches;
      pointerCoarse.value = window.matchMedia('(pointer: coarse)').matches;
      hoverHover.value = window.matchMedia('(hover: hover)').matches;
    }
  }

  function setTouchControlsMode(next: TouchControlsMode): void {
    touchControlsMode.value = next;
    runtime?.audio.playUiClick(520);
    persistPrefs();
  }

  function setLocale(next: Locale): void {
    if (locale.value === next) return;
    locale.value = next;
    try {
      document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
    } catch {
      // ignore
    }
    runtime?.setLocale(next);
    runtime?.audio.playUiClick(560);
    persistPrefs();
  }

  function toggleLocale(): void {
    setLocale(locale.value === 'zh' ? 'en' : 'zh');
  }

  function setOrientationMode(next: OrientationMode): void {
    orientationMode.value = next;
    runtime?.audio.playUiClick(540);
    persistPrefs();

    // Attempt native Screen Orientation API lock when available (PWA / fullscreen mobile)
    try {
      const ori = (window.screen as Screen & {
        orientation?: ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
      }).orientation;
      if (ori) {
        if (next === 'auto') {
          ori.unlock?.();
        } else if (typeof ori.lock === 'function') {
          void ori.lock(next).catch(() => {
            // Silently fall back to software CSS viewport rotation
          });
        }
      }
    } catch {
      // Software CSS rotation seamlessly handles all desktop & mobile browsers
    }
  }

  const storageRestricted = computed(() => {
    void recordsRevision.value;
    return progressStore.isRestricted();
  });

  const chaptersList = computed(() => {
    void recordsRevision.value;
    return CHAPTERS.map((m, idx) => ({
      id: m.CH.id as MapId,
      numZh: m.CH.num.zh as string,
      numEn: (m.CH.num.en as string) || `Chapter ${idx + 1}`,
      titleZh: m.CH.title.zh as string,
      titleEn: m.CH.title.en as string,
      eraZh: m.CH.era.zh as string,
      eraEn: (m.CH.era.en as string) || (m.CH.era.zh as string),
      seal: m.CH.seal as string,
      mapId: m.CH.map as MapId,
      heroes: m.CH.heroes as CharacterId[],
      open: chapterOpen(idx),
      bestRank: progressStore.getClearedRank(m.CH.id as StageId) || null,
      best: progressStore.getBest(m.CH.id as StageId),
      attempts: progressStore.getStageAttemptStats(m.CH.id as StageId),
    }));
  });

  const trialsList = computed(() => {
    void recordsRevision.value;
    return TRIALS.map((m) => ({
      id: m.CH.id as StageId,
      titleZh: m.CH.title.zh as string,
      titleEn: m.CH.title.en as string,
      seal: m.CH.seal as string,
      mapId: m.CH.map as MapId,
      lock: progressStore.getLockReason(m.CH.id),
      best: progressStore.getBest(m.CH.id as StageId),
      attempts: progressStore.getStageAttemptStats(m.CH.id as StageId),
    }));
  });

  const battleHistory = computed(() => {
    void recordsRevision.value;
    return progressStore.getHistory();
  });

  const recordsSummary = computed(() => {
    void recordsRevision.value;
    const hist = progressStore.getHistory();
    let wins = 0;
    let losses = 0;
    let totalKos = 0;
    for (const h of hist) {
      if (h.win) wins++;
      else losses++;
      totalKos += h.kos || 0;
    }
    const clearedChapters = CHAPTERS.filter((m) => !!progressStore.getClearedRank(m.CH.id as StageId)).length;
    const clearedTrials = TRIALS.filter((m) => !!progressStore.getClearedRank(m.CH.id as StageId)).length;
    return {
      totalAttempts: hist.length,
      wins,
      losses,
      totalKos,
      clearedStages: clearedChapters + clearedTrials,
      totalStages: CHAPTERS.length + TRIALS.length,
    };
  });

  const charactersList = computed(() => {
    void recordsRevision.value;
    return CHAR_ORDER.map((id) => {
      const ch = CHARS[id as CharacterId];
      const lock = id === 'lubu' ? progressStore.getLockReason('lubu') : null;
      return {
        id: id as CharacterId,
        nameZh: ch.name.zh,
        nameEn: ch.name.en,
        courtesyZh: ch.courtesy.zh,
        courtesyEn: ch.courtesy.en,
        seal: ch.seal,
        titleZh: ch.title.zh,
        titleEn: ch.title.en,
        motto: ch.motto,
        weaponZh: ch.weapon.zh,
        weaponEn: ch.weapon.en,
        bioTextZh: Array.isArray(ch.bio.zh) ? ch.bio.zh.join(' ') : String(ch.bio.zh || ''),
        bioTextEn: Array.isArray(ch.bio.en) ? ch.bio.en.join(' ') : String(ch.bio.en || ''),
        stats: ch.stats,
        musouZh: ch.musou.zh,
        musouEn: ch.musou.en,
        accent: ch.accent,
        locked: !!lock,
        lockRuleZh: lock?.rule?.[0] || '',
        lockRuleEn: lock?.rule?.[1] || '',
      };
    });
  });

  const difficultiesList = computed(() => {
    void recordsRevision.value;
    return DIFFS.map((d) => {
      const lock = d.id === 'chaos' ? progressStore.getLockReason('chaos') : null;
      return {
        id: d.id as DifficultyId,
        zh: d.zh,
        en: d.en,
        lineZh: d.line[0],
        lineEn: d.line[1] || d.line[0],
        rankMax: d.rankMax,
        locked: !!lock,
        lockRuleZh: lock?.rule?.[0] || '',
        lockRuleEn: lock?.rule?.[1] || '',
      };
    });
  });

  function bindRuntime(rt: BattleRuntime | null): void {
    runtime = rt;
    if (rt) {
      rt.setLocale(locale.value);
      rt.audio.setMuted(muted.value);
      rt.audio.setBgmEnabled(bgmEnabled.value);
      rt.audio.setSfxEnabled(sfxEnabled.value);
      rt.setQuality(quality.value);
      rt.setPowerSaveMode(powerSaveMode.value);
      if (screen.value === 'select') {
        void rt.showPreviewOfficer(selectedCharId.value, 'select');
      } else {
        rt.showTitleStage();
      }
    }
  }

  function unlockAudio(): void {
    runtime?.audio.unlock();
  }

  function getRuntime(): BattleRuntime | null {
    return runtime;
  }

  function handleHudSnapshot(snap: HudSnapshot): void {
    hud.value = snap;
  }

  function handlePortraitReady(id: string, url: string): void {
    portraits.value = { ...portraits.value, [id]: url };
  }

  function handleRuntimeEvent(ev: BattleEvent): void {
    // Ignore stale events from superseded battle sessions (global WebGL context events always pass through)
    if ('sessionId' in ev && ev.sessionId > 0) {
      if (ev.type === 'loading' && ev.sessionId > activeSessionId) {
        activeSessionId = ev.sessionId;
      } else if (ev.sessionId < activeSessionId) {
        return;
      }
    }
    switch (ev.type) {
      case 'loading':
        screen.value = 'loading';
        loadingProgress.value = ev.progress;
        loadingStage.value = ev.stage;
        loadingStageEn.value = ev.stageEn || ev.stage;
        loadingError.value = null;
        break;
      case 'loading-error':
        isDeploying.value = false;
        screen.value = 'loading';
        loadingError.value = ev.message;
        break;
      case 'prologue':
        isDeploying.value = false;
        prologue.value = {
          stageId: ev.stageId,
          charId: ev.charId,
          titleZh: ev.titleZh,
          titleEn: ev.titleEn,
          lines: ev.lines,
          linesEn: ev.linesEn || [],
          mapId: ev.mapId,
        };
        screen.value = 'prologue';
        break;
      case 'ready':
        isDeploying.value = false;
        prologue.value = null;
        result.value = null;
        screen.value = 'battle';
        break;
      case 'paused':
        screen.value = ev.paused ? 'paused' : 'battle';
        break;
      case 'result':
        isDeploying.value = false;
        result.value = ev.summary;
        recordsRevision.value++;
        screen.value = 'result';
        break;
      case 'context-lost':
        contextLostMessage.value = ev.message;
        break;
      case 'context-restored':
        contextLostMessage.value = null;
        break;
    }
  }

  function openModeSelect(nextMode?: GameMode): void {
    runtime?.audio.unlock();
    runtime?.audio.playUiClick(520);
    if (nextMode) {
      mode.value = nextMode;
      if (nextMode === 'story') {
        selectedStageId.value = 'hulao';
        selectedMapId.value = 'hulao';
        selectedCharId.value = 'liubei';
      } else if (nextMode === 'trial') {
        selectedStageId.value = 'slay';
        selectedMapId.value = 'dingjun';
      } else {
        selectedStageId.value = 'changban';
        selectedMapId.value = 'changban';
        selectedCharId.value = 'zhaoyun';
      }
      screen.value = 'select';
      void runtime?.showPreviewOfficer(selectedCharId.value, 'select');
    } else {
      screen.value = 'mode';
    }
  }

  function openRecords(): void {
    runtime?.audio.playUiClick(480);
    recordsRevision.value++;
    screen.value = 'records';
  }

  function pickStage(stageId: StageId, mapId: MapId, allowedHeroes?: CharacterId[]): void {
    runtime?.audio.playUiClick(560);
    selectedStageId.value = stageId;
    selectedMapId.value = mapId;
    if (allowedHeroes && allowedHeroes.length > 0 && !allowedHeroes.includes(selectedCharId.value)) {
      pickChar(allowedHeroes[0]);
    }
  }

  function pickChar(charId: CharacterId): void {
    if (charId === 'lubu' && !progressStore.isUnlocked('lubu')) return;
    runtime?.audio.playUiClick(600);
    selectedCharId.value = charId;
    void runtime?.showPreviewOfficer(charId, 'select');
  }

  function pickDifficulty(diffId: DifficultyId): void {
    if (diffId === 'chaos' && !progressStore.isUnlocked('chaos')) return;
    runtime?.audio.playUiClick(540);
    selectedDiff.value = diffId;
    setDifficulty(diffId);
  }

  function setQualityTier(tier: QualityTier): void {
    quality.value = tier;
    runtime?.setQuality(tier);
    persistPrefs();
  }

  function setPowerSaveMode(enabled: boolean): void {
    powerSaveMode.value = enabled;
    runtime?.setPowerSaveMode(enabled);
    runtime?.audio.playUiClick(520);
    persistPrefs();
  }

  function toggleMute(): void {
    muted.value = !muted.value;
    runtime?.audio.unlock();
    runtime?.audio.setMuted(muted.value);
    persistPrefs();
  }

  function setBgmEnabled(val: boolean): void {
    bgmEnabled.value = val;
    runtime?.audio.unlock();
    runtime?.audio.setBgmEnabled(val);
    if (val && muted.value) {
      muted.value = false;
      runtime?.audio.setMuted(false);
    }
    runtime?.audio.playUiClick(587.33);
    persistPrefs();
  }

  function setSfxEnabled(val: boolean): void {
    sfxEnabled.value = val;
    runtime?.audio.unlock();
    runtime?.audio.setSfxEnabled(val);
    if (val && muted.value) {
      muted.value = false;
      runtime?.audio.setMuted(false);
    }
    if (val) runtime?.audio.playUiClick(659.25);
    persistPrefs();
  }

  function toggleSwapTouchLayout(): void {
    swapTouchLayout.value = !swapTouchLayout.value;
    runtime?.audio.playUiClick(520);
    persistPrefs();
  }

  function setSwapTouchLayout(val: boolean): void {
    if (swapTouchLayout.value === val) return;
    swapTouchLayout.value = val;
    runtime?.audio.playUiClick(520);
    persistPrefs();
  }

  function openSettingsFromBattle(): void {
    if (screen.value === 'battle') {
      runtime?.pause();
    }
    showSettings.value = true;
  }

  async function deployBattle(override?: Partial<BattleStartRequest>): Promise<void> {
    if (!runtime || isDeploying.value) return;
    isDeploying.value = true;
    runtime.audio.unlock();
    runtime.audio.playUiConfirm();
    const req: BattleStartRequest = {
      mode: mode.value,
      stageId: selectedStageId.value,
      mapId: selectedMapId.value,
      charId: selectedCharId.value,
      difficulty: selectedDiff.value,
      seed: Math.floor(Date.now() % 1000000),
      ...override,
    };
    lastRequest.value = req;
    contextLostMessage.value = null;
    loadingError.value = null;
    try {
      await runtime.start(req);
    } finally {
      isDeploying.value = false;
    }
  }

  function confirmPrologue(): void {
    runtime?.audio.playUiClick(640);
    runtime?.confirmPrologue();
  }

  function pauseBattle(): void {
    runtime?.pause();
  }

  function resumeBattle(): void {
    runtime?.audio.playUiClick(580);
    runtime?.resume();
  }

  async function retryBattle(): Promise<void> {
    if (!lastRequest.value) return;
    runtime?.audio.playUiClick(620);
    await deployBattle({ ...lastRequest.value, skipPrologue: true });
  }

  function returnToTitle(): void {
    runtime?.audio.playUiClick(440);
    isDeploying.value = false;
    activeSessionId++;
    contextLostMessage.value = null;
    loadingError.value = null;
    result.value = null;
    prologue.value = null;
    hud.value = null;
    screen.value = 'title';
    runtime?.returnToMenu(selectedCharId.value, 'title');
  }

  function returnToSelect(): void {
    runtime?.audio.playUiClick(460);
    isDeploying.value = false;
    activeSessionId++;
    result.value = null;
    prologue.value = null;
    hud.value = null;
    screen.value = 'select';
    runtime?.returnToMenu(selectedCharId.value, 'select');
  }

  return {
    screen,
    mode,
    selectedStageId,
    selectedMapId,
    selectedCharId,
    selectedDiff,
    locale,
    quality,
    powerSaveMode,
    muted,
    bgmEnabled,
    sfxEnabled,
    swapTouchLayout,
    orientationMode,
    touchControlsMode,
    showSettings,
    showCredits,
    showHelp,
    viewportW,
    viewportH,
    isCoarsePointer,
    softwareRotationDeg,
    stageWidth,
    stageHeight,
    isCompactViewport,
    isSmallPhone,
    isLandscapeStage,
    virtualControlsActive,
    loadingProgress,
    loadingStage,
    loadingStageEn,
    loadingError,
    isDeploying,
    prologue,
    hud,
    result,
    portraits,
    recordsRevision,
    contextLostMessage,
    storageRestricted,
    chaptersList,
    trialsList,
    battleHistory,
    recordsSummary,
    charactersList,
    difficultiesList,
    t,
    updateViewportMetrics,
    setLocale,
    toggleLocale,
    setOrientationMode,
    setTouchControlsMode,
    bindRuntime,
    getRuntime,
    handleHudSnapshot,
    handlePortraitReady,
    handleRuntimeEvent,
    openModeSelect,
    openRecords,
    pickStage,
    pickChar,
    pickDifficulty,
    setQualityTier,
    setPowerSaveMode,
    toggleMute,
    setBgmEnabled,
    setSfxEnabled,
    unlockAudio,
    toggleSwapTouchLayout,
    setSwapTouchLayout,
    openSettingsFromBattle,
    deployBattle,
    confirmPrologue,
    pauseBattle,
    resumeBattle,
    retryBattle,
    returnToTitle,
    returnToSelect,
  };
});
