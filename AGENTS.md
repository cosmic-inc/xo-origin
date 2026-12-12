# XO Origin — Architecture & External MCP Guide

XO Origin is a pure direct-coding 6-core 2D Game Engine with zero in-app AI chatbots.

## 1. 6-Core Directory Layout (`src/core/`)
- `src/core/graphics/` — `GraphicsDevice`, `WebGPUBackend`, `WebGL2Backend`, `ShadersWGSL`, `ShadersGLSL`, `TextureAtlasPacker`, `Lighting2D`, `ParticleGPU`, `Camera2D`
- `src/core/physics/` — `PhysicsWorld`, `SpatialHashGrid`, `Shapes2D`, `RigidBody2D`
- `src/core/assets/` — `AssetTypes`, `ProceduralBaker`, `AudioSynthBank`, `StarterAssets`, `AssetVault`
- `src/core/languages/` — `LanguageTypes` (`html-js` | `rust-wasm` | `cpp-wasm`), `SharedMemoryBridge`, `JSSandboxRunner`, `WasmRuntimeLoader`, `NativeToolchain`, `StarterTemplates`
- `src/core/runtime/` — `EngineRuntime`, `ObjectPool`, `EventBus`, `Sandbox`, `AudioCore`, `InputCore`
- `src/core/workspace/` — `SplitIdeWorkspace`, `CodeEditorPane`, `LivePreviewPane`, `BottomActionBar`, `ToolsDrawer`, `AssetHubModal`, `GitHubPrivatePush`, `GitHubPushModal`, `ProjectExporter`

## 2. External MCP Server (`mcp-server/server.mjs`)
External MCP clients can run:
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
Tools: `xo_scaffold_game`, `xo_write_game_script`, `xo_verify_project`, `xo_push_github` (`isPrivate: true` by default).
