// Tiny WebAudio synth: no assets, everything is oscillators and filtered noise.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startWaves();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol = 0.2, freq = 800, q = 0.8, delay = 0, sweepTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  startWaves() {
    // A slow breathing noise bed that reads as shoreline water.
    const len = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.96 + white * 0.04;
      data[i] = last * 3.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
  }

  cast() { this.noise(0.45, 0.16, 500, 1.4, 0, 2200); }
  splash(big = false) {
    this.noise(big ? 0.55 : 0.32, big ? 0.34 : 0.22, 900, 0.7, 0, 260);
    this.tone(320, 0.18, 'sine', 0.08, 120);
  }
  nibble() { this.tone(660, 0.09, 'sine', 0.1, 520); }
  bite() {
    this.tone(988, 0.14, 'triangle', 0.24);
    this.tone(1319, 0.2, 'triangle', 0.22, null, 0.09);
    this.splash(false);
  }
  hook() { this.tone(523, 0.12, 'square', 0.1, 784); this.noise(0.15, 0.18, 1400, 1, 0, 500); }
  reelClick() { this.noise(0.035, 0.07, 2400, 2.5); }
  strain(level) { this.tone(90 + level * 130, 0.12, 'sawtooth', 0.035 + level * 0.05); }
  snap() {
    this.noise(0.12, 0.3, 3000, 1.2, 0, 500);
    this.tone(740, 0.35, 'sawtooth', 0.12, 110, 0.02);
  }
  escape() { this.tone(392, 0.3, 'sine', 0.14, 196); this.splash(false); }
  coin() { this.tone(1568, 0.1, 'triangle', 0.16); this.tone(2093, 0.22, 'triangle', 0.16, null, 0.07); }
  buy() { this.coin(); this.tone(1047, 0.18, 'triangle', 0.14, null, 0.14); }
  deny() { this.tone(196, 0.18, 'square', 0.1, 147); }
  fanfare(rarity = 0) {
    const base = [523, 659, 784, 1047, 1319, 1568];
    const n = 3 + Math.min(3, rarity);
    for (let i = 0; i < n; i++) this.tone(base[i], 0.34, 'triangle', 0.2, null, i * 0.11);
    if (rarity >= 3) this.noise(0.8, 0.1, 5200, 0.6, 0.2, 8000);
  }
  ui() { this.tone(740, 0.07, 'triangle', 0.1, 880); }
  dayEnd(win) {
    const notes = win ? [392, 523, 659, 784] : [392, 330, 262, 196];
    notes.forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.18, null, i * 0.16));
  }
}
