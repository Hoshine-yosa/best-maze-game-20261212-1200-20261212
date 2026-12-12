// All sound is synthesized with WebAudio: soft stone footsteps, ember
// chimes, a creaking brass gate, the warden's sting and a low gallery drone.
// No audio files, nothing loaded. The context starts on the first gesture.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.lastStepAt = 0;
    this.lastBumpAt = 0;
  }

  /** Create the context inside a user gesture; safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startDrone();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
    return this.muted;
  }

  /** A slow two-oscillator drone: the sound of a flooded stone gallery. */
  startDrone() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    for (const freq of [55, 82.5, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();
    filter.connect(gain);
    gain.connect(this.master);
  }

  /** One enveloped oscillator note. */
  tone(freq, { type = 'sine', dur = 0.18, vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Filtered noise burst: footsteps, flares, gate creaks. */
  noise({ dur = 0.15, vol = 0.15, from = 800, to = 200, delay = 0, q = 1 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
  }

  step(dashing) {
    const now = performance.now();
    if (now - this.lastStepAt < (dashing ? 150 : 230)) return;
    this.lastStepAt = now;
    this.noise({ dur: 0.07, vol: dashing ? 0.10 : 0.06, from: 500, to: 180 });
  }

  bump() {
    const now = performance.now();
    if (now - this.lastBumpAt < 180) return;
    this.lastBumpAt = now;
    this.tone(90, { type: 'triangle', dur: 0.1, vol: 0.12, slideTo: 60 });
  }

  ember() {
    this.tone(880, { dur: 0.22, vol: 0.16 });
    this.tone(1318, { dur: 0.3, vol: 0.12, delay: 0.06 });
  }

  key() {
    for (const [i, freq] of [659, 880, 1174].entries()) {
      this.tone(freq, { type: 'triangle', dur: 0.28, vol: 0.18, delay: i * 0.09 });
    }
  }

  gate() {
    this.noise({ dur: 0.7, vol: 0.16, from: 300, to: 90, q: 6 });
    this.tone(73, { type: 'sawtooth', dur: 0.7, vol: 0.05, slideTo: 49 });
    this.tone(523, { dur: 0.4, vol: 0.14, delay: 0.45 });
  }

  locked() {
    this.tone(196, { type: 'square', dur: 0.12, vol: 0.07 });
    this.tone(185, { type: 'square', dur: 0.16, vol: 0.07, delay: 0.13 });
  }

  compass() {
    this.tone(1568, { dur: 0.5, vol: 0.1 });
    this.tone(2093, { dur: 0.6, vol: 0.06, delay: 0.08 });
  }

  flare() {
    this.noise({ dur: 0.55, vol: 0.2, from: 2400, to: 500 });
    this.tone(392, { dur: 0.5, vol: 0.08, slideTo: 784 });
  }

  pad() {
    this.tone(330, { dur: 0.35, vol: 0.14, slideTo: 990 });
    this.tone(990, { dur: 0.3, vol: 0.08, delay: 0.18, slideTo: 495 });
  }

  wardenNear() {
    this.tone(110, { type: 'sawtooth', dur: 0.4, vol: 0.045, slideTo: 104 });
  }

  wardenHit() {
    this.tone(220, { type: 'sawtooth', dur: 0.5, vol: 0.22, slideTo: 55 });
    this.noise({ dur: 0.4, vol: 0.18, from: 900, to: 120 });
  }

  win() {
    for (const [i, freq] of [523, 659, 784, 1046, 1318].entries()) {
      this.tone(freq, { type: 'triangle', dur: 0.55, vol: 0.18, delay: i * 0.11 });
    }
  }

  gameOver() {
    for (const [i, freq] of [392, 330, 262, 196].entries()) {
      this.tone(freq, { type: 'triangle', dur: 0.6, vol: 0.16, delay: i * 0.18 });
    }
  }

  click() {
    this.tone(740, { type: 'triangle', dur: 0.08, vol: 0.1 });
  }
}
