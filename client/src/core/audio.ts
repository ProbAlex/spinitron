import type { WheelSkinId } from './types';

/**
 * Procedural Web Audio synthesizer for mechanical peg ticks, coin flip clinks,
 * and tasteful winner chimes. Zero external audio assets required.
 */
class SpinitronAudioEngine {
  private ctx: AudioContext | null = null;
  private lastTickAt = 0;
  private unlocked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
      this.unlocked = false;
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.unlocked && ctx.state === 'running') return;
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      source.start(0);
      this.unlocked = true;
    } catch {
      // Ignore WebKit unlock edge errors
    }
  }

  private attachCleanup(
    osc: OscillatorNode,
    gain: GainNode,
    filter?: BiquadFilterNode,
  ): void {
    osc.onended = () => {
      try {
        osc.disconnect();
      } catch {
        // Ignore
      }
      if (filter) {
        try {
          filter.disconnect();
        } catch {
          // Ignore
        }
      }
      try {
        gain.disconnect();
      } catch {
        // Ignore
      }
    };
  }

  public playPegTick(
    skin: WheelSkinId,
    velocityNorm: number,
    enabled: boolean,
    volume: number,
  ): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // Prevent audio flooding at extreme spin speed
    if (now - this.lastTickAt < 0.022) return;
    this.lastTickAt = now;

    const clampedVel = Math.min(Math.max(velocityNorm, 0.1), 1);
    const gainLevel = Math.min(volume, 1) * (0.14 + clampedVel * 0.14);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    switch (skin) {
      case 'cyber-neon': {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1100 + clampedVel * 480, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.032);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, now);
        break;
      }
      case 'porcelain-brass': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1950 + clampedVel * 280, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.024);
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(800, now);
        break;
      }
      case 'vinyl-turntable': {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(420 + clampedVel * 140, now);
        osc.frequency.exponentialRampToValueAtTime(130, now + 0.02);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(950, now);
        break;
      }
      case 'celestial-astrolabe': {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1480 + clampedVel * 220, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.036);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1300, now);
        break;
      }
      case 'marquee-vegas': {
        osc.type = 'square';
        osc.frequency.setValueAtTime(760 + clampedVel * 320, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.025);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1500, now);
        break;
      }
      case 'grand-roulette':
      default: {
        // Warm wooden-brass roulette fret click
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(840 + clampedVel * 300, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.028);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1100, now);
        filter.Q.setValueAtTime(1.8, now);
        break;
      }
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    this.attachCleanup(osc, gain, filter);

    osc.start(now);
    osc.stop(now + 0.042);
  }

  public playCascadeWhoosh(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * 0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.attachCleanup(osc, gain);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playWinnerChime(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm major-9 arpeggio flourish (refined parlor bell, not harsh alarm)
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * 0.16, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.attachCleanup(osc, gain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  public playCoinToss(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Authentic thumb-flick metallic ring (inharmonic silver-coin overtones)
    const partials = [
      { freq: 3180, amp: 0.16, decay: 0.42 },
      { freq: 5210, amp: 0.1, decay: 0.28 },
      { freq: 7640, amp: 0.05, decay: 0.18 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, now);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.992, now + p.decay);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume * p.amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.attachCleanup(osc, gain);
      osc.start(now);
      osc.stop(now + p.decay + 0.02);
    }
  }

  public playCoinLand(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two subtle metallic bounce clinks on felt
    [0, 0.095].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + offset;
      const baseFreq = idx === 0 ? 1850 : 2150;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, t + 0.065);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * (idx === 0 ? 0.16 : 0.09), t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.attachCleanup(osc, gain);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  public playDiceRoll(diceCount: number, enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const taps = Math.min(14, Math.max(5, diceCount * 3));
    for (let i = 0; i < taps; i++) {
      const progress = i / Math.max(1, taps - 1);
      // Accelerating initial rattle settling out into spaced wooden-tray taps
      const offset = progress * progress * 0.42 + (i % 2) * 0.014;
      const t = now + offset;
      const amp = volume * (0.14 - progress * 0.06);

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = i % 3 === 0 ? 'triangle' : 'square';
      const baseFreq = 320 + ((i * 197) % 520) + progress * 140;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(110 + (i % 4) * 28, t + 0.028);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980 + (i % 5) * 260, t);
      filter.Q.setValueAtTime(2.2, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.01, amp), t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      this.attachCleanup(osc, gain, filter);

      osc.start(t);
      osc.stop(t + 0.042);
    }
  }

  public playDiceSettle(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume * 0.14, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    this.attachCleanup(osc, gain, filter);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  private playFilteredNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    centerFreq: number,
    q: number,
    gainPeak: number,
  ): void {
    const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      // Exponentially decaying white noise simulates crisp linen card snap
      const env = Math.exp((-i / sampleCount) * 4.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, gainPeak), startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
    };

    src.start(startTime);
    src.stop(startTime + durationSec + 0.01);
  }

  public playCardDeal(count: number, enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const snaps = Math.min(8, Math.max(1, count));
    for (let i = 0; i < snaps; i++) {
      const t = now + i * 0.055;
      this.playFilteredNoiseBurst(
        ctx,
        t,
        0.048,
        2400 + (i % 3) * 280,
        1.4,
        volume * 0.22,
      );
    }
  }

  public playCardShuffle(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 11 rapid riffle snaps mimicking a bridge shuffle
    for (let i = 0; i < 11; i++) {
      const t = now + i * 0.026;
      this.playFilteredNoiseBurst(
        ctx,
        t,
        0.032,
        1850 + (i % 4) * 340,
        1.9,
        volume * (0.14 + (i % 2) * 0.04),
      );
    }
  }

  public playCardFlip(enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playFilteredNoiseBurst(ctx, ctx.currentTime, 0.04, 3100, 1.8, volume * 0.16);
  }
}

export const audioEngine = new SpinitronAudioEngine();

export function triggerHaptic(pattern: number | number[], enabled: boolean): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}
