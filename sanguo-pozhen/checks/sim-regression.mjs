// 仿真层核心回归测试套件 — 仅从 ../src/game/sim/* 导入无头模拟模块
import assert from 'node:assert/strict';
import { clear, on } from '../src/game/sim/core/events.js';
import { rng } from '../src/game/sim/core/rng.js';
import { DIFFS } from '../src/game/sim/core/difficulty.js';
import { CHARS, CHAR_ORDER } from '../src/game/sim/chars/index.js';
import { NPCS } from '../src/game/sim/chars/npc/index.js';
import { createHero } from '../src/game/sim/hero/hero.js';
import { heroPose, POSE_SIZE } from '../src/game/sim/hero/pose.js';
import { createCrowd, ST, KIND } from '../src/game/sim/crowd/crowd.js';
import { armyPair, FREE_ARMY } from '../src/game/sim/crowd/armies.js';
import { createCombat } from '../src/game/sim/combat/combat.js';
import { createActors } from '../src/game/sim/actors/actors.js';
import { createPickups } from '../src/game/sim/actors/pickups.js';
import { createCamSim } from '../src/game/sim/camera/camSim.js';
import { createStory } from '../src/game/sim/story/index.js';
import { CHAPTERS, chapter as getChapter } from '../src/game/sim/story/chapters.js';
import { TRIALS } from '../src/game/sim/story/trials.js';
import { loadMap, spawnPoint, ground, clampWalk, setGate, GATES, zoneAt } from '../src/game/sim/world/map.js';
import { MAPS } from '../src/game/sim/world/maps/index.js';

function emptyInput() {
  return {
    mx: 0,
    my: 0,
    orbit: 0,
    tilt: 0,
    pressed: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
    held: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
    released: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
  };
}

function makeGame({ stageId = 'changban', charId = 'zhaoyun', diffId = 'normal', mode = 'story', seed = 1, table2Mechanics = false } = {}) {
  clear();
  rng.seed(seed);
  const chMod = mode === 'free' ? null : getChapter(stageId);
  const mapId = chMod?.CH.map || stageId;
  const mapDef = MAPS[mapId];
  assert.ok(mapDef, `Missing map ${mapId}`);
  loadMap(mapDef);
  const diff = DIFFS.find((d) => d.id === diffId) || DIFFS[1];
  const charEntry = CHARS[charId];
  const game = {
    frame: 0,
    dt: 1 / 60,
    hitstop: 0,
    freeze: 0,
    timeScale: 1,
    mode,
    diff,
    army: armyPair(chMod?.CH.army || FREE_ARMY),
    table2Mechanics,
  };
  game.cam = createCamSim();
  game.hero = createHero(game, charEntry);
  game.crowd = createCrowd(game, 300);
  game.actors = createActors(game);
  game.pickups = createPickups(game);
  game.combat = createCombat(game);
  game.musou = charEntry.kit.createMusou(game);
  game.story = createStory(game);

  const spawn = { ...spawnPoint(mode), ...(chMod?.CH?.start || {}) };
  game.hero.reset({ x: spawn.x, z: spawn.z, yaw: spawn.yaw ?? 0, char: charEntry });
  game.cam.reset(spawn.yaw ?? 0);
  game.crowd.reset();
  game.actors.reset();
  game.combat.reset();
  game.pickups.reset();
  game.musou.reset();
  game.story.reset({ mode, char: charId, ch: stageId });
  return game;
}

function stepGame(game, inp) {
  game.cam.step(game, inp);
  game.hero.step(inp);
  game.combat.step();
  game.crowd.step();
  game.actors.step();
  game.pickups.step();
  game.musou.step();
  game.story.step();
  game.frame++;
}

// 1. Verify all 7 playable characters & 4 named NPCs
console.log('[1/6] Checking 7 playable heroes & 4 named NPCs...');
assert.equal(CHAR_ORDER.length, 7);
const poseBuf = new Float32Array(POSE_SIZE);
for (const id of CHAR_ORDER) {
  const ch = CHARS[id];
  assert.ok(ch.kit, `Hero ${id} missing kit`);
  for (const mv of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'dash', 'jatk', 'jc']) {
    assert.ok(ch.kit.moves[mv], `Hero ${id} missing move ${mv}`);
    assert.ok(ch.kit.clips[mv], `Hero ${id} missing clip ${mv}`);
  }
  const g = makeGame({ stageId: 'dingjun', charId: id, mode: 'free', seed: 7 });
  heroPose(g.hero, poseBuf);
  assert.ok(Number.isFinite(poseBuf[0]), `Hero ${id} pose NaN`);
}
for (const npcId of ['caocao', 'xiahoudun', 'zhangliao', 'xiahouyuan']) {
  const npc = NPCS[npcId];
  assert.ok(npc?.kit?.bossAttacks?.length >= 1, `NPC ${npcId} missing bossAttacks`);
}
assert.equal(NPCS.caocao.kit.superArmor, true, 'Cao Cao must have Table 2 superArmor');
console.log('  PASS: 7 heroes + 4 NPCs validated');

// 2. Verify all 4 maps & Changban bridge terrain
console.log('[2/6] Checking 4 maps & Changban bridge walkability...');
for (const mapId of ['hulao', 'changban', 'chibi', 'dingjun']) {
  loadMap(MAPS[mapId]);
  const s = MAPS[mapId].spawn.story;
  assert.ok(Number.isFinite(ground(s.x, s.z)), `${mapId} ground NaN`);
  const z = zoneAt(s.x, s.z);
  assert.ok(z, `${mapId} spawn not in any zone`);
}
loadMap(MAPS.changban);
assert.ok(ground(0, -128) > 0.5, 'Changban bridge deck must be elevated above water');
const [bx, bz] = clampWalk(0, -128);
assert.ok(Math.abs(bx) < 0.1 && Math.abs(bz + 128) < 0.1, 'Changban bridge center must be walkable');
console.log('  PASS: 4 maps + Changban bridge verified');

// 3. Verify all 4 chapters x 9 routes + 3 trials initialization
console.log('[3/6] Checking 4 chapters (9 routes) & 3 trials...');
const routes = [];
for (const chMod of CHAPTERS) {
  for (const heroId of chMod.CH.heroes) {
    routes.push([chMod.CH.id, heroId]);
    let objSeen = false;
    const g = makeGame({ stageId: chMod.CH.id, charId: heroId, mode: 'story', seed: 42 });
    on('story:objective', () => { objSeen = true; });
    for (let f = 0; f < 120; f++) stepGame(g, emptyInput());
    assert.ok(objSeen, `Route ${chMod.CH.id}/${heroId} did not emit initial objective`);
  }
}
assert.equal(routes.length, 9, `Expected 9 story routes, got ${routes.length}`);
for (const trMod of TRIALS) {
  let objSeen = false;
  const g = makeGame({ stageId: trMod.CH.id, charId: 'zhaoyun', mode: 'trial', seed: 42 });
  on('story:objective', () => { objSeen = true; });
  for (let f = 0; f < 120; f++) stepGame(g, emptyInput());
  assert.ok(objSeen, `Trial ${trMod.CH.id} did not emit initial objective`);
}
console.log(`  PASS: All 9 story routes & 3 trials ran 120 ticks cleanly`);

// 4. Verify Zhao Yun N1->N2->C3 and N5->C6 combo chains
console.log('[4/6] Checking Zhao Yun N1->N2->C3 & N1..N5->C6 combos...');
{
  const g = makeGame({ stageId: 'changban', charId: 'zhaoyun', mode: 'free', seed: 10 });
  const hitMoves = new Set();
  const press = (key, frames = 1) => {
    for (let f = 0; f < frames; f++) {
      const inp = emptyInput();
      if (f === 0 && key) inp.pressed[key] = true;
      if (key) inp.held[key] = true;
      stepGame(g, inp);
      if (g.hero.move) hitMoves.add(g.hero.move);
    }
  };
  const wait = (frames) => {
    for (let f = 0; f < frames; f++) {
      stepGame(g, emptyInput());
      if (g.hero.move) hitMoves.add(g.hero.move);
    }
  };
  // Clear nearby enemies so hitstop doesn't shift timing on the empty-field combo test
  g.crowd.st.fill(ST.OFF);
  const waitUntil = (fn, maxF = 60) => {
    for (let f = 0; f < maxF; f++) {
      stepGame(g, emptyInput());
      if (g.hero.move) hitMoves.add(g.hero.move);
      if (fn()) return;
    }
  };
  press('attack', 1); waitUntil(() => g.hero.moveT >= 14);
  press('attack', 1); waitUntil(() => g.hero.move === 'n2');
  waitUntil(() => g.hero.moveT >= 12);
  press('charge', 1); waitUntil(() => g.hero.move === 'c3');
  assert.ok(hitMoves.has('n1') && hitMoves.has('n2') && hitMoves.has('c3'), `Expected n1/n2/c3, got ${[...hitMoves]}`);

  // Reset & test N1..N5->C6
  const g2 = makeGame({ stageId: 'changban', charId: 'zhaoyun', mode: 'free', seed: 10 });
  g2.crowd.st.fill(ST.OFF);
  const moves2 = new Set();
  const tapAndReach = (key, targetMove) => {
    const inp = emptyInput();
    inp.pressed[key] = true;
    inp.held[key] = true;
    stepGame(g2, inp);
    if (g2.hero.move) moves2.add(g2.hero.move);
    for (let f = 0; f < 60; f++) {
      stepGame(g2, emptyInput());
      if (g2.hero.move) moves2.add(g2.hero.move);
      if (g2.hero.move === targetMove && g2.hero.moveT >= 10) break;
    }
  };
  tapAndReach('attack', 'n1');
  tapAndReach('attack', 'n2');
  tapAndReach('attack', 'n3');
  tapAndReach('attack', 'n4');
  tapAndReach('attack', 'n5');
  tapAndReach('charge', 'c6');
  assert.ok(moves2.has('n5') && moves2.has('c6'), `Expected n5/c6, got ${[...moves2]}`);
}
console.log('  PASS: Zhao Yun C3 & C6 combo chains verified');

// 5. Verify Huang Zhong Slay bot parity (exact upstream input policy: 1,031 KO / 99s / 172 dmg / A)
console.log('[5/6] Checking Huang Zhong Slay Trial bot (baseline parity + Table 2 comparison)...');
function runSlayBot(table2Mechanics) {
  const g = makeGame({ stageId: 'slay', charId: 'huangzhong', diffId: 'normal', mode: 'trial', seed: 1, table2Mechanics });
  let end = null;
  let dmgTaken = 0;
  on('story:end', (e) => { end = e; });
  on('hero:hurt', (e) => { dmgTaken += e.dmg; });
  for (let i = 0; i < 15 * 60 * 60 && !end; i++) {
    const h = g.hero;
    const c = g.crowd;
    let target = null, nearest = Infinity;
    for (let j = 0; j < c.N; j++) {
      if (c.st[j] !== ST.OFF && c.st[j] !== ST.DEAD && c.hp[j] > 0 && c.y[j] < 2.4) {
        const d = Math.hypot(c.x[j] - h.x, c.z[j] - h.z);
        if (d < nearest) { nearest = d; target = { x: c.x[j], z: c.z[j] }; }
      }
    }
    let dx = target ? target.x - h.x : 0;
    let dz = target ? target.z - h.z : 0;
    const dist = Math.hypot(dx, dz);
    if (dist > 11) { dx /= dist; dz /= dist; }
    else dx = dz = 0;
    if (target) g.cam.yaw = Math.atan2(target.x - h.x, target.z - h.z);
    const press = nearest < 18 && g.frame % 5 === 0;
    if (target && (press || h.move)) {
      const l = Math.hypot(target.x - h.x, target.z - h.z) || 1;
      dx = (target.x - h.x) / l; dz = (target.z - h.z) / l;
    }
    const mx = -Math.cos(g.cam.yaw) * dx + Math.sin(g.cam.yaw) * dz;
    const my = Math.sin(g.cam.yaw) * dx + Math.cos(g.cam.yaw) * dz;
    h.step({
      mx, my,
      held: {},
      pressed: {
        jump: false,
        dodge: false,
        attack: press && h.move !== 'n5',
        charge: press && h.move === 'n5',
        musou: nearest < 13 && g.frame % 5 === 0 && g.musou.ready(),
      },
    });
    g.combat.step();
    c.step();
    g.actors.step();
    g.pickups.step();
    g.musou.step();
    g.story.step();
    g.frame++;
  }
  return { end, kos: end?.stats?.kos ?? g.hero.kos, time: Math.round(end?.stats?.time ?? g.frame / 60), dmg: end?.stats?.dmg ?? dmgTaken, rank: end?.stats?.rank };
}
{
  const base = runSlayBot(false);
  assert.ok(base.end?.win, `Baseline Huang Zhong Slay bot should win`);
  assert.equal(base.kos, 1031, `Baseline KO parity mismatch: expected 1031, got ${base.kos}`);
  assert.equal(base.time, 99, `Baseline time parity mismatch: expected 99, got ${base.time}`);
  assert.equal(base.dmg, 172, `Baseline dmg parity mismatch: expected 172, got ${base.dmg}`);
  assert.equal(base.rank, 'A', `Baseline rank parity mismatch: expected A, got ${base.rank}`);
  console.log(`  PASS (Baseline exact parity): KOs=${base.kos}, time=${base.time}s, dmg=${base.dmg}, rank=${base.rank}`);

  const t2 = runSlayBot(true);
  assert.ok(t2.end?.win, `Table 2 Huang Zhong Slay bot should also win`);
  console.log(`  PASS (Table 2 active):        KOs=${t2.kos}, time=${t2.time}s, dmg=${t2.dmg}, rank=${t2.rank}`);
}

// 6. Verify Table 2 derived behaviors: Shield frontal block + bash, Captain poise + sweep, Cao Cao super-armor
console.log('[6/6] Checking Table 2 derived combat mechanics...');
{
  const g = makeGame({ stageId: 'changban', charId: 'zhaoyun', mode: 'free', seed: 99, table2Mechanics: true });
  let shieldBlocks = 0;
  let shieldBashes = 0;
  let captainSweeps = 0;
  on('shield:block', () => { shieldBlocks++; });
  on('shield:bash', () => { shieldBashes++; });
  on('captain:sweep', () => { captainSweeps++; });

  // Place a shield soldier directly in front of hero facing hero
  const c = g.crowd;
  c.st.fill(ST.OFF);
  const si = 0;
  c.st[si] = ST.GUARD;
  c.kind[si] = KIND.SHIELD;
  c.type[si] = 0;
  c.x[si] = g.hero.x;
  c.z[si] = g.hero.z + 1.5;
  c.y[si] = 0;
  c.yaw[si] = Math.PI; // facing hero at -Z
  c.hp[si] = c.hpMax[si] = 60;
  c.kod[si] = 0;
  c.lastHit[si] = -1;

  // Place a captain beside him
  const ci = 1;
  c.st[ci] = ST.GUARD;
  c.kind[ci] = KIND.CAPTAIN;
  c.type[ci] = 0;
  c.x[ci] = g.hero.x + 1.4;
  c.z[ci] = g.hero.z + 1.4;
  c.y[ci] = 0;
  c.yaw[ci] = Math.PI;
  c.hp[ci] = c.hpMax[ci] = 120;
  c.poise[ci] = 65;
  c.kod[ci] = 0;
  c.lastHit[ci] = -1;

  // Light attack (N1) hits both frontally
  const inp = emptyInput();
  inp.pressed.attack = true;
  inp.held.attack = true;
  stepGame(g, inp);
  for (let f = 0; f < 16; f++) stepGame(g, emptyInput());
  assert.ok(shieldBlocks >= 1, `Expected shield frontal block >= 1, got ${shieldBlocks}`);
  assert.ok(c.st[ci] <= ST.ATTACK, 'Captain poise should resist first light hit without flinching');

  // Trigger shield bash & captain sweep directly (position in melee front reach)
  c.x[si] = g.hero.x;
  c.z[si] = g.hero.z + 1.2;
  c.yaw[si] = Math.PI;
  g.hero.iframes = 0;
  g.hero.state = 'idle';
  g.hero.move = null;
  g.combat.enemyStrike(si);
  assert.ok(shieldBashes === 1, `Expected shield bash event, got ${shieldBashes}`);
  assert.ok(g.hero.vz < -1.0, `Expected shield bash knockback velocity, got vz=${g.hero.vz}`);

  c.x[ci] = g.hero.x;
  c.z[ci] = g.hero.z + 1.5;
  c.yaw[ci] = Math.PI;
  g.hero.iframes = 0;
  g.hero.state = 'idle';
  g.hero.move = null;
  g.combat.enemyStrike(ci);
  assert.ok(captainSweeps === 1, `Expected captain sweep event, got ${captainSweeps}`);

  // Cao Cao superArmor check
  const cc = g.actors.spawn('caocao', { kit: 'caocao', role: 'boss', at: [g.hero.x, g.hero.z + 3] });
  const poise0 = cc.poise;
  g.actors.hurt(cc, 20, false, false);
  assert.equal(poise0 - cc.poise, 4, `Cao Cao superArmor should reduce light poise loss to 20% (4), got ${poise0 - cc.poise}`);
  assert.notEqual(cc.state, 'stagger', 'Cao Cao should not stagger from light hit');
}
console.log('  PASS: Table 2 shield block/bash, captain poise/sweep, Cao Cao super-armor verified');
console.log('\nALL SIMULATION REGRESSION CHECKS PASSED!');
