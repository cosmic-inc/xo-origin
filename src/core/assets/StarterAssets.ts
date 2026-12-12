/**
 * /core/assets/StarterAssets.ts — Built-In 100% Code-Driven Procedural Assets
 */

import type { CodeAsset } from './AssetTypes';

export const STARTER_CODE_ASSETS: CodeAsset[] = [
  {
    id: 'hero_ship',
    name: 'Cyber Starfighter (Sprite Script)',
    kind: 'sprite-script',
    width: 96,
    height: 96,
    tags: ['player', 'ship', 'vector'],
    createdAt: 1700000000000,
    code: `// Procedural Canvas2D Vector Sprite
const g = ctx.createLinearGradient(0, 8, 0, h - 8);
g.addColorStop(0, '#E0F2FE');
g.addColorStop(0.45, '#00F0FF');
g.addColorStop(1, '#6D28D9');
ctx.fillStyle = g;
ctx.beginPath();
ctx.moveTo(w * 0.5, 8);
ctx.lineTo(w - 10, h - 16);
ctx.lineTo(w * 0.5, h - 28);
ctx.lineTo(10, h - 16);
ctx.closePath();
ctx.fill();
ctx.strokeStyle = '#FFFFFF';
ctx.lineWidth = 3;
ctx.stroke();
// Cockpit core
ctx.fillStyle = '#090D16';
ctx.beginPath();
ctx.ellipse(w * 0.5, h * 0.48, 10, 18, 0, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#00F0FF';
ctx.beginPath();
ctx.arc(w * 0.5, h * 0.45, 5, 0, Math.PI * 2);
ctx.fill();`,
  },
  {
    id: 'plasma_bomb',
    name: 'Plasma Fuse Bomb (Sprite Script)',
    kind: 'sprite-script',
    width: 96,
    height: 96,
    tags: ['bomb', 'hazard', 'glow'],
    createdAt: 1700000001000,
    code: `// Procedural Fuse Bomb
ctx.strokeStyle = '#D2A679';
ctx.lineWidth = 5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(w * 0.52, 26);
ctx.quadraticCurveTo(w * 0.68, 8, w * 0.8, 16);
ctx.stroke();
const body = ctx.createRadialGradient(w * 0.4, h * 0.46, 4, w * 0.5, h * 0.58, 34);
body.addColorStop(0, '#64748B');
body.addColorStop(0.5, '#1E293B');
body.addColorStop(1, '#090D16');
ctx.fillStyle = body;
ctx.beginPath();
ctx.arc(w * 0.5, h * 0.6, 32, 0, Math.PI * 2);
ctx.fill();
ctx.strokeStyle = '#FF3B5C';
ctx.lineWidth = 3;
ctx.stroke();
// Spark
const sp = ctx.createRadialGradient(w * 0.8, 16, 1, w * 0.8, 16, 12);
sp.addColorStop(0, '#FFFFFF');
sp.addColorStop(0.5, '#FACC15');
sp.addColorStop(1, 'rgba(255,69,0,0)');
ctx.fillStyle = sp;
ctx.beginPath();
ctx.arc(w * 0.8, 16, 12, 0, Math.PI * 2);
ctx.fill();`,
  },
  {
    id: 'pixel_slime',
    name: 'Cyber Slime (Pixel Matrix)',
    kind: 'pixel-matrix',
    width: 64,
    height: 64,
    tags: ['enemy', 'pixel', 'slime'],
    createdAt: 1700000002000,
    code: `{
  palette: {
    '.': null,
    'o': '#064E3B',
    'g': '#10F598',
    'h': '#A7F3D0',
    'e': '#020617',
    'w': '#FFFFFF'
  },
  rows: [
    '....oooooo....',
    '..oohgggggoo..',
    '.ohgggggggggo.',
    '.oggggggggggo.',
    'oggeeggggeeggo',
    'oggewggggegggo',
    'oggggggggggggo',
    'ogggeeeeeegggo',
    '.oggggggggggo.',
    '..oooooooooo..'
  ]
}`,
  },
  {
    id: 'plasma_orb_shader',
    name: 'Aether Energy Orb (Shader Tex)',
    kind: 'shader-tex',
    width: 64,
    height: 64,
    tags: ['shader', 'orb', 'collectible'],
    createdAt: 1700000003000,
    code: `// Procedural Per-Pixel Shader Texture (returns [r, g, b, a])
const dx = u - 0.5;
const dy = v - 0.5;
const d = Math.hypot(dx, dy) * 2.0;
if (d > 1.0) return [0, 0, 0, 0];
const wave = 0.5 + 0.5 * Math.sin(u * 14.0 + v * 10.0);
const core = Math.pow(1.0 - d, 1.5);
return [0.1 + core * 0.9, 0.75 * core + wave * 0.25, 1.0, Math.min(1.0, (1.0 - d) * 2.4)];`,
  },
  {
    id: 'sfx_laser',
    name: 'Plasma Laser (Synth SFX)',
    kind: 'synth-sfx',
    width: 64,
    height: 64,
    tags: ['sfx', 'laser', 'audio'],
    createdAt: 1700000004000,
    code: `{
  wave: 'sawtooth',
  startFreq: 1050,
  endFreq: 160,
  duration: 0.16,
  gain: 0.26,
  pan: 0,
  noise: 0.08
}`,
  },
  {
    id: 'sfx_explosion',
    name: 'Sub-Bass Explosion (Synth SFX)',
    kind: 'synth-sfx',
    width: 64,
    height: 64,
    tags: ['sfx', 'explosion', 'audio'],
    createdAt: 1700000005000,
    code: `{
  wave: 'sine',
  startFreq: 165,
  endFreq: 24,
  duration: 0.65,
  gain: 0.52,
  pan: 0,
  noise: 0.9,
  filterFreq: 1350
}`,
  },
];
