#!/usr/bin/env node
/**
 * XO Origin External MCP Server (Model Context Protocol JSON-RPC 2.0 over stdio)
 * Allows external AI coding tools to scaffold 6-Core projects (HTML/JS, Rust+Wasm, C+++Wasm),
 * write direct game scripts, verify builds, and push to PRIVATE GitHub repositories by default.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const TOOLS = [
  {
    name: 'xo_scaffold_game',
    description:
      'Scaffold a direct-coding XO Origin project (HTML/JS, Rust+Wasm, or C+++Wasm) with Android/TV APK & CI workflows.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
        projectName: { type: 'string' },
        language: { type: 'string', enum: ['html-js', 'rust-wasm', 'cpp-wasm'], default: 'html-js' },
      },
      required: ['targetDir', 'projectName'],
    },
  },
  {
    name: 'xo_write_game_script',
    description: 'Write or update the game source file in a scaffolded project.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
        filename: { type: 'string', default: 'src/game.js' },
        code: { type: 'string' },
      },
      required: ['targetDir', 'code'],
    },
  },
  {
    name: 'xo_verify_project',
    description: 'Verify TypeScript/Vite or clang++ wasm32 build in a project directory.',
    inputSchema: {
      type: 'object',
      properties: { targetDir: { type: 'string' } },
      required: ['targetDir'],
    },
  },
  {
    name: 'xo_push_github',
    description:
      'Create a GitHub repository (PRIVATE by default) and push full source code + CI workflows.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
        repoName: { type: 'string' },
        isPrivate: { type: 'boolean', default: true },
      },
      required: ['targetDir', 'repoName'],
    },
  },
];

function slugify(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'xo-game';
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'xo_scaffold_game': {
      const targetDir = path.resolve(String(args.targetDir));
      const projectName = String(args.projectName || 'XO Origin Game');
      const language = String(args.language || 'html-js');
      const slug = slugify(projectName);

      fs.mkdirSync(path.join(targetDir, 'src'), { recursive: true });
      fs.mkdirSync(path.join(targetDir, 'scripts'), { recursive: true });
      fs.mkdirSync(path.join(targetDir, '.github', 'workflows'), { recursive: true });

      copyDirRecursive(path.join(ROOT_DIR, 'src', 'core'), path.join(targetDir, 'src', 'core'));
      fs.copyFileSync(path.join(ROOT_DIR, 'scripts', 'patch-android-tv.mjs'), path.join(targetDir, 'scripts', 'patch-android-tv.mjs'));
      fs.copyFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'build-apk.yml'), path.join(targetDir, '.github', 'workflows', 'build-apk.yml'));

      fs.writeFileSync(
        path.join(targetDir, 'package.json'),
        JSON.stringify(
          {
            name: slug,
            version: '1.0.0',
            private: true,
            type: 'module',
            scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
            devDependencies: { vite: '^6.0.5', typescript: '^5.7.2' },
          },
          null,
          2
        )
      );

      if (language === 'rust-wasm') {
        fs.mkdirSync(path.join(targetDir, 'native-rust', 'src'), { recursive: true });
        fs.writeFileSync(
          path.join(targetDir, 'native-rust', 'Cargo.toml'),
          `[package]\nname = "${slug.replace(/-/g, '_')}"\nversion = "0.1.0"\nedition = "2021"\n\n[lib]\ncrate-type = ["cdylib"]\n`
        );
        fs.writeFileSync(
          path.join(targetDir, 'native-rust', 'src', 'lib.rs'),
          `#![no_std]\n#[no_mangle]\npub extern "C" fn xo_init() {}\n#[no_mangle]\npub extern "C" fn xo_update(_dt: f32) -> i32 { 1 }\n`
        );
      } else if (language === 'cpp-wasm') {
        fs.mkdirSync(path.join(targetDir, 'native-cpp', 'src'), { recursive: true });
        fs.writeFileSync(
          path.join(targetDir, 'native-cpp', 'src', 'game.cpp'),
          `#include <stdint.h>\nextern "C" { void xo_init() {} int32_t xo_update(float dt) { (void)dt; return 1; } }\n`
        );
      } else {
        fs.writeFileSync(
          path.join(targetDir, 'src', 'game.js'),
          `function onInit(engine) {}\nfunction onUpdate(engine, dt) {}\nfunction onRender(engine) {}\n`
        );
      }

      return { ok: true, targetDir, projectName, language };
    }

    case 'xo_write_game_script': {
      const targetDir = path.resolve(String(args.targetDir));
      const fullPath = path.join(targetDir, String(args.filename || 'src/game.js'));
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, String(args.code), 'utf8');
      return { ok: true, file: fullPath };
    }

    case 'xo_verify_project': {
      const targetDir = path.resolve(String(args.targetDir));
      const out = execSync('pnpm install && pnpm build', { cwd: targetDir, encoding: 'utf8', stdio: 'pipe' });
      return { ok: true, output: out.slice(-1000) };
    }

    case 'xo_push_github': {
      const targetDir = path.resolve(String(args.targetDir));
      const repoName = slugify(String(args.repoName));
      const isPrivate = args.isPrivate !== false; // Private by default
      const visFlag = isPrivate ? '--private' : '--public';
      execSync('git init -b main && git add . && git commit -m "feat: scaffold XO Origin game"', {
        cwd: targetDir,
        stdio: 'pipe',
      });
      const out = execSync(`gh repo create ${repoName} ${visFlag} --source=. --remote=origin --push`, {
        cwd: targetDir,
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return { ok: true, repoName, isPrivate, output: out };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function processRpcMessage(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'xo-origin-mcp', version: '2.0.0' },
      },
    };
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    try {
      const data = await handleToolCall(params?.name, params?.arguments);
      return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] } };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }] },
      };
    }
  }
  if (id !== undefined) {
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
  return null;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const reply = await processRpcMessage(JSON.parse(trimmed));
      if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: String(err) } })}\n`
      );
    }
  });
}
