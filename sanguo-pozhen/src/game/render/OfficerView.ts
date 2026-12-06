// Unified smooth 3D GLB OfficerView (shared across playable hero, boss/ally story actors, select stage, and result stage).
// Calibrates all derived accessories and weapons in settled idle reference pose, pins weapon grips
// to independent anatomical palm landmarks, and maintains zero-allocation two-handed polearm alignment.
import * as THREE from 'three';
import { assetManager, type AssetHandle } from '../assets/AssetManager';
import {
  CORE_ASSETS,
  DERIVED_UNIT_RECIPES,
  getRequiredWeaponGlbs,
  type AnimClipBinding,
  type DerivedUnitRecipe,
} from '../assets/manifest';
import { createWeaponAssembly, disposeWeaponAssembly, type WeaponAssembly } from '../assets/weaponFactory';
import { applyDerivedMaterialTint, attachDerivedAccessories } from '../assets/accessories';
import { STANDARD_HERO_HEIGHT_M } from '../config/renderConstants';
import {
  applyHandGripCurl,
  calibrateSocketLocalTransform,
  calibrateWeaponToGripTarget,
  expandSkinnedBoundingVolumes,
  getPalmWorldPosition,
  prepareSeamlessIdleClip,
  resolveSemanticSkeleton,
  stripClipRootTravelXZ,
  type SemanticSkeleton,
} from './skeletonUtils';

export type OfficerAnimState =
  | 'idle'
  | 'run'
  | 'attackLight'
  | 'attackHeavy'
  | 'dodge'
  | 'jump'
  | 'hurt'
  | 'musou'
  | 'victory'
  | 'taunt'
  | 'dead';

const _targetMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _targetPos = new THREE.Vector3();
const _targetScale = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler();
const _tipA = new THREE.Vector3();
const _tipB = new THREE.Vector3();
const _palmR = new THREE.Vector3();
const _palmL = new THREE.Vector3();
const _foreR = new THREE.Vector3();
const _foreL = new THREE.Vector3();
const _charFwd = new THREE.Vector3();
const _charUp = new THREE.Vector3();
const _charRight = new THREE.Vector3();
const _shaftDir = new THREE.Vector3();
const _axisX = new THREE.Vector3();
const _axisY = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _hitFlashColor = new THREE.Color(0xfff2dc);
const _worldAxis = new THREE.Vector3();
const _parentInvQuat = new THREE.Quaternion();
const _deltaWorldQuat = new THREE.Quaternion();
const _localAxis = new THREE.Vector3();
const _boneWorldQuat = new THREE.Quaternion();
const _torsoBot = new THREE.Vector3();
const _torsoTop = new THREE.Vector3();
const _segP = new THREE.Vector3();
const _segQ = new THREE.Vector3();
const _closestW = new THREE.Vector3();
const _closestT = new THREE.Vector3();
const _pushDir = new THREE.Vector3();
const _palmOffsetLocal = new THREE.Vector3();
const _gripAxis = new THREE.Vector3();
const _alignQuat = new THREE.Quaternion();
const _aimP0 = new THREE.Vector3();
const _aimP1 = new THREE.Vector3();
const _aimCur = new THREE.Vector3();
const _aimTgt = new THREE.Vector3();
const _aimParentWorldQuat = new THREE.Quaternion();
const _foreAxis = new THREE.Vector3();
const _projCur = new THREE.Vector3();
const _projTgt = new THREE.Vector3();
const _crossTmp = new THREE.Vector3();
const _handPosTmp = new THREE.Vector3();
const _forePosTmp = new THREE.Vector3();
const _palmWorldTmp = new THREE.Vector3();

/** Closest points between two 3D line segments [a0,a1] and [b0,b1] (zero allocations). */
function closestPointsSegments(
  a0: THREE.Vector3,
  a1: THREE.Vector3,
  b0: THREE.Vector3,
  b1: THREE.Vector3,
  outA: THREE.Vector3,
  outB: THREE.Vector3
): number {
  const ux = a1.x - a0.x, uy = a1.y - a0.y, uz = a1.z - a0.z;
  const vx = b1.x - b0.x, vy = b1.y - b0.y, vz = b1.z - b0.z;
  const wx = a0.x - b0.x, wy = a0.y - b0.y, wz = a0.z - b0.z;
  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;
  let sc: number, sN: number, sD = D;
  let tc: number, tN: number, tD = D;
  if (D < 1e-6) {
    sN = 0; sD = 1; tN = e; tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) { sN = 0; tN = e; tD = c; }
    else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
  }
  if (tN < 0) {
    tN = 0;
    if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else { sN = -d; sD = a; }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) sN = 0;
    else if (-d + b > a) sN = sD;
    else { sN = -d + b; sD = a; }
  }
  sc = Math.abs(sN) < 1e-6 ? 0 : sN / sD;
  tc = Math.abs(tN) < 1e-6 ? 0 : tN / tD;
  outA.set(a0.x + sc * ux, a0.y + sc * uy, a0.z + sc * uz);
  outB.set(b0.x + tc * vx, b0.y + tc * vy, b0.z + tc * vz);
  return outA.distanceTo(outB);
}

/**
 * Fix Tripo auto-rigger proximity bleed where flowing coat/skirt hem vertices accidentally inherit
 * Arm/ForeArm/Hand skin weights alongside Hips/Leg weights (causing the lower robe to flare outward
 * whenever arms move away from the A-pose bind). Transfers leaked arm/hand weights cleanly onto
 * the vertex's existing lower-body bone (or Hips) and renormalizes.
 */
function sanitizeSkirtArmWeightBleed(model: THREE.Object3D): THREE.BufferGeometry[] {
  const cloned: THREE.BufferGeometry[] = [];
  model.traverse((obj) => {
    const sm = obj as THREE.SkinnedMesh;
    if (!sm.isSkinnedMesh || !sm.skeleton || !sm.geometry) return;
    const bones = sm.skeleton.bones;
    const armBoneIndices = new Set<number>();
    const lowerBoneIndices = new Set<number>();
    let hipsIdx = -1;
    let thighLIdx = -1;
    let thighRIdx = -1;
    for (let i = 0; i < bones.length; i++) {
      const n = bones[i].name.toLowerCase();
      if (/(arm|hand|thumb|index|middle|ring|pinky)/i.test(n) && !/shoulder/i.test(n)) {
        armBoneIndices.add(i);
      }
      if (/(hips|upleg|thigh|leg|knee)/i.test(n)) {
        lowerBoneIndices.add(i);
      }
      if (hipsIdx < 0 && /hips|pelvis/i.test(n)) hipsIdx = i;
      if (thighLIdx < 0 && /left.*upleg|thigh.*l/i.test(n)) thighLIdx = i;
      if (thighRIdx < 0 && /right.*upleg|thigh.*r/i.test(n)) thighRIdx = i;
    }
    if (hipsIdx < 0 || armBoneIndices.size === 0) return;

    const geo = sm.geometry.clone();
    const posAttr = geo.getAttribute('position');
    const idxAttr = geo.getAttribute('skinIndex');
    const wgtAttr = geo.getAttribute('skinWeight');
    if (!posAttr || !idxAttr || !wgtAttr) {
      geo.dispose();
      return;
    }
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (!bb) {
      geo.dispose();
      return;
    }
    const h = Math.max(0.01, bb.max.y - bb.min.y);
    const skirtMaxY = bb.min.y + h * 0.56;
    const skirtInnerMaxY = bb.min.y + h * 0.49;
    const skirtMaxX = h * 0.24;

    let modified = false;
    for (let v = 0; v < posAttr.count; v++) {
      const vy = posAttr.getY(v);
      const vx = posAttr.getX(v);
      const i0 = idxAttr.getX(v), i1 = idxAttr.getY(v), i2 = idxAttr.getZ(v), i3 = idxAttr.getW(v);
      const w0 = wgtAttr.getX(v), w1 = wgtAttr.getY(v), w2 = wgtAttr.getZ(v), w3 = wgtAttr.getW(v);
      const idxs = [i0, i1, i2, i3];
      const wgts = [w0, w1, w2, w3];

      let armSum = 0;
      let lowerSum = 0;
      let bestLowerIdx = -1;
      let bestLowerW = -1;
      for (let k = 0; k < 4; k++) {
        if (wgts[k] <= 1e-4) continue;
        if (armBoneIndices.has(idxs[k])) armSum += wgts[k];
        if (lowerBoneIndices.has(idxs[k])) {
          lowerSum += wgts[k];
          if (wgts[k] > bestLowerW) {
            bestLowerW = wgts[k];
            bestLowerIdx = idxs[k];
          }
        }
      }

      // Target waist-sash & lower-robe vertices with leaked arm/hand weights (either sharing lower-body
      // bones up to belt height OR seated well inside the lower coat cylinder below waist height)
      const isLeakedSkirt =
        armSum > 1e-4 &&
        ((vy < skirtMaxY && lowerSum > 0.02) || (vy < skirtInnerMaxY && Math.abs(vx) < skirtMaxX));
      if (!isLeakedSkirt) continue;

      const fallbackLower =
        bestLowerIdx >= 0
          ? bestLowerIdx
          : vx >= 0 && thighLIdx >= 0
            ? thighLIdx
            : vx < 0 && thighRIdx >= 0
              ? thighRIdx
              : hipsIdx;

      let total = 0;
      for (let k = 0; k < 4; k++) {
        if (armBoneIndices.has(idxs[k])) {
          idxs[k] = fallbackLower;
        }
        total += wgts[k];
      }
      if (total > 1e-5) {
        const inv = 1 / total;
        idxAttr.setXYZW(v, idxs[0], idxs[1], idxs[2], idxs[3]);
        wgtAttr.setXYZW(v, wgts[0] * inv, wgts[1] * inv, wgts[2] * inv, wgts[3] * inv);
        modified = true;
      }
    }

    if (modified) {
      idxAttr.needsUpdate = true;
      wgtAttr.needsUpdate = true;
      sm.geometry = geo;
      cloned.push(geo);
    } else {
      geo.dispose();
    }
  });
  return cloned;
}
function rotateBoneWorldAxis(bone: THREE.Object3D | undefined, worldAxis: THREE.Vector3, angleRad: number): void {
  if (!bone || !bone.parent || Math.abs(angleRad) < 1e-5) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_parentInvQuat).invert();
  _localAxis.copy(worldAxis).normalize().applyQuaternion(_parentInvQuat).normalize();
  _deltaWorldQuat.setFromAxisAngle(_localAxis, angleRad);
  bone.quaternion.premultiply(_deltaWorldQuat);
}

/**
 * Aim a limb bone so the world-space segment (bone -> childBone) aligns exactly with `targetWorldDir`.
 * Immune to per-GLB differences in Mixamo/Tripo bind-pose arm rotations!
 */
function aimBoneToWorldDir(
  bone: THREE.Object3D | undefined,
  childBone: THREE.Object3D | undefined,
  targetWorldDir: THREE.Vector3
): void {
  if (!bone || !childBone || !bone.parent) return;
  bone.parent.updateWorldMatrix(true, true);
  bone.getWorldPosition(_aimP0);
  childBone.getWorldPosition(_aimP1);
  _aimCur.subVectors(_aimP1, _aimP0);
  if (_aimCur.lengthSq() < 1e-8) return;
  _aimCur.normalize();
  _aimTgt.copy(targetWorldDir).normalize();
  _alignQuat.setFromUnitVectors(_aimCur, _aimTgt);
  bone.parent.getWorldQuaternion(_aimParentWorldQuat);
  _parentInvQuat.copy(_aimParentWorldQuat).invert();
  _deltaWorldQuat.copy(_parentInvQuat).multiply(_alignQuat).multiply(_aimParentWorldQuat);
  bone.quaternion.premultiply(_deltaWorldQuat);
  bone.updateWorldMatrix(true, true);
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

export class OfficerView {
  readonly identityId: string;
  readonly recipe: DerivedUnitRecipe;
  readonly root = new THREE.Group();
  readonly visualRoot = new THREE.Group();

  private handle: AssetHandle;
  private model: THREE.Group;
  private skeleton: SemanticSkeleton;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentState: OfficerAnimState = 'idle';
  private activeAction: THREE.AnimationAction | null = null;
  private weapon: WeaponAssembly;
  private offhandWeapon: WeaponAssembly | null = null;
  private accessoryGroups: THREE.Object3D[] = [];
  private clonedGeometries: THREE.BufferGeometry[] = [];
  private clonedMaterials: THREE.Material[] = [];
  private originalEmissives: THREE.Color[] = [];
  private originalEmissiveIntensities: number[] = [];
  private hitFlashTime = 0;
  private idleBreathTime = 0;
  private disposed = false;
  private prevSimX = 0;
  private prevSimY = 0;
  private prevSimZ = 0;
  private prevSimYaw = 0;
  private hasPrevPose = false;
  private lastAttackSeq = -1;
  private smoothIdleShaftDir = new THREE.Vector3();
  private hasSmoothIdleShaft = false;
  private smoothIdleOffhandDir = new THREE.Vector3();
  private hasSmoothIdleOffhand = false;
  private lastStepDt = 1 / 60;
  /** Snapshot of mixer-authored bone quaternions before procedural posture offsets, preventing cumulative spin on static tracks (e.g. Zhang Fei Head). */
  private proceduralBones: Array<{ bone: THREE.Bone; savedQuat: THREE.Quaternion }> = [];
  private bindPoseQuats = new Map<THREE.Bone, THREE.Quaternion>();
  private hasSavedProcedural = false;

  private constructor(identityId: string, recipe: DerivedUnitRecipe, handle: AssetHandle) {
    this.identityId = identityId;
    this.recipe = recipe;
    this.handle = handle;
    this.root.name = `officer_${identityId}`;
    this.root.add(this.visualRoot);

    this.model = handle.instantiate();

    // Clean up Tripo auto-rigger skirt/coat hem weight bleed on Zhao Yun's flowing white war-coat
    if (recipe.mesh === 'char_zhaoyun') {
      this.clonedGeometries.push(...sanitizeSkirtArmWeightBleed(this.model));
    }

    // Normalize feet-to-crown height once using bind-pose measurement (zero double scaling)
    const targetHeight = STANDARD_HERO_HEIGHT_M * recipe.scale;
    const normScale = targetHeight / handle.template.measuredHeight;
    this.visualRoot.scale.setScalar(normScale);
    this.visualRoot.position.y = handle.template.feetOffsetY * normScale;
    // Verified across all 7 GLBs: native source facing is already +Z (0 rad)
    this.visualRoot.rotation.y = 0;

    this.visualRoot.add(this.model);

    // Resolve semantic bones (including HandMiddle1 and HeadTop_End landmarks)
    this.skeleton = resolveSemanticSkeleton(this.model);
    const procCandidates = [
      this.skeleton.hips,
      this.skeleton.spine,
      this.skeleton.spine1,
      this.skeleton.spine2,
      this.skeleton.neck,
      this.skeleton.head,
      this.skeleton.shoulderR,
      this.skeleton.armR,
      this.skeleton.foreArmR,
      this.skeleton.handR,
      this.skeleton.shoulderL,
      this.skeleton.armL,
      this.skeleton.foreArmL,
      this.skeleton.handL,
      this.skeleton.thighL,
      this.skeleton.shinL,
      this.skeleton.footL,
      this.skeleton.thighR,
      this.skeleton.shinR,
      this.skeleton.footR,
    ];
    for (const b of procCandidates) {
      if (b) {
        this.proceduralBones.push({ bone: b, savedQuat: b.quaternion.clone() });
        this.bindPoseQuats.set(b, b.quaternion.clone());
      }
    }

    // Apply Table 2 per-instance derived material tinting (cloned materials never leak to base template)
    this.clonedMaterials = applyDerivedMaterialTint(this.model, recipe.material);
    for (const m of this.clonedMaterials) {
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.envMapIntensity = 0.62;
        if (std.normalMap) {
          std.normalScale.set(1.18, 1.18);
        }
        this.originalEmissives.push(std.emissive.clone());
        this.originalEmissiveIntensities.push(std.emissiveIntensity);
      } else {
        this.originalEmissives.push(new THREE.Color(0x000000));
        this.originalEmissiveIntensities.push(0);
      }
    }

    // Shadow & texture hygiene:
    // Keep castShadow=true for crisp grounded shadows; disable self-shadowing on single-mesh Tripo
    // skin meshes (tripo_node_*/tripo_mesh_*) to eliminate water-ripple shadow acne & thin-cape
    // terminator cutouts; cast shadows front-side only and boost anisotropy on fine scale-mail & face textures.
    this.model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        const isSingleTripoSkin = /tripo_(node|mesh)/i.test(m.name);
        m.receiveShadow = !isSingleTripoSkin && !/(face|head|hair|beard|eye)/i.test(m.name);
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          if (!mat) continue;
          mat.shadowSide = THREE.FrontSide;
          const std = mat as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) {
            for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
              if (tex && tex.anisotropy < 8) {
                tex.anisotropy = 8;
              }
            }
          }
        }
      }
    });

    // Set up AnimationMixer & register clips BEFORE calibrating accessories & weapons
    this.mixer = new THREE.AnimationMixer(this.model);
    const clipMap = new Map<string, THREE.AnimationClip>();
    for (const c of handle.template.animations) {
      clipMap.set(c.name, c);
    }

    const coreEntry = CORE_ASSETS[recipe.mesh];
    for (const [stateKey, binding] of Object.entries(coreEntry.animTree) as Array<[OfficerAnimState, AnimClipBinding]>) {
      const rawClip = clipMap.get(binding.clip) || handle.template.animations[0];
      if (!rawClip) continue;
      const isIdleLoop = stateKey === 'idle' && binding.loop;
      const prepared = isIdleLoop
        ? prepareSeamlessIdleClip(rawClip, this.skeleton.hips?.name)
        : binding.stripRootXZ
          ? stripClipRootTravelXZ(rawClip, this.skeleton.hips?.name)
          : rawClip;
      const act = this.mixer.clipAction(prepared);
      // Use LoopPingPong for non-cyclic Mixamo idle clips (`wait.001` / `idle.001`) so the 6s loop
      // reverses smoothly with zero velocity discontinuity instead of snapping back to frame 0!
      act.setLoop(
        isIdleLoop ? THREE.LoopPingPong : binding.loop ? THREE.LoopRepeat : THREE.LoopOnce,
        binding.loop ? Infinity : 1
      );
      act.clampWhenFinished = !binding.loop;
      act.timeScale = binding.speed ?? 1;
      this.actions.set(stateKey, act);
    }

    // Settle into standing idle reference pose first so every landmark & socket calibrates accurately
    this.playState('idle', true);
    this.updateMixerClean(0.05);
    this.root.updateMatrixWorld(true);

    // Attach Table 2 derived accessories calibrated in real world metres (zero double-scaling or axis flip)
    this.accessoryGroups = attachDerivedAccessories(recipe.accessories, this.skeleton, recipe.scale);
    for (const acc of this.accessoryGroups) {
      acc.traverse((obj) => {
        obj.frustumCulled = false;
      });
    }

    // Build and mount Table 3 primary weapon, secondary attachment, and optional offhand weapon (e.g. shield)
    this.weapon = createWeaponAssembly(recipe.weaponId, recipe.weaponVariant || 'default');
    this.disableFrustumCulling(this.weapon.root);
    this.disableFrustumCulling(this.weapon.secondary);
    if (recipe.offhandWeaponId) {
      this.offhandWeapon = createWeaponAssembly(recipe.offhandWeaponId, 'default');
      this.disableFrustumCulling(this.offhandWeapon.root);
    }
    this.mountWeapons(normScale);

    // Apply initial guard pose & palm alignment so frame 0 is already locked cleanly
    this.syncAttachments();

    // Expand SkinnedMesh bounding volumes safely (no NaN bounding sphere warning)
    expandSkinnedBoundingVolumes(this.model, 2.8 / normScale);
  }

  static async create(identityId: string): Promise<OfficerView> {
    const recipe = DERIVED_UNIT_RECIPES[identityId] || DERIVED_UNIT_RECIPES.zhaoyun;
    const weaponGlbs = getRequiredWeaponGlbs(recipe.weaponId, recipe.weaponVariant || 'default', recipe.offhandWeaponId);
    const [handle] = await Promise.all([
      assetManager.acquire(recipe.mesh),
      assetManager.preloadWeapons(weaponGlbs),
    ]);
    return new OfficerView(identityId, recipe, handle);
  }

  /** Bone-parented attachments use dynamic calibrated local matrices (often compensating 0.01x Mixamo bone scale);
   * disabling frustum culling eliminates false-positive bounding-sphere clips that make weapons flicker on/off! */
  private disableFrustumCulling(node: THREE.Object3D | undefined): void {
    if (!node) return;
    node.traverse((obj) => {
      obj.frustumCulled = false;
    });
  }

  private mountWeapons(normScale: number): void {
    this.root.updateMatrixWorld(true);
    const isBow = this.recipe.weaponId === 'wpn_bow';
    const primaryBone = isBow
      ? this.skeleton.handL || this.skeleton.foreArmL
      : this.skeleton.handR || this.skeleton.foreArmR;
    const primaryMid = isBow ? this.skeleton.handLMid : this.skeleton.handRMid;
    const primaryFore = isBow ? this.skeleton.foreArmL : this.skeleton.foreArmR;

    if (primaryBone) {
      getPalmWorldPosition(primaryBone, primaryMid, primaryFore, _targetPos);
      if (isBow) {
        _euler.set(0, 0, 0);
      } else if (this.recipe.weaponId === 'wpn_fan') {
        _euler.set(-0.2, 0.15, 0);
      } else {
        _euler.set(-0.22, 0, 0);
      }
      _targetQuat.setFromEuler(_euler);
      calibrateWeaponToGripTarget(primaryBone, _targetPos, _targetQuat, this.weapon.root, this.weapon.grip.position);
      primaryBone.add(this.weapon.root);
    } else {
      this.weapon.root.position.set(-0.32 / normScale, 1.0 / normScale, 0.15 / normScale);
      this.visualRoot.add(this.weapon.root);
    }

    if (this.weapon.secondary) {
      const secBone =
        this.weapon.secondarySocket === 'spine_back'
          ? this.skeleton.spine2 || this.skeleton.spine
          : this.skeleton.handL || this.skeleton.foreArmL;
      if (secBone) {
        if (this.weapon.secondarySocket === 'spine_back') {
          secBone.getWorldPosition(_targetPos);
          // Place quiver cleanly behind upper back (-Z in settled +Z-facing reference pose)
          _targetPos.z -= 0.17 * this.recipe.scale;
          _targetPos.y += 0.08 * this.recipe.scale;
          _targetPos.x -= 0.04 * this.recipe.scale;
          _euler.set(0.08, 0, 0.12);
          _targetQuat.setFromEuler(_euler);
          _targetScale.setScalar(1.0);
          _targetMat.compose(_targetPos, _targetQuat, _targetScale);
          calibrateSocketLocalTransform(secBone, _targetMat, this.weapon.secondary);
        } else {
          getPalmWorldPosition(this.skeleton.handL, this.skeleton.handLMid, this.skeleton.foreArmL, _targetPos);
          _euler.set(0.32, 0.15, 0);
          _targetQuat.setFromEuler(_euler);
          calibrateWeaponToGripTarget(secBone, _targetPos, _targetQuat, this.weapon.secondary);
        }
        secBone.add(this.weapon.secondary);
      }
    }

    if (this.offhandWeapon) {
      const offBone = this.skeleton.handL || this.skeleton.foreArmL;
      if (offBone) {
        getPalmWorldPosition(this.skeleton.handL, this.skeleton.handLMid, this.skeleton.foreArmL, _targetPos);
        _euler.set(0, 0.35, 0);
        _targetQuat.setFromEuler(_euler);
        calibrateWeaponToGripTarget(offBone, _targetPos, _targetQuat, this.offhandWeapon.root, this.offhandWeapon.grip.position);
        offBone.add(this.offhandWeapon.root);
      }
    }
  }

  /**
   * Apply a clean, anatomically natural combat-ready arm posture during standing idle so two-handed
   * polearms & bows rest naturally in front of the armor (zero torso/shoulder/ground clipping)
   * while leaving full combat strike clips untouched.
   */
  /**
   * Restore mixer-authored quaternions BEFORE stepping AnimationMixer, then re-capture the fresh base
   * AFTER stepping. This mathematically guarantees procedural bone offsets NEVER accumulate across frames,
   * even when a GLB track has identical 2-frame static values skipped by Three.js PropertyMixer (e.g. Zhang Fei Head!).
   */
  private updateMixerClean(deltaSec: number): void {
    if (this.hasSavedProcedural) {
      for (let i = 0; i < this.proceduralBones.length; i++) {
        const entry = this.proceduralBones[i];
        entry.bone.quaternion.copy(entry.savedQuat);
      }
    }
    this.mixer.update(deltaSec);
    for (let i = 0; i < this.proceduralBones.length; i++) {
      const entry = this.proceduralBones[i];
      entry.savedQuat.copy(entry.bone.quaternion);
    }
    this.hasSavedProcedural = true;
  }

  private blendBoneTowardBind(bone: THREE.Bone | undefined, weight: number): void {
    if (!bone || weight <= 0) return;
    const bindQ = this.bindPoseQuats.get(bone);
    if (!bindQ) return;
    if (weight >= 0.999) {
      bone.quaternion.copy(bindQ);
    } else {
      bone.quaternion.slerp(bindQ, weight);
    }
  }

  private applyIdleGuardPosture(): void {
    this.root.updateMatrixWorld(true);
    this.root.getWorldQuaternion(_boneWorldQuat);
    _charFwd.set(0, 0, 1).applyQuaternion(_boneWorldQuat).normalize();
    _charUp.set(0, 1, 0).applyQuaternion(_boneWorldQuat).normalize();
    // Character right (-X in local +Z-forward right-handed space)
    _charRight.set(-1, 0, 0).applyQuaternion(_boneWorldQuat).normalize();

    const isBow = this.recipe.weaponId === 'wpn_bow';
    const isStrategist = this.recipe.weaponId === 'wpn_fan';
    const hasLeftWeapon =
      isBow ||
      (this.weapon.secondary && this.weapon.secondarySocket === 'hand_L') ||
      !!this.offhandWeapon;

    // Always curl fingers around held weapons using exact per-skeleton bind-pose curl axes (never flat open hands!)
    if (isBow) {
      applyHandGripCurl(this.skeleton, 'left', 0.96);
      applyHandGripCurl(this.skeleton, 'right', 0.56);
    } else if (isStrategist) {
      applyHandGripCurl(this.skeleton, 'right', 0.98);
      applyHandGripCurl(this.skeleton, 'left', 0.24);
    } else {
      applyHandGripCurl(this.skeleton, 'right', 0.96);
      applyHandGripCurl(this.skeleton, 'left', hasLeftWeapon || this.weapon.twoHandedPolearm ? (hasLeftWeapon ? 0.96 : 0.72) : 0.65);
    }

    if (this.currentState === 'run') {
      // During sprinting, keep weapon arm held clearly outward-forward-right so polearm/sword never stabs through chest or legs
      if (this.weapon.twoHandedPolearm) {
        rotateBoneWorldAxis(this.skeleton.armR, _charFwd, -0.22);
        rotateBoneWorldAxis(this.skeleton.armR, _charRight, 0.28);
        rotateBoneWorldAxis(this.skeleton.armL, _charRight, 0.36);
        rotateBoneWorldAxis(this.skeleton.armL, _charUp, -0.22);
      }
      return;
    }
    if (this.currentState !== 'idle') return;

    const breath = Math.sin(this.idleBreathTime * 2.1);

    // Stabilize torso, neck, head, legs & arms cleanly toward upright bind pose across ALL heroes in standing idle.
    // Critically prevents Mixamo `wait.001` hip-cock AND `standing_relax.001` (Guan Yu / Huang Zhong) from twisting
    // Neck (-18°) against Head (+30°), which previously tore their Tripo-skinned face & long beard into distortion!
    this.blendBoneTowardBind(this.skeleton.hips, 0.97);
    this.blendBoneTowardBind(this.skeleton.spine, 0.97);
    this.blendBoneTowardBind(this.skeleton.spine1, 0.97);
    this.blendBoneTowardBind(this.skeleton.spine2, 0.97);
    this.blendBoneTowardBind(this.skeleton.neck, 1);
    this.blendBoneTowardBind(this.skeleton.head, 1);
    this.blendBoneTowardBind(this.skeleton.thighL, 0.95);
    this.blendBoneTowardBind(this.skeleton.shinL, 0.95);
    this.blendBoneTowardBind(this.skeleton.footL, 0.95);
    this.blendBoneTowardBind(this.skeleton.thighR, 0.95);
    this.blendBoneTowardBind(this.skeleton.shinR, 0.95);
    this.blendBoneTowardBind(this.skeleton.footR, 0.95);
    this.blendBoneTowardBind(this.skeleton.shoulderL, 1);
    this.blendBoneTowardBind(this.skeleton.armL, 1);
    this.blendBoneTowardBind(this.skeleton.foreArmL, 1);
    this.blendBoneTowardBind(this.skeleton.handL, 1);
    this.blendBoneTowardBind(this.skeleton.shoulderR, 1);
    this.blendBoneTowardBind(this.skeleton.armR, 1);
    this.blendBoneTowardBind(this.skeleton.foreArmR, 1);
    this.blendBoneTowardBind(this.skeleton.handR, 1);

    if (isStrategist) {
      // Dignified, serene upright strategist stance for Zhuge Liang:
      // Built cleanly with world-dir aiming from his A-pose so BOTH wide Hanfu sleeves drape smoothly with ZERO twist!
      rotateBoneWorldAxis(this.skeleton.spine, _charRight, 0.015 + breath * 0.008);
      rotateBoneWorldAxis(this.skeleton.spine2, _charUp, -0.03 + Math.sin(this.idleBreathTime * 0.85) * 0.01);
      rotateBoneWorldAxis(this.skeleton.spine2, _charRight, breath * 0.01);
      rotateBoneWorldAxis(this.skeleton.head, _charUp, 0.03);

      // Left arm: calm, graceful scholarly drape at his left side — zero crossing across torso, zero sleeve twisting!
      _aimTgt.copy(_charUp).multiplyScalar(-0.93).addScaledVector(_charRight, -0.34).addScaledVector(_charFwd, 0.1);
      aimBoneToWorldDir(this.skeleton.armL, this.skeleton.foreArmL, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.82).addScaledVector(_charRight, -0.16).addScaledVector(_charFwd, 0.54);
      aimBoneToWorldDir(this.skeleton.foreArmL, this.skeleton.handL, _aimTgt);

      // Right arm: mirror the clean downward-outward drape of his wide Hanfu sleeve so the sleeve opening
      // NEVER swings across his waist, while his right hand gracefully holds & waves the tall white-crane fan!
      const fanSway = Math.sin(this.idleBreathTime * 2.1) * 0.025;
      _aimTgt.copy(_charUp).multiplyScalar(-0.91).addScaledVector(_charRight, 0.42).addScaledVector(_charFwd, 0.08);
      aimBoneToWorldDir(this.skeleton.armR, this.skeleton.foreArmR, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.8 + fanSway).addScaledVector(_charRight, 0.26).addScaledVector(_charFwd, 0.52);
      aimBoneToWorldDir(this.skeleton.foreArmR, this.skeleton.handR, _aimTgt);
      return;
    }

    // Subtle heroic breathing & poised stance (strictly keep head-vs-chest yaw tiny on bearded heroes so beard never shears!)
    const isLongBeardMesh = this.recipe.mesh === 'char_guanyu';
    const guardYaw = isLongBeardMesh ? -0.03 : this.weapon.twoHandedPolearm ? -0.08 : -0.05;
    rotateBoneWorldAxis(this.skeleton.spine, _charRight, -0.015 + breath * 0.01);
    rotateBoneWorldAxis(this.skeleton.spine2, _charUp, guardYaw + Math.sin(this.idleBreathTime * 0.9) * 0.01);
    rotateBoneWorldAxis(this.skeleton.spine2, _charRight, breath * 0.01);
    rotateBoneWorldAxis(this.skeleton.head, _charUp, -guardYaw * 0.85);

    if (this.weapon.twoHandedPolearm) {
      // Iconic heroic standing polearm carry (Zhao Yun, Guan Yu, Zhang Fei, Lü Bu):
      // Right forearm extends cleanly forward-outward (~76° from upright shaft) so wrist stays 100% neutral & strong!
      _aimTgt.copy(_charUp).multiplyScalar(-0.82).addScaledVector(_charRight, 0.46).addScaledVector(_charFwd, 0.24);
      aimBoneToWorldDir(this.skeleton.armR, this.skeleton.foreArmR, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.12 + breath * 0.025).addScaledVector(_charRight, 0.28).addScaledVector(_charFwd, 0.95);
      aimBoneToWorldDir(this.skeleton.foreArmR, this.skeleton.handR, _aimTgt);

      // Left arm: calm martial poise at left flank
      _aimTgt.copy(_charUp).multiplyScalar(-0.92).addScaledVector(_charRight, -0.35).addScaledVector(_charFwd, 0.1);
      aimBoneToWorldDir(this.skeleton.armL, this.skeleton.foreArmL, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.78).addScaledVector(_charRight, -0.2).addScaledVector(_charFwd, 0.58);
      aimBoneToWorldDir(this.skeleton.foreArmL, this.skeleton.handL, _aimTgt);
    } else if (isBow) {
      // Veteran archer Huang Zhong: left arm extended cleanly forward-left (~95° from vertical bow riser -> zero wrist twist!)
      _aimTgt.copy(_charUp).multiplyScalar(-0.56).addScaledVector(_charRight, -0.54).addScaledVector(_charFwd, 0.62);
      aimBoneToWorldDir(this.skeleton.armL, this.skeleton.foreArmL, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.08 + breath * 0.02).addScaledVector(_charRight, -0.26).addScaledVector(_charFwd, 0.96);
      aimBoneToWorldDir(this.skeleton.foreArmL, this.skeleton.handL, _aimTgt);

      _aimTgt.copy(_charUp).multiplyScalar(-0.92).addScaledVector(_charRight, 0.36).addScaledVector(_charFwd, 0.08);
      aimBoneToWorldDir(this.skeleton.armR, this.skeleton.foreArmR, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.8).addScaledVector(_charRight, 0.2).addScaledVector(_charFwd, 0.56);
      aimBoneToWorldDir(this.skeleton.foreArmR, this.skeleton.handR, _aimTgt);
    } else {
      // Sovereign sword stance (Liu Bei dual swords & Cao Cao single sword):
      // Arms held cleanly outward-forward clear of robes & hip scabbard, blades angled naturally (~60° from forearm)
      _aimTgt.copy(_charUp).multiplyScalar(-0.86).addScaledVector(_charRight, 0.44).addScaledVector(_charFwd, 0.16);
      aimBoneToWorldDir(this.skeleton.armR, this.skeleton.foreArmR, _aimTgt);
      _aimTgt.copy(_charUp).multiplyScalar(-0.76 + breath * 0.02).addScaledVector(_charRight, 0.34).addScaledVector(_charFwd, 0.54);
      aimBoneToWorldDir(this.skeleton.foreArmR, this.skeleton.handR, _aimTgt);

      if (this.weapon.secondary || this.offhandWeapon) {
        _aimTgt.copy(_charUp).multiplyScalar(-0.86).addScaledVector(_charRight, -0.44).addScaledVector(_charFwd, 0.16);
        aimBoneToWorldDir(this.skeleton.armL, this.skeleton.foreArmL, _aimTgt);
        _aimTgt.copy(_charUp).multiplyScalar(-0.76 + breath * 0.02).addScaledVector(_charRight, -0.34).addScaledVector(_charFwd, 0.54);
        aimBoneToWorldDir(this.skeleton.foreArmL, this.skeleton.handL, _aimTgt);
      } else {
        _aimTgt.copy(_charUp).multiplyScalar(-0.94).addScaledVector(_charRight, -0.32).addScaledVector(_charFwd, 0.08);
        aimBoneToWorldDir(this.skeleton.armL, this.skeleton.foreArmL, _aimTgt);
        _aimTgt.copy(_charUp).multiplyScalar(-0.82).addScaledVector(_charRight, -0.16).addScaledVector(_charFwd, 0.54);
        aimBoneToWorldDir(this.skeleton.foreArmL, this.skeleton.handL, _aimTgt);
      }
    }
  }

  /**
   * Anatomically correct two-stage weapon grip alignment (zero allocations):
   * 1. Forearm pronation/supination: rolls `foreArm` cleanly around its own longitudinal bone axis
   *    (`foreArm -> hand`) so the closed fist's true anatomical `gripAxis` (`Pinky1 -> Index1`) rotates
   *    into the plane of `targetGripDir` — matching how real human wrists turn via radius/ulna rotation!
   * 2. Clamped gentle wrist tilt (`<= maxWristTiltRad`, default 0.38 rad / ~22°) on `handBone` so wrists
   *    NEVER snap, twist 180°, or deform sleeves!
   */
  private alignForearmAndWristToGrip(
    foreArmBone: THREE.Bone | undefined,
    handBone: THREE.Bone | undefined,
    isLeft: boolean,
    targetGripDir: THREE.Vector3,
    maxWristTiltRad = 0.38,
    maxForearmTwistRad = 1.45
  ): void {
    const metrics = isLeft ? this.skeleton.handMetricsL : this.skeleton.handMetricsR;
    if (!handBone || !metrics) return;

    // Stage 1: Forearm pronation / supination around longitudinal forearm axis
    if (foreArmBone && maxForearmTwistRad > 0.01) {
      foreArmBone.updateWorldMatrix(true, true);
      foreArmBone.getWorldPosition(_forePosTmp);
      handBone.getWorldPosition(_handPosTmp);
      _foreAxis.subVectors(_handPosTmp, _forePosTmp);
      if (_foreAxis.lengthSq() > 1e-6) {
        _foreAxis.normalize();
        handBone.getWorldQuaternion(_boneWorldQuat);
        _gripAxis.copy(metrics.gripAxisLocal).applyQuaternion(_boneWorldQuat).normalize();

        // Project current gripAxis & targetGripDir onto plane perpendicular to forearm axis
        _projCur.copy(_gripAxis).addScaledVector(_foreAxis, -_gripAxis.dot(_foreAxis));
        _projTgt.copy(targetGripDir).addScaledVector(_foreAxis, -targetGripDir.dot(_foreAxis));
        if (_projCur.lengthSq() > 0.04 && _projTgt.lengthSq() > 0.04) {
          _projCur.normalize();
          _projTgt.normalize();
          _crossTmp.crossVectors(_projCur, _projTgt);
          const sinA = _crossTmp.dot(_foreAxis);
          const cosA = THREE.MathUtils.clamp(_projCur.dot(_projTgt), -1, 1);
          const twist = THREE.MathUtils.clamp(Math.atan2(sinA, cosA), -maxForearmTwistRad, maxForearmTwistRad);
          if (Math.abs(twist) > 0.01) {
            rotateBoneWorldAxis(foreArmBone, _foreAxis, twist);
            foreArmBone.updateWorldMatrix(true, true);
          }
        }
      }
    }

    // Stage 2: Clamped natural radial/ulnar wrist tilt (strictly bounded so wrist never twists unnaturally)
    handBone.updateWorldMatrix(true, false);
    handBone.getWorldQuaternion(_boneWorldQuat);
    _gripAxis.copy(metrics.gripAxisLocal).applyQuaternion(_boneWorldQuat).normalize();
    const dot = THREE.MathUtils.clamp(_gripAxis.dot(targetGripDir), -1, 1);
    const angle = Math.acos(dot);
    if (angle > 0.015 && angle < Math.PI - 0.05) {
      _crossTmp.crossVectors(_gripAxis, targetGripDir);
      if (_crossTmp.lengthSq() > 1e-8) {
        _crossTmp.normalize();
        const clamped = Math.min(angle, maxWristTiltRad);
        rotateBoneWorldAxis(handBone, _crossTmp, clamped);
        handBone.updateWorldMatrix(true, true);
      }
    }
  }

  /**
   * Shift grip anchor directly into the closed fist's exact bind-calibrated anatomical palm pocket
   * (`handMetrics.palmInLocal`) so shafts, hilts, bow risers & fan handles nestle inside the curled fingers.
   */
  private applyFistPocketOffset(handBone: THREE.Object3D | undefined, isLeft: boolean, pos: THREE.Vector3): void {
    if (!handBone) return;
    const metrics = isLeft ? this.skeleton.handMetricsL : this.skeleton.handMetricsR;
    handBone.getWorldQuaternion(_boneWorldQuat);
    const isFan = !isLeft && this.recipe.weaponId === 'wpn_fan';
    const palmDepth = isFan ? 0.036 : 0.022;
    if (metrics) {
      _palmWorldTmp.copy(metrics.palmInLocal).applyQuaternion(_boneWorldQuat).normalize();
      pos.addScaledVector(_palmWorldTmp, palmDepth);
      if (isFan) {
        // Slender fan handle nests slightly distal inside the curled PIP finger ring
        _palmOffsetLocal.copy(metrics.fingerAxisLocal).applyQuaternion(_boneWorldQuat).normalize();
        pos.addScaledVector(_palmOffsetLocal, 0.014);
      }
    } else {
      _palmOffsetLocal.set(0, 0, isLeft ? -palmDepth : palmDepth).applyQuaternion(_boneWorldQuat);
      pos.add(_palmOffsetLocal);
    }
  }

  /**
   * Mathematical Torso/Shoulder/Head Cylinder Anti-Clip Solver (zero allocations):
   * Checks the full physical weapon segment [grip - rearLen*dir, grip + frontLen*dir] against the hero's
   * anatomical spine-to-crown clearance capsule. If any part of the shaft or blade would intersect the
   * chest, shoulder pauldron, neck, or helmet, pivots the shaft direction smoothly outward and nudges
   * the grip anchor only by the minimal clearance delta so weapons NEVER slice through the body.
   */
  private enforceWeaponBodyClearance(
    gripPos: THREE.Vector3,
    shaftDir: THREE.Vector3,
    rearLen: number,
    frontLen: number,
    radiusFactor = 0.27
  ): void {
    const scale = this.recipe.scale;
    const minRadius = radiusFactor * scale;

    if (this.skeleton.hips) {
      this.skeleton.hips.getWorldPosition(_torsoBot);
      _torsoBot.y -= 0.08 * scale;
    } else {
      this.root.getWorldPosition(_torsoBot);
      _torsoBot.y += 0.85 * scale;
    }
    if (this.skeleton.headTop) {
      this.skeleton.headTop.getWorldPosition(_torsoTop);
      _torsoTop.y += 0.04 * scale;
    } else if (this.skeleton.head) {
      this.skeleton.head.getWorldPosition(_torsoTop);
      _torsoTop.y += 0.24 * scale;
    } else {
      _torsoTop.copy(_torsoBot).addScaledVector(_charUp, 0.92 * scale);
    }

    // Two fast relaxation passes guarantee zero penetration across idle, run, and aggressive slash/chop arcs
    for (let pass = 0; pass < 2; pass++) {
      _segP.copy(gripPos).addScaledVector(shaftDir, -rearLen);
      _segQ.copy(gripPos).addScaledVector(shaftDir, frontLen);
      const dist = closestPointsSegments(_segP, _segQ, _torsoBot, _torsoTop, _closestW, _closestT);
      if (dist >= minRadius) break;

      const pen = minRadius - dist;
      _pushDir.subVectors(_closestW, _closestT);
      // Project push direction onto horizontal plane around spine so weapon clears forward/sideways naturally
      _pushDir.addScaledVector(_charUp, -_pushDir.dot(_charUp));
      if (_pushDir.lengthSq() < 1e-5) {
        _pushDir.copy(_charFwd).multiplyScalar(0.85).addScaledVector(_charRight, 0.52).normalize();
      } else {
        _pushDir.normalize();
      }
      // Prefer pushing forward (+charFwd) rather than backward behind the spine
      if (_pushDir.dot(_charFwd) < -0.25) {
        _pushDir.addScaledVector(_charFwd, 0.9).normalize();
      }

      // Pivot shaft outward around the clenched fist rather than detaching the handle from the hand!
      const signedAlong =
        (_closestW.x - gripPos.x) * shaftDir.x +
        (_closestW.y - gripPos.y) * shaftDir.y +
        (_closestW.z - gripPos.z) * shaftDir.z;
      const absAlong = Math.abs(signedAlong);
      const pivotSign = signedAlong >= 0 ? 1 : -1;
      const angularKick = Math.min(0.75, (pen / Math.max(0.24, absAlong)) * 1.1);
      shaftDir.addScaledVector(_pushDir, pivotSign * angularKick).normalize();
      // Keep grip strictly locked in the fist during idle; allow at most 1.2cm emergency micro-nudge mid-swing
      if (this.currentState !== 'idle' && absAlong < 0.12) {
        gripPos.addScaledVector(_pushDir, Math.min(0.012, pen * 0.25));
      }
    }
  }

  /**
   * Per-frame zero-allocation socket alignment:
   * - Pins primary weapon grip directly inside the curled fist palm pocket.
   * - For two-handed polearms, aims the shaft cleanly through BOTH palms across idle, thrust peak,
   *   and recovery while enforcing the torso/shoulder/head anti-clip cylinder so shafts NEVER pass through the body.
   */
  syncAttachments(): void {
    if (this.disposed) return;

    this.applyIdleGuardPosture();
    this.root.updateMatrixWorld(true);

    this.root.getWorldQuaternion(_boneWorldQuat);
    _charFwd.set(0, 0, 1).applyQuaternion(_boneWorldQuat).normalize();
    _charUp.set(0, 1, 0).applyQuaternion(_boneWorldQuat).normalize();
    _charRight.set(-1, 0, 0).applyQuaternion(_boneWorldQuat).normalize();

    const hasR = getPalmWorldPosition(this.skeleton.handR, this.skeleton.handRMid, this.skeleton.foreArmR, _palmR);
    const hasL = getPalmWorldPosition(this.skeleton.handL, this.skeleton.handLMid, this.skeleton.foreArmL, _palmL);
    if (hasR) this.applyFistPocketOffset(this.skeleton.handR, false, _palmR);
    if (hasL) this.applyFistPocketOffset(this.skeleton.handL, true, _palmL);

    const isBow = this.recipe.weaponId === 'wpn_bow';
    const handR = this.skeleton.handR || this.skeleton.foreArmR;
    const handL = this.skeleton.handL || this.skeleton.foreArmL;
    const rearLen = this.weapon.rearLength ?? 0.5;
    const frontLen = this.weapon.frontLength ?? 1.2;

    if (this.weapon.twoHandedPolearm && handR && hasR && hasL) {
      if (this.currentState === 'idle') {
        // Heroic upright polearm carry beside right shoulder (~76° from forearm -> natural forearm pronation & locked fist!)
        _shaftDir.copy(_charUp).multiplyScalar(0.92).addScaledVector(_charFwd, 0.24).addScaledVector(_charRight, 0.28).normalize();
        this.alignForearmAndWristToGrip(this.skeleton.foreArmR, this.skeleton.handR, false, _shaftDir, 0.36);
        getPalmWorldPosition(this.skeleton.handR, this.skeleton.handRMid, this.skeleton.foreArmR, _palmR);
        this.applyFistPocketOffset(this.skeleton.handR, false, _palmR);
      } else {
        const handDist = _palmR.distanceTo(_palmL);
        if (handDist >= 0.14 && handDist <= 0.88) {
          _shaftDir.subVectors(_palmL, _palmR).normalize();
          // During high overhead backswing where right hand momentarily leads ahead of left hand,
          // point the lance outward-upward so the blade never flips back through the torso.
          if (_shaftDir.dot(_charFwd) < -0.15 && _palmR.y > _palmL.y - 0.12) {
            _shaftDir.negate();
          }
        } else {
          // Fallback single-hand upright carry if hands momentarily separate beyond polearm grip span
          _shaftDir.copy(_charFwd).multiplyScalar(0.5).addScaledVector(_charUp, 0.86).normalize();
        }
      }
      this.enforceWeaponBodyClearance(_palmR, _shaftDir, rearLen, frontLen);
      // Smooth idle polearm axis with exponential damping so clearance solver boundary crossings never twitch
      if (this.currentState === 'idle') {
        if (!this.hasSmoothIdleShaft) {
          this.smoothIdleShaftDir.copy(_shaftDir);
          this.hasSmoothIdleShaft = true;
        } else {
          const blend = 1 - Math.exp(-Math.max(0.001, this.lastStepDt) * 14);
          this.smoothIdleShaftDir.lerp(_shaftDir, blend).normalize();
          _shaftDir.copy(this.smoothIdleShaftDir);
        }
      } else {
        this.hasSmoothIdleShaft = false;
      }
      makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      calibrateWeaponToGripTarget(handR, _palmR, _targetQuat, this.weapon.root, this.weapon.grip.position);
    } else if (isBow && handL && hasL) {
      // Align left forearm & clenched fist vertically along bow riser (+Y) so bow sits dead-center in Huang Zhong's palm!
      if (this.currentState === 'idle') {
        this.alignForearmAndWristToGrip(this.skeleton.foreArmL, this.skeleton.handL, true, _charUp, 0.34);
        getPalmWorldPosition(this.skeleton.handL, this.skeleton.handLMid, this.skeleton.foreArmL, _palmL);
        this.applyFistPocketOffset(this.skeleton.handL, true, _palmL);
      }
      _shaftDir.copy(_charFwd).addScaledVector(_charUp, 0.04).normalize();
      makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      calibrateWeaponToGripTarget(handL, _palmL, _targetQuat, this.weapon.root, this.weapon.grip.position);
    } else if (this.recipe.weaponId === 'wpn_fan' && handR && hasR) {
      if (this.currentState === 'idle') {
        const wave = Math.sin(this.idleBreathTime * 2.1) * 0.1;
        // Fan handle-to-feather axis (+Y in fan space) held upright-slightly-outward by right fist;
        // keep forearm roll minimal so Zhuge Liang's wide Hanfu silk sleeve drapes smoothly without twisting!
        _worldAxis.copy(_charUp).multiplyScalar(0.95).addScaledVector(_charRight, 0.22 + wave * 0.5).addScaledVector(_charFwd, 0.18).normalize();
        this.alignForearmAndWristToGrip(this.skeleton.foreArmR, this.skeleton.handR, false, _worldAxis, 0.24, 0.08);
        getPalmWorldPosition(this.skeleton.handR, this.skeleton.handRMid, this.skeleton.foreArmR, _palmR);
        this.applyFistPocketOffset(this.skeleton.handR, false, _palmR);

        // Angle the sculpted Bagua white-crane fan face cleanly forward toward the viewer
        _shaftDir
          .copy(_charFwd)
          .multiplyScalar(0.94)
          .addScaledVector(_charRight, 0.24 + wave)
          .addScaledVector(_charUp, -0.06)
          .normalize();
        makeBasisQuat(_shaftDir, _worldAxis, _targetQuat);
      } else {
        if (this.skeleton.foreArmR) {
          this.skeleton.foreArmR.getWorldPosition(_foreR);
          _shaftDir.subVectors(_palmR, _foreR);
          if (_shaftDir.lengthSq() > 1e-5) {
            _shaftDir.normalize().lerp(_charFwd, 0.55).normalize();
          } else {
            _shaftDir.copy(_charFwd);
          }
        } else {
          _shaftDir.copy(_charFwd);
        }
        makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      }
      calibrateWeaponToGripTarget(handR, _palmR, _targetQuat, this.weapon.root, this.weapon.grip.position);
    } else if (handR && hasR) {
      // Swords, minion short spear, simplified guandao: natural forearm pronation + clamped wrist alignment (~60° from forearm!)
      const isSword = this.recipe.weaponId === 'wpn_dual_swords' || this.recipe.weaponId === 'wpn_short_sword';
      if (this.skeleton.foreArmR) {
        this.skeleton.foreArmR.getWorldPosition(_foreR);
        _shaftDir.subVectors(_palmR, _foreR);
        if (_shaftDir.lengthSq() > 1e-5) {
          _shaftDir.normalize();
          // Natural sovereign sword idle: blades angled heroically forward-outward-slightly-down (~60° from forearm)
          const outBias = this.recipe.weaponId === 'wpn_dual_swords' ? 0.46 : 0.28;
          const upBias = this.currentState === 'idle' ? -0.24 : 0.28;
          _worldAxis.copy(_charFwd).multiplyScalar(0.84).addScaledVector(_charUp, upBias).addScaledVector(_charRight, outBias).normalize();
          _shaftDir.lerp(_worldAxis, this.currentState === 'idle' ? 0.94 : 0.35).normalize();
        } else {
          _shaftDir.copy(_charFwd).addScaledVector(_charUp, -0.2).normalize();
        }
      } else {
        _shaftDir.copy(_charFwd).addScaledVector(_charUp, -0.2).normalize();
      }
      this.enforceWeaponBodyClearance(_palmR, _shaftDir, rearLen, frontLen, isSword ? 0.21 : 0.27);
      if (isSword && this.currentState === 'idle') {
        this.alignForearmAndWristToGrip(this.skeleton.foreArmR, this.skeleton.handR, false, _shaftDir, 0.36);
        getPalmWorldPosition(this.skeleton.handR, this.skeleton.handRMid, this.skeleton.foreArmR, _palmR);
        this.applyFistPocketOffset(this.skeleton.handR, false, _palmR);
      }
      if (this.currentState === 'idle') {
        if (!this.hasSmoothIdleShaft) {
          this.smoothIdleShaftDir.copy(_shaftDir);
          this.hasSmoothIdleShaft = true;
        } else {
          const blend = 1 - Math.exp(-Math.max(0.001, this.lastStepDt) * 14);
          this.smoothIdleShaftDir.lerp(_shaftDir, blend).normalize();
          _shaftDir.copy(this.smoothIdleShaftDir);
        }
      } else {
        this.hasSmoothIdleShaft = false;
      }
      makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      calibrateWeaponToGripTarget(handR, _palmR, _targetQuat, this.weapon.root, this.weapon.grip.position);
    }

    // Secondary left-hand sword (Liu Bei dual swords)
    if (this.weapon.secondary && this.weapon.secondarySocket === 'hand_L' && handL && hasL) {
      if (this.skeleton.foreArmL) {
        this.skeleton.foreArmL.getWorldPosition(_foreL);
        _shaftDir.subVectors(_palmL, _foreL);
        if (_shaftDir.lengthSq() > 1e-5) {
          _shaftDir.normalize();
          const upBias = this.currentState === 'idle' ? -0.24 : 0.28;
          _worldAxis.copy(_charFwd).multiplyScalar(0.84).addScaledVector(_charUp, upBias).addScaledVector(_charRight, -0.46).normalize();
          _shaftDir.lerp(_worldAxis, this.currentState === 'idle' ? 0.94 : 0.35).normalize();
        } else {
          _shaftDir.copy(_charFwd).addScaledVector(_charUp, -0.2).normalize();
        }
      } else {
        _shaftDir.copy(_charFwd).addScaledVector(_charUp, -0.2).normalize();
      }
      this.enforceWeaponBodyClearance(_palmL, _shaftDir, 0.16, 0.96, 0.21);
      if (this.currentState === 'idle') {
        this.alignForearmAndWristToGrip(this.skeleton.foreArmL, this.skeleton.handL, true, _shaftDir, 0.36);
        getPalmWorldPosition(this.skeleton.handL, this.skeleton.handLMid, this.skeleton.foreArmL, _palmL);
        this.applyFistPocketOffset(this.skeleton.handL, true, _palmL);
      }
      if (this.currentState === 'idle') {
        if (!this.hasSmoothIdleOffhand) {
          this.smoothIdleOffhandDir.copy(_shaftDir);
          this.hasSmoothIdleOffhand = true;
        } else {
          const blend = 1 - Math.exp(-Math.max(0.001, this.lastStepDt) * 14);
          this.smoothIdleOffhandDir.lerp(_shaftDir, blend).normalize();
          _shaftDir.copy(this.smoothIdleOffhandDir);
        }
      } else {
        this.hasSmoothIdleOffhand = false;
      }
      makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      calibrateWeaponToGripTarget(handL, _palmL, _targetQuat, this.weapon.secondary);
    }

    // Offhand weapon (e.g. infantry shield on left arm)
    if (this.offhandWeapon && handL && hasL) {
      _shaftDir.copy(_charFwd).multiplyScalar(0.82).addScaledVector(_charRight, -0.55).normalize();
      makeBasisQuat(_shaftDir, _charUp, _targetQuat);
      calibrateWeaponToGripTarget(handL, _palmL, _targetQuat, this.offhandWeapon.root, this.offhandWeapon.grip.position);
    }

    this.root.updateMatrixWorld(true);
  }

  playState(next: OfficerAnimState, forceRestart = false): void {
    if (this.disposed) return;
    if (!forceRestart && next === this.currentState && this.activeAction?.isRunning()) return;
    if (next !== 'idle') {
      this.hasSmoothIdleShaft = false;
      this.hasSmoothIdleOffhand = false;
    }
    const act = this.actions.get(next) || this.actions.get('idle');
    if (!act) return;

    const binding = CORE_ASSETS[this.recipe.mesh].animTree[next];
    const isLocomotion = next === 'idle' || next === 'run' || next === 'dodge';
    const defaultFade = isLocomotion ? 0.18 : 0.08;
    const fade = forceRestart ? 0.04 : Math.max(binding?.fade ?? defaultFade, defaultFade * 0.75);
    const startOffset = binding?.startTime ?? 0;

    act.enabled = true;
    act.setEffectiveWeight(1);
    if (this.activeAction && this.activeAction !== act) {
      act.reset().play();
      if (startOffset > 0 && startOffset < act.getClip().duration) {
        act.time = startOffset;
      }
      act.crossFadeFrom(this.activeAction, fade, false);
    } else {
      act.reset().play();
      if (startOffset > 0 && startOffset < act.getClip().duration) {
        act.time = startOffset;
      }
    }
    this.activeAction = act;
    this.currentState = next;
  }

  triggerHitFlash(durationSec = 0.065): void {
    this.hitFlashTime = Math.max(this.hitFlashTime, durationSec);
  }

  /** Sync officer visual transform and animation from authoritative sim state (with alpha interpolation & hitstop timeScale). */
  syncFromSim(
    sim: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      state: string;
      move?: string | null;
      moveT?: number;
      moveSeq?: number;
      speed?: number;
      dead?: boolean;
      flash?: number;
      aimCharge?: number;
    },
    groundY: number,
    dt: number,
    alpha = 1,
    animTimeScale = 1
  ): void {
    if (this.disposed) return;

    const targetY = groundY + sim.y;
    if (!this.hasPrevPose) {
      this.prevSimX = sim.x;
      this.prevSimY = targetY;
      this.prevSimZ = sim.z;
      this.prevSimYaw = sim.yaw;
      this.hasPrevPose = true;
    }

    const k = Math.max(0, Math.min(1, alpha));
    const ix = this.prevSimX + (sim.x - this.prevSimX) * k;
    const iy = this.prevSimY + (targetY - this.prevSimY) * k;
    const iz = this.prevSimZ + (sim.z - this.prevSimZ) * k;
    const dyaw = Math.atan2(Math.sin(sim.yaw - this.prevSimYaw), Math.cos(sim.yaw - this.prevSimYaw));
    const iyaw = this.prevSimYaw + dyaw * k;

    this.root.position.set(ix, iy, iz);
    this.root.rotation.set(0, iyaw, 0);

    this.prevSimX = sim.x;
    this.prevSimY = targetY;
    this.prevSimZ = sim.z;
    this.prevSimYaw = sim.yaw;

    // Map sim state -> animTree state
    let desired: OfficerAnimState = 'idle';
    let restartAttack = false;
    if (sim.dead || sim.state === 'down') {
      desired = this.actions.has('dead') ? 'dead' : 'hurt';
    } else if (sim.state === 'musou') {
      desired = 'musou';
    } else if (sim.state === 'attack') {
      const isHeavy = !!sim.move && (sim.move.startsWith('c') || sim.move === 'jc' || sim.move === 'storm' || sim.move === 'leap');
      desired = isHeavy ? 'attackHeavy' : 'attackLight';
      if (typeof sim.moveSeq === 'number' && sim.moveSeq !== this.lastAttackSeq) {
        this.lastAttackSeq = sim.moveSeq;
        restartAttack = true;
      }
    } else if (sim.state === 'dodge') {
      desired = 'dodge';
    } else if (sim.state === 'jump') {
      desired = 'jump';
    } else if (sim.state === 'hurt' || sim.state === 'stagger') {
      desired = 'hurt';
    } else if (sim.state === 'run' || (sim.speed ?? 0) > 0.8) {
      desired = 'run';
    } else if (sim.state === 'taunt') {
      desired = this.actions.has('taunt') ? 'taunt' : 'victory';
    }

    this.playState(desired, restartAttack);
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.lastStepDt = clampedDt;
    this.idleBreathTime += clampedDt * animTimeScale;
    this.updateMixerClean(clampedDt * animTimeScale);

    // Dynamic bow draw visual update for Huang Zhong & NPC bow officers (e.g., Xiahou Yuan)
    if (this.weapon.setBowDraw) {
      let drawVal = 0;
      if (sim.move === 'aim') {
        drawVal = sim.aimCharge ?? 0.85;
      } else if (sim.state === 'attack') {
        const atkT = sim.moveT ?? 0;
        drawVal = atkT > 0 ? Math.min(0.95, 0.35 + atkT * 0.025) : 0.88;
      }
      this.weapon.setBowDraw(drawVal);
    }

    // Subtle procedural lean on run / dodge
    if (desired === 'run') {
      this.visualRoot.rotation.x = 0.1;
    } else if (desired === 'dodge') {
      this.visualRoot.rotation.x = 0.24;
    } else {
      this.visualRoot.rotation.x *= 0.82;
    }

    // Align weapons & offhand grip to live palm landmarks after mixer update
    this.syncAttachments();

    // Crisp white-amber emissive hit-flash (visible even when base material emissive is black)
    if (sim.flash && sim.flash > 0) {
      this.hitFlashTime = Math.max(this.hitFlashTime, 0.07);
    }
    if (this.hitFlashTime > 0) {
      this.hitFlashTime = Math.max(0, this.hitFlashTime - clampedDt);
      const glow = Math.min(1, this.hitFlashTime / 0.07);
      for (let i = 0; i < this.clonedMaterials.length; i++) {
        const std = this.clonedMaterials[i] as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          if (glow > 0.01) {
            std.emissive.copy(this.originalEmissives[i]).lerp(_hitFlashColor, glow * 0.45);
            std.emissiveIntensity = this.originalEmissiveIntensities[i] + glow * 0.34;
          } else {
            std.emissive.copy(this.originalEmissives[i]);
            std.emissiveIntensity = this.originalEmissiveIntensities[i];
          }
        }
      }
    }
  }

  /** Step preview turntable animation (Select / Result screens). */
  stepPreview(dt: number, state: OfficerAnimState = 'idle'): void {
    if (this.disposed) return;
    this.playState(state, false);
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.lastStepDt = clampedDt;
    this.idleBreathTime += clampedDt;
    this.updateMixerClean(clampedDt);
    this.syncAttachments();
  }

  /** Get world-space weapon base and tip points for smooth ribbon trails & VFX emission. */
  getWeaponSegment(outBase: THREE.Vector3, outTip: THREE.Vector3): boolean {
    if (this.disposed) return false;
    this.weapon.grip.getWorldPosition(_tipA);
    this.weapon.tip.getWorldPosition(_tipB);
    outBase.copy(_tipA);
    outTip.copy(_tipB);
    return true;
  }

  /** Get world-space muzzle / fan-edge / arrow-launch position. */
  getMuzzleWorldPosition(out: THREE.Vector3): THREE.Vector3 {
    const anchor = this.weapon.muzzle || this.weapon.tip;
    anchor.getWorldPosition(out);
    return out;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    for (const g of this.clonedGeometries) {
      g.dispose();
    }
    this.clonedGeometries.length = 0;
    for (const m of this.clonedMaterials) {
      const std = m as THREE.MeshStandardMaterial;
      if (std?.map?.userData?.ownedDerivedTexture) {
        std.map.dispose();
      }
      m.dispose();
    }
    this.clonedMaterials.length = 0;
    for (const acc of this.accessoryGroups) {
      acc.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && (obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      acc.removeFromParent();
    }
    this.accessoryGroups.length = 0;
    disposeWeaponAssembly(this.weapon);
    disposeWeaponAssembly(this.offhandWeapon);
    this.offhandWeapon = null;
    this.root.removeFromParent();
    this.handle.release();
  }
}
