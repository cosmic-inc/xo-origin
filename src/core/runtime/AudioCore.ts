/**
 * /core/runtime/AudioCore.ts — Procedural Web Audio Core
 * Gain, Stereo Panning, Noise Buffer & Zero-Latency Mobile Touch Unlock.
 */

export interface AudioSynthSpec {
  wave: OscillatorType;
  startFreq: number;
  endFreq: number;
  duration: number;
  gain?: number;
  pan?: number; // -1..1
  noise?: number; // 0..1
  filterFreq?: number;
}

export class AudioCore {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.75;
  private muted = false;

  public unlock(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getNoiseBuffer(): AudioBuffer | null {
    const ctx = this.unlock();
    if (!ctx) return null;
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 1.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  public playSynth(spec: AudioSynthSpec): void {
    const ctx = this.unlock();
    if (!ctx || !this.masterGain || this.muted) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.03, Math.min(3.0, spec.duration));
    const gainAmount = spec.gain ?? 0.3;

    let destination: AudioNode = this.masterGain;
    if (typeof ctx.createStereoPanner === 'function' && spec.pan !== undefined && spec.pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, spec.pan)), now);
      panner.connect(this.masterGain);
      destination = panner;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(Math.max(20, spec.startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.endFreq), now + dur);

    gain.gain.setValueAtTime(gainAmount, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + dur);

    if (spec.noise && spec.noise > 0.01) {
      const buf = this.getNoiseBuffer();
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(spec.filterFreq ?? 1400, now);
        filter.frequency.exponentialRampToValueAtTime(100, now + dur);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(gainAmount * spec.noise, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(destination);
        src.start(now);
        src.stop(now + dur);
      }
    }
  }

  public playPreset(name: 'laser' | 'explosion' | 'jump' | 'hit' | 'coin' | 'bass', pan = 0): void {
    switch (name) {
      case 'laser':
        this.playSynth({ wave: 'sawtooth', startFreq: 980, endFreq: 160, duration: 0.16, gain: 0.24, pan });
        break;
      case 'explosion':
        this.playSynth({ wave: 'sine', startFreq: 165, endFreq: 24, duration: 0.65, gain: 0.5, noise: 0.9, filterFreq: 1300, pan });
        break;
      case 'jump':
        this.playSynth({ wave: 'triangle', startFreq: 220, endFreq: 580, duration: 0.16, gain: 0.28, pan });
        break;
      case 'hit':
        this.playSynth({ wave: 'square', startFreq: 200, endFreq: 52, duration: 0.12, gain: 0.3, noise: 0.45, filterFreq: 800, pan });
        break;
      case 'coin':
        this.playSynth({ wave: 'sine', startFreq: 880, endFreq: 1480, duration: 0.2, gain: 0.26, pan });
        break;
      case 'bass':
        this.playSynth({ wave: 'sawtooth', startFreq: 65, endFreq: 48, duration: 0.45, gain: 0.32, filterFreq: 320, pan });
        break;
    }
  }

  public destroy(): void {
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
