'use strict';
/* ---------- Bild aufbauen ---------- */
let carM = [],
  carFern = [],
  maskeT = [],
  wheelM,
  carT = [],
  rivT = [],
  dingT,
  dingN,
  fxT,
  dyn,
  glow,
  skyM,
  /* Netze der Nadelbäume, entstehen beim ersten Gebrauch */
  baumM = {},
  baumB;
function assets() {
  initGL();
  carM = [carMesh(0), carMesh(1)];
  carFern = [carMesh(0, 0), carMesh(1, 0)];
  maskeT = [carMaske(0), carMaske(1)];
  wheelM = wheelMesh();
  carT = CARS.map((c, i) => carTex({ hatch: i }, c.col, c.nr, 1.5));
  rivT = [[], []];
  fxT = texture(effekte(), 1, true);
  const roh = dingeBild();
  dingT = texture(roh, 1, true);
  dingN = texture(reliefBild(roh, DW / 2, DH / 2), 1, true);
  /* mit echtem Holz und Stein neu malen, sobald die Fotos da sind */
  Promise.all([noch('holz.webp'), noch('fels.webp')])
    .then(i => {
      if (!gl.isTexture(dingT)) return;
      const c = dingeBild(...i);
      texture(c, 1, true, dingT);
      texture(reliefBild(c, DW / 2, DH / 2), 1, true, dingN);
    })
    .catch(() => {});
  baumM = {};
  baumB = gl.createBuffer();
  dyn = mesh();
  glow = mesh();
  skyM = mesh([-1, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, -1, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
}
/* Bemalung der Gegner erst dann, wenn sie gebraucht wird */
const rivTex = (h, i) => (rivT[h][i] ||= carTex({ hatch: h }, RIVAL_COLS[i], [12, 5, 21, 9, 33, 16, 27][i]));

function drawCar(m, c, steer, raeder = true) {
  const M = model(c.x, c.y + 0.015 + (c.feder || 0), c.z, c.h, (c.pitch || 0) + (c.nick || 0), c.roll || 0),
    u = jetzt.u;
  if (u.LI) gl.uniform4f(u.LI, c.brems ? 1 : 0, c.licht ? 1 : 0, c.dreck ?? 0.5, 0);
  draw(m, M);
  if (!raeder) return;
  /* Räder bleiben am Boden, während die Karosserie federt */
  const B = model(c.x, c.y + 0.015, c.z, c.h, c.pitch || 0, 0);
  if (u.LI) gl.uniform4f(u.LI, 0, 0, 0.6, 0);
  c.radhub ||= [0, 0, 0, 0];
  let i = 0;
  for (const x of [-0.79, 0.79])
    for (const z of RADZ) draw(wheelM, mul(B, model(x, RADR + c.radhub[i++], z, z > 0 ? -steer * 0.5 : 0, -c.wheel)));
}
/* Gerechnet wird in festen Schritten, gezeigt der Stand dazwischen. Sonst springt das Bild,
   sobald Bildfolge und Rechenschritte nicht genau aufgehen */
const SHOWN = ['x', 'y', 'z', 'dist', 'lat', 'v', 'vx', 'vz', 'pitch', 'roll', 'slip', 'feder', 'nick'];
function remember() {
  for (const c of [P, ...rivals]) {
    const o = (c.old ||= {});
    for (const k of SHOWN) o[k] = c[k];
    o.h = c.h;
  }
}
function renderBetween(dt, t) {
  const cars = [P, ...rivals].filter(c => c.old && c.x != null && Math.hypot(c.x - c.old.x, c.z - c.old.z) < 2),
    now = cars.map(c => {
      const n = { h: c.h },
        o = c.old;
      for (const k of SHOWN) {
        n[k] = c[k];
        if (o[k] != null && c[k] != null) c[k] = lerp(o[k], c[k], t);
      }
      c.h = o.h + wrapA(c.h - o.h) * t;
      return n;
    });
  render(dt);
  cars.forEach((c, i) => Object.assign(c, now[i]));
}
/* Orthografische Sicht der Sonne auf die Umgebung des Spielers. Rastet auf ganze Bildpunkte ein, damit Schatten nicht flimmern */
function sonnenblick(mx, my, mz, r) {
  const d = SUN,
    X = [d[2], 0, -d[0]],
    l = Math.hypot(...X) || 1;
  X[0] /= l;
  X[2] /= l;
  const Y = [d[1] * X[2] - d[2] * X[1], d[2] * X[0] - d[0] * X[2], d[0] * X[1] - d[1] * X[0]],
    s = SMG / (2 * r),
    q = v => v[0] * mx + v[1] * my + v[2] * mz,
    tx = Math.round(q(X) * s) / s,
    ty = Math.round(q(Y) * s) / s,
    tz = q(d),
    k = 1 / r,
    t = 1 / 130;
  return {
    X,
    M: new Float32Array([
      X[0] * k,
      Y[0] * k,
      -d[0] * t,
      0,
      X[1] * k,
      Y[1] * k,
      -d[1] * t,
      0,
      X[2] * k,
      Y[2] * k,
      -d[2] * t,
      0,
      -tx * k,
      -ty * k,
      tz * t,
      1,
    ]),
  };
}
const HALB = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.4985, 1]);
function gemeinsam(p, g) {
  const u = use(p),
    L = g.L;
  gl.uniformMatrix4fv(u.V, false, g.PV);
  gl.uniform3f(u.E, ...g.E);
  gl.uniform3fv(u.SD, SUN);
  gl.uniform3fv(u.SC, L.SC);
  gl.uniform3fv(u.AU, L.AU);
  gl.uniform3fv(u.AH, L.AH);
  gl.uniform3fv(u.AD, L.AD);
  gl.uniform1f(u.X, L.X);
  gl.uniform1f(u.DR, world.DR);
  gl.uniform4f(u.FO, ...L.dunst);
  gl.uniformMatrix4fv(u.SM, false, g.SM);
  gl.uniform4f(u.L, ...g.lampe);
  gl.uniform3f(u.H, ...g.strahl);
  gl.uniform4f(u.SK4, ...world.schattenLage);
  gl.uniform4f(u.WI, g.zeit * 9, g.zeit * 5, L.wolken, g.voll ? 1 : 0);
  gl.uniform3f(u.IR, ...world.himmel.ausgleich);
  gl.uniform1f(u.SP, g.spiegelt ? 1 : 0);
  if (u.PS) {
    gl.uniform4f(u.PS, g.ebene && !g.spiegelt ? 1 : 0, g.meer ? 1 : 0, 1 / VIEW.gW, 1 / VIEW.gH);
    gl.uniform4f(u.PE, ...(g.ebene || [0, 1, 0, 0]));
  }
  if (u.R && !p.str) gl.uniform3fv(u.R, g.R);
  if (u.ZT) gl.uniform1f(u.ZT, g.zeit);
  return u;
}
/* Spiegelebene n·x + d = 0: Welt daran spiegeln und die Nahebene schräg auf die Ebene legen, damit nichts von unten hereinragt */
function spiegelblick(g, V, proj, e) {
  const [a, b, c, d] = e,
    S = [
      1 - 2 * a * a,
      -2 * a * b,
      -2 * a * c,
      0,
      -2 * a * b,
      1 - 2 * b * b,
      -2 * b * c,
      0,
      -2 * a * c,
      -2 * b * c,
      1 - 2 * c * c,
      0,
      -2 * a * d,
      -2 * b * d,
      -2 * c * d,
      1,
    ],
    M = mul(V, S),
    h = 2 * (a * g.E[0] + b * g.E[1] + c * g.E[2] + d),
    E = [g.E[0] - a * h, g.E[1] - b * h, g.E[2] - c * h],
    /* Ebene im Kameraraum: dreht wie jede Normale, der Abstand kommt aus dem gespiegelten Kameraort */
    N = [0, 1, 2].map(r => M[r] * a + M[4 + r] * b + M[8 + r] * c),
    C = [...N, a * E[0] + b * E[1] + c * E[2] + d],
    p = [...proj],
    q = [(Math.sign(C[0]) + p[8]) / p[0], (Math.sign(C[1]) + p[9]) / p[5], -1, (1 + p[10]) / p[14]],
    k = 2 / (C[0] * q[0] + C[1] * q[1] + C[2] * q[2] + C[3] * q[3]);
  p[2] = C[0] * k;
  p[6] = C[1] * k;
  p[10] = C[2] * k + 1;
  p[14] = C[3] * k;
  return { ...g, E, PV: mul(p, M), voll: false, spiegelt: true };
}
/* Nahe Nadelbäume, nach Modell gebündelt */
const wald = new Float32Array(8 * 600);
function nadelwald(g, sicht, F) {
  const [ex, , ez] = g.E,
    nach = {};
  for (const [d, t] of sicht) {
    if (d > 80 + t.r) continue;
    for (const b of t.baeume) {
      const dx = b.x - ex,
        dz = b.z - ez;
      if (dx * dx + dz * dz < 6400 && dx * F[0] + dz * F[2] > -4) (nach[b.name] ||= []).push(b);
    }
  }
  const namen = Object.keys(nach);
  if (!namen.length) return;
  gemeinsam(PR.baum, g);
  lege(mitDeckung('zweig').t, 'A');
  for (const n of namen) {
    const l = nach[n].slice(0, 600);
    l.forEach((b, i) => wald.set([b.x, b.y, b.z, b.h, Math.cos(b.d), Math.sin(b.d), b.hell, b.schnee], i * 8));
    gl.bindBuffer(gl.ARRAY_BUFFER, baumB);
    gl.bufferData(gl.ARRAY_BUFFER, wald.subarray(0, l.length * 8), gl.DYNAMIC_DRAW);
    baumM[n] ||= mesh(baumNetz(...BAUMART[n]));
    drawViele(baumM[n], baumB, l.length);
  }
}
/* Wie viel Aufwand: 0 selbst regeln, 1 alles, 2 sparsam */
const volleEffekte = () => OPT.grafik !== 2 && !(OPT.grafik === 0 && VIEW.schonen);
let WEG = null; /* Blick des letzten Bildes für die Bewegungsunschärfe */
function render(dt) {
  const { gW: W, gH: H } = VIEW,
    T = world.T,
    st = world.st,
    L = st.licht,
    asp = W / H,
    tempo = clamp(P.v / 60, 0, 1);
  let ex, ey, ez, lx, ly, lz;
  const race = G.mode === 'race' && !G.over,
    hood = OPT.cam && race && G.t > -3,
    ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let f = 0.98 + tempo * tempo * 0.24;
  if (race && G.t > -3) {
    cam.f = lerp(cam.f ?? 0.5, P.drift ? 0.72 : 0.5, Math.min(1, dt * 3));
    const vh = P.v > 4 ? Math.atan2(P.vx, P.vz) : P.h,
      th = P.h + clamp(wrapA(vh - P.h), -0.7, 0.7) * cam.f;
    if (cam.init) {
      cam.h = th;
      cam.init = false;
    }
    cam.h += wrapA(th - cam.h) * Math.min(1, dt * 6);
    if (hood) {
      /* Blick über die Motorhaube, federt mit dem Auto mit */
      const pi = (P.pitch || 0) + (P.nick || 0);
      ex = P.x + Math.sin(P.h) * 0.62;
      ez = P.z + Math.cos(P.h) * 0.62;
      ey = P.y + 1.2 + (P.feder || 0) + Math.sin(pi) * 0.6;
      lx = ex + Math.sin(P.h) * 10;
      lz = ez + Math.cos(P.h) * 10;
      ly = ey - 0.95 + Math.sin(pi) * 10;
      f *= 1.06;
    } else {
      const d = 5.5 + tempo * 0.35;
      ex = P.x - Math.sin(cam.h) * d;
      ez = P.z - Math.cos(cam.h) * d;
      cam.y = cam.y0 === G.run ? lerp(cam.y, P.y, Math.min(1, dt * 11)) : P.y;
      cam.y0 = G.run;
      const l = locate(T, ex, ez, P.i);
      ey = Math.max(cam.y + 1.95, l.y + 1.1);
      lx = P.x + Math.sin(cam.h) * 5;
      lz = P.z + Math.cos(cam.h) * 5;
      ly = cam.y + 0.95;
    }
  } else {
    const a =
        P.h +
        (race
          ? 2.7 + (G.t + 4.2) * 0.5
          : G.mode === 'menu'
            ? 2.55 + Math.sin(performance.now() / 5200) * 0.55
            : performance.now() / 2600),
      d = G.mode === 'menu' ? 5.4 : 6.2;
    ex = P.x + Math.sin(a) * d;
    ez = P.z + Math.cos(a) * d;
    const l = locate(T, ex, ez, P.i);
    if (Math.abs(l.lat) > LIM) {
      const p = at(T, l.s, Math.sign(l.lat) * LIM);
      ex = p.x;
      ez = p.z;
    }
    ey = Math.max(P.y, l.y) + 1.15;
    lx = P.x;
    lz = P.z;
    ly = P.y + 0.72;
    f = 0.86;
    if (G.mode === 'menu') {
      const o = 1.35;
      lx += Math.cos(a) * -o;
      lz += Math.sin(a) * o;
    }
  }
  /* Erschütterung: Stöße und bei Tempo ein leichtes Zittern je nach Belag */
  const rau =
      race && !P.air ? tempo * tempo * ({ asphalt: 0.002, eis: 0.002, schnee: 0.006 }[P.surf] ?? 0.011) * (hood ? 0.8 : 1) : 0,
    t0 = performance.now() / 1000,
    sh = ruhig ? 0 : (cam.sh > 0.01 ? (Math.random() - 0.5) * cam.sh : 0) + rau * (Math.sin(t0 * 71) + Math.sin(t0 * 47 + 1));
  ey += sh;
  ly += sh;
  let F = [lx - ex, ly - ey, lz - ez];
  const n = Math.hypot(...F);
  F = F.map(v => v / n);
  const rl = Math.hypot(F[0], F[2]),
    R = [-F[2] / rl, 0, F[0] / rl],
    Up = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]],
    dot = v => -(v[0] * ex + v[1] * ey + v[2] * ez);
  const V = [R[0], Up[0], -F[0], 0, R[1], Up[1], -F[1], 0, R[2], Up[2], -F[2], 0, dot(R), dot(Up), -dot(F), 1],
    fov = asp > 1.9 ? f * 0.9 : f,
    hx = Math.sin(P.h),
    hz = Math.cos(P.h);
  /* Schattenkarte: Mitte ein Stück vor der Kamera */
  const weit = 46,
    mx = ex + (F[0] / rl) * 30,
    mz = ez + (F[2] / rl) * 30,
    sb = sonnenblick(mx, P.y, mz, weit),
    nah = hood ? 0.12 : 0.3,
    proj = persp(fov, asp, nah, 2600),
    voll = volleEffekte(),
    g = {
      nah,
      voll,
      E: [ex, ey, ez],
      R,
      L,
      PV: mul(proj, V),
      SM: mul(HALB, sb.M),
      zeit: t0 % 1000,
      lampe: [P.x + hx * 1.7, P.y + 0.75, P.z + hz * 1.7, st.night ? 1 : 0],
      strahl: [hx * 0.998, Math.sin((P.pitch || 0) - 0.05), hz * 0.998],
    };
  g.PI = kehr(g.PV);
  /* so groß ist ein Meter in einem Meter Abstand, in Bildpunkten */
  g.brenn = H / 2 / Math.tan(fov / 2);
  /* Unschärfe wie bei einer Kamera, deren Verschluss knapp ein Drittel der Bildzeit offen ist. Nicht über Schnitte hinweg */
  g.wisch =
    voll &&
    OPT.wisch &&
    !ruhig &&
    race &&
    WEG &&
    WEG.run === G.run &&
    WEG.hood === hood &&
    dt > 0 &&
    Math.hypot(ex - WEG.E[0], ez - WEG.E[2]) < 5
      ? clamp((0.3 * (1 / 60)) / dt, 0, 1)
      : 0;
  if (g.wisch) g.WEG = mul(WEG.PV, g.PI);
  WEG = { PV: g.PV, E: g.E, run: G.run, hood };
  P.licht = st.night;
  P.brems = P.inp?.brake;
  const wh = P.drift ? -P.drift * P.beta * 1.6 + P.steer * 0.4 : P.steer;
  P.wh = lerp(P.wh ?? 0, wh, Math.min(1, dt * 12));
  const seen = rivals.filter(r => r.x != null && Math.abs(r.dist - P.dist) < 330);
  for (const r of seen) r.licht = st.night;
  const own = CARS.indexOf(P.spec),
    entf = r => Math.hypot(r.x - ex, r.z - ez);
  g.autos = new Float32Array(16).fill(1e5);
  [P, ...seen.sort((a, b) => entf(a) - entf(b)).slice(0, 3)].forEach((c, i) => g.autos.set([c.x, c.y, c.z, c.h], i * 4));
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  {
    const u = use(PR.tief);
    lege(null, 'SH', 'SR');
    gl.bindFramebuffer(gl.FRAMEBUFFER, SMAP.f);
    gl.viewport(0, 0, SMG, SMG);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.uniformMatrix4fv(u.V, false, sb.M);
    gl.uniform3fv(u.R, sb.X);
    lege(world.tafel.t, 'A');
    for (const ta of [0, 1]) {
      gl.uniform1f(u.TA, ta);
      for (const t of world.tiles) {
        if (Math.hypot(t.x - mx, t.z - mz) > weit * 1.35 + 64) continue;
        for (const [m, k] of t.parts) if (k === (ta ? 'tafel' : 'ding')) draw(m);
      }
    }
    gl.uniform1f(u.TA, 0);
    drawCar(carFern[own], P, P.wh);
    for (const r of seen) if (entf(r) < 95) drawCar(carFern[r.car], r, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    lege(SMAP.t, 'SH', 'SR');
  }
  const zz = ziele(W, H),
    B = world.boden;
  lege(world.himmel.env, 'EN');
  lege(world.bergschatten, 'SB');
  /* Autos zuerst: Was sie verdecken, muss der Boden nicht mehr rechnen */
  const autos = (g, haube) => {
    const u = gemeinsam(PR.auto, g);
    gl.uniform3f(u.SK, ...hex(st.dust));
    const auto = (m, tex, maske, c, felge, lack, steer, raeder) => {
      lege(tex, 'A');
      lege(maskeT[maske], 'B');
      gl.uniform3fv(u.BC, lack);
      drawCar(m, c, 0, false);
      if (!raeder) return;
      gl.uniform3fv(u.BC, felge);
      const B = model(c.x, c.y + 0.015, c.z, c.h, c.pitch || 0, 0);
      c.radhub ||= [0, 0, 0, 0];
      gl.uniform4f(u.LI, 0, 0, 0.55, 1);
      let i = 0;
      for (const x of [-0.79, 0.79])
        for (const z of RADZ) draw(wheelM, mul(B, model(x, RADR + c.radhub[i++], z, z > 0 ? -steer * 0.5 : 0, -c.wheel)));
    };
    const c = P.spec.col,
      fein = g.spiegelt ? carFern : carM;
    auto(fein[own], carT[own], own, P, hex(c[3]), hex(c[0]), P.wh, !haube);
    for (const r of seen) {
      const e = entf(r),
        q = RIVAL_COLS[r.tex];
      if (g.spiegelt && e > 90) continue;
      auto((e < 34 ? fein : carFern)[r.car], rivTex(r.car, r.tex), r.car, r, hex(q[3]), hex(q[0]), r.slip * -1.2, e < 170);
    }
  };
  const sicht = [];
  for (const t of world.tiles) {
    const dx = t.x - ex,
      dz = t.z - ez,
      d = Math.hypot(dx, dz);
    if (d < 430 && dx * F[0] + dz * F[2] > -68) sicht.push([d, t]);
  }
  sicht.sort((a, b) => a[0] - b[0]);
  const fernsicht = world.fern.filter(t => (t.x - ex) * F[0] + (t.z - ez) * F[2] > -t.r),
    alle = (p, k, extra, g_ = g, liste = sicht) => {
      const u = gemeinsam(p, g_);
      extra?.(u);
      for (const [, t] of liste) for (const [m, q] of t.parts) if (q === k) draw(m);
      return u;
    },
    unter = u => gl.uniform4fv(u.BX, g.autos),
    boden = (g_, liste) => {
      lege(B[0].t, 'A');
      lege(B[1].t, 'B');
      lege(B[2].t, 'C');
      lege(B[3].t, 'AN');
      lege(B[4].t, 'CN');
      if (!g_.spiegelt)
        for (const s in world.belag) {
          const q = BELAG[s];
          lege(world.belag[s][0].t, 'R');
          lege(world.belag[s][1].t, 'RN');
          alle(PR.strasse, 'w' + s, u => {
            unter(u);
            gl.uniform4f(u.GR, ...st.gr);
            gl.uniform4f(u.RO, ...q.ro);
            gl.uniform4f(u.RP, q.rille, HW, q.hell ?? 1, q.grund || 0);
          });
        }
      alle(PR.boden, 'boden', u => (unter(u), gl.uniform4f(u.GR, ...st.gr)), g_, liste);
      for (const t of fernsicht) for (const [m, k] of t.parts) if (k === 'boden') draw(m);
    },
    bauten = (g_, liste) => {
      lege(dingT, 'A');
      lege(dingN, 'AN');
      alle(PR.ding, 'ding', null, g_, liste);
    },
    bewuchs = (g_, liste) => {
      lege(world.tafel.t, 'A');
      lege(tafelNormalen(st.id), 'AN');
      alle(PR.tafel, 'tafel', null, g_, liste);
      for (const t of g_.spiegelt && !g.meer ? [] : fernsicht) for (const [m, k] of t.parts) if (k === 'tafel') draw(m);
    };
  /* Spiegelbild: am Meer an der Wasserfläche, sonst an der Fahrbahn unter dem Auto, wenn sie nass, vereist oder asphaltiert ist */
  if (voll) {
    const ps = Math.sin(P.steig || 0),
      pc = Math.cos(P.steig || 0),
      blank = [0, 25, 60].some(d => GLATT.has(T.surf[Math.min(T.N - 1, P.i + Math.round(d / T.ds))]));
    if (st.sea != null) {
      g.meer = true;
      g.ebene = [0, 1, 0, -st.sea];
    } else if (blank && !P.air) {
      const n = [-hx * ps, pc, -hz * ps];
      g.ebene = [...n, -(n[0] * P.x + n[1] * (P.y + 0.01) + n[2] * P.z)];
    }
    if (g.ebene) {
      const s = spiegelblick(g, V, proj, g.ebene),
        liste = sicht.filter(q => q[0] < (g.meer ? 430 : 170));
      lege(null, 'PL');
      gl.bindFramebuffer(gl.FRAMEBUFFER, zz.spiegel.f);
      gl.viewport(0, 0, zz.spiegel.w, zz.spiegel.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      autos(s, false);
      bauten(s, liste);
      if (g.meer) boden(s, liste);
      bewuchs(s, liste);
    }
  }
  lege(zz.spiegel.t, 'PL');
  gl.bindFramebuffer(gl.FRAMEBUFFER, zz.multi.f);
  gl.viewport(0, 0, W, H);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  autos(g, hood);
  bauten(g);
  boden(g);
  if (world.wasser) {
    lege(world.wasser.t, 'A');
    alle(PR.wasser, 'wasser');
    for (const t of fernsicht) for (const [m, k] of t.parts) if (k === 'wasser') draw(m);
  }
  /* Himmel nur dort, wo noch nichts steht */
  {
    const u = use(PR.himmel),
      t = Math.tan(fov / 2);
    lege(world.himmel.t, 'A');
    gl.uniform3f(u.R, ...R.map(v => v * t * asp));
    gl.uniform3f(u.U, ...Up.map(v => v * t));
    gl.uniform3f(u.F, ...F);
    gl.uniform1f(u.DR, world.DR);
    gl.uniform3fv(u.SD, world.scheibe);
    gl.uniform3fv(u.SG, L.schein);
    gl.uniform4f(u.FO, ...L.dunst);
    draw(skyM);
  }
  /* Bewuchs: Die Deckung der Blätter bestimmt, wie viele der vier Proben sie füllen */
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  nadelwald(g, sicht, F);
  bewuchs(g);
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  /* Durchscheinendes: Kontaktschatten, Reifenspuren, dann Raumlicht, dann Staub, Flocken, Funken */
  const a = (((render.a ||= []).length = 0), render.a),
    fl = (A, B2, C2, D2, uv, c, al) => {
      const [u0, v0, u1, v1] = uv;
      vtx(a, ...A, u0, v1, c, al);
      vtx(a, ...B2, u1, v1, c, al);
      vtx(a, ...C2, u1, v0, c, al);
      vtx(a, ...A, u0, v1, c, al);
      vtx(a, ...C2, u1, v0, c, al);
      vtx(a, ...D2, u0, v0, c, al);
    },
    weiss = world.belag.schnee,
    mark = weiss ? [0.16, 0.19, 0.24] : [0.05, 0.045, 0.04];
  for (const [m, k, al] of skids)
    for (const i of [0, 1]) {
      const p = m[i],
        q = k[i],
        dx = q[0] - p[0],
        dz = q[2] - p[2],
        l = Math.hypot(dx, dz) || 1,
        ox = (-dz / l) * 0.13,
        oz = (dx / l) * 0.13;
      fl(
        [p[0] - ox, p[1], p[2] - oz],
        [p[0] + ox, p[1], p[2] + oz],
        [q[0] + ox, q[1], q[2] + oz],
        [q[0] - ox, q[1], q[2] - oz],
        FX.spur,
        mark,
        al,
      );
    }
  const flecken = a.length / FL,
    gg = [];
  for (const p of parts) {
    if (p.b === -2) {
      /* Funken und Flammen leuchten selbst */
      board(gg, p.x, p.y - p.g / 2, p.z, p.g, p.g, FX.glanz, p.c, Math.min(1, p.l * 1.6), p.w);
      continue;
    }
    if (p.b < 0) {
      /* direkt vor der Kamera wären es große Klötze */
      if (Math.hypot(p.x - ex, p.z - ez) > 2.6) board(a, p.x, p.y, p.z, p.g, p.g, FX.stein, p.c, 1);
      continue;
    }
    const alt = 1 - p.l,
      z = p.g * (0.55 + alt * 3.4);
    board(
      a,
      p.x,
      p.y - z * 0.32,
      p.z,
      z,
      z * 0.86,
      FX.rauch[p.b],
      p.c,
      p.d * Math.min(1, alt * 14) * p.l ** 1.6,
      p.w + alt * p.w * 0.25,
    );
  }
  luft(a, st, t0, ex, ey, ez, Up);
  gl.enable(gl.BLEND);
  const deck = () => gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
  deck();
  gl.depthMask(false);
  fill(dyn, a, gl.DYNAMIC_DRAW);
  lege(fxT, 'A');
  /* Der Staub-Shader kennt die Tiefe als Bild. Solange die Szene selbst Ziel ist, darf dort nur eine leere liegen */
  lege(null, 'TD');
  const rauch = art => {
    const u = gemeinsam(PR.rauch, g);
    gl.uniform3f(u.UP, ...Up);
    gl.uniform1f(u.G, art);
    gl.uniform4f(u.K, nah, 0.7, 0, 0);
  };
  rauch(2);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(-2, -4);
  draw(dyn, null, 0, flecken);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.disable(gl.BLEND);
  sammle(zz);
  raumlicht(zz, skyM, g, L);
  gl.bindFramebuffer(gl.FRAMEBUFFER, zz.vorn.f);
  gl.enable(gl.BLEND);
  deck();
  lege(fxT, 'A');
  lege(zz.szene.d, 'TD');
  rauch(0);
  draw(dyn, null, flecken);
  /* Leuchten: Bremslicht, nachts auch Scheinwerfer */
  const lampGlow = c => {
    const fx = Math.sin(c.h),
      fz = Math.cos(c.h),
      br = c.brems,
      nachHinten = (ex - c.x) * fx + (ez - c.z) * fz < 0;
    for (const q of [-0.63, 0.63]) {
      const X = c.x - fz * q,
        Z = c.z + fx * q;
      if (nachHinten && (br || st.night)) {
        const s = br ? 0.85 : 0.5;
        board(gg, X - fx * 2.2, c.y + 0.77 - s / 2, Z - fz * 2.2, s, s, FX.glanz, [1, 0.12, 0.06], br ? 0.75 : 0.45);
      }
      if (!nachHinten && st.night)
        board(gg, X + fx * 2.25, c.y + 0.62 - 1.1, Z + fz * 2.25, 2.2, 2.2, FX.glanz, [1, 0.95, 0.82], 0.9);
    }
  };
  if (!hood) lampGlow(P);
  seen.forEach(lampGlow);
  if (gg.length) {
    gl.uniform1f(jetzt.u.G, 1);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
    fill(glow, gg, gl.DYNAMIC_DRAW);
    draw(glow);
  }
  fertig(zz, skyM, g, st);
}
/* Was je nach Etappe in der Luft liegt. Feste Teilchen in einem Würfel, der mit der Kamera wandert */
const GLATT = new Set(['asphalt', 'matsch', 'eis']);
const LUFT = {
  /* n Anzahl, K Kantenlänge, f Fallen je Sekunde, w Wind x/z, g Größe, c Farbe, a Deckung, t taumeln */
  duenental: { n: 90, K: 26, f: 0.15, w: [5, 2.4], g: 0.035, c: [0.86, 0.7, 0.46], a: 0.55, t: 0.5 },
  kueste: { n: 70, K: 24, f: 0.12, w: [0.7, 0.4], g: 0.03, c: [1, 0.86, 0.6], a: 0.6, t: 1.2 },
  bayerwald: { n: 300, K: 22, f: 13, w: [1.6, 0.7], g: 0.018, h: 26, c: [0.62, 0.68, 0.74], a: 0.42, t: 0 },
  alpenpass: { n: 46, K: 28, f: 0.9, w: [1.5, 0.8], g: 0.11, c: [0.75, 0.32, 0.05], a: 1, t: 2.2, blatt: 1 },
  polarnacht: { n: 260, K: 26, f: 2, w: [1.6, 0.9], g: 0.08, c: [0.9, 0.95, 1], a: 0.95, t: 0.3 },
};
function luft(a, st, t, ex, ey, ez) {
  const q = LUFT[st.id],
    { n, K } = q;
  for (let i = 0; i < n; i++) {
    const s = q.t * Math.sin(t * (1.1 + hash(i, 6)) + i),
      px = ex + mod(hash(i, 1) * K + t * q.w[0] + s - ex, K) - K / 2,
      pz = ez + mod(hash(i, 2) * K + t * q.w[1] + s * 0.6 - ez, K) - K / 2,
      py = ey + mod(hash(i, 3) * 14 - t * q.f * (0.8 + hash(i, 4) * 0.5) - ey, 14) - 7,
      g = q.g * (0.7 + hash(i, 5) * 0.7);
    if (Math.hypot(px - ex, pz - ez) < 1.6) continue;
    if (q.blatt) {
      /* Herbstlaub dreht sich und zeigt mal die breite, mal die schmale Seite */
      const c = hash(i, 7) < 0.5 ? q.c : [0.72, 0.5, 0.08];
      board(a, px, py, pz, g, g * (0.25 + 0.75 * Math.abs(Math.sin(t * 3 + i))), FX.stein, c, q.a, t * 2 + i);
    } else board(a, px, py, pz, g, g * (q.h || 1), q.h ? FX.voll : FX.glanz, q.c, q.a);
  }
}
