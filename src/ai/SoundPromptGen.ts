/**
 * SoundPromptGen.ts — Converts Text Prompts into Web Audio API Synth JSON
 */

import type { SynthParams } from '../engine/audio/ProceduralSFX';

export class SoundPromptGen {
  public static generate(prompt: string): SynthParams {
    const p = prompt.toLowerCase();

    if (p.includes('bomb') || p.includes('explos') || p.includes('boom')) {
      return {
        name: 'Bomb Explosion',
        wave: 'sine',
        startFreq: 170,
        endFreq: 24,
        duration: 0.72,
        gain: 0.55,
        noise: 0.92,
        filterFreq: 1400,
      };
    }

    if (p.includes('laser') || p.includes('shoot') || p.includes('zap') || p.includes('plasma')) {
      return {
        name: 'Plasma Laser',
        wave: 'sawtooth',
        startFreq: 1050,
        endFreq: 160,
        duration: 0.2,
        gain: 0.28,
        noise: 0.1,
      };
    }

    if (p.includes('jump') || p.includes('hop') || p.includes('bounce')) {
      return {
        name: 'Jump Boost',
        wave: 'triangle',
        startFreq: 220,
        endFreq: 620,
        duration: 0.18,
        gain: 0.32,
      };
    }

    if (p.includes('coin') || p.includes('crystal') || p.includes('chime') || p.includes('pickup')) {
      return {
        name: 'Crystal Chime',
        wave: 'sine',
        startFreq: 880,
        endFreq: 1480,
        duration: 0.26,
        gain: 0.28,
      };
    }

    if (p.includes('dragon') || p.includes('roar') || p.includes('boss')) {
      return {
        name: 'Boss Roar',
        wave: 'sawtooth',
        startFreq: 140,
        endFreq: 42,
        duration: 0.85,
        gain: 0.45,
        noise: 0.75,
        filterFreq: 900,
      };
    }

    return {
      name: 'Synth Pulse',
      wave: 'triangle',
      startFreq: 440,
      endFreq: 660,
      duration: 0.22,
      gain: 0.28,
    };
  }
}
