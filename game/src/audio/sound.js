// Gizmo Foundry audio: every sound is synthesized with WebAudio. Creaks rise
// with beam stress, snaps fire on breaks, thuds on impacts, motors hum.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.motorNodes = null;
    this.creakNodes = null;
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
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  noiseBuffer(seconds = 0.3) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  click() {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.value = 660;
    g.gain.setValueAtTime(0.15, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.07);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  snap() {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.12);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  thud(strength = 1) {
    if (!this.ctx || this.muted) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, this.ctx.currentTime + 0.16);
    g.gain.setValueAtTime(0.45 * Math.min(1, strength), this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.2);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.22);
  }

  whoosh() {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, this.ctx.currentTime + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.35, this.ctx.currentTime + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
  }

  boom() {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.7);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.8, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.7);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start();
    this.thud(1);
  }

  chime(stars) {
    if (!this.ctx || this.muted) return;
    const notes = [523, 659, 784];
    notes.slice(0, stars).forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  /** A continuous creak whose pitch follows the highest beam stress. */
  setCreak(stress, running) {
    if (!this.ctx || this.muted) {
      this.stopCreak();
      return;
    }
    if (!running || stress < 0.45) {
      this.stopCreak();
      return;
    }
    if (!this.creakNodes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start();
      this.creakNodes = { osc, filter, g };
    }
    const n = this.creakNodes;
    n.osc.frequency.setTargetAtTime(70 + stress * 160, this.ctx.currentTime, 0.1);
    n.g.gain.setTargetAtTime(0.05 + stress * 0.08, this.ctx.currentTime, 0.1);
  }

  stopCreak() {
    if (!this.creakNodes) return;
    try {
      this.creakNodes.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      const nodes = this.creakNodes;
      this.creakNodes = null;
      setTimeout(() => {
        try { nodes.osc.stop(); } catch { /* already stopped */ }
      }, 400);
    } catch { /* audio already gone */ }
  }

  /** A low motor hum while any motor wheel is driving. */
  setMotorHum(on) {
    if (!this.ctx || this.muted || !on) {
      if (this.motorNodes) {
        try { this.motorNodes.osc.stop(); } catch { /* already stopped */ }
        this.motorNodes = null;
      }
      return;
    }
    if (this.motorNodes) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 90;
    const g = this.ctx.createGain();
    g.gain.value = 0.06;
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    this.motorNodes = { osc, g };
  }
}
