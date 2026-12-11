/**
 * Renderer.ts — Abstract Renderer Interface
 * Implemented identically by WebGL2Renderer and Canvas2DFallback.
 */

import type { GraphicsConfig } from '../hardware/HardwareProfiler';
import type { Camera2D } from './Camera2D';
import type { ManagedTexture, TextureAtlas } from './TextureAtlas';

export interface PointLight2D {
  /** Screen UV 0..1 (or world coordinates if worldSpace = true) */
  x: number;
  y: number;
  radius: number;
  intensity: number;
  r: number;
  g: number;
  b: number;
  worldSpace?: boolean;
}

export interface SpriteDrawOptions {
  x: number;
  y: number;
  w: number;
  h: number;
  textureId?: string | null;
  /** Optional UV sub-rectangle [u0, v0, u1, v1] for Sprite-Sheet Animations */
  uv?: [number, number, number, number];
  rotation?: number;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  glow?: number;
  flipX?: boolean;
  /** Render in screen space instead of camera world space */
  screenSpace?: boolean;
}

export interface LineDrawOptions {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  glow?: number;
  screenSpace?: boolean;
}

export interface TextDrawOptions {
  text: string;
  x: number;
  y: number;
  color?: string;
  size?: number;
  align?: CanvasTextAlign;
  screenSpace?: boolean;
}

export interface Renderer {
  readonly backendName: 'webgl2' | 'canvas2d';
  readonly config: GraphicsConfig;
  readonly textures: TextureAtlas;
  readonly width: number;
  readonly height: number;
  ambientLight: [number, number, number];

  resize(clientWidth: number, clientHeight: number): void;
  setCamera(camera: Camera2D): void;
  beginFrame(clearR?: number, clearG?: number, clearB?: number): void;
  addLight(light: PointLight2D): void;
  drawSprite(opts: SpriteDrawOptions): void;
  drawLine(opts: LineDrawOptions): void;
  drawCircle(x: number, y: number, radius: number, r: number, g: number, b: number, a?: number, glow?: number): void;
  drawText(opts: TextDrawOptions): void;
  endFrame(): void;

  createTextureFromSource(id: string, source: HTMLImageElement | HTMLCanvasElement, pixelArt?: boolean, pinned?: boolean): ManagedTexture;
  loadTexture(id: string, url: string, pixelArt?: boolean, pinned?: boolean): Promise<ManagedTexture | null>;
  getDrawCallCount(): number;
  destroy(): void;
}
