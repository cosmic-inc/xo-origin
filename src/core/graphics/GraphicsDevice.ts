/**
 * /core/graphics/GraphicsDevice.ts — Unified Vulkan/wgpu Command-Buffer Abstraction Layer
 * Implemented by WebGPUBackend (Primary) and WebGL2Backend (Seamless Fallback).
 */

import type { Camera2D } from './Camera2D';

export type GraphicsBackendType = 'webgpu' | 'webgl2' | 'headless';

export interface QuadInstanceCmd {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  /** Normalized atlas UV [u0, v0, u1, v1]; omit for solid/SDF */
  uv?: [number, number, number, number];
  /** 0 = Textured Quad, 1 = SDF Circle, 2 = SDF Rounded Box, 3 = SDF Beam/Pill */
  shapeType?: 0 | 1 | 2 | 3;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  glow?: number;
  /** Normal/height bevel intensity (0..1) for 2D lighting relief */
  normalRelief?: number;
  cornerRadius?: number;
  screenSpace?: boolean;
}

export interface Light2DCmd {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  r: number;
  g: number;
  b: number;
  /** Optional directional spot angle & cone (radians); cone >= PI = omnidirectional point light */
  dirAngle?: number;
  coneHalfAngle?: number;
  castShadows?: boolean;
  worldSpace?: boolean;
}

export interface ShadowOccluderRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PostFXSettings {
  ambientLight: [number, number, number];
  bloomIntensity: number;
  vignetteStrength: number;
  chromaticAberration: number;
  saturation: number;
  contrast: number;
  sharpenStrength: number;
}

export interface GraphicsStats {
  backend: GraphicsBackendType;
  drawCalls: number;
  quadCount: number;
  atlasUsedPercent: number;
}

export interface GraphicsDevice {
  readonly backend: GraphicsBackendType;
  readonly width: number;
  readonly height: number;
  postFX: PostFXSettings;

  resize(clientWidth: number, clientHeight: number, dprCap?: number): void;
  setCamera(camera: Camera2D): void;
  uploadAtlasCanvas(canvas: HTMLCanvasElement): void;

  beginCommandPass(clearR?: number, clearG?: number, clearB?: number): void;
  submitQuad(cmd: QuadInstanceCmd): void;
  submitLight(light: Light2DCmd): void;
  submitShadowOccluder(rect: ShadowOccluderRect): void;
  endCommandPass(): void;

  getStats(): GraphicsStats;
  destroy(): void;
}
