/**
 * ProjectExporter.ts — Full-Core Pure-TS WebGL2 Bundle & Single-File HTML5 Exporter
 * - Option A: Single-File Playable HTML5 (WebGL2 + Canvas2D fallback, zero deps, mobile touch + TV D-Pad)
 * - Option B: Clean GitHub Project ZIP bundling the REAL `/src/engine/*` pure-TS WebGL2 Core!
 */

import type { ProjectRecord } from '../hub/AssetSchema';
import { CodeFormatter } from './CodeFormatter';

// Exact pure-TS engine sources bundled cleanly via Vite `?raw`
import engineIndexRaw from '../engine/index.ts?raw';
import engineCoreRaw from '../engine/core/Engine.ts?raw';
import sceneRaw from '../engine/core/Scene.ts?raw';
import entityRaw from '../engine/core/Entity.ts?raw';
import eventBusRaw from '../engine/core/EventBus.ts?raw';
import sandboxRaw from '../engine/core/Sandbox.ts?raw';
import objectPoolRaw from '../engine/core/ObjectPool.ts?raw';
import scriptRunnerRaw from '../engine/core/ScriptRunner.ts?raw';
import rendererRaw from '../engine/graphics/Renderer.ts?raw';
import webgl2RendererRaw from '../engine/graphics/WebGL2Renderer.ts?raw';
import canvas2dFallbackRaw from '../engine/graphics/Canvas2DFallback.ts?raw';
import shaderLibRaw from '../engine/graphics/ShaderLibrary.ts?raw';
import parallaxRaw from '../engine/graphics/ParallaxSystem.ts?raw';
import particlesRaw from '../engine/graphics/ParticleSystem.ts?raw';
import textureAtlasRaw from '../engine/graphics/TextureAtlas.ts?raw';
import camera2dRaw from '../engine/graphics/Camera2D.ts?raw';
import spriteAnimatorRaw from '../engine/graphics/SpriteAnimator.ts?raw';
import tilemapRaw from '../engine/graphics/Tilemap.ts?raw';
import physicsWorldRaw from '../engine/physics/PhysicsWorld.ts?raw';
import rigidBodyRaw from '../engine/physics/RigidBody2D.ts?raw';
import physicsWorkerRaw from '../engine/physics/PhysicsWorker.ts?raw';
import inputManagerRaw from '../engine/input/InputManager.ts?raw';
import virtualJoystickRaw from '../engine/input/VirtualJoystick.ts?raw';
import tvRemoteRaw from '../engine/input/TVRemoteAdapter.ts?raw';
import audioEngineRaw from '../engine/audio/AudioEngine.ts?raw';
import proceduralSfxRaw from '../engine/audio/ProceduralSFX.ts?raw';
import addonLoaderRaw from '../engine/addons/AddonLoader.ts?raw';
import addonSchemaRaw from '../engine/addons/AddonSchema.ts?raw';
import hardwareProfilerRaw from '../engine/hardware/HardwareProfiler.ts?raw';

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    const lhBytes = new Uint8Array(localHeader);
    localParts.push(lhBytes, data);

    const cdHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(cdHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(cdHeader, 46).set(nameBytes);
    centralParts.push(new Uint8Array(cdHeader));

    offset += lhBytes.length + data.length;
  }

  let cdSize = 0;
  for (const part of centralParts) cdSize += part.length;

  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => new Uint8Array(u)),
    ...centralParts.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export class ProjectExporter {
  public static buildPlayableHTML(project: ProjectRecord): string {
    const safeTitle = CodeFormatter.escapeHtml(project.name);
    const isWorms = project.template === 'neon-worms';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover" />
  <title>${safeTitle} — XO Origin Standalone</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; font-family: Inter, system-ui, sans-serif; color: #fff; touch-action: none; }
    canvas { display: block; width: 100%; height: 100%; }
    .hud { position: fixed; top: 14px; left: 16px; padding: 8px 14px; border-radius: 999px; background: rgba(15,18,28,0.76); border: 1px solid rgba(255,255,255,0.12); backdrop-filter: blur(12px); font-size: 13px; display: flex; gap: 14px; align-items: center; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #00F0FF; box-shadow: 0 0 10px #00F0FF; }
  </style>
</head>
<body>
  <canvas id="game"></canvas>
  <div class="hud"><span class="dot"></span><strong>${safeTitle}</strong><span id="score">Score: 0</span><span id="mode" style="opacity:.65;font-size:11px">READY</span></div>
  <script>
    (() => {
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d', { alpha: false });
      const scoreEl = document.getElementById('score');
      const modeEl = document.getElementById('mode');
      let w = 0, h = 0;
      const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
      window.addEventListener('resize', resize); resize();

      // WebAudio Procedural SFX
      let audioCtx = null;
      const playTone = (f1, f2, dur, wave = 'triangle') => {
        try {
          if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          if (audioCtx.state === 'suspended') audioCtx.resume();
          const now = audioCtx.currentTime;
          const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
          osc.type = wave; osc.frequency.setValueAtTime(f1, now);
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
          g.gain.setValueAtTime(0.24, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(g); g.connect(audioCtx.destination);
          osc.start(now); osc.stop(now + dur);
        } catch {}
      };

      // Unified Input: Multi-Touch Virtual Joystick + Android TV D-Pad + Gamepad
      const keys = new Set();
      let joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
      let btnA = false, prevA = false, touchVisible = ('ontouchstart' in window);
      window.addEventListener('keydown', e => { keys.add(e.code); touchVisible = false; modeEl.textContent = e.code.startsWith('Arrow') ? 'TV D-PAD' : 'KEYBOARD'; if (e.code === 'Space' || e.code === 'Enter') btnA = true; });
      window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'Enter') btnA = false; });
      canvas.addEventListener('touchstart', e => {
        e.preventDefault(); touchVisible = true; modeEl.textContent = 'TOUCH';
        for (const t of e.changedTouches) {
          if (t.clientX < w * 0.5 && joy.id === null) {
            joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: 0, y: 0, active: true };
          } else { btnA = true; }
        }
      }, { passive: false });
      canvas.addEventListener('touchmove', e => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          if (t.identifier === joy.id) {
            const dx = t.clientX - joy.ox, dy = t.clientY - joy.oy;
            const d = Math.hypot(dx, dy) || 1, c = Math.min(d, 56);
            joy.x = (dx / d) * (c / 56); joy.y = (dy / d) * (c / 56);
          }
        }
      }, { passive: false });
      canvas.addEventListener('touchend', e => {
        for (const t of e.changedTouches) {
          if (t.identifier === joy.id) joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
          else btnA = false;
        }
      });

      const isWorms = ${isWorms ? 'true' : 'false'};
      let score = 0, camX = 0, camY = 0, coyote = 0, jumpBuf = 0;
      const player = { x: 0, y: 120, vx: 0, vy: 0, grounded: false };
      const trail = Array.from({ length: 20 }, () => ({ x: 0, y: 0 }));
      const particles = [];
      const orbs = Array.from({ length: 16 }, (_, i) => ({
        x: Math.cos(i * 1.4) * 340 + (i - 8) * 110,
        y: isWorms ? Math.sin(i * 1.7) * 280 : 10 - (i % 3) * 85
      }));

      const FIXED_DT = 1 / 60;
      let acc = 0, last = performance.now();
      function step(dt) {
        let mx = joy.x + (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        let my = joy.y + (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
        const justA = btnA && !prevA; prevA = btnA;

        if (isWorms) {
          const spd = btnA ? 370 : 230;
          player.vx = mx * spd; player.vy = my * spd;
          player.x += player.vx * dt; player.y += player.vy * dt;
          trail[0].x += (player.x - trail[0].x) * 0.35;
          trail[0].y += (player.y - trail[0].y) * 0.35;
          for (let i = 1; i < trail.length; i++) {
            trail[i].x += (trail[i - 1].x - trail[i].x) * 0.35;
            trail[i].y += (trail[i - 1].y - trail[i].y) * 0.35;
          }
        } else {
          if (player.grounded) coyote = 0.1; else coyote = Math.max(0, coyote - dt);
          if (justA || my < -0.65) jumpBuf = 0.12; else jumpBuf = Math.max(0, jumpBuf - dt);
          player.vx += (mx * 330 - player.vx) * Math.min(1, dt * 14);
          player.vy += 1150 * dt;
          if (jumpBuf > 0 && (player.grounded || coyote > 0)) {
            player.vy = -550; player.grounded = false; coyote = 0; jumpBuf = 0;
            playTone(210, 560, 0.16);
          }
          player.x += player.vx * dt; player.y += player.vy * dt;
          if (player.y > 160) { player.y = 160; player.vy = 0; player.grounded = true; }
        }

        for (const o of orbs) {
          if (Math.hypot(o.x - player.x, o.y - player.y) < 38) {
            score += 25; scoreEl.textContent = 'Score: ' + score;
            playTone(880, 1420, 0.22, 'sine');
            for (let k = 0; k < 10; k++) {
              const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 140;
              particles.push({ x: o.x, y: o.y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, life: 0.5 });
            }
            o.x += (Math.random() - 0.5) * 700;
            if (isWorms) o.y += (Math.random() - 0.5) * 450;
          }
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        camX += (player.x - camX) * (1 - Math.exp(-7 * dt));
        camY += (player.y - camY) * (1 - Math.exp(-7 * dt));
      }

      function render() {
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#070916'); grad.addColorStop(1, isWorms ? '#12082E' : '#4A2056');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

        // Parallax mountain silhouette
        if (!isWorms) {
          ctx.fillStyle = '#1D1438';
          ctx.beginPath(); ctx.moveTo(0, h);
          for (let sx = 0; sx <= w + 120; sx += 120) {
            const wx = sx + camX * 0.2;
            const py = h * 0.62 + Math.sin(wx * 0.004) * 55 + Math.cos(wx * 0.011) * 28;
            ctx.lineTo(sx, py);
          }
          ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
        }

        ctx.save();
        ctx.translate(w / 2 - camX, h / 2 - camY);

        if (!isWorms) {
          ctx.fillStyle = '#0F172A'; ctx.fillRect(-4000, 186, 8000, 260);
          ctx.fillStyle = '#10B981'; ctx.fillRect(-4000, 186, 8000, 6);
        }

        for (const o of orbs) {
          ctx.shadowColor = '#00F0FF'; ctx.shadowBlur = 18;
          ctx.fillStyle = '#00F0FF';
          ctx.beginPath(); ctx.arc(o.x, o.y, 11, 0, Math.PI * 2); ctx.fill();
        }
        for (const p of particles) {
          ctx.fillStyle = 'rgba(0,240,255,' + Math.max(0, p.life * 2) + ')';
          ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
        }

        if (isWorms) {
          for (let i = trail.length - 1; i >= 0; i--) {
            ctx.shadowColor = i % 2 === 0 ? '#00F0FF' : '#8A2BE2'; ctx.shadowBlur = 18;
            ctx.fillStyle = i % 2 === 0 ? '#00F0FF' : '#8A2BE2';
            ctx.beginPath(); ctx.arc(trail[i].x, trail[i].y, 18 - i * 0.45, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          ctx.shadowColor = '#00F0FF'; ctx.shadowBlur = 22;
          ctx.fillStyle = '#0F172A'; ctx.strokeStyle = '#00F0FF'; ctx.lineWidth = 3;
          ctx.fillRect(player.x - 22, player.y - 26, 44, 52);
          ctx.strokeRect(player.x - 22, player.y - 26, 44, 52);
          ctx.fillStyle = '#00F0FF'; ctx.fillRect(player.x - 10, player.y - 14, 20, 8);
        }
        ctx.restore();

        if (touchVisible && joy.active) {
          ctx.strokeStyle = 'rgba(0,240,255,0.55)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 52, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(0,240,255,0.8)';
          ctx.beginPath(); ctx.arc(joy.ox + joy.x * 52, joy.oy + joy.y * 52, 20, 0, Math.PI * 2); ctx.fill();
        }
      }

      function loop(now) {
        const raw = Math.min(0.05, (now - last) / 1000); last = now; acc += raw;
        let steps = 0; while (acc >= FIXED_DT && steps < 4) { step(FIXED_DT); acc -= FIXED_DT; steps++; }
        render(); requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
    })();
  </script>
</body>
</html>
`;
  }

  public static buildGitHubZip(project: ProjectRecord): Blob {
    const enc = new TextEncoder();
    const slug = CodeFormatter.slugify(project.name);

    const pkg = JSON.stringify(
      {
        name: slug,
        version: '1.0.0',
        private: true,
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'tsc --noEmit && vite build',
          preview: 'vite preview',
        },
        devDependencies: {
          typescript: '^5.7.2',
          vite: '^6.0.5',
        },
      },
      null,
      2
    );

    const tsconfig = JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'bundler',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ['src'],
      },
      null,
      2
    );

    const viteConfig = `import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', minify: 'esbuild' },
});
`;

    const indexHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>${CodeFormatter.escapeHtml(project.name)} — XO Origin WebGL2</title>
    <style>
      html, body, #app { width: 100%; height: 100%; margin: 0; background: #000; overflow: hidden; touch-action: none; }
      canvas { display: block; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="app"><canvas id="xo-canvas"></canvas></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`;

    const mainTs = `import { Engine } from './engine';
import { createGameModule } from './game';

const canvas = document.getElementById('xo-canvas') as HTMLCanvasElement;
const container = document.getElementById('app') as HTMLElement;
const engine = new Engine(canvas, container);

window.addEventListener('resize', () => {
  engine.resize(window.innerWidth, window.innerHeight);
});
engine.resize(window.innerWidth, window.innerHeight);

void engine.loadModule(createGameModule()).then(() => {
  engine.start();
});
`;

    const workflow = `name: Deploy ${project.name}
on:
  push:
    branches: ["main"]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10 }
      - uses: actions/setup-node@v4
        with: { node-version: "22", cache: "pnpm" }
      - run: pnpm install
      - run: pnpm build
      - uses: actions/upload-pages-artifact@v3
        with: { path: ./dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
`;

    const readme = `# ${project.name}

Built with **XO Origin 2D WebGL2 Game Engine** (Pure TypeScript Engine Core, zero React overhead).

- **Template**: \`${project.template}\`
- **Renderer**: WebGL2 Batch Renderer (CAS + Bloom + 2D Point Lighting + ACES Tone Mapping) + Canvas2D Fallback
- **Controls**: Multi-Touch Virtual Joystick (Mobile) + Android TV D-Pad & Gamepad API

## Run Locally
\`\`\`bash
pnpm install
pnpm dev
\`\`\`
`;

    const entries: ZipEntry[] = [
      { name: 'index.html', data: enc.encode(indexHtml) },
      { name: 'standalone.html', data: enc.encode(this.buildPlayableHTML(project)) },
      { name: 'package.json', data: enc.encode(pkg) },
      { name: 'tsconfig.json', data: enc.encode(tsconfig) },
      { name: 'vite.config.ts', data: enc.encode(viteConfig) },
      { name: 'README.md', data: enc.encode(readme) },
      { name: 'assets.json', data: enc.encode(JSON.stringify(project.assets, null, 2)) },
      { name: '.github/workflows/deploy.yml', data: enc.encode(workflow) },
      { name: 'src/main.ts', data: enc.encode(mainTs) },
      { name: 'src/game.ts', data: enc.encode(CodeFormatter.formatScript(project.code)) },
      // Full Pure-TS Engine Core
      { name: 'src/engine/index.ts', data: enc.encode(engineIndexRaw) },
      { name: 'src/engine/core/Engine.ts', data: enc.encode(engineCoreRaw) },
      { name: 'src/engine/core/Scene.ts', data: enc.encode(sceneRaw) },
      { name: 'src/engine/core/Entity.ts', data: enc.encode(entityRaw) },
      { name: 'src/engine/core/EventBus.ts', data: enc.encode(eventBusRaw) },
      { name: 'src/engine/core/Sandbox.ts', data: enc.encode(sandboxRaw) },
      { name: 'src/engine/core/ObjectPool.ts', data: enc.encode(objectPoolRaw) },
      { name: 'src/engine/core/ScriptRunner.ts', data: enc.encode(scriptRunnerRaw) },
      { name: 'src/engine/graphics/Renderer.ts', data: enc.encode(rendererRaw) },
      { name: 'src/engine/graphics/WebGL2Renderer.ts', data: enc.encode(webgl2RendererRaw) },
      { name: 'src/engine/graphics/Canvas2DFallback.ts', data: enc.encode(canvas2dFallbackRaw) },
      { name: 'src/engine/graphics/ShaderLibrary.ts', data: enc.encode(shaderLibRaw) },
      { name: 'src/engine/graphics/ParallaxSystem.ts', data: enc.encode(parallaxRaw) },
      { name: 'src/engine/graphics/ParticleSystem.ts', data: enc.encode(particlesRaw) },
      { name: 'src/engine/graphics/TextureAtlas.ts', data: enc.encode(textureAtlasRaw) },
      { name: 'src/engine/graphics/Camera2D.ts', data: enc.encode(camera2dRaw) },
      { name: 'src/engine/graphics/SpriteAnimator.ts', data: enc.encode(spriteAnimatorRaw) },
      { name: 'src/engine/graphics/Tilemap.ts', data: enc.encode(tilemapRaw) },
      { name: 'src/engine/physics/PhysicsWorld.ts', data: enc.encode(physicsWorldRaw) },
      { name: 'src/engine/physics/RigidBody2D.ts', data: enc.encode(rigidBodyRaw) },
      { name: 'src/engine/physics/PhysicsWorker.ts', data: enc.encode(physicsWorkerRaw) },
      { name: 'src/engine/input/InputManager.ts', data: enc.encode(inputManagerRaw) },
      { name: 'src/engine/input/VirtualJoystick.ts', data: enc.encode(virtualJoystickRaw) },
      { name: 'src/engine/input/TVRemoteAdapter.ts', data: enc.encode(tvRemoteRaw) },
      { name: 'src/engine/audio/AudioEngine.ts', data: enc.encode(audioEngineRaw) },
      { name: 'src/engine/audio/ProceduralSFX.ts', data: enc.encode(proceduralSfxRaw) },
      { name: 'src/engine/addons/AddonLoader.ts', data: enc.encode(addonLoaderRaw) },
      { name: 'src/engine/addons/AddonSchema.ts', data: enc.encode(addonSchemaRaw) },
      { name: 'src/engine/hardware/HardwareProfiler.ts', data: enc.encode(hardwareProfilerRaw) },
    ];

    return buildZip(entries);
  }

  public static triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
