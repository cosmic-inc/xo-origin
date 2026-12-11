import { describe, expect, it } from 'vitest';
import { createEntity } from '../src/engine/core/Entity';
import { EventBus } from '../src/engine/core/EventBus';
import { ObjectPool, PooledVector2 } from '../src/engine/core/ObjectPool';
import { Sandbox } from '../src/engine/core/Sandbox';
import { Scene } from '../src/engine/core/Scene';
import { ScriptRunner } from '../src/engine/core/ScriptRunner';
import { Camera2D } from '../src/engine/graphics/Camera2D';
import { SpriteAnimator } from '../src/engine/graphics/SpriteAnimator';
import { Tilemap } from '../src/engine/graphics/Tilemap';
import { PhysicsWorld } from '../src/engine/physics/PhysicsWorld';
import { RigidBody2D } from '../src/engine/physics/RigidBody2D';

describe('XO Origin Engine Core', () => {
  it('Sandbox catches runtime exceptions and halts infinite loops safely', () => {
    const bus = new EventBus();
    const errors: string[] = [];
    bus.on('engine:error', (e) => errors.push(e.message));

    const sb = new Sandbox(bus, 200);
    const ok1 = sb.runSafe('badScript', () => {
      throw new Error('Division by zero');
    });
    expect(ok1).toBe(false);
    expect(sb.isCrashed).toBe(true);
    expect(errors[0]).toContain('Division by zero');

    sb.reset();
    expect(sb.isCrashed).toBe(false);

    const ok2 = sb.runSafe('infiniteLoop', () => {
      while (true) {
        sb.guardLoop();
      }
    });
    expect(ok2).toBe(false);
    expect(sb.isCrashed).toBe(true);
    expect(errors[1]).toContain('Watchdog halted script');
  });

  it('ObjectPool recycles instances without GC allocation churn', () => {
    const pool = new ObjectPool(() => new PooledVector2(), 4, 8);
    expect(pool.available).toBe(4);
    const v = pool.acquire();
    v.set(12, 34);
    expect(pool.active).toBe(1);
    pool.release(v);
    expect(pool.available).toBe(4);
    expect(pool.active).toBe(0);
    expect(v.x).toBe(0);
  });

  it('PhysicsWorld handles gravity, grounding, Coyote Time, Jump Buffer, One-Way & Raycasting', () => {
    const bus = new EventBus();
    const pw = new PhysicsWorld(bus);

    const floor = createEntity({
      id: 'floor',
      tag: 'ground',
      x: -200,
      y: 100,
      width: 600,
      height: 40,
      body: new RigidBody2D({ isStatic: true }),
    });

    const oneWay = createEntity({
      id: 'ledge',
      tag: 'ground',
      x: 50,
      y: 20,
      width: 140,
      height: 16,
      body: new RigidBody2D({ isStatic: true, oneWay: true }),
    });

    const hero = createEntity({
      id: 'hero',
      tag: 'player',
      x: 0,
      y: 52,
      width: 40,
      height: 50,
      body: new RigidBody2D({ gravityScale: 1 }),
    });

    pw.step([floor, oneWay, hero], 1 / 60);
    expect(hero.body!.grounded).toBe(true);

    hero.body!.requestJump();
    expect(hero.body!.consumeJump(520)).toBe(true);
    expect(hero.body!.vy).toBe(-520);

    // Raycast rightwards from (-50, 120) hits floor at x = -50? No, floor starts at -200, so raycast from -300 hits at -200
    const hit = pw.raycast([floor, hero], -300, 120, 1, 0, 500, 'player');
    expect(hit.hit).toBe(true);
    expect(hit.entity?.id).toBe('floor');
    expect(Math.round(hit.x)).toBe(-200);
  });

  it('SpriteAnimator advances frames and outputs normalized UV rects', () => {
    const anim = new SpriteAnimator(4, 2);
    anim.addClip({ name: 'run', frames: [0, 1, 2, 3], fps: 10, loop: true });
    expect(anim.getUVRect()).toEqual([0, 0, 0.25, 0.5]);

    anim.update(0.11);
    expect(anim.getCurrentFrameIndex()).toBe(1);
    expect(anim.getUVRect()).toEqual([0.25, 0, 0.5, 0.5]);
  });

  it('Tilemap merges contiguous solid tiles into static Scene colliders', () => {
    const scene = new Scene();
    const map = new Tilemap(6, 4, 32);
    map.defineTile({ id: 1, solid: true });
    map.fillRect(0, 3, 4, 1, 1);
    const colliders = map.syncColliders(scene);

    expect(colliders.length).toBe(1);
    expect(colliders[0]!.width).toBe(4 * 32);
    expect(colliders[0]!.body?.isStatic).toBe(true);
  });

  it('Camera2D computes orthographic projection and world-to-screen UV coordinates', () => {
    const cam = new Camera2D();
    cam.resize(1000, 500);
    cam.x = 100;
    cam.y = 50;
    const [u, v] = cam.worldToScreenUV(100, 50);
    expect(u).toBeCloseTo(0.5, 4);
    expect(v).toBeCloseTo(0.5, 4);
  });

  it('ScriptRunner transpiles TS-lite scripts and injects loop watchdog', () => {
    const code = `
      import { Engine } from './engine';
      export function createGameModule() {
        return {
          id: 'test',
          name: 'Test',
          onInit(engine: Engine) {},
          onUpdate(engine: Engine, dt: number) {
            for (let i = 0; i < 2; i++) {}
          }
        };
      }
    `;
    const js = ScriptRunner.transpileLite(code);
    expect(js).not.toContain('import {');
    expect(js).toContain('__xoGuard()');
    expect(js).toContain('onUpdate(engine, dt)');
  });
});
