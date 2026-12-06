<template>
  <div class="select-screen" :class="{ compact: store.isSmallPhone, landscape: store.isLandscapeStage }">
    <div class="select-drawer">
      <div class="drawer-head">
        <button type="button" class="back-btn" @click="store.returnToTitle()">
          {{ store.t('btnBack') }}
        </button>
        <div class="mode-tabs">
          <button
            type="button"
            class="tab-btn"
            :class="{ active: store.mode === 'story' }"
            @click="store.openModeSelect('story')"
          >
            {{ store.t('stageLabelStory') }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: store.mode === 'trial' }"
            @click="store.openModeSelect('trial')"
          >
            {{ store.t('stageLabelTrial') }}
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: store.mode === 'free' }"
            @click="store.openModeSelect('free')"
          >
            {{ store.t('stageLabelFree') }}
          </button>
        </div>
        <button
          type="button"
          class="mini-lang-btn"
          :title="store.locale === 'zh' ? 'Switch to English' : '切换为简体中文'"
          @click="store.toggleLocale()"
        >
          {{ store.locale === 'zh' ? 'EN' : '中' }}
        </button>
      </div>

      <div class="drawer-scroll">
        <!-- Stage / Map List -->
        <div class="section-block">
          <div class="section-title">
            {{
              store.mode === 'story'
                ? store.t('labelSelectStage')
                : store.mode === 'trial'
                  ? store.t('labelSelectStage')
                  : store.t('labelSelectMap')
            }}
          </div>

          <div v-if="store.mode === 'story'" class="stage-grid">
            <button
              v-for="ch in store.chaptersList"
              :key="ch.id"
              type="button"
              class="stage-card"
              :class="{ active: store.selectedStageId === ch.id, locked: !ch.open }"
              :disabled="!ch.open"
              @click="store.pickStage(ch.id, ch.mapId, ch.heroes)"
            >
              <div class="stage-top">
                <span class="stage-num">{{ store.locale === 'en' ? ch.numEn : ch.numZh }}</span>
                <span v-if="ch.bestRank" class="rank-pill">{{ ch.bestRank }}</span>
                <span v-else-if="!ch.open" class="lock-pill">{{ store.t('labelLocked') }}</span>
              </div>
              <div class="stage-name">{{ store.locale === 'en' ? ch.titleEn : ch.titleZh }}</div>
              <div class="stage-era">{{ store.locale === 'en' ? ch.eraEn : ch.eraZh }}</div>
            </button>
          </div>

          <div v-else-if="store.mode === 'trial'" class="stage-grid">
            <button
              v-for="tr in store.trialsList"
              :key="tr.id"
              type="button"
              class="stage-card"
              :class="{ active: store.selectedStageId === tr.id, locked: !!tr.lock }"
              :disabled="!!tr.lock"
              @click="store.pickStage(tr.id, tr.mapId)"
            >
              <div class="stage-top">
                <span class="stage-num">{{ store.locale === 'en' ? tr.id.toUpperCase() : tr.seal }}</span>
                <span v-if="tr.best?.rank" class="rank-pill">{{ tr.best.rank }}</span>
                <span v-else-if="tr.lock" class="lock-pill">{{ store.t('labelLocked') }}</span>
              </div>
              <div class="stage-name">{{ store.locale === 'en' ? tr.titleEn : tr.titleZh }}</div>
              <div class="stage-era">
                {{
                  tr.lock
                    ? store.locale === 'en'
                      ? tr.lock.rule[1] || tr.lock.rule[0]
                      : tr.lock.rule[0]
                    : store.locale === 'en'
                      ? tr.titleZh
                      : tr.titleEn
                }}
              </div>
            </button>
          </div>

          <div v-else class="stage-grid">
            <button
              v-for="ch in store.chaptersList"
              :key="'free-' + ch.id"
              type="button"
              class="stage-card"
              :class="{ active: store.selectedMapId === ch.mapId }"
              @click="store.pickStage(ch.id, ch.mapId)"
            >
              <div class="stage-top">
                <span class="stage-num">{{ store.locale === 'en' ? ch.numEn : ch.seal }}</span>
                <span class="rank-pill free">{{ store.t('labelFreeTag') }}</span>
              </div>
              <div class="stage-name">{{ store.locale === 'en' ? ch.titleEn : ch.titleZh }}</div>
              <div class="stage-era">{{ store.locale === 'en' ? ch.eraEn : ch.eraZh }}</div>
            </button>
          </div>
        </div>

        <!-- Difficulty selector (Hidden in Free Practice) -->
        <div v-if="store.mode !== 'free'" class="section-block">
          <div class="section-title">{{ store.t('labelDifficulty') }}</div>
          <div class="diff-row">
            <button
              v-for="d in store.difficultiesList"
              :key="d.id"
              type="button"
              class="diff-btn"
              :class="{ active: store.selectedDiff === d.id, locked: d.locked }"
              :disabled="d.locked"
              :title="
                d.locked
                  ? store.locale === 'en'
                    ? d.lockRuleEn || d.lockRuleZh
                    : d.lockRuleZh
                  : store.locale === 'en'
                    ? d.lineEn
                    : d.lineZh
              "
              @click="store.pickDifficulty(d.id)"
            >
              {{ store.locale === 'en' ? d.en : d.zh }}<span v-if="d.locked"> 🔒</span>
            </button>
          </div>
        </div>

        <!-- Hero Roster (horizontal pill chips with non-wrapping badges — never vertical text!) -->
        <div class="section-block">
          <div class="section-title">{{ store.t('labelSelectHero') }}</div>
          <div class="hero-grid">
            <button
              v-for="hero in visibleHeroes"
              :key="hero.id"
              type="button"
              class="hero-chip"
              :class="{ active: store.selectedCharId === hero.id, locked: hero.locked }"
              :disabled="hero.locked"
              :title="
                hero.locked
                  ? store.locale === 'en'
                    ? hero.lockRuleEn || hero.lockRuleZh
                    : hero.lockRuleZh
                  : store.locale === 'en'
                    ? hero.bioTextEn
                    : hero.bioTextZh
              "
              @click="store.pickChar(hero.id)"
            >
              <span class="chip-seal" :style="{ background: hero.accent }">
                {{ store.locale === 'en' ? hero.nameEn.slice(0, 2).toUpperCase() : hero.seal }}
              </span>
              <span class="chip-name">{{ store.locale === 'en' ? hero.nameEn : hero.nameZh }}</span>
              <span v-if="hero.locked" class="chip-lock">🔒</span>
            </button>
          </div>

          <div v-if="currentHero" class="hero-bio-card">
            <div class="bio-head">
              <span class="bio-name">
                {{
                  store.locale === 'en'
                    ? `${currentHero.nameEn} · ${currentHero.courtesyEn}`
                    : `${currentHero.nameZh} · ${currentHero.courtesyZh}`
                }}
              </span>
              <span class="bio-weapon">
                {{ store.locale === 'en' ? currentHero.weaponEn : currentHero.weaponZh }}
              </span>
            </div>
            <div class="bio-motto">
              {{ store.locale === 'en' ? currentHero.titleEn : `「${currentHero.motto}」` }}
            </div>
            <div class="bio-text">
              {{ store.locale === 'en' ? currentHero.bioTextEn : currentHero.bioTextZh }}
            </div>
            <div class="bio-style-pill">
              <span class="style-dot" :style="{ background: currentHero.accent }" />
              <span>{{ heroStyleHint }}</span>
            </div>
            <div class="bio-bars">
              <div v-for="row in heroStatRows" :key="row.label" class="stat-bar-item">
                <span class="sb-label">{{ row.label }}</span>
                <div class="sb-pips">
                  <span v-for="n in 5" :key="n" class="sb-pip" :class="{ filled: n <= row.val }" />
                </div>
              </div>
            </div>
            <div class="bio-musou-line">
              <span class="bm-tag">{{ store.t('labelMusou') }}</span>
              <span class="bm-name">{{ store.locale === 'en' ? currentHero.musouEn : currentHero.musouZh }}</span>
            </div>
          </div>
        </div>
      </div>

      <button type="button" class="deploy-btn" :disabled="store.isDeploying" @click="store.deployBattle()">
        {{ store.isDeploying ? store.t('btnDeploying') : store.t('btnDeployBattle') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useGameStore } from '../../stores/useGameStore';

const store = useGameStore();

const currentChapter = computed(
  () => store.chaptersList.find((c) => c.id === store.selectedStageId) || store.chaptersList[0]
);

const visibleHeroes = computed(() => {
  if (store.mode === 'story' && currentChapter.value) {
    const allowed = new Set(currentChapter.value.heroes);
    return store.charactersList.filter((h) => allowed.has(h.id));
  }
  return store.charactersList;
});

const currentHero = computed(
  () => store.charactersList.find((h) => h.id === store.selectedCharId) || store.charactersList[0]
);

const HERO_STYLE_TIPS: Record<string, { zh: string; en: string }> = {
  liubei: { zh: '双剑高速连击 · 振奋友军', en: 'Swift Twin Swords · Ally Rally' },
  guanyu: { zh: '大开大合重斩 · 破防清兵', en: 'Sweeping Crescent Arcs · Guard Break' },
  zhangfei: { zh: '霸体怒喝震退 · 强控破阵', en: 'Super-Armor Roar · Crowd Shockwave' },
  zhaoyun: { zh: '突刺挑空连段 · 极致机动', en: 'Piercing Thrusts · High Mobility' },
  zhugeliang: { zh: '阵法风雷控场 · 远程压制', en: 'Tactical Gale & Thunder · Ranged Control' },
  huangzhong: { zh: '中立长按蓄力瞄准 · 穿云齐射', en: 'Hold Charge to Aim Bow · Piercing Volley' },
  lubu: { zh: '天下无双方天戟 · 压倒性范围', en: 'Unrivaled Halberd · Overwhelming Reach' },
};

const heroStyleHint = computed(() => {
  const id = currentHero.value?.id || 'zhaoyun';
  const entry = HERO_STYLE_TIPS[id] || HERO_STYLE_TIPS.zhaoyun;
  return store.locale === 'en' ? entry.en : entry.zh;
});

const heroStatRows = computed(() => {
  const st = currentHero.value?.stats || { atk: 3, def: 3, speed: 3, range: 3 };
  return [
    { label: store.t('statAtk'), val: st.atk },
    { label: store.t('statDef'), val: st.def },
    { label: store.t('statSpd'), val: st.speed },
    { label: store.t('statRng'), val: st.range },
  ];
});
</script>

<style scoped>
.select-screen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 16;
  display: flex;
  align-items: stretch;
  padding: max(12px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-left)) max(12px, env(safe-area-inset-bottom));
}

.select-drawer {
  pointer-events: auto;
  width: min(476px, calc(100% - 8px));
  max-height: 100%;
  background: linear-gradient(160deg, rgba(14, 18, 28, 0.92), rgba(20, 18, 16, 0.86));
  border: 1px solid rgba(218, 178, 102, 0.45);
  border-radius: 14px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: #f6ecd6;
  backdrop-filter: blur(8px);
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-shrink: 0;
}

.drawer-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding-right: 2px;
}

.back-btn,
.mini-lang-btn {
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid rgba(218, 178, 102, 0.35);
  background: rgba(24, 28, 40, 0.82);
  color: #e6d5b2;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}

.mini-lang-btn {
  color: #ffe08a;
  padding: 6px 9px;
}

.mode-tabs {
  display: flex;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
}

.tab-btn {
  padding: 6px 9px;
  border-radius: 6px;
  border: 1px solid rgba(218, 178, 102, 0.3);
  background: transparent;
  color: #cbb996;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
}

.tab-btn.active {
  background: rgba(188, 138, 56, 0.88);
  color: #161108;
  border-color: #f5d27a;
}

.section-title {
  font-size: 12px;
  font-weight: 700;
  color: #d6ba84;
  margin-bottom: 6px;
  letter-spacing: 0.8px;
}

.stage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.stage-card {
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid rgba(218, 178, 102, 0.3);
  background: rgba(24, 30, 44, 0.72);
  color: #f5ead2;
  cursor: pointer;
  min-width: 0;
}

.stage-card.active {
  border-color: #f5cb68;
  background: rgba(140, 42, 28, 0.72);
}

.stage-card.locked {
  opacity: 0.45;
  cursor: not-allowed;
}

.stage-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #d2bc90;
}

.stage-num {
  white-space: nowrap;
}

.rank-pill {
  padding: 0 5px;
  border-radius: 4px;
  background: #d8a238;
  color: #161006;
  font-weight: 800;
  white-space: nowrap;
}

.rank-pill.free {
  background: #3d7fb8;
  color: #eef7ff;
}

.lock-pill {
  color: #c89a9a;
  white-space: nowrap;
}

.stage-name {
  font-size: 14px;
  font-weight: 800;
  margin: 2px 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.stage-era {
  font-size: 11px;
  color: #b9aa8e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.diff-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.diff-btn {
  padding: 6px 4px;
  border-radius: 6px;
  border: 1px solid rgba(218, 178, 102, 0.3);
  background: rgba(22, 28, 40, 0.72);
  color: #e6d7b8;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.diff-btn.active {
  background: #d69d3a;
  color: #141008;
  border-color: #ffe28a;
}

.diff-btn.locked {
  opacity: 0.42;
  cursor: not-allowed;
}

.hero-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.hero-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 5px;
  border-radius: 999px;
  border: 1px solid rgba(218, 178, 102, 0.36);
  background: rgba(24, 30, 44, 0.82);
  color: #f6ecd6;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: border-color 0.14s, background 0.14s;
}

.hero-chip.active {
  border-color: #ffd366;
  background: rgba(164, 48, 32, 0.88);
}

.hero-chip.locked {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Pill badge so 2-character seals (皇叔/武圣/常山) render cleanly on a single horizontal line */
.chip-seal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 7px;
  min-height: 20px;
  border-radius: 999px;
  color: #fff;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.15;
  white-space: nowrap;
  flex-shrink: 0;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

.chip-name {
  white-space: nowrap;
  line-height: 1.2;
}

.chip-lock {
  font-size: 11px;
  line-height: 1;
}

.hero-bio-card {
  background: rgba(10, 14, 22, 0.68);
  border: 1px solid rgba(218, 178, 102, 0.28);
  border-radius: 8px;
  padding: 9px 11px;
}

.bio-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 800;
  color: #f6d587;
}

.bio-weapon {
  color: #9ec8e8;
  font-weight: 600;
  font-size: 12px;
}

.bio-motto {
  font-size: 12px;
  color: #e8cfa0;
  margin: 3px 0;
}

.bio-text {
  font-size: 12px;
  color: #cfc4ad;
  line-height: 1.45;
}

.bio-style-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 224, 146, 0.1);
  border: 1px solid rgba(235, 196, 118, 0.28);
  font-size: 11px;
  font-weight: 700;
  color: #f4d898;
}

.style-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.bio-bars {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px 12px;
  margin-top: 7px;
}

.stat-bar-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sb-label {
  font-size: 11px;
  font-weight: 700;
  color: #c8ba9c;
  min-width: 28px;
  white-space: nowrap;
}

.sb-pips {
  display: flex;
  gap: 3px;
  flex: 1;
}

.sb-pip {
  height: 5px;
  flex: 1;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.12);
}

.sb-pip.filled {
  background: linear-gradient(90deg, #e07b24, #ffd86e);
  box-shadow: 0 0 6px rgba(255, 200, 82, 0.35);
}

.bio-musou-line {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 7px;
  padding-top: 6px;
  border-top: 1px solid rgba(218, 178, 102, 0.18);
  font-size: 11px;
}

.bm-tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(214, 157, 58, 0.25);
  color: #ffe28a;
  font-weight: 800;
  white-space: nowrap;
}

.bm-name {
  color: #fff2cf;
  font-weight: 700;
}

.deploy-btn {
  flex-shrink: 0;
  width: 100%;
  padding: 12px;
  border-radius: 10px;
  border: 1.5px solid #ffe08a;
  background: linear-gradient(95deg, #b82e22, #e07624);
  color: #fffaf0;
  font-size: 17px;
  font-weight: 900;
  letter-spacing: 3px;
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(184, 46, 34, 0.45);
}

.deploy-btn:hover {
  filter: brightness(1.08);
}

/* Portrait phone: bottom sheet covering lower 66% so the 3D officer remains visible up top */
.select-screen.compact:not(.landscape) {
  align-items: flex-end;
  justify-content: center;
  padding: max(10px, env(safe-area-inset-top)) 8px max(10px, env(safe-area-inset-bottom));
}

.select-screen.compact:not(.landscape) .select-drawer {
  width: 100%;
  max-height: 68%;
  padding: 10px 12px;
  gap: 8px;
}

.select-screen.compact:not(.landscape) .deploy-btn {
  padding: 10px;
  font-size: 15px;
}

/* Landscape phone (low height): slim left panel leaving right side clear for 3D officer */
.select-screen.compact.landscape {
  padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-left)) max(8px, env(safe-area-inset-bottom));
}

.select-screen.compact.landscape .select-drawer {
  width: min(410px, 56%);
  padding: 9px 11px;
  gap: 7px;
}

.select-screen.compact.landscape .deploy-btn {
  padding: 9px;
  font-size: 15px;
}
</style>
