// 100% Real 3D GLB CrowdView:
// - Near-range active SkinnedMesh pool instantiated from user's minion_base.glb with authentic two-handed
//   polearm grip for spearmen/captains/officers AND shield-and-sabre guard for infantry!
// - Mid/far InstancedMesh crowd baked DIRECTLY from user's real minion_base.glb in TWO distinct combat stances
//   (two-handed leveled spear formation + sword/shield infantry) so EVERY soldier holds weapons naturally!
// - Zero per-frame heap allocations in sync().
import * as THREE from 'three';
import { assetManager, type AssetHandle } from '../assets/AssetManager';
import { createWeaponAssembly, disposeWeaponAssembly, type WeaponAssembly } from '../assets/weaponFactory';
import { pbrTextures } from '../world/ProceduralPbrTextures';
import { ST, KIND } from '../sim/crowd/crowd.js';
import { ground } from '../sim/world/map.js';
import { STANDARD_HERO_HEIGHT_M, VISUAL_SCALE_TABLE } from '../config/renderConstants';
import type { QualityPreset } from '../config/qualityConfig';
import type { SimArmyPalette, SimCrowdState } from '../types/simContracts';
import {
  applyHandGripCurl,
  calibrateSocketLocalTransform,
  calibrateWeaponToGripTarget,
  expandSkinnedBoundingVolumes,
  getPalmWorldPosition,
  resolveSemanticSkeleton,
  type SemanticSkeleton,
} from './skeletonUtils';

interface NearSkinnedSlot {
  soldierIndex: number;
  root: THREE.Group;
  model: THREE.Group;
  skeleton: SemanticSkeleton;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  activeClip: string;
  swordAsm: WeaponAssembly;
  spearAsm: WeaponAssembly;
  shieldAsm: WeaponAssembly;
  halberdAsm: WeaponAssembly;
  bowAsm: WeaponAssembly;
  weapons: WeaponAssembly[];
  helmMesh: THREE.Mesh;
  crestMesh: THREE.Mesh;
  mirrorMesh: THREE.Group;
  bannerMesh: THREE.Group;
  bannerClothMesh: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  procBones: Array<{ bone: THREE.Bone; savedQuat: THREE.Quaternion }>;
  hasSavedProc: boolean;
}

interface BakedMinionInstancedAsset {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  handR: THREE.Vector3;
  handL: THREE.Vector3;
  headCrown: THREE.Vector3;
  backAnchor: THREE.Vector3;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _col = new THREE.Color();
const _flashCol = new THREE.Color(0xf6dfbe);
const _warmHitTint = new THREE.Color(0xffe0b2);
const _shieldCol = new THREE.Color(0x9ce2ff);
const _warnCol = new THREE.Color(0xff9c84);
const _boundMin = new THREE.Vector3();
const _boundMax = new THREE.Vector3();
const _boundCenter = new THREE.Vector3();
const _parentInvQuat = new THREE.Quaternion();
const _localAxis = new THREE.Vector3();
const _deltaQuat = new THREE.Quaternion();
const _worldRight = new THREE.Vector3(-1, 0, 0);
const _worldUp = new THREE.Vector3(0, 1, 0);
const _worldFwd = new THREE.Vector3(0, 0, 1);
const _slotQuat = new THREE.Quaternion();
const _palmR = new THREE.Vector3();
const _palmL = new THREE.Vector3();
const _shaftDir = new THREE.Vector3();
const _axisX = new THREE.Vector3();
const _axisY = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _weaponQuat = new THREE.Quaternion();

/** Rotate a bone cleanly around a world-space axis (zero heap allocations, ancestor-only matrix update). */
function rotateBoneWorldAxis(bone: THREE.Object3D | undefined, worldAxis: THREE.Vector3, angleRad: number): void {
  if (!bone || !bone.parent || Math.abs(angleRad) < 1e-5) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_parentInvQuat).invert();
  _localAxis.copy(worldAxis).normalize().applyQuaternion(_parentInvQuat).normalize();
  _deltaQuat.setFromAxisAngle(_localAxis, angleRad);
  bone.quaternion.premultiply(_deltaQuat);
}

/** Build an orthonormal basis quaternion with +Z along `dirZ` and +Y orthogonalized toward `hintUp`. */
function makeBasisQuat(dirZ: THREE.Vector3, hintUp: THREE.Vector3, out: THREE.Quaternion): void {
  _shaftDir.copy(dirZ).normalize();
  _axisX.crossVectors(hintUp, _shaftDir);
  if (_axisX.lengthSq() < 1e-5) {
    _axisX.set(1, 0, 0).cross(_shaftDir);
  }
  _axisX.normalize();
  _axisY.crossVectors(_shaftDir, _axisX).normalize();
  _basisMat.makeBasis(_axisX, _axisY, _shaftDir);
  out.setFromRotationMatrix(_basisMat);
}

/**
 * Paint a rich silk Three Kingdoms war-banner texture (256x512) with woven damask grain,
 * gilt cloud-key border, top hanging sleeve, bold calligraphic faction glyph (魏/蜀/吴/刘/董/曹),
 * and decorative silk fringe at the bottom hem.
 */
function createFactionBannerTexture(glyph: string, clothHex: string, inkHex = '#f6e2a8'): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Rich silk banner base with subtle vertical lighting gradient
  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, clothHex);
  baseGrad.addColorStop(0.55, clothHex);
  baseGrad.addColorStop(1, '#120d0a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Overlay base color softly so bottom stays saturated yet shaded
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = clothHex;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  // 2. Subtle woven silk crosshatch & vertical fabric folds
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < h; y += 6) {
    ctx.fillRect(0, y, w, 2);
  }
  const foldGrad = ctx.createLinearGradient(0, 0, w, 0);
  foldGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
  foldGrad.addColorStop(0.22, 'rgba(255,255,255,0.09)');
  foldGrad.addColorStop(0.5, 'rgba(0,0,0,0.06)');
  foldGrad.addColorStop(0.78, 'rgba(255,255,255,0.08)');
  foldGrad.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, 0, w, h);

  // 3. Top pole hanging loops / gold-embroidered header band
  ctx.fillStyle = 'rgba(18, 12, 8, 0.52)';
  ctx.fillRect(0, 0, w, 28);
  ctx.fillStyle = '#d8b25c';
  ctx.fillRect(0, 26, w, 5);

  // 4. Double gilt brocade frame + corner ornaments
  ctx.strokeStyle = '#d9b562';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 42, w - 28, h - 104);
  ctx.strokeStyle = 'rgba(246, 224, 160, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 52, w - 48, h - 124);

  // Corner brass studs
  ctx.fillStyle = '#ebd082';
  for (const [cx, cy] of [
    [24, 52],
    [w - 24, 52],
    [24, h - 72],
    [w - 24, h - 72],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Traditional circular emblem medallion behind the calligraphy glyph
  const medY = h * 0.44;
  ctx.save();
  ctx.beginPath();
  ctx.arc(w / 2, medY, 78, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16, 10, 8, 0.28)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(232, 198, 114, 0.78)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, medY, 70, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(232, 198, 114, 0.42)';
  ctx.stroke();
  ctx.restore();

  // 6. Bold Three Kingdoms brush calligraphy faction character (魏/蜀/吴/刘/董/曹)
  const label = (glyph || '汉').slice(0, 1);
  ctx.save();
  ctx.font = '900 122px "STKaiti", "KaiTi", "FangSong", "Noto Serif SC", "Microsoft YaHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(18, 10, 6, 0.82)';
  ctx.strokeText(label, w / 2, medY + 4);
  ctx.fillStyle = inkHex;
  ctx.fillText(label, w / 2, medY + 4);
  ctx.restore();

  // 7. Bottom ceremonial silk fringe trim
  const fringeY = h - 56;
  ctx.fillStyle = '#c8a048';
  ctx.fillRect(10, fringeY, w - 20, 6);
  for (let x = 14; x < w - 14; x += 12) {
    ctx.fillStyle = x % 24 === 2 ? '#dfc06e' : '#a88234';
    ctx.fillRect(x, fringeY + 6, 6, 44);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 6, fringeY + 6, 6, 44);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Authentic TWO-HANDED polearm guard stance for spearmen, captains, and enemy officers:
 * - Torso angled slightly into a martial 3/4 stance;
 * - Right hand anchors rear shaft near right hip/waist;
 * - Left hand reaches forward across center-chest to brace the front grip cleanly;
 * - Both fists clench firmly around the shaft so the spear/glaive passes directly through BOTH hands!
 */
function applyMinionPolearmGuard(skel: SemanticSkeleton, rootQuat: THREE.Quaternion): void {
  _worldFwd.set(0, 0, 1).applyQuaternion(rootQuat).normalize();
  _worldUp.set(0, 1, 0).applyQuaternion(rootQuat).normalize();
  _worldRight.set(-1, 0, 0).applyQuaternion(rootQuat).normalize();

  // Negative angle around _worldRight (-X) leans upright spine (+Y) slightly FORWARD (+Z)
  rotateBoneWorldAxis(skel.spine, _worldRight, -0.05);
  rotateBoneWorldAxis(skel.spine2, _worldUp, -0.14);
  rotateBoneWorldAxis(skel.head, _worldUp, 0.12);

  // Rear grip hand (Right): braced forward-right at lower chest / hip level
  rotateBoneWorldAxis(skel.armR, _worldRight, 0.44);
  rotateBoneWorldAxis(skel.armR, _worldUp, 0.18);
  rotateBoneWorldAxis(skel.armR, _worldFwd, -0.14);
  rotateBoneWorldAxis(skel.foreArmR, _worldRight, 0.52);

  // Front support hand (Left): extended forward-inward across chest to steady the shaft
  rotateBoneWorldAxis(skel.armL, _worldRight, 0.86);
  rotateBoneWorldAxis(skel.armL, _worldUp, -0.34);
  rotateBoneWorldAxis(skel.foreArmL, _worldRight, 0.44);

  applyHandGripCurl(skel, 'right', 0.96);
  applyHandGripCurl(skel, 'left', 0.96);
}

/**
 * Sword-and-shield / single-blade infantry combat guard stance:
 * - Right arm holds the Han ring-pommel sabre ready at waist-forward height;
 * - Left arm raises shield/guard hand defensively in front of chest;
 * - Natural torso readiness eliminates stiff single-arm mannequin look.
 */
function applyMinionSwordShieldGuard(skel: SemanticSkeleton, rootQuat: THREE.Quaternion): void {
  _worldFwd.set(0, 0, 1).applyQuaternion(rootQuat).normalize();
  _worldUp.set(0, 1, 0).applyQuaternion(rootQuat).normalize();
  _worldRight.set(-1, 0, 0).applyQuaternion(rootQuat).normalize();

  rotateBoneWorldAxis(skel.spine, _worldRight, -0.04);
  rotateBoneWorldAxis(skel.spine2, _worldUp, 0.08);
  rotateBoneWorldAxis(skel.head, _worldUp, -0.08);

  // Right sabre arm ready forward-outward
  rotateBoneWorldAxis(skel.armR, _worldRight, 0.52);
  rotateBoneWorldAxis(skel.armR, _worldFwd, -0.2);
  rotateBoneWorldAxis(skel.foreArmR, _worldRight, 0.48);

  // Left shield/guard arm bracing across front-left chest
  rotateBoneWorldAxis(skel.armL, _worldRight, 0.72);
  rotateBoneWorldAxis(skel.armL, _worldUp, -0.18);
  rotateBoneWorldAxis(skel.armL, _worldFwd, 0.12);
  rotateBoneWorldAxis(skel.foreArmL, _worldRight, 0.56);

  applyHandGripCurl(skel, 'right', 0.95);
  applyHandGripCurl(skel, 'left', 0.95);
}

/**
 * Procedural full-body bipedal running / marching gait for minion_base.glb (which ships without a baked run clip):
 * Drives alternating thigh swing, natural backward knee flexion, ankle roll, forward charging torso lean,
 * counter-rotating shoulders, and rhythmic arm pump — completely eliminating rigid "sliding mannequin" motion!
 */
function applyMinionRunStride(
  skel: SemanticSkeleton,
  rootQuat: THREE.Quaternion,
  phase: number,
  runBlend: number,
  isPolearm: boolean
): void {
  if (runBlend <= 0.02) return;
  const k = Math.min(1, runBlend);
  _worldFwd.set(0, 0, 1).applyQuaternion(rootQuat).normalize();
  _worldUp.set(0, 1, 0).applyQuaternion(rootQuat).normalize();
  _worldRight.set(-1, 0, 0).applyQuaternion(rootQuat).normalize();

  const swing = Math.sin(phase);
  const cosP = Math.cos(phase);

  // Alternating hip/thigh stride (+angle around worldRight swings hanging leg forward +Z)
  const thighL = swing * 0.62 * k;
  const thighR = -swing * 0.62 * k;
  // Natural backward knee flexion (-angle around worldRight bends shin backward -Z), peaks during swing lift
  const kneeL = (0.14 + Math.max(0, cosP) * 0.72 + Math.max(0, -swing) * 0.22) * k;
  const kneeR = (0.14 + Math.max(0, -cosP) * 0.72 + Math.max(0, swing) * 0.22) * k;

  rotateBoneWorldAxis(skel.thighL, _worldRight, thighL);
  rotateBoneWorldAxis(skel.shinL, _worldRight, -kneeL);
  rotateBoneWorldAxis(skel.footL, _worldRight, (kneeL * 0.35 - thighL * 0.2) * 0.8);

  rotateBoneWorldAxis(skel.thighR, _worldRight, thighR);
  rotateBoneWorldAxis(skel.shinR, _worldRight, -kneeR);
  rotateBoneWorldAxis(skel.footR, _worldRight, (kneeR * 0.35 - thighR * 0.2) * 0.8);

  // Dynamic FORWARD charge lean (-angle around worldRight pitches upright spine forward +Z) & balanced torso twist
  rotateBoneWorldAxis(skel.spine, _worldRight, -0.11 * k);
  rotateBoneWorldAxis(skel.spine, _worldFwd, swing * 0.028 * k);
  rotateBoneWorldAxis(skel.spine2, _worldUp, -swing * 0.11 * k);
  rotateBoneWorldAxis(skel.head, _worldUp, swing * 0.08 * k);
  rotateBoneWorldAxis(skel.head, _worldRight, 0.08 * k);

  if (isPolearm) {
    // Subtle braced polearm thrusting cadence while sprinting
    rotateBoneWorldAxis(skel.armR, _worldRight, -swing * 0.1 * k);
    rotateBoneWorldAxis(skel.armL, _worldRight, swing * 0.1 * k);
  } else {
    // Crisp opposite-arm infantry sprint swing while keeping sabre & shield raised
    rotateBoneWorldAxis(skel.armR, _worldRight, swing * 0.22 * k);
    rotateBoneWorldAxis(skel.armL, _worldRight, -swing * 0.18 * k);
  }
}

/**
 * Bake the user's real minion_base.glb SkinnedMesh in a specific combat stance (either two-handed polearm
 * or sword-and-shield) and optional running stride pose into a static BufferGeometry with 100% original UVs.
 */
function bakeMinionCombatInstancedAsset(
  handle: AssetHandle,
  baseScaleFactor: number,
  stance: 'sword' | 'polearm',
  stridePhase?: number
): BakedMinionInstancedAsset {
  const tpl = handle.template;
  const tempRoot = new THREE.Group();
  const model = handle.instantiate();
  model.scale.setScalar(baseScaleFactor);
  model.position.y = tpl.feetOffsetY * baseScaleFactor;
  tempRoot.add(model);

  const skel = resolveSemanticSkeleton(model);
  const mixer = new THREE.AnimationMixer(model);
  const idleClip = tpl.animations.find((c) => c.name === 'idle') || tpl.animations[0];
  if (idleClip) {
    mixer.clipAction(idleClip).play();
    mixer.update(0.05);
  }
  tempRoot.updateMatrixWorld(true);
  if (stance === 'polearm') {
    applyMinionPolearmGuard(skel, _slotQuat.identity());
  } else {
    applyMinionSwordShieldGuard(skel, _slotQuat.identity());
  }
  if (typeof stridePhase === 'number') {
    applyMinionRunStride(skel, _slotQuat.identity(), stridePhase, 0.95, stance === 'polearm');
  }
  tempRoot.updateMatrixWorld(true);

  const handR = new THREE.Vector3(-0.24, 1.04, 0.3);
  const handL = new THREE.Vector3(0.2, 1.12, 0.48);
  const headCrown = new THREE.Vector3(0, 1.66, 0);
  const backAnchor = new THREE.Vector3(0, 1.32, -0.15);

  getPalmWorldPosition(skel.handR, skel.handRMid, skel.foreArmR, handR);
  getPalmWorldPosition(skel.handL, skel.handLMid, skel.foreArmL, handL);
  if (skel.head) {
    const hBase = new THREE.Vector3();
    skel.head.getWorldPosition(hBase);
    if (skel.headTop) {
      skel.headTop.getWorldPosition(headCrown);
      headCrown.y = hBase.y + (headCrown.y - hBase.y) * 0.56;
    } else {
      headCrown.copy(hBase).add(new THREE.Vector3(0, 0.12, 0));
    }
  }
  if (skel.spine2) {
    skel.spine2.getWorldPosition(backAnchor);
    backAnchor.z -= 0.14;
  }

  const found: { skinned: THREE.SkinnedMesh | null; mesh: THREE.Mesh | null } = {
    skinned: null,
    mesh: null,
  };
  model.traverse((obj) => {
    if (!found.skinned && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found.skinned = obj as THREE.SkinnedMesh;
    } else if (!found.mesh && (obj as THREE.Mesh).isMesh) {
      found.mesh = obj as THREE.Mesh;
    }
  });

  const sourceSkinned = found.skinned;
  const targetMesh: THREE.Mesh | null = sourceSkinned || found.mesh;
  if (!targetMesh || !targetMesh.geometry) {
    throw new Error('minion_base.glb missing renderable mesh geometry');
  }

  const srcGeo = targetMesh.geometry;
  const posAttr = srcGeo.getAttribute('position');
  const uvAttr = srcGeo.getAttribute('uv');
  const vCount = posAttr.count;
  const bakedPos = new Float32Array(vCount * 3);
  const v = new THREE.Vector3();

  if (sourceSkinned) {
    sourceSkinned.skeleton.update();
    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(posAttr, i);
      sourceSkinned.applyBoneTransform(i, v);
      v.applyMatrix4(targetMesh.matrixWorld);
      bakedPos[i * 3] = v.x;
      bakedPos[i * 3 + 1] = v.y;
      bakedPos[i * 3 + 2] = v.z;
    }
  } else {
    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(targetMesh.matrixWorld);
      bakedPos[i * 3] = v.x;
      bakedPos[i * 3 + 1] = v.y;
      bakedPos[i * 3 + 2] = v.z;
    }
  }

  const bakedGeo = new THREE.BufferGeometry();
  bakedGeo.setAttribute('position', new THREE.BufferAttribute(bakedPos, 3));
  if (uvAttr) {
    bakedGeo.setAttribute('uv', uvAttr.clone());
  }
  if (srcGeo.index) {
    bakedGeo.setIndex(srcGeo.index.clone());
  }
  bakedGeo.computeVertexNormals();
  bakedGeo.computeBoundingBox();
  bakedGeo.computeBoundingSphere();

  const origMat = Array.isArray(targetMesh.material) ? targetMesh.material[0] : targetMesh.material;
  const clonedMat = (origMat ? origMat.clone() : new THREE.MeshStandardMaterial({ color: 0xffffff })) as THREE.MeshStandardMaterial;
  clonedMat.color.setHex(0xffffff);
  clonedMat.shadowSide = THREE.FrontSide;
  clonedMat.envMapIntensity = 0.72;
  for (const tex of [clonedMat.map, clonedMat.normalMap, clonedMat.roughnessMap, clonedMat.metalnessMap]) {
    if (tex && tex.anisotropy < 4) tex.anisotropy = 4;
  }

  mixer.stopAllAction();
  mixer.uncacheRoot(model);

  return { geometry: bakedGeo, material: clonedMat, handR, handL, headCrown, backAnchor };
}

/**
 * Bake the final resting frame of minion_base.glb's real `fall` animation into a flat-on-ground
 * static BufferGeometry, normalizing its lowest vertex to y = +0.018m so fallen soldiers ALWAYS
 * lie naturally flush on the terrain instead of tipping upright-stanced meshes onto their backs/faces.
 */
function bakeMinionFallenGeometry(handle: AssetHandle, baseScaleFactor: number): THREE.BufferGeometry {
  const tpl = handle.template;
  const tempRoot = new THREE.Group();
  const model = handle.instantiate();
  model.scale.setScalar(baseScaleFactor);
  model.position.y = tpl.feetOffsetY * baseScaleFactor;
  tempRoot.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const fallClip = tpl.animations.find((c) => c.name === 'fall') || tpl.animations[0];
  if (fallClip) {
    const act = mixer.clipAction(fallClip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.play();
    mixer.update(Math.max(0.05, fallClip.duration - 0.03));
  }
  tempRoot.updateMatrixWorld(true);

  const found: { skinned: THREE.SkinnedMesh | null; mesh: THREE.Mesh | null } = {
    skinned: null,
    mesh: null,
  };
  model.traverse((obj) => {
    if (!found.skinned && (obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found.skinned = obj as THREE.SkinnedMesh;
    } else if (!found.mesh && (obj as THREE.Mesh).isMesh) {
      found.mesh = obj as THREE.Mesh;
    }
  });

  const sourceSkinned = found.skinned;
  const targetMesh: THREE.Mesh | null = sourceSkinned || found.mesh;
  if (!targetMesh || !targetMesh.geometry) {
    throw new Error('minion_base.glb missing renderable mesh geometry for fallen batch');
  }

  const srcGeo = targetMesh.geometry;
  const posAttr = srcGeo.getAttribute('position');
  const uvAttr = srcGeo.getAttribute('uv');
  const vCount = posAttr.count;
  const bakedPos = new Float32Array(vCount * 3);
  const v = new THREE.Vector3();
  let minY = Infinity;

  if (sourceSkinned) {
    sourceSkinned.skeleton.update();
    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(posAttr, i);
      sourceSkinned.applyBoneTransform(i, v);
      v.applyMatrix4(targetMesh.matrixWorld);
      bakedPos[i * 3] = v.x;
      bakedPos[i * 3 + 1] = v.y;
      bakedPos[i * 3 + 2] = v.z;
      if (v.y < minY) minY = v.y;
    }
  } else {
    for (let i = 0; i < vCount; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(targetMesh.matrixWorld);
      bakedPos[i * 3] = v.x;
      bakedPos[i * 3 + 1] = v.y;
      bakedPos[i * 3 + 2] = v.z;
      if (v.y < minY) minY = v.y;
    }
  }

  // Shift entire supine geometry so its lowest surface rests cleanly on top of the terrain (+0.018m)
  if (Number.isFinite(minY)) {
    const liftY = 0.018 - minY;
    for (let i = 0; i < vCount; i++) {
      bakedPos[i * 3 + 1] += liftY;
    }
  }

  const bakedGeo = new THREE.BufferGeometry();
  bakedGeo.setAttribute('position', new THREE.BufferAttribute(bakedPos, 3));
  if (uvAttr) {
    bakedGeo.setAttribute('uv', uvAttr.clone());
  }
  if (srcGeo.index) {
    bakedGeo.setIndex(srcGeo.index.clone());
  }
  bakedGeo.computeVertexNormals();
  bakedGeo.computeBoundingBox();
  bakedGeo.computeBoundingSphere();

  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  return bakedGeo;
}

function mergeTexturedGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const list = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    totalVerts += ng.attributes.position.count;
    return ng;
  });
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let pOff = 0;
  let uOff = 0;
  for (const ng of list) {
    ng.computeVertexNormals();
    const pa = ng.attributes.position.array as Float32Array;
    const na = ng.attributes.normal.array as Float32Array;
    const ua = ng.attributes.uv?.array as Float32Array | undefined;
    pos.set(pa, pOff);
    norm.set(na, pOff);
    if (ua) uv.set(ua, uOff);
    pOff += pa.length;
    uOff += (pa.length / 3) * 2;
    ng.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export class CrowdView {
  readonly root = new THREE.Group();

  private handle: AssetHandle;
  private quality: QualityPreset;
  private baseScaleFactor: number;

  // 100% Real minion_base.glb InstancedMesh batches:
  // - bodyBatch / bodyRunABatch / bodyRunBBatch: sword/shield infantry (standing + left/right running strides)
  // - polearmBodyBatch / polearmRunABatch / polearmRunBBatch: two-handed polearm infantry (standing + running strides)
  private bodyBatch: THREE.InstancedMesh;
  private bodyRunABatch: THREE.InstancedMesh;
  private bodyRunBBatch: THREE.InstancedMesh;
  private polearmBodyBatch: THREE.InstancedMesh;
  private polearmRunABatch: THREE.InstancedMesh;
  private polearmRunBBatch: THREE.InstancedMesh;
  private fallenBodyBatch: THREE.InstancedMesh;
  private spearBatch: THREE.InstancedMesh;
  private swordBatch: THREE.InstancedMesh;
  private bowBatch: THREE.InstancedMesh;
  private shieldBatch: THREE.InstancedMesh;
  private helmBatch: THREE.InstancedMesh;
  private bannerPoleBatch: THREE.InstancedMesh;
  private foeBannerClothBatch: THREE.InstancedMesh;
  private allyBannerClothBatch: THREE.InstancedMesh;
  private telegraphBatch: THREE.InstancedMesh;

  private foeBannerTex: THREE.CanvasTexture;
  private allyBannerTex: THREE.CanvasTexture;
  private foeBannerMat: THREE.MeshStandardMaterial;
  private allyBannerMat: THREE.MeshStandardMaterial;

  private nearPool: NearSkinnedSlot[] = [];
  private nearSharedDisposables: Array<{ dispose(): void }> = [];
  private nearAssigned = new Uint8Array(400);
  private nearReselectCounter = 0;
  private visibleCount = 0;
  private disposed = false;

  // Vivid faction banner/pennant/shield colors
  private foeFactionColor = new THREE.Color(0x9a2c24);
  private foeOfficerFactionColor = new THREE.Color(0x2e4c8c);
  private allyFactionColor = new THREE.Color(0x28784c);
  private captainFactionColor = new THREE.Color(0xc29238);

  // Natural skin-preserving body tints with subtle faction warmth/coolness
  private foeBodyTint = new THREE.Color(0xe8d0cc);
  private foeOfficerBodyTint = new THREE.Color(0xc8d2e8);
  private allyBodyTint = new THREE.Color(0xd2e8da);
  private captainBodyTint = new THREE.Color(0xf0e0c0);
  private shieldBodyTint = new THREE.Color(0xd8dde6);

  private constructor(handle: AssetHandle, maxSlots: number, quality: QualityPreset) {
    this.handle = handle;
    this.quality = quality;
    this.root.name = 'crowd_view';

    const tpl = handle.template;
    this.baseScaleFactor = STANDARD_HERO_HEIGHT_M / tpl.measuredHeight;

    // 1a. Sword/shield/bearer infantry baked meshes (stand + alternating left/right running strides sharing 1 material)
    const bakedSword = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'sword');
    const bakedSwordRunA = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'sword', Math.PI * 0.5);
    const bakedSwordRunB = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'sword', -Math.PI * 0.5);
    bakedSwordRunA.material.dispose();
    bakedSwordRunB.material.dispose();

    this.bodyBatch = new THREE.InstancedMesh(bakedSword.geometry, bakedSword.material, maxSlots);
    this.bodyBatch.castShadow = false;
    this.bodyBatch.receiveShadow = false;
    this.bodyBatch.count = 0;

    this.bodyRunABatch = new THREE.InstancedMesh(bakedSwordRunA.geometry, bakedSword.material, maxSlots);
    this.bodyRunABatch.castShadow = false;
    this.bodyRunABatch.receiveShadow = false;
    this.bodyRunABatch.count = 0;

    this.bodyRunBBatch = new THREE.InstancedMesh(bakedSwordRunB.geometry, bakedSword.material, maxSlots);
    this.bodyRunBBatch.castShadow = false;
    this.bodyRunBBatch.receiveShadow = false;
    this.bodyRunBBatch.count = 0;

    // 1b. Two-handed polearm infantry baked meshes (stand + alternating left/right running strides sharing 1 material)
    const bakedPolearm = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'polearm');
    const bakedPolearmRunA = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'polearm', Math.PI * 0.5);
    const bakedPolearmRunB = bakeMinionCombatInstancedAsset(handle, this.baseScaleFactor, 'polearm', -Math.PI * 0.5);
    bakedPolearmRunA.material.dispose();
    bakedPolearmRunB.material.dispose();

    this.polearmBodyBatch = new THREE.InstancedMesh(bakedPolearm.geometry, bakedPolearm.material, maxSlots);
    this.polearmBodyBatch.castShadow = false;
    this.polearmBodyBatch.receiveShadow = false;
    this.polearmBodyBatch.count = 0;

    this.polearmRunABatch = new THREE.InstancedMesh(bakedPolearmRunA.geometry, bakedPolearm.material, maxSlots);
    this.polearmRunABatch.castShadow = false;
    this.polearmRunABatch.receiveShadow = false;
    this.polearmRunABatch.count = 0;

    this.polearmRunBBatch = new THREE.InstancedMesh(bakedPolearmRunB.geometry, bakedPolearm.material, maxSlots);
    this.polearmRunBBatch.castShadow = false;
    this.polearmRunBBatch.receiveShadow = false;
    this.polearmRunBBatch.count = 0;

    // 1c. Supine fallen-soldier batch baked from the real `fall` clip end-pose (flat on terrain, zero tip-over artifacts)
    const bakedFallenGeo = bakeMinionFallenGeometry(handle, this.baseScaleFactor);
    this.fallenBodyBatch = new THREE.InstancedMesh(bakedFallenGeo, bakedSword.material, maxSlots);
    this.fallenBodyBatch.castShadow = false;
    this.fallenBodyBatch.receiveShadow = false;
    this.fallenBodyBatch.count = 0;

    const steelTex = pbrTextures.forgedSteel;
    const timberTex = pbrTextures.timber;

    // 2. Forged 3D infantry spear aligned EXACTLY through BOTH palms of the baked two-handed polearm soldier!
    const spearDir = new THREE.Vector3().subVectors(bakedPolearm.handL, bakedPolearm.handR);
    if (spearDir.lengthSq() < 1e-4) {
      spearDir.set(0.18, 0.28, 0.94);
    }
    spearDir.normalize();
    // Ensure leveled forward-upward battle pitch so formation spears point menacingly forward, not skyward
    if (spearDir.y < 0.16) {
      spearDir.y = 0.22;
      spearDir.normalize();
    }
    const spearQuat = new THREE.Quaternion();
    makeBasisQuat(spearDir, new THREE.Vector3(0, 1, 0), spearQuat);
    const spearMat4 = new THREE.Matrix4().compose(bakedPolearm.handR, spearQuat, new THREE.Vector3(1, 1, 1));

    const shaft = new THREE.CylinderGeometry(0.015, 0.017, 1.72, 7);
    shaft.rotateX(Math.PI / 2);
    shaft.translate(0, 0, 0.36);
    const collar = new THREE.CylinderGeometry(0.023, 0.018, 0.08, 7);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, 0, 1.24);
    const spearHead = new THREE.ConeGeometry(0.03, 0.36, 4);
    spearHead.rotateX(Math.PI / 2);
    spearHead.scale(1.0, 0.42, 1.0);
    spearHead.translate(0, 0, 1.44);
    const spearGeo = mergeTexturedGeos([shaft, collar, spearHead]);
    spearGeo.applyMatrix4(spearMat4);

    this.spearBatch = new THREE.InstancedMesh(
      spearGeo,
      new THREE.MeshStandardMaterial({
        color: 0xc8d2de,
        map: steelTex.map,
        normalMap: steelTex.normalMap,
        roughnessMap: steelTex.roughnessMap,
        metalness: 0.78,
        roughness: 0.34,
      }),
      maxSlots
    );
    this.spearBatch.castShadow = false;
    this.spearBatch.count = 0;

    // 3. Forged Han ring-pommel sabre aligned cleanly to sword-stance right fist
    const hilt = new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6);
    hilt.rotateX(Math.PI / 2);
    const guard = new THREE.BoxGeometry(0.075, 0.022, 0.024);
    guard.translate(0, 0, 0.09);
    const blade = new THREE.ConeGeometry(0.034, 0.7, 4);
    blade.rotateX(Math.PI / 2);
    blade.scale(1.0, 0.3, 1.0);
    blade.translate(0, 0, 0.44);
    const swordGeo = mergeTexturedGeos([hilt, guard, blade]);
    swordGeo.rotateX(-0.34);
    swordGeo.rotateY(-0.14);
    swordGeo.translate(bakedSword.handR.x, bakedSword.handR.y, bakedSword.handR.z + 0.02);
    this.swordBatch = new THREE.InstancedMesh(
      swordGeo,
      new THREE.MeshStandardMaterial({
        color: 0xdce4ee,
        map: steelTex.map,
        normalMap: steelTex.normalMap,
        roughnessMap: steelTex.roughnessMap,
        metalness: 0.86,
        roughness: 0.26,
      }),
      maxSlots
    );
    this.swordBatch.count = 0;

    // 3b. Curved Han wooden bow + back quiver for far-range KIND.ARCHER instanced soldiers
    const bowArc = new THREE.TorusGeometry(0.46, 0.017, 6, 12, Math.PI * 0.78);
    bowArc.rotateZ(Math.PI * 0.61);
    bowArc.rotateY(Math.PI * 0.5);
    bowArc.translate(bakedSword.handL.x - 0.02, bakedSword.handL.y + 0.02, bakedSword.handL.z + 0.14);
    const bowString = new THREE.CylinderGeometry(0.005, 0.005, 0.86, 4);
    bowString.translate(bakedSword.handL.x - 0.02, bakedSword.handL.y + 0.02, bakedSword.handL.z - 0.01);
    const quiver = new THREE.CylinderGeometry(0.048, 0.036, 0.48, 6);
    quiver.rotateZ(-0.28);
    quiver.translate(bakedSword.backAnchor.x - 0.1, bakedSword.backAnchor.y + 0.1, bakedSword.backAnchor.z - 0.07);
    const bowGeo = mergeTexturedGeos([bowArc, bowString, quiver]);
    this.bowBatch = new THREE.InstancedMesh(
      bowGeo,
      new THREE.MeshStandardMaterial({
        color: 0x9b6d3c,
        map: timberTex.map,
        normalMap: timberTex.normalMap,
        roughnessMap: timberTex.roughnessMap,
        metalness: 0.12,
        roughness: 0.66,
      }),
      maxSlots
    );
    this.bowBatch.castShadow = false;
    this.bowBatch.count = 0;

    // 4. Beveled wood & iron infantry shield held in baked sword-stance left fist
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.21, -0.3);
    shieldShape.lineTo(0.21, -0.3);
    shieldShape.lineTo(0.24, 0.24);
    shieldShape.lineTo(0, 0.34);
    shieldShape.lineTo(-0.24, 0.24);
    shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    shieldGeo.center();
    shieldGeo.rotateY(0.24);
    shieldGeo.translate(bakedSword.handL.x + 0.04, bakedSword.handL.y, bakedSword.handL.z + 0.08);
    this.shieldBatch = new THREE.InstancedMesh(
      shieldGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: timberTex.map,
        normalMap: timberTex.normalMap,
        roughnessMap: timberTex.roughnessMap,
        metalness: 0.28,
        roughness: 0.56,
      }),
      maxSlots
    );
    this.shieldBatch.castShadow = false;
    this.shieldBatch.count = 0;

    // 5. Forged iron Han infantry helmet seated snugly on minion crown
    const helmDome = new THREE.SphereGeometry(0.118, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const helmBrim = new THREE.TorusGeometry(0.12, 0.012, 6, 14);
    helmBrim.rotateX(Math.PI / 2);
    const helmGeo = mergeTexturedGeos([helmDome, helmBrim]);
    helmGeo.translate(bakedSword.headCrown.x, bakedSword.headCrown.y, bakedSword.headCrown.z - 0.005);
    this.helmBatch = new THREE.InstancedMesh(
      helmGeo,
      new THREE.MeshStandardMaterial({
        color: 0x525b6e,
        map: steelTex.map,
        normalMap: steelTex.normalMap,
        roughnessMap: steelTex.roughnessMap,
        metalness: 0.78,
        roughness: 0.36,
      }),
      maxSlots
    );
    this.helmBatch.count = 0;

    // 6. Ornate Three Kingdoms standard-bearer war banners (ONLY on KIND.BEARER):
    // Split into lacquered hardwood pole + gilt spearhead finial (`bannerPoleBatch`) and dual faction
    // calligraphic silk banner cloths (`foeBannerClothBatch` / `allyBannerClothBatch`) showing 魏/蜀/吴/刘/董/曹!
    this.foeBannerTex = createFactionBannerTexture('魏', '#9c2820', '#f6e2a8');
    this.allyBannerTex = createFactionBannerTexture('蜀', '#286c42', '#f6e2a8');
    this.foeBannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.foeBannerTex,
      roughness: 0.72,
      metalness: 0.06,
      side: THREE.FrontSide,
    });
    this.allyBannerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.allyBannerTex,
      roughness: 0.72,
      metalness: 0.06,
      side: THREE.FrontSide,
    });

    const bPole = new THREE.CylinderGeometry(0.017, 0.02, 2.48, 6);
    bPole.translate(0, 1.24, 0);
    const bCross = new THREE.CylinderGeometry(0.013, 0.013, 0.62, 5);
    bCross.rotateZ(Math.PI / 2);
    bCross.translate(0.31, 2.34, 0);
    const bFinial = new THREE.ConeGeometry(0.036, 0.16, 6);
    bFinial.translate(0, 2.55, 0);
    const bTassel = new THREE.CylinderGeometry(0.028, 0.014, 0.12, 6);
    bTassel.translate(0, 2.44, 0);
    const bannerPoleGeo = mergeTexturedGeos([bPole, bCross, bFinial, bTassel]);
    bannerPoleGeo.translate(bakedSword.backAnchor.x + 0.14, 0.56, bakedSword.backAnchor.z - 0.04);
    this.bannerPoleBatch = new THREE.InstancedMesh(
      bannerPoleGeo,
      new THREE.MeshStandardMaterial({
        color: 0x5c3c22,
        map: timberTex.map,
        normalMap: timberTex.normalMap,
        roughness: 0.62,
        metalness: 0.18,
      }),
      64
    );
    this.bannerPoleBatch.count = 0;

    // Double-sided back-to-back PlaneGeometry (FrontSide each, 0.008m apart) so calligraphy glyphs read
    // LEFT-TO-RIGHT cleanly from BOTH front and rear camera angles (never horizontally mirrored)!
    const clothFront = new THREE.PlaneGeometry(0.56, 1.12);
    clothFront.translate(0, 0, 0.004);
    const clothBack = new THREE.PlaneGeometry(0.56, 1.12);
    clothBack.rotateY(Math.PI);
    clothBack.translate(0, 0, -0.004);
    const bannerClothGeo = mergeTexturedGeos([clothFront, clothBack]);
    bannerClothGeo.translate(bakedSword.backAnchor.x + 0.14 + 0.31, 0.56 + 1.76, bakedSword.backAnchor.z - 0.04);
    this.foeBannerClothBatch = new THREE.InstancedMesh(bannerClothGeo, this.foeBannerMat, 48);
    this.foeBannerClothBatch.count = 0;
    this.allyBannerClothBatch = new THREE.InstancedMesh(bannerClothGeo, this.allyBannerMat, 48);
    this.allyBannerClothBatch.count = 0;

    // 7. Crisp red telegraph warning ring on ground under active attacking enemies
    const warnGeo = new THREE.RingGeometry(0.52, 0.82, 20);
    warnGeo.rotateX(-Math.PI / 2);
    warnGeo.translate(0, 0.08, 0);
    this.telegraphBatch = new THREE.InstancedMesh(
      warnGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff3a24,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      32
    );
    this.telegraphBatch.count = 0;
    this.telegraphBatch.frustumCulled = false;

    this.root.add(
      this.bodyBatch,
      this.bodyRunABatch,
      this.bodyRunBBatch,
      this.polearmBodyBatch,
      this.polearmRunABatch,
      this.polearmRunBBatch,
      this.fallenBodyBatch,
      this.spearBatch,
      this.swordBatch,
      this.bowBatch,
      this.shieldBatch,
      this.helmBatch,
      this.bannerPoleBatch,
      this.foeBannerClothBatch,
      this.allyBannerClothBatch,
      this.telegraphBatch
    );

    this.buildNearSkinnedPool(quality.nearSkinnedSoldiers);
  }

  static async create(maxSlots: number, quality: QualityPreset): Promise<CrowdView> {
    const [handle] = await Promise.all([
      assetManager.acquire('char_minion'),
      assetManager.preloadWeapons(['weapon_shield_minion', 'weapon_guanyu']),
    ]);
    return new CrowdView(handle, maxSlots, quality);
  }

  private buildNearSkinnedPool(count: number): void {
    const tpl = this.handle.template;
    const steelTex = pbrTextures.forgedSteel;

    const sharedHelmGeo = new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54);
    const sharedHelmMat = new THREE.MeshStandardMaterial({
      color: 0x4b5466,
      map: steelTex.map,
      normalMap: steelTex.normalMap,
      roughnessMap: steelTex.roughnessMap,
      metalness: 0.78,
      roughness: 0.34,
    });
    const sharedCrestGeo = new THREE.ConeGeometry(0.024, 0.13, 8);
    const sharedCrestMat = new THREE.MeshStandardMaterial({ color: 0xcc2824, roughness: 0.58 });
    const sharedPoleGeo = new THREE.CylinderGeometry(0.015, 0.018, 2.25, 6);
    const sharedPoleMat = new THREE.MeshStandardMaterial({ color: 0x4f321c, roughness: 0.68, metalness: 0.12 });
    const sharedCrossGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.58, 5);
    sharedCrossGeo.rotateZ(Math.PI / 2);
    const sharedFinialGeo = new THREE.ConeGeometry(0.032, 0.14, 6);
    const sharedFinialMat = new THREE.MeshStandardMaterial({ color: 0xd8b254, roughness: 0.28, metalness: 0.82 });
    const nearClothF = new THREE.PlaneGeometry(0.54, 1.06);
    nearClothF.translate(0, 0, 0.004);
    const nearClothB = new THREE.PlaneGeometry(0.54, 1.06);
    nearClothB.rotateY(Math.PI);
    nearClothB.translate(0, 0, -0.004);
    const sharedClothGeo = mergeTexturedGeos([nearClothF, nearClothB]);
    // High-gloss polished metal chest mirror (护心镜) for Base Captains (instant crowd silhouette recognition)
    const sharedMirrorDiscGeo = new THREE.CylinderGeometry(0.115, 0.125, 0.024, 16);
    sharedMirrorDiscGeo.rotateX(Math.PI / 2);
    const sharedMirrorRimGeo = new THREE.TorusGeometry(0.12, 0.014, 6, 18);
    const sharedMirrorMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf8,
      metalness: 0.74,
      roughness: 0.24,
      emissive: 0x262e3a,
      emissiveIntensity: 0.22,
    });
    this.nearSharedDisposables.push(
      sharedHelmGeo,
      sharedHelmMat,
      sharedCrestGeo,
      sharedCrestMat,
      sharedPoleGeo,
      sharedPoleMat,
      sharedCrossGeo,
      sharedFinialGeo,
      sharedFinialMat,
      sharedClothGeo,
      sharedMirrorDiscGeo,
      sharedMirrorRimGeo,
      sharedMirrorMat
    );

    const tmpPos = new THREE.Vector3();
    const tmpHead = new THREE.Vector3();
    const tmpHeadTop = new THREE.Vector3();
    const tmpSpine = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler();
    const tmpMat = new THREE.Matrix4();
    const unitScale = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < count; i++) {
      const slotRoot = new THREE.Group();
      slotRoot.visible = false;
      const model = this.handle.instantiate();
      model.scale.setScalar(this.baseScaleFactor);
      model.position.y = tpl.feetOffsetY * this.baseScaleFactor;
      slotRoot.add(model);

      const shadowCasterCap = this.quality.shadows ? (this.quality.tier === 'high' ? 12 : 8) : 0;
      const slotCastsShadow = i < shadowCasterCap;
      const materials: THREE.MeshStandardMaterial[] = [];
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          const orig = Array.isArray(m.material) ? m.material[0] : m.material;
          const cloned = orig.clone() as THREE.MeshStandardMaterial;
          cloned.shadowSide = THREE.FrontSide;
          cloned.envMapIntensity = 0.72;
          materials.push(cloned);
          m.material = cloned;
          m.castShadow = slotCastsShadow;
          m.receiveShadow = false;
        }
      });

      const skel = resolveSemanticSkeleton(model);

      const mixer = new THREE.AnimationMixer(model);
      const actions = new Map<string, THREE.AnimationAction>();
      for (const clip of tpl.animations) {
        const act = mixer.clipAction(clip);
        act.setLoop(clip.name === 'idle' ? THREE.LoopRepeat : THREE.LoopOnce, clip.name === 'idle' ? Infinity : 1);
        act.clampWhenFinished = clip.name !== 'idle';
        actions.set(clip.name, act);
      }
      actions.get('idle')?.play();
      mixer.update(0.05);
      slotRoot.updateMatrixWorld(true);

      // Capture CLEAN idle mixer quaternions BEFORE any procedural guard offsets!
      const procBones: Array<{ bone: THREE.Bone; savedQuat: THREE.Quaternion }> = [];
      for (const b of [
        skel.hips,
        skel.spine,
        skel.spine1,
        skel.spine2,
        skel.head,
        skel.armR,
        skel.foreArmR,
        skel.armL,
        skel.foreArmL,
        skel.thighL,
        skel.shinL,
        skel.footL,
        skel.thighR,
        skel.shinR,
        skel.footR,
      ]) {
        if (b) procBones.push({ bone: b, savedQuat: b.quaternion.clone() });
      }

      applyMinionSwordShieldGuard(skel, _slotQuat.identity());
      slotRoot.updateMatrixWorld(true);

      const swordAsm = createWeaponAssembly('wpn_short_sword');
      const spearAsm = createWeaponAssembly('wpn_spear_silver', 'short');
      const shieldAsm = createWeaponAssembly('wpn_shield');
      const halberdAsm = createWeaponAssembly('wpn_guandao', 'simplified');
      const bowAsm = createWeaponAssembly('wpn_bow', 'simplified');
      for (const asm of [swordAsm, spearAsm, shieldAsm, halberdAsm, bowAsm]) {
        asm.root.traverse((obj) => {
          obj.frustumCulled = false;
        });
        asm.secondary?.traverse((obj) => {
          obj.frustumCulled = false;
        });
      }

      const handR = skel.handR || skel.foreArmR;
      const handL = skel.handL || skel.foreArmL;
      if (handR) {
        getPalmWorldPosition(skel.handR, skel.handRMid, skel.foreArmR, tmpPos);
        tmpEuler.set(-0.46, -0.14, 0);
        tmpQuat.setFromEuler(tmpEuler);
        for (const asm of [swordAsm, spearAsm, halberdAsm]) {
          calibrateWeaponToGripTarget(handR, tmpPos, tmpQuat, asm.root, asm.grip.position);
          asm.root.visible = false;
          handR.add(asm.root);
        }
      } else {
        for (const asm of [swordAsm, spearAsm, halberdAsm]) {
          asm.root.visible = false;
          model.add(asm.root);
        }
      }

      if (handL) {
        getPalmWorldPosition(skel.handL, skel.handLMid, skel.foreArmL, tmpPos);
        tmpEuler.set(0, 0.3, 0);
        tmpQuat.setFromEuler(tmpEuler);
        calibrateWeaponToGripTarget(handL, tmpPos, tmpQuat, shieldAsm.root, shieldAsm.grip.position);
        shieldAsm.root.visible = false;
        handL.add(shieldAsm.root);

        tmpEuler.set(0, 0, 0);
        tmpQuat.setFromEuler(tmpEuler);
        calibrateWeaponToGripTarget(handL, tmpPos, tmpQuat, bowAsm.root, bowAsm.grip.position);
        bowAsm.root.visible = false;
        handL.add(bowAsm.root);
      } else {
        shieldAsm.root.visible = false;
        bowAsm.root.visible = false;
        model.add(shieldAsm.root, bowAsm.root);
      }

      if (bowAsm.secondary) {
        bowAsm.secondary.visible = false;
        if (skel.spine2) {
          skel.spine2.getWorldPosition(tmpSpine);
          tmpPos.set(tmpSpine.x - 0.04, tmpSpine.y + 0.06, tmpSpine.z - 0.16);
          tmpEuler.set(0.08, 0, 0.12);
          tmpQuat.setFromEuler(tmpEuler);
          tmpMat.compose(tmpPos, tmpQuat, unitScale);
          calibrateSocketLocalTransform(skel.spine2, tmpMat, bowAsm.secondary);
          skel.spine2.add(bowAsm.secondary);
        } else {
          model.add(bowAsm.secondary);
        }
      }

      // Gleaming chest mirror breastplate (护心镜) mounted on spine2 for Base Captains
      const mirrorMesh = new THREE.Group();
      mirrorMesh.add(
        new THREE.Mesh(sharedMirrorDiscGeo, sharedMirrorMat),
        new THREE.Mesh(sharedMirrorRimGeo, sharedFinialMat)
      );
      mirrorMesh.visible = false;
      if (skel.spine2) {
        skel.spine2.getWorldPosition(tmpSpine);
        tmpPos.set(tmpSpine.x, tmpSpine.y + 0.03, tmpSpine.z + 0.145);
        tmpQuat.identity();
        tmpMat.compose(tmpPos, tmpQuat, unitScale);
        calibrateSocketLocalTransform(skel.spine2, tmpMat, mirrorMesh);
        skel.spine2.add(mirrorMesh);
      } else {
        model.add(mirrorMesh);
      }

      const helmMesh = new THREE.Mesh(sharedHelmGeo, sharedHelmMat);
      helmMesh.visible = false;
      const crestMesh = new THREE.Mesh(sharedCrestGeo, sharedCrestMat);
      crestMesh.visible = false;
      if (skel.head) {
        skel.head.getWorldPosition(tmpHead);
        if (skel.headTop) {
          skel.headTop.getWorldPosition(tmpHeadTop);
        } else {
          tmpHeadTop.copy(tmpHead).add(new THREE.Vector3(0, 0.22, 0));
        }
        const headSpan = Math.max(0.15, tmpHeadTop.y - tmpHead.y);
        tmpPos.set(tmpHead.x, tmpHead.y + headSpan * 0.54, tmpHead.z - 0.005);
        tmpQuat.identity();
        tmpMat.compose(tmpPos, tmpQuat, unitScale);
        calibrateSocketLocalTransform(skel.head, tmpMat, helmMesh);
        skel.head.add(helmMesh);

        tmpPos.set(tmpHead.x, tmpHead.y + headSpan * 0.54 + 0.145, tmpHead.z - 0.02);
        tmpEuler.set(-0.32, 0, 0);
        tmpQuat.setFromEuler(tmpEuler);
        tmpMat.compose(tmpPos, tmpQuat, unitScale);
        calibrateSocketLocalTransform(skel.head, tmpMat, crestMesh);
        skel.head.add(crestMesh);
      } else {
        model.add(helmMesh, crestMesh);
      }

      const bannerMesh = new THREE.Group();
      const pole = new THREE.Mesh(sharedPoleGeo, sharedPoleMat);
      pole.position.set(0, 1.0, 0);
      const cross = new THREE.Mesh(sharedCrossGeo, sharedPoleMat);
      cross.position.set(0.28, 2.02, 0);
      const finial = new THREE.Mesh(sharedFinialGeo, sharedFinialMat);
      finial.position.set(0, 2.18, 0);
      const bannerClothMesh = new THREE.Mesh(sharedClothGeo, this.foeBannerMat);
      bannerClothMesh.position.set(0.28, 1.48, 0);
      bannerMesh.add(pole, cross, finial, bannerClothMesh);
      bannerMesh.visible = false;

      if (skel.spine2) {
        skel.spine2.getWorldPosition(tmpSpine);
        tmpPos.set(tmpSpine.x, tmpSpine.y - 0.05, tmpSpine.z - 0.14);
        tmpQuat.identity();
        tmpMat.compose(tmpPos, tmpQuat, unitScale);
        calibrateSocketLocalTransform(skel.spine2, tmpMat, bannerMesh);
        skel.spine2.add(bannerMesh);
      } else {
        model.add(bannerMesh);
      }

      expandSkinnedBoundingVolumes(model, 2.2 / this.baseScaleFactor);

      // Restore clean pre-guard bone quaternions so slot starts cleanly from idle
      for (let b = 0; b < procBones.length; b++) {
        procBones[b].bone.quaternion.copy(procBones[b].savedQuat);
      }

      this.root.add(slotRoot);
      this.nearPool.push({
        soldierIndex: -1,
        root: slotRoot,
        model,
        skeleton: skel,
        mixer,
        actions,
        activeClip: 'idle',
        swordAsm,
        spearAsm,
        shieldAsm,
        halberdAsm,
        bowAsm,
        weapons: [swordAsm, spearAsm, shieldAsm, halberdAsm, bowAsm],
        helmMesh,
        crestMesh,
        mirrorMesh,
        bannerMesh,
        bannerClothMesh,
        materials,
        procBones,
        hasSavedProc: true,
      });
    }
  }

  setArmyPalette(army: SimArmyPalette | undefined): void {
    if (!army) return;
    const foeUi = army.foe?.ui || '#8c2820';
    const allyUi = army.ally?.ui || '#2a6844';
    this.foeFactionColor.set(foeUi).lerp(new THREE.Color(0x4a2420), 0.38);
    this.allyFactionColor.set(allyUi).lerp(new THREE.Color(0x224634), 0.38);

    // Rebuild crisp Three Kingdoms calligraphy banner textures for both enemy & allied standard-bearers
    const foeGlyph = army.foe?.glyph || (army.foe?.name?.zh || '魏').slice(0, 1);
    const foeFlag = army.foe?.flag || '#9c2820';
    const foeInk = army.foe?.ink || '#f6e2a8';
    const allyGlyph = army.ally?.glyph || (army.ally?.name?.zh || '蜀').slice(0, 1);
    const allyFlag = army.ally?.flag || '#286c42';
    const allyInk = army.ally?.ink || '#f6e2a8';

    const nextFoeTex = createFactionBannerTexture(foeGlyph, foeFlag, foeInk);
    const nextAllyTex = createFactionBannerTexture(allyGlyph, allyFlag, allyInk);
    this.foeBannerTex.dispose();
    this.allyBannerTex.dispose();
    this.foeBannerTex = nextFoeTex;
    this.allyBannerTex = nextAllyTex;
    this.foeBannerMat.map = this.foeBannerTex;
    this.foeBannerMat.needsUpdate = true;
    this.allyBannerMat.map = this.allyBannerTex;
    this.allyBannerMat.needsUpdate = true;
  }

  setQuality(quality: QualityPreset): void {
    this.quality = quality;
    this.bodyBatch.castShadow = false;
    this.bodyRunABatch.castShadow = false;
    this.bodyRunBBatch.castShadow = false;
    this.polearmBodyBatch.castShadow = false;
    this.polearmRunABatch.castShadow = false;
    this.polearmRunBBatch.castShadow = false;
    this.fallenBodyBatch.castShadow = false;
    this.spearBatch.castShadow = false;
    this.swordBatch.castShadow = false;
    this.bowBatch.castShadow = false;
    this.shieldBatch.castShadow = false;
    this.helmBatch.castShadow = false;
    this.bannerPoleBatch.castShadow = false;
    this.foeBannerClothBatch.castShadow = false;
    this.allyBannerClothBatch.castShadow = false;
    const shadowCasterCap = quality.shadows ? (quality.tier === 'high' ? 12 : 8) : 0;
    for (let idx = 0; idx < this.nearPool.length; idx++) {
      const slot = this.nearPool[idx];
      const slotCastsShadow = idx < shadowCasterCap;
      slot.model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).castShadow = slotCastsShadow;
        }
      });
    }
  }

  getVisibleCount(): number {
    return this.visibleCount;
  }

  private getUnitScale(kind: number, isOfficer: boolean): number {
    if (isOfficer || kind === KIND.OFFICER) return VISUAL_SCALE_TABLE.minion_officer;
    if (kind === KIND.CAPTAIN) return VISUAL_SCALE_TABLE.minion_captain;
    if (kind === KIND.SHIELD) return VISUAL_SCALE_TABLE.minion_shield;
    if (kind === KIND.ARCHER) return VISUAL_SCALE_TABLE.minion_archer;
    if (kind === KIND.BEARER) return VISUAL_SCALE_TABLE.minion_bearer;
    return VISUAL_SCALE_TABLE.minion_sword;
  }

  sync(crowd: SimCrowdState | null | undefined, heroX: number, heroZ: number, dt: number, animTimeScale = 1): void {
    if (this.disposed || !crowd) return;

    const T = crowd.T;
    const N = crowd.N;
    const cullR2 = this.quality.crowdCullDist * this.quality.crowdCullDist;
    const nearR2 = 15.5 * 15.5;

    const poolCount = Math.min(this.nearPool.length, this.quality.nearSkinnedSoldiers);
    const reselect = this.nearReselectCounter++ % 6 === 0;
    this.nearAssigned.fill(0);

    // Sticky slot assignment: keep every valid in-range soldier pinned to its EXISTING NearSkinnedSlot
    // so dying / downed / attacking animations NEVER reset or jitter from slot shuffling!
    for (let p = 0; p < poolCount; p++) {
      const slot = this.nearPool[p];
      const idx = slot.soldierIndex;
      if (idx >= 0 && idx < T) {
        const s = crowd.st[idx];
        const dx = crowd.x[idx] - heroX;
        const dz = crowd.z[idx] - heroZ;
        // Keep dead soldiers in their nearPool slot until the fall clip settles (~1.2s),
        // then seamlessly hand off to fallenBodyBatch (which shares the exact same flat end-pose!).
        const keepDead = s === ST.DEAD && crowd.stT[idx] < 72;
        if (s !== ST.OFF && (s !== ST.DEAD || keepDead) && dx * dx + dz * dz <= nearR2 * 1.25 && !this.nearAssigned[idx]) {
          this.nearAssigned[idx] = 1;
          this.updateNearSlot(slot, crowd, idx, idx >= N, dt * animTimeScale, false);
          continue;
        }
      }
      slot.soldierIndex = -1;
      slot.root.visible = false;
    }

    // Fill FREE slots with nearest unassigned ACTIVE soldiers (amortized max 6 fills/reselect to avoid post-Musou spikes)
    if (reselect) {
      let filledThisTick = 0;
      for (let p = 0; p < poolCount && filledThisTick < 6; p++) {
        const slot = this.nearPool[p];
        if (slot.soldierIndex >= 0) continue;
        let bestIdx = -1;
        let bestD2 = nearR2;
        for (let i = 0; i < T; i++) {
          const s = crowd.st[i];
          if (s === ST.OFF || s === ST.DEAD || this.nearAssigned[i]) continue;
          const dx = crowd.x[i] - heroX;
          const dz = crowd.z[i] - heroZ;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          slot.soldierIndex = bestIdx;
          this.nearAssigned[bestIdx] = 1;
          filledThisTick++;
          this.updateNearSlot(slot, crowd, bestIdx, bestIdx >= N, dt * animTimeScale, true);
        }
      }
    }
    for (let p = poolCount; p < this.nearPool.length; p++) {
      this.nearPool[p].soldierIndex = -1;
      this.nearPool[p].root.visible = false;
    }

    // 2. Pack remaining visible soldiers into dual-stance & alternating-stride InstancedMesh batches
    let bodyN = 0;
    let bodyRunAN = 0;
    let bodyRunBN = 0;
    let polearmBodyN = 0;
    let polearmRunAN = 0;
    let polearmRunBN = 0;
    let fallenBodyN = 0;
    let spearN = 0;
    let swordN = 0;
    let bowN = 0;
    let shieldN = 0;
    let helmN = 0;
    let bannerPoleN = 0;
    let foeBannerN = 0;
    let allyBannerN = 0;
    let warnN = 0;

    _boundMin.set(Infinity, Infinity, Infinity);
    _boundMax.set(-Infinity, -Infinity, -Infinity);

    for (let i = 0; i < T; i++) {
      const s = crowd.st[i];
      if (s === ST.OFF) continue;

      const sx = crowd.x[i] as number;
      const sz = crowd.z[i] as number;
      const dx = sx - heroX;
      const dz = sz - heroZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > cullR2) continue;

      const isAlly = i >= N;
      const isOfficer = crowd.type[i] === 1;
      const kind = crowd.kind[i] as number;
      const gy = ground(sx, sz);
      const sy = gy + (crowd.y[i] as number);

      if (!isAlly && s === ST.ATTACK && crowd.wind[i] && warnN < 32) {
        const pulse = 0.9 + 0.25 * Math.sin(crowd.stT[i] * 0.45);
        _pos.set(sx, gy + 0.05, sz);
        _quat.identity();
        _scale.set(pulse, 1, pulse);
        _mat4.compose(_pos, _quat, _scale);
        this.telegraphBatch.setMatrixAt(warnN++, _mat4);
      }

      if (this.nearAssigned[i]) continue;

      const unitScale = this.getUnitScale(kind, isOfficer);
      const yaw = crowd.yaw[i] as number;
      const rx = crowd.rx[i] as number;
      const vx = (crowd.vx?.[i] as number) || 0;
      const vz = (crowd.vz?.[i] as number) || 0;
      const moveSpeed = Math.hypot(vx, vz);
      const isFallen = s === ST.DEAD || s === ST.DOWN;
      const isMoving = (s === ST.ADVANCE || s === ST.GUARD || s === ST.IDLE) && (moveSpeed > 0.35 || s === ST.ADVANCE);
      const runPhase = (crowd.phase[i] as number) * 1.45;
      const runSwing = Math.sin(runPhase);
      const bob = isMoving ? Math.abs(runSwing) * 0.11 : 0;
      const strideRoll = isMoving ? runSwing * 0.032 : 0;
      const marchPitch = isMoving ? 0.06 : 0;

      // Fallen soldiers use the dedicated baked supine geometry (already flat on terrain with rx = 0);
      // upright soldiers only inherit sim `rx` while airborne or getting up, NEVER while sprinting!
      const deadSink = s === ST.DEAD && crowd.stT[i] > 165 ? Math.min(0.45, ((crowd.stT[i] - 165) / 45) * 0.45) : 0;
      const airOrGetupRx = s === ST.AIR || s === ST.GETUP ? rx : 0;
      if (isFallen) {
        _pos.set(sx, gy - deadSink, sz);
        _euler.set(0, yaw, 0, 'YXZ');
      } else {
        _pos.set(sx, sy + bob, sz);
        _euler.set(airOrGetupRx + marchPitch, yaw, strideRoll, 'YXZ');
      }
      _quat.setFromEuler(_euler);
      _scale.setScalar(unitScale);
      _mat4.compose(_pos, _quat, _scale);

      if (sx < _boundMin.x) _boundMin.x = sx;
      if (sy < _boundMin.y) _boundMin.y = sy;
      if (sz < _boundMin.z) _boundMin.z = sz;
      if (sx > _boundMax.x) _boundMax.x = sx;
      if (sy > _boundMax.y) _boundMax.y = sy;
      if (sz > _boundMax.z) _boundMax.z = sz;

      if (crowd.shieldBlockF && crowd.shieldBlockF[i] > 0) {
        _col.copy(_shieldCol);
      } else if (crowd.flash[i] > 0) {
        _col.copy(_flashCol);
      } else if (!isAlly && s === ST.ATTACK && crowd.wind[i]) {
        _col.copy(_warnCol);
      } else if (isAlly) {
        _col.copy(this.allyBodyTint);
      } else if (isOfficer) {
        _col.copy(this.foeOfficerBodyTint);
      } else if (kind === KIND.CAPTAIN) {
        _col.copy(this.captainBodyTint);
      } else if (kind === KIND.SHIELD) {
        _col.copy(this.shieldBodyTint);
      } else {
        _col.copy(this.foeBodyTint);
      }

      const isPolearmSoldier = kind === KIND.SPEAR || kind === KIND.CAPTAIN || isOfficer;
      if (isFallen) {
        this.fallenBodyBatch.setMatrixAt(fallenBodyN, _mat4);
        this.fallenBodyBatch.setColorAt(fallenBodyN, _col);
        fallenBodyN++;
      } else if (isPolearmSoldier) {
        if (isMoving) {
          if (runSwing >= 0) {
            this.polearmRunABatch.setMatrixAt(polearmRunAN, _mat4);
            this.polearmRunABatch.setColorAt(polearmRunAN, _col);
            polearmRunAN++;
          } else {
            this.polearmRunBBatch.setMatrixAt(polearmRunBN, _mat4);
            this.polearmRunBBatch.setColorAt(polearmRunBN, _col);
            polearmRunBN++;
          }
        } else {
          this.polearmBodyBatch.setMatrixAt(polearmBodyN, _mat4);
          this.polearmBodyBatch.setColorAt(polearmBodyN, _col);
          polearmBodyN++;
        }
      } else if (isMoving) {
        if (runSwing >= 0) {
          this.bodyRunABatch.setMatrixAt(bodyRunAN, _mat4);
          this.bodyRunABatch.setColorAt(bodyRunAN, _col);
          bodyRunAN++;
        } else {
          this.bodyRunBBatch.setMatrixAt(bodyRunBN, _mat4);
          this.bodyRunBBatch.setColorAt(bodyRunBN, _col);
          bodyRunBN++;
        }
      } else {
        this.bodyBatch.setMatrixAt(bodyN, _mat4);
        this.bodyBatch.setColorAt(bodyN, _col);
        bodyN++;
      }

      if (s !== ST.DEAD && s !== ST.DOWN) {
        const factionCol = isAlly
          ? this.allyFactionColor
          : isOfficer
            ? this.foeOfficerFactionColor
            : kind === KIND.CAPTAIN
              ? this.captainFactionColor
              : this.foeFactionColor;

        if (isPolearmSoldier) {
          this.spearBatch.setMatrixAt(spearN++, _mat4);
        } else if (kind === KIND.ARCHER) {
          this.bowBatch.setMatrixAt(bowN++, _mat4);
        } else if (kind === KIND.SWORD || kind === KIND.SHIELD || kind === KIND.BEARER) {
          this.swordBatch.setMatrixAt(swordN++, _mat4);
        }
        if (kind === KIND.SHIELD) {
          this.shieldBatch.setMatrixAt(shieldN, _mat4);
          this.shieldBatch.setColorAt(shieldN, factionCol);
          shieldN++;
        }
        if (kind === KIND.SHIELD || kind === KIND.CAPTAIN || isOfficer) {
          this.helmBatch.setMatrixAt(helmN++, _mat4);
        }
        if (kind === KIND.BEARER && bannerPoleN < 64) {
          this.bannerPoleBatch.setMatrixAt(bannerPoleN++, _mat4);
          if (isAlly && allyBannerN < 48) {
            this.allyBannerClothBatch.setMatrixAt(allyBannerN++, _mat4);
          } else if (!isAlly && foeBannerN < 48) {
            this.foeBannerClothBatch.setMatrixAt(foeBannerN++, _mat4);
          }
        }
      }
    }

    this.bodyBatch.count = bodyN;
    this.bodyRunABatch.count = bodyRunAN;
    this.bodyRunBBatch.count = bodyRunBN;
    this.polearmBodyBatch.count = polearmBodyN;
    this.polearmRunABatch.count = polearmRunAN;
    this.polearmRunBBatch.count = polearmRunBN;
    this.fallenBodyBatch.count = fallenBodyN;
    this.spearBatch.count = spearN;
    this.swordBatch.count = swordN;
    this.bowBatch.count = bowN;
    this.shieldBatch.count = shieldN;
    this.helmBatch.count = helmN;
    this.bannerPoleBatch.count = bannerPoleN;
    this.foeBannerClothBatch.count = foeBannerN;
    this.allyBannerClothBatch.count = allyBannerN;
    this.telegraphBatch.count = warnN;

    for (const b of [
      this.bodyBatch,
      this.bodyRunABatch,
      this.bodyRunBBatch,
      this.polearmBodyBatch,
      this.polearmRunABatch,
      this.polearmRunBBatch,
      this.fallenBodyBatch,
    ]) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    this.spearBatch.instanceMatrix.needsUpdate = true;
    this.swordBatch.instanceMatrix.needsUpdate = true;
    this.bowBatch.instanceMatrix.needsUpdate = true;
    this.shieldBatch.instanceMatrix.needsUpdate = true;
    if (this.shieldBatch.instanceColor) this.shieldBatch.instanceColor.needsUpdate = true;
    this.helmBatch.instanceMatrix.needsUpdate = true;
    this.bannerPoleBatch.instanceMatrix.needsUpdate = true;
    this.foeBannerClothBatch.instanceMatrix.needsUpdate = true;
    this.allyBannerClothBatch.instanceMatrix.needsUpdate = true;
    this.telegraphBatch.instanceMatrix.needsUpdate = true;

    const totalInstanced = bodyN + bodyRunAN + bodyRunBN + polearmBodyN + polearmRunAN + polearmRunBN + fallenBodyN;
    if (totalInstanced > 0) {
      _boundCenter.addVectors(_boundMin, _boundMax).multiplyScalar(0.5);
      const radius = _boundMin.distanceTo(_boundMax) * 0.5 + 3.5;
      for (const batch of [
        this.bodyBatch,
        this.bodyRunABatch,
        this.bodyRunBBatch,
        this.polearmBodyBatch,
        this.polearmRunABatch,
        this.polearmRunBBatch,
        this.fallenBodyBatch,
        this.spearBatch,
        this.swordBatch,
        this.shieldBatch,
        this.helmBatch,
        this.bannerPoleBatch,
        this.foeBannerClothBatch,
        this.allyBannerClothBatch,
      ]) {
        if (!batch.boundingSphere) batch.boundingSphere = new THREE.Sphere();
        batch.boundingSphere.center.copy(_boundCenter);
        batch.boundingSphere.radius = radius;
      }
    }

    this.visibleCount = totalInstanced + poolCount;
  }

  private updateNearSlot(
    slot: NearSkinnedSlot,
    crowd: SimCrowdState,
    i: number,
    isAlly: boolean,
    dt: number,
    newlyAssigned: boolean
  ): void {
    const s = crowd.st[i];
    const isOfficer = crowd.type[i] === 1;
    const kind = crowd.kind[i];
    const sx = crowd.x[i];
    const sz = crowd.z[i];
    const gy = ground(sx, sz);
    const sy = gy + crowd.y[i];
    const unitScale = this.getUnitScale(kind, isOfficer);

    const vx = (crowd.vx?.[i] as number) || 0;
    const vz = (crowd.vz?.[i] as number) || 0;
    const moveSpeed = Math.hypot(vx, vz);
    const wantClip =
      s === ST.DEAD || s === ST.DOWN || s === ST.AIR
        ? 'fall'
        : s === ST.HURT || s === ST.KNOCK
          ? 'hit_to_body_01'
          : s === ST.ATTACK
            ? 'chop'
            : 'idle';

    const stridePhase = (crowd.phase[i] as number) * 1.45;
    const runBlend =
      wantClip === 'idle'
        ? Math.min(1, Math.max(moveSpeed / 2.4, s === ST.ADVANCE ? 0.55 : 0))
        : 0;
    const runBob = runBlend > 0.02 ? Math.abs(Math.sin(stridePhase)) * 0.095 * runBlend : 0;

    // Crucial: the 'fall' skeletal clip ALREADY rotates the body flat onto the floor; NEVER stack sim crowd.rx (~90°)
    // on top of it, and NEVER leak residual rx onto upright running/guarding soldiers!
    const applyRx = wantClip === 'fall' ? 0 : s === ST.GETUP ? crowd.rx[i] : 0;
    const fallGroundLift = wantClip === 'fall' ? 0.09 : 0;

    slot.root.visible = true;
    slot.root.position.set(sx, sy + runBob + fallGroundLift, sz);
    slot.root.rotation.set(applyRx, crowd.yaw[i], 0, 'YXZ');
    slot.root.scale.setScalar(unitScale);

    const isPolearm = kind === KIND.SPEAR || kind === KIND.CAPTAIN || isOfficer;
    slot.swordAsm.root.visible = kind === KIND.SWORD || kind === KIND.SHIELD || kind === KIND.BEARER;
    slot.spearAsm.root.visible = kind === KIND.SPEAR;
    slot.shieldAsm.root.visible = kind === KIND.SHIELD;
    slot.halberdAsm.root.visible = kind === KIND.CAPTAIN || isOfficer;
    slot.bowAsm.root.visible = kind === KIND.ARCHER;
    if (slot.bowAsm.secondary) slot.bowAsm.secondary.visible = kind === KIND.ARCHER;
    slot.helmMesh.visible = kind === KIND.SHIELD || kind === KIND.CAPTAIN || isOfficer;
    slot.crestMesh.visible = kind === KIND.CAPTAIN || isOfficer;
    slot.mirrorMesh.visible = kind === KIND.CAPTAIN || isOfficer;
    slot.bannerMesh.visible = kind === KIND.BEARER;
    if (kind === KIND.BEARER) {
      const targetBannerMat = isAlly ? this.allyBannerMat : this.foeBannerMat;
      if (slot.bannerClothMesh.material !== targetBannerMat) {
        slot.bannerClothMesh.material = targetBannerMat;
      }
    }

    if (isAlly) {
      _col.copy(this.allyBodyTint);
    } else if (isOfficer) {
      _col.copy(this.foeOfficerBodyTint);
    } else if (kind === KIND.CAPTAIN) {
      _col.copy(this.captainBodyTint);
    } else if (kind === KIND.SHIELD) {
      _col.copy(this.shieldBodyTint);
    } else {
      _col.copy(this.foeBodyTint);
    }

    const isFlashing = crowd.flash[i] > 0;
    const isShieldBlocking = !!(crowd.shieldBlockF && crowd.shieldBlockF[i] > 0);
    if (isShieldBlocking) {
      _col.lerp(_shieldCol, 0.45);
    } else if (isFlashing) {
      // Subtle warm highlight preserving full armor/skin shading (NEVER flat white silhouette!)
      _col.lerp(_warmHitTint, 0.24);
    } else if (!isAlly && s === ST.ATTACK && crowd.wind[i]) {
      _col.lerp(_warnCol, 0.35);
    }
    for (const mat of slot.materials) {
      mat.color.copy(_col);
      if (isFlashing) {
        mat.emissive.setHex(0xc86e20);
        mat.emissiveIntensity = 0.2;
      } else if (isShieldBlocking) {
        mat.emissive.setHex(0x40b8f0);
        mat.emissiveIntensity = 0.35;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }

    if (wantClip !== slot.activeClip || newlyAssigned) {
      const prev = slot.actions.get(slot.activeClip);
      const next = slot.actions.get(wantClip) || slot.actions.get('idle');
      if (next) {
        if (newlyAssigned) {
          // CRITICAL: Stop ALL previously clamped clips (especially `fall` which has clampWhenFinished=true!)
          // so a newly-assigned running soldier NEVER ghost-blends 50% fall + 50% idle (35-45° sideways tilt)!
          for (const act of slot.actions.values()) {
            if (act !== next) act.stop();
          }
          next.reset().setEffectiveWeight(1).play();
          if (wantClip === 'fall' && (s === ST.DEAD || s === ST.DOWN) && crowd.stT[i] > 18) {
            next.time = Math.max(0, next.getClip().duration - 0.02);
          }
        } else {
          // Stop any third stale clip before crossfading prev -> next
          for (const act of slot.actions.values()) {
            if (act !== next && act !== prev) act.stop();
          }
          next.reset().setEffectiveWeight(1).play();
          if (prev && prev !== next) {
            next.crossFadeFrom(prev, 0.08, false);
          }
        }
      }
      slot.activeClip = wantClip;
    }
    if (slot.hasSavedProc) {
      for (let b = 0; b < slot.procBones.length; b++) {
        slot.procBones[b].bone.quaternion.copy(slot.procBones[b].savedQuat);
      }
    }
    slot.mixer.update(Math.min(0.05, Math.max(0, dt)));
    for (let b = 0; b < slot.procBones.length; b++) {
      slot.procBones[b].savedQuat.copy(slot.procBones[b].bone.quaternion);
    }
    slot.hasSavedProc = true;

    slot.root.updateMatrixWorld(true);
    slot.root.getWorldQuaternion(_slotQuat);

    if (wantClip === 'idle') {
      if (isPolearm) {
        applyMinionPolearmGuard(slot.skeleton, _slotQuat);
      } else {
        applyMinionSwordShieldGuard(slot.skeleton, _slotQuat);
      }
      if (runBlend > 0.02) {
        applyMinionRunStride(slot.skeleton, _slotQuat, stridePhase, runBlend, isPolearm);
      }
      // Second world-matrix refresh is only needed for polearm two-hand palm alignment below
      if (isPolearm) {
        slot.root.updateMatrixWorld(true);
      }
    } else {
      applyHandGripCurl(slot.skeleton, 'right', 0.95);
      applyHandGripCurl(slot.skeleton, 'left', 0.95);
    }

    // Dynamically align near-range spearmen / captains polearms THROUGH BOTH PALMS so grip is never single-handed!
    if (isPolearm && wantClip !== 'fall') {
      const activeAsm = kind === KIND.SPEAR ? slot.spearAsm : slot.halberdAsm;
      const handR = slot.skeleton.handR || slot.skeleton.foreArmR;
      const hasR = getPalmWorldPosition(slot.skeleton.handR, slot.skeleton.handRMid, slot.skeleton.foreArmR, _palmR);
      const hasL = getPalmWorldPosition(slot.skeleton.handL, slot.skeleton.handLMid, slot.skeleton.foreArmL, _palmL);
      if (handR && hasR && hasL) {
        const dist = _palmR.distanceTo(_palmL);
        if (dist >= 0.14 && dist <= 0.85) {
          _shaftDir.subVectors(_palmL, _palmR).normalize();
          _worldUp.set(0, 1, 0).applyQuaternion(_slotQuat).normalize();
          if (wantClip === 'idle' && _shaftDir.y < 0.14) {
            _shaftDir.y = 0.18;
            _shaftDir.normalize();
          }
          makeBasisQuat(_shaftDir, _worldUp, _weaponQuat);
          calibrateWeaponToGripTarget(handR, _palmR, _weaponQuat, activeAsm.root, activeAsm.grip.position);
        }
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const disposedMats = new Set<THREE.Material>();
    for (const batch of [
      this.bodyBatch,
      this.bodyRunABatch,
      this.bodyRunBBatch,
      this.polearmBodyBatch,
      this.polearmRunABatch,
      this.polearmRunBBatch,
      this.fallenBodyBatch,
      this.spearBatch,
      this.swordBatch,
      this.bowBatch,
      this.shieldBatch,
      this.helmBatch,
      this.bannerPoleBatch,
      this.foeBannerClothBatch,
      this.allyBannerClothBatch,
      this.telegraphBatch,
    ]) {
      batch.geometry.dispose();
      const mat = batch.material as THREE.Material;
      if (!disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
      batch.dispose();
    }
    this.foeBannerTex.dispose();
    this.allyBannerTex.dispose();
    for (const slot of this.nearPool) {
      slot.mixer.stopAllAction();
      slot.mixer.uncacheRoot(slot.model);
      for (const w of slot.weapons) disposeWeaponAssembly(w);
      slot.weapons.length = 0;
      for (const m of slot.materials) m.dispose();
    }
    this.nearPool.length = 0;
    for (const d of this.nearSharedDisposables) d.dispose();
    this.nearSharedDisposables.length = 0;
    this.root.removeFromParent();
    this.handle.release();
  }
}
