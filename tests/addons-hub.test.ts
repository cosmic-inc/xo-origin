import { describe, expect, it } from 'vitest';
import { AddonLoader } from '../src/engine/addons/AddonLoader';
import { validateVanillaPack } from '../src/engine/addons/AddonSchema';
import { HubClient } from '../src/hub/HubClient';

describe('Vanilla Packs & Textures Hub', () => {
  it('validateVanillaPack rejects invalid payloads and accepts valid packs', () => {
    expect(validateVanillaPack(null).valid).toBe(false);
    expect(validateVanillaPack({ format: 'wrong' }).valid).toBe(false);
    expect(
      validateVanillaPack({
        format: 'xo-vanilla-pack',
        version: '1.0.0',
        id: 'cyber-pack',
        name: 'Cyber Pack',
        author: 'cosmic-inc',
      }).valid
    ).toBe(true);
  });

  it('AddonLoader installs valid JSON packs', async () => {
    const loader = new AddonLoader();
    const res = await loader.installFromJson(
      JSON.stringify({
        format: 'xo-vanilla-pack',
        version: '1.0.0',
        id: 'forest-pack',
        name: 'Dark Forest Pack',
        author: 'cosmic-inc',
        parallaxTheme: 'dark-forest',
      })
    );
    expect(res.ok).toBe(true);
    expect(loader.getInstalledPacks()).toHaveLength(1);
  });

  it('HubClient provides starter community assets with valid data URLs or SFX JSON', () => {
    const hub = new HubClient();
    const assets = hub.getStarterCommunityAssets();
    expect(assets.length).toBeGreaterThanOrEqual(6);
    const bomb = assets.find((a) => a.tags.includes('bomb'));
    expect(bomb).toBeDefined();
    expect(bomb!.dataUrlOrJson.startsWith('data:image/svg+xml')).toBe(true);
  });
});
