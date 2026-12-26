'use strict';
/* ---------- Bemalte Dinge: Banner, Schilder, Hausfassaden, Holz und Blech in einem gemeinsamen Bild ---------- */
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)],
  blend = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const DW = 2048,
  DH = 1024,
  /* Name: [x, y, Breite, Höhe] */
  DP = {
    start: [0, 0, 1024, 128],
    ziel: [0, 128, 1024, 128],
    check: [0, 256, 1024, 128],
    haus: [0, 384, 640, 320],
    villa: [640, 384, 640, 320],
    holz: [1024, 0, 384, 384],
    dach: [1408, 0, 384, 384],
    mauer: [1280, 384, 768, 192],
    pfeilR: [1280, 576, 384, 192],
    pfeilL: [1664, 576, 384, 192],
    ballen: [1792, 0, 256, 192],
    blech: [1792, 192, 256, 64],
    gitter: [1792, 256, 256, 128],
    putz: [0, 704, 256, 256],
    weiss: [260, 710, 40, 40],
    band: [0, 964, 1024, 32],
  },
  DUV = {};
for (const k in DP) {
  const [x, y, w, h] = DP[k];
  DUV[k] = [(x + 1) / DW, (y + 1) / DH, (x + w - 1) / DW, (y + h - 1) / DH];
}
const SCHRIFT = '"Helvetica Neue",Arial,sans-serif';
const korn = (x, w, h, n, a, r = 1.5) => {
  /* feine Flecken, damit keine Fläche künstlich glatt wirkt */
  for (let i = 0; i < n; i++) {
    x.fillStyle = hash(i, 7) < 0.5 ? `rgba(0,0,0,${a * hash(i, 1)})` : `rgba(255,255,255,${a * hash(i, 1)})`;
    const s = r * (0.5 + hash(i, 4) * 2);
    x.fillRect(hash(i, 2) * w, hash(i, 3) * h, s, s);
  }
};
function dingeBild(holz, fels) {
  const c = canvas(DW, DH),
    x = c.getContext('2d'),
    in_ = (k, fn) => {
      const [a, b, w, h] = DP[k];
      x.save();
      x.beginPath();
      x.rect(a, b, w, h);
      x.clip();
      x.translate(a, b);
      fn(w, h);
      x.restore();
    },
    text = (s, px, py, size, col, f = 'italic 900') => {
      x.font = `${f} ${size}px ${SCHRIFT}`;
      x.fillStyle = col;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(s, px, py);
    };
  const banner = (k, s, bg, fg, muster) =>
    in_(k, (w, h) => {
      x.fillStyle = bg;
      x.fillRect(0, 0, w, h);
      if (muster)
        for (let i = 0; i < 64; i++)
          for (let j = 0; j < 8; j++)
            if ((i < 12 || i > 51) && (i + j) & 1) {
              x.fillStyle = '#16161a';
              x.fillRect(i * 16, j * 16, 16, 16);
            }
      text(s, w / 2, h / 2 + 4, 96, fg);
      if (!muster) {
        text('RALLYE-95', 150, h / 2 + 3, 38, fg, 'italic 800');
        text('RALLYE-95', w - 150, h / 2 + 3, 38, fg, 'italic 800');
      }
      /* Stoffwellen */
      for (let i = 0; i < w; i += 2) {
        x.fillStyle = `rgba(0,0,0,${0.09 + 0.09 * Math.sin(i * 0.045) * Math.sin(i * 0.013)})`;
        x.fillRect(i, 0, 2, h);
      }
    });
  banner('start', 'START', '#b8231c', '#ffffff');
  banner('ziel', 'ZIEL', '#f2f2ee', '#b8231c', 1);
  banner('check', 'CHECKPOINT', '#e8b01e', '#17181c');
  in_('holz', (w, h) => {
    x.fillStyle = '#8a7258';
    x.fillRect(0, 0, w, h);
    if (holz) x.drawImage(holz, 0, 0, w, h);
  });
  const fassade = (k, putz, laden, holzOben) =>
    in_(k, (w, h) => {
      x.fillStyle = putz;
      x.fillRect(0, 0, w, h);
      korn(x, w, h, 5000, 0.05, 2);
      if (holzOben && holz) {
        x.drawImage(holz, 0, 0, w / 2, 150);
        x.drawImage(holz, w / 2, 0, w / 2, 150);
        x.fillStyle = 'rgba(70,40,18,.55)';
        x.fillRect(0, 0, w, 150);
      }
      const g = x.createLinearGradient(0, h, 0, h - 70);
      g.addColorStop(0, 'rgba(60,45,30,.55)');
      g.addColorStop(1, 'rgba(60,45,30,0)');
      x.fillStyle = g;
      x.fillRect(0, h - 70, w, 70);
      const fenster = (a, b, fw, fh) => {
        x.fillStyle = 'rgba(0,0,0,.35)';
        x.fillRect(a - 5, b - 3, fw + 12, fh + 12);
        x.fillStyle = '#e9e6df';
        x.fillRect(a - 5, b - 5, fw + 10, fh + 10);
        const q = x.createLinearGradient(a, b, a + fw, b + fh);
        q.addColorStop(0, '#5c6f7e');
        q.addColorStop(0.45, '#1b232b');
        q.addColorStop(1, '#2f3a44');
        x.fillStyle = q;
        x.fillRect(a, b, fw, fh);
        x.fillStyle = '#e9e6df';
        x.fillRect(a + fw / 2 - 2, b, 4, fh);
        x.fillRect(a, b + fh * 0.35, fw, 3);
        x.fillStyle = laden;
        for (const s of [a - 8 - fw * 0.5, a + fw + 8]) {
          x.fillRect(s, b - 3, fw * 0.5, fh + 6);
          x.fillStyle = 'rgba(0,0,0,.28)';
          for (let j = 0; j < fh; j += 6) x.fillRect(s + 3, b + j, fw * 0.5 - 6, 2);
          x.fillStyle = laden;
        }
      };
      for (const a of [62, 200, 400, 538]) fenster(a, 46, 42, 64);
      for (const a of [62, 200, 538]) fenster(a, 198, 42, 64);
      x.fillStyle = '#4a3222';
      x.fillRect(388, 186, 66, 134);
      x.fillStyle = '#6a4a32';
      x.fillRect(394, 192, 54, 128);
      if (holzOben) {
        x.fillStyle = '#5a3c24';
        x.fillRect(0, 150, w, 14);
        for (let i = 0; i < w; i += 12) x.fillRect(i, 126, 6, 26);
        x.fillRect(0, 122, w, 7);
        /* Geranien am Balkon */
        for (let i = 0; i < 420; i++) {
          x.fillStyle = ['#b81e2c', '#d8465a', '#3f6a2c', '#557f38'][i & 3];
          x.fillRect(hash(i, 21) * w, 113 + hash(i, 22) * 18, 4, 4);
        }
      }
    });
  fassade('haus', '#e6e0d2', '#4e6a3c', 1);
  fassade('villa', '#d8b48c', '#4a7480', 0);
  in_('dach', (w, h) => {
    for (let j = 0; j < 16; j++)
      for (let i = -1; i < 16; i++) {
        const l = 0.72 + hash(i, j) * 0.4,
          a = i * 24 + (j & 1) * 12,
          g = x.createLinearGradient(0, j * 24, 0, j * 24 + 26);
        g.addColorStop(0, `rgb(${70 * l},${34 * l},${24 * l})`);
        g.addColorStop(0.3, `rgb(${158 * l},${84 * l},${58 * l})`);
        g.addColorStop(1, `rgb(${178 * l},${98 * l},${68 * l})`);
        x.fillStyle = g;
        x.fillRect(a, j * 24, 23, 24);
      }
  });
  in_('mauer', (w, h) => {
    if (fels) for (let i = 0; i < 4; i++) x.drawImage(fels, i * 192, 0, 192, 192);
    else ((x.fillStyle = '#a09684'), x.fillRect(0, 0, w, h));
    x.fillStyle = 'rgba(214,196,164,.42)';
    x.fillRect(0, 0, w, h);
    x.lineWidth = 3.5;
    for (let j = 0, y = 0; j < 6; j++) {
      const dy = 24 + hash(j, 5) * 14;
      for (let a = -20 + hash(j, 9) * 40, i = 0; a < w; i++) {
        const dx = 34 + hash(i, j) * 52,
          t = hash(i, j + 40) * 0.34 - 0.14;
        x.fillStyle = t > 0 ? `rgba(255,240,214,${t})` : `rgba(30,22,14,${-t})`;
        x.beginPath();
        x.roundRect(a, y, dx - 3, dy - 3, 8);
        x.fill();
        x.strokeStyle = 'rgba(48,38,28,.75)';
        x.stroke();
        a += dx;
      }
      y += dy;
    }
  });
  for (const [k, q] of [
    ['pfeilR', 1],
    ['pfeilL', -1],
  ])
    in_(k, (w, h) => {
      x.fillStyle = '#c4201c';
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#f4f2ea';
      if (q < 0) {
        x.translate(w, 0);
        x.scale(-1, 1);
      }
      for (let i = 0; i < 3; i++) {
        const a = 24 + i * 118;
        x.beginPath();
        x.moveTo(a, 18);
        x.lineTo(a + 48, 18);
        x.lineTo(a + 104, h / 2);
        x.lineTo(a + 48, h - 18);
        x.lineTo(a, h - 18);
        x.lineTo(a + 56, h / 2);
        x.fill();
      }
      korn(x, w, h, 500, 0.1, 2);
    });
  in_('ballen', (w, h) => {
    x.fillStyle = '#b08d4c';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const l = 0.6 + hash(i, 1) * 0.75;
      x.strokeStyle = `rgba(${(188 * l) | 0},${(150 * l) | 0},${(84 * l) | 0},.8)`;
      const a = hash(i, 2) * w,
        b = hash(i, 3) * h,
        d = (hash(i, 4) - 0.5) * 1.1;
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a + Math.cos(d) * 16, b + Math.sin(d) * 16);
      x.stroke();
    }
    x.fillStyle = 'rgba(60,40,16,.7)';
    for (const a of [70, 184]) x.fillRect(a, 0, 4, h);
  });
  in_('blech', (w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    for (const [a, l] of [
      [0, 150],
      [0.18, 205],
      [0.36, 120],
      [0.5, 96],
      [0.64, 150],
      [0.82, 200],
      [1, 104],
    ])
      g.addColorStop(a, `rgb(${l},${l + 3},${l + 8})`);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    korn(x, w, h, 900, 0.14, 2);
  });
  in_('gitter', (w, h) => {
    x.strokeStyle = '#b9bdc4';
    x.lineWidth = 11;
    x.strokeRect(5, -20, w - 10, h + 40);
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(5, 0);
    x.lineTo(w - 5, h / 2);
    x.lineTo(5, h);
    x.stroke();
  });
  in_('putz', (w, h) => {
    x.fillStyle = '#ddd6c8';
    x.fillRect(0, 0, w, h);
    korn(x, w, h, 5000, 0.07, 2);
  });
  in_('weiss', (w, h) => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
  });
  in_('band', (w, h) => {
    for (let i = 0; i < 32; i++) {
      x.fillStyle = i & 1 ? '#f2f0ea' : '#c4201c';
      x.beginPath();
      x.moveTo(i * 32, 0);
      x.lineTo(i * 32 + 32, 0);
      x.lineTo(i * 32 + 20, h);
      x.lineTo(i * 32 - 12, h);
      x.fill();
    }
  });
  return c;
}
/* Rauch, Lichtschein, weicher Schatten und Flocke: 4 x 2 Felder zu 256 Pixeln */
const FX = {
  rauch: [0, 1, 2, 3].map(i => [i / 4 + 0.002, 0.004, i / 4 + 0.248, 0.496]),
  glanz: [0.002, 0.504, 0.248, 0.996],
  schatten: [0.252, 0.504, 0.498, 0.996],
  voll: [0.55, 0.6, 0.7, 0.9],
  stein: [0.58, 0.62, 0.66, 0.86],
  spur: [0.752, 0.504, 0.998, 0.996],
};
function effekte() {
  const W = 1024,
    H = 512,
    d = new Uint8Array(W * H * 4).fill(255);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const k = i >> 8,
        u = ((i & 255) - 127.5) / 128,
        v = ((j & 255) - 127.5) / 128,
        r = Math.hypot(u, v),
        e = (j * W + i) * 4;
      let a = 1,
        l = 1;
      if (j < 256) {
        let n = 0,
          f = 2.2,
          g = 0.55;
        for (let o = 0; o < 5; o++, f *= 2.1, g *= 0.52) n += noise(u * f + k * 17 + o * 5, v * f + k * 9) * g;
        a = clamp((1 - r) * 1.55 + n * 0.75 - 0.32, 0, 1) * smooth(1, 0.7, r);
        l = clamp(0.86 - v * 0.16 + n * 0.22, 0.5, 1);
      } else if (k === 0) a = Math.max(0, 1 - r) ** 2.6;
      else if (k === 1) a = smooth(1, 0.5, Math.max(Math.abs(u), Math.abs(v))) * smooth(1.25, 0.75, r);
      else if (k === 3)
        a = smooth(1, 0.55, Math.abs(u)) * (0.55 + 0.45 * noise(i / 5, j / 14)) * (0.75 + 0.25 * Math.sin(v * 100));
      d[e] = d[e + 1] = d[e + 2] = l * 255;
      d[e + 3] = clamp(a, 0, 1) * 255;
    }
  return { w: W, h: H, d };
}
