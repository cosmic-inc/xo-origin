/**
 * Canvas2DFallback.ts — Hardware-Accelerated 2D Canvas Fallback Renderer
 * Automatically used if WebGL2 context creation fails on legacy TVs/devices.
 */

import { HardwareProfiler, type GraphicsConfig } from '../hardware/HardwareProfiler';
import type { Camera2D } from './Camera2D';
import type { LineDrawOptions, PointLight2D, Renderer, SpriteDrawOptions, TextDrawOptions } from './Renderer';
import { TextureAtlas, type ManagedTexture } from './TextureAtlas';

export class Canvas2DFallback implements Renderer {
  public readonly backendName = 'canvas2d' as const;
  public readonly config: GraphicsConfig;
  public readonly textures: TextureAtlas;
  public ambientLight: [number, number, number] = [0.85, 0.88, 0.96];

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private camera: Camera2D | null = null;
  private lights: PointLight2D[] = [];
  private frameCounter = 0;
  private drawCount = 0;

  public width = 1280;
  public height = 720;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('XO Origin: 2D Canvas context unavailable.');
    this.canvas = canvas;
    this.ctx = ctx;
    this.config = HardwareProfiler.detect(null);
    this.textures = new TextureAtlas(null);
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  public setCamera(camera: Camera2D): void {
    this.camera = camera;
  }

  public resize(clientWidth: number, clientHeight: number): void {
    this.width = Math.max(2, Math.floor(clientWidth * this.config.resolutionScale));
    this.height = Math.max(2, Math.floor(clientHeight * this.config.resolutionScale));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  public beginFrame(clearR = 0.03, clearG = 0.04, clearB = 0.08): void {
    this.frameCounter++;
    this.drawCount = 0;
    this.lights.length = 0;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${Math.round(clearR * 255)}, ${Math.round(clearG * 255)}, ${Math.round(clearB * 255)})`;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  public addLight(light: PointLight2D): void {
    if (this.lights.length < this.config.maxLights) {
      this.lights.push(light);
    }
  }

  private applyTransform(screenSpace?: boolean): void {
    const ctx = this.ctx;
    if (screenSpace || !this.camera) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    const cam = this.camera;
    const scaleX = this.width / cam.viewportWidth;
    const scaleY = this.height / cam.viewportHeight;
    ctx.setTransform(
      cam.zoom * scaleX,
      0,
      0,
      cam.zoom * scaleY,
      this.width * 0.5 - cam.renderX * cam.zoom * scaleX,
      this.height * 0.5 - cam.renderY * cam.zoom * scaleY
    );
  }

  public drawSprite(opts: SpriteDrawOptions): void {
    const ctx = this.ctx;
    this.drawCount++;
    ctx.save();
    this.applyTransform(opts.screenSpace);

    const a = opts.a ?? 1;
    ctx.globalAlpha = a;

    const r = Math.round((opts.r ?? 1) * 255);
    const g = Math.round((opts.g ?? 1) * 255);
    const b = Math.round((opts.b ?? 1) * 255);

    if ((opts.glow ?? 0) > 0.1 && this.config.enableBloom) {
      ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.85)`;
      ctx.shadowBlur = 14 * (opts.glow ?? 0.5);
    }

    const cx = opts.x + opts.w * 0.5;
    const cy = opts.y + opts.h * 0.5;
    ctx.translate(cx, cy);
    if (opts.rotation) ctx.rotate(opts.rotation);
    if (opts.flipX) ctx.scale(-1, 1);

    const tex = opts.textureId ? this.textures.get(opts.textureId, this.frameCounter) : undefined;
    if (tex) {
      if (opts.uv) {
        const [u0, v0, u1, v1] = opts.uv;
        const sx = u0 * tex.width;
        const sy = v0 * tex.height;
        const sw = Math.max(1, (u1 - u0) * tex.width);
        const sh = Math.max(1, (v1 - v0) * tex.height);
        ctx.drawImage(tex.source, sx, sy, sw, sh, -opts.w * 0.5, -opts.h * 0.5, opts.w, opts.h);
      } else {
        ctx.drawImage(tex.source, -opts.w * 0.5, -opts.h * 0.5, opts.w, opts.h);
      }
    } else {
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(-opts.w * 0.5, -opts.h * 0.5, opts.w, opts.h);
    }
    ctx.restore();
  }

  public drawLine(opts: LineDrawOptions): void {
    const ctx = this.ctx;
    this.drawCount++;
    ctx.save();
    this.applyTransform(opts.screenSpace);
    ctx.globalAlpha = opts.a ?? 1;
    const r = Math.round((opts.r ?? 0) * 255);
    const g = Math.round((opts.g ?? 0.94) * 255);
    const b = Math.round((opts.b ?? 1) * 255);
    if ((opts.glow ?? 0) > 0.1) {
      ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.85)`;
      ctx.shadowBlur = 12 * (opts.glow ?? 1);
    }
    ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.lineWidth = opts.thickness ?? 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(opts.x1, opts.y1);
    ctx.lineTo(opts.x2, opts.y2);
    ctx.stroke();
    ctx.restore();
  }

  public drawCircle(
    x: number,
    y: number,
    radius: number,
    r: number,
    g: number,
    b: number,
    a = 1,
    glow = 0
  ): void {
    const ctx = this.ctx;
    this.drawCount++;
    ctx.save();
    this.applyTransform(false);
    ctx.globalAlpha = a;
    const cr = Math.round(r * 255);
    const cg = Math.round(g * 255);
    const cb = Math.round(b * 255);
    if (glow > 0.1) {
      ctx.shadowColor = `rgba(${cr}, ${cg}, ${cb}, 0.85)`;
      ctx.shadowBlur = radius * glow;
    }
    ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public drawText(opts: TextDrawOptions): void {
    const ctx = this.ctx;
    this.drawCount++;
    ctx.save();
    this.applyTransform(opts.screenSpace);
    ctx.font = `700 ${opts.size ?? 16}px Inter, system-ui, sans-serif`;
    ctx.textAlign = opts.align ?? 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(opts.text, opts.x + 1, opts.y + 1);
    ctx.fillStyle = opts.color ?? '#FFFFFF';
    ctx.fillText(opts.text, opts.x, opts.y);
    ctx.restore();
  }

  public endFrame(): void {
    if (this.config.enableDynamicLights && this.lights.length > 0) {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (const l of this.lights) {
        let sx = l.x * this.width;
        let sy = (1 - l.y) * this.height;
        let sr = l.radius * this.height;
        if (l.worldSpace && this.camera) {
          const [wx, wy] = this.camera.worldToScreen(l.x, l.y);
          sx = (wx / this.camera.viewportWidth) * this.width;
          sy = (wy / this.camera.viewportHeight) * this.height;
          sr = l.radius * this.camera.zoom * (this.height / this.camera.viewportHeight);
        }
        const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(8, sr));
        const r = Math.round(l.r * 255);
        const g = Math.round(l.g * 255);
        const b = Math.round(l.b * 255);
        grad.addColorStop(0, `rgba(${r},${g},${b},${Math.min(0.45, l.intensity * 0.3)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(8, sr), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.frameCounter % 180 === 0) {
      this.textures.garbageCollect(this.frameCounter, this.config.textureIdleFrames);
    }
  }

  public createTextureFromSource(
    id: string,
    source: HTMLImageElement | HTMLCanvasElement,
    pixelArt = false,
    pinned = false
  ): ManagedTexture {
    return this.textures.createFromSource(id, source, pixelArt, pinned);
  }

  public loadTexture(
    id: string,
    url: string,
    pixelArt = false,
    pinned = false
  ): Promise<ManagedTexture | null> {
    return this.textures.loadFromUrl(id, url, pixelArt, pinned);
  }

  public getDrawCallCount(): number {
    return this.drawCount;
  }

  public destroy(): void {
    this.textures.clear();
  }
}
