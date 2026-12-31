'use strict';
/* ---------- Welt einer Etappe: Gelände, Fernsicht, Fahrbahn, Bewuchs und Bauten ---------- */
let world = null;
/* Sonnenrichtung und Lichtwerte der aktuellen Etappe */
let SUN = [0, 1, 0];
const grad = Math.PI / 180;
/* Höhe der Tafeln in Metern */
const HOCH = {
  fichte: 17,
  schneefichte: 16,
  birke: 13,
  laub: 13,
  kiefer: 15,
  zypresse: 11,
  palme: 8.5,
  akazie: 7,
  kaktus: 4.4,
  busch: 2.6,
  dorn: 2,
  schneebusch: 2.2,
  fels: 2,
  schneefels: 2,
  gras: 0.62,
  halme: 0.66,
  schneegras: 0.55,
  hirsch: 2.05,
  kuh: 1.7,
  ziege: 1.25,
  kamel: 2.4,
  mensch: 1.95,
};
const HART = /fels|mensch|kaktus|kuh|ziege|kamel|hirsch/;
function buildWorld(si) {
  if (world && world.si === si) return world;
  if (world) {
    gl.deleteTexture(world.bergschatten);
    for (const t of [...world.tiles, ...world.fern]) for (const [m] of t.parts) gl.deleteBuffer(m.b);
    /* Bilder der alten Etappe freigeben, sonst läuft der Speicher am Handy voll */
    for (const k of ['himmel-' + world.st.id, 'tafel-' + world.st.id, `tafel-${world.st.id}-n`])
      if (BILD[k]) {
        gl.deleteTexture(BILD[k].t);
        if (BILD[k].env) gl.deleteTexture(BILD[k].env);
        delete BILD[k];
      }
  }
  const st = STAGES[si],
    T = makeTrack(st),
    R = rng(st.seed),
    N = T.N,
    C = 6.5,
    pad = 200,
    WEIT = 188;
  const x0 = Math.min(...T.x) - pad,
    z0 = Math.min(...T.z) - pad,
    nx = Math.ceil((Math.max(...T.x) + pad - x0) / C),
    nz = Math.ceil((Math.max(...T.z) + pad - z0) / C);
  const Hh = new Float32Array((nx + 1) * (nz + 1)),
    Dd = new Float32Array(Hh.length),
    Ao = new Float32Array(Hh.length).fill(1);
  /* Streckenpunkte in Kacheln, damit jeder Geländepunkt nur seine Umgebung prüft */
  const B = 60,
    near = new Map();
  for (let i = 0; i < N; i += 2) {
    const k = Math.floor(T.x[i] / B) + ',' + Math.floor(T.z[i] / B);
    if (!near.has(k)) near.set(k, []);
    near.get(k).push(i);
  }
  const around = (x, z, r) => {
    const out = [],
      a = Math.floor(x / B),
      b = Math.floor(z / B);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) out.push(...(near.get(a + i + ',' + (b + j)) || []));
    return out;
  };
  const alle = [];
  for (let i = 0; i < N; i += 8) alle.push(i);
  /* Geländehöhe: nah an der Strecke folgt sie ihr, dahinter Hügel, in der Ferne Berge */
  const lage = (x, z, pts) => {
    let w = 0,
      h = 0,
      m = 1e12,
      best = 0;
    for (const q of pts) {
      const d = (T.x[q] - x) ** 2 + (T.z[q] - z) ** 2,
        g = 1 / (d * d + 1);
      w += g;
      h += g * T.y[q];
      if (d < m) {
        m = d;
        best = q;
      }
    }
    return [Math.sqrt(m), w ? h / w : 0, best];
  };
  const [bh, bf] = st.berg;
  const hoehe = (x, z, m, h, best) => {
    const n1 = noise(x / 62 + st.seed, z / 62),
      n2 = noise(x / 19, z / 19 + 9);
    let hill = st.amp * smooth(14, 85, m) * (0.42 + n1 * 0.75) + n2 * 2.2 * smooth(10, 24, m);
    if (m > 110) {
      let r = 0,
        f = 1 / bf,
        a = 0.56;
      for (let o = 0; o < 5; o++, f *= 2.03, a *= 0.5) {
        const n = noise(x * f + st.seed * 3.1 + o * 7, z * f - o * 3);
        r += a * (st.rund ? n * 0.5 + 0.5 : (1 - Math.abs(n)) ** 1.6);
      }
      hill += bh * smooth(120, 760, m) * Math.max(0, r - 0.22) * 1.3;
    }
    if (st.mesa) {
      const s = 13,
        q = hill / s,
        k = Math.floor(q);
      hill = lerp(hill, (k + smooth(0.62, 0.95, q - k)) * s, 0.8 * smooth(30, 70, m));
    }
    let y = m < HW + 6 ? h - 1.1 : h + smooth(HW + 5, HW + 13, m) * (0.9 + n2 * 0.8) + hill;
    /* Küste: links der Strecke fällt das Land ins Meer ab */
    if (st.sea) {
      const left = (x - T.x[best]) * Math.cos(T.h[best]) - (z - T.z[best]) * Math.sin(T.h[best]);
      y = lerp(y, st.sea - 5 - 20 * smooth(60, 200, left), smooth(17, 38 + n1 * 10, left));
    }
    return y;
  };
  let cell = null,
    pts = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * C,
        z = z0 + j * C,
        key = Math.floor(x / B) + ',' + Math.floor(z / B),
        q = j * (nx + 1) + i;
      if (key !== cell) {
        cell = key;
        pts = around(x, z, 3);
      }
      const [m, h, best] = lage(x, z, pts);
      Dd[q] = m;
      Hh[q] = m < 1e5 ? hoehe(x, z, m, h, best) : 0;
    }
  /* Alles Sichtbare landet nach Ort sortiert in Kacheln, gezeichnet werden nur nahe Kacheln vor der Kamera */
  const kacheln = TILE => {
    const map = new Map();
    return {
      map,
      bin: (kind, x, z) => {
        const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE);
        let t = map.get(k);
        if (!t) map.set(k, (t = { x: (Math.floor(x / TILE) + 0.5) * TILE, z: (Math.floor(z / TILE) + 0.5) * TILE, raw: {} }));
        return (t.raw[kind] ||= []);
      },
      fertig: () =>
        [...map.values()].map(t => ({
          x: t.x,
          z: t.z,
          r: TILE * 0.71,
          baeume: t.raw.tafel?.baeume || [],
          parts: Object.entries(t.raw).map(([k, a]) => [mesh(a), k]),
        })),
    };
  };
  const nah = kacheln(90),
    fern = kacheln(420),
    { bin } = nah;
  const hAt = (x, z) => {
    const u = clamp((x - x0) / C, 0, nx - 0.01),
      v = clamp((z - z0) / C, 0, nz - 0.01),
      i = u | 0,
      j = v | 0,
      q = j * (nx + 1) + i;
    return lerp(lerp(Hh[q], Hh[q + 1], u - i), lerp(Hh[q + nx + 1], Hh[q + nx + 2], u - i), v - j);
  };
  const sideP = (i, lat, y) => [T.x[i] - Math.cos(T.h[i]) * lat, T.y[i] + y, T.z[i] + Math.sin(T.h[i]) * lat],
    far = (x, z, d) => around(x, z, 1).every(i => (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2 >= d * d),
    pv = (x, z) => bin('ding', x, z),
    UV = TAFELN[st.id],
    arten = {};
  for (const k in UV) (arten[k.replace(/\d+$/, '')] ||= []).push(k);
  /* Tafel setzen, manche gespiegelt, damit sich nichts wiederholt */
  const stelle = (ziel, art, x, y, z, k, spiegel = R() < 0.5) => {
    const name = arten[art][(R() * arten[art].length) | 0],
      [u0, v0, u1, v1, asp] = UV[name],
      h = HOCH[art] * k,
      hell = 0.86 + R() * 0.24,
      warm = HART.test(art) ? 1 : 0.94 + R() * 0.12;
    /* Nadelbäume an der Strecke stehen zusätzlich als 3D-Modell bereit */
    const modell = ziel.baeume && BAUMART[name];
    if (modell)
      ziel.baeume.push({ name, x, y, z, h, d: R() * TAU, hell: hell * 1.05, schnee: name.startsWith('schnee') ? 1 : 0 });
    board(
      ziel,
      x,
      y,
      z,
      h * asp,
      h,
      spiegel ? [u1, v0, u0, v1] : [u0, v0, u1, v1],
      [hell * warm, hell, hell / warm],
      HART.test(art) ? 0 : modell ? 2 : 1,
    );
  };
  /* Felsblock als echtes Netz im Boden-Shader: bekommt damit Stein von allen Seiten und im Winter Schnee oben */
  const FELS = [0, 1, 2, 3].map(k => felsNetz(st.seed + k * 31));
  const block = (x, y, z, k) => {
    const { p, n, f } = FELS[(R() * 4) | 0],
      w = R() * TAU,
      c = Math.cos(w),
      s = Math.sin(w),
      [a, b, d] = [k * (0.8 + R() * 0.6), k * (0.62 + R() * 0.5), k * (0.8 + R() * 0.6)],
      ziel = bin('boden', x, z),
      ecken = p.map((q, i) => {
        const m = n[i],
          N3 = [m[0] / a, m[1] / b, m[2] / d],
          l = Math.hypot(...N3),
          X = q[0] * a,
          Z = q[2] * d,
          o = [];
        vtx(
          o,
          x + X * c + Z * s,
          y + q[1] * b,
          z - X * s + Z * c,
          clamp(0.72 + q[1] * 0.6, 0.45, 1),
          schneeWert(y),
          [(N3[0] * c + N3[2] * s) / l, N3[1] / l, (-N3[0] * s + N3[2] * c) / l],
          1,
          1,
          0,
        );
        return o;
      });
    for (const i of f) ziel.push(...ecken[i]);
  };
  const schneeWert = y => (st.schneegrenze ? smooth(st.schneegrenze - 7, st.schneegrenze + 9, y) : 0);
  const kleines = /busch|fels|dorn|kaktus/;
  const dunkel = (x, z, r, t) => {
    const a = Math.round((x - x0) / C),
      b = Math.round((z - z0) / C);
    for (let j = b - r; j <= b + r; j++)
      for (let i = a - r; i <= a + r; i++)
        if (i >= 0 && j >= 0 && i <= nx && j <= nz) Ao[j * (nx + 1) + i] = Math.max(0.5, Ao[j * (nx + 1) + i] - t);
  };
  const grenze = (y, z) => st.schneegrenze && y + noise(z / 21, y / 9) * 7 > st.schneegrenze;
  const put = (art, x, z, k) => {
    const y = hAt(x, z);
    if (st.sea && y < st.sea + 0.6) return;
    if (/fels/.test(art)) return block(x, y + 0.1, z, HOCH[art] * k * 0.62);
    if (art === 'fichte' && grenze(y, x)) art = 'schneefichte';
    const ziel = bin('tafel', x, z);
    ziel.baeume ||= [];
    stelle(ziel, art, x, y - (kleines.test(art) ? 0.12 : 0.35), z, k);
    if (!kleines.test(art)) dunkel(x, z, 1, 0.045);
  };
  for (let i = 0; i < N; i++)
    for (const q of [-1, 1])
      for (let c = 1.35 * st.density; c > R(); c--) {
        const art = st.trees[(R() * st.trees.length) | 0],
          lat = LIM + (kleines.test(art) ? 2.6 : 4.2) + R() ** 1.6 * 95,
          x = T.x[i] - Math.cos(T.h[i]) * lat * q + (R() - 0.5) * 4,
          z = T.z[i] + Math.sin(T.h[i]) * lat * q + (R() - 0.5) * 4;
        if (far(x, z, LIM + (kleines.test(art) ? 2 : 3.6))) put(art, x, z, 0.72 + R() * 0.55);
      }
  /* Felsgruppen am Hang */
  for (let k = 0; k < (st.brocken || 0); k++) {
    const i = 20 + ((R() * (N - 40)) | 0),
      q = R() < 0.5 ? -1 : 1,
      lat = LIM + 5 + R() * 26;
    for (let m = 0; m < 3 + R() * 5; m++) {
      const g = 1.2 + R() ** 2 * 4.2,
        l = lat + g + (R() - 0.3) * 9,
        x = T.x[i] - Math.cos(T.h[i]) * l * q + (R() - 0.5) * 12,
        z = T.z[i] + Math.sin(T.h[i]) * l * q + (R() - 0.5) * 12,
        y = hAt(x, z);
      if (far(x, z, LIM + 2 + g * 1.4) && !(st.sea && y < st.sea)) block(x, y + g * 0.1, z, g);
    }
  }
  /* Boden */
  const HT = (i, j) => Hh[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)],
    done = new Map();
  const schnee = y => (st.schneegrenze ? smooth(st.schneegrenze - 7, st.schneegrenze + 9, y) : 0);
  const vert = (q, i, j) => {
    let o = done.get(q);
    if (o) return o;
    const y = Hh[q],
      n = [HT(i - 1, j) - HT(i + 1, j), 2 * C, HT(i, j - 1) - HT(i, j + 1)],
      l = Math.hypot(...n),
      mulde = clamp((HT(i - 2, j) + HT(i + 2, j) + HT(i, j - 2) + HT(i, j + 2)) / 4 - y, 0, 5) * 0.05;
    o = [];
    vtx(
      o,
      x0 + i * C,
      y,
      z0 + j * C,
      Ao[q] - mulde,
      schnee(y),
      n.map(v => v / l),
    );
    done.set(q, o);
    return o;
  };
  const wasser = (ziel, cx, cz, s, tief) => {
    for (const [a, b] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [0, 0],
      [1, 1],
      [1, 0],
    ])
      vtx(ziel, cx + a * s, st.sea, cz + b * s, tief(cx + a * s, cz + b * s), 0, [0, 1, 0]);
  };
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const at0 = j * (nx + 1) + i;
      if (Dd[at0] > WEIT) continue;
      const cx = x0 + i * C,
        cz = z0 + j * C,
        gv = bin('boden', cx, cz);
      if (st.sea && Math.min(Hh[at0], Hh[at0 + 1], Hh[at0 + nx + 1], Hh[at0 + nx + 2]) < st.sea) {
        wasser(bin('wasser', cx, cz), cx, cz, C, (x, z) => clamp(1 - (st.sea - hAt(x, z)) / 4.5, 0, 1));
        if (Math.max(Hh[at0], Hh[at0 + 1], Hh[at0 + nx + 1], Hh[at0 + nx + 2]) < st.sea - 4) continue;
      }
      const v = [0, 1, nx + 1, nx + 2].map(k => vert(at0 + k, i + (k % (nx + 1)), j + (k > nx ? 1 : 0)));
      for (const k of [0, 2, 1, 1, 2, 3]) gv.push(...v[k]);
    }
  /* Fernsicht: grobes Netz bis in die Berge, liegt am Übergang unter dem feinen */
  {
    const F = 36,
      P2 = 1250,
      fx = x0 - P2,
      fz = z0 - P2,
      mx = Math.ceil((nx * C + 2 * P2) / F),
      mz = Math.ceil((nz * C + 2 * P2) / F),
      H2 = new Float32Array((mx + 1) * (mz + 1)),
      D2 = new Float32Array(H2.length);
    for (let j = 0; j <= mz; j++)
      for (let i = 0; i <= mx; i++) {
        const x = fx + i * F,
          z = fz + j * F,
          q = j * (mx + 1) + i,
          [m, h, best] = lage(x, z, alle);
        D2[q] = m;
        H2[q] = hoehe(x, z, m, h, best) - 6 * smooth(250, 170, m);
      }
    const g = (i, j) => H2[clamp(j, 0, mz) * (mx + 1) + clamp(i, 0, mx)];
    for (let j = 0; j < mz; j++)
      for (let i = 0; i < mx; i++) {
        const q = j * (mx + 1) + i,
          d = [D2[q], D2[q + 1], D2[q + mx + 1], D2[q + mx + 2]];
        if (Math.max(...d) < WEIT - 22 || Math.min(...d) > 1230) continue;
        const cx = fx + i * F,
          cz = fz + j * F,
          hs = [H2[q], H2[q + 1], H2[q + mx + 1], H2[q + mx + 2]];
        if (st.sea && Math.min(...hs) < st.sea) {
          if (Math.min(...d) > WEIT - 30) wasser(fern.bin('wasser', cx, cz), cx, cz, F, () => 0);
          if (Math.max(...hs) < st.sea) continue;
        }
        const ecke = (a, b) => {
          const n = [g(i + a - 1, j + b) - g(i + a + 1, j + b), 2 * F, g(i + a, j + b - 1) - g(i + a, j + b + 1)],
            l = Math.hypot(...n),
            y = g(i + a, j + b);
          vtx(
            fern.bin('boden', cx, cz),
            cx + a * F,
            y,
            cz + b * F,
            st.wald ? 0.8 : 1,
            schnee(y),
            n.map(v => v / l),
          );
        };
        for (const [a, b] of [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          ecke(a, b);
        /* Wald in der Ferne */
        const n = g(i + 1, j) - g(i, j),
          n2 = g(i, j + 1) - g(i, j);
        if (st.wald && Math.min(...d) > WEIT - 30 && Math.min(...d) < 620 && Math.hypot(n, n2) < F * 0.75)
          for (let c = st.wald * (Math.min(...d) < 380 ? 1 : 0.5); c > R(); c--) {
            const a = R(),
              b = R(),
              y = lerp(lerp(hs[0], hs[1], a), lerp(hs[2], hs[3], a), b);
            if ((st.sea && y < st.sea + 1) || noise(cx / 130, cz / 130) < -0.35) continue;
            let art = st.trees[(R() * st.trees.length) | 0];
            if (kleines.test(art)) art = st.trees[0];
            if (art === 'fichte' && grenze(y, cx)) art = 'schneefichte';
            stelle(fern.bin('tafel', cx, cz), art, cx + a * F, y - 0.8, cz + b * F, 0.9 + R() * 0.5);
          }
      }
  }
  /* Relief der Fahrbahn: Zwischen den Rillen liegt loses Material. Die Räder laufen auf Höhe 0 und sinken darin ein */
  const tiefe = Array.from({ length: N }, (_, i) => {
      let s = 0;
      for (let k = -2; k <= 2; k++) s += BELAG[T.surf[clamp(i + k, 0, N - 1)]].tief || 0;
      return s / 5;
    }),
    relief = (s, l) => {
      const f = clamp(s / T.ds, 0, N - 1.001),
        i = f | 0,
        A = lerp(tiefe[i], tiefe[i + 1], f - i);
      if (A <= 0) return 0;
      const sp = l + Math.sin(s * 0.021) * 0.9 + Math.sin(s * 0.0073) * 0.8,
        d1 = (Math.abs(sp) - 0.82) / 0.3,
        d2 = (Math.abs(sp + 1.5) - 0.8) / 0.34,
        spur = Math.min(1, Math.exp(-d1 * d1) + 0.6 * Math.exp(-d2 * d2)),
        q = Math.abs(l),
        n = noise(s * 0.9 + 3, l * 1.7) * 0.5 + 0.5,
        rand = smooth(HW + 1.25, HW + 0.7, q),
        /* Wall am Rand, vom Pflug und von den Autos aufgeworfen */
        wall = A > 0.06 ? smooth(HW - 1.2, HW + 0.3, q) * (0.6 + n * 0.9) * 2.1 : 0;
      return A * (1 - spur) * (0.55 + n * 0.6 + wall) * (0.15 + 0.85 * rand);
    },
    SPALTEN = [];
  for (let l = -HW - 1.25; l < HW + 1.26; l += 0.39) SPALTEN.push(l);
  SPALTEN[SPALTEN.length - 1] = HW + 1.25;
  /* Straße und Bankett */
  const RB = HW + 1.25,
    nrm = i => {
      const j = Math.min(N - 1, i + 1),
        k = Math.max(0, i - 1),
        s = (T.y[j] - T.y[k]) / ((j - k) * T.ds),
        l = Math.hypot(1, s);
      return [(-s * Math.sin(T.h[i])) / l, 1 / l, (-s * Math.cos(T.h[i])) / l];
    };
  for (let i = 0; i < N - 1; i++) {
    const j = i + 1,
      a = bin('w' + T.surf[i], T.x[i], T.z[i]),
      sk = bin('boden', T.x[i], T.z[i]),
      na = nrm(i),
      nb = nrm(j),
      band = (ziel, l0, l1, y0, y1) => {
        const e = (k, l, y, n) => {
          const p = sideP(k, l, y),
            ao = clamp(1 - Math.max(0, Math.abs(l) - LIM) * 0.05, 0.7, 1),
            weg = ziel !== sk;
          vtx(ziel, ...p, ao, schnee(p[1]) * (Math.abs(l) > HW ? 1 : 0), n, 1, weg ? l : 0, weg ? k * T.ds : 0);
        };
        e(i, l0, y0, na);
        e(i, l1, y1, na);
        e(j, l1, y1, nb);
        e(i, l0, y0, na);
        e(j, l1, y1, nb);
        e(j, l0, y0, nb);
      };
    if (tiefe[i] + tiefe[j] > 0) {
      /* Fahrbahn mit echten Spurrillen und, im Winter, Schneewällen am Rand */
      const P0 = SPALTEN.map(l => sideP(i, l, edgeY(l))),
        P1 = SPALTEN.map(l => sideP(j, l, edgeY(l)));
      for (let m = 0; m < 2; m++) {
        const reihe = f =>
          SPALTEN.map((l, k) => {
            const x = (i + f) * T.ds,
              h = relief(x, l),
              dl = (relief(x, l + 0.12) - relief(x, l - 0.12)) / 0.24,
              ds = (relief(x + 0.4, l) - relief(x - 0.4, l)) / 0.8,
              hd = T.h[i],
              n = [
                lerp(na[0], nb[0], f) + dl * Math.cos(hd) - ds * Math.sin(hd),
                lerp(na[1], nb[1], f),
                lerp(na[2], nb[2], f) - dl * Math.sin(hd) - ds * Math.cos(hd),
              ],
              w = Math.hypot(...n),
              o = [];
            vtx(
              o,
              lerp(P0[k][0], P1[k][0], f),
              lerp(P0[k][1], P1[k][1], f) + h,
              lerp(P0[k][2], P1[k][2], f),
              1,
              0,
              n.map(v => v / w),
              1,
              l,
              x,
            );
            return o;
          });
        const u = reihe(m / 2),
          v = reihe((m + 1) / 2);
        for (let k = 0; k < SPALTEN.length - 1; k++) a.push(...u[k], ...u[k + 1], ...v[k + 1], ...u[k], ...v[k + 1], ...v[k]);
      }
    } else {
      band(a, -HW, HW, 0, 0);
      for (const q of [-1, 1]) band(a, q * HW, q * RB, 0, edgeY(RB));
    }
    for (const q of [-1, 1]) {
      band(sk, q * RB, q * (LIM + 1), edgeY(RB) - (tiefe[i] ? 0.03 : 0), 0.28);
      band(sk, q * (LIM + 1), q * (LIM + 6), 0.28, -1.2);
    }
  }
  const spot = (i, lat) => {
    const j = clamp(Math.round(i), 0, N - 1),
      p = sideP(j, lat, 0);
    return [p[0], T.y[j] + 0.1, p[2]];
  };
  /* Dichtes Gras direkt am Fahrbahnrand gibt Tempogefühl */
  for (let i = 0; i < N; i++)
    for (const q of [-1, 1])
      for (let c = st.rand[1] * 1.7; c > R(); c--) {
        const lat = HW + 0.8 + R() ** 1.6 * 11,
          j = Math.min(N - 2, i),
          e = R(),
          x = lerp(T.x[j], T.x[j + 1], e) - Math.cos(T.h[j]) * lat * q,
          z = lerp(T.z[j], T.z[j + 1], e) + Math.sin(T.h[j]) * lat * q,
          y = lat < LIM + 2 ? lerp(T.y[j], T.y[j + 1], e) + edgeY(lat) : hAt(x, z);
        if (far(x, z, HW + 0.6) && !(st.sea && y < st.sea + 0.5) && !(st.rand[0] === 'gras' && grenze(y, x)))
          stelle(bin('tafel', x, z), st.rand[0], x, y - 0.06, z, 0.65 + R() * 0.75);
      }
  const box = (cx, y, cz, h, w, hh, d, uv, c, glanz) => {
    const f = [Math.sin(h), Math.cos(h)],
      r = [-Math.cos(h), Math.sin(h)],
      P = (a, b, yy) => [cx + (r[0] * a * w) / 2 + (f[0] * b * d) / 2, yy, cz + (r[1] * a * w) / 2 + (f[1] * b * d) / 2],
      v = pv(cx, cz),
      b = y + hh;
    for (const [p, q, s, t] of [
      [-1, -1, 1, -1],
      [1, 1, -1, 1],
      [1, -1, 1, 1],
      [-1, 1, -1, -1],
    ])
      quad(v, P(p, q, y), P(s, t, y), P(s, t, b), P(p, q, b), uv, c, glanz);
    if (hh < 4) quad(v, P(-1, -1, b), P(1, -1, b), P(1, 1, b), P(-1, 1, b), uv, c, glanz);
    return P;
  };
  /* Leitplanke, Mauer oder Zaun entlang der Strecke. In Kurven außen, sonst abschnittsweise */
  const latte = (i, l, y, h, uv, c, glanz) => {
    const A = sideP(i, l, y),
      B2 = sideP(i + 1, l, y);
    quad(pv(A[0], A[2]), A, B2, [B2[0], B2[1] + h, B2[2]], [A[0], A[1] + h, A[2]], uv, c, glanz);
  };
  const teil = (k, a, b) => {
    const [u0, v0, u1, v1] = DUV[k];
    return [u0, lerp(v0, v1, a), u1, lerp(v0, v1, b)];
  };
  for (let i = 0; i < N - 1; i++)
    for (const q of [-1, 1]) {
      const bend = [-3, 0, 3].some(d => T.k[clamp(i + d, 0, N - 1)] * q < -0.012),
        seg = hash((i / 14) | 0, q + st.seed) < (st.bande === 'zaun' ? 0.3 : 0.22);
      if (!bend && !seg) continue;
      const l = q * (LIM + 0.35),
        A = sideP(i, l, 0);
      if (st.bande === 'mauer') {
        const w = (l0, y0, l1, y1, uv, c) => {
          const a = sideP(i, l0, y0),
            b = sideP(i + 1, l0, y0),
            d = sideP(i + 1, l1, y1),
            e = sideP(i, l1, y1);
          quad(pv(A[0], A[2]), a, b, d, e, uv, c);
        };
        w(l, 0, l, 0.92, DUV.mauer, W3);
        w(l, 0.92, l + q * 0.42, 0.94, teil('mauer', 0, 0.4), [1.15, 1.12, 1.05]);
        w(l + q * 0.42, 0.94, l + q * 0.42, -0.6, DUV.mauer, W3);
      } else if (st.bande === 'leitplanke') {
        /* W-Profil aus vier Streifen, dahinter Pfosten */
        const pr = [0, 0.09, 0, 0.09, 0];
        for (let k = 0; k < 4; k++) {
          const a = sideP(i, l + q * pr[k], 0.42 + k * 0.085),
            b = sideP(i + 1, l + q * pr[k], 0.42 + k * 0.085),
            d = sideP(i + 1, l + q * pr[k + 1], 0.505 + k * 0.085),
            e = sideP(i, l + q * pr[k + 1], 0.505 + k * 0.085);
          quad(pv(A[0], A[2]), a, b, d, e, teil('blech', 0.1, 0.25), [0.8, 0.82, 0.85], 0.9);
        }
        const p = sideP(i, l + q * 0.17, 0);
        box(p[0], p[1] - 0.3, p[2], T.h[i], 0.1, 1.05, 0.12, DUV.blech, [0.6, 0.62, 0.65], 0.4);
      } else {
        const p = sideP(i, l, 0),
          hoch = 1.05 + hash(i, 3) * 0.12;
        box(p[0], p[1] - 0.3, p[2], T.h[i], 0.13, hoch + 0.3, 0.13, teil('holz', 0, 0.3), [0.75, 0.72, 0.68]);
        for (const y of [0.42, 0.8])
          latte(i, l - q * 0.08, y + hash(i, y * 9) * 0.05, 0.15, teil('holz', 0.02, 0.15), [0.9, 0.86, 0.8]);
      }
    }
  /* Strommasten mit durchhängenden Leitungen auf einer Seite, im Winter dazu rote Schneestangen */
  if (st.masten) {
    const q = st.masten,
      l = LIM + 7,
      m = [];
    for (let i = 6; i < N - 2; i += 11) {
      const p = sideP(i, q * l, 0);
      if (!far(p[0], p[2], LIM + 4)) {
        m.push(null);
        continue;
      }
      const y = hAt(p[0], p[2]) - 0.6,
        h = T.h[i],
        c = [0.5, 0.42, 0.36];
      box(p[0], y, p[2], h, 0.26, 9.6, 0.26, teil('holz', 0, 0.2), c);
      box(p[0], y + 8.4, p[2], h, 2.6, 0.16, 0.16, teil('holz', 0, 0.1), c);
      box(p[0], y + 7.6, p[2], h, 1.7, 0.13, 0.13, teil('holz', 0, 0.1), c);
      m.push([1.2, 0.5, -0.5, -1.2].map(a => [p[0] - Math.cos(h) * a, y + 8.66, p[2] + Math.sin(h) * a]));
    }
    for (let k = 0; k < m.length - 1; k++) {
      if (!m[k] || !m[k + 1]) continue;
      for (let a = 0; a < 4; a++)
        for (let j = 0; j < 7; j++) {
          const D = t => [0, 1, 2].map(n => lerp(m[k][a][n], m[k + 1][a][n], t) - (n === 1 ? 4.4 * t * (1 - t) : 0)),
            A = D(j / 7),
            B2 = D((j + 1) / 7);
          quad(pv(A[0], A[2]), A, B2, [B2[0], B2[1] + 0.035, B2[2]], [A[0], A[1] + 0.035, A[2]], DUV.weiss, [0.03, 0.03, 0.035]);
        }
    }
  }
  if (st.stangen)
    for (let i = 4; i < N - 2; i += 7)
      for (const q of [-1, 1]) {
        const p = sideP(i, q * (HW + 1.5), 0);
        box(p[0], p[1] - 0.2, p[2], T.h[i], 0.07, 1.15, 0.07, DUV.weiss, [0.75, 0.05, 0.04]);
        box(p[0], p[1] + 0.95, p[2], T.h[i], 0.075, 0.22, 0.075, DUV.weiss, [0.9, 0.9, 0.9]);
        box(p[0], p[1] + 1.17, p[2], T.h[i], 0.07, 0.5, 0.07, DUV.weiss, [0.75, 0.05, 0.04]);
      }
  const crowd = [];
  const fans = (i, q, n) => {
    crowd.push((i + n / 2) * T.ds);
    for (let k = 0; k < n * 4.2; k++) {
      const p = spot(i + R() * n, q * (LIM + 1.3 + R() ** 1.5 * 4)),
        x = p[0] + (R() - 0.5) * 3,
        z = p[2] + (R() - 0.5) * 3;
      if (!far(x, z, LIM + 0.9)) continue;
      const l = locate(T, x, z, clamp(Math.round(i), 0, N - 1));
      stelle(bin('tafel', x, z), 'mensch', x, l.y + 0.2 - Math.max(0, Math.abs(l.lat) - LIM - 1) * 0.12, z, 0.86 + R() * 0.12);
    }
    /* Absperrband */
    for (let k = 0; k < n; k++) {
      const j = clamp(Math.round(i + k), 0, N - 2);
      latte(j, q * (LIM + 0.95), 0.92, 0.09, DUV.band, W3);
      const p = sideP(j, q * (LIM + 0.97), 0);
      box(p[0], p[1], p[2], T.h[j], 0.05, 1.05, 0.05, DUV.weiss, [0.5, 0.42, 0.32]);
    }
  };
  for (const s of [T.start, T.goal]) {
    fans(s / T.ds - 9, 1, 13);
    fans(s / T.ds - 7, -1, 11);
  }
  /* Schild oder Ballen quer zur Fahrtrichtung */
  const tafelDing = (i, lat, w, h, uv, y = 0.25, dreh = 0) => {
    const j = clamp(Math.round(i), 0, N - 1),
      p = spot(j, lat),
      a = T.h[j] + dreh,
      r = [-Math.cos(a) * w * 0.5, 0, Math.sin(a) * w * 0.5],
      b = p[1] + y,
      E = (q, yy) => [p[0] + r[0] * q, yy, p[2] + r[2] * q];
    quad(pv(p[0], p[2]), E(-1, b), E(1, b), E(1, b + h), E(-1, b + h), uv, W3);
    for (const q of [-0.7, 0.7]) box(...E(q, p[1] - 0.3), a, 0.07, y + 0.4, 0.07, DUV.weiss, [0.35, 0.35, 0.36]);
  };
  for (const n of T.notes) {
    if (n.c === 4) {
      fans(n.i + 6, 1, 4);
      fans(n.i + 6, -1, 3);
      continue;
    }
    if (n.c === 5) continue;
    const len = n.e - n.i,
      out = -n.dir;
    if (n.c >= 1)
      for (let k = 1; k < len; k += 3)
        tafelDing(n.i + k, out * (LIM + 1.5), 2.3, 1.15, DUV[n.dir > 0 ? 'pfeilR' : 'pfeilL'], 0.75, -out * 0.45);
    if (n.c >= 2) fans(n.i + (len >> 1), out, 4);
    else if (n.c === 1)
      for (let k = 0; k < 5; k++) {
        const j = clamp(n.i + len + k, 0, N - 1),
          p = spot(j, out * (LIM + 0.75));
        box(p[0], p[1], p[2], T.h[j] + (R() - 0.5) * 0.3, 0.75, 0.68, 1.5, DUV.ballen, W3);
        if (k & 1) box(p[0], p[1] + 0.68, p[2], T.h[j] + (R() - 0.5) * 0.4, 0.75, 0.66, 1.5, DUV.ballen, W3);
      }
  }
  for (let k = 0; k < 26; k++) {
    const i = (R() * N) | 0,
      p = spot(i, (R() < 0.5 ? -1 : 1) * (LIM + 7 + R() * 16));
    for (let m = 0; m < 1 + R() * 3; m++) {
      const xx = p[0] + m * 2.9,
        zz = p[2] + m * 1.7;
      if (far(xx, zz, LIM + 3) && !(st.sea && hAt(xx, zz) < st.sea + 1))
        stelle(bin('tafel', xx, zz), st.animal, xx, hAt(xx, zz) - 0.06, zz, 0.9 + R() * 0.15);
    }
  }
  const gate = (s, n) => {
    const p = at(T, s),
      W = LIM + 1;
    for (const q of [-1, 1]) {
      const e = at(T, s, q * W);
      for (let k = 0; k < 7; k++) box(e.x, p.y - 0.6 + k, e.z, p.h, 0.6, 1, 0.6, DUV.gitter, W3, 0.4);
      box(e.x, p.y - 0.4, e.z, p.h, 1.3, 0.7, 1.3, DUV.putz, [0.6, 0.6, 0.6]);
    }
    box(p.x, p.y + 4.75, p.z, p.h, W * 2 + 0.5, 1.75, 0.45, DUV[n], W3);
  };
  gate(T.start, 'start');
  for (const s of T.cps) gate(s, 'check');
  gate(T.goal, 'ziel');
  if (st.houses)
    for (let k = 0, tr = 0; k < 24 && tr < 500; tr++) {
      const i = (R() * N) | 0,
        q = R() < 0.5 ? -1 : 1,
        p = spot(i, q * (LIM + 10 + R() * 13));
      if (!far(p[0], p[2], LIM + 8) || (st.sea && hAt(p[0], p[2]) < st.sea + 2.5)) continue;
      k++;
      const y = hAt(p[0], p[2]) - 1.2,
        h = T.h[i] + (Math.PI / 2) * (k & 1),
        alt = st.houses === 'haus',
        P = box(p[0], y, p[2], h, 11, 6.2, 8.5, DUV[st.houses], W3),
        t = y + 6.2,
        g = 3.1,
        e = 1.16,
        v = pv(p[0], p[2]),
        dc = alt ? [0.62, 0.55, 0.5] : [1.05, 0.95, 0.85];
      quad(v, P(-e, -e, t - 0.5), P(e, -e, t - 0.5), P(e, 0, t + g), P(-e, 0, t + g), DUV.dach, dc);
      quad(v, P(e, e, t - 0.5), P(-e, e, t - 0.5), P(-e, 0, t + g), P(e, 0, t + g), DUV.dach, dc);
      for (const m of [-1, 1])
        quad(
          v,
          P(m, -1, t),
          P(m, 1, t),
          P(m, 0.02, t + g - 0.35),
          P(m, -0.02, t + g - 0.35),
          alt ? DUV.holz : DUV.putz,
          alt ? [0.6, 0.45, 0.32] : [0.98, 0.8, 0.62],
        );
      const s = P(0.5, 0.35, 0);
      box(s[0], t + 0.8, s[2], h, 0.8, 2.6, 0.8, DUV.putz, [0.8, 0.76, 0.7]);
    }
  const L = st.licht,
    [az, el] = L.sonne.map(v => v * grad),
    [ga, gb, gc] = st.flaechen;
  const sonneBei = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  SUN = sonneBei(az, el);
  /* Höhe, bis zu der jeder Ort im Schatten eines Hügels liegt: dem Boden Richtung Sonne folgen */
  const sH = new Float32Array(Hh.length),
    [lx, ly, lz] = SUN,
    lw = Math.hypot(lx, lz) || 1,
    steig = ly / lw;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * C,
        z = z0 + j * C;
      let m = -500;
      for (let d = 9; d < 330; d *= 1.17) {
        const px = x + (lx / lw) * d,
          pz = z + (lz / lw) * d;
        if (px < x0 || pz < z0 || px > x0 + nx * C || pz > z0 + nz * C) break;
        m = Math.max(m, hAt(px, pz) - d * steig);
      }
      sH[j * (nx + 1) + i] = m;
    }
  const bergschatten = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, bergschatten);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, nx + 1, nz + 1, 0, gl.RED, gl.FLOAT, sH);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  world = {
    si,
    bergschatten,
    schattenLage: [x0 - C / 2, z0 - C / 2, 1 / ((nx + 1) * C), 1 / ((nz + 1) * C)],
    relief,
    crowd,
    st,
    T,
    hAt,
    tiles: nah.fertig(),
    fern: fern.fertig(),
    himmel: himmel(st, sonneBei(az, (L.scheibe ?? L.sonne[1]) * grad)),
    tafel: tafel(st.id),
    boden: [ga, gb, gc, ga + '-n', gc + '-n'].map(k => bild(k)),
    belag: Object.fromEntries([...new Set(T.surf)].map(s => [s, [bild(BELAG[s].bild), bild(BELAG[s].bild + '-n')]])),
    wasser: st.sea && bild('wasser-n'),
    DR: L.himmel + az / TAU,
    /* wo die Sonne am Himmel wirklich steht, das Licht kommt etwas steiler */
    scheibe: sonneBei(az, (L.scheibe ?? L.sonne[1]) * grad),
  };
  tafelNormalen(st.id);
  world.bilder = [
    world.himmel,
    world.tafel,
    BILD[`tafel-${st.id}-n`],
    ...world.boden,
    ...Object.values(world.belag).flat(),
    ...(world.wasser ? [world.wasser] : []),
    ...(world.tiles.some(t => t.baeume.length) ? [mitDeckung('zweig')] : []),
  ];
  const w = world;
  world.da = Promise.all(world.bilder.map(b => b.da)).then(() => (w.fertig = true));
  return world;
}
/* Aussehen der Beläge: Bild, Maßstab, Glanz, Pfützen, Markierung, Tiefe der Spurrillen */
const BELAG = {
  schotter: { bild: 'schotter', ro: [3.4, 0, 0, 0], hell: 0.62, rille: 0.75, tief: 0.035 },
  asphalt: { bild: 'asphalt', ro: [3, 0.16, 0, 1], rille: 0 },
  matsch: { bild: 'matsch', ro: [4.2, 0.18, 0.85, 0], rille: 0.9, tief: 0.07 },
  schnee: { bild: 'schneefahrbahn', ro: [5, 0.1, 0, 0], rille: 0.4, tief: 0.13, grund: 0.95 },
  eis: { bild: 'eis', ro: [7, 0.6, 0, 0], rille: 0.1 },
};
/* Felsblock: Kugel aus Dreiecken, mit Rauschen verformt und an Ebenen abgeschnitten, damit Kanten entstehen */
function felsNetz(seed) {
  const R = rng(seed),
    p = [],
    f = [],
    t = (1 + Math.sqrt(5)) / 2;
  for (const [a, b] of [
    [-1, t],
    [1, t],
    [-1, -t],
    [1, -t],
  ])
    p.push([a, b, 0], [0, a, b], [b, 0, a]);
  /* Seiten des Ikosaeders: je drei Ecken mit Abstand 2 */
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        const d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1], p[a][2] - p[b][2]);
        if (d(i, j) < 2.1 && d(j, k) < 2.1 && d(i, k) < 2.1) f.push([i, j, k]);
      }
  let g = f;
  for (let n = 0; n < 2; n++) {
    const mitte = new Map(),
      m = (a, b) => {
        const k = Math.min(a, b) * 9999 + Math.max(a, b);
        if (!mitte.has(k)) mitte.set(k, p.push(p[a].map((v, q) => (v + p[b][q]) / 2)) - 1);
        return mitte.get(k);
      };
    g = g.flatMap(([a, b, c]) => {
      const x = m(a, b),
        y = m(b, c),
        z = m(c, a);
      return [
        [a, x, z],
        [x, b, y],
        [z, y, c],
        [x, y, z],
      ];
    });
  }
  const ebenen = Array.from({ length: 9 }, () => {
    const a = R() * TAU,
      y = R() * 1.6 - 0.6,
      r = Math.sqrt(Math.max(0, 1 - y * y));
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.62 + R() * 0.25];
  });
  const q = p.map(v => {
    const l = Math.hypot(...v);
    v = v.map(x => x / l);
    let r = 1 + noise(v[0] * 1.7 + seed, v[1] * 1.7 + v[2] * 2.3) * 0.22;
    for (const e of ebenen) {
      const d = v[0] * e[0] + v[1] * e[1] + v[2] * e[2];
      if (d > 0.05) r = Math.min(r, e[3] / d);
    }
    r *= 1 + noise(v[0] * 5 + seed, v[1] * 5 - v[2] * 6) * 0.06;
    return v.map(x => x * r);
  });
  const n = q.map(() => [0, 0, 0]),
    liste = [];
  for (let [a, b, c] of g) {
    const e = [0, 1, 2].map(k => q[b][k] - q[a][k]),
      h = [0, 1, 2].map(k => q[c][k] - q[a][k]);
    let m = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]];
    if (m[0] * q[a][0] + m[1] * q[a][1] + m[2] * q[a][2] < 0) m = m.map(v => -v);
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i][k] += m[k];
    liste.push(a, b, c);
  }
  return {
    p: q,
    f: liste,
    n: n.map(v => {
      const l = Math.hypot(...v) || 1;
      return v.map(x => x / l);
    }),
  };
}
