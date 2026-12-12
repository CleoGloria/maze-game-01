// WebAudio synth: no audio files. Soft paper-and-brass sounds for steps, ink,
// keys, gates, shards, snares, guardian catches and the golden-door fanfare,
// over a quiet two-note lantern hum. Created on first user gesture.

export class Synth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambient = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startAmbient();
      return true;
    } catch {
      return false;
    }
  }

  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.018;
    gain.connect(this.master);
    const osc = [];
    for (const freq of [196, 294]) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(gain);
      o.start();
      osc.push(o);
    }
    this.ambient = { gain, osc };
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + seconds);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  noise(seconds, { gain = 0.1, delay = 0, freq = 900 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(t0);
  }

  play(eventName) {
    if (!this.ensure()) return;
    switch (eventName) {
      case 'step': this.noise(0.05, { gain: 0.025, freq: 500 + Math.random() * 300 }); break;
      case 'ink': this.noise(0.09, { gain: 0.02, freq: 1800 }); break;
      case 'shard': this.tone(1318, 0.22, { gain: 0.12 }); this.tone(1975, 0.3, { gain: 0.08, delay: 0.06 }); break;
      case 'key': this.tone(880, 0.14, { type: 'triangle', gain: 0.16 }); this.tone(1174, 0.22, { type: 'triangle', gain: 0.14, delay: 0.09 }); break;
      case 'gate':
        this.noise(0.28, { gain: 0.12, freq: 320 });
        this.tone(392, 0.3, { type: 'triangle', gain: 0.14, delay: 0.05 });
        this.tone(587, 0.36, { type: 'triangle', gain: 0.12, delay: 0.16 });
        break;
      case 'locked': this.tone(196, 0.16, { type: 'square', gain: 0.05 }); this.noise(0.08, { gain: 0.06, freq: 700 }); break;
      case 'oil': this.tone(659, 0.25, { gain: 0.1, slide: 220 }); break;
      case 'snare': this.noise(0.18, { gain: 0.14, freq: 2400 }); this.tone(330, 0.2, { type: 'sawtooth', gain: 0.05, slide: -140 }); break;
      case 'hurt':
        this.tone(220, 0.4, { type: 'sawtooth', gain: 0.12, slide: -110 });
        this.noise(0.25, { gain: 0.12, freq: 400 });
        break;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((f, i) =>
          this.tone(f, 0.5, { type: 'triangle', gain: 0.15, delay: i * 0.13 }));
        this.noise(0.7, { gain: 0.04, freq: 3200, delay: 0.2 });
        break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) =>
        this.tone(f, 0.55, { type: 'triangle', gain: 0.13, delay: i * 0.22 })); break;
      case 'flare': this.noise(0.35, { gain: 0.16, freq: 2600 }); this.tone(1568, 0.4, { gain: 0.1, slide: -600 }); break;
      case 'click': this.tone(740, 0.07, { type: 'triangle', gain: 0.08 }); break;
      default: break;
    }
  }
}
