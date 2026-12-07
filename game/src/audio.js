// All sound is synthesised with WebAudio — no audio files, no network. Everything is
// guarded so a missing or blocked AudioContext never breaks the game. M toggles mute.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || !master) return;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, type = 'bandpass') {
    const c = ensure();
    if (!c || !master) return;
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
      if (!muted) unlock();
    },
    isMuted() {
      return muted;
    },
    kick(power = 1) {
      noise(0.09, 0.5 * power, 300, 'lowpass');
      tone(160, 0.1, 'sine', 0.5 * power, 55);
    },
    pass() {
      noise(0.06, 0.25, 900, 'bandpass');
    },
    blip() {
      tone(660, 0.07, 'sine', 0.25, 880);
    },
    whistle(kind) {
      // kind: 'start' (one short), 'half' (two short), 'full' (one long).
      const c = ensure();
      if (!c || !master) return;
      const blows = kind === 'half' ? [0, 0.35] : [0];
      const dur = kind === 'full' ? 0.9 : 0.28;
      for (const delay of blows) {
        const t0 = c.currentTime + delay;
        const o = c.createOscillator();
        const g = c.createGain();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        o.type = 'square';
        o.frequency.value = 2350;
        lfo.type = 'sine';
        lfo.frequency.value = 28;
        lfoGain.gain.value = 120;
        lfo.connect(lfoGain).connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
        g.gain.setValueAtTime(0.16, t0 + dur - 0.05);
        g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(master);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.05);
      }
    },
    cheer() {
      // A goal roar: a swell of crowd noise plus a rising chant of tones.
      noise(2.2, 0.55, 800, 'bandpass');
      noise(1.4, 0.3, 2400, 'highpass');
      tone(392, 0.5, 'triangle', 0.2, 523);
      tone(523, 0.6, 'triangle', 0.16, 659);
    },
    crowdStart() {
      const c = ensure();
      if (!c || crowdNodes) return;
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        // Brown-ish noise: a slow random walk, soft enough to sit under the game.
        last = (last + (Math.random() * 2 - 1) * 0.03) * 0.985;
        data[i] = last * 2.2;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 420;
      crowdGain = c.createGain();
      crowdGain.gain.value = 0.05;
      src.connect(f).connect(crowdGain).connect(master);
      src.start();
      crowdNodes = { src };
    },
    crowdSwell(value) {
      if (crowdGain) crowdGain.gain.setTargetAtTime(value, ctx.currentTime, 0.4);
    },
  };
}
