export class ClockAudio {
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

  suspend() { this.context?.suspend().catch(() => {}); }

  cue(kind) {
    const clock = this.context;
    if (!this.enabled || !clock || clock.state !== 'running') return;
    const tones = {
      pickup: [[420,.035,.05,'triangle']], seat: [[660,.075,.11,'triangle'],[1180,.03,.035,'sine',.026]],
      gap: [[240,.09,.095,'sine',0,160]], collision: [[135,.11,.17,'triangle',0,75]],
      undo: [[380,.06,.08,'triangle',0,270]], run: [[180,.26,.11,'triangle',0,410]],
      tick: [[960,.033,.05,'triangle',0,420]],
      alive: [[523,.22,.13,'sine'],[660,.23,.114,'sine',.11],[784,.3,.10,'triangle',.20]],
      bell: [[880,.29,.12,'sine'],[1320,.38,.055,'sine',.07],[1760,.36,.04,'sine',.09]]
    };
    for (const [frequency, duration, volume, type, delay = 0, endFrequency = frequency] of tones[kind] ?? []) {
      const start = clock.currentTime + delay;
      const oscillator = clock.createOscillator();
      const gain = clock.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain).connect(clock.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + .015);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
  }
}
