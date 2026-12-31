// Sounds: the fighters' own recordings from the game plus a few synthesised signals, and a quiet looped tune.
export class Sound {
  constructor(assets) { this.assets = assets; this.buffers = {}; this.on = true; this.music = true; this.last = {}; }

  // Browsers allow sound only after a touch.
  unlock() {
    if (!this.ctx) {
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.out = this.ctx.createDynamicsCompressor();
      this.out.connect(this.ctx.destination);
      this.effects = this.ctx.createGain();
      this.effects.connect(this.out);
      this.tune = this.ctx.createGain();
      this.tune.gain.value = 0;
      this.tune.connect(this.out);
      const noise = (this.noise = this.ctx.createBuffer(1, 22050, 44100)), d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      for (const n of this.assets.names('sound.')) this.ctx.decodeAudioData(this.assets.bytes(n).slice().buffer).then((b) => (this.buffers[n.slice(6)] = b), () => {});
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
    this.apply();
  }

  apply() {
    if (!this.ctx) return;
    this.effects.gain.value = this.on ? 0.9 : 0;
    this.tune.gain.setTargetAtTime(this.on && this.music ? 0.16 : 0, this.ctx.currentTime, 0.4);
  }

  hero(id, name, volume = 1) {
    if (!this.ctx || !this.on || volume < 0.03) return;
    const now = this.ctx.currentTime, key = id + name;
    if (now - (this.last[key] || 0) < 0.05) return;
    this.last[key] = now;
    const all = this[key] ??= Object.keys(this.buffers).filter((k) => k === id + '.' + name || k.startsWith(id + '.' + name + '_0'));
    if (!all.length) { delete this[key]; return; }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buffers[all[Math.floor(Math.random() * all.length)]];
    s.playbackRate.value = 0.95 + Math.random() * 0.1;
    g.gain.value = volume * (name === 'attack' ? 0.55 : 0.8);
    s.connect(g).connect(this.effects);
    s.start();
  }

  beep(from, to, length, volume = 0.3, type = 'triangle', delay = 0) {
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.effects);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  hiss(length, frequency, volume) {
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(frequency, t);
    f.frequency.exponentialRampToValueAtTime(120, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    s.connect(f).connect(g).connect(this.effects);
    s.start(t, Math.random() * 0.2, length);
  }

  play(name, volume = 1) {
    if (!this.ctx || !this.on || volume < 0.03) return;
    switch (name) {
      case 'tap': this.beep(420, 260, 0.07, 0.16 * volume); break;
      case 'button': this.beep(520, 780, 0.08, 0.2); break;
      case 'start': [392, 523, 659, 784].forEach((f, i) => this.beep(f, f * 1.01, 0.16, 0.24, 'triangle', i * 0.09)); break;
      case 'pick': this.beep(760, 1180, 0.09, 0.22, 'sine'); this.beep(1180, 1560, 0.1, 0.16, 'sine', 0.06); break;
      case 'kill': [523, 784, 1047].forEach((f, i) => this.beep(f, f, 0.14, 0.26, 'triangle', i * 0.07)); break;
      case 'ready': this.beep(520, 1040, 0.25, 0.2, 'sine'); this.beep(780, 1560, 0.3, 0.12, 'sine', 0.08); break;
      case 'good': [659, 880].forEach((f, i) => this.beep(f, f, 0.18, 0.22, 'triangle', i * 0.12)); break;
      case 'alarm': [440, 370].forEach((f, i) => this.beep(f, f, 0.2, 0.2, 'triangle', i * 0.16)); break;
      case 'tick': this.beep(880, 880, 0.06, 0.18, 'sine'); break;
      case 'boom': this.hiss(0.35, 1400, 0.5 * volume); this.beep(170, 48, 0.3, 0.45 * volume, 'sine'); break;
      case 'crack': this.hiss(0.18, 3200, 0.4 * volume); this.beep(240, 90, 0.14, 0.3 * volume, 'square'); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.beep(f, f, 0.3, 0.26, 'triangle', i * 0.11)); break;
      case 'lose': [440, 392, 330, 262].forEach((f, i) => this.beep(f, f, 0.32, 0.22, 'triangle', i * 0.16)); break;
    }
  }

  // A light eight-bar tune made of plucked notes; scheduled a little ahead, called every frame.
  updateMusic(fight) {
    if (!this.ctx || !this.on || !this.music || this.ctx.state !== 'running') { this.next = 0; return; }
    const step = fight ? 0.2 : 0.26, t = this.ctx.currentTime;
    if (!this.next || this.next < t) { this.next = t + 0.05; this.step ??= 0; }
    while (this.next < t + 0.25) {
      const i = this.step % 64, bar = i >> 3, chords = fight ? [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]] : [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
      const chord = chords[(bar >> 1) % 4], line = [0, 2, 1, 2, 0, 2, 1, 2];
      if (i % 2 === 0) this.pluck(chord[line[(i >> 1) % 8]] + 12, 0.35, 0.5, this.next);
      if (i % 8 === 0 || i % 8 === 5) this.pluck(chord[0] - 24, 0.8, 0.5, this.next, 'sine');
      const melody = [7, -1, 5, 7, 9, -1, 7, 5, 4, -1, -1, 2, 4, 5, 4, -1, 2, -1, 4, 5, 7, -1, 5, 4, 2, -1, -1, 0, 2, -1, -1, -1];
      const m = melody[(i >> 1) % 32];
      if (i % 2 === 0 && m >= 0 && this.step % 128 >= 32) this.pluck((fight ? 69 : 72) + m, 0.45, 0.5, this.next, 'triangle');
      if (fight && i % 4 === 2) this.shaker(this.next);
      this.step++;
      this.next += step;
    }
  }

  pluck(note, volume, length, t, type = 'triangle') {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((note - 69) / 12);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(this.tune);
    o.start(t);
    o.stop(t + length);
  }

  shaker(t) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = 6000;
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    s.connect(f).connect(g).connect(this.tune);
    s.start(t, 0, 0.07);
  }

  buzz(ms) { if (this.on) try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } }
}
