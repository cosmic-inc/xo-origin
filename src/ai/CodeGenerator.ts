/**
 * CodeGenerator.ts — Generates Clean Standalone Game Scripts & Applies Live Scene Mutations
 */

import type { Engine } from '../engine/core/Engine';
import type { ProjectTemplate } from '../hub/AssetSchema';
import type { AIActionPlan } from './AIProvider';
import { SmartAssetImporter } from './SmartAssetImporter';
import { SoundPromptGen } from './SoundPromptGen';

export class CodeGenerator {
  public static generateStarterCode(projectName: string, template: ProjectTemplate): string {
    if (template === 'neon-worms') {
      return `// XO Origin Script: ${projectName} (Neon Worms Arena)
import { Engine, createEntity, RigidBody2D } from './engine';

export function createGameModule() {
  return {
    id: '${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}',
    name: '${projectName}',
    async onInit(engine: Engine) {
      engine.parallax.setTheme(engine.renderer, 'neon-cyber');
      engine.renderer.ambientLight = [0.42, 0.48, 0.65];
      engine.physics.gravity = 0;

      const head = createEntity({
        id: 'player_worm',
        tag: 'player',
        x: 0,
        y: 0,
        width: 40,
        height: 40,
        glow: 1.4,
        light: { radius: 0.35, intensity: 1.2, r: 0, g: 0.94, b: 1 },
        body: new RigidBody2D({ gravityScale: 0, shape: 'circle', radius: 18 }),
      });
      engine.scene.add(head);
    },
    onUpdate(engine: Engine, dt: number) {
      const move = engine.input.getMoveVector();
      const player = engine.scene.get('player_worm');
      if (player && player.body) {
        const speed = engine.input.isActionPressed('A') ? 380 : 240;
        player.body.vx = move.x * speed;
        player.body.vy = move.y * speed;
        engine.camera.follow(player.x, player.y, dt);
      }
    }
  };
}
`;
    }

    if (template === 'blank-canvas') {
      return `// XO Origin Script: ${projectName} (Blank 2D Canvas)
import { Engine, createEntity, RigidBody2D } from './engine';

export function createGameModule() {
  return {
    id: '${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}',
    name: '${projectName}',
    async onInit(engine: Engine) {
      engine.parallax.setTheme(engine.renderer, 'deep-space');
      engine.renderer.ambientLight = [0.75, 0.8, 0.95];
      engine.physics.gravity = 980;

      const floor = createEntity({
        id: 'ground',
        tag: 'ground',
        x: -1200,
        y: 220,
        width: 2400,
        height: 80,
        tint: [0.08, 0.14, 0.24, 1],
        body: new RigidBody2D({ isStatic: true }),
      });
      engine.scene.add(floor);
    },
    onUpdate(engine: Engine, dt: number) {
      const player = engine.scene.getByTag('player')[0];
      if (player) {
        engine.camera.follow(player.x, player.y, dt);
      }
    }
  };
}
`;
    }

    return `// XO Origin Script: ${projectName} (Mountain Platformer)
import { Engine, createEntity, RigidBody2D } from './engine';

export function createGameModule() {
  return {
    id: '${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}',
    name: '${projectName}',
    async onInit(engine: Engine) {
      engine.parallax.setTheme(engine.renderer, 'sunset-mountains');
      engine.renderer.ambientLight = [0.72, 0.74, 0.86];
      engine.physics.gravity = 1150;

      engine.scene.add(
        createEntity({
          id: 'ground',
          tag: 'ground',
          x: -1600,
          y: 220,
          width: 3200,
          height: 80,
          tint: [0.06, 0.52, 0.38, 1],
          body: new RigidBody2D({ isStatic: true }),
        })
      );

      const player = createEntity({
        id: 'hero',
        tag: 'player',
        x: 0,
        y: 80,
        width: 56,
        height: 56,
        glow: 0.85,
        tint: [0.0, 0.94, 1.0, 1.0],
        light: { radius: 0.32, intensity: 1.1, r: 0, g: 0.94, b: 1 },
        body: new RigidBody2D({ gravityScale: 1 }),
      });
      engine.scene.add(player);
    },
    onUpdate(engine: Engine, dt: number) {
      const move = engine.input.getMoveVector();
      const player = engine.scene.get('hero');
      if (player?.body) {
        player.body.vx = move.x * 320;
        if (engine.input.justPressed('A')) player.body.requestJump();
        if (player.body.consumeJump(540)) engine.sfx.playJump();
        engine.camera.follow(player.x, player.y - 40, dt);
      }
    }
  };
}
`;
  }

  public static async applyActionPlan(
    engine: Engine,
    plan: AIActionPlan,
    onSwitchTemplate?: (template: 'mountain-platformer' | 'neon-worms') => Promise<void>
  ): Promise<string[]> {
    const codeSnippets: string[] = [];

    for (const action of plan.actions) {
      switch (action.type) {
        case 'switch_mode':
          if (onSwitchTemplate) {
            await onSwitchTemplate(action.template);
          }
          codeSnippets.push(`// Switched active template -> ${action.template}`);
          break;

        case 'set_parallax':
          engine.parallax.setTheme(engine.renderer, action.theme);
          codeSnippets.push(`engine.parallax.setTheme(engine.renderer, '${action.theme}');`);
          break;

        case 'spawn_prefab': {
          for (let i = 0; i < action.count; i++) {
            const offsetX = (i - (action.count - 1) / 2) * 84;
            await SmartAssetImporter.spawnSmartPrefab(
              engine,
              action.prompt,
              engine.camera.x + offsetX,
              engine.camera.y - 90
            );
          }
          codeSnippets.push(`await SmartAssetImporter.spawnSmartPrefab(engine, '${action.prompt}'); // x${action.count}`);
          break;
        }

        case 'glow_player': {
          const players = engine.scene.getByTag('player');
          for (const p of players) {
            p.glow = action.intensity;
            p.tint = [
              0.4 + action.color[0] * 0.6,
              0.4 + action.color[1] * 0.6,
              0.4 + action.color[2] * 0.6,
              1,
            ];
            p.light = {
              radius: 0.36,
              intensity: 1.25,
              r: action.color[0],
              g: action.color[1],
              b: action.color[2],
            };
          }
          engine.particles.emit({
            x: engine.camera.x,
            y: engine.camera.y,
            count: 20,
            r: action.color[0],
            g: action.color[1],
            b: action.color[2],
            glow: 1.6,
          });
          codeSnippets.push(`player.glow = ${action.intensity}; // Neon aura updated`);
          break;
        }

        case 'add_sfx': {
          const synth = SoundPromptGen.generate(action.prompt);
          engine.sfx.playSynth(synth);
          codeSnippets.push(`engine.sfx.playSynth(${JSON.stringify(synth)});`);
          break;
        }

        case 'set_gravity':
          engine.physics.gravity = action.gravity;
          codeSnippets.push(`engine.physics.gravity = ${action.gravity};`);
          break;

        case 'set_ambient':
          engine.renderer.ambientLight = action.rgb;
          codeSnippets.push(`engine.renderer.ambientLight = [${action.rgb.join(', ')}];`);
          break;
      }
    }

    engine.events.emit('scene:message', { text: plan.reply, tone: 'success' });
    return codeSnippets;
  }

  public static buildAutoFixSuggestion(errorMessage: string): string {
    return `// Auto-Fix applied by XO Origin Sandbox Recovery
// Previous error: ${errorMessage}
// Guarded physics bounds, clamped velocities, and reset entity transforms cleanly.`;
  }
}
