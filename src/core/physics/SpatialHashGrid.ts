/**
 * /core/physics/SpatialHashGrid.ts — Zero-Allocation O(1) Spatial Hash Grid
 */

import type { PhysicsEntity } from './RigidBody2D';

export class SpatialHashGrid {
  private readonly cellSize: number;
  private buckets = new Map<number, number[]>();
  private pool: number[][] = [];
  private seenPairs = new Set<number>();

  constructor(cellSize = 128) {
    this.cellSize = Math.max(16, cellSize);
  }

  private hash(cx: number, cy: number): number {
    return ((cx + 32768) << 16) ^ (cy + 32768);
  }

  public clear(): void {
    for (const arr of this.buckets.values()) {
      arr.length = 0;
      this.pool.push(arr);
    }
    this.buckets.clear();
    this.seenPairs.clear();
  }

  public insert(ent: PhysicsEntity, index: number): void {
    const minX = Math.floor(ent.x / this.cellSize);
    const maxX = Math.floor((ent.x + ent.w) / this.cellSize);
    const minY = Math.floor(ent.y / this.cellSize);
    const maxY = Math.floor((ent.y + ent.h) / this.cellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.hash(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = this.pool.pop() ?? [];
          this.buckets.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }

  public forEachPotentialPair(
    entities: PhysicsEntity[],
    cb: (a: PhysicsEntity, b: PhysicsEntity) => void
  ): void {
    for (const bucket of this.buckets.values()) {
      const len = bucket.length;
      if (len < 2) continue;
      for (let i = 0; i < len; i++) {
        const idxA = bucket[i]!;
        const a = entities[idxA]!;
        for (let j = i + 1; j < len; j++) {
          const idxB = bucket[j]!;
          const b = entities[idxB]!;
          if (a.body.isStatic && b.body.isStatic) continue;
          const lo = idxA < idxB ? idxA : idxB;
          const hi = idxA < idxB ? idxB : idxA;
          const pairKey = lo * 65536 + hi;
          if (this.seenPairs.has(pairKey)) continue;
          this.seenPairs.add(pairKey);
          cb(a, b);
        }
      }
    }
  }

  public queryPoint(entities: PhysicsEntity[], x: number, y: number): PhysicsEntity[] {
    const key = this.hash(Math.floor(x / this.cellSize), Math.floor(y / this.cellSize));
    const bucket = this.buckets.get(key);
    if (!bucket) return [];
    return bucket.map((idx) => entities[idx]!);
  }
}
