/**
 * ObjectPool.ts — Zero-GC Memory Pooling for Particles, Projectiles, FloatingText, Vector2
 * Eliminates JavaScript Garbage Collection stutters on 1GB–2GB RAM Smart TVs.
 */

export interface Poolable {
  reset(): void;
}

export class ObjectPool<T extends Poolable> {
  private pool: T[] = [];
  private activeCount = 0;
  private readonly factory: () => T;
  private readonly maxSize: number;

  constructor(factory: () => T, initialSize = 64, maxSize = 2048) {
    this.factory = factory;
    this.maxSize = maxSize;
    for (let i = 0; i < initialSize; i++) {
      this.pool.push(factory());
    }
  }

  public acquire(): T {
    this.activeCount++;
    if (this.pool.length > 0) {
      const item = this.pool.pop()!;
      item.reset();
      return item;
    }
    const created = this.factory();
    created.reset();
    return created;
  }

  public release(item: T): void {
    if (this.activeCount > 0) this.activeCount--;
    if (this.pool.length < this.maxSize) {
      item.reset();
      this.pool.push(item);
    }
  }

  public get available(): number {
    return this.pool.length;
  }

  public get active(): number {
    return this.activeCount;
  }

  public clear(): void {
    this.pool.length = 0;
    this.activeCount = 0;
  }
}

export class PooledVector2 implements Poolable {
  public x = 0;
  public y = 0;

  public set(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  public reset(): void {
    this.x = 0;
    this.y = 0;
  }
}

export class PooledProjectile implements Poolable {
  public active = false;
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public radius = 6;
  public life = 0;
  public maxLife = 2;
  public color = '#00F0FF';
  public ownerId = '';
  public damage = 1;

  public reset(): void {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.radius = 6;
    this.life = 0;
    this.maxLife = 2;
    this.color = '#00F0FF';
    this.ownerId = '';
    this.damage = 1;
  }
}

export class PooledFloatingText implements Poolable {
  public active = false;
  public x = 0;
  public y = 0;
  public vy = -40;
  public text = '';
  public color = '#FFFFFF';
  public life = 0;
  public maxLife = 1.0;

  public reset(): void {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vy = -40;
    this.text = '';
    this.color = '#FFFFFF';
    this.life = 0;
    this.maxLife = 1.0;
  }
}
