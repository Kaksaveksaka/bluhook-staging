export class KeySound {
  enabled = true;
  context = null;
  noise = null;
  samples = new Map();
  samplesLoading = false;

  wake() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this.enabled || !Audio) return;
    try {
      this.context ??= new Audio();
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
      if (!this.samplesLoading) {
        this.samplesLoading = true;
        for (const cue of ['insert', 'open']) this.loadSample(cue);
      }
    } catch {
      // Sound is optional in a browser without Web Audio.
    }
  }

  async loadSample(cue) {
    const asset = document.getElementById(`audio-${cue}`);
    try {
      const response = await fetch(asset.src);
      if (!response.ok) return;
      const clip = await this.context.decodeAudioData(await response.arrayBuffer());
      const samples = clip.getChannelData(0);
      const firstTransient = samples.findIndex(value => Math.abs(value) > .035);
      const offset = Math.max(0, firstTransient / clip.sampleRate - .02);
      this.samples.set(cue, {clip, offset});
    } catch {
      // Keep the rest of the game's sounds available if a clip fails to load.
    }
  }

  playSample(cue, time) {
    const sample = this.samples.get(cue);
    if (!sample) return;
    const ctx = this.context;
    const source = ctx.createBufferSource();
    const volume = ctx.createGain();
    source.buffer = sample.clip;
    const duration = Math.min(cue === 'insert' ? .82 : Infinity, sample.clip.duration - sample.offset);
    volume.gain.setValueAtTime(cue === 'insert' ? .58 : .78, time);
    volume.gain.setTargetAtTime(.001, time + Math.max(0, duration - .035), .01);
    source.connect(volume).connect(ctx.destination);
    source.start(time, sample.offset, duration);
  }

  tone(from, to, time, duration, loudness, shape = 'sine') {
    const ctx = this.context;
    const wave = ctx.createOscillator();
    const volume = ctx.createGain();
    wave.type = shape;
    wave.frequency.setValueAtTime(from, time);
    wave.frequency.exponentialRampToValueAtTime(to, time + duration);
    volume.gain.setValueAtTime(0.001, time);
    volume.gain.exponentialRampToValueAtTime(loudness, time + Math.min(0.006, duration / 2));
    volume.gain.exponentialRampToValueAtTime(0.001, time + duration);
    wave.connect(volume).connect(ctx.destination);
    wave.start(time);
    wave.stop(time + duration);
  }

  grit(time, duration, loudness, frequency) {
    const ctx = this.context;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .24), ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    noise.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(loudness, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(time);
    noise.stop(time + duration);
  }

  play(cue, height = 0) {
    if (!this.enabled || this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    switch (cue) {
      case 'swipe': this.tone(330, 180, now, .065, .055, 'triangle'); break;
      case 'select': this.grit(now, .046, .13, 1450); this.tone(290, 130, now, .039, .04); break;
      case 'level': {
        const note = 280 + 76 * height;
        this.grit(now, .045, .15, 1650);
        this.tone(note, note * .67, now, .085, .08, 'triangle');
        break;
      }
      case 'preview': this.tone(240, 590, now, .12, .08, 'triangle'); break;
      case 'confirm': this.tone(330, 550, now, .14, .075, 'triangle'); break;
      case 'print': this.tone(150, 185, now, .085, .055, 'triangle'); this.grit(now, .09, .085, 890); break;
      case 'pin': this.grit(now, .028, .065, 2400 + height * 160); this.tone(760 + height * 45, 540 + height * 35, now, .032, .028); break;
      case 'align': this.tone(520, 780, now, .075, .055, 'triangle'); break;
      case 'turn': this.grit(now, .14, .09, 1120); this.tone(240, 390, now, .13, .048, 'triangle'); break;
      case 'jam': this.grit(now, .065, .18, 720); this.tone(175, 115, now, .08, .085, 'triangle'); break;
      case 'insert':
      case 'open': this.playSample(cue, now); break;
      case 'snap': this.grit(now, .16, .35, 3100); this.tone(205, 75, now, .19, .12, 'triangle'); break;
    }
  }
}
