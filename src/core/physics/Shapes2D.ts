/**
 * /core/physics/Shapes2D.ts — Narrow-Phase AABB, Circle & Convex Polygon (SAT) + Raycasting
 */

import type { PhysicsEntity } from './RigidBody2D';

export interface Manifold {
  hit: boolean;
  nx: number;
  ny: number;
  depth: number;
}

export interface RayHit2D {
  hit: boolean;
  entity: PhysicsEntity | null;
  x: number;
  y: number;
  nx: number;
  ny: number;
  distance: number;
}

export class Shapes2D {
  public static getWorldPolygon(ent: PhysicsEntity): Array<[number, number]> {
    if (ent.body.shape === 'polygon' && ent.body.vertices.length >= 3) {
      const cx = ent.x + ent.w * 0.5;
      const cy = ent.y + ent.h * 0.5;
      const cos = Math.cos(ent.rotation);
      const sin = Math.sin(ent.rotation);
      return ent.body.vertices.map(([vx, vy]) => [
        cx + vx * cos - vy * sin,
        cy + vx * sin + vy * cos,
      ]);
    }
    return [
      [ent.x, ent.y],
      [ent.x + ent.w, ent.y],
      [ent.x + ent.w, ent.y + ent.h],
      [ent.x, ent.y + ent.h],
    ];
  }

  public static collide(a: PhysicsEntity, b: PhysicsEntity): Manifold {
    const sa = a.body.shape;
    const sb = b.body.shape;

    if (sa === 'circle' && sb === 'circle') {
      return this.circleVsCircle(a, b);
    }
    if (sa === 'aabb' && sb === 'aabb') {
      return this.aabbVsAabb(a, b);
    }
    if (sa === 'circle' && sb === 'aabb') {
      return this.circleVsAabb(a, b);
    }
    if (sa === 'aabb' && sb === 'circle') {
      const m = this.circleVsAabb(b, a);
      return { hit: m.hit, nx: -m.nx, ny: -m.ny, depth: m.depth };
    }
    return this.satPolygons(this.getWorldPolygon(a), this.getWorldPolygon(b));
  }

  private static aabbVsAabb(a: PhysicsEntity, b: PhysicsEntity): Manifold {
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox <= 0 || oy <= 0) return { hit: false, nx: 0, ny: 0, depth: 0 };

    const acx = a.x + a.w * 0.5;
    const acy = a.y + a.h * 0.5;
    const bcx = b.x + b.w * 0.5;
    const bcy = b.y + b.h * 0.5;

    if (ox < oy) {
      return { hit: true, nx: acx < bcx ? 1 : -1, ny: 0, depth: ox };
    }
    return { hit: true, nx: 0, ny: acy < bcy ? 1 : -1, depth: oy };
  }

  private static circleVsCircle(a: PhysicsEntity, b: PhysicsEntity): Manifold {
    const ax = a.x + a.w * 0.5;
    const ay = a.y + a.h * 0.5;
    const bx = b.x + b.w * 0.5;
    const by = b.y + b.h * 0.5;
    const dx = bx - ax;
    const dy = by - ay;
    const minR = a.body.radius + b.body.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minR * minR) return { hit: false, nx: 0, ny: 0, depth: 0 };
    const dist = Math.sqrt(distSq) || 0.0001;
    return { hit: true, nx: dx / dist, ny: dy / dist, depth: minR - dist };
  }

  private static circleVsAabb(c: PhysicsEntity, box: PhysicsEntity): Manifold {
    const cx = c.x + c.w * 0.5;
    const cy = c.y + c.h * 0.5;
    const closestX = Math.max(box.x, Math.min(cx, box.x + box.w));
    const closestY = Math.max(box.y, Math.min(cy, box.y + box.h));
    const dx = closestX - cx;
    const dy = closestY - cy;
    const r = c.body.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= r * r) return { hit: false, nx: 0, ny: 0, depth: 0 };
    const dist = Math.sqrt(distSq) || 0.0001;
    return { hit: true, nx: dx / dist, ny: dy / dist, depth: r - dist };
  }

  /** Separating Axis Theorem (SAT) for arbitrary Convex Polygons */
  public static satPolygons(polyA: Array<[number, number]>, polyB: Array<[number, number]>): Manifold {
    let minDepth = Infinity;
    let bestNx = 0;
    let bestNy = 0;

    const testAxes = (poly: Array<[number, number]>): boolean => {
      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i]!;
        const p2 = poly[(i + 1) % poly.length]!;
        const ex = p2[0] - p1[0];
        const ey = p2[1] - p1[1];
        const len = Math.hypot(ex, ey) || 1;
        const nx = -ey / len;
        const ny = ex / len;

        let minA = Infinity, maxA = -Infinity;
        for (const p of polyA) {
          const proj = p[0] * nx + p[1] * ny;
          if (proj < minA) minA = proj;
          if (proj > maxA) maxA = proj;
        }
        let minB = Infinity, maxB = -Infinity;
        for (const p of polyB) {
          const proj = p[0] * nx + p[1] * ny;
          if (proj < minB) minB = proj;
          if (proj > maxB) maxB = proj;
        }

        const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
        if (overlap <= 0) return false;
        if (overlap < minDepth) {
          minDepth = overlap;
          bestNx = nx;
          bestNy = ny;
        }
      }
      return true;
    };

    if (!testAxes(polyA) || !testAxes(polyB)) {
      return { hit: false, nx: 0, ny: 0, depth: 0 };
    }

    const centerA = polyA.reduce((acc, p) => [acc[0] + p[0] / polyA.length, acc[1] + p[1] / polyA.length], [0, 0]);
    const centerB = polyB.reduce((acc, p) => [acc[0] + p[0] / polyB.length, acc[1] + p[1] / polyB.length], [0, 0]);
    if ((centerB[0]! - centerA[0]!) * bestNx + (centerB[1]! - centerA[1]!) * bestNy < 0) {
      bestNx = -bestNx;
      bestNy = -bestNy;
    }

    return { hit: true, nx: bestNx, ny: bestNy, depth: minDepth };
  }

  public static raycast(
    entities: PhysicsEntity[],
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    maxDistance = 1200,
    ignoreTag?: string
  ): RayHit2D {
    const len = Math.hypot(dx, dy) || 1;
    const ndx = dx / len;
    const ndy = dy / len;

    let best: RayHit2D = {
      hit: false,
      entity: null,
      x: ox + ndx * maxDistance,
      y: oy + ndy * maxDistance,
      nx: 0,
      ny: 0,
      distance: maxDistance,
    };

    for (const ent of entities) {
      if (!ent.active || ent.body.isTrigger) continue;
      if (ignoreTag && ent.tag === ignoreTag) continue;

      if (ent.body.shape === 'circle') {
        const cx = ent.x + ent.w * 0.5;
        const cy = ent.y + ent.h * 0.5;
        const fx = ox - cx;
        const fy = oy - cy;
        const b = 2 * (fx * ndx + fy * ndy);
        const c = fx * fx + fy * fy - ent.body.radius * ent.body.radius;
        const disc = b * b - 4 * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) * 0.5;
          if (t >= 0 && t < best.distance) {
            const hx = ox + ndx * t;
            const hy = oy + ndy * t;
            const d = Math.hypot(hx - cx, hy - cy) || 1;
            best = { hit: true, entity: ent, x: hx, y: hy, nx: (hx - cx) / d, ny: (hy - cy) / d, distance: t };
          }
        }
        continue;
      }

      const invDx = ndx !== 0 ? 1 / ndx : 1e9;
      const invDy = ndy !== 0 ? 1 / ndy : 1e9;
      const t1 = (ent.x - ox) * invDx;
      const t2 = (ent.x + ent.w - ox) * invDx;
      const t3 = (ent.y - oy) * invDy;
      const t4 = (ent.y + ent.h - oy) * invDy;

      const tminX = Math.min(t1, t2);
      const tmaxX = Math.max(t1, t2);
      const tminY = Math.min(t3, t4);
      const tmaxY = Math.max(t3, t4);
      const tEnter = Math.max(tminX, tminY);
      const tExit = Math.min(tmaxX, tmaxY);

      if (tExit >= Math.max(0, tEnter) && tEnter >= 0 && tEnter < best.distance) {
        best = {
          hit: true,
          entity: ent,
          x: ox + ndx * tEnter,
          y: oy + ndy * tEnter,
          nx: tminX > tminY ? (ndx > 0 ? -1 : 1) : 0,
          ny: tminY >= tminX ? (ndy > 0 ? -1 : 1) : 0,
          distance: tEnter,
        };
      }
    }

    return best;
  }
}
