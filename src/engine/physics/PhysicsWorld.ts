/**
 * PhysicsWorld.ts — Spatial Hash Grid (128px) + AABB / Circle / One-Way + 2D Raycasting
 * Achieves O(N) broadphase collision detection even with hundreds of entities.
 */

import type { Entity } from '../core/Entity';
import type { EventBus } from '../core/EventBus';

export interface RaycastHit {
  hit: boolean;
  entity: Entity | null;
  x: number;
  y: number;
  nx: number;
  ny: number;
  distance: number;
}

export class PhysicsWorld {
  public gravity = 1150;
  private readonly cellSize = 128;
  private grid = new Map<string, Entity[]>();
  private checkedPairs = new Set<string>();
  private events?: EventBus;

  constructor(events?: EventBus) {
    this.events = events;
  }

  public step(entities: Entity[], dt: number): void {
    // 1. Integrate velocities & save previous position for interpolation
    for (const ent of entities) {
      if (!ent.active) continue;
      ent.prevX = ent.x;
      ent.prevY = ent.y;

      const body = ent.body;
      if (!body || body.isStatic) continue;

      if (body.grounded) {
        body.coyoteTimer = body.coyoteDuration;
      } else {
        body.coyoteTimer = Math.max(0, body.coyoteTimer - dt);
      }

      if (body.jumpBufferTimer > 0) {
        body.jumpBufferTimer = Math.max(0, body.jumpBufferTimer - dt);
      }

      body.vy += this.gravity * body.gravityScale * dt;
      body.vy = Math.min(body.vy, 1100);
      body.vx *= body.airDrag;

      ent.x += body.vx * dt;
      ent.y += body.vy * dt;

      body.grounded = false;
    }

    // 2. Build Spatial Hash Grid (128px cells)
    this.grid.clear();
    this.checkedPairs.clear();

    for (const ent of entities) {
      if (!ent.active || !ent.body) continue;
      const minCX = Math.floor(ent.x / this.cellSize);
      const maxCX = Math.floor((ent.x + ent.width) / this.cellSize);
      const minCY = Math.floor(ent.y / this.cellSize);
      const maxCY = Math.floor((ent.y + ent.height) / this.cellSize);

      for (let cx = minCX; cx <= maxCX; cx++) {
        for (let cy = minCY; cy <= maxCY; cy++) {
          const key = `${cx},${cy}`;
          let cell = this.grid.get(key);
          if (!cell) {
            cell = [];
            this.grid.set(key, cell);
          }
          cell.push(ent);
        }
      }
    }

    // 3. Narrowphase Collision Resolution
    for (const cell of this.grid.values()) {
      const len = cell.length;
      if (len < 2) continue;

      for (let i = 0; i < len; i++) {
        const a = cell[i]!;
        for (let j = i + 1; j < len; j++) {
          const b = cell[j]!;
          if (a.body?.isStatic && b.body?.isStatic) continue;

          const pairKey = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
          if (this.checkedPairs.has(pairKey)) continue;
          this.checkedPairs.add(pairKey);

          this.resolvePair(a, b);
        }
      }
    }
  }

  /**
   * 2D Raycast against active physical entities (Slab AABB intersection).
   */
  public raycast(
    entities: Entity[],
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    maxDistance = 1000,
    ignoreTag?: string
  ): RaycastHit {
    const len = Math.hypot(dx, dy) || 1;
    const ndx = dx / len;
    const ndy = dy / len;

    let closest: RaycastHit = {
      hit: false,
      entity: null,
      x: ox + ndx * maxDistance,
      y: oy + ndy * maxDistance,
      nx: 0,
      ny: 0,
      distance: maxDistance,
    };

    for (const ent of entities) {
      if (!ent.active || !ent.body || ent.body.isTrigger) continue;
      if (ignoreTag && ent.tag === ignoreTag) continue;

      const invDx = ndx !== 0 ? 1 / ndx : 1e9;
      const invDy = ndy !== 0 ? 1 / ndy : 1e9;

      const t1 = (ent.x - ox) * invDx;
      const t2 = (ent.x + ent.width - ox) * invDx;
      const t3 = (ent.y - oy) * invDy;
      const t4 = (ent.y + ent.height - oy) * invDy;

      const tminX = Math.min(t1, t2);
      const tmaxX = Math.max(t1, t2);
      const tminY = Math.min(t3, t4);
      const tmaxY = Math.max(t3, t4);

      const tEnter = Math.max(tminX, tminY);
      const tExit = Math.min(tmaxX, tmaxY);

      if (tExit >= Math.max(0, tEnter) && tEnter >= 0 && tEnter < closest.distance) {
        const hitNx = tminX > tminY ? (ndx > 0 ? -1 : 1) : 0;
        const hitNy = tminY >= tminX ? (ndy > 0 ? -1 : 1) : 0;
        closest = {
          hit: true,
          entity: ent,
          x: ox + ndx * tEnter,
          y: oy + ndy * tEnter,
          nx: hitNx,
          ny: hitNy,
          distance: tEnter,
        };
      }
    }

    return closest;
  }

  private resolvePair(a: Entity, b: Entity): void {
    const ba = a.body!;
    const bb = b.body!;

    if (ba.shape === 'circle' && bb.shape === 'circle') {
      const ax = a.x + a.width * 0.5;
      const ay = a.y + a.height * 0.5;
      const bx = b.x + b.width * 0.5;
      const by = b.y + b.height * 0.5;
      const dx = bx - ax;
      const dy = by - ay;
      const minDist = ba.radius + bb.radius;
      const distSq = dx * dx + dy * dy;

      if (distSq < minDist * minDist) {
        this.notifyCollision(a, b);
        if (ba.isTrigger || bb.isTrigger) return;

        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;

        if (!ba.isStatic && !bb.isStatic) {
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;
        } else if (!ba.isStatic) {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
        } else if (!bb.isStatic) {
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
      return;
    }

    // AABB vs AABB
    const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    if (overlapX <= 0 || overlapY <= 0) return;

    // One-way platform check: only resolve when dynamic entity falls onto top edge
    if (bb.oneWay && !ba.isStatic) {
      const prevBottom = a.prevY + a.height;
      if (ba.vy < 0 || prevBottom > b.y + 8) return;
    }
    if (ba.oneWay && !bb.isStatic) {
      const prevBottom = b.prevY + b.height;
      if (bb.vy < 0 || prevBottom > a.y + 8) return;
    }

    this.notifyCollision(a, b);
    if (ba.isTrigger || bb.isTrigger) return;

    const acx = a.x + a.width * 0.5;
    const acy = a.y + a.height * 0.5;
    const bcx = b.x + b.width * 0.5;
    const bcy = b.y + b.height * 0.5;

    if (overlapX < overlapY && !ba.oneWay && !bb.oneWay) {
      const sign = acx < bcx ? -1 : 1;
      this.separateAxis(a, b, sign * overlapX, 0);
    } else {
      const sign = acy < bcy ? -1 : 1;
      this.separateAxis(a, b, 0, sign * overlapY);
    }
  }

  private separateAxis(a: Entity, b: Entity, dx: number, dy: number): void {
    const ba = a.body!;
    const bb = b.body!;

    if (!ba.isStatic && !bb.isStatic) {
      a.x += dx * 0.5;
      a.y += dy * 0.5;
      b.x -= dx * 0.5;
      b.y -= dy * 0.5;
      if (dy < 0) ba.grounded = true;
      if (dy > 0) bb.grounded = true;
    } else if (!ba.isStatic) {
      a.x += dx;
      a.y += dy;
      if (dy < 0) {
        ba.grounded = true;
        ba.vy = ba.bounce > 0 ? -ba.vy * ba.bounce : 0;
        ba.vx *= ba.friction;
      } else if (dy > 0) {
        ba.vy = Math.max(0, ba.vy);
      }
      if (dx !== 0) {
        ba.vx = ba.bounce > 0 ? -ba.vx * ba.bounce : 0;
      }
    } else if (!bb.isStatic) {
      b.x -= dx;
      b.y -= dy;
      if (dy > 0) {
        bb.grounded = true;
        bb.vy = bb.bounce > 0 ? -bb.vy * bb.bounce : 0;
        bb.vx *= bb.friction;
      } else if (dy < 0) {
        bb.vy = Math.max(0, bb.vy);
      }
      if (dx !== 0) {
        bb.vx = bb.bounce > 0 ? -bb.vx * bb.bounce : 0;
      }
    }
  }

  private notifyCollision(a: Entity, b: Entity): void {
    a.onCollision?.(a, b);
    b.onCollision?.(b, a);
    this.events?.emit('collision', { aId: a.id, bId: b.id, aTag: a.tag, bTag: b.tag });
  }
}
