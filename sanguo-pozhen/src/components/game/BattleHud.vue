<template>
  <div
    v-if="snap"
    class="battle-hud"
    :class="{
      compact: store.isCompactViewport,
      small: store.isSmallPhone,
      landscape: store.isLandscapeStage,
      portrait: !store.isLandscapeStage,
      'touch-active': store.virtualControlsActive,
    }"
  >
    <!-- Screen-edge visceral combat feedback overlays (low HP pulse, hurt flash, Musou aura) -->
    <div v-if="hpPct <= 30" class="screen-vignette vignette-low-hp" aria-hidden="true" />
    <div v-if="snap.hurtFlash" class="screen-vignette vignette-hurt" aria-hidden="true" />
    <div v-if="snap.musouActive" class="screen-vignette vignette-musou" aria-hidden="true" />

    <!-- Huang Zhong Dynamic Bow Aim Reticle -->
    <div v-if="snap.aiming" class="bow-reticle" :class="{ full: snap.aimCharge >= 0.95 }" aria-hidden="true">
      <svg viewBox="-60 -60 120 120" class="reticle-svg">
        <circle cx="0" cy="0" :r="42 - snap.aimCharge * 22" fill="none" stroke="rgba(255, 224, 128, 0.85)" stroke-width="2" />
        <line x1="-12" y1="0" x2="-4" y2="0" stroke="#fff6d6" stroke-width="1.8" />
        <line x1="4" y1="0" x2="12" y2="0" stroke="#fff6d6" stroke-width="1.8" />
        <line x1="0" y1="-12" x2="0" y2="-4" stroke="#fff6d6" stroke-width="1.8" />
        <line x1="0" y1="4" x2="0" y2="12" stroke="#fff6d6" stroke-width="1.8" />
        <circle cx="0" cy="0" r="2.2" :fill="snap.aimCharge >= 0.95 ? '#ff5538' : '#ffe27a'" />
      </svg>
    </div>
    <!-- Top-Left: Skewed AAA Musou Hero Medallion, HP + Delayed Damage Ghost & Musou Gauge -->
    <div class="hud-top-left" :class="{ 'low-hp': hpPct <= 30, 'musou-charged': snap.musouReady }">
      <div class="portrait-frame">
        <img v-if="heroPortrait" :src="heroPortrait" :alt="heroDisplayName" class="portrait-img" />
        <div v-else class="portrait-fallback">{{ heroDisplayName.slice(0, 1) }}</div>
        <div v-if="snap.musouReady" class="portrait-glow" />
      </div>
      <div class="hero-vitals">
        <div class="hero-name-row">
          <span class="hero-name">{{ heroDisplayName }}</span>
          <span v-if="snap.moveId" class="move-tag">{{ snap.moveId.toUpperCase() }}</span>
        </div>

        <!-- Skewed HP Bar with instant fill + delayed white/gold damage drain ghost layer -->
        <div class="skew-bar hp-track" :class="{ critical: hpPct <= 30 }">
          <div class="skew-fill hp-ghost" :style="{ width: `${hpGhostPct}%` }" />
          <div
            class="skew-fill hp-fill"
            :class="{ mid: hpPct <= 55 && hpPct > 30, critical: hpPct <= 30 }"
            :style="{ width: `${hpPct}%` }"
          />
          <div class="bar-gloss" />
          <span class="bar-num">{{ Math.ceil(snap.hp) }} / {{ snap.hpMax }}</span>
        </div>

        <!-- Skewed Musou Gauge -->
        <div class="skew-bar musou-track" :class="{ full: snap.musouReady }">
          <div class="skew-fill musou-fill" :style="{ width: `${musouPct}%` }" />
          <div class="bar-gloss" />
          <span class="bar-num">
            {{
              snap.musouReady
                ? store.virtualControlsActive
                  ? store.t('hudMusouReady')
                  : store.t('hudMusouReadyKey')
                : `${store.t('hudMusouShort')} ${Math.floor(musouPct)}%`
            }}
          </span>
        </div>

        <!-- Bow Aim Gauge (Huang Zhong) -->
        <div v-if="snap.aiming || snap.aimCharge > 0.02" class="skew-bar aim-track">
          <div class="skew-fill aim-fill" :style="{ width: `${Math.round(snap.aimCharge * 100)}%` }" />
          <span class="bar-num">{{ store.t('hudBowAim') }}</span>
        </div>

        <!-- Live Combo Branch Guide (shows which Charge C2–C6 branches from current N1–N5 hit) -->
        <div v-if="comboBranchHint" class="combo-branch-pill">
          <span class="cb-now">{{ snap.moveId?.toUpperCase() }}</span>
          <span class="cb-arrow">→</span>
          <span class="cb-next">{{ comboBranchHint }}</span>
        </div>
      </div>
    </div>

    <!-- Top-Center: Tactical Mission Objective & Combat-Only Boss HP + Stance/Poise Gauge -->
    <div class="hud-top-center">
      <div class="objective-card">
        <div class="obj-header">
          <span class="obj-label">{{ zoneDisplay }}</span>
          <span class="obj-clock" :class="{ warn: timerUrgent }">{{ formatTime(displayTimeSec) }}</span>
        </div>
        <div class="obj-text">
          {{ objectiveDisplay }}
          <span v-if="progressDisplay" class="obj-prog">({{ progressDisplay }})</span>
        </div>
        <div v-if="snap.guardTarget" class="sub-bar-wrap">
          <span class="sub-label">
            {{ pickBi(store.locale, snap.guardTarget.labelZh, snap.guardTarget.labelEn) }}
          </span>
          <div class="skew-sub">
            <div
              class="skew-fill guard-fill"
              :style="{ width: `${Math.max(0, (snap.guardTarget.hp / Math.max(1, snap.guardTarget.hpMax)) * 100)}%` }"
            />
          </div>
        </div>
      </div>

      <!-- Boss / Elite Officer Bar: fades in on engagement/hit, fades cleanly out after 3s out of combat -->
      <div v-if="snap.boss" class="boss-card" :class="{ disengaged: !snap.boss.engaged, telegraph: snap.boss.warning }">
        <div class="boss-head">
          <div class="boss-title-wrap">
            <span class="boss-seal">{{ pickBi(store.locale, snap.boss.seal, snap.boss.sealEn) }}</span>
            <span class="boss-name">{{ pickBi(store.locale, snap.boss.nameZh, snap.boss.nameEn) }}</span>
          </div>
          <span v-if="snap.boss.warning" class="boss-warn">
            {{ store.t('hudBossIncoming') }}
          </span>
        </div>
        <div :key="snap.boss.key" class="skew-bar boss-track">
          <div class="skew-fill boss-ghost" :style="{ width: `${bossGhostPct}%` }" />
          <div class="skew-fill boss-fill" :style="{ width: `${bossHpPct}%` }" />
          <div class="bar-gloss" />
        </div>
        <div class="poise-row">
          <span class="poise-label">{{ store.t('hudPoise') }}</span>
          <div class="skew-poise">
            <div class="skew-fill poise-fill" :style="{ width: `${Math.round(snap.boss.poiseRatio * 100)}%` }" />
          </div>
        </div>
      </div>
    </div>

    <!-- Top-Right: Quick Actions (Audio / Settings / Pause), Tactical Minimap, KO & Pop-In Combo Stage -->
    <div class="hud-top-right">
      <div class="top-actions">
        <button type="button" class="mini-btn" @click="store.toggleMute()">
          {{ store.muted ? store.t('hudMute') : store.t('hudSfx') }}
        </button>
        <button
          type="button"
          class="mini-btn"
          :title="store.t('hudSettings')"
          @click="store.openSettingsFromBattle()"
        >
          ⚙ {{ store.t('hudSettings') }}
        </button>
        <button type="button" class="mini-btn" @click="store.pauseBattle()">
          {{ store.t('hudPause') }}
        </button>
      </div>

      <div class="minimap-box">
        <svg viewBox="-100 -100 200 200" class="minimap-svg">
          <defs>
            <radialGradient id="mmBg" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stop-color="rgba(22, 30, 44, 0.88)" />
              <stop offset="100%" stop-color="rgba(10, 14, 22, 0.94)" />
            </radialGradient>
            <linearGradient id="fovCone" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stop-color="rgba(255, 240, 186, 0.36)" />
              <stop offset="100%" stop-color="rgba(255, 240, 186, 0)" />
            </linearGradient>
          </defs>
          <rect
            x="-98"
            y="-98"
            width="196"
            height="196"
            rx="8"
            fill="url(#mmBg)"
            stroke="rgba(218, 182, 112, 0.56)"
            stroke-width="2"
          />
          <line x1="-98" y1="0" x2="98" y2="0" stroke="rgba(255,255,255,0.07)" stroke-width="1" />
          <line x1="0" y1="-98" x2="0" y2="98" stroke="rgba(255,255,255,0.07)" stroke-width="1" />

          <!-- Battlefield Strongholds / Zones (Ally Blue, Foe Red, Contested Amber) -->
          <g v-for="z in snap.minimapZones" :key="z.id">
            <rect
              :x="mapCoord(z.x) - 6"
              :y="mapCoord(z.z) - 6"
              width="12"
              height="12"
              rx="2"
              :fill="
                z.owner === 'ally'
                  ? 'rgba(66,158,255,0.78)'
                  : z.owner === 'contested'
                    ? 'rgba(255,196,64,0.84)'
                    : 'rgba(232,68,58,0.76)'
              "
              stroke="rgba(255,255,255,0.45)"
              stroke-width="1.2"
            />
          </g>

          <!-- Dynamic Frontline Clash Heat Ripple -->
          <g v-if="snap.clashPoint" class="mm-clash">
            <circle
              :cx="mapCoord(snap.clashPoint[0])"
              :cy="mapCoord(snap.clashPoint[1])"
              r="11"
              fill="rgba(255, 112, 54, 0.24)"
              stroke="#ff8a48"
              stroke-width="1.8"
            />
          </g>

          <!-- Objective Ping -->
          <g v-if="snap.targetPos">
            <circle
              :cx="mapCoord(snap.targetPos[0])"
              :cy="mapCoord(snap.targetPos[1])"
              r="9"
              fill="rgba(255,212,82,0.2)"
              stroke="#ffd452"
              stroke-width="2.5"
            />
          </g>

          <!-- Enemy Officer / Boss Diamond Beacon -->
          <g v-if="snap.bossPos" :transform="`translate(${mapCoord(snap.bossPos[0])}, ${mapCoord(snap.bossPos[1])})`">
            <polygon points="0,-8 7,0 0,8 -7,0" fill="#ff3b2c" stroke="#ffe599" stroke-width="1.6" />
          </g>

          <!-- Camera FOV Cone + Hero Directional Arrow -->
          <g :transform="`translate(${mapCoord(snap.heroX)}, ${mapCoord(snap.heroZ)}) rotate(${(-snap.camYaw * 180) / Math.PI + 180})`">
            <polygon points="0,0 -18,-36 18,-36" fill="url(#fovCone)" />
          </g>
          <g :transform="`translate(${mapCoord(snap.heroX)}, ${mapCoord(snap.heroZ)}) rotate(${(-snap.heroYaw * 180) / Math.PI + 180})`">
            <polygon points="0,-9 6.5,6.5 0,2.8 -6.5,6.5" fill="#fff6d6" stroke="#181208" stroke-width="1.3" />
          </g>
        </svg>
        <div class="minimap-counts">
          <span class="cnt-foe">{{ store.t('hudFoeShort') }} {{ snap.aliveFoes }}</span>
          <span class="cnt-sep">·</span>
          <span class="cnt-ally">{{ store.t('hudAllyShort') }} {{ snap.aliveAllies }}</span>
        </div>
      </div>

      <div class="ko-counter">
        <span class="ko-num">{{ snap.kos }}</span>
        <span class="ko-label">{{ store.t('hudKos') }}</span>
      </div>

      <!-- Elastic Pop-In Combo Counter with Heat Tiers & Decay Bar -->
      <div
        v-if="displayCombo >= 2"
        class="combo-stage"
        :class="[comboTierClass, { breaking: comboBreaking, pulsing: comboPulse }]"
      >
        <div class="combo-main">
          <span class="combo-num">{{ displayCombo }}</span>
          <span class="combo-label">{{ store.t('hudCombo') }}</span>
        </div>
        <div class="combo-timer-track">
          <div class="combo-timer-fill" :style="{ width: `${comboTimerPct}%` }" />
        </div>
      </div>
    </div>

    <!-- Off-Screen / Flank Radial Threat Indicator Ring -->
    <div v-if="snap.threats && snap.threats.length > 0" class="threat-compass" aria-hidden="true">
      <svg viewBox="-120 -120 240 240" class="threat-svg">
        <g
          v-for="(t, idx) in snap.threats"
          :key="idx"
          :transform="`rotate(${t.angleDeg})`"
          :class="['threat-arc', t.severity, { offscreen: t.offscreen }]"
        >
          <path
            d="M -28 -96 A 100 100 0 0 1 28 -96"
            fill="none"
            stroke-linecap="round"
            :stroke="t.severity === 'red' ? '#ff3a2c' : '#ffc84a'"
            :stroke-width="t.severity === 'red' ? 9 : 6.5"
          />
          <polygon
            points="0,-112 -7,-100 7,-100"
            :fill="t.severity === 'red' ? '#ff5c48' : '#ffd86b'"
          />
        </g>
      </svg>
    </div>

    <!-- High-Contrast Danger Banner for Imminent Boss/Officer Strike -->
    <div v-if="snap.enemyWarning" class="warn-pulse">
      {{ store.t('hudBossWarn') }}
    </div>

    <!-- Musou Cut-In Banner -->
    <div v-if="snap.musouCutIn?.active" class="musou-callout">
      <div class="musou-callout-text">
        {{
          store.locale === 'en'
            ? snap.musouCutIn.nameEn || snap.musouCutIn.nameZh
            : `${snap.musouCutIn.nameZh} · ${snap.musouCutIn.copy[0]}`
        }}
      </div>
    </div>

    <!-- Announcement Toast -->
    <div v-if="snap.announcement" class="announce-toast">
      {{ pickBi(store.locale, snap.announcement.zh, snap.announcement.en) }}
    </div>

    <!-- Story Dialogue Box -->
    <div v-if="snap.dialogue" class="dialogue-box" :class="`faction-${snap.dialogue.factionId || 'shu'}`">
      <div class="dlg-portrait" :class="`faction-${snap.dialogue.factionId || 'shu'}`">
        <img
          v-if="snap.dialogue.speakerKey && store.portraits[snap.dialogue.speakerKey]"
          :src="store.portraits[snap.dialogue.speakerKey]"
          :alt="dialogueWho"
        />
        <div v-else class="dlg-seal-badge">
          <span class="dlg-seal-char">{{ dialogueSeal }}</span>
        </div>
        <span
          v-if="snap.dialogue.speakerKey && store.portraits[snap.dialogue.speakerKey] && dialogueFaction"
          class="dlg-faction-corner"
          :class="`faction-${snap.dialogue.factionId || 'shu'}`"
        >
          {{ dialogueFaction }}
        </span>
      </div>
      <div class="dlg-content">
        <div class="dlg-speaker">
          <span v-if="dialogueFaction" class="dlg-faction-tag" :class="`faction-${snap.dialogue.factionId || 'shu'}`">
            {{ dialogueFaction }}
          </span>
          <span>{{ dialogueWho }}</span>
        </div>
        <div class="dlg-text">{{ pickBi(store.locale, snap.dialogue.zh, snap.dialogue.en) }}</div>
      </div>
    </div>

    <!-- Desktop Compact Controls Hint (strictly mutually exclusive with TouchControls) -->
    <div v-if="!store.virtualControlsActive" class="desktop-hint">
      {{ store.t('desktopHint') }}
    </div>

    <!-- Touch Controls Layer (driven by store.virtualControlsActive) -->
    <TouchControls :musou-ready="snap.musouReady" />
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { useGameStore } from '../../stores/useGameStore';
import { pickBi, stageProgressText } from '../../game/i18n/i18n';
import { CHARS } from '../../game/sim/chars/index.js';
import TouchControls from './TouchControls.vue';

const store = useGameStore();
const snap = computed(() => store.hud);

const heroDisplayName = computed(() => {
  if (!snap.value) return '';
  const ch = CHARS[snap.value.charId];
  return pickBi(store.locale, ch?.name?.zh || snap.value.charId, ch?.name?.en || snap.value.charId);
});

const zoneDisplay = computed(() => {
  if (!snap.value) return store.t('hudObjective');
  return pickBi(store.locale, snap.value.zoneZh, snap.value.zoneEn) || store.t('hudObjective');
});

const objectiveDisplay = computed(() => {
  if (!snap.value) return '';
  return pickBi(store.locale, snap.value.objectiveZh, snap.value.objectiveEn);
});

const progressDisplay = computed(() => {
  if (!snap.value) return '';
  return stageProgressText(
    store.locale,
    snap.value.mode,
    snap.value.stageId,
    snap.value.kos,
    snap.value.timerLeftSec
  );
});

const dialogueWho = computed(() => {
  if (!snap.value?.dialogue) return '';
  return pickBi(store.locale, snap.value.dialogue.who, snap.value.dialogue.whoEn);
});

const dialogueFaction = computed(() => {
  const dlg = snap.value?.dialogue;
  if (!dlg) return '';
  return pickBi(store.locale, dlg.factionZh || '', dlg.factionEn || dlg.factionZh || '');
});

const dialogueSeal = computed(() => {
  const dlg = snap.value?.dialogue;
  if (!dlg) return '';
  return (
    pickBi(store.locale, dlg.factionZh || '', dlg.factionEn || '') ||
    dlg.seal ||
    dialogueWho.value.slice(0, 1) ||
    store.t('dlgDefaultSeal')
  );
});

const heroPortrait = computed(() => (snap.value ? store.portraits[snap.value.charId] : undefined));

const comboBranchHint = computed(() => {
  const m = snap.value?.moveId?.toLowerCase() || '';
  if (!m || !m.startsWith('n')) return '';
  const chgKey = store.virtualControlsActive ? store.t('touchCharge') : store.t('hudChargeKeyDesktop');
  if (m === 'n1') return `[${chgKey}] ${store.t('comboC2')}`;
  if (m === 'n2') return `[${chgKey}] ${store.t('comboC3')}`;
  if (m === 'n3') return `[${chgKey}] ${store.t('comboC4')}`;
  if (m === 'n4') return `[${chgKey}] ${store.t('comboC5')}`;
  if (m === 'n5') return `[${chgKey}] ${store.t('comboC6')}`;
  return '';
});

const hpPct = computed(() => {
  if (!snap.value) return 0;
  return Math.max(0, Math.min(100, (snap.value.hp / Math.max(1, snap.value.hpMax)) * 100));
});

const musouPct = computed(() => {
  if (!snap.value) return 0;
  return Math.max(0, Math.min(100, (snap.value.musou / Math.max(1, snap.value.musouMax)) * 100));
});

const bossHpPct = computed(() => {
  if (!snap.value?.boss) return 0;
  return Math.max(0, Math.min(100, (snap.value.boss.hp / Math.max(1, snap.value.boss.hpMax)) * 100));
});

// Delayed damage ghost layers (smoothly lag behind sudden HP drops)
const hpGhostPct = ref(100);
const bossGhostPct = ref(100);

watch(
  () => hpPct.value,
  (val) => {
    hpGhostPct.value = val;
  },
  { immediate: true }
);

watch(
  bossHpPct,
  (val) => {
    bossGhostPct.value = val;
  },
  { immediate: true }
);

// Elastic combo counter state (pop-in on increment + shatter/drop fade on break)
const displayCombo = ref(0);
const comboPulse = ref(false);
const comboBreaking = ref(false);
let pulseTimer: number | null = null;
let breakTimer: number | null = null;

watch(
  () => snap.value?.combo ?? 0,
  (next, prev) => {
    if (next >= 2) {
      if (breakTimer !== null) {
        window.clearTimeout(breakTimer);
        breakTimer = null;
      }
      comboBreaking.value = false;
      displayCombo.value = next;
      if (next > (prev ?? 0)) {
        comboPulse.value = false;
        requestAnimationFrame(() => {
          comboPulse.value = true;
        });
        if (pulseTimer !== null) window.clearTimeout(pulseTimer);
        pulseTimer = window.setTimeout(() => {
          comboPulse.value = false;
        }, 190);
      }
    } else if ((prev ?? 0) >= 2 && next < 2) {
      comboBreaking.value = true;
      if (breakTimer !== null) window.clearTimeout(breakTimer);
      breakTimer = window.setTimeout(() => {
        displayCombo.value = 0;
        comboBreaking.value = false;
      }, 420);
    } else {
      displayCombo.value = 0;
      comboBreaking.value = false;
    }
  }
);

onUnmounted(() => {
  if (pulseTimer !== null) window.clearTimeout(pulseTimer);
  if (breakTimer !== null) window.clearTimeout(breakTimer);
});

const comboTierClass = computed(() => {
  if (displayCombo.value >= 50) return 'tier-crimson';
  if (displayCombo.value >= 20) return 'tier-amber';
  return 'tier-gold';
});

const comboTimerPct = computed(() => {
  if (!snap.value || snap.value.combo < 2) return 0;
  return Math.max(0, Math.min(100, (snap.value.comboTimer / 210) * 100));
});

const displayTimeSec = computed(() => {
  if (!snap.value) return 0;
  return snap.value.timerLeftSec !== null ? snap.value.timerLeftSec : snap.value.timeSec;
});

const timerUrgent = computed(() => {
  if (!snap.value || snap.value.timerLeftSec === null) return false;
  return snap.value.timerLeftSec <= 25;
});

function mapCoord(v: number): number {
  return Math.max(-90, Math.min(90, (v / 145) * 90));
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
</script>

<style scoped>
.battle-hud {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 20;
  color: #f6ecd6;
  font-family: 'Noto Sans SC', 'Microsoft YaHei', sans-serif;
}

/* Visceral Screen-Edge Feedback Overlays */
.screen-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.vignette-low-hp {
  box-shadow: inset 0 0 68px 14px rgba(196, 22, 18, 0.56);
  animation: critPulse 0.85s ease-in-out infinite alternate;
}

.vignette-hurt {
  box-shadow: inset 0 0 84px 20px rgba(255, 48, 32, 0.65);
}

.vignette-musou {
  box-shadow: inset 0 0 72px 14px rgba(255, 200, 62, 0.52);
}

.bow-reticle {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 112px;
  height: 112px;
  transform: translate(-50%, -50%);
  pointer-events: none;
  filter: drop-shadow(0 0 8px rgba(0, 0, 0, 0.85));
}

.bow-reticle.full {
  filter: drop-shadow(0 0 12px rgba(255, 118, 48, 0.92));
}

.reticle-svg {
  width: 100%;
  height: 100%;
}

.combo-branch-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  padding: 2px 8px;
  background: rgba(16, 20, 32, 0.86);
  border-left: 2px solid #ffd45e;
  font-size: 10px;
  font-weight: 800;
  color: #ffe49c;
  white-space: nowrap;
  align-self: flex-start;
  text-shadow: 0 1px 2px #000;
}

.cb-now {
  color: #9ed4ff;
}

.cb-arrow {
  opacity: 0.65;
}

.hud-top-left {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: max(14px, env(safe-area-inset-left));
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 14px 6px 6px;
  background: linear-gradient(96deg, rgba(10, 14, 22, 0.88) 0%, rgba(12, 16, 26, 0.56) 72%, rgba(12, 16, 26, 0) 100%);
  border-left: 3px solid #d9b264;
  transition: border-color 0.25s ease;
}

.hud-top-left.low-hp { border-left-color: #ff4536; }
.hud-top-left.musou-charged { border-left-color: #ffe066; }

.portrait-frame {
  position: relative;
  width: 56px;
  height: 56px;
  clip-path: polygon(10% 0, 100% 0, 90% 100%, 0 100%);
  overflow: hidden;
  border: 2px solid #d9b264;
  background: #171d2c;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.55);
}

.portrait-glow {
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 14px rgba(255, 214, 82, 0.85);
  animation: pulseGlow 1.1s ease-in-out infinite alternate;
}

.portrait-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.portrait-fallback {
  font-size: 22px;
  font-weight: 900;
  color: #e8c982;
}

.hero-vitals {
  width: 204px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.hero-name-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
  padding-right: 4px;
}

.hero-name {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #fff6df;
  white-space: nowrap;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
}

.move-tag {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  transform: skewX(-14deg);
  background: rgba(236, 178, 66, 0.28);
  border: 1px solid rgba(255, 214, 108, 0.52);
  color: #ffe28a;
  white-space: nowrap;
}

/* Skewed AAA Action Bars */
.skew-bar {
  position: relative;
  height: 15px;
  transform: skewX(-14deg);
  background: rgba(8, 10, 16, 0.86);
  border: 1px solid rgba(220, 186, 122, 0.34);
  overflow: hidden;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.75);
}

.skew-fill {
  position: absolute;
  inset: 0 auto 0 0;
  height: 100%;
}

.hp-ghost {
  background: linear-gradient(90deg, #fff5dc, #ffd36e);
  transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.16s;
}

.hp-fill {
  background: linear-gradient(90deg, #248f4c, #57d67e);
  transition: width 0.08s linear;
}

.hp-fill.mid { background: linear-gradient(90deg, #c97d1a, #f7c244); }
.hp-fill.critical {
  background: linear-gradient(90deg, #b51f18, #ff4b3a);
  animation: critPulse 0.7s ease-in-out infinite alternate;
}

.hp-track.critical {
  border-color: rgba(255, 86, 72, 0.85);
  box-shadow: 0 0 10px rgba(255, 58, 42, 0.5);
}

.musou-track { height: 12px; }
.musou-fill {
  background: linear-gradient(90deg, #2460b8, #5cb8ff);
  transition: width 0.1s linear;
}

.musou-track.full {
  border-color: #ffe168;
  box-shadow: 0 0 12px rgba(255, 216, 86, 0.72);
}

.musou-track.full .musou-fill {
  background: linear-gradient(90deg, #e07b18, #ffe566, #fff8c8);
}

.aim-track { height: 10px; }
.aim-fill { background: linear-gradient(90deg, #e06a1e, #ffe05a); }

.bar-gloss {
  position: absolute;
  inset: 0 0 52% 0;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0));
  pointer-events: none;
}

.bar-num {
  position: absolute;
  inset: 0;
  transform: skewX(14deg);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 7px;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.3px;
  white-space: nowrap;
  text-shadow: 0 1px 3px #000;
}

.hud-top-center {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 390px;
  width: 36%;
}

.objective-card {
  width: 100%;
  background: linear-gradient(180deg, rgba(12, 16, 26, 0.84), rgba(10, 14, 22, 0.62));
  border-top: 2px solid rgba(226, 188, 114, 0.68);
  border-bottom: 1px solid rgba(226, 188, 114, 0.26);
  padding: 5px 12px 6px;
}

.obj-header {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  color: #dfc288;
  margin-bottom: 2px;
}

.obj-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.obj-clock {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.obj-clock.warn {
  color: #ff5e4d;
  font-weight: 900;
}

.obj-text {
  font-size: 12px;
  font-weight: 700;
  color: #fff6e0;
  line-height: 1.35;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
}

.obj-prog { color: #ffd670; }

.sub-bar-wrap {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sub-label {
  font-size: 11px;
  color: #bfe0ff;
  white-space: nowrap;
}

.skew-sub {
  position: relative;
  flex: 1;
  height: 8px;
  transform: skewX(-14deg);
  background: rgba(0, 0, 0, 0.68);
  overflow: hidden;
}

.guard-fill { background: linear-gradient(90deg, #3c9be0, #79d4ff); }

/* Boss Plate */
.boss-card {
  width: 100%;
  background: linear-gradient(90deg, rgba(24, 10, 12, 0.88), rgba(44, 14, 16, 0.82), rgba(24, 10, 12, 0.88));
  border-top: 2px solid rgba(240, 86, 68, 0.78);
  border-bottom: 1px solid rgba(240, 86, 68, 0.35);
  padding: 5px 10px 6px;
  transition: opacity 0.45s ease, transform 0.45s ease;
}

.boss-card.disengaged {
  opacity: 0;
  transform: translateY(-6px);
}

.boss-card.telegraph {
  border-top-color: #ff4030;
  box-shadow: 0 0 16px rgba(255, 58, 42, 0.45);
}

.boss-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.boss-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.boss-seal {
  font-size: 10px;
  font-weight: 900;
  color: #1c0c08;
  background: #f0b858;
  padding: 1px 5px;
  transform: skewX(-12deg);
  white-space: nowrap;
}

.boss-name {
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.6px;
  color: #ffe0d6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 4px #000;
}

.boss-warn {
  font-size: 10px;
  font-weight: 900;
  color: #fff;
  background: #df2d20;
  padding: 1px 7px;
  transform: skewX(-12deg);
  white-space: nowrap;
  animation: critPulse 0.45s ease-in-out infinite alternate;
}

.boss-track {
  height: 11px;
  border-color: rgba(242, 92, 74, 0.55);
}

.boss-ghost {
  background: linear-gradient(90deg, #fff2cc, #ffbe5c);
  transition: width 0.52s cubic-bezier(0.22, 1, 0.36, 1) 0.14s;
}

.boss-fill {
  background: linear-gradient(90deg, #9c1b16, #f54a36);
  transition: width 0.08s linear;
}

.poise-row {
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.poise-label {
  font-size: 10px;
  font-weight: 700;
  color: #e6c684;
  white-space: nowrap;
}

.skew-poise {
  position: relative;
  flex: 1;
  height: 5px;
  transform: skewX(-14deg);
  background: rgba(0, 0, 0, 0.72);
  overflow: hidden;
}

.poise-fill {
  background: linear-gradient(90deg, #d48c20, #ffe178);
  transition: width 0.12s linear;
}

.hud-top-right {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  right: max(14px, env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.top-actions {
  display: flex;
  gap: 5px;
  pointer-events: auto;
}

.mini-btn {
  padding: 5px 10px;
  border: 1px solid rgba(220, 184, 114, 0.52);
  background: rgba(14, 18, 28, 0.86);
  color: #f4e6c6;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transform: skewX(-10deg);
}

.mini-btn:hover {
  background: rgba(196, 144, 58, 0.9);
  color: #141008;
}

.minimap-box {
  width: 108px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.minimap-svg {
  width: 108px;
  height: 108px;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.55));
}

.mm-clash {
  animation: clashPulse 1.1s ease-out infinite;
  transform-origin: center;
}

.minimap-counts {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  background: rgba(10, 14, 22, 0.82);
  border: 1px solid rgba(220, 184, 114, 0.28);
  padding: 1px 8px;
}

.cnt-foe { color: #ff867c; }
.cnt-sep { color: rgba(255, 255, 255, 0.35); }
.cnt-ally { color: #7cd4ff; }

.ko-counter {
  display: flex;
  align-items: baseline;
  gap: 5px;
  background: linear-gradient(90deg, rgba(12, 16, 26, 0.86), rgba(32, 22, 14, 0.82));
  border-right: 3px solid #e5b858;
  padding: 3px 10px;
}

.ko-num {
  font-size: 22px;
  font-weight: 900;
  color: #ffd86e;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
}

.ko-label {
  font-size: 11px;
  font-weight: 700;
  color: #dfd0ac;
  white-space: nowrap;
}

.combo-stage {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  padding: 4px 10px 5px;
  background: linear-gradient(270deg, rgba(154, 34, 20, 0.88), rgba(154, 34, 20, 0));
  border-right: 3px solid #ffd45e;
  transform-origin: right center;
  transition: opacity 0.35s ease, transform 0.35s ease;
}

.combo-stage.pulsing { animation: comboPop 0.19s cubic-bezier(0.22, 1.4, 0.36, 1); }
.combo-stage.breaking { opacity: 0; transform: translateY(16px) scale(0.84) rotate(4deg); }

.combo-main {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.combo-num {
  font-size: 30px;
  line-height: 1;
  font-weight: 900;
  font-style: italic;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 3px 10px rgba(0, 0, 0, 0.92);
}

.combo-stage.tier-gold .combo-num { color: #fff3c2; }
.combo-stage.tier-amber .combo-num { color: #ffb844; }
.combo-stage.tier-crimson .combo-num { color: #ff4e3a; }

.combo-label {
  font-size: 12px;
  font-weight: 800;
  color: #ffdf9a;
  white-space: nowrap;
}

.combo-timer-track {
  width: 82px;
  height: 3px;
  margin-top: 3px;
  background: rgba(0, 0, 0, 0.65);
  overflow: hidden;
}

.combo-timer-fill {
  height: 100%;
  background: linear-gradient(90deg, #ff6a38, #ffe574);
  transition: width 0.08s linear;
}

.threat-compass {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(340px, 64vmin);
  height: min(340px, 64vmin);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.threat-svg { width: 100%; height: 100%; }

.threat-arc {
  opacity: 0.72;
  filter: drop-shadow(0 0 8px rgba(255, 194, 64, 0.85));
}

.threat-arc.red {
  opacity: 0.96;
  filter: drop-shadow(0 0 12px rgba(255, 48, 36, 0.95));
  animation: critPulse 0.35s ease-in-out infinite alternate;
}

.warn-pulse {
  position: absolute;
  top: 22%;
  left: 50%;
  transform: translateX(-50%) skewX(-12deg);
  padding: 5px 16px;
  background: rgba(208, 36, 26, 0.92);
  border: 1px solid #ffd88a;
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.8px;
  color: #fff;
  white-space: nowrap;
  box-shadow: 0 0 18px rgba(255, 56, 40, 0.65);
}

.musou-callout {
  position: absolute;
  top: 28%;
  left: 50%;
  transform: translateX(-50%);
  padding: 8px 28px;
  background: linear-gradient(90deg, transparent, rgba(170, 34, 22, 0.92), transparent);
  border-top: 2px solid #ffd668;
  border-bottom: 2px solid #ffd668;
  max-width: 90%;
}

.musou-callout-text {
  font-family: 'SanguoBrush', serif;
  font-size: 28px;
  letter-spacing: 4px;
  color: #fff6d0;
  white-space: nowrap;
  text-shadow: 0 2px 10px #000;
}

.announce-toast {
  position: absolute;
  top: 38%;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 18px;
  background: rgba(14, 18, 28, 0.88);
  border-left: 3px solid #f0be60;
  border-right: 3px solid #f0be60;
  font-size: 14px;
  font-weight: 800;
  color: #ffe399;
  max-width: 86%;
  text-align: center;
}

.dialogue-box {
  position: absolute;
  bottom: 46px;
  left: 50%;
  transform: translateX(-50%);
  width: min(540px, 86%);
  display: flex;
  align-items: center;
  gap: 12px;
  background: rgba(12, 16, 26, 0.9);
  border-left: 3px solid #e4ba68;
  border-top: 1px solid rgba(224, 186, 112, 0.42);
  padding: 8px 14px;
}

.dlg-portrait {
  position: relative;
  width: 50px;
  height: 50px;
  clip-path: polygon(8% 0, 100% 0, 92% 100%, 0 100%);
  overflow: hidden;
  border: 1.5px solid #d9b264;
  background: #202838;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dlg-portrait img { width: 100%; height: 100%; object-fit: cover; }

.dlg-seal-badge {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 35% 30%, rgba(255, 232, 175, 0.22), rgba(14, 18, 28, 0.92));
}

.dlg-portrait.faction-shu .dlg-seal-badge { background: linear-gradient(145deg, #1f5e3b, #0f3220); }
.dlg-portrait.faction-wei .dlg-seal-badge { background: linear-gradient(145deg, #21447a, #102344); }
.dlg-portrait.faction-wu .dlg-seal-badge { background: linear-gradient(145deg, #8c261e, #4a120e); }
.dlg-portrait.faction-han .dlg-seal-badge { background: linear-gradient(145deg, #9c6a1e, #54370c); }
.dlg-portrait.faction-dong .dlg-seal-badge { background: linear-gradient(145deg, #5d234a, #2e1026); }
.dlg-portrait.faction-lubu .dlg-seal-badge { background: linear-gradient(145deg, #7c1c1c, #241016); }

.dlg-seal-char {
  font-family: 'Yuji Boku', 'KaiTi', 'STKaiti', serif;
  font-size: 24px;
  font-weight: 900;
  color: #ffe8a8;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.8);
  line-height: 1;
}

.dlg-faction-corner {
  position: absolute;
  right: 2px;
  bottom: 1px;
  font-size: 10px;
  font-weight: 900;
  padding: 0 4px;
  line-height: 1.35;
  border-radius: 3px;
  color: #fff6dc;
  background: rgba(26, 74, 48, 0.92);
  border: 1px solid rgba(255, 224, 148, 0.65);
}

.dlg-speaker {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 800;
  color: #f0c975;
  margin-bottom: 2px;
}

.dlg-faction-tag {
  font-size: 10px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: 4px;
  color: #fff7e2;
  letter-spacing: 0.6px;
  background: #246842;
  border: 1px solid rgba(255, 226, 154, 0.45);
}

.dlg-faction-tag.faction-shu, .dlg-faction-corner.faction-shu { background: #1f6840; }
.dlg-faction-tag.faction-wei, .dlg-faction-corner.faction-wei { background: #224c8c; }
.dlg-faction-tag.faction-wu, .dlg-faction-corner.faction-wu { background: #9a2a20; }
.dlg-faction-tag.faction-han, .dlg-faction-corner.faction-han { background: #9c6c20; }
.dlg-faction-tag.faction-dong, .dlg-faction-corner.faction-dong { background: #642652; }
.dlg-faction-tag.faction-lubu, .dlg-faction-corner.faction-lubu { background: #8c1e1e; }

.dlg-text {
  font-size: 13px;
  color: #f8f0dc;
  line-height: 1.4;
}

.desktop-hint {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 11px;
  color: rgba(240, 228, 198, 0.78);
  background: rgba(10, 14, 22, 0.65);
  padding: 3px 14px;
  border-radius: 999px;
  white-space: nowrap;
  max-width: 96%;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ====== Compact / Tablet / Mobile Responsive Modes (driven by logical stage dimensions) ====== */
.battle-hud.compact .portrait-frame {
  width: 46px;
  height: 46px;
}

.battle-hud.compact .hero-vitals {
  width: 146px;
}

.battle-hud.compact .minimap-box,
.battle-hud.compact .minimap-svg {
  width: 78px;
}

.battle-hud.compact .minimap-svg {
  height: 78px;
}

.battle-hud.compact .mini-btn {
  padding: 4px 8px;
  font-size: 11px;
}

/* Compact Landscape (e.g. 844x390 phone landscape): keep 3 columns slim on top row so center stays 100% clear */
.battle-hud.compact.landscape .hud-top-left {
  top: max(8px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  gap: 8px;
  padding: 4px 10px 4px 5px;
}

.battle-hud.compact.landscape .hud-top-center {
  top: max(8px, env(safe-area-inset-top));
  width: 32%;
  max-width: 280px;
}

.battle-hud.compact.landscape .hud-top-right {
  top: max(8px, env(safe-area-inset-top));
  right: max(10px, env(safe-area-inset-right));
  gap: 4px;
}

.battle-hud.compact.landscape .minimap-box,
.battle-hud.compact.landscape .minimap-svg {
  width: 66px;
}

.battle-hud.compact.landscape .minimap-svg {
  height: 66px;
}

.battle-hud.compact.landscape .dialogue-box {
  bottom: 14px;
  width: min(380px, 44%);
  padding: 6px 10px;
}

/* Compact Portrait (e.g. 390x844 phone portrait): stack objective below hero bar & lift dialogue above touch cluster */
.battle-hud.compact.portrait .hud-top-left {
  top: max(10px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  gap: 7px;
  padding: 4px 8px 4px 4px;
}

.battle-hud.compact.portrait .portrait-frame {
  width: 42px;
  height: 42px;
}

.battle-hud.compact.portrait .hero-vitals {
  width: 124px;
}

.battle-hud.compact.portrait .hud-top-right {
  top: max(10px, env(safe-area-inset-top));
  right: max(10px, env(safe-area-inset-right));
  gap: 4px;
}

.battle-hud.compact.portrait .hud-top-center {
  top: max(76px, calc(env(safe-area-inset-top) + 68px));
  left: max(10px, env(safe-area-inset-left));
  transform: none;
  width: calc(100% - 118px);
  max-width: 260px;
}

.battle-hud.compact.portrait .dialogue-box {
  bottom: 184px;
  width: calc(100% - 20px);
  padding: 7px 10px;
}

.battle-hud.touch-active:not(.compact) .dialogue-box {
  bottom: 196px;
}

@keyframes comboPop {
  0% { transform: scale(1.38); }
  65% { transform: scale(0.95); }
  100% { transform: scale(1); }
}

@keyframes critPulse {
  from { opacity: 0.72; }
  to { opacity: 1; }
}

@keyframes pulseGlow {
  from { opacity: 0.55; }
  to { opacity: 1; }
}

@keyframes clashPulse {
  0% { opacity: 0.92; }
  100% { opacity: 0.35; }
}
</style>
