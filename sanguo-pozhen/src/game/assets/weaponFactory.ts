// Table 3 Static Weapon & Prop Library: artist-authored GLB weapons (with seamless procedural fallback
// for headless unit tests & ultra-low-poly infantry spears/sabres/bows) and calibrated semantic sockets.
import * as THREE from 'three';
import type { WeaponGlbId, WeaponId } from '../types/contracts';
import { pbrTextures } from '../world/ProceduralPbrTextures';

export interface WeaponAssembly {
  weaponId: WeaponId;
  root: THREE.Group;
  /** Optional secondary attachment (e.g., Liu Bei left sword, Huang Zhong/Xiahou Yuan/Archer back quiver). */
  secondary?: THREE.Group;
  secondarySocket?: 'hand_L' | 'spine_back';
  /** True for two-handed polearms whose shaft aligns dynamically between primary and offhand palms. */
  twoHandedPolearm?: boolean;
  /** Approximate physical shaft reach behind grip (m) and forward to tip (m) for body anti-clip solver. */
  rearLength?: number;
  frontLength?: number;
  grip: THREE.Object3D;
  offhandGrip?: THREE.Object3D;
  tip: THREE.Object3D;
  muzzle?: THREE.Object3D;
  shieldCollider?: THREE.Box3;
  /** Dynamic bowstring draw update (0 = rest, 1 = full draw) for wpn_bow. */
  setBowDraw?: (draw01: number) => void;
}

type WeaponGlbProvider = (id: WeaponGlbId) => THREE.Group | null;
let weaponGlbProvider: WeaponGlbProvider | null = null;

/** Registered once by AssetManager so weaponFactory stays free of circular imports. */
export function setWeaponGlbProvider(provider: WeaponGlbProvider | null): void {
  weaponGlbProvider = provider;
}

function getWeaponGlbClone(
  id: WeaponGlbId,
  opts?: {
    tintHex?: number;
    tintStrength?: number;
    metalnessAdd?: number;
    roughnessAdd?: number;
  }
): THREE.Group | null {
  const tpl = weaponGlbProvider ? weaponGlbProvider(id) : null;
  if (!tpl) return null;
  const clone = tpl.clone(true);
  const tintColor = opts?.tintHex !== undefined ? new THREE.Color(opts.tintHex) : null;
  const tintStrength = opts?.tintStrength ?? 0.42;

  clone.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.sharedAsset = true;

    if (tintColor || opts?.metalnessAdd || opts?.roughnessAdd) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const clonedMats = mats.map((m) => {
        const c = m.clone();
        c.userData.clonedMaterial = true;
        if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = c as THREE.MeshStandardMaterial;
          if (tintColor) std.color.lerp(tintColor, tintStrength);
          if (opts?.metalnessAdd) std.metalness = Math.min(1, Math.max(0, std.metalness + opts.metalnessAdd));
          if (opts?.roughnessAdd) std.roughness = Math.min(1, Math.max(0.08, std.roughness + opts.roughnessAdd));
        }
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
    }
  });
  return clone;
}

/**
 * Wrap a horizontal (+X = tip, -X = butt) artist GLB weapon so its grip sits at (0,0,0)
 * and its blade/spearhead points cleanly along +Z (standard Table 3 weapon axis).
 */
function buildHorizontalGlbWeapon(
  glbId: WeaponGlbId,
  opts: {
    lengthX: number;
    scaleY?: number;
    scaleZ?: number;
    gripRawX: number;
    centerRawY: number;
    centerRawZ?: number;
    rollZ?: number;
    tintHex?: number;
    tintStrength?: number;
    metalnessAdd?: number;
    roughnessAdd?: number;
  }
): THREE.Group | null {
  const raw = getWeaponGlbClone(glbId, {
    tintHex: opts.tintHex,
    tintStrength: opts.tintStrength,
    metalnessAdd: opts.metalnessAdd,
    roughnessAdd: opts.roughnessAdd,
  });
  if (!raw) return null;
  const holder = new THREE.Group();
  const sy = opts.scaleY ?? opts.lengthX;
  const sz = opts.scaleZ ?? opts.lengthX;
  const cz = opts.centerRawZ ?? 0;
  // Center raw grip shaft centerline (X, Y, Z) at exact (0,0,0) BEFORE scaling & rotating +X -> +Z
  raw.position.set(-opts.gripRawX * opts.lengthX, -opts.centerRawY * sy, -cz * sz);
  raw.scale.set(opts.lengthX, sy, sz);
  const rotGrp = new THREE.Group();
  rotGrp.rotation.y = -Math.PI / 2;
  if (opts.rollZ) rotGrp.rotation.z = opts.rollZ;
  rotGrp.add(raw);
  holder.add(rotGrp);
  return holder;
}

// Shared PBR materials created lazily on first weapon build (avoids blocking cold-start FCP with 256x256 CPU PBR noise).
function buildWeaponMats() {
  const steelTex = pbrTextures.forgedSteel;
  const bronzeTex = pbrTextures.bronzeGold;
  const woodTex = pbrTextures.lacqueredWood;
  const timberTex = pbrTextures.timber;
  return {
    steel: new THREE.MeshStandardMaterial({
      color: 0xd4dde8,
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: steelTex.roughnessMap,
      metalness: 0.88,
      roughness: 0.34,
    }),
    brightEdge: new THREE.MeshStandardMaterial({
      color: 0xf2f7ff,
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: steelTex.roughnessMap,
      metalness: 0.94,
      roughness: 0.2,
    }),
    darkIron: new THREE.MeshStandardMaterial({
      color: 0x454c5a,
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: steelTex.roughnessMap,
      metalness: 0.78,
      roughness: 0.44,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xe6be5c,
      map: bronzeTex.map,
      normalMap: bronzeTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: bronzeTex.roughnessMap,
      metalness: 0.86,
      roughness: 0.3,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xa67e42,
      map: bronzeTex.map,
      normalMap: bronzeTex.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: bronzeTex.roughnessMap,
      metalness: 0.74,
      roughness: 0.42,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x6c462c,
      map: woodTex.map,
      normalMap: woodTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: woodTex.roughnessMap,
      metalness: 0.08,
      roughness: 0.66,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      color: 0x3b2217,
      map: woodTex.map,
      normalMap: woodTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: woodTex.roughnessMap,
      metalness: 0.1,
      roughness: 0.62,
    }),
    redCord: new THREE.MeshStandardMaterial({ color: 0x922020, metalness: 0.06, roughness: 0.78 }),
    crimsonTassel: new THREE.MeshStandardMaterial({ color: 0xb81d1b, metalness: 0.06, roughness: 0.66 }),
    crimsonDarkTassel: new THREE.MeshStandardMaterial({ color: 0x7d1212, metalness: 0.04, roughness: 0.74 }),
    silverSilkTassel: new THREE.MeshStandardMaterial({ color: 0xd2d9e4, metalness: 0.12, roughness: 0.58 }),
    feather: new THREE.MeshStandardMaterial({ color: 0xf4f2ec, metalness: 0.02, roughness: 0.64 }),
    jade: new THREE.MeshStandardMaterial({ color: 0x38a678, metalness: 0.24, roughness: 0.32 }),
    bowString: new THREE.LineBasicMaterial({ color: 0xf2e8d0 }),
    shieldWood: new THREE.MeshStandardMaterial({
      color: 0x6a432a,
      map: timberTex.map,
      normalMap: timberTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: timberTex.roughnessMap,
      metalness: 0.14,
      roughness: 0.74,
    }),
  };
}

type WeaponMatMap = ReturnType<typeof buildWeaponMats>;
let _weaponMats: WeaponMatMap | null = null;
function getWeaponMats(): WeaponMatMap {
  if (!_weaponMats) _weaponMats = buildWeaponMats();
  return _weaponMats;
}

export function disposeWeaponSharedMaterials(): void {
  if (!_weaponMats) return;
  for (const mat of Object.values(_weaponMats)) {
    mat.dispose();
  }
  _weaponMats = null;
}

const MATS = new Proxy({} as WeaponMatMap, {
  get(_target, prop: keyof WeaponMatMap) {
    return getWeaponMats()[prop];
  },
});

function makeAnchor(name: string, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
}

/**
 * Authentic Chinese polearm silk tassel (红缨 / 流苏):
 * A cinched metallic collar ring with layered slender silk strands fanning cleanly backward
 * along the shaft — completely replacing the awkward hanging solid cone/cup geometry!
 */
function buildSilkenTassel(
  zCollar: number,
  ringMat: THREE.Material,
  strandMat: THREE.Material,
  accentMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(0, 0, zCollar);

  // Cinched gold/steel binding ring around shaft neck
  const knotRing = new THREE.Mesh(new THREE.TorusGeometry(0.024 * scale, 0.007 * scale, 6, 12), ringMat);
  grp.add(knotRing);

  // 8 slender layered silk strands flaring gracefully backward (-Z) around the shaft
  const strandCount = 8;
  for (let i = 0; i < strandCount; i++) {
    const ang = (i / strandCount) * Math.PI * 2;
    const isOuter = i % 2 === 0;
    const len = (isOuter ? 0.17 : 0.13) * scale;
    const flare = (isOuter ? 0.036 : 0.026) * scale;
    const strandGeo = new THREE.CylinderGeometry(0.004 * scale, 0.009 * scale, len, 5);
    strandGeo.rotateX(Math.PI / 2);
    const strand = new THREE.Mesh(strandGeo, isOuter ? strandMat : accentMat);
    const rx = Math.cos(ang);
    const ry = Math.sin(ang);
    // Slight downward gravity bias (-Y) while staying wrapped along the polearm shaft (-Z)
    strand.position.set(rx * flare * 0.72, ry * flare * 0.72 - 0.012 * scale, -len * 0.48);
    strand.rotation.y = -rx * 0.24;
    strand.rotation.x = ry * 0.24 + 0.16;
    grp.add(strand);
  }
  return grp;
}

function buildSwordMesh(heavy: boolean): THREE.Group {
  const g = new THREE.Group();
  const scaleW = heavy ? 1.32 : 1.0;
  const len = heavy ? 0.98 : 0.84;

  // Sculpted Han bronze/gold pommel ring + short silk knot
  const pommel = new THREE.Mesh(new THREE.TorusGeometry(0.022 * scaleW, 0.0075 * scaleW, 7, 14), MATS.gold);
  pommel.rotation.y = Math.PI / 2;
  pommel.position.set(0, 0, -0.145);
  g.add(pommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * scaleW, 0.016 * scaleW, 0.22, 10), MATS.redCord);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, -0.015);
  g.add(grip);

  // Sculpted Han winged cloud guard (云纹剑格)
  const guardCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.118 * scaleW, 0.032 * scaleW, 0.034),
    heavy ? MATS.bronze : MATS.gold
  );
  guardCore.position.set(0, 0, 0.1);
  g.add(guardCore);

  const guardRidge = new THREE.Mesh(
    new THREE.ConeGeometry(0.032 * scaleW, 0.048, 4),
    heavy ? MATS.bronze : MATS.gold
  );
  guardRidge.rotation.x = Math.PI / 2;
  guardRidge.scale.set(1.25, 0.55, 1.0);
  guardRidge.position.set(0, 0, 0.135);
  g.add(guardRidge);

  // Substantial 8-faceted ridged Han jian blade (transforms baked on BufferGeometry so length is NEVER squashed!)
  const bodyLen = len * 0.78;
  const tipLen = len * 0.22;
  const bladeBodyGeo = new THREE.CylinderGeometry(0.022 * scaleW, 0.03 * scaleW, bodyLen, 4);
  bladeBodyGeo.rotateY(Math.PI / 4);
  bladeBodyGeo.rotateX(Math.PI / 2);
  bladeBodyGeo.scale(1.15, 0.36, 1.0);
  const bladeBody = new THREE.Mesh(bladeBodyGeo, heavy ? MATS.darkIron : MATS.brightEdge);
  bladeBody.position.set(0, 0, 0.115 + bodyLen * 0.5);
  bladeBody.castShadow = true;
  g.add(bladeBody);

  const bladeTipGeo = new THREE.ConeGeometry(0.022 * scaleW, tipLen, 4);
  bladeTipGeo.rotateY(Math.PI / 4);
  bladeTipGeo.rotateX(Math.PI / 2);
  bladeTipGeo.scale(1.15, 0.36, 1.0);
  const bladeTip = new THREE.Mesh(bladeTipGeo, heavy ? MATS.darkIron : MATS.brightEdge);
  bladeTip.position.set(0, 0, 0.115 + bodyLen + tipLen * 0.5 - 0.002);
  bladeTip.castShadow = true;
  g.add(bladeTip);

  return g;
}

function buildGuandao(variant: 'default' | 'podao' | 'simplified' = 'default'): { mesh: THREE.Group; tipZ: number } {
  const g = new THREE.Group();
  const shaftLen = variant === 'simplified' ? 1.58 : 1.86;
  // Center shaft forward so rear grip (z=0) has ~0.58m rear counterbalance and ~1.28m forward reach
  const shaftCenterZ = 0.34;
  const collarZ = shaftCenterZ + shaftLen * 0.5;

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.021, shaftLen, 10),
    variant === 'podao' ? MATS.darkWood : MATS.wood
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, shaftCenterZ);
  shaft.castShadow = true;
  g.add(shaft);

  // Mid-shaft bronze grip bands for authentic craftsmanship
  const bandMat = variant === 'podao' ? MATS.darkIron : MATS.gold;
  for (const bz of [-0.04, 0.38]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 10), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0, bz);
    g.add(band);
  }

  const butt = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 8), bandMat);
  butt.rotation.x = -Math.PI / 2;
  butt.position.set(0, 0, shaftCenterZ - shaftLen * 0.5 - 0.06);
  g.add(butt);

  // Dragon-mouth collar (吞口)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.026, 0.14, 10), bandMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0, collarZ);
  g.add(collar);

  // Smooth curved crescent glaive blade with notched spine hook via ExtrudeGeometry
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.065, 0.04);
  shape.quadraticCurveTo(0.17, 0.34, 0.085, 0.69);
  shape.lineTo(-0.02, 0.84);
  shape.quadraticCurveTo(-0.08, 0.48, -0.04, 0.24);
  shape.lineTo(-0.075, 0.18);
  shape.lineTo(-0.042, 0.13);
  shape.lineTo(-0.04, 0.0);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bladeGeo.center();
  bladeGeo.rotateY(Math.PI / 2);
  bladeGeo.rotateX(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, variant === 'podao' ? MATS.darkIron : MATS.brightEdge);
  blade.position.set(0, 0.045, collarZ + 0.41);
  blade.castShadow = true;
  g.add(blade);

  if (variant !== 'simplified') {
    g.add(buildSilkenTassel(collarZ - 0.05, MATS.gold, MATS.crimsonTassel, MATS.crimsonDarkTassel, 1.0));
  }

  return { mesh: g, tipZ: collarZ + 0.83 };
}

function buildSpear(kind: 'silver' | 'snake', short = false): { mesh: THREE.Group; tipZ: number } {
  const g = new THREE.Group();
  const shaftLen = short ? 1.56 : 1.98;
  // Rear grip at z=0, forward offhand grip at z=+0.38 (+0.32 for short), leaving balanced counterbalance
  const shaftCenterZ = short ? 0.3 : 0.38;
  const collarZ = shaftCenterZ + shaftLen * 0.5;

  const shaftMat = kind === 'snake' ? MATS.darkWood : short ? MATS.darkWood : MATS.wood;
  const trimMat = kind === 'snake' ? MATS.bronze : short ? MATS.darkIron : MATS.steel;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, shaftLen, 10), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, shaftCenterZ);
  shaft.castShadow = true;
  g.add(shaft);

  // Subtle metallic binding rings along hero spear shaft
  if (!short) {
    for (const bz of [-0.02, 0.4, collarZ - 0.24]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.036, 10), trimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0, bz);
      g.add(ring);
    }
  }

  // Spear butt spike (鐏 / 枪尾锥)
  const butt = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.11, 8), trimMat);
  butt.rotation.x = -Math.PI / 2;
  butt.position.set(0, 0, shaftCenterZ - shaftLen * 0.5 - 0.045);
  g.add(butt);

  // Stepped collar ferrule (枪盘 / 吞口)
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.019, 0.11, 10), trimMat);
  ferrule.rotation.x = Math.PI / 2;
  ferrule.position.set(0, 0, collarZ);
  g.add(ferrule);

  const collarDisc = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12), kind === 'snake' ? MATS.gold : trimMat);
  collarDisc.position.set(0, 0, collarZ + 0.045);
  g.add(collarDisc);

  // Layered crimson silk tassel wrapped cleanly backward around the neck (ONLY on hero spears, never on basic infantry spears!)
  if (!short) {
    const tasselRing = kind === 'snake' ? MATS.gold : MATS.steel;
    g.add(buildSilkenTassel(collarZ - 0.05, tasselRing, MATS.crimsonTassel, MATS.crimsonDarkTassel, 0.96));
  }

  if (kind === 'snake') {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, collarZ + 0.03),
      new THREE.Vector3(0.048, 0, collarZ + 0.18),
      new THREE.Vector3(-0.048, 0, collarZ + 0.36),
      new THREE.Vector3(0.03, 0, collarZ + 0.54),
      new THREE.Vector3(0, 0, collarZ + 0.68),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.024, 6, false), MATS.brightEdge);
    tube.scale.set(1.22, 0.42, 1.0);
    tube.castShadow = true;
    g.add(tube);
    return { mesh: g, tipZ: collarZ + 0.68 };
  }

  // Leaf-shaped Chinese spearhead (柳叶枪刃) with sculpted fuller & dual dragon guard ears on hero lance
  const bladeLen = short ? 0.34 : 0.48;
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.042, bladeLen * 0.22, 0.028, bladeLen * 0.55);
  leafShape.quadraticCurveTo(0.014, bladeLen * 0.82, 0, bladeLen);
  leafShape.quadraticCurveTo(-0.014, bladeLen * 0.82, -0.028, bladeLen * 0.55);
  leafShape.quadraticCurveTo(-0.042, bladeLen * 0.22, 0, 0);
  leafShape.closePath();

  const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  leafGeo.center();
  leafGeo.rotateX(Math.PI / 2);
  const head = new THREE.Mesh(leafGeo, short ? MATS.steel : MATS.brightEdge);
  head.position.set(0, 0, collarZ + 0.045 + bladeLen * 0.5);
  head.castShadow = true;
  g.add(head);

  // Subtle forged central ridge spine & small swept wing-guards on Zhao Yun's Dragon-Heart Spear
  if (!short) {
    const ridgeGeo = new THREE.ConeGeometry(0.014, bladeLen * 0.92, 4);
    ridgeGeo.rotateX(Math.PI / 2);
    ridgeGeo.scale(0.65, 1.0, 1.0);
    const ridge = new THREE.Mesh(ridgeGeo, MATS.silverSilkTassel);
    ridge.position.set(0, 0, collarZ + 0.045 + bladeLen * 0.48);
    g.add(ridge);

    for (const sgn of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.1, 4), MATS.steel);
      wing.rotation.z = sgn * 0.92;
      wing.rotation.x = -0.35;
      wing.position.set(sgn * 0.045, 0, collarZ + 0.06);
      g.add(wing);
    }
  }

  return { mesh: g, tipZ: collarZ + 0.045 + bladeLen };
}

function buildHalberd(simplified = false): { mesh: THREE.Group; tipZ: number } {
  const g = new THREE.Group();
  const shaftLen = simplified ? 1.78 : 2.1;
  const shaftCenterZ = 0.38;
  const collarZ = shaftCenterZ + shaftLen * 0.5;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, shaftLen, 10), MATS.darkIron);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, shaftCenterZ);
  shaft.castShadow = true;
  g.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.14, 10), MATS.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0, collarZ);
  g.add(collar);

  const spikeLen = 0.54;
  const spikeGeo = new THREE.ConeGeometry(0.034, spikeLen, 4);
  spikeGeo.rotateX(Math.PI / 2);
  spikeGeo.scale(1.0, 0.4, 1.0);
  const spike = new THREE.Mesh(spikeGeo, MATS.brightEdge);
  spike.position.set(0, 0, collarZ + spikeLen * 0.5 + 0.04);
  spike.castShadow = true;
  g.add(spike);

  const crescentShape = new THREE.Shape();
  crescentShape.moveTo(0, -0.18);
  crescentShape.quadraticCurveTo(0.24, 0, 0.04, 0.22);
  crescentShape.quadraticCurveTo(0.11, 0, 0, -0.18);
  const crescentGeo = new THREE.ExtrudeGeometry(crescentShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  crescentGeo.center();
  crescentGeo.rotateY(Math.PI / 2);

  const sideL = new THREE.Mesh(crescentGeo, MATS.brightEdge);
  sideL.position.set(0, 0.12, collarZ + 0.08);
  g.add(sideL);

  if (!simplified) {
    const sideR = new THREE.Mesh(crescentGeo, MATS.brightEdge);
    sideR.rotation.z = Math.PI;
    sideR.position.set(0, -0.12, collarZ + 0.08);
    g.add(sideR);
  }

  g.add(buildSilkenTassel(collarZ - 0.06, MATS.gold, MATS.crimsonTassel, MATS.crimsonDarkTassel, 1.08));

  return { mesh: g, tipZ: collarZ + spikeLen + 0.04 };
}

function createFeatherPbrMaps(): { map: THREE.Texture | null; normalMap: THREE.Texture | null } {
  if (typeof document === 'undefined') {
    return { map: null, normalMap: null };
  }
  const w = 128;
  const h = 256;
  const cAlbedo = document.createElement('canvas');
  cAlbedo.width = w;
  cAlbedo.height = h;
  const ctx = cAlbedo.getContext('2d');
  if (ctx) {
    // Rich ivory-white root -> lustrous pearl-silver mid vane -> subtle ink-wash crane tip
    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#ded5c0');
    grad.addColorStop(0.2, '#f5f1e6');
    grad.addColorStop(0.75, '#eef3f8');
    grad.addColorStop(0.92, '#c8d2de');
    grad.addColorStop(1, '#586270');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine diagonal feather barbules radiating from central rachis spine
    for (let y = 0; y < h; y += 2) {
      const shade = 0.07 + 0.08 * Math.sin(y * 0.45);
      ctx.strokeStyle = `rgba(92, 102, 118, ${shade.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, y + 10);
      ctx.lineTo(0, y - 16);
      ctx.moveTo(w * 0.5, y + 10);
      ctx.lineTo(w, y - 16);
      ctx.stroke();
    }
    // Luminous ivory central quill rachis highlight
    const quillGrad = ctx.createLinearGradient(w * 0.44, 0, w * 0.56, 0);
    quillGrad.addColorStop(0, 'rgba(255,252,242,0)');
    quillGrad.addColorStop(0.5, 'rgba(255,252,244,0.85)');
    quillGrad.addColorStop(1, 'rgba(255,252,242,0)');
    ctx.fillStyle = quillGrad;
    ctx.fillRect(w * 0.44, 0, w * 0.12, h);
  }
  const map = new THREE.CanvasTexture(cAlbedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // Tangent-space normal map carving real diagonal feather barb ridges & central quill bevel
  const cNorm = document.createElement('canvas');
  cNorm.width = w;
  cNorm.height = h;
  const nctx = cNorm.getContext('2d');
  if (nctx) {
    const img = nctx.createImageData(w, h);
    const data = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 2 - 1;
        const side = u >= 0 ? 1 : -1;
        const diag = y * 0.55 - Math.abs(x - w * 0.5) * 0.42;
        const barbSlope = Math.cos(diag * 1.35) * 0.38;
        const arch = -u * 0.45;
        const quill = Math.abs(u) < 0.08 ? -u * 6.0 : 0;
        const nx = Math.max(-1, Math.min(1, arch + barbSlope * side * 0.45 + quill));
        const ny = Math.max(-1, Math.min(1, barbSlope * 0.65));
        const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
        const p = (y * w + x) * 4;
        data[p] = Math.round((nx * 0.5 + 0.5) * 255);
        data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        data[p + 3] = 255;
      }
    }
    nctx.putImageData(img, 0, 0);
  }
  const normalMap = new THREE.CanvasTexture(cNorm);
  normalMap.anisotropy = 8;
  return { map, normalMap };
}

let _featherMatCache: THREE.MeshStandardMaterial | null = null;
function getCraneFeatherMaterial(): THREE.MeshStandardMaterial {
  if (!_featherMatCache) {
    const { map, normalMap } = createFeatherPbrMaps();
    _featherMatCache = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughness: 0.46,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
  }
  return _featherMatCache;
}

/**
 * Authentic Zhuge Liang White-Crane Feather Fan (卧龙白鹤羽扇):
 * Carved rosewood handle with gilded collars & silk jade tassel + sculpted bronze-gold cloud clasp +
 * 13 layered, organically curved 3D crane plumes with PBR barbule normal maps & ivory quill shafts!
 */
function buildFan(): THREE.Group {
  const g = new THREE.Group();

  // 1. Carved rosewood handle + gilded binding rings + crimson silk pendant tassel at pommel
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.24, 10), MATS.darkWood);
  handle.position.set(0, -0.01, 0);
  handle.castShadow = true;
  g.add(handle);

  for (const ry of [-0.115, -0.04, 0.085]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0042, 7, 14), MATS.gold);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, ry, 0);
    g.add(collar);
  }

  // Hanging jade bead + crimson silk tassel dangling gracefully below handle base
  const jadeDrop = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 1), MATS.jade);
  jadeDrop.position.set(0, -0.145, 0);
  g.add(jadeDrop);
  for (let s = 0; s < 5; s++) {
    const ang = (s / 5) * Math.PI * 2;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0055, 0.11, 5), s % 2 === 0 ? MATS.crimsonTassel : MATS.crimsonDarkTassel);
    strand.position.set(Math.cos(ang) * 0.009, -0.205, Math.sin(ang) * 0.009);
    strand.rotation.z = -Math.cos(ang) * 0.09;
    strand.rotation.x = Math.sin(ang) * 0.09;
    g.add(strand);
  }

  // 2. Sculpted gilded fan clasp (云纹金托) & inlaid emerald-jade medallion
  const claspShape = new THREE.Shape();
  claspShape.moveTo(-0.022, 0);
  claspShape.quadraticCurveTo(-0.078, 0.032, -0.096, 0.078);
  claspShape.quadraticCurveTo(0, 0.115, 0.096, 0.078);
  claspShape.quadraticCurveTo(0.078, 0.032, 0.022, 0);
  claspShape.closePath();
  const claspGeo = new THREE.ExtrudeGeometry(claspShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  claspGeo.center();
  const clasp = new THREE.Mesh(claspGeo, MATS.gold);
  clasp.position.set(0, 0.125, 0);
  clasp.castShadow = true;
  g.add(clasp);

  const jadeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.028, 12), MATS.jade);
  jadeCore.rotation.x = Math.PI / 2;
  jadeCore.position.set(0, 0.122, 0);
  g.add(jadeCore);

  // 3. Build organically curved 3D crane-plume ExtrudeGeometry with real arched feather profile
  const plumeShape = new THREE.Shape();
  plumeShape.moveTo(0, 0);
  plumeShape.bezierCurveTo(-0.018, 0.08, -0.044, 0.22, -0.032, 0.34);
  plumeShape.quadraticCurveTo(-0.016, 0.41, 0, 0.43);
  plumeShape.quadraticCurveTo(0.016, 0.41, 0.032, 0.34);
  plumeShape.bezierCurveTo(0.044, 0.22, 0.018, 0.08, 0, 0);
  const plumeGeo = new THREE.ExtrudeGeometry(plumeShape, {
    depth: 0.005,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 2,
    curveSegments: 10,
  });
  // Normalize UVs [0..1] across feather vane and apply gentle graceful Z-camber along its length
  const pPos = plumeGeo.getAttribute('position');
  const pUv = plumeGeo.getAttribute('uv');
  for (let i = 0; i < pPos.count; i++) {
    const px = pPos.getX(i);
    const py = pPos.getY(i);
    const pz = pPos.getZ(i);
    const vNorm = Math.max(0, Math.min(1, py / 0.43));
    const uNorm = Math.max(0, Math.min(1, (px + 0.045) / 0.09));
    // Natural graceful backward-forward crane feather curve + slight V-cross-section cup
    const camberZ = Math.sin(vNorm * Math.PI * 0.85) * 0.022 - Math.abs(px) * 0.18;
    pPos.setZ(i, pz - 0.0025 + camberZ);
    pUv.setXY(i, uNorm, vNorm);
  }
  pUv.needsUpdate = true;
  plumeGeo.computeVertexNormals();

  const featherMat = getCraneFeatherMaterial();
  const quillGeo = new THREE.CylinderGeometry(0.0018, 0.0042, 0.36, 5);
  quillGeo.translate(0, 0.18, 0.004);

  // Outer fan arc: 9 tall sculpted crane feathers
  const outerCount = 9;
  for (let i = 0; i < outerCount; i++) {
    const u = (i / (outerCount - 1)) * 2 - 1;
    const angle = u * 0.68;
    const lenScale = 1.04 - Math.abs(u) * 0.22;
    const widthScale = 1.02 - Math.abs(u) * 0.1;

    const plumeGrp = new THREE.Group();
    plumeGrp.position.set(Math.sin(angle) * 0.036, 0.115 + Math.cos(angle) * 0.025, (i % 2 === 0 ? 0.005 : -0.005));
    plumeGrp.rotation.z = -angle;
    plumeGrp.rotation.y = u * 0.14;

    const vane = new THREE.Mesh(plumeGeo, featherMat);
    vane.scale.set(widthScale, lenScale, 1);
    vane.castShadow = true;
    const quill = new THREE.Mesh(quillGeo, MATS.silverSilkTassel);
    quill.scale.set(1, lenScale, 1);
    plumeGrp.add(vane, quill);
    g.add(plumeGrp);
  }

  // Inner plush down layer: 4 shorter overlapping feathers cradling the base for genuine 3D thickness
  const innerCount = 4;
  for (let i = 0; i < innerCount; i++) {
    const u = (i / (innerCount - 1)) * 2 - 1;
    const angle = u * 0.44;
    const plumeGrp = new THREE.Group();
    plumeGrp.position.set(Math.sin(angle) * 0.026, 0.118, 0.013);
    plumeGrp.rotation.z = -angle;
    plumeGrp.rotation.x = 0.08;

    const vane = new THREE.Mesh(plumeGeo, featherMat);
    vane.scale.set(0.88, 0.66 - Math.abs(u) * 0.08, 1);
    vane.castShadow = true;
    plumeGrp.add(vane);
    g.add(plumeGrp);
  }

  return g;
}

function buildBowAndQuiver(): { bow: THREE.Group; quiver: THREE.Group; setDraw: (d: number) => void } {
  const bow = new THREE.Group();

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.66, -0.28),
    new THREE.Vector3(0, -0.36, -0.04),
    new THREE.Vector3(0, 0, 0.0),
    new THREE.Vector3(0, 0.36, -0.04),
    new THREE.Vector3(0, 0.66, -0.28),
  ]);
  const limbs = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.021, 8, false), MATS.wood);
  limbs.scale.set(0.75, 1, 1.15);
  limbs.castShadow = true;
  bow.add(limbs);

  const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 10), MATS.gold);
  gripWrap.position.set(0, 0, 0);
  bow.add(gripWrap);

  const stringPos = new Float32Array([0, 0.64, -0.28, 0, 0, -0.28, 0, -0.64, -0.28]);
  const stringGeo = new THREE.BufferGeometry();
  stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPos, 3));
  const stringLine = new THREE.Line(stringGeo, MATS.bowString);
  bow.add(stringLine);

  const arrow = new THREE.Group();
  const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.78, 6), MATS.wood);
  arrowShaft.rotation.x = Math.PI / 2;
  arrowShaft.position.set(0, 0, 0.12);
  arrow.add(arrowShaft);
  const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 4), MATS.brightEdge);
  arrowHead.rotation.x = Math.PI / 2;
  arrowHead.position.set(0, 0, 0.52);
  arrow.add(arrowHead);
  arrow.visible = false;
  bow.add(arrow);

  const quiver = new THREE.Group();
  quiver.name = 'weapon_wpn_bow_quiver';
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.52, 10), MATS.darkWood);
  tube.rotation.z = -0.32;
  tube.castShadow = true;
  quiver.add(tube);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.011, 8, 14), MATS.gold);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.y = -0.32;
  rim.position.set(0.08, 0.24, 0);
  quiver.add(rim);
  for (let i = 0; i < 4; i++) {
    const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.13, 5), MATS.feather);
    fletch.position.set(0.09 + (i - 1.5) * 0.02, 0.31, ((i % 2) - 0.5) * 0.028);
    fletch.rotation.z = -0.32;
    quiver.add(fletch);
  }

  const setDraw = (d: number) => {
    const k = Math.max(0, Math.min(1, d));
    const pullZ = -0.28 - k * 0.32;
    const attr = stringGeo.getAttribute('position') as THREE.BufferAttribute;
    attr.setXYZ(1, 0, 0, pullZ);
    attr.needsUpdate = true;
    arrow.visible = k > 0.05;
    arrow.position.set(0, 0, pullZ + 0.28);
  };

  return { bow, quiver, setDraw };
}

/** Authentic Han-era ring-pommel infantry sabre (环首刀) with tapered single-edged tip */
function buildShortSword(): THREE.Group {
  const g = new THREE.Group();
  const ringPommel = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12), MATS.darkIron);
  ringPommel.position.set(0, 0, -0.1);
  g.add(ringPommel);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.17, 8), MATS.darkWood);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, -0.01);
  g.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.024, 0.022), MATS.darkIron);
  guard.position.set(0, 0, 0.08);
  g.add(guard);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.018);
  bladeShape.lineTo(0.56, -0.016);
  bladeShape.quadraticCurveTo(0.66, -0.012, 0.7, 0.014);
  bladeShape.lineTo(0.58, 0.02);
  bladeShape.lineTo(0, 0.018);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.009,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  bladeGeo.center();
  bladeGeo.rotateY(-Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, MATS.steel);
  blade.position.set(0, 0, 0.43);
  blade.castShadow = true;
  g.add(blade);
  return g;
}

function buildShield(): { root: THREE.Group; collider: THREE.Box3 } {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, -0.32);
  shape.lineTo(0.22, -0.32);
  shape.lineTo(0.25, 0.26);
  shape.lineTo(0, 0.36);
  shape.lineTo(-0.25, 0.26);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  const board = new THREE.Mesh(geo, MATS.shieldWood);
  board.position.set(0, 0, 0.06);
  board.castShadow = true;
  board.receiveShadow = true;
  g.add(board);

  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), MATS.darkIron);
  boss.scale.set(1, 1, 0.55);
  boss.position.set(0, 0.02, 0.095);
  g.add(boss);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.034, 0.05), MATS.darkIron);
  trim.position.set(0, 0.24, 0.06);
  g.add(trim);

  const collider = new THREE.Box3(new THREE.Vector3(-0.28, -0.36, 0.0), new THREE.Vector3(0.28, 0.38, 0.16));
  return { root: g, collider };
}

function buildGlbBowAndQuiver(
  variant: 'default' | 'single-heavy'
): { bow: THREE.Group; quiver: THREE.Group; setDraw: (d: number) => void } | null {
  const tintOpts =
    variant === 'single-heavy'
      ? { tintHex: 0x3b4d78, tintStrength: 0.45, metalnessAdd: 0.14 }
      : undefined;
  const bowGlb = getWeaponGlbClone('weapon_huangzhong', tintOpts);
  if (!bowGlb) return null;

  const bow = new THREE.Group();
  const bowBody = bowGlb.getObjectByName('bow_body');
  const rawArrow = bowGlb.getObjectByName('arrow');

  const S = 1.36;
  const bowMeshWrap = new THREE.Group();
  bowMeshWrap.rotation.order = 'YXZ';
  bowMeshWrap.rotation.set(0, Math.PI / 2, Math.PI / 2);
  bowMeshWrap.scale.setScalar(S);
  // Measured bow_body wooden riser centerline sits at Z = -0.078m when pos.z = -0.145;
  // shifting to -0.067 places the wrapped bow grip dead-center at (0,0,0) inside the closed fist.
  bowMeshWrap.position.set(0, 0, -0.067);
  if (bowBody) {
    // Preserve bowBody's own quantized node transform by parenting it inside bowMeshWrap!
    bowBody.removeFromParent();
    bowMeshWrap.add(bowBody);
  } else {
    bowMeshWrap.add(bowGlb);
  }
  bow.add(bowMeshWrap);

  const nockY = 0.655;
  const nockZ = -0.215;
  const stringPos = new Float32Array([0, nockY, nockZ, 0, 0, nockZ, 0, -nockY, nockZ]);
  const stringGeo = new THREE.BufferGeometry();
  stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPos, 3));
  const stringLine = new THREE.Line(stringGeo, MATS.bowString);
  bow.add(stringLine);

  const arrow = new THREE.Group();
  if (rawArrow) {
    const arrowWrap = new THREE.Group();
    rawArrow.removeFromParent();
    arrowWrap.rotation.set(0, -Math.PI / 2, 0);
    arrowWrap.scale.setScalar(1.22);
    arrowWrap.position.set(0, 0, 0.44);
    arrowWrap.add(rawArrow);
    arrow.add(arrowWrap);
  } else {
    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.78, 6), MATS.wood);
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.set(0, 0, 0.39);
    arrow.add(arrowShaft);
  }
  arrow.visible = false;
  bow.add(arrow);

  const quiverGlb = getWeaponGlbClone('weapon_huangzhong02', tintOpts);
  let quiver: THREE.Group;
  if (quiverGlb) {
    quiver = new THREE.Group();
    quiver.name = 'weapon_wpn_bow_quiver';
    // Raw quiver leans from upper-left (-X, +Y = feathered arrows) to lower-right (+X, -Y = bottom);
    // tilt so red-feathered arrows peek over right shoulder (+X, +Y) cleanly behind spine_back.
    quiverGlb.scale.setScalar(0.84);
    quiverGlb.rotation.set(0, Math.PI, -0.52);
    quiver.add(quiverGlb);
  } else {
    quiver = buildBowAndQuiver().quiver;
  }

  const setDraw = (d: number) => {
    const k = Math.max(0, Math.min(1, d));
    const pullZ = nockZ - k * 0.34;
    const attr = stringGeo.getAttribute('position') as THREE.BufferAttribute;
    attr.setXYZ(1, 0, 0, pullZ);
    attr.needsUpdate = true;
    arrow.visible = k > 0.05;
    arrow.position.set(0, 0, pullZ);
  };

  return { bow, quiver, setDraw };
}

export function createWeaponAssembly(
  weaponId: WeaponId,
  variant: 'default' | 'single-heavy' | 'short' | 'podao' | 'simplified' = 'default'
): WeaponAssembly {
  const root = new THREE.Group();
  root.name = `weapon_${weaponId}`;
  const grip = makeAnchor('grip', 0, 0, 0);
  root.add(grip);

  switch (weaponId) {
    case 'wpn_dual_swords': {
      const heavy = variant === 'single-heavy';
      const glbSword = buildHorizontalGlbWeapon('weapon_liubei', {
        lengthX: heavy ? 1.18 : 1.04,
        scaleY: heavy ? 1.24 : 1.08,
        scaleZ: heavy ? 1.22 : 1.08,
        gripRawX: -0.34,
        centerRawY: 0.0596,
        centerRawZ: -0.0002,
        tintHex: heavy ? 0x625078 : undefined,
        tintStrength: heavy ? 0.24 : 0,
        metalnessAdd: heavy ? 0.14 : 0.06,
      });
      root.add(glbSword || buildSwordMesh(heavy));
      const tipZ = heavy ? 1.04 : 0.92;
      const tip = makeAnchor('tip', 0, 0, tipZ);
      root.add(tip);
      if (heavy) {
        return { weaponId, root, grip, tip, rearLength: 0.2, frontLength: tipZ };
      }
      const secondary = new THREE.Group();
      secondary.name = 'weapon_wpn_dual_swords_L';
      const glbSwordL = buildHorizontalGlbWeapon('weapon_liubei', {
        lengthX: 1.04,
        scaleY: 1.08,
        scaleZ: 1.08,
        gripRawX: -0.34,
        centerRawY: 0.0596,
        centerRawZ: -0.0002,
        metalnessAdd: 0.06,
      });
      secondary.add(glbSwordL || buildSwordMesh(false));
      return { weaponId, root, secondary, secondarySocket: 'hand_L', grip, tip, rearLength: 0.18, frontLength: tipZ };
    }
    case 'wpn_guandao': {
      const v = variant === 'podao' || variant === 'simplified' ? variant : 'default';
      if (v === 'podao') {
        // 夏侯惇单手朴刀 / 斩马刀：复用关刀资产缩短杆身、加宽重刃并单手大开大合持握
        const glbPodao = buildHorizontalGlbWeapon('weapon_guanyu', {
          lengthX: 1.48,
          scaleY: 1.92,
          scaleZ: 1.72,
          gripRawX: -0.06,
          centerRawY: 0.066,
          centerRawZ: -0.0032,
          tintHex: 0x3b4d6e,
          tintStrength: 0.34,
          metalnessAdd: 0.18,
        });
        if (glbPodao) {
          root.add(glbPodao);
          const tipZ = 0.92;
          const tip = makeAnchor('tip', 0, 0, tipZ);
          root.add(tip);
          return { weaponId, root, twoHandedPolearm: false, grip, tip, rearLength: 0.56, frontLength: tipZ };
        }
      } else {
        const len = v === 'simplified' ? 1.86 : 2.42;
        const glbGuandao = buildHorizontalGlbWeapon('weapon_guanyu', {
          lengthX: len,
          scaleY: len * 1.06,
          scaleZ: len * 1.06,
          gripRawX: -0.14,
          centerRawY: 0.066,
          centerRawZ: -0.0032,
          metalnessAdd: 0.08,
        });
        if (glbGuandao) {
          root.add(glbGuandao);
          const offhandGrip = makeAnchor('offhandGrip', 0, 0, v === 'simplified' ? 0.34 : 0.42);
          const tipZ = len * 0.64;
          const tip = makeAnchor('tip', 0, 0, tipZ);
          root.add(offhandGrip, tip);
          return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: len * 0.36, frontLength: tipZ };
        }
      }
      const { mesh, tipZ } = buildGuandao(v);
      root.add(mesh);
      const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.38);
      const tip = makeAnchor('tip', 0, 0, tipZ);
      root.add(offhandGrip, tip);
      return { weaponId, root, twoHandedPolearm: v !== 'podao', grip, offhandGrip, tip, rearLength: 0.62, frontLength: tipZ };
    }
    case 'wpn_spear_snake': {
      const glbSnake = buildHorizontalGlbWeapon('weapon_zhangfei', {
        lengthX: 2.52,
        scaleY: 2.68,
        scaleZ: 2.68,
        gripRawX: -0.15,
        centerRawY: 0.0723,
        centerRawZ: 0.03,
        metalnessAdd: 0.08,
      });
      if (glbSnake) {
        root.add(glbSnake);
        const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.42);
        const tipZ = 2.52 * 0.65;
        const tip = makeAnchor('tip', 0, 0, tipZ);
        root.add(offhandGrip, tip);
        return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: 2.52 * 0.35, frontLength: tipZ };
      }
      const { mesh, tipZ } = buildSpear('snake', false);
      root.add(mesh);
      const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.4);
      const tip = makeAnchor('tip', 0, 0, tipZ);
      root.add(offhandGrip, tip);
      return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: 0.66, frontLength: tipZ };
    }
    case 'wpn_spear_silver': {
      const short = variant === 'short';
      if (!short) {
        const glbLance = buildHorizontalGlbWeapon('weapon_zhaoyun', {
          lengthX: 2.44,
          scaleY: 2.56,
          scaleZ: 2.56,
          gripRawX: -0.16,
          centerRawY: 0.0957,
          centerRawZ: 0.0027,
          metalnessAdd: 0.1,
        });
        if (glbLance) {
          root.add(glbLance);
          const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.4);
          const tipZ = 2.44 * 0.66;
          const tip = makeAnchor('tip', 0, 0, tipZ);
          root.add(offhandGrip, tip);
          return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: 2.44 * 0.34, frontLength: tipZ };
        }
      }
      // Infantry spearmen intentionally use ultra-low-poly procedural spear for 100+ unit performance
      const { mesh, tipZ } = buildSpear('silver', short);
      root.add(mesh);
      const offhandGrip = makeAnchor('offhandGrip', 0, 0, short ? 0.32 : 0.38);
      const tip = makeAnchor('tip', 0, 0, tipZ);
      root.add(offhandGrip, tip);
      return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: short ? 0.48 : 0.66, frontLength: tipZ };
    }
    case 'wpn_fan': {
      const glbFan = getWeaponGlbClone('weapon_zhuge');
      if (glbFan) {
        const s = 0.68;
        glbFan.scale.setScalar(s);
        // Measured handle centerline at y=0.26 sits at raw (X=+0.0115, Z=+0.0256)
        glbFan.position.set(-0.0115 * s, -0.26 * s, -0.0256 * s);
        root.add(glbFan);
      } else {
        root.add(buildFan());
      }
      const tip = makeAnchor('tip', 0, 0.48, 0.04);
      const muzzle = makeAnchor('muzzle', 0, 0.5, 0.14);
      root.add(tip, muzzle);
      return { weaponId, root, grip, tip, muzzle, rearLength: 0.16, frontLength: 0.5 };
    }
    case 'wpn_halberd': {
      const simplified = variant === 'simplified';
      if (!simplified) {
        const glbHalberd = buildHorizontalGlbWeapon('weapon_lubu', {
          lengthX: 2.68,
          scaleY: 2.75,
          scaleZ: 2.75,
          gripRawX: -0.16,
          centerRawY: 0.1407,
          centerRawZ: 0.0427,
        });
        if (glbHalberd) {
          root.add(glbHalberd);
          const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.44);
          const tipZ = 2.68 * 0.66;
          const tip = makeAnchor('tip', 0, 0, tipZ);
          root.add(offhandGrip, tip);
          return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: 2.68 * 0.34, frontLength: tipZ };
        }
      }
      const { mesh, tipZ } = buildHalberd(simplified);
      root.add(mesh);
      const offhandGrip = makeAnchor('offhandGrip', 0, 0, 0.42);
      const tip = makeAnchor('tip', 0, 0, tipZ);
      root.add(offhandGrip, tip);
      return { weaponId, root, twoHandedPolearm: true, grip, offhandGrip, tip, rearLength: 0.68, frontLength: tipZ };
    }
    case 'wpn_bow': {
      const glbBow =
        variant !== 'simplified'
          ? buildGlbBowAndQuiver(variant === 'single-heavy' ? 'single-heavy' : 'default')
          : null;
      const { bow, quiver, setDraw } = glbBow || buildBowAndQuiver();
      root.add(bow);
      const tip = makeAnchor('tip', 0, glbBow ? 0.7 : 0.66, glbBow ? -0.3 : -0.28);
      const muzzle = makeAnchor('muzzle', 0, 0, 0.24);
      root.add(tip, muzzle);
      return {
        weaponId,
        root,
        secondary: quiver,
        secondarySocket: 'spine_back',
        grip,
        tip,
        muzzle,
        setBowDraw: setDraw,
      };
    }
    case 'wpn_short_sword': {
      root.add(buildShortSword());
      const tip = makeAnchor('tip', 0, 0, 0.78);
      root.add(tip);
      return { weaponId, root, grip, tip };
    }
    case 'wpn_shield': {
      const glbShield = getWeaponGlbClone('weapon_shield_minion');
      if (glbShield) {
        // Cleaned single front beast-boss wooden shield centered at (0,0,0), facing +Z
        glbShield.scale.setScalar(1.42);
        glbShield.position.set(0, 0.02, 0.075);
        root.add(glbShield);
        const collider = new THREE.Box3(new THREE.Vector3(-0.3, -0.34, 0.0), new THREE.Vector3(0.3, 0.36, 0.18));
        const tip = makeAnchor('tip', 0, 0, 0.16);
        root.add(tip);
        return { weaponId, root, grip, tip, shieldCollider: collider };
      }
      const { root: shieldRoot, collider } = buildShield();
      root.add(shieldRoot);
      const tip = makeAnchor('tip', 0, 0, 0.14);
      root.add(tip);
      return { weaponId, root, grip, tip, shieldCollider: collider };
    }
  }
}

/** Dispose all per-instance BufferGeometries & cloned materials inside a WeaponAssembly (preserving shared assets). */
export function disposeWeaponAssembly(asm: WeaponAssembly | null | undefined): void {
  if (!asm) return;
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposeTree = (node: THREE.Object3D | undefined) => {
    if (!node) return;
    node.traverse((obj) => {
      const meshOrLine = obj as THREE.Mesh | THREE.Line;
      if (meshOrLine.geometry && !obj.userData?.sharedAsset && !disposedGeos.has(meshOrLine.geometry)) {
        disposedGeos.add(meshOrLine.geometry);
        meshOrLine.geometry.dispose();
      }
      const matField = (obj as THREE.Mesh).material;
      if (matField) {
        const list = Array.isArray(matField) ? matField : [matField];
        for (const m of list) {
          if (m && m.userData?.clonedMaterial && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
    node.removeFromParent();
  };
  disposeTree(asm.root);
  disposeTree(asm.secondary);
}
