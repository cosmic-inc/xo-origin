/**
 * BlankCanvasDemo.ts — Clean Starter 2D Sandbox Template
 * Ready for AI prompt generation, asset dropping, and custom scripting.
 */

import { ProceduralArtGen } from '../ai/ProceduralArtGen';
import type { Engine, GameModule } from '../engine/core/Engine';
import { createEntity, type Entity } from '../engine/core/Entity';
import { RigidBody2D } from '../engine/physics/RigidBody2D';

export function createBlankCanvasDemo(): GameModule {
  let player: Entity | null = null;

  return {
    id: 'blank-canvas',
    name: 'Blank 2D Canvas',

    async onInit(engine: Engine): Promise<void> {
      engine.physics.gravity = 980;
      engine.parallax.setTheme(engine.renderer, 'deep-space');
      engine.renderer.ambientLight = [0.78, 0.82, 0.96];

      await engine.renderer.loadTexture(
        'blank_hero',
        ProceduralArtGen.generateSvgDataUrl('hero', '#00F0FF'),
        false,
        true
      );

      engine.scene.add(
        createEntity({
          id: 'floor',
          tag: 'ground',
          x: -1600,
          y: 220,
          width: 3200,
          height: 80,
          layer: 1,
          tint: [0.06, 0.12, 0.22, 1],
          body: new RigidBody2D({ isStatic: true }),
        })
      );

      player = createEntity({
        id: 'player',
        tag: 'player',
        x: -28,
        y: 100,
        width: 56,
        height: 56,
        layer: 2,
        textureId: 'blank_hero',
        glow: 0.7,
        light: { radius: 0.32, intensity: 1.0, r: 0, g: 0.94, b: 1 },
        body: new RigidBody2D({ gravityScale: 1 }),
      });
      engine.scene.add(player);
      engine.camera.x = 0;
      engine.camera.y = 80;
    },

    onUpdate(engine: Engine, dt: number): void {
      if (!player?.body) return;
      const move = engine.input.getMoveVector();
      player.body.vx = move.x * 300;
      if (move.x !== 0) player.flipX = move.x < 0;
      if (engine.input.justPressed('A')) player.body.requestJump();
      if (player.body.consumeJump(520)) engine.sfx.playJump();
      engine.camera.follow(player.x + player.width * 0.5, player.y - 20, dt);
    },
  };
}
