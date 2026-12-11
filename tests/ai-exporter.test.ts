import { describe, expect, it } from 'vitest';
import { AIProvider } from '../src/ai/AIProvider';
import { ProceduralArtGen } from '../src/ai/ProceduralArtGen';
import { SmartAssetImporter } from '../src/ai/SmartAssetImporter';
import { SoundPromptGen } from '../src/ai/SoundPromptGen';
import { ProjectExporter } from '../src/exporter/ProjectExporter';
import type { ProjectRecord } from '../src/hub/AssetSchema';

describe('AI Pipeline & Project Exporter', () => {
  it('AIProvider localSmartFallback interprets common studio commands accurately', () => {
    const ai = new AIProvider();
    const bomb = ai.localSmartFallback('Spawn 3 bombs');
    expect(bomb.actions).toContainEqual({ type: 'spawn_prefab', prompt: 'bomb', count: 3 });

    const mtn = ai.localSmartFallback('Add mountains in background');
    expect(mtn.actions).toContainEqual({ type: 'set_parallax', theme: 'sunset-mountains' });

    const worms = ai.localSmartFallback('Switch to worms mode');
    expect(worms.actions).toContainEqual({ type: 'switch_mode', template: 'neon-worms' });
  });

  it('ProceduralArtGen builds multi-stop layered vector SVGs (anti-slop)', () => {
    for (const prompt of ['bomb', 'dragon boss', 'cyber ninja', 'aether crystal', 'toxic slime']) {
      const svg = ProceduralArtGen.generateSvg(prompt);
      expect(svg).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg.length).toBeGreaterThan(350);
    }
  });

  it('SoundPromptGen maps text prompts to WebAudio SynthParams JSON', () => {
    const boom = SoundPromptGen.generate('bomb explosion');
    expect(boom.noise).toBeGreaterThan(0.5);
    expect(boom.endFreq).toBeLessThan(boom.startFreq);

    const jump = SoundPromptGen.generate('jump boost');
    expect(jump.endFreq).toBeGreaterThan(jump.startFreq);
  });

  it('SmartAssetImporter parses entity intent cleanly', () => {
    const intent = SmartAssetImporter.parseIntent('Import a glowing red bomb');
    expect(intent.entity).toBe('bomb');
    expect(intent.needsSFX).toBe(true);
    expect(intent.needsParticles).toBe(true);
    expect(intent.accentColor).toBe('#FF3B5C');
  });

  it('ProjectExporter builds offline HTML5 and full-core pure-TS GitHub ZIP', async () => {
    const project: ProjectRecord = {
      id: 'proj_test',
      name: 'Cyber Quest',
      language: 'ts-webgl2',
      template: 'mountain-platformer',
      code: 'export function createGameModule() { return { id: "cq", name: "CQ", onInit() {} }; }',
      assets: [],
      createdAt: 1,
      updatedAt: 1,
    };

    const html = ProjectExporter.buildPlayableHTML(project);
    expect(html).toContain('<canvas id="game">');
    expect(html).toContain('Cyber Quest');

    const zipBlob = ProjectExporter.buildGitHubZip(project);
    const bytes = new Uint8Array(await zipBlob.arrayBuffer());
    expect(bytes[0]).toBe(0x50); // 'P'
    expect(bytes[1]).toBe(0x4b); // 'K'

    const zipText = new TextDecoder().decode(bytes);
    expect(zipText).toContain('src/engine/core/Engine.ts');
    expect(zipText).toContain('src/engine/graphics/WebGL2Renderer.ts');
    expect(zipText).toContain('src/game.ts');
    expect(zipText).toContain('.github/workflows/deploy.yml');
  });
});
