const chimes = {
  checkpoint: [520, 740], switch: [455, 690], heal: [587, 784],
  key: [660, 880, 1046], win: [520, 660, 875],
};

export function createMazeAudio() {
  let context, output, noise;
  let enabled = true;
  const playedAt = new Map();

  function unlock() {
    if (!enabled) return;
    const SoundContext = window.AudioContext || window.webkitAudioContext;
    if (!SoundContext) return;
    if (!context) {
      context = new SoundContext();
      output = context.createGain();
      output.gain.value = .65;
      output.connect(context.destination);
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .34), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function setEnabled(value) {
    enabled = value;
    if (output) output.gain.setTargetAtTime(value ? .65 : 0, context.currentTime, .008);
  }

  function envelope(start, duration, volume) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .007);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(output);
    return gain;
  }

  function tone(start, duration, from, to, volume, type = 'sine') {
    const voice = context.createOscillator();
    const gain = envelope(start, duration, volume);
    voice.type = type;
    voice.frequency.setValueAtTime(from, start);
    voice.frequency.exponentialRampToValueAtTime(to, start + duration);
    voice.connect(gain);
    voice.onended = () => gain.disconnect();
    voice.start(start);
    voice.stop(start + duration);
  }

  function texture(start, duration, from, to, volume, filterType = 'bandpass') {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = envelope(start, duration, volume);
    source.buffer = noise;
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    source.connect(filter).connect(gain);
    source.onended = () => { filter.disconnect(); gain.disconnect(); };
    source.start(start, 0, duration);
  }

  function play(event) {
    if (!event || !enabled || context?.state !== 'running') return;
    const t = context.currentTime;
    const cooldown = event === 'glassBreak' ? .08 : .12;
    if (t - (playedAt.get(event) ?? -Infinity) < cooldown) return;
    playedAt.set(event, t);
    if (chimes[event]) chimes[event].forEach((pitch, i) => tone(t + i * .072, .16, pitch, pitch, .085));
    switch (event) {
      case 'crack': texture(t, .055, 3600, 1550, .13); tone(t, .046, 1420, 1180, .052, 'triangle'); break;
      case 'glassBreak':
        texture(t, .23, 5900, 2400, .25, 'highpass');
        [2100, 2950, 3560].forEach((pitch, i) => tone(t + i * .025, .12, pitch, pitch * .93, .042, 'triangle'));
        break;
      case 'mud': texture(t, .21, 330, 115, .22, 'lowpass'); tone(t, .16, 205, 65, .115); break;
      case 'ice': texture(t, .19, 2700, 5400, .075); tone(t, .12, 800, 1170, .025); break;
      case 'belt':
        [0, .037, .074].forEach(offset => texture(t + offset, .042, 1600, 740, .11));
        break;
      case 'wall': tone(t, .066, 330, 177, .075, 'triangle'); break;
      case 'bumper': tone(t, .20, 260, 680, .10, 'triangle'); tone(t + .03, .13, 470, 300, .059); break;
      case 'portal': texture(t, .22, 700, 2300, .13); tone(t, .24, 250, 1040, .10, 'triangle'); break;
      case 'switch': texture(t, .095, 2100, 630, .10); break;
      case 'damage':
      case 'lastHeart':
        texture(t, .105, 1900, 470, .24);
        tone(t, .19, 480, 118, .13, 'triangle');
        if (event === 'lastHeart') tone(t + .105, .25, 185, 48, .145);
        break;
      case 'saw': texture(t, .18, 2400, 740, .14); tone(t, .14, 390, 220, .045, 'sawtooth'); break;
      case 'laser': tone(t, .15, 2000, 340, .065, 'triangle'); break;
      case 'well': tone(t, .26, 420, 72, .1); break;
      case 'crash': texture(t, .13, 840, 310, .14, 'lowpass'); tone(t, .14, 190, 74, .11); break;
      case 'fall': tone(t, .20, 300, 55, .13); tone(t + .14, .09, 89, 55, .06); break;
    }
  }
  return {unlock, setEnabled, play};
}
