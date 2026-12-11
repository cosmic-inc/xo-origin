/**
 * ProceduralSFX.ts — Pure Web Audio API Real-Time Sound Effects Synthesizer
 * Zero MP3 bloat: synthesizes punchy Explosion, Jump, Coin, Laser, Hit & custom AI JSON sounds.
 */

import type { AudioEngine } from './AudioEngine';

export interface SynthParams {
  name?: string;
  wave: OscillatorType;
  startFreq: number;
  endFreq: number;
  duration: number;
  gain?: number;
  noise?: number; // 0..1 mix
  filterFreq?: number;
}

export class ProceduralSFX {
  private audio: AudioEngine;

  constructor(audio: AudioEngine) {
    this.audio = audio;
  }

  public playSynth(params: SynthParams): void {
    const ctx = this.audio.getContext();
    const out = this.audio.getMasterOutput();
    if (!ctx || !out) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.03, Math.min(2.5, params.duration));
    const gainVal = params.gain ?? 0.35;

    // Tonal Oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = params.wave;
    osc.frequency.setValueAtTime(Math.max(20, params.startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, params.endFreq), now + dur);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + dur);

    // Optional White-Noise Layer (for explosions, hits, thrust)
    if (params.noise && params.noise > 0.01) {
      const noiseBuf = this.audio.getNoiseBuffer();
      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(params.filterFreq ?? 1200, now);
        filter.frequency.exponentialRampToValueAtTime(120, now + dur);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(gainVal * params.noise, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(out);
        src.start(now);
        src.stop(now + dur);
      }
    }
  }

  public playExplosion(): void {
    this.playSynth({
      name: 'explosion',
      wave: 'sine',
      startFreq: 160,
      endFreq: 28,
      duration: 0.65,
      gain: 0.55,
      noise: 0.9,
      filterFreq: 1400,
    });
  }

  public playJump(): void {
    this.playSynth({
      name: 'jump',
      wave: 'triangle',
      startFreq: 210,
      endFreq: 560,
      duration: 0.16,
      gain: 0.3,
    });
  }

  public playCoin(): void {
    const ctx = this.audio.getContext();
    const out = this.audio.getMasterOutput();
    if (!ctx || !out) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.065);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playLaser(): void {
    this.playSynth({
      name: 'laser',
      wave: 'sawtooth',
      startFreq: 980,
      endFreq: 180,
      duration: 0.18,
      gain: 0.25,
    });
  }

  public playHit(): void {
    this.playSynth({
      name: 'hit',
      wave: 'square',
      startFreq: 190,
      endFreq: 55,
      duration: 0.12,
      gain: 0.32,
      noise: 0.45,
      filterFreq: 800,
    });
  }

  public playPowerup(): void {
    this.playSynth({
      name: 'powerup',
      wave: 'triangle',
      startFreq: 320,
      endFreq: 1080,
      duration: 0.36,
      gain: 0.3,
    });
  }

  public playStep(): void {
    this.playSynth({
      name: 'step',
      wave: 'sine',
      startFreq: 110,
      endFreq: 55,
      duration: 0.06,
      gain: 0.14,
      noise: 0.35,
      filterFreq: 500,
    });
  }

  public playPortal(): void {
    this.playSynth({
      name: 'portal',
      wave: 'sine',
      startFreq: 280,
      endFreq: 1240,
      duration: 0.55,
      gain: 0.25,
    });
  }
}
