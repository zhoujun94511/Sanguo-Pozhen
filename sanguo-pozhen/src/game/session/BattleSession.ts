// Pure 60 Hz deterministic BattleSession (Node-runnable, zero DOM/Pinia/WebGL dependencies).
// Runs the 60 Hz Musou simulation kernel in a cleanly isolated per-battle instance.
import { collect, on, emit } from '../sim/core/events.js';
import { rng } from '../sim/core/rng.js';
import { DIFFS } from '../sim/core/difficulty.js';
import { CHARS } from '../sim/chars/index.js';
import { createHero } from '../sim/hero/hero.js';
import { createCrowd, ST } from '../sim/crowd/crowd.js';
import { armyPair, FREE_ARMY } from '../sim/crowd/armies.js';
import { createCombat } from '../sim/combat/combat.js';
import { createActors } from '../sim/actors/actors.js';
import { createPickups } from '../sim/actors/pickups.js';
import { createCamSim } from '../sim/camera/camSim.js';
import { createStory } from '../sim/story/index.js';
import { chapter as getChapter } from '../sim/story/chapters.js';
import { loadMap, spawnPoint, zoneAt } from '../sim/world/map.js';
import { MAPS } from '../sim/world/maps/index.js';
import { setSunAz } from '../sim/world/sky.js';
import { CROWD_GRUNT_SLOTS, FIXED_DT } from '../config/renderConstants';
import { progressStore } from './ProgressStore';
import { stageProgressText, tText } from '../i18n/i18n';
import {
  createEmptyInputFrame,
  type BattleResultSummary,
  type BattleStartRequest,
  type BossHudInfo,
  type CharacterId,
  type DialogueFactionId,
  type DialogueLine,
  type DifficultyId,
  type HudSnapshot,
  type InputFrame,
  type MapId,
  type MinimapZone,
  type StageId,
  type ThreatIndicator,
} from '../types/contracts';
import type { SimGameState } from '../types/simContracts';

const RANK_ORDER: Array<'S' | 'A' | 'B' | 'C'> = ['S', 'A', 'B', 'C'];

function resolveDialogueFaction(
  whoZh: string,
  speakerKey: string | undefined,
  side: string | undefined,
  stageId: StageId
): { factionId: DialogueFactionId; factionZh: string; factionEn: string } {
  if (speakerKey === 'lubu' || /吕布/.test(whoZh)) {
    return { factionId: 'lubu', factionZh: '吕', factionEn: 'LÜ' };
  }
  if (/华雄|李傕|郭汜|高顺|董卓/.test(whoZh)) {
    return { factionId: 'dong', factionZh: '董', factionEn: 'DONG' };
  }
  if (/周瑜|黄盖|鲁肃|孙权|丁奉|徐盛/.test(whoZh)) {
    return { factionId: 'wu', factionZh: '吴', factionEn: 'WU' };
  }
  if (/袁绍|袁术|公孙瓒/.test(whoZh)) {
    return { factionId: 'han', factionZh: '汉', factionEn: 'HAN' };
  }
  if (
    speakerKey === 'caocao' ||
    speakerKey === 'xiahoudun' ||
    speakerKey === 'xiahouyuan' ||
    speakerKey === 'zhangliao' ||
    /曹操|夏侯|张辽|张郃|许褚|徐晃|曹仁|曹洪|曹纯|于禁|毛玠|蔡和|杜袭|淳于导|晏明|钟縉|钟绅|曹军/.test(whoZh)
  ) {
    return { factionId: 'wei', factionZh: '魏', factionEn: 'WEI' };
  }
  if (
    speakerKey === 'liubei' ||
    speakerKey === 'guanyu' ||
    speakerKey === 'zhangfei' ||
    speakerKey === 'zhaoyun' ||
    speakerKey === 'zhugeliang' ||
    speakerKey === 'huangzhong' ||
    /刘备|关羽|张飞|赵云|诸葛亮|黄忠|法正|糜芳|糜竺|糜夫人|甘夫人|简雍|百姓/.test(whoZh)
  ) {
    return { factionId: 'shu', factionZh: '蜀', factionEn: 'SHU' };
  }
  if (side === 'wei') {
    return stageId === 'hulao'
      ? { factionId: 'dong', factionZh: '董', factionEn: 'DONG' }
      : { factionId: 'wei', factionZh: '魏', factionEn: 'WEI' };
  }
  return { factionId: 'shu', factionZh: '蜀', factionEn: 'SHU' };
}

export interface SimWorldSetEvent {
  name: string;
}

export class BattleSession {
  readonly sessionId: number;
  readonly request: BattleStartRequest;
  readonly mapId: MapId;
  readonly stageId: StageId;
  readonly charId: CharacterId;
  readonly difficulty: DifficultyId;

  readonly game: SimGameState;

  private disposed = false;
  private finished = false;
  private resultSummary: BattleResultSummary | null = null;
  private readonly stepInput: InputFrame = createEmptyInputFrame();
  private maxCombo = 0;
  private damageTaken = 0;
  private lastHurtFrame = -999;
  private lastDialogue: DialogueLine | null = null;
  private dialogueTimer = 0;
  private announcement: { zh: string; en: string } | null = null;
  private announcementTimer = 0;
  private objectiveZh = '';
  private objectiveEn = '';
  private lastBossHitFrame = -999;
  private lastClashFrame = -999;
  private lastClashX = 0;
  private lastClashZ = 0;
  private worldSetLog: string[] = [];
  private listeners: Array<() => void> = [];
  private zoneFoesBuf = new Int32Array(0);
  private zoneAlliesBuf = new Int32Array(0);
  private onResultCb?: (summary: BattleResultSummary) => void;
  private onWorldSetCb?: (name: string) => void;
  private onDialogueCb?: (line: DialogueLine | null) => void;

  constructor(
    sessionId: number,
    request: BattleStartRequest,
    callbacks?: {
      onResult?: (summary: BattleResultSummary) => void;
      onWorldSet?: (name: string) => void;
      onDialogue?: (line: DialogueLine | null) => void;
    }
  ) {
    this.sessionId = sessionId;
    this.request = request;
    this.charId = request.charId;
    this.stageId = request.stageId;
    this.difficulty = request.difficulty;
    this.onResultCb = callbacks?.onResult;
    this.onWorldSetCb = callbacks?.onWorldSet;
    this.onDialogueCb = callbacks?.onDialogue;

    const chMod = request.mode === 'free' ? null : getChapter(request.stageId);
    const resolvedMapId = (request.mapId || chMod?.CH.map || (request.stageId in MAPS ? request.stageId : 'changban')) as MapId;
    this.mapId = resolvedMapId;

    const seed = request.seed ?? 1337;
    rng.seed(seed);

    const mapDef = MAPS[this.mapId] || MAPS.changban;
    loadMap(mapDef);
    setSunAz(mapDef.sky?.sunAz ?? 0.314);

    const diffObj = DIFFS.find((d) => d.id === request.difficulty) || DIFFS[1];
    const charEntry = CHARS[request.charId] || CHARS.zhaoyun;
    const armySpec = chMod?.CH.army || FREE_ARMY;

    const game = {
      frame: 0,
      dt: FIXED_DT,
      hitstop: 0,
      freeze: 0,
      timeScale: 1,
      mode: request.mode,
      diff: diffObj,
      army: armyPair(armySpec),
      table2Mechanics: request.table2Mechanics !== false,
    } as unknown as SimGameState;

    // Collect every sim-internal event listener registered during subsystem creation
    // so dispose() cleanly unsubscribes ONLY this session without wiping external listeners.
    const [, unsubSim] = collect(() => {
      game.cam = createCamSim() as unknown as SimGameState['cam'];
      game.hero = createHero(game, charEntry) as unknown as SimGameState['hero'];
      game.crowd = createCrowd(game, CROWD_GRUNT_SLOTS) as unknown as SimGameState['crowd'];
      game.actors = createActors(game) as unknown as SimGameState['actors'];
      game.pickups = createPickups(game) as unknown as SimGameState['pickups'];
      game.combat = createCombat(game) as unknown as SimGameState['combat'];
      game.musou = charEntry.kit.createMusou(game) as unknown as SimGameState['musou'];
      game.story = createStory(game) as unknown as SimGameState['story'];
    });
    this.listeners.push(unsubSim);

    this.game = game;

    // Subscribe to sim events before starting scenario
    this.listeners.push(
      on('hero:hurt', (e: { dmg: number }) => {
        this.damageTaken += e.dmg || 0;
        this.lastHurtFrame = game.frame;
      }),
      on('hit', (e: { x: number; z: number; actor?: string; officer?: boolean }) => {
        this.lastClashFrame = game.frame;
        this.lastClashX = e.x;
        this.lastClashZ = e.z;
        if (e.actor || e.officer) {
          this.lastBossHitFrame = game.frame;
        }
      }),
      on(
        'story:say',
        (e: {
          speaker?: { zh?: string; en?: string };
          portrait?: string | { seal?: string };
          side?: string;
          zh?: string;
          en?: string;
          dur?: number;
        }) => {
          const heroChar = CHARS[this.charId];
          const isHeroSelf = !e.speaker?.zh && !e.speaker?.en;
          const whoZh = isHeroSelf ? heroChar?.name?.zh || this.charId : e.speaker?.zh || '';
          const whoEn = isHeroSelf ? heroChar?.name?.en || whoZh : e.speaker?.en || whoZh;
          const speakerKey = isHeroSelf
            ? this.charId
            : typeof e.portrait === 'string'
              ? e.portrait
              : undefined;
          const rawSeal =
            typeof e.portrait === 'object' && e.portrait?.seal
              ? e.portrait.seal
              : isHeroSelf
                ? heroChar?.seal?.slice(0, 1) || whoZh.slice(0, 1)
                : whoZh.slice(0, 1);
          const faction = resolveDialogueFaction(whoZh, speakerKey, e.side, this.stageId);
          this.lastDialogue = {
            who: whoZh,
            whoEn,
            zh: e.zh || '',
            en: e.en || '',
            speakerKey,
            seal: rawSeal || faction.factionZh,
            factionId: faction.factionId,
            factionZh: faction.factionZh,
            factionEn: faction.factionEn,
          };
          this.dialogueTimer = e.dur || 240;
          this.onDialogueCb?.(this.lastDialogue);
        }
      ),
      on('story:set', (e: { id?: string; name?: string }) => {
        const setId = e?.id || e?.name;
        if (setId) {
          this.worldSetLog.push(setId);
          this.onWorldSetCb?.(setId);
        }
      }),
      on('story:objective', (e: { zh?: string; en?: string }) => {
        this.objectiveZh = e?.zh || '';
        this.objectiveEn = e?.en || '';
      }),
      on('story:banner', (e: { html?: string; zh?: string; en?: string; dur?: number }) => {
        const plainZh = (e.zh || e.html || '').replace(/<[^>]+>/g, '');
        this.announcement = { zh: plainZh, en: e.en || '' };
        this.announcementTimer = e.dur || 180;
      }),
      on('crowd:wave', () => {
        this.announcement = { zh: '敌军援军杀到！', en: 'Enemy reinforcements arrived!' };
        this.announcementTimer = 120;
      }),
      on(
        'story:end',
        (e: {
          win: boolean;
          reason?: { zh?: string; en?: string } | null;
          stats?: { kos?: number; time?: number; rank?: string; maxChain?: number; dmg?: number };
        }) => {
          this.handleStoryEnd(e);
        }
      ),
      on('hero:down', () => {
        if (!this.finished && game.mode === 'free') return;
        if (!this.finished && !game.story.active) {
          this.handleStoryEnd({ win: false, reason: { zh: '武将阵亡', en: 'Officer defeated' } });
        }
      })
    );

    // Initialize battle scenario
    this.initBattle(chMod, charEntry);
  }

  private initBattle(
    chMod: { CH?: { start?: { x?: number; z?: number; yaw?: number; tilt?: number } } & Record<string, unknown> } | null,
    charEntry: Record<string, unknown>
  ): void {
    const g = this.game;
    const baseSpawn = spawnPoint(this.request.mode);
    const spawn = { ...baseSpawn, ...(chMod?.CH?.start || {}) };
    g.hero.reset({ x: spawn.x, z: spawn.z, yaw: spawn.yaw ?? 0, char: charEntry });
    g.cam.reset(spawn.yaw ?? 0);
    if (spawn.tilt) g.cam.tilt = spawn.tilt;
    g.crowd.reset();
    g.actors.reset();
    g.combat.reset();
    g.pickups.reset();
    g.musou.reset();
    g.story.reset({ mode: this.request.mode, char: this.charId, ch: this.stageId });

    emit('scenario', { mode: this.request.mode, ch: this.request.mode === 'free' ? undefined : this.stageId, map: this.mapId, char: this.charId });
  }

  private computeRank(win: boolean, rawRank?: string): 'S' | 'A' | 'B' | 'C' | null {
    if (!win || this.request.mode === 'free') return null;
    const base = (rawRank && RANK_ORDER.includes(rawRank as 'S' | 'A' | 'B' | 'C') ? rawRank : 'B') as 'S' | 'A' | 'B' | 'C';
    const maxAllowed = (this.game.diff.rankMax || 'S') as 'S' | 'A' | 'B' | 'C';
    const maxIdx = RANK_ORDER.indexOf(maxAllowed);
    const curIdx = RANK_ORDER.indexOf(base);
    return RANK_ORDER[Math.max(curIdx, maxIdx)];
  }

  private handleStoryEnd(e: {
    win: boolean;
    reason?: { zh?: string; en?: string } | null;
    stats?: { kos?: number; time?: number; rank?: string; maxChain?: number; dmg?: number };
  }): void {
    if (this.finished || this.disposed) return;
    this.finished = true;
    const g = this.game;
    const timeSec = typeof e.stats?.time === 'number' ? e.stats.time : g.frame * FIXED_DT;
    const kos = typeof e.stats?.kos === 'number' ? e.stats.kos : g.hero.kos;
    const rank = this.computeRank(!!e.win, e.stats?.rank);
    const eligible = !!e.win && this.request.mode !== 'free' && !this.request.isTestAssist;

    const summary: BattleResultSummary = {
      sessionId: this.sessionId,
      win: !!e.win,
      reasonZh: e.reason?.zh || (e.win ? '大获全胜！' : '败阵撤退'),
      reasonEn: e.reason?.en || (e.win ? 'Victory!' : 'Defeat'),
      mode: this.request.mode,
      stageId: this.stageId,
      charId: this.charId,
      difficulty: this.difficulty,
      rank,
      timeSec,
      kos,
      maxCombo: Math.max(this.maxCombo, e.stats?.maxChain ?? 0),
      damageTaken: Math.max(this.damageTaken, e.stats?.dmg ?? 0),
      eligibleForSave: eligible,
      saved: false,
      freshRank: false,
      freshTime: false,
      freshKos: false,
      unlocks: [],
    };

    if (!this.request.isTestAssist && this.request.mode !== 'free') {
      progressStore.recordAttempt(summary);
    }

    if (eligible) {
      const saveRes = progressStore.recordResult(summary);
      summary.saved = saveRes.written;
      summary.freshRank = saveRes.freshRank;
      summary.freshTime = saveRes.freshTime;
      summary.freshKos = saveRes.freshKos;
      summary.unlocks = saveRes.unlocks;
    }

    this.resultSummary = summary;
    this.onResultCb?.(summary);
  }

  /** Advance one fixed 60 Hz simulation step with a normalized InputFrame (zero heap allocations). */
  step(input: InputFrame): void {
    if (this.disposed) return;
    const g = this.game;
    // Reuse pre-allocated scratch input so camSim rotation doesn't mutate caller's frame object
    const inp = this.stepInput;
    inp.mx = input.mx;
    inp.my = input.my;
    inp.orbit = input.orbit;
    inp.tilt = input.tilt;
    inp.pressed = input.pressed;
    inp.held = input.held;
    inp.released = input.released;

    // Exact voxel-musou fixed-step order: cam -> hero -> combat -> crowd -> actors -> pickups -> musou -> story -> frame++
    g.cam.step(g, inp);
    g.hero.step(inp);
    g.combat.step();
    g.crowd.step();
    g.actors.step();
    g.pickups.step();
    g.musou.step();
    g.story.step();
    g.frame++;

    if (g.hero.combo > this.maxCombo) this.maxCombo = g.hero.combo;
    if (this.dialogueTimer > 0 && --this.dialogueTimer === 0) {
      this.lastDialogue = null;
      this.onDialogueCb?.(null);
    }
    if (this.announcementTimer > 0 && --this.announcementTimer === 0) {
      this.announcement = null;
    }
  }

  isFinished(): boolean {
    return this.finished;
  }

  getResult(): BattleResultSummary | null {
    return this.resultSummary;
  }

  getWorldSetLog(): readonly string[] {
    return this.worldSetLog;
  }

  /** Extract a serializable HUD snapshot (safe for Pinia reactive state). */
  getHudSnapshot(fps = 60, drawCalls = 0, visibleFoes = 0): HudSnapshot {
    const g = this.game;
    const h = g.hero;
    const c = g.crowd;
    const st = g.story;

    let aliveFoes = 0;
    for (let i = 0; i < c.N; i++) {
      if (c.st[i] !== ST.OFF && c.st[i] !== ST.DEAD) aliveFoes++;
    }
    let aliveAllies = 0;
    for (let i = c.N; i < c.T; i++) {
      if (c.st[i] !== ST.OFF && c.st[i] !== ST.DEAD) aliveAllies++;
    }

    // Active enemy warnings & God-of-War directional off-screen threat indicators relative to camera yaw
    let enemyWarning = false;
    const threats: ThreatIndicator[] = [];
    const camYaw = g.cam.yaw as number;
    const pushThreat = (ex: number, ez: number, severity: 'yellow' | 'red') => {
      if (threats.length >= 4) return;
      const dx = ex - h.x;
      const dz = ez - h.z;
      const worldAng = Math.atan2(dx, dz);
      const relRad = Math.atan2(Math.sin(worldAng - camYaw), Math.cos(worldAng - camYaw));
      // Positive angleDeg = clockwise right from camera forward (0° top, +90° right, 180° behind)
      const angleDeg = Math.round((-relRad * 180) / Math.PI);
      threats.push({
        angleDeg,
        severity,
        offscreen: Math.abs(angleDeg) > 42,
      });
    };

    for (let i = 0; i < c.N; i++) {
      if (c.st[i] === ST.ATTACK && c.wind[i] && !c.feint[i]) {
        const dx = c.x[i] - h.x;
        const dz = c.z[i] - h.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < 81) {
          if (d2 < 49) enemyWarning = true;
          const isHeavy = c.type[i] === 1 || !!c.boss[i];
          pushThreat(c.x[i], c.z[i], isHeavy ? 'red' : 'yellow');
        }
      }
    }

    // Nearest / primary boss HUD info (engaged = within 26m or damaged within last 3 seconds)
    let boss: BossHudInfo | null = null;
    let bossPos: [number, number] | null = null;
    for (const a of g.actors.list) {
      if (!g.actors.foe(a)) continue;
      const warn = a.state === 'attack' && !!a.atk && a.atk.t <= a.atk.w;
      if (warn) {
        enemyWarning = true;
        pushThreat(a.x, a.z, 'red');
      }
      const dx = a.x - h.x;
      const dz = a.z - h.z;
      const engaged = dx * dx + dz * dz < 26 * 26 || g.frame - this.lastBossHitFrame <= 180 || warn;
      boss = {
        key: a.key,
        nameZh: a.name?.zh || tText('zh', 'bossSealOfficer'),
        nameEn: a.name?.en || 'BOSS',
        seal: a.seal || tText('zh', 'bossSealShort'),
        sealEn: a.name?.en ? a.name.en.slice(0, 3).toUpperCase() : tText('en', 'bossSealShort'),
        hp: Math.max(0, Math.round(a.hp)),
        hpMax: Math.max(1, Math.round(a.hpMax)),
        poiseRatio: Math.max(0, Math.min(1, a.poise / Math.max(1, a.poiseMax))),
        warning: warn,
        engaged,
      };
      bossPos = [a.x, a.z];
      break;
    }

    if (!boss) {
      // Fallback to nearest named crowd boss/officer within 22m
      let bestDist = 22 * 22;
      let bestIdx = -1;
      for (let i = c.grunts; i < c.N; i++) {
        if (c.st[i] === ST.OFF || c.st[i] === ST.DEAD || !c.offName[i - c.grunts]) continue;
        const dx = c.x[i] - h.x;
        const dz = c.z[i] - h.z;
        const d2 = dx * dx + dz * dz;
        if (c.boss[i] || d2 < bestDist) {
          bestDist = c.boss[i] ? -1 : d2;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const nm = c.offName[bestIdx - c.grunts];
        const dx = c.x[bestIdx] - h.x;
        const dz = c.z[bestIdx] - h.z;
        const warn = c.st[bestIdx] === ST.ATTACK && !!c.wind[bestIdx];
        const engaged = dx * dx + dz * dz < 22 * 22 || g.frame - this.lastBossHitFrame <= 180 || warn;
        boss = {
          key: `officer_${bestIdx}`,
          nameZh: nm?.zh || tText('zh', 'bossSealOfficer'),
          nameEn: nm?.en || 'OFFICER',
          seal: c.boss[bestIdx] ? tText('zh', 'bossSealGeneral') : tText('zh', 'bossSealOfficer'),
          sealEn: c.boss[bestIdx] ? tText('en', 'bossSealGeneral') : tText('en', 'bossSealOfficer'),
          hp: Math.max(0, Math.round(c.hp[bestIdx])),
          hpMax: Math.max(1, Math.round(c.hpMax[bestIdx])),
          poiseRatio: 1,
          warning: warn,
          engaged,
        };
        bossPos = [c.x[bestIdx], c.z[bestIdx]];
      }
    }

    // Tactical minimap bases/zones with live ally vs foe occupancy (single pass, reused buffers)
    const mapDef = MAPS[this.mapId] || MAPS.changban;
    const zones = mapDef.zones || [];
    const znCount = zones.length;
    if (this.zoneFoesBuf.length < znCount) {
      this.zoneFoesBuf = new Int32Array(znCount);
      this.zoneAlliesBuf = new Int32Array(znCount);
    }
    const zoneFoes = this.zoneFoesBuf;
    const zoneAllies = this.zoneAlliesBuf;
    for (let zi = 0; zi < znCount; zi++) {
      zoneFoes[zi] = 0;
      zoneAllies[zi] = 0;
    }
    if (znCount > 0) {
      for (let i = 0; i < c.T; i++) {
        const stI = c.st[i];
        if (stI === ST.OFF || stI === ST.DEAD) continue;
        const sx = c.x[i];
        const sz = c.z[i];
        const isFoe = i < c.N;
        for (let zi = 0; zi < znCount; zi++) {
          const zn = zones[zi];
          const dx = sx - zn.x;
          const dz = sz - zn.z;
          if (dx * dx + dz * dz < 900) {
            if (isFoe) zoneFoes[zi]++;
            else zoneAllies[zi]++;
          }
        }
      }
    }
    const minimapZones: MinimapZone[] = new Array(znCount);
    for (let zi = 0; zi < znCount; zi++) {
      const zn = zones[zi];
      const localFoes = zoneFoes[zi];
      let localAllies = zoneAllies[zi];
      const heroNear = (h.x - zn.x) * (h.x - zn.x) + (h.z - zn.z) * (h.z - zn.z) < 900;
      if (heroNear) localAllies += 3;
      const owner: MinimapZone['owner'] =
        localFoes > 0 && localAllies > 0 ? 'contested' : localAllies > localFoes ? 'ally' : 'foe';
      minimapZones[zi] = { id: zn.id, x: zn.x, z: zn.z, owner };
    }
    const clashPoint: [number, number] | null =
      g.frame - this.lastClashFrame <= 150 ? [this.lastClashX, this.lastClashZ] : null;

    const z = zoneAt(h.x, h.z);
    const guardInfo = st.defend
      ? {
          labelZh: st.defend.name?.zh || '守卫目标',
          labelEn: st.defend.name?.en || 'Guard',
          hp: Math.max(0, Math.round(st.defend.f * 100)),
          hpMax: 100,
        }
      : null;

    const aimShot = g.musou.aimShot?.() ?? null;
    const aimActive = !!(g.musou.aim?.active || aimShot);
    const aimCharge = g.musou.aim?.active
      ? Math.max(0, Math.min(1, Number(g.musou.aim.d ?? 0)))
      : typeof g.musou.aimCharge === 'function'
        ? g.musou.aimCharge()
        : aimShot
          ? 1
          : 0;

    const objectiveProgress = stageProgressText(
      'zh',
      this.request.mode,
      this.stageId,
      h.kos,
      typeof st.timer === 'number' ? st.timer : null
    );

    const charEntry = CHARS[this.charId];
    const musouActive = h.state === 'musou';
    const musouCutIn =
      musouActive && (g.musou.t ?? 0) < 50
        ? {
            active: true,
            sub: charEntry.kit.look?.cut?.sub || charEntry.title.zh,
            subEn: charEntry.title.en,
            seal: charEntry.kit.look?.cut?.seal || charEntry.seal,
            nameZh: charEntry.musou.zh,
            nameEn: charEntry.musou.en,
            copy: (charEntry.lines.copy as [string, string]) || [
              tText('zh', 'musouCopyFallback1'),
              tText('zh', 'musouCopyFallback2'),
            ],
          }
        : null;

    return {
      sessionId: this.sessionId,
      frame: g.frame,
      timeSec: g.frame * FIXED_DT,
      timerLeftSec: typeof st.timer === 'number' ? Math.max(0, st.timer) : null,
      charId: this.charId,
      mode: this.request.mode,
      stageId: this.stageId,
      mapId: this.mapId,
      difficulty: this.difficulty,
      hp: Math.max(0, Math.round(h.hp)),
      hpMax: Math.max(1, Math.round(h.hpMax)),
      musou: Math.round(h.musou),
      musouMax: h.musouMax,
      musouReady: g.musou.ready(),
      musouActive,
      kos: h.kos,
      combo: h.combo,
      comboTimer: h.comboT,
      moveId: h.move ?? null,
      aiming: aimActive,
      aimCharge,
      heroX: h.x,
      heroZ: h.z,
      heroYaw: h.yaw,
      camYaw: g.cam.yaw,
      zoneZh: z?.name?.zh || '',
      zoneEn: z?.name?.en || '',
      objectiveZh: this.objectiveZh || (this.request.mode === 'free' ? '自由演武 · 演练招式与无双连段' : '击败敌军'),
      objectiveEn: this.objectiveEn || (this.request.mode === 'free' ? 'Free Practice · Master Combos & Musou' : 'Defeat the enemy'),
      objectiveProgress,
      targetPos: st.target ? [st.target.x, st.target.z] : null,
      boss,
      bossPos,
      hurtFlash: g.frame - this.lastHurtFrame <= 14,
      guardTarget: guardInfo,
      aliveFoes,
      aliveAllies,
      totalSlots: c.T,
      visibleFoes,
      dialogue: this.lastDialogue,
      announcement: this.announcement,
      musouCutIn,
      enemyWarning,
      threats,
      minimapZones,
      clashPoint,
      fps: Math.round(fps),
      drawCalls,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.listeners) off();
    this.listeners.length = 0;
  }
}
