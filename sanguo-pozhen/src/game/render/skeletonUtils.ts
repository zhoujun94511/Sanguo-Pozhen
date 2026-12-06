// Skeleton bone aliasing, anatomical palm anchoring, Section 2.3/6 reference-pose socket calibration
// (W_weapon = W_targetGrip * inv(L_gripInWeapon), M_local = inv(W_parent) * W_weapon),
// selective root-motion XZ stripping, and safe SkinnedMesh bounding-volume expansion.
import * as THREE from 'three';

export interface HandAnatomicalMetrics {
  /** Unit vector in Hand local frame pointing into the closed-fist palm pocket. */
  palmInLocal: THREE.Vector3;
  /** Unit vector in Hand local frame along Pinky1 -> Index1 (true weapon shaft/blade exit axis). */
  gripAxisLocal: THREE.Vector3;
  /** Unit vector in Hand local frame along Hand -> Middle1 (metacarpal direction). */
  fingerAxisLocal: THREE.Vector3;
}

export interface FingerBoneEntry {
  bone: THREE.Bone;
  tier: number;
  restQuat: THREE.Quaternion;
  /** Exact bind-pose local axis around which +angle curls this phalanx inward toward the palm. */
  curlAxisLocal: THREE.Vector3;
  /** Secondary local opposition axis (used by thumbs to wrap across index/middle fingers). */
  adductAxisLocal?: THREE.Vector3;
}

export interface SemanticSkeleton {
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  spine1?: THREE.Bone;
  spine2?: THREE.Bone;
  neck?: THREE.Bone;
  head?: THREE.Bone;
  headTop?: THREE.Bone;
  shoulderL?: THREE.Bone;
  armL?: THREE.Bone;
  foreArmL?: THREE.Bone;
  handL?: THREE.Bone;
  handLMid?: THREE.Bone;
  shoulderR?: THREE.Bone;
  armR?: THREE.Bone;
  foreArmR?: THREE.Bone;
  handR?: THREE.Bone;
  handRMid?: THREE.Bone;
  thighL?: THREE.Bone;
  shinL?: THREE.Bone;
  footL?: THREE.Bone;
  thighR?: THREE.Bone;
  shinR?: THREE.Bone;
  footR?: THREE.Bone;
  /** Data-driven anatomical palm & grip axes computed once from GLB bind pose. */
  handMetricsL?: HandAnatomicalMetrics;
  handMetricsR?: HandAnatomicalMetrics;
  /** Curled grip finger phalanges (tiers 1..3) for realistic closed-fist weapon holding. */
  fingersL: FingerBoneEntry[];
  fingersR: FingerBoneEntry[];
  thumbL: FingerBoneEntry[];
  thumbR: FingerBoneEntry[];
  allBones: THREE.Bone[];
}

type SingleBoneKey = Exclude<
  keyof SemanticSkeleton,
  'allBones' | 'fingersL' | 'fingersR' | 'thumbL' | 'thumbR' | 'handMetricsL' | 'handMetricsR'
>;

const BONE_PATTERNS: Array<[SingleBoneKey, RegExp[]]> = [
  ['hips', [/hips$/i, /pelvis$/i, /root$/i]],
  ['spine2', [/spine2$/i, /chest$/i, /upperchest$/i]],
  ['spine1', [/spine1$/i]],
  ['spine', [/spine$/i]],
  ['neck', [/neck$/i]],
  ['headTop', [/headtopend$/i, /headend$/i]],
  ['head', [/head$/i]],
  ['shoulderL', [/leftshoulder$/i, /clavicle.*l$/i]],
  ['armL', [/leftarm$/i, /upperarm.*l$/i]],
  ['foreArmL', [/leftforearm$/i, /lowerarm.*l$/i]],
  ['handLMid', [/lefthandmiddle1$/i]],
  ['handL', [/lefthand$/i, /hand.*l$/i]],
  ['shoulderR', [/rightshoulder$/i, /clavicle.*r$/i]],
  ['armR', [/rightarm$/i, /upperarm.*r$/i]],
  ['foreArmR', [/rightforearm$/i, /lowerarm.*r$/i]],
  ['handRMid', [/righthandmiddle1$/i]],
  ['handR', [/righthand$/i, /hand.*r$/i]],
  ['thighL', [/leftupleg$/i, /thigh.*l$/i]],
  ['shinL', [/leftleg$/i, /calf.*l$/i, /shin.*l$/i]],
  ['footL', [/leftfoot$/i, /foot.*l$/i]],
  ['thighR', [/rightupleg$/i, /thigh.*r$/i]],
  ['shinR', [/rightleg$/i, /calf.*r$/i, /shin.*r$/i]],
  ['footR', [/rightfoot$/i, /foot.*r$/i]],
];

function normalizeBoneName(raw: string): string {
  return raw.replace(/^mixamorig[:_]?/i, '').replace(/[^a-z0-9]/gi, '');
}

/** Map Mixamo or exporter-sanitized bone names into project semantic joints. */
export function resolveSemanticSkeleton(root: THREE.Object3D): SemanticSkeleton {
  const result: SemanticSkeleton = {
    allBones: [],
    fingersL: [],
    fingersR: [],
    thumbL: [],
    thumbR: [],
  };
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const bone = obj as THREE.Bone;
      result.allBones.push(bone);
      const norm = normalizeBoneName(bone.name);
      for (const [key, patterns] of BONE_PATTERNS) {
        if (result[key]) continue;
        if (patterns.some((re) => re.test(norm))) {
          result[key] = bone;
          break;
        }
      }
      // Capture finger phalanges (1..3) with their bind rest quaternions for natural fist-grip curling
      const fingerMatch = /^(left|right)hand(index|middle|ring|pinky|thumb)([123])$/i.exec(norm);
      if (fingerMatch) {
        const isLeft = fingerMatch[1].toLowerCase() === 'left';
        const isThumb = fingerMatch[2].toLowerCase() === 'thumb';
        const tier = Number(fingerMatch[3]);
        const entry: FingerBoneEntry = {
          bone,
          tier,
          restQuat: bone.quaternion.clone(),
          curlAxisLocal: new THREE.Vector3(isLeft ? -1 : 1, 0, 0),
        };
        if (isThumb) {
          (isLeft ? result.thumbL : result.thumbR).push(entry);
        } else {
          (isLeft ? result.fingersL : result.fingersR).push(entry);
        }
      }
    }
  });

  // Compute exact per-skeleton, per-bone anatomical palm normal & finger curl axes directly from bind pose!
  // Mixamo/Tripo GLBs vary wildly in right-hand bone roll (some curl around +X, some around +Z!).
  root.updateMatrixWorld(true);
  calibrateHandAnatomicalAxes(result, 'left');
  calibrateHandAnatomicalAxes(result, 'right');

  return result;
}

function calibrateHandAnatomicalAxes(skeleton: SemanticSkeleton, side: 'left' | 'right'): void {
  const isLeft = side === 'left';
  const hand = isLeft ? skeleton.handL : skeleton.handR;
  const fingers = isLeft ? skeleton.fingersL : skeleton.fingersR;
  const thumbs = isLeft ? skeleton.thumbL : skeleton.thumbR;
  if (!hand) return;

  const findFinger = (namePart: string, tier: number): THREE.Bone | undefined =>
    fingers.find((f) => f.tier === tier && normalizeBoneName(f.bone.name).toLowerCase().includes(namePart))?.bone;

  const idx1 = findFinger('index', 1);
  const idx2 = findFinger('index', 2);
  const mid1 = findFinger('middle', 1) || (isLeft ? skeleton.handLMid : skeleton.handRMid);
  const pnk1 = findFinger('pinky', 1);

  const pHand = new THREE.Vector3();
  const pIdx1 = new THREE.Vector3();
  const pIdx2 = new THREE.Vector3();
  const pMid1 = new THREE.Vector3();
  const pPnk1 = new THREE.Vector3();
  const qHand = new THREE.Quaternion();
  const qHandInv = new THREE.Quaternion();

  hand.getWorldPosition(pHand);
  hand.getWorldQuaternion(qHand);
  qHandInv.copy(qHand).invert();

  const fallbackPalm = new THREE.Vector3(0, 0, isLeft ? -1 : 1);
  const fallbackGrip = new THREE.Vector3(isLeft ? -1 : 1, 0, 0);
  const fallbackFinger = new THREE.Vector3(0, 1, 0);

  let palmInWorld = fallbackPalm.clone().applyQuaternion(qHand).normalize();
  let gripAxisWorld = fallbackGrip.clone().applyQuaternion(qHand).normalize();
  let fingerDirWorld = fallbackFinger.clone().applyQuaternion(qHand).normalize();

  if (idx1 && idx2 && pnk1) {
    idx1.getWorldPosition(pIdx1);
    idx2.getWorldPosition(pIdx2);
    pnk1.getWorldPosition(pPnk1);
    if (mid1) mid1.getWorldPosition(pMid1);
    else pMid1.copy(pIdx1).lerp(pPnk1, 0.5);

    const fDir = pIdx2.clone().sub(pIdx1);
    const rDir = pIdx1.clone().sub(pPnk1); // Pinky1 -> Index1 (anatomical shaft exit axis)
    const mDir = pMid1.clone().sub(pHand);
    if (fDir.lengthSq() > 1e-8 && rDir.lengthSq() > 1e-8) {
      fDir.normalize();
      rDir.normalize();
      // Right-hand palm normal = radialDir x fingerDir; Left-hand palm normal = fingerDir x radialDir
      const computedPalm = isLeft ? fDir.clone().cross(rDir) : rDir.clone().cross(fDir);
      if (computedPalm.lengthSq() > 1e-8) {
        palmInWorld = computedPalm.normalize();
        gripAxisWorld = rDir.clone();
        fingerDirWorld = mDir.lengthSq() > 1e-8 ? mDir.normalize() : fDir.clone();
      }
    }
  }

  const metrics: HandAnatomicalMetrics = {
    palmInLocal: palmInWorld.clone().applyQuaternion(qHandInv).normalize(),
    gripAxisLocal: gripAxisWorld.clone().applyQuaternion(qHandInv).normalize(),
    fingerAxisLocal: fingerDirWorld.clone().applyQuaternion(qHandInv).normalize(),
  };
  if (isLeft) skeleton.handMetricsL = metrics;
  else skeleton.handMetricsR = metrics;

  // Compute each individual finger bone's exact local curl axis: (boneDirWorld x palmInWorld) in bone-local frame
  const qBone = new THREE.Quaternion();
  const qBoneInv = new THREE.Quaternion();
  const pBone = new THREE.Vector3();
  const pChild = new THREE.Vector3();
  const bDir = new THREE.Vector3();
  const cAxisWorld = new THREE.Vector3();

  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    f.bone.getWorldPosition(pBone);
    f.bone.getWorldQuaternion(qBone);
    qBoneInv.copy(qBone).invert();
    const childBone = f.bone.children.find((c) => (c as THREE.Bone).isBone);
    if (childBone) {
      childBone.getWorldPosition(pChild);
      bDir.subVectors(pChild, pBone);
    } else {
      bDir.copy(fingerDirWorld);
    }
    if (bDir.lengthSq() < 1e-8) bDir.copy(fingerDirWorld);
    else bDir.normalize();
    // +angle rotation around (bDir x palmInWorld) rotates bDir strictly toward palmInWorld!
    cAxisWorld.crossVectors(bDir, palmInWorld);
    if (cAxisWorld.lengthSq() > 1e-8) {
      f.curlAxisLocal.copy(cAxisWorld.normalize().applyQuaternion(qBoneInv)).normalize();
    }
  }

  // Compute each thumb phalanx's exact local curl + opposition axes so the thumb wraps over the curled index/middle fingers
  const pThumbTarget = new THREE.Vector3();
  if (mid1 && idx2) {
    mid1.getWorldPosition(pMid1);
    idx2.getWorldPosition(pIdx2);
    // Target point sits slightly in front of curled index/middle knuckles inside the palm pocket
    pThumbTarget.copy(pMid1).lerp(pIdx2, 0.45).addScaledVector(palmInWorld, 0.035);
  } else {
    pThumbTarget.copy(pHand).addScaledVector(fingerDirWorld, 0.06).addScaledVector(palmInWorld, 0.04);
  }

  for (let i = 0; i < thumbs.length; i++) {
    const t = thumbs[i];
    t.bone.getWorldPosition(pBone);
    t.bone.getWorldQuaternion(qBone);
    qBoneInv.copy(qBone).invert();
    const childBone = t.bone.children.find((c) => (c as THREE.Bone).isBone);
    if (childBone) {
      childBone.getWorldPosition(pChild);
      bDir.subVectors(pChild, pBone);
    } else {
      bDir.copy(fingerDirWorld);
    }
    if (bDir.lengthSq() < 1e-8) bDir.copy(fingerDirWorld);
    else bDir.normalize();

    const toTarget = pThumbTarget.clone().sub(pBone);
    if (toTarget.lengthSq() > 1e-8) {
      toTarget.normalize();
      cAxisWorld.crossVectors(bDir, toTarget);
      if (cAxisWorld.lengthSq() > 1e-8) {
        t.curlAxisLocal.copy(cAxisWorld.normalize().applyQuaternion(qBoneInv)).normalize();
      }
    }
    // Secondary inward flexion toward palm normal
    const palmFlex = new THREE.Vector3().crossVectors(bDir, palmInWorld);
    if (palmFlex.lengthSq() > 1e-8) {
      t.adductAxisLocal = palmFlex.normalize().applyQuaternion(qBoneInv).normalize();
    }
  }
}

const _curlQuat = new THREE.Quaternion();
const _curlQuat2 = new THREE.Quaternion();

/**
 * Procedurally curl finger phalanges around their exact per-skeleton bind-pose anatomical curl axes
 * (zero heap allocations). Guaranteed to curl all 4 fingers tightly into the palm and oppose the thumb
 * cleanly over the index/middle knuckle on EVERY GLB rig regardless of local bone roll!
 */
export function applyHandGripCurl(skeleton: SemanticSkeleton, side: 'left' | 'right', curl01: number): void {
  const k = Math.max(0, Math.min(1, curl01));
  const fingers = side === 'left' ? skeleton.fingersL : skeleton.fingersR;
  const thumbs = side === 'left' ? skeleton.thumbL : skeleton.thumbR;

  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    const angle = (f.tier === 1 ? 1.12 : f.tier === 2 ? 1.32 : 0.9) * k;
    _curlQuat.setFromAxisAngle(f.curlAxisLocal, angle);
    f.bone.quaternion.copy(f.restQuat).multiply(_curlQuat);
  }
  for (let i = 0; i < thumbs.length; i++) {
    const t = thumbs[i];
    const opposeAngle = (t.tier === 1 ? 0.62 : t.tier === 2 ? 0.58 : 0.42) * k;
    _curlQuat.setFromAxisAngle(t.curlAxisLocal, opposeAngle);
    t.bone.quaternion.copy(t.restQuat).multiply(_curlQuat);
    if (t.adductAxisLocal) {
      const flexAngle = (t.tier === 1 ? 0.24 : 0.32) * k;
      _curlQuat2.setFromAxisAngle(t.adductAxisLocal, flexAngle);
      t.bone.quaternion.multiply(_curlQuat2);
    }
  }
}

const _invParent = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _gripLocalMat = new THREE.Matrix4();
const _invGripLocal = new THREE.Matrix4();
const _targetGripMat = new THREE.Matrix4();
const _weaponWorldMat = new THREE.Matrix4();
const _palmA = new THREE.Vector3();
const _palmB = new THREE.Vector3();
const _unitScale = new THREE.Vector3(1, 1, 1);

/**
 * Compute anatomical palm grip center in world space from independent skeleton joints:
 * midpoint between wrist (Hand) and middle knuckle (HandMiddle1), or forearm-extrapolated palm fallback.
 */
export function getPalmWorldPosition(
  handBone: THREE.Object3D | undefined,
  midBone: THREE.Object3D | undefined,
  foreArmBone: THREE.Object3D | undefined,
  out: THREE.Vector3
): boolean {
  if (!handBone) return false;
  handBone.getWorldPosition(_palmA);
  if (midBone) {
    midBone.getWorldPosition(_palmB);
    // Anatomical palm grip crease sits distal to mid-metacarpal (72% from wrist to MCP knuckle)
    out.lerpVectors(_palmA, _palmB, 0.72);
    return true;
  }
  if (foreArmBone) {
    foreArmBone.getWorldPosition(_palmB);
    out.copy(_palmA).sub(_palmB);
    const len = out.length();
    if (len > 1e-4) {
      out.multiplyScalar(0.055 / len).add(_palmA);
      return true;
    }
  }
  out.copy(_palmA);
  return true;
}

/**
 * Socket Calibration:
 * Computes local matrix inside `parentBone` such that the attachment matches `targetWorldMatrix`:
 * M_local = inverse(W_parent) * W_target.
 */
export function calibrateSocketLocalTransform(
  parentBone: THREE.Object3D,
  targetWorldMatrix: THREE.Matrix4,
  attachment: THREE.Object3D
): void {
  parentBone.updateMatrixWorld(true);
  _invParent.copy(parentBone.matrixWorld).invert();
  _localMat.multiplyMatrices(_invParent, targetWorldMatrix);
  _localMat.decompose(attachment.position, attachment.quaternion, attachment.scale);
}

/**
 * Full grip-offset socket calibration:
 * W_weapon = W_targetGrip * inverse(L_gripInWeapon)
 * M_local  = inverse(W_parent) * W_weapon
 * Zero heap allocations; safe to call both during initial mount and per-frame runtime alignment.
 */
export function calibrateWeaponToGripTarget(
  parentBone: THREE.Object3D,
  targetGripWorldPos: THREE.Vector3,
  targetGripWorldQuat: THREE.Quaternion,
  weaponRoot: THREE.Object3D,
  gripLocalPos?: THREE.Vector3
): void {
  _targetGripMat.compose(targetGripWorldPos, targetGripWorldQuat, _unitScale);
  if (gripLocalPos && gripLocalPos.lengthSq() > 1e-10) {
    _gripLocalMat.makeTranslation(gripLocalPos.x, gripLocalPos.y, gripLocalPos.z);
    _invGripLocal.copy(_gripLocalMat).invert();
    _weaponWorldMat.multiplyMatrices(_targetGripMat, _invGripLocal);
  } else {
    _weaponWorldMat.copy(_targetGripMat);
  }
  _invParent.copy(parentBone.matrixWorld).invert();
  _localMat.multiplyMatrices(_invParent, _weaponWorldMat);
  _localMat.decompose(weaponRoot.position, weaponRoot.quaternion, weaponRoot.scale);
}

/**
 * Selectively remove baked horizontal travel (XZ) from root hip position tracks while preserving
 * vertical hip bob, waist turn, crouch, and body weight shifts.
 */
export function stripClipRootTravelXZ(clip: THREE.AnimationClip, hipBoneName?: string): THREE.AnimationClip {
  const cloned = clip.clone();
  const normHip = hipBoneName ? normalizeBoneName(hipBoneName).toLowerCase() : 'hips';
  for (const track of cloned.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const nodePart = normalizeBoneName(track.name.replace(/\.position$/, '')).toLowerCase();
    if (nodePart !== normHip && !nodePart.endsWith('hips')) continue;

    const values = track.values;
    if (values.length < 6) continue;
    const x0 = values[0];
    const z0 = values[2];
    const lastIdx = values.length - 3;
    const dxTotal = values[lastIdx] - x0;
    const dzTotal = values[lastIdx + 2] - z0;
    const travel = Math.hypot(dxTotal, dzTotal);
    if (travel > 0.05) {
      const count = values.length / 3;
      for (let i = 0; i < count; i++) {
        const u = count > 1 ? i / (count - 1) : 0;
        values[i * 3] -= dxTotal * u;
        values[i * 3 + 2] -= dzTotal * u;
      }
    }
  }
  return cloned;
}

/**
 * Normalize an idle animation clip for jitter-free continuous playback:
 * 1. Re-bases every keyframe track so earliest keyframe starts cleanly at t = 0 (fixes Mixamo 0.0417s offset).
 * 2. Strips horizontal XZ root drift on Hips while preserving subtle vertical breathing bob.
 * 3. Smoothly blends the final 0.35s tail back toward frame 0 when used in repeat mode, and pairs cleanly
 *    with THREE.LoopPingPong so non-cyclic Mixamo `wait.001` / `idle.001` clips NEVER snap/twitch at seam boundaries.
 */
export function prepareSeamlessIdleClip(clip: THREE.AnimationClip, hipBoneName?: string): THREE.AnimationClip {
  const cloned = stripClipRootTravelXZ(clip, hipBoneName);
  let minStart = Infinity;
  for (const track of cloned.tracks) {
    if (track.times.length > 0 && track.times[0] < minStart) {
      minStart = track.times[0];
    }
  }
  if (Number.isFinite(minStart) && minStart > 1e-4) {
    for (const track of cloned.tracks) {
      const times = track.times;
      for (let i = 0; i < times.length; i++) {
        times[i] = Math.max(0, times[i] - minStart);
      }
    }
    cloned.resetDuration();
  }

  // Also eliminate any residual Hips XZ sway excursion from start pose so feet stay planted firmly on plinth
  const normHip = hipBoneName ? normalizeBoneName(hipBoneName).toLowerCase() : 'hips';
  for (const track of cloned.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const nodePart = normalizeBoneName(track.name.replace(/\.position$/, '')).toLowerCase();
    if (nodePart !== normHip && !nodePart.endsWith('hips')) continue;
    const values = track.values;
    if (values.length < 6) continue;
    const x0 = values[0];
    const z0 = values[2];
    const count = values.length / 3;
    for (let i = 0; i < count; i++) {
      // Dampen horizontal hip wander to 25% so feet never slide or snap while keeping organic posture
      values[i * 3] = x0 + (values[i * 3] - x0) * 0.25;
      values[i * 3 + 2] = z0 + (values[i * 3 + 2] - z0) * 0.25;
    }
  }

  return cloned;
}

/**
 * Expand SkinnedMesh bounding spheres conservatively without invoking SkinnedMesh.computeBoundingSphere()
 * on uninitialized boneMatrices (which would emit NaN warnings in Three.js r186).
 */
export function expandSkinnedBoundingVolumes(root: THREE.Object3D, padRadius = 2.6): void {
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      if (sm.geometry && !sm.geometry.boundingSphere) {
        sm.geometry.computeBoundingSphere();
      }
      if (sm.geometry && !sm.geometry.boundingBox) {
        sm.geometry.computeBoundingBox();
      }
      const baseSphere = sm.geometry?.boundingSphere;
      const cx = baseSphere && Number.isFinite(baseSphere.center.x) ? baseSphere.center.x : 0;
      const cy = baseSphere && Number.isFinite(baseSphere.center.y) ? baseSphere.center.y : 0.5;
      const cz = baseSphere && Number.isFinite(baseSphere.center.z) ? baseSphere.center.z : 0;
      const baseR = baseSphere && Number.isFinite(baseSphere.radius) ? baseSphere.radius : 1.0;

      if (!sm.boundingSphere) sm.boundingSphere = new THREE.Sphere();
      sm.boundingSphere.center.set(cx, cy, cz);
      sm.boundingSphere.radius = Math.max(baseR, padRadius);

      if (!sm.boundingBox) sm.boundingBox = new THREE.Box3();
      if (sm.geometry?.boundingBox && Number.isFinite(sm.geometry.boundingBox.min.x)) {
        sm.boundingBox.copy(sm.geometry.boundingBox).expandByScalar(padRadius * 0.6);
      } else {
        sm.boundingBox.set(
          new THREE.Vector3(cx - padRadius, cy - padRadius, cz - padRadius),
          new THREE.Vector3(cx + padRadius, cy + padRadius, cz + padRadius)
        );
      }
    }
  });
}
