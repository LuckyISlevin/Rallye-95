'use strict';
/* ---------- Autos ---------- */
const PX = 48,
  CARS = [
    {
      name: 'Komet 4x4',
      info: 'Viel Grip, gutmütig',
      hatch: 0,
      acc: 12.6,
      vmax: 55,
      grip: 1.12,
      turn: 1,
      col: ['#f4f0e4', '#2747a8', '#ff8a2c', '#a9a596'],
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
      col: ['#c62f2b', '#f3c13a', '#fff6df', '#8a1d22'],
      nr: 3,
    },
  ];
const RIVAL_COLS = [
  ['#1fa3a8', '#f3c13a', '#fff', '#136c70'],
  ['#f3c13a', '#1b1420', '#d5382c', '#bd8c1d'],
  ['#3a9b62', '#fff', '#f3c13a', '#256a45'],
  ['#8b46b8', '#fff', '#ff9a3c', '#5e2c80'],
  ['#ff7f32', '#fff', '#2f62c4', '#b9501a'],
  ['#e9e9ee', '#2f62c4', '#d5382c', '#a4a6b4'],
  ['#3a3a48', '#ff7f32', '#fff', '#22222c'],
];
const ZL = 2.1,
  XW = 0.88,
  YH = 1.45;

/* Eckmaße der Karosserie in Metern, z nach vorn */
function carShape(hatch) {
  return hatch
    ? { nose: 0.6, hood: 0.76, ws: 0.84, belt: 0.93, rf: 0.14, rr: -1.36, cr: -1.94, tail: 0.92, roof: 1.41 }
    : { nose: 0.58, hood: 0.74, ws: 0.76, belt: 0.91, rf: 0.04, rr: -0.98, cr: -1.6, tail: 0.95, roof: 1.35 };
}
const TW = 512,
  TH = 256,
  UVS = z => (z + ZL) * PX,
  /* Autotextur: Seiten bei 0/0 und 0/72, Oberseite 212/0, Heck 308/0, Front 308/80, Rad 404/0, Farbfelder ab 464/0 */
  SW = { body: 0, trim: 1, dark: 2, glass: 3, red: 4, lamp: 5, amber: 6, metal: 7, black: 8, tread: 9 },
  swatch = n => [(464 + (n % 3) * 12 + 5) / TW, (((n / 3) | 0) * 12 + 5) / TH];
/* Lackierung. Seiten liegen als Planarprojektion vor, die linke Seite nutzt dieselbe Fläche mit eigener Startnummer darunter */
function carTex(car, col, nr) {
  const c = canvas(TW, TH),
    x = c.getContext('2d'),
    s = carShape(car.hatch),
    [b, a1, a2, sh] = col,
    mixc = (p, q, t) => `rgb(${blend(rgb(p), rgb(q), t).map(v => v | 0)})`,
    hi = mixc(b, '#ffffff', 0.35),
    lo = mixc(b, '#1b1420', 0.28),
    rect = (cc, i, j, w, h) => {
      x.fillStyle = cc;
      x.fillRect(Math.round(i), Math.round(j), Math.round(w), Math.round(h));
    },
    poly = (cc, pts) => {
      const ys = pts.map(p => p[1]);
      x.fillStyle = cc;
      for (let j = Math.floor(Math.min(...ys)); j < Math.max(...ys); j++) {
        const xs = [];
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % pts.length],
            y = j + 0.5;
          if (p[1] > y !== q[1] > y) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
        });
        xs.sort((m, n) => m - n);
        if (xs.length > 1) x.fillRect(Math.round(xs[0]), j, Math.round(xs[1] - xs[0]), 1);
      }
    },
    /* Startnummernfeld */
    plate = (px, py) => {
      rect('#1b1420', px - 13, py - 1, 26, 24);
      rect('#ffffff', px - 12, py, 24, 22);
      rect('#e2482d', px - 12, py, 24, 3);
      text(x, nr, px + 1, py + 5, 2, '#1b1420', 0.5, null);
    },
    Y = y => (YH - y) * PX,
    LEN = ZL * 2 * PX;
  for (const [oy, flip] of [
    [0, 0],
    [72, 1],
  ]) {
    const F = z => (flip ? LEN - UVS(z) : UVS(z)),
      R = (cc, z0, z1, y0, y1) => rect(cc, Math.min(F(z0), F(z1)), Y(y1), Math.abs(F(z1) - F(z0)), Y(y0) - Y(y1));
    x.save();
    x.translate(0, oy);
    x.beginPath();
    x.rect(0, 0, 204, 72);
    x.clip();
    rect(b, 0, 0, 204, 72);
    /* unten dunkler Schweller, darüber ein zweifarbiger Keil nach hinten */
    rect(lo, 0, Y(0.36), 204, 24);
    for (const [cc, f0, f1, r0, r1] of [
      [a1, 0.46, 0.57, 0.5, 0.8],
      [a2, 0.4, 0.46, 0.4, 0.5],
    ])
      poly(cc, [
        [F(2.1), Y(f1)],
        [F(-2.1), Y(r1)],
        [F(-2.1), Y(r0)],
        [F(2.1), Y(f0)],
      ]);
    for (const [cc, z] of [
      [a1, -0.98],
      [a2, -1.16],
    ])
      poly(cc, [
        [F(z), Y(0.8)],
        [F(z - 0.12), Y(0.8)],
        [F(z - 0.38), Y(1.3)],
        [F(z - 0.26), Y(1.3)],
      ]);
    /* Lichtkante, Fugen, Griff, Tankdeckel */
    R(hi, -2.1, 2.1, 0.845, 0.865);
    R(lo, -2.1, 2.1, 0.37, 0.385);
    for (const z of [0.68, -0.52]) R(lo, z, z + 0.02, 0.36, 0.9);
    R(lo, -0.5, 0.68, 0.37, 0.385);
    R('#1b1420', -0.42, -0.26, 0.76, 0.8);
    R(hi, -0.42, -0.26, 0.8, 0.82);
    R(lo, -1.62, -1.48, 0.72, 0.84);
    /* kleine Sponsorenfelder ohne echte Marken */
    R(a1, 0.78, 1.62, 0.7, 0.8);
    R(b, 0.84, 1.18, 0.735, 0.765);
    R('#fff6df', 1.24, 1.56, 0.72, 0.78);
    R(a2, 1.3, 1.5, 0.735, 0.765);
    R('#1b1420', -2.02, -1.72, 0.5, 0.58);
    plate(F(0.08), Y(0.86));
    /* Schmutz am Schweller */
    for (let k = 0; k < 260; k++) {
      const i = hash(k, 3 + oy) * 204,
        j = hash(k, 11) ** 2;
      x.globalAlpha = 0.35;
      rect('#6b5138', i, Y(0.2 + j * 0.3), 2, 1);
    }
    x.globalAlpha = 1;
    x.restore();
  }
  /* Haube und Dach: v läuft vom Heck nach vorn */
  const Z = z => (z + ZL) * PX;
  x.save();
  x.translate(212, 0);
  rect(b, 0, 0, 88, 202);
  rect(a1, 24, 0, 12, 202);
  rect(a2, 38, 0, 8, 202);
  rect(lo, 3, Z(s.ws) + 1, 82, 1);
  rect(lo, 6, Z(s.ws), 1, 60);
  rect(lo, 81, Z(s.ws), 1, 60);
  rect(hi, 7, Z(s.ws), 1, 60);
  for (const i of [14, 54]) {
    rect('#1b1420', i, Z(1.12), 20, 12);
    for (let k = 0; k < 12; k += 3) rect('#4b4658', i, Z(1.12) + k, 20, 1);
  }
  for (const i of [10, 74]) rect('#c9cdd8', i, Z(1.86), 4, 4);
  plate(44, Z(-0.82));
  rect(lo, 34, Z(-0.24), 20, 12);
  rect('#1b1420', 36, Z(-0.2) + 6, 16, 4);
  rect(lo, 2, Z(s.cr) - 1, 84, 1);
  x.restore();
  /* Heck */
  x.save();
  x.translate(308, 0);
  rect(b, 0, 0, 88, 72);
  rect(hi, 0, Y(s.tail) + 1, 88, 2);
  rect(a1, 0, Y(0.6), 88, 5);
  rect(a2, 0, Y(0.6) + 6, 88, 3);
  rect(lo, 0, Y(0.42), 88, 12);
  rect('#1b1420', 0, Y(0.3), 88, 12);
  rect('#1b1420', 26, Y(0.8), 36, 13);
  rect('#f4f4ee', 27, Y(0.8) + 1, 34, 11);
  rect('#2f62c4', 27, Y(0.8) + 1, 4, 11);
  text(x, 'R-' + (90 + (nr % 10)), 46, Y(0.8) + 3, 1, '#1b1420', 0.5, null);
  rect('#6d6a78', 66, Y(0.31), 9, 7);
  rect('#0c0a10', 68, Y(0.31) + 2, 5, 4);
  x.restore();
  /* Front */
  x.save();
  x.translate(308, 80);
  rect(b, 0, 0, 88, 72);
  rect('#14121a', 22, Y(0.6), 44, 9);
  for (let i = 0; i < 44; i += 4) rect('#3d3a48', 22 + i, Y(0.6) + 1, 1, 7);
  rect('#d9dce6', 22, Y(0.6), 44, 1);
  rect('#fff6df', 41, Y(0.57), 6, 5);
  rect(lo, 0, Y(0.42), 88, 12);
  rect('#14121a', 14, Y(0.37), 60, 9);
  for (let i = 0; i < 60; i += 5) rect('#33303d', 14 + i, Y(0.37), 1, 9);
  x.restore();
  /* Rad: Reifen, Felge mit Speichen, Bremsscheibe */
  const W = new Pix(48, 48),
    rim = rgb('#e9c65a');
  for (let j = 0; j < 48; j++)
    for (let i = 0; i < 48; i++) {
      const u = i - 23.5,
        v = j - 23.5,
        r = Math.hypot(u, v),
        a = mod(Math.atan2(v, u), TAU / 5),
        l = 1 - (u + v) / 90;
      let q = [30, 27, 34];
      if (r > 16.5) q = r > 21 ? [38, 35, 42] : r > 19.5 ? [92, 90, 98] : [26, 23, 30];
      else if (r > 14) q = shade(rim, l * 1.1);
      else if (r < 4) q = shade(r < 2 ? [60, 56, 66] : rim, l);
      else if (Math.abs(a - TAU / 10) * r < 2.6 + r * 0.06) q = shade(rim, l * (0.85 + (a < TAU / 10 ? 0.2 : 0)));
      else if (r < 11) q = [118, 118, 130];
      W.set(i, j, q);
    }
  x.putImageData(W.image, 404, 0);
  [b, a1, '#201d28', '#26384e', '#c81e1c', '#fff6cf', '#ffab2e', '#a9adba', '#0f0c14', '#26232c'].forEach((q, i) =>
    rect(q, 464 + (i % 3) * 12, ((i / 3) | 0) * 12, 11, 11),
  );
  return texture(c, false, true);
}
/* Karosserie als Netz. Je Ecke: Ort, Textur, Normale + Glanz, Eigenschatten + Leuchtart (1 Rücklicht, 2 Scheinwerfer).
   Flächen einer Glättungsgruppe teilen sich weiche Normalen, solange ihr Winkel unter etwa 40 Grad bleibt */
function carMesh(hatch) {
  const s = carShape(hatch),
    faces = [],
    add = (pts, uv, o = {}) => {
      const e = pts[2].map((v, k) => v - pts[0][k]),
        f = pts[3 % pts.length].map((v, k) => v - pts[1][k]);
      let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map(v => v / l);
      /* immer nach außen */
      const m = [0, 1, 2].map(k => (pts[0][k] + pts[2][k]) / 2),
        out = o.out || [m[0], (m[1] - 0.62) * 1.4, m[2] * 0.35];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map(v => -v);
      faces.push({ pts, uv, n, g: o.g ?? 0.32, lit: o.lit || 0, ao: o.ao, flat: o.flat });
    },
    uvSide = q => p => {
      const u = q > 0 ? ZL * 2 * PX - UVS(p[2]) : UVS(p[2]);
      return [clamp(u, 0.5, 201) / TW, (clamp((YH - p[1]) * PX, 0.5, 70) + (q > 0 ? 72 : 0)) / TH];
    },
    uvTop = p => [(212 + 44 - (p[0] / XW) * 42) / TW, clamp((p[2] + ZL) * PX, 0.5, 201) / TH],
    uvEnd = f => p => [(308 + 44 + ((f ? 1 : -1) * p[0] * 42) / XW) / TW, (clamp((YH - p[1]) * PX, 0.5, 70) + (f ? 80 : 0)) / TH],
    sw = n => () => swatch(n);
  /* Oberkante der Karosserie und Breite entlang z */
  const topY = z =>
      z > s.ws
        ? lerp(s.belt - 0.02, s.nose + 0.08, smooth(s.ws, ZL, z) * 0.55 + ((z - s.ws) / (ZL - s.ws)) * 0.45)
        : z > s.cr
          ? lerp(s.tail, s.belt, (z - s.cr) / (s.ws - s.cr))
          : s.tail,
    half = z => XW - 0.03 - 0.09 * smooth(1.55, ZL, z) - 0.05 * smooth(-1.6, -ZL, z),
    WH = [1.3, -1.28],
    flare = z => Math.max(...WH.map(w => 1 - smooth(0.3, 0.56, Math.abs(z - w)))) * 0.075,
    arch = z => {
      let y = 0.2;
      for (const w of WH) {
        const d = Math.abs(z - w);
        if (d < 0.42) y = Math.max(y, 0.31 + Math.sqrt(0.42 ** 2 - d * d));
      }
      return y;
    };
  const zs = [ZL, 2.0, 1.86];
  for (const w of WH) for (const d of [0.421, 0.39, 0.3, 0.16, 0, -0.16, -0.3, -0.39, -0.421]) zs.push(w + d);
  zs.push(s.ws, 0.4, 0, -0.45, -1.95, -ZL);
  zs.sort((a, b) => b - a);
  /* Querschnitt außen von unten nach oben, [Breite, Höhe] */
  const ring = z => {
    const w = half(z),
      t = topY(z),
      y0 = arch(z),
      f = flare(z),
      end = z > 2.05 || z < -2.05 ? 0.05 : 0;
    return [
      [w - 0.05 + f - end, y0],
      [w + 0.005 + f - end, Math.max(y0 + 0.012, 0.36)],
      [w + 0.02 + f * 0.8 - end, Math.max(y0 + 0.024, 0.66)],
      [w - 0.01 - end, t - 0.09],
      [w - 0.06 - end, t - 0.015 - end * 0.6],
      [w * 0.55, t + 0.012 - end * 0.6],
      [0, t + 0.022 - end * 0.6],
    ];
  };
  for (let i = 0; i < zs.length - 1; i++) {
    const A = ring(zs[i]),
      B = ring(zs[i + 1]);
    if (zs[i] - zs[i + 1] < 0.002) continue;
    for (const q of [-1, 1])
      for (let k = 0; k < 6; k++) {
        /* unter der Fahrgastzelle bleibt die Oberseite offen */
        const p = [
          [A[k][0] * q, A[k][1], zs[i]],
          [B[k][0] * q, B[k][1], zs[i + 1]],
          [B[k + 1][0] * q, B[k + 1][1], zs[i + 1]],
          [A[k + 1][0] * q, A[k + 1][1], zs[i]],
        ];
        add(p, k < 4 ? uvSide(q) : uvTop, {
          out: k < 4 ? [q, k === 3 ? 0.4 : 0.05, 0] : [0.1 * q, 1, 0],
          ao: k === 0 ? 0.72 : 1,
          g: 0.34,
        });
      }
  }
  /* Front- und Heckfläche */
  for (const [z, f] of [
    [ZL, 1],
    [-ZL, 0],
  ]) {
    const r = ring(z);
    for (let k = 0; k < 5; k++) {
      const n = r[k + 1][1] > r[k][1] ? r[k + 1] : [r[k + 1][0], r[k][1] + 0.001];
      add(
        [
          [-r[k][0], r[k][1], z],
          [r[k][0], r[k][1], z],
          [n[0], n[1], z],
          [-n[0], n[1], z],
        ],
        uvEnd(f),
        { out: [0, 0, f ? 1 : -1], g: 0.25, flat: 1 },
      );
    }
  }
  /* Stoßstangen und Schweller als Kästen */
  const box = (x0, x1, y0, y1, z0, z1, uv, o = {}) => {
    const P = (a, b, c) => [a ? x1 : x0, b ? y1 : y0, c ? z1 : z0];
    for (const [q, n] of [
      [
        [P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)],
        [0, 0, -1],
      ],
      [
        [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)],
        [0, 0, 1],
      ],
      [
        [P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0)],
        [-1, 0, 0],
      ],
      [
        [P(1, 0, 0), P(1, 0, 1), P(1, 1, 1), P(1, 1, 0)],
        [1, 0, 0],
      ],
      [
        [P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)],
        [0, 1, 0],
      ],
    ])
      add(q, typeof uv === 'function' ? uv : sw(uv), { ...o, out: n, flat: 1 });
  };
  box(-0.8, 0.8, 0.24, 0.41, ZL - 0.1, ZL + 0.07, uvEnd(1), { g: 0.2 });
  box(-0.8, 0.8, 0.26, 0.45, -ZL - 0.07, -ZL + 0.1, uvEnd(0), { g: 0.2 });
  box(-0.74, 0.74, 0.16, 0.2, ZL - 0.12, ZL + 0.12, SW.black, { g: 0.05 });
  for (const q of [-1, 1]) box(q > 0 ? 0.74 : -0.9, q > 0 ? 0.9 : -0.74, 0.19, 0.27, -0.8, 0.8, SW.dark, { g: 0.1 });
  /* Unterboden und dunkle Radhäuser */
  add(
    [
      [-0.78, 0.21, ZL - 0.1],
      [0.78, 0.21, ZL - 0.1],
      [0.78, 0.21, -ZL + 0.1],
      [-0.78, 0.21, -ZL + 0.1],
    ],
    sw(SW.black),
    { out: [0, -1, 0], g: 0, flat: 1, ao: 0.4 },
  );
  for (const w of WH) box(-0.62, 0.62, 0.22, 0.74, w - 0.44, w + 0.44, SW.black, { g: 0, ao: 0.4 });
  /* Fahrgastzelle: Rahmen in Wagenfarbe, Scheiben als eigene Flächen leicht davor */
  const RX = 0.68,
    bx = half(0) - 0.05,
    base = [
      [s.ws, s.belt - 0.02],
      [s.cr, s.tail],
    ],
    roof = z => s.roof - ((z - (s.rf + s.rr) / 2) / 1.4) ** 2 * 0.05;
  const inset = (q, l, r, b, t, off, out) => {
    const P = (u, v) => [0, 1, 2].map(k => lerp(lerp(q[0][k], q[1][k], u), lerp(q[3][k], q[2][k], u), v) + out[k] * off);
    return [P(l, b), P(1 - r, b), P(1 - r, 1 - t), P(l, 1 - t)];
  };
  const win = { g: 0.95, flat: 1 };
  const fr = [
      [-bx, base[0][1], base[0][0]],
      [bx, base[0][1], base[0][0]],
      [RX, roof(s.rf), s.rf],
      [-RX, roof(s.rf), s.rf],
    ],
    bk = [
      [bx, base[1][1], base[1][0]],
      [-bx, base[1][1], base[1][0]],
      [-RX, roof(s.rr), s.rr],
      [RX, roof(s.rr), s.rr],
    ];
  add(fr, sw(SW.body), { out: [0, 1, 1] });
  add(inset(fr, 0.06, 0.06, 0.05, 0.1, 0.014, [0, 0.7, 0.7]), sw(SW.glass), { ...win, out: [0, 1, 1] });
  add(inset(fr, 0.06, 0.06, 0.88, 0.02, 0.018, [0, 0.7, 0.7]), sw(SW.trim), { out: [0, 1, 1], g: 0.2, flat: 1 });
  add(bk, sw(SW.body), { out: [0, 1, -1] });
  add(inset(bk, 0.09, 0.09, 0.12, 0.14, 0.014, [0, 0.7, -0.7]), sw(SW.glass), { ...win, out: [0, 1, -1] });
  for (const q of [-1, 1]) {
    const sd = [
      [q * bx, base[0][1], base[0][0]],
      [q * bx, base[1][1], base[1][0]],
      [q * RX, roof(s.rr), s.rr],
      [q * RX, roof(s.rf), s.rf],
    ];
    add(sd, uvSide(q), { out: [q, 0.3, 0] });
    const on = (z, y) => {
      const t = clamp((y - s.belt) / (s.roof - s.belt), 0, 1);
      return [q * (lerp(bx, RX, t) + 0.014), y, z];
    };
    const yb = s.belt + 0.05,
      yt = s.roof - 0.08,
      fz = y => lerp(s.ws, s.rf, (y - s.belt) / (s.roof - s.belt)) - 0.1,
      rz = y => lerp(s.cr, s.rr, (y - s.belt) / (s.roof - s.belt)) + (hatch ? 0.24 : 0.2);
    for (const [zf, zb] of [
      [fz, () => -0.46],
      [() => -0.54, rz],
    ])
      add([on(zf(yb), yb), on(zb(yb), yb), on(zb(yt), yt), on(zf(yt), yt)], sw(SW.glass), { ...win, out: [q, 0.2, 0] });
  }
  /* Dach mit gerundeten Kanten */
  const rz = [s.rf, s.rf - 0.18, (s.rf + s.rr) / 2, s.rr + 0.18, s.rr],
    rx = [-RX, -RX + 0.09, 0, RX - 0.09, RX],
    ry = [0, 0.035, 0.05, 0.035, 0],
    rl = [0, 0.8, 1, 0.8, 0];
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < 4; k++) {
      const P = (a, b) => [rx[b], roof(rz[a]) + ry[b] * rl[a], rz[a]];
      add([P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)], uvTop, { out: [0, 1, 0] });
    }
  /* Dachhutze, Spoiler, Spiegel, Antenne */
  box(-0.16, 0.16, s.roof + 0.03, s.roof + 0.1, s.rf - 0.42, s.rf - 0.16, SW.body);
  box(-0.13, 0.13, s.roof + 0.045, s.roof + 0.085, s.rf - 0.17, s.rf - 0.15, SW.black, { g: 0 });
  const [wz, wy, ww] = hatch ? [-1.62, 1.46, 0.7] : [-1.95, 1.24, 0.78];
  add(
    [
      [-ww, wy, wz + 0.2],
      [ww, wy, wz + 0.2],
      [ww, wy + 0.06, wz - 0.16],
      [-ww, wy + 0.06, wz - 0.16],
    ],
    sw(SW.trim),
    { out: [0, 1, 0], flat: 1 },
  );
  add(
    [
      [-ww, wy + 0.06, wz - 0.16],
      [ww, wy + 0.06, wz - 0.16],
      [ww, wy - 0.02, wz - 0.17],
      [-ww, wy - 0.02, wz - 0.17],
    ],
    sw(SW.body),
    { out: [0, 0, -1], flat: 1 },
  );
  add(
    [
      [-ww, wy - 0.02, wz + 0.19],
      [ww, wy - 0.02, wz + 0.19],
      [ww, wy + 0.03, wz - 0.16],
      [-ww, wy + 0.03, wz - 0.16],
    ],
    sw(SW.dark),
    { out: [0, -1, 0], flat: 1, ao: 0.5 },
  );
  for (const q of [-ww + 0.02, ww - 0.02])
    add(
      [
        [q, s.tail - 0.02, wz + 0.16],
        [q, s.tail - 0.02, wz - 0.1],
        [q, wy + 0.07, wz - 0.17],
        [q, wy + 0.02, wz + 0.2],
      ],
      sw(SW.body),
      { out: [q, 0, 0], flat: 1 },
    );
  for (const q of [-1, 1]) {
    box(
      q > 0 ? XW - 0.08 : -XW - 0.1,
      q > 0 ? XW + 0.1 : -XW + 0.08,
      s.belt + 0.02,
      s.belt + 0.14,
      s.ws - 0.26,
      s.ws - 0.14,
      SW.body,
    );
    /* Schmutzfänger */
    for (const z of [0.83, -1.74])
      add(
        [
          [q * 0.56, 0.32, z],
          [q * 0.92, 0.32, z],
          [q * 0.92, 0.06, z - 0.05],
          [q * 0.56, 0.06, z - 0.05],
        ],
        sw(SW.trim),
        { out: [0, 0, -1], g: 0.05, flat: 1 },
      );
    /* Rückleuchten: Blinker außen, Bremslicht innen */
    const hz = -ZL - 0.012;
    add(
      [
        [q * 0.5, 0.66, hz],
        [q * 0.76, 0.66, hz],
        [q * 0.755, 0.83, hz],
        [q * 0.5, 0.83, hz],
      ],
      sw(SW.red),
      { out: [0, 0, -1], g: 0.6, lit: 1, flat: 1 },
    );
    add(
      [
        [q * 0.665, 0.66, hz - 0.004],
        [q * 0.765, 0.66, hz - 0.004],
        [q * 0.76, 0.735, hz - 0.004],
        [q * 0.665, 0.735, hz - 0.004],
      ],
      sw(SW.amber),
      { out: [0, 0, -1], g: 0.6, flat: 1 },
    );
    /* Scheinwerfer und Zusatzlampen */
    const vz = ZL + 0.012;
    add(
      [
        [q * 0.46, 0.47, vz],
        [q * 0.74, 0.47, vz],
        [q * 0.73, 0.6, vz],
        [q * 0.46, 0.6, vz],
      ],
      sw(SW.lamp),
      { out: [0, 0, 1], g: 0.8, lit: 2, flat: 1 },
    );
    for (const o of [0.17, 0.41]) {
      const cx = q * o,
        cy = 0.5,
        pz = ZL + 0.13,
        r = 0.105,
        n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          b = ((i + 1) / n) * TAU,
          A = [cx + Math.cos(a) * r, cy + Math.sin(a) * r, pz],
          B = [cx + Math.cos(b) * r, cy + Math.sin(b) * r, pz];
        add([[cx, cy, pz], A, B, [cx, cy, pz]], sw(SW.lamp), { out: [0, 0, 1], g: 0.8, lit: 2, flat: 1 });
        add([A, [A[0], A[1], ZL], [B[0], B[1], ZL], B], sw(SW.dark), { out: [Math.cos(a), Math.sin(a), 0], g: 0.3, flat: 1 });
      }
    }
  }
  box(-0.02, 0.0, s.roof, s.roof + 0.34, s.rr + 0.24, s.rr + 0.26, SW.black, { g: 0 });
  return smoothMesh(faces);
}
/* weiche Normalen über gemeinsame Ecken, dann Dreiecke */
function smoothMesh(faces) {
  const map = new Map(),
    key = p => p.map(v => Math.round(v * 500)).join(',');
  for (const f of faces)
    if (!f.flat)
      for (const p of f.pts) {
        const k = key(p);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(f.n);
      }
  const a = [];
  for (const f of faces) {
    const v = f.pts.map(p => {
      let n = f.n;
      if (!f.flat) {
        const m = [0, 0, 0];
        for (const q of map.get(key(p)))
          if (q[0] * f.n[0] + q[1] * f.n[1] + q[2] * f.n[2] > 0.76) q.forEach((x, k) => (m[k] += x));
        const l = Math.hypot(...m) || 1;
        n = m.map(x => x / l);
      }
      return [...p, ...f.uv(p), ...n, f.g, f.ao ?? 1, f.lit];
    });
    for (const i of [0, 1, 2, 0, 2, 3]) a.push(...v[i]);
  }
  return mesh(a);
}
function wheelMesh() {
  const faces = [],
    n = 14,
    r = 0.33,
    w = 0.13,
    uvR = p => [(404 + 24 + (p[2] / r) * 23.5) / TW, (24 - (p[1] / r) * 23.5) / TH];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      b = ((i + 1) / n) * TAU,
      P = (t, x, q) => [x, Math.cos(t) * q, Math.sin(t) * q],
      nm = [0, Math.cos((a + b) / 2), Math.sin((a + b) / 2)];
    for (const q of [-1, 1]) {
      faces.push({
        pts: [[q * (w - 0.035), 0, 0], P(a, q * (w - 0.035), r * 0.62), P(b, q * (w - 0.035), r * 0.62), [q * (w - 0.035), 0, 0]],
        uv: uvR,
        n: [q, 0, 0],
        g: 0.35,
        flat: 1,
      });
      faces.push({
        pts: [P(a, q * (w - 0.035), r * 0.62), P(a, q * w, r * 0.72), P(b, q * w, r * 0.72), P(b, q * (w - 0.035), r * 0.62)],
        uv: uvR,
        n: [q, 0, 0],
        g: 0.1,
        flat: 1,
      });
      faces.push({
        pts: [P(a, q * w, r * 0.72), P(a, q * w * 0.92, r), P(b, q * w * 0.92, r), P(b, q * w, r * 0.72)],
        uv: uvR,
        n: [q * 0.9, nm[1] * 0.4, nm[2] * 0.4],
        g: 0.05,
        flat: 1,
      });
    }
    faces.push({
      pts: [P(a, -w * 0.92, r), P(a, w * 0.92, r), P(b, w * 0.92, r), P(b, -w * 0.92, r)],
      uv: () => swatch(i & 1 ? SW.tread : SW.black),
      n: nm,
      g: 0.02,
      ao: i & 1 ? 1.5 : 1,
      flat: 1,
    });
  }
  return smoothMesh(faces);
}
