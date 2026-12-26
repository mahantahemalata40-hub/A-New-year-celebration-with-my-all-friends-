/**
 * Procedural Web Audio API celebration music & firework sound engine.
 * Zero external audio assets required.
 */

const CHORD_PROGRESSION = [
  // Dmaj9 -> Bm11 -> Gmaj9 -> A13sus4
  [146.83, 220.0, 277.18, 329.63, 369.99],
  [123.47, 185.0, 220.0, 293.66, 329.63],
  [196.0, 246.94, 293.66, 369.99, 440.0],
  [220.0, 293.66, 329.63, 392.0, 493.88],
];

const MELODY_PATTERN: Array<{ step: number; freq: number; dur: number; vel: number }> = [
  // Bar 0 (Dmaj9)
  { step: 0, freq: 587.33, dur: 1.6, vel: 0.14 },
  { step: 2, freq: 659.25, dur: 1.1, vel: 0.11 },
  { step: 4, freq: 739.99, dur: 1.8, vel: 0.15 },
  { step: 6, freq: 880.0, dur: 1.4, vel: 0.12 },
  // Bar 1 (Bm11)
  { step: 8, freq: 739.99, dur: 1.6, vel: 0.13 },
  { step: 10, freq: 587.33, dur: 1.2, vel: 0.1 },
  { step: 12, freq: 659.25, dur: 1.9, vel: 0.14 },
  { step: 15, freq: 587.33, dur: 1.0, vel: 0.1 },
  // Bar 2 (Gmaj9)
  { step: 16, freq: 493.88, dur: 1.5, vel: 0.12 },
  { step: 18, freq: 587.33, dur: 1.2, vel: 0.11 },
  { step: 20, freq: 739.99, dur: 1.7, vel: 0.15 },
  { step: 22, freq: 987.77, dur: 1.6, vel: 0.14 },
  // Bar 3 (A13sus4)
  { step: 24, freq: 880.0, dur: 1.8, vel: 0.15 },
  { step: 27, freq: 739.99, dur: 1.2, vel: 0.11 },
  { step: 28, freq: 659.25, dur: 1.6, vel: 0.12 },
  { step: 30, freq: 554.37, dur: 1.4, vel: 0.1 },
];

const SPARKLE_NOTES = [1174.66, 1318.51, 1479.98, 1760.0, 1975.53];

export class CelebrationAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private stepIndex = 0;
  private enabled = false;
  private unlocked = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.52;
      this.musicGain.connect(compressor);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.42;
      this.sfxGain.connect(compressor);

      this.reverbNode = this.createReverb(this.ctx, 2.8, 2.4);
      const reverbReturn = this.ctx.createGain();
      reverbReturn.gain.value = 0.36;
      this.reverbNode.connect(reverbReturn);
      reverbReturn.connect(compressor);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
    }
    return this.ctx;
  }

  private createReverb(ctx: AudioContext, duration: number, decay: number): ConvolverNode {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public async enable(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      return false;
    }
    this.unlocked = true;
    this.enabled = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.72, now + 0.55);

    if (this.timerId === null) {
      this.triggerStep();
      this.timerId = window.setInterval(() => {
        if (this.enabled) {
          this.triggerStep();
        }
      }, 420);
    }
    return true;
  }

  public disable(): void {
    this.enabled = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    }
  }

  public async toggle(): Promise<boolean> {
    if (this.enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  private triggerStep(): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode || !this.enabled) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const step = this.stepIndex % 32;
    const chordIdx = Math.floor(step / 8);

    // Warm swelling pad chord on bar start
    if (step % 8 === 0) {
      this.playPadChord(CHORD_PROGRESSION[chordIdx], now, 3.6);
    }

    // Soft celesta / bell melody
    const note = MELODY_PATTERN.find((item) => item.step === step);
    if (note) {
      this.playBell(note.freq, now, note.dur, note.vel);
    }

    // Delicate ambient high sparkle chime
    if (step % 4 === 2 && Math.random() > 0.32) {
      const freq = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
      this.playBell(freq, now, 1.3, 0.032);
    }

    this.stepIndex += 1;
  }

  private playPadChord(freqs: number[], startTime: number, duration: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.musicGain || !this.reverbNode) return;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.value = freq;
      osc2.frequency.value = freq * 1.003;

      filter.type = 'lowpass';
      filter.frequency.value = idx === 0 ? 380 : 620;

      const peak = idx === 0 ? 0.065 : 0.026;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.6);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      gain.connect(this.reverbNode);

      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + duration + 0.7);
      osc2.stop(startTime + duration + 0.7);
    });
  }

  private playBell(freq: number, startTime: number, duration: number, velocity: number): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode) return;
    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const hGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;
    harmonic.type = 'triangle';
    harmonic.frequency.value = freq * 2.0;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(velocity, startTime + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    hGain.gain.setValueAtTime(velocity * 0.16, startTime);
    hGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(this.musicGain);
    gain.connect(this.reverbNode);

    osc.start(startTime);
    harmonic.start(startTime);
    osc.stop(startTime + duration + 0.15);
    harmonic.stop(startTime + duration + 0.15);
  }

  public playFireworkBurst(pan = 0, intensity = 1): void {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    panner.connect(this.sfxGain);

    // 1. Deep velvety thump
    const thumpOsc = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(115 + Math.random() * 25, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(34, now + 0.36);

    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.linearRampToValueAtTime(0.26 * intensity, now + 0.015);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(panner);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.5);

    // 2. Filtered noise burst
    const burst = this.ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + Math.random() * 500, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.55);
    filter.Q.value = 0.85;

    const burstGain = this.ctx.createGain();
    burstGain.gain.setValueAtTime(0.0001, now);
    burstGain.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.01);
    burstGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    burst.connect(filter);
    filter.connect(burstGain);
    burstGain.connect(panner);
    if (this.reverbNode) {
      burstGain.connect(this.reverbNode);
    }
    burst.start(now, Math.random() * 0.5, 0.72);

    // 3. Soft shimmering crackle tail
    const crackles = intensity > 1 ? 5 : 3;
    for (let i = 0; i < crackles; i += 1) {
      const delay = 0.14 + Math.random() * 0.55;
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800 + Math.random() * 2400;

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now + delay);
      cGain.gain.linearRampToValueAtTime(0.036 * intensity, now + delay + 0.008);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.07);

      crack.connect(hp);
      hp.connect(cGain);
      cGain.connect(panner);
      crack.start(now + delay, Math.random() * 0.8, 0.09);
    }
  }

  public playCountdownTick(step: number): void {
    if (!this.enabled || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const map: Record<number, number> = {
      3: 587.33, // D5
      2: 659.25, // E5
      1: 739.99, // F#5
    };
    const freq = map[step] ?? 880.0;
    this.playBell(freq, now, 1.4, 0.24);
  }

  public playGrandReveal(): void {
    if (!this.enabled || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const flourish = [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66, 1318.51];
    flourish.forEach((freq, i) => {
      this.playBell(freq, now + i * 0.055, 2.8, 0.16);
    });
    this.playPadChord([146.83, 220.0, 293.66, 369.99, 440.0, 659.25], now, 4.5);
  }

  public playLanternRelease(): void {
    if (!this.enabled || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playBell(659.25, now, 1.4, 0.12);
    this.playBell(987.77, now + 0.12, 1.9, 0.13);
    this.playBell(1318.51, now + 0.26, 2.2, 0.09);
  }

  public dispose(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const celebrationAudio = new CelebrationAudio();
