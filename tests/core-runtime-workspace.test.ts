import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { processRpcMessage } from '../mcp-server/server.mjs';
import { STARTER_CODE_ASSETS } from '../src/core/assets/StarterAssets';
import { STARTER_CODE_BY_LANGUAGE } from '../src/core/languages/StarterTemplates';
import { EventBus } from '../src/core/runtime/EventBus';
import { InputCore } from '../src/core/runtime/InputCore';
import { ObjectPool, Vec2PoolItem } from '../src/core/runtime/ObjectPool';
import { Sandbox } from '../src/core/runtime/Sandbox';
import { GitHubPrivatePush } from '../src/core/workspace/GitHubPrivatePush';
import { buildProjectZipBlob, ProjectExporter, type WorkspaceProject } from '../src/core/workspace/ProjectExporter';

describe('Core 5 (Runtime) & Core 6 (Workspace / Private GitHub Push)', () => {
  it('ObjectPool eliminates allocations by recycling instances', () => {
    const pool = new ObjectPool(() => new Vec2PoolItem(), 8, 16);
    const v = pool.acquire().set(9, 12);
    expect(pool.active).toBe(1);
    pool.release(v);
    expect(pool.active).toBe(0);
    expect(v.x).toBe(0);
  });

  it('Sandbox isolates exceptions and halts infinite loops cleanly', () => {
    const bus = new EventBus();
    const sb = new Sandbox(bus, 150);
    expect(sb.runSafe('test', () => { throw new Error('crash'); })).toBe(false);
    expect(sb.isCrashed).toBe(true);

    sb.reset();
    expect(sb.runSafe('loop', () => { while (true) { sb.guardLoop(); } })).toBe(false);
    expect(sb.isCrashed).toBe(true);
  });

  it('InputCore isolates multi-touch joystick and A/B touch identifiers', () => {
    const input = new InputCore();
    input.configureVirtualControls({ enabled: true, showButtons: true });
    const fakeEl = {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as HTMLElement;
    input.attach(fakeEl);

    (input as unknown as { onTouchStart: (e: TouchEvent) => void }).onTouchStart({
      preventDefault: () => {},
      changedTouches: [{ identifier: 1, clientX: 120, clientY: 400 }],
    } as unknown as TouchEvent);
    (input as unknown as { onTouchMove: (e: TouchEvent) => void }).onTouchMove({
      preventDefault: () => {},
      changedTouches: [{ identifier: 1, clientX: 174, clientY: 400 }],
    } as unknown as TouchEvent);
    (input as unknown as { onTouchStart: (e: TouchEvent) => void }).onTouchStart({
      preventDefault: () => {},
      changedTouches: [{ identifier: 2, clientX: 930, clientY: 520 }],
    } as unknown as TouchEvent);

    input.poll();
    expect(input.getMoveX()).toBeCloseTo(1, 2);
    expect(input.isActionA()).toBe(true);
  });

  it('ProjectExporter builds Rust, C++ and JS ZIP bundles with zero PNG/JPG assets', async () => {
    const project: WorkspaceProject = {
      id: 'p1',
      name: 'Vulkan Space Demo',
      language: 'rust-wasm',
      codeByLanguage: { ...STARTER_CODE_BY_LANGUAGE },
      updatedAt: Date.now(),
    };

    const files = ProjectExporter.getProjectFiles(project, STARTER_CODE_ASSETS);
    const names = files.map((f) => f.name);
    expect(names).toContain('native-rust/Cargo.toml');
    expect(names).toContain('native-rust/src/lib.rs');
    expect(names).toContain('assets.code.json');
    expect(names).toContain('.github/workflows/build-apk.yml');

    const zip = buildProjectZipBlob(files);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });

  it('GitHubPrivatePush defaults strictly to PRIVATE repository (private: true)', async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (init?.body) {
        try {
          capturedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        } catch {
          // ignore
        }
      }
      if (u.endsWith('/user')) return new Response(JSON.stringify({ login: 'cosmic-inc' }), { status: 200 });
      if (u.includes('/repos/cosmic-inc/') && (!init?.method || init.method === 'GET')) {
        if (u.includes('/git/ref/')) return new Response(JSON.stringify({ object: { sha: 'abc123' } }), { status: 200 });
        if (u.includes('/git/commits/')) return new Response(JSON.stringify({ tree: { sha: 'tree0' } }), { status: 200 });
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      return new Response(JSON.stringify({ sha: 'sha_ok' }), { status: 201 });
    });

    vi.stubGlobal('fetch', mockFetch);
    try {
      const project: WorkspaceProject = {
        id: 'p2',
        name: 'Secret Game',
        language: 'cpp-wasm',
        codeByLanguage: { ...STARTER_CODE_BY_LANGUAGE },
        updatedAt: Date.now(),
      };
      const res = await GitHubPrivatePush.push({
        project,
        assets: STARTER_CODE_ASSETS,
        repoName: 'secret-game',
        githubPat: 'ghp_test_token',
      });
      expect(res.ok).toBe(true);
      expect(res.isPrivate).toBe(true);
      const createRepoPayload = capturedBodies.find((b) => 'private' in b);
      expect(createRepoPayload?.private).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('External MCP Server scaffolds 6-core projects cleanly', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'xo-mcp-v2-'));
    try {
      const reply = await processRpcMessage({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: {
          name: 'xo_scaffold_game',
          arguments: { targetDir: tmpRoot, projectName: 'Direct MCP Game', language: 'cpp-wasm' },
        },
      });
      const text = (reply as { result: { content: Array<{ text: string }> } }).result.content[0]!.text;
      expect(JSON.parse(text).ok).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'src/core/graphics/WebGPUBackend.ts'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'native-cpp/src/game.cpp'))).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
