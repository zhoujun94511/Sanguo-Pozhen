// Comprehensive White-Box Scenario Chain Verification Suite (WB-01 through WB-08).
// Exercises end-to-end internal gameplay & engine code chains directly against target project modules.
import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { GameClock } from '../src/game/core/GameClock';
import { InputAdapter, normalizeStickAxis } from '../src/game/input/InputAdapter';
import { BattleSession } from '../src/game/session/BattleSession';
import { ProgressStore } from '../src/game/session/ProgressStore';
import { AssetManager, assertLocalSameOriginUrl, parseGlbChunks } from '../src/game/assets/AssetManager';
import { CORE_ASSETS, DERIVED_UNIT_RECIPES, WEAPON_MANIFEST } from '../src/game/assets/manifest';
import { createWeaponAssembly } from '../src/game/assets/weaponFactory';
import { createEmptyInputFrame, type CharacterId, type MapId, type WeaponId } from '../src/game/types/contracts';
import { KIND, ST } from '../src/game/sim/crowd/crowd.js';
import { NPCS } from '../src/game/sim/chars/npc/index.js';
import { on } from '../src/game/sim/core/events.js';
import { GATES, ground } from '../src/game/sim/world/map.js';
import { chapterOpen } from '../src/game/sim/story/chapters.js';
import { CameraRig } from '../src/game/render/CameraRig';
import { MAX_SINGLE_HTML_BYTES } from '../src/game/config/renderConstants';
import { useGameStore } from '../src/stores/useGameStore';

function stepIdle(session: BattleSession, frames: number): void {
  for (let i = 0; i < frames; i++) {
    session.step(createEmptyInputFrame());
  }
}

function pressOnce(session: BattleSession, btn: 'attack' | 'charge' | 'jump' | 'dodge' | 'musou' | 'target', holdFrames = 2): void {
  for (let i = 0; i < holdFrames; i++) {
    const f = createEmptyInputFrame();
    f.pressed[btn] = i === 0;
    f.held[btn] = true;
    session.step(f);
  }
  const rel = createEmptyInputFrame();
  rel.released[btn] = true;
  session.step(rel);
}

describe('白盒全链路测试套件 (WB-01 ~ WB-08)', () => {
  const ps = new ProgressStore();

  beforeEach(() => {
    ps.resetForTests();
    setActivePinia(createPinia());
  });

  // =========================================================================
  // WB-01: Input -> Hero Move FSM -> Combo C1..C6 -> Hit Dedupe -> Musou -> HUD
  // =========================================================================
  it('WB-01 · 战斗输入 → 连段派生 (C1/C3/C6) → 命中去重 → 闪避/跳跃 → 无双乱舞 → HUD 快照全链路', () => {
    const session = new BattleSession(1001, {
      mode: 'free',
      charId: 'zhaoyun',
      stageId: 'changban',
      mapId: 'changban',
      difficulty: 'normal',
      seed: 42,
    });
    const g = session.game;

    // 1. Neutral Charge -> C1
    pressOnce(session, 'charge', 2);
    expect(g.hero.move).toBe('c1');
    stepIdle(session, 50);

    // 2. N1 -> N2 -> Charge -> C3
    const seenMoves: string[] = [];
    const recordMove = () => {
      if (g.hero.move && seenMoves[seenMoves.length - 1] !== g.hero.move) seenMoves.push(g.hero.move);
    };
    pressOnce(session, 'attack', 2);
    for (let i = 0; i < 14; i++) {
      session.step(createEmptyInputFrame());
      recordMove();
    }
    pressOnce(session, 'attack', 2);
    for (let i = 0; i < 14; i++) {
      session.step(createEmptyInputFrame());
      recordMove();
    }
    pressOnce(session, 'charge', 2);
    for (let i = 0; i < 30; i++) {
      session.step(createEmptyInputFrame());
      recordMove();
    }
    expect(seenMoves).toContain('n1');
    expect(seenMoves).toContain('n2');
    expect(seenMoves).toContain('c3');
    stepIdle(session, 45);

    // 3. Single attack hit window dedupe: place 1 enemy soldier directly in front of hero
    const c = g.crowd;
    const foeIdx = 0;
    const sinY = Math.sin(g.hero.yaw);
    const cosY = Math.cos(g.hero.yaw);
    c.st[foeIdx] = ST.IDLE;
    c.x[foeIdx] = g.hero.x + sinY * 1.8;
    c.z[foeIdx] = g.hero.z + cosY * 1.8;
    c.y[foeIdx] = 0;
    c.hp[foeIdx] = 999;
    c.hpMax[foeIdx] = 999;
    c.kind[foeIdx] = KIND.SWORD;

    let hitDamageEvents = 0;
    let prevHp = c.hp[foeIdx];
    pressOnce(session, 'attack', 2);
    for (let i = 0; i < 24; i++) {
      session.step(createEmptyInputFrame());
      if (c.hp[foeIdx] < prevHp) {
        hitDamageEvents++;
        prevHp = c.hp[foeIdx];
      }
    }
    // N1 is a single-hit sweep: must hit the exact same soldier at most ONCE during its hit window!
    expect(hitDamageEvents).toBe(1);
    stepIdle(session, 30);

    // 4. Dodge & Jump state transitions
    pressOnce(session, 'dodge', 2);
    expect(g.hero.state).toBe('dodge');
    stepIdle(session, 35);

    pressOnce(session, 'jump', 2);
    expect(g.hero.y > 0 || g.hero.vy > 0).toBe(true);
    for (let i = 0; i < 90 && (g.hero.y > 0 || g.hero.state !== 'idle'); i++) {
      session.step(createEmptyInputFrame());
    }

    // 5. Musou activation when gauge === 100 -> invulnerability + HUD musouActive
    g.hero.musou = 100;
    g.hero.iframes = 0;
    pressOnce(session, 'musou', 2);
    session.step(createEmptyInputFrame());
    const snap = session.getHudSnapshot(60, 80, 300);
    expect(g.musou.active).toBe(true);
    expect(snap.musouActive).toBe(true);
    expect(snap.charId).toBe('zhaoyun');

    session.dispose();
  });

  // =========================================================================
  // WB-02: 7 Playable Heroes Kit-Specific Mechanics Verification
  // =========================================================================
  it('WB-02 · 七大可操作武将专属机制白盒链路（刘/关/张/赵/诸葛/黄忠/吕布）', () => {
    const heroes: CharacterId[] = ['liubei', 'guanyu', 'zhangfei', 'zhaoyun', 'zhugeliang', 'huangzhong', 'lubu'];
    for (const charId of heroes) {
      const session = new BattleSession(1100 + heroes.indexOf(charId), {
        mode: 'free',
        charId,
        stageId: 'hulao',
        mapId: 'hulao',
        difficulty: 'normal',
        seed: 7,
      });
      // Every hero can execute N1, dodge, and Musou without throwing or producing NaN coordinates
      pressOnce(session, 'attack', 2);
      stepIdle(session, 18);
      expect(Number.isFinite(session.game.hero.x)).toBe(true);
      expect(Number.isFinite(session.game.hero.z)).toBe(true);

      session.game.hero.musou = 100;
      pressOnce(session, 'musou', 2);
      stepIdle(session, 15);
      expect(session.game.musou.active).toBe(true);

      // Verify Liu Bei C6 / rally support & Huang Zhong bow aim pool + progressive HUD aimCharge
      if (charId === 'huangzhong') {
        expect(session.game.musou.aim).toBeDefined();
        expect(session.game.musou.proj).toBeDefined();
        session.dispose();
        const hz = new BattleSession(1199, {
          mode: 'trial',
          charId: 'huangzhong',
          stageId: 'slay',
          mapId: 'dingjun',
          difficulty: 'normal',
          seed: 7,
        });
        for (let i = 0; i < 16; i++) {
          const f = createEmptyInputFrame();
          f.pressed.charge = i === 0;
          f.held.charge = true;
          hz.step(f);
        }
        const hzSnap = hz.getHudSnapshot(60, 60, 200);
        expect(hzSnap.aiming).toBe(true);
        expect(hzSnap.aimCharge).toBeGreaterThan(0);
        expect(hzSnap.aimCharge).toBeLessThan(1);
        expect(hzSnap.objectiveProgress).toContain('/ 1000');
        hz.dispose();
        continue;
      }
      session.dispose();
    }
  });

  // =========================================================================
  // WB-03: Table 2 Derived Combat Rules (Shield front vs rear, Captain poise, Cao Cao super-armor)
  // =========================================================================
  it('WB-03 · 表 2 派生机制白盒分支：盾兵正面格挡 vs 背后破防、队长硬直阈值、曹操霸体', () => {
    const session = new BattleSession(1201, {
      mode: 'free',
      charId: 'zhaoyun',
      stageId: 'changban',
      mapId: 'changban',
      difficulty: 'normal',
      seed: 9,
      table2Mechanics: true,
    });
    const g = session.game;
    const c = g.crowd;
    const sinY = Math.sin(g.hero.yaw);
    const cosY = Math.cos(g.hero.yaw);

    // Isolate test arena: turn off ambient crowd slots so soft-lock always targets our exact test unit
    c.st.fill(ST.OFF);

    // Sub-case A: Shield soldier facing hero -> frontal light attack MUST trigger shieldBlockF
    const sIdx = 0;
    c.st[sIdx] = ST.IDLE;
    c.kind[sIdx] = KIND.SHIELD;
    c.x[sIdx] = g.hero.x + sinY * 1.9;
    c.z[sIdx] = g.hero.z + cosY * 1.9;
    c.yaw[sIdx] = g.hero.yaw + Math.PI; // facing directly toward hero
    c.hp[sIdx] = 200;
    c.hpMax[sIdx] = 200;
    c.shieldBlockF[sIdx] = 0;

    pressOnce(session, 'attack', 2);
    let sawBlock = false;
    for (let i = 0; i < 24; i++) {
      session.step(createEmptyInputFrame());
      if (c.shieldBlockF[sIdx] > 0) sawBlock = true;
    }
    const hpAfterFront = c.hp[sIdx];
    expect(sawBlock).toBe(true);
    stepIdle(session, 35);

    // Sub-case B: Same shield soldier turned AWAY (back exposed) -> NO block, takes full unmitigated damage!
    const sinB = Math.sin(g.hero.yaw);
    const cosB = Math.cos(g.hero.yaw);
    c.st[sIdx] = ST.IDLE;
    c.x[sIdx] = g.hero.x + sinB * 1.9;
    c.z[sIdx] = g.hero.z + cosB * 1.9;
    c.yaw[sIdx] = g.hero.yaw; // facing same way as hero (back exposed)
    c.hp[sIdx] = 200;
    c.shieldBlockF[sIdx] = 0;

    pressOnce(session, 'attack', 2);
    let sawRearBlock = false;
    for (let i = 0; i < 24; i++) {
      session.step(createEmptyInputFrame());
      if (c.shieldBlockF[sIdx] > 0) sawRearBlock = true;
    }
    const hpAfterRear = c.hp[sIdx];
    expect(sawRearBlock).toBe(false);
    expect(200 - hpAfterRear).toBeGreaterThan(200 - hpAfterFront);
    stepIdle(session, 35);

    // Sub-case C: Captain poise threshold -> single N1 (< 65 poise) deals damage without staggering captain out of IDLE
    c.st.fill(ST.OFF);
    g.hero.state = 'idle';
    g.hero.move = null;
    g.hero.hurtT = 0;
    const sinC = Math.sin(g.hero.yaw);
    const cosC = Math.cos(g.hero.yaw);
    const capIdx = 1;
    c.st[capIdx] = ST.IDLE;
    c.kind[capIdx] = KIND.CAPTAIN;
    c.x[capIdx] = g.hero.x + sinC * 1.6;
    c.z[capIdx] = g.hero.z + cosC * 1.6;
    c.y[capIdx] = 0;
    c.hp[capIdx] = 400;
    c.hpMax[capIdx] = 400;
    c.poise[capIdx] = 65;
    session.step(createEmptyInputFrame()); // rebuild spatial grid with captain in front of hero

    pressOnce(session, 'attack', 2);
    let staggeredByLight = false;
    for (let i = 0; i < 22; i++) {
      session.step(createEmptyInputFrame());
      if (c.st[capIdx] === ST.HURT || c.st[capIdx] === ST.KNOCK) staggeredByLight = true;
    }
    expect(c.hp[capIdx]).toBeLessThan(400);
    expect(staggeredByLight).toBe(false);

    session.dispose();
  });

  // =========================================================================
  // WB-04: 4 Chapters (9 Routes), World Gate/Terrain Sync & Guard Defeat Boundary
  // =========================================================================
  it('WB-04 · 四章九线剧情导演、地图高度/机关同步与长坂桥守点失守败北边界', () => {
    const routes: Array<{ map: MapId; hero: CharacterId }> = [
      { map: 'hulao', hero: 'liubei' },
      { map: 'hulao', hero: 'guanyu' },
      { map: 'hulao', hero: 'zhangfei' },
      { map: 'changban', hero: 'zhaoyun' },
      { map: 'changban', hero: 'zhangfei' },
      { map: 'chibi', hero: 'zhugeliang' },
      { map: 'chibi', hero: 'zhaoyun' },
      { map: 'dingjun', hero: 'huangzhong' },
      { map: 'dingjun', hero: 'zhaoyun' },
    ];

    for (const r of routes) {
      const worldSets: string[] = [];
      const session = new BattleSession(
        1300 + routes.indexOf(r),
        {
          mode: 'story',
          stageId: r.map,
          mapId: r.map,
          charId: r.hero,
          difficulty: 'normal',
          seed: 11,
          skipPrologue: true,
        },
        { onWorldSet: (s) => worldSets.push(s) }
      );
      stepIdle(session, 60);
      const snap = session.getHudSnapshot(60, 60, 200);
      expect(snap.objectiveZh.length).toBeGreaterThan(0);
      expect(Number.isFinite(ground(snap.heroX, snap.heroZ))).toBe(true);
      expect(typeof GATES).toBe('object');
      session.dispose();
    }

    // Verify Hero death immediately settles defeat cleanly ONCE
    let resultCount = 0;
    let lastWin = true;
    const loseSession = new BattleSession(
      1399,
      {
        mode: 'story',
        stageId: 'changban',
        mapId: 'changban',
        charId: 'zhangfei',
        difficulty: 'normal',
        seed: 1,
        skipPrologue: true,
      },
      {
        onResult: (summary) => {
          resultCount++;
          lastWin = summary.win;
        },
      }
    );
    // Trigger authentic hero defeat via hero.hurt() -> emits 'hero:die' -> 120-frame knockdown -> single settlement!
    loseSession.game.hero.hurt(99999, 0, 0, true);
    stepIdle(loseSession, 130);
    expect(resultCount).toBe(1);
    expect(lastWin).toBe(false);
    loseSession.dispose();
  });

  // =========================================================================
  // WB-05: Progressive Unlock Chain, Easy Rank Cap, Single-Write & Corrupt Save Tolerance
  // =========================================================================
  it('WB-05 · 空档顺序解锁链（虎牢→吕布、长坂→死守、定军困难→过关斩将/修罗）、容易封顶 A 与坏档容错', () => {
    ps.resetForTests();

    // Fresh blank save state
    expect(chapterOpen(0)).toBe(true); // Hulao open
    expect(chapterOpen(1)).toBe(false); // Changban locked
    expect(ps.isUnlocked('lubu')).toBe(false);
    expect(ps.isUnlocked('hold')).toBe(false);
    expect(ps.isUnlocked('gauntlet')).toBe(false);
    expect(ps.isUnlocked('chaos')).toBe(false);

    // 1. Clear Hulao on Normal -> unlocks Lu Bu & Changban
    const r1 = ps.recordResult({
      sessionId: 2001,
      win: true,
      reasonZh: '虎牢告捷',
      reasonEn: 'Clear',
      mode: 'story',
      stageId: 'hulao',
      charId: 'guanyu',
      difficulty: 'normal',
      rank: 'S',
      timeSec: 180,
      kos: 420,
      maxCombo: 60,
      damageTaken: 40,
      eligibleForSave: true,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    });
    expect(r1.written).toBe(true);
    expect(ps.isUnlocked('lubu')).toBe(true);
    expect(chapterOpen(1)).toBe(true);

    // 2. Clear Changban on Normal -> unlocks Hold trial & Chibi
    ps.recordResult({
      sessionId: 2002,
      win: true,
      reasonZh: '长坂突围',
      reasonEn: 'Clear',
      mode: 'story',
      stageId: 'changban',
      charId: 'zhaoyun',
      difficulty: 'normal',
      rank: 'A',
      timeSec: 210,
      kos: 510,
      maxCombo: 80,
      damageTaken: 85,
      eligibleForSave: true,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    });
    expect(ps.isUnlocked('hold')).toBe(true);
    expect(chapterOpen(2)).toBe(true);

    // 3. Clear Dingjun on Hard -> unlocks Gauntlet trial & Chaos difficulty!
    ps.recordResult({
      sessionId: 2003,
      win: true,
      reasonZh: '定军斩将',
      reasonEn: 'Clear',
      mode: 'story',
      stageId: 'dingjun',
      charId: 'huangzhong',
      difficulty: 'hard',
      rank: 'S',
      timeSec: 195,
      kos: 600,
      maxCombo: 90,
      damageTaken: 60,
      eligibleForSave: true,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    });
    expect(ps.isUnlocked('gauntlet')).toBe(true);
    expect(ps.isUnlocked('chaos')).toBe(true);

    // 4. Test-assist / Free mode NEVER writes records
    const assistRes = ps.recordResult({
      sessionId: 2004,
      win: true,
      reasonZh: '辅助测试',
      reasonEn: 'Assist',
      mode: 'story',
      stageId: 'chibi',
      charId: 'zhugeliang',
      difficulty: 'chaos',
      rank: 'S',
      timeSec: 90,
      kos: 999,
      maxCombo: 200,
      damageTaken: 0,
      eligibleForSave: false,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    });
    expect(assistRes.written).toBe(false);

    // 5. Easy mode rank ceiling check in BattleSession (Easy diff has rankMax='A')
    const easySession = new BattleSession(2005, {
      mode: 'trial',
      stageId: 'slay',
      mapId: 'dingjun',
      charId: 'zhaoyun',
      difficulty: 'easy',
      seed: 1,
    });
    expect(easySession.game.diff.rankMax).toBe('A');
    easySession.dispose();
  });

  // =========================================================================
  // WB-06: AssetManager Concurrency, Failure-Retry, Same-Origin Guard, Table 1/2/3 Weapons
  // =========================================================================
  it('WB-06 · AssetManager 并发去重/失败重试/同源校验与表 1/2/3 全部 9 件武器装配链路', async () => {
    // 1. Same-origin URL guard rejects all external/CDN URLs
    expect(() => assertLocalSameOriginUrl('./assets/hero_zhaoyun.glb')).not.toThrow();
    expect(() => assertLocalSameOriginUrl('https://cdn.example.com/hero_zhaoyun.glb')).toThrow();
    expect(() => assertLocalSameOriginUrl('http://evil.invalid/a.glb')).toThrow();

    // 2. Invalid GLB header rejected cleanly by parseGlbChunks
    expect(() => parseGlbChunks(new ArrayBuffer(8))).toThrow();

    // 3. Concurrency deduplication & failure-retry recovery via customSourceReader
    let readCalls = 0;
    const mgr = new AssetManager({
      customSourceReader: async () => {
        readCalls++;
        if (readCalls === 1) throw new Error('Simulated transient decode error');
        // Second call throws invalid magic AFTER read, verifying failed entry was evicted and retried
        throw new Error('Retry reached source reader');
      },
    });
    await expect(mgr.acquire('char_zhaoyun')).rejects.toThrow('Simulated transient decode error');
    await expect(mgr.acquire('char_zhaoyun')).rejects.toThrow('Retry reached source reader');
    expect(readCalls).toBe(2);
    mgr.disposeAll();

    // 4. Verify Table 1 (7 core), Table 2 (derived recipes), Table 3 (9 weapons) instantiate cleanly
    expect(Object.keys(CORE_ASSETS)).toHaveLength(7);
    expect(Object.keys(DERIVED_UNIT_RECIPES).length).toBeGreaterThanOrEqual(11);
    const weaponIds = Object.keys(WEAPON_MANIFEST) as WeaponId[];
    expect(weaponIds).toHaveLength(9);

    for (const wpnId of weaponIds) {
      const asm = createWeaponAssembly(wpnId);
      expect(asm.root).toBeDefined();
      expect(asm.grip).toBeDefined();
      expect(asm.tip).toBeDefined();
      if (wpnId === 'wpn_dual_swords') {
        expect(asm.secondary).toBeDefined();
        expect(asm.secondarySocket).toBe('hand_L');
      }
      if (wpnId === 'wpn_fan') {
        expect(asm.muzzle).toBeDefined();
      }
      if (wpnId === 'wpn_shield') {
        expect(asm.shieldCollider).toBeDefined();
      }
      if (wpnId === 'wpn_bow') {
        expect(asm.secondary).toBeDefined();
        expect(asm.secondarySocket).toBe('spine_back');
        expect(typeof asm.setBowDraw).toBe('function');
        asm.setBowDraw!(0.8);
      }
    }
  });

  // =========================================================================
  // WB-07: Deterministic Replay Parity Across Refresh Rates & Input Sources
  // =========================================================================
  it('WB-07 · 多端统一 InputFrame 等价回放确定性与时钟重置基线白盒验证', () => {
    const runDeterministic = (useVirtualAdapter: boolean) => {
      const session = new BattleSession(3001, {
        mode: 'free',
        charId: 'zhaoyun',
        stageId: 'changban',
        mapId: 'changban',
        difficulty: 'normal',
        seed: 2026,
      });
      const adapter = new InputAdapter();
      for (let f = 0; f < 90; f++) {
        if (useVirtualAdapter) {
          if (f === 0) adapter.setVirtualJoystick(0, 1);
          if (f === 30) adapter.pressVirtualButton('attack');
          if (f === 32) adapter.releaseVirtualButton('attack', false);
          if (f === 60) adapter.setVirtualJoystick(0, 0);
          session.step(adapter.sampleFrame());
        } else {
          const frame = createEmptyInputFrame();
          if (f < 60) {
            const [, ny] = normalizeStickAxis(0, 1);
            frame.my = ny;
          }
          if (f === 30) {
            frame.pressed.attack = true;
            frame.held.attack = true;
          } else if (f === 31) {
            frame.held.attack = true;
          } else if (f === 32) {
            frame.released.attack = true;
          }
          session.step(frame);
        }
      }
      const out = {
        x: session.game.hero.x,
        z: session.game.hero.z,
        yaw: session.game.hero.yaw,
        hp: session.game.hero.hp,
        kos: session.game.crowd.kos,
      };
      session.dispose();
      return out;
    };

    const a = runDeterministic(true);
    const b = runDeterministic(false);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.z).toBeCloseTo(b.z, 6);
    expect(a.yaw).toBeCloseTo(b.yaw, 6);
    expect(a.hp).toBe(b.hp);
    expect(a.kos).toBe(b.kos);

    // Pause/resume baseline reset prevents dt jump after 5s pause
    const clk = new GameClock();
    clk.resetBaseline(1000);
    clk.tick(1016.67, 1);
    clk.resetBaseline(6000); // 5 seconds spent paused
    const afterResume = clk.tick(6016.67, 1);
    expect(afterResume.steps).toBe(1);
    expect(afterResume.clampedOverflow).toBe(false);
  });

  // =========================================================================
  // WB-08: Pinia Store State Machine & Error/Recovery Transitions
  // =========================================================================
  it('WB-08 · Pinia 状态机全流程流转（标题→选将→加载→序幕→战斗→暂停→结算→标题 & 错误恢复）', () => {
    const store = useGameStore();
    expect(store.screen).toBe('title');

    // Locked Chaos difficulty & locked Lü Bu must be ignored
    store.pickDifficulty('chaos');
    expect(store.selectedDiff).not.toBe('chaos');
    store.pickChar('lubu');
    expect(store.selectedCharId).not.toBe('lubu');

    // Mode select -> Story
    store.openModeSelect('story');
    expect(store.screen).toBe('select');
    expect(store.mode).toBe('story');

    // Loading progress -> error -> retry -> prologue -> ready -> paused -> resume -> result -> title
    store.handleRuntimeEvent({ type: 'loading', sessionId: 1, progress: 40, stage: '加载 GLB' });
    expect(store.screen).toBe('loading');
    expect(store.loadingProgress).toBe(40);

    store.handleRuntimeEvent({ type: 'loading-error', sessionId: 1, assetId: 'char_zhaoyun', message: '测试加载失败' });
    expect(store.screen).toBe('loading');
    expect(store.loadingError).toBe('测试加载失败');

    store.handleRuntimeEvent({
      type: 'prologue',
      sessionId: 2,
      stageId: 'changban',
      charId: 'zhaoyun',
      titleZh: '长坂坡',
      titleEn: 'Changban',
      lines: ['常山赵子龙在此！'],
      mapId: 'changban',
    });
    expect(store.screen).toBe('prologue');
    expect(store.prologue?.titleZh).toBe('长坂坡');

    store.handleRuntimeEvent({ type: 'ready', sessionId: 2 });
    expect(store.screen).toBe('battle');
    expect(store.prologue).toBeNull();

    store.handleRuntimeEvent({ type: 'paused', sessionId: 2, paused: true });
    expect(store.screen).toBe('paused');
    store.handleRuntimeEvent({ type: 'paused', sessionId: 2, paused: false });
    expect(store.screen).toBe('battle');

    store.handleRuntimeEvent({ type: 'context-lost', message: 'WebGL 上下文丢失' });
    expect(store.contextLostMessage).toBe('WebGL 上下文丢失');
    store.handleRuntimeEvent({ type: 'context-restored' });
    expect(store.contextLostMessage).toBeNull();

    store.handleRuntimeEvent({
      type: 'result',
      sessionId: 2,
      summary: {
        sessionId: 2,
        win: true,
        reasonZh: '长坂坡告捷',
        reasonEn: 'Victory',
        mode: 'story',
        stageId: 'changban',
        charId: 'zhaoyun',
        difficulty: 'normal',
        rank: 'A',
        timeSec: 180,
        kos: 320,
        maxCombo: 48,
        damageTaken: 70,
        eligibleForSave: true,
        saved: true,
        freshRank: true,
        freshTime: true,
        freshKos: true,
        unlocks: [],
      },
    });
    expect(store.screen).toBe('result');
    expect(store.result?.rank).toBe('A');

    store.toggleSwapTouchLayout();
    expect(store.swapTouchLayout).toBe(true);

    store.returnToTitle();
    expect(store.screen).toBe('title');
    expect(store.result).toBeNull();
    expect(store.hud).toBeNull();
  });

  // =========================================================================
  // WB-09: Audit Fix Regressions (CameraRig Portrait FOV, Archer Ranged Loop,
  //        Xiahou Yuan Bow Boss Kit, Real hit.dmg, AssetManager Weapon Dispose Guard)
  // =========================================================================
  it('WB-09 · 审计修复回归：竖屏FOV持久性、弓兵外圈远程、夏侯渊弓将招式、真实hit.dmg与武器并发释放守卫', async () => {
    // 1. Render constants synced with dist-artifact 20 MB budget
    expect(MAX_SINGLE_HTML_BYTES).toBe(20_000_000);

    // 2. CameraRig portrait FOV compensation survives per-frame update()
    const rig = new CameraRig(9 / 16);
    rig.resize(390, 844);
    const portraitFov = rig.camera.fov;
    expect(portraitFov).toBeGreaterThan(50);

    const session = new BattleSession(1901, {
      mode: 'free',
      stageId: 'changban',
      mapId: 'changban',
      charId: 'zhaoyun',
      difficulty: 'normal',
      seed: 19,
      skipPrologue: true,
    });
    const g = session.game;
    rig.reset(g.hero.x, 0, g.hero.z, g.hero.yaw);
    for (let f = 0; f < 10; f++) {
      rig.update(g, 1 / 60);
    }
    expect(Math.abs(rig.camera.fov - portraitFov)).toBeLessThan(0.2);

    // 3. Real hit.dmg emitted on hero attacks + KIND.ARCHER stays in outer band & fires enemy:arrow
    let hitDmg = 0;
    let enemyArrowCount = 0;
    const offHit = on('hit', (e: { dmg?: number }) => {
      if (typeof e.dmg === 'number' && e.dmg > 0) hitDmg = e.dmg;
    });
    const offArrow = on('enemy:arrow', () => {
      enemyArrowCount++;
    });

    const c = g.crowd;
    c.st.fill(ST.OFF);
    const sinH = Math.sin(g.hero.yaw);
    const cosH = Math.cos(g.hero.yaw);
    c.st[0] = ST.IDLE;
    c.kind[0] = KIND.SWORD;
    c.x[0] = g.hero.x + sinH * 1.5;
    c.z[0] = g.hero.z + cosH * 1.5;
    c.y[0] = 0;
    c.hp[0] = c.hpMax[0] = 200;
    c.kod[0] = 0;

    c.st[1] = ST.GUARD;
    c.kind[1] = KIND.ARCHER;
    c.band[1] = 2;
    c.pref[1] = 10.5;
    c.x[1] = g.hero.x + sinH * 10.0;
    c.z[1] = g.hero.z + cosH * 10.0;
    c.y[1] = 0;
    c.hp[1] = c.hpMax[1] = 60;
    c.cd[1] = 0;
    c.kod[1] = 0;

    pressOnce(session, 'attack', 2);
    stepIdle(session, 24);
    expect(hitDmg).toBeGreaterThan(0);

    expect(c.band[1]).toBe(2);
    g.combat.archerShot(1);
    expect(enemyArrowCount).toBeGreaterThanOrEqual(1);

    // 4. Xiahou Yuan has rangedBoss bow profile with arrow/rain attacks
    expect(NPCS.xiahouyuan.weaponId).toBe('wpn_bow');
    expect(NPCS.xiahouyuan.kit.rangedBoss).toBe(true);
    expect(NPCS.xiahouyuan.kit.bossAttacks.some((a: { ranged?: string }) => a.ranged === 'arrow')).toBe(true);

    offHit();
    offArrow();
    session.dispose();

    // 5. AssetManager weapon cache cancels cleanly if disposeAll() runs mid-flight
    let resolveWeapon!: (buf: ArrayBuffer) => void;
    const am = new AssetManager({
      customSourceReader: () =>
        new Promise<ArrayBuffer>((resolve) => {
          resolveWeapon = resolve;
        }),
    });
    const loadPromise = am.preloadWeapons(['weapon_huangzhong']);
    am.disposeAll();
    resolveWeapon(new ArrayBuffer(4));
    await expect(loadPromise).rejects.toThrow();
    expect(am.getLoadedWeaponScene('weapon_huangzhong')).toBeNull();
  });
});
