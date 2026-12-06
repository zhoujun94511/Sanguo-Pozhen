<template>
  <div
    v-if="store.virtualControlsActive"
    class="touch-layer"
    :class="{
      swapped: store.swapTouchLayout,
      compact: store.isSmallPhone,
      landscape: store.isLandscapeStage,
    }"
  >
    <!-- Full-stage safe drag zone for smooth camera rotation (prevents accidental desktop PointerLock in compact windows) -->
    <div
      class="look-zone"
      @pointerdown="onLookDown"
      @pointermove="onLookMove"
      @pointerup="onLookUp"
      @pointercancel="onLookUp"
      @lostpointercapture="onLookUp"
    />

    <!-- Floating Virtual Movement Joystick (modeled after mature mobile action controls) -->
    <div
      ref="joyBaseRef"
      class="joy-zone"
      @pointerdown.stop="onJoyDown"
      @pointermove.stop="onJoyMove"
      @pointerup.stop="onJoyUp"
      @pointercancel.stop="onJoyUp"
      @lostpointercapture.stop="onJoyUp"
    >
      <div
        class="joy-ring"
        :class="{ active: joyActive }"
        :style="{ transform: `translate(${ringOffsetX}px, ${ringOffsetY}px)` }"
      >
        <span class="joy-dir dir-n">▲</span>
        <span class="joy-dir dir-s">▼</span>
        <span class="joy-dir dir-w">◀</span>
        <span class="joy-dir dir-e">▶</span>
        <div
          class="joy-knob"
          :class="{ active: joyActive }"
          :style="{ transform: `translate(${knobX}px, ${knobY}px)` }"
        />
      </div>
    </div>

    <!-- Action Cluster: Attack, Charge (Hold for Huang Zhong Bow Aim), Jump, Dodge, Musou, Lock-on -->
    <div class="action-cluster">
      <button
        type="button"
        class="act-btn act-musou"
        :class="{ ready: musouReady, pressed: activeBtns.musou }"
        @pointerdown.stop.prevent="onBtnDown('musou', $event)"
        @pointerup.stop.prevent="onBtnUp('musou', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('musou', true, $event)"
        @lostpointercapture.stop="onBtnUp('musou', true, $event)"
      >
        {{ store.t('touchMusou') }}
      </button>

      <button
        type="button"
        class="act-btn act-target"
        :class="{ pressed: activeBtns.target }"
        @pointerdown.stop.prevent="onBtnDown('target', $event)"
        @pointerup.stop.prevent="onBtnUp('target', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('target', true, $event)"
        @lostpointercapture.stop="onBtnUp('target', true, $event)"
      >
        {{ store.t('touchTarget') }}
      </button>

      <button
        type="button"
        class="act-btn act-jump"
        :class="{ pressed: activeBtns.jump }"
        @pointerdown.stop.prevent="onBtnDown('jump', $event)"
        @pointerup.stop.prevent="onBtnUp('jump', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('jump', true, $event)"
        @lostpointercapture.stop="onBtnUp('jump', true, $event)"
      >
        {{ store.t('touchJump') }}
      </button>

      <button
        type="button"
        class="act-btn act-dodge"
        :class="{ pressed: activeBtns.dodge }"
        @pointerdown.stop.prevent="onBtnDown('dodge', $event)"
        @pointerup.stop.prevent="onBtnUp('dodge', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('dodge', true, $event)"
        @lostpointercapture.stop="onBtnUp('dodge', true, $event)"
      >
        {{ store.t('touchDodge') }}
      </button>

      <button
        type="button"
        class="act-btn act-charge"
        :class="{ pressed: activeBtns.charge }"
        @pointerdown.stop.prevent="onBtnDown('charge', $event)"
        @pointermove.stop="onChargeMove($event)"
        @pointerup.stop.prevent="onBtnUp('charge', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('charge', true, $event)"
        @lostpointercapture.stop="onBtnUp('charge', true, $event)"
      >
        {{ store.t('touchCharge') }}
      </button>

      <button
        type="button"
        class="act-btn act-attack"
        :class="{ pressed: activeBtns.attack }"
        @pointerdown.stop.prevent="onBtnDown('attack', $event)"
        @pointerup.stop.prevent="onBtnUp('attack', false, $event)"
        @pointercancel.stop.prevent="onBtnUp('attack', true, $event)"
        @lostpointercapture.stop="onBtnUp('attack', true, $event)"
      >
        {{ store.t('touchAttack') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, onBeforeUnmount } from 'vue';
import { useGameStore } from '../../stores/useGameStore';
import { rotateScreenDelta } from '../../game/i18n/i18n';
import type { ButtonState } from '../../game/types/contracts';

defineProps<{ musouReady: boolean }>();

const store = useGameStore();
const joyBaseRef = ref<HTMLElement | null>(null);
const joyActive = ref(false);
const knobX = ref(0);
const knobY = ref(0);
const ringOffsetX = ref(0);
const ringOffsetY = ref(0);

let joyPointerId = -1;
let joyOriginX = 0;
let joyOriginY = 0;
const FLOAT_ANCHOR_MAX = 24;
const DEAD_ZONE_RATIO = 0.08;

function getJoyRadius(): number {
  return store.isSmallPhone ? 42 : 52;
}

let lookPointerId = -1;
let lastLookX = 0;
let lastLookY = 0;

let chargeAimLastX = 0;
let chargeAimLastY = 0;

const btnPointers = new Map<keyof ButtonState, number>();
const activeBtns = reactive<Record<keyof ButtonState, boolean>>({
  attack: false,
  charge: false,
  jump: false,
  dodge: false,
  musou: false,
  target: false,
});

function releaseCaptureSafe(el: EventTarget | null, pointerId: number) {
  try {
    (el as HTMLElement | null)?.releasePointerCapture?.(pointerId);
  } catch {
    // ignore if browser already released capture
  }
}

function onJoyDown(e: PointerEvent) {
  if (joyPointerId !== -1) return;
  joyPointerId = e.pointerId;
  joyActive.value = true;
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);

  const rect = joyBaseRef.value?.getBoundingClientRect();
  if (rect) {
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const localTouch = rotateScreenDelta(e.clientX - centerX, e.clientY - centerY, store.softwareRotationDeg);
    const offsetDist = Math.hypot(localTouch.dx, localTouch.dy);
    const clampDist = Math.min(FLOAT_ANCHOR_MAX, offsetDist);
    const ang = Math.atan2(localTouch.dy, localTouch.dx);
    ringOffsetX.value = offsetDist > 1 ? Math.cos(ang) * clampDist : 0;
    ringOffsetY.value = offsetDist > 1 ? Math.sin(ang) * clampDist : 0;

    // Anchor joystick origin at the clamped touch point so thumb starts cleanly centered
    const scale = offsetDist > 0 ? clampDist / offsetDist : 0;
    joyOriginX = centerX + (e.clientX - centerX) * scale;
    joyOriginY = centerY + (e.clientY - centerY) * scale;
  } else {
    ringOffsetX.value = 0;
    ringOffsetY.value = 0;
    joyOriginX = e.clientX;
    joyOriginY = e.clientY;
  }
  updateJoy(e.clientX, e.clientY);
}

function onJoyMove(e: PointerEvent) {
  if (e.pointerId !== joyPointerId) return;
  updateJoy(e.clientX, e.clientY);
}

function onJoyUp(e: PointerEvent) {
  if (e.pointerId !== joyPointerId) return;
  releaseCaptureSafe(e.currentTarget, e.pointerId);
  joyPointerId = -1;
  joyActive.value = false;
  knobX.value = 0;
  knobY.value = 0;
  ringOffsetX.value = 0;
  ringOffsetY.value = 0;
  store.getRuntime()?.input.setVirtualJoystick(0, 0);
}

function updateJoy(cx: number, cy: number) {
  const maxR = getJoyRadius();
  const { dx, dy } = rotateScreenDelta(cx - joyOriginX, cy - joyOriginY, store.softwareRotationDeg);
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(maxR, dist);
  const angle = Math.atan2(dy, dx);
  knobX.value = Math.cos(angle) * clamped;
  knobY.value = Math.sin(angle) * clamped;

  const norm = clamped / maxR;
  if (norm < DEAD_ZONE_RATIO) {
    store.getRuntime()?.input.setVirtualJoystick(0, 0);
    return;
  }
  // Smooth micro-control response curve matching mature action touch joysticks
  const rescaled = (norm - DEAD_ZONE_RATIO) / (1 - DEAD_ZONE_RATIO);
  const curved = Math.pow(rescaled, 1.15);
  store.getRuntime()?.input.setVirtualJoystick(Math.cos(angle) * curved, -Math.sin(angle) * curved);
}

function onLookDown(e: PointerEvent) {
  if (lookPointerId !== -1) return;
  lookPointerId = e.pointerId;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
}

function onLookMove(e: PointerEvent) {
  if (e.pointerId !== lookPointerId) return;
  const rawDx = e.clientX - lastLookX;
  const rawDy = e.clientY - lastLookY;
  lastLookX = e.clientX;
  lastLookY = e.clientY;
  const { dx, dy } = rotateScreenDelta(rawDx, rawDy, store.softwareRotationDeg);
  store.getRuntime()?.input.addLookDelta(dx, dy);
}

function onLookUp(e: PointerEvent) {
  if (e.pointerId !== lookPointerId) return;
  releaseCaptureSafe(e.currentTarget, e.pointerId);
  lookPointerId = -1;
}

function onBtnDown(btn: keyof ButtonState, e: PointerEvent) {
  if (btnPointers.has(btn)) return;
  btnPointers.set(btn, e.pointerId);
  activeBtns[btn] = true;
  if (btn === 'charge') {
    chargeAimLastX = e.clientX;
    chargeAimLastY = e.clientY;
  }
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
  store.getRuntime()?.input.pressVirtualButton(btn);
}

// Fine-tune Huang Zhong bow aim while holding the charge button on touch screens
function onChargeMove(e: PointerEvent) {
  if (btnPointers.get('charge') !== e.pointerId) return;
  const rawDx = e.clientX - chargeAimLastX;
  const rawDy = e.clientY - chargeAimLastY;
  chargeAimLastX = e.clientX;
  chargeAimLastY = e.clientY;
  const { dx, dy } = rotateScreenDelta(rawDx, rawDy, store.softwareRotationDeg);
  if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
    store.getRuntime()?.input.addLookDelta(dx * 0.7, dy * 0.5);
  }
}

function onBtnUp(btn: keyof ButtonState, cancelled: boolean, e: PointerEvent) {
  if (btnPointers.get(btn) !== e.pointerId) return;
  releaseCaptureSafe(e.currentTarget, e.pointerId);
  btnPointers.delete(btn);
  activeBtns[btn] = false;
  store.getRuntime()?.input.releaseVirtualButton(btn, cancelled);
}

onBeforeUnmount(() => {
  const inp = store.getRuntime()?.input;
  if (inp) {
    inp.setVirtualJoystick(0, 0);
    for (const btn of btnPointers.keys()) {
      inp.releaseVirtualButton(btn, true);
    }
  }
  btnPointers.clear();
});
</script>

<style scoped>
.touch-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 25;
  touch-action: none;
}

.look-zone {
  position: absolute;
  top: 66px;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: auto;
  touch-action: none;
}

.joy-zone {
  position: absolute;
  left: max(14px, env(safe-area-inset-left));
  bottom: max(14px, env(safe-area-inset-bottom));
  width: 146px;
  height: 146px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
  touch-action: none;
}

.touch-layer.swapped .joy-zone {
  left: auto;
  right: max(14px, env(safe-area-inset-right));
}

.joy-ring {
  position: relative;
  width: 116px;
  height: 116px;
  border-radius: 50%;
  border: 2px solid rgba(232, 212, 168, 0.36);
  background: radial-gradient(circle, rgba(20, 24, 34, 0.22), rgba(14, 18, 28, 0.56));
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.joy-ring.active {
  border-color: rgba(242, 196, 102, 0.88);
  box-shadow: 0 0 18px rgba(240, 192, 92, 0.25);
}

.joy-dir {
  position: absolute;
  font-size: 9px;
  line-height: 1;
  color: rgba(236, 214, 168, 0.48);
  pointer-events: none;
  user-select: none;
}

.dir-n { top: 6px; left: 50%; transform: translateX(-50%); }
.dir-s { bottom: 6px; left: 50%; transform: translateX(-50%); }
.dir-w { left: 7px; top: 50%; transform: translateY(-50%); }
.dir-e { right: 7px; top: 50%; transform: translateY(-50%); }

.joy-knob {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #f5dfb0, #b3843c);
  border: 1.5px solid rgba(255, 245, 220, 0.55);
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45);
}

.joy-knob.active {
  background: radial-gradient(circle at 35% 35%, #fff0c8, #cf983f);
  box-shadow: 0 0 14px rgba(246, 200, 96, 0.55);
}

.action-cluster {
  position: absolute;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(14px, env(safe-area-inset-bottom));
  width: 204px;
  height: 180px;
  pointer-events: none;
}

.touch-layer.swapped .action-cluster {
  right: auto;
  left: max(12px, env(safe-area-inset-left));
}

.act-btn {
  position: absolute;
  pointer-events: auto;
  touch-action: none;
  border-radius: 50%;
  border: 2px solid rgba(236, 213, 165, 0.55);
  background: rgba(18, 22, 32, 0.72);
  color: #f6ead0;
  font-weight: 700;
  font-size: 13px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.42);
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.act-btn.pressed {
  transform: scale(0.92);
  background: rgba(196, 144, 62, 0.88);
  color: #15120c;
}

/* Default Right-hand Skill Arc */
.act-attack {
  width: 72px;
  height: 72px;
  right: 6px;
  bottom: 6px;
  font-size: 15px;
  border-color: #f0c068;
  background: radial-gradient(circle at 30% 30%, rgba(184, 52, 42, 0.85), rgba(92, 22, 18, 0.88));
}

.act-charge {
  width: 58px;
  height: 58px;
  right: 88px;
  bottom: 14px;
  font-size: 13px;
  border-color: #e6b85c;
  background: rgba(128, 76, 22, 0.84);
}

.act-dodge {
  width: 50px;
  height: 50px;
  right: 10px;
  bottom: 88px;
}

.act-jump {
  width: 46px;
  height: 46px;
  right: 72px;
  bottom: 84px;
}

.act-musou {
  width: 54px;
  height: 54px;
  right: 144px;
  bottom: 68px;
  font-size: 12px;
  border-color: rgba(120, 175, 255, 0.65);
}

.act-musou.ready {
  border-color: #ffd65e;
  background: radial-gradient(circle, rgba(240, 168, 42, 0.94), rgba(164, 48, 22, 0.92));
  color: #fffbe6;
  box-shadow: 0 0 18px rgba(255, 198, 70, 0.78);
}

.act-target {
  width: 42px;
  height: 42px;
  right: 134px;
  bottom: 130px;
  font-size: 11px;
}

/* True horizontal mirror symmetry when swapped (Right Stick + Left Skill Cluster) */
.touch-layer.swapped .act-attack { right: auto; left: 6px; }
.touch-layer.swapped .act-charge { right: auto; left: 88px; }
.touch-layer.swapped .act-dodge  { right: auto; left: 10px; }
.touch-layer.swapped .act-jump   { right: auto; left: 72px; }
.touch-layer.swapped .act-musou  { right: auto; left: 144px; }
.touch-layer.swapped .act-target { right: auto; left: 134px; }

/* Small-phone portrait / low-height landscape compact sizing to prevent any overlap on 360px widths */
.touch-layer.compact .joy-zone {
  width: 120px;
  height: 120px;
  left: max(8px, env(safe-area-inset-left));
  bottom: max(10px, env(safe-area-inset-bottom));
}

.touch-layer.compact.swapped .joy-zone {
  left: auto;
  right: max(8px, env(safe-area-inset-right));
}

.touch-layer.compact .joy-ring {
  width: 98px;
  height: 98px;
}

.touch-layer.compact .joy-knob {
  width: 38px;
  height: 38px;
}

.touch-layer.compact .action-cluster {
  width: 174px;
  height: 156px;
  right: max(8px, env(safe-area-inset-right));
  bottom: max(10px, env(safe-area-inset-bottom));
}

.touch-layer.compact.swapped .action-cluster {
  right: auto;
  left: max(8px, env(safe-area-inset-left));
}

.touch-layer.compact .act-btn { font-size: 11px; }
.touch-layer.compact .act-attack { width: 62px; height: 62px; right: 4px; bottom: 4px; font-size: 13px; }
.touch-layer.compact .act-charge { width: 50px; height: 50px; right: 74px; bottom: 10px; font-size: 12px; }
.touch-layer.compact .act-dodge  { width: 44px; height: 44px; right: 8px; bottom: 74px; }
.touch-layer.compact .act-jump   { width: 40px; height: 40px; right: 60px; bottom: 70px; }
.touch-layer.compact .act-musou  { width: 46px; height: 46px; right: 124px; bottom: 56px; font-size: 11px; }
.touch-layer.compact .act-target { width: 38px; height: 38px; right: 114px; bottom: 110px; font-size: 10px; }

.touch-layer.compact.swapped .act-attack { right: auto; left: 4px; }
.touch-layer.compact.swapped .act-charge { right: auto; left: 74px; }
.touch-layer.compact.swapped .act-dodge  { right: auto; left: 8px; }
.touch-layer.compact.swapped .act-jump   { right: auto; left: 60px; }
.touch-layer.compact.swapped .act-musou  { right: auto; left: 124px; }
.touch-layer.compact.swapped .act-target { right: auto; left: 114px; }
</style>
