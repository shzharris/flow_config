import { createRng } from './procedural/prng';

/**
 * Procedural European/Americana florist-café ambient music engine (Web Audio API).
 * Inspired by Erik Satie's Gymnopédies & cozy Parisian acoustic felt-piano / nylon-guitar jazz-waltz:
 * - Zero external audio files, zero copyright risk, 100% GitHub Pages offline-safe
 * - Warm stereo ConvolverNode wooden-room reverb + gentle lowpass warmth
 * - Smooth 1.8s fade-in / 0.45s fade-out + tab visibility auto-pause
 * - Strictly complies with browser Autoplay Policy (starts smoothly on first user gesture)
 */

const BGM_PREF_KEY = 'petalcraft_bgm_enabled_v1';

interface ChordBar {
  bass: number;       // MIDI note
  voicing: number[];  // MIDI chord tones (felt piano / guitar)
  melody: Array<{ beat: number; midi: number; dur: number; vel: number }>;
}

// 16-bar slow 3/4 European impressionist jazz-waltz in D Major / Gmaj7 (~62 BPM, ~46s seamless loop)
const PROGRESSION: ChordBar[] = [
  // Phrase A (Satie-inspired dreamy Gmaj7 <-> Dmaj7)
  {
    bass: 43, // G2
    voicing: [59, 62, 66, 69], // B3 D4 F#4 A4
    melody: [{ beat: 1, midi: 78, dur: 2.0, vel: 0.52 }], // F#5
  },
  {
    bass: 50, // D3
    voicing: [57, 61, 66, 69], // A3 C#4 F#4 A4
    melody: [
      { beat: 0, midi: 81, dur: 1.5, vel: 0.48 }, // A5
      { beat: 1.5, midi: 79, dur: 1.5, vel: 0.44 }, // G5
    ],
  },
  {
    bass: 43, // G2
    voicing: [59, 62, 66, 71], // B3 D4 F#4 B4
    melody: [
      { beat: 0, midi: 78, dur: 1.2, vel: 0.5 }, // F#5
      { beat: 1.25, midi: 73, dur: 1.6, vel: 0.42 }, // C#5
    ],
  },
  {
    bass: 50, // D3
    voicing: [57, 61, 64, 69], // A3 C#4 E4 A4
    melody: [{ beat: 0.5, midi: 71, dur: 2.4, vel: 0.45 }], // B4
  },

  // Phrase B (Warm acoustic Em9 -> A13sus -> Bm9 -> F#m7)
  {
    bass: 40, // E2
    voicing: [59, 62, 66, 67], // B3 D4 F#4 G4
    melody: [
      { beat: 0, midi: 74, dur: 1.5, vel: 0.48 }, // D5
      { beat: 1.5, midi: 76, dur: 1.4, vel: 0.46 }, // E5
    ],
  },
  {
    bass: 45, // A2
    voicing: [57, 62, 64, 67], // A3 D4 E4 G4
    melody: [{ beat: 0, midi: 78, dur: 2.6, vel: 0.5 }], // F#5
  },
  {
    bass: 47, // B2
    voicing: [57, 61, 62, 66], // A3 C#4 D4 F#4
    melody: [
      { beat: 1, midi: 73, dur: 1.0, vel: 0.44 }, // C#5
      { beat: 2, midi: 74, dur: 1.0, vel: 0.46 }, // D5
    ],
  },
  {
    bass: 42, // F#2
    voicing: [57, 61, 64, 69], // A3 C#4 E4 A4
    melody: [{ beat: 0, midi: 76, dur: 2.5, vel: 0.44 }], // E5
  },

  // Phrase C (Gentle sunlit lift: Gmaj9 -> F#m7 -> Em9 -> A9sus4)
  {
    bass: 43, // G2
    voicing: [59, 62, 66, 69],
    melody: [
      { beat: 0, midi: 79, dur: 1.4, vel: 0.52 }, // G5
      { beat: 1.5, midi: 78, dur: 1.4, vel: 0.48 }, // F#5
    ],
  },
  {
    bass: 42, // F#2
    voicing: [57, 61, 64, 69],
    melody: [{ beat: 0, midi: 76, dur: 2.4, vel: 0.46 }], // E5
  },
  {
    bass: 40, // E2
    voicing: [59, 62, 66, 67],
    melody: [
      { beat: 0.5, midi: 74, dur: 1.2, vel: 0.46 }, // D5
      { beat: 1.75, midi: 71, dur: 1.2, vel: 0.42 }, // B4
    ],
  },
  {
    bass: 45, // A2
    voicing: [57, 61, 64, 67],
    melody: [{ beat: 0, midi: 73, dur: 2.6, vel: 0.44 }], // C#5
  },

  // Phrase D (Tender Parisian resolution back to Dmaj9)
  {
    bass: 47, // B2
    voicing: [57, 62, 66, 69],
    melody: [
      { beat: 0, midi: 74, dur: 1.5, vel: 0.48 }, // D5
      { beat: 1.5, midi: 78, dur: 1.4, vel: 0.5 }, // F#5
    ],
  },
  {
    bass: 43, // G2
    voicing: [59, 62, 64, 66],
    melody: [{ beat: 0, midi: 76, dur: 2.4, vel: 0.46 }], // E5
  },
  {
    bass: 45, // A2
    voicing: [57, 62, 64, 67],
    melody: [
      { beat: 0.5, midi: 74, dur: 1.2, vel: 0.44 }, // D5
      { beat: 1.75, midi: 73, dur: 1.2, vel: 0.4 }, // C#5
    ],
  },
  {
    bass: 50, // D3
    voicing: [57, 61, 64, 66], // Dmaj9
    melody: [{ beat: 0, midi: 74, dur: 2.8, vel: 0.46 }], // D5
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates a warm stereo wooden-studio reverb impulse response (deterministic PRNG).
 */
function createWarmRoomImpulse(ctx: AudioContext, durationSec = 2.3): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const buffer = ctx.createBuffer(2, length, rate);
  const rng = createRng('roomReverb', 42);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Soft pre-delay bloom + smooth warm exponential tail
      const env = Math.min(1, i / (rate * 0.025)) * Math.pow(1 - t, 2.8);
      const white = rng() * 2 - 1;
      // Simple one-pole lowpass so reverb tail feels cozy & warm (never metallic hiss)
      lp = lp * 0.78 + white * 0.22;
      data[i] = lp * env * 0.55;
    }
  }
  return buffer;
}

export class AmbientMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: ConvolverNode | null = null;

  private enabled: boolean;
  private playing = false;
  private barIndex = 0;
  private nextBarTime = 0;
  private schedulerTimer: number | null = null;
  private tempoBpm = 62;

  constructor() {
    let saved = true;
    try {
      const raw = window.localStorage.getItem(BGM_PREF_KEY);
      if (raw === '0') saved = false;
    } catch {
      saved = true;
    }
    this.enabled = saved;
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public setEnabled(next: boolean): void {
    this.enabled = next;
    try {
      window.localStorage.setItem(BGM_PREF_KEY, next ? '1' : '0');
    } catch {
      // ignore
    }
    if (next) {
      this.startIfAllowed();
    } else {
      this.fadeOutAndStop();
    }
  }

  /**
   * Call on any user pointer/key gesture: silently unlocks AudioContext and gently fades in
   * the European café BGM if enabled.
   */
  public unlockAndStartIfEnabled(): void {
    if (!this.enabled) return;
    this.startIfAllowed();
  }

  private ensureGraph(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(2900, ctx.currentTime);
      warmFilter.Q.setValueAtTime(0.6, ctx.currentTime);

      const dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(0.76, ctx.currentTime);

      const convolver = ctx.createConvolver();
      convolver.buffer = createWarmRoomImpulse(ctx, 2.3);
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.42, ctx.currentTime);

      dryBus.connect(warmFilter);
      convolver.connect(wetGain);
      wetGain.connect(warmFilter);
      warmFilter.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.dryBus = dryBus;
      this.wetBus = convolver;
    }
    return this.ctx;
  }

  private startIfAllowed(): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.enabled && !document.hidden) {
          this.beginPlayback();
        }
      }).catch(() => {});
      return;
    }

    if (ctx.state === 'running' && !document.hidden) {
      this.beginPlayback();
    }
  }

  private beginPlayback(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.playing) return;
    this.playing = true;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(0.24, now + 1.8);

    this.nextBarTime = now + 0.12;
    this.scheduleLoop();
    this.schedulerTimer = window.setInterval(() => this.scheduleLoop(), 400);
  }

  private fadeOutAndStop(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.playing = false;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    }
  }

  private handleVisibility = (): void => {
    if (document.hidden) {
      if (this.playing) {
        this.fadeOutAndStop();
      }
    } else if (this.enabled && this.ctx && this.ctx.state === 'running') {
      this.beginPlayback();
    }
  };

  private scheduleLoop(): void {
    if (!this.ctx || !this.playing) return;
    const beatDur = 60 / this.tempoBpm;
    const barDur = beatDur * 3; // 3/4 Parisian waltz measure

    while (this.nextBarTime < this.ctx.currentTime + 1.4) {
      const bar = PROGRESSION[this.barIndex % PROGRESSION.length];
      this.scheduleBar(bar, this.nextBarTime, beatDur);
      this.barIndex = (this.barIndex + 1) % PROGRESSION.length;
      this.nextBarTime += barDur;
    }
  }

  private scheduleBar(bar: ChordBar, barStart: number, beatDur: number): void {
    // Beat 1: Warm soft bass foundation (felt piano left hand)
    this.triggerFeltPianoNote(bar.bass, barStart, beatDur * 2.85, 0.34, -0.22);

    // Beat 2: Gently rolled warm felt-piano jazz-waltz chord (classic Satie Gymnopédie cadence!)
    bar.voicing.forEach((midi, idx) => {
      const strumOffset = idx * 0.036;
      const pan = -0.18 + idx * 0.12;
      this.triggerFeltPianoNote(midi, barStart + beatDur + strumOffset, beatDur * 2.15, 0.21, pan);
    });

    // Subtle European acoustic nylon-guitar arpeggio weaving softly through beats 1.5, 2.0, 2.5
    const arpNotes = [bar.voicing[0], bar.voicing[2], bar.voicing[1]];
    arpNotes.forEach((midi, idx) => {
      const t = barStart + beatDur * (0.5 + idx * 0.75);
      this.triggerNylonGuitarPluck(midi, t, beatDur * 1.45, 0.14, 0.26 - idx * 0.16);
    });

    // Lyrical upper felt-piano / bell-rhodes melody notes with gentle human rubato
    for (const m of bar.melody) {
      const t = barStart + m.beat * beatDur + 0.02;
      this.triggerFeltPianoNote(m.midi, t, m.dur * beatDur * 1.15, m.vel * 0.44, 0.18);
    }
  }

  /**
   * Warm felt-piano / soft Rhodes tone (fundamental sine + gentle 2nd/3rd harmonics + soft hammer bloom).
   */
  private triggerFeltPianoNote(
    midi: number,
    startTime: number,
    duration: number,
    velocity: number,
    panValue: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(velocity, startTime + 0.042);
    noteGain.gain.exponentialRampToValueAtTime(velocity * 0.32, startTime + duration * 0.55);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.14, startTime);
    overtoneGain.gain.exponentialRampToValueAtTime(0.008, startTime + Math.min(0.9, duration * 0.6));

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(panValue, startTime);
      osc1.connect(noteGain);
      osc2.connect(overtoneGain).connect(noteGain);
      noteGain.connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.wetBus);
    } else {
      osc1.connect(noteGain);
      osc2.connect(overtoneGain).connect(noteGain);
      noteGain.connect(this.dryBus);
      noteGain.connect(this.wetBus);
    }

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.06);
    osc2.stop(startTime + duration + 0.06);
  }

  /**
   * Warm acoustic nylon-string guitar fingerpick (triangle + sweeping lowpass filter decay).
   */
  private triggerNylonGuitarPluck(
    midi: number,
    startTime: number,
    duration: number,
    velocity: number,
    panValue: number
  ): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 5.2), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), startTime + 0.28);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(velocity, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(panValue, startTime);
      osc.connect(filter).connect(env).connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.wetBus);
    } else {
      osc.connect(filter).connect(env);
      env.connect(this.dryBus);
      env.connect(this.wetBus);
    }

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  public dispose(): void {
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.fadeOutAndStop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
