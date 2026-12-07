/**
 * ParticleSystem.ts — Zero-GC Pooled Particle Emitter
 * Enforces hardware-adaptive maxParticles limits so Smart TVs maintain 60 FPS.
 */

import { ObjectPool, type Poolable } from '../core/ObjectPool';
import type { Renderer } from './Renderer';

export class Particle implements Poolable {
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public size = 6;
  public endSize = 0;
  public life = 0;
  public maxLife = 1;
  public gravity = 0;
  public r = 1;
  public g = 1;
  public b = 1;
  public a = 1;
  public glow = 0.8;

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
    this.r = 1;
    this.g = 1;
    this.b = 1;
    this.a = 1;
    this.glow = 0.8;
  }
}

export interface ParticleEmitConfig {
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

export class ParticleSystem {
  private pool: ObjectPool<Particle>;
  private activeParticles: Particle[] = [];
  private maxParticles: number;

  constructor(maxParticles = 500) {
    this.maxParticles = maxParticles;
    this.pool = new ObjectPool<Particle>(() => new Particle(), Math.min(256, maxParticles), maxParticles);
  }

  public setMaxParticles(max: number): void {
    this.maxParticles = Math.max(32, max);
  }

  public emit(cfg: ParticleEmitConfig): void {
    const speedMin = cfg.speedMin ?? 40;
    const speedMax = cfg.speedMax ?? 160;
    const angleMin = cfg.angleMin ?? 0;
    const angleMax = cfg.angleMax ?? Math.PI * 2;
    const sizeMin = cfg.sizeMin ?? 4;
    const sizeMax = cfg.sizeMax ?? 10;
    const lifeMin = cfg.lifeMin ?? 0.3;
    const lifeMax = cfg.lifeMax ?? 0.8;

    for (let i = 0; i < cfg.count; i++) {
      if (this.activeParticles.length >= this.maxParticles) {
        const oldest = this.activeParticles.shift();
        if (oldest) this.pool.release(oldest);
      }

      const p = this.pool.acquire();
      const angle = angleMin + Math.random() * (angleMax - angleMin);
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      p.x = cfg.x;
      p.y = cfg.y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.endSize = cfg.endSize ?? 0;
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.life = p.maxLife;
      p.gravity = cfg.gravity ?? 0;
      p.r = cfg.r ?? 0;
      p.g = cfg.g ?? 0.94;
      p.b = cfg.b ?? 1;
      p.a = cfg.a ?? 1;
      p.glow = cfg.glow ?? 1.0;

      this.activeParticles.push(p);
    }
  }

  public emitFuseSparks(x: number, y: number): void {
    this.emit({
      x,
      y,
      count: 2,
      speedMin: 30,
      speedMax: 110,
      angleMin: -Math.PI * 0.9,
      angleMax: -Math.PI * 0.1,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.18,
      lifeMax: 0.42,
      gravity: 220,
      r: 1.0,
      g: 0.72,
      b: 0.15,
      glow: 1.5,
    });
  }

  public emitExplosion(x: number, y: number): void {
    this.emit({
      x,
      y,
      count: 28,
      speedMin: 80,
      speedMax: 340,
      sizeMin: 8,
      sizeMax: 20,
      lifeMin: 0.35,
      lifeMax: 0.85,
      gravity: 160,
      r: 1.0,
      g: 0.38,
      b: 0.08,
      glow: 1.8,
    });
    this.emit({
      x,
      y,
      count: 14,
      speedMin: 40,
      speedMax: 200,
      sizeMin: 6,
      sizeMax: 14,
      lifeMin: 0.25,
      lifeMax: 0.6,
      r: 1.0,
      g: 0.92,
      b: 0.4,
      glow: 2.0,
    });
  }

  public emitDust(x: number, y: number): void {
    this.emit({
      x,
      y,
      count: 1,
      speedMin: 8,
      speedMax: 24,
      sizeMin: 2.5,
      sizeMax: 5.5,
      lifeMin: 1.8,
      lifeMax: 3.4,
      gravity: -8,
      r: 0.7,
      g: 0.95,
      b: 1.0,
      a: 0.55,
      glow: 0.9,
    });
  }

  public update(dt: number): void {
    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const p = this.activeParticles[i]!;
      p.life -= dt;
      if (p.life <= 0) {
        this.activeParticles.splice(i, 1);
        this.pool.release(p);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  public render(renderer: Renderer): void {
    for (let i = 0; i < this.activeParticles.length; i++) {
      const p = this.activeParticles[i]!;
      const t = 1 - p.life / p.maxLife;
      const radius = p.size + (p.endSize - p.size) * t;
      const alpha = p.a * (1 - t);
      if (radius <= 0.2 || alpha <= 0.01) continue;
      renderer.drawCircle(p.x, p.y, radius, p.r, p.g, p.b, alpha, p.glow);
    }
  }

  public get count(): number {
    return this.activeParticles.length;
  }

  public clear(): void {
    for (const p of this.activeParticles) {
      this.pool.release(p);
    }
    this.activeParticles.length = 0;
  }
}
