/**
 * Lightweight Web Audio API procedural sound effects (gentle ceramic tap, soft stem rustle, snip).
 * Complies with browser autoplay policy by silently unlocking on the first user pointer/key gesture.
 */

const MUTE_KEY = 'petalcraft_muted_v1';

export type VesselMaterialAudio = 'porcelain' | 'glass' | 'clay';

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    let savedMute = false;
    try {
      savedMute = window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      savedMute = false;
    }
    this.muted = savedMute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // ignore
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Soft botanical pop + optional delicate water bloop when inserting into a water vessel */
  public playPlaceStem(hasWater = false): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    if (hasWater) {
      // Subtle watery droplet resonance as stem dips into water
      const wOsc = ctx.createOscillator();
      const wGain = ctx.createGain();
      wOsc.type = 'sine';
      wOsc.frequency.setValueAtTime(430, now + 0.045);
      wOsc.frequency.exponentialRampToValueAtTime(760, now + 0.125);
      wGain.gain.setValueAtTime(0.0001, now + 0.045);
      wGain.gain.linearRampToValueAtTime(0.032, now + 0.065);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      wOsc.connect(wGain).connect(ctx.destination);
      wOsc.start(now + 0.045);
      wOsc.stop(now + 0.19);
    }
  }

  /** Material-aware vessel foley: crystalline glass chime, warm ceramic clink, or earthy terracotta tap */
  public playSwitchVase(material: VesselMaterialAudio = 'porcelain'): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (material === 'glass') {
      [1174.66, 1760.0].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.015);
        gain.gain.setValueAtTime(0.0001, now + i * 0.015);
        gain.gain.linearRampToValueAtTime(0.036 / (i + 1), now + i * 0.015 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.015 + 0.34);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + i * 0.015);
        osc.stop(now + i * 0.015 + 0.36);
      });
      return;
    }

    if (material === 'clay') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.068, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    // Porcelain / ceramic warm resonance
    [554.37, 830.61].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.028);
      gain.gain.setValueAtTime(0.0001, now + i * 0.028);
      gain.gain.linearRampToValueAtTime(0.045 / (i + 1), now + i * 0.028 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.028 + 0.3);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.028);
      osc.stop(now + i * 0.028 + 0.32);
    });
  }

  /** Crisp soft snip when deleting or trimming */
  public playSnip(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.07);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Tiny chime on selecting a stem */
  public playSelect(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Soft camera shutter + warm sparkle when exporting or saving a bouquet */
  public playShutter(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    [659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.0001, now + i * 0.055);
      gain.gain.linearRampToValueAtTime(0.038, now + i * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.22);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }
}
