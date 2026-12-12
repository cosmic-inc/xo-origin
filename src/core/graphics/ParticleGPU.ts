/**
 * /core/graphics/ParticleGPU.ts — Pooled GPU-Accelerated 2D Particle System with Presets
 */

import { ObjectPool, type Poolable } from '../runtime/ObjectPool';
import type { GraphicsDevice } from './GraphicsDevice';

export class ParticleItem implements Poolable {
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public size = 6;
  public endSize = 0;
  public life = 0;
  public maxLife = 1;
  public gravity = 0;
  public r = 0;
  public g = 0.94;
  public b = 1;
  public a = 1;
  public glow = 1.2;

  public reset(): void {
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.size = 6;
    this.endSize = 0;
    this.life = 0;
    this.maxLife = 1;
    this.gravity = 0;
    this.r = 0;
    this.g = 0.94;
    this.b = 1;
    this.a = 1;
    this.glow = 1.2;
  }
}

export interface ParticleBurstConfig {
  x: number;
  y: number;
  count: number;
  speedMin?: number;
  speedMax?: number;
  angleMin?: number;
  angleMax?: number;
  sizeMin?: number;
  sizeMax?: number;
  endSize?: number;
  lifeMin?: number;
  lifeMax?: number;
  gravity?: number;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  glow?: number;
}

export class ParticleGPU {
  private pool: ObjectPool<ParticleItem>;
  private active: ParticleItem[] = [];
  private maxParticles: number;

  constructor(maxParticles = 2500) {
    this.maxParticles = maxParticles;
    this.pool = new ObjectPool<ParticleItem>(() => new ParticleItem(), 512, maxParticles);
  }

  public setMaxParticles(max: number): void {
    this.maxParticles = Math.max(64, max);
  }

  public emit(cfg: ParticleBurstConfig): void {
    const sMin = cfg.speedMin ?? 40;
    const sMax = cfg.speedMax ?? 180;
    const aMin = cfg.angleMin ?? 0;
    const aMax = cfg.angleMax ?? Math.PI * 2;
    const szMin = cfg.sizeMin ?? 4;
    const szMax = cfg.sizeMax ?? 10;
    const lMin = cfg.lifeMin ?? 0.25;
    const lMax = cfg.lifeMax ?? 0.75;

    for (let i = 0; i < cfg.count; i++) {
      if (this.active.length >= this.maxParticles) {
        const oldest = this.active.shift();
        if (oldest) this.pool.release(oldest);
      }
      const p = this.pool.acquire();
      const ang = aMin + Math.random() * (aMax - aMin);
      const spd = sMin + Math.random() * (sMax - sMin);
      p.x = cfg.x;
      p.y = cfg.y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = szMin + Math.random() * (szMax - szMin);
      p.endSize = cfg.endSize ?? 0;
      p.maxLife = lMin + Math.random() * (lMax - lMin);
      p.life = p.maxLife;
      p.gravity = cfg.gravity ?? 0;
      p.r = cfg.r ?? 0;
      p.g = cfg.g ?? 0.94;
      p.b = cfg.b ?? 1;
      p.a = cfg.a ?? 1;
      p.glow = cfg.glow ?? 1.25;
      this.active.push(p);
    }
  }

  public emitPreset(preset: 'explosion' | 'spark' | 'trail' | 'plasma', x: number, y: number): void {
    if (preset === 'explosion') {
      this.emit({ x, y, count: 32, speedMin: 90, speedMax: 360, sizeMin: 7, sizeMax: 18, lifeMin: 0.3, lifeMax: 0.85, gravity: 180, r: 1, g: 0.42, b: 0.08, glow: 1.8 });
      this.emit({ x, y, count: 16, speedMin: 40, speedMax: 210, sizeMin: 5, sizeMax: 12, lifeMin: 0.2, lifeMax: 0.5, r: 1, g: 0.92, b: 0.45, glow: 2.0 });
    } else if (preset === 'spark') {
      this.emit({ x, y, count: 6, speedMin: 50, speedMax: 170, sizeMin: 2.5, sizeMax: 5.5, lifeMin: 0.15, lifeMax: 0.4, gravity: 240, r: 1, g: 0.78, b: 0.2, glow: 1.6 });
    } else if (preset === 'trail') {
      this.emit({ x, y, count: 2, speedMin: 10, speedMax: 40, sizeMin: 4, sizeMax: 8, lifeMin: 0.2, lifeMax: 0.45, r: 0, g: 0.94, b: 1, glow: 1.5 });
    } else {
      this.emit({ x, y, count: 14, speedMin: 30, speedMax: 140, sizeMin: 5, sizeMax: 11, lifeMin: 0.35, lifeMax: 0.9, r: 0.65, g: 0.25, b: 1, glow: 1.7 });
    }
  }

  public update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.active.splice(i, 1);
        this.pool.release(p);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  public render(device: GraphicsDevice): void {
    for (let i = 0; i < this.active.length; i++) {
      const p = this.active[i]!;
      const t = 1 - p.life / p.maxLife;
      const radius = p.size + (p.endSize - p.size) * t;
      const alpha = p.a * (1 - t);
      if (radius <= 0.25 || alpha <= 0.01) continue;
      device.submitQuad({
        x: p.x - radius,
        y: p.y - radius,
        w: radius * 2,
        h: radius * 2,
        shapeType: 1, // Razor-sharp SDF Circle!
        r: p.r,
        g: p.g,
        b: p.b,
        a: alpha,
        glow: p.glow,
      });
    }
  }

  public get count(): number {
    return this.active.length;
  }

  public clear(): void {
    for (const p of this.active) {
      this.pool.release(p);
    }
    this.active.length = 0;
  }
}
