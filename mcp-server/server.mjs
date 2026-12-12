#!/usr/bin/env node
/**
 * XO Origin MCP Server (Model Context Protocol JSON-RPC 2.0 over stdio)
 * Zero external dependencies — connects AI agents directly to XO Origin
 * to clarify requirements, scaffold WebGL2 games, verify builds, and push to GitHub.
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
    name: 'xo_architect_questions',
    description: 'Generate 3 clarifying questions for a user game idea before scaffolding.',
    inputSchema: {
      type: 'object',
      properties: {
        idea: { type: 'string', description: 'User game idea prompt' },
      },
      required: ['idea'],
    },
  },
  {
    name: 'xo_scaffold_game',
    description:
      'Scaffold a complete standalone XO Origin 2D WebGL2 + Android/TV APK game project on disk.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string', description: 'Absolute path for the new game project' },
        projectName: { type: 'string' },
        template: {
          type: 'string',
          enum: ['mountain-platformer', 'neon-worms', 'space-shooter', 'blank-canvas'],
        },
        language: {
          type: 'string',
          enum: ['ts-webgl2', 'js-webgl2', 'html5-canvas', 'rust-wasm'],
        },
      },
      required: ['targetDir', 'projectName'],
    },
  },
  {
    name: 'xo_write_game_script',
    description: 'Write or update src/game.ts (or src/game.js) in an XO Origin game project.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
        filename: { type: 'string', default: 'src/game.ts' },
        code: { type: 'string' },
      },
      required: ['targetDir', 'code'],
    },
  },
  {
    name: 'xo_verify_project',
    description: 'Verify TypeScript types and Vite build in a scaffolded game project.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
      },
      required: ['targetDir'],
    },
  },
  {
    name: 'xo_push_github',
    description:
      'Create a GitHub repo, push complete game source + deploy.yml + build-apk.yml, and enable GitHub Pages.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: { type: 'string' },
        repoName: { type: 'string' },
        isPrivate: { type: 'boolean', default: false },
      },
      required: ['targetDir', 'repoName'],
    },
  },
  {
    name: 'xo_list_hub_assets',
    description: 'Fetch live community sprites & SFX from cosmic-inc/xo-origin-hub.',
    inputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string', default: 'cosmic-inc/xo-origin-hub' },
      },
    },
  },
];

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function slugify(name) {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'xo-origin-game'
  );
}

function buildStarterGameCode(projectName, template, language) {
  const isJS = language === 'js-webgl2' || language === 'html5-canvas';
  const eSig = isJS ? 'engine' : 'engine: Engine';
  const dSig = isJS ? 'dt' : 'dt: number';
  const hdr = isJS ? '' : `import { Engine, createEntity, RigidBody2D } from './engine';\n\n`;
  const theme =
    template === 'space-shooter'
      ? 'deep-space'
      : template === 'neon-worms'
        ? 'neon-cyber'
        : 'sunset-mountains';

  return `${hdr}export function createGameModule() {
  return {
    id: '${slugify(projectName)}',
    name: ${JSON.stringify(projectName)},
    async onInit(${eSig}) {
      engine.parallax.setTheme(engine.renderer, '${theme}');
      engine.physics.gravity = ${template === 'mountain-platformer' ? 1150 : 0};
      engine.scene.add(
        createEntity({
          id: 'player',
          tag: 'player',
          x: 0,
          y: 80,
          width: 54,
          height: 54,
          glow: 1.0,
          tint: [0, 0.94, 1, 1],
          light: { radius: 0.35, intensity: 1.15, r: 0, g: 0.94, b: 1 },
          body: new RigidBody2D({ gravityScale: ${template === 'mountain-platformer' ? 1 : 0} }),
        })
      );
    },
    onUpdate(${eSig}, ${dSig}) {
      const move = engine.input.getMoveVector();
      const player = engine.scene.get('player');
      if (player?.body) {
        player.body.vx = move.x * 320;
        ${template === 'mountain-platformer' ? "if (engine.input.justPressed('A')) player.body.requestJump();\n        if (player.body.consumeJump(540)) engine.sfx.playJump();" : 'player.body.vy = move.y * 320;'}
        engine.camera.follow(player.x, player.y, dt);
      }
    }
  };
}
`;
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'xo_architect_questions': {
      const idea = String(args.idea || '2D Game');
      return {
        summary: `Clarifying questions for "${idea}"`,
        questions: [
          { id: 'template', prompt: 'Core gameplay style?', options: ['mountain-platformer', 'space-shooter', 'neon-worms', 'blank-canvas'] },
          { id: 'language', prompt: 'Preferred language?', options: ['ts-webgl2', 'js-webgl2', 'html5-canvas', 'rust-wasm'] },
          { id: 'target', prompt: 'Deploy target?', options: ['GitHub Pages + Android/TV APK', 'GitHub Pages Only'] },
        ],
      };
    }

    case 'xo_scaffold_game': {
      const targetDir = path.resolve(String(args.targetDir));
      const projectName = String(args.projectName || 'XO Origin Game');
      const template = String(args.template || 'mountain-platformer');
      const language = String(args.language || 'ts-webgl2');
      const slug = slugify(projectName);
      const isJS = language === 'js-webgl2' || language === 'html5-canvas';

      fs.mkdirSync(path.join(targetDir, 'src'), { recursive: true });
      fs.mkdirSync(path.join(targetDir, 'scripts'), { recursive: true });
      fs.mkdirSync(path.join(targetDir, '.github', 'workflows'), { recursive: true });

      copyDirRecursive(path.join(ROOT_DIR, 'src', 'engine'), path.join(targetDir, 'src', 'engine'));
      fs.copyFileSync(
        path.join(ROOT_DIR, 'scripts', 'patch-android-tv.mjs'),
        path.join(targetDir, 'scripts', 'patch-android-tv.mjs')
      );
      fs.copyFileSync(
        path.join(ROOT_DIR, '.github', 'workflows', 'deploy.yml'),
        path.join(targetDir, '.github', 'workflows', 'deploy.yml')
      );
      fs.copyFileSync(
        path.join(ROOT_DIR, '.github', 'workflows', 'build-apk.yml'),
        path.join(targetDir, '.github', 'workflows', 'build-apk.yml')
      );

      fs.writeFileSync(
        path.join(targetDir, 'capacitor.config.json'),
        JSON.stringify(
          {
            appId: `com.xoorigin.${slug.replace(/[^a-z0-9]/g, '') || 'game'}`,
            appName: projectName,
            webDir: 'dist',
            server: { androidScheme: 'https' },
            android: { allowMixedContent: true },
          },
          null,
          2
        )
      );

      fs.writeFileSync(
        path.join(targetDir, 'package.json'),
        JSON.stringify(
          {
            name: slug,
            version: '1.0.0',
            private: true,
            type: 'module',
            scripts: {
              dev: 'vite',
              build: isJS ? 'vite build' : 'tsc --noEmit && vite build',
              preview: 'vite preview',
            },
            devDependencies: { typescript: '^5.7.2', vite: '^6.0.5' },
          },
          null,
          2
        )
      );

      fs.writeFileSync(
        path.join(targetDir, 'tsconfig.json'),
        JSON.stringify(
          {
            compilerOptions: {
              target: 'ES2022',
              lib: ['ES2022', 'DOM', 'DOM.Iterable'],
              module: 'ESNext',
              moduleResolution: 'bundler',
              allowJs: true,
              strict: true,
              noEmit: true,
              skipLibCheck: true,
            },
            include: ['src'],
          },
          null,
          2
        )
      );

      fs.writeFileSync(
        path.join(targetDir, 'vite.config.ts'),
        `import { defineConfig } from 'vite';\nexport default defineConfig({ base: './', build: { target: 'es2022', minify: 'esbuild' } });\n`
      );

      fs.writeFileSync(
        path.join(targetDir, 'index.html'),
        `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/><title>${projectName}</title><style>html,body,#app{width:100%;height:100%;margin:0;background:#000;overflow:hidden;touch-action:none}canvas{display:block;width:100%;height:100%}</style></head><body><div id="app"><canvas id="xo-canvas"></canvas></div><script type="module" src="/src/main.ts"></script></body></html>`
      );

      fs.writeFileSync(
        path.join(targetDir, 'src', 'main.ts'),
        `import { Engine } from './engine';\nimport { createGameModule } from './${isJS ? 'game.js' : 'game'}';\nconst c = document.getElementById('xo-canvas') as HTMLCanvasElement;\nconst e = new Engine(c, document.getElementById('app')!);\nwindow.addEventListener('resize', () => e.resize(window.innerWidth, window.innerHeight));\ne.resize(window.innerWidth, window.innerHeight);\nvoid e.loadModule(createGameModule()).then(() => e.start());\n`
      );

      fs.writeFileSync(
        path.join(targetDir, isJS ? 'src/game.js' : 'src/game.ts'),
        buildStarterGameCode(projectName, template, language)
      );

      return { ok: true, targetDir, projectName, template, language };
    }

    case 'xo_write_game_script': {
      const targetDir = path.resolve(String(args.targetDir));
      const rel = String(args.filename || 'src/game.ts');
      const fullPath = path.join(targetDir, rel);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, String(args.code), 'utf8');
      return { ok: true, file: fullPath };
    }

    case 'xo_verify_project': {
      const targetDir = path.resolve(String(args.targetDir));
      const out = execSync('pnpm install && pnpm build', {
        cwd: targetDir,
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return { ok: true, output: out.slice(-1000) };
    }

    case 'xo_push_github': {
      const targetDir = path.resolve(String(args.targetDir));
      const repoName = slugify(String(args.repoName));
      const visFlag = args.isPrivate ? '--private' : '--public';
      execSync('git init -b main && git add . && git commit -m "feat: scaffold XO Origin game"', {
        cwd: targetDir,
        stdio: 'pipe',
      });
      const out = execSync(
        `gh repo create ${repoName} ${visFlag} --source=. --remote=origin --push`,
        { cwd: targetDir, encoding: 'utf8', stdio: 'pipe' }
      );
      return { ok: true, repoName, output: out };
    }

    case 'xo_list_hub_assets': {
      const repo = String(args.repo || 'cosmic-inc/xo-origin-hub');
      const res = await fetch(`https://raw.githubusercontent.com/${repo}/main/hub-registry.json`);
      const assets = res.ok ? await res.json() : [];
      return { ok: true, count: Array.isArray(assets) ? assets.length : 0, assets };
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
        serverInfo: { name: 'xo-origin-mcp', version: '1.0.0' },
      },
    };
  }

  if (method === 'notifications/initialized') {
    return null;
  }

  if (method === 'tools/list') {
    return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  }

  if (method === 'tools/call') {
    try {
      const data = await handleToolCall(params?.name, params?.arguments);
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      };
    }
  }

  if (id !== undefined) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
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
      const msg = JSON.parse(trimmed);
      const reply = await processRpcMessage(msg);
      if (reply) {
        process.stdout.write(`${JSON.stringify(reply)}\n`);
      }
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: err instanceof Error ? err.message : 'Parse error' },
        })}\n`
      );
    }
  });
}
