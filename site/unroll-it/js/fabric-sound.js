export function createFabricAudio(isEnabled) {
  let audio;
  let texture;

  function wake() {
    if (!isEnabled()) return false;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    try {
      audio ??= new Audio();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      return true;
    } catch { return false; }
  }

  function tone(pitch, finish, start, length, volume, type = 'sine') {
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(pitch, start);
    voice.frequency.exponentialRampToValueAtTime(finish, start + length);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.connect(gain).connect(audio.destination);
    voice.start(start);
    voice.stop(start + length + 0.01);
  }

  function roll(rewind, duration, index) {
    if (!wake()) return;
    const now = audio.currentTime;
    const length = Math.max(0.16, duration / 1000);
    if (!texture) {
      texture = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const samples = texture.getChannelData(0);
      let textureSample = 0;
      for (let n = 0; n < samples.length; n++) {
        textureSample = (textureSample + 0.13 * (Math.random() * 2 - 1)) / 1.13;
        samples[n] = textureSample * (0.72 + 0.28 * Math.sin(n / 37));
      }
    }
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const envelope = audio.createGain();
    source.buffer = texture;
    filter.type = 'bandpass';
    filter.Q.value = 0.44;
    filter.frequency.setValueAtTime(rewind ? 2800 : 1100, now);
    filter.frequency.exponentialRampToValueAtTime(rewind ? 820 : 3800, now + length);
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.linearRampToValueAtTime(0.47, now + length * 0.36);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + length);
    source.connect(filter).connect(envelope).connect(audio.destination);
    source.start(now);
    source.stop(now + length + 0.01);
    tone(rewind ? 295 : 188, rewind ? 136 : 95, now, 0.09, 0.14, 'triangle');
    const pitch = 300 * Math.pow(1.09, index);
    tone(rewind ? pitch * 0.67 : pitch, rewind ? 124 : pitch * 0.70, now + length * 0.87, 0.14, 0.11);
  }

  function cue(kind) {
    if (!wake()) return;
    const now = audio.currentTime;
    const notes = kind === 'win' ? [440, 554.37, 659.25, 880] : kind === 'hint' ? [523.25, 659.25] : [330, 220];
    notes.forEach((pitch, index) => tone(pitch, pitch * 0.995, now + index * 0.075, kind === 'win' ? 0.46 : 0.15, 0.075, index === 0 ? 'triangle' : 'sine'));
  }
  function suspend() {
    audio?.suspend?.().catch?.(() => {});
  }
  function resume() {
    if (isEnabled() && audio?.state === 'suspended') audio.resume().catch(() => {});
  }
  return { roll, cue, suspend, resume };
}
