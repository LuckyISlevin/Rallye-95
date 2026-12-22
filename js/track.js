'use strict';
function makeTrack(st) {
  const P = st.pts,
    n = P.length,
    raw = [];
  const cr = (a, b, c, d, t) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 40; j++)
      raw.push([0, 1, 2].map(k => cr(P[mod(i - 1, n)][k], P[i][k], P[(i + 1) % n][k], P[(i + 2) % n][k], j / 40)));
  const len = [0];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i],
      b = raw[(i + 1) % raw.length];
    len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const L = len[raw.length],
    N = Math.round(L / STEP),
    ds = L / N,
    T = { N, L, ds, x: [], y: [], z: [], h: [], k: [], surf: [], v: [], hw: HW };
  for (let i = 0, j = 0; i < N; i++) {
    const s = i * ds;
    while (len[j + 1] <= s) j++;
    const t = (s - len[j]) / (len[j + 1] - len[j]),
      a = raw[j],
      b = raw[(j + 1) % raw.length];
    T.x.push(lerp(a[0], b[0], t));
    T.z.push(lerp(a[1], b[1], t));
    T.y.push(lerp(a[2], b[2], t));
  }
  for (const f of st.jumps)
    for (let i = 0; i < N; i++) {
      const d = mod(i * ds - f * L + 60, L) - 60;
      if (d > -26 && d < 14) T.y[i] += 1.9 * (d < 0 ? smooth(-26, 0, d) : 1 - smooth(0, 14, d));
    }
  T.jumps = st.jumps.map(f => f * L);
  for (let i = 0; i < N; i++) {
    const a = mod(i - 1, N),
      b = (i + 1) % N;
    T.h.push(Math.atan2(T.x[b] - T.x[a], T.z[b] - T.z[a]));
    let q = st.surf[0][1];
    for (const [f, name] of st.surf) if (i / N >= f) q = name;
    T.surf.push(q);
  }
  const k0 = T.h.map((h, i) => -wrapA(T.h[(i + 1) % N] - T.h[mod(i - 1, N)]) / (2 * ds)); /* + = rechts */
  T.k = k0.map((_, i) => (k0[mod(i - 1, N)] + 2 * k0[i] + k0[(i + 1) % N]) / 4);
  /* Richttempo: Kurvenlimit, dann rückwärts bremsen, vorwärts beschleunigen */
  const vm = T.k.map((k, i) =>
    Math.min(50 * SURF[T.surf[i]].v, 16.5 * (Math.sqrt(1 + (4 * 1.6) / (33 * Math.max(Math.abs(k), 0.001))) - 1)),
  );
  for (let p = 0; p < 2; p++)
    for (let i = N - 1; i >= 0; i--) vm[i] = Math.min(vm[i], Math.sqrt(vm[(i + 1) % N] ** 2 + 2 * 11 * ds));
  for (let p = 0; p < 2; p++)
    for (let i = 0; i < N; i++) {
      const q = vm[mod(i - 1, N)];
      vm[i] = Math.min(vm[i], Math.sqrt(q * q + 2 * ds * 11 * (1 - q / 56)));
    }
  T.v = vm;
  T.ref = vm.reduce((a, v) => a + ds / v, 0);
  T.refHalf = [vm.slice(0, N >> 1).reduce((a, v) => a + ds / v, 0)];
  T.refHalf.push(T.ref - T.refHalf[0]);
  /* Ansagen des Copiloten */
  T.notes = [];
  const on = i => Math.abs(T.k[mod(i, N)]) > 0.0085;
  let i0 = 0;
  while (on(i0)) i0++;
  for (let q = i0; q < i0 + N; q++)
    if (on(q)) {
      const sg = Math.sign(T.k[mod(q, N)]);
      let e = q,
        mx = 0,
        ang = 0;
      while (on(e) && Math.sign(T.k[mod(e, N)]) === sg && e < i0 + N) {
        mx = Math.max(mx, Math.abs(T.k[mod(e, N)]));
        ang += Math.abs(T.k[mod(e, N)]) * ds;
        e++;
      }
      if (ang > 0.3) {
        const c = mx > 0.042 && ang > 2 ? 3 : mx > 0.03 ? 2 : mx > 0.018 ? 1 : 0;
        T.notes.push({
          i: mod(q, N),
          e: mod(e, N),
          dir: sg,
          c,
          long: (e - q) * ds > 85,
          txt:
            ['Leichte', 'Mittlere', 'Enge', 'Haarnadel'][c] +
            (sg > 0 ? ' rechts' : ' links') +
            ((e - q) * ds > 85 && c < 3 ? ', lang' : ''),
        });
      }
      q = e - 1;
    }
  for (const j of T.jumps) T.notes.push({ i: Math.round(mod(j - 20, L) / ds) % N, c: 4, dir: 0, txt: 'Achtung, Sprung' });
  return T;
}
/* Punkt auf der Strecke bei Distanz s mit Querversatz (+ = rechts) */
function at(T, s, lat = 0) {
  const f = mod(s, T.L) / T.ds,
    i = Math.floor(f) % T.N,
    j = (i + 1) % T.N,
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
    const i = mod(hint + o, T.N),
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
    s = mod(bi * T.ds + al, T.L),
    p = at(T, s);
  return { i: bi, s, lat: -(x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h), h: p.h, y: p.y, surf: T.surf[p.i], k: p.k };
}
const edgeY = lat => {
  const o = Math.abs(lat) - HW;
  return o > 0 ? o * 0.08 : 0;
};
