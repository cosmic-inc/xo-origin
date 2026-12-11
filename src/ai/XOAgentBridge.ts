/**
 * XOAgentBridge.ts — Built-in AI & MCP Tool Bridge (`window.__XO_ORIGIN_MCP__`)
 * Exposes structured, deterministic engine tools so AI coding agents, Studio AI,
 * and Browser Automation / MCP servers can inspect, build, script, and test games live.
 */

import type { Engine } from '../engine/core/Engine';
import { createEntity } from '../engine/core/Entity';
import { ScriptRunner } from '../engine/core/ScriptRunner';
import type { ParallaxTheme } from '../engine/graphics/ParallaxSystem';
import { RigidBody2D } from '../engine/physics/RigidBody2D';
import { ProceduralArtGen } from './ProceduralArtGen';
import { SmartAssetImporter } from './SmartAssetImporter';
import { SoundPromptGen } from './SoundPromptGen';

export interface MCPToolCallResult<T = unknown> {
  ok: boolean;
  tool: string;
  data?: T;
  error?: string;
}

export interface XOAgentMCPInterface {
  version: string;
  listTools(): Array<{ name: string; description: string; params: string[] }>;
  callTool(name: string, args?: Record<string, unknown>): Promise<MCPToolCallResult>;
}

export class XOAgentBridge implements XOAgentMCPInterface {
  public readonly version = '1.0.0';
  private engine: Engine;

  constructor(engine: Engine) {
    this.engine = engine;
  }

  public mountGlobal(): void {
    if (typeof window !== 'undefined') {
      (window as unknown as { __XO_ORIGIN_MCP__?: XOAgentMCPInterface }).__XO_ORIGIN_MCP__ = this;
    }
  }

  public unmountGlobal(): void {
    if (typeof window !== 'undefined') {
      const w = window as unknown as { __XO_ORIGIN_MCP__?: XOAgentMCPInterface };
      if (w.__XO_ORIGIN_MCP__ === this) {
        delete w.__XO_ORIGIN_MCP__;
      }
    }
  }

  public listTools() {
    return [
      { name: 'xo_get_telemetry', description: 'Get FPS, backend, hardware tier, input mode, and entity count', params: [] },
      { name: 'xo_get_scene', description: 'List all active entities in the current scene', params: [] },
      { name: 'xo_spawn_entity', description: 'Spawn a smart prefab or custom entity with physics & glow', params: ['prompt', 'x', 'y', 'tag', 'glow'] },
      { name: 'xo_update_entity', description: 'Update position, glow, scale, or velocity of an entity by id', params: ['id', 'x', 'y', 'glow', 'vx', 'vy'] },
      { name: 'xo_remove_entity', description: 'Remove an entity by id', params: ['id'] },
      { name: 'xo_set_parallax', description: 'Switch 4-layer parallax theme', params: ['theme'] },
      { name: 'xo_set_physics', description: 'Set world gravity and ambient light', params: ['gravity', 'ambient'] },
      { name: 'xo_raycast', description: 'Cast a 2D physics ray and return hit entity/point', params: ['ox', 'oy', 'dx', 'dy', 'maxDistance'] },
      { name: 'xo_play_sfx', description: 'Synthesize and play WebAudio SFX from prompt', params: ['prompt'] },
      { name: 'xo_run_script', description: 'Compile and hot-run a JS/TS-lite GameModule in the Sandbox', params: ['code', 'name'] },
      { name: 'xo_reset_scene', description: 'Reset the active scene', params: [] },
    ];
  }

  public async callTool(name: string, args: Record<string, unknown> = {}): Promise<MCPToolCallResult> {
    try {
      switch (name) {
        case 'xo_get_telemetry':
          return {
            ok: true,
            tool: name,
            data: {
              fps: this.engine.getFPS(),
              backend: this.engine.renderer.backendName,
              tier: this.engine.renderer.config.tier,
              inputMode: this.engine.input.mode,
              entities: this.engine.scene.getAll().length,
              particles: this.engine.particles.count,
              paused: this.engine.isPaused(),
            },
          };

        case 'xo_get_scene':
          return {
            ok: true,
            tool: name,
            data: this.engine.scene.getAll().map((e) => ({
              id: e.id,
              name: e.name,
              tag: e.tag,
              x: Math.round(e.x),
              y: Math.round(e.y),
              width: e.width,
              height: e.height,
              glow: e.glow,
              visible: e.visible,
            })),
          };

        case 'xo_spawn_entity': {
          const prompt = String(args.prompt ?? 'crystal');
          const x = typeof args.x === 'number' ? args.x : this.engine.camera.x;
          const y = typeof args.y === 'number' ? args.y : this.engine.camera.y - 80;
          if (args.rawEntity === true) {
            const ent = createEntity({
              name: prompt,
              tag: String(args.tag ?? 'prop'),
              x,
              y,
              glow: typeof args.glow === 'number' ? args.glow : 0.7,
              body: new RigidBody2D({ gravityScale: 1 }),
            });
            this.engine.scene.add(ent);
            return { ok: true, tool: name, data: { id: ent.id } };
          }
          const ent = await SmartAssetImporter.spawnSmartPrefab(this.engine, prompt, x, y);
          if (typeof args.tag === 'string') ent.tag = args.tag;
          if (typeof args.glow === 'number') ent.glow = args.glow;
          return { ok: true, tool: name, data: { id: ent.id, tag: ent.tag, x: ent.x, y: ent.y } };
        }

        case 'xo_update_entity': {
          const id = String(args.id ?? '');
          const ent = this.engine.scene.get(id);
          if (!ent) return { ok: false, tool: name, error: `Entity "${id}" not found.` };
          if (typeof args.x === 'number') {
            ent.x = args.x;
            ent.prevX = args.x;
          }
          if (typeof args.y === 'number') {
            ent.y = args.y;
            ent.prevY = args.y;
          }
          if (typeof args.glow === 'number') ent.glow = args.glow;
          if (typeof args.tag === 'string') ent.tag = args.tag;
          if (ent.body) {
            if (typeof args.vx === 'number') ent.body.vx = args.vx;
            if (typeof args.vy === 'number') ent.body.vy = args.vy;
          }
          return { ok: true, tool: name, data: { id: ent.id } };
        }

        case 'xo_remove_entity': {
          const id = String(args.id ?? '');
          this.engine.scene.remove(id);
          return { ok: true, tool: name, data: { removed: id } };
        }

        case 'xo_set_parallax': {
          const theme = String(args.theme ?? 'sunset-mountains') as ParallaxTheme;
          this.engine.parallax.setTheme(this.engine.renderer, theme);
          return { ok: true, tool: name, data: { theme } };
        }

        case 'xo_set_physics': {
          if (typeof args.gravity === 'number') this.engine.physics.gravity = args.gravity;
          if (Array.isArray(args.ambient) && args.ambient.length === 3) {
            this.engine.renderer.ambientLight = [
              Number(args.ambient[0]),
              Number(args.ambient[1]),
              Number(args.ambient[2]),
            ];
          }
          return { ok: true, tool: name, data: { gravity: this.engine.physics.gravity } };
        }

        case 'xo_raycast': {
          const hit = this.engine.physics.raycast(
            this.engine.scene.getAll(),
            Number(args.ox ?? 0),
            Number(args.oy ?? 0),
            Number(args.dx ?? 1),
            Number(args.dy ?? 0),
            Number(args.maxDistance ?? 600),
            typeof args.ignoreTag === 'string' ? args.ignoreTag : undefined
          );
          return {
            ok: true,
            tool: name,
            data: {
              hit: hit.hit,
              entityId: hit.entity?.id ?? null,
              x: hit.x,
              y: hit.y,
              distance: hit.distance,
            },
          };
        }

        case 'xo_play_sfx': {
          const synth = SoundPromptGen.generate(String(args.prompt ?? 'coin'));
          this.engine.sfx.playSynth(synth);
          return { ok: true, tool: name, data: synth };
        }

        case 'xo_run_script': {
          const code = String(args.code ?? '');
          const scriptName = String(args.name ?? 'MCP Live Script');
          const ok = await ScriptRunner.runInEngine(
            this.engine,
            'mcp_live_script',
            scriptName,
            code,
            { ProceduralArtGen, SmartAssetImporter, SoundPromptGen }
          );
          return ok
            ? { ok: true, tool: name, data: { ran: scriptName } }
            : { ok: false, tool: name, error: this.engine.sandbox.error?.message ?? 'Script failed.' };
        }

        case 'xo_reset_scene':
          await this.engine.reset();
          return { ok: true, tool: name };

        default:
          return { ok: false, tool: name, error: `Unknown MCP tool "${name}".` };
      }
    } catch (err) {
      return {
        ok: false,
        tool: name,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
