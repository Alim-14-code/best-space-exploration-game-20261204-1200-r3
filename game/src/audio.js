// Procedural sound: no audio files, everything is a WebAudio oscillator.
// Audio starts only after the first key or click (browsers demand a gesture).

export class TugAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustGain = null;
    this.thrustOsc = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // A low thrust hum that follows the throttle: created once, gain rides 0..1.
      this.thrustOsc = this.ctx.createOscillator();
      this.thrustOsc.type = 'sawtooth';
      this.thrustOsc.frequency.value = 52;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      this.thrustGain = this.ctx.createGain();
      this.thrustGain.gain.value = 0;
      this.thrustOsc.connect(filter);
      filter.connect(this.thrustGain);
      this.thrustGain.connect(this.ctx.destination);
      this.thrustOsc.start();
    } catch (e) {
      this.ctx = null;
    }
  }

  setThrust(level) {
    if (!this.ctx || !this.thrustGain) return;
    const target = this.muted ? 0 : Math.min(0.09, level * 0.09);
    this.thrustGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    if (this.thrustOsc) this.thrustOsc.frequency.setTargetAtTime(52 + level * 30, this.ctx.currentTime, 0.1);
  }

  blip(freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol || 0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch (e) { /* sound is garnish, never fatal */ }
  }

  grappleHit() { this.blip(180, 0.12, 'square', 0.1); this.blip(90, 0.18, 'triangle', 0.1); }
  sale() { this.blip(660, 0.1, 'sine', 0.09); setTimeout(() => this.blip(880, 0.16, 'sine', 0.09), 90); }
  alarm() { this.blip(440, 0.22, 'sawtooth', 0.07); setTimeout(() => this.blip(330, 0.22, 'sawtooth', 0.07), 240); }
  buy() { this.blip(520, 0.08, 'triangle', 0.09); setTimeout(() => this.blip(780, 0.12, 'triangle', 0.09), 70); }
  denied() { this.blip(140, 0.16, 'square', 0.08); }
  dock() { this.blip(392, 0.12, 'sine', 0.08); setTimeout(() => this.blip(523, 0.18, 'sine', 0.08), 110); }
}
