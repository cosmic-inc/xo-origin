import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AIProvider } from '../src/ai/AIProvider';
import { CodeGenerator } from '../src/ai/CodeGenerator';
import { ProjectExporter } from '../src/exporter/ProjectExporter';
import type { ProjectRecord } from '../src/hub/AssetSchema';
import { patchAppBuildGradle, patchManifestXml } from '../scripts/patch-android-tv.mjs';
import { processRpcMessage } from '../mcp-server/server.mjs';

describe('APK Pipeline, Multi-Language Export & Stdio MCP Server', () => {
  it('patchManifestXml & patchAppBuildGradle configure Phone + Android TV Leanback cleanly', () => {
    const sampleXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="Game">
        <activity android:name=".MainActivity">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

    const patchedXml = patchManifestXml(sampleXml);
    expect(patchedXml).toContain('android.software.leanback');
    expect(patchedXml).toContain('android.hardware.touchscreen');
    expect(patchedXml).toContain('LEANBACK_LAUNCHER');
    expect(patchedXml).toContain('android:hardwareAccelerated="true"');
    expect(patchedXml).toContain('android:screenOrientation="sensorLandscape"');

    const sampleGradle = `android {\n    defaultConfig {\n        applicationId "com.xoorigin.game"\n    }\n}`;
    const patchedGradle = patchAppBuildGradle(sampleGradle);
    expect(patchedGradle).toContain('abiFilters "armeabi-v7a", "arm64-v8a", "x86_64"');
  });

  it('ProjectExporter includes APK workflow, Capacitor config, and multi-language files', () => {
    const rustProj: ProjectRecord = {
      id: 'rust_1',
      name: 'Nova Blaster',
      language: 'rust-wasm',
      template: 'space-shooter',
      code: CodeGenerator.generateStarterCode('Nova Blaster', 'space-shooter', 'ts-webgl2'),
      assets: [],
      createdAt: 1,
      updatedAt: 1,
    };

    const files = ProjectExporter.getProjectFileEntries(rustProj);
    const names = files.map((f) => f.name);
    expect(names).toContain('.github/workflows/build-apk.yml');
    expect(names).toContain('.github/workflows/deploy.yml');
    expect(names).toContain('capacitor.config.json');
    expect(names).toContain('scripts/patch-android-tv.mjs');
    expect(names).toContain('rust-core/Cargo.toml');
    expect(names).toContain('rust-core/src/lib.rs');

    const jsProj: ProjectRecord = {
      ...rustProj,
      language: 'js-webgl2',
      code: CodeGenerator.generateStarterCode('Nova Blaster', 'space-shooter', 'js-webgl2'),
    };
    const jsNames = ProjectExporter.getProjectFileEntries(jsProj).map((f) => f.name);
    expect(jsNames).toContain('src/game.js');
  });

  it('AIProvider generates clarifying architect questions for game ideas', () => {
    const ai = new AIProvider();
    const res = ai.generateClarifyingQuestions('Build a neon space shooter');
    expect(res.defaults.template).toBe('space-shooter');
    expect(res.questions).toHaveLength(3);
  });

  it('MCP stdio server handles initialize, tools/list, and xo_scaffold_game cleanly', async () => {
    const initReply = await processRpcMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect((initReply as { result: { serverInfo: { name: string } } }).result.serverInfo.name).toBe('xo-origin-mcp');

    const listReply = await processRpcMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const tools = (listReply as { result: { tools: Array<{ name: string }> } }).result.tools;
    expect(tools.some((t) => t.name === 'xo_scaffold_game')).toBe(true);
    expect(tools.some((t) => t.name === 'xo_push_github')).toBe(true);

    const tmpRoot = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'xo-mcp-test-'));
    try {
      const scaffoldReply = await processRpcMessage({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'xo_scaffold_game',
          arguments: {
            targetDir: tmpRoot,
            projectName: 'MCP Test Game',
            template: 'space-shooter',
            language: 'ts-webgl2',
          },
        },
      });
      const text = (scaffoldReply as { result: { content: Array<{ text: string }> } }).result.content[0]!.text;
      expect(JSON.parse(text).ok).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'src/engine/core/Engine.ts'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, '.github/workflows/build-apk.yml'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'scripts/patch-android-tv.mjs'))).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
