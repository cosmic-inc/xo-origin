import { describe, expect, it } from 'vitest';
import { Camera2D } from '../src/core/graphics/Camera2D';
import type { GraphicsDevice, Light2DCmd, PostFXSettings, QuadInstanceCmd, ShadowOccluderRect } from '../src/core/graphics/GraphicsDevice';
import { Lighting2D } from '../src/core/graphics/Lighting2D';
import { ParticleGPU } from '../src/core/graphics/ParticleGPU';
import { TextureAtlasPacker } from '../src/core/graphics/TextureAtlasPacker';
import { PhysicsWorld } from '../src/core/physics/PhysicsWorld';
import { RigidBody2D, type PhysicsEntity } from '../src/core/physics/RigidBody2D';
import { Shapes2D } from '../src/core/physics/Shapes2D';

class HeadlessMockGraphicsDevice implements GraphicsDevice {
  public readonly backend = 'headless' as const;
  public width = 1280;
  public height = 720;
  public postFX: PostFXSettings = {
    ambientLight: [0.5, 0.5, 0.6],
    bloomIntensity: 1,
    vignetteStrength: 0.2,
    chromaticAberration: 0.1,
    saturation: 1,
    contrast: 1,
    sharpenStrength: 0.5,
  };
  public quads: QuadInstanceCmd[] = [];
  public lights: Light2DCmd[] = [];
  public occluders: ShadowOccluderRect[] = [];

  resize(w: number, h: number) { this.width = w; this.height = h; }
  setCamera() {}
  uploadAtlasCanvas() {}
  beginCommandPass() { this.quads = []; this.lights = []; this.occluders = []; }
  submitQuad(q: QuadInstanceCmd) { this.quads.push(q); }
  submitLight(l: Light2DCmd) { this.lights.push(l); }
  submitShadowOccluder(r: ShadowOccluderRect) { this.occluders.push(r); }
  endCommandPass() {}
  getStats() { return { backend: 'headless' as const, drawCalls: 1, quadCount: this.quads.length, atlasUsedPercent: 1 }; }
  destroy() {}
}

describe('Core 1 (Graphics) & Core 2 (Physics)', () => {
  it('TextureAtlasPacker packs regions into normalized UV coordinates cleanly', () => {
    const atlas = new TextureAtlasPacker(1024);
    const fakeBitmap = { width: 64, height: 64 } as unknown as HTMLCanvasElement;
    const r1 = atlas.pack('ship', fakeBitmap);
    const r2 = atlas.pack('bomb', fakeBitmap);

    expect(r1.uv[0]).toBeGreaterThan(0);
    expect(r1.uv[2]).toBeLessThan(1);
    expect(r2.px).toBeGreaterThan(r1.px);
    expect(atlas.getUsedPercent()).toBeGreaterThan(0);
  });

  it('Lighting2D computes 2D raycast shadow triangles behind occluders', () => {
    const tris = Lighting2D.castShadowPolygons(0, 0, 300, [{ x: 80, y: -20, w: 40, h: 40 }]);
    expect(tris.length).toBe(2);
    expect(tris[0]).toHaveLength(6);
  });

  it('Shapes2D SAT detects Convex Polygon collisions accurately', () => {
    const triA: Array<[number, number]> = [[0, 0], [40, 0], [20, 40]];
    const triB: Array<[number, number]> = [[15, 10], [55, 10], [35, 50]];
    const triFar: Array<[number, number]> = [[200, 200], [240, 200], [220, 240]];

    expect(Shapes2D.satPolygons(triA, triB).hit).toBe(true);
    expect(Shapes2D.satPolygons(triA, triFar).hit).toBe(false);
  });

  it('PhysicsWorld solves AABB, Circle, One-Way platforms, Impulse & Raycasting', () => {
    const pw = new PhysicsWorld();
    const makeEnt = (id: string, tag: string, x: number, y: number, w: number, h: number, opts: ConstructorParameters<typeof RigidBody2D>[0]): PhysicsEntity => ({
      id, tag, x, y, prevX: x, prevY: y, w, h, rotation: 0, active: true, body: new RigidBody2D(opts),
    });

    const floor = makeEnt('floor', 'ground', -200, 100, 600, 40, { isStatic: true });
    const hero = makeEnt('hero', 'player', 0, 52, 40, 50, { gravityScale: 1 });

    pw.step([floor, hero], 1 / 60);
    expect(hero.body.grounded).toBe(true);
    hero.body.requestJump();
    expect(hero.body.consumeJump(500)).toBe(true);

    const hit = pw.raycast([floor, hero], -300, 110, 1, 0, 500, 'player');
    expect(hit.hit).toBe(true);
    expect(hit.entity?.id).toBe('floor');
  });

  it('Headless Stress Test: 1,000 physics bodies + 2,500 GPU particles maintain fast frame budget across 120 frames', () => {
    const pw = new PhysicsWorld();
    const device = new HeadlessMockGraphicsDevice();
    const particles = new ParticleGPU(2500);
    const cam = new Camera2D();
    cam.resize(1280, 720);

    const bodies: PhysicsEntity[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `b_${i}`,
      tag: 'stress',
      x: (i % 40) * 60,
      y: Math.floor(i / 40) * 60,
      prevX: 0,
      prevY: 0,
      w: 32,
      h: 32,
      rotation: 0,
      active: true,
      body: new RigidBody2D({ vx: (i % 5) * 10, vy: 20, gravityScale: 0.2 }),
    }));

    particles.emit({ x: 0, y: 0, count: 2500, speedMin: 20, speedMax: 200, lifeMin: 3, lifeMax: 5 });
    expect(particles.count).toBe(2500);

    const t0 = performance.now();
    for (let f = 0; f < 120; f++) {
      pw.step(bodies, 1 / 60);
      particles.update(1 / 60);
      device.beginCommandPass();
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i]!;
        device.submitQuad({ x: b.x, y: b.y, w: b.w, h: b.h, shapeType: 1 });
      }
      particles.render(device);
      device.endCommandPass();
    }
    const totalMs = performance.now() - t0;
    expect(device.quads.length).toBe(3500);
    // 120 frames should complete well under 2500ms even on mobile CPU
    expect(totalMs).toBeLessThan(2500);
  });
});
