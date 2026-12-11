import { describe, expect, it } from 'vitest';
import { XOAgentBridge } from '../src/ai/XOAgentBridge';
import { createEntity } from '../src/engine/core/Entity';
import { Scene } from '../src/engine/core/Scene';
import { VirtualJoystick } from '../src/engine/input/VirtualJoystick';
import { PhysicsWorld } from '../src/engine/physics/PhysicsWorld';
import { RigidBody2D } from '../src/engine/physics/RigidBody2D';

describe('Multi-Touch VirtualJoystick & MCP Bridge', () => {
  it('tracks touch.identifier independently and never steals joystick on Action A/B press', () => {
    const vj = new VirtualJoystick();
    const fakeEl = {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as HTMLElement;

    vj.attach(fakeEl);

    const startLeft = {
      preventDefault: () => {},
      changedTouches: [{ identifier: 101, clientX: 150, clientY: 400 }],
    } as unknown as TouchEvent;
    (vj as unknown as { handleTouchStart: (e: TouchEvent) => void }).handleTouchStart(startLeft);

    expect(vj.joystick.active).toBe(true);
    expect(vj.joystick.touchId).toBe(101);

    const moveLeft = {
      preventDefault: () => {},
      changedTouches: [{ identifier: 101, clientX: 206, clientY: 400 }],
    } as unknown as TouchEvent;
    (vj as unknown as { handleTouchMove: (e: TouchEvent) => void }).handleTouchMove(moveLeft);
    expect(vj.joystick.x).toBeCloseTo(1, 2);

    const startRight = {
      preventDefault: () => {},
      changedTouches: [{ identifier: 202, clientX: 920, clientY: 510 }],
    } as unknown as TouchEvent;
    (vj as unknown as { handleTouchStart: (e: TouchEvent) => void }).handleTouchStart(startRight);

    expect(vj.actions.aPressed).toBe(true);
    expect(vj.actions.aTouchId).toBe(202);
    expect(vj.joystick.active).toBe(true);
    expect(vj.joystick.x).toBeCloseTo(1, 2);

    const endRight = {
      preventDefault: () => {},
      changedTouches: [{ identifier: 202, clientX: 920, clientY: 510 }],
    } as unknown as TouchEvent;
    (vj as unknown as { handleTouchEnd: (e: TouchEvent) => void }).handleTouchEnd(endRight);

    expect(vj.actions.aPressed).toBe(false);
    expect(vj.joystick.active).toBe(true);
    expect(vj.joystick.x).toBeCloseTo(1, 2);
  });

  it('XOAgentBridge executes MCP tools (scene, spawn, update, raycast, remove)', async () => {
    const scene = new Scene();
    const physics = new PhysicsWorld();
    const fakeEngine = {
      scene,
      physics,
      camera: { x: 0, y: 0 },
      renderer: {
        backendName: 'webgl2',
        config: { tier: 'TIER_HIGH' },
        ambientLight: [1, 1, 1],
      },
      input: { mode: 'keyboard' },
      particles: { count: 0 },
      getFPS: () => 60,
      isPaused: () => false,
    } as unknown as ConstructorParameters<typeof XOAgentBridge>[0];

    const bridge = new XOAgentBridge(fakeEngine);
    expect(bridge.listTools().length).toBeGreaterThanOrEqual(10);

    const spawnRes = await bridge.callTool('xo_spawn_entity', {
      prompt: 'Crate',
      rawEntity: true,
      x: 120,
      y: 40,
      tag: 'wall',
    });
    expect(spawnRes.ok).toBe(true);

    const sceneRes = await bridge.callTool('xo_get_scene');
    expect(sceneRes.ok).toBe(true);
    const list = sceneRes.data as Array<{ id: string; tag: string }>;
    expect(list.length).toBe(1);
    const id = list[0]!.id;

    // Update position & velocity
    const upd = await bridge.callTool('xo_update_entity', { id, x: 200, glow: 1.5 });
    expect(upd.ok).toBe(true);
    expect(scene.get(id)?.x).toBe(200);
    expect(scene.get(id)?.glow).toBe(1.5);

    // Raycast against spawned entity
    scene.add(
      createEntity({
        id: 'target_box',
        x: 300,
        y: 0,
        width: 50,
        height: 100,
        body: new RigidBody2D({ isStatic: true }),
      })
    );
    const ray = await bridge.callTool('xo_raycast', {
      ox: 0,
      oy: 50,
      dx: 1,
      dy: 0,
      maxDistance: 500,
      ignoreTag: 'wall',
    });
    expect(ray.ok).toBe(true);
    expect((ray.data as { hit: boolean; entityId: string }).hit).toBe(true);
    expect((ray.data as { hit: boolean; entityId: string }).entityId).toBe('target_box');

    const rem = await bridge.callTool('xo_remove_entity', { id });
    expect(rem.ok).toBe(true);
    expect(scene.get(id)).toBeUndefined();
  });
});
