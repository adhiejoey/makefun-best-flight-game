// Dawn Valley Run — synthesised sound. One job: engine hum, wind, chimes and
// thuds from WebAudio oscillators and noise, no audio files, no network.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
  }

  /** Must be called from a user gesture at least once. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    // Engine: a sawtooth plus a sub octave, pitch follows RPM.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(ctx.destination);
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 35;
    const sub = ctx.createGain();
    sub.gain.value = 0.5;
    this.engineOsc.connect(this.engineGain);
    this.engineOsc2.connect(sub);
    sub.connect(this.engineGain);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Wind: looped noise through a low-pass, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 420;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    src.start();
  }

  /** Per-frame engine/wind levels from the plane. */
  update(plane, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = plane.rpm;
    this.engineOsc.frequency.setTargetAtTime(55 + rpm * 95, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(28 + rpm * 48, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + rpm * 0.05 : 0, t, 0.1);
    const wind = flying ? Math.min(0.16, (plane.speed / 78) * 0.16) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(300 + plane.speed * 9, t, 0.1);
  }

  blip(freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  ring() {
    this.blip(880, 0.25, 'sine', 0.25);
    setTimeout(() => this.blip(1318, 0.35, 'sine', 0.22), 90);
  }

  land() {
    this.blip(220, 0.4, 'triangle', 0.3);
    setTimeout(() => this.blip(330, 0.5, 'triangle', 0.25), 120);
  }

  crash() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const len = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 0.4;
    src.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, t, 0.05);
      if (this.windGain) this.windGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return this.muted;
  }
}
