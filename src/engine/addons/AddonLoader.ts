/**
 * AddonLoader.ts — Vanilla Pack / JSON + Extension Loader
 * Safely extends the engine with custom skins, parallax themes, physics presets,
 * sound packs, and prefabs without touching core engine code.
 */

import type { Engine } from '../core/Engine';
import { createEntity } from '../core/Entity';
import { RigidBody2D } from '../physics/RigidBody2D';
import { validateVanillaPack, type VanillaPack, type VanillaPackPrefab } from './AddonSchema';

export class AddonLoader {
  private installedPacks = new Map<string, VanillaPack>();
  private registeredPrefabs = new Map<string, VanillaPackPrefab>();

  public getInstalledPacks(): VanillaPack[] {
    return Array.from(this.installedPacks.values());
  }

  public getPrefabs(): VanillaPackPrefab[] {
    return Array.from(this.registeredPrefabs.values());
  }

  public async installFromJson(jsonText: string, engine?: Engine): Promise<{ ok: boolean; pack?: VanillaPack; error?: string }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax in Vanilla Pack.' };
    }

    const result = validateVanillaPack(parsed);
    if (!result.valid || !result.pack) {
      return { ok: false, error: result.error ?? 'Pack validation failed.' };
    }

    const pack = result.pack;
    this.installedPacks.set(pack.id, pack);

    if (pack.prefabs) {
      for (const prefab of pack.prefabs) {
        this.registeredPrefabs.set(prefab.id, prefab);
      }
    }

    if (engine) {
      await this.applyToEngine(pack, engine);
    }

    return { ok: true, pack };
  }

  public async applyToEngine(pack: VanillaPack, engine: Engine): Promise<void> {
    if (pack.parallaxTheme) {
      engine.parallax.setTheme(engine.renderer, pack.parallaxTheme);
    }

    if (pack.physicsPreset?.gravity !== undefined) {
      engine.physics.gravity = pack.physicsPreset.gravity;
    }

    if (pack.skins) {
      for (const skin of pack.skins) {
        const texId = `addon_skin_${skin.id}`;
        await engine.renderer.loadTexture(texId, skin.svgOrDataUrl, false, true);
        for (const ent of engine.scene.getByTag(skin.targetTag)) {
          ent.textureId = texId;
          if (skin.glow !== undefined) ent.glow = skin.glow;
        }
      }
    }

    if (pack.prefabs) {
      for (const prefab of pack.prefabs) {
        const texId = `addon_prefab_${prefab.id}`;
        await engine.renderer.loadTexture(texId, prefab.svgOrDataUrl, false, true);
        this.registeredPrefabs.set(prefab.id, prefab);
      }
    }

    engine.events.emit('scene:message', {
      text: `Vanilla Pack "${pack.name}" applied`,
      tone: 'success',
    });
  }

  public spawnPrefab(prefabId: string, x: number, y: number, engine: Engine): boolean {
    const prefab = this.registeredPrefabs.get(prefabId);
    if (!prefab) return false;
    const ent = createEntity({
      name: prefab.name,
      tag: prefab.tag,
      x,
      y,
      width: prefab.width,
      height: prefab.height,
      textureId: `addon_prefab_${prefab.id}`,
      glow: prefab.glow ?? 0.4,
      body: new RigidBody2D({
        bounce: prefab.bounce ?? 0.2,
        gravityScale: prefab.gravityScale ?? 1.0,
      }),
    });
    engine.scene.add(ent);
    return true;
  }
}
