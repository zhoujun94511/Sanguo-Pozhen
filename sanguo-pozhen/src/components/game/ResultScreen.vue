<template>
  <div v-if="res" class="result-screen" :class="{ compact: store.isSmallPhone }">
    <section
      class="result-card"
      :class="{ win: res.win, lose: !res.win }"
      role="dialog"
      :aria-label="res.win ? store.t('resultVictory') : store.t('resultDefeat')"
    >
      <!-- Top war-camp scroll eyebrow: stage + hero + difficulty -->
      <header class="rs-header">
        <div class="rs-meta">
          <span class="rs-stage">{{ stageLabel }}</span>
          <span class="rs-dot">·</span>
          <span class="rs-hero">{{ heroLabel }}</span>
          <span class="rs-diff">{{ difficultyLabel }}</span>
        </div>

        <div class="rs-title-row">
          <div class="rs-title-stack">
            <h2 class="rs-status">{{ res.win ? store.t('resultVictory') : store.t('resultDefeat') }}</h2>
            <span class="rs-en-sub">{{ res.win ? 'VICTORY' : 'DEFEAT' }}</span>
          </div>
          <p class="rs-reason">{{ pickBi(store.locale, res.reasonZh, res.reasonEn) }}</p>
        </div>
      </header>

      <!-- DW8-inspired two-column tally scroll: 4-row battle metrics left + sculpted rank seal right -->
      <div class="rs-body">
        <div class="rs-tallies">
          <div class="rs-row">
            <div class="rs-row-label">
              <span class="rs-k">{{ store.t('resultKos') }}</span>
              <span class="rs-k-en">K.O. COUNT</span>
            </div>
            <div class="rs-row-val">
              <span class="rs-v">{{ dispKos }}</span>
              <span v-if="res.freshKos" class="rs-new-tag">{{ store.t('resultNewRecord') }}</span>
            </div>
          </div>

          <div class="rs-row">
            <div class="rs-row-label">
              <span class="rs-k">{{ store.t('resultMaxCombo') }}</span>
              <span class="rs-k-en">MAX CHAIN</span>
            </div>
            <div class="rs-row-val">
              <span class="rs-v">{{ dispCombo }}</span>
            </div>
          </div>

          <div class="rs-row">
            <div class="rs-row-label">
              <span class="rs-k">{{ store.t('resultTime') }}</span>
              <span class="rs-k-en">CLEAR TIME</span>
            </div>
            <div class="rs-row-val">
              <span class="rs-v">{{ formatDuration(store.locale, dispTime) }}</span>
              <span v-if="res.freshTime" class="rs-new-tag">{{ store.t('resultNewRecord') }}</span>
            </div>
          </div>

          <div class="rs-row">
            <div class="rs-row-label">
              <span class="rs-k">{{ store.t('resultDamage') }}</span>
              <span class="rs-k-en">DAMAGE</span>
            </div>
            <div class="rs-row-val">
              <span class="rs-v">{{ dispDamage }}</span>
            </div>
          </div>
        </div>

        <!-- Sculpted Han imperial rank seal (no duplicate rank box!) -->
        <aside class="rs-seal-panel" :class="sealTierClass">
          <span class="rs-seal-head">{{ store.t('resultRank') }}</span>
          <div class="rs-seal-stamp">
            <span class="rs-seal-letter">{{ res.win && res.rank ? res.rank : store.t('resultDefeatSeal') }}</span>
          </div>
          <span v-if="res.win && res.freshRank" class="rs-seal-fresh">
            {{ store.t('resultRankUp') }}
          </span>
          <span v-else class="rs-seal-sub">{{ rankCaption }}</span>
        </aside>
      </div>

      <!-- Record / unlock ribbons -->
      <div v-if="res.freshRank || res.freshTime || res.freshKos || (res.unlocks?.length ?? 0) > 0" class="rs-notices">
        <div v-if="res.freshRank || res.freshTime || res.freshKos" class="rs-notice record">
          <span class="rs-notice-ic">★</span>
          <span>{{ store.t('resultNewBestBanner') }}</span>
        </div>
        <div v-if="(res.unlocks?.length ?? 0) > 0" class="rs-notice unlock">
          <span class="rs-notice-ic">◆</span>
          <span>
            {{ store.t('resultUnlocks') }}：{{
              res.unlocks.map((u) => pickBi(store.locale, u.zh, u.en)).join(store.locale === 'en' ? ', ' : '、')
            }}
          </span>
        </div>
      </div>

      <!-- Primary / secondary action bar with clear visual hierarchy -->
      <footer class="rs-actions">
        <button
          type="button"
          class="r-btn primary"
          :disabled="store.isDeploying"
          @click="store.retryBattle()"
        >
          {{ store.isDeploying ? store.t('btnDeploying') : store.t('btnRestart') }}
        </button>
        <div class="rs-sub-actions">
          <button type="button" class="r-btn" :disabled="store.isDeploying" @click="store.returnToSelect()">
            {{ store.t('resultChangeHero') }}
          </button>
          <button type="button" class="r-btn ghost" :disabled="store.isDeploying" @click="store.returnToTitle()">
            {{ store.t('btnBackTitle') }}
          </button>
        </div>
      </footer>

      <div v-if="!store.isSmallPhone" class="rs-kbd-hint">
        <span><kbd>Enter</kbd> {{ store.t('resultKbdRetry') }}</span>
        <span><kbd>Esc</kbd> {{ store.t('resultKbdTitle') }}</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useGameStore } from '../../stores/useGameStore';
import { formatDuration, pickBi } from '../../game/i18n/i18n';

const store = useGameStore();
const res = computed(() => store.result);

const dispKos = ref(0);
const dispCombo = ref(0);
const dispTime = ref(0);
const dispDamage = ref(0);
let countRaf = 0;

const stageLabel = computed(() => {
  const r = res.value;
  if (!r) return '';
  if (r.mode === 'story') {
    const ch = store.chaptersList.find((c) => c.id === r.stageId);
    if (ch) return store.locale === 'en' ? `${ch.numEn} · ${ch.titleEn}` : `${ch.numZh} · ${ch.titleZh}`;
  } else if (r.mode === 'trial') {
    const tr = store.trialsList.find((t) => t.id === r.stageId);
    if (tr) return store.locale === 'en' ? tr.titleEn : tr.titleZh;
  } else {
    const mp = store.chaptersList.find((c) => c.id === r.stageId || c.mapId === r.stageId);
    if (mp) {
      const title = store.locale === 'en' ? mp.titleEn : mp.titleZh;
      return `${store.t('resultFreePrefix')} · ${title}`;
    }
  }
  return r.stageId;
});

const heroLabel = computed(() => {
  const r = res.value;
  if (!r) return '';
  const h = store.charactersList.find((item) => item.id === r.charId);
  if (!h) return r.charId;
  return store.locale === 'en' ? h.nameEn : `${h.titleZh} · ${h.nameZh}`;
});

const difficultyLabel = computed(() => {
  const r = res.value;
  if (!r) return '';
  const d = store.difficultiesList.find((item) => item.id === r.difficulty);
  if (d) return store.locale === 'en' ? d.en : d.zh;
  return r.difficulty;
});

const sealTierClass = computed(() => {
  const r = res.value;
  if (!r || !r.win || !r.rank) return 'tier-lose';
  return `tier-${r.rank.toLowerCase()}`;
});

const rankCaption = computed(() => {
  const r = res.value;
  if (!r) return '';
  if (!r.win) return store.t('rankCaptionLose');
  if (r.rank === 'S') return store.t('rankCaptionS');
  if (r.rank === 'A') return store.t('rankCaptionA');
  if (r.rank === 'B') return store.t('rankCaptionB');
  if (r.rank === 'C') return store.t('rankCaptionC');
  return store.t('resultVictoryFallback');
});

function startCountUp() {
  cancelAnimationFrame(countRaf);
  const r = res.value;
  if (!r) return;
  const t0 = performance.now();
  const dur = 580;
  const targetKos = Math.max(0, Math.round(r.kos));
  const targetCombo = Math.max(0, Math.round(r.maxCombo || 0));
  const targetTime = Math.max(0, Math.round(r.timeSec));
  const targetDmg = Math.max(0, Math.round(r.damageTaken));

  const step = (now: number) => {
    const u = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - u, 3);
    dispKos.value = Math.round(targetKos * ease);
    dispCombo.value = Math.round(targetCombo * ease);
    dispTime.value = Math.round(targetTime * ease);
    dispDamage.value = Math.round(targetDmg * ease);
    if (u < 1) {
      countRaf = requestAnimationFrame(step);
    }
  };
  countRaf = requestAnimationFrame(step);
}

watch(res, (val) => {
  if (val) startCountUp();
}, { immediate: true });

function onKeyDown(e: KeyboardEvent) {
  if (!res.value || e.repeat || store.isDeploying) return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.code === 'Enter') {
    e.preventDefault();
    store.retryBattle();
  } else if (e.code === 'Escape') {
    e.preventDefault();
    store.returnToTitle();
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
});

onUnmounted(() => {
  cancelAnimationFrame(countRaf);
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<style scoped>
.result-screen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 20px max(28px, env(safe-area-inset-left));
  background: linear-gradient(
    90deg,
    rgba(6, 9, 16, 0.72) 0%,
    rgba(6, 9, 16, 0.42) 44%,
    rgba(6, 9, 16, 0.04) 76%,
    transparent 100%
  );
}

.result-screen.compact {
  justify-content: center;
  padding: 12px;
  background: rgba(6, 9, 16, 0.62);
}

.result-card {
  pointer-events: auto;
  width: min(448px, 94vw);
  max-height: 92vh;
  overflow-y: auto;
  background: linear-gradient(160deg, rgba(16, 20, 30, 0.94) 0%, rgba(22, 17, 13, 0.92) 100%);
  border: 1px solid rgba(224, 186, 108, 0.48);
  border-left: 3.5px solid #e0b454;
  border-radius: 14px;
  padding: 18px 22px 16px;
  color: #f6ecd6;
  box-shadow:
    0 22px 60px rgba(0, 0, 0, 0.72),
    inset 0 1px 0 rgba(255, 232, 176, 0.14);
  backdrop-filter: blur(8px);
}

.result-card.lose {
  border-color: rgba(214, 96, 86, 0.5);
  border-left-color: #d95248;
}

.rs-header {
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(224, 186, 108, 0.24);
}

.rs-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11px;
  color: #cbb894;
  margin-bottom: 6px;
}

.rs-dot {
  opacity: 0.55;
}

.rs-hero {
  color: #f0d7a2;
  font-weight: 700;
}

.rs-diff {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: #ffe39a;
  background: rgba(196, 134, 34, 0.24);
  border: 1px solid rgba(228, 184, 96, 0.42);
}

.rs-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.rs-title-stack {
  display: flex;
  align-items: baseline;
  gap: 9px;
}

.rs-status {
  margin: 0;
  font-family: 'SanguoBrush', serif;
  font-size: 34px;
  line-height: 1.05;
  letter-spacing: 4px;
  color: #ffde7a;
  text-shadow: 0 3px 14px rgba(216, 146, 28, 0.35);
}

.result-card.lose .rs-status {
  color: #f07d73;
  text-shadow: 0 3px 14px rgba(196, 48, 42, 0.35);
}

.rs-en-sub {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2.2px;
  color: rgba(235, 206, 148, 0.62);
}

.rs-reason {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12.5px;
  color: #dcd0b8;
  line-height: 1.45;
}

/* Two-column DW8战报 body */
.rs-body {
  display: grid;
  grid-template-columns: 1fr 118px;
  gap: 14px;
  align-items: stretch;
  margin-top: 14px;
}

.rs-tallies {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2px;
}

.rs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 7px;
  background: rgba(10, 14, 22, 0.56);
  border: 1px solid rgba(220, 182, 108, 0.16);
}

.rs-row-label {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.rs-k {
  font-size: 12.5px;
  font-weight: 700;
  color: #d8c8a8;
}

.rs-k-en {
  font-size: 9px;
  letter-spacing: 1px;
  color: rgba(196, 176, 142, 0.52);
}

.rs-row-val {
  display: flex;
  align-items: center;
  gap: 6px;
}

.rs-v {
  font-size: 17px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: #fff3d2;
}

.rs-new-tag {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 800;
  background: linear-gradient(135deg, #d68c1a, #f2be4c);
  color: #1f1103;
}

/* Right sculpted rank seal */
.rs-seal-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 8px;
  border-radius: 10px;
  background: radial-gradient(circle at 50% 42%, rgba(44, 34, 20, 0.72), rgba(10, 13, 20, 0.78));
  border: 1px solid rgba(224, 186, 108, 0.28);
}

.rs-seal-head {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #cdb88e;
}

.rs-seal-stamp {
  width: 68px;
  height: 68px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2.5px solid #e8bc5c;
  box-shadow:
    inset 0 0 0 3px rgba(20, 12, 6, 0.55),
    0 6px 20px rgba(0, 0, 0, 0.5);
}

.rs-seal-letter {
  font-family: 'SanguoBrush', serif;
  font-size: 40px;
  font-weight: 900;
  line-height: 1;
}

.rs-seal-panel.tier-s .rs-seal-stamp {
  background: radial-gradient(circle at 35% 30%, #ffe680, #d47b14 72%, #8e2418);
  border-color: #fff0a8;
  color: #1e0b02;
  box-shadow: 0 0 24px rgba(255, 204, 72, 0.42), inset 0 0 0 3px rgba(60, 18, 4, 0.45);
}

.rs-seal-panel.tier-a .rs-seal-stamp {
  background: radial-gradient(circle at 35% 30%, #ffd972, #b8741e);
  border-color: #ffe399;
  color: #1c1004;
}

.rs-seal-panel.tier-b .rs-seal-stamp {
  background: radial-gradient(circle at 35% 30%, #8ed8e6, #2d6f8a);
  border-color: #b8eef8;
  color: #071922;
}

.rs-seal-panel.tier-c .rs-seal-stamp {
  background: radial-gradient(circle at 35% 30%, #b4bcc8, #556072);
  border-color: #d0d8e4;
  color: #11161f;
}

.rs-seal-panel.tier-lose .rs-seal-stamp {
  background: radial-gradient(circle at 35% 30%, #b8423a, #5c1916);
  border-color: #e6827a;
  color: #ffdedb;
}

.rs-seal-sub {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
  color: #e2cfa8;
}

.rs-seal-fresh {
  font-size: 10px;
  font-weight: 800;
  color: #ffe280;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(214, 146, 26, 0.28);
  border: 1px solid rgba(255, 214, 112, 0.45);
}

/* Notices */
.rs-notices {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 12px;
}

.rs-notice {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 700;
  padding: 6px 10px;
  border-radius: 7px;
}

.rs-notice.record {
  color: #ffe490;
  background: rgba(188, 132, 26, 0.24);
  border: 1px solid rgba(235, 184, 78, 0.34);
}

.rs-notice.unlock {
  color: #a6ecff;
  background: rgba(34, 116, 168, 0.28);
  border: 1px solid rgba(114, 206, 245, 0.34);
}

.rs-notice-ic {
  flex-shrink: 0;
}

/* Action bar */
.rs-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 14px;
}

.rs-sub-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.r-btn {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(220, 182, 108, 0.38);
  background: rgba(24, 30, 44, 0.86);
  color: #f4e6c6;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease;
}

.r-btn:hover:not(:disabled) {
  border-color: rgba(255, 218, 132, 0.78);
  background: rgba(36, 44, 64, 0.92);
  transform: translateY(-1px);
}

.r-btn.primary {
  padding: 11px 16px;
  font-size: 14px;
  letter-spacing: 2px;
  background: linear-gradient(95deg, #b52a1f 0%, #dc6f20 100%);
  border-color: #ffe08a;
  color: #fff;
  box-shadow: 0 6px 20px rgba(196, 68, 28, 0.35);
}

.r-btn.primary:hover:not(:disabled) {
  background: linear-gradient(95deg, #ca3226 0%, #ec7f2c 100%);
}

.r-btn.ghost {
  background: rgba(14, 18, 28, 0.72);
  border-color: rgba(200, 174, 126, 0.26);
  color: #d6c7a8;
}

.r-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.rs-kbd-hint {
  display: flex;
  justify-content: flex-end;
  gap: 14px;
  margin-top: 10px;
  font-size: 11px;
  color: rgba(212, 194, 158, 0.58);
}

.rs-kbd-hint kbd {
  display: inline-block;
  padding: 1px 5px;
  margin-right: 4px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 10px;
  color: #eedcb4;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(220, 182, 108, 0.3);
}

@media (max-width: 480px) {
  .rs-body {
    grid-template-columns: 1fr;
  }
  .rs-seal-panel {
    flex-direction: row;
    justify-content: space-between;
    padding: 8px 14px;
  }
  .rs-seal-stamp {
    width: 48px;
    height: 48px;
  }
  .rs-seal-letter {
    font-size: 30px;
  }
}
</style>
