/**
 * /core/graphics/TextureAtlasPacker.ts — Dynamic In-Memory GPU Texture Atlas Shelf Packer
 * Bakes procedural Sprite Scripts, Pixel Matrices, and Shader Textures into a single
 * 2048x2048 GPU Atlas so 10,000+ sprites render with ZERO texture switches.
 */

export interface AtlasRegion {
  id: string;
  px: number;
  py: number;
  pw: number;
  ph: number;
  uv: [number, number, number, number]; // u0, v0, u1, v1
}

export class TextureAtlasPacker {
  public readonly size: number;
  public readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private regions = new Map<string, AtlasRegion>();
  private cursorX = 2;
  private cursorY = 2;
  private shelfHeight = 0;
  private dirty = false;

  constructor(size = 2048) {
    this.size = size;
    if (typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.width = size;
      this.canvas.height = size;
      this.ctx = this.canvas.getContext('2d');
    } else {
      this.canvas = { width: size, height: size } as HTMLCanvasElement;
      this.ctx = null;
    }
    this.writeWhitePixel();
  }

  private writeWhitePixel(): void {
    if (this.ctx) {
      this.ctx.fillStyle = '#FFFFFF';
      this.ctx.fillRect(0, 0, 2, 2);
    }
    this.regions.set('__white', {
      id: '__white',
      px: 0,
      py: 0,
      pw: 2,
      ph: 2,
      uv: [0.5 / this.size, 0.5 / this.size, 1.5 / this.size, 1.5 / this.size],
    });
    this.cursorX = 4;
    this.cursorY = 2;
    this.shelfHeight = 4;
    this.dirty = true;
  }

  public pack(id: string, source: HTMLCanvasElement | ImageBitmap): AtlasRegion {
    const existing = this.regions.get(id);
    if (existing && existing.pw === source.width && existing.ph === source.height) {
      if (this.ctx) {
        this.ctx.clearRect(existing.px, existing.py, existing.pw, existing.ph);
        this.ctx.drawImage(source, existing.px, existing.py);
        this.dirty = true;
      }
      return existing;
    }

    const pad = 2;
    const w = Math.max(2, Math.min(this.size - 4, source.width));
    const h = Math.max(2, Math.min(this.size - 4, source.height));

    if (this.cursorX + w + pad > this.size) {
      this.cursorX = 2;
      this.cursorY += this.shelfHeight + pad;
      this.shelfHeight = 0;
    }

    if (this.cursorY + h + pad > this.size) {
      // Atlas full -> reset and re-pack cleanly
      this.clear();
    }

    const px = this.cursorX;
    const py = this.cursorY;
    this.cursorX += w + pad;
    this.shelfHeight = Math.max(this.shelfHeight, h);

    if (this.ctx) {
      this.ctx.clearRect(px, py, w, h);
      this.ctx.drawImage(source, 0, 0, source.width, source.height, px, py, w, h);
      this.dirty = true;
    }

    const halfTexel = 0.25 / this.size;
    const region: AtlasRegion = {
      id,
      px,
      py,
      pw: w,
      ph: h,
      uv: [
        px / this.size + halfTexel,
        py / this.size + halfTexel,
        (px + w) / this.size - halfTexel,
        (py + h) / this.size - halfTexel,
      ],
    };
    this.regions.set(id, region);
    return region;
  }

  public get(id: string): AtlasRegion | undefined {
    return this.regions.get(id);
  }

  public consumeDirty(): boolean {
    const was = this.dirty;
    this.dirty = false;
    return was;
  }

  public getUsedPercent(): number {
    let usedArea = 0;
    for (const r of this.regions.values()) {
      usedArea += r.pw * r.ph;
    }
    return Math.min(100, Number(((usedArea / (this.size * this.size)) * 100).toFixed(1)));
  }

  public clear(): void {
    this.regions.clear();
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.size, this.size);
    }
    this.writeWhitePixel();
  }
}
