# XO Origin — AI & MCP Agent Coding Guide

XO Origin is a pure-TypeScript, zero-crash 2D WebGL2 Game Engine built for **Mobile Touch** and **Android Smart TV (D-Pad)**.

## 1. Installable MCP Server (`mcp-server/server.mjs`)
Any MCP-compatible AI client (Anti-Gravity CLI, Claude Desktop, Cursor) can connect directly to XO Origin via stdio:
```json
{
  "mcpServers": {
    "xo-origin": {
      "command": "node",
      "args": ["/data/user/0/ai.antigem/files/home/projects/xo-origin/mcp-server/server.mjs"]
    }
  }
}
```
MCP Tools: `xo_architect_questions`, `xo_scaffold_game`, `xo_write_game_script`, `xo_verify_project`, `xo_push_github`, `xo_list_hub_assets`.

## 2. Built-in Live Browser MCP Bridge (`window.__XO_ORIGIN_MCP__`)
When the Studio Viewport is running, `XOAgentBridge` mounts `window.__XO_ORIGIN_MCP__` with deterministic tools:
- `xo_get_telemetry()` — Returns FPS, renderer backend (`webgl2` | `canvas2d`), hardware tier, active input mode, entity count, and particle count.
- `xo_get_scene()` — Lists all active entities (`id`, `name`, `tag`, `x`, `y`, `width`, `height`, `glow`).
- `xo_spawn_entity({ prompt, x, y, tag, glow })` — Spawns high-detail vector prefabs (e.g. `bomb` with fuse sparks + explosion SFX, `dragon`, `crystal`, `slime`, `ninja`).
- `xo_update_entity({ id, x, y, glow, vx, vy })` — Live-edits entity transforms, glow, or velocity.
- `xo_set_parallax({ theme })` — Switches 4-layer parallax (`sunset-mountains`, `neon-cyber`, `dark-forest`, `deep-space`).
- `xo_raycast({ ox, oy, dx, dy, maxDistance, ignoreTag })` — Casts a 2D physics ray.
- `xo_run_script({ name, code })` — Compiles and hot-runs JS/TS-lite game code inside the Anti-Crash Sandbox (`ScriptRunner`).
- `xo_play_sfx({ prompt })` — Synthesizes real-time WebAudio SFX.

See [xo-mcp-tools.json](./xo-mcp-tools.json) for the JSON tool schema.

## 2. Writing Standalone Pure-TS Games (`src/engine/index.ts`)
```ts
import { Engine, createEntity, RigidBody2D, Tilemap, SpriteAnimator } from './engine';

export function createGameModule() {
  return {
    id: 'my-game',
    name: 'My Game',
    async onInit(engine: Engine) {
      engine.parallax.setTheme(engine.renderer, 'sunset-mountains');
      const player = createEntity({
        id: 'hero',
        tag: 'player',
        x: 0,
        y: 0,
        width: 52,
        height: 52,
        glow: 0.9,
        light: { radius: 0.35, intensity: 1.1, r: 0, g: 0.94, b: 1 },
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
        engine.camera.follow(player.x, player.y, dt);
      }
    },
  };
}
```
