<template>
  <div
    class="app-root"
    :class="{
      'stage-rotated': store.softwareRotationDeg === 90,
      'stage-compact': store.isCompactViewport,
      'stage-small': store.isSmallPhone,
      'stage-landscape': store.isLandscapeStage,
      'stage-portrait': !store.isLandscapeStage,
    }"
    :style="rootStyle"
    @pointerup.capture="store.unlockAudio()"
    @click.capture="store.unlockAudio()"
    @keydown.capture="store.unlockAudio()"
  >
    <!-- Persistent single Three.js WebGL canvas host -->
    <GameCanvas />

    <!-- Screen overlays driven cleanly by Pinia state -->
    <TitleScreen v-if="store.screen === 'title'" />
    <SelectScreen v-else-if="store.screen === 'mode' || store.screen === 'select'" />
    <LoadingOverlay v-else-if="store.screen === 'loading'" />
    <PrologueOverlay v-else-if="store.screen === 'prologue'" />
    <BattleHud v-else-if="store.screen === 'battle' || store.screen === 'paused'" />
    <ResultScreen v-else-if="store.screen === 'result'" />
    <RecordsModal v-else-if="store.screen === 'records'" />

    <PauseModal v-if="store.screen === 'paused'" />
    <SettingsCreditsModal />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { useGameStore } from './stores/useGameStore';
import GameCanvas from './components/game/GameCanvas.vue';
import TitleScreen from './components/game/TitleScreen.vue';
import SelectScreen from './components/game/SelectScreen.vue';
import LoadingOverlay from './components/game/LoadingOverlay.vue';
import PrologueOverlay from './components/game/PrologueOverlay.vue';
import BattleHud from './components/game/BattleHud.vue';
import PauseModal from './components/game/PauseModal.vue';
import ResultScreen from './components/game/ResultScreen.vue';
import RecordsModal from './components/game/RecordsModal.vue';
import SettingsCreditsModal from './components/game/SettingsCreditsModal.vue';

const store = useGameStore();

const rootStyle = computed(() => {
  if (store.softwareRotationDeg === 90) {
    return {
      width: `${store.viewportH}px`,
      height: `${store.viewportW}px`,
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%) rotate(90deg)',
    };
  }
  return {
    width: '100%',
    height: '100%',
    top: '0px',
    left: '0px',
    transform: 'none',
  };
});

function onViewportChange() {
  store.updateViewportMetrics();
}

let fineMediaQuery: MediaQueryList | null = null;
let coarseMediaQuery: MediaQueryList | null = null;
let hoverMediaQuery: MediaQueryList | null = null;
const splashTimers: number[] = [];

function dismissBootSplash() {
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  const fill = document.getElementById('boot-splash-fill');
  const status = document.getElementById('boot-splash-status');
  if (fill) fill.style.width = '68%';
  if (status) status.textContent = store.t('bootSplashLoading');

  splashTimers.push(
    window.setTimeout(() => {
      if (fill) fill.style.width = '100%';
      if (status) status.textContent = store.t('bootSplashReady');
    }, 180),
    window.setTimeout(() => {
      splash.classList.add('fade-out');
      splashTimers.push(window.setTimeout(() => splash.remove(), 440));
    }, 420)
  );
}

onMounted(() => {
  store.updateViewportMetrics();
  document.documentElement.lang = store.locale === 'en' ? 'en' : 'zh-CN';
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', onViewportChange);
  window.visualViewport?.addEventListener('resize', onViewportChange);
  if (typeof window.matchMedia === 'function') {
    fineMediaQuery = window.matchMedia('(pointer: fine)');
    coarseMediaQuery = window.matchMedia('(pointer: coarse)');
    hoverMediaQuery = window.matchMedia('(hover: hover)');
    fineMediaQuery.addEventListener?.('change', onViewportChange);
    coarseMediaQuery.addEventListener?.('change', onViewportChange);
    hoverMediaQuery.addEventListener?.('change', onViewportChange);
  }
  dismissBootSplash();
});

onBeforeUnmount(() => {
  while (splashTimers.length > 0) {
    const id = splashTimers.pop();
    if (typeof id === 'number') window.clearTimeout(id);
  }
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('orientationchange', onViewportChange);
  window.visualViewport?.removeEventListener('resize', onViewportChange);
  fineMediaQuery?.removeEventListener?.('change', onViewportChange);
  coarseMediaQuery?.removeEventListener?.('change', onViewportChange);
  hoverMediaQuery?.removeEventListener?.('change', onViewportChange);
});
</script>

<style scoped>
.app-root {
  position: fixed;
  overflow: hidden;
  transform-origin: center center;
  background: #10141e;
}
</style>
