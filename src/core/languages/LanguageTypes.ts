/**
 * /core/languages/LanguageTypes.ts — Strictly 3 Supported Languages Only
 */

export type EngineLanguage = 'html-js' | 'rust-wasm' | 'cpp-wasm';

export interface LanguageMeta {
  id: EngineLanguage;
  label: string;
  shortLabel: string;
  fileExt: string;
  compilerLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  {
    id: 'html-js',
    label: 'HTML / JavaScript',
    shortLabel: 'HTML / JS',
    fileExt: 'js',
    compilerLabel: 'V8 / Sandbox JIT',
  },
  {
    id: 'rust-wasm',
    label: 'Rust + Wasm',
    shortLabel: 'Rust + Wasm',
    fileExt: 'rs',
    compilerLabel: 'wasm32-unknown-unknown',
  },
  {
    id: 'cpp-wasm',
    label: 'C++ + Wasm',
    shortLabel: 'C++ + Wasm',
    fileExt: 'cpp',
    compilerLabel: 'clang / emcc wasm32',
  },
];
