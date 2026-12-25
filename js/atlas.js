'use strict';
/* ---------- Texturen und Sprites, alle per Code gemalt ----------
   Pix ist ein kleiner Pixelpuffer. Farben sind [r, g, b] von 0 bis 255 */
class Pix {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.d = new Uint8ClampedArray(w * h * 4);
  }
  set(x, y, c, a = 255) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
    this.d[i + 3] = a;
  }
  has(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[(y * this.w + x) * 4 + 3] > 0;
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /* Fläche mit senkrechtem Verlauf und hellem linken Rand */
  slab(x, y, w, h, c, d = 0.25) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        this.set(x + i, y + j, shade(c, 1 + d * (0.5 - j / h) + (i === 0 ? 0.12 : i === w - 1 ? -0.2 : 0)));
  }
  get image() {
    return new ImageData(this.d, this.w, this.h);
  }
}
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)],
  shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f],
  blend = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/* Farbrampe aus wenigen Stützfarben, t von 0 (dunkel) bis 1 (hell), auf n Stufen gerundet */
const ramp = (cols, n = 9) => {
  const c = cols.map(rgb),
    out = [];
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (c.length - 1),
      k = Math.min(c.length - 2, f | 0);
    out.push(blend(c[k], c[k + 1], f - k));
  }
  return t => out[clamp(Math.round(t * (n - 1)), 0, n - 1)];
};
/* Rauschen, das sich nach p Einheiten nahtlos wiederholt */
const pnoise = (x, y, p, q = p) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j),
    a = mod(i, p),
    b = mod(i + 1, p),
    c = mod(j, q),
    d = mod(j + 1, q);
  return lerp(lerp(hash(a, c), hash(b, c), u), lerp(hash(a, d), hash(b, d), u), v) * 2 - 1;
};
const fbm = (u, v, p, oct, seed = 0) => {
  let s = 0,
    a = 0.55;
  for (let o = 0; o < oct; o++, p *= 2, a *= 0.55) s += pnoise(u * p + seed * p, v * p, p) * a;
  return s;
};
function noiseTex(n, fn) {
  const x = new Pix(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) x.set(i, j, fn(i, j));
  return x.image;
}

/* ---------- Fahrbahn, 128 Pixel auf 11 m Breite und 12 m Länge ---------- */
function roadTex(kind, dark) {
  const R = rng(kind.length * 7 + 3),
    n = 128,
    hx = new Float32Array(n * n),
    pal = {
      schotter: ramp(dark ? ['#5b4a37', '#8a7355', '#a38b69', '#c4ae8a'] : ['#94683c', '#cf9f66', '#dfb47c', '#f7dcaa']),
      asphalt: ramp(['#34343f', '#54545f', '#646470', '#82828c']),
      matsch: ramp(['#32231a', '#5a412d', '#735539', '#94755a']),
      schnee: ramp(['#8c9fcf', '#bccbec', '#d5e0f7', '#ffffff']),
      eis: ramp(['#5c8fbe', '#86b9de', '#a9d5ee', '#eefaff']),
    }[kind];
  const wrap = (i, j) => mod(j, n) * n + mod(i, n);
  /* Höhenbild: Körnung, Spurrinnen, Steine. Daraus entsteht Licht von links oben */
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n,
        m = Math.abs(i - 63.5),
        rut = Math.abs(m - 19 - pnoise(v * 4, 2, 4) * 2.5);
      let h = fbm(u, v, 6, 4) * 0.8;
      if (kind === 'asphalt') h = fbm(u, v, 5, 3) * 0.25 + (R() - 0.5) * 0.35;
      else if (kind === 'eis') h = fbm(u, v, 3, 3) * 0.9 - Math.max(0, 0.06 - Math.abs(fbm(u, v, 4, 3, 5))) * 14;
      else h += (R() - 0.5) * 0.45 - smooth(8, 2, rut) * (kind === 'schnee' ? 0.7 : 0.55) + smooth(54, 62, m) * 0.5;
      hx[j * n + i] = h;
    }
  if (kind === 'schotter' || kind === 'matsch')
    for (let k = 0; k < 230; k++) {
      const x = (R() * n) | 0,
        y = (R() * n) | 0,
        r = R() < 0.12 ? 2 : 1;
      if (Math.abs(Math.abs(x - 63.5) - 19) < 6 && R() < 0.7) continue;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) hx[wrap(x + i, y + j)] += 0.55;
    }
  const cracks = (i, j) => Math.abs(fbm(i / n, j / n, 3, 4, 3)) < 0.012 && fbm(i / n, j / n, 2, 2, 8) > 0.3;
  return noiseTex(n, (i, j) => {
    const h = hx[j * n + i],
      l = h - hx[wrap(i + 1, j + 1)],
      m = Math.abs(i - 63.5);
    if (kind === 'asphalt') {
      const wear = fbm(i / n, j / n, 8, 3, 2);
      if (((m > 56 && m < 60) || (m < 2 && j < 64)) && wear < 0.42)
        return blend([232, 228, 216], [150, 150, 156], clamp(wear + 0.35 + (R() - 0.5) * 0.3, 0, 1));
      if (cracks(i, j)) return pal(0.02);
      const patch = i > 74 && i < 106 && j > 84 && j < 116 ? -0.12 : 0;
      return pal(0.46 + h * 0.3 + patch - smooth(9, 2, Math.abs(m - 19)) * 0.14);
    }
    let t = 0.5 + h * 0.22 + l * 0.32;
    if (kind === 'matsch' && fbm(i / n, j / n, 4, 3, 7) > 0.33)
      return blend([112, 118, 134], [196, 208, 222], clamp(fbm(i / n, j / n, 6, 2, 3) + 0.4, 0, 1));
    if (kind === 'schnee' && R() < 0.008) t = 1;
    if (kind === 'eis') t = 0.5 + h * 0.4 + ((i + j * 2) % 61 < 3 ? 0.18 : 0);
    return pal(t);
  });
}
/* Bodendetail: fast weiß, die Geländefarbe kommt aus den Eckpunkten */
function groundTex(kind) {
  const R = rng(kind.length + 40),
    n = 128,
    h = new Float32Array(n * n),
    at2 = (i, j) => mod(j, n) * n + mod(i, n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n,
        f = fbm(u, v, 4, 4);
      h[j * n + i] =
        kind === 'sand'
          ? f * 0.5 + Math.sin((v * 9 + f * 0.9 + Math.sin(u * TAU) * 0.35) * TAU) * 0.35
          : f * (kind === 'schnee' ? 0.9 : 0.6);
    }
  if (kind === 'gras')
    for (let k = 0; k < 2600; k++) {
      const x = (R() * n) | 0,
        y = (R() * n) | 0,
        b = (R() - 0.35) * 0.9,
        lean = R() < 0.5 ? 1 : 0;
      for (let q = 0; q < 4; q++) h[at2(x + (q > 1 ? lean : 0), y - q)] += b * (0.4 + q * 0.2);
    }
  return noiseTex(n, (i, j) => {
    const a = h[j * n + i],
      l = a - h[at2(i + 1, j + 1)];
    let t = 0.86 + a * 0.13 + l * (kind === 'gras' ? 0.1 : 0.42) + (R() - 0.5) * 0.05;
    if (kind === 'sand' && R() < 0.012) t *= 0.72;
    if (kind === 'schnee' && R() < 0.01) t = 1.08;
    t = Math.round(t * 22) / 22;
    const warm = kind === 'gras' ? a * 16 : kind === 'schnee' ? -6 * (1 - t) * 6 : a * 6;
    return [246 * t + warm, 246 * t + (kind === 'gras' ? 4 : 0), 246 * t - warm * 1.2];
  });
}

/* Tiere als Zeichenraster */
const ANIMALS = {
  kuh: [
    '...................h..h.',
    '...................wbbw.',
    '..................wwwwbe',
    '.bbwwwwbbbwwwwbbbwwwwwp.',
    '.bbbwwbbbbbwwwbbbbwwbpp.',
    'bbbbwwwbbbwwwwwbbbbw....',
    'b.bwwwwwwwwwwwwwbbb.....',
    'b.wwwbbwwwwbbbwwwbw.....',
    'b.wwbbbbwwwbbbwwwww.....',
    '..wwwbbwwwwwbwwwwww.....',
    '..ww.pppw....ww.ww......',
    '..ww..ww.....ww.ww......',
    '..ww..ww.....ww.ww......',
    '..ww..ww.....ww.ww......',
    '..bb..bb.....bb.bb......',
  ],
  hirsch: [
    '..............t..t.t..',
    '............t.t..t.t..',
    '............tttt.ttt..',
    '...............ttt....',
    '...............bbbe...',
    '..............bbbbbbn.',
    '..............bbb.....',
    '..bbbbbbbbbbbbbbb.....',
    '.wbbbbbbbbbbbbbbb.....',
    '.wbbbbbbbbbbbbbb......',
    '..bbbbbbbbbbbbbb......',
    '..bbbdddddddbbb.......',
    '..bb.dd....bbd........',
    '..bb..d....bb.d.......',
    '..bb..d....bb.d.......',
    '..b...d....b..d.......',
    '..b...d....b..d.......',
    '..b...d....b..d.......',
  ],
  kamel: [
    '........................bb..',
    '.......................bbbeb',
    '......bb......bb.......bbbbb',
    '.....bbbb....bbbb......bb...',
    '....bbbbbb..bbbbbb.....bb...',
    '...bbbbbbbbbbbbbbbb...bbb...',
    '..bbbbbbbbbbbbbbbbbbbbbb....',
    '.bbbbbbbbbbbbbbbbbbbbbb.....',
    '.b.bbbbbbbbbbbbbbbbbbb......',
    '.b.bbbbbbbbbbbbbbbb.........',
    '.b.bbdddddddddddbbb.........',
    '...bb.dd......dd.bb.........',
    '...bb.dd......dd.bb.........',
    '...bb..d......d..bb.........',
    '...bb..d......d..bb.........',
    '...bb..d......d..bb.........',
    '...bb..d......d..bb.........',
    '...bbb.dd.....dd.bbb........',
  ],
  ziege: [
    '...............h.h..',
    '...............hh...',
    '..............wwww..',
    '..............wewww.',
    '.w............www...',
    'wwwwwwwwwwwwwwww.b..',
    '.wwwwwwwwwwwwwww....',
    '.wwwwwgwwwwwwww.....',
    '.wwwwggwwwwwwww.....',
    '.wwwwwwwwwwwwg......',
    '.ww.ww....ww.w......',
    '.g..g.....g..g......',
    '.g..g.....g..g......',
    '.g..g.....g..g......',
  ],
};

/* ---------- Sprites ---------- */
const SPR = {},
  AT = 1024;
function makeAtlas() {
  const out = new Uint8Array(AT * AT * 4),
    R = rng(99);
  let ax = 8,
    ay = 8,
    rowH = 0;
  const put = (name, w, h, fn) => {
    const X = new Pix(w, h);
    fn(X, w, h);
    if (ax + w + 8 > AT) {
      ax = 8;
      ay += rowH + 8;
      rowH = 0;
    }
    if (ay + h + 8 > AT) throw new Error('Atlas voll: ' + name);
    /* Durchsichtige Pixel bekommen die Durchschnittsfarbe, sonst säumen die verkleinerten Stufen dunkel */
    let r = 0,
      g = 0,
      b = 0,
      m = 0;
    for (let i = 0; i < X.d.length; i += 4)
      if (X.d[i + 3]) {
        r += X.d[i];
        g += X.d[i + 1];
        b += X.d[i + 2];
        m++;
      }
    const avg = [r / m, g / m, b / m];
    for (let j = -4; j < h + 4; j++)
      for (let i = -4; i < w + 4; i++) {
        const o = ((ay + j) * AT + ax + i) * 4,
          s = X.has(i, j) ? (j * w + i) * 4 : -1;
        out[o] = s < 0 ? avg[0] : X.d[s];
        out[o + 1] = s < 0 ? avg[1] : X.d[s + 1];
        out[o + 2] = s < 0 ? avg[2] : X.d[s + 2];
        out[o + 3] = s < 0 ? 0 : X.d[s + 3];
      }
    SPR[name] = [(ax + 0.05) / AT, (ay + 0.05) / AT, (ax + w - 0.05) / AT, (ay + h - 0.05) / AT];
    ax += w + 8;
    rowH = Math.max(rowH, h);
  };
  const pick = a => a[(R() * a.length) | 0];

  /* Laub aus vielen kleinen, einzeln beleuchteten Büscheln. inside(u, v) gibt die Kronenform vor */
  const leaves = (X, { n, r, flat = 1, inside, col, snow, up = 1 }) => {
    const { w, h } = X,
      pts = [];
    for (let t = 0; pts.length < n && t < n * 20; t++) {
      const u = R(),
        v = R();
      if (inside(u, v)) pts.push([u, v]);
    }
    pts.sort((a, b) => (b[1] - a[1]) * up);
    for (const [u, v] of pts) {
      const rr = r * (0.7 + R() * 0.6),
        ry = rr * flat,
        cx = u * w,
        cy = v * h,
        base = 0.42 - (u - 0.5) * 0.5 - (v - 0.45) * 0.28 + (R() - 0.5) * 0.24;
      for (let j = -Math.ceil(ry); j <= ry; j++)
        for (let i = -Math.ceil(rr); i <= rr; i++) {
          const a = i / rr,
            b = j / ry,
            d = a * a + b * b;
          if (d > 1 - R() * 0.35) continue;
          const l = base - a * 0.2 - b * 0.3 + (R() - 0.5) * 0.1;
          X.set(cx + i, cy + j, snow && b < 0.05 + R() * 0.3 ? snow(l + 0.42) : col(l));
        }
    }
  };
  const trunk = (X, x, y0, y1, w, col, bend = () => 0) => {
    for (let j = y0; j < y1; j++)
      for (let i = 0; i < w; i++) X.set(x + bend(j) + i, j, col(0.95 - (i / w) * 0.8 + (hash(i, j >> 1) - 0.5) * 0.35));
  };
  const BARK = ramp(['#20140f', '#4a3224', '#7a5a40', '#a5835f']),
    SNOW = ramp(['#7d92c4', '#b9c9ea', '#eaf0fb', '#ffffff']);
  const conifer = (cols, snow, tiers) => (X, w, h) => {
    trunk(X, w / 2 - 3, h - 22, h, 7, BARK);
    leaves(X, {
      n: 330,
      r: 6.4,
      flat: 0.55,
      col: ramp(cols),
      snow: snow && SNOW,
      inside: (u, v) => {
        if (v > 0.9 || v < 0.02) return false;
        const t = v / 0.9,
          lay = (t * tiers) % 1;
        return Math.abs(u - 0.5) < 0.43 * Math.pow(t, 0.9) * (0.5 + 0.5 * lay) + 0.02;
      },
    });
  };
  put('white', 24, 24, X => X.rect(0, 0, 24, 24, [255, 255, 255]));
  {
    const s = SPR.white;
    SPR.white = [s[0] + 10 / AT, s[1] + 10 / AT, s[2] - 10 / AT, s[3] - 10 / AT];
  }
  put('tanne', 96, 168, conifer(['#0d2a22', '#1c4a33', '#33703f', '#69a24e', '#b2cf6c'], 0, 7));
  put('fichte', 80, 184, conifer(['#0b2526', '#17413a', '#2a6148', '#4f8f5c', '#96c07c'], 0, 9));
  put('schneetanne', 80, 184, conifer(['#0e2530', '#183f44', '#2b5e56', '#4d8a78', '#8fc0a4'], 1, 8));
  put('zypresse', 36, 144, (X, w, h) => {
    trunk(X, 15, h - 12, h, 6, BARK);
    leaves(X, {
      n: 210,
      r: 4.2,
      flat: 1.7,
      col: ramp(['#10291d', '#234a2c', '#3f6e38', '#7a9e4c', '#b9c56c']),
      inside: (u, v) =>
        v < 0.93 && Math.abs(u - 0.5) < 0.38 * Math.sin(Math.min(1, v / 0.6 + 0.04) * 1.57) * (v > 0.8 ? (0.97 - v) / 0.17 : 1),
    });
  });
  put('palme', 112, 140, X => {
    const bend = j => Math.sin(j * 0.0225) * 8;
    for (let j = 32; j < 140; j++) {
      const w = 6 + (j > 126 ? (j - 126) / 3 : 0);
      for (let i = 0; i < w; i++) X.set(54 - w / 2 + bend(j) + i, j, BARK(0.98 - (i / w) * 0.7 - (j % 6 < 2 ? 0.28 : 0)));
    }
    const leaf = ramp(['#12331f', '#2b5f2f', '#4f8f3c', '#93bd4c', '#d5dd7a']);
    const cx = 60,
      cy = 31;
    for (const [a, len, li] of [
      [0.25, 44, 0.2],
      [2.9, 46, 0.3],
      [0.75, 46, 0.35],
      [2.4, 46, 0.5],
      [1.25, 38, 0.45],
      [1.85, 38, 0.6],
      [-0.25, 40, 0.3],
      [3.4, 42, 0.42],
    ])
      for (let t = 0; t < len; t += 0.5) {
        const px = cx + Math.cos(a) * t,
          py = cy - Math.sin(a) * t * 0.62 + (t * t) / 66,
          k = Math.sin((t / len) * 3) * 9 + 2;
        for (let q = 0; q < k; q++) {
          if ((((t * 2) | 0) + (q >> 1)) % 4 === 0 && q > 2) continue;
          X.set(px - Math.cos(a) * q * 0.35, py + q, leaf(li + 0.28 - q * 0.055));
        }
        X.set(px, py, leaf(li + 0.45));
      }
    for (const [i, j] of [
      [57, 33],
      [62, 34],
      [59, 37],
    ])
      for (let q = 0; q < 16; q++) X.set(i + (q & 3), j + (q >> 2), rgb(q < 5 ? '#c98a45' : '#7a4a26'));
  });
  const LAUB = ramp(['#2e4a1c', '#54782a', '#86a83a', '#bcd057', '#edee93']);
  put('birke', 96, 152, (X, w, h) => {
    const b = ramp(['#8d8a86', '#c9c5bb', '#f1eee3', '#ffffff']);
    trunk(X, 45, 52, h, 7, b, j => Math.sin(j * 0.05) * 1.5);
    for (let j = 54; j < h; j += 2)
      if (R() < 0.5) X.rect(45 + R() * 4 + Math.sin(j * 0.05) * 1.5, j, 2 + R() * 3, 1 + (R() < 0.4), rgb('#3b3634'));
    for (let q = 0; q < 26; q++) {
      X.set(49 + q * 0.7, 76 - q, rgb('#a7a29a'));
      X.set(48 - q * 0.6, 84 - q, rgb('#8d8a86'));
    }
    leaves(X, {
      n: 300,
      r: 5,
      flat: 0.85,
      col: LAUB,
      inside: (u, v) =>
        ((u - 0.5) / 0.4) ** 2 + ((v - 0.28) / 0.25) ** 2 < 1 ||
        ((u - 0.34) / 0.24) ** 2 + ((v - 0.52) / 0.1) ** 2 < 1 ||
        ((u - 0.7) / 0.2) ** 2 + ((v - 0.47) / 0.08) ** 2 < 1,
    });
  });
  put('akazie', 144, 100, (X, w, h) => {
    trunk(X, 67, 30, h, 8, BARK, j => Math.sin(j * 0.06) * 6);
    for (let i = 0; i < 34; i++)
      for (let q = 0; q < 4; q++) {
        X.set(68 - i * 1.2, 56 - i + q, BARK(0.75 - q * 0.15));
        X.set(74 + i * 1.3, 52 - i * 0.9 + q, BARK(0.6 - q * 0.15));
      }
    leaves(X, {
      n: 340,
      r: 5.4,
      flat: 0.55,
      col: ramp(['#343d1a', '#5b6a2a', '#86903a', '#b9b750', '#ece08a']),
      inside: (u, v) => ((u - 0.5) / 0.47) ** 2 + ((v - 0.2) / 0.16) ** 2 < 1 && v < 0.27 + 0.05 * Math.sin(u * 20),
    });
  });
  put('kaktus', 60, 92, X => {
    const g = ramp(['#143a2c', '#27623c', '#4a8f4a', '#86bd5e', '#d0e08a']);
    const arm = (x, y, w, h) => {
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const a = (i + 0.5) / w,
            cap = w / 2 - Math.sqrt(Math.max(0, (w / 2) ** 2 - (i - w / 2 + 0.5) ** 2));
          if (j < cap) continue;
          X.set(x + i, y + j, g(0.95 - a * 0.85 - (i % 4 === 3 ? 0.2 : 0) + (i % 4 === 1 && j % 5 === 0 ? 0.4 : 0)));
        }
    };
    arm(24, 4, 14, 88);
    arm(4, 26, 10, 30);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) X.set(9 + i, 50 + j + (i < 5 ? -1 : 0), g(0.8 - j * 0.08));
    arm(46, 18, 10, 34);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) X.set(37 + i, 46 + j, g(0.62 - j * 0.07));
    for (const [i, j] of [
      [27, 1],
      [32, 0],
      [49, 14],
    ]) {
      X.rect(i, j + 1, 5, 4, rgb('#e8487e'));
      X.rect(i + 1, j, 3, 2, rgb('#ff9ec4'));
    }
  });
  put('busch', 64, 38, X =>
    leaves(X, {
      n: 110,
      r: 5,
      flat: 0.8,
      col: ramp(['#2f3a1c', '#54682c', '#7f9440', '#aeb958', '#dcdc8c']),
      inside: (u, v) => ((u - 0.5) / 0.46) ** 2 + ((v - 0.98) / 0.86) ** 2 < 1,
    }),
  );
  /* Grasbüschel für den Fahrbahnrand */
  const tuft = (cols, dry) => X => {
    const g = ramp(cols);
    for (let k = 0; k < 46; k++) {
      const x = 4 + R() * 40,
        len = 8 + R() * 15 * (1 - Math.abs(x - 24) / 40),
        lean = (x - 24) / 30 + (R() - 0.5) * 0.7,
        l = 0.25 + R() * 0.45;
      for (let q = 0; q < len; q++) X.set(x + lean * q * 0.6, 25 - q, g(l + (q / len) * 0.4));
      if (dry && R() < 0.4) X.rect(x + lean * len * 0.6 - 1, 24 - len, 2, 3, g(1));
    }
  };
  put('gras', 48, 26, tuft(['#24401c', '#4a7a2e', '#82ad44', '#c6d870']));
  put('halme', 48, 26, tuft(['#6a4c26', '#a27c3e', '#cfa95a', '#f3dc98'], 1));
  put('schneebusch', 48, 26, X =>
    leaves(X, {
      n: 60,
      r: 5,
      flat: 0.8,
      col: ramp(['#26343c', '#46585c', '#7c8c86', '#b8c4b8']),
      snow: SNOW,
      inside: (u, v) => ((u - 0.5) / 0.44) ** 2 + ((v - 1) / 0.75) ** 2 < 1,
    }),
  );
  /* Felsen: Höhenbild mit Licht von links oben */
  const rock = (cols, snow) => (X, w, h) => {
    const c = ramp(cols),
      H2 = (i, j) =>
        Math.abs(noise(i * 0.075, j * 0.1 + 3)) * 1.1 + noise(i * 0.19, j * 0.22) * 0.35 - Math.abs(i / w - 0.42) * 1.3;
    for (let i = 0; i < w; i++) {
      const u = i / w,
        top = h * (0.06 + 1.7 * Math.abs(u - 0.46) ** 1.9 * 2) + noise(i * 0.13, 7) * 5;
      for (let j = Math.max(0, top | 0); j < h; j++) {
        const l = (H2(i, j) - H2(i + 2, j + 2)) * 0.85;
        X.set(
          i,
          j,
          snow && j < top + 6 + noise(i * 0.2, 1) * 5
            ? SNOW(0.8 - u * 0.4 + l)
            : c(0.62 - (u - 0.4) * 0.6 - (j / h) * 0.25 + l + (R() - 0.5) * 0.08),
        );
      }
    }
  };
  put('fels', 88, 56, rock(['#2c2530', '#5c4f50', '#8d7a6c', '#bba78e', '#ece0c4']));
  put('schneefels', 88, 56, rock(['#252b40', '#48526c', '#76829c', '#a8b4cc', '#dfe8f6'], 1));

  /* Publikum */
  const shirts = ['#e2482d', '#f3c13a', '#3e7bd6', '#f2f0e6', '#38a169', '#b04ab8', '#ff8a3c', '#34344a', '#2aa7b0'].map(rgb),
    skins = ['#f3c9a4', '#dba277', '#8f5e3f'].map(rgb),
    hairs = ['#3a2a22', '#c98d3c', '#1f1a20', '#8a4a2a', '#d8d2c4'].map(rgb),
    pants = ['#2d3b5e', '#4b4038', '#1f1a20', '#6b6f7a'].map(rgb);
  const person = (X, x, y, arms) => {
    const s = pick(shirts),
      k = pick(skins),
      h = pick(hairs),
      p = pick(pants),
      part = (i, j, w, hh, c) => {
        for (let b = 0; b < hh; b++)
          for (let a = 0; a < w; a++) X.set(x + i + a, y + j + b, shade(c, 1.12 - (a / w) * 0.42 - (b / hh) * 0.12));
      };
    part(4, 24, 4, 15, p);
    part(9, 24, 4, 15, shade(p, 0.85));
    part(4, 38, 4, 2, [40, 34, 38]);
    part(9, 38, 5, 2, [40, 34, 38]);
    part(3, 11, 11, 14, s);
    if (R() < 0.35) part(3, 16, 11, 3, pick(shirts));
    part(6, 3, 6, 7, k);
    part(7, 9, 4, 2, shade(k, 0.8));
    part(5, 1, 8, 3, h);
    part(5, 3, 1, 4, h);
    X.set(x + 7, y + 6, [40, 26, 28]);
    X.set(x + 10, y + 6, [40, 26, 28]);
    if (R() < 0.3) part(4, 1, 10, 2, pick(shirts));
    if (arms) {
      part(0, 3, 3, 10, k);
      part(14, 2, 3, 11, shade(k, 0.9));
      part(1, 11, 3, 4, s);
      part(13, 11, 3, 4, shade(s, 0.85));
    } else {
      part(1, 12, 3, 9, s);
      part(13, 12, 3, 9, shade(s, 0.8));
      part(1, 21, 3, 3, k);
      part(13, 21, 3, 3, k);
    }
  };
  for (const q of ['a', 'b', 'c'])
    put('fans' + q, 144, 52, X => {
      if (q !== 'a') {
        const x = q === 'b' ? 68 : 30,
          c1 = rgb(q === 'b' ? '#e2482d' : '#3e7bd6'),
          c2 = rgb(q === 'b' ? '#f3c13a' : '#f2f0e6');
        X.rect(x, 0, 2, 50, rgb('#d8d0bc'));
        for (let i = 0; i < 26; i++)
          for (let j = 0; j < 14; j++)
            X.set(x + 2 + i, j + 1 + Math.sin(i * 0.4) * 1.5, shade(j < 7 ? c1 : c2, 1 + Math.cos(i * 0.4) * 0.18));
      }
      for (let i = 0; i < 8; i++) person(X, 1 + i * 17.5 + R() * 5, 4 + R() * 4, R() < 0.5);
    });

  /* Tiere: kleine Handzeichnung, mit Scale2x geglättet und nachschattiert */
  const pix = (name, rows, pal) => {
    const w = rows[0].length,
      h = rows.length,
      g = (i, j) => (rows[j] && rows[j][i]) || '.';
    put(name, w * 2, h * 2, X => {
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const e = g(i, j),
            b = g(i, j - 1),
            d = g(i - 1, j),
            f = g(i + 1, j),
            k = g(i, j + 1),
            q = b !== k && d !== f ? [d === b ? d : e, b === f ? f : e, d === k ? d : e, k === f ? f : e] : [e, e, e, e];
          q.forEach((ch, n) => {
            if (!pal[ch]) return;
            const x = i * 2 + (n & 1),
              y = j * 2 + (n >> 1),
              edge = g(i, j - 1) === '.' && n < 2 ? 0.18 : g(i, j + 1) === '.' && n > 1 ? -0.2 : 0;
            X.set(x, y, shade(rgb(pal[ch]), 1.12 - (j / h) * 0.32 + edge + (hash(x, y) - 0.5) * 0.08));
          });
        }
    });
  };
  pix('kuh', ANIMALS.kuh, { b: '#6a3e2c', w: '#f4efe4', p: '#eaa79c', h: '#d8ccb0', e: '#1b1420' });
  pix('hirsch', ANIMALS.hirsch, { b: '#9a623c', d: '#6a412a', t: '#d8bf96', w: '#f4efe4', e: '#1b1420', n: '#1b1420' });
  pix('kamel', ANIMALS.kamel, { b: '#d3a464', d: '#a27646', e: '#1b1420' });
  pix('ziege', ANIMALS.ziege, { w: '#ece4d2', g: '#a89880', h: '#6f5a44', e: '#1b1420', b: '#c9b89a' });

  /* Schilder, Banden, Banner */
  for (const [n, d] of [
    ['pfeilR', 1],
    ['pfeilL', -1],
  ])
    put(n, 64, 44, X => {
      X.slab(10, 28, 5, 16, rgb('#8a7a6c'));
      X.slab(49, 28, 5, 16, rgb('#8a7a6c'));
      X.slab(0, 0, 64, 32, rgb('#d8432c'), 0.35);
      X.slab(2, 2, 60, 28, rgb('#fbf3dd'), 0.12);
      for (let q = 0; q < 3; q++)
        for (let j = 0; j < 24; j++) {
          const o = j < 12 ? j : 23 - j;
          for (let i = 0; i < 8; i++)
            X.set((d > 0 ? 6 + q * 18 + o : 50 - q * 18 - o) + i, 4 + j, shade(rgb('#e2482d'), 1.12 - j * 0.014));
        }
    });
  put('ballen', 48, 32, X => {
    const c = ramp(['#6e4a18', '#a87a2a', '#d8ac46', '#f3d67a', '#fff0b0']);
    for (let j = 0; j < 32; j++)
      for (let i = 0; i < 48; i++)
        X.set(i, j, c(0.78 - (j / 32) * 0.45 - (i > 44 ? 0.15 : 0) + (hash(i >> 1, j + (i >> 3)) - 0.5) * 0.45));
    for (const i of [13, 33]) X.slab(i, 0, 3, 32, rgb('#e2482d'), 0.6);
  });
  const banner = (n, s, bg, fg) =>
    put(n, 256, 32, X => {
      X.slab(0, 0, 256, 32, rgb(bg), 0.5);
      X.rect(0, 1, 256, 1, rgb(fg));
      X.rect(0, 30, 256, 1, rgb(fg));
      for (let i = 0; i < 32; i++)
        for (let j = 0; j < 32; j++) {
          const c = ((i >> 2) + (j >> 2)) & 1 ? [246, 246, 250] : [30, 24, 36];
          X.set(i, j, shade(c, 1.05 - j * 0.008));
          X.set(224 + i, j, shade(c, 1.05 - j * 0.008));
        }
      const c = canvas(256, 32);
      text(c.getContext('2d'), s, 128, 9, 2, '#ffffff', 0.5, null);
      const d = c.getContext('2d').getImageData(0, 0, 256, 32).data;
      for (const [o, col] of [
        [1, '#2a1512'],
        [0, fg],
      ])
        for (let j = 0; j < 30; j++)
          for (let i = 0; i < 254; i++) if (d[(j * 256 + i) * 4 + 3] > 99) X.set(i + o, j + o, rgb(col));
    });
  banner('start', 'Start', '#d8432c', '#fff6df');
  banner('ziel', 'Ziel', '#d8432c', '#fff6df');
  banner('check', 'Checkpoint', '#f0b52e', '#3a1d1a');
  put('post', 16, 64, X => {
    for (let j = 0; j < 64; j++)
      for (let i = 0; i < 16; i++)
        X.set(i, j, shade((j >> 3) & 1 ? rgb('#e2482d') : rgb('#fff6df'), 1.12 - Math.abs(i - 5) * 0.045));
  });
  /* Leitplanke, Steinmauer, Holzzaun. Waagrecht kachelbar über die Quadbreite */
  put('leitplanke', 64, 24, X => {
    X.slab(4, 0, 6, 24, rgb('#7c8290'));
    X.slab(36, 0, 6, 24, rgb('#7c8290'));
    const m = ramp(['#4c5362', '#838b9a', '#bcc4d0', '#f4f8fc']);
    for (let j = 0; j < 13; j++)
      for (let i = 0; i < 64; i++)
        X.set(i, 2 + j, m([0.7, 1, 0.8, 0.5, 0.25, 0.1, 0.45, 0.9, 0.75, 0.5, 0.3, 0.12, 0][j] + (hash(i >> 2, j) - 0.5) * 0.08));
    for (const i of [6, 38]) X.rect(i, 7, 2, 2, rgb('#e2482d'));
  });
  put('mauer', 64, 24, X => {
    const m = ramp(['#4e4638', '#8d8068', '#c4b594', '#efe4c8']);
    X.rect(0, 0, 64, 24, m(0));
    for (let r = 0; r < 4; r++)
      for (let x = r & 1 ? -5 : 0; x < 64; ) {
        const w = 8 + ((hash(x + 9, r) * 7) | 0),
          t = 0.5 + hash(x, r + 5) * 0.28;
        for (let j = 0; j < 5; j++)
          for (let i = 0; i < w - 1; i++)
            if (x + i >= 0)
              X.set(x + i, r * 6 + j, m(t + (j === 0 ? 0.25 : j === 4 ? -0.2 : 0) + (hash(x + i, r * 6 + j) - 0.5) * 0.14));
        x += w;
      }
  });
  put('zaun', 64, 24, X => {
    for (const i of [3, 35]) for (let j = 0; j < 24; j++) for (let q = 0; q < 6; q++) X.set(i + q, j, BARK(0.95 - q * 0.12));
    for (const y of [4, 14])
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 64; i++) X.set(i, y + j, BARK(1 - j * 0.16 + (hash(i >> 3, j + y) - 0.5) * 0.2));
  });
  /* Häuser */
  const win = (X, x, y, w, h, frame, shut) => {
    if (shut) {
      X.slab(x - 6, y, 5, h, shut);
      X.slab(x + w + 1, y, 5, h, shut);
      for (let j = 2; j < h; j += 2) {
        X.rect(x - 5, y + j, 3, 1, shade(shut, 0.72));
        X.rect(x + w + 2, y + j, 3, 1, shade(shut, 0.72));
      }
    }
    X.rect(x - 1, y - 1, w + 2, h + 2, frame);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        X.set(x + i, y + j, (i + j) % 11 < 4 ? [150, 196, 220] : blend([52, 76, 104], [96, 138, 168], j / h));
    X.rect(x + (w >> 1), y, 1, h, frame);
    X.rect(x, y + (h >> 1), w, 1, frame);
  };
  put('haus', 128, 76, X => {
    const w = ramp(['#b9a98c', '#e2d6bc', '#f6eeda']);
    for (let j = 0; j < 40; j++)
      for (let i = 0; i < 128; i++) X.set(i, j, w(0.75 - j * 0.006 + (hash(i >> 1, j >> 1) - 0.5) * 0.25));
    for (let j = 40; j < 76; j++)
      for (let i = 0; i < 128; i++)
        X.set(i, j, BARK(0.72 - (j % 7) * 0.07 - (j % 7 === 6 ? 0.2 : 0) + (hash(i >> 3, j) - 0.5) * 0.12));
    X.slab(0, 38, 128, 4, rgb('#5a3a24'));
    for (const i of [16, 56, 96]) {
      win(X, i, 8, 16, 18, rgb('#f8f4ea'), rgb('#3f7d4a'));
      X.slab(i - 6, 28, 28, 5, rgb('#6f4529'));
      for (let q = 0; q < 26; q++)
        X.rect(i - 5 + q, 25 + ((q * 7) % 4), 2, 3, rgb(['#e2364a', '#ff7a8a', '#4c8f3e'][(q * 5) % 3]));
    }
    for (const i of [14, 94]) win(X, i, 50, 16, 14, rgb('#d8c8a8'));
    X.slab(53, 48, 22, 28, rgb('#4a2c1c'));
    X.slab(56, 51, 16, 25, rgb('#7a4e30'));
    X.rect(68, 63, 2, 2, rgb('#f3c13a'));
  });
  put('villa', 128, 76, X => {
    const w = ramp(['#c4b492', '#ece0c4', '#fdf8ea']);
    for (let j = 0; j < 76; j++)
      for (let i = 0; i < 128; i++)
        X.set(i, j, w(0.85 - j * 0.004 + (hash(i >> 1, j >> 1) - 0.5) * 0.16 - (fbm(i / 128, j / 128, 4, 2) > 0.45 ? 0.3 : 0)));
    X.slab(0, 66, 128, 10, rgb('#b8a684'));
    X.slab(0, 34, 128, 3, rgb('#d9c8a2'));
    const sh = rgb('#2f86ba');
    for (const i of [16, 56, 96]) win(X, i, 8, 14, 20, rgb('#fdf8ea'), sh);
    for (const i of [16, 96]) win(X, i, 44, 14, 18, rgb('#fdf8ea'), sh);
    X.slab(54, 42, 20, 34, rgb('#e4d6b4'));
    X.slab(57, 45, 14, 31, sh);
    X.rect(68, 60, 2, 2, rgb('#f3c13a'));
    for (let k = 0; k < 150; k++) {
      const a = R() * 24;
      X.rect(a, 76 - R() * (44 - a * 1.4), 2, 2, rgb(pick(['#d83f8a', '#f27ab4', '#3f7d3a', '#2f5f30'])));
    }
  });
  put('dach', 96, 64, X => {
    const c = ramp(['#4c1c1a', '#8a3626', '#bd5638', '#e58a58']);
    for (let j = 0; j < 64; j++)
      for (let i = 0; i < 96; i++) {
        const r = j >> 3,
          k = (i + (r & 1) * 4) & 7,
          t = hash((i + (r & 1) * 4) >> 3, r);
        X.set(i, j, c(0.5 + t * 0.25 + (k < 2 ? 0.16 : k > 6 ? -0.4 : 0) - ((j & 7) > 6 ? 0.45 : (j & 7) * -0.025)));
      }
  });
  /* Effekte */
  put('rauch', 48, 48, X => {
    for (let j = 0; j < 48; j++)
      for (let i = 0; i < 48; i++) {
        const u = (i - 23.5) / 23,
          v = (j - 23.5) / 23,
          d = Math.hypot(u, v) + noise(i * 0.16, j * 0.16) * 0.22,
          a = clamp((1 - d) * 1.6, 0, 1);
        if (a > 0.05)
          X.set(
            i,
            j,
            shade([255, 255, 255], clamp(0.86 - u * 0.12 - v * 0.2 + noise(i * 0.2, j * 0.2 + 9) * 0.1, 0.55, 1)),
            a * 230,
          );
      }
  });
  put('schatten', 32, 64, X => {
    for (let j = 0; j < 64; j++)
      for (let i = 0; i < 32; i++) {
        const u = Math.max(0, Math.abs(i - 15.5) - 10) / 5.5,
          v = Math.max(0, Math.abs(j - 31.5) - 24) / 7.5,
          a = clamp(1 - Math.hypot(u, v), 0, 1);
        if (a > 0) X.set(i, j, [255, 255, 255], Math.round(a * 6) * 42);
      }
  });
  put('glanz', 48, 48, X => {
    for (let j = 0; j < 48; j++)
      for (let i = 0; i < 48; i++) {
        const a = clamp(1 - Math.hypot(i - 23.5, j - 23.5) / 23.5, 0, 1);
        if (a > 0) X.set(i, j, [255, 255, 255], a * a * 255);
      }
  });
  return { data: out, used: ay + rowH };
}
