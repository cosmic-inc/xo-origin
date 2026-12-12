# XO Origin — 6-Core Direct-Coding 2D Web Game Engine

100% direct-coding 2D Game Engine running in the browser with a mobile-first 50/50 Split-Screen IDE, WebGPU + WebGL2 rendering, code-driven procedural assets, and Zero-Copy Wasm execution for **HTML / JavaScript**, **Rust + Wasm**, and **C++ + Wasm**.

- **Live Web IDE**: https://cosmic-inc.github.io/xo-origin/

## 6 Isolated Sub-Cores (`src/core/`)
1. `src/core/graphics/` — Vulkan/wgpu Command-Buffer Abstraction (`GraphicsDevice`), `WebGPUBackend` (Primary), `WebGL2Backend` (Fallback), `ShadersWGSL`, `ShadersGLSL`, 16,384-quad Instanced Rendering, SDF Shapes, 2D Point/Spot Lights, 2D Raycast Shadows, Bloom/Vignette/Chromatic Aberration/CAS/ACES PostFX, GPU `ParticleGPU`, and `TextureAtlasPacker`.
2. `src/core/physics/` — Fixed-timestep accumulator (`60Hz / 120Hz`), `SpatialHashGrid` O(1) broad-phase, narrow-phase AABB / Circle / Convex Polygon (SAT) impulse solver, triggers, one-way ledges, Coyote Time, and `raycast()`.
3. `src/core/assets/` — 100% code-driven procedural Asset Hub (`sprite-script`, `pixel-matrix`, `shader-tex`, `synth-sfx`) auto-baked into the GPU Texture Atlas with 1-tap `Insert into Code`. Zero PNG/JPG uploads.
4. `src/core/languages/` — Strictly 3 languages (`html-js`, `rust-wasm`, `cpp-wasm`) sharing the Zero-Copy TypedArray / Wasm Linear Memory Command Buffer (`SharedMemoryBridge`).
5. `src/core/runtime/` — `EngineRuntime`, `ObjectPool`, `Sandbox`, `AudioCore`, and `InputCore` (multi-touch gestures, code-configured virtual joystick, keyboard, gamepad, Android TV D-Pad).
6. `src/core/workspace/` — 50/50 Split-Screen IDE (`SplitIdeWorkspace`), syntax-highlighted `CodeEditorPane` with error gutter, `LivePreviewPane`, `ToolsDrawer`, `AssetHubModal`, and `GitHubPrivatePush` (**private repositories by default**).

## Scripts
```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```
