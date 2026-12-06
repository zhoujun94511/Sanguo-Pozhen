import { describe, expect, it } from 'vitest';
import {
  UI_TEXT,
  computeSoftwareRotationDeg,
  formatDuration,
  pickBi,
  rotateScreenDelta,
  shouldShowVirtualControls,
  stageProgressText,
  tText,
} from '../src/game/i18n/i18n';
import { CHARS } from '../src/game/sim/chars/index.js';
import { CHAPTERS } from '../src/game/sim/story/chapters.js';
import { runI18nCheck } from '../scripts/check-i18n.mjs';

describe('i18n, simplified Chinese normalization & orientation math', () => {
  it('maintains 100% key parity between zh and en dictionaries with non-empty values', () => {
    const zhKeys = Object.keys(UI_TEXT.zh).sort();
    const enKeys = Object.keys(UI_TEXT.en).sort();
    expect(zhKeys).toEqual(enKeys);
    for (const k of zhKeys as Array<keyof typeof UI_TEXT.zh>) {
      expect(tText('zh', k).trim().length).toBeGreaterThan(0);
      expect(tText('en', k).trim().length).toBeGreaterThan(0);
    }
  });

  it('uses Simplified Chinese across playable character metadata and chapter headers', () => {
    const traditionalSamples = /[關張趙諸黃呂劉孫戰軍馬龍風雲無雙當萬斬敗劍槍陣營擊將門東來開會進還過長]/;
    for (const hero of Object.values(CHARS)) {
      const joined = [hero.name.zh, hero.courtesy.zh, hero.seal, hero.title.zh, hero.weapon.zh, hero.musou.zh].join('');
      expect(traditionalSamples.test(joined)).toBe(false);
    }
    for (const ch of CHAPTERS) {
      const joined = [ch.CH.num.zh, ch.CH.title.zh, ch.CH.era.zh, ch.CH.seal].join('');
      expect(traditionalSamples.test(joined)).toBe(false);
    }
  });

  it('computes software viewport rotation only when requested orientation mismatches physical aspect', () => {
    expect(computeSoftwareRotationDeg('auto', 390, 844)).toBe(0);
    expect(computeSoftwareRotationDeg('auto', 1440, 900)).toBe(0);
    expect(computeSoftwareRotationDeg('landscape', 844, 390)).toBe(0);
    expect(computeSoftwareRotationDeg('landscape', 390, 844)).toBe(90);
    expect(computeSoftwareRotationDeg('portrait', 390, 844)).toBe(0);
    expect(computeSoftwareRotationDeg('portrait', 1280, 720)).toBe(90);
  });

  it('remaps pointer deltas cleanly under 0 deg and 90 deg clockwise CSS rotation', () => {
    expect(rotateScreenDelta(30, -40, 0)).toEqual({ dx: 30, dy: -40 });
    // Under 90deg clockwise rotation, physical +Y corresponds to local +X, physical -X corresponds to local +Y
    expect(rotateScreenDelta(0, 50, 90)).toEqual({ dx: 50, dy: -0 });
    expect(rotateScreenDelta(-50, 0, 90)).toEqual({ dx: 0, dy: 50 });
  });

  it('formats bilingual helper texts accurately', () => {
    expect(pickBi('zh', '虎牢关', 'Hulao Gate')).toBe('虎牢关');
    expect(pickBi('en', '虎牢关', 'Hulao Gate')).toBe('Hulao Gate');
    expect(formatDuration('zh', 125)).toBe('2分05秒');
    expect(formatDuration('en', 125)).toBe('2m 05s');
    expect(stageProgressText('zh', 'trial', 'slay', 320, null)).toBe('320 / 1000 击破');
    expect(stageProgressText('en', 'trial', 'slay', 320, null)).toBe('320 / 1000 KOs');
  });

  it('triggers virtual joystick & skill keys ONLY on small/medium screens or pure touch tablets, NEVER on large desktop PCs', () => {
    // Large desktop PC (1920x1080 / 1280x720 / 960x720) with mouse -> OFF
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 1920,
        stageHeight: 1080,
        pointerFine: true,
        pointerCoarse: false,
        hoverHover: true,
      })
    ).toBe(false);
    // Touch-capable Windows laptop on large screen (has BOTH fine mouse + coarse touch) -> OFF in auto!
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 1280,
        stageHeight: 720,
        pointerFine: true,
        pointerCoarse: true,
        hoverHover: true,
      })
    ).toBe(false);
    // Desktop medium-wide window (960x800) with mouse -> OFF
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 960,
        stageHeight: 800,
        pointerFine: true,
        pointerCoarse: false,
        hoverHover: true,
      })
    ).toBe(false);
    // Portrait tablet (768x1024) -> ON
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 768,
        stageHeight: 1024,
        pointerFine: false,
        pointerCoarse: true,
        hoverHover: false,
      })
    ).toBe(true);
    // Landscape pure touch tablet (iPad 1024x768, no mouse hover) -> ON
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 1024,
        stageHeight: 768,
        pointerFine: false,
        pointerCoarse: true,
        hoverHover: false,
      })
    ).toBe(true);
    // Phone portrait (390x844) & landscape (844x390) -> ON
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 390,
        stageHeight: 844,
        pointerFine: false,
        pointerCoarse: true,
        hoverHover: false,
      })
    ).toBe(true);
    expect(
      shouldShowVirtualControls({
        mode: 'auto',
        stageWidth: 844,
        stageHeight: 390,
        pointerFine: false,
        pointerCoarse: true,
        hoverHover: false,
      })
    ).toBe(true);
    // Manual overrides always respected
    expect(
      shouldShowVirtualControls({
        mode: 'on',
        stageWidth: 1920,
        stageHeight: 1080,
        pointerFine: true,
        pointerCoarse: false,
        hoverHover: true,
      })
    ).toBe(true);
    expect(
      shouldShowVirtualControls({
        mode: 'off',
        stageWidth: 390,
        stageHeight: 844,
        pointerFine: false,
        pointerCoarse: true,
        hoverHover: false,
      })
    ).toBe(false);
  });

  it('passes full AST-based i18n dictionary, hardcoding, inline-ternary & sim bilingual audit', () => {
    const res = runI18nCheck();
    expect(res.parityErrors).toEqual([]);
    expect(res.refErrors).toEqual([]);
    expect(res.bareHardcoded).toEqual([]);
    expect(res.inlineBypass).toEqual([]);
    expect(res.simErrors).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.simPairs).toBeGreaterThan(400);
  });
});
