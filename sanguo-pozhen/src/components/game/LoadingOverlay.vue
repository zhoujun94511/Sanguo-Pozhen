<template>
  <div class="loading-overlay">
    <div class="loading-box">
      <div class="loading-title">
        {{ store.loadingError ? store.t('loadingErrorTitle') : store.t('loadingTitle') }}
      </div>
      <div v-if="!store.loadingError" class="progress-wrap">
        <div class="progress-track">
          <div class="progress-bar" :style="{ width: `${store.loadingProgress}%` }" />
        </div>
        <div class="progress-meta">
          <span>{{ store.locale === 'en' ? store.loadingStageEn || store.loadingStage : store.loadingStage }}</span>
          <span>{{ Math.round(store.loadingProgress) }}%</span>
        </div>
      </div>

      <div v-else class="error-wrap">
        <p class="error-msg">{{ store.loadingError }}</p>
        <div class="error-actions">
          <button type="button" class="btn-retry" @click="store.retryBattle()">{{ store.t('btnRetry') }}</button>
          <button type="button" class="btn-back" @click="store.returnToTitle()">{{ store.t('btnBackTitle') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useGameStore } from '../../stores/useGameStore';
const store = useGameStore();
</script>

<style scoped>
.loading-overlay {
  position: absolute;
  inset: 0;
  z-index: 40;
  background: radial-gradient(circle at center, rgba(22, 26, 38, 0.94), rgba(8, 10, 16, 0.98));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.loading-box {
  width: min(440px, 92%);
  background: rgba(18, 22, 32, 0.92);
  border: 1px solid rgba(220, 182, 108, 0.45);
  border-radius: 14px;
  padding: 22px;
  color: #f6ecd6;
}

.loading-title {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 2px;
  margin-bottom: 14px;
  color: #f6d587;
}

.progress-track {
  height: 10px;
  background: rgba(0, 0, 0, 0.55);
  border-radius: 999px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.progress-bar {
  height: 100%;
  background: linear-gradient(90deg, #b83024, #f0bc58);
  transition: width 0.16s ease-out;
}

.progress-meta {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  font-size: 12px;
  color: #d6c5a3;
}

.error-msg {
  font-size: 13px;
  color: #ff9c90;
  line-height: 1.5;
  margin: 0 0 14px;
}

.error-actions {
  display: flex;
  gap: 10px;
}

.btn-retry,
.btn-back {
  flex: 1;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid rgba(220, 182, 108, 0.5);
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.btn-retry {
  background: #b83226;
  color: #fff;
}

.btn-back {
  background: rgba(30, 36, 48, 0.9);
  color: #e8dac0;
}
</style>
