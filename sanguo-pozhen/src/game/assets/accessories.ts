// Smooth 3D Table 2 derived visual accessories & per-instance region material tinting.
// Every helmet & prop uses genuine PBR forged-steel / hammered-bronze normal & roughness maps,
// anatomically fitted Han-dynasty lamellar proportions (cheek guards, lamellar neck-guard / 顿项,
// ridged multi-lobe bowl, sculpted brow visor, swept silk plumes), calibrated into parent bone space.
import * as THREE from 'three';
import type { DerivedTextureStyle } from './manifest';
import { calibrateSocketLocalTransform, type SemanticSkeleton } from '../render/skeletonUtils';
import { pbrTextures } from '../world/ProceduralPbrTextures';

function buildAccessoryMats() {
  const steel = pbrTextures.forgedSteel;
  const bronze = pbrTextures.bronzeGold;
  return {
    blackCloth: new THREE.MeshStandardMaterial({ color: 0x1a1720, roughness: 0.8, metalness: 0.08 }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xe0b24c,
      map: bronze.map,
      normalMap: bronze.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: bronze.roughnessMap,
      roughness: 0.3,
      metalness: 0.86,
    }),
    antiqueBronze: new THREE.MeshStandardMaterial({
      color: 0x9b7438,
      map: bronze.map,
      normalMap: bronze.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: bronze.roughnessMap,
      roughness: 0.4,
      metalness: 0.78,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: steel.roughnessMap,
      roughness: 0.38,
      metalness: 0.82,
    }),
    ironGunmetal: new THREE.MeshStandardMaterial({
      color: 0x525b6e,
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: steel.roughnessMap,
      roughness: 0.34,
      metalness: 0.86,
    }),
    weiBlueIron: new THREE.MeshStandardMaterial({
      color: 0x263f6e,
      map: steel.map,
      normalMap: steel.normalMap,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughnessMap: steel.roughnessMap,
      roughness: 0.34,
      metalness: 0.78,
    }),
    crimsonPlume: new THREE.MeshStandardMaterial({
      color: 0xb81d1e,
      roughness: 0.64,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
    crimsonDarkPlume: new THREE.MeshStandardMaterial({
      color: 0x7c1214,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    scabbardWood: new THREE.MeshStandardMaterial({ color: 0x3b241a, roughness: 0.62, metalness: 0.22 }),
    jadePendant: new THREE.MeshStandardMaterial({ color: 0x42b484, roughness: 0.34, metalness: 0.28 }),
    whiteJade: new THREE.MeshStandardMaterial({ color: 0xe6e4da, roughness: 0.28, metalness: 0.14 }),
    polishedMirror: new THREE.MeshStandardMaterial({
      color: 0xe6eef8,
      roughness: 0.24,
      metalness: 0.74,
      emissive: 0x262e3a,
      emissiveIntensity: 0.22,
    }),
  };
}

type AccessoryMatMap = ReturnType<typeof buildAccessoryMats>;
let _accMats: AccessoryMatMap | null = null;
function getAccMats(): AccessoryMatMap {
  if (!_accMats) _accMats = buildAccessoryMats();
  return _accMats;
}

export function disposeAccessorySharedMaterials(): void {
  if (!_accMats) return;
  for (const mat of Object.values(_accMats)) {
    mat.dispose();
  }
  _accMats = null;
}

const ACC_MATS = new Proxy({} as AccessoryMatMap, {
  get(_target, prop: keyof AccessoryMatMap) {
    return getAccMats()[prop];
  },
});

const _pos = new THREE.Vector3();
const _headPos = new THREE.Vector3();
const _headTopPos = new THREE.Vector3();
const _spinePos = new THREE.Vector3();
const _hipsPos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scaleVec = new THREE.Vector3(1, 1, 1);
const _targetMat = new THREE.Matrix4();

function mountCalibratedAccessory(
  parentBone: THREE.Object3D,
  worldPos: THREE.Vector3,
  worldEuler: THREE.Euler,
  group: THREE.Group
): THREE.Group {
  _quat.setFromEuler(worldEuler);
  _scaleVec.set(1, 1, 1);
  _targetMat.compose(worldPos, _quat, _scaleVec);
  calibrateSocketLocalTransform(parentBone, _targetMat, group);
  parentBone.add(group);
  return group;
}

/**
 * Build a swept-back cascading silk helmet plume (兜鍪流苏红缨) seated in a lotus bronze finial,
 * curving naturally backward over the crown instead of sticking up like a stiff traffic cone.
 */
function buildHelmetSilkPlume(s: number, baseY: number, trimMat: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(0, baseY, -0.008 * s);

  // Sculpted lotus finial socket (莲花宝珠缨座)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * s, 0.028 * s, 0.022 * s, 10), trimMat);
  grp.add(collar);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.016 * s, 10, 8), trimMat);
  orb.position.y = 0.018 * s;
  grp.add(orb);

  // 7 layered silk strands arching cleanly upward then sweeping backward (-Z) and downward
  const strands = 7;
  for (let i = 0; i < strands; i++) {
    const spread = (i - (strands - 1) * 0.5) / ((strands - 1) * 0.5); // -1..+1
    const isCenter = Math.abs(spread) < 0.35;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spread * 0.006 * s, 0.022 * s, 0),
      new THREE.Vector3(spread * 0.022 * s, (isCenter ? 0.068 : 0.056) * s, -0.045 * s),
      new THREE.Vector3(spread * 0.042 * s, (isCenter ? 0.042 : 0.028) * s, -0.115 * s),
      new THREE.Vector3(spread * 0.056 * s, -0.042 * s, -0.175 * s),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 10, (isCenter ? 0.0095 : 0.0072) * s, 6, false);
    const mat = i % 2 === 0 ? ACC_MATS.crimsonPlume : ACC_MATS.crimsonDarkPlume;
    grp.add(new THREE.Mesh(tubeGeo, mat));
  }
  return grp;
}

/**
 * Authentic Han-dynasty General's War Helmet (汉代多瓣起脊铁兜鍪):
 * Anatomically ovoid cranial bowl with longitudinal gold ribs, brow visor (眉庇),
 * articulated lamellar cheek guards (护耳) and 3-tier rear lamellar neck guard (顿项).
 */
function buildHanWarHelmet(opts: {
  s: number;
  bowlMat: THREE.Material;
  trimMat: THREE.Material;
  accentMat: THREE.Material;
  ornament: 'phoenix_wings' | 'crescent_crest' | 'plume_only' | 'infantry';
}): THREE.Group {
  const { s, bowlMat, trimMat, accentMat, ornament } = opts;
  const g = new THREE.Group();

  // Anatomically contoured ovoid helmet skull (narrower side-to-side, slightly deeper front-to-back)
  const r = 0.116 * s;
  const bowlGeo = new THREE.SphereGeometry(r, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.57);
  bowlGeo.scale(0.95, 1.03, 1.09);
  const bowl = new THREE.Mesh(bowlGeo, bowlMat);
  g.add(bowl);

  // Subtle pointed central apex dome cap (尖顶盔盖)
  const apexGeo = new THREE.ConeGeometry(r * 0.56, 0.048 * s, 12);
  apexGeo.scale(0.94, 1, 1.06);
  const apex = new THREE.Mesh(apexGeo, bowlMat);
  apex.position.set(0, r * 0.94, -0.004 * s);
  g.add(apex);

  // 8 riveted radial metal reinforcing ribs running from crown apex to lower rim
  const ribCount = ornament === 'infantry' ? 4 : 8;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const ribGeo = new THREE.TorusGeometry(r * 1.006, (i % 2 === 0 ? 0.0045 : 0.0032) * s, 5, 16, Math.PI * 0.54);
    const rib = new THREE.Mesh(ribGeo, i % 2 === 0 ? trimMat : accentMat);
    rib.rotation.y = a;
    rib.rotation.z = Math.PI * 0.23;
    rib.scale.set(0.95, 1.03, 1.09);
    g.add(rib);
  }

  // Sculpted forehead brow band (抹额箍边 — crisp beveled band seated cleanly ABOVE eyebrows!)
  const bandGeo = new THREE.CylinderGeometry(r * 1.01, r * 1.035, 0.02 * s, 20, 1, true);
  bandGeo.scale(0.95, 1, 1.08);
  const band = new THREE.Mesh(bandGeo, trimMat);
  band.position.y = 0.004 * s;
  g.add(band);

  // Upward-swept Han forehead brow visor (翘檐遮眉庇 — frames eyebrows heroically WITHOUT covering eyes!)
  const visorGeo = new THREE.CylinderGeometry(r * 1.15, r * 1.03, 0.024 * s, 14, 1, true, -Math.PI * 0.3, Math.PI * 0.6);
  visorGeo.scale(0.96, 1, 1.08);
  const visor = new THREE.Mesh(visorGeo, ornament === 'infantry' ? bowlMat : trimMat);
  visor.position.set(0, 0.008 * s, 0.012 * s);
  visor.rotation.x = -0.22;
  g.add(visor);

  // Center forehead sculpted beast-medallion boss (额前兽面饰牌)
  if (ornament !== 'infantry') {
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.019 * s, 1), trimMat);
    boss.scale.set(1.15, 1.3, 0.46);
    boss.position.set(0, 0.028 * s, r * 1.11);
    g.add(boss);
  }

  // Articulated rear lamellar neck guard (后颈三层叠片顿项 — wraps rear -Z & nape, keeping face 100% clear)
  const tiers = ornament === 'infantry' ? 2 : 3;
  for (let t = 0; t < tiers; t++) {
    const ty = -0.02 * s - t * 0.032 * s;
    const radTop = r * (1.02 + t * 0.06);
    const radBot = r * (1.08 + t * 0.07);
    const skirtGeo = new THREE.CylinderGeometry(radTop, radBot, 0.035 * s, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76);
    skirtGeo.scale(0.97, 1, 1.08);
    const skirt = new THREE.Mesh(skirtGeo, t === tiers - 1 ? trimMat : bowlMat);
    skirt.position.set(0, ty, -0.008 * s);
    g.add(skirt);
  }

  // Articulated side temple/ear lamellar plates (左右贴耳札甲护颊，位于眼角后侧绝不挡脸)
  if (ornament !== 'infantry') {
    for (const side of [-1, 1]) {
      const cheek = new THREE.Group();
      for (let k = 0; k < 2; k++) {
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(0.014 * s, 0.04 * s, (0.056 - k * 0.008) * s),
          k === 0 ? bowlMat : trimMat
        );
        plate.position.set(side * (r * 0.99 + k * 0.006 * s), -0.022 * s - k * 0.036 * s, -0.016 * s);
        plate.rotation.z = side * -0.14;
        cheek.add(plate);
      }
      g.add(cheek);
    }
  }

  // Distinct heroic crest ornaments
  if (ornament === 'phoenix_wings') {
    // Symmetrical swept-out golden phoenix-wing side fins (鎏金凤翅双翼 — flaring outward & upward from temples!)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.032 * s, 0.058 * s, 0.088 * s, 0.098 * s);
    wingShape.quadraticCurveTo(0.064 * s, 0.048 * s, 0.08 * s, 0.026 * s);
    wingShape.quadraticCurveTo(0.046 * s, 0.006 * s, 0.014 * s, -0.014 * s);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.007 * s,
      bevelEnabled: true,
      bevelThickness: 0.003 * s,
      bevelSize: 0.0025 * s,
      bevelSegments: 1,
    });
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(side * r * 0.93, 0.018 * s, 0.005 * s);
      // Mirror cleanly left/right so both golden wings sweep outward (±X) and gracefully backward (-Z)
      wing.scale.set(side, 1, 1);
      wing.rotation.y = side * -0.52;
      wing.rotation.z = side * -0.14;
      g.add(wing);
    }
    g.add(buildHelmetSilkPlume(s, r * 1.12, trimMat));
  } else if (ornament === 'crescent_crest') {
    // Elegant sculpted Wei golden crescent frontlet (鎏金弯月前立 — curved crescent, NOT stiff sticks!)
    const crescentGeo = new THREE.TorusGeometry(0.058 * s, 0.0075 * s, 7, 18, Math.PI * 1.15);
    const crescent = new THREE.Mesh(crescentGeo, trimMat);
    crescent.position.set(0, 0.072 * s, r * 1.07);
    crescent.rotation.z = Math.PI * 0.92;
    crescent.rotation.x = -0.18;
    g.add(crescent);
    g.add(buildHelmetSilkPlume(s * 0.85, r * 1.12, trimMat));
  } else if (ornament === 'plume_only') {
    g.add(buildHelmetSilkPlume(s * 0.9, r * 1.12, trimMat));
  }

  return g;
}

/**
 * Han Chancellor's Ceremonial War Crown (魏武玄金梁冠 — for Cao Cao):
 * Sleek gold-trimmed dark silk brow band + vertical ribbed chancellor's topknot crown + white jade hairpin.
 */
function buildChancellorCrown(s: number): THREE.Group {
  const g = new THREE.Group();
  const r = 0.106 * s;

  // Snug dark brocade brow fillet with fine gold edge trim (exposes hair naturally, zero "bowl/helmet" dome!)
  const filletGeo = new THREE.CylinderGeometry(r * 0.98, r * 1.01, 0.028 * s, 20, 1, true);
  filletGeo.scale(0.95, 1, 1.07);
  const fillet = new THREE.Mesh(filletGeo, ACC_MATS.blackCloth);
  g.add(fillet);

  const goldEdge = new THREE.Mesh(new THREE.TorusGeometry(r * 0.995, 0.004 * s, 6, 22), ACC_MATS.goldTrim);
  goldEdge.rotation.x = Math.PI / 2;
  goldEdge.scale.set(0.95, 1.07, 1);
  goldEdge.position.y = 0.013 * s;
  g.add(goldEdge);

  // Forehead imperial gold diamond clasp
  const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.015 * s, 0), ACC_MATS.goldTrim);
  clasp.scale.set(1.1, 1.3, 0.45);
  clasp.position.set(0, 0.002 * s, r * 1.07);
  g.add(clasp);

  // Sculpted Han topknot beam-crown (进贤三梁冠) perched cleanly on crown top
  const crownCup = new THREE.Mesh(new THREE.CylinderGeometry(0.044 * s, 0.036 * s, 0.052 * s, 12), ACC_MATS.blackCloth);
  crownCup.position.set(0, 0.088 * s, -0.015 * s);
  g.add(crownCup);

  const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.04 * s, 0.0055 * s, 6, 16), ACC_MATS.goldTrim);
  crownRim.rotation.x = Math.PI / 2;
  crownRim.position.set(0, 0.065 * s, -0.015 * s);
  g.add(crownRim);

  // Three golden arched longitudinal beams (三梁)
  for (const offset of [-0.016, 0, 0.016]) {
    const beam = new THREE.Mesh(new THREE.TorusGeometry(0.034 * s, 0.0038 * s, 6, 14, Math.PI), ACC_MATS.goldTrim);
    beam.rotation.y = Math.PI / 2;
    beam.position.set(offset * s, 0.095 * s, -0.015 * s);
    g.add(beam);
  }

  // Transverse white jade hairpin (白玉冠簪)
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.0042 * s, 0.0042 * s, 0.145 * s, 8), ACC_MATS.whiteJade);
  pin.rotation.z = Math.PI / 2;
  pin.position.set(0, 0.084 * s, -0.015 * s);
  g.add(pin);

  return g;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Pixel-level skin-preserving texture restyling for Table 2 derived heroes:
 * - huangzhong_elder: Guan Yu green robe -> weathered dark ochre-yellow war robe, black beard/hair -> silver-white elder beard & hair, keeping skin & gold pauldrons natural
 * - caocao_wei: Liu Bei ivory robe -> Wei imperial deep purple-black brocade with dark gold trim, preserving natural skin
 * - xiahoudun_wei: Zhang Fei iron armor -> Wei steel-azure heavy plate, preserving natural skin
 * - xiahouyuan_wei: Guan Yu green robe -> Wei dark blue-black war armor, preserving natural skin
 * - zhangliao_wei: Zhao Yun silver-white coat -> Wei deep slate-blue & dark silver plate, preserving natural skin
 */
/**
 * Rasterize a strict 3D-space UV alpha mask for Huang Zhong's flowing beard, moustache, eyebrows, and hairline
 * from the base mesh geometry (`char_guanyu`), guaranteeing silver-white elder hair hits 100% of his beard/brows
 * and 0% of his armor crevices, pauldrons, bracers, greaves, or boots!
 */
function buildElderBeardUvMask(
  geo: THREE.BufferGeometry | undefined,
  w: number,
  h: number,
  flipY: boolean
): Uint8Array | null {
  if (!geo) return null;
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return null;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const H = Math.max(0.001, maxY - minY);

  const mask = new Uint8Array(w * h);
  const eyeExclude = new Uint8Array(w * h);
  const idx = geo.getIndex();
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);

  const isEyeSocket3D = (x: number, y: number, z: number): boolean => {
    const yn = (y - minY) / H;
    // Strict eye-socket protection zone (pupils, irises, sclera & eyelids live in yn 0.892..0.916, |x| <= 0.036*H)
    return yn >= 0.888 && yn <= 0.916 && z > 0.02 * H && Math.abs(x) <= 0.038 * H;
  };

  const isBeardOrBrow3D = (x: number, y: number, z: number): boolean => {
    if (isEyeSocket3D(x, y, z)) return false;
    const yn = (y - minY) / H;
    // 1. Flowing chest beard & upper-lip moustache (stops cleanly at yn <= 0.886, below nose & eyes!)
    if (yn >= 0.648 && yn <= 0.886 && z > 0.036 * H) {
      const taper = Math.max(0, Math.min(1, (yn - 0.648) / 0.16));
      const maxX = (0.038 + taper * 0.025) * H;
      if (Math.abs(x) <= maxX) return true;
    }
    // 2. Eyebrows strictly ABOVE eyelids (yn 0.917..0.934)
    if (yn >= 0.917 && yn <= 0.934 && z > 0.03 * H && Math.abs(x) <= 0.042 * H) {
      return true;
    }
    // 3. Sideburns & temples strictly OUTSIDE eye sockets (|x| >= 0.038*H)
    if (yn >= 0.872 && yn <= 0.945 && z > 0.012 * H && Math.abs(x) >= 0.038 * H && Math.abs(x) <= 0.056 * H) {
      return true;
    }
    return false;
  };

  const rasterTri = (
    target: Uint8Array,
    u0: number, v0: number,
    u1: number, v1: number,
    u2: number, v2: number,
    pad: number
  ) => {
    const minX = Math.max(0, Math.floor(Math.min(u0, u1, u2)) - pad);
    const maxX = Math.min(w - 1, Math.ceil(Math.max(u0, u1, u2)) + pad);
    const minYpx = Math.max(0, Math.floor(Math.min(v0, v1, v2)) - pad);
    const maxYpx = Math.min(h - 1, Math.ceil(Math.max(v0, v1, v2)) + pad);
    const denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(denom) < 1e-5) {
      for (let py = minYpx; py <= maxYpx; py++) {
        for (let px = minX; px <= maxX; px++) target[py * w + px] = 255;
      }
      return;
    }
    for (let py = minYpx; py <= maxYpx; py++) {
      for (let px = minX; px <= maxX; px++) {
        const a = ((v1 - v2) * (px + 0.5 - u2) + (u2 - u1) * (py + 0.5 - v2)) / denom;
        const b = ((v2 - v0) * (px + 0.5 - u2) + (u0 - u2) * (py + 0.5 - v2)) / denom;
        const c = 1 - a - b;
        if (a >= -0.25 && b >= -0.25 && c >= -0.25) target[py * w + px] = 255;
      }
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    const isEye = isEyeSocket3D(cx, cy, cz);
    const isHair = !isEye && isBeardOrBrow3D(cx, cy, cz);
    if (!isEye && !isHair) continue;

    const u0 = uv.getX(i0) * w;
    const v0 = (flipY ? 1 - uv.getY(i0) : uv.getY(i0)) * h;
    const u1 = uv.getX(i1) * w;
    const v1 = (flipY ? 1 - uv.getY(i1) : uv.getY(i1)) * h;
    const u2 = uv.getX(i2) * w;
    const v2 = (flipY ? 1 - uv.getY(i2) : uv.getY(i2)) * h;

    if (isEye) {
      rasterTri(eyeExclude, u0, v0, u1, v1, u2, v2, 2);
    } else {
      rasterTri(mask, u0, v0, u1, v1, u2, v2, 1);
    }
  }

  // 1-ring dilation for crisp UV seam padding, then HARD-SUBTRACT eyeExclude so pupils NEVER turn white!
  const dilated = new Uint8Array(mask);
  for (let py = 1; py < h - 1; py++) {
    for (let px = 1; px < w - 1; px++) {
      const k = py * w + px;
      if (mask[k] || mask[k - 1] || mask[k + 1] || mask[k - w] || mask[k + w]) {
        dilated[k] = 255;
      }
    }
  }
  for (let k = 0; k < dilated.length; k++) {
    if (eyeExclude[k]) dilated[k] = 0;
  }
  return dilated;
}

function buildStyledBaseColorTexture(
  srcTex: THREE.Texture,
  style: DerivedTextureStyle,
  meshGeo?: THREE.BufferGeometry
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const img = srcTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img) return null;
  const w = (img as HTMLImageElement).naturalWidth || img.width || 0;
  const h = (img as HTMLImageElement).naturalHeight || img.height || 0;
  if (w <= 0 || h <= 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const beardMask = style === 'huangzhong_elder' ? buildElderBeardUvMask(meshGeo, w, h, srcTex.flipY) : null;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

    // Warm human skin detection (protects faces, hands & necks across all derived heroes)
    const isSkin =
      r > 96 &&
      g > 55 &&
      b > 34 &&
      r > g * 1.1 &&
      g > b * 1.03 &&
      r - b > 18 &&
      r - b < 130 &&
      sat < 0.64;
    if (isSkin) continue;

    // Warm metallic gold trim detection (preserves golden pauldrons, buckles & belt clasps)
    const isGold = r > 125 && g > 92 && b < 95 && r - b > 44 && g - b > 24 && r < g * 1.48;

    if (style === 'huangzhong_elder') {
      if (isGold) continue;
      const inBeardRegion = beardMask ? beardMask[i >> 2] > 0 : false;
      const isGreenFabric = g > r * 1.03 && g > b * 1.04;

      if (inBeardRegion && !isGreenFabric && lum < 148 && sat < 0.62) {
        // Silky, continuous silver-white elder beard, moustache & brows (zero dark specks, zero armor white spots!)
        const hairWeight = Math.max(0, Math.min(1, (148 - lum) / 48));
        const silverBase = 176 + Math.pow(Math.min(1, lum / 118), 0.78) * 60;
        d[i] = clampByte(r * (1 - hairWeight) + silverBase * hairWeight);
        d[i + 1] = clampByte(g * (1 - hairWeight) + silverBase * 0.985 * hairWeight);
        d[i + 2] = clampByte(b * (1 - hairWeight) + silverBase * 0.955 * hairWeight);
      } else if (isGreenFabric) {
        // Forest-green robe -> weathered dark ochre-yellow veteran war robe
        const strength = Math.min(1, (g - Math.max(r, b) * 0.92) / 36);
        const nr = r * (1 - strength) + (g * 1.24 + 14) * strength;
        const ng = g * (1 - strength) + (g * 0.92 + 4) * strength;
        const nb = b * (1 - strength) + (b * 0.52) * strength;
        d[i] = clampByte(nr);
        d[i + 1] = clampByte(ng);
        d[i + 2] = clampByte(nb);
      } else {
        // Subtle warm bronze-amber patina on neutral iron/leather armor (NEVER whitens dark armor crevices!)
        d[i] = clampByte(r * 1.06 + 4);
        d[i + 1] = clampByte(g * 0.97 + 2);
        d[i + 2] = clampByte(b * 0.84);
      }
    } else if (style === 'caocao_wei') {
      if (isGold) {
        // Enrich dark antique gold trim
        d[i] = clampByte(r * 1.06);
        d[i + 1] = clampByte(g * 0.96);
        d[i + 2] = clampByte(b * 0.78);
      } else {
        // Liu Bei ivory/silver robe -> Wei imperial deep purple-black brocade
        const isLightCloth = lum > 90 && sat < 0.28;
        if (isLightCloth) {
          d[i] = clampByte(r * 0.36 + 18);
          d[i + 1] = clampByte(g * 0.25 + 8);
          d[i + 2] = clampByte(b * 0.48 + 26);
        } else {
          d[i] = clampByte(r * 0.48 + 14);
          d[i + 1] = clampByte(g * 0.36 + 6);
          d[i + 2] = clampByte(b * 0.56 + 18);
        }
      }
    } else if (style === 'xiahoudun_wei') {
      if (isGold) continue;
      // Zhang Fei dark iron/red leather -> Wei cobalt steel-blue heavy plate
      d[i] = clampByte(r * 0.52 + 8);
      d[i + 1] = clampByte(g * 0.72 + 14);
      d[i + 2] = clampByte(b * 1.15 + 34);
    } else if (style === 'xiahouyuan_wei') {
      if (isGold) continue;
      // Guan Yu green robe -> Wei navy-black armor & war tunic
      if (g > r * 1.02 && g > b * 1.02) {
        d[i] = clampByte(r * 0.44 + 8);
        d[i + 1] = clampByte(g * 0.54 + 12);
        d[i + 2] = clampByte(g * 0.96 + 32);
      } else {
        d[i] = clampByte(r * 0.74 + 4);
        d[i + 1] = clampByte(g * 0.8 + 8);
        d[i + 2] = clampByte(b * 1.06 + 18);
      }
    } else if (style === 'zhangliao_wei') {
      if (isGold) continue;
      // Zhao Yun bright silver-white -> Wei deep slate-blue & gunmetal armor
      d[i] = clampByte(r * 0.58 + 10);
      d[i + 1] = clampByte(g * 0.68 + 14);
      d[i + 2] = clampByte(b * 0.96 + 26);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const out = new THREE.CanvasTexture(canvas);
  out.flipY = srcTex.flipY;
  out.colorSpace = THREE.SRGBColorSpace;
  out.wrapS = srcTex.wrapS;
  out.wrapT = srcTex.wrapT;
  out.anisotropy = srcTex.anisotropy;
  out.userData.ownedDerivedTexture = true;
  out.needsUpdate = true;
  return out;
}

/** Clone materials on a derived unit so tinting Cao Cao/Huang Zhong never alters Liu Bei/Guan Yu. */
export function applyDerivedMaterialTint(
  root: THREE.Object3D,
  opts: {
    tintHex?: number;
    emissiveHex?: number;
    metalnessAdd?: number;
    roughnessAdd?: number;
    textureStyle?: DerivedTextureStyle;
  }
): THREE.Material[] {
  const cloned: THREE.Material[] = [];
  if (!opts.tintHex && !opts.emissiveHex && !opts.metalnessAdd && !opts.roughnessAdd && !opts.textureStyle) {
    return cloned;
  }
  const tintColor = opts.tintHex !== undefined ? new THREE.Color(opts.tintHex) : null;

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = mats.map((m) => {
      const c = m.clone();
      cloned.push(c);
      if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const std = c as THREE.MeshStandardMaterial;
        let styledOk = false;
        if (opts.textureStyle && std.map) {
          const styledTex = buildStyledBaseColorTexture(std.map, opts.textureStyle, mesh.geometry);
          if (styledTex) {
            std.map = styledTex;
            styledOk = true;
          }
        }
        if (tintColor && !styledOk) {
          std.color.lerp(tintColor, 0.52);
        }
        if (opts.emissiveHex !== undefined) {
          std.emissive.setHex(opts.emissiveHex);
          std.emissiveIntensity = Math.max(std.emissiveIntensity, 0.14);
        }
        if (opts.metalnessAdd) {
          std.metalness = Math.min(1, Math.max(0, std.metalness + opts.metalnessAdd));
        }
        if (opts.roughnessAdd) {
          std.roughness = Math.min(1, Math.max(0.08, std.roughness + opts.roughnessAdd));
        }
        std.needsUpdate = true;
      }
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
  });

  return cloned;
}

/**
 * Attach Table 2 smooth 3D accessories calibrated in real world metres (character facing +Z, +Y up, +X left).
 * Call ONLY after the character is settled in idle reference pose and updateMatrixWorld(true) has run.
 */
export function attachDerivedAccessories(
  accessories: string[],
  skeleton: SemanticSkeleton,
  recipeScale = 1.0
): THREE.Object3D[] {
  const created: THREE.Object3D[] = [];
  const head = skeleton.head;
  const spine = skeleton.spine2 || skeleton.neck;
  const hips = skeleton.hips;
  const s = Math.max(0.75, Math.min(1.4, recipeScale));

  if (head) head.getWorldPosition(_headPos);
  if (skeleton.headTop) {
    skeleton.headTop.getWorldPosition(_headTopPos);
  } else if (head) {
    _headTopPos.copy(_headPos).add(new THREE.Vector3(0, 0.22 * s, 0));
  }
  if (spine) spine.getWorldPosition(_spinePos);
  if (hips) hips.getWorldPosition(_hipsPos);

  const headSpan = Math.max(0.16 * s, _headTopPos.y - _headPos.y);

  for (const acc of accessories) {
    if (
      acc === 'zhaoyun_ribbons' ||
      acc === 'lubu_plumes' ||
      acc === 'zhuge_bagua_badge' ||
      acc === 'huangzhong_beard' ||
      acc === 'liubei_hairband' ||
      acc === 'dual_scabbard'
    ) {
      // Sculpted directly on the hero GLBs (topknot ribbon, silk sash, waist scabbard, plumed helm) — skip redundant overlays
      continue;
    }

    if (acc === 'caocao_headscarf' && head) {
      const g = buildChancellorCrown(s);
      g.name = 'acc_caocao_headscarf';
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.54, _headPos.z - 0.006 * s);
      _euler.set(-0.04, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if ((acc === 'dual_scabbard' || acc === 'single_scabbard') && hips) {
      const g = new THREE.Group();
      g.name = `acc_${acc}`;
      const makeScabbard = (side: number) => {
        const scGrp = new THREE.Group();
        const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * s, 0.011 * s, 0.52 * s, 8), ACC_MATS.scabbardWood);
        const locket = new THREE.Mesh(new THREE.CylinderGeometry(0.017 * s, 0.016 * s, 0.046 * s, 8), ACC_MATS.goldTrim);
        locket.position.y = 0.23 * s;
        const chape = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * s, 0.009 * s, 0.05 * s, 8), ACC_MATS.goldTrim);
        chape.position.y = -0.24 * s;
        scGrp.add(sc, locket, chape);
        // Tuck neatly across the lower rear waist, well behind arms & sword hilts (zero hand/hilt clipping)
        scGrp.rotation.x = -0.34;
        scGrp.rotation.z = side * 0.24;
        scGrp.position.set(side * 0.14 * s, -0.04 * s, -0.175 * s);
        return scGrp;
      };
      g.add(makeScabbard(1));
      if (acc === 'dual_scabbard') g.add(makeScabbard(-1));
      _pos.copy(_hipsPos);
      _euler.set(0, 0, 0);
      created.push(mountCalibratedAccessory(hips, _pos, _euler, g));
    } else if (acc === 'huangzhong_helm' && head) {
      // Veteran General Huang Zhong's forged iron & gilded phoenix-wing war helmet (定军山鎏金凤翅兜鍪)
      const g = buildHanWarHelmet({
        s,
        bowlMat: ACC_MATS.ironGunmetal,
        trimMat: ACC_MATS.goldTrim,
        accentMat: ACC_MATS.antiqueBronze,
        ornament: 'phoenix_wings',
      });
      g.name = 'acc_huangzhong_helm';
      // Seat cleanly above eyebrows & temples so eyes stay sharp and expressive while crowning the skull
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.56, _headPos.z - 0.008 * s);
      _euler.set(-0.04, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if (acc === 'xiahoudun_eyepatch' && head) {
      const g = new THREE.Group();
      g.name = 'acc_xiahoudun_eyepatch';
      const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.024 * s, 0.024 * s, 0.012 * s, 12), ACC_MATS.blackCloth);
      patch.rotation.x = Math.PI / 2;
      patch.rotation.z = -0.14;
      patch.position.set(0.042 * s, 0.0, 0.108 * s);
      g.add(patch);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.108 * s, 0.0055 * s, 6, 22), ACC_MATS.blackCloth);
      strap.rotation.x = Math.PI / 2;
      strap.rotation.y = 0.16;
      strap.position.set(0, 0.004 * s, 0.004 * s);
      g.add(strap);
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.21, _headPos.z + 0.006 * s);
      _euler.set(0, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if (acc === 'wei_officer_helm' && head) {
      // Wei Blue-Iron General's Crescent War Helmet (征西玄蓝铁弯月兜鍪)
      const g = buildHanWarHelmet({
        s,
        bowlMat: ACC_MATS.weiBlueIron,
        trimMat: ACC_MATS.goldTrim,
        accentMat: ACC_MATS.ironDark,
        ornament: 'crescent_crest',
      });
      g.name = 'acc_wei_officer_helm';
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.56, _headPos.z - 0.008 * s);
      _euler.set(-0.04, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if (acc === 'zhangliao_mantle' && spine) {
      // Layered Wei blue-iron armored shoulder mantle draped cleanly behind spine2 (-Z)
      const g = new THREE.Group();
      g.name = 'acc_zhangliao_mantle';
      const mantle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 * s, 0.25 * s, 0.3 * s, 14, 1, true, Math.PI * 0.54, Math.PI * 0.92),
        ACC_MATS.weiBlueIron
      );
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.185 * s, 0.008 * s, 6, 16, Math.PI * 0.92),
        ACC_MATS.goldTrim
      );
      rim.rotation.x = Math.PI / 2;
      rim.rotation.z = Math.PI * 0.54;
      rim.position.y = 0.145 * s;
      g.add(mantle, rim);
      _pos.set(_spinePos.x, _spinePos.y - 0.03 * s, _spinePos.z - 0.04 * s);
      _euler.set(0, 0, 0);
      created.push(mountCalibratedAccessory(spine, _pos, _euler, g));
    } else if (acc === 'minion_iron_helm' && head) {
      const g = buildHanWarHelmet({
        s: s * 0.96,
        bowlMat: ACC_MATS.ironDark,
        trimMat: ACC_MATS.ironGunmetal,
        accentMat: ACC_MATS.ironDark,
        ornament: 'infantry',
      });
      g.name = 'acc_minion_iron_helm';
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.56, _headPos.z - 0.006 * s);
      _euler.set(-0.04, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if (acc === 'captain_plume_helm' && head) {
      const g = buildHanWarHelmet({
        s,
        bowlMat: ACC_MATS.ironDark,
        trimMat: ACC_MATS.antiqueBronze,
        accentMat: ACC_MATS.ironGunmetal,
        ornament: 'plume_only',
      });
      g.name = 'acc_captain_plume_helm';
      _pos.set(_headPos.x, _headPos.y + headSpan * 0.56, _headPos.z - 0.006 * s);
      _euler.set(-0.04, 0, 0);
      created.push(mountCalibratedAccessory(head, _pos, _euler, g));
    } else if (acc === 'captain_mirror' && spine) {
      // High-gloss reflective metal chest mirror (护心镜) for Base Captains
      const g = new THREE.Group();
      g.name = 'acc_captain_mirror';
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.105 * s, 0.115 * s, 0.022 * s, 16), ACC_MATS.polishedMirror);
      disc.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11 * s, 0.013 * s, 6, 18), ACC_MATS.goldTrim);
      g.add(disc, rim);
      _pos.set(_spinePos.x, _spinePos.y + 0.03 * s, _spinePos.z + 0.14 * s);
      _euler.set(0, 0, 0);
      created.push(mountCalibratedAccessory(spine, _pos, _euler, g));
    }
  }

  return created;
}
