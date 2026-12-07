/**
 * AddonSchema.ts — Validation Schema for Safe Vanilla Packs / .xopack Extensions
 */

import type { ParallaxTheme } from '../graphics/ParallaxSystem';
import type { SynthParams } from '../audio/ProceduralSFX';

export interface VanillaPackSkin {
  id: string;
  name: string;
  targetTag: string;
  svgOrDataUrl: string;
  glow?: number;
}

export interface VanillaPackPrefab {
  id: string;
  name: string;
  tag: string;
  width: number;
  height: number;
  svgOrDataUrl: string;
  glow?: number;
  bounce?: number;
  gravityScale?: number;
}

export interface VanillaPack {
  format: 'xo-vanilla-pack';
  version: string;
  id: string;
  name: string;
  author: string;
  description?: string;
  parallaxTheme?: ParallaxTheme;
  physicsPreset?: {
    gravity?: number;
    playerSpeed?: number;
    jumpForce?: number;
  };
  skins?: VanillaPackSkin[];
  prefabs?: VanillaPackPrefab[];
  sounds?: Record<string, SynthParams>;
}

export function validateVanillaPack(raw: unknown): { valid: boolean; pack?: VanillaPack; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Pack must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'xo-vanilla-pack') {
    return { valid: false, error: 'Missing or invalid "format": expected "xo-vanilla-pack".' };
  }
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') {
    return { valid: false, error: 'Pack must contain string "id" and "name" fields.' };
  }
  if (obj.skins && !Array.isArray(obj.skins)) {
    return { valid: false, error: '"skins" must be an array.' };
  }
  if (obj.prefabs && !Array.isArray(obj.prefabs)) {
    return { valid: false, error: '"prefabs" must be an array.' };
  }
  return { valid: true, pack: obj as unknown as VanillaPack };
}
