'use strict';
/* ---------- Helfer ---------- */
const TAU = Math.PI * 2,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  v = clamp((v - a) / (b - a), 0, 1);
  return v * v * (3 - 2 * v);
};
const wrapA = a => {
  a = (a + Math.PI) % TAU;
  return a < 0 ? a + Math.PI : a - Math.PI;
};
const mod = (a, n) => ((a % n) + n) % n;
const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
};
const hex = c => [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const $ = id => document.getElementById(id);
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('rallye95.' + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('rallye95.' + k, JSON.stringify(v));
    } catch {}
  },
};

/* ---------- Pixelfont 5x7: je Zeichen 7 Zeilen, eine Base32-Ziffer pro Zeile ---------- */
const FONT = {
  A: 'ehhvhhh',
  B: 'uhhuhhu',
  C: 'ehggghe',
  D: 'uhhhhhu',
  E: 'vgguggv',
  F: 'vgguggg',
  G: 'ehgnhhf',
  H: 'hhhvhhh',
  I: 'e44444e',
  J: '72222ic',
  K: 'hikokih',
  L: 'ggggggv',
  M: 'hrllhhh',
  N: 'hhpljhh',
  O: 'ehhhhhe',
  P: 'uhhuggg',
  Q: 'ehhhlid',
  R: 'uhhukih',
  S: 'fgge11u',
  T: 'v444444',
  U: 'hhhhhhe',
  V: 'hhhhha4',
  W: 'hhhllla',
  X: 'hha4ahh',
  Y: 'hhha444',
  Z: 'v1248gv',
  0: 'ehjlphe',
  1: '4c4444e',
  2: 'eh1248v',
  3: 'v2421he',
  4: '26aiv22',
  5: 'vgu11he',
  6: '68guhhe',
  7: 'v124888',
  8: 'ehhehhe',
  9: 'ehhf12c',
  Ä: 'hehhvhh',
  Ö: 'hehhhhe',
  Ü: 'h0hhhhe',
  '.': '00000cc',
  ',': '0000448',
  ':': '0cc0cc0',
  '!': '4444404',
  '?': 'eh12404',
  '-': '000v000',
  '+': '044v440',
  '/': '11248gg',
  "'": '4480000',
  '%': 'op248j3',
  '(': '2488842',
  ')': '8422248',
  '▶': 'gosusog',
  '◀': '137f731',
  '&': 'cik8lid',
};
const glyphs = {};
function glyph(ch, col) {
  const key = ch + col;
  let g = glyphs[key];
  if (g) return g;
  g = canvas(5, 7);
  const x = g.getContext('2d');
  x.fillStyle = col;
  [...(FONT[ch] || '')].forEach((d, r) => {
    const n = parseInt(d, 32);
    for (let i = 0; i < 5; i++) if ((n >> (4 - i)) & 1) x.fillRect(i, r, 1, 1);
  });
  return (glyphs[key] = g);
}
/* Metallischer Verlauf für große Ziffern: oben hell, Glanzkante in der Mitte, unten satt */
function sheen(x, w, h) {
  x.globalCompositeOperation = 'source-atop';
  for (let j = 0; j < h; j++) {
    const t = j / h;
    x.fillStyle =
      t < 0.46 ? `rgba(255,255,255,${(0.5 - t * 0.7).toFixed(2)})` : `rgba(28,12,48,${(0.36 - (t - 0.46) * 0.42).toFixed(2)})`;
    x.fillRect(0, j, w, 1);
  }
  x.globalCompositeOperation = 'source-over';
}
/* Anzeige-Schrift mit Kontur, damit sie auf Himmel, Schnee und Asphalt lesbar bleibt */
function glyphO(ch, col, k) {
  const key = ch + col + k;
  let g = glyphs[key];
  if (g) return g;
  g = canvas(5 * k + 2, 7 * k + 2 + (k > 1));
  const x = g.getContext('2d');
  x.imageSmoothingEnabled = false;
  for (const [i, j] of [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    ...(k > 1
      ? [
          [1, 3],
          [0, 3],
          [2, 3],
        ]
      : []),
  ])
    x.drawImage(glyph(ch, '#1b1420'), i, j, 5 * k, 7 * k);
  if (k > 1) {
    const m = canvas(5 * k, 7 * k),
      y = m.getContext('2d');
    y.imageSmoothingEnabled = false;
    y.drawImage(glyph(ch, col), 0, 0, 5 * k, 7 * k);
    sheen(y, 5 * k, 7 * k);
    x.drawImage(m, 1, 1);
  } else x.drawImage(glyph(ch, col), 1, 1, 5 * k, 7 * k);
  return (glyphs[key] = g);
}
function textO(ctx, s, x, y, k = 1, col = '#fff', al = 0) {
  s = norm(s);
  x = Math.round(x - textW(s, k) * al) - 1;
  y = Math.round(y) - 1;
  for (const ch of s) {
    if (ch !== ' ') ctx.drawImage(glyphO(ch, col, k), x, y);
    x += 6 * k;
  }
}
const norm = s => String(s).replace(/ß/g, 'ss').toUpperCase();
const textW = (s, k = 1) => norm(s).length * 6 * k - k;
function text(ctx, s, x, y, k = 1, col = '#fff', al = 0, sh = '#1b1420') {
  s = norm(s);
  x = Math.round(x - textW(s, k) * al);
  y = Math.round(y);
  ctx.imageSmoothingEnabled = false;
  for (const pass of sh ? [sh, col] : [col]) {
    let px = x + (pass === sh ? k : 0);
    const py = y + (pass === sh ? k : 0);
    for (const ch of s) {
      if (ch !== ' ') ctx.drawImage(glyph(ch, pass), px, py, 5 * k, 7 * k);
      px += 6 * k;
    }
  }
}
/* Text als Canvas fürs DOM, Größe in Pixel-Einheiten --u */
function pxText(s, k = 1, col = '#fff') {
  const c = canvas(textW(s, k) + k, 8 * k);
  c.className = 'px';
  c.style.width = `calc(var(--u)*${c.width})`;
  c.style.height = `calc(var(--u)*${c.height})`;
  const x = c.getContext('2d');
  text(x, s, k, k, k, '#0e0a14', 0, null);
  if (k > 1) {
    const m = canvas(c.width, 7 * k),
      y = m.getContext('2d');
    text(y, s, 0, 0, k, col, 0, null);
    sheen(y, m.width, m.height);
    x.drawImage(m, 0, 0);
  } else text(x, s, 0, 0, k, col, 0, null);
  return c;
}
