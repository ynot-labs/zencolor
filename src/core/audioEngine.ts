/**
 * Zen Pigment — Procedural ASMR Web Audio Engine
 *
 * Lossless TypeScript migration from verified `chroma-atelier` (`play-zen.html` / `audioEngine.js`).
 * Zero external MP3 overhead, instant load, Safari/iOS safe unlock, global mute & visibility pause.
 * Uses Japanese D-E-G-A-D pentatonic wind-chime/koto chord for 90%+ results (Doc 04 §1).
 */

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private stirNode: AudioBufferSourceNode | null = null;
  private stirGain: GainNode | null = null;
  private stirFilter: BiquadFilterNode | null = null;
  private lastDripTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const win = window as WebkitWindow;
      const AudioCtx = window.AudioContext || win.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.stirGain && this.ctx) {
      this.stirGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
    if (this.ctx) {
      if (muted && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!muted && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  /**
   * Satisfying ceramic liquid paint droplet plop (pitch rises subtly with fillRatio).
   */
  public playDrip(fillRatio = 0.2): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    if (now - this.lastDripTime < 0.065) return;
    this.lastDripTime = now;

    // Bubble plop sine sweep
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const baseFreq = 260 + fillRatio * 180 + (Math.random() - 0.5) * 45;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);

    // Subtle soft air-squirt click
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(140, now);
    clickOsc.frequency.exponentialRampToValueAtTime(65, now + 0.03);
    clickGain.gain.setValueAtTime(0.05, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    clickOsc.connect(clickGain);
    clickGain.connect(this.ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.04);
  }

  /**
   * Continuous viscous paint-stirring ASMR sound modulated by stir velocity (0..1).
   */
  public updateStir(intensity: number): void {
    if (this.muted || intensity <= 0.02) {
      if (this.stirGain && this.ctx) {
        this.stirGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }

    this.unlock();
    if (!this.ctx) return;

    if (!this.stirNode) {
      // Create looped brown-ish filtered noise buffer
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        const next = (lastOut + 0.06 * white) / 1.06;
        lastOut = next;
        data[i] = next * 2.8;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();

      this.stirNode = src;
      this.stirFilter = filter;
      this.stirGain = gain;
    }

    if (!this.stirFilter || !this.stirGain) return;

    const now = this.ctx.currentTime;
    const clamped = Math.min(1, intensity);
    this.stirFilter.frequency.setTargetAtTime(240 + clamped * 460, now, 0.05);
    this.stirGain.gain.setTargetAtTime(0.04 + clamped * 0.13, now, 0.05);
  }

  /**
   * Pressurized spray-paint / dip finish sound.
   */
  public playSpray(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const duration = 0.65;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + duration);
    filter.Q.value = 0.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  /**
   * Crisp wooden/jade tick for accuracy score roll-up.
   */
  public playScoreTick(progress01: number): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420 + progress01 * 480, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Final result chord (Doc 04 §1 / play-zen.html):
   * - 90%+ (3★ 極): Japanese pentatonic wind-chime/koto D5-E5-G5-A5-D6
   * - 75-89% (Pass): Warm wooden triad A4-D5-E5
   * - < 75% (Retry): Restrained low mokugyo C4 -> Bb3
   */
  public playResult(score: number): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const notes: readonly number[] =
      score >= 90
        ? [587.33, 659.25, 783.99, 880.0, 1174.66] // D5-E5-G5-A5-D6 pentatonic
        : score >= 75
          ? [440.0, 587.33, 659.25] // A4-D5-E5 warm triad
          : [261.63, 233.08]; // C4 -> Bb3 gentle try-again

    const ctx = this.ctx;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = score >= 75 ? 'triangle' : 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /**
   * Solid wooden hanko seal pressing gently onto washi paper + faint koto harmonic (Doc 05 §2).
   */
  public playHankoStamp(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Soft low-pitched wooden thump
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(58, now + 0.09);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.2, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(thudGain);
    thudGain.connect(this.ctx.destination);
    thud.start(now);
    thud.stop(now + 0.16);

    // Subtle koto harmonic bloom (D6)
    const harm = this.ctx.createOscillator();
    const harmGain = this.ctx.createGain();
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(1174.66, now + 0.02);
    harmGain.gain.setValueAtTime(0.001, now + 0.02);
    harmGain.gain.linearRampToValueAtTime(0.055, now + 0.045);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    harm.connect(harmGain);
    harmGain.connect(this.ctx.destination);
    harm.start(now + 0.02);
    harm.stop(now + 0.45);
  }

  public dispose(): void {
    if (this.stirNode) {
      try {
        this.stirNode.stop();
      } catch {
        // ignore if already stopped
      }
      this.stirNode.disconnect();
      this.stirNode = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
