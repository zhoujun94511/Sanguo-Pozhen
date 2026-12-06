<template>
  <div class="pause-modal">
    <div class="pause-card">
      <h2 class="pause-title">{{ store.t('pauseTitle') }}</h2>
      <p class="pause-sub">{{ store.t('pauseSub') }}</p>

      <!-- Quick compact-screen touch toggles right inside Pause overlay -->
      <div v-if="store.virtualControlsActive" class="quick-touch-bar">
        <button type="button" class="q-chip" @click="store.toggleSwapTouchLayout()">
          {{ store.swapTouchLayout ? store.t('pauseSwapSwapped') : store.t('pauseSwapNormal') }}
        </button>
        <button type="button" class="q-chip" @click="cycleOrientation()">
          {{ store.t('pauseOrientation') }}: {{ orientationLabel }}
        </button>
      </div>

      <div class="pause-actions">
        <button type="button" class="p-btn primary" @click="store.resumeBattle()">
          {{ store.t('btnResume') }}
        </button>
        <button type="button" class="p-btn" @click="store.retryBattle()">
          {{ store.t('btnRestart') }}
        </button>
        <button type="button" class="p-btn" @click="store.showSettings = true">
          {{ store.t('pauseQuickSettings') }}
        </button>
        <button type="button" class="p-btn" @click="store.returnToSelect()">
          {{ store.t('btnSwitchHero') }}
        </button>
        <button type="button" class="p-btn danger" @click="store.returnToTitle()">
          {{ store.t('btnBackTitle') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useGameStore } from '../../stores/useGameStore';

const store = useGameStore();

const orientationLabel = computed(() => {
  if (store.orientationMode === 'landscape') return store.t('setOrientLandscape');
  if (store.orientationMode === 'portrait') return store.t('setOrientPortrait');
  return store.t('setOrientAuto');
});

function cycleOrientation() {
  const order = ['auto', 'landscape', 'portrait'] as const;
  const idx = order.indexOf(store.orientationMode);
  store.setOrientationMode(order[(idx + 1) % order.length]);
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.repeat && !store.showSettings) {
    e.preventDefault();
    store.resumeBattle();
  }
}

onMounted(() => window.addEventListener('keydown', handleKeyDown));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeyDown));
</script>

<style scoped>
.pause-modal {
  position: absolute;
  inset: 0;
  z-index: 45;
  background: rgba(8, 10, 16, 0.72);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.pause-card {
  width: min(360px, 92%);
  max-height: 92%;
  overflow-y: auto;
  background: rgba(18, 22, 32, 0.96);
  border: 1px solid rgba(220, 182, 108, 0.5);
  border-radius: 14px;
  padding: 20px;
  color: #f6ecd6;
  text-align: center;
}

.pause-title {
  margin: 0 0 4px;
  font-size: 21px;
  letter-spacing: 3px;
  color: #f6d587;
}

.pause-sub {
  margin: 0 0 14px;
  font-size: 12px;
  color: #bfb093;
}

.quick-touch-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-bottom: 12px;
}

.q-chip {
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(240, 198, 104, 0.45);
  background: rgba(42, 36, 22, 0.85);
  color: #ffe28a;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.pause-actions {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.p-btn {
  padding: 10px;
  border-radius: 8px;
  border: 1px solid rgba(220, 182, 108, 0.35);
  background: rgba(28, 34, 48, 0.85);
  color: #f5ead2;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.p-btn.primary {
  background: linear-gradient(95deg, #b82e22, #e07624);
  border-color: #ffe08a;
  color: #fff;
}

.p-btn.danger {
  border-color: rgba(235, 92, 82, 0.45);
  color: #ffada4;
}
</style>
