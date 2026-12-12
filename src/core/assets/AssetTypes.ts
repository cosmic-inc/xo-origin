/**
 * /core/assets/AssetTypes.ts — 100% Code-Driven Procedural Asset Schema
 * ZERO external image uploads (PNG/JPG) — every asset is pure executable code.
 */

export type CodeAssetKind = 'sprite-script' | 'pixel-matrix' | 'shader-tex' | 'synth-sfx';

export interface CodeAsset {
  id: string;
  name: string;
  kind: CodeAssetKind;
  width: number;
  height: number;
  /** Pure JS/Matrix/Shader/Synth code defining the asset */
  code: string;
  tags: string[];
  createdAt: number;
}
