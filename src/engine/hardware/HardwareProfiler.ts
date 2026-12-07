/**
 * HardwareProfiler.ts — Adaptive TV / Mobile / Desktop Capability Detection
 * Auto-detects Low-RAM Android TVs, mid-tier mobile devices, and 120Hz flagships
 * and supports manual override from Studio Profile settings.
 */

export type HardwareTier = 'TIER_TV_LOW' | 'TIER_MOBILE_MID' | 'TIER_HIGH';
export type HardwareModePreference = 'auto' | 'tv-low' | 'ultra-120';

export interface GraphicsConfig {
  tier: HardwareTier;
  label: string;
  resolutionScale: number;
  maxParticles: number;
  enableBloom: boolean;
  enableSharpening: boolean;
  sharpenStrength: number; // 0.0 to 1.0
  enableDynamicLights: boolean;
  maxLights: number;
  targetFPS: number;
  offloadPhysicsToWorker: boolean;
  textureIdleFrames: number;
  estimatedRamMB: number;
  isTV: boolean;
}

export class HardwareProfiler {
  private static overrideMode: HardwareModePreference = 'auto';

  public static setPreference(mode: HardwareModePreference): void {
    this.overrideMode = mode;
  }

  public static getPreference(): HardwareModePreference {
    return this.overrideMode;
  }

  public static detect(gl: WebGL2RenderingContext | null): GraphicsConfig {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
    const isTV = /android tv|smart-tv|smarttv|tizen|webos|philips|bravia|aft|googletv|mibx/i.test(ua);
    const deviceMemory =
      typeof navigator !== 'undefined'
        ? ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4)
        : 4;
    const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 4) : 4;
    const maxTexSize = gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    if (this.overrideMode === 'tv-low') {
      return this.buildTVLowConfig(deviceMemory, isTV);
    }
    if (this.overrideMode === 'ultra-120') {
      return this.buildHighConfig(deviceMemory, dpr, isTV);
    }

    if (isTV || deviceMemory <= 2 || cores <= 2 || maxTexSize <= 4096) {
      return this.buildTVLowConfig(deviceMemory, isTV);
    }

    if (deviceMemory >= 8 && maxTexSize >= 8192 && cores >= 6) {
      return this.buildHighConfig(deviceMemory, dpr, isTV);
    }

    return {
      tier: 'TIER_MOBILE_MID',
      label: 'Mobile Mid (60 FPS)',
      resolutionScale: Math.min(dpr, 1.5),
      maxParticles: 500,
      enableBloom: true,
      enableSharpening: true,
      sharpenStrength: 0.5,
      enableDynamicLights: true,
      maxLights: 10,
      targetFPS: 60,
      offloadPhysicsToWorker: false,
      textureIdleFrames: 900,
      estimatedRamMB: Math.round(deviceMemory * 1024),
      isTV,
    };
  }

  private static buildTVLowConfig(deviceMemory: number, isTV: boolean): GraphicsConfig {
    return {
      tier: 'TIER_TV_LOW',
      label: 'TV Low-RAM Mode',
      resolutionScale: 0.85, // Keeps weak TV GPU cool while CAS restores razor sharpness
      maxParticles: 160,
      enableBloom: true,
      enableSharpening: true,
      sharpenStrength: 0.65,
      enableDynamicLights: true,
      maxLights: 6,
      targetFPS: 60,
      offloadPhysicsToWorker: true,
      textureIdleFrames: 600,
      estimatedRamMB: Math.round(deviceMemory * 1024),
      isTV,
    };
  }

  private static buildHighConfig(deviceMemory: number, dpr: number, isTV: boolean): GraphicsConfig {
    return {
      tier: 'TIER_HIGH',
      label: 'Ultra 120 FPS',
      resolutionScale: Math.min(dpr, 2.0),
      maxParticles: 1500,
      enableBloom: true,
      enableSharpening: true,
      sharpenStrength: 0.45,
      enableDynamicLights: true,
      maxLights: 16,
      targetFPS: 120,
      offloadPhysicsToWorker: false,
      textureIdleFrames: 1800,
      estimatedRamMB: Math.round(deviceMemory * 1024),
      isTV,
    };
  }
}
