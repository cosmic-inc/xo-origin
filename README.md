# XO Origin (Test) — 2D WebGL2 Game Engine & AI Studio

Ultra-lightweight, zero-crash, hardware-adaptive 2D Game Engine & Studio built for **Mobile Touch** and **Android Smart TVs (D-Pad Remote)**.

- **Live Studio**: https://cosmic-inc.github.io/xo-origin/
- **Community Textures Hub**: https://github.com/cosmic-inc/xo-origin-hub
- **AI & MCP Guide**: [AGENTS.md](./AGENTS.md) • [xo-mcp-tools.json](./xo-mcp-tools.json)

## Core Highlights
- **Pure TypeScript Engine (`/src/engine`)**: Zero React overhead in exported builds.
- **High-Graphics WebGL2 Batch Renderer**: Up to 2,000 quads per draw call, Offscreen FBO Post-Processing with Contrast Adaptive Sharpening (CAS), Fast 9-Tap Bloom, 2D Dynamic Point Lighting, Vignette & ACES Filmic Tone Mapping (with automatic `Canvas2DFallback`).
- **2D Engine Superpowers**: `SpriteAnimator` (sprite-sheet UV clips), viewport-culled `Tilemap` with merged colliders, `PhysicsWorld` with 128px Spatial Hash Grid, One-Way platforms, Coyote Time, Jump Buffering & 2D `raycast()`.
- **Hardware-Adaptive**: Auto-detects Low-RAM TVs vs 120Hz Mobile (`HardwareProfiler`) + RAM Texture Auto-Unloader + Web Worker physics offloader.
- **Zero-Crash Sandbox & Live Script Runner**: `ScriptRunner` compiles and hot-runs user/AI scripts inside `Sandbox` with `try/catch` boundaries and a 200ms loop watchdog.
- **Built-in AI / MCP Bridge**: Mounts `window.__XO_ORIGIN_MCP__` for deterministic scene inspection, entity spawning, raycasting, and live script execution.
- **Rock-Solid Input**: Multi-touch `touch.identifier` Virtual Joystick (auto-hides on TV D-Pad) + Android TV D-Pad & Gamepad API.
- **Full-Core Exporter**: Single-file offline playable HTML5 or clean GitHub Project ZIP bundling the complete `/src/engine/*` pure-TS WebGL2 core and `.github/workflows/deploy.yml`.

## Scripts
```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```
