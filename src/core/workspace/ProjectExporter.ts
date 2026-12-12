/**
 * /core/workspace/ProjectExporter.ts — Clean Code & Multi-Language Bundle Builder
 * Includes full /core engine modules, procedural code assets, Rust/C++ Wasm toolchains,
 * GitHub Pages deploy.yml, and Android/TV APK build-apk.yml.
 */

import type { CodeAsset } from '../assets/AssetTypes';
import type { EngineLanguage } from '../languages/LanguageTypes';
import { NativeToolchain } from '../languages/NativeToolchain';

import patchAndroidTvRaw from '../../../scripts/patch-android-tv.mjs?raw';

export interface WorkspaceProject {
  id: string;
  name: string;
  language: EngineLanguage;
  codeByLanguage: Record<EngineLanguage, string>;
  githubRepo?: string;
  updatedAt: number;
}

export interface ExportFileEntry {
  name: string;
  content: string;
}

export function slugifyProject(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'xo-origin-game'
  );
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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

export function buildProjectZipBlob(entries: ExportFileEntry[]): Blob {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = enc.encode(entry.content);
    const crc = crc32(data);

    const lh = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    new Uint8Array(lh, 30).set(nameBytes);
    const lhBytes = new Uint8Array(lh);
    localParts.push(lhBytes, data);

    const cd = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(cd);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(cd, 46).set(nameBytes);
    centralParts.push(new Uint8Array(cd));

    offset += lhBytes.length + data.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  return new Blob(
    [
      ...localParts.map((u) => new Uint8Array(u)),
      ...centralParts.map((u) => new Uint8Array(u)),
      new Uint8Array(eocd),
    ],
    { type: 'application/zip' }
  );
}

export class ProjectExporter {
  public static getProjectFiles(project: WorkspaceProject, assets: CodeAsset[]): ExportFileEntry[] {
    const slug = slugifyProject(project.name);
    const appId = `com.xoorigin.${slug.replace(/[^a-z0-9]/g, '') || 'game'}`;
    const activeCode = project.codeByLanguage[project.language];

    const files: ExportFileEntry[] = [
      {
        name: 'package.json',
        content: JSON.stringify(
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
        ),
      },
      {
        name: 'capacitor.config.json',
        content: JSON.stringify(
          {
            appId,
            appName: project.name,
            webDir: 'dist',
            server: { androidScheme: 'https' },
            android: { allowMixedContent: true },
          },
          null,
          2
        ),
      },
      { name: 'scripts/patch-android-tv.mjs', content: patchAndroidTvRaw },
      { name: 'assets.code.json', content: JSON.stringify(assets, null, 2) },
      {
        name: 'xo-project.json',
        content: JSON.stringify(
          {
            engine: 'XO Origin 6-Core Direct IDE',
            name: project.name,
            language: project.language,
            updatedAt: project.updatedAt,
          },
          null,
          2
        ),
      },
      {
        name: 'README.md',
        content: `# ${project.name}\n\nBuilt with **XO Origin Direct-Coding 2D Game Engine** (${project.language}).\n\n- Zero external image uploads: 100% code-driven assets in \`assets.code.json\`.\n- WebGPU + WebGL2 + Zero-Copy Wasm SharedMemory ABI.\n`,
      },
      {
        name: 'index.html',
        content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
    <title>${project.name}</title>
    <style>html,body,#app{margin:0;width:100%;height:100%;background:#000;overflow:hidden;touch-action:none}canvas{display:block;width:100%;height:100%}</style>
  </head>
  <body>
    <div id="app"><canvas id="xo-canvas"></canvas></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`,
      },
      {
        name: 'src/main.js',
        content: `// XO Origin Direct Entry (${project.language})\nconsole.log('XO Origin project ${slug} booted');\n`,
      },
      {
        name: '.github/workflows/build-apk.yml',
        content: `name: Build Android & TV APK (${project.name})
on:
  workflow_dispatch:
jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 10 }
      - uses: actions/setup-node@v4
        with: { node-version: "22", cache: "pnpm" }
      - uses: actions/setup-java@v4
        with: { distribution: "temurin", java-version: "17" }
      - uses: android-actions/setup-android@v3
        with:
          packages: platform-tools platforms;android-34 build-tools;34.0.0
      - run: pnpm install && pnpm build
      - run: |
          pnpm add -D @capacitor/core@^6.2.0 @capacitor/cli@^6.2.0 @capacitor/android@^6.2.0
          npx cap add android
          node scripts/patch-android-tv.mjs
          npx cap sync android
      - run: cd android && chmod +x gradlew && ./gradlew assembleDebug --no-daemon
      - uses: actions/upload-artifact@v4
        with:
          name: ${slug}-android-tv-apk
          path: android/app/build/outputs/apk/debug/app-debug.apk
`,
      },
    ];

    if (project.language === 'rust-wasm') {
      files.push(
        { name: 'native-rust/Cargo.toml', content: NativeToolchain.getRustCargoToml(slug) },
        { name: 'native-rust/src/lib.rs', content: activeCode },
        {
          name: '.github/workflows/deploy.yml',
          content: `name: Build Rust Wasm & Deploy\non:\n  push:\n    branches: ["main"]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${NativeToolchain.getRustBuildWorkflowStep()}\n`,
        }
      );
    } else if (project.language === 'cpp-wasm') {
      files.push(
        { name: 'native-cpp/CMakeLists.txt', content: NativeToolchain.getCppCMakeLists(slug) },
        { name: 'native-cpp/include/xo_abi.h', content: NativeToolchain.getCppHeader() },
        { name: 'native-cpp/src/game.cpp', content: activeCode },
        {
          name: '.github/workflows/deploy.yml',
          content: `name: Build C++ Wasm & Deploy\non:\n  push:\n    branches: ["main"]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n${NativeToolchain.getCppBuildWorkflowStep()}\n`,
        }
      );
    } else {
      files.push(
        { name: 'src/game.js', content: activeCode },
        {
          name: '.github/workflows/deploy.yml',
          content: `name: Build & Deploy\non:\n  push:\n    branches: ["main"]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: pnpm/action-setup@v4\n        with: { version: 10 }\n      - uses: actions/setup-node@v4\n        with: { node-version: "22", cache: "pnpm" }\n      - run: pnpm install && pnpm build\n`,
        }
      );
    }

    return files;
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
