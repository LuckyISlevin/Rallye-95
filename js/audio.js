'use strict';
/* ---------- Einstellungen ---------- */
const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
const saved = store.get('opt', {});
const OPT = Object.assign(
  {
    lenk: touch ? 'neigen' : 'tasten',
    sens: 1,
    musikVol: saved.musik === 0 ? 0 : 2,
    fxVol: 2,
    copilot: 1,
    level: 1,
    cam: 0,
    grafik: 0 /* 0 selbst regeln, 1 alles, 2 sparsam */,
    wisch: 1,
    car: 0,
  },
  saved,
);
delete OPT.musik; /* früher nur an/aus */
/* wish: gewählte Lenkung. Ein Notbehelf ohne Sensor soll sie nicht überschreiben */
let wish = OPT.lenk;
const saveOpt = () => store.set('opt', { ...OPT, lenk: wish });
const LEVEL = [
  { time: 1.9, pace: 0.82 },
  { time: 1.52, pace: 0.89 },
  { time: 1.26, pace: 0.97 },
];
const VOL = [0, 0.45, 1, 1.7];

/* ---------- Tonausgabe ---------- */
/* Der Stummschalter am iPhone gilt auch fürs Spiel, das ist Absicht */
const SND = { ctx: null };
function audioInit() {
  if (SND.ctx) {
    if (SND.ctx.state !== 'running' && !document.hidden) SND.ctx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const c = (SND.ctx = new AC());
  c.resume().catch(() => {});
  const out = (SND.out = c.createDynamicsCompressor());
  out.threshold.value = -14;
  out.ratio.value = 6;
  out.connect(c.destination);
  const G = (v, to) => {
    const g = c.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  };
  SND.mus = G(0, out);
  SND.sfx = G(1, out);
  const nb = (SND.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)),
    d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  /* Motor: zwei Schleifen (Last und Schub), Drehzahl über die Abspielrate */
  const load = engineLoop(c, 1),
    lift = engineLoop(c, 0);
  const play = (buf, node) => {
    const s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.connect(node);
    s.start(0, Math.random() * buf.duration * 0.9);
    return s;
  };
  const filt = (ty, f, q, to) => {
    const b = c.createBiquadFilter();
    b.type = ty;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  };
  const voice = (pan, buf) => {
    const g = G(0, pan),
      lp = filt('lowpass', 2000, 0.8, g);
    return { g: g.gain, f: lp.frequency, rate: play(buf, lp).playbackRate };
  };
  SND.load = voice(SND.sfx, load);
  SND.lift = voice(SND.sfx, lift);
  const pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
  pan.connect(SND.sfx);
  SND.rival = { ...voice(pan, load), pan: pan.pan };
  const w = c.createOscillator();
  w.frequency.value = 3000;
  const wg = G(0, SND.sfx);
  w.connect(wg);
  w.start();
  SND.whistle = { g: wg.gain, f: w.frequency };
  /* Geradverzahntes Getriebe: singt mit dem Tempo, unter Last lauter */
  const z = c.createOscillator();
  z.type = 'sawtooth';
  z.frequency.value = 300;
  const zg = G(0, SND.sfx),
    zf = filt('bandpass', 900, 3, zg);
  z.connect(zf);
  z.start();
  SND.gears = { g: zg.gain, f: z.frequency, b: zf.frequency };
  /* Rauschquellen für Untergrund, Reifen, Bande, Fahrtwind und Publikum */
  const loop = (ty, f, q) => {
    const g = G(0, SND.sfx),
      b = filt(ty, f, q, g);
    play(nb, b);
    return { g: g.gain, f: b.frequency };
  };
  SND.intake = loop('bandpass', 700, 1.4);
  SND.ground = loop('bandpass', 900, 0.6);
  SND.stones = loop('highpass', 4200, 0.7);
  SND.tyre = loop('bandpass', 1150, 11);
  SND.tyre2 = loop('bandpass', 1730, 14);
  SND.scrape = loop('bandpass', 2600, 2.5);
  SND.wind = loop('lowpass', 420, 0.3);
  SND.crowd = loop('bandpass', 950, 1.1);
  setVolume();
  musicPlay();
}
/* Vier Zündungen je Umdrehungspaar, jede ein kurzer Schlag mit Auspuffresonanz. Kleine Unterschiede ergeben das Bollern */
function engineLoop(c, load) {
  const sr = c.sampleRate,
    per = Math.round(sr / 100),
    pulses = 96,
    n = per * pulses,
    b = c.createBuffer(1, n, sr),
    d = b.getChannelData(0);
  for (let k = 0; k < pulses; k++) {
    const amp = [1, 0.72, 0.9, 0.64][k % 4] * (load ? 0.82 + Math.random() * 0.36 : 0.5 + Math.random() * 0.9),
      off = Math.round(per * (k + (k % 2 ? 0.07 : 0)));
    let lp = 0;
    for (let i = 0; i < per * 3; i++) {
      const t = i / sr,
        x = Math.random() * 2 - 1;
      lp += (x - lp) * 0.3;
      d[(off + i) % n] +=
        amp *
        (Math.sin(t * 6.2832 * 118) * Math.exp(-t * 170) +
          Math.sin(t * 6.2832 * 62) * Math.exp(-t * 95) * 0.55 +
          Math.sin(t * 6.2832 * 390 + 0.6) * Math.exp(-t * 260) * (load ? 0.7 : 0.3) +
          Math.sin(t * 6.2832 * 870) * Math.exp(-t * 520) * (load ? 0.4 : 0.1) +
          lp * Math.exp(-t * 420) * (load ? 0.9 : 0.35));
    }
  }
  let m = 0,
    dc = 0;
  for (const v of d) dc += v / n;
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs((d[i] = Math.tanh((d[i] - dc) * (load ? 2.6 : 1.3)))));
  for (let i = 0; i < n; i++) d[i] /= m;
  return b;
}
function tone(f, len, ty = 'square', v = 0.3, when = 0, slide) {
  if (!SND.ctx) return;
  const c = SND.ctx,
    t = c.currentTime + when,
    o = c.createOscillator(),
    g = c.createGain();
  o.type = ty;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g);
  g.connect(SND.sfx);
  o.start(t);
  o.stop(t + len + 0.02);
}
function hiss(len, f, v = 0.3, ty = 'highpass', when = 0, slide, q = 0.8) {
  if (!SND.ctx) return;
  const c = SND.ctx,
    t = c.currentTime + when,
    s = c.createBufferSource(),
    b = c.createBiquadFilter(),
    g = c.createGain();
  s.buffer = SND.noise;
  b.type = ty;
  b.Q.value = q;
  b.frequency.setValueAtTime(f, t);
  if (slide) b.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(b);
  b.connect(g);
  g.connect(SND.sfx);
  s.start(t, Math.random());
  s.stop(t + len + 0.02);
}
/* Tonfolge mit zweiter Stimme eine Quinte oder Terz darüber */
const jingle = (notes, ty, v, iv = 7) => {
  let t = 0;
  for (const [n, l] of notes) {
    if (n) {
      const f = 440 * 2 ** ((n - 69) / 12);
      tone(f, l * 1.5, ty, v, t);
      tone(f * 2 ** (iv / 12), l * 1.5, ty, v * 0.5, t);
      tone(f / 2, l * 1.5, 'triangle', v, t);
    }
    t += l;
  }
};
const SFX = {
  beep: hi => tone(hi ? 1046 : 523, hi ? 0.6 : 0.2, 'sine', 0.3),
  low: () => {
    tone(1318, 0.09, 'sine', 0.22);
    tone(1318, 0.09, 'sine', 0.22, 0.12);
  },
  ui: () => {
    hiss(0.02, 2600, 0.16, 'bandpass', 0, null, 2);
    tone(420, 0.035, 'triangle', 0.16, 0, 300);
  },
  /* Aufprall: dumpfer Schlag, Blech, Splitter */
  bump: v => {
    const k = clamp(v / 14, 0.15, 1);
    tone(110, 0.2, 'sine', 0.7 * k, 0, 38);
    hiss(0.16, 700, 0.5 * k, 'lowpass');
    for (const f of [410, 673, 1130]) tone(f * (0.94 + Math.random() * 0.12), 0.09 + 0.12 * k, 'triangle', 0.14 * k);
    if (k > 0.4) hiss(0.3, 3800, 0.16 * k, 'highpass', 0.03);
  },
  land: v => {
    const k = clamp(v / 10, 0.2, 1);
    tone(85, 0.26, 'sine', 0.8 * k, 0, 34);
    hiss(0.3, 900, 0.35 * k, 'lowpass', 0, 250);
    tone(230, 0.12, 'sawtooth', 0.07 * k, 0.03, 150);
  },
  jump: () => hiss(0.5, 500, 0.1, 'bandpass', 0, 1600),
  check: () =>
    jingle(
      [
        [76, 0.08],
        [79, 0.08],
        [83, 0.08],
        [88, 0.26],
      ],
      'sine',
      0.17,
      4,
    ),
  lap: () =>
    jingle(
      [
        [74, 0.09],
        [74, 0.09],
        [79, 0.09],
        [83, 0.09],
        [86, 0.3],
      ],
      'sine',
      0.17,
      4,
    ),
  pass: () => {
    tone(784, 0.2, 'sine', 0.13);
    tone(1175, 0.4, 'sine', 0.13, 0.09);
  },
  lost: () => tone(392, 0.28, 'sine', 0.14, 0, 294),
  /* Gas weg: Ladedruck entweicht, dazu Fehlzündungen */
  turbo: () => {
    hiss(0.26, 5200, 0.13, 'bandpass', 0, 1700, 2.2);
    for (let i = 0, t = 0.09; i < 1 + Math.random() * 3; i++, t += 0.05 + Math.random() * 0.09) SFX.pop(t);
  },
  pop: (t = 0, k = 1) => {
    P.knall = 1;
    hiss(0.05, 1500, 0.32 * k, 'lowpass', t);
    tone(150, 0.06, 'square', 0.12 * k, t, 60);
  },
  stone: k => {
    hiss(0.018 + k * 0.02, 1500 + Math.random() * 3200, 0.17 * k, 'bandpass', 0, null, 3);
    if (k > 0.6) tone(260 + Math.random() * 380, 0.05, 'triangle', 0.07 * k, 0, 180);
  },
  shift: up => {
    hiss(0.05, 2400, 0.07, 'bandpass');
    if (up && Math.random() < 0.45) SFX.pop(0.03);
  },
  win: () =>
    jingle(
      [
        [74, 0.12],
        [74, 0.12],
        [74, 0.12],
        [79, 0.36],
        [76, 0.24],
        [79, 0.12],
        [83, 0.6],
        [81, 0.18],
        [83, 0.18],
        [86, 0.8],
      ],
      'triangle',
      0.2,
      -5,
    ),
  lose: () =>
    jingle(
      [
        [69, 0.28],
        [67, 0.28],
        [65, 0.28],
        [64, 0.9],
      ],
      'triangle',
      0.26,
      -5,
    ),
};
/* Laufende Fahrgeräusche, einmal pro Bild aufgerufen. null = Stille (Pause, Ziel, Menü) */
const ENG = { gear: 1, cut: 0, boost: 0 };
function driveSound(s) {
  if (!SND.ctx) return;
  const t = SND.ctx.currentTime,
    set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
  if (!s) {
    for (const k of [
      'load',
      'lift',
      'rival',
      'whistle',
      'gears',
      'intake',
      'ground',
      'stones',
      'tyre',
      'tyre2',
      'scrape',
      'wind',
      'crowd',
    ])
      set(SND[k].g, 0, 0.08);
    ENG.boost = 0;
    return;
  }
  const { gear, rpm, gas, slip, surf, speed, wall, crowd, rival, dt } = s;
  if (gear !== ENG.gear) {
    if (speed > 3) {
      ENG.cut = 0.09;
      SFX.shift(gear > ENG.gear && gas);
    }
    ENG.gear = gear;
  }
  ENG.cut = Math.max(0, ENG.cut - dt);
  ENG.boost += ((gas && rpm > 0.4 ? rpm : 0) - ENG.boost) * Math.min(1, dt * (gas ? 2.2 : 9));
  const on = gas && !ENG.cut ? 1 : 0,
    rate = 0.38 + rpm * 1.75;
  set(SND.load.rate, rate, 0.03);
  set(SND.lift.rate, rate, 0.03);
  set(SND.load.g, on ? 0.2 + rpm * 0.08 : 0.03, 0.025);
  set(SND.lift.g, on ? 0.05 : 0.2, 0.025);
  set(SND.load.f, 900 + rpm * 3600);
  set(SND.lift.f, 500 + rpm * 1300);
  set(SND.whistle.f, 2600 + ENG.boost * 3600);
  set(SND.whistle.g, ENG.boost * ENG.boost * 0.011);
  set(SND.gears.f, 190 + speed * 33 * [0, 1.5, 1.25, 1.1, 1, 0.92][gear], 0.03);
  set(SND.gears.b, 500 + speed * 52, 0.05);
  set(SND.gears.g, clamp(speed / 14, 0, 1) * (on ? 0.034 : 0.02), 0.05);
  set(SND.intake.f, 420 + rpm * 1500);
  set(SND.intake.g, on * (0.05 + rpm * 0.13), 0.04);
  /* Schubbetrieb: Es brabbelt und knallt im Auspuff */
  if (!gas && rpm > 0.5 && speed > 9 && Math.random() < dt * 7) SFX.pop(0, 0.5);
  /* Steine schlagen an Radhaus und Unterboden */
  if ((surf === 'schotter' || surf === 'rand') && Math.random() < dt * (speed * 0.32 + slip * 1.6))
    SFX.stone(0.25 + Math.random() * 0.75);
  const sl = clamp((slip - 1.2) / 8, 0, 1),
    sp = clamp(speed / 50, 0, 1),
    hard = surf === 'asphalt',
    mud = surf === 'matsch' || surf === 'schnee' || surf === 'eis' /* dumpf, ohne Steinschlag */,
    loose = surf && !hard;
  set(SND.ground.f, mud ? 380 + sp * 300 : 620 + sp * 900);
  set(SND.ground.g, loose ? sp * 0.17 + sl * 0.28 : hard ? sp * 0.035 : 0);
  set(SND.stones.g, loose && !mud ? (sp * 0.028 + sl * 0.07) * (0.4 + Math.random() * 1.2) : 0, 0.02);
  set(SND.tyre.g, hard ? sl * 0.3 : 0);
  set(SND.tyre2.g, hard ? sl * 0.2 : 0);
  set(SND.tyre.f, 980 + sp * 420 + sl * 120);
  set(SND.tyre2.f, 1500 + sp * 600);
  set(SND.scrape.g, wall ? 0.08 + sp * 0.2 : 0);
  set(SND.wind.g, sp * sp * 0.16);
  set(SND.crowd.g, crowd * (0.16 + 0.05 * Math.sin(t * 9)), 0.12);
  set(SND.crowd.f, 900 + Math.sin(t * 2.3) * 180, 0.1);
  if (crowd > 0.35 && Math.random() < dt * 1.6)
    tone(1900 + Math.random() * 900, 0.3, 'sine', 0.035 * crowd, 0, 2900 + Math.random() * 600);
  set(SND.rival.g, rival ? 0.17 * rival.near : 0, 0.06);
  if (rival) {
    set(SND.rival.rate, rival.rate, 0.06);
    set(SND.rival.f, 700 + rival.near * 2400);
    if (SND.rival.pan) set(SND.rival.pan, rival.pan, 0.06);
  }
}

/* ---------- Musik ---------- */
/* Die Stücke rechnet js/music.js im Hintergrund aus. Im Speicher bleiben nur Menü und aktuelle Etappe */
const MUS = { want: 'menu', gain: 1, raw: {}, buf: {}, src: null, playing: null, duck: 0, rate: 1 };
let composer = null;
try {
  composer = new Worker('js/music.js');
  composer.onmessage = e => {
    MUS.raw[e.data.name] = e.data;
    musicPlay();
  };
  composer.onerror = () => {};
  MUS.raw.menu = 'läuft';
  composer.postMessage('menu');
} catch {}
function music(name, gain = 1) {
  if (name !== MUS.want) MUS.rate = 1;
  MUS.want = name;
  MUS.gain = gain;
  musicPlay();
}
function musicPlay() {
  const c = SND.ctx,
    n = MUS.want;
  for (const k in MUS.raw) if (k !== 'menu' && k !== n && MUS.raw[k] !== 'läuft') (delete MUS.raw[k], delete MUS.buf[k]);
  if (n && !MUS.raw[n] && composer) {
    MUS.raw[n] = 'läuft';
    composer.postMessage(n);
  }
  if (!c) return;
  const stop = () => {
    if (!MUS.src) return;
    const { s, g } = MUS.src;
    g.gain.setTargetAtTime(0, c.currentTime, 0.08);
    s.stop(c.currentTime + 0.5);
    MUS.src = MUS.playing = null;
  };
  if (MUS.playing && MUS.playing !== n) stop();
  const r = MUS.raw[n];
  if (n && !MUS.playing && r && r !== 'läuft') {
    if (!MUS.buf[n]) {
      const b = (MUS.buf[n] = c.createBuffer(2, r.L.length, r.sr));
      b.getChannelData(0).set(r.L);
      b.getChannelData(1).set(r.R);
      MUS.raw[n] = { done: 1 };
    }
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = MUS.buf[n];
    s.loop = true;
    s.connect(g);
    g.connect(SND.mus);
    s.start();
    MUS.src = { s, g };
    MUS.playing = n;
  }
  MUS.src?.s.playbackRate.setValueAtTime(MUS.rate, c.currentTime);
  setVolume();
}
/* Letzter Abschnitt: Musik zieht leicht an */
function musicHurry() {
  MUS.rate = 1.06;
  musicPlay();
}
function setVolume() {
  if (!SND.ctx) return;
  const t = SND.ctx.currentTime;
  SND.sfx.gain.setTargetAtTime(VOL[OPT.fxVol] * 0.9, t, 0.03);
  SND.mus.gain.setTargetAtTime(VOL[OPT.musikVol] * 0.72 * MUS.gain * (MUS.duck ? 0.45 : 1), t, 0.06);
}
/* Unter iOS entsperrt erst das Loslassen eines Fingers den Ton, nicht das Auflegen */
for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(ev, audioInit, { capture: true, passive: true });

/* ---------- Copilot ---------- */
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
    /* Musik kurz zurücknehmen, damit man die Ansage versteht */
    clearTimeout(MUS.duck);
    MUS.duck = setTimeout(() => {
      MUS.duck = 0;
      setVolume();
    }, 1500);
    setVolume();
  } catch {}
}
