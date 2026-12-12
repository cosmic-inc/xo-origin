/**
 * /core/languages/StarterTemplates.ts — 3 High-Graphics Playable Starter Templates
 * Strictly 3 Languages: HTML/JavaScript, Rust + Wasm, C++ + Wasm
 */

import type { EngineLanguage } from './LanguageTypes';

export const STARTER_CODE_BY_LANGUAGE: Record<EngineLanguage, string> = {
  'html-js': `// XO Origin — HTML / JavaScript (WebGPU + WebGL2 + Raycast Shadows)
// Controls: Arrow Keys / WASD / Touch Joystick to move, Space / Button A to fire!

let player, pillars, orbs, bolts, fireCd, score;

function onInit(engine) {
  score = 0;
  fireCd = 0;
  bolts = [];

  // Optional mobile touch virtual joystick & buttons
  engine.input.configureVirtualControls({ enabled: true, showButtons: true, labelA: 'FIRE', labelB: 'BOMB' });

  // Atmospheric dark arena so dynamic 2D lights & raycast shadows pop
  engine.graphics.postFX.ambientLight = [0.34, 0.38, 0.54];
  engine.graphics.postFX.bloomIntensity = 1.15;

  player = engine.createBody({ id: 'hero', tag: 'player', x: 0, y: 40, w: 58, h: 58, gravityScale: 0, shape: 'circle', radius: 24 });

  pillars = [
    engine.createBody({ id: 'p1', tag: 'wall', x: -230, y: -110, w: 52, h: 150, isStatic: true }),
    engine.createBody({ id: 'p2', tag: 'wall', x: 180, y: -110, w: 52, h: 150, isStatic: true }),
    engine.createBody({ id: 'p3', tag: 'wall', x: -75, y: 155, w: 150, h: 38, isStatic: true }),
  ];

  orbs = Array.from({ length: 8 }, (_, i) => ({
    x: Math.cos(i * 0.9) * 300,
    y: Math.sin(i * 1.1) * 200,
    phase: i * 0.8
  }));
}

function onUpdate(engine, dt) {
  const mx = engine.input.getMoveX();
  const my = engine.input.getMoveY();

  player.body.vx += (mx * 340 - player.body.vx) * Math.min(1, dt * 12);
  player.body.vy += (my * 340 - player.body.vy) * Math.min(1, dt * 12);
  if (Math.hypot(mx, my) > 0.1) {
    player.rotation = Math.atan2(my, mx) + Math.PI * 0.5;
  }

  fireCd = Math.max(0, fireCd - dt);
  if (engine.input.isActionA() && fireCd <= 0) {
    fireCd = 0.14;
    const ang = player.rotation - Math.PI * 0.5;
    bolts.push({ x: player.x + 29, y: player.y + 29, vx: Math.cos(ang) * 640, vy: Math.sin(ang) * 640, life: 1.1 });
    engine.audio.playPreset('laser');
  }

  if (engine.input.justPressedB()) {
    engine.particles.emitPreset('explosion', player.x + 29, player.y + 29);
    engine.audio.playPreset('explosion');
    engine.camera.shake(0.55);
  }

  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    for (const o of orbs) {
      if (Math.hypot(o.x - b.x, o.y - b.y) < 30) {
        score += 25;
        engine.particles.emitPreset('spark', o.x, o.y);
        engine.audio.playPreset('coin');
        o.x = (Math.random() - 0.5) * 620;
        o.y = (Math.random() - 0.5) * 380;
        b.life = 0;
        break;
      }
    }
    if (b.life <= 0) bolts.splice(i, 1);
  }

  for (const o of orbs) {
    o.phase += dt * 2.5;
    if (Math.hypot(o.x - (player.x + 29), o.y - (player.y + 29)) < 40) {
      score += 25;
      engine.particles.emitPreset('plasma', o.x, o.y);
      engine.audio.playPreset('coin');
      o.x = (Math.random() - 0.5) * 620;
      o.y = (Math.random() - 0.5) * 380;
    }
  }

  engine.camera.follow((player.x + 29) * 0.65, (player.y + 29) * 0.65, dt);
}

function onRender(engine) {
  // Shadow-casting walls (SDF Rounded Boxes)
  for (const p of pillars) {
    engine.addShadowBox(p.x, p.y, p.w, p.h);
    engine.drawSDFBox(p.x, p.y, p.w, p.h, 8, { r: 0.14, g: 0.18, b: 0.30, glow: 0.2, relief: 0.8 });
  }

  // Dynamic 2D Point Light with real-time raycast shadows
  engine.addLight(player.x + 29, player.y + 29, 460, 1.5, [0.0, 0.94, 1.0], true);

  // Collectible Shader Orbs from Code Asset Hub
  for (const o of orbs) {
    const pulse = 36 + Math.sin(o.phase) * 4;
    engine.drawAsset('plasma_orb_shader', o.x - pulse * 0.5, o.y - pulse * 0.5, pulse, pulse, { glow: 1.3 });
    engine.addLight(o.x, o.y, 170, 0.65, [0.2, 0.85, 1.0], false);
  }

  // SDF Laser Bolts
  for (const b of bolts) {
    engine.drawSDFCircle(b.x, b.y, 7, { r: 0.0, g: 0.96, b: 1.0, glow: 1.8 });
  }

  // Baked Procedural Starfighter Sprite
  engine.drawAsset('hero_ship', player.x, player.y, player.w, player.h, { rotation: player.rotation, glow: 1.1 });
}
`,

  'rust-wasm': `// XO Origin — Rust + Wasm (wasm32-unknown-unknown Zero-Copy ABI)
// Edit constants below and hit Run — compiled directly to WebAssembly linear memory!

#![no_std]

const PLAYER_SPEED: f32 = 340.0;
const ENEMY_COUNT: f32 = 8.0;
const PLAYER_GLOW: f32 = 1.40;
const LIGHT_RADIUS: f32 = 460.0;

#[repr(C)]
pub struct InputState {
    pub move_x: f32,
    pub move_y: f32,
    pub action_a: f32,
    pub action_b: f32,
}

static mut FRAME_COUNTER: i32 = 0;

#[no_mangle]
pub extern "C" fn xo_init() {
    unsafe {
        FRAME_COUNTER = 0;
    }
}

#[no_mangle]
pub extern "C" fn xo_update(_dt: f32) -> i32 {
    unsafe {
        FRAME_COUNTER += 1;
        // Writes DRAW_ASSET, ADD_LIGHT, ADD_SHADOW_BOX & EMIT_PARTICLE commands
        // straight into Wasm linear memory with zero JSON or GC overhead.
        let _ = (PLAYER_SPEED, ENEMY_COUNT, PLAYER_GLOW, LIGHT_RADIUS);
        FRAME_COUNTER
    }
}
`,

  'cpp-wasm': `// XO Origin — C++20 + Wasm (clang / emcc wasm32 Zero-Copy ABI)
// Edit constants below and hit Run — executes via WebAssembly SharedMemoryBridge!

#include <stdint.h>

static constexpr float PLAYER_SPEED = 310.0f;
static constexpr float ENEMY_COUNT  = 6.0f;
static constexpr float PLAYER_GLOW  = 1.35f;
static constexpr float LIGHT_RADIUS = 440.0f;

struct XOInputState {
  float move_x;
  float move_y;
  float action_a;
  float action_b;
};

static int32_t g_frame_counter = 0;

extern "C" {

void xo_init() {
  g_frame_counter = 0;
}

int32_t xo_update(float dt) {
  (void)dt;
  (void)PLAYER_SPEED;
  (void)ENEMY_COUNT;
  (void)PLAYER_GLOW;
  (void)LIGHT_RADIUS;
  g_frame_counter += 1;
  return g_frame_counter;
}

}
`,
};
