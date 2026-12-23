'use strict';
/* ---------- Musik: läuft als Web Worker und rechnet jedes Stück als nahtlose Schleife aus ----------
   Noten je Takt als "Ton:Länge in Sechzehnteln", r = Pause. Akkorde: Grundton, m = Moll.
   Schlagmuster je 16 Schritte: Gitarre x = gedämpft, X = Akzent, - = klingt weiter. Bass 1 = Grundton, 5 = Quinte, 8 = Oktave */
const TUNES = {
  menu: {
    bpm: 112,
    drums: 'groove',
    gtr: '....X--.....X-x.',
    bass: '1..1..8.1.1.5.7.',
    lead: 0.8,
    form: ['I', 'A', 'I', 'A'],
    I: { ch: 'Dm Dm Bb C' },
    A: {
      ch: 'Dm Dm Bb C Dm Dm Bb C',
      mel: 'D5:3 F5:3 A5:4 G5:2 F5:4|A4:4 C5:4 D5:8|F5:3 D5:3 Bb4:4 D5:2 F5:4|E5:4 G5:4 E5:4 C5:4|D5:3 F5:3 A5:4 C6:2 A5:4|G5:2 F5:2 D5:12|Bb4:3 D5:3 F5:4 G5:2 F5:4|E5:4 C5:4 D5:4 E5:4',
    },
  },
  /* Dünental: phrygisch-dominant, klingt nach Wüste */
  s0: {
    bpm: 146,
    drums: 'rock',
    gtr: 'X-xxX-xxX-xxX-X-',
    bass: '1.111.8.1.111.58',
    lead: 1,
    form: ['I', 'A', 'B', 'A', 'I'],
    I: { ch: 'E E F E' },
    A: {
      ch: 'E E F E E E Dm E',
      mel: 'E5:3 F5:1 E5:2 D5:2 C5:2 B4:2 G#4:4|B4:6 C5:2 B4:4 r:4|A4:3 C5:1 F5:4 E5:2 D5:2 C5:4|B4:12 r:4|E5:3 F5:1 G#5:4 F5:2 E5:2 D5:4|E5:6 D5:2 C5:2 B4:6|D5:3 F5:1 A5:4 G5:2 F5:2 D5:4|E5:12 r:4',
    },
    B: {
      ch: 'Am Am G G F F E E',
      mel: 'A4:4 C5:4 E5:6 D5:2|C5:4 B4:4 A4:8|B4:4 D5:4 G5:6 F5:2|D5:4 C5:4 B4:8|A4:4 C5:4 F5:6 E5:2|D5:2 C5:2 A4:4 C5:8|B4:4 G#4:4 B4:4 D5:4|E5:14 r:2',
    },
  },
  /* Bayerwald: treibender Moll-Rock */
  s1: {
    bpm: 156,
    drums: 'drive',
    gtr: 'XxxXxxXxXxxXxxX-',
    bass: '1111111111118.5.',
    lead: 1,
    form: ['I', 'A', 'B', 'A', 'B'],
    I: { ch: 'Am Am F G' },
    A: {
      ch: 'Am Am F G Am Am F E',
      mel: 'A4:2 C5:2 E5:6 D5:2 C5:4|D5:2 C5:2 A4:8 r:4|F4:2 A4:2 C5:6 D5:2 C5:4|B4:4 D5:4 G5:4 D5:4|A4:2 C5:2 E5:6 G5:2 E5:4|A5:6 G5:2 E5:8|F5:4 E5:2 C5:2 D5:4 C5:4|B4:6 C5:2 G#4:8',
    },
    B: {
      ch: 'F G Am Am F G C E',
      mel: 'C5:6 A4:2 F5:8|D5:6 B4:2 G5:8|E5:4 C5:4 A5:8|G5:2 E5:2 C5:4 A4:8|C5:3 D5:3 C5:2 A4:8|D5:3 E5:3 D5:2 B4:8|E5:3 G5:3 E5:2 C5:8|B4:4 D5:4 G#5:8',
    },
  },
  /* Alpenpass: Dur, hymnisch und am schnellsten */
  s2: {
    bpm: 164,
    drums: 'drive',
    gtr: 'X-X-xxX-X-xxX-X-',
    bass: '1.1.1.5.1.1.8.5.',
    lead: 1,
    form: ['I', 'A', 'B', 'A', 'B'],
    I: { ch: 'D A G A' },
    A: {
      ch: 'D A Bm G D A G A',
      mel: 'F#5:4 E5:2 D5:2 A5:8|E5:4 C#5:2 A4:2 E5:8|D5:4 F#5:4 B5:6 A5:2|G5:4 F#5:2 E5:2 D5:8|F#5:4 E5:2 D5:2 D6:8|C#6:4 A5:4 E5:8|B5:4 A5:2 G5:2 D5:4 G5:4|A5:4 E5:4 C#5:4 E5:4',
    },
    B: {
      ch: 'Bm G D A Bm G Em A',
      mel: 'B4:2 D5:2 F#5:4 D5:4 F#5:4|G5:6 F#5:2 D5:8|A4:2 D5:2 F#5:4 D5:4 A5:4|E5:12 r:4|B4:2 D5:2 F#5:4 B5:8|G5:3 A5:3 G5:2 D5:8|E5:4 G5:4 B5:4 G5:4|A5:8 C#6:8',
    },
  },
  /* Küstenstraße: luftiger Surf-Rock in Dur */
  s3: {
    bpm: 152,
    drums: 'rock',
    gtr: 'X-xxX-xxX-xxX-xx',
    bass: '1.5.8.5.1.5.8.7.',
    lead: 1,
    form: ['I', 'A', 'B', 'A', 'B'],
    I: { ch: 'G C D D' },
    A: {
      ch: 'G G C D G Em C D',
      mel: 'B4:2 D5:2 G5:4 F#5:2 E5:2 D5:4|E5:2 D5:2 B4:4 D5:8|C5:2 E5:2 G5:4 A5:2 G5:2 E5:4|F#5:4 A5:4 D5:8|B4:2 D5:2 G5:4 B5:4 A5:2 G5:2|G5:4 E5:4 B4:8|C5:4 E5:4 G5:4 E5:4|D5:4 F#5:4 A5:8',
    },
    B: {
      ch: 'C D Bm Em C D G G',
      mel: 'E5:6 G5:2 E5:8|F#5:6 A5:2 F#5:8|D5:4 F#5:4 B5:6 A5:2|G5:4 F#5:2 E5:2 B4:8|E5:3 G5:3 E5:2 C5:8|D5:3 F#5:3 A5:2 D5:8|G5:4 B5:4 D6:4 B5:4|G5:12 r:4',
    },
  },
  /* Polarnacht: kühles Moll-Finale */
  s4: {
    bpm: 160,
    drums: 'drive',
    gtr: 'X-xxxxX-xxxxX-xx',
    bass: '1.111.8.1.111.8.',
    lead: 1,
    form: ['I', 'A', 'B', 'A', 'B'],
    I: { ch: 'Em C D B' },
    A: {
      ch: 'Em Em C D Em G Am B',
      mel: 'E5:4 G5:2 B5:2 A5:4 G5:4|F#5:4 G5:2 F#5:2 E5:8|G5:4 E5:2 C5:2 E5:4 G5:4|A5:4 F#5:2 D5:2 A5:8|B5:4 A5:2 G5:2 E5:8|D5:4 G5:4 B5:8|C6:4 B5:2 A5:2 E5:4 A5:4|B5:4 F#5:4 D#5:8',
    },
    B: {
      ch: 'C D Em Em C D B B',
      mel: 'G5:6 E5:2 C5:8|A5:6 F#5:2 D5:8|B5:3 G5:3 E5:2 G5:4 B5:4|E6:4 D6:4 B5:8|C6:4 G5:4 E5:4 G5:4|D6:4 A5:4 F#5:4 A5:4|B5:6 D#5:2 F#5:4 B5:4|D#6:4 B5:4 F#5:8',
    },
  },
};
const DRUMS = {
  groove: { k: 'x.....x.x..x....', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
  rock: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  drive: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'xxx.xxx.xxx.xxx.' },
};
const SR = 32000;
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11 };
const midi = s => NOTE[s.slice(0, -1)] + 12 * (+s.at(-1) + 1);
const freq = m => 440 * 2 ** ((m - 69) / 12);

function renderTune(T) {
  const bars = T.form.flatMap(k => {
    const s = T[k],
      mel = s.mel?.split('|');
    return s.ch.split(' ').map((c, i, a) => ({
      root: NOTE[c.replace('m', '')],
      minor: c.endsWith('m'),
      mel: mel?.[i],
      first: i === 0,
      fill: i === a.length - 1,
    }));
  });
  const st = (SR * 15) / T.bpm,
    N = Math.round(bars.length * 16 * st),
    buf = () => new Float32Array(N);
  const gl = buf(),
    gr = buf(),
    ld = buf(),
    L = buf(),
    R = buf();
  let seed = 7;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x3fffffff - 1;
  /* Sägezahn mit geglätteter Kante, damit hohe Töne nicht klirren */
  const saw = (p, d) => {
    let v = 2 * p - 1;
    if (p < d) {
      const t = p / d;
      v -= t + t - t * t - 1;
    } else if (p > 1 - d) {
      const t = (p - 1) / d;
      v -= t * t + t + t + 1;
    }
    return v;
  };
  /* alle Stimmen schreiben im Kreis, dadurch hört man die Schleifennaht nicht */
  const strum = (out, t0, len, notes, vol, mute, cents) => {
    const n = Math.round(len + SR * 0.03),
      rel = SR * 0.03;
    for (const m of notes) {
      const d = (freq(m) * 2 ** (cents / 1200)) / SR;
      let p = Math.abs(rnd());
      for (let i = 0; i < n; i++) {
        const e =
          Math.min(1, i / 60) * (mute ? Math.exp(-i / (SR * 0.035)) : Math.exp(-i / (SR * 0.9))) * Math.min(1, (n - i) / rel);
        out[(t0 + i) % N] += saw(p, d) * e * vol;
        if ((p += d) >= 1) p -= 1;
      }
    }
  };
  const bassNote = (t0, len, m, vol) => {
    const d = freq(m) / SR,
      n = Math.round(len);
    let p = 0,
      a = 0,
      b = 0;
    for (let i = 0; i < n; i++) {
      const e = Math.min(1, i / 40) * Math.min(1, (n - i) / 200) * (0.65 + 0.35 * Math.exp(-i / (SR * 0.08))),
        f = 0.05 + 0.22 * Math.exp(-i / (SR * 0.05));
      a += (saw(p, d) + 0.8 * Math.sin(p * 6.2832) - a) * f;
      b += (a - b) * f;
      const v = Math.tanh(b * 1.6) * e * vol,
        q = (t0 + i) % N;
      L[q] += v;
      R[q] += v;
      if ((p += d) >= 1) p -= 1;
    }
  };
  const leadNote = (t0, len, m, vol) => {
    const n = Math.round(len + SR * 0.05),
      f = freq(m) / SR;
    let p1 = 0,
      p2 = 0.4,
      p3 = 0,
      lp = 0;
    for (let i = 0; i < n; i++) {
      const vib = 1 + 0.006 * Math.min(1, Math.max(0, (i - SR * 0.14) / (SR * 0.15))) * Math.sin((i / SR) * 34.5),
        g = i < 500 ? 1 - 0.03 * (1 - i / 500) : 1,
        d = f * vib * g,
        e = Math.min(1, i / 250) * Math.min(1, (n - i) / (SR * 0.05)) * (0.75 + 0.25 * Math.exp(-i / (SR * 0.15)));
      const x = saw(p1, d * 1.003) + saw(p2, d * 0.997) + (p3 < 0.5 ? 0.5 : -0.5);
      lp += (x - lp) * (0.32 + 0.3 * Math.exp(-i / (SR * 0.06)));
      ld[(t0 + i) % N] += Math.tanh(lp * 0.8) * e * vol;
      if ((p1 += d * 1.003) >= 1) p1 -= 1;
      if ((p2 += d * 0.997) >= 1) p2 -= 1;
      if ((p3 += d) >= 1) p3 -= 1;
    }
  };
  const pluck = (t0, m, vol, pan) => {
    const d = freq(m) / SR,
      n = Math.round(SR * 0.22);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const v = ((p < 0.3 ? 1 : -1) + 0.4) * Math.exp(-i / (SR * 0.06)) * Math.min(1, i / 30) * Math.min(1, (n - i) / 200) * vol,
        q = (t0 + i) % N;
      L[q] += v * (1 - pan);
      R[q] += v * (1 + pan);
      if ((p += d) >= 1) p -= 1;
    }
  };
  /* Schlagzeug einmal erzeugen, dann nur noch einmischen */
  const kit = (sec, fn) => Float32Array.from({ length: Math.round(sec * SR) }, (_, i) => fn(i / SR, i));
  let ph = 0,
    lpN = 0,
    prev = 0;
  const hp = c => {
    const x = rnd();
    lpN += (x - lpN) * c;
    return x - lpN;
  };
  const kick = kit(0.26, t => {
    ph += (6.2832 * (46 + 150 * Math.exp(-t * 38))) / SR;
    return Math.sin(ph) * Math.exp(-t * 13) + (t < 0.004 ? rnd() * 0.5 : 0);
  });
  ph = 0;
  const snare = kit(0.24, t => {
    ph += (6.2832 * (185 + 70 * Math.exp(-t * 60))) / SR;
    return Math.sin(ph) * Math.exp(-t * 26) * 0.7 + hp(0.25) * Math.exp(-t * 17) * 0.85;
  });
  const hat = kit(0.05, t => hp(0.75) * Math.exp(-t * 75)),
    open = kit(0.22, t => hp(0.75) * Math.exp(-t * 15) * Math.min(1, (0.22 - t) * 40)),
    crash = kit(1.4, t => {
      const x = hp(0.6),
        y = x - prev * 0.3;
      prev = x;
      return y * Math.exp(-t * 3) * Math.min(1, (1.4 - t) * 8);
    });
  const tom = f => {
    let q = 0;
    return kit(0.25, t => {
      q += (6.2832 * f * (1 + 0.6 * Math.exp(-t * 30))) / SR;
      return Math.sin(q) * Math.exp(-t * 14) + rnd() * 0.12 * Math.exp(-t * 50);
    });
  };
  const toms = [tom(190), tom(140), tom(98)];
  const hit = (s, t0, vol, pan = 0) => {
    for (let i = 0; i < s.length; i++) {
      const q = (t0 + i) % N;
      L[q] += s[i] * vol * (1 - pan);
      R[q] += s[i] * vol * (1 + pan);
    }
  };
  const D = DRUMS[T.drums],
    at = (b, s) => Math.round((b * 16 + s) * st);
  bars.forEach((bar, b) => {
    const g = 40 + ((bar.root - 4 + 12) % 12) /* tiefe E-Saite aufwärts */,
      bs = 28 + ((bar.root - 4 + 12) % 12),
      ar = [0, bar.minor ? 3 : 4, 7, 12].map(i => 64 + ((bar.root - 4 + 12) % 12) + i);
    for (let s = 0; s < 16; s++) {
      const c = T.gtr[s];
      if (c === 'x' || c === 'X') {
        let l = 1;
        while (T.gtr[s + l] === '-') l++;
        const notes = c === 'x' ? [g, g + 7] : [g, g + 7, g + 12];
        strum(gl, at(b, s), l * st * 0.92, notes, 0.3, c === 'x', -5);
        strum(gr, at(b, s) + 260, l * st * 0.92, notes, 0.3, c === 'x', 6);
      }
      const o = { 1: 0, 5: 7, 7: 10, 8: 12 }[T.bass[s]];
      if (o !== undefined) {
        let l = 1;
        while (T.bass[s + l] === '.' && l < 3) l++;
        bassNote(at(b, s), l * st * 0.9, bs + o, 0.42);
      }
      const fill = bar.fill && s >= 8;
      if (D.k[s] === 'x') hit(kick, at(b, s), 0.8);
      if (fill && s % 2 === 0) hit(toms[Math.min(2, (s - 8) >> 1)], at(b, s), 0.55, (s - 11) / 8);
      if (fill ? s === 15 || s === 12 : D.s[s] === 'x') hit(snare, at(b, s), 0.62);
      if (D.h[s] === 'x') hit(s === 14 && b % 2 ? open : hat, at(b, s), s % 4 === 0 ? 0.2 : 0.13, 0.25);
      if (!bar.mel || T.drums === 'groove') pluck(at(b, s), ar[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]], 0.055, s % 2 ? 0.7 : -0.7);
    }
    if (bar.first) hit(crash, at(b, 0), 0.28, -0.2);
    if (bar.mel) {
      let s = 0;
      for (const tk of bar.mel.split(' ')) {
        const [n, l] = tk.split(':');
        if (n !== 'r') leadNote(at(b, s), l * st * 0.94, midi(n), 0.34 * T.lead);
        s += +l;
      }
      if (s !== 16) throw Error(`Takt ${b} hat ${s} Sechzehntel`);
    }
  });
  /* Gitarrenverstärker: Vorfilter, Verzerrung, Box. Kurzer Vorlauf vom Ende her hält die Naht sauber */
  for (const [src, out, other] of [
    [gl, L, R],
    [gr, R, L],
  ]) {
    let h = 0,
      a = 0,
      b = 0,
      h2 = 0;
    for (let i = -6000; i < N; i++) {
      const x = src[(i + N) % N];
      h += (x - h) * 0.03;
      const y = Math.tanh((x - h) * 5);
      a += (y - a) * 0.44;
      b += (a - b) * 0.44;
      h2 += (b - h2) * 0.02;
      if (i >= 0) {
        out[i] += (b - h2) * 0.25;
        other[i] += (b - h2) * 0.06;
      }
    }
  }
  const dl = Math.round(st * 3);
  for (let i = 0; i < N; i++) {
    const e = k => ld[(i - k * dl + N * 2) % N];
    L[i] += ld[i] * 0.8 + e(1) * 0.26 + e(3) * 0.09;
    R[i] += ld[i] * 0.8 + e(2) * 0.18 + e(4) * 0.06;
  }
  /* Handylautsprecher geben unter 400 Hz kaum etwas wieder: Bass zurücknehmen und die Lautheit an den Mitten ausrichten */
  let sum = 0;
  for (const ch of [L, R]) {
    let lo = 0,
      mid = 0;
    for (let i = -4000; i < N; i++) {
      const x = ch[(i + N) % N]; // Vorlauf liest das noch unveränderte Ende
      lo += (x - lo) * 0.024;
      mid += (x - mid) * 0.076;
      if (i < 0) continue;
      sum += (x - mid) ** 2;
      ch[i] = x - lo * 0.62;
    }
  }
  const k = 0.13 / Math.sqrt(sum / (2 * N));
  for (const ch of [L, R]) for (let i = 0; i < N; i++) ch[i] = Math.tanh(ch[i] * k) * 0.95;
  return { L, R, sr: SR };
}
if (typeof module !== 'undefined') module.exports = { TUNES, renderTune };
else
  onmessage = e => {
    const r = renderTune(TUNES[e.data]);
    postMessage({ name: e.data, ...r }, [r.L.buffer, r.R.buffer]);
  };
