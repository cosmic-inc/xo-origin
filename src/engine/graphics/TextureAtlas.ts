/**
 * TextureAtlas.ts — Smart Texture Manager & RAM Auto-Unloader
 * Tracks lastUsedFrame per texture and automatically deletes idle GPU textures
 * to prevent out-of-memory crashes on 1GB–2GB RAM Smart TVs.
 */

export interface ManagedTexture {
  id: string;
  glTexture: WebGLTexture | null;
  source: HTMLImageElement | HTMLCanvasElement;
  width: number;
  height: number;
  lastUsedFrame: number;
  pinned: boolean;
}

export class TextureAtlas {
  private textures = new Map<string, ManagedTexture>();
  private loading = new Map<string, Promise<ManagedTexture | null>>();
  private gl: WebGL2RenderingContext | null;

  constructor(gl: WebGL2RenderingContext | null) {
    this.gl = gl;
  }

  public setGL(gl: WebGL2RenderingContext | null): void {
    this.gl = gl;
  }

  public createFromSource(
    id: string,
    source: HTMLImageElement | HTMLCanvasElement,
    pixelArt = false,
    pinned = false
  ): ManagedTexture {
    const existing = this.textures.get(id);
    if (existing?.glTexture && this.gl) {
      this.gl.deleteTexture(existing.glTexture);
    }

    let glTexture: WebGLTexture | null = null;
    if (this.gl) {
      const gl = this.gl;
      glTexture = gl.createTexture();
      if (glTexture) {
        gl.bindTexture(gl.TEXTURE_2D, glTexture);
        const filter = pixelArt ? gl.NEAREST : gl.LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      }
    }

    const width = source instanceof HTMLImageElement ? (source.naturalWidth || source.width || 64) : source.width;
    const height = source instanceof HTMLImageElement ? (source.naturalHeight || source.height || 64) : source.height;

    const managed: ManagedTexture = {
      id,
      glTexture,
      source,
      width,
      height,
      lastUsedFrame: 0,
      pinned,
    };
    this.textures.set(id, managed);
    return managed;
  }

  public loadFromUrl(id: string, url: string, pixelArt = false, pinned = false): Promise<ManagedTexture | null> {
    const existing = this.textures.get(id);
    if (existing) return Promise.resolve(existing);

    const inflight = this.loading.get(id);
    if (inflight) return inflight;

    const promise = new Promise<ManagedTexture | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        // Rasterize SVG onto an offscreen canvas for crisp GPU upload on all TV/Mobile browsers
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(64, img.naturalWidth || 128);
        canvas.height = Math.max(64, img.naturalHeight || 128);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const tex = this.createFromSource(id, canvas, pixelArt, pinned);
          this.loading.delete(id);
          resolve(tex);
        } else {
          const tex = this.createFromSource(id, img, pixelArt, pinned);
          this.loading.delete(id);
          resolve(tex);
        }
      };
      img.onerror = () => {
        this.loading.delete(id);
        resolve(null);
      };
      img.src = url;
    });

    this.loading.set(id, promise);
    return promise;
  }

  public createRadialGlowTexture(id = '__xo_radial_glow', size = 64): ManagedTexture {
    const existing = this.textures.get(id);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return this.createFromSource(id, canvas, false, true);
  }

  public get(id: string, currentFrame: number): ManagedTexture | undefined {
    const tex = this.textures.get(id);
    if (tex) {
      tex.lastUsedFrame = currentFrame;
    }
    return tex;
  }

  public has(id: string): boolean {
    return this.textures.has(id);
  }

  public get count(): number {
    return this.textures.size;
  }

  /** Frees unused textures automatically to protect 1GB–2GB RAM Smart TVs */
  public garbageCollect(currentFrame: number, maxIdleFrames = 600): number {
    let freed = 0;
    for (const [id, tex] of this.textures.entries()) {
      if (tex.pinned) continue;
      if (currentFrame - tex.lastUsedFrame > maxIdleFrames) {
        if (tex.glTexture && this.gl) {
          this.gl.deleteTexture(tex.glTexture);
        }
        this.textures.delete(id);
        freed++;
      }
    }
    return freed;
  }

  public clear(): void {
    if (this.gl) {
      for (const tex of this.textures.values()) {
        if (tex.glTexture) this.gl.deleteTexture(tex.glTexture);
      }
    }
    this.textures.clear();
    this.loading.clear();
  }
}
