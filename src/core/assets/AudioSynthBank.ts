/**
 * /core/assets/AudioSynthBank.ts — Compiles & Plays Procedural Synth Scripts
 */

import type { AudioCore, AudioSynthSpec } from '../runtime/AudioCore';
import type { CodeAsset } from './AssetTypes';

export class AudioSynthBank {
  public static parseSynthAsset(asset: CodeAsset): AudioSynthSpec {
    const parsed = new Function(`"use strict"; return (${asset.code});`)() as Partial<AudioSynthSpec>;
    return {
      wave: parsed.wave ?? 'triangle',
      startFreq: parsed.startFreq ?? 440,
      endFreq: parsed.endFreq ?? 220,
      duration: parsed.duration ?? 0.2,
      gain: parsed.gain ?? 0.3,
      pan: parsed.pan ?? 0,
      noise: parsed.noise ?? 0,
      filterFreq: parsed.filterFreq ?? 1200,
    };
  }

  public static playAsset(asset: CodeAsset, audio: AudioCore): void {
    if (asset.kind !== 'synth-sfx') return;
    const spec = this.parseSynthAsset(asset);
    audio.playSynth(spec);
  }
}
