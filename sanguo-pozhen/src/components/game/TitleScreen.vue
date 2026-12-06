<template>
  <div class="title-screen" :class="{ compact: store.isSmallPhone, landscape: store.isLandscapeStage }">
    <!-- Top-Right quick Language Toggle -->
    <div class="top-utility">
      <button
        type="button"
        class="lang-pill"
        :aria-label="store.locale === 'zh' ? 'Switch to English' : '切换为简体中文'"
        @click="store.toggleLocale()"
      >
        <span :class="{ active: store.locale === 'zh' }">简中</span>
        <span class="lang-sep">/</span>
        <span :class="{ active: store.locale === 'en' }">EN</span>
      </button>
    </div>

    <div class="title-center-stage">
      <!-- Centered floating hero title crest framed cleanly between twin Han war banners & mountain horizon -->
      <header class="brand-hero">
        <div class="emblem-halo">
          <img :src="emblemUrl" :alt="store.t('brandTitle')" class="brand-emblem" />
        </div>
        <img :src="wordmarkUrl" :alt="store.t('brandTitle')" class="brand-wordmark" />
        <div class="brand-rule">
          <span class="rule-line" />
          <span class="brand-sub">{{ store.t('brandSub') }}</span>
          <span class="rule-line" />
        </div>
        <p class="brand-tagline">
          {{ store.t('brandTagline') }}
        </p>
      </header>

      <!-- Centered 3-card symmetrical campaign entry deck -->
      <section class="mode-deck" :aria-label="store.t('ariaGameModes')">
        <button type="button" class="mode-card primary" @click="store.openModeSelect('story')">
          <div class="card-top">
            <span class="card-badge primary">{{ store.t('modeBadgeStory') }}</span>
            <span class="card-enter">{{ store.t('modeEnter') }}</span>
          </div>
          <span class="card-title">{{ store.t('modeTitleStory') }}</span>
          <span class="card-desc">
            {{ store.t('modeDescStory') }}
          </span>
        </button>

        <button type="button" class="mode-card" @click="store.openModeSelect('trial')">
          <div class="card-top">
            <span class="card-badge">{{ store.t('modeBadgeTrial') }}</span>
            <span class="card-enter">{{ store.t('modeEnter') }}</span>
          </div>
          <span class="card-title">{{ store.t('modeTitleTrial') }}</span>
          <span class="card-desc">
            {{ store.t('modeDescTrial') }}
          </span>
        </button>

        <button type="button" class="mode-card" @click="store.openModeSelect('free')">
          <div class="card-top">
            <span class="card-badge">{{ store.t('modeBadgeFree') }}</span>
            <span class="card-enter">{{ store.t('modeEnter') }}</span>
          </div>
          <span class="card-title">{{ store.t('modeTitleFree') }}</span>
          <span class="card-desc">
            {{ store.t('modeDescFree') }}
          </span>
        </button>
      </section>

      <!-- Centered sleek bottom utility bar -->
      <nav class="utility-bar" :aria-label="store.t('ariaUtilities')">
        <button type="button" class="sub-btn" @click="store.openRecords()">
          {{ store.t('navRecords') }}
        </button>
        <button type="button" class="sub-btn" @click="store.showHelp = true">
          {{ store.t('navControls') }}
        </button>
        <button type="button" class="sub-btn" @click="store.showSettings = true">
          {{ store.t('navSettings') }}
        </button>
        <button type="button" class="sub-btn" @click="store.showCredits = true">
          {{ store.t('navCredits') }}
        </button>
      </nav>

      <div v-if="store.storageRestricted" class="storage-note">
        {{ store.t('storageRestrictedNote') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useGameStore } from '../../stores/useGameStore';
import emblemUrl from '../../assets/logo/emblem.png';
import wordmarkUrl from '../../assets/logo/wordmark.png';

const store = useGameStore();
</script>

<style scoped>
.title-screen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(20px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right))
    max(20px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left));
  /* Soft radial vignette keeps center legible while exposing twin braziers & Han banners on both flanks */
  background: radial-gradient(
    ellipse 72% 68% at 50% 48%,
    rgba(10, 13, 22, 0.34) 0%,
    rgba(10, 13, 22, 0.14) 54%,
    rgba(8, 10, 16, 0.56) 100%
  );
}

.top-utility {
  position: absolute;
  top: max(14px, env(safe-area-inset-top));
  right: max(18px, env(safe-area-inset-right));
  pointer-events: auto;
  z-index: 5;
}

.lang-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid rgba(218, 178, 102, 0.52);
  background: rgba(16, 20, 30, 0.84);
  color: #bda882;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition: border-color 0.15s, background 0.15s;
}

.lang-pill:hover {
  border-color: #f4cf74;
  background: rgba(28, 34, 48, 0.92);
}

.lang-pill span.active {
  color: #ffe28a;
}

.lang-sep {
  opacity: 0.45;
}

.title-center-stage {
  pointer-events: none;
  width: min(860px, 100%);
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  padding: 8px 4px;
}

.brand-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
}

.emblem-halo {
  width: 78px;
  height: 78px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle, rgba(216, 152, 52, 0.24) 0%, rgba(16, 20, 30, 0) 72%);
  filter: drop-shadow(0 8px 24px rgba(0, 0, 0, 0.7));
}

.brand-emblem {
  width: 68px;
  height: 68px;
  object-fit: contain;
}

.brand-wordmark {
  width: min(330px, 78vw);
  height: auto;
  object-fit: contain;
  filter: drop-shadow(0 6px 22px rgba(0, 0, 0, 0.78));
}

.brand-rule {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 2px;
}

.rule-line {
  width: 44px;
  height: 1px;
  background: linear-gradient(90deg, rgba(218, 178, 102, 0), rgba(235, 194, 110, 0.75), rgba(218, 178, 102, 0));
}

.brand-sub {
  font-size: 11px;
  letter-spacing: 2.6px;
  color: #dec491;
  font-weight: 700;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
}

.brand-tagline {
  margin: 2px 0 0;
  font-size: 13px;
  letter-spacing: 2px;
  color: rgba(242, 228, 198, 0.88);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9);
}

.mode-deck {
  pointer-events: auto;
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.mode-card {
  position: relative;
  text-align: left;
  padding: 18px 18px 16px;
  border-radius: 14px;
  border: 1px solid rgba(218, 178, 102, 0.42);
  background: linear-gradient(160deg, rgba(16, 21, 33, 0.86), rgba(20, 18, 22, 0.82));
  color: #f6ecd6;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  backdrop-filter: blur(10px);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.48);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.mode-card:hover {
  transform: translateY(-4px);
  border-color: #f4cf74;
  background: linear-gradient(160deg, rgba(28, 35, 52, 0.92), rgba(28, 24, 24, 0.88));
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.6), 0 0 18px rgba(240, 192, 92, 0.22);
}

.mode-card.primary {
  background: linear-gradient(150deg, rgba(148, 34, 24, 0.9), rgba(82, 18, 16, 0.88));
  border-color: rgba(242, 196, 102, 0.85);
  box-shadow: 0 16px 40px rgba(110, 20, 14, 0.45), 0 0 22px rgba(235, 162, 62, 0.18);
}

.mode-card.primary:hover {
  background: linear-gradient(150deg, rgba(176, 42, 30, 0.96), rgba(102, 24, 20, 0.92));
  border-color: #ffe28a;
  box-shadow: 0 20px 46px rgba(140, 28, 18, 0.58), 0 0 26px rgba(255, 210, 112, 0.3);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
}

.card-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.2px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(218, 178, 102, 0.45);
  background: rgba(218, 178, 102, 0.14);
  color: #e6c67e;
}

.card-badge.primary {
  border-color: rgba(255, 224, 142, 0.72);
  background: rgba(255, 212, 118, 0.22);
  color: #ffe8a8;
}

.card-enter {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.8px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid rgba(240, 208, 138, 0.42);
  background: rgba(240, 208, 138, 0.1);
  color: rgba(248, 224, 166, 0.92);
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.mode-card:hover .card-enter {
  background: rgba(245, 204, 108, 0.28);
  border-color: #ffe494;
  color: #fff6da;
}

.card-title {
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 1.6px;
  color: #fff6e0;
  white-space: nowrap;
}

.card-desc {
  font-size: 12px;
  color: #d9c8a7;
  line-height: 1.48;
}

.utility-bar {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(14, 18, 28, 0.76);
  border: 1px solid rgba(218, 178, 102, 0.34);
  backdrop-filter: blur(8px);
}

.sub-btn {
  padding: 7px 16px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: #e6d5b2;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, color 0.15s;
}

.sub-btn:hover {
  border-color: rgba(242, 201, 110, 0.65);
  background: rgba(218, 178, 102, 0.16);
  color: #fff8e6;
}

.storage-note {
  pointer-events: auto;
  font-size: 11px;
  color: #f2c46e;
  background: rgba(110, 68, 16, 0.45);
  border: 1px solid rgba(242, 196, 110, 0.35);
  border-radius: 8px;
  padding: 6px 12px;
  text-align: center;
}

/* Medium & narrow viewports: stack mode cards cleanly centered */
@media (max-width: 760px) {
  .title-center-stage {
    width: min(440px, 100%);
    gap: 14px;
  }

  .mode-deck {
    grid-template-columns: 1fr;
    gap: 10px;
  }

  .mode-card {
    padding: 13px 15px;
  }

  .card-title {
    font-size: 17px;
  }

  .brand-tagline {
    font-size: 12px;
    letter-spacing: 1px;
  }

  .utility-bar {
    border-radius: 12px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 6px;
    padding: 8px;
  }

  .sub-btn {
    padding: 7px 6px;
    font-size: 12px;
    border-radius: 8px;
    border-color: rgba(218, 178, 102, 0.25);
    background: rgba(24, 30, 44, 0.68);
  }
}

/* Compact phone portrait */
.title-screen.compact:not(.landscape) .emblem-halo {
  width: 54px;
  height: 54px;
}

.title-screen.compact:not(.landscape) .brand-emblem {
  width: 48px;
  height: 48px;
}

.title-screen.compact:not(.landscape) .brand-wordmark {
  width: 196px;
}

.title-screen.compact:not(.landscape) .brand-rule,
.title-screen.compact:not(.landscape) .brand-tagline {
  display: none;
}

/* Compact phone landscape (low vertical height, e.g. 844x390) */
.title-screen.compact.landscape .title-center-stage {
  width: min(740px, 100%);
  gap: 10px;
}

.title-screen.compact.landscape .brand-hero {
  flex-direction: row;
  gap: 10px;
}

.title-screen.compact.landscape .emblem-halo {
  width: 44px;
  height: 44px;
}

.title-screen.compact.landscape .brand-emblem {
  width: 40px;
  height: 40px;
}

.title-screen.compact.landscape .brand-wordmark {
  width: 152px;
}

.title-screen.compact.landscape .brand-rule,
.title-screen.compact.landscape .brand-tagline {
  display: none;
}

.title-screen.compact.landscape .mode-deck {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.title-screen.compact.landscape .mode-card {
  padding: 10px 11px;
  gap: 3px;
}

.title-screen.compact.landscape .card-title {
  font-size: 14px;
}

.title-screen.compact.landscape .card-desc {
  font-size: 10.5px;
}

.title-screen.compact.landscape .utility-bar {
  padding: 4px 8px;
  gap: 4px;
}

.title-screen.compact.landscape .sub-btn {
  padding: 5px 10px;
  font-size: 11px;
}
</style>
