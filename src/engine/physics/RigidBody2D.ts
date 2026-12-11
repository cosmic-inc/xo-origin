/**
 * RigidBody2D.ts — Velocity, Gravity, Friction, Bounce, One-Way & Platformer Feel Helpers
 */

export type ColliderShape = 'aabb' | 'circle';

export interface RigidBodyConfig {
  vx?: number;
  vy?: number;
  gravityScale?: number;
  friction?: number;
  airDrag?: number;
  bounce?: number;
  isStatic?: boolean;
  isTrigger?: boolean;
  oneWay?: boolean;
  shape?: ColliderShape;
  radius?: number;
}

export class RigidBody2D {
  public vx = 0;
  public vy = 0;
  public gravityScale = 1.0;
  public friction = 0.86;
  public airDrag = 0.995;
  public bounce = 0.0;
  public isStatic = false;
  public isTrigger = false;
  public oneWay = false;
  public shape: ColliderShape = 'aabb';
  public radius = 20;

  // Platformer feel timers (seconds)
  public grounded = false;
  public coyoteTimer = 0;
  public jumpBufferTimer = 0;
  public readonly coyoteDuration = 0.10; // 100ms grace period after leaving ledge
  public readonly jumpBufferDuration = 0.12;

  constructor(cfg: RigidBodyConfig = {}) {
    this.vx = cfg.vx ?? 0;
    this.vy = cfg.vy ?? 0;
    this.gravityScale = cfg.gravityScale ?? 1.0;
    this.friction = cfg.friction ?? 0.86;
    this.airDrag = cfg.airDrag ?? 0.995;
    this.bounce = cfg.bounce ?? 0.0;
    this.isStatic = cfg.isStatic ?? false;
    this.isTrigger = cfg.isTrigger ?? false;
    this.oneWay = cfg.oneWay ?? false;
    this.shape = cfg.shape ?? 'aabb';
    this.radius = cfg.radius ?? 20;
  }

  public requestJump(): void {
    this.jumpBufferTimer = this.jumpBufferDuration;
  }

  public canJump(): boolean {
    return this.grounded || this.coyoteTimer > 0;
  }

  public consumeJump(jumpSpeed: number): boolean {
    if (this.jumpBufferTimer > 0 && this.canJump()) {
      this.vy = -Math.abs(jumpSpeed);
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      return true;
    }
    return false;
  }

  /** Variable jump height: call when Jump button is released early */
  public cutJump(factor = 0.48): void {
    if (this.vy < 0) {
      this.vy *= factor;
    }
  }
}
