<template>
  <div
    ref="containerRef"
    class="game-canvas-host"
    @pointerdown="onPreviewPointerDown"
    @pointermove="onPreviewPointerMove"
    @pointerup="onPreviewPointerUp"
    @pointercancel="onPreviewPointerUp"
  >
    <canvas ref="canvasRef" class="game-canvas" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch, nextTick } from 'vue';
import { BattleRuntime } from '../../game/core/BattleRuntime';
import { rotateScreenDelta } from '../../game/i18n/i18n';
import { useGameStore } from '../../stores/useGameStore';

const store = useGameStore();
const containerRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

let runtime: BattleRuntime | null = null;
let resizeObserver: ResizeObserver | null = null;
let draggingPreview = false;
let dragPointerId = -1;
let lastX = 0;
let lastY = 0;

function syncSize() {
  if (!runtime || !containerRef.value) return;
  // Use clientWidth / clientHeight (unrotated local stage dimensions) so CSS 90° software
  // orientation rotation preserves exact aspect ratio and crisp DPR scaling.
  const w = containerRef.value.clientWidth || store.stageWidth;
  const h = containerRef.value.clientHeight || store.stageHeight;
  if (w > 0 && h > 0) {
    runtime.resize(w, h);
  }
}

watch(
  () => [store.stageWidth, store.stageHeight, store.softwareRotationDeg],
  () => {
    void nextTick(() => syncSize());
  }
);

function onPreviewPointerDown(e: PointerEvent) {
  if (store.screen !== 'title' && store.screen !== 'select' && store.screen !== 'result') return;
  draggingPreview = true;
  dragPointerId = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId);
}

function onPreviewPointerMove(e: PointerEvent) {
  if (!draggingPreview || e.pointerId !== dragPointerId || !runtime) return;
  const rawDx = e.clientX - lastX;
  const rawDy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  const { dx } = rotateScreenDelta(rawDx, rawDy, store.softwareRotationDeg);
  runtime.rotatePreview(dx * 0.01);
}

function onPreviewPointerUp(e: PointerEvent) {
  if (e.pointerId !== dragPointerId) return;
  draggingPreview = false;
  dragPointerId = -1;
  try {
    (e.currentTarget as HTMLElement)?.releasePointerCapture?.(e.pointerId);
  } catch {
    // ignore
  }
}

onMounted(() => {
  if (!canvasRef.value) return;
  runtime = new BattleRuntime(canvasRef.value, store.quality, {
    onHudSnapshot: (snap) => store.handleHudSnapshot(snap),
    onEvent: (ev) => store.handleRuntimeEvent(ev),
    onPortraitReady: (id, url) => store.handlePortraitReady(id, url),
  });
  store.bindRuntime(runtime);

  // Expose diagnostic handle strictly for automated performance / regression verification
  (window as unknown as Record<string, unknown>).__SANGUO_RUNTIME__ = runtime;

  resizeObserver = new ResizeObserver(() => syncSize());
  if (containerRef.value) resizeObserver.observe(containerRef.value);
  window.addEventListener('orientationchange', syncSize);
  window.visualViewport?.addEventListener('resize', syncSize);
  syncSize();
});

onBeforeUnmount(() => {
  window.removeEventListener('orientationchange', syncSize);
  window.visualViewport?.removeEventListener('resize', syncSize);
  resizeObserver?.disconnect();
  resizeObserver = null;
  store.bindRuntime(null);
  runtime?.dispose();
  runtime = null;
  delete (window as unknown as Record<string, unknown>).__SANGUO_RUNTIME__;
});
</script>

<style scoped>
.game-canvas-host {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #10141e;
  touch-action: none;
  user-select: none;
}

.game-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}
</style>
