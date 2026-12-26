'use strict';
/* ---------- Bild aufbauen ---------- */
let carM = [],
  carFern = [],
  maskeT = [],
  wheelM,
  carT = [],
  rivT = [],
  dingT,
  fxT,
  dyn,
  glow,
  skyM;
function assets() {
  initGL();
  carM = [carMesh(0), carMesh(1)];
  carFern = [carMesh(0, 0), carMesh(1, 0)];
  maskeT = [carMaske(0), carMaske(1)];
  wheelM = wheelMesh();
  carT = CARS.map((c, i) => carTex({ hatch: i }, c.col, c.nr, 1.5));
  rivT = [[], []];
  fxT = texture(effekte(), 1, true);
  dingT = texture(dingeBild(), 1, true);
  /* mit echtem Holz und Stein neu malen, sobald die Fotos da sind */
  Promise.all([noch('holz.png'), noch('fels.png')])
    .then(i => gl.isTexture(dingT) && texture(dingeBild(...i), 1, true, dingT))
    .catch(() => {});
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
  if (u.R && !p.str) gl.uniform3fv(u.R, g.R);
  if (u.ZT) gl.uniform1f(u.ZT, g.zeit);
  return u;
}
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
    g = {
      E: [ex, ey, ez],
      R,
      L,
      PV: mul(persp(fov, asp, hood ? 0.12 : 0.3, 2600), V),
      SM: mul(HALB, sb.M),
      zeit: t0 % 1000,
      lampe: [P.x + hx * 1.7, P.y + 0.75, P.z + hz * 1.7, st.night ? 1 : 0],
      strahl: [hx * 0.998, Math.sin((P.pitch || 0) - 0.05), hz * 0.998],
    };
  P.licht = st.night;
  P.brems = P.inp?.brake;
  const wh = P.drift ? -P.drift * P.beta * 1.6 + P.steer * 0.4 : P.steer;
  P.wh = lerp(P.wh ?? 0, wh, Math.min(1, dt * 12));
  const seen = rivals.filter(r => r.x != null && Math.abs(r.dist - P.dist) < 330);
  for (const r of seen) r.licht = st.night;
  const own = CARS.indexOf(P.spec),
    entf = r => Math.hypot(r.x - ex, r.z - ez);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  {
    const u = use(PR.tief);
    gl.activeTexture(gl.TEXTURE0 + PLATZ.SH);
    gl.bindTexture(gl.TEXTURE_2D, null);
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
    gl.activeTexture(gl.TEXTURE0 + PLATZ.SH);
    gl.bindTexture(gl.TEXTURE_2D, SMAP.t);
  }
  const zz = ziele(W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, zz.szene.f);
  gl.viewport(0, 0, W, H);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  lege(world.himmel.env, 'EN');
  /* Autos zuerst: Was sie verdecken, muss der Boden nicht mehr rechnen */
  {
    const u = gemeinsam(PR.auto, g);
    gl.uniform3f(u.SK, ...hex(st.dust));
    const auto = (m, tex, maske, c, felge, lack, steer, raeder) => {
      lege(tex, 'A');
      lege(maskeT[maske], 'B');
      gl.uniform3fv(u.BC, lack);
      if (raeder) {
        drawCar(m, c, 0, false);
        gl.uniform3fv(u.BC, felge);
        const B = model(c.x, c.y + 0.015, c.z, c.h, c.pitch || 0, 0);
        c.radhub ||= [0, 0, 0, 0];
        gl.uniform4f(u.LI, 0, 0, 0.55, 1);
        let i = 0;
        for (const x of [-0.79, 0.79])
          for (const z of RADZ) draw(wheelM, mul(B, model(x, RADR + c.radhub[i++], z, z > 0 ? -steer * 0.5 : 0, -c.wheel)));
      } else drawCar(m, c, 0, false);
    };
    const c = P.spec.col;
    auto(carM[own], carT[own], own, P, hex(c[3]), hex(c[0]), P.wh, !hood);
    for (const r of seen) {
      const e = entf(r),
        q = RIVAL_COLS[r.tex];
      auto((e < 34 ? carM : carFern)[r.car], rivTex(r.car, r.tex), r.car, r, hex(q[3]), hex(q[0]), r.slip * -1.2, e < 170);
    }
  }
  const sicht = [];
  for (const t of world.tiles) {
    const dx = t.x - ex,
      dz = t.z - ez,
      d = Math.hypot(dx, dz);
    if (d < 430 && dx * F[0] + dz * F[2] > -68) sicht.push([d, t]);
  }
  sicht.sort((a, b) => a[0] - b[0]);
  const fernsicht = world.fern.filter(t => (t.x - ex) * F[0] + (t.z - ez) * F[2] > -t.r),
    alle = (p, k, extra) => {
      const u = gemeinsam(p, g);
      extra?.(u);
      for (const [, t] of sicht) for (const [m, q] of t.parts) if (q === k) draw(m);
      return u;
    },
    B = world.boden;
  /* Gebautes, Fahrbahn, Boden, Wasser */
  lege(dingT, 'A');
  alle(PR.ding, 'ding');
  lege(B[0].t, 'A');
  lege(B[1].t, 'B');
  lege(B[2].t, 'C');
  lege(B[3].t, 'AN');
  lege(B[4].t, 'CN');
  for (const s in world.belag) {
    const q = BELAG[s];
    lege(world.belag[s][0].t, 'R');
    lege(world.belag[s][1].t, 'RN');
    alle(PR.strasse, 'w' + s, u => {
      gl.uniform4f(u.GR, ...st.gr);
      gl.uniform4f(u.RO, ...q.ro);
      gl.uniform4f(u.RP, q.rille, HW, 0, 0);
    });
  }
  alle(PR.boden, 'boden', u => gl.uniform4f(u.GR, ...st.gr));
  for (const t of fernsicht) for (const [m, k] of t.parts) if (k === 'boden') draw(m);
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
  /* Bewuchs */
  lege(world.tafel.t, 'A');
  lege(tafelNormalen(st.id), 'AN');
  alle(PR.tafel, 'tafel');
  for (const t of fernsicht) for (const [m, k] of t.parts) if (k === 'tafel') draw(m);
  /* Durchscheinendes: Kontaktschatten, Reifenspuren, Staub, Flocken */
  const a = (((render.a ||= []).length = 0), render.a),
    blk = [0, 0, 0],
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
  const shadow = c => {
    const y = at(T, c.dist ?? 0).y + edgeY(c.lat) + 0.03,
      hoch = clamp(1 - (c.y - y) * 0.6, 0.1, 1),
      sx = Math.sin(c.h),
      cz = Math.cos(c.h),
      pt = Math.sin(c.pitch || 0),
      Q = (x, z) => [c.x + cz * x + sx * z, y + pt * z, c.z - sx * x + cz * z];
    fl(Q(1.22, -2.55), Q(-1.22, -2.55), Q(-1.22, 2.55), Q(1.22, 2.55), FX.schatten, blk, 0.72 * hoch);
  };
  shadow(P);
  for (const r of seen) if (entf(r) < 150) shadow(r);
  const spuren = a.length / FL;
  for (const p of parts) {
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
  if (st.night) {
    /* Schneefall: feste Flocken in einem Würfel, der mit der Kamera wandert */
    const t = t0,
      K = 26;
    for (let i = 0; i < 260; i++) {
      const px = ex + mod(hash(i, 1) * K + t * 1.6 + Math.sin(t + i) * 0.3 - ex, K) - K / 2,
        pz = ez + mod(hash(i, 2) * K + t * 0.9 - ez, K) - K / 2,
        py = ey + mod(hash(i, 3) * 14 - t * (1.8 + hash(i, 4)) - ey, 14) - 7,
        s = 0.05 + hash(i, 5) * 0.06;
      if (Math.hypot(px - ex, pz - ez) > 1.6) board(a, px, py, pz, s, s, FX.glanz, [0.9, 0.95, 1], 0.95);
    }
  }
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  fill(dyn, a, gl.DYNAMIC_DRAW);
  lege(fxT, 'A');
  const ur = gemeinsam(PR.rauch, g);
  gl.uniform3f(ur.UP, ...Up);
  gl.uniform1f(ur.G, 0);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(-2, -4);
  draw(dyn);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  /* Leuchten: Bremslicht, nachts auch Scheinwerfer */
  const gg = [];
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
    gl.uniform1f(ur.G, 1);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
    fill(glow, gg, gl.DYNAMIC_DRAW);
    draw(glow);
  }
  fertig(zz, skyM, hood ? 0.12 : 0.3, st.night);
}
