/**
 * NeonWormsDemo.ts — High-Graphics Neon Worms Arena Demo
 * - Glossy Segmented Neon Worm with Emissive Bloom Shader
 * - 4 AI Rival Worms roaming & hunting glowing food orbs
 * - Turbo Boost (Action A) with neon particle trails & Plasma Bomb (Action B)
 * - Smooth Camera Follow & Zoom — Playable on Mobile Touch & Android TV D-Pad
 */

import { SmartAssetImporter } from '../ai/SmartAssetImporter';
import type { Engine, GameModule } from '../engine/core/Engine';
import type { Camera2D } from '../engine/graphics/Camera2D';
import type { Renderer } from '../engine/graphics/Renderer';

interface WormSegment {
  x: number;
  y: number;
}

interface WormActor {
  id: string;
  isPlayer: boolean;
  x: number;
  y: number;
  angle: number;
  speed: number;
  baseRadius: number;
  segments: WormSegment[];
  colorA: [number, number, number];
  colorB: [number, number, number];
  aiTurnTimer: number;
  aiTurnDir: number;
}

interface FoodOrb {
  x: number;
  y: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  phase: number;
}

export function createNeonWormsDemo(): GameModule {
  let player: WormActor;
  let rivals: WormActor[] = [];
  let foods: FoodOrb[] = [];
  let score = 0;
  let boostTrailTimer = 0;
  let bombCooldown = 0;
  const ARENA_RADIUS = 1350;

  function makeWorm(
    id: string,
    isPlayer: boolean,
    x: number,
    y: number,
    length: number,
    colorA: [number, number, number],
    colorB: [number, number, number]
  ): WormActor {
    const segments: WormSegment[] = [];
    for (let i = 0; i < length; i++) {
      segments.push({ x: x - i * 11, y });
    }
    return {
      id,
      isPlayer,
      x,
      y,
      angle: Math.random() * Math.PI * 2,
      speed: isPlayer ? 230 : 185,
      baseRadius: isPlayer ? 19 : 16,
      segments,
      colorA,
      colorB,
      aiTurnTimer: 0,
      aiTurnDir: 0,
    };
  }

  function spawnFood(): FoodOrb {
    const a = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * (ARENA_RADIUS - 80);
    const palette: Array<[number, number, number]> = [
      [0.0, 0.94, 1.0],
      [0.65, 0.25, 1.0],
      [0.1, 1.0, 0.6],
      [1.0, 0.85, 0.2],
    ];
    const col = palette[Math.floor(Math.random() * palette.length)]!;
    return {
      x: Math.cos(a) * dist,
      y: Math.sin(a) * dist,
      radius: 8 + Math.random() * 5,
      r: col[0],
      g: col[1],
      b: col[2],
      phase: Math.random() * Math.PI * 2,
    };
  }

  function stepWorm(w: WormActor, dt: number): void {
    w.x += Math.cos(w.angle) * w.speed * dt;
    w.y += Math.sin(w.angle) * w.speed * dt;

    // Soft circular arena containment
    const dist = Math.hypot(w.x, w.y);
    if (dist > ARENA_RADIUS) {
      const pullAngle = Math.atan2(-w.y, -w.x);
      w.angle = pullAngle;
      w.x = (w.x / dist) * ARENA_RADIUS;
      w.y = (w.y / dist) * ARENA_RADIUS;
    }

    const spacing = 11;
    const head = w.segments[0]!;
    head.x = w.x;
    head.y = w.y;

    for (let i = 1; i < w.segments.length; i++) {
      const prev = w.segments[i - 1]!;
      const curr = w.segments[i]!;
      const dx = prev.x - curr.x;
      const dy = prev.y - curr.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > spacing) {
        curr.x = prev.x - (dx / d) * spacing;
        curr.y = prev.y - (dy / d) * spacing;
      }
    }
  }

  return {
    id: 'neon-worms',
    name: 'Neon Worms Arena',

    async onInit(engine: Engine): Promise<void> {
      score = 0;
      boostTrailTimer = 0;
      bombCooldown = 0;

      engine.physics.gravity = 0;
      engine.parallax.setTheme(engine.renderer, 'neon-cyber');
      engine.renderer.ambientLight = [0.46, 0.5, 0.68];

      player = makeWorm('player_worm', true, 0, 0, 22, [0.0, 0.94, 1.0], [0.54, 0.17, 0.89]);

      const rivalPalettes: Array<[[number, number, number], [number, number, number]]> = [
        [[1.0, 0.25, 0.45], [1.0, 0.65, 0.1]],
        [[0.15, 1.0, 0.55], [0.0, 0.8, 0.9]],
        [[0.9, 0.3, 1.0], [0.4, 0.2, 1.0]],
        [[1.0, 0.85, 0.15], [1.0, 0.35, 0.1]],
      ];

      rivals = rivalPalettes.map((pal, idx) => {
        const ang = (idx / rivalPalettes.length) * Math.PI * 2;
        return makeWorm(
          `rival_${idx}`,
          false,
          Math.cos(ang) * 420,
          Math.sin(ang) * 420,
          16,
          pal[0],
          pal[1]
        );
      });

      foods = Array.from({ length: 65 }, () => spawnFood());
      engine.camera.x = 0;
      engine.camera.y = 0;
      engine.events.emit('scene:score', { score: 0, delta: 0 });

      engine.scene.customRender = (renderer: Renderer, _camera: Camera2D) => {
        // Food Orbs
        const t = performance.now() * 0.004;
        for (const f of foods) {
          const pulse = 1 + Math.sin(t + f.phase) * 0.16;
          renderer.drawCircle(f.x, f.y, f.radius * pulse, f.r, f.g, f.b, 0.95, 1.3);
        }

        // Draw all worms (tail to head for clean overlap)
        const allWorms = [...rivals, player];
        for (const w of allWorms) {
          const len = w.segments.length;
          for (let i = len - 1; i >= 0; i--) {
            const seg = w.segments[i]!;
            const ratio = i / Math.max(1, len - 1);
            const r = w.colorA[0] + (w.colorB[0] - w.colorA[0]) * ratio;
            const g = w.colorA[1] + (w.colorB[1] - w.colorA[1]) * ratio;
            const b = w.colorA[2] + (w.colorB[2] - w.colorA[2]) * ratio;
            const radius = w.baseRadius * (1 - ratio * 0.45);
            renderer.drawCircle(seg.x, seg.y, radius, r, g, b, 0.95, i === 0 ? 1.5 : 0.95);
          }

          // Eyes on head
          const eyeOffset = w.baseRadius * 0.45;
          const ex1 = w.x + Math.cos(w.angle - 0.55) * eyeOffset;
          const ey1 = w.y + Math.sin(w.angle - 0.55) * eyeOffset;
          const ex2 = w.x + Math.cos(w.angle + 0.55) * eyeOffset;
          const ey2 = w.y + Math.sin(w.angle + 0.55) * eyeOffset;
          renderer.drawCircle(ex1, ey1, 4.5, 1, 1, 1, 1, 0.4);
          renderer.drawCircle(ex2, ey2, 4.5, 1, 1, 1, 1, 0.4);
        }

        // Dynamic point lights on player and rivals
        renderer.addLight({
          x: player.x,
          y: player.y,
          radius: 0.42,
          intensity: 1.25,
          r: 0.0,
          g: 0.94,
          b: 1.0,
          worldSpace: true,
        });
        for (const rv of rivals) {
          renderer.addLight({
            x: rv.x,
            y: rv.y,
            radius: 0.25,
            intensity: 0.75,
            r: rv.colorA[0],
            g: rv.colorA[1],
            b: rv.colorA[2],
            worldSpace: true,
          });
        }
      };
    },

    onUpdate(engine: Engine, dt: number): void {
      const move = engine.input.getMoveVector();
      if (move.magnitude > 0.12) {
        let diff = move.angle - player.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.angle += diff * Math.min(1, dt * 8.5);
      }

      const boosting = engine.input.isActionPressed('A');
      player.speed = boosting ? 390 : 235;
      stepWorm(player, dt);

      if (boosting) {
        boostTrailTimer += dt;
        if (boostTrailTimer > 0.04) {
          boostTrailTimer = 0;
          const tail = player.segments[player.segments.length - 1]!;
          engine.particles.emit({
            x: tail.x,
            y: tail.y,
            count: 2,
            speedMin: 15,
            speedMax: 45,
            sizeMin: 5,
            sizeMax: 10,
            lifeMin: 0.25,
            lifeMax: 0.5,
            r: 0.0,
            g: 0.94,
            b: 1.0,
            glow: 1.6,
          });
        }
      }

      // Action B: Drop Plasma Bomb
      bombCooldown = Math.max(0, bombCooldown - dt);
      if (engine.input.justPressed('B') && bombCooldown <= 0) {
        bombCooldown = 0.6;
        void SmartAssetImporter.spawnSmartPrefab(
          engine,
          'bomb',
          player.x - Math.cos(player.angle) * 44,
          player.y - Math.sin(player.angle) * 44
        ).then((b) => {
          if (b.body) b.body.gravityScale = 0;
        });
      }

      // AI Rivals steering
      for (const rv of rivals) {
        rv.aiTurnTimer -= dt;
        if (rv.aiTurnTimer <= 0) {
          rv.aiTurnTimer = 0.4 + Math.random() * 1.1;
          rv.aiTurnDir = (Math.random() - 0.5) * 3.2;
        }
        rv.angle += rv.aiTurnDir * dt;
        stepWorm(rv, dt);
      }

      // Food Consumption
      const allWorms = [player, ...rivals];
      for (let i = 0; i < foods.length; i++) {
        const f = foods[i]!;
        for (const w of allWorms) {
          if (Math.hypot(w.x - f.x, w.y - f.y) < w.baseRadius + f.radius + 6) {
            if (w.segments.length < 48) {
              const tail = w.segments[w.segments.length - 1]!;
              w.segments.push({ x: tail.x, y: tail.y });
            }
            if (w.isPlayer) {
              score += 10;
              engine.sfx.playCoin();
              engine.events.emit('scene:score', { score, delta: 10 });
              engine.particles.emit({
                x: f.x,
                y: f.y,
                count: 8,
                r: f.r,
                g: f.g,
                b: f.b,
                glow: 1.5,
              });
            }
            foods[i] = spawnFood();
            break;
          }
        }
      }

      // Smooth Camera Zoom & Follow
      engine.camera.targetZoom = boosting ? 0.92 : 1.04;
      engine.camera.follow(player.x, player.y, dt);
    },

    onDestroy(engine: Engine): void {
      engine.scene.customRender = undefined;
    },
  };
}
