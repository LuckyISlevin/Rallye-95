'use strict';
/* ---------- Strecke aus der Kurzschrift einer Etappe berechnen ---------- */
/* Gleitender Mittelwert, macht aus Kurvenanfängen und Steigungen weiche Übergänge */
const soften = (a, r) =>
  a.map((_, i) => {
    let s = 0;
    for (let o = -r; o <= r; o++) s += a[clamp(i + o, 0, a.length - 1)];
    return s / (2 * r + 1);
  });
function makeTrack(st) {
  const ds = STEP,
    T = { ds, x: [], y: [], z: [], h: [], k: [], surf: [], v: [], jumps: [] };
  let bend = [],
    y = [0],
    belag = 'schotter',
    rest = 0;
  for (const w of st.route.trim().split(/\s+/)) {
    const m = w.match(/^([GLR])(\d+)(!)?(?:\/(\d+))?(?:\^(-?\d+))?$/);
    if (!m) {
      if (!SURF[w]) throw Error('Unbekannter Streckenteil: ' + w);
      belag = w;
      continue;
    }
    const [, art, wert, sprung, radius, hoehe] = m,
      len = art === 'G' ? +wert : ((+wert * Math.PI) / 180) * radius,
      n = Math.round((len + rest) / ds),
      k = art === 'G' ? 0 : ((art === 'R' ? 1 : -1) * len) / radius / (n * ds);
    rest += len - n * ds;
    if (sprung) T.jumps.push((bend.length + n / 2) * ds);
    for (let i = 0; i < n; i++) {
      bend.push(k);
      y.push(y.at(-1) + (hoehe || 0) / n);
      T.surf.push(belag);
    }
  }
  const N = (T.N = bend.length);
  T.L = (N - 1) * ds;
  T.start = 60;
  T.goal = T.L - 260;
  T.k = soften(soften(bend, 2), 2); /* + = rechts */
  T.y = soften(soften(y.slice(0, N), 6), 6);
  let x = 0,
    z = 0,
    h = 0;
  for (let i = 0; i < N; i++) {
    T.x.push(x);
    T.z.push(z);
    T.h.push(h);
    const h1 = h - T.k[i] * ds;
    x += Math.sin((h + h1) / 2) * ds;
    z += Math.cos((h + h1) / 2) * ds;
    h = h1;
  }
  for (const j of T.jumps)
    for (let i = 0; i < N; i++) {
      const d = i * ds - j;
      if (d > -26 && d < 14) T.y[i] += 1.9 * (d < 0 ? smooth(-26, 0, d) : 1 - smooth(0, 14, d));
    }
  /* Richttempo: Kurvenlimit, dann rückwärts bremsen, vorwärts beschleunigen */
  const vm = T.k.map((k, i) =>
    Math.min(50 * SURF[T.surf[i]].v, 16.5 * (Math.sqrt(1 + (4 * 1.6) / (33 * Math.max(Math.abs(k), 0.001))) - 1)),
  );
  for (let i = N - 2; i >= 0; i--) vm[i] = Math.min(vm[i], Math.sqrt(vm[i + 1] ** 2 + 2 * 11 * ds));
  for (let i = 1; i < N; i++) vm[i] = Math.min(vm[i], Math.sqrt(vm[i - 1] ** 2 + 2 * ds * 11 * (1 - vm[i - 1] / 56)));
  T.v = vm;
  /* Drei Checkpoints teilen die Etappe in vier Abschnitte mit Richtzeiten */
  T.cps = [1, 2, 3].map(q => T.start + ((T.goal - T.start) * q) / 4);
  const marks = [T.start, ...T.cps, T.goal];
  T.ref = T.cps
    .concat(0)
    .map((_, q) => vm.reduce((a, v, i) => a + (i * ds >= marks[q] && i * ds < marks[q + 1] ? ds / v : 0), 0));
  /* Ansagen des Copiloten */
  T.notes = [];
  const on = i => i < N && Math.abs(T.k[i]) > 0.0085;
  for (let q = 0; q < N; q++)
    if (on(q)) {
      const dir = Math.sign(T.k[q]);
      let e = q,
        mx = 0,
        ang = 0;
      while (on(e) && Math.sign(T.k[e]) === dir) {
        mx = Math.max(mx, Math.abs(T.k[e]));
        ang += Math.abs(T.k[e]) * ds;
        e++;
      }
      if (ang > 0.3 && q * ds < T.goal) {
        const c = mx > 0.042 && ang > 2 ? 3 : mx > 0.03 ? 2 : mx > 0.018 ? 1 : 0,
          long = (e - q) * ds > 85 && c < 3;
        T.notes.push({
          i: q,
          e,
          dir,
          c,
          short: ['Leicht', 'Mittel', 'Eng', 'Haarnadel'][c],
          txt: ['Leichte', 'Mittlere', 'Enge', 'Haarnadel'][c] + (dir > 0 ? ' rechts' : ' links') + (long ? ', lang' : ''),
        });
      }
      q = e - 1;
    }
  for (const j of T.jumps) T.notes.push({ i: Math.round((j - 20) / ds), c: 4, dir: 0, short: 'Sprung', txt: 'Achtung, Sprung' });
  for (let i = 1; i < N; i++)
    if (T.surf[i] === 'eis' && T.surf[i - 1] !== 'eis') T.notes.push({ i, c: 5, dir: 0, short: 'Eis', txt: 'Achtung, Eis' });
  return T;
}
/* Punkt auf der Strecke bei Distanz s mit Querversatz (+ = rechts) */
function at(T, s, lat = 0) {
  const f = clamp(s, 0, T.L - 0.01) / T.ds,
    i = Math.floor(f),
    j = i + 1,
    t = f - Math.floor(f),
    h = T.h[i] + wrapA(T.h[j] - T.h[i]) * t;
  return {
    i,
    h,
    x: lerp(T.x[i], T.x[j], t) - Math.cos(h) * lat,
    z: lerp(T.z[i], T.z[j], t) + Math.sin(h) * lat,
    y: lerp(T.y[i], T.y[j], t),
    k: lerp(T.k[i], T.k[j], t),
    v: lerp(T.v[i], T.v[j], t),
  };
}
/* Projektion einer Weltposition auf die Strecke, Suche rund um den letzten Index */
function locate(T, x, z, hint) {
  let bi = hint,
    bd = 1e9;
  for (let o = -8; o <= 8; o++) {
    const i = clamp(hint + o, 0, T.N - 1),
      d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  const h = T.h[bi],
    dx = x - T.x[bi],
    dz = z - T.z[bi];
  const al = dx * Math.sin(h) + dz * Math.cos(h),
    s = clamp(bi * T.ds + al, 0, T.L),
    p = at(T, s);
  return { i: bi, s, lat: -(x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h), h: p.h, y: p.y, surf: T.surf[p.i], k: p.k };
}
const edgeY = lat => {
  const o = Math.abs(lat) - HW;
  return o > 0 ? o * 0.08 : 0;
};
