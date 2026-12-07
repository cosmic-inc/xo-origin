/**
 * AIProvider.ts — Pluggable AI Studio Adapter
 * Supports:
 * 1. Gemini API (via user API key in Profile Settings)
 * 2. Custom / Anti-Gravity Endpoint
 * 3. 100% Offline Smart Local Fallback (works immediately with zero API keys!)
 */

import type { StudioSettings } from '../hub/AssetSchema';

export interface AIActionPlan {
  reply: string;
  actions: Array<
    | { type: 'set_parallax'; theme: 'sunset-mountains' | 'neon-cyber' | 'dark-forest' | 'deep-space' }
    | { type: 'spawn_prefab'; prompt: string; count: number }
    | { type: 'glow_player'; color: [number, number, number]; intensity: number }
    | { type: 'add_sfx'; prompt: string }
    | { type: 'switch_mode'; template: 'mountain-platformer' | 'neon-worms' }
    | { type: 'set_gravity'; gravity: number }
    | { type: 'set_ambient'; rgb: [number, number, number] }
  >;
}

export class AIProvider {
  public async interpretCommand(command: string, settings: StudioSettings): Promise<AIActionPlan> {
    if (settings.aiProvider === 'gemini' && settings.geminiApiKey.trim()) {
      const remote = await this.tryGemini(command, settings.geminiApiKey.trim());
      if (remote) return remote;
    }

    if (settings.aiProvider === 'custom' && settings.customEndpointUrl.trim()) {
      const remote = await this.tryCustomEndpoint(
        command,
        settings.customEndpointUrl.trim(),
        settings.customApiKey.trim()
      );
      if (remote) return remote;
    }

    return this.localSmartFallback(command);
  }

  private async tryGemini(command: string, apiKey: string): Promise<AIActionPlan | null> {
    const sysPrompt = `You are the XO Origin 2D Game Engine AI Assistant. Return ONLY valid JSON matching:
    {"reply":"short message","actions":[...]}.
    Allowed action objects:
    - {"type":"set_parallax","theme":"sunset-mountains"|"neon-cyber"|"dark-forest"|"deep-space"}
    - {"type":"spawn_prefab","prompt":"bomb"|"dragon"|"crystal"|"slime"|"ninja","count":1..10}
    - {"type":"glow_player","color":[r,g,b],"intensity":0.5..2.0}
    - {"type":"add_sfx","prompt":"string"}
    - {"type":"switch_mode","template":"mountain-platformer"|"neon-worms"}
    - {"type":"set_gravity","gravity":200..1800}
    - {"type":"set_ambient","rgb":[r,g,b]}`;

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${sysPrompt}\n\nUser command: ${command}` }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      const parsed = JSON.parse(text) as AIActionPlan;
      if (parsed && Array.isArray(parsed.actions)) return parsed;
      return null;
    } catch {
      return null;
    }
  }

  private async tryCustomEndpoint(
    command: string,
    url: string,
    apiKey: string
  ): Promise<AIActionPlan | null> {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({ prompt: command, engine: 'xo-origin' }),
      });
      if (!res.ok) return null;
      const parsed = (await res.json()) as AIActionPlan;
      if (parsed && Array.isArray(parsed.actions)) return parsed;
      return null;
    } catch {
      return null;
    }
  }

  /**
   * 100% Offline Smart Local Intent Engine
   */
  public localSmartFallback(command: string): AIActionPlan {
    const p = command.toLowerCase();
    const actions: AIActionPlan['actions'] = [];
    const notes: string[] = [];

    const countMatch = p.match(/\b(\d+)\b/);
    const count = countMatch?.[1] ? Math.min(12, Math.max(1, Number.parseInt(countMatch[1], 10))) : 1;

    if (p.includes('worm')) {
      actions.push({ type: 'switch_mode', template: 'neon-worms' });
      notes.push('Switched scene to Neon Worms Arena');
    } else if (p.includes('platformer')) {
      actions.push({ type: 'switch_mode', template: 'mountain-platformer' });
      notes.push('Switched scene to Mountain Platformer');
    }

    if (p.includes('mountain') || p.includes('sunset')) {
      actions.push({ type: 'set_parallax', theme: 'sunset-mountains' });
      notes.push('Applied 4-layer Sunset Mountains parallax');
    } else if (p.includes('cyber') || p.includes('city') || p.includes('neon background')) {
      actions.push({ type: 'set_parallax', theme: 'neon-cyber' });
      notes.push('Applied Neon Cyber City parallax');
    } else if (p.includes('forest') || p.includes('dark')) {
      actions.push({ type: 'set_parallax', theme: 'dark-forest' });
      notes.push('Applied Dark Pine Forest parallax');
    } else if (p.includes('space') || p.includes('galaxy') || p.includes('stars')) {
      actions.push({ type: 'set_parallax', theme: 'deep-space' });
      notes.push('Applied Deep Space Nebula parallax');
    }

    if (p.includes('bomb') || p.includes('tnt') || p.includes('explos')) {
      actions.push({ type: 'spawn_prefab', prompt: 'bomb', count });
      notes.push(`Spawned ${count} Smart Bomb(s) with fuse sparks & explosion SFX`);
    } else if (p.includes('dragon') || p.includes('boss')) {
      actions.push({ type: 'spawn_prefab', prompt: 'dragon', count });
      notes.push(`Spawned ${count} Obsidian Void Dragon(s)`);
    } else if (p.includes('slime') || p.includes('enemy')) {
      actions.push({ type: 'spawn_prefab', prompt: 'slime', count });
      notes.push(`Spawned ${count} Toxic Plasma Slime(s)`);
    } else if (p.includes('crystal') || p.includes('gem') || p.includes('orb')) {
      actions.push({ type: 'spawn_prefab', prompt: 'crystal', count });
      notes.push(`Spawned ${count} Glowing Crystal(s)`);
    } else if (p.includes('ninja') || p.includes('hero')) {
      actions.push({ type: 'spawn_prefab', prompt: 'ninja', count });
      notes.push(`Spawned ${count} Cyber Ninja(s)`);
    } else if (p.includes('import') || p.includes('spawn') || p.includes('add ')) {
      if (!p.includes('sound') && !p.includes('sfx') && !p.includes('glow') && !p.includes('mountain')) {
        actions.push({ type: 'spawn_prefab', prompt: command, count });
        notes.push(`Imported "${command}" via Smart Asset Pipeline`);
      }
    }

    if (p.includes('glow')) {
      let color: [number, number, number] = [0.0, 0.94, 1.0];
      if (p.includes('violet') || p.includes('purple')) color = [0.65, 0.25, 1.0];
      else if (p.includes('red') || p.includes('fire')) color = [1.0, 0.25, 0.35];
      else if (p.includes('green') || p.includes('neon')) color = [0.1, 1.0, 0.55];
      else if (p.includes('gold') || p.includes('yellow')) color = [1.0, 0.85, 0.2];
      actions.push({ type: 'glow_player', color, intensity: 1.5 });
      notes.push('Boosted player neon bloom & dynamic point light');
    }

    if (p.includes('sound') || p.includes('sfx') || p.includes('jump') || p.includes('laser')) {
      actions.push({ type: 'add_sfx', prompt: command });
      notes.push('Synthesized WebAudio SFX');
    }

    if (p.includes('low gravity') || p.includes('moon')) {
      actions.push({ type: 'set_gravity', gravity: 420 });
      notes.push('Set low lunar gravity (420)');
    } else if (p.includes('normal gravity')) {
      actions.push({ type: 'set_gravity', gravity: 1150 });
      notes.push('Restored standard gravity (1150)');
    }

    if (actions.length === 0) {
      actions.push({ type: 'spawn_prefab', prompt: command, count: 1 });
      notes.push(`Generated procedural asset for "${command}"`);
    }

    return {
      reply: notes.join(' • '),
      actions,
    };
  }
}

export const aiProvider = new AIProvider();
