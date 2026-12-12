/**
 * /core/runtime/ObjectPool.ts — Strict Zero-GC Memory Pooling
 * Eliminates garbage collection frame drops on low-RAM mobile & TV devices
 * for entities, bullets, vectors, and particles.
 */

export interface Poolable {
  reset(): void;
}

export class ObjectPool<T extends Poolable> {
  private pool: T[] = [];
  private activeCount = 0;
  private readonly factory: () => T;
  private readonly maxSize: number;

  constructor(factory: () => T, preallocate = 64, maxSize = 4096) {
    this.factory = factory;
    this.maxSize = maxSize;
    for (let i = 0; i < preallocate; i++) {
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

export class Vec2PoolItem implements Poolable {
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

export class BulletPoolItem implements Poolable {
  public active = false;
  public x = 0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public radius = 5;
  public life = 0;
  public maxLife = 1.5;
  public r = 0;
  public g = 0.94;
  public b = 1;
  public damage = 1;

  public reset(): void {
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.radius = 5;
    this.life = 0;
    this.maxLife = 1.5;
    this.r = 0;
    this.g = 0.94;
    this.b = 1;
    this.damage = 1;
  }
}
