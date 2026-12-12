/**
 * /core/physics/PhysicsWorld.ts — Fixed-Timestep 2D Physics & Impulse Solver
 */

import type { PhysicsEntity } from './RigidBody2D';
import { Shapes2D, type RayHit2D } from './Shapes2D';
import { SpatialHashGrid } from './SpatialHashGrid';

export class PhysicsWorld {
  public gravity = 1150;
  public fixedHz: 60 | 120 = 60;
  private grid = new SpatialHashGrid(128);

  public get fixedDt(): number {
    return 1 / this.fixedHz;
  }

  public step(entities: PhysicsEntity[], dt: number): void {
    // 1. Integrate forces & velocities
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i]!;
      if (!ent.active) continue;
      ent.prevX = ent.x;
      ent.prevY = ent.y;

      const b = ent.body;
      if (b.isStatic) continue;

      if (b.grounded) b.coyoteTimer = b.coyoteDuration;
      else b.coyoteTimer = Math.max(0, b.coyoteTimer - dt);

      if (b.jumpBufferTimer > 0) {
        b.jumpBufferTimer = Math.max(0, b.jumpBufferTimer - dt);
      }

      b.vy = Math.min(1250, b.vy + this.gravity * b.gravityScale * dt);
      b.vx *= b.airDrag;

      ent.x += b.vx * dt;
      ent.y += b.vy * dt;
      b.grounded = false;
    }

    // 2. O(1) Spatial Hash Broad-Phase
    this.grid.clear();
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i]!;
      if (ent.active) this.grid.insert(ent, i);
    }

    // 3. Narrow-Phase & Impulse Resolution
    this.grid.forEachPotentialPair(entities, (a, b) => {
      const m = Shapes2D.collide(a, b);
      if (!m.hit) return;

      // One-way platform check
      if (b.body.oneWay && !a.body.isStatic) {
        if (a.body.vy < 0 || a.prevY + a.h > b.y + 8) return;
      }
      if (a.body.oneWay && !b.body.isStatic) {
        if (b.body.vy < 0 || b.prevY + b.h > a.y + 8) return;
      }

      a.onCollision?.(a, b, m.nx, m.ny);
      b.onCollision?.(b, a, -m.nx, -m.ny);
      if (a.body.isTrigger || b.body.isTrigger) return;

      const invSum = a.body.invMass + b.body.invMass;
      if (invSum <= 0) return;

      // Positional correction
      const corrA = a.body.invMass / invSum;
      const corrB = b.body.invMass / invSum;
      a.x -= m.nx * m.depth * corrA;
      a.y -= m.ny * m.depth * corrA;
      b.x += m.nx * m.depth * corrB;
      b.y += m.ny * m.depth * corrB;

      if (m.ny > 0.5 && !a.body.isStatic) a.body.grounded = true;
      if (m.ny < -0.5 && !b.body.isStatic) b.body.grounded = true;

      // Relative velocity along normal
      const rvx = b.body.vx - a.body.vx;
      const rvy = b.body.vy - a.body.vy;
      const velAlongNormal = rvx * m.nx + rvy * m.ny;
      if (velAlongNormal > 0) return;

      const e = Math.min(a.body.restitution, b.body.restitution);
      const j = (-(1 + e) * velAlongNormal) / invSum;

      const ix = j * m.nx;
      const iy = j * m.ny;
      a.body.vx -= ix * a.body.invMass;
      a.body.vy -= iy * a.body.invMass;
      b.body.vx += ix * b.body.invMass;
      b.body.vy += iy * b.body.invMass;

      // Tangential ground friction
      if (Math.abs(m.ny) > 0.5) {
        if (!a.body.isStatic) a.body.vx *= a.body.friction;
        if (!b.body.isStatic) b.body.vx *= b.body.friction;
      }
    });
  }

  public raycast(
    entities: PhysicsEntity[],
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    maxDistance = 1200,
    ignoreTag?: string
  ): RayHit2D {
    return Shapes2D.raycast(entities, ox, oy, dx, dy, maxDistance, ignoreTag);
  }
}
