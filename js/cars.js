'use strict';
/* ---------- Autos ---------- */
const CARS = [
  {
    name: 'Komet 4x4',
    info: 'Viel Grip, gutmütig',
    hatch: 0,
    acc: 12.6,
    vmax: 55,
    grip: 1.12,
    turn: 1,
    col: ['#1d3f94', '#f2f1ec', '#e8b01e', '#d9b45a'],
    nr: 7,
  },
  {
    name: 'Luchs Turbo',
    info: 'Schnell, dreht gern ein',
    hatch: 1,
    acc: 13.6,
    vmax: 57.5,
    grip: 0.92,
    turn: 1.06,
    col: ['#eeece6', '#c4231e', '#1b3f7c', '#e9e9ea'],
    nr: 3,
  },
];
/* Lack, erste und zweite Streifenfarbe, Felgen */
const RIVAL_COLS = [
  ['#0f7f86', '#f0efe8', '#e8a91e', '#e6e6e6'],
  ['#e3ad14', '#17181c', '#c8281e', '#2b2c30'],
  ['#1f6b41', '#f0efe8', '#e3ad14', '#e0c070'],
  ['#5c2a86', '#f0efe8', '#ef7d1c', '#dcdcde'],
  ['#dd5a12', '#f0efe8', '#1c3f8c', '#f0f0f0'],
  ['#cfd2d8', '#1c3f8c', '#c8281e', '#3a3b40'],
  ['#1d1f24', '#dd5a12', '#f0efe8', '#dd8a2c'],
];
const ZL = 2.1,
  RADZ = [1.3, -1.28],
  RADR = 0.33;

/* ---------- Form der Karosserie ----------
   Sie ist als Körper beschrieben, der von gewölbten Flächen begrenzt wird: oben (Haube, Scheiben, Dach), Seiten, Bug, Heck.
   Strahlen von innen finden die Oberfläche, die Übergänge sind gerundet. f < 0 heißt innen */
const FORM = [
  {
    oben: [
      [2.2, 0.7],
      [2.05, 0.735],
      [1.75, 0.78],
      [1.3, 0.825],
      [0.86, 0.875],
      [0.72, 0.92],
      [0.4, 1.12],
      [0.06, 1.315],
      [-0.12, 1.375],
      [-0.5, 1.405],
      [-0.9, 1.375],
      [-1.06, 1.32],
      [-1.35, 1.13],
      [-1.6, 0.985],
      [-1.72, 0.955],
      [-2.0, 0.95],
      [-2.2, 0.9],
    ],
    heck: 0.05,
    fenster: [
      [0.6, 0.945],
      [0.02, 1.27],
      [-0.12, 1.3],
      [-0.86, 1.295],
      [-1.0, 1.26],
      [-1.4, 0.95],
    ],
    front: [
      [0.68, 0.94],
      [0.09, 1.29],
    ],
    hinten: [
      [-1.08, 1.29],
      [-1.55, 1.01],
    ],
    lampe: [0.42, 0.78, 0.56, 0.68],
    rueck: [0.44, 0.78, 0.69, 0.82],
    fluegel: [-1.92, 1.23, 0.72],
  },
  {
    oben: [
      [2.2, 0.725],
      [2.05, 0.76],
      [1.75, 0.795],
      [1.3, 0.84],
      [0.96, 0.875],
      [0.82, 0.93],
      [0.5, 1.13],
      [0.17, 1.33],
      [0.0, 1.39],
      [-0.5, 1.425],
      [-1.1, 1.4],
      [-1.42, 1.355],
      [-1.55, 1.29],
      [-1.8, 1.05],
      [-1.95, 0.9],
      [-2.2, 0.72],
    ],
    heck: 0.02,
    fenster: [
      [0.72, 0.945],
      [0.13, 1.285],
      [0, 1.315],
      [-1.2, 1.3],
      [-1.34, 1.27],
      [-1.56, 0.96],
    ],
    front: [
      [0.79, 0.95],
      [0.2, 1.305],
    ],
    hinten: [
      [-1.56, 1.26],
      [-1.86, 0.98],
    ],
    lampe: [0.44, 0.76, 0.55, 0.7],
    rueck: [0.56, 0.8, 0.66, 0.9],
    fluegel: [-1.6, 1.43, 0.57],
  },
];
/* weiche Kurve durch Stützpunkte (abnehmendes z) */
function kurve(P) {
  const n = P.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
  for (let i = 0; i < n; i++)
    m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return z => {
    let i = 0;
    while (i < n - 2 && z < P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0],
      t = clamp((z - P[i][0]) / h, 0, 1),
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]
    );
  };
}
function koerper(hatch) {
  const F = FORM[hatch],
    H = kurve(F.oben),
    smax = (a, b, k) => {
      const h = Math.max(k - Math.abs(a - b), 0) / k;
      return Math.max(a, b) + h * h * k * 0.25;
    };
  return (x, y, z) => {
    x = Math.abs(x);
    const vorn = z > -0.5 ? 0.13 : -F.heck - 0.06,
      q = x / 0.8,
      oben = (y - H(z + vorn * q * q * smooth(1.6, 0.9, Math.abs(z + 0.3))) + 0.035 * q * q + 0.05 * q ** 4) * 0.86;
    let b = 0.848 - 0.07 * smooth(1.35, 2.15, Math.abs(z)) * (z > 0 ? 1.25 : 0.8);
    /* Flanke: unten eingezogen, Sicke in Höhe der Türgriffe, darüber zur Scheibe geneigt */
    b -= 0.05 * (clamp(0.55 - y, 0, 1) / 0.38) ** 2 + 0.055 * (clamp(y - 0.6, 0, 0.32) / 0.32) ** 2;
    b += 0.012 * smooth(0.03, 0, Math.abs(y - 0.735));
    if (y > 0.92) b -= (y - 0.92) * 0.44 + 0.012;
    /* Kotflügel ausgestellt */
    for (const w of RADZ) {
      const d = Math.hypot(z - w, (y - 0.33) * 0.95);
      b += 0.062 * smooth(0.62, 0.4, d) * smooth(0.95, 0.7, y);
    }
    const seite = x - b,
      bug =
        z -
        (2.13 - 0.13 * q * q - 0.35 * clamp(y - 0.5, 0, 1) ** 1.3 + 0.045 * smooth(0.5, 0.46, y) - 0.25 * clamp(0.3 - y, 0, 1)),
      ende =
        -z - (2.09 - 0.07 * q * q - 0.12 * clamp(y - 0.55, 0, 1) + 0.05 * smooth(0.56, 0.52, y) - 0.3 * clamp(0.32 - y, 0, 1)),
      unten = 0.19 - y;
    return smax(
      smax(smax(oben, seite, z < 0.95 && z > -1.7 && y > 0.98 ? 0.13 : 0.085), smax(bug, ende, 0.01), 0.1),
      unten,
      0.05,
    );
  };
}
/* Normale als Oktaeder in zwei Zahlen */
const okt = n => {
  const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1,
    x = n[0] / s,
    y = n[1] / s;
  return n[2] >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
};
/* Netz zusammensetzen: v(Ort, Normale, Farbe, Art, Glanz, Eigenschatten) */
class Netz {
  a = [];
  i = [];
  v(p, n, c = [0, 0, 0], art = 0, gl = 0, ao = 1) {
    this.a.push(...p, gl, ao, ...c, art, ...okt(n));
    return this.a.length / FL - 1;
  }
  gitter(nu, nv, fn) {
    const o = this.a.length / FL;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = o + j * (nu + 1) + i;
        this.i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1);
      }
  }
  /* abgerundeter Quader oder Ellipsoid, e klein = kantig */
  form(m, r, col, { e = 0.25, art = 1, gl = 0.2, ao = 1, n = 12, kipp = 0 } = {}) {
    const s = (v, k) => Math.sign(v) * Math.abs(v) ** k,
      ck = Math.cos(kipp),
      sk = Math.sin(kipp);
    this.gitter(n, n >> 1, (u, v) => {
      const a = u * TAU,
        b = (v - 0.5) * Math.PI,
        p = [
          s(Math.cos(b), e) * s(Math.cos(a), e) * r[0],
          s(Math.sin(b), e) * r[1],
          s(Math.cos(b), e) * s(Math.sin(a), e) * r[2],
        ],
        k = 2 - e;
      let q = [
        (s(Math.cos(b), k) * s(Math.cos(a), k)) / r[0],
        s(Math.sin(b), k) / r[1],
        (s(Math.cos(b), k) * s(Math.sin(a), k)) / r[2],
      ];
      const l = Math.hypot(...q) || 1;
      q = q.map(x => x / l);
      const d = w => [w[0], w[1] * ck - w[2] * sk, w[1] * sk + w[2] * ck],
        P2 = d(p);
      return [[m[0] + P2[0], m[1] + P2[1], m[2] + P2[2]], d(q), col, art, gl, ao];
    });
  }
  get mesh() {
    return mesh(this.a, this.i);
  }
}
const GUMMI = [0.055, 0.055, 0.06],
  PLASTIK = [0.13, 0.13, 0.14];
function carMesh(hatch, fein = 1) {
  const f = koerper(hatch),
    F = FORM[hatch],
    N = new Netz(),
    ringe = [],
    nM = fein ? 74 : 26,
    nE = fein ? 15 : 6,
    zv = 1.62,
    zh = -1.6;
  for (let i = 0; i <= nE; i++) ringe.push([zv, ((1 - i / nE) * Math.PI) / 2]);
  for (let i = 1; i < nM; i++) ringe.push([lerp(zv, zh, i / nM), 0]);
  for (let i = 0; i <= nE; i++) ringe.push([zh, ((-i / nE) * Math.PI) / 2]);
  const S = fein ? 64 : 30,
    yc = 0.6;
  N.gitter(S, ringe.length - 1, (u, v) => {
    const [z0, ph] = ringe[Math.round(v * (ringe.length - 1))];
    /* mehr Punkte an Flanke und Schulter als am Boden */
    const a = (u + 0.09 * Math.sin(u * TAU * 2) * 0.35) * TAU,
      d = [Math.sin(a) * Math.cos(ph), -Math.cos(a) * Math.cos(ph), Math.sin(ph)];
    let lo = 0,
      hi = 1.5;
    for (let k = 0; k < 15; k++) {
      const m = (lo + hi) / 2;
      f(d[0] * m, yc + d[1] * m, z0 + d[2] * m) < 0 ? (lo = m) : (hi = m);
    }
    const p = [d[0] * lo, yc + d[1] * lo, z0 + d[2] * lo],
      e = 0.004,
      n = [0, 1, 2].map(k => {
        const q = [...p],
          r = [...p];
        q[k] += e;
        r[k] -= e;
        return f(...q) - f(...r);
      }),
      l = Math.hypot(...n) || 1;
    return [p, n.map(x => x / l), [0, 0, 0], 0, 0.9, 1];
  });
  /* Radhäuser: dunkle Tonnen, durch die Ausschnitte sichtbar */
  for (const w of RADZ)
    for (const q of [-1, 1]) {
      N.gitter(fein ? 20 : 10, 1, (u, v) => {
        const a = (u * 1.3 - 0.15) * Math.PI;
        return [
          [q * lerp(0.38, 0.68, v), 0.335 + Math.sin(a) * 0.4, w + Math.cos(a) * 0.4],
          [0, -Math.sin(a), -Math.cos(a)],
          [0.05, 0.05, 0.052],
          1,
          0,
          0.35,
        ];
      });
      N.gitter(2, 1, (u, v) => [[q * 0.38, 0.1 + v * 0.6, w + (u - 0.5) * 0.84], [q, 0, 0], [0.04, 0.04, 0.042], 1, 0, 0.35]);
    }
  /* Unterboden */
  N.gitter(1, 1, (u, v) => [[(u - 0.5) * 1.5, 0.2, (v - 0.5) * 3.9], [0, -1, 0], [0.05, 0.05, 0.05], 1, 0, 0.3]);
  if (!fein) {
    N.form([0, F.fluegel[1], F.fluegel[0]], [F.fluegel[2], 0.02, 0.13], PLASTIK, { art: 2, gl: 0.9, n: 8 });
    return N.mesh;
  }
  /* Frontlippe, Schweller, Diffusor */
  N.form([0, 0.195, 2.02], [0.78, 0.022, 0.16], PLASTIK, { e: 0.35 });
  N.form([0, 0.23, -2.03], [0.62, 0.05, 0.1], PLASTIK);
  for (const q of [-1, 1]) {
    N.form([q * 0.8, 0.215, 0.01], [0.045, 0.04, 0.84], PLASTIK);
    /* Spiegel */
    N.form([q * 0.93, F.fenster[0][1] + 0.075, F.fenster[0][0] - 0.13], [0.085, 0.055, 0.045], PLASTIK, {
      e: 0.5,
      art: 2,
      gl: 0.9,
    });
    N.form([q * 0.82, F.fenster[0][1] + 0.03, F.fenster[0][0] - 0.12], [0.07, 0.014, 0.02], PLASTIK, { e: 0.6 });
    /* Schmutzfänger */
    for (const w of RADZ)
      N.form([q * 0.76, 0.2, w - 0.47], [0.13, 0.15, 0.008], [0.42, 0.06, 0.05], { e: 0.2, gl: 0.05, kipp: 0.12 });
    /* Haubenverschluss */
    N.form([q * 0.5, 0.735, 1.83], [0.018, 0.012, 0.018], [0.7, 0.7, 0.72], { e: 1, gl: 0.8, n: 8 });
  }
  /* Zusatzscheinwerfer auf der Stoßstange */
  for (const x of [-0.4, -0.14, 0.14, 0.4]) {
    N.form([x, 0.46, 2.215], [0.095, 0.095, 0.055], PLASTIK, { e: 1, n: 16 });
    N.gitter(16, 3, (u, v) => {
      const a = u * TAU,
        r = v * 0.085;
      return [
        [x + Math.cos(a) * r, 0.46 + Math.sin(a) * r, 2.268 + (1 - v * v) * 0.012],
        [Math.cos(a) * v * 0.45, Math.sin(a) * v * 0.45, 1],
        v > 0.9 ? [0.3, 0.3, 0.32] : [0.78, 0.8, 0.82],
        1,
        v > 0.9 ? 0.8 : 0.96,
        1,
      ];
    });
  }
  N.form([0, 0.365, 2.17], [0.56, 0.014, 0.014], [0.12, 0.12, 0.13], { e: 0.6 });
  /* Dachhutze, Antenne, Auspuff */
  const dz = hatch ? -0.12 : -0.24;
  N.form([0, F.oben[8][1] + 0.045, dz], [0.17, 0.045, 0.2], PLASTIK, { e: 0.45, art: 2, gl: 0.9 });
  N.form([0, F.oben[8][1] + 0.05, dz + 0.19], [0.14, 0.028, 0.02], [0.02, 0.02, 0.02], { e: 0.35, gl: 0 });
  N.form([0.3, 1.52, -0.75], [0.006, 0.2, 0.006], GUMMI, { e: 1, n: 6, kipp: -0.35 });
  N.gitter(14, 1, (u, v) => {
    const a = u * TAU;
    return [
      [-0.52 + Math.cos(a) * 0.048, 0.27 + Math.sin(a) * 0.048, -2.02 - v * 0.17],
      [Math.cos(a), Math.sin(a), 0],
      [0.5, 0.48, 0.46],
      1,
      0.8,
      1,
    ];
  });
  N.gitter(14, 1, (u, v) => {
    const a = u * TAU;
    return [[-0.52 + Math.cos(a) * 0.045 * v, 0.27 + Math.sin(a) * 0.045 * v, -2.17], [0, 0, -1], [0.02, 0.02, 0.02], 1, 0, 0.4];
  });
  /* Heckflügel mit Endplatten */
  const [wz, wy, wb] = F.fluegel;
  N.form([0, wy, wz], [wb, 0.018, 0.15], PLASTIK, { art: 2, gl: 0.9, e: 0.4, kipp: 0.16, n: 16 });
  N.form([0, wy + 0.055, wz - 0.13], [wb * 0.98, 0.008, 0.04], [0.05, 0.05, 0.05], { kipp: 0.5 });
  for (const q of [-1, 1]) {
    N.form([q * wb, wy - 0.02, wz], [0.01, 0.065, 0.16], PLASTIK, { art: 2, gl: 0.9 });
    if (!hatch)
      N.form([q * wb * 0.66, (wy + 0.93) / 2, wz + 0.02], [0.011, (wy - 0.93) / 2 + 0.03, 0.055], PLASTIK, { art: 2, gl: 0.9 });
    else N.form([q * wb * 0.6, wy - 0.045, wz + 0.05], [0.016, 0.05, 0.08], PLASTIK, { art: 2, gl: 0.9 });
  }
  /* Scheibenwischer */
  for (const x of [-0.28, 0.24])
    N.form([x, F.front[0][1] + 0.035, F.front[0][0] + 0.04], [0.26, 0.007, 0.009], [0.03, 0.03, 0.03], { e: 0.7, n: 8 });
  return N.mesh;
}
/* Rad: Reifen mit Stollen, tiefe Felge mit Doppelspeichen, Bremsscheibe. Die Felgenfarbe kommt je Auto als Wagenfarbe dazu */
function wheelMesh() {
  const N = new Netz(),
    w = 0.112,
    /* Querschnitt von innen nach außen über die Lauffläche: [x, Radius, Normale x, Normale radial, Farbe] */
    pr = [
      [-w * 0.8, 0.205, -1, 0],
      [-w * 1.02, 0.235, -1, 0.1],
      [-w * 1.06, 0.275, -1, 0.35],
      [-w * 0.98, 0.312, -0.75, 0.7],
      [-w * 0.8, RADR, -0.2, 1],
      [w * 0.8, RADR, 0.2, 1],
      [w * 0.98, 0.312, 0.75, 0.7],
      [w * 1.06, 0.275, 1, 0.35],
      [w * 1.02, 0.235, 1, 0.1],
      [w * 0.8, 0.205, 1, 0],
    ],
    S = 56;
  N.gitter(S, pr.length - 1, (u, v) => {
    const k = Math.round(v * (pr.length - 1)),
      [x, r, nx, nr] = pr[k],
      a = u * TAU,
      zahn = Math.round(u * S) & 1 && r > 0.3 ? -0.011 : 0,
      hell = k === 2 || k === 7 ? 0.1 : 0.058;
    return [
      [x, Math.cos(a) * (r + zahn), Math.sin(a) * (r + zahn)],
      [nx, Math.cos(a) * nr, Math.sin(a) * nr],
      [hell, hell, hell * 1.04],
      1,
      0.12,
      zahn ? 0.5 : 1,
    ];
  });
  for (const q of [-1, 1]) {
    const ring = (r0, x0, r1, x1, art, col, gl, n, ao = 1) =>
      N.gitter(28, 1, (u, v) => {
        const a = u * TAU,
          r = lerp(r0, r1, v);
        return [
          [q * lerp(x0, x1, v), Math.cos(a) * r, Math.sin(a) * r],
          [q * n[0], Math.cos(a) * n[1], Math.sin(a) * n[1]],
          col,
          art,
          gl,
          ao,
        ];
      });
    ring(0.216, w * 0.86, 0.196, w * 0.84, 2, PLASTIK, 0.9, [1, 0]);
    ring(0.196, w * 0.84, 0.186, 0.02, 2, PLASTIK, 0.9, [0.1, -1], 0.6);
    ring(0.186, 0.022, 0.0, 0.022, 1, [0.03, 0.03, 0.03], 0.1, [1, 0], 0.4);
    ring(0.15, 0.03, 0.07, 0.03, 1, [0.36, 0.35, 0.34], 0.7, [1, 0], 0.8);
    /* Speichen */
    for (let s = 0; s < 5; s++)
      for (const o of [-0.17, 0.17]) {
        const a0 = (s / 5) * TAU;
        const B = (r, br, tief) => {
          const a = a0 + o * (0.35 + r * 3.6),
            c = [Math.cos(a), Math.sin(a)],
            t = [-c[1], c[0]];
          return [-1, 1].map(m => [q * tief, c[0] * r + t[0] * br * m, c[1] * r + t[1] * br * m]);
        };
        const st = [
          [0.03, 0.02, w * 0.62],
          [0.11, 0.017, w * 0.74],
          [0.198, 0.02, w * 0.8],
        ];
        for (let k = 0; k < 2; k++) {
          const A = B(...st[k]),
            E = B(...st[k + 1]);
          const ids = [A[0], A[1], E[1], E[0]].map(p => N.v(p, [q, 0, 0], PLASTIK, 2, 0.9));
          N.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
          for (const m of [0, 1]) {
            const d = [0, A[m][1] - A[1 - m][1], A[m][2] - A[1 - m][2]],
              tief = p => [p[0] - q * 0.03, p[1], p[2]],
              j = [A[m], E[m], tief(E[m]), tief(A[m])].map((p, i) => N.v(p, d, PLASTIK, 2, 0.9, i > 1 ? 0.35 : 0.8));
            N.i.push(j[0], j[1], j[2], j[0], j[2], j[3]);
          }
        }
      }
    N.form([q * w * 0.64, 0, 0], [0.012, 0.034, 0.034], [0.1, 0.1, 0.1], { e: 0.8, gl: 0.5 });
  }
  return N.mesh;
}

/* ---------- Bemalung ----------
   Ein Bild mit fünf Ansichten in Metern: beide Seiten, oben, vorn, hinten. autoBild malt den Lack,
   maske die Fugen (Rot), Scheiben (Grün) und Kunststoff oder Rücklicht (Blau) */
const PXM = 212;
function ansichten(k, malen) {
  const c = canvas(1344 * k, 1024 * k),
    x = c.getContext('2d'),
    s = PXM * k;
  x.lineJoin = 'round';
  const feld = (u, v, w, h, fx, fy, ox, oy, name, q) => {
    x.save();
    x.beginPath();
    x.rect(u * c.width, v * c.height, w * s, h * s);
    x.clip();
    x.translate(u * c.width + ox * s, v * c.height + oy * s);
    x.scale(fx * s, fy * s);
    /* Schrift soll nie spiegelverkehrt stehen */
    const text = (t, a, b, g, col, font = 'italic 900', al = 'center') => {
      x.save();
      x.translate(a, b);
      x.scale(fx / 100, fy / 100);
      x.font = `${font} ${g * 100}px ${SCHRIFT}`;
      x.fillStyle = col;
      x.textAlign = al;
      x.textBaseline = 'middle';
      x.fillText(t, 0, 0);
      x.restore();
    };
    const poly = (col, P) => {
      x.fillStyle = col;
      x.beginPath();
      P.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
      x.closePath();
      x.fill();
    };
    const linie = (col, b, P, zu) => {
      x.strokeStyle = col;
      x.lineWidth = b;
      x.beginPath();
      P.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
      if (zu) x.closePath();
      x.stroke();
    };
    const rund = (col, a, b, w2, h2, r) => {
      x.fillStyle = col;
      x.beginPath();
      x.roundRect(a, b, w2, h2, r);
      x.fill();
    };
    malen(name, { x, text, poly, linie, rund, q });
    x.restore();
  };
  feld(0, 0, 4.4, 1.5, -1, -1, 2.2, 1.5, 'seite', 1);
  feld(0, 0.3125, 4.4, 1.5, 1, -1, 2.2, 1.5, 'seite', -1);
  /* oben: erste Achse z, zweite x */
  feld(0, 0.627, 4.4, 1.8, 1, -1, 2.2, 0.9, 'oben');
  feld(0.7, 0, 1.8, 1.5, 1, -1, 0.9, 1.5, 'vorn');
  feld(0.7, 0.3125, 1.8, 1.5, -1, -1, 0.9, 1.5, 'hinten');
  return c;
}
/* zwei Seitenscheiben mit Steg dazwischen */
const scheiben = F => {
  const P = F.fenster,
    oben = kurve([...P].map(p => [p[0], p[1]]).filter((p, i) => i > 0 && i < 5)),
    steg = -0.44;
  return [
    [P[0], P[1], P[2], [steg + 0.035, oben(steg + 0.035)], [steg + 0.035, 0.94]],
    [[steg - 0.035, 0.94], [steg - 0.035, oben(steg - 0.035)], P[3], P[4], P[5]],
  ];
};
/* Umriss einer Scheibe von oben gesehen, seitlich zur Dachkante hin schmaler */
const vonOben = ([a, b], innen = 0) => {
  const w0 = (a < b ? 0.735 : a < -1.5 && b < -1.8 ? 0.6 : 0.68) - innen,
    w1 = 0.575 - innen,
    d = Math.sign(b[0] - a[0]) * innen;
  return [
    [a[0] + d, -w0],
    [a[0] + d + 0.02, 0],
    [a[0] + d, w0],
    [b[0] - d, w1],
    [b[0] - d + 0.02, 0],
    [b[0] - d, -w1],
  ];
};
function carTex(car, col, nr, k = 1) {
  const F = FORM[car.hatch],
    [b, a1, a2] = col,
    glas = (x, y0, y1) => {
      const g = x.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, '#0b0d10');
      g.addColorStop(1, '#1c2126');
      return g;
    };
  const gurt = (x, a, w) => {
    for (const [cc, y, h] of car.hatch
      ? [
          [a1, 0.35, 0.115],
          [a2, 0.485, 0.04],
        ]
      : [
          [a1, 0, 0.5],
          [a2, 0.5, 0.032],
        ]) {
      x.fillStyle = cc;
      x.fillRect(a, y, w, h);
    }
  };
  return texture(
    ansichten(k, (name, z) => {
      const { x, text, poly, linie, rund } = z;
      x.fillStyle = b;
      x.fillRect(-3, -3, 6, 6);
      const startnr = (a, y, g) => {
        rund('#f4f3ee', a - g, y - g * 0.8, g * 2, g * 1.6, g * 0.12);
        text('RALLYE-95', a, y + g * 0.6, g * 0.27, '#c4231e');
        text(nr, a, y - g * 0.12, g * 1.12, '#14151a', '900');
      };
      if (name === 'seite') {
        /* unten abgesetzt, die Linien laufen auf gleicher Höhe um Bug und Heck. Dazu schräge Balken hinter der Tür */
        gurt(x, -2.3, 4.6);
        const balken = (cc, a, w) =>
          poly(cc, [
            [a, 0.47],
            [a - w, 0.47],
            [a - w - 0.52, 1.5],
            [a - 0.52, 1.5],
          ]);
        if (car.hatch) {
          balken(a1, -0.78, 0.3);
          balken(a2, -1.13, 0.12);
        } else {
          balken(a1, -0.7, 0.16);
          balken(a2, -0.9, 0.07);
          poly(a1, [
            [1.0, 0.53],
            [0.5, 0.53],
            [1.15, 0.86],
            [1.5, 0.86],
          ]);
        }
        startnr(0.12, 0.655, 0.165);
        text('ALPIN REIFEN', 0.95, 0.795, 0.052, car.hatch ? a2 : a1, '800');
        text('NORDWIND ÖL', 0.1, 0.4, 0.075, car.hatch ? '#ffffff' : b, '800');
        text('VOLTA', -1.86, 0.4, 0.07, car.hatch ? '#ffffff' : b);
        text('VOLTA', 1.87, 0.4, 0.07, car.hatch ? '#ffffff' : b);
        /* Fahrername unter der Scheibe */
        text(
          ['M. Berger', 'S. Lind', 'A. Moro', 'J. Falk', 'T. Koski', 'P. Vidal', 'R. Hahn'][nr % 7],
          0.12,
          0.885,
          0.045,
          car.hatch ? '#222' : '#fff',
          '700',
        );
        for (const P of scheiben(F)) {
          poly('#101114', P);
          x.save();
          x.beginPath();
          P.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
          x.clip();
          x.fillStyle = glas(x, 0.94, 1.3);
          x.fillRect(-2, 0.9, 4, 0.5);
          /* Innenraum: Sitze, Überrollbügel, Helme */
          rund('#191b1e', -0.62, 0.7, 0.24, 0.42, 0.06);
          rund('#1d1f23', -0.42, 1.0, 0.24, 0.22, 0.1);
          rund('#6d7075', -0.4, 1.02, 0.2, 0.19, 0.09);
          linie('#3f4248', 0.03, [
            [-0.72, 0.9],
            [-0.76, 1.4],
          ]);
          linie('#34373c', 0.026, [
            [-0.74, 1.3],
            [-1.4, 0.9],
          ]);
          linie('#34373c', 0.026, [
            [0.5, 0.92],
            [-0.05, 1.32],
          ]);
          x.restore();
        }
        /* Schweller dunkel, Griffe, Tankdeckel */
        rund('#17181b', -0.98, 0.17, 2.0, 0.085, 0.02);
        for (const a of [-0.33, -1.02]) rund('#0e0f11', a - 0.08, 0.79, 0.15, 0.028, 0.012);
        rund('#d8dde2', 1.86, F.lampe[2], 0.4, F.lampe[3] - F.lampe[2], 0.03);
        rund('#e07a14', 1.79, F.lampe[2] + 0.01, 0.055, F.lampe[3] - F.lampe[2] - 0.02, 0.012);
        rund('#8c0f0f', -2.3, F.rueck[2], 0.36, F.rueck[3] - F.rueck[2], 0.03);
      } else if (name === 'oben') {
        const strich = (cc, x0, x1) => {
          x.fillStyle = cc;
          x.fillRect(-2.2, x0, 4.4, x1 - x0);
        };
        if (car.hatch) {
          strich(a1, 0.2, 0.42);
          strich(a2, 0.45, 0.52);
        } else {
          strich(a1, -0.24, 0.24);
          strich(a2, -0.29, -0.255);
          strich(a2, 0.255, 0.29);
        }
        for (const s of [F.front, F.hinten]) {
          poly('#0b0c0e', vonOben(s, -0.02));
          x.save();
          x.beginPath();
          vonOben(s, 0.012).forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
          x.clip();
          const g = x.createLinearGradient(s[0][0], 0, s[1][0], 0);
          g.addColorStop(0, '#0c0e11');
          g.addColorStop(1, '#23282e');
          x.fillStyle = g;
          x.fillRect(-2.2, -1, 4.4, 2);
          if (s === F.front) {
            /* Armaturenbrett, Fahrer und Beifahrer schemenhaft */
            rund('#1a1c20', s[0][0] - 0.2, -0.7, 0.25, 1.4, 0.05);
            for (const q of [-0.33, 0.33]) rund('#383b41', s[1][0] + 0.08, q - 0.13, 0.2, 0.26, 0.1);
            /* Sonnenblendstreifen */
            x.fillStyle = a1;
            x.fillRect(s[1][0] - 0.02, -0.7, 0.13, 1.4);
          }
          x.restore();
          if (s === F.front) {
            x.save();
            x.translate(s[1][0] + 0.055, 0);
            x.rotate(Math.PI / 2);
            x.scale(-1, 1);
            x.scale(0.01, 0.01);
            x.font = `italic 900 9px ${SCHRIFT}`;
            x.fillStyle = car.hatch ? '#fff' : '#1d3f94';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            x.scale(1, -1);
            x.fillText('RALLYE-95', 0, 0);
            x.restore();
          }
        }
        /* Haubenlüfter */
        for (const q of [-0.36, 0.36]) {
          for (let i = 0; i < 4; i++) rund('#15161a', 1.2 + i * 0.045, q - 0.11, 0.02, 0.22, 0.008);
        }
        /* Startnummer auf dem Dach, lesbar von hinten */
        const mz = (F.front[1][0] + F.hinten[0][0]) / 2 - 0.12;
        rund('#f4f3ee', mz - 0.17, -0.2, 0.34, 0.4, 0.03);
        x.save();
        x.translate(mz, 0);
        x.rotate(-Math.PI / 2);
        x.scale(0.01, -0.01);
        x.rotate(Math.PI);
        x.scale(-1, -1);
        x.scale(-1, 1);
        x.font = `900 28px ${SCHRIFT}`;
        x.fillStyle = '#14151a';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(nr, 0, 0);
        x.restore();
      } else if (name === 'vorn') {
        const [l0, l1, y0, y1] = F.lampe;
        gurt(x, -0.9, 1.8);
        x.fillStyle = a1;
        if (!car.hatch) x.fillRect(-0.24, 0.6, 0.48, 0.5);
        else x.fillRect(0.2, 0.6, 0.22, 0.5);
        /* Grill, Lufteinlass */
        rund('#0c0d0f', -0.42, y0, 0.84, y1 - y0 - 0.015, 0.03);
        for (let i = 0; i < 5; i++) rund('#2c2e33', -0.4, y0 + 0.012 + i * 0.022, 0.8, 0.007, 0.003);
        rund('#c9ccd2', -0.045, y0 + 0.03, 0.09, 0.06, 0.02);
        rund('#0b0c0e', -0.56, 0.24, 1.12, 0.15, 0.04);
        for (let i = 0; i < 26; i++) rund('#26282c', -0.54 + i * 0.043, 0.25, 0.006, 0.13, 0.002);
        rund('#eceae4', -0.23, 0.265, 0.46, 0.1, 0.012);
        text('R 95 ' + nr, 0, 0.315, 0.085, '#16171a', '800');
        for (const q of [-1, 1]) {
          const a = q > 0 ? l0 : -l1;
          rund('#17181b', a - 0.012, y0 - 0.012, l1 - l0 + 0.03, y1 - y0 + 0.024, 0.035);
          rund('#c8ced4', a, y0, l1 - l0, y1 - y0, 0.03);
          /* Reflektor */
          const m = q * (l0 + 0.115),
            h = (y0 + y1) / 2,
            g = x.createRadialGradient(m, h, 0.006, m, h, 0.085);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, '#8f979f');
          g.addColorStop(0.7, '#eef2f5');
          g.addColorStop(1, '#6d747b');
          x.fillStyle = g;
          x.beginPath();
          x.arc(m, h, Math.min(0.078, (y1 - y0) / 2 - 0.004), 0, TAU);
          x.fill();
          rund('#e07a14', q > 0 ? l1 - 0.075 : -l1, y0 + 0.008, 0.075, y1 - y0 - 0.016, 0.015);
        }
      } else {
        const [r0, r1, y0, y1] = F.rueck;
        /* Blende zwischen den Leuchten, Stoßfänger, Kennzeichen */
        gurt(x, -0.9, 1.8);
        if (!car.hatch) {
          rund('#191a1d', -r0, y0 + 0.01, r0 * 2, y1 - y0 - 0.02, 0.01);
          text('KOMET', 0, (y0 + y1) / 2, 0.075, '#d9dbe0');
        } else {
          text('LUCHS', 0, 0.86, 0.085, a1);
        }
        rund('#111215', -0.7, 0.2, 1.4, 0.13, 0.03);
        const ky = car.hatch ? 0.66 : 0.555;
        rund('#eceae4', -0.25, ky, 0.5, 0.11, 0.012);
        rund('#2348a0', -0.25, ky, 0.045, 0.11, 0.01);
        text('R 95 ' + nr, 0.02, ky + 0.055, 0.092, '#16171a', '800');
        for (const q of [-1, 1]) {
          const a = q > 0 ? r0 : -r1;
          rund('#101113', a - 0.012, y0 - 0.012, r1 - r0 + 0.024, y1 - y0 + 0.024, 0.03);
          rund('#a31212', a, y0, r1 - r0, y1 - y0, 0.022);
          const w = (r1 - r0) / 3;
          rund('#c9601a', q > 0 ? r1 - w : -r1, y0, w, (y1 - y0) * 0.5, 0.012);
          rund('#d8d4d0', q > 0 ? r0 : -r0 - w * 0.8, y0, w * 0.8, (y1 - y0) * 0.5, 0.012);
          for (let i = 1; i < 5; i++) rund('rgba(30,0,0,.35)', a, y0 + ((y1 - y0) * i) / 5, r1 - r0, 0.004, 0);
        }
      }
    }),
    false,
  );
}
function carMaske(hatch) {
  const F = FORM[hatch],
    PL = '#ff0040',
    ROT = '#ff00ff',
    GL = '#ffff00',
    FUGE = '#000000';
  return texture(
    ansichten(1.5, (name, { x, poly, linie, rund }) => {
      x.fillStyle = '#ff0000';
      x.fillRect(-3, -3, 6, 6);
      const fuge = (P, zu, b = 0.011) => linie(FUGE, b, P, zu);
      if (name === 'seite') {
        for (const P of scheiben(F)) {
          linie(PL, 0.035, P, 1);
          poly(GL, P);
          linie(FUGE, 0.006, P, 1);
        }
        const P = F.fenster;
        /* Türen */
        fuge([
          [P[0][0] + 0.03, 0.9],
          [P[0][0] + 0.06, 0.5],
          [P[0][0] - 0.02, 0.27],
          [-0.42, 0.27],
          [-0.47, 0.6],
          [-0.44, 1.31],
        ]);
        if (!hatch)
          fuge([
            [-0.45, 0.27],
            [-0.78, 0.27],
            [-0.93, 0.5],
            [-1.16, 0.82],
            [-1.36, 0.93],
          ]);
        /* Motorhaube, Stoßfänger, Tankdeckel */
        fuge([
          [P[0][0] + 0.12, 0.865],
          [1.82, F.lampe[3] + 0.02],
          [2.2, F.lampe[3]],
        ]);
        fuge([
          [1.72, 0.44],
          [1.86, 0.5],
          [2.2, 0.5],
        ]);
        fuge([
          [-1.7, 0.45],
          [-1.8, 0.555],
          [-2.2, 0.555],
        ]);
        fuge(
          [
            [-1.5, 0.75],
            [-1.36, 0.75],
            [-1.36, 0.87],
            [-1.5, 0.87],
          ],
          1,
          0.007,
        );
        rund(PL, -0.98, 0.17, 2.0, 0.085, 0.02);
        for (const a of [-0.33, -1.02]) rund(PL, a - 0.08, 0.79, 0.15, 0.028, 0.012);
        rund(FUGE, 1.785, F.lampe[2] - 0.008, 0.5, F.lampe[3] - F.lampe[2] + 0.016, 0.03);
        rund(GL, 1.8, F.lampe[2], 0.5, F.lampe[3] - F.lampe[2], 0.03);
        rund(FUGE, -2.3, F.rueck[2] - 0.008, 0.375, F.rueck[3] - F.rueck[2] + 0.016, 0.03);
        rund(ROT, -2.3, F.rueck[2], 0.36, F.rueck[3] - F.rueck[2], 0.03);
      } else if (name === 'oben') {
        for (const s of [F.front, F.hinten]) {
          poly(PL, vonOben(s, -0.022));
          poly(GL, vonOben(s, 0.008));
        }
        const z = F.front[0][0] + 0.07;
        fuge(
          [
            [z, -0.7],
            [z + 0.03, 0],
            [z, 0.7],
            [1.9, 0.62],
            [2.0, 0],
            [1.9, -0.62],
          ],
          1,
        );
        if (!hatch)
          fuge(
            [
              [-1.63, -0.66],
              [-1.63, 0.66],
              [-2.02, 0.66],
              [-2.02, -0.66],
            ],
            1,
          );
        else
          fuge(
            [
              [-1.46, -0.6],
              [-1.46, 0.6],
              [-2.05, 0.72],
              [-2.05, -0.72],
            ],
            1,
          );
        for (const q of [-0.36, 0.36]) for (let i = 0; i < 4; i++) rund(FUGE, 1.2 + i * 0.045, q - 0.11, 0.02, 0.22, 0.008);
      } else if (name === 'vorn') {
        const [l0, l1, y0, y1] = F.lampe;
        rund(PL, -0.42, y0, 0.84, y1 - y0 - 0.015, 0.03);
        rund(PL, -0.56, 0.24, 1.12, 0.15, 0.04);
        fuge([
          [-0.9, 0.53],
          [0.9, 0.53],
        ]);
        for (const q of [-1, 1]) {
          const a = q > 0 ? l0 : -l1;
          rund(FUGE, a - 0.01, y0 - 0.01, l1 - l0 + 0.2, y1 - y0 + 0.02, 0.03);
          rund(GL, a, y0, l1 - l0, y1 - y0, 0.03);
        }
      } else {
        const [r0, r1, y0, y1] = F.rueck;
        fuge([
          [-0.9, 0.555],
          [0.9, 0.555],
        ]);
        fuge(
          [
            [-0.68, 0.6],
            [0.68, 0.6],
            [0.7, 1.1],
            [-0.7, 1.1],
          ],
          1,
        );
        rund(PL, -0.7, 0.2, 1.4, 0.13, 0.03);
        if (!hatch) rund(PL, -r0, y0 + 0.01, r0 * 2, y1 - y0 - 0.02, 0.01);
        for (const q of [-1, 1]) {
          const a = q > 0 ? r0 : -r1;
          rund(FUGE, a - 0.01, y0 - 0.01, r1 - r0 + 0.02, y1 - y0 + 0.02, 0.028);
          rund(ROT, a, y0, r1 - r0, y1 - y0, 0.022);
        }
      }
    }),
    false,
  );
}
