<template>
  <!-- Settings Modal -->
  <div v-if="store.showSettings" class="modal-backdrop" @click.self="store.showSettings = false">
    <div class="modal-card">
      <div class="m-head">
        <div>
          <h3>{{ store.t('settingsTitle') }}</h3>
          <p class="m-sub">{{ store.t('settingsSubtitle') }}</p>
        </div>
        <button type="button" class="m-close" :aria-label="store.t('btnClose')" @click="store.showSettings = false">✕</button>
      </div>

      <!-- Language Switcher: Simplified Chinese / English -->
      <div class="m-row">
        <span class="m-label">{{ store.t('setLanguage') }}</span>
        <div class="btn-group">
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.locale === 'zh' }"
            @click="store.setLocale('zh')"
          >
            {{ store.t('setLangZh') }}
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.locale === 'en' }"
            @click="store.setLocale('en')"
          >
            {{ store.t('setLangEn') }}
          </button>
        </div>
      </div>

      <!-- 3D Graphics Quality -->
      <div class="m-row">
        <span class="m-label">{{ store.t('setQuality') }}</span>
        <div class="btn-group">
          <button
            v-for="tier in (['low', 'medium', 'high'] as const)"
            :key="tier"
            type="button"
            class="seg-btn"
            :class="{ active: store.quality === tier }"
            @click="store.setQualityTier(tier)"
          >
            {{ qualityLabel(store.locale, tier) }}
          </button>
        </div>
      </div>

      <!-- Mobile Thermal / Power-Save Mode -->
      <div class="m-row">
        <span class="m-label">{{ store.t('setPowerSave') }}</span>
        <div class="btn-group">
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.powerSaveMode }"
            @click="store.setPowerSaveMode(true)"
          >
            {{ store.t('setPowerSaveOn') }}
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: !store.powerSaveMode }"
            @click="store.setPowerSaveMode(false)"
          >
            {{ store.t('setPowerSaveOff') }}
          </button>
        </div>
      </div>
      <p class="m-tip-inline">{{ store.t('setPowerSaveHint') }}</p>

      <!-- Audio (Master / BGM / Combat SFX) -->
      <div class="m-row">
        <span class="m-label">{{ store.t('setAudio') }}</span>
        <div class="btn-group">
          <button
            type="button"
            class="seg-btn"
            :class="{ active: !store.muted }"
            @click="store.muted && store.toggleMute()"
          >
            {{ store.t('setAudioOn') }}
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: store.muted }"
            @click="!store.muted && store.toggleMute()"
          >
            {{ store.t('setAudioOff') }}
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: !store.muted && store.bgmEnabled }"
            @click="store.setBgmEnabled(!store.bgmEnabled)"
          >
            {{ store.t('setWarBgm') }}
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ active: !store.muted && store.sfxEnabled }"
            @click="store.setSfxEnabled(!store.sfxEnabled)"
          >
            {{ store.t('setCombatSfx') }}
          </button>
        </div>
      </div>

      <!-- Compact/Touch Controls & Screen Orientation Section -->
      <div class="m-section" :class="{ highlighted: store.virtualControlsActive }">
        <div class="m-section-head">
          <span class="m-label">{{ store.t('setTouchSection') }}</span>
          <span class="status-pill" :class="{ active: store.virtualControlsActive }">
            {{
              store.virtualControlsActive
                ? store.t('setTouchActiveBadge')
                : store.t('setTouchStandbyBadge')
            }}
          </span>
        </div>

        <!-- Virtual Joystick & Skill Keys Mode -->
        <div class="m-row compact-row">
          <span class="m-sub-label">
            {{ store.t('setTouchModeLabel') }}
          </span>
          <div class="btn-group">
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.touchControlsMode === 'auto' }"
              @click="store.setTouchControlsMode('auto')"
            >
              {{ store.t('setTouchAuto') }}
            </button>
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.touchControlsMode === 'on' }"
              @click="store.setTouchControlsMode('on')"
            >
              {{ store.t('setTouchOn') }}
            </button>
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.touchControlsMode === 'off' }"
              @click="store.setTouchControlsMode('off')"
            >
              {{ store.t('setTouchOff') }}
            </button>
          </div>
        </div>

        <!-- Left / Right Stick Handedness -->
        <div class="m-row compact-row">
          <span class="m-sub-label">{{ store.t('setHandedness') }}</span>
          <div class="btn-group">
            <button
              type="button"
              class="seg-btn"
              :class="{ active: !store.swapTouchLayout }"
              @click="store.setSwapTouchLayout(false)"
            >
              {{ store.t('setHandLeftStick') }}
            </button>
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.swapTouchLayout }"
              @click="store.setSwapTouchLayout(true)"
            >
              {{ store.t('setHandRightStick') }}
            </button>
          </div>
        </div>

        <!-- Screen Orientation Switcher: Auto / Landscape / Portrait -->
        <div class="m-row compact-row">
          <span class="m-sub-label">{{ store.t('setOrientation') }}</span>
          <div class="btn-group">
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.orientationMode === 'auto' }"
              @click="store.setOrientationMode('auto')"
            >
              {{ store.t('setOrientAuto') }}
            </button>
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.orientationMode === 'landscape' }"
              @click="store.setOrientationMode('landscape')"
            >
              {{ store.t('setOrientLandscape') }}
            </button>
            <button
              type="button"
              class="seg-btn"
              :class="{ active: store.orientationMode === 'portrait' }"
              @click="store.setOrientationMode('portrait')"
            >
              {{ store.t('setOrientPortrait') }}
            </button>
          </div>
          <p class="m-tip">{{ store.t('setOrientTip') }}</p>
        </div>
      </div>
    </div>
  </div>

  <!-- Help Modal -->
  <div v-if="store.showHelp" class="modal-backdrop" @click.self="store.showHelp = false">
    <div class="modal-card">
      <div class="m-head">
        <h3>{{ store.t('setControlsTitle') }}</h3>
        <button type="button" class="m-close" :aria-label="store.t('btnClose')" @click="store.showHelp = false">✕</button>
      </div>
      <div class="help-body">
        <p>
          <strong>{{ store.t('helpDesktopLabel') }}</strong>
          {{ store.t('setControlsDesktop') }}
        </p>
        <p>
          <strong>{{ store.t('helpGamepadLabel') }}</strong>
          {{ store.t('helpGamepadBody') }}
        </p>
        <p>
          <strong>{{ store.t('helpTouchLabel') }}</strong>
          {{ store.t('setControlsTouch') }}
        </p>
      </div>
    </div>
  </div>

  <!-- Offline Credits & Licenses Modal -->
  <div v-if="store.showCredits" class="modal-backdrop" @click.self="store.showCredits = false">
    <div class="modal-card">
      <div class="m-head">
        <h3>{{ store.t('setCreditsTitle') }}</h3>
        <button type="button" class="m-close" :aria-label="store.t('btnClose')" @click="store.showCredits = false">✕</button>
      </div>
      <div class="help-body">
        <p>
          <strong>{{ store.t('brandTitle') }} · Sanguo Pozhen 3D</strong> —
          {{ store.t('setCreditsBody') }}
        </p>
        <p>
          <strong>{{ store.t('creditsFeaturesLabel') }}</strong>
          {{ store.t('creditsFeaturesBody') }}
        </p>
        <p>
          <strong>{{ store.t('creditsLibsLabel') }}</strong>
          Three.js r186 (MIT), Meshoptimizer WASM (MIT), Vue 3 & Pinia (MIT), Yuji Boku Font (SIL OFL 1.1).
        </p>
      </div>
    </div>
  </div>

  <!-- WebGL Context Lost Recovery Overlay -->
  <div v-if="store.contextLostMessage" class="modal-backdrop">
    <div class="modal-card">
      <div class="m-head">
        <h3>{{ store.t('webglLostTitle') }}</h3>
      </div>
      <p class="help-body">{{ store.contextLostMessage }}</p>
      <div class="btn-group">
        <button type="button" class="seg-btn active" @click="store.retryBattle()">
          {{ store.t('btnRestart') }}
        </button>
        <button type="button" class="seg-btn" @click="store.returnToTitle()">
          {{ store.t('btnBackTitle') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useGameStore } from '../../stores/useGameStore';
import { qualityLabel } from '../../game/i18n/i18n';

const store = useGameStore();
</script>

<style scoped>
.modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 60;
  background: rgba(6, 8, 14, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.modal-card {
  width: min(520px, 94%);
  max-height: 88%;
  overflow-y: auto;
  background: rgba(18, 22, 32, 0.98);
  border: 1px solid rgba(220, 182, 108, 0.55);
  border-radius: 14px;
  padding: 18px 20px;
  color: #f6ecd6;
  box-shadow: 0 20px 54px rgba(0, 0, 0, 0.65);
}

.m-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 14px;
}

.m-head h3 {
  margin: 0;
  color: #f6d587;
  font-size: 17px;
}

.m-sub {
  margin: 3px 0 0;
  font-size: 11px;
  color: #b7a687;
}

.m-close {
  border: none;
  background: transparent;
  color: #cbbba0;
  font-size: 18px;
  line-height: 1;
  padding: 2px 6px;
  cursor: pointer;
}

.m-close:hover {
  color: #fff;
}

.m-row {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin-bottom: 13px;
  font-size: 13px;
}

.compact-row {
  margin-bottom: 10px;
}

.compact-row:last-child {
  margin-bottom: 0;
}

.m-label {
  font-weight: 700;
  color: #f2dfb8;
}

.m-sub-label {
  font-size: 12px;
  font-weight: 700;
  color: #d7c39c;
}

.m-section {
  border: 1px solid rgba(220, 182, 108, 0.28);
  background: rgba(12, 16, 26, 0.65);
  border-radius: 10px;
  padding: 12px;
  margin-top: 6px;
}

.m-section.highlighted {
  border-color: rgba(245, 198, 92, 0.65);
  background: rgba(34, 28, 18, 0.55);
}

.m-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.status-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(66, 76, 98, 0.65);
  color: #cdd5e3;
}

.status-pill.active {
  background: rgba(214, 157, 58, 0.28);
  border: 1px solid rgba(255, 214, 108, 0.6);
  color: #ffe28a;
}

.m-tip {
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.45;
  color: #b7a687;
}

.m-tip-inline {
  margin: -6px 0 12px;
  font-size: 11px;
  line-height: 1.45;
  color: #b7a687;
}

.btn-group {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
}

.seg-btn {
  padding: 7px 11px;
  border-radius: 7px;
  border: 1px solid rgba(220, 182, 108, 0.35);
  background: rgba(28, 34, 48, 0.85);
  color: #efe2c4;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.seg-btn.active {
  background: #d69d3a;
  color: #161006;
  border-color: #ffe28a;
}

.help-body {
  font-size: 13px;
  line-height: 1.65;
  color: #e4d8be;
}

.help-body p {
  margin: 0 0 10px;
}
</style>
