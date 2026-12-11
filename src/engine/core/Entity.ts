/**
 * Entity.ts — Lightweight Entity-Component Structure
 * Tracks prevX/prevY for fixed-timestep render interpolation.
 */

import type { SpriteAnimator } from '../graphics/SpriteAnimator';
import type { RigidBody2D } from '../physics/RigidBody2D';

export interface Entity {
  id: string;
  name: string;
  tag: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  flipX: boolean;
  layer: number;
  visible: boolean;
  active: boolean;
  textureId: string | null;
  animator?: SpriteAnimator;
  tint: [number, number, number, number];
  glow: number;
  body?: RigidBody2D;
  light?: {
    radius: number;
    intensity: number;
    r: number;
    g: number;
    b: number;
  };
  data: Record<string, unknown>;
  onUpdate?: (entity: Entity, dt: number) => void;
  onCollision?: (self: Entity, other: Entity) => void;
}

let nextEntitySeq = 1;

export function createEntity(partial: Partial<Entity> & { x: number; y: number }): Entity {
  const id = partial.id ?? `ent_${nextEntitySeq++}`;
  return {
    id,
    name: partial.name ?? id,
    tag: partial.tag ?? 'prop',
    x: partial.x,
    y: partial.y,
    prevX: partial.x,
    prevY: partial.y,
    width: partial.width ?? 48,
    height: partial.height ?? 48,
    rotation: partial.rotation ?? 0,
    scaleX: partial.scaleX ?? 1,
    scaleY: partial.scaleY ?? 1,
    flipX: partial.flipX ?? false,
    layer: partial.layer ?? 1,
    visible: partial.visible ?? true,
    active: partial.active ?? true,
    textureId: partial.textureId ?? null,
    animator: partial.animator,
    tint: partial.tint ?? [1, 1, 1, 1],
    glow: partial.glow ?? 0,
    body: partial.body,
    light: partial.light,
    data: partial.data ?? {},
    onUpdate: partial.onUpdate,
    onCollision: partial.onCollision,
  };
}
