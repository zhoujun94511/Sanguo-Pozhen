<template>
  <div v-if="store.prologue" class="prologue-overlay">
    <div class="prologue-scroll">
      <div class="prologue-eyebrow">
        {{ store.locale === 'en' ? store.t('prologueKicker') : store.prologue.titleEn }}
      </div>
      <h2 class="prologue-title">
        {{ store.locale === 'en' ? store.prologue.titleEn : store.prologue.titleZh }}
      </h2>
      <div class="prologue-lines">
        <p v-for="(line, i) in displayLines" :key="i" class="prologue-line">
          {{ line }}
        </p>
      </div>
      <div class="prologue-actions">
        <button type="button" class="btn-start" @click="store.confirmPrologue()">
          {{ store.t('btnEnterBattle') }}
        </button>
        <p class="skip-hint">{{ store.t('prologueSkipHint') }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { useGameStore } from '../../stores/useGameStore';

const store = useGameStore();

const displayLines = computed(() => {
  if (!store.prologue) return [];
  if (store.locale === 'en' && store.prologue.linesEn?.length) {
    return store.prologue.linesEn;
  }
  return store.prologue.lines;
});

function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    store.confirmPrologue();
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown));
</script>

<style scoped>
.prologue-overlay {
  position: absolute;
  inset: 0;
  z-index: 35;
  background: radial-gradient(circle at center, rgba(16, 18, 24, 0.82), rgba(6, 8, 12, 0.94));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.prologue-scroll {
  width: min(620px, 92%);
  max-height: 88%;
  overflow-y: auto;
  background: linear-gradient(180deg, rgba(28, 24, 19, 0.95), rgba(18, 16, 14, 0.95));
  border: 1.5px solid rgba(218, 178, 102, 0.58);
  border-radius: 14px;
  padding: 24px 26px;
  color: #f4e8ce;
  text-align: center;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7);
}

.prologue-eyebrow {
  font-size: 11px;
  letter-spacing: 3px;
  color: #c8ad7c;
  text-transform: uppercase;
}

.prologue-title {
  font-family: 'SanguoBrush', serif;
  font-size: clamp(26px, 5vw, 38px);
  margin: 6px 0 14px;
  color: #f8d98b;
  letter-spacing: 4px;
}

.prologue-lines {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  margin: 0 auto 22px;
  padding: 14px 12px 0;
  max-width: 520px;
  border-top: 1px solid rgba(218, 178, 102, 0.28);
  text-align: center;
}

.prologue-line {
  margin: 0;
  font-size: 15px;
  line-height: 1.72;
  letter-spacing: 0.8px;
  color: #efe2c4;
}

.btn-start {
  padding: 11px 38px;
  border-radius: 999px;
  border: 1.5px solid #ffe08a;
  background: linear-gradient(95deg, #b82e22, #e07624);
  color: #fffaf0;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 3px;
  white-space: nowrap;
  cursor: pointer;
}

.skip-hint {
  margin: 8px 0 0;
  font-size: 11px;
  color: #b7a687;
}
</style>
