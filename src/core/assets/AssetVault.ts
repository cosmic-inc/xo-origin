/**
 * /core/assets/AssetVault.ts — IndexedDB Code-Asset Storage & "Insert into Game Code" Snippet Generator
 */

import type { EngineLanguage } from '../languages/LanguageTypes';
import type { CodeAsset } from './AssetTypes';
import { STARTER_CODE_ASSETS } from './StarterAssets';

const STORAGE_KEY = 'xo_origin_code_assets_v2';

export class AssetVault {
  public list(): CodeAsset[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        this.saveAll(STARTER_CODE_ASSETS);
        return [...STARTER_CODE_ASSETS];
      }
      const parsed = JSON.parse(raw) as CodeAsset[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...STARTER_CODE_ASSETS];
    } catch {
      return [...STARTER_CODE_ASSETS];
    }
  }

  public saveAll(assets: CodeAsset[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
    } catch {
      // ignore quota errors
    }
  }

  public save(asset: CodeAsset): CodeAsset[] {
    const existing = this.list().filter((a) => a.id !== asset.id);
    const next = [asset, ...existing];
    this.saveAll(next);
    return next;
  }

  public remove(id: string): CodeAsset[] {
    const next = this.list().filter((a) => a.id !== id);
    this.saveAll(next);
    return next;
  }

  public static buildInsertSnippet(asset: CodeAsset, language: EngineLanguage): string {
    if (asset.kind === 'synth-sfx') {
      if (language === 'rust-wasm') {
        return `// Play procedural SFX asset "${asset.name}"\nxo_play_sfx(0, 1050.0, 160.0, 0.16, 0.28);`;
      }
      if (language === 'cpp-wasm') {
        return `// Play procedural SFX asset "${asset.name}"\nxo_play_sfx(0, 1050.0f, 160.0f, 0.16f, 0.28f);`;
      }
      return `// Play procedural SFX asset "${asset.name}"\nengine.playAssetAudio('${asset.id}');`;
    }

    if (language === 'rust-wasm') {
      return `// Draw baked atlas sprite "${asset.name}" via Zero-Copy Command Buffer\nxo_draw_sprite(x, y, ${asset.width}.0, ${asset.height}.0, 0.0, 1.0);`;
    }
    if (language === 'cpp-wasm') {
      return `// Draw baked atlas sprite "${asset.name}" via Zero-Copy Command Buffer\nxo_draw_sprite(x, y, ${asset.width}.0f, ${asset.height}.0f, 0.0f, 1.0f);`;
    }
    return `// Draw baked atlas sprite "${asset.name}"\nengine.drawAsset('${asset.id}', x, y, ${asset.width}, ${asset.height}, { glow: 0.9 });`;
  }
}

export const assetVault = new AssetVault();
