import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AudioSynthBank } from '../src/core/assets/AudioSynthBank';
import { AssetVault } from '../src/core/assets/AssetVault';
import { STARTER_CODE_ASSETS } from '../src/core/assets/StarterAssets';
import { buildSandboxedHtmlSrcDoc, isHtmlDocument } from '../src/core/languages/HtmlDocumentDetector';
import { JSSandboxRunner } from '../src/core/languages/JSSandboxRunner';
import { SUPPORTED_LANGUAGES } from '../src/core/languages/LanguageTypes';
import { CmdOpcode, SharedMemoryBridge } from '../src/core/languages/SharedMemoryBridge';
import { STARTER_CODE_BY_LANGUAGE } from '../src/core/languages/StarterTemplates';
import { WasmRuntimeLoader } from '../src/core/languages/WasmRuntimeLoader';
import { EventBus } from '../src/core/runtime/EventBus';
import { Sandbox } from '../src/core/runtime/Sandbox';

describe('Core 3 (Code Assets) & Core 4 (3 Languages + Zero-Copy Wasm ABI)', () => {
  it('Strictly supports only 3 languages: html-js, rust-wasm, cpp-wasm', () => {
    expect(SUPPORTED_LANGUAGES.map((l) => l.id)).toEqual(['html-js', 'rust-wasm', 'cpp-wasm']);
  });

  it('Starter assets are 100% code-driven (zero PNG/JPG) and generate valid per-language snippets', () => {
    expect(STARTER_CODE_ASSETS.length).toBeGreaterThanOrEqual(5);
    for (const asset of STARTER_CODE_ASSETS) {
      expect(asset.code).not.toContain('.png');
      expect(asset.code).not.toContain('.jpg');
      if (asset.kind === 'synth-sfx') {
        const spec = AudioSynthBank.parseSynthAsset(asset);
        expect(spec.duration).toBeGreaterThan(0);
      }
    }

    const ship = STARTER_CODE_ASSETS[0]!;
    expect(AssetVault.buildInsertSnippet(ship, 'html-js')).toContain('engine.drawAsset');
    expect(AssetVault.buildInsertSnippet(ship, 'rust-wasm')).toContain('xo_draw_sprite');
    expect(AssetVault.buildInsertSnippet(ship, 'cpp-wasm')).toContain('xo_draw_sprite');
  });

  it('SharedMemoryBridge writes and reads commands directly in WebAssembly.Memory without JSON', () => {
    const mem = new WebAssembly.Memory({ initial: 4 });
    const bridge = new SharedMemoryBridge(mem);
    bridge.writeInputState(0.5, -0.8, true, false, true, false, 1280, 720, 1.25, 75);
    expect(bridge.inputView[0]).toBeCloseTo(0.5, 4);
    expect(bridge.inputView[1]).toBeCloseTo(-0.8, 4);
    expect(bridge.inputView[2]).toBe(1);

    bridge.pushCommand(CmdOpcode.DRAW_SDF_CIRCLE, 100, 200, 24, 0, 0, 0, 0, 1, 1, 1, 1.5);
    expect(bridge.cmdCount).toBe(1);
    expect(bridge.cmdView[0]).toBe(CmdOpcode.DRAW_SDF_CIRCLE);
    expect(bridge.cmdView[1]).toBe(100);
  });

  it('HtmlDocumentDetector routes full HTML5 games to iframe srcdoc and keeps pure JS in Sandbox', () => {
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Test</title></head>
<body><canvas id="c"></canvas><script>console.log('hi');</script></body>
</html>`;

    expect(isHtmlDocument(fullHtml)).toBe(true);
    expect(isHtmlDocument('<canvas id="g"></canvas>')).toBe(true);
    expect(isHtmlDocument('<style>body{margin:0}</style>')).toBe(true);
    expect(isHtmlDocument(STARTER_CODE_BY_LANGUAGE['html-js'])).toBe(false);

    const srcDoc = buildSandboxedHtmlSrcDoc(fullHtml);
    expect(srcDoc).toContain('lang="en"');
    expect(srcDoc).toContain('charset="UTF-8"');
    expect(srcDoc).not.toContain('300">');
    expect(srcDoc).toContain('__xoIframeBridge');
    expect(srcDoc).toContain('touch-action:none!important');
  });

  it('JSSandboxRunner compiles starter HTML/JS code safely with loop protection', () => {
    const bus = new EventBus();
    const sb = new Sandbox(bus, 200);
    const hooks = JSSandboxRunner.compile(STARTER_CODE_BY_LANGUAGE['html-js'], sb);
    expect(hooks).not.toBeNull();
    expect(typeof hooks?.onInit).toBe('function');
    expect(typeof hooks?.onUpdate).toBe('function');
    expect(typeof hooks?.onRender).toBe('function');
  });

  it('WasmRuntimeLoader instantiates real WebAssembly modules for Rust+Wasm and C+++Wasm and catches syntax errors with line numbers', async () => {
    const bus = new EventBus();
    const sb = new Sandbox(bus, 200);

    // Valid Rust+Wasm
    const rustHandle = await WasmRuntimeLoader.instantiate('rust-wasm', STARTER_CODE_BY_LANGUAGE['rust-wasm'], sb);
    expect(rustHandle).not.toBeNull();
    const rustCmds = rustHandle!.step(1 / 60, 0.1, 1);
    expect(rustCmds).toBeGreaterThan(3);

    // Valid C+++Wasm
    const cppHandle = await WasmRuntimeLoader.instantiate('cpp-wasm', STARTER_CODE_BY_LANGUAGE['cpp-wasm'], sb);
    expect(cppHandle).not.toBeNull();
    const cppCmds = cppHandle!.step(1 / 60, 0.1, 1);
    expect(cppCmds).toBeGreaterThan(3);

    // Broken Rust syntax reports exact line diagnostic
    const badRes = WasmRuntimeLoader.compile('rust-wasm', 'pub extern "C" fn xo_init() {\n  let x = 1;\n');
    expect(badRes.ok).toBe(false);
    expect(badRes.diagnostics.length).toBeGreaterThan(0);
    expect(badRes.diagnostics[0]!.line).toBe(1);
  });

  it('Real clang++ wasm32 toolchain compiles the C++ starter template into a valid .wasm binary', () => {
    let hasWasmLd = false;
    try {
      execSync('which clang++ && which wasm-ld', { stdio: 'pipe' });
      hasWasmLd = true;
    } catch {
      hasWasmLd = false;
    }
    if (!hasWasmLd) return;

    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'xo-cpp-wasm-'));
    const srcPath = path.join(tmp, 'game.cpp');
    const outPath = path.join(tmp, 'game.wasm');
    try {
      fs.writeFileSync(srcPath, STARTER_CODE_BY_LANGUAGE['cpp-wasm'], 'utf8');
      execSync(
        `clang++ --target=wasm32 -O3 -std=c++20 -nostdlib -Wl,--no-entry -Wl,--export-all -o "${outPath}" "${srcPath}"`,
        { stdio: 'pipe' }
      );
      const bytes = fs.readFileSync(outPath);
      // Verify WebAssembly magic header \0asm
      expect(bytes[0]).toBe(0x00);
      expect(bytes[1]).toBe(0x61);
      expect(bytes[2]).toBe(0x73);
      expect(bytes[3]).toBe(0x6d);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 15000);
});
