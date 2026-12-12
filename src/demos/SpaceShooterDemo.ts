/**
 * SpaceShooterDemo.ts — High-Graphics Neon Galaxy Space Shooter Demo
 * - Deep Space Nebula Parallax + 2D Dynamic Point Lighting
 * - Twin Plasma Laser (Action A) & Smart Nova Bomb (Action B)
 * - Enemy Squadron Waves, Crystal Drops, Particle Explosions & Screen Shake
 */

import { ProceduralArtGen } from '../ai/ProceduralArtGen';
import { SmartAssetImporter } from '../ai/SmartAssetImporter';
import type { Engine, GameModule } from '../engine/core/Engine';
import { createEntity, type Entity } from '../engine/core/Entity';
import { RigidBody2D } from '../engine/physics/RigidBody2D';

interface LaserBolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export function createSpaceShooterDemo(): GameModule {
  let ship: Entity | null = null;
  let score = 0;
  let fireCooldown = 0;
  let bombCooldown = 0;
  let spawnTimer = 0;
  let bolts: LaserBolt[] = [];

  return {
    id: 'space-shooter',
    name: 'Neon Galaxy Shooter',

    async onInit(engine: Engine): Promise<void> {
      score = 0;
      fireCooldown = 0;
      bombCooldown = 0;
      spawnTimer = 0;
      bolts = [];

      engine.physics.gravity = 0;
      engine.parallax.setTheme(engine.renderer, 'deep-space');
      engine.renderer.ambientLight = [0.55, 0.62, 0.82];

      await Promise.all([
        engine.renderer.loadTexture('ss_ship', ProceduralArtGen.generateSvgDataUrl('hero', '#00F0FF'), false, true),
        engine.renderer.loadTexture('ss_enemy', ProceduralArtGen.generateSvgDataUrl('dragon', '#FF3B5C'), false, true),
        engine.renderer.loadTexture('ss_crystal', ProceduralArtGen.generateSvgDataUrl('crystal', '#00F0FF'), false, true),
      ]);

      ship = createEntity({
        id: 'space_ship',
        name: 'Starfighter',
        tag: 'player',
        x: 0,
        y: 120,
        width: 56,
        height: 56,
        layer: 3,
        textureId: 'ss_ship',
        glow: 1.0,
        light: { radius: 0.36, intensity: 1.25, r: 0, g: 0.94, b: 1 },
        body: new RigidBody2D({ gravityScale: 0, shape: 'circle', radius: 22 }),
      });
      engine.scene.add(ship);

      engine.camera.x = 0;
      engine.camera.y = 0;
      engine.events.emit('scene:score', { score: 0, delta: 0 });

      engine.scene.customRender = (renderer) => {
        for (const b of bolts) {
          renderer.drawLine({
            x1: b.x,
            y1: b.y,
            x2: b.x,
            y2: b.y + 18,
            thickness: 5,
            r: 0,
            g: 0.94,
            b: 1,
            glow: 1.7,
          });
        }
      };
    },

    onUpdate(engine: Engine, dt: number): void {
      if (!ship?.body) return;
      const move = engine.input.getMoveVector();
      ship.body.vx = move.x * 360;
      ship.body.vy = move.y * 320;

      // Clamp player within arena bounds
      ship.x = Math.max(-460, Math.min(460, ship.x));
      ship.y = Math.max(-240, Math.min(260, ship.y));

      // Action A: Twin Plasma Lasers
      fireCooldown = Math.max(0, fireCooldown - dt);
      if (engine.input.isActionPressed('A') && fireCooldown <= 0) {
        fireCooldown = 0.14;
        bolts.push(
          { x: ship.x + 12, y: ship.y - 6, vx: 0, vy: -680, life: 1.2 },
          { x: ship.x + ship.width - 12, y: ship.y - 6, vx: 0, vy: -680, life: 1.2 }
        );
        engine.sfx.playLaser();
      }

      // Action B: Smart Nova Bomb
      bombCooldown = Math.max(0, bombCooldown - dt);
      if (engine.input.justPressed('B') && bombCooldown <= 0) {
        bombCooldown = 0.7;
        void SmartAssetImporter.spawnSmartPrefab(engine, 'bomb', ship.x, ship.y - 40).then((b) => {
          if (b.body) {
            b.body.gravityScale = 0;
            b.body.vy = -180;
          }
        });
      }

      // Spawn Enemy Squadrons
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = 1.25;
        const ex = (Math.random() - 0.5) * 760;
        const enemy = createEntity({
          name: 'Void Raider',
          tag: 'enemy',
          x: ex,
          y: -340,
          width: 60,
          height: 60,
          layer: 2,
          textureId: 'ss_enemy',
          glow: 0.9,
          light: { radius: 0.2, intensity: 0.7, r: 1, g: 0.25, b: 0.4 },
          body: new RigidBody2D({ gravityScale: 0, vy: 120 + Math.random() * 80, isTrigger: true }),
          data: { phase: Math.random() * Math.PI * 2 },
          onUpdate: (ent, stepDt) => {
            const ph = (ent.data.phase as number) + stepDt * 3;
            ent.data.phase = ph;
            if (ent.body) ent.body.vx = Math.sin(ph) * 90;
            if (ent.y > 360) engine.scene.remove(ent.id);
          },
        });
        engine.scene.add(enemy);
      }

      // Update Bolts & Hit Enemies
      const enemies = engine.scene.getByTag('enemy');
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]!;
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        let hit = false;
        for (const en of enemies) {
          if (!en.active) continue;
          if (b.x >= en.x && b.x <= en.x + en.width && b.y >= en.y && b.y <= en.y + en.height) {
            en.active = false;
            engine.scene.remove(en.id);
            engine.particles.emitExplosion(en.x + en.width * 0.5, en.y + en.height * 0.5);
            engine.sfx.playExplosion();
            engine.camera.shake(0.28);
            score += 50;
            engine.events.emit('scene:score', { score, delta: 50 });
            hit = true;
            break;
          }
        }
        if (hit || b.life <= 0) {
          bolts.splice(i, 1);
        }
      }

      engine.camera.follow(ship.x * 0.35, ship.y * 0.2, dt);
    },

    onDestroy(engine: Engine): void {
      engine.scene.customRender = undefined;
    },
  };
}
