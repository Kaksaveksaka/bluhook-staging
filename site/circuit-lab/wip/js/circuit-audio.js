export class CircuitAudio {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  warm() {
    if (!this.enabled) return;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      this.context ??= new Audio();
      this.context.resume().catch(() => {});
    } catch {}
  }

  suspend() {
    this.context?.suspend().catch(() => {});
  }

  cue(kind) {
    const ctx = this.context;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    const tones = {
      pickup: [[460, 0.035, 0.05, 'triangle']],
      place: [[640, 0.06, 0.1, 'triangle'], [980, 0.035, 0.04, 'sine', 0.02]],
      rotate: [[540, 0.045, 0.07, 'triangle', 0, 680]],
      remove: [[340, 0.06, 0.07, 'triangle', 0, 220]],
      switch: [[720, 0.04, 0.08, 'square', 0, 880]],
      undo: [[380, 0.06, 0.08, 'triangle', 0, 260]],
      warn: [[170, 0.12, 0.14, 'sawtooth', 0, 110]],
      win: [
        [523.25, 0.16, 0.11, 'sine', 0],
        [659.25, 0.18, 0.11, 'sine', 0.09],
        [783.99, 0.22, 0.11, 'triangle', 0.18],
        [1046.5, 0.34, 0.12, 'sine', 0.27]
      ]
    };
    for (const [freq, dur, vol, type, delay = 0, endFreq = freq] of tones[kind] ?? []) {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    }
  }
}
