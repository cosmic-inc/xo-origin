/**
 * ParallaxSystem.ts — Multi-Layer Depth Scrolling Background Engine
 * Supports infinite horizontal/vertical scrolling across 4+ atmospheric depth layers
 * with high-detail procedural sky, misty mountain ranges, pine forests, and cyber grids.
 */

import type { Camera2D } from './Camera2D';
import type { Renderer } from './Renderer';

export interface ParallaxLayer {
  id: string;
  textureId: string;
  scrollX: number;
  scrollY: number;
  yOffset: number;
  heightRatio: number;
  tint?: [number, number, number, number];
  glow?: number;
}

export type ParallaxTheme = 'sunset-mountains' | 'neon-cyber' | 'dark-forest' | 'deep-space';

export class ParallaxSystem {
  private layers: ParallaxLayer[] = [];
  private activeTheme: ParallaxTheme = 'sunset-mountains';

  public get theme(): ParallaxTheme {
    return this.activeTheme;
  }

  public setTheme(renderer: Renderer, theme: ParallaxTheme): void {
    this.activeTheme = theme;
    this.layers = [];

    if (theme === 'sunset-mountains') {
      this.buildSunsetMountains(renderer);
    } else if (theme === 'neon-cyber') {
      this.buildNeonCyber(renderer);
    } else if (theme === 'dark-forest') {
      this.buildDarkForest(renderer);
    } else {
      this.buildDeepSpace(renderer);
    }
  }

  public addLayer(layer: ParallaxLayer): void {
    this.layers.push(layer);
  }

  public render(renderer: Renderer, camera: Camera2D): void {
    const w = renderer.width;
    const h = renderer.height;

    for (const layer of this.layers) {
      const tex = renderer.textures.get(layer.textureId, 0);
      if (!tex) continue;

      const drawH = h * layer.heightRatio;
      const tileW = Math.max(w, (tex.width / Math.max(1, tex.height)) * drawH);
      const offsetX = -((camera.renderX * layer.scrollX) % tileW);
      const startX = offsetX > 0 ? offsetX - tileW : offsetX;
      const drawY = h - drawH + layer.yOffset - camera.renderY * layer.scrollY * 0.15;

      const [r, g, b, a] = layer.tint ?? [1, 1, 1, 1];
      for (let x = startX; x < w + tileW; x += tileW) {
        renderer.drawSprite({
          x,
          y: drawY,
          w: tileW + 2,
          h: drawH,
          textureId: layer.textureId,
          r,
          g,
          b,
          a,
          glow: layer.glow ?? 0,
          screenSpace: true,
        });
      }
    }
  }

  private buildSunsetMountains(renderer: Renderer): void {
    // Layer 0: Sunset Sky & Stars
    const sky = document.createElement('canvas');
    sky.width = 512;
    sky.height = 512;
    const sctx = sky.getContext('2d')!;
    const grad = sctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#09071A');
    grad.addColorStop(0.4, '#1F123A');
    grad.addColorStop(0.75, '#7E2B57');
    grad.addColorStop(1, '#F27D52');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 65; i++) {
      const sx = (i * 193) % 512;
      const sy = (i * 89) % 240;
      const sr = (i % 3) * 0.6 + 0.6;
      sctx.fillStyle = `rgba(255, 240, 230, ${0.35 + (i % 5) * 0.12})`;
      sctx.beginPath();
      sctx.arc(sx, sy, sr, 0, Math.PI * 2);
      sctx.fill();
    }
    // Glowing Sun
    const sunGrad = sctx.createRadialGradient(350, 310, 10, 350, 310, 110);
    sunGrad.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
    sunGrad.addColorStop(0.35, 'rgba(255, 136, 86, 0.45)');
    sunGrad.addColorStop(1, 'rgba(255, 100, 80, 0)');
    sctx.fillStyle = sunGrad;
    sctx.beginPath();
    sctx.arc(350, 310, 110, 0, Math.PI * 2);
    sctx.fill();
    renderer.createTextureFromSource('px_sunset_sky', sky, false, true);

    // Layer 1: Distant Misty Mountains
    const m1 = this.createMountainCanvas(1024, 380, '#2B1E4A', '#4A2B66', 0.55, 5);
    renderer.createTextureFromSource('px_sunset_mtn_far', m1, false, true);

    // Layer 2: Midground Jagged Peaks + Mist
    const m2 = this.createMountainCanvas(1024, 340, '#18142E', '#2A2352', 0.45, 7);
    renderer.createTextureFromSource('px_sunset_mtn_mid', m2, false, true);

    // Layer 3: Pine Forest Silhouette
    const forest = this.createPineForestCanvas(1024, 240, '#0C0F1D', '#161D33');
    renderer.createTextureFromSource('px_sunset_forest', forest, false, true);

    this.layers = [
      { id: 'sky', textureId: 'px_sunset_sky', scrollX: 0.04, scrollY: 0.02, yOffset: 0, heightRatio: 1.0 },
      { id: 'far-mtn', textureId: 'px_sunset_mtn_far', scrollX: 0.18, scrollY: 0.06, yOffset: -20, heightRatio: 0.58 },
      { id: 'mid-mtn', textureId: 'px_sunset_mtn_mid', scrollX: 0.35, scrollY: 0.1, yOffset: 10, heightRatio: 0.48 },
      { id: 'forest', textureId: 'px_sunset_forest', scrollX: 0.58, scrollY: 0.15, yOffset: 24, heightRatio: 0.34 },
    ];
  }

  private buildNeonCyber(renderer: Renderer): void {
    const sky = document.createElement('canvas');
    sky.width = 512;
    sky.height = 512;
    const ctx = sky.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#02040A');
    grad.addColorStop(0.55, '#071226');
    grad.addColorStop(1, '#12082E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    renderer.createTextureFromSource('px_cyber_sky', sky, false, true);

    // Distant Neon Skyline
    const city = document.createElement('canvas');
    city.width = 1024;
    city.height = 320;
    const cctx = city.getContext('2d')!;
    for (let x = 0; x < 1024; x += 56) {
      const bh = 80 + ((x * 37) % 180);
      cctx.fillStyle = '#090F22';
      cctx.fillRect(x, 320 - bh, 48, bh);
      cctx.strokeStyle = x % 112 === 0 ? 'rgba(0, 240, 255, 0.35)' : 'rgba(138, 43, 226, 0.35)';
      cctx.lineWidth = 2;
      cctx.strokeRect(x + 1, 320 - bh + 1, 46, bh);
      for (let wy = 320 - bh + 14; wy < 305; wy += 18) {
        cctx.fillStyle = (x + wy) % 3 === 0 ? 'rgba(0,240,255,0.45)' : 'rgba(138,43,226,0.3)';
        cctx.fillRect(x + 8, wy, 10, 6);
        cctx.fillRect(x + 28, wy, 10, 6);
      }
    }
    renderer.createTextureFromSource('px_cyber_city', city, false, true);

    this.layers = [
      { id: 'cyber-sky', textureId: 'px_cyber_sky', scrollX: 0.08, scrollY: 0.08, yOffset: 0, heightRatio: 1.0 },
      { id: 'cyber-city', textureId: 'px_cyber_city', scrollX: 0.3, scrollY: 0.1, yOffset: 10, heightRatio: 0.45, glow: 0.3 },
    ];
  }

  private buildDarkForest(renderer: Renderer): void {
    const sky = document.createElement('canvas');
    sky.width = 512;
    sky.height = 512;
    const ctx = sky.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#030812');
    grad.addColorStop(0.6, '#0A1C26');
    grad.addColorStop(1, '#123338');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    // Moon
    ctx.fillStyle = 'rgba(210, 245, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(380, 110, 32, 0, Math.PI * 2);
    ctx.fill();
    renderer.createTextureFromSource('px_forest_sky', sky, false, true);

    const f1 = this.createPineForestCanvas(1024, 280, '#0B1D24', '#13313B');
    const f2 = this.createPineForestCanvas(1024, 220, '#050F14', '#0A1C24');
    renderer.createTextureFromSource('px_forest_far', f1, false, true);
    renderer.createTextureFromSource('px_forest_near', f2, false, true);

    this.layers = [
      { id: 'f-sky', textureId: 'px_forest_sky', scrollX: 0.05, scrollY: 0.02, yOffset: 0, heightRatio: 1.0 },
      { id: 'f-far', textureId: 'px_forest_far', scrollX: 0.25, scrollY: 0.08, yOffset: 0, heightRatio: 0.45 },
      { id: 'f-near', textureId: 'px_forest_near', scrollX: 0.55, scrollY: 0.12, yOffset: 20, heightRatio: 0.34 },
    ];
  }

  private buildDeepSpace(renderer: Renderer): void {
    const sky = document.createElement('canvas');
    sky.width = 512;
    sky.height = 512;
    const ctx = sky.getContext('2d')!;
    ctx.fillStyle = '#03040A';
    ctx.fillRect(0, 0, 512, 512);
    const nebula = ctx.createRadialGradient(256, 256, 20, 256, 256, 240);
    nebula.addColorStop(0, 'rgba(138, 43, 226, 0.22)');
    nebula.addColorStop(0.5, 'rgba(0, 240, 255, 0.12)');
    nebula.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      const sx = (i * 173) % 512;
      const sy = (i * 311) % 512;
      ctx.fillStyle = i % 5 === 0 ? '#00F0FF' : '#FFFFFF';
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
    }
    renderer.createTextureFromSource('px_space_sky', sky, false, true);
    this.layers = [
      { id: 'space-sky', textureId: 'px_space_sky', scrollX: 0.12, scrollY: 0.12, yOffset: 0, heightRatio: 1.0 },
    ];
  }

  private createMountainCanvas(
    w: number,
    h: number,
    baseColor: string,
    ridgeColor: string,
    ridgeScale: number,
    peaks: number
  ): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, ridgeColor);
    grad.addColorStop(1, baseColor);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const step = w / peaks;
    for (let i = 0; i <= peaks; i++) {
      const px = i * step;
      const py = h * (1 - ridgeScale) + Math.sin(i * 1.9) * (h * 0.18) + Math.cos(i * 3.1) * (h * 0.09);
      ctx.lineTo(px, py);
      if (i < peaks) {
        ctx.lineTo(px + step * 0.5, py + h * 0.14 * ((i % 2 === 0) ? 1 : -0.7));
      }
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    return c;
  }

  private createPineForestCanvas(w: number, h: number, dark: string, mid: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = dark;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);

    for (let x = 0; x < w; x += 28) {
      const treeH = 75 + ((x * 53) % 90);
      const treeW = 30 + ((x * 17) % 16);
      const baseY = h;
      ctx.fillStyle = x % 56 === 0 ? mid : dark;

      for (let tier = 0; tier < 3; tier++) {
        const ty = baseY - treeH * (0.35 + tier * 0.24);
        const tw = treeW * (1 - tier * 0.22);
        ctx.beginPath();
        ctx.moveTo(x + treeW * 0.5, ty - treeH * 0.34);
        ctx.lineTo(x + treeW * 0.5 - tw * 0.5, ty);
        ctx.lineTo(x + treeW * 0.5 + tw * 0.5, ty);
        ctx.closePath();
        ctx.fill();
      }
    }
    return c;
  }
}
