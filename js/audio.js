'use strict';
/* ---------- Einstellungen ---------- */
const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
const OPT = Object.assign(
  { lenk: touch ? 'neigen' : 'tasten', sens: 1, musik: 1, copilot: 1, level: 1, cam: 0, car: 0 },
  store.get('opt', {}),
);
/* wish: gewählte Lenkung. Ein Notbehelf ohne Sensor soll sie nicht überschreiben */
let wish = OPT.lenk;
const saveOpt = () => store.set('opt', { ...OPT, lenk: wish });
const LEVEL = [
  { time: 2, pace: 0.82 },
  { time: 1.62, pace: 0.89 },
  { time: 1.36, pace: 0.97 },
];

/* ---------- Sound: alles synthetisch ---------- */
const SND = { ctx: null };
function audioInit() {
  if (SND.ctx) {
    if (SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const c = (SND.ctx = new AC());
  c.resume().catch(() => {});
  const out = (SND.out = c.createDynamicsCompressor());
  out.connect(c.destination);
  const G = (v, to) => {
    const g = c.createGain();
    g.gain.value = v;
    g.connect(to || out);
    return g;
  };
  const nb = (SND.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)),
    d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  SND.mus = G(0.16);
  SND.sfx = G(0.5);
  SND.eg = G(0);
  const lp = (SND.lp = c.createBiquadFilter());
  lp.type = 'lowpass';
  lp.frequency.value = 700;
  lp.connect(SND.eg);
  SND.osc = [
    ['sawtooth', 1, 0.5],
    ['square', 0.5, 0.45],
    ['sawtooth', 1.51, 0.2],
  ].map(([ty, m, v]) => {
    const o = c.createOscillator(),
      g = G(v, lp);
    o.type = ty;
    o.connect(g);
    o.start();
    return [o, m];
  });
  const loop = (ty, f, q) => {
    const s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = G(0);
    s.buffer = nb;
    s.loop = true;
    b.type = ty;
    b.frequency.value = f;
    b.Q.value = q;
    s.connect(b);
    b.connect(g);
    s.start();
    return { g: g.gain, f: b.frequency };
  };
  SND.grav = loop('bandpass', 900, 0.7);
  SND.sq = loop('bandpass', 1500, 9);
}
function tone(f, len, ty = 'square', v = 0.3, when = 0, to, slide) {
  if (!SND.ctx) return;
  const c = SND.ctx,
    t = c.currentTime + when,
    o = c.createOscillator(),
    g = c.createGain();
  o.type = ty;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g);
  g.connect(to || SND.sfx);
  o.start(t);
  o.stop(t + len + 0.02);
}
function hiss(len, f, v = 0.3, ty = 'highpass', when = 0, to) {
  if (!SND.ctx) return;
  const c = SND.ctx,
    t = c.currentTime + when,
    s = c.createBufferSource(),
    b = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = SND.noise;
  b.type = ty;
  b.frequency.value = f;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(b);
  b.connect(g);
  g.connect(to || SND.sfx);
  s.start(t, Math.random() * 0.5);
  s.stop(t + len + 0.02);
}
const SFX = {
  beep: hi => tone(hi ? 1046 : 523, hi ? 0.5 : 0.16, 'square', 0.25),
  ui: () => tone(660, 0.06, 'square', 0.15),
  bump: v => {
    hiss(0.18, 420, clamp(v / 14, 0.1, 0.7), 'lowpass');
    tone(90, 0.15, 'triangle', clamp(v / 12, 0.1, 0.6), 0, null, 45);
  },
  check: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.2, i * 0.08)),
  pass: () => {
    tone(784, 0.08, 'square', 0.16);
    tone(1175, 0.14, 'square', 0.16, 0.08);
  },
  turbo: () => hiss(0.22, 3200, 0.16, 'bandpass'),
  win: () => [523, 523, 523, 698, 880, 784, 698, 880, 1046].forEach((f, i) => tone(f, 0.24, 'square', 0.2, i * 0.14)),
  lose: () => [440, 392, 349, 294].forEach((f, i) => tone(f, 0.35, 'triangle', 0.3, i * 0.25)),
};
function engine(on, rpm, gas, slip, surf, speed) {
  if (!SND.ctx) return;
  const t = SND.ctx.currentTime,
    k = 0.04;
  SND.eg.gain.setTargetAtTime(on ? 0.09 + gas * 0.07 : 0, t, k);
  const f = 38 + rpm * 135;
  for (const [o, m] of SND.osc) o.frequency.setTargetAtTime(f * m, t, k);
  SND.lp.frequency.setTargetAtTime(300 + rpm * 1100 + gas * 900, t, k);
  const a = on && surf === 'asphalt',
    sl = clamp(slip / 9, 0, 1),
    sp = clamp(speed / 45, 0, 1);
  SND.grav.g.setTargetAtTime(on && surf && !a ? sp * 0.07 + sl * 0.16 : 0, t, k);
  SND.grav.f.setTargetAtTime(600 + sp * 900, t, k);
  SND.sq.g.setTargetAtTime(a ? sl * 0.13 : 0, t, k);
}
/* Musik: 16tel-Sequenzer. Akkordfolge als Halbtöne über Grundton, Melodie als Tonleiterstufen (. = Pause) */
const SONGS = [
  {
    root: 45,
    ch: [0, 0, 8, 10, 0, 0, 5, 7],
    mel: ['7...9.a.b..a9.7.', '7...9.a.9.7.5...', 'c..b..a.9.a.9.7.', '9..9..8.9...b...'],
  },
  {
    root: 43,
    ch: [0, 10, 8, 7, 0, 10, 5, 7],
    mel: ['b.b.a.9.7...9.a.', '9.9.8.7.5.......', 'c.c.b.a.9...7.9.', 'b...8...4...8...'],
  },
  {
    root: 47,
    ch: [0, 0, 3, 10, 8, 8, 10, 7],
    mel: ['7.9.b...e.d.b...', '9.b.d...c.b.9...', 'c...c.d.e.d.c.a.', 'b..a..8.b.d.b...'],
  },
];
const SCALE = [0, 2, 3, 5, 7, 8, 10],
  hz = n => 440 * 2 ** ((n - 69) / 12);
const MUS = { on: false, step: 0, next: 0, song: 0, bpm: 150 };
function music(on, si = 0) {
  MUS.on = on && !!OPT.musik;
  MUS.song = si;
  MUS.bpm = STAGES[si].bpm;
  MUS.step = 0;
  MUS.next = 0;
}
function musicTick() {
  if (!MUS.on || !SND.ctx || SND.ctx.state !== 'running') return;
  const c = SND.ctx,
    len = 15 / MUS.bpm;
  if (MUS.next < c.currentTime - 0.3) MUS.next = c.currentTime + 0.05;
  while (MUS.next < c.currentTime + 0.15) {
    const w = Math.max(0, MUS.next - c.currentTime),
      s = MUS.step % 256,
      bar = s >> 4,
      q = s & 15,
      S = SONGS[MUS.song],
      ch = S.ch[((bar >> 1) % 8) ^ (bar & 1)],
      root = S.root + ch;
    if (q % 2 === 0 || q === 7 || q === 15)
      tone(hz(root - 12 + (q === 6 || q === 14 ? 12 : 0)), len * 1.5, 'sawtooth', 0.5, w, SND.mus);
    if (q % 4 === 2 || q === 0 || q === 11)
      for (const iv of [0, 7, 12]) tone(hz(root + 12 + iv), len * 1.2, 'square', 0.1, w, SND.mus);
    const m = S.mel[bar % 4][q];
    if (m !== '.' && (bar > 3 || MUS.step > 255)) {
      const d = parseInt(m, 16);
      const n = S.root + 12 + SCALE[d % 7] + 12 * ((d / 7) | 0);
      tone(hz(n), len * 2.4, 'square', 0.3, w, SND.mus);
      tone(hz(n) * 1.006, len * 2.4, 'sawtooth', 0.13, w, SND.mus);
    }
    if (q % 8 === 0 || q === 10) tone(150, 0.13, 'sine', 1.1, w, SND.mus, 42);
    if (q % 8 === 4) hiss(0.13, 1500, 0.7, 'highpass', w, SND.mus);
    hiss(0.03, 7500, q % 4 === 2 ? 0.35 : 0.15, 'highpass', w, SND.mus);
    MUS.step++;
    MUS.next += len;
  }
}
let voice = null;
function say(s) {
  if (!OPT.copilot || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    voice ||= speechSynthesis.getVoices().find(v => /^de/i.test(v.lang));
    if (speechSynthesis.speaking) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(s);
    u.lang = 'de-DE';
    if (voice) u.voice = voice;
    u.rate = 1.35;
    speechSynthesis.speak(u);
  } catch {}
}
