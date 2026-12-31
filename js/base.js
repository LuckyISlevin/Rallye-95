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

/* ---------- Schrift ----------
   Alle Maße in HUD-Einheiten: Stufe k entspricht einer Versalhöhe von 7k. Die Leinwand selbst hat volle Geräteauflösung */
const SCHNITT =
    '"Avenir Next Condensed","Helvetica Neue Condensed","Roboto Condensed","Arial Narrow","Liberation Sans Narrow",Arial,sans-serif',
  schrift = k => `${k > 1 ? 'italic 800' : '700'} ${k > 1 ? k * 9.4 : 9.2}px ${SCHNITT}`;
const messen = canvas(1, 1).getContext('2d'),
  breiten = {};
const norm = s => String(s).toUpperCase();
function textW(s, k = 1) {
  s = norm(s);
  const key = k + s;
  if (breiten[key]) return breiten[key];
  messen.font = schrift(k);
  if (Object.keys(breiten).length > 3000) for (const q in breiten) delete breiten[q];
  return (breiten[key] = messen.measureText(s).width);
}
/* y ist die Oberkante der Versalien, al = 0 links, 0.5 mittig, 1 rechts */
function text(ctx, s, x, y, k = 1, col = '#fff', al = 0) {
  ctx.font = schrift(k);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = col;
  ctx.fillText(norm(s), x - textW(s, k) * al, y + 7 * k);
}
/* mit weichem Schatten, damit Schrift auf Himmel, Schnee und Asphalt lesbar bleibt */
function textO(ctx, s, x, y, k = 1, col = '#fff', al = 0) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = k > 1 ? 2.2 : 1.8;
  ctx.strokeStyle = 'rgba(8,12,20,.42)';
  ctx.font = schrift(k);
  ctx.strokeText(norm(s), x - textW(s, k) * al, y + 7 * k + 0.4);
  ctx.restore();
  text(ctx, s, x, y, k, col, al);
}
/* Text fürs DOM */
function pxText(s, k = 1, col = '#fff') {
  const e = document.createElement('span');
  e.className = 't' + (k > 1 ? ' gross' : '');
  e.textContent = s;
  e.style.color = col;
  if (k > 1) e.style.fontSize = `calc(var(--u)*${k * 9.4})`;
  return e;
}
