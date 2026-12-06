// Epic Offline Three Kingdoms Web Audio Engine:
// - Real recorded blade whoosh & melee impact WAV samples (trimmed, pitch-varied, LP-smoothed)
// - Procedural Karplus-Strong guzheng/pipa strings, taiko war-drums, bronze war-horns & gongs
// - Headphone-safe mastering chain: 52Hz sub-rumble high-pass, 3.1kHz ear-fatigue notch (-4.2dB),
//   7.2kHz silky high-rolloff, brickwall limiter, strict hit polyphony throttling & Musou BGM ducking.
import { on } from '../sim/core/events.js';
import swingWavUrl from '../../assets/audio/sfx_swing.wav?url';
import hitWavUrl from '../../assets/audio/sfx_hit.wav?url';

export type BgmMode = 'none' | 'menu' | 'battle' | 'boss';

// D minor Chinese pentatonic frequencies (Hz): D, F, G, A, C
const PENTA_LOW = [146.83, 174.61, 196.0, 220.0, 261.63]; // D3..C4
const PENTA_MID = [293.66, 349.23, 392.0, 440.0, 523.25]; // D4..C5
const PENTA_HIGH = [587.33, 698.46, 783.99, 880.0, 1046.5]; // D5..C6

// 32-step (2-bar, 16th-note grid) heroic melodies using indices into PENTA_MID/HIGH (-1 = rest)
const MENU_MELODY: number[] = [
  0, -1, -1, 2, 3, -1, 2, -1,
  4, -1, 3, 2, 0, -1, -1, -1,
  3, -1, 4, -1, 5, -1, 4, 3,
  2, -1, 0, -1, -1, -1, -1, -1,
];

const BATTLE_MELODY: number[] = [
  0, -1, 0, 2, 3, -1, 2, 3,
  4, -1, 3, 2, 3, -1, 0, -1,
  5, -1, 4, 3, 4, -1, 5, 7,
  6, -1, 5, 4, 3, -1, 2, -1,
];

const BATTLE_RIFF: number[] = [
  0, 0, -1, 0, 3, 0, 2, -1,
  0, 0, -1, 2, 3, 4, 3, 2,
  0, 0, -1, 0, 4, 3, 2, -1,
  1, 1, 2, 2, 3, -1, 0, -1,
];

const BOSS_MELODY: number[] = [
  5, 5, 4, 5, 7, -1, 5, 4,
  3, 4, 5, 7, 8, -1, 7, 5,
  4, -1, 5, 4, 3, 2, 3, 4,
  5, 4, 3, 2, 0, -1, 3, -1,
];

function getPentaFreq(idx: number): number {
  if (idx < 0) return 0;
  if (idx < 5) return PENTA_MID[idx];
  return PENTA_HIGH[(idx - 5) % PENTA_HIGH.length];
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sharpNoiseBuffer: AudioBuffer | null = null;
  private swingSampleBuffer: AudioBuffer | null = null;
  private hitSampleBuffer: AudioBuffer | null = null;
  private samplesLoading = false;

  private muted = false;
  private bgmEnabled = true;
  private sfxEnabled = true;
  private bgmVolume = 0.36;
  private sfxVolume = 0.64;

  private bgmMode: BgmMode = 'menu';
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private unsubs: Array<() => void> = [];
  private lastHitMs = 0;
  private lastSwingMs = 0;
  private comboPitchStep = 0;
  private lastComboTimeMs = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGainLevels();
    if (this.ctx) {
      if (muted && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      } else if (!muted && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    this.applyGainLevels();
  }

  isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    this.applyGainLevels();
  }

  setBgmMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.currentStep = 0;
    if (this.ctx && this.ctx.state === 'running') {
      this.nextStepTime = this.ctx.currentTime + 0.08;
      this.ensureScheduler();
    }
  }

  getBgmMode(): BgmMode {
    return this.bgmMode;
  }

  /** Unlock/create AudioContext safely on first valid user activation (zero Chrome autoplay warning). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    // Chrome strictly forbids creating/resuming AudioContext before a completed user activation gesture
    // (e.g. pointerdown does NOT grant activation, whereas pointerup/click/keydown do).
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean; isActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive && !ua.isActive) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Headphone-safe commercial mastering chain:
        // 1) 52Hz HighPass removes fatiguing sub-bass rumble / ear-drum pressure
        // 2) 3.1kHz Peaking notch (-4.2dB) tames the harshest human ear-canal resonance band
        // 3) 7.2kHz LowPass softens brittle digital transients
        // 4) Brickwall DynamicsCompressor guarantees zero peak clipping even during Musou bursts
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 52;
        hp.Q.value = 0.7;

        const earDip = ctx.createBiquadFilter();
        earDip.type = 'peaking';
        earDip.frequency.value = 3100;
        earDip.Q.value = 1.1;
        earDip.gain.value = -4.2;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 7200;
        lp.Q.value = 0.7;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -15;
        comp.knee.value = 6;
        comp.ratio.value = 12;
        comp.attack.value = 0.002;
        comp.release.value = 0.14;

        const master = ctx.createGain();
        const bgm = ctx.createGain();
        const sfx = ctx.createGain();

        bgm.connect(master);
        sfx.connect(master);
        master.connect(hp).connect(earDip).connect(lp).connect(comp).connect(ctx.destination);

        // Algorithmic warm war-camp / valley reverb send
        const reverb = ctx.createConvolver();
        reverb.buffer = this.buildReverbImpulse(ctx, 1.05, 3.0);
        const revRet = ctx.createGain();
        revRet.gain.value = 0.18;
        reverb.connect(revRet).connect(master);

        this.masterGain = master;
        this.bgmGain = bgm;
        this.sfxGain = sfx;
        this.reverbNode = reverb;
        this.noiseBuffer = this.buildNoiseBuffer(ctx, 0.45, 0.15);
        this.sharpNoiseBuffer = this.buildNoiseBuffer(ctx, 0.14, 0.032);
        this.applyGainLevels();
        this.preloadCombatSamples(ctx);
      }
      if (!this.muted && this.ctx.state === 'suspended') {
        void this.ctx
          .resume()
          .then(() => {
            if (this.ctx && this.ctx.state === 'running') {
              this.nextStepTime = this.ctx.currentTime + 0.06;
              this.ensureScheduler();
            }
          })
          .catch(() => {});
      } else if (this.ctx && this.ctx.state === 'running') {
        this.ensureScheduler();
      }
    } catch {
      /* Audio blocked by host — game continues silently */
    }
  }

  private preloadCombatSamples(ctx: AudioContext): void {
    if (this.samplesLoading) return;
    this.samplesLoading = true;
    const decodeSample = async (url: string): Promise<AudioBuffer | null> => {
      try {
        let arr: ArrayBuffer;
        if (url.startsWith('data:')) {
          const comma = url.indexOf(',');
          if (comma < 0) return null;
          const b64 = url.slice(comma + 1);
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          arr = bytes.buffer;
        } else {
          const res = await fetch(url);
          if (!res.ok) return null;
          arr = await res.arrayBuffer();
        }
        return await ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };
    void Promise.all([decodeSample(swingWavUrl), decodeSample(hitWavUrl)]).then(([sw, ht]) => {
      if (this.ctx !== ctx) return;
      if (sw) this.swingSampleBuffer = sw;
      if (ht) this.hitSampleBuffer = ht;
    });
  }

  /** Briefly duck BGM during Musou horn/burst so climax SFX stay crisp without volume spikes. */
  private duckBgm(holdSec = 0.65): void {
    if (!this.ctx || !this.bgmGain || !this.bgmEnabled) return;
    const now = this.ctx.currentTime;
    const base = this.bgmVolume;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(base * 0.42, now, 0.04);
    this.bgmGain.gain.setTargetAtTime(base, now + holdSec, 0.28);
  }

  private applyGainLevels(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.56, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.bgmEnabled ? this.bgmVolume : 0, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.02);
  }

  suspend(): void {
    this.stopScheduler();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx && this.ctx.state === 'running') {
            this.nextStepTime = this.ctx.currentTime + 0.08;
            this.ensureScheduler();
          }
        })
        .catch(() => {});
    }
  }

  private buildNoiseBuffer(ctx: AudioContext, durationSec: number, decaySec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * decaySec));
    }
    return buf;
  }

  private buildReverbImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.65;
      }
    }
    return buf;
  }

  // =========================================================================
  // PHYSICAL INSTRUMENT SYNTHESIS (Taiko Drums, Guzheng/Pipa, War Horn, Gong)
  // =========================================================================

  /** Deep Han Taiko war drum with pitch-dropping skin transient & wooden shell body. */
  private scheduleTaiko(time: number, velocity: number, accent = false, toBgm = true): void {
    const ctx = this.ctx;
    const out = toBgm ? this.bgmGain : this.sfxGain;
    if (!ctx || !out || !this.sharpNoiseBuffer) return;

    const osc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    osc.type = 'sine';
    const startF = accent ? 152 : 122;
    const endF = accent ? 45 : 42;
    osc.frequency.setValueAtTime(startF, time);
    osc.frequency.exponentialRampToValueAtTime(endF, time + (accent ? 0.16 : 0.12));

    bodyGain.gain.setValueAtTime(0.001, time);
    bodyGain.gain.linearRampToValueAtTime(velocity * (accent ? 0.62 : 0.44), time + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + (accent ? 0.42 : 0.28));

    osc.connect(bodyGain).connect(out);
    if (this.reverbNode) bodyGain.connect(this.reverbNode);
    osc.start(time);
    osc.stop(time + 0.45);

    // Drumstick skin slap transient
    const slap = ctx.createBufferSource();
    slap.buffer = this.sharpNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(accent ? 540 : 420, time);
    bp.Q.value = 1.4;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(velocity * (accent ? 0.26 : 0.16), time);
    sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    slap.connect(bp).connect(sGain).connect(out);
    slap.start(time);
    slap.stop(time + 0.07);
  }

  /** Crisp wooden rimshot / war-camp clapper (梆子 / 鼓边) for urgent marching rhythm. */
  private scheduleRim(time: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || !this.sharpNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.sharpNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.value = 4.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * 0.22, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(bp).connect(g).connect(this.bgmGain);
    src.start(time);
    src.stop(time + 0.055);
  }

  /**
   * Karplus-Strong plucked Chinese string (Guzheng / Pipa):
   * Generates a crisp real-sounding plucked string buffer on-the-fly with subtle harmonic brightness.
   */
  private schedulePluck(time: number, freq: number, velocity: number, decay = 0.992, duration = 0.72, toBgm = true): void {
    const ctx = this.ctx;
    const out = toBgm ? this.bgmGain : this.sfxGain;
    if (!ctx || !out || freq <= 40) return;

    const sr = ctx.sampleRate;
    const len = Math.max(256, Math.floor(sr * duration));
    const period = Math.max(2, Math.round(sr / freq));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    // Seed first period with smoothed pick excitation (mix of noise + subtle sawtooth brightness)
    for (let i = 0; i < period; i++) {
      const saw = (i / period) * 2 - 1;
      data[i] = ((Math.random() * 2 - 1) * 0.72 + saw * 0.28) * 0.85;
    }
    // Karplus-Strong low-pass averaging loop
    for (let i = period; i < len; i++) {
      data[i] = decay * 0.5 * (data[i - period] + data[i - period + 1 < i ? i - period + 1 : i - period]);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5800, freq * 7.5), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 2.1), time + duration * 0.75);

    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * 0.28, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + duration);

    src.connect(filter).connect(g).connect(out);
    if (this.reverbNode) g.connect(this.reverbNode);
    src.start(time);
    src.stop(time + duration + 0.02);
  }

  /** Warm sustained low erhu/cello drone for menu tension & battle foundation. */
  private scheduleDrone(time: number, freq: number, duration: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.004, time); // subtle chorus warmth

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, time);
    lp.Q.value = 1.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(velocity * 0.14, time + Math.min(0.45, duration * 0.25));
    g.gain.setValueAtTime(velocity * 0.12, time + duration * 0.75);
    g.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(g).connect(this.bgmGain);
    if (this.reverbNode) g.connect(this.reverbNode);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.05);
    osc2.stop(time + duration + 0.05);
  }

  /** Bronze war gong / cymbal crash for boss accents & officer KOs. */
  private scheduleGong(time: number, velocity: number, duration = 1.4, toBgm = false): void {
    const ctx = this.ctx;
    const out = toBgm ? this.bgmGain : this.sfxGain;
    if (!ctx || !out) return;

    // Inharmonic bronze plate modal frequencies
    const modes = [196, 289, 412, 578, 795, 1140];
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.001, time);
    mix.gain.linearRampToValueAtTime(velocity * 0.26, time + 0.012);
    mix.gain.exponentialRampToValueAtTime(0.001, time + duration);
    mix.connect(out);
    if (this.reverbNode) mix.connect(this.reverbNode);

    for (let i = 0; i < modes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(modes[i], time);
      osc.frequency.exponentialRampToValueAtTime(modes[i] * 0.985, time + duration);
      const mg = ctx.createGain();
      mg.gain.value = 0.36 / (i * 0.55 + 1);
      osc.connect(mg).connect(mix);
      osc.start(time);
      osc.stop(time + duration + 0.04);
    }
  }

  // =========================================================================
  // DYNAMIC LOOKAHEAD BGM SEQUENCER
  // =========================================================================

  private ensureScheduler(): void {
    if (this.schedulerTimer !== null || this.bgmMode === 'none') return;
    if (typeof window === 'undefined') return;
    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 30);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private schedulerTick(): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.bgmEnabled || this.bgmMode === 'none') {
      return;
    }

    const bpm = this.bgmMode === 'menu' ? 84 : this.bgmMode === 'boss' ? 148 : 136;
    const stepSec = 60 / bpm / 4; // 16th-note resolution
    const lookAhead = 0.14;

    if (this.nextStepTime < this.ctx.currentTime - 0.2) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextStepTime < this.ctx.currentTime + lookAhead) {
      this.triggerBgmStep(this.currentStep, this.nextStepTime, stepSec);
      this.nextStepTime += stepSec;
      this.currentStep = (this.currentStep + 1) % 32;
    }
  }

  private triggerBgmStep(step: number, time: number, stepSec: number): void {
    if (this.bgmMode === 'menu') {
      // Solemn Han war-camp pulse: deep heartbeat taiko + warm drone + guzheng pentatonic lament
      if (step === 0 || step === 16) {
        this.scheduleTaiko(time, 0.72, true, true);
        this.scheduleDrone(time, step === 0 ? 73.42 : 110.0, stepSec * 15.5, 0.65); // D2 / A2
      } else if (step === 6 || step === 14 || step === 22 || step === 30) {
        this.scheduleTaiko(time, 0.36, false, true);
      }
      if (step === 28) {
        this.scheduleRim(time, 0.32);
      }
      const melIdx = MENU_MELODY[step];
      if (melIdx >= 0) {
        this.schedulePluck(time, getPentaFreq(melIdx), 0.78, 0.9945, 1.35, true);
      }
      // Subtle lower accompaniment pluck
      if (step === 8 || step === 24) {
        this.schedulePluck(time, PENTA_LOW[step === 8 ? 3 : 2], 0.45, 0.993, 1.0, true);
      }
      return;
    }

    if (this.bgmMode === 'battle') {
      // 136 BPM Musou marching drums + urgent pipa bass ostinato + heroic pentatonic lead
      if (step % 4 === 0) {
        this.scheduleTaiko(time, step % 8 === 0 ? 0.92 : 0.65, step % 8 === 0, true);
      } else if (step % 4 === 2 || step === 15 || step === 31) {
        this.scheduleTaiko(time, 0.45, false, true);
      }
      if (step % 4 === 1 || step % 4 === 3) {
        this.scheduleRim(time, step % 8 === 3 ? 0.62 : 0.36);
      }
      if (step === 0 || step === 16) {
        this.scheduleDrone(time, step === 0 ? 73.42 : 98.0, stepSec * 15.2, 0.55); // D2 -> G2
      }
      const riffIdx = BATTLE_RIFF[step];
      if (riffIdx >= 0) {
        this.schedulePluck(time, PENTA_LOW[riffIdx], 0.62, 0.986, 0.36, true);
      }
      const melIdx = BATTLE_MELODY[step];
      if (melIdx >= 0) {
        this.schedulePluck(time, getPentaFreq(melIdx), 0.85, 0.991, 0.55, true);
      }
      if (step === 30) {
        this.scheduleGong(time, 0.25, 0.75, true);
      }
      return;
    }

    if (this.bgmMode === 'boss') {
      // 148 BPM Relentless War-Drum Barrage + Boss Pipa & Brass War-Horn stabs
      if (step % 2 === 0) {
        this.scheduleTaiko(time, step % 4 === 0 ? 1.0 : 0.68, step % 8 === 0, true);
      } else if (step % 4 === 3) {
        this.scheduleRim(time, 0.72);
      }
      const riffIdx = BATTLE_RIFF[step];
      if (riffIdx >= 0) {
        this.schedulePluck(time, PENTA_LOW[riffIdx] * (step >= 16 ? 1.0 : 1.0), 0.72, 0.984, 0.3, true);
      }
      const bossIdx = BOSS_MELODY[step];
      if (bossIdx >= 0) {
        this.schedulePluck(time, getPentaFreq(bossIdx), 0.92, 0.99, 0.46, true);
      }
      if (step === 0 || step === 16) {
        this.scheduleDrone(time, step === 0 ? 73.42 : 87.31, stepSec * 15, 0.85); // D2 / F2 tension
        this.scheduleGong(time, 0.34, 0.9, true);
      }
    }
  }

  // =========================================================================
  // TACTILE UI & VISCERAL COMBAT SFX
  // =========================================================================

  /** Jade / bronze command-token click (replaces harsh electronic beeps). */
  playUiClick(pitch = 587.33): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.schedulePluck(now, pitch, 0.55, 0.985, 0.24, false);
  }

  /** Resonant war-drum + pentatonic flourish when deploying to battle or selecting hero. */
  playUiConfirm(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.scheduleTaiko(now, 0.85, true, false);
    this.schedulePluck(now + 0.02, PENTA_MID[0], 0.62, 0.99, 0.45, false);
    this.schedulePluck(now + 0.09, PENTA_MID[3], 0.65, 0.99, 0.5, false);
    this.schedulePluck(now + 0.16, PENTA_HIGH[0], 0.72, 0.992, 0.65, false);
  }

  /** Crisp weapon whoosh using recorded metallic blade-air WAV (with smooth procedural fallback). */
  private playSwing(heavy: boolean): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const tMs = performance.now();
    if (tMs - this.lastSwingMs < 90) return;
    this.lastSwingMs = tMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.swingSampleBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.swingSampleBuffer;
      const jitter = 0.94 + Math.random() * 0.12;
      src.playbackRate.value = (heavy ? 0.86 : 1.14) * jitter;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = heavy ? 4200 : 5400;

      const gain = ctx.createGain();
      const peak = heavy ? 0.34 : 0.24;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.setValueAtTime(peak * 0.85, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      src.connect(lp).connect(gain).connect(this.sfxGain);
      // Trim 80ms quiet lead-in of the recorded whoosh so swing responds immediately on frame 0
      src.start(now, 0.08, 0.36);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 680 : 1220, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 190 : 420, now + (heavy ? 0.2 : 0.12));
    bp.Q.value = heavy ? 1.7 : 2.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.16, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.21 : 0.13));

    src.connect(bp).connect(gain).connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  /**
   * Headphone-safe commercial melee impact:
   * - Strict 72ms cooldown (zero multi-voice ear-splitting bursts when cleaving crowds!)
   * - Uses real recorded blade-stab WAV sliced cleanly into light (0.20s) & heavy (0.70s) variants
   *   with natural ±7% pitch variation + warm low-end body thump (zero harsh WaveShaper clipping!).
   */
  private playImpact(heavy: boolean, metallic = false, count = 1): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const tMs = performance.now();
    if (tMs - this.lastHitMs < 72) return;
    this.lastHitMs = tMs;

    const ctx = this.ctx;
    const out = this.sfxGain;
    const now = ctx.currentTime;

    if (metallic) {
      // Crisp bronze shield parry "CLANG!" (smoothed highs, headphone-safe)
      const freqs = [880, 1420, 2120];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freqs[i], now);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.94, now + 0.2);
        g.gain.setValueAtTime(0.085 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(g).connect(out);
        if (this.reverbNode) g.connect(this.reverbNode);
        osc.start(now);
        osc.stop(now + 0.22);
      }
      return;
    }

    // Track rolling combo excitement pitch (resets after 2.4s pause)
    if (tMs - this.lastComboTimeMs > 2400) {
      this.comboPitchStep = 0;
    } else {
      this.comboPitchStep = Math.min(9, this.comboPitchStep + 1);
    }
    this.lastComboTimeMs = tMs;

    // Gentle multi-hit presence lift (capped at +15%, never blasting volume)
    const multiBoost = Math.min(1.15, 1 + Math.max(0, count - 1) * 0.04);

    // Layer 1: Real recorded blade-impact WAV (light slice @0.20s, deep cleave slice @0.70s)
    if (this.hitSampleBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.hitSampleBuffer;
      const jitter = 0.93 + Math.random() * 0.14;
      src.playbackRate.value = (heavy ? 0.92 : 1.06) * jitter;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = heavy ? 3800 : 4400;

      const sg = ctx.createGain();
      const peak = (heavy ? 0.34 : 0.26) * multiBoost;
      const offset = heavy || count >= 3 ? 0.7 : 0.2;
      const dur = heavy ? 0.32 : 0.25;
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(peak, now + 0.008);
      sg.gain.setValueAtTime(peak * 0.8, now + dur * 0.5);
      sg.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(lp).connect(sg).connect(out);
      src.start(now, offset, dur + 0.02);
    } else if (this.sharpNoiseBuffer) {
      // Smooth procedural fallback if WAV not yet decoded
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.sharpNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 1350 : 1800, now);
      bp.Q.value = 1.1;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime((heavy ? 0.22 : 0.16) * multiBoost, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.075 : 0.05));
      crunch.connect(bp).connect(cg).connect(out);
      crunch.start(now);
      crunch.stop(now + 0.09);
    }

    // Layer 2: Warm, clean low-end body thump (pure sine 120Hz -> 54Hz, ZERO harsh distortion!)
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(heavy ? 124 : 142, now);
    sub.frequency.exponentialRampToValueAtTime(heavy ? 50 : 58, now + (heavy ? 0.13 : 0.085));

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime((heavy ? 0.24 : 0.16) * multiBoost, now + 0.006);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.14 : 0.095));

    sub.connect(subGain).connect(out);
    sub.start(now);
    sub.stop(now + 0.16);

    // Layer 3: Subtle pentatonic thrill accent on heavy or multi-hit cleaves
    if (heavy || count >= 3) {
      const pFreq = getPentaFreq(this.comboPitchStep);
      const chime = ctx.createOscillator();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(pFreq, now);
      const chg = ctx.createGain();
      chg.gain.setValueAtTime(0.028, now);
      chg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      chime.connect(chg).connect(out);
      chime.start(now);
      chime.stop(now + 0.095);
    }
  }

  /** Officer KO ("敌将讨取!"): dignified war-drum + resonant bronze gong (balanced headroom). */
  private playOfficerKo(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.duckBgm(0.55);
    this.scheduleTaiko(now, 0.68, true, false);
    this.scheduleTaiko(now + 0.14, 0.56, false, false);
    this.scheduleGong(now + 0.04, 0.48, 1.45, false);
  }

  /** Hero hurt: dull heavy armor thud with quick low drop. */
  private playHeroHurt(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    ctxOsc(this.ctx, 'triangle', 135, 52, now, 0.14, 0.16, this.sfxGain);
    this.scheduleTaiko(now, 0.45, false, false);
  }

  /** Epic Musou War-Horn: warm twin fifth-interval brass horns + BGM sidechain ducking (zero ear blast). */
  private playMusouHorn(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const out = this.sfxGain;
    const now = ctx.currentTime;
    this.duckBgm(0.85);

    const hornNotes = [146.83, 220.0]; // D3 + A3 majestic power-fifth horn
    for (let i = 0; i < hornNotes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = hornNotes[i];
      osc.frequency.setValueAtTime(base * 0.94, now);
      osc.frequency.exponentialRampToValueAtTime(base, now + 0.15);
      osc.frequency.setValueAtTime(base, now + 0.56);
      osc.frequency.exponentialRampToValueAtTime(base * 0.96, now + 0.9);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(460, now);
      lp.frequency.linearRampToValueAtTime(920, now + 0.18);
      lp.frequency.exponentialRampToValueAtTime(420, now + 0.9);
      lp.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.15 : 0.11, now + 0.12);
      g.gain.setValueAtTime(i === 0 ? 0.13 : 0.095, now + 0.54);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);

      osc.connect(lp).connect(g).connect(out);
      if (this.reverbNode) g.connect(this.reverbNode);
      osc.start(now);
      osc.stop(now + 0.96);
    }
    this.scheduleTaiko(now, 0.58, true, false);
  }

  /** Musou shockwave burst: frequency-separated drum + soft gong shimmer + BGM duck (grand, never loud/painful). */
  private playMusouBurst(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.duckBgm(0.65);
    this.scheduleTaiko(now, 0.62, true, false);
    this.scheduleGong(now + 0.025, 0.34, 1.25, false);
    this.playSwing(true);
  }

  /** Pickup chime: bright pentatonic ascending jade notes. */
  private playPickup(): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.schedulePluck(now, PENTA_HIGH[0], 0.52, 0.99, 0.35, false);
    this.schedulePluck(now + 0.06, PENTA_HIGH[2], 0.58, 0.992, 0.42, false);
  }

  /** Victory or Defeat musical sting when battle ends. */
  playResultFanfare(win: boolean): void {
    if (this.muted || !this.sfxEnabled || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (win) {
      this.scheduleTaiko(now, 0.95, true, false);
      this.scheduleTaiko(now + 0.18, 0.85, false, false);
      this.scheduleTaiko(now + 0.34, 1.0, true, false);
      this.scheduleGong(now + 0.34, 0.75, 1.9, false);
      this.schedulePluck(now + 0.04, PENTA_MID[0], 0.7, 0.993, 0.9, false);
      this.schedulePluck(now + 0.18, PENTA_MID[3], 0.72, 0.993, 0.9, false);
      this.schedulePluck(now + 0.34, PENTA_HIGH[0], 0.85, 0.995, 1.5, false);
      this.schedulePluck(now + 0.42, PENTA_HIGH[3], 0.75, 0.995, 1.4, false);
    } else {
      this.scheduleTaiko(now, 0.85, true, false);
      this.schedulePluck(now + 0.06, PENTA_MID[3], 0.65, 0.994, 1.1, false);
      this.schedulePluck(now + 0.28, PENTA_MID[2], 0.62, 0.994, 1.1, false);
      this.schedulePluck(now + 0.52, PENTA_MID[0], 0.68, 0.995, 1.6, false);
    }
  }

  bindBattleEvents(): void {
    this.unbindBattleEvents();
    this.unsubs.push(
      on('attack:swing', (e: { heavy?: boolean }) => this.playSwing(!!e?.heavy)),
      on('hits', (e: { heavy?: boolean; count?: number }) => this.playImpact(!!e?.heavy, false, e?.count ?? 1)),
      on('shield:block', () => this.playImpact(false, true, 1)),
      on('hero:hurt', () => this.playHeroHurt()),
      on('ko', (e: { officer?: boolean }) => {
        if (e?.officer) this.playOfficerKo();
      }),
      on('musou:start', () => this.playMusouHorn()),
      on('musou:burst', () => this.playMusouBurst()),
      on('pickup', () => this.playPickup())
    );
  }

  unbindBattleEvents(): void {
    for (const off of this.unsubs) off();
    this.unsubs.length = 0;
  }

  dispose(): void {
    this.stopScheduler();
    this.unbindBattleEvents();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.reverbNode = null;
    this.noiseBuffer = null;
    this.sharpNoiseBuffer = null;
    this.swingSampleBuffer = null;
    this.hitSampleBuffer = null;
    this.samplesLoading = false;
  }
}

function ctxOsc(
  ctx: AudioContext,
  type: OscillatorType,
  f0: number,
  f1: number,
  now: number,
  dur: number,
  amp: number,
  dest: AudioNode
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
  g.gain.setValueAtTime(amp, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(g).connect(dest);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}
