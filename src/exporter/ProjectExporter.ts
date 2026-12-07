/**
 * ProjectExporter.ts — Clean Code & Standalone HTML5 / GitHub ZIP Exporter
 * - Option A: Single-File Playable HTML5 (100% offline, mobile touch + TV D-Pad included)
 * - Option B: Clean GitHub Project ZIP (pure-TS zero-dep ZIP builder with deploy.yml)
 */

import type { ProjectRecord } from '../hub/AssetSchema';
import { CodeFormatter } from './CodeFormatter';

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

    // Local file header (30 bytes + name)
    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Store (no compression)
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

    // Central directory header (46 bytes + name)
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
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <title>${safeTitle} — XO Origin Standalone</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; font-family: Inter, system-ui, sans-serif; color: #fff; touch-action: none; }
    canvas { display: block; width: 100%; height: 100%; }
    .hud { position: fixed; top: 14px; left: 16px; padding: 8px 14px; border-radius: 999px; background: rgba(15,18,28,0.72); border: 1px solid rgba(255,255,255,0.12); backdrop-filter: blur(12px); font-size: 13px; display: flex; gap: 14px; align-items: center; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #00F0FF; box-shadow: 0 0 10px #00F0FF; }
  </style>
</head>
<body>
  <canvas id="game"></canvas>
  <div class="hud"><span class="dot"></span><strong>${safeTitle}</strong><span id="score">Score: 0</span></div>
  <script>
    (() => {
      const canvas = document.getElementById('game');
      const ctx = canvas.getContext('2d');
      const scoreEl = document.getElementById('score');
      let w = 0, h = 0;
      const resize = () => { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; };
      window.addEventListener('resize', resize); resize();

      const keys = new Set();
      let joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
      let btnA = false;
      window.addEventListener('keydown', e => { keys.add(e.code); if (e.code === 'Space' || e.code === 'Enter') btnA = true; });
      window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space' || e.code === 'Enter') btnA = false; });
      canvas.addEventListener('touchstart', e => {
        e.preventDefault();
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
      let score = 0;
      const player = { x: 0, y: 0, vx: 0, vy: 0, grounded: false };
      const trail = Array.from({ length: 18 }, () => ({ x: 0, y: 0 }));
      const orbs = Array.from({ length: 14 }, (_, i) => ({
        x: Math.cos(i * 1.4) * 320 + (i - 7) * 90,
        y: isWorms ? Math.sin(i * 1.7) * 260 : -40 - (i % 3) * 85
      }));

      let last = performance.now();
      function tick(now) {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        let mx = joy.x + (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
        let my = joy.y + (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);

        if (isWorms) {
          const spd = btnA ? 340 : 210;
          player.vx = mx * spd; player.vy = my * spd;
          player.x += player.vx * dt; player.y += player.vy * dt;
          trail[0].x += (player.x - trail[0].x) * 0.35;
          trail[0].y += (player.y - trail[0].y) * 0.35;
          for (let i = 1; i < trail.length; i++) {
            trail[i].x += (trail[i - 1].x - trail[i].x) * 0.35;
            trail[i].y += (trail[i - 1].y - trail[i].y) * 0.35;
          }
        } else {
          player.vx = mx * 300;
          player.vy += 1100 * dt;
          if ((btnA || my < -0.5) && player.grounded) { player.vy = -520; player.grounded = false; }
          player.x += player.vx * dt; player.y += player.vy * dt;
          if (player.y > 140) { player.y = 140; player.vy = 0; player.grounded = true; }
        }

        for (const o of orbs) {
          if (Math.hypot(o.x - player.x, o.y - player.y) < 36) {
            score += 10;
            scoreEl.textContent = 'Score: ' + score;
            o.x += (Math.random() - 0.5) * 600;
            if (isWorms) o.y += (Math.random() - 0.5) * 400;
          }
        }

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#070916'); grad.addColorStop(1, isWorms ? '#100826' : '#3A1D4D');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(w / 2 - player.x, h / 2 - player.y);

        if (!isWorms) {
          ctx.fillStyle = '#111827'; ctx.fillRect(-3000, 166, 6000, 200);
          ctx.fillStyle = '#00F0FF'; ctx.fillRect(-3000, 166, 6000, 4);
        }

        for (const o of orbs) {
          ctx.shadowColor = '#00F0FF'; ctx.shadowBlur = 16;
          ctx.fillStyle = '#00F0FF';
          ctx.beginPath(); ctx.arc(o.x, o.y, 10, 0, Math.PI * 2); ctx.fill();
        }

        if (isWorms) {
          for (let i = trail.length - 1; i >= 0; i--) {
            ctx.shadowColor = i % 2 === 0 ? '#00F0FF' : '#8A2BE2'; ctx.shadowBlur = 18;
            ctx.fillStyle = i % 2 === 0 ? '#00F0FF' : '#8A2BE2';
            ctx.beginPath(); ctx.arc(trail[i].x, trail[i].y, 18 - i * 0.45, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          ctx.shadowColor = '#00F0FF'; ctx.shadowBlur = 20;
          ctx.fillStyle = '#0F172A'; ctx.strokeStyle = '#00F0FF'; ctx.lineWidth = 3;
          ctx.fillRect(player.x - 20, player.y - 26, 40, 52);
          ctx.strokeRect(player.x - 20, player.y - 26, 40, 52);
        }
        ctx.restore();

        if (joy.active) {
          ctx.strokeStyle = 'rgba(0,240,255,0.5)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 52, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(0,240,255,0.75)';
          ctx.beginPath(); ctx.arc(joy.ox + joy.x * 52, joy.oy + joy.y * 52, 20, 0, Math.PI * 2); ctx.fill();
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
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
          build: 'tsc && vite build',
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

    const readme = `# ${project.name}\n\nGenerated with **XO Origin 2D Game Engine & Studio**.\n\n- Template: \`${project.template}\`\n- Language: \`${project.language}\`\n\n## Run Locally\n\`\`\`bash\npnpm install\npnpm dev\n\`\`\`\n`;

    const entries: ZipEntry[] = [
      { name: 'index.html', data: enc.encode(this.buildPlayableHTML(project)) },
      { name: 'src/game.ts', data: enc.encode(CodeFormatter.formatScript(project.code)) },
      { name: 'assets.json', data: enc.encode(JSON.stringify(project.assets, null, 2)) },
      { name: 'package.json', data: enc.encode(pkg) },
      { name: 'README.md', data: enc.encode(readme) },
      { name: '.github/workflows/deploy.yml', data: enc.encode(workflow) },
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
