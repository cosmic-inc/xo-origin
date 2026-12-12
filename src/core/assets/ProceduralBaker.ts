/**
 * /core/assets/ProceduralBaker.ts — Compiles Code Assets & Auto-Bakes into GPU Texture Atlas
 * Supports:
 * 1. sprite-script: `(ctx, w, h) => { ... }` Canvas2D procedural vector/pixel drawing
 * 2. pixel-matrix: `{ palette: { '.': null, 'c': '#00F0FF' }, rows: ['...'] }`
 * 3. shader-tex: `(u, v, x, y, w, h) => [r, g, b, a]` per-pixel procedural shader baker
 */

import type { GraphicsDevice } from '../graphics/GraphicsDevice';
import type { AtlasRegion, TextureAtlasPacker } from '../graphics/TextureAtlasPacker';
import type { CodeAsset } from './AssetTypes';

export interface PixelMatrixSpec {
  palette: Record<string, string | null>;
  rows: string[];
}

export class ProceduralBaker {
  public static bakeAssetToCanvas(asset: CodeAsset): HTMLCanvasElement {
    const w = Math.max(8, Math.min(512, asset.width || 64));
    const h = Math.max(8, Math.min(512, asset.height || 64));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    if (asset.kind === 'sprite-script') {
      const fn = new Function('ctx', 'w', 'h', `"use strict";\n${asset.code}`) as (
        c: CanvasRenderingContext2D,
        width: number,
        height: number
      ) => void;
      fn(ctx, w, h);
      return canvas;
    }

    if (asset.kind === 'pixel-matrix') {
      const spec = new Function(`"use strict"; return (${asset.code});`)() as PixelMatrixSpec;
      const rows = spec.rows ?? [];
      const rowCount = Math.max(1, rows.length);
      const colCount = Math.max(1, rows[0]?.length ?? 1);
      const cellW = w / colCount;
      const cellH = h / rowCount;

      for (let ry = 0; ry < rowCount; ry++) {
        const line = rows[ry] ?? '';
        for (let cx = 0; cx < line.length; cx++) {
          const ch = line[cx]!;
          const color = spec.palette?.[ch];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(Math.floor(cx * cellW), Math.floor(ry * cellH), Math.ceil(cellW), Math.ceil(cellH));
        }
      }
      return canvas;
    }

    if (asset.kind === 'shader-tex') {
      const evalPixel = new Function('u', 'v', 'x', 'y', 'w', 'h', `"use strict";\n${asset.code}`) as (
        u: number,
        v: number,
        x: number,
        y: number,
        width: number,
        height: number
      ) => [number, number, number, number];

      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let y = 0; y < h; y++) {
        const v = y / Math.max(1, h - 1);
        for (let x = 0; x < w; x++) {
          const u = x / Math.max(1, w - 1);
          const rgba = evalPixel(u, v, x, y, w, h);
          const idx = (y * w + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round((rgba[0] ?? 0) * 255)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round((rgba[1] ?? 0) * 255)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((rgba[2] ?? 0) * 255)));
          data[idx + 3] = Math.max(0, Math.min(255, Math.round((rgba[3] ?? 1) * 255)));
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas;
    }

    return canvas;
  }

  public static bakeAndUpload(
    asset: CodeAsset,
    atlas: TextureAtlasPacker,
    device?: GraphicsDevice | null
  ): AtlasRegion | null {
    if (asset.kind === 'synth-sfx') return null;
    if (typeof document === 'undefined') return null;
    const canvas = this.bakeAssetToCanvas(asset);
    const region = atlas.pack(asset.id, canvas);
    if (device && atlas.consumeDirty()) {
      device.uploadAtlasCanvas(atlas.canvas);
    }
    return region;
  }

  public static renderPreviewDataUrl(asset: CodeAsset): string {
    if (asset.kind === 'synth-sfx' || typeof document === 'undefined') return '';
    return this.bakeAssetToCanvas(asset).toDataURL();
  }
}
