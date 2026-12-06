// Unified Keyboard/Mouse + Gamepad + Multi-Touch InputAdapter producing canonical InputFrame per 60 Hz step.
// Guarantees:
// - First click on battle canvas locks pointer ONLY and never triggers attack (Section 5)
// - Pointer lock loss or tab blur cleanly triggers pause and clears edges
// - Joystick dead-zone renormalization (0.14..1.0 -> 0..1.0)
// - Independent pointerId tracking for camera drag vs virtual controls
import { createEmptyInputFrame, type ButtonState, type InputFrame } from '../types/contracts';

const BUTTON_KEYS: Array<keyof ButtonState> = ['attack', 'charge', 'jump', 'dodge', 'musou', 'target'];
const JOY_DEADZONE = 0.14;
const GP_DEADZONE = 0.18;

export function normalizeStickAxis(x: number, y: number, deadzone = JOY_DEADZONE): [number, number] {
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) return [0, 0];
  const clamped = Math.min(1, mag);
  const norm = (clamped - deadzone) / (1 - deadzone);
  const scale = norm / mag;
  return [x * scale, y * scale];
}

function normalizeStickInto(x: number, y: number, deadzone: number, out: { x: number; y: number }): void {
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) {
    out.x = 0;
    out.y = 0;
    return;
  }
  const clamped = Math.min(1, mag);
  const norm = (clamped - deadzone) / (1 - deadzone);
  const scale = norm / mag;
  out.x = x * scale;
  out.y = y * scale;
}

export class InputAdapter {
  private element: HTMLElement | null = null;
  private battleActive = false;
  private onPauseRequest?: () => void;
  private onUserGesture?: () => void;

  // Keyboard & mouse held sets
  private keys = new Set<string>();
  private mouseButtons = new Set<number>();
  private virtualHeld: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private virtualPressed: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private virtualReleased: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };

  // Queued discrete keyboard/mouse edges
  private queuedPressed: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private queuedReleased: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };

  // Previous gamepad state for edge detection
  private prevGpButtons: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private prevGpPause = false;

  // Virtual joystick & look drag accumulators
  private touchJoyX = 0;
  private touchJoyY = 0;
  private pendingOrbit = 0;
  private pendingTilt = 0;

  // Pointer lock state
  private pointerLocked = false;
  private ignoreMouseUpAfterLock = false;

  // Pre-allocated hot-loop buffers for zero-GC 60 Hz sampleFrame()
  private readonly frameOut: InputFrame = createEmptyInputFrame();
  private readonly gpHeld: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private readonly gpPressed: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private readonly gpReleased: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private readonly kbHeld: ButtonState = { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false };
  private readonly stickBuf = { x: 0, y: 0 };
  private readonly lookBuf = { x: 0, y: 0 };

  // Reusable bound event handlers
  private handleKeyDown = (e: KeyboardEvent) => {
    this.onUserGesture?.();
    if (e.repeat) return;
    const code = e.code;
    if (code === 'Escape') {
      if (this.battleActive) {
        e.preventDefault();
        this.onPauseRequest?.();
      }
      return;
    }
    if (!this.battleActive) return;

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    const btn = this.mapKeyToButton(code);
    if (btn) this.queuedPressed[btn] = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    const hadKey = this.keys.delete(code);
    if (!this.battleActive && !hadKey) return;
    const btn = this.mapKeyToButton(code);
    if (btn && this.battleActive) this.queuedReleased[btn] = true;
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.onUserGesture?.();
    if (!this.battleActive || !this.element) return;
    if (e.target !== this.element) return;

    // First click locks pointer ONLY — never triggers an accidental attack!
    if (!this.pointerLocked && document.pointerLockElement !== this.element) {
      this.ignoreMouseUpAfterLock = true;
      try {
        const res = this.element.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            this.ignoreMouseUpAfterLock = false;
          });
        }
      } catch {
        this.ignoreMouseUpAfterLock = false;
      }
      return;
    }

    this.mouseButtons.add(e.button);
    if (e.button === 0) this.queuedPressed.attack = true;
    else if (e.button === 2) this.queuedPressed.charge = true;
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (this.ignoreMouseUpAfterLock) {
      this.ignoreMouseUpAfterLock = false;
      // Only swallow if this button was NOT tracked as held; otherwise always clean up to avoid stuck buttons
      if (!this.mouseButtons.has(e.button)) return;
    }
    const wasHeld = this.mouseButtons.delete(e.button);
    if (!this.battleActive && !wasHeld) return;
    if (e.button === 0) this.queuedReleased.attack = true;
    else if (e.button === 2) this.queuedReleased.charge = true;
  };

  private handlePointerLockError = () => {
    this.ignoreMouseUpAfterLock = false;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.battleActive) return;
    if (document.pointerLockElement === this.element) {
      this.pendingOrbit -= e.movementX * 0.0028;
      this.pendingTilt += e.movementY * 0.0022;
    }
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (this.battleActive) e.preventDefault();
  };

  private handlePointerLockChange = () => {
    const nowLocked = !!this.element && document.pointerLockElement === this.element;
    const wasLocked = this.pointerLocked;
    this.pointerLocked = nowLocked;
    if (wasLocked && !nowLocked && this.battleActive) {
      this.clearAllState();
      this.onPauseRequest?.();
    }
  };

  private handleBlur = () => {
    this.clearAllState();
    if (this.battleActive) {
      this.onPauseRequest?.();
    }
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.clearAllState();
      if (this.battleActive) {
        this.onPauseRequest?.();
      }
    }
  };

  attach(
    element: HTMLElement,
    callbacks: { onPauseRequest?: () => void; onUserGesture?: () => void }
  ): void {
    this.detach();
    this.element = element;
    this.onPauseRequest = callbacks.onPauseRequest;
    this.onUserGesture = callbacks.onUserGesture;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    element.addEventListener('mousedown', this.handleMouseDown);
    element.addEventListener('contextmenu', this.handleContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    if (this.element) {
      this.element.removeEventListener('mousedown', this.handleMouseDown);
      this.element.removeEventListener('contextmenu', this.handleContextMenu);
    }
    this.releasePointerLock();
    this.clearAllState();
    this.element = null;
  }

  setBattleActive(active: boolean): void {
    this.battleActive = active;
    if (!active) {
      this.releasePointerLock();
      this.clearAllState();
    }
  }

  releasePointerLock(): void {
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      /* ignore */
    }
    this.pointerLocked = false;
  }

  clearAllState(): void {
    this.keys.clear();
    this.mouseButtons.clear();
    this.ignoreMouseUpAfterLock = false;
    this.touchJoyX = 0;
    this.touchJoyY = 0;
    this.pendingOrbit = 0;
    this.pendingTilt = 0;
    this.prevGpPause = !!this.getConnectedGamepad()?.buttons?.[9]?.pressed;
    for (const k of BUTTON_KEYS) {
      this.virtualHeld[k] = false;
      this.virtualPressed[k] = false;
      this.virtualReleased[k] = false;
      this.queuedPressed[k] = false;
      this.queuedReleased[k] = false;
      this.prevGpButtons[k] = false;
    }
  }

  // ---- Virtual touch / HUD control methods ----
  setVirtualJoystick(x: number, y: number): void {
    this.onUserGesture?.();
    const [nx, ny] = normalizeStickAxis(x, y, JOY_DEADZONE);
    this.touchJoyX = nx;
    this.touchJoyY = ny;
  }

  addLookDelta(dxPx: number, dyPx: number): void {
    this.onUserGesture?.();
    this.pendingOrbit -= dxPx * 0.0065;
    this.pendingTilt += dyPx * 0.0045;
  }

  pressVirtualButton(btn: keyof ButtonState): void {
    this.onUserGesture?.();
    if (!this.virtualHeld[btn]) {
      this.virtualPressed[btn] = true;
    }
    this.virtualHeld[btn] = true;
  }

  /**
   * Release a virtual button.
   * If `cancelled` is true (e.g. pointercancel / tab switch during Huang Zhong bow charge),
   * we drop held state WITHOUT triggering a release shot edge (Section 5).
   */
  releaseVirtualButton(btn: keyof ButtonState, cancelled = false): void {
    if (!this.virtualHeld[btn]) return; // idempotent
    this.virtualHeld[btn] = false;
    if (!cancelled) {
      this.virtualReleased[btn] = true;
    }
  }

  private mapKeyToButton(code: string): keyof ButtonState | null {
    switch (code) {
      case 'KeyJ':
        return 'attack';
      case 'KeyK':
        return 'charge';
      case 'Space':
        return 'jump';
      case 'KeyL':
      case 'ShiftLeft':
      case 'ShiftRight':
        return 'dodge';
      case 'KeyI':
        return 'musou';
      case 'KeyR':
        return 'target';
      default:
        return null;
    }
  }

  /** Sample one canonical InputFrame for the next 60 Hz sim tick and consume discrete edges (zero heap allocations). */
  sampleFrame(): InputFrame {
    const f = this.frameOut;
    f.mx = 0;
    f.my = 0;
    f.orbit = 0;
    f.tilt = 0;

    // 1. Keyboard movement axes (WASD / Arrows)
    let kbX = 0;
    let kbY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbY -= 1;
    if (kbX !== 0 && kbY !== 0) {
      const inv = 1 / Math.SQRT2;
      kbX *= inv;
      kbY *= inv;
    }

    // Q/E keyboard camera yaw rotation
    let orbit = this.pendingOrbit;
    const tilt = this.pendingTilt;
    this.pendingOrbit = 0;
    this.pendingTilt = 0;
    if (this.keys.has('KeyQ')) orbit += 0.045;
    if (this.keys.has('KeyE')) orbit -= 0.045;

    // 2. Gamepad polling (standard layout, auto-reconnect safe, zero allocations)
    let gpX = 0;
    let gpY = 0;
    const gpHeld = this.gpHeld;
    const gpPressed = this.gpPressed;
    const gpReleased = this.gpReleased;
    for (let i = 0; i < BUTTON_KEYS.length; i++) {
      const k = BUTTON_KEYS[i];
      gpHeld[k] = false;
      gpPressed[k] = false;
      gpReleased[k] = false;
    }

    const activePad = this.getConnectedGamepad();

    if (activePad) {
      normalizeStickInto(activePad.axes[0] || 0, -(activePad.axes[1] || 0), GP_DEADZONE, this.stickBuf);
      gpX = this.stickBuf.x;
      gpY = this.stickBuf.y;
      normalizeStickInto(activePad.axes[2] || 0, activePad.axes[3] || 0, GP_DEADZONE, this.lookBuf);
      orbit -= this.lookBuf.x * 0.055;
      const b = activePad.buttons;
      gpHeld.attack = !!b[2]?.pressed; // X / Square
      gpHeld.charge = !!b[3]?.pressed; // Y / Triangle
      gpHeld.jump = !!b[0]?.pressed; // A / Cross
      gpHeld.dodge = !!(b[1]?.pressed || b[5]?.pressed); // B / Circle / RB
      gpHeld.musou = !!(b[7]?.pressed || b[6]?.pressed); // RT / LT
      gpHeld.target = !!b[4]?.pressed; // LB

      const pauseNow = !!b[9]?.pressed;
      if (pauseNow && !this.prevGpPause && this.battleActive) {
        this.onPauseRequest?.();
      }
      this.prevGpPause = pauseNow;

      for (let i = 0; i < BUTTON_KEYS.length; i++) {
        const k = BUTTON_KEYS[i];
        gpPressed[k] = gpHeld[k] && !this.prevGpButtons[k];
        gpReleased[k] = !gpHeld[k] && this.prevGpButtons[k];
        this.prevGpButtons[k] = gpHeld[k];
      }
      f.tilt += this.lookBuf.y * 0.035;
    } else if (this.prevGpPause || this.prevGpButtons.attack || this.prevGpButtons.charge || this.prevGpButtons.jump || this.prevGpButtons.dodge || this.prevGpButtons.musou || this.prevGpButtons.target) {
      // Reset cached gamepad state cleanly when gamepad disconnects mid-battle
      this.prevGpPause = false;
      for (let i = 0; i < BUTTON_KEYS.length; i++) {
        this.prevGpButtons[BUTTON_KEYS[i]] = false;
      }
    }

    // 3. Merge axes (priority: active keyboard > active touch > active gamepad)
    if (kbX !== 0 || kbY !== 0) {
      f.mx = kbX;
      f.my = kbY;
    } else if (this.touchJoyX !== 0 || this.touchJoyY !== 0) {
      f.mx = this.touchJoyX;
      f.my = this.touchJoyY;
    } else {
      f.mx = gpX;
      f.my = gpY;
    }

    f.orbit = orbit;
    f.tilt += tilt;

    // 4. Merge held / pressed / released buttons
    const kbHeld = this.kbHeld;
    kbHeld.attack = this.keys.has('KeyJ') || this.mouseButtons.has(0);
    kbHeld.charge = this.keys.has('KeyK') || this.mouseButtons.has(2);
    kbHeld.jump = this.keys.has('Space');
    kbHeld.dodge = this.keys.has('KeyL') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    kbHeld.musou = this.keys.has('KeyI');
    kbHeld.target = this.keys.has('KeyR');

    for (let i = 0; i < BUTTON_KEYS.length; i++) {
      const k = BUTTON_KEYS[i];
      f.held[k] = kbHeld[k] || this.virtualHeld[k] || gpHeld[k];
      f.pressed[k] = this.queuedPressed[k] || this.virtualPressed[k] || gpPressed[k];
      f.released[k] = this.queuedReleased[k] || this.virtualReleased[k] || gpReleased[k];
      this.queuedPressed[k] = false;
      this.queuedReleased[k] = false;
      this.virtualPressed[k] = false;
      this.virtualReleased[k] = false;
    }

    return f;
  }

  private getConnectedGamepad(): Gamepad | null {
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      if (pads) {
        for (let i = 0; i < pads.length; i++) {
          const p = pads[i];
          if (p && p.connected) return p;
        }
      }
    }
    return null;
  }

  /** Lightweight gamepad Start-button rising-edge poll usable while paused to resume battle. */
  pollGamepadPauseEdge(): boolean {
    const pad = this.getConnectedGamepad();
    const pauseNow = !!pad?.buttons?.[9]?.pressed;
    const edge = pauseNow && !this.prevGpPause;
    this.prevGpPause = pauseNow;
    return edge;
  }
}
