// A small felt-piano piece, synthesised here so there is no audio to download.
const CHORDS = [
  [49, 56, 61, 65, 68], [46, 53, 61, 65, 70], [42, 54, 58, 61, 65], [44, 56, 60, 63, 68],
];
const PATTERN = [0, 2, 3, 4, 3, 2];
const BEAT = 0.62;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function buildSound(ctx) {
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);
  master.gain.value = 0;

  const room = ctx.createConvolver();
  const seconds = 3, impulse = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = impulse.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  }
  room.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  room.connect(wet).connect(master);

  function note(pitch, at, volume = 0.1, length = 2.6) {
    const out = ctx.createGain(), tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 1500;
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(volume, at + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, at + length);
    for (const [ratio, level] of [[1, 1], [2.001, 0.28], [3.003, 0.08]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz(pitch) * ratio;
      g.gain.value = level;
      o.connect(g).connect(tone);
      o.start(at);
      o.stop(at + length + 0.05);
    }
    tone.connect(out);
    out.connect(master);
    out.connect(room);
  }

  // One bar of music; bars past the letter (full = true) gain an upper voice.
  function bar(i, at, full) {
    const chord = CHORDS[i % CHORDS.length];
    note(chord[0] - 12, at, 0.13, 4.2);
    PATTERN.forEach((step, k) => note(chord[step], at + k * BEAT, 0.075 + 0.015 * (k % 3 === 0)));
    if (full) {
      note(chord[4] + 12, at + BEAT, 0.05, 3);
      note(chord[2] + 24, at + BEAT * 4, 0.035, 3);
    }
  }
  return { master, note, bar, length: BEAT * PATTERN.length };
}

export function createSound() {
  let ctx, kit, timer, next = 0, index = 0, full = false, muted = false, playing = false;
  const level = () => {
    if (kit) kit.master.gain.setTargetAtTime(playing && !muted ? 0.8 : 0, ctx.currentTime, 0.4);
  };
  const schedule = () => {
    if (ctx.state !== "running") return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
    while (next < ctx.currentTime + 1.5) {
      kit.bar(index++, next, full);
      next += kit.length;
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (!ctx || !playing) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });

  return {
    // Must be called from a tap or key press.
    start() {
      try {
        if (!ctx) {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          kit = buildSound(ctx);
        }
        ctx.resume();
        playing = true;
        index = 0;
        full = false;
        clearInterval(timer);
        timer = setInterval(schedule, 400);
        level();
      } catch {
        playing = false; // The letter works just as well in silence.
      }
    },
    bloom() {
      full = true;
      if (kit) [61, 65, 68, 73, 77, 80].forEach((n, i) => kit.note(n, ctx.currentTime + i * 0.16, 0.05, 3));
    },
    pluck() {
      if (kit) kit.note([73, 77, 80, 85][Math.floor(Math.random() * 4)], ctx.currentTime, 0.05, 2);
    },
    stop() {
      playing = false;
      clearInterval(timer);
      level();
    },
    toggle() {
      muted = !muted;
      level();
      return muted;
    },
    get state() {
      return { context: ctx?.state, playing, muted, gain: kit?.master.gain.value };
    },
  };
}
