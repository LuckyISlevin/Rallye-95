'use strict';
/* ---------- Nadelbäume als 3D-Modell ----------
   Stamm und Quirle aus gebogenen Zweigen, jeder Zweig ein flaches Dach mit dem Bild aus bilder/zweig. Höhe 1, Fuß bei 0.
   Dieselbe Funktion liefert werkzeug/backen/pflanzen.js die Vorlage für die Bildtafeln in der Ferne, darum passt der Übergang.
   Eckpunkt wie überall 11 Zahlen: Ort, Textur, Normale, Eigenschatten, Wind (0 bis 1), 1 = Rinde */
function baumNetz(seed, { r = 0.2, quirle = 25, je = 6, unten = 0.05, teile = 3 } = {}) {
  const R = rng(seed),
    a = [],
    v = (p, u, w, n, ao, wi, ri) => a.push(...p, u, w, ...n, ao, wi, ri),
    vier = (A, B, C, D) => [A, B, C, A, C, D].forEach(q => v(...q)),
    eins = n => {
      const l = Math.hypot(...n) || 1;
      return n.map(q => q / l);
    },
    /* Umriss: unten ausladend, nach oben spitz */
    weite = t => r * (1 - t) ** 0.72 * smooth(-0.1, 0.12, t - unten + 0.03) + 0.014,
    schief = [(R() - 0.5) * 0.02, (R() - 0.5) * 0.02],
    achse = t => [schief[0] * Math.sin(t * 3), t, schief[1] * Math.sin(t * 2.4)];
  /* Stamm */
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 6; i++) {
      const E = (k, m) => {
        const t = m / 4,
          w = (k / 6) * TAU,
          d = 0.0125 * (1 - t) + 0.001 + (m ? 0 : 0.004),
          c = achse(t * 0.99);
        return [
          [c[0] + Math.cos(w) * d, c[1], c[2] + Math.sin(w) * d],
          0.885 + (k / 6) * 0.105,
          0.01 + ((t * 3.92) % 0.98),
          [Math.cos(w), 0.1, Math.sin(w)],
          0.55,
          t * t * 0.3,
          1,
        ];
      };
      vier(E(i, j), E(i, j + 1), E(i + 1, j + 1), E(i + 1, j));
    }
  for (let q = 0; q < quirle; q++) {
    const t = unten + (1 - unten) * (q / quirle) ** 0.8 + (R() - 0.5) * 0.012,
      n = Math.max(3, Math.round(je * (1.1 - t * 0.3)));
    for (let k = 0; k < n; k++) {
      const w = ((k + q * 0.38 + (R() - 0.5) * 0.55) / n) * TAU,
        l = weite(t) * (0.74 + R() * 0.42),
        /* oben zeigen die Zweige aufwärts, unten hängen sie */
        st = lerp(-0.42, 0.75, t ** 1.4) + (R() - 0.5) * 0.2,
        c = Math.cos(w),
        s = Math.sin(w),
        o = achse(Math.min(0.985, t)),
        halb = l * (0.4 + R() * 0.1),
        dach = 0.55 + R() * 0.3,
        roll = (R() - 0.5) * 0.5,
        mitte = f => {
          const h = l * f;
          return [
            o[0] + c * h * 0.97,
            o[1] + h * Math.tan(st) * 0.8 - l * 0.2 * Math.sin(f * 2.4) + l * 0.13 * f * f * f,
            o[2] + s * h * 0.97,
          ];
        };
      for (const m of [-1, 1]) {
        const E = (f, rand) => {
          const p = mitte(f),
            b = halb * rand * m;
          p[0] -= s * b * Math.cos(dach);
          p[2] += c * b * Math.cos(dach);
          p[1] -= Math.abs(b) * Math.sin(dach) - b * roll;
          const rr = (l * f) / (weite(t) + 1e-4);
          return [
            p,
            0.004 + f * 0.868,
            0.5 + rand * m * 0.486,
            eins([c * 0.75 - s * m * 0.5 * rand, 0.62, s * 0.75 + c * m * 0.5 * rand]),
            clamp(0.28 + 0.72 * rr, 0, 1) * (0.72 + 0.28 * t),
            (0.25 + 0.75 * t) * (0.3 + 0.7 * f),
            0,
          ];
        };
        for (let j = 0; j < teile; j++) {
          const f0 = j / teile,
            f1 = (j + 1) / teile;
          m > 0 ? vier(E(f0, 0), E(f1, 0), E(f1, 1), E(f0, 1)) : vier(E(f0, 0), E(f0, 1), E(f1, 1), E(f1, 0));
        }
      }
    }
  }
  /* Spitze */
  for (const w of [0, 1.57]) {
    const c = Math.cos(w) * 0.02,
      s = Math.sin(w) * 0.02,
      o = achse(0.945),
      E = (m, y) => [
        [o[0] + c * m, o[1] + y, o[2] + s * m],
        0.62 + y * 5.04,
        0.5 + m * 0.48,
        [c * 20 * m, 0.7, s * 20 * m],
        1,
        1,
        0,
      ];
    vier(E(-1, 0), E(1, 0), E(1, 0.05), E(-1, 0.05));
  }
  return a;
}
/* Baumarten mit 3D-Modell: Samen und Form. Die Namen entsprechen den Bildtafeln */
const BAUMART = {
  fichte1: [101, { r: 0.215 }],
  fichte2: [2207, { r: 0.18, quirle: 29 }],
  fichte3: [977, { r: 0.235, unten: 0.12, quirle: 24 }],
  schneefichte1: [301, { r: 0.185, quirle: 28 }],
  schneefichte2: [1501, { r: 0.15, quirle: 31 }],
  schneefichte3: [777, { r: 0.21, unten: 0.08, quirle: 26 }],
};
