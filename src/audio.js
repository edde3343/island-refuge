// Лёгкий процедурный Web Audio синтезатор (без внешних файлов и зависимостей)
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try {
      const saved = localStorage.getItem('island_refuge_sound');
      if (saved === '0') this.enabled = false;
    } catch {}
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    try { localStorage.setItem('island_refuge_sound', this.enabled ? '1' : '0'); } catch {}
  }

  tone(freq, endFreq, dur, type = 'triangle', vol = 0.09) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  hit() { this.tone(180, 95, 0.09, 'square', 0.06); }
  pickup() { this.tone(520, 780, 0.11, 'sine', 0.07); }
  eat() { this.tone(360, 540, 0.12, 'triangle', 0.07); }
  ui() { this.tone(420, 500, 0.06, 'sine', 0.045); }
  campfire() { this.tone(260, 420, 0.25, 'sine', 0.06); }
  quest() {
    this.tone(440, 440, 0.11, 'triangle', 0.07);
    setTimeout(() => this.tone(554, 554, 0.12, 'triangle', 0.07), 90);
    setTimeout(() => this.tone(659, 659, 0.18, 'triangle', 0.08), 180);
  }
  hurt() { this.tone(160, 70, 0.16, 'sawtooth', 0.07); }
  fish() { this.tone(480, 720, 0.14, 'sine', 0.06); }
}

export const sfx = new SoundFX();
