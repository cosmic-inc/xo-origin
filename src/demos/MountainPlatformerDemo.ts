/**
 * MountainPlatformerDemo.ts — High-Graphics 2D Platformer Demo
 * - 4-Layer Sunset Mountains Parallax
 * - 2D Dynamic Point Lighting & Floating Dust Particles
 * - Responsive Hero with Coyote Time (100ms), Jump Buffering & Variable Jump Height
 * - Collectible Glowing Crystals + Interactive Fuse Bombs (Action B)
 */

import { ProceduralArtGen } from '../ai/ProceduralArtGen';
import { SmartAssetImporter } from '../ai/SmartAssetImporter';
import type { Engine, GameModule } from '../engine/core/Engine';
import { createEntity, type Entity } from '../engine/core/Entity';
import { RigidBody2D } from '../engine/physics/RigidBody2D';

export function createMountainPlatformerDemo(): GameModule {
  let player: Entity | null = null;
  let score = 0;
  let dustTimer = 0;
  let bombCooldown = 0;

  return {
    id: 'mountain-platformer',
    name: 'Mountain Platformer',

    async onInit(engine: Engine): Promise<void> {
      score = 0;
      dustTimer = 0;
      bombCooldown = 0;

      engine.physics.gravity = 1150;
      engine.parallax.setTheme(engine.renderer, 'sunset-mountains');
      engine.renderer.ambientLight = [0.62, 0.64, 0.78];

      // Create high-detail procedural tile texture
      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = 256;
      tileCanvas.height = 64;
      const tctx = tileCanvas.getContext('2d')!;
      const groundGrad = tctx.createLinearGradient(0, 0, 0, 64);
      groundGrad.addColorStop(0, '#10B981');
      groundGrad.addColorStop(0.18, '#059669');
      groundGrad.addColorStop(0.24, '#1E293B');
      groundGrad.addColorStop(1, '#0B1120');
      tctx.fillStyle = groundGrad;
      tctx.fillRect(0, 0, 256, 64);
      tctx.fillStyle = '#34D399';
      tctx.fillRect(0, 0, 256, 5);
      engine.renderer.createTextureFromSource('demo_grass_tile', tileCanvas, false, true);

      // Load crisp SVG textures for Hero, Crystals & Trees
      await Promise.all([
        engine.renderer.loadTexture('demo_hero', ProceduralArtGen.generateSvgDataUrl('hero', '#00F0FF'), false, true),
        engine.renderer.loadTexture('demo_crystal', ProceduralArtGen.generateSvgDataUrl('crystal', '#00F0FF'), false, true),
        engine.renderer.loadTexture('demo_tree', ProceduralArtGen.generateSvgDataUrl('tree'), false, true),
      ]);

      // Build Platforms & Ground
      const platforms = [
        { x: -1600, y: 220, w: 3600, h: 96 },
        { x: 160, y: 110, w: 220, h: 32 },
        { x: 470, y: 20, w: 220, h: 32 },
        { x: -320, y: 110, w: 210, h: 32 },
        { x: -640, y: 20, w: 230, h: 32 },
        { x: 800, y: 95, w: 260, h: 32 },
      ];

      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i]!;
        engine.scene.add(
          createEntity({
            id: `plat_${i}`,
            tag: 'ground',
            x: p.x,
            y: p.y,
            width: p.w,
            height: p.h,
            layer: 1,
            textureId: 'demo_grass_tile',
            body: new RigidBody2D({ isStatic: true }),
          })
        );
      }

      // Decorative Trees
      const treePositions = [-520, -180, 260, 620, 960];
      for (let i = 0; i < treePositions.length; i++) {
        engine.scene.add(
          createEntity({
            id: `tree_${i}`,
            tag: 'prop',
            x: treePositions[i]!,
            y: 110,
            width: 96,
            height: 112,
            layer: 0,
            textureId: 'demo_tree',
          })
        );
      }

      // Collectible Glowing Crystals
      const crystalSpots = [
        { x: 250, y: 50 },
        { x: 560, y: -42 },
        { x: -240, y: 50 },
        { x: -540, y: -42 },
        { x: 910, y: 35 },
        { x: 120, y: 160 },
      ];
      for (let i = 0; i < crystalSpots.length; i++) {
        const c = crystalSpots[i]!;
        const baseY = c.y;
        engine.scene.add(
          createEntity({
            id: `orb_${i}`,
            tag: 'orb',
            x: c.x,
            y: c.y,
            width: 38,
            height: 38,
            layer: 2,
            textureId: 'demo_crystal',
            glow: 1.15,
            light: { radius: 0.22, intensity: 0.85, r: 0.0, g: 0.94, b: 1.0 },
            body: new RigidBody2D({ isStatic: true, isTrigger: true }),
            data: { baseY, phase: i * 1.1 },
            onUpdate: (ent, dt) => {
              const ph = (ent.data.phase as number) + dt * 3.2;
              ent.data.phase = ph;
              ent.y = (ent.data.baseY as number) + Math.sin(ph) * 7;
            },
          })
        );
      }

      // Hero Player
      player = createEntity({
        id: 'hero',
        name: 'Origin Hero',
        tag: 'player',
        x: 0,
        y: 120,
        width: 56,
        height: 56,
        layer: 3,
        textureId: 'demo_hero',
        glow: 0.75,
        light: { radius: 0.34, intensity: 1.15, r: 0.0, g: 0.94, b: 1.0 },
        body: new RigidBody2D({ gravityScale: 1.0, bounce: 0.0 }),
        onCollision: (_self, other) => {
          if (other.tag === 'orb' && other.active) {
            other.active = false;
            engine.scene.remove(other.id);
            engine.sfx.playCoin();
            engine.particles.emit({
              x: other.x + 19,
              y: other.y + 19,
              count: 16,
              r: 0,
              g: 0.94,
              b: 1,
              glow: 1.5,
            });
            score += 25;
            engine.events.emit('scene:score', { score, delta: 25 });
          }
        },
      });
      engine.scene.add(player);

      engine.camera.x = player.x;
      engine.camera.y = player.y - 60;
      engine.events.emit('scene:score', { score: 0, delta: 0 });
    },

    onUpdate(engine: Engine, dt: number): void {
      if (!player || !player.body) return;

      const move = engine.input.getMoveVector();
      const targetVx = move.x * 340;
      player.body.vx += (targetVx - player.body.vx) * Math.min(1, dt * 14);
      if (Math.abs(move.x) > 0.1) {
        player.flipX = move.x < 0;
      }

      // Jump with Coyote Time + Jump Buffering + Variable Jump Height
      if (engine.input.justPressed('A') || (move.y < -0.65 && player.body.grounded)) {
        player.body.requestJump();
      }
      if (player.body.consumeJump(560)) {
        engine.sfx.playJump();
        engine.particles.emit({
          x: player.x + player.width * 0.5,
          y: player.y + player.height,
          count: 8,
          speedMin: 30,
          speedMax: 90,
          angleMin: -Math.PI,
          angleMax: 0,
          r: 0.85,
          g: 0.95,
          b: 1,
          glow: 0.9,
        });
      }
      if (engine.input.justReleased('A')) {
        player.body.cutJump(0.48);
      }

      // Action B: Throw/Drop Smart Bomb
      bombCooldown = Math.max(0, bombCooldown - dt);
      if (engine.input.justPressed('B') && bombCooldown <= 0) {
        bombCooldown = 0.45;
        const dir = player.flipX ? -1 : 1;
        void SmartAssetImporter.spawnSmartPrefab(
          engine,
          'bomb',
          player.x + dir * 48,
          player.y - 12
        ).then((b) => {
          if (b.body) {
            b.body.vx = dir * 210;
            b.body.vy = -220;
          }
        });
      }

      // Respawn if fallen off world
      if (player.y > 700) {
        player.x = 0;
        player.y = 80;
        player.body.vx = 0;
        player.body.vy = 0;
      }

      // Atmospheric floating dust motes
      dustTimer += dt;
      if (dustTimer > 0.14) {
        dustTimer = 0;
        engine.particles.emitDust(
          engine.camera.x + (Math.random() - 0.5) * 800,
          engine.camera.y + (Math.random() - 0.5) * 420
        );
      }

      engine.camera.follow(player.x + player.width * 0.5, player.y - 50, dt);
    },
  };
}
