export class AudioEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.engineOscillator = null;
    this.engineGain = null;
    this.sirenOscillator = null;
    this.sirenGain = null;
    this.sirenTimer = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensure() {
    if (!this.context) {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContextClass) return null;
      try {
        this.context = new AudioContextClass();
        this.master = this.context.createGain();
        this.master.gain.value = this.muted ? 0 : 0.22;
        this.master.connect(this.context.destination);
      } catch {
        this.context = null;
        this.master = null;
        return null;
      }
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    this.startMusic();
    return this.context;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.context) {
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.22, now, 0.025);
    }
  }

  tone(frequency, duration, type = 'sine', volume = 0.1) {
    if (!this.context || !this.master || !Number.isFinite(frequency)) return;
    try {
      const now = this.context.currentTime;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.04, duration));
      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(now);
      oscillator.stop(now + Math.max(0.05, duration) + 0.02);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    } catch {
      // Audio is an enhancement; a browser audio failure should not interrupt play.
    }
  }

  blip(frequency, duration = 0.12, type = 'sine') {
    this.tone(frequency, duration, type, 0.11);
  }

  engineHum(speed01) {
    if (!this.context || !this.master) return;
    const level = Math.max(0, Math.min(1, Number(speed01) || 0));
    try {
      if (level <= 0.01) {
        if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.08);
        if (this.engineOscillator) {
          this.engineOscillator.stop(this.context.currentTime + 0.3);
          this.engineOscillator = null;
          this.engineGain = null;
        }
        return;
      }
      if (!this.engineOscillator) {
        this.engineOscillator = this.context.createOscillator();
        this.engineGain = this.context.createGain();
        this.engineOscillator.type = 'sawtooth';
        this.engineGain.gain.value = 0.0001;
        this.engineOscillator.connect(this.engineGain);
        this.engineGain.connect(this.master);
        this.engineOscillator.start();
        this.engineOscillator.onended = () => {
          this.engineOscillator?.disconnect();
          this.engineGain?.disconnect();
        };
      }
      const now = this.context.currentTime;
      this.engineOscillator.frequency.setTargetAtTime(48 + level * 92, now, 0.07);
      this.engineGain.gain.setTargetAtTime(0.018 + level * 0.055, now, 0.08);
    } catch {
      this.engineOscillator = null;
      this.engineGain = null;
    }
  }

  siren(on) {
    if (!this.context || !this.master) return;
    if (!on) {
      if (this.sirenTimer) clearInterval(this.sirenTimer);
      this.sirenTimer = null;
      try {
        this.sirenGain?.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.04);
        this.sirenOscillator?.stop(this.context.currentTime + 0.2);
      } catch {
        // The oscillator may already have stopped.
      }
      this.sirenOscillator = null;
      this.sirenGain = null;
      return;
    }
    if (this.sirenOscillator) return;
    try {
      this.sirenOscillator = this.context.createOscillator();
      this.sirenGain = this.context.createGain();
      this.sirenOscillator.type = 'square';
      this.sirenGain.gain.value = 0.0001;
      this.sirenOscillator.connect(this.sirenGain);
      this.sirenGain.connect(this.master);
      this.sirenOscillator.start();
      let high = false;
      const sweep = () => {
        if (!this.sirenOscillator || !this.context) return;
        const now = this.context.currentTime;
        high = !high;
        this.sirenOscillator.frequency.setTargetAtTime(high ? 920 : 620, now, 0.05);
        this.sirenGain.gain.setTargetAtTime(0.035, now, 0.025);
      };
      sweep();
      this.sirenTimer = setInterval(sweep, 340);
    } catch {
      this.sirenOscillator = null;
      this.sirenGain = null;
      this.sirenTimer = null;
    }
  }

  startMusic() {
    if (this.musicTimer || !this.context) return;
    const bassline = [55, 65.41, 73.42, 49, 55, 82.41, 73.42, 65.41];
    this.musicTimer = setInterval(() => {
      if (!this.context || this.context.state === 'closed') return;
      this.tone(bassline[this.musicStep % bassline.length], 0.24, 'triangle', 0.035);
      this.musicStep += 1;
    }, 420);
  }

  crash() {
    this.blip(105, 0.28, 'sawtooth');
    if (this.context) setTimeout(() => this.blip(62, 0.22, 'triangle'), 80);
  }

  pickup() {
    this.blip(660, 0.08, 'sine');
    if (this.context) setTimeout(() => this.blip(880, 0.1, 'sine'), 65);
  }

  success() {
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      if (this.context) setTimeout(() => this.blip(frequency, 0.18, 'triangle'), index * 120);
    });
  }
}
