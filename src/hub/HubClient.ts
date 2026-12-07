/**
 * HubClient.ts — GitHub-Backed Public Community Textures & Assets Hub
 * - Fetches live `hub-registry.json` from GitHub Raw URL (`owner/repo`).
 * - Provides curated high-detail starter community assets when offline or repo has no registry yet.
 * - Publishes new assets directly via GitHub REST API (`PUT /repos/{owner}/{repo}/contents/...`)
 *   when a Personal Access Token (PAT) is configured, or generates ready-to-PR JSON.
 */

import { ProceduralArtGen } from '../ai/ProceduralArtGen';
import type { AssetRecord } from './AssetSchema';

export class HubClient {
  public async fetchPublicAssets(repoSlug: string): Promise<{ assets: AssetRecord[]; source: 'github' | 'starter' }> {
    const cleanSlug = repoSlug.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    if (cleanSlug.includes('/')) {
      const rawUrl = `https://raw.githubusercontent.com/${cleanSlug}/main/hub-registry.json`;
      try {
        const res = await fetch(rawUrl, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as AssetRecord[] | { assets: AssetRecord[] };
          const list = Array.isArray(data) ? data : data.assets;
          if (Array.isArray(list) && list.length > 0) {
            return { assets: list, source: 'github' };
          }
        }
      } catch {
        // Fallback cleanly to starter community hub
      }
    }

    return { assets: this.getStarterCommunityAssets(), source: 'starter' };
  }

  public async publishAssetToGitHub(
    repoSlug: string,
    pat: string,
    asset: AssetRecord
  ): Promise<{ ok: boolean; message: string; url?: string }> {
    const cleanSlug = repoSlug.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    if (!cleanSlug.includes('/')) {
      return { ok: false, message: 'Configure a valid GitHub repo (owner/repo) in Profile settings.' };
    }
    if (!pat.trim()) {
      return { ok: false, message: 'No GitHub PAT configured. Use "Copy Asset JSON" to submit via PR.' };
    }

    const publicAsset: AssetRecord = { ...asset, visibility: 'public' };
    const registryPath = 'hub-registry.json';
    const apiBase = `https://api.github.com/repos/${cleanSlug}/contents/${registryPath}`;

    try {
      let existingList: AssetRecord[] = [];
      let sha: string | undefined;

      const getRes = await fetch(apiBase, {
        headers: {
          Authorization: `Bearer ${pat.trim()}`,
          Accept: 'application/vnd.github+json',
        },
      });

      if (getRes.ok) {
        const fileData = (await getRes.json()) as { content: string; sha: string };
        sha = fileData.sha;
        const decoded = decodeURIComponent(escape(atob(fileData.content.replace(/\n/g, ''))));
        const parsed = JSON.parse(decoded) as AssetRecord[] | { assets: AssetRecord[] };
        existingList = Array.isArray(parsed) ? parsed : (parsed.assets ?? []);
      }

      const updated = [publicAsset, ...existingList.filter((a) => a.id !== publicAsset.id)];
      const contentStr = JSON.stringify(updated, null, 2);
      const base64Content = btoa(unescape(encodeURIComponent(contentStr)));

      const putRes = await fetch(apiBase, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${pat.trim()}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `hub: add ${publicAsset.name} (${publicAsset.type})`,
          content: base64Content,
          ...(sha ? { sha } : {}),
        }),
      });

      if (!putRes.ok) {
        const errText = await putRes.text();
        return { ok: false, message: `GitHub API error (${putRes.status}): ${errText.slice(0, 120)}` };
      }

      const out = (await putRes.json()) as { content?: { html_url?: string } };
      return {
        ok: true,
        message: `Published "${publicAsset.name}" to ${cleanSlug}!`,
        url: out.content?.html_url,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error publishing to GitHub.',
      };
    }
  }

  public getStarterCommunityAssets(): AssetRecord[] {
    const now = Date.now();
    return [
      {
        id: 'hub_cyber_bomb',
        name: 'Plasma Fuse Bomb',
        author: 'cosmic-inc',
        type: 'sprite',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('bomb'),
        tags: ['bomb', 'weapon', 'hazard', 'glow'],
        createdAt: now - 3600_000,
        glow: 0.9,
      },
      {
        id: 'hub_neon_ninja',
        name: 'Cyber Neon Ninja',
        author: 'cosmic-inc',
        type: 'sprite',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('ninja'),
        tags: ['hero', 'ninja', 'player', 'cyber'],
        createdAt: now - 7200_000,
        glow: 0.85,
      },
      {
        id: 'hub_dragon_boss',
        name: 'Obsidian Void Dragon',
        author: 'cosmic-inc',
        type: 'sprite',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('dragon'),
        tags: ['dragon', 'boss', 'enemy', 'glow'],
        createdAt: now - 10800_000,
        glow: 1.1,
      },
      {
        id: 'hub_energy_crystal',
        name: 'Aether Cyan Crystal',
        author: 'cosmic-inc',
        type: 'sprite',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('crystal'),
        tags: ['crystal', 'orb', 'collectible', 'loot'],
        createdAt: now - 14400_000,
        glow: 1.2,
      },
      {
        id: 'hub_slime_mob',
        name: 'Toxic Plasma Slime',
        author: 'cosmic-inc',
        type: 'sprite',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('slime'),
        tags: ['slime', 'enemy', 'mob'],
        createdAt: now - 18000_000,
        glow: 0.7,
      },
      {
        id: 'hub_pine_tree',
        name: 'Alpine Frost Pine',
        author: 'cosmic-inc',
        type: 'texture',
        visibility: 'public',
        dataUrlOrJson: ProceduralArtGen.generateSvgDataUrl('tree'),
        tags: ['tree', 'nature', 'mountain', 'prop'],
        createdAt: now - 21600_000,
        glow: 0.15,
      },
      {
        id: 'hub_explosion_sfx',
        name: 'Sub-Bass Explosion SFX',
        author: 'cosmic-inc',
        type: 'sfx',
        visibility: 'public',
        dataUrlOrJson: JSON.stringify({
          name: 'Sub-Bass Explosion',
          wave: 'sine',
          startFreq: 165,
          endFreq: 26,
          duration: 0.65,
          gain: 0.55,
          noise: 0.9,
          filterFreq: 1400,
        }),
        tags: ['bomb', 'explosion', 'sfx', 'audio'],
        createdAt: now - 25200_000,
      },
    ];
  }
}

export const hubClient = new HubClient();
