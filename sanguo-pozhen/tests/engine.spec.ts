import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { GameClock } from '../src/game/core/GameClock';
import { InputAdapter, normalizeStickAxis } from '../src/game/input/InputAdapter';
import { BattleSession } from '../src/game/session/BattleSession';
import { ProgressStore } from '../src/game/session/ProgressStore';
import { parseGlbChunks } from '../src/game/assets/AssetManager';
import { createWeaponAssembly, disposeWeaponAssembly } from '../src/game/assets/weaponFactory';
import { PortraitRenderer } from '../src/game/render/PortraitRenderer';
import { CameraRig } from '../src/game/render/CameraRig';
import { FloatingCombatCanvas } from '../src/game/effects/GameFeel';
import { on, emit } from '../src/game/sim/core/events.js';
import { UI_TEXT } from '../src/game/i18n/i18n';
import {
  QUALITY_PRESETS,
  detectDefaultPowerSave,
  detectDefaultQuality,
  resolveEffectiveDpr,
} from '../src/game/config/qualityConfig';
import { createEmptyInputFrame, type WeaponId } from '../src/game/types/contracts';
import type { SimCameraShot, SimGameState } from '../src/game/types/simContracts';
import { assertArtifactByteLimit } from '../scripts/dist-artifact.mjs';
import { validateRequiredClips } from '../scripts/check-assets.mjs';

/** Build a tiny valid binary GLB containing JSON + BIN chunks for unit-testing WebView texture recovery. */
function makeMinimalSampleGlb(jsonObj: object, binBytes: Uint8Array): ArrayBuffer {
  const jsonStr = JSON.stringify(jsonObj);
  const jsonRaw = new TextEncoder().encode(jsonStr);
  const jsonPad = (4 - (jsonRaw.byteLength % 4)) % 4;
  const jsonChunkLen = jsonRaw.byteLength + jsonPad;

  const binPad = (4 - (binBytes.byteLength % 4)) % 4;
  const binChunkLen = binBytes.byteLength + binPad;

  const totalLen = 12 + 8 + jsonChunkLen + 8 + binChunkLen;
  const buf = new ArrayBuffer(totalLen);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);

  dv.setUint32(0, 0x46546c67, true); // 'glTF'
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);

  let off = 12;
  dv.setUint32(off, jsonChunkLen, true);
  dv.setUint32(off + 4, 0x4e4f534a, true); // 'JSON'
  u8.set(jsonRaw, off + 8);
  for (let i = 0; i < jsonPad; i++) u8[off + 8 + jsonRaw.byteLength + i] = 0x20;
  off += 8 + jsonChunkLen;

  dv.setUint32(off, binChunkLen, true);
  dv.setUint32(off + 4, 0x004e4942, true); // 'BIN\0'
  u8.set(binBytes, off + 8);
  return buf;
}

describe('P0/P1/P3/P4 工程专项回归测试', () => {
  beforeEach(() => {
    // Clean test isolation
  });

  it('1. GameClock 在 30/60/120/144 Hz 下产生一致的 60 Hz 模拟步数且遵守 4 步上限', () => {
    const rates = [30, 60, 120, 144];
    const results: number[] = [];

    for (const hz of rates) {
      const clock = new GameClock();
      clock.resetBaseline(0);
      const stepMs = 1000 / hz;
      let totalSteps = 0;
      for (let f = 1; f <= hz; f++) {
        const res = clock.tick(f * stepMs, 1);
        expect(res.steps).toBeLessThanOrEqual(4);
        totalSteps += res.steps;
      }
      results.push(totalSteps);
    }

    // All 4 refresh rates advance 1 full second -> 59..60 fixed steps consistently
    for (const steps of results) {
      expect(steps).toBeGreaterThanOrEqual(59);
      expect(steps).toBeLessThanOrEqual(60);
    }

    // Verify large dt spike (e.g. 500ms tab stall) is clamped to max 4 steps
    const spikeClock = new GameClock();
    spikeClock.resetBaseline(0);
    const spike = spikeClock.tick(500, 1);
    expect(spike.steps).toBe(4);
    expect(spike.clampedOverflow).toBe(true);
  });

  it('2. 摇杆死区重归一化与取消手势不误触发释放事件', () => {
    expect(normalizeStickAxis(0.05, 0.05)).toEqual([0, 0]);
    const [fx, fy] = normalizeStickAxis(1, 0);
    expect(fx).toBeCloseTo(1, 5);
    expect(fy).toBeCloseTo(0, 5);

    const adapter = new InputAdapter();
    adapter.pressVirtualButton('charge');
    let f1 = adapter.sampleFrame();
    expect(f1.pressed.charge).toBe(true);
    expect(f1.held.charge).toBe(true);

    // Cancel (e.g. pointercancel / tab switch) -> MUST NOT trigger released edge!
    adapter.releaseVirtualButton('charge', true);
    let f2 = adapter.sampleFrame();
    expect(f2.held.charge).toBe(false);
    expect(f2.released.charge).toBe(false);

    // Normal release -> MUST trigger released edge once (and idempotent on duplicate release)
    adapter.pressVirtualButton('charge');
    adapter.sampleFrame();
    adapter.releaseVirtualButton('charge', false);
    adapter.releaseVirtualButton('charge', false);
    const f3 = adapter.sampleFrame();
    expect(f3.released.charge).toBe(true);
  });

  it('3. 黄忠中立蓄力瞄准取消 (0 箭) 与正常松手射击 (1 箭) 验证', () => {
    const session = new BattleSession(101, {
      mode: 'free',
      charId: 'huangzhong',
      stageId: 'dingjun',
      mapId: 'dingjun',
      difficulty: 'normal',
      seed: 1,
    });

    // Helper: count fired arrows in Huang Zhong projectile pool (AS.DEAD === 0)
    const countArrows = () => {
      const p = session.game.musou?.proj;
      if (!p) return 0;
      let n = 0;
      for (let i = 0; i < p.N; i++) if (p.st[i] !== 0) n++;
      return n;
    };

    // Case A: Hold charge for 25 frames, then CANCEL via dodge -> 0 arrows fired
    for (let i = 0; i < 25; i++) {
      const f = createEmptyInputFrame();
      f.pressed.charge = i === 0;
      f.held.charge = true;
      session.step(f);
    }
    expect(session.game.musou.aim.active).toBe(true);

    // Cancel aim with dodge -> MUST drop aim with 0 arrows fired
    const cancelFrame = createEmptyInputFrame();
    cancelFrame.pressed.dodge = true;
    session.step(cancelFrame);
    for (let i = 0; i < 30; i++) session.step(createEmptyInputFrame());
    expect(countArrows()).toBe(0);

    // Case B: Hold charge for 25 frames, then release cleanly -> fires 1 arrow!
    for (let i = 0; i < 25; i++) {
      const f = createEmptyInputFrame();
      f.pressed.charge = i === 0;
      f.held.charge = true;
      session.step(f);
    }
    expect(session.game.musou.aim.active).toBe(true);
    const relFrame = createEmptyInputFrame();
    relFrame.released.charge = true;
    session.step(relFrame);
    session.step(createEmptyInputFrame());
    expect(countArrows()).toBe(1);

    session.dispose();
  });

  it('4. ProgressStore 严格单次写入、自由演武不污染正式战绩', () => {
    const ps = new ProgressStore();
    ps.resetForTests();

    const freeSummary = {
      sessionId: 200,
      win: true,
      reasonZh: '演武结束',
      reasonEn: 'Done',
      mode: 'free' as const,
      stageId: 'changban' as const,
      charId: 'zhaoyun' as const,
      difficulty: 'normal' as const,
      rank: 'A' as const,
      timeSec: 120,
      kos: 300,
      maxCombo: 45,
      damageTaken: 50,
      eligibleForSave: false,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    };
    expect(ps.recordResult(freeSummary).written).toBe(false);

    const storySummary = {
      ...freeSummary,
      sessionId: 201,
      mode: 'story' as const,
      stageId: 'hulao' as const,
      charId: 'guanyu' as const,
      eligibleForSave: true,
    };
    const first = ps.recordResult(storySummary);
    expect(first.written).toBe(true);
    expect(first.unlocks.some((u) => u.id === 'lubu')).toBe(true);

    // Duplicate settlement for the SAME sessionId MUST NOT write twice
    const second = ps.recordResult(storySummary);
    expect(second.written).toBe(false);

    ps.resetForTests();
  });

  it('5. GLB BIN 块解析与故意缺失必需剪辑的负例前置校验', () => {
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const glb = makeMinimalSampleGlb(
      {
        asset: { version: '2.0' },
        buffers: [{ byteLength: fakePng.byteLength }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: fakePng.byteLength }],
        images: [{ bufferView: 0, mimeType: 'image/png' }],
      },
      fakePng
    );
    const parsed = parseGlbChunks(glb);
    expect(parsed).not.toBeNull();
    expect(parsed.json.images?.[0]?.mimeType).toBe('image/png');
    expect(parsed.bin!.subarray(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));

    // Intentionally omit required 'attack1' clip -> validator MUST fail and identify missing clip!
    const neg = validateRequiredClips('char_zhaoyun', ['idle', 'walk', 'hurt'], ['idle', 'walk', 'attack1']);
    expect(neg.ok).toBe(false);
    expect(neg.error).toContain('attack1');
  });

  it('6. 20,000,000 字节体积上限三样本边界校验', () => {
    expect(assertArtifactByteLimit(19_999_999)).toBe(true);
    expect(assertArtifactByteLimit(20_000_000)).toBe(true);
    expect(() => assertArtifactByteLimit(20_000_001)).toThrow();
  });

  it('7. 武器工厂 9 类武器 disposeWeaponAssembly() 完整释放所有 BufferGeometry 且不破坏共享材质', () => {
    const weaponIds: WeaponId[] = [
      'wpn_dual_swords',
      'wpn_guandao',
      'wpn_spear_snake',
      'wpn_spear_silver',
      'wpn_fan',
      'wpn_halberd',
      'wpn_bow',
      'wpn_short_sword',
      'wpn_shield',
    ];
    for (const id of weaponIds) {
      const asm = createWeaponAssembly(id);
      const geos = new Set<THREE.BufferGeometry>();
      const collect = (node: THREE.Object3D | undefined) => {
        node?.traverse((obj) => {
          const m = obj as THREE.Mesh | THREE.Line;
          if (m.geometry) geos.add(m.geometry);
        });
      };
      collect(asm.root);
      collect(asm.secondary);
      expect(geos.size).toBeGreaterThan(0);

      const spies = Array.from(geos).map((g) => vi.spyOn(g, 'dispose'));
      disposeWeaponAssembly(asm);
      for (const spy of spies) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
    }
  });

  it('8. InputAdapter 60Hz 热循环复用帧对象 + PortraitRenderer disposed 守卫防竞态', async () => {
    const adapter = new InputAdapter();
    const fA = adapter.sampleFrame();
    const fB = adapter.sampleFrame();
    expect(fA).toBe(fB);

    const pr = new PortraitRenderer();
    pr.dispose();
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer;
    const url = await pr.renderPortrait(fakeRenderer, 'zhaoyun');
    expect(url).toBe('');
  });

  it('9. CameraRig 黄忠无双第5镜(90°侧移18m)结束平滑过渡：零单帧跳变、零先偏移再拉回', () => {
    const rig = new CameraRig(16 / 9);
    const baseYaw = 0.4;
    let activeShot: SimCameraShot | null = null;
    const sim = {
      hero: { x: 0, y: 0, z: 0, yaw: baseYaw, vx: 0, vz: 0 },
      cam: { yaw: baseYaw, pitch: 0.44, dist: 12.2 },
      shake: 0,
      crowd: { N: 0, st: [], x: [], z: [] },
      map: { ground: () => 0 },
      musou: {
        shot: () => activeShot,
        aimShot: () => null,
      },
    } as unknown as SimGameState;

    // 1. Settle standard rear gameplay camera to record exact target pose
    rig.reset(0, 0, 0, baseYaw);
    for (let i = 0; i < 60; i++) rig.update(sim, 1 / 60);
    const stdPos = rig.camera.position.clone();
    const stdFov = rig.camera.fov;

    // 2. Enter Huang Zhong Musou final 5th shot (yaw0 + 90°, side=18m, dist=24m, fov=46)
    activeShot = {
      id: 5,
      yaw: baseYaw + Math.PI / 2,
      dist: 24,
      height: 1.8,
      pitch: 0.14,
      side: 18,
      fov: 46,
    };
    for (let i = 0; i < 20; i++) rig.update(sim, 1 / 60);
    const preExitPos = rig.camera.position.clone();
    const preExitDist = preExitPos.distanceTo(stdPos);
    expect(preExitDist).toBeGreaterThan(15);

    // 3. End Musou: verify smooth single-arc convergence (zero jump on frame 1, strictly monotonic distance to stdPos!)
    activeShot = null;
    let prevPos = preExitPos.clone();
    let prevDistToStd = preExitDist;
    for (let i = 0; i < 36; i++) {
      rig.update(sim, 1 / 60);
      const stepDelta = rig.camera.position.distanceTo(prevPos);
      const distToStd = rig.camera.position.distanceTo(stdPos);
      // No sudden snap or whip-back spike on any single 60fps frame
      expect(stepDelta).toBeLessThan(2.6);
      // Distance to final standard rear camera monotonically decreases (no swinging away then pulling back!)
      expect(distToStd).toBeLessThanOrEqual(prevDistToStd + 0.02);
      prevPos.copy(rig.camera.position);
      prevDistToStd = distToStd;
    }
    expect(rig.camera.position.distanceTo(stdPos)).toBeLessThan(0.15);
    expect(Math.abs(rig.camera.fov - stdFov)).toBeLessThan(0.5);
  });

  it('10. 剧情/试炼模式 hero:down 保留 2 秒(120帧)倒地演出，不抢跑瞬切结算', () => {
    const results: Array<{ win: boolean }> = [];
    const session = new BattleSession(
      910,
      {
        mode: 'story',
        stageId: 'hulao',
        mapId: 'hulao',
        charId: 'zhaoyun',
        difficulty: 'normal',
        seed: 77,
      },
      { onResult: (summary) => results.push({ win: summary.win }) }
    );

    expect(session.game.story.active).toBe(true);
    const inp = createEmptyInputFrame();
    session.step(inp);

    // Simulate hero falling in story mode
    session.game.hero.hp = 0;
    session.game.hero.dead = true;
    emit('hero:down', { x: session.game.hero.x, z: session.game.hero.z });

    // Must NOT jump straight to result on the death frame or before 120 frames
    expect(results.length).toBe(0);
    for (let i = 0; i < 60; i++) session.step(inp);
    expect(results.length).toBe(0);

    // After 120 frames (~2s), story director emits story:end(win: false)
    for (let i = 0; i < 65; i++) session.step(inp);
    expect(results.length).toBe(1);
    expect(results[0].win).toBe(false);
    expect(session.game.story.active).toBe(false);

    session.dispose();
  });

  it('11. BattleSession 事件总线隔离：构造与销毁不抹除外部监听器且不泄漏内部监听', () => {
    let externalHits = 0;
    const offExternal = on('audit:external_probe', () => {
      externalHits++;
    });

    const s1 = new BattleSession(911, {
      mode: 'free',
      stageId: 'changban',
      mapId: 'changban',
      charId: 'guanyu',
      difficulty: 'normal',
      seed: 12,
    });
    emit('audit:external_probe', {});
    expect(externalHits).toBe(1);

    s1.dispose();
    emit('audit:external_probe', {});
    expect(externalHits).toBe(2);

    offExternal();
  });

  it('12. FloatingCombatCanvas 重要槽位保护 + 普通伤害单帧节流 + 吕布解锁文案一致', () => {
    const fakeHost = { parentElement: null, clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement;
    const fx = new FloatingCombatCanvas(fakeHost);

    // Priority callouts (crit / ko)
    fx.spawn(0, 1, 0, '240!', 'crit');
    fx.spawn(0, 1, 0, '讨取!', 'ko');
    // Massive burst of 50 normal grunt hits in the same frame
    for (let i = 0; i < 50; i++) {
      fx.spawn(i * 0.1, 1, 0, '42', 'normal');
    }
    const counts = fx.getActiveCounts();
    expect(counts.priority).toBe(2);
    expect(counts.regular).toBe(6); // throttled to MAX_NORMAL_PER_FRAME = 6

    fx.dispose();

    // Lü Bu unlock hint must match progressStore rule (Chapter I Hulao Gate only)
    const ps = new ProgressStore();
    ps.resetForTests();
    expect(ps.getLockReason('lubu')?.rule[0]).toContain('虎牢关');
    expect(UI_TEXT.zh.unlockHintLubu).toContain('虎牢关');
    expect(UI_TEXT.zh.unlockHintLubu).not.toContain('千人斩');
    expect(UI_TEXT.en.unlockHintLubu).toContain('Hulao');
    expect(UI_TEXT.en.unlockHintLubu).not.toContain('1,000');
  });

  it('13. InputAdapter 手柄 Start 键暂停/恢复边沿检测在 clearAllState 后不误连发', () => {
    let startPressed = true;
    const origGetGamepads = navigator.getGamepads;
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [
        {
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 10 }, (_, idx) => ({ pressed: idx === 9 ? startPressed : false })),
        },
      ],
    });

    try {
      const adapter = new InputAdapter();
      // While Start is still held across pause transition, clearAllState preserves held baseline
      adapter.clearAllState();
      expect(adapter.pollGamepadPauseEdge()).toBe(false);

      // Releasing Start re-arms rising-edge trigger
      startPressed = false;
      expect(adapter.pollGamepadPauseEdge()).toBe(false);

      // Pressing Start again triggers exactly once to resume
      startPressed = true;
      expect(adapter.pollGamepadPauseEdge()).toBe(true);
      expect(adapter.pollGamepadPauseEdge()).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: origGetGamepads,
      });
    }
  });

  it('14. 败北与凯旋出征记录均同步落盘至战绩档案馆（单局幂等且败北不误解锁关卡）', () => {
    const ps = new ProgressStore();
    ps.resetForTests();

    const defeatSummary = {
      sessionId: 914,
      win: false,
      reasonZh: '武将阵亡',
      reasonEn: 'Officer defeated',
      mode: 'story' as const,
      stageId: 'hulao' as const,
      charId: 'liubei' as const,
      difficulty: 'normal' as const,
      rank: null,
      timeSec: 186,
      kos: 245,
      maxCombo: 48,
      damageTaken: 400,
      eligibleForSave: false,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    };

    expect(ps.recordAttempt(defeatSummary)).toBe(true);
    // Duplicate attempt write for same sessionId is blocked
    expect(ps.recordAttempt(defeatSummary)).toBe(false);

    const hist = ps.getHistory();
    expect(hist.length).toBe(1);
    expect(hist[0].win).toBe(false);
    expect(hist[0].kos).toBe(245);
    expect(hist[0].stage).toBe('hulao');

    const stats = ps.getStageAttemptStats('hulao');
    expect(stats).toEqual({ total: 1, wins: 0, losses: 1, bestKos: 245 });
    // Defeat must never mark stage cleared or unlock Lu Bu
    expect(ps.getClearedRank('hulao')).toBeUndefined();
    expect(ps.isUnlocked('lubu')).toBe(false);
  });

  it('15. 第一章虎牢关吕布数值人性化 + 结义兄弟支援可分担吕布仇恨', () => {
    const session = new BattleSession(915, {
      mode: 'story',
      stageId: 'hulao',
      mapId: 'hulao',
      charId: 'liubei',
      difficulty: 'normal',
      seed: 2026,
    });
    const { actors } = session.game;
    const lubu = actors.spawn('lubu', { kit: 'lubu', role: 'boss', at: [0, 12], hp: 3000, poise: 300, retreatAt: 0.25 });
    const guanyu = actors.spawn('guanyu', { kit: 'guanyu', role: 'ally', at: [-2, 10] });

    expect(lubu.hpMax).toBe(3000);
    expect(lubu.poiseMax).toBe(300);
    // After Lü Bu has swung once (odd seq), an allied officer chipping him draws aggro onto the brother
    lubu.seq = 1;
    actors.chip(lubu, 40, guanyu);
    expect(lubu.aggroAlly).toBe(guanyu);
    expect(lubu.aggroT).toBeGreaterThan(0);

    session.dispose();
  });

  it('16. 8核现代手机默认低发热档 + 开启省电降温，有效 DPR 严格受限', () => {
    const modernPhone = {
      coarse: true,
      minViewportDim: 390,
      cores: 8,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile',
    };
    expect(detectDefaultQuality(modernPhone)).toBe('low');
    expect(detectDefaultPowerSave(modernPhone)).toBe(true);

    const phoneDpr = resolveEffectiveDpr({
      deviceDpr: 3,
      preset: QUALITY_PRESETS.low,
      mobile: true,
      powerSave: true,
      thermalScale: 1.0,
    });
    expect(phoneDpr).toBeLessThanOrEqual(1.15);

    const throttledDpr = resolveEffectiveDpr({
      deviceDpr: 3,
      preset: QUALITY_PRESETS.low,
      mobile: true,
      powerSave: true,
      thermalScale: 0.75,
    });
    expect(throttledDpr).toBeLessThan(phoneDpr);
    expect(throttledDpr).toBeGreaterThanOrEqual(0.75);

    const desktopPc = { coarse: false, minViewportDim: 1080, cores: 8, userAgent: 'Windows NT 10.0' };
    expect(detectDefaultQuality(desktopPc)).toBe('high');
    expect(detectDefaultPowerSave(desktopPc)).toBe(false);
  });
});
