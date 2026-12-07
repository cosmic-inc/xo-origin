/**
 * SmartAssetImporter.ts — Open-Source Asset Fetcher + Smart Prefab Pipeline
 * - Searches Iconify Open-Source Vector API (CORS-friendly) for crisp game SVGs.
 * - Falls back seamlessly to high-detail ProceduralArtGen SVGs (NEVER plain circles!).
 * - Parses entity intent and automatically attaches Fuse Sparks / Aura particles,
 *   Procedural SFX, and interactive physics prefabs into the live Engine scene.
 */

import type { Engine } from '../engine/core/Engine';
import { createEntity, type Entity } from '../engine/core/Entity';
import { RigidBody2D } from '../engine/physics/RigidBody2D';
import type { AssetRecord } from '../hub/AssetSchema';
import { ProceduralArtGen } from './ProceduralArtGen';
import { SoundPromptGen } from './SoundPromptGen';

export interface ParsedAssetIntent {
  entity: string;
  category: 'weapon/hazard' | 'character' | 'collectible' | 'environment' | 'enemy';
  needsSFX: boolean;
  needsParticles: boolean;
  accentColor: string;
}

export class SmartAssetImporter {
  public static parseIntent(prompt: string): ParsedAssetIntent {
    const p = prompt.toLowerCase();
    const accentColor = ProceduralArtGen.extractAccentColor(prompt);

    if (p.includes('bomb') || p.includes('tnt') || p.includes('mine')) {
      return { entity: 'bomb', category: 'weapon/hazard', needsSFX: true, needsParticles: true, accentColor };
    }
    if (p.includes('dragon') || p.includes('boss') || p.includes('slime') || p.includes('enemy')) {
      return {
        entity: p.includes('dragon') ? 'dragon' : p.includes('slime') ? 'slime' : 'enemy',
        category: 'enemy',
        needsSFX: true,
        needsParticles: true,
        accentColor,
      };
    }
    if (p.includes('crystal') || p.includes('coin') || p.includes('orb') || p.includes('gem')) {
      return {
        entity: p.includes('coin') ? 'coin' : 'crystal',
        category: 'collectible',
        needsSFX: true,
        needsParticles: true,
        accentColor,
      };
    }
    if (p.includes('tree') || p.includes('mountain') || p.includes('crate')) {
      return { entity: p.includes('tree') ? 'tree' : 'crate', category: 'environment', needsSFX: false, needsParticles: false, accentColor };
    }

    return {
      entity: p.includes('ninja') ? 'ninja' : 'hero',
      category: 'character',
      needsSFX: true,
      needsParticles: true,
      accentColor,
    };
  }

  /**
   * Attempts to fetch a crisp vector SVG from the open-source Iconify API (game-icons / mdi),
   * and falls back to ProceduralArtGen high-detail layered SVG if offline or no match.
   */
  public static async fetchOrGenerateSvgDataUrl(prompt: string): Promise<{ dataUrl: string; source: 'iconify' | 'procedural' }> {
    const intent = this.parseIntent(prompt);
    const query = encodeURIComponent(intent.entity);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2800);
      const searchRes = await fetch(
        `https://api.iconify.design/search?query=${query}&prefixes=game-icons&limit=3`,
        { signal: controller.signal }
      );
      clearTimeout(timer);

      if (searchRes.ok) {
        const json = (await searchRes.json()) as { icons?: string[] };
        const iconName = json.icons?.[0];
        if (iconName && iconName.includes(':')) {
          const [prefix, name] = iconName.split(':');
          const svgRes = await fetch(
            `https://api.iconify.design/${prefix}/${name}.svg?color=${encodeURIComponent(intent.accentColor)}&width=128&height=128`
          );
          if (svgRes.ok) {
            const svgText = await svgRes.text();
            // Wrap open-source SVG with subtle dark badge backing for contrast
            const enhanced = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
              <defs>
                <radialGradient id="xoIconBg" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stop-color="${intent.accentColor}" stop-opacity="0.32"/>
                  <stop offset="100%" stop-color="#090D16" stop-opacity="0.92"/>
                </radialGradient>
              </defs>
              <circle cx="64" cy="64" r="58" fill="url(#xoIconBg)" stroke="${intent.accentColor}" stroke-width="3"/>
              <g transform="translate(16,16) scale(0.75)">${svgText.replace(/<svg[^>]*>|<\/svg>/gi, '')}</g>
            </svg>`;
            return {
              dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(enhanced)}`,
              source: 'iconify',
            };
          }
        }
      }
    } catch {
      // Offline or rate-limited -> fallback smoothly to ProceduralArtGen
    }

    return {
      dataUrl: ProceduralArtGen.generateSvgDataUrl(prompt, intent.accentColor),
      source: 'procedural',
    };
  }

  public static async createAssetRecord(prompt: string, author = 'Origin Architect'): Promise<AssetRecord> {
    const intent = this.parseIntent(prompt);
    const { dataUrl } = await this.fetchOrGenerateSvgDataUrl(prompt);
    const cleanName = prompt.trim().slice(0, 36) || `AI ${intent.entity}`;

    return {
      id: `asset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1),
      author,
      type: 'sprite',
      visibility: 'private',
      dataUrlOrJson: dataUrl,
      tags: [intent.entity, intent.category, 'ai-generated'],
      createdAt: Date.now(),
      glow: intent.needsParticles ? 0.85 : 0.25,
    };
  }

  /**
   * Full "Import a bomb" / "Spawn asset" pipeline into a live Engine instance:
   * Loads texture, creates physics entity, attaches fuse sparks / aura particles,
   * binds explosion/pickup SFX, and adds screen shake on detonation.
   */
  public static async spawnSmartPrefab(
    engine: Engine,
    prompt: string,
    x?: number,
    y?: number,
    overrideDataUrl?: string
  ): Promise<Entity> {
    const intent = this.parseIntent(prompt);
    const dataUrl = overrideDataUrl ?? ProceduralArtGen.generateSvgDataUrl(prompt, intent.accentColor);
    const texId = `smart_${intent.entity}_${Date.now()}`;
    await engine.renderer.loadTexture(texId, dataUrl, false, true);

    const spawnX = x ?? engine.camera.x + (Math.random() - 0.5) * 260;
    const spawnY = y ?? engine.camera.y - 120;

    if (intent.entity === 'bomb') {
      const bomb = createEntity({
        name: 'Smart Bomb',
        tag: 'bomb',
        x: spawnX,
        y: spawnY,
        width: 52,
        height: 52,
        textureId: texId,
        glow: 0.9,
        light: { radius: 0.22, intensity: 0.95, r: 1.0, g: 0.55, b: 0.15 },
        body: new RigidBody2D({ bounce: 0.45, gravityScale: 0.9, radius: 24 }),
        data: { fuseTimer: 2.6, exploded: false },
        onUpdate: (ent, dt) => {
          const timer = (ent.data.fuseTimer as number) - dt;
          ent.data.fuseTimer = timer;
          // Sparking fuse particle emitter at top-right of bomb
          if (Math.random() < 0.75) {
            engine.particles.emitFuseSparks(ent.x + ent.width * 0.78, ent.y + ent.height * 0.16);
          }
          if (timer <= 0 && !ent.data.exploded) {
            ent.data.exploded = true;
            engine.particles.emitExplosion(ent.x + ent.width * 0.5, ent.y + ent.height * 0.5);
            engine.sfx.playExplosion();
            engine.camera.shake(0.65);
            engine.events.emit('scene:message', { text: 'BOOM! Bomb detonated', tone: 'warn' });
            engine.scene.remove(ent.id);
          }
        },
        onCollision: (self, other) => {
          if (other.tag === 'player' && (self.data.fuseTimer as number) < 2.2 && !self.data.exploded) {
            self.data.fuseTimer = 0;
          }
        },
      });
      engine.scene.add(bomb);
      engine.sfx.playPowerup();
      return bomb;
    }

    if (intent.needsSFX) {
      engine.sfx.playSynth(SoundPromptGen.generate(prompt));
    }

    const ent = createEntity({
      name: intent.entity,
      tag: intent.category === 'collectible' ? 'orb' : intent.entity,
      x: spawnX,
      y: spawnY,
      width: intent.category === 'enemy' ? 76 : 54,
      height: intent.category === 'enemy' ? 76 : 54,
      textureId: texId,
      glow: intent.needsParticles ? 0.85 : 0.2,
      light: intent.needsParticles
        ? { radius: 0.24, intensity: 0.8, r: 0.0, g: 0.9, b: 1.0 }
        : undefined,
      body: new RigidBody2D({
        bounce: intent.category === 'collectible' ? 0.5 : 0.2,
        gravityScale: intent.category === 'collectible' ? 0.35 : 0.9,
        isTrigger: intent.category === 'collectible',
      }),
      onUpdate: (self, dt) => {
        if (intent.category === 'collectible') {
          self.y += Math.sin(performance.now() * 0.004) * 18 * dt;
        }
      },
    });
    engine.scene.add(ent);
    return ent;
  }
}
