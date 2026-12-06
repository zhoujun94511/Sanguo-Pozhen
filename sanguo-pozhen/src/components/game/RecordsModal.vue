<template>
  <div class="records-overlay">
    <div class="records-card">
      <div class="rec-head">
        <h2>{{ store.t('recordsTitle') }}</h2>
        <button type="button" class="close-btn" @click="store.returnToTitle()">{{ store.t('btnClose') }}</button>
      </div>

      <!-- Summary KPI bar (syncs both victories & defeats live) -->
      <div class="rec-kpi-bar">
        <div class="kpi-box">
          <span class="kpi-label">{{ store.t('recordsCleared') }}</span>
          <strong class="kpi-val">{{ store.recordsSummary.clearedStages }} / {{ store.recordsSummary.totalStages }}</strong>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">{{ store.t('recordsWinLoss') }}</span>
          <strong class="kpi-val">{{ store.recordsSummary.wins }} / {{ store.recordsSummary.losses }}</strong>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">{{ store.t('recordsTotalKos') }}</span>
          <strong class="kpi-val">{{ store.recordsSummary.totalKos }}</strong>
        </div>
      </div>

      <div class="rec-section">
        <h3>{{ store.t('recordsTabStory') }}</h3>
        <div class="rec-grid">
          <div v-for="ch in store.chaptersList" :key="ch.id" class="rec-item">
            <div class="rec-name">
              {{ store.locale === 'en' ? `${ch.numEn} · ${ch.titleEn}` : `${ch.numZh} · ${ch.titleZh}` }}
            </div>
            <div class="rec-meta">
              <span>
                {{ ch.open ? store.t('labelUnlocked') : store.t('labelLocked') }}
              </span>
              <span v-if="ch.best" class="rec-win-text">
                {{ ch.best.rank }} · {{ ch.best.kos }} {{ store.t('recordsKoUnit') }} · {{ formatDuration(store.locale, ch.best.time) }}
              </span>
              <span v-else-if="ch.attempts" class="rec-attempt-text">
                {{ store.t('recordsNotClearedYet') }} · {{ store.t('recordsTriedFmt') }} {{ ch.attempts.total }} ({{ ch.attempts.losses }}{{ store.t('recordsDefeatsFmt') }}) · {{ store.t('recordsBestKos') }} {{ ch.attempts.bestKos }}
              </span>
              <span v-else>{{ store.t('recordsNoRecord') }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="rec-section">
        <h3>{{ store.t('recordsTabTrial') }}</h3>
        <div class="rec-grid">
          <div v-for="tr in store.trialsList" :key="tr.id" class="rec-item">
            <div class="rec-name">{{ store.locale === 'en' ? tr.titleEn : tr.titleZh }}</div>
            <div class="rec-meta">
              <span>
                {{
                  tr.lock
                    ? store.locale === 'en'
                      ? tr.lock.rule[1] || tr.lock.rule[0]
                      : tr.lock.rule[0]
                    : store.t('labelUnlocked')
                }}
              </span>
              <span v-if="tr.best" class="rec-win-text">
                {{ tr.best.rank }} · {{ tr.best.kos }} {{ store.t('recordsKoUnit') }} · {{ formatDuration(store.locale, tr.best.time) }}
              </span>
              <span v-else-if="tr.attempts" class="rec-attempt-text">
                {{ store.t('recordsNotClearedYet') }} · {{ store.t('recordsTriedFmt') }} {{ tr.attempts.total }} ({{ tr.attempts.losses }}{{ store.t('recordsDefeatsFmt') }}) · {{ store.t('recordsBestKos') }} {{ tr.attempts.bestKos }}
              </span>
              <span v-else>{{ store.t('recordsNoRecord') }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Sorties (syncs BOTH victories and defeats immediately after battle) -->
      <div class="rec-section">
        <h3>{{ store.t('recordsTabHistory') }}</h3>
        <div v-if="store.battleHistory.length === 0" class="rec-empty">
          {{ store.t('recordsNoHistory') }}
        </div>
        <div v-else class="history-list">
          <div
            v-for="(item, idx) in store.battleHistory.slice(0, 12)"
            :key="`${item.ts}_${idx}`"
            class="history-row"
            :class="item.win ? 'win' : 'lose'"
          >
            <span class="hist-badge" :class="item.win ? 'win' : 'lose'">
              {{ item.win ? (item.rank || store.t('recordsVictoryBadge')) : store.t('recordsDefeatBadge') }}
            </span>
            <span class="hist-stage">{{ stageLabel(item.stage) }}</span>
            <span class="hist-hero">{{ heroLabel(item.char) }} · {{ diffLabel(item.diff) }}</span>
            <span class="hist-stat">
              {{ item.kos }} {{ store.t('recordsKoUnit') }} · {{ formatDuration(store.locale, item.time) }}
            </span>
          </div>
        </div>
      </div>

      <div class="rec-footer">
        <button
          v-if="!confirmingReset"
          type="button"
          class="clear-btn"
          @click="confirmingReset = true"
        >
          {{ store.t('btnResetRecords') }}
        </button>
        <div v-else class="confirm-row">
          <span class="confirm-hint">{{ store.t('btnResetHint') }}</span>
          <button type="button" class="clear-btn danger" @click="resetRecords">
            {{ store.t('btnConfirmReset') }}
          </button>
          <button type="button" class="cancel-btn" @click="confirmingReset = false">
            {{ store.t('btnClose') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useGameStore } from '../../stores/useGameStore';
import { progressStore } from '../../game/session/ProgressStore';
import { formatDuration } from '../../game/i18n/i18n';
import type { CharacterId, DifficultyId, StageId } from '../../game/types/contracts';

const store = useGameStore();
const confirmingReset = ref(false);

function stageLabel(stageId: StageId): string {
  const ch = store.chaptersList.find((c) => c.id === stageId);
  if (ch) return store.locale === 'en' ? ch.titleEn : ch.titleZh;
  const tr = store.trialsList.find((t) => t.id === stageId);
  if (tr) return store.locale === 'en' ? tr.titleEn : tr.titleZh;
  return stageId;
}

function heroLabel(charId: CharacterId): string {
  const c = store.charactersList.find((x) => x.id === charId);
  if (!c) return charId;
  return store.locale === 'en' ? c.nameEn : c.nameZh;
}

function diffLabel(diffId: DifficultyId): string {
  const d = store.difficultiesList.find((x) => x.id === diffId);
  if (!d) return diffId;
  return store.locale === 'en' ? d.en : d.zh;
}

function resetRecords() {
  progressStore.resetForTests();
  store.recordsRevision++;
  confirmingReset.value = false;
}
</script>

<style scoped>
.records-overlay {
  position: absolute;
  inset: 0;
  z-index: 42;
  background: rgba(8, 10, 16, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.records-card {
  width: min(680px, 95%);
  max-height: 90%;
  overflow-y: auto;
  background: rgba(18, 22, 32, 0.96);
  border: 1px solid rgba(220, 182, 108, 0.5);
  border-radius: 14px;
  padding: 18px 20px;
  color: #f6ecd6;
}

.rec-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.rec-head h2 {
  margin: 0;
  color: #f6d587;
  font-size: 20px;
  letter-spacing: 2px;
}

.rec-kpi-bar {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-bottom: 14px;
}

.kpi-box {
  background: rgba(10, 14, 22, 0.72);
  border: 1px solid rgba(220, 182, 108, 0.25);
  border-radius: 8px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kpi-label {
  font-size: 11px;
  color: #bba98b;
}

.kpi-val {
  font-size: 16px;
  color: #ffe39b;
}

.close-btn,
.cancel-btn {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(220, 182, 108, 0.4);
  background: rgba(30, 36, 50, 0.85);
  color: #f0e0be;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.rec-section {
  margin-bottom: 14px;
}

.rec-section h3 {
  margin: 0 0 8px;
  font-size: 13px;
  color: #d6ba84;
}

.rec-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.rec-item {
  background: rgba(10, 14, 22, 0.7);
  border: 1px solid rgba(220, 182, 108, 0.25);
  border-radius: 8px;
  padding: 10px 12px;
}

.rec-name {
  font-weight: 800;
  font-size: 13px;
  margin-bottom: 4px;
}

.rec-meta {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12px;
  color: #cbbba0;
}

.rec-win-text {
  color: #ffe08a;
  font-weight: 700;
}

.rec-attempt-text {
  color: #f2a794;
}

.rec-empty {
  font-size: 12px;
  color: #9e907a;
  background: rgba(10, 14, 22, 0.5);
  border: 1px dashed rgba(220, 182, 108, 0.2);
  border-radius: 8px;
  padding: 10px 12px;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.history-row {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  background: rgba(10, 14, 22, 0.72);
  border: 1px solid rgba(220, 182, 108, 0.2);
  font-size: 12px;
}

.history-row.lose {
  border-color: rgba(226, 92, 82, 0.3);
}

.hist-badge {
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}

.hist-badge.win {
  background: rgba(212, 155, 42, 0.28);
  color: #ffe18c;
  border: 1px solid rgba(240, 198, 104, 0.5);
}

.hist-badge.lose {
  background: rgba(196, 52, 42, 0.28);
  color: #ffada4;
  border: 1px solid rgba(235, 92, 82, 0.45);
}

.hist-stage {
  font-weight: 700;
  color: #f6ecd6;
}

.hist-hero {
  color: #cbbba0;
}

.hist-stat {
  color: #e6d4b3;
  white-space: nowrap;
}

.rec-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

.confirm-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.confirm-hint {
  font-size: 11px;
  color: #e6b89c;
}

.clear-btn {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(226, 92, 82, 0.45);
  background: transparent;
  color: #ff9c90;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.clear-btn.danger {
  background: rgba(180, 40, 32, 0.88);
  color: #fff;
}

@media (max-width: 520px) {
  .history-row {
    grid-template-columns: auto 1fr;
    gap: 4px 8px;
  }
}
</style>
