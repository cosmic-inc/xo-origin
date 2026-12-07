# XO Origin (Test) — 2D WebGL2 Game Engine & AI Studio

Ultra-lightweight, zero-crash, hardware-adaptive 2D Game Engine & Studio built for **Mobile Touch** and **Android Smart TVs (D-Pad Remote)**.

## Core Highlights
- **Pure TypeScript Engine (`/src/engine`)**: Zero React overhead in exported builds.
- **High-Graphics WebGL2 Batch Renderer**: Up to 2,000 quads per draw call, Offscreen FBO Post-Processing with Contrast Adaptive Sharpening (CAS), Fast 9-Tap Bloom, 2D Dynamic Point Lighting, Vignette & ACES Filmic Tone Mapping (with automatic `Canvas2DFallback`).
- **Hardware-Adaptive**: Auto-detects Low-RAM TVs vs 120Hz Mobile (`HardwareProfiler`) + RAM Texture Auto-Unloader + Web Worker physics offloader.
- **Zero-Crash Sandbox**: Try/catch boundaries & 200ms infinite-loop watchdog keep the Studio UI responsive at all times.
- **Rock-Solid Input**: Multi-touch `touch.identifier` Virtual Joystick (auto-hides on TV D-Pad) + Android TV D-Pad & Gamepad API.
- **Smart Asset Pipeline & GitHub Hub**: Open-source vector importer + multi-layer procedural SVG generator + Web Audio API Procedural SFX + Public/Private Asset Vault.
- **Clean Exporter**: Single-file offline playable HTML5 or clean GitHub Project ZIP with `.github/workflows/deploy.yml`.

## Scripts
```bash
pnpm install
pnpm dev
pnpm build
```
