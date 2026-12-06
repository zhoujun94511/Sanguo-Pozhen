// Action-game Game Feel suite (Dynasty Warriors: Origins & God of War inspired):
// 1. CameraShaker: trauma-driven damped 3D positional + subtle roll tremor
// 2. HitStopController: visual animation timeScale hit-freeze (0.05x) on heavy impacts
// 3. FloatingCombatCanvas: single-layer 2D Canvas floating damage & callout batcher (zero Vue DOM churn)
import * as THREE from 'three';

const _projVec = new THREE.Vector3();

export type CombatTextKind = 'normal' | 'heavy' | 'crit' | 'block' | 'ko';

interface CombatTextSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  vxScreen: number;
  age: number;
  life: number;
  text: string;
  kind: CombatTextKind;
}

export class CameraShaker {
  private trauma = 0;
  private seed = 0;
  private maxPosOffset = 0.24;
  private maxRollRad = 0.016;

  trigger(intensity: number): void {
    this.trauma = Math.min(1.0, Math.max(this.trauma, intensity));
  }

  reset(): void {
    this.trauma = 0;
    this.seed = 0;
  }

  /** Apply damped high-frequency tremor directly to camera position and roll (zero allocations). */
  apply(camera: THREE.PerspectiveCamera, dt: number): void {
    if (this.trauma <= 0.001) {
      this.trauma = 0;
      return;
    }
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.seed += clampedDt * 68;
    const shake = this.trauma * this.trauma;

    const ox = Math.sin(this.seed * 1.9 + 0.4) * this.maxPosOffset * shake;
    const oy = Math.cos(this.seed * 2.7 + 1.1) * this.maxPosOffset * 0.85 * shake;
    const oz = Math.sin(this.seed * 1.3 + 2.3) * this.maxPosOffset * 0.45 * shake;
    camera.position.x += ox;
    camera.position.y += oy;
    camera.position.z += oz;
    camera.rotation.z += Math.sin(this.seed * 3.1) * this.maxRollRad * shake;

    this.trauma = Math.max(0, this.trauma - clampedDt * 2.8);
  }
}

export class HitStopController {
  private remainingSec = 0;
  private freezeScale = 0.05;

  /** Trigger animation hit-freeze (e.g. 55-95 ms at 0.05x speed) for visceral impact weight. */
  triggerHitStop(durationMs: number, slowScale = 0.05): void {
    const sec = Math.max(0, Math.min(0.18, durationMs / 1000));
    if (sec > this.remainingSec) {
      this.remainingSec = sec;
      this.freezeScale = Math.max(0.02, Math.min(0.4, slowScale));
    }
  }

  reset(): void {
    this.remainingSec = 0;
  }

  /** Step timer and return current visual animation timeScale (0.05 during freeze, 1.0 normally). */
  step(dt: number): number {
    if (this.remainingSec <= 0) return 1.0;
    this.remainingSec = Math.max(0, this.remainingSec - Math.min(0.05, Math.max(0, dt)));
    return this.remainingSec > 0 ? this.freezeScale : 1.0;
  }

  isFrozen(): boolean {
    return this.remainingSec > 0;
  }
}

const MAX_FLOATING_SLOTS = 64;
const REGULAR_FLOATING_SLOTS = 48;
const PRIORITY_FLOATING_SLOTS = MAX_FLOATING_SLOTS - REGULAR_FLOATING_SLOTS;
const MAX_NORMAL_PER_FRAME = 6;
const COMBAT_FONTS: Record<CombatTextKind, string> = {
  normal: '900 18px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  heavy: '900 24px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  crit: '900 29px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  block: '900 19px "Noto Sans SC", "Microsoft YaHei", sans-serif',
  ko: '900 27px "Noto Sans SC", "Microsoft YaHei", sans-serif',
};

export class FloatingCombatCanvas {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private slots: CombatTextSlot[] = [];
  private regularCursor = 0;
  private priorityCursor = 0;
  private normalSpawnsThisFrame = 0;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private hasDrawnFrame = false;
  private disposed = false;

  constructor(hostCanvas: HTMLCanvasElement) {
    for (let i = 0; i < MAX_FLOATING_SLOTS; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vy: 0,
        vxScreen: 0,
        age: 0,
        life: 0.7,
        text: '',
        kind: 'normal',
      });
    }

    const parent = hostCanvas.parentElement;
    if (parent && typeof document !== 'undefined') {
      const overlay = document.createElement('canvas');
      overlay.className = 'combat-fx-canvas';
      overlay.style.position = 'absolute';
      overlay.style.inset = '0';
      overlay.style.width = '100%';
      overlay.style.height = '100%';
      overlay.style.pointerEvents = 'none';
      overlay.style.zIndex = '15';
      parent.appendChild(overlay);
      this.canvas = overlay;
      this.ctx = overlay.getContext('2d');
      this.resize(
        parent.clientWidth || hostCanvas.clientWidth || window.innerWidth,
        parent.clientHeight || hostCanvas.clientHeight || window.innerHeight,
        window.devicePixelRatio || 1
      );
    }
  }

  resize(width: number, height: number, dpr: number): void {
    if (this.disposed || !this.canvas) return;
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    this.dpr = Math.min(2, Math.max(1, dpr));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  spawn(x: number, y: number, z: number, text: string, kind: CombatTextKind): void {
    if (this.disposed) return;
    if (kind === 'normal') {
      if (this.normalSpawnsThisFrame >= MAX_NORMAL_PER_FRAME) return;
      this.normalSpawnsThisFrame++;
    }
    const isPriority = kind === 'crit' || kind === 'ko';
    const idx = isPriority
      ? REGULAR_FLOATING_SLOTS + this.priorityCursor
      : this.regularCursor;
    if (isPriority) {
      this.priorityCursor = (this.priorityCursor + 1) % PRIORITY_FLOATING_SLOTS;
    } else {
      this.regularCursor = (this.regularCursor + 1) % REGULAR_FLOATING_SLOTS;
    }
    const slot = this.slots[idx];
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.45;
    slot.y = y + 0.35 + Math.random() * 0.25;
    slot.z = z + (Math.random() - 0.5) * 0.45;
    slot.vy = kind === 'ko' || kind === 'crit' ? 2.1 : 1.55;
    slot.vxScreen = (Math.random() - 0.5) * 44;
    slot.age = 0;
    slot.life = kind === 'ko' ? 0.88 : kind === 'heavy' || kind === 'crit' ? 0.78 : 0.62;
    slot.text = text;
    slot.kind = kind;
  }

  /** Inspect active floating combat slots (read-only diagnostics & regression testing). */
  getActiveCounts(): { total: number; regular: number; priority: number } {
    let regular = 0;
    let priority = 0;
    for (let i = 0; i < REGULAR_FLOATING_SLOTS; i++) {
      if (this.slots[i].active) regular++;
    }
    for (let i = REGULAR_FLOATING_SLOTS; i < MAX_FLOATING_SLOTS; i++) {
      if (this.slots[i].active) priority++;
    }
    return { total: regular + priority, regular, priority };
  }

  clear(): void {
    this.normalSpawnsThisFrame = 0;
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
    }
    if (this.hasDrawnFrame && this.ctx && this.canvas) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.hasDrawnFrame = false;
    }
  }

  updateAndRender(camera: THREE.Camera, dt: number): void {
    this.normalSpawnsThisFrame = 0;
    if (this.disposed || !this.ctx || !this.canvas) return;
    let anyActive = false;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].active) {
        anyActive = true;
        break;
      }
    }
    // Skip full-screen 2x DPR clearRect() completely on idle frames (zero 2D compositor upload)
    if (!anyActive && !this.hasDrawnFrame) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const ctx = this.ctx;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (!anyActive) {
      this.hasDrawnFrame = false;
      return;
    }
    this.hasDrawnFrame = true;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.life) {
        s.active = false;
        continue;
      }
      s.y += s.vy * clampedDt;
      s.vy *= Math.exp(-3.4 * clampedDt);

      _projVec.set(s.x, s.y, s.z).project(camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;

      const u = s.age / s.life;
      const sx = (_projVec.x * 0.5 + 0.5) * this.width + s.vxScreen * u * 0.45;
      const sy = (-_projVec.y * 0.5 + 0.5) * this.height;
      if (sx < -60 || sx > this.width + 60 || sy < -60 || sy > this.height + 60) continue;

      // Elastic pop-in curve (first 14% pops 1.55x -> 1.0x), smooth fade in last 32%
      const pop = u < 0.14 ? 1.58 - (u / 0.14) * 0.58 : 1.0;
      const alpha = u > 0.68 ? Math.max(0, 1 - (u - 0.68) / 0.32) : 1.0;

      let fill = '#fff6dc';
      let stroke = 'rgba(20, 14, 10, 0.92)';
      if (s.kind === 'heavy') {
        fill = '#ffb84d';
        stroke = 'rgba(42, 12, 6, 0.96)';
      } else if (s.kind === 'crit') {
        fill = '#ff543d';
        stroke = 'rgba(24, 6, 6, 0.98)';
      } else if (s.kind === 'block') {
        fill = '#7de6ff';
        stroke = 'rgba(8, 22, 36, 0.94)';
      } else if (s.kind === 'ko') {
        fill = '#ffe46b';
        stroke = 'rgba(84, 16, 8, 0.98)';
      }

      // Guard against center-screen overlap clutter by nudging far-away hits subtly
      const distBias = Math.abs(sx - halfW) + Math.abs(sy - halfH) < 28 ? -14 : 0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy + distBias);
      ctx.scale(pop, pop);
      ctx.font = COMBAT_FONTS[s.kind];
      ctx.lineWidth = s.kind === 'crit' || s.kind === 'ko' ? 5 : 3.8;
      ctx.strokeStyle = stroke;
      ctx.strokeText(s.text, 0, 0);
      ctx.fillStyle = fill;
      ctx.fillText(s.text, 0, 0);
      ctx.restore();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    if (this.canvas) {
      this.canvas.remove();
      this.canvas = null;
    }
    this.ctx = null;
  }
}
