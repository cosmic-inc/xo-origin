/**
 * Tilemap.ts — Viewport-Culled 2D Grid Tilemap System
 * Supports fast camera-frustum culling for 60 FPS on Low-RAM Smart TVs
 * and automatic static AABB collider generation for solid tiles.
 */

import { createEntity, type Entity } from '../core/Entity';
import type { Scene } from '../core/Scene';
import { RigidBody2D } from '../physics/RigidBody2D';
import type { Camera2D } from './Camera2D';
import type { Renderer } from './Renderer';

export interface TileDefinition {
  id: number;
  solid?: boolean;
  oneWay?: boolean;
  textureId?: string;
  tint?: [number, number, number, number];
  glow?: number;
}

export class Tilemap {
  public readonly tileSize: number;
  public readonly cols: number;
  public readonly rows: number;
  public originX = 0;
  public originY = 0;

  private grid: Int32Array;
  private palette = new Map<number, TileDefinition>();
  private colliderIds: string[] = [];

  constructor(cols: number, rows: number, tileSize = 48, originX = 0, originY = 0) {
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
    this.tileSize = Math.max(8, tileSize);
    this.originX = originX;
    this.originY = originY;
    this.grid = new Int32Array(this.cols * this.rows);
  }

  public defineTile(def: TileDefinition): this {
    this.palette.set(def.id, def);
    return this;
  }

  public setTile(col: number, row: number, tileId: number): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return;
    this.grid[row * this.cols + col] = tileId;
  }

  public getTile(col: number, row: number): number {
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) return 0;
    return this.grid[row * this.cols + col] ?? 0;
  }

  public fillRect(col: number, row: number, w: number, h: number, tileId: number): void {
    for (let r = row; r < row + h; r++) {
      for (let c = col; c < col + w; c++) {
        this.setTile(c, r, tileId);
      }
    }
  }

  /**
   * Merges horizontally contiguous solid tiles into static AABB collider entities
   * so PhysicsWorld handles hundreds of tiles in just a few bodies.
   */
  public syncColliders(scene: Scene): Entity[] {
    for (const id of this.colliderIds) {
      scene.remove(id);
    }
    this.colliderIds = [];

    const created: Entity[] = [];
    for (let r = 0; r < this.rows; r++) {
      let c = 0;
      while (c < this.cols) {
        const id = this.getTile(c, r);
        const def = this.palette.get(id);
        if (!id || !def?.solid) {
          c++;
          continue;
        }

        const startC = c;
        const oneWay = Boolean(def.oneWay);
        while (c < this.cols) {
          const nextDef = this.palette.get(this.getTile(c, r));
          if (!nextDef?.solid || Boolean(nextDef.oneWay) !== oneWay) break;
          c++;
        }

        const span = c - startC;
        const entId = `tile_col_${r}_${startC}`;
        const ent = createEntity({
          id: entId,
          tag: 'ground',
          x: this.originX + startC * this.tileSize,
          y: this.originY + r * this.tileSize,
          width: span * this.tileSize,
          height: this.tileSize,
          visible: false,
          body: new RigidBody2D({ isStatic: true, oneWay }),
        });
        scene.add(ent);
        this.colliderIds.push(entId);
        created.push(ent);
      }
    }
    return created;
  }

  /**
   * Draws only tiles visible inside the active Camera2D viewport.
   */
  public render(renderer: Renderer, camera: Camera2D): void {
    const halfW = camera.viewportWidth / (2 * camera.zoom);
    const halfH = camera.viewportHeight / (2 * camera.zoom);

    const minC = Math.max(0, Math.floor((camera.renderX - halfW - this.originX) / this.tileSize) - 1);
    const maxC = Math.min(this.cols - 1, Math.ceil((camera.renderX + halfW - this.originX) / this.tileSize) + 1);
    const minR = Math.max(0, Math.floor((camera.renderY - halfH - this.originY) / this.tileSize) - 1);
    const maxR = Math.min(this.rows - 1, Math.ceil((camera.renderY + halfH - this.originY) / this.tileSize) + 1);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const id = this.getTile(c, r);
        if (id === 0) continue;
        const def = this.palette.get(id);
        if (!def) continue;

        const [cr, cg, cb, ca] = def.tint ?? [1, 1, 1, 1];
        renderer.drawSprite({
          x: this.originX + c * this.tileSize,
          y: this.originY + r * this.tileSize,
          w: this.tileSize + 0.5,
          h: this.tileSize + 0.5,
          textureId: def.textureId ?? null,
          r: cr,
          g: cg,
          b: cb,
          a: ca,
          glow: def.glow ?? 0,
        });
      }
    }
  }
}
