// Fixed-timestep 60 Hz GameClock with dt clamping, max 4 catch-up steps per frame,
// victory slow-motion timeScale support, and clean baseline reset on pause / tab resume.
import { FIXED_DT, MAX_FRAME_DT, MAX_SIM_STEPS_PER_FRAME } from '../config/renderConstants';

export interface ClockTick {
  steps: number;
  alpha: number;
  renderDt: number;
  clampedOverflow: boolean;
}

export class GameClock {
  private accumulator = 0;
  private lastNowMs = 0;
  private initialized = false;

  resetBaseline(nowMs?: number): void {
    this.accumulator = 0;
    this.lastNowMs = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    this.initialized = true;
  }

  /** Advance clock from wall time (ms) and return how many 60 Hz sim steps to run this frame. */
  tick(nowMs: number, timeScale = 1): ClockTick {
    if (!this.initialized) {
      this.resetBaseline(nowMs);
      return { steps: 0, alpha: 0, renderDt: FIXED_DT, clampedOverflow: false };
    }
    const rawDt = Math.max(0, (nowMs - this.lastNowMs) / 1000);
    this.lastNowMs = nowMs;

    const clampedDt = Math.min(rawDt, MAX_FRAME_DT);
    const scaledDt = clampedDt * Math.max(0.05, Math.min(2, timeScale));
    this.accumulator += scaledDt;

    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_SIM_STEPS_PER_FRAME) {
      this.accumulator -= FIXED_DT;
      steps++;
    }

    let clampedOverflow = false;
    if (this.accumulator >= FIXED_DT) {
      // Drop remaining backlog beyond 4 steps to prevent spiral-of-death / wall-tunneling
      this.accumulator = this.accumulator % FIXED_DT;
      clampedOverflow = true;
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / FIXED_DT));
    return { steps, alpha, renderDt: clampedDt, clampedOverflow };
  }
}
