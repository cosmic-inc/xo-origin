/**
 * /core/physics/RigidBody2D.ts — Velocity, Mass, Impulse, Friction, Restitution & Triggers
 */

export type ShapeKind = 'aabb' | 'circle' | 'polygon';

export interface PhysicsEntity {
  id: string;
  tag: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  h: number;
  rotation: number;
  active: boolean;
  body: RigidBody2D;
  onCollision?: (self: PhysicsEntity, other: PhysicsEntity, nx: number, ny: number) => void;
}

export interface RigidBodyOptions {
  vx?: number;
  vy?: number;
  mass?: number;
  gravityScale?: number;
  friction?: number;
  restitution?: number;
  airDrag?: number;
  isStatic?: boolean;
  isTrigger?: boolean;
  oneWay?: boolean;
  shape?: ShapeKind;
  radius?: number;
  /** Local polygon vertices relative to entity top-left (or center) */
  vertices?: Array<[number, number]>;
}

export class RigidBody2D {
  public vx: number;
  public vy: number;
  public mass: number;
  public invMass: number;
  public gravityScale: number;
  public friction: number;
  public restitution: number;
  public airDrag: number;
  public isStatic: boolean;
  public isTrigger: boolean;
  public oneWay: boolean;
  public shape: ShapeKind;
  public radius: number;
  public vertices: Array<[number, number]>;

  public grounded = false;
  public coyoteTimer = 0;
  public jumpBufferTimer = 0;
  public readonly coyoteDuration = 0.10;
  public readonly jumpBufferDuration = 0.12;

  constructor(opts: RigidBodyOptions = {}) {
    this.vx = opts.vx ?? 0;
    this.vy = opts.vy ?? 0;
    this.isStatic = opts.isStatic ?? false;
    this.mass = this.isStatic ? 0 : Math.max(0.01, opts.mass ?? 1);
    this.invMass = this.isStatic ? 0 : 1 / this.mass;
    this.gravityScale = opts.gravityScale ?? 1.0;
    this.friction = opts.friction ?? 0.88;
    this.restitution = opts.restitution ?? 0.0;
    this.airDrag = opts.airDrag ?? 0.996;
    this.isTrigger = opts.isTrigger ?? false;
    this.oneWay = opts.oneWay ?? false;
    this.shape = opts.shape ?? 'aabb';
    this.radius = opts.radius ?? 20;
    this.vertices = opts.vertices ?? [];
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

  public cutJump(factor = 0.48): void {
    if (this.vy < 0) this.vy *= factor;
  }
}
