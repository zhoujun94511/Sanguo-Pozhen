import type { QualityTier } from '../types/contracts';

export interface QualityPreset {
  tier: QualityTier;
  labelZh: string;
  labelEn: string;
  maxDpr: number;
  mobileMaxDpr: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  shadowRange: number;
  bloom: boolean;
  nearSkinnedSoldiers: number;
  crowdLodMid: number;
  crowdLodFar: number;
  crowdCullDist: number;
  vfxBudgetScale: number;
  waterReflections: boolean;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    labelZh: '流畅（低档）',
    labelEn: 'Low',
    maxDpr: 1.3,
    mobileMaxDpr: 1.15,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    shadowRange: 26,
    bloom: false,
    nearSkinnedSoldiers: 8,
    crowdLodMid: 18,
    crowdLodFar: 42,
    crowdCullDist: 92,
    vfxBudgetScale: 0.55,
    waterReflections: false,
  },
  medium: {
    tier: 'medium',
    labelZh: '均衡（中档）',
    labelEn: 'Medium',
    maxDpr: 1.6,
    mobileMaxDpr: 1.3,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    shadowRange: 34,
    bloom: true,
    nearSkinnedSoldiers: 14,
    crowdLodMid: 24,
    crowdLodFar: 56,
    crowdCullDist: 122,
    vfxBudgetScale: 0.8,
    waterReflections: false,
  },
  high: {
    tier: 'high',
    labelZh: '精细（高档）',
    labelEn: 'High',
    maxDpr: 2.0,
    mobileMaxDpr: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    shadowRange: 46,
    bloom: true,
    nearSkinnedSoldiers: 24,
    crowdLodMid: 34,
    crowdLodFar: 78,
    crowdCullDist: 165,
    vfxBudgetScale: 1.0,
    waterReflections: true,
  },
};

export interface DeviceEnvProbe {
  coarse?: boolean;
  minViewportDim?: number;
  cores?: number;
  userAgent?: string;
}

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|MicroMessenger/i;

function readEnv(override?: DeviceEnvProbe): Required<DeviceEnvProbe> {
  if (override) {
    return {
      coarse: Boolean(override.coarse),
      minViewportDim: override.minViewportDim ?? 1080,
      cores: override.cores ?? 4,
      userAgent: override.userAgent ?? '',
    };
  }
  if (typeof window === 'undefined') {
    return { coarse: false, minViewportDim: 1080, cores: 8, userAgent: '' };
  }
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const minViewportDim = Math.min(window.innerWidth || 1080, window.innerHeight || 720);
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return { coarse, minViewportDim, cores, userAgent };
}

/** Detect smartphones & touch tablets where GPU thermal envelope is tight (independent of 8-core mobile CPU count). */
export function isMobileDevice(override?: DeviceEnvProbe): boolean {
  const env = readEnv(override);
  if (MOBILE_UA_RE.test(env.userAgent)) return true;
  return env.coarse && env.minViewportDim < 900;
}

export function detectDefaultQuality(override?: DeviceEnvProbe): QualityTier {
  const env = readEnv(override);
  const mobile = isMobileDevice(env);
  if (mobile) {
    // Modern 8-core smartphones overheat quickly under desktop-grade shadows + 2.25x DPR;
    // default phones to crisp low-thermal Low preset, larger tablets to Medium.
    return env.minViewportDim < 680 ? 'low' : 'medium';
  }
  if (env.cores <= 2) return 'low';
  if (env.cores <= 4) return 'medium';
  return 'high';
}

export function detectDefaultPowerSave(override?: DeviceEnvProbe): boolean {
  return isMobileDevice(override);
}

export function resolveEffectiveDpr(params: {
  deviceDpr: number;
  preset: QualityPreset;
  mobile: boolean;
  powerSave: boolean;
  thermalScale?: number;
}): number {
  const baseCap = params.mobile ? params.preset.mobileMaxDpr : params.preset.maxDpr;
  const powerCap = params.powerSave ? Math.min(baseCap, 1.15) : baseCap;
  const clampedRaw = Math.min(Math.max(1, params.deviceDpr || 1), powerCap);
  const thermal = Math.max(0.72, Math.min(1.0, params.thermalScale ?? 1.0));
  return Math.max(0.75, Number((clampedRaw * thermal).toFixed(2)));
}
