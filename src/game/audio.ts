// Synthesized Web Audio sound effects, Nepali folk background music, & spoken Nepali meme voice clips
import {
  getVoiceClipsByCategory,
  NEPALI_VOICE_CLIPS,
  PRIORITY_PRELOAD_IDS,
  VoiceCategory,
} from './nepaliVoiceLines';

// D-major pentatonic folk scale frequencies (bansuri feel)
const MELODY_NOTES: Array<{ f: number; beats: number }> = [
  // Phrase 1 (bright hill-folk call)
  { f: 587.33, beats: 1 }, // D5
  { f: 659.25, beats: 0.5 }, // E5
  { f: 739.99, beats: 0.5 }, // F#5
  { f: 880.0, beats: 1 }, // A5
  { f: 739.99, beats: 1 }, // F#5
  { f: 659.25, beats: 1 }, // E5
  { f: 587.33, beats: 1 }, // D5
  { f: 493.88, beats: 1 }, // B4
  { f: 440.0, beats: 1 }, // A4
  // Phrase 2 (lively response)
  { f: 493.88, beats: 0.5 }, // B4
  { f: 587.33, beats: 0.5 }, // D5
  { f: 659.25, beats: 1 }, // E5
  { f: 739.99, beats: 1 }, // F#5
  { f: 659.25, beats: 0.5 }, // E5
  { f: 587.33, beats: 0.5 }, // D5
  { f: 493.88, beats: 1 }, // B4
  { f: 587.33, beats: 2 }, // D5
  { f: 0, beats: 1 }, // breath
  // Phrase 3 (high peak flourish)
  { f: 880.0, beats: 1 }, // A5
  { f: 987.77, beats: 0.5 }, // B5
  { f: 880.0, beats: 0.5 }, // A5
  { f: 739.99, beats: 1 }, // F#5
  { f: 659.25, beats: 1 }, // E5
  { f: 739.99, beats: 0.5 }, // F#5
  { f: 880.0, beats: 0.5 }, // A5
  { f: 739.99, beats: 1 }, // F#5
  { f: 587.33, beats: 1 }, // D5
  { f: 440.0, beats: 1 }, // A4
  // Phrase 4 (warm resolve)
  { f: 493.88, beats: 1 }, // B4
  { f: 587.33, beats: 1 }, // D5
  { f: 659.25, beats: 0.5 }, // E5
  { f: 739.99, beats: 0.5 }, // F#5
  { f: 659.25, beats: 1 }, // E5
  { f: 587.33, beats: 2 }, // D5
  { f: 0, beats: 2 }, // rest
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicMuted = false;

  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineLfo: OscillatorNode | null = null;
  private engineRunning = false;

  // Background folk music sequencer state
  private musicTimer: number | null = null;
  private musicPlaying = false;
  private musicVolume = 1; // 1 normal, 0.35 ducked during pause/title
  private musicGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private melodyIndex = 0;
  private beatStep = 0;
  private nextNoteTime = 0;
  private nextMadalTime = 0;
  private lastMemeStingAt = 0;
  private lastEggBreakPick = -1;
  private lastBumpPick = -1;
  private cricketTimer: number | null = null;

  // Spoken Nepali meme voice player (preloaded AudioBuffers + gentle music ducking)
  private voiceBuffers = new Map<string, AudioBuffer>();
  private voiceFetching = new Map<string, Promise<AudioBuffer | null>>();
  private voiceFailed = new Map<string, number>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceTimer: number | null = null;
  private lastVoiceAt = 0;
  private lastVoiceIdByCategory = new Map<VoiceCategory, string>();
  private preloadStarted = false;
  private savedMusicVolume = 0.85;

  private canPlayMemeSting(minGapMs = 420): boolean {
    const nowMs = performance.now();
    if (nowMs - this.lastMemeStingAt < minGapMs) return false;
    this.lastMemeStingAt = nowMs;
    return true;
  }

  private clearCricketTimer(): void {
    if (this.cricketTimer !== null) {
      window.clearTimeout(this.cricketTimer);
      this.cricketTimer = null;
    }
  }

  private stopVoice(): void {
    if (this.activeVoiceTimer !== null) {
      window.clearTimeout(this.activeVoiceTimer);
      this.activeVoiceTimer = null;
    }
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource.disconnect();
      this.activeVoiceSource = null;
    }
    if (this.ctx && this.musicGain && !this.muted && !this.musicMuted) {
      this.musicGain.gain.setTargetAtTime(0.45 * this.savedMusicVolume, this.ctx.currentTime, 0.2);
    }
  }

  private fetchAndDecodeVoice(clipId: string): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(clipId);
    if (cached) return Promise.resolve(cached);

    const lastFail = this.voiceFailed.get(clipId) ?? 0;
    if (Date.now() - lastFail < 30000) return Promise.resolve(null);

    const existing = this.voiceFetching.get(clipId);
    if (existing) return existing;

    const task = (async () => {
      try {
        const res = await fetch(`/api/voice/${encodeURIComponent(clipId)}`);
        if (!res.ok) {
          this.voiceFailed.set(clipId, Date.now());
          return null;
        }
        const arr = await res.arrayBuffer();
        if (!this.ctx) return null;
        const decoded = await this.ctx.decodeAudioData(arr);
        this.voiceBuffers.set(clipId, decoded);
        return decoded;
      } catch {
        this.voiceFailed.set(clipId, Date.now());
        return null;
      } finally {
        this.voiceFetching.delete(clipId);
      }
    })();

    this.voiceFetching.set(clipId, task);
    return task;
  }

  public preloadNepaliVoices(): void {
    if (this.preloadStarted || this.muted || !this.ctx) return;
    this.preloadStarted = true;

    const restIds = NEPALI_VOICE_CLIPS.map((c) => c.id).filter(
      (id) => !PRIORITY_PRELOAD_IDS.includes(id)
    );
    const orderedIds = [...PRIORITY_PRELOAD_IDS, ...restIds];

    void (async () => {
      // Load 2 clips at a time so server stays snappy & priority lines are instant
      for (let i = 0; i < orderedIds.length; i += 2) {
        if (this.muted) break;
        const batch = orderedIds.slice(i, i + 2);
        await Promise.all(batch.map((id) => this.fetchAndDecodeVoice(id)));
      }
    })();
  }

  public playNepaliVoice(
    category: VoiceCategory,
    opts?: { force?: boolean; cooldownMs?: number; delayMs?: number }
  ): void {
    if (this.muted || !this.ctx) return;
    const force = opts?.force ?? false;
    const cooldownMs = opts?.cooldownMs ?? 2400;
    const delayMs = opts?.delayMs ?? 0;

    const nowMs = performance.now();
    if (!force && nowMs - this.lastVoiceAt < cooldownMs) return;

    const candidates = getVoiceClipsByCategory(category);
    if (candidates.length === 0) return;

    const prevId = this.lastVoiceIdByCategory.get(category);
    const readyCandidates = candidates.filter((c) => this.voiceBuffers.has(c.id));
    const pool = readyCandidates.length > 0 ? readyCandidates : candidates;
    const filtered = pool.length > 1 ? pool.filter((c) => c.id !== prevId) : pool;
    const chosen = filtered[Math.floor(Math.random() * filtered.length)];

    this.lastVoiceIdByCategory.set(category, chosen.id);
    this.lastVoiceAt = nowMs;

    const playBuffer = (buffer: AudioBuffer) => {
      if (this.muted || !this.ctx) return;
      if (force) {
        this.stopVoice();
      } else if (this.activeVoiceSource) {
        return;
      }

      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = 1.05;
      source.connect(gain);
      gain.connect(this.ctx.destination);

      // Duck folk music slightly so spoken Nepali punchline is crystal clear
      if (this.musicGain && !this.musicMuted) {
        this.musicGain.gain.setTargetAtTime(0.14 * this.savedMusicVolume, this.ctx.currentTime, 0.08);
      }

      this.activeVoiceSource = source;
      source.onended = () => {
        if (this.activeVoiceSource === source) {
          this.activeVoiceSource = null;
          if (this.ctx && this.musicGain && !this.muted && !this.musicMuted) {
            this.musicGain.gain.setTargetAtTime(
              0.45 * this.savedMusicVolume,
              this.ctx.currentTime,
              0.25
            );
          }
        }
      };
      source.start();
    };

    const existingBuf = this.voiceBuffers.get(chosen.id);
    if (existingBuf) {
      if (delayMs > 0) {
        if (force && this.activeVoiceTimer !== null) {
          window.clearTimeout(this.activeVoiceTimer);
        }
        this.activeVoiceTimer = window.setTimeout(() => {
          this.activeVoiceTimer = null;
          playBuffer(existingBuf);
        }, delayMs);
      } else {
        playBuffer(existingBuf);
      }
      return;
    }

    // Warm up clip in background for instant playback next time (play immediately if forced)
    void this.fetchAndDecodeVoice(chosen.id).then((buf) => {
      if (buf && force) {
        playBuffer(buf);
      }
    });
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.preloadNepaliVoices();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.clearCricketTimer();
      this.stopVoice();
      this.stopEngine();
      this.stopMusic();
    } else if (!this.musicMuted && this.musicPlaying) {
      this.ensureMusicNodes();
      this.preloadNepaliVoices();
    }
  }

  public setMusicMuted(musicMuted: boolean): void {
    this.musicMuted = musicMuted;
    if (musicMuted) {
      this.stopMusicNodes();
    } else if (!this.muted && this.musicPlaying) {
      this.startMusic(this.musicVolume);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  // ---- Nepali Folk Background Music (Bansuri flute + Madal drum + warm drone) ----
  public startMusic(volumeLevel = 0.85): void {
    this.clearCricketTimer();
    this.musicVolume = volumeLevel;
    this.savedMusicVolume = volumeLevel;
    this.musicPlaying = true;
    if (this.muted || this.musicMuted) return;
    this.unlock();
    if (!this.ctx) return;

    this.ensureMusicNodes();
    if (this.musicGain && !this.activeVoiceSource) {
      this.musicGain.gain.setTargetAtTime(0.45 * this.musicVolume, this.ctx.currentTime, 0.18);
    }
    if (this.musicTimer !== null) return;

    this.nextNoteTime = this.ctx.currentTime + 0.06;
    this.nextMadalTime = this.ctx.currentTime + 0.06;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 80);
  }

  public setMusicDuck(volumeLevel: number): void {
    this.musicVolume = volumeLevel;
    this.savedMusicVolume = volumeLevel;
    if (this.ctx && this.musicGain && !this.muted && !this.musicMuted && !this.activeVoiceSource) {
      this.musicGain.gain.setTargetAtTime(0.45 * this.musicVolume, this.ctx.currentTime, 0.22);
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.stopMusicNodes();
  }

  private ensureMusicNodes(): void {
    if (!this.ctx) return;
    if (!this.musicGain) {
      const g = this.ctx.createGain();
      g.gain.value = 0.45 * this.musicVolume;
      g.connect(this.ctx.destination);
      this.musicGain = g;
    }
    // Gentle warm tanpura-style fifth drone (D3 & A3)
    if (!this.droneOsc1 && this.musicGain) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      const dg = this.ctx.createGain();
      dg.gain.value = 0.045;
      filter.connect(dg);
      dg.connect(this.musicGain);

      const d1 = this.ctx.createOscillator();
      d1.type = 'triangle';
      d1.frequency.value = 146.83; // D3
      d1.connect(filter);
      d1.start();

      const d2 = this.ctx.createOscillator();
      d2.type = 'sine';
      d2.frequency.value = 220.0; // A3
      d2.connect(filter);
      d2.start();

      this.droneOsc1 = d1;
      this.droneOsc2 = d2;
      this.droneGain = dg;
    }
  }

  private stopMusicNodes(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.droneOsc1) {
      try {
        this.droneOsc1.stop();
      } catch {
        // ignore
      }
      this.droneOsc1.disconnect();
      this.droneOsc1 = null;
    }
    if (this.droneOsc2) {
      try {
        this.droneOsc2.stop();
      } catch {
        // ignore
      }
      this.droneOsc2.disconnect();
      this.droneOsc2 = null;
    }
    if (this.droneGain) {
      this.droneGain.disconnect();
      this.droneGain = null;
    }
    if (this.musicGain) {
      this.musicGain.disconnect();
      this.musicGain = null;
    }
  }

  private scheduleMusic(): void {
    if (!this.ctx || !this.musicGain || this.muted || this.musicMuted) return;
    if (this.ctx.state !== 'running') return;

    const beatDur = 0.34; // ~176 eighth/folk feel, upbeat and cheerful
    const lookahead = 0.25;
    const now = this.ctx.currentTime;

    // Schedule Bansuri flute melody
    while (this.nextNoteTime < now + lookahead) {
      const note = MELODY_NOTES[this.melodyIndex % MELODY_NOTES.length];
      const dur = note.beats * beatDur;
      if (note.f > 0) {
        this.playBansuriNote(note.f, this.nextNoteTime, dur * 0.94);
      }
      this.nextNoteTime += dur;
      this.melodyIndex = (this.melodyIndex + 1) % MELODY_NOTES.length;
    }

    // Schedule Madal drum groove (8-step pattern: DHIN - ta - dhin - na - )
    while (this.nextMadalTime < now + lookahead) {
      const step = this.beatStep % 8;
      if (step === 0 || step === 4) {
        this.playMadalHit(this.nextMadalTime, 'dhin');
      } else if (step === 2 || step === 6) {
        this.playMadalHit(this.nextMadalTime, 'ta');
      } else if (step === 3 || step === 7) {
        this.playMadalHit(this.nextMadalTime, 'na');
      }
      this.nextMadalTime += beatDur * 0.5;
      this.beatStep++;
    }
  }

  private playBansuriNote(freq: number, startTime: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const vibrato = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    // Gentle authentic bansuri pitch glide into note
    osc.frequency.setValueAtTime(freq * 0.97, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.045);

    vibrato.type = 'sine';
    vibrato.frequency.value = 5.4;
    vibGain.gain.value = 2.6;
    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Subtle harmonic warmth
    const overtone = this.ctx.createOscillator();
    const overtoneGain = this.ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.value = freq * 2;
    overtoneGain.gain.value = 0.04;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.11, startTime + 0.04);
    gain.gain.setValueAtTime(0.09, startTime + Math.max(0.05, dur - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(startTime);
    overtone.start(startTime);
    vibrato.start(startTime);
    osc.stop(startTime + dur + 0.02);
    overtone.stop(startTime + dur + 0.02);
    vibrato.stop(startTime + dur + 0.02);
  }

  private playMadalHit(startTime: number, kind: 'dhin' | 'ta' | 'na'): void {
    if (!this.ctx || !this.musicGain) return;
    if (kind === 'dhin') {
      // Warm resonant bass head
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, startTime);
      osc.frequency.exponentialRampToValueAtTime(88, startTime + 0.11);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.18, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.19);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + 0.21);
    } else {
      // Crisp wooden right-head tap
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const f = kind === 'ta' ? 320 : 410;
      osc.frequency.setValueAtTime(f, startTime);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, startTime + 0.055);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(kind === 'ta' ? 0.075 : 0.048, startTime + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.075);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + 0.085);
    }
  }

  // ---- Scooter Engine ----
  public startEngine(): void {
    if (this.muted || this.engineRunning) return;
    this.unlock();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 54;

    lfo.type = 'sine';
    lfo.frequency.value = 11;
    lfoGain.gain.value = 7;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.value = 210;

    gain.gain.value = 0.001;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    lfo.start();

    this.engineOsc = osc;
    this.engineLfo = lfo;
    this.engineGain = gain;
    this.engineRunning = true;
  }

  public updateEngine(speedRatio: number, gasPressed: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineLfo) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.3, speedRatio));
    const freq = 48 + clamped * 68 + (gasPressed ? 14 : 0);
    const lfoRate = 9 + clamped * 16;
    const vol = this.muted ? 0 : 0.015 + clamped * 0.022 + (gasPressed ? 0.008 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineLfo.frequency.setTargetAtTime(lfoRate, now, 0.08);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  public stopEngine(): void {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
      } catch {
        // ignore
      }
      this.engineOsc.disconnect();
      this.engineOsc = null;
    }
    if (this.engineLfo) {
      try {
        this.engineLfo.stop();
      } catch {
        // ignore
      }
      this.engineLfo.disconnect();
      this.engineLfo = null;
    }
    if (this.engineGain) {
      this.engineGain.disconnect();
      this.engineGain = null;
    }
    this.engineRunning = false;
  }

  public playCluck(pitchScale = 1): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 * pitchScale, now);
    osc.frequency.exponentialRampToValueAtTime(760 * pitchScale, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(340 * pitchScale, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playEggPlop(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Bouncy pop!
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // ---- MEME: Start / Takeoff ("Let's go!" turbo chirp + skrrt!) ----
  public playMemeStart(): void {
    this.clearCricketTimer();
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Two quick hype beeps + rising zoom whistle
    [0, 0.11].forEach((off, idx) => {
      if (!this.ctx) return;
      const t = now + off;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 523.25 : 783.99, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 1800;
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    });
    // Rising scooter takeoff zoom
    const z = this.ctx.createOscillator();
    const zg = this.ctx.createGain();
    z.type = 'sawtooth';
    z.frequency.setValueAtTime(170, now + 0.22);
    z.frequency.exponentialRampToValueAtTime(980, now + 0.56);
    const zf = this.ctx.createBiquadFilter();
    zf.type = 'bandpass';
    zf.frequency.setValueAtTime(520, now + 0.22);
    zf.frequency.exponentialRampToValueAtTime(1600, now + 0.56);
    zf.Q.value = 2;
    zg.gain.setValueAtTime(0.001, now + 0.22);
    zg.gain.linearRampToValueAtTime(0.095, now + 0.27);
    zg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    z.connect(zf);
    zf.connect(zg);
    zg.connect(this.ctx.destination);
    z.start(now + 0.22);
    z.stop(now + 0.62);
  }

  // ---- MEME: Classic Cartoon Spring "BOIOIOING!" ----
  public playMemeBoing(strength = 1): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.5, Math.min(1.5, strength));

    const carrier = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(145, now);
    carrier.frequency.exponentialRampToValueAtTime(420 + 80 * s, now + 0.09);
    carrier.frequency.exponentialRampToValueAtTime(215, now + 0.36);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, now);
    lfo.frequency.linearRampToValueAtTime(14, now + 0.36);
    lfoGain.gain.setValueAtTime(95 * s, now);
    lfoGain.gain.exponentialRampToValueAtTime(12, now + 0.36);

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.22, 0.14 * s), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    carrier.connect(gain);
    gain.connect(this.ctx.destination);

    carrier.start(now);
    lfo.start(now);
    carrier.stop(now + 0.4);
    lfo.stop(now + 0.4);
  }

  // ---- MEME: Deep punchy "VINE BOOM" bass drop ----
  public playMemeVineBoom(volume = 0.28): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    const shaper = this.ctx.createWaveShaper();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    // Soft saturation curve for iconic thumpy meme boom character
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    shaper.curve = curve;

    sub.type = 'sine';
    sub.frequency.setValueAtTime(128, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);

    over.type = 'triangle';
    over.frequency.setValueAtTime(185, now);
    over.frequency.exponentialRampToValueAtTime(48, now + 0.22);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, now);
    filt.frequency.exponentialRampToValueAtTime(95, now + 0.48);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.56);

    sub.connect(shaper);
    over.connect(shaper);
    shaper.connect(filt);
    filt.connect(gain);
    gain.connect(this.ctx.destination);

    sub.start(now);
    over.start(now);
    sub.stop(now + 0.58);
    over.stop(now + 0.35);
  }

  // ---- MEME: Hollow wooden "BONK!" (hitting sleeping dog) ----
  public playMemeBonk(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.085);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    // Resonant coconut knock transient
    const bufLen = Math.floor(this.ctx.sampleRate * 0.045);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    const n = this.ctx.createBufferSource();
    n.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 4.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(this.ctx.destination);
    n.start(now);
  }

  // ---- MEME: Metal Pipe Falling ("CLAAANG-tink-tink!") ----
  public playMemeMetalPipe(volume = 0.2): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const partials = [
      { f: 682, a: 0.45, d: 1.05 },
      { f: 1143, a: 0.32, d: 0.92 },
      { f: 1587, a: 0.28, d: 0.78 },
      { f: 2295, a: 0.22, d: 0.68 },
      { f: 3120, a: 0.16, d: 0.5 },
      { f: 4180, a: 0.11, d: 0.38 },
    ];
    partials.forEach(({ f, a, d }) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, now + d);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(volume * a, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0006, now + d);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + d + 0.03);
    });
    // Metallic clang transient burst
    const bufLen = Math.floor(this.ctx.sampleRate * 0.08);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 1.8);
    const n = this.ctx.createBufferSource();
    n.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2400;
    hp.Q.value = 2.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(volume * 0.9, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(this.ctx.destination);
    n.start(now);
  }

  // ---- MEME: Deep vocalized "BRUUUH" ----
  public playMemeBruh(volume = 0.25): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const f1 = this.ctx.createBiquadFilter();
    const f2 = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(84, now + 0.42);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(121, now);
    osc2.frequency.exponentialRampToValueAtTime(86, now + 0.42);

    // Formant glide simulating "b-r-u-h" vowel
    f1.type = 'bandpass';
    f1.Q.value = 3.2;
    f1.frequency.setValueAtTime(290, now);
    f1.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    f1.frequency.exponentialRampToValueAtTime(360, now + 0.44);

    f2.type = 'bandpass';
    f2.Q.value = 4.0;
    f2.frequency.setValueAtTime(860, now);
    f2.frequency.exponentialRampToValueAtTime(1060, now + 0.14);
    f2.frequency.exponentialRampToValueAtTime(780, now + 0.44);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.035);
    gain.gain.setValueAtTime(volume * 0.85, now + 0.26);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.48);

    osc.connect(f1);
    osc2.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.5);
    osc2.stop(now + 0.5);
  }

  // ---- MEME: Taco Bell / Church Bell "BONG!" ----
  public playMemeTacoBellBong(volume = 0.22): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [196, 392, 587.3, 466.16, 784];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      const dur = idx === 0 ? 1.15 : 0.72 - idx * 0.08;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(volume / (idx * 0.7 + 1), now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0006, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    });
  }

  // ---- MEME: Classic System Error "DUN!" Chord ----
  public playMemeErrorChord(volume = 0.16): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Iconic dissonant alert chord
    [311.13, 392.0, 466.16, 622.25].forEach((f) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      filt.type = 'lowpass';
      filt.frequency.value = 1400;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(volume * 0.48, now + 0.01);
      g.gain.setValueAtTime(volume * 0.35, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  // ---- MEME: Cartoon Banana Peel Slip ----
  public playMemeSlip(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.2);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.31);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  // ---- MEME: Cheeky Rubber Duck "QUACK!" ----
  public playMemeQuack(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(390, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1150, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.14);
    bp.Q.value = 3.6;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // ---- MEME: Cheeky Short Whoopee Cushion "POOT!" ----
  public playMemePoot(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.24);
    lfo.type = 'square';
    lfo.frequency.setValueAtTime(22, now);
    lfo.frequency.linearRampToValueAtTime(11, now + 0.24);
    lg.gain.value = 28;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    filt.type = 'lowpass';
    filt.frequency.value = 460;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.28);
    lfo.stop(now + 0.28);
  }

  // ---- MEME: Cash Register "CHA-CHING!" ----
  public playMemeChaChing(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [1318.5, 2093.0, 2637.0].forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.032;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12 / (idx * 0.35 + 1), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.42);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  // ---- MEME: Quick "Wait What?!" / Anime "HUH?" chirp ----
  public playMemeWaitWhat(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // ---- MEME: Dramatic Violin Screech (plot twist / emotional shock!) ----
  public playMemeViolinScreech(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [659.25, 698.46, 987.77].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const vib = this.ctx.createOscillator();
      const vg = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.94, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.52);
      vib.frequency.value = 18 + i * 2;
      vg.gain.value = 12;
      vib.connect(vg);
      vg.connect(osc.frequency);
      filt.type = 'bandpass';
      filt.frequency.value = 1600;
      filt.Q.value = 1.6;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.54);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      vib.start(now);
      osc.stop(now + 0.56);
      vib.stop(now + 0.56);
    });
    window.setTimeout(() => this.playChickPeep(), 460);
  }

  // ---- MEME: Disappointed Cartoon Foghorn ("WAAAH-WOOOH") ----
  private playMemeFoghorn(delay = 0): void {
    if (!this.ctx || this.muted) return;
    const base = this.ctx.currentTime + delay;
    [
      { f1: 110, f2: 102, t: 0, d: 0.48 },
      { f1: 104, f2: 82, t: 0.52, d: 0.72 },
    ].forEach(({ f1, f2, t, d }) => {
      if (!this.ctx) return;
      [1, 1.498, 2.01].forEach((mult, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f1 * mult, base + t);
        osc.frequency.linearRampToValueAtTime(f2 * mult, base + t + d);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(520, base + t);
        filt.frequency.linearRampToValueAtTime(240, base + t + d);
        g.gain.setValueAtTime(0.001, base + t);
        g.gain.linearRampToValueAtTime(0.1 / (idx * 0.5 + 1), base + t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, base + t + d);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        osc.start(base + t);
        osc.stop(base + t + d + 0.04);
      });
    });
  }

  // ---- MEME: Awkward Silent-Comedy Crickets ----
  private playMemeCrickets(delayMs = 1550): void {
    this.clearCricketTimer();
    this.cricketTimer = window.setTimeout(() => {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      for (let chirp = 0; chirp < 3; chirp++) {
        for (let pulse = 0; pulse < 3; pulse++) {
          const t = now + chirp * 0.58 + pulse * 0.042;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(4150 + (chirp % 2) * 110, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.032, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0008, t + 0.034);
          osc.connect(g);
          g.connect(this.ctx.destination);
          osc.start(t);
          osc.stop(t + 0.038);
        }
      }
    }, delayMs);
  }

  // ---- MEME: Squeaky Rubber Chicken / Quack Honk (when horn isn't upgraded!) ----
  public playMemeRubberChicken(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    if (Math.random() < 0.42) {
      this.playMemeQuack();
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.28);

    lfo.type = 'sine';
    lfo.frequency.value = 28;
    lg.gain.value = 60;
    lfo.connect(lg);
    lg.connect(osc.frequency);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1250;
    bp.Q.value = 2.4;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.32);
    lfo.stop(now + 0.32);
  }

  // ---- MEME: Classic "WHOA / UH-OH!" Slide Whistle or "Wait What?!" (egg flying out!) ----
  public playMemeEggAir(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    if (!this.canPlayMemeSting(380)) return;
    if (Math.random() < 0.38) {
      this.playMemeWaitWhat();
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.24);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  // ---- MEME: "DUN-DUN-DUUUN!" or Dramatic Violin Screech + Chick Peeps ----
  public playMemePlotTwistHatch(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    if (Math.random() < 0.4) {
      this.playMemeViolinScreech();
      return;
    }
    const now = this.ctx.currentTime;
    const stabs = [
      { f: 196.0, t: 0, d: 0.14 }, // G3
      { f: 196.0, t: 0.16, d: 0.14 }, // G3
      { f: 155.56, t: 0.32, d: 0.52 }, // Eb3
    ];
    stabs.forEach(({ f, t, d }) => {
      if (!this.ctx) return;
      [f, f * 1.5, f * 2].forEach((hf, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = hf;
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(idx === 0 ? 780 : 1200, now + t);
        g.gain.setValueAtTime(0.001, now + t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.09 : 0.045, now + t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + d);
        osc.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + t);
        osc.stop(now + t + d + 0.03);
      });
    });
    // Followed immediately by frantic happy chick peep!
    window.setTimeout(() => this.playChickPeep(), 460);
  }

  // ---- MEME: Metallic Frying Pan "CLANG!" (helmet save!) ----
  public playMemeHelmetSave(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [520, 815, 1340, 2110].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.36);
      g.gain.setValueAtTime(0.09 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
    this.playMemeBoing(0.8);
  }

  // ---- MEME: "WEEEEE!" Slide Whistle Stunt (mid-air wheelie!) ----
  public playMemeWheelie(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const vib = this.ctx.createOscillator();
    const vg = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1650, now + 0.34);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.48);
    vib.type = 'sine';
    vib.frequency.value = 14;
    vg.gain.value = 28;
    vib.connect(vg);
    vg.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    vib.start(now);
    osc.stop(now + 0.52);
    vib.stop(now + 0.52);
  }

  // ---- MEME: "FINAL LAP!" Upbeat Racing Chime ----
  public playMemeNearFinish(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  // ---- MEME: Classic Sad Trombone "WAH-WAH-WAH-WAAAAHHH" ----
  private playSadTrombone(delay = 0): void {
    if (!this.ctx || this.muted) return;
    const base = this.ctx.currentTime + delay;
    const notes = [
      { f: 293.66, t: 0, d: 0.24, bend: false }, // D4
      { f: 277.18, t: 0.26, d: 0.24, bend: false }, // C#4
      { f: 261.63, t: 0.52, d: 0.24, bend: false }, // C4
      { f: 246.94, t: 0.78, d: 0.68, bend: true }, // B3 -> slide down
    ];
    notes.forEach(({ f, t, d, bend }) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, base + t);
      if (bend) {
        osc.frequency.linearRampToValueAtTime(f * 0.88, base + t + d);
        const lfo = this.ctx.createOscillator();
        const lg = this.ctx.createGain();
        lfo.frequency.value = 6.2;
        lg.gain.value = 8;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start(base + t);
        lfo.stop(base + t + d + 0.04);
      }
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(980, base + t);
      filt.frequency.linearRampToValueAtTime(480, base + t + d);
      g.gain.setValueAtTime(0.001, base + t);
      g.gain.linearRampToValueAtTime(0.11, base + t + 0.025);
      g.gain.setValueAtTime(0.095, base + t + d * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0008, base + t + d);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(base + t);
      osc.stop(base + t + d + 0.04);
    });
  }

  // ---- MEME: Short cartoon "OOF!" ----
  private playOof(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.16);
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(620, now);
    filt.frequency.exponentialRampToValueAtTime(280, now + 0.16);
    filt.Q.value = 1.6;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playWingSwoosh(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.16);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.16);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  // ---- MEME: Heroic "DING-DING! / Anime Sparkle" Catch ----
  public playCatch(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp MLG hitmarker tick
    const hit = this.ctx.createOscillator();
    const hg = this.ctx.createGain();
    hit.type = 'square';
    hit.frequency.setValueAtTime(2100, now);
    hit.frequency.exponentialRampToValueAtTime(900, now + 0.035);
    hg.gain.setValueAtTime(0.14, now);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    hit.connect(hg);
    hg.connect(this.ctx.destination);
    hit.start(now);
    hit.stop(now + 0.045);

    // Shimmering heroic sparkle arpeggio + celebratory Cha-Ching coin ring!
    const notes = [659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + 0.02 + idx * 0.042;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
    window.setTimeout(() => this.playMemeChaChing(), 110);
  }

  // ---- MEME: Egg Break (crack + rotating Vine Boom / Oof / Womp-Womp!) ----
  public playEggBreak(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Crisp shell crack
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.16);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 950;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    // Rotating hilarious viral meme fail sting (never repeats twice in a row!)
    let pick = Math.floor(Math.random() * 6);
    if (pick === this.lastEggBreakPick) pick = (pick + 1) % 6;
    this.lastEggBreakPick = pick;
    this.lastMemeStingAt = performance.now();

    if (pick === 0) {
      this.playMemeVineBoom(0.28);
    } else if (pick === 1) {
      this.playMemeBruh(0.27);
    } else if (pick === 2) {
      this.playMemeMetalPipe(0.19);
    } else if (pick === 3) {
      this.playMemeTacoBellBong(0.22);
    } else if (pick === 4) {
      this.playMemeErrorChord(0.17);
    } else {
      // Quick double "OOF + womp-womp!"
      this.playOof();
      window.setTimeout(() => {
        if (!this.ctx || this.muted) return;
        const t = this.ctx.currentTime;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(220, t);
        o.frequency.exponentialRampToValueAtTime(145, t + 0.24);
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 640;
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        o.connect(f);
        f.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + 0.28);
      }, 150);
    }
  }

  public playChickPeep(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [0, 0.13].forEach((offset) => {
      if (!this.ctx) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450, t);
      osc.frequency.exponentialRampToValueAtTime(2150, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(1600, t + 0.1);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  // ---- MEME: Iconic MLG Triple Airhorn ("BWAAA-BWAAA-BWAAAA!") ----
  public playHorn(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [
      { off: 0, dur: 0.11 },
      { off: 0.13, dur: 0.11 },
      { off: 0.26, dur: 0.34 },
    ].forEach(({ off, dur }) => {
      if (!this.ctx) return;
      const t = now + off;
      const freqs = [392, 493.88, 587.33, 392 * 1.012];
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2100;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.012);
      gain.gain.setValueAtTime(0.088, t + Math.max(0.02, dur - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      freqs.forEach((f) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, t);
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    });
  }

  public playDogBark(scared: boolean): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = scared ? 'triangle' : 'sawtooth';
    if (scared) {
      // Cartoon startled yelp!
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(1420, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    } else {
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    }
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = scared ? 2400 : 900;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBump(strength = 0.6): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.11);
    gain.gain.setValueAtTime(Math.min(0.24, 0.13 * strength), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    // Layer varied funny meme sound on medium/big bumps (with anti-spam cooldown)!
    if (strength > 0.72 && this.canPlayMemeSting(520)) {
      let pick = Math.floor(Math.random() * 5);
      if (pick === this.lastBumpPick) pick = (pick + 1) % 5;
      this.lastBumpPick = pick;
      if (pick === 0) {
        this.playMemeBoing(Math.min(1.25, strength * 0.82));
      } else if (pick === 1) {
        this.playMemeSlip();
      } else if (pick === 2) {
        this.playMemeVineBoom(0.18);
      } else if (pick === 3) {
        this.playMemePoot();
      } else {
        this.playMemeTacoBellBong(0.14);
      }
    }
  }

  public playWinFanfare(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const seq = [523.25, 659.25, 783.99, 1046.5];
    seq.forEach((f, i) => {
      if (!this.ctx) return;
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
    // Celebratory cash register CHA-CHING + mini airhorn pop!
    window.setTimeout(() => this.playMemeChaChing(), 190);
    window.setTimeout(() => this.playHorn(), 360);
  }

  public playUpgradeBuy(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [660, 880, 1174.66].forEach((f, i) => {
      if (!this.ctx) return;
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  public playDeadpanSilenceCue(): void {
    // Cut music and engine completely dead for comedic timing!
    this.stopEngine();
    this.stopMusic();
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Quick record scratch stop!
    const scratchLen = Math.floor(this.ctx.sampleRate * 0.16);
    const scratchBuf = this.ctx.createBuffer(1, scratchLen, this.ctx.sampleRate);
    const sd = scratchBuf.getChannelData(0);
    for (let i = 0; i < scratchLen; i++) {
      const p = i / scratchLen;
      sd[i] = Math.sin(p * Math.PI * (34 - p * 26)) * (1 - p) * 0.7;
    }
    const sn = this.ctx.createBufferSource();
    sn.buffer = scratchBuf;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.22, now);
    sn.connect(sg);
    sg.connect(this.ctx.destination);
    sn.start(now);

    // Classic sad trombone or disappointed foghorn sting right after the scratch, then awkward crickets!
    if (Math.random() < 0.45) {
      this.playMemeFoghorn(0.18);
    } else {
      this.playSadTrombone(0.18);
    }
    this.playMemeCrickets(1650);
  }

  public playWindGustCue(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = 1.1;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    // Subtle comedic shiver-whistle on strong mountain wind gusts
    if (Math.random() < 0.6) {
      const howl = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      howl.type = 'sine';
      howl.frequency.setValueAtTime(340, now + 0.1);
      howl.frequency.exponentialRampToValueAtTime(640, now + 0.55);
      howl.frequency.exponentialRampToValueAtTime(290, now + 1.05);
      hg.gain.setValueAtTime(0.001, now + 0.1);
      hg.gain.linearRampToValueAtTime(0.04, now + 0.45);
      hg.gain.exponentialRampToValueAtTime(0.0008, now + 1.08);
      howl.connect(hg);
      hg.connect(this.ctx.destination);
      howl.start(now + 0.1);
      howl.stop(now + 1.1);
    }
  }
}
