/**
 * Scene.ts — Scene Graph, Layering & Y-Sorting
 */

import type { Entity } from './Entity';
import type { Camera2D } from '../graphics/Camera2D';
import type { ParallaxSystem } from '../graphics/ParallaxSystem';
import type { ParticleSystem } from '../graphics/ParticleSystem';
import type { Renderer } from '../graphics/Renderer';
import type { Tilemap } from '../graphics/Tilemap';

export class Scene {
  public name = 'MainScene';
  public clearColor: [number, number, number] = [0.03, 0.04, 0.08];
  public ySortEnabled = false;
  public tilemap?: Tilemap;
  public customRender?: (renderer: Renderer, camera: Camera2D, alpha: number) => void;
  public customUpdate?: (dt: number) => void;

  private entities: Entity[] = [];
  private entityMap = new Map<string, Entity>();

  public add(entity: Entity): Entity {
    if (!this.entityMap.has(entity.id)) {
      this.entities.push(entity);
      this.entityMap.set(entity.id, entity);
    }
    return entity;
  }

  public remove(id: string): void {
    const idx = this.entities.findIndex((e) => e.id === id);
    if (idx !== -1) {
      this.entities.splice(idx, 1);
    }
    this.entityMap.delete(id);
  }

  public get(id: string): Entity | undefined {
    return this.entityMap.get(id);
  }

  public getByTag(tag: string): Entity[] {
    return this.entities.filter((e) => e.active && e.tag === tag);
  }

  public getAll(): Entity[] {
    return this.entities;
  }

  public clear(): void {
    this.entities.length = 0;
    this.entityMap.clear();
  }

  public update(dt: number): void {
    this.customUpdate?.(dt);
    for (let i = 0; i < this.entities.length; i++) {
      const ent = this.entities[i];
      if (ent && ent.active) {
        ent.animator?.update(dt);
        ent.onUpdate?.(ent, dt);
      }
    }
  }

  public render(
    renderer: Renderer,
    camera: Camera2D,
    parallax: ParallaxSystem,
    particles: ParticleSystem,
    alpha: number
  ): void {
    renderer.setCamera(camera);
    renderer.beginFrame(this.clearColor[0], this.clearColor[1], this.clearColor[2]);

    // 1. Parallax Multi-Layer Background
    parallax.render(renderer, camera);

    // 1b. Optional Viewport-Culled Tilemap Layer
    this.tilemap?.render(renderer, camera);

    // 2. Layer & Y-Sort Entities
    const sorted = [...this.entities].sort((a, b) => {
      if (a.layer !== b.layer) return a.layer - b.layer;
      if (this.ySortEnabled) return (a.y + a.height) - (b.y + b.height);
      return 0;
    });

    for (const ent of sorted) {
      if (!ent.active || !ent.visible) continue;

      const drawX = ent.prevX + (ent.x - ent.prevX) * alpha;
      const drawY = ent.prevY + (ent.y - ent.prevY) * alpha;

      if (ent.light) {
        renderer.addLight({
          x: drawX + ent.width * 0.5,
          y: drawY + ent.height * 0.5,
          radius: ent.light.radius,
          intensity: ent.light.intensity,
          r: ent.light.r,
          g: ent.light.g,
          b: ent.light.b,
          worldSpace: true,
        });
      }

      renderer.drawSprite({
        x: drawX,
        y: drawY,
        w: ent.width * ent.scaleX,
        h: ent.height * ent.scaleY,
        rotation: ent.rotation,
        textureId: ent.textureId,
        uv: ent.animator?.getUVRect(),
        r: ent.tint[0],
        g: ent.tint[1],
        b: ent.tint[2],
        a: ent.tint[3],
        glow: ent.glow,
        flipX: ent.flipX,
      });
    }

    // 3. Custom scene render pass (e.g. segmented worm ribbons, HUD overlays)
    this.customRender?.(renderer, camera, alpha);

    // 4. Pooled Particles
    particles.render(renderer);

    // 5. Post-process FBO -> Screen (CAS + Bloom + Point Lights + ACES)
    renderer.endFrame();
  }
}
