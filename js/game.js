'use strict';
/* ---------- Spielzustand und Physik ---------- */
const G = { mode: 'menu', kind: 'cup', stage: 0, start: 15, t: 0, paused: false, cup: [] };
const DT = 1 / 120;
function newCar(T, dist, lat, spec) {
  const p = at(T, dist, lat);
  return {
    spec,
    x: p.x,
    z: p.z,
    y: p.y,
    h: p.h,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw: 0,
    i: p.i,
    s: dist,
    dist,
    lat,
    air: false,
    slide: 0,
    steer: 0,
    v: 0,
    slip: 0,
    wheel: 0,
    pitch: 0,
    roll: 0,
    surf: 'schotter',
    stuck: 0,
    k: 0,
    hit: 0,
  };
}
function stepCar(T, c, inp, dt) {
  const sp = c.spec,
    fx = Math.sin(c.h),
    fz = Math.cos(c.h),
    rx = -fz,
    rz = fx;
  let vF = c.vx * fx + c.vz * fz,
    vL = c.vx * rx + c.vz * rz;
  const off = Math.abs(c.lat) > HW + 0.3,
    sf = SURF[off ? 'rand' : c.surf],
    av = Math.abs(vF);
  c.steer = inp.steer;
  c.k += (inp.steer - c.k) * Math.min(1, dt * 9);
  if (!c.air) {
    const vm = sp.vmax * sf.v;
    if (inp.gas) vF += inp.gas * sp.acc * (vF < vm ? 1 - Math.max(vF, 0) / (vm * 1.08) : -0.6) * dt;
    else if (!inp.brake || vF > 0.8) vF -= clamp(vF, -1, 1) * 2.2 * dt + vF * 0.05 * dt;
    if (vF > vm) vF -= (vF - vm) * 1.4 * dt;
    if (inp.brake) {
      if (vF > 0.8) vF -= 19 * dt;
      else if (!inp.gas) vF = Math.max(vF - 9 * dt, -11); /* aus dem Stand: rückwärts */
    }
    /* kurz anbremsen und einlenken löst den Drift aus */
    if (inp.brake > 0.3 && Math.abs(inp.steer) > 0.25 && vF > 11) c.slide = 0.8;
    c.slide = Math.max(0, c.slide - dt);
    const sl = c.slide > 0,
      Y = ((2.05 * sp.turn) / (1 + av / 33)) * (sl ? 1.32 : 1) * (inp.gas ? 1 : 1.06);
    c.yaw += (c.k * Y * clamp(vF / 6, -1, 1) - c.yaw) * Math.min(1, dt * 7.5);
    const grip = sf.grip * sp.grip * (sl ? 0.6 : 1),
      d = vL * (1 - Math.exp(-grip * dt));
    vL -= d;
    if (av > 3) vF += Math.sign(vF) * Math.min(Math.abs(vL * d) / av, Math.abs(d)) * 0.92;
    vF -= Math.sign(vF) * Math.abs(vL) * 0.16 * dt;
  } else c.yaw += (c.k * 0.5 - c.yaw) * Math.min(1, dt * 1.5);
  c.vx = fx * vF + rx * vL;
  c.vz = fz * vF + rz * vL;
  c.h -= c.yaw * dt;
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.v = vF;
  c.slip = vL;
  c.wheel += (vF * dt) / 0.33;
  /* Bande */
  let L = locate(T, c.x, c.z, c.i);
  c.hit = Math.max(0, c.hit - dt);
  if (Math.abs(L.lat) > LIM) {
    const q = Math.sign(L.lat),
      ox = -Math.cos(L.h) * q,
      oz = Math.sin(L.h) * q,
      o = Math.abs(L.lat) - LIM,
      vo = c.vx * ox + c.vz * oz;
    c.x -= ox * o;
    c.z -= oz * o;
    if (vo > 0) {
      c.vx -= ox * vo * 1.25;
      c.vz -= oz * vo * 1.25;
      const f = 1 - Math.min(0.35, vo * 0.022) * (c.hit ? 0.15 : 1);
      c.vx *= f;
      c.vz *= f;
      const al = wrapA(L.h - c.h);
      if (Math.abs(al) < 1.6) c.h += al * Math.min(1, dt * 14);
      if (vo > 3 && !c.hit) {
        c.hit = 0.3;
        c.bump = vo;
      }
    }
    L = locate(T, c.x, c.z, L.i);
  }
  /* Strecke endet an beiden Seiten: dort anhalten statt ins Leere fahren */
  if ((L.s < 3 && c.v < 0) || (L.s > T.L - 6 && c.v > 0)) c.vx = c.vz = 0;
  c.dist = c.s = L.s;
  c.i = L.i;
  c.lat = L.lat;
  c.surf = L.surf;
  c.th = L.h;
  /* Höhe, Sprünge */
  const gy = L.y + edgeY(L.lat),
    slope = ((at(T, L.s + 2).y - at(T, L.s - 2).y) / 4) * Math.cos(wrapA(c.h - L.h));
  if (c.air) {
    c.vy -= 17 * dt;
    c.y += c.vy * dt;
    if (c.y <= gy) {
      c.y = gy;
      c.air = false;
      c.land = -c.vy;
    }
  } else {
    const vy = slope * vF;
    if (vy < c.vy - 17 * dt * 1.6 && c.vy > 2.2 && vF > 18) {
      c.air = true;
      c.y += c.vy * dt;
    } else {
      c.vy = vy;
      c.y = gy;
    }
  }
  const tp = c.air
    ? clamp(c.vy * 0.02, -0.2, 0.2)
    : Math.atan(slope) + (inp.gas && vF < 40 ? 0.02 : 0) - (inp.brake && vF > 3 ? 0.04 : 0);
  c.pitch += (tp - c.pitch) * Math.min(1, dt * 9);
  c.roll += (clamp(-c.yaw * av * 0.0022, -0.09, 0.09) - c.roll) * Math.min(1, dt * 8);
  if (inp.gas && av < 1.5) c.stuck += dt;
  else c.stuck = 0;
  if (c.stuck > 1.6 || Math.abs(L.lat) > LIM + 8) reset(T, c);
}
function reset(T, c) {
  const p = at(T, c.s, 0);
  c.x = p.x;
  c.z = p.z;
  c.y = p.y;
  c.h = p.h;
  c.vx = Math.sin(p.h) * 8;
  c.vz = Math.cos(p.h) * 8;
  c.yaw = c.stuck = 0;
  c.lat = 0;
  c.i = p.i;
  c.air = false;
}
/* Fahrer für Vorführung, Zieleinlauf und automatische Tests */
function autopilot(T, c) {
  const a = Math.max(c.v, 5),
    p = at(T, c.s + 7 + a * 0.42, clamp(at(T, c.s + a * 0.8).k * 60, -2.5, 2.5)),
    e = wrapA(c.h - Math.atan2(p.x - c.x, p.z - c.z)),
    va = Math.min(at(T, c.s + a * 0.3).v, at(T, c.s + a * 0.75).v * 1.05);
  return { steer: clamp(e * 2.6 - c.yaw * 0.12, -1, 1), gas: c.v < va ? 1 : 0, brake: c.v > va + 4 ? 1 : 0 };
}

let P,
  rivals = [],
  parts = [],
  skids = [],
  cam = { x: 0, y: 0, z: 0, h: 0, sh: 0 },
  msg = null,
  note = null;
const say2 = (t, col = '#ffe27a', d = 2, k = 3) => {
  msg = { t, col, d, k };
};
function startRace(si, kind, startPos) {
  buildWorld(si);
  const T = world.T,
    lv = LEVEL[OPT.level];
  Object.assign(G, {
    mode: 'race',
    kind,
    stage: si,
    start: startPos,
    t: -4.2,
    paused: false,
    cp: 0,
    over: 0,
    beep: 4,
    pos: startPos,
    total: 0,
    wrong: 0,
    demo: false,
  });
  P = newCar(T, T.start - 26, 2, CARS[OPT.car]);
  G.old = store.get('zeiten', {})[STAGES[si].id];
  G.tl = T.ref[0] * lv.time + 8;
  const n = kind === 'cup' ? Math.min(startPos - 1, [4, 3, 3, 3, 6][si]) : 0;
  rivals = [];
  for (let i = 0; i < n; i++)
    rivals.push({
      dist: T.start - 17 + i * (n > 4 ? 32 : 40) + i * i * 4,
      lat: i % 2 ? 2 : -2,
      lt: i % 2 ? 2 : -2,
      v: 0,
      pace: lv.pace * (0.9 + (0.09 * i) / Math.max(1, n - 1)),
      car: i % 2,
      tex: i % RIVAL_COLS.length,
      ahead: true,
      wheel: 0,
      slip: 0,
    });
  parts = [];
  skids = [];
  msg = note = null;
  G.nl = -1;
  cam.init = true;
  show(null);
  audioInit();
  music(STAGES[si].tune);
  IN.zero = 0;
  if (tiltOn()) {
    const a = tiltAngle();
    if (Math.abs(a) < 12) IN.zero = a;
  }
}
function menuScene() {
  const si = G.stage;
  buildWorld(si);
  G.mode = 'menu';
  G.demo = true;
  G.paused = false;
  G.t = 0;
  driveSound(null);
  P = newCar(world.T, world.T.start + 25, 0, CARS[OPT.car]);
  P.vx = Math.sin(P.h) * 25;
  P.vz = Math.cos(P.h) * 25;
  rivals = [];
  parts = [];
  skids = [];
  msg = note = null;
  cam.init = true;
  music('menu', 0.85);
}
/* Jedes Auto besteht für Rempler aus zwei Kreisen, vorn und hinten. So hält der Abstand Stoßstange an Stoßstange
   und die Kamera auf der Motorhaube taucht nicht ins Heck des Gegners ein. Liefert die tiefste Überschneidung */
const BODY = 1.1,
  GAP = 2;
function contact(a, b) {
  let hit = null;
  for (const p of [-BODY, BODY])
    for (const q of [-BODY, BODY]) {
      const dx = a.x + Math.sin(a.h) * p - b.x - Math.sin(b.h) * q,
        dz = a.z + Math.cos(a.h) * p - b.z - Math.cos(b.h) * q,
        d = Math.hypot(dx, dz);
      if (d < GAP && d > 0.01 && (!hit || GAP - d > hit.o)) hit = { nx: dx / d, nz: dz / d, o: GAP - d };
    }
  return hit;
}
function moveRivals(T, dt) {
  for (const r of rivals) {
    const p = at(T, r.dist),
      go = G.t > 0 || G.over,
      gap = r.dist - P.dist,
      near = Math.abs(gap) < 14;
    let v = go ? Math.min(p.v * r.pace, Math.max(0, T.L - 25 - r.dist) * 0.5) : 0;
    if (gap > 130) v *= 0.93;
    if (gap < -60) v *= 1.04;
    if (!near && Math.random() < dt * 0.25) r.lt = (Math.random() - 0.5) * 6;
    const line = clamp(p.k * 80, -2.6, 2.6),
      want = clamp(
        near && gap < 0 && Math.abs(P.lat - r.lat) < 2 ? P.lat + (P.lat > 0 ? -2.4 : 2.4) : r.lt * 0.6 + line,
        -3.8,
        3.8,
      );
    r.lat += clamp(want - r.lat, -dt * 2.6, dt * 2.6) * (r.v > 3 ? 1 : 0);
    r.v += clamp(v - r.v, -20 * dt, 10.5 * dt);
    r.dist += r.v * dt;
    r.wheel += (r.v * dt) / 0.33;
    r.slip += (clamp(p.k * r.v * 0.55, -0.5, 0.5) - r.slip) * Math.min(1, dt * 4);
    const q = at(T, r.dist, r.lat);
    r.x = q.x;
    r.z = q.z;
    r.y = q.y;
    r.h = q.h - r.slip;
    r.pitch = Math.atan((at(T, r.dist + 2).y - at(T, r.dist - 2).y) / 4);
    r.i = q.i;
    /* Rempler */
    const c = Math.abs(P.y - r.y) < 1.4 && Math.hypot(P.x - r.x, P.z - r.z) < 4.4 ? contact(P, r) : null;
    if (c) {
      const { nx, nz, o } = c;
      P.x += nx * o;
      P.z += nz * o;
      const rv = (P.vx - Math.sin(r.h) * r.v) * nx + (P.vz - Math.cos(r.h) * r.v) * nz;
      if (rv < 0) {
        P.vx -= nx * rv * 0.8;
        P.vz -= nz * rv * 0.8;
        r.v = Math.max(0, r.v - rv * 0.25 * Math.sign(gap || 1));
        if (rv < -2 && !P.hit) {
          P.hit = 0.3;
          P.bump = -rv;
        }
      }
      r.lat = clamp(r.lat + (P.lat > r.lat ? -o : o) * 0.4, -5, 5);
    }
    const ahead = r.dist > P.dist;
    if (r.ahead && !ahead && !G.over && G.t > 1) {
      SFX.pass();
      say2('Überholt!', '#9be36b', 1, 1);
    }
    if (!r.ahead && ahead && !G.over && G.t > 1) SFX.lost();
    r.ahead = ahead;
  }
}
function tick(dt) {
  const T = world.T;
  G.t += dt;
  if (G.mode === 'menu' && P.s > T.goal) menuScene();
  const run = G.mode === 'race' && !G.over && !G.demo;
  if (G.mode === 'race') {
    if (G.t < 0) {
      const n = Math.ceil(-G.t);
      if (n < G.beep && n <= 3) {
        G.beep = n;
        SFX.beep(0);
      }
    } else if (G.beep) {
      G.beep = 0;
      SFX.beep(1);
      say2('Los!', '#9be36b', 1, 5);
    }
  }
  const inp = run
    ? G.t < 0
      ? { steer: IN.steer, gas: 0, brake: 1 }
      : window.__auto
        ? typeof window.__auto === 'function'
          ? window.__auto(autopilot, T, P)
          : autopilot(T, P)
        : IN
    : G.over
      ? { ...autopilot(T, P), gas: 0, brake: P.v > 1 && (G.over === 2 || P.s > T.goal + 70) ? 1 : 0 }
      : autopilot(T, P);
  if (G.mode === 'race' && G.t < 0) {
    P.vx = P.vz = 0;
    P.i = locate(T, P.x, P.z, P.i).i;
  } else {
    const pg = P.pg;
    stepCar(T, P, inp, dt);
    if (pg && !inp.gas && P.v > 18 && run) SFX.turbo();
    P.pg = inp.gas;
    if (P.air && !P.wasAir && run) SFX.jump();
    P.wasAir = P.air;
  }
  P.inp = inp;
  moveRivals(T, dt);
  if (P.bump) {
    if (G.mode === 'race') SFX.bump(P.bump);
    cam.sh = Math.min(0.5, P.bump * 0.04);
    if (navigator.vibrate && run)
      try {
        navigator.vibrate(30);
      } catch {}
    P.bump = 0;
  }
  if (P.land > 3) {
    if (G.mode === 'race') SFX.land(P.land);
    cam.sh = Math.min(0.4, P.land * 0.04);
    dust(P, 10);
  }
  P.land = 0;
  /* Staub und Spuren */
  const q = Math.abs(P.slip);
  if (!P.air && P.v > 6) {
    P.dd = (P.dd || 0) + dt * (P.surf === 'asphalt' && Math.abs(P.lat) < HW ? (q > 5 ? 14 : 0) : 12 + q * 4);
    while (P.dd > 1) {
      P.dd--;
      dust(P, 1);
    }
    if (q > 2.6 || (inp.brake && P.v > 9)) {
      P.sk = (P.sk || 0) + P.v * dt;
      if (P.sk > 0.7) {
        P.sk = 0;
        const fx = Math.sin(P.h),
          fz = Math.cos(P.h);
        const cur = [-0.7, 0.7].map(o => [P.x - fx * 1.28 - fz * o, P.y + 0.035, P.z - fz * 1.28 + fx * o]);
        if (P.lastSk && P.skN === G.t0) skids.push([P.lastSk, cur]);
        P.lastSk = cur;
        P.skN = G.t0;
        if (skids.length > 130) skids.shift();
      }
    } else P.lastSk = null;
  } else P.lastSk = null;
  for (const r of rivals) if (r.v > 8 && Math.abs(r.dist - P.dist) < 120 && Math.random() < dt * 16) dust(r, 1);
  parts = parts.filter(p => (p.l -= dt * p.f) > 0);
  for (const p of parts) {
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;
  }
  if (msg && (msg.d -= dt) < 0) msg = null;
  if (note && (note.d -= dt) < 0) note = null;
  cam.sh *= 1 - dt * 6;
  if (!run || G.t < 0) return;
  /* Zeit, Checkpoints, Position */
  G.total += dt;
  if (G.kind === 'cup') {
    const o = Math.ceil(G.tl);
    G.tl -= dt;
    if (o <= 10 && Math.ceil(G.tl) < o) SFX.low();
    if (G.tl <= 0) {
      G.tl = 0;
      return finish(false);
    }
  }
  G.pos = G.start - rivals.length + rivals.filter(r => r.ahead).length;
  if (P.s >= T.goal) return finish(true);
  if (P.s >= T.cps[G.cp]) {
    G.cp++;
    const last = G.cp === T.cps.length;
    if (G.kind === 'cup') {
      G.tl += T.ref[G.cp] * LEVEL[OPT.level].time;
      G.ext = 2;
    }
    say2(last ? 'Letzter Abschnitt' : G.kind === 'cup' ? 'Zeit verlängert' : 'Checkpoint', '#ffe27a', 2, 2);
    if (last) musicHurry();
    SFX[last ? 'lap' : 'check']();
  }
  G.ext = Math.max(0, (G.ext || 0) - dt);
  for (let k = 0; k < T.notes.length; k++) {
    const n = T.notes[k],
      d = n.i * T.ds - P.s;
    if (k !== G.nl && d < 24 + P.v * 1.5 && d > 5) {
      G.nl = k;
      note = { n, d: 2.8 };
      say(n.txt);
    }
  }
  G.wrong = Math.cos(P.h - P.th) < -0.2 && P.v > 2 ? G.wrong + dt : 0;
}
/* Zustand des Autos für die Fahrgeräusche */
function soundState(dt) {
  const run = G.t >= 0,
    v = Math.abs(P.v);
  /* Hochschalten erst oberhalb, Zurückschalten erst deutlich unterhalb der Schwelle, sonst flattert das Getriebe */
  let g = G.gear || 1;
  while (g < 5 && v > GEARS[g]) g++;
  while (g > 1 && v < GEARS[g - 1] - 2.5) g--;
  G.gear = g;
  const lo = GEARS[g - 1],
    hi = g === 5 ? 58 : GEARS[g],
    want = run ? clamp((g === 1 ? 0.15 : 0.42) + ((v - lo) / (hi - lo)) * (g === 1 ? 0.83 : 0.56), 0.1, 1) : IN.gas ? 0.75 : 0.12;
  G.rpm = lerp(G.rpm || 0, want, Math.min(1, dt * 12));
  let near = null;
  for (const r of rivals) if (r.x != null && (!near || Math.abs(r.dist - P.dist) < Math.abs(near.dist - P.dist))) near = r;
  const d = near ? Math.hypot(near.x - P.x, near.z - P.z) : 99,
    side = near ? (-(near.x - P.x) * Math.cos(P.h) + (near.z - P.z) * Math.sin(P.h)) / Math.max(d, 4) : 0;
  let crowd = 0;
  for (const s of world.crowd) crowd = Math.max(crowd, 1 - Math.abs(s - P.s) / 45);
  return {
    dt,
    gear: g,
    rpm: G.rpm,
    gas: run ? P.inp.gas : IN.gas,
    slip: Math.abs(P.slip),
    surf: P.air || !run ? '' : Math.abs(P.lat) > HW ? 'rand' : P.surf,
    speed: v,
    wall: Math.abs(P.lat) > LIM - 0.15 && v > 4,
    crowd,
    rival:
      d < 45
        ? {
            near: (1 - d / 45) ** 1.5,
            rate: 0.75 + (near.v / 50) * 1.15 + clamp((P.v - near.v) * Math.sign(near.dist - P.dist) * 0.006, -0.1, 0.1),
            pan: clamp(side, -1, 1),
          }
        : null,
  };
}
function finish(ok) {
  G.over = ok ? 1 : 2;
  G.overT = 0;
  const s = G.stage;
  driveSound(null);
  music(null);
  note = null;
  if (ok) {
    SFX.win();
    say2('Ziel!', '#9be36b', 2.4, 5);
    const b = store.get('zeiten', {}),
      k = STAGES[s].id,
      old = b[k];
    G.rec = !old || G.total < old;
    if (G.rec) {
      b[k] = G.total;
      store.set('zeiten', b);
    }
    if (G.kind === 'cup') G.cup[s] = { pos: G.pos, t: G.total };
  } else {
    SFX.lose();
    say2('Zeit ist um', '#ff6b4a', 3, 4);
  }
  const id = G.run;
  setTimeout(() => {
    if (G.run === id && G.over) resultScreen(ok);
  }, 2600);
}
function dust(c, n) {
  const a = STAGES[world.si],
    off = Math.abs(c.lat) > HW,
    k = world.T.surf[c.i],
    col = k === 'asphalt' && !off ? [0.86, 0.86, 0.9] : k === 'matsch' ? [0.42, 0.32, 0.24] : a.dust,
    fx = Math.sin(c.h),
    fz = Math.cos(c.h);
  for (let i = 0; i < n; i++) {
    const o = Math.random() < 0.5 ? -0.7 : 0.7;
    parts.push({
      x: c.x - fx * 1.7 - fz * o,
      z: c.z - fz * 1.7 + fx * o,
      y: c.y + 0.1,
      vx: (Math.random() - 0.5) * 2.4 + fx * c.v * 0.2,
      vz: (Math.random() - 0.5) * 2.4 + fz * c.v * 0.2,
      vy: 0.7 + Math.random() * 1.3,
      l: 1,
      f: 1.3 + Math.random() * 0.8,
      c: col,
    });
  }
  if (parts.length > 140) parts.splice(0, parts.length - 140);
}

/* ---------- Zeichnen ---------- */
let carM,
  wheelM,
  carT = [],
  rivT = [],
  dyn,
  skyM,
  groundT;
function assets() {
  initGL();
  makeAtlas();
  TEX.atlas = texture(atlas, false);
  carM = [carMesh(0), carMesh(1)];
  wheelM = wheelMesh();
  carT = CARS.map((c, i) => carTex({ hatch: i }, c.col, c.nr));
  rivT = [0, 1].map(h => RIVAL_COLS.map((c, i) => carTex({ hatch: h }, c, i + 1)));
  dyn = mesh();
  skyM = mesh();
  const R = rng(5);
  TEX.ground = texture(
    noiseTex(64, () => {
      let l = 236 + (R() - 0.5) * 46;
      if (R() < 0.05) l *= 0.76;
      if (R() < 0.04) l *= 1.2;
      l = Math.min(255, l);
      return [l, l, l];
    }),
    true,
    true,
  );
  TEX.water = [0, 1].map(q =>
    texture(
      noiseTex(64, (i, j) => {
        const w =
          Math.sin((i + q * 5) * 0.39 + Math.sin((j * TAU) / 32 + q) * 2.2) +
          Math.sin(((j + q * 9) * TAU) / 16 + Math.sin((i * TAU) / 64) * 2);
        return w > 1.55 ? [196, 236, 240] : w > 0.7 ? [66, 158, 196] : w > -0.8 ? [44, 132, 180] : [34, 112, 164];
      }),
      true,
      true,
    ),
  );
}
function drawCar(m, tex, c, steer) {
  const M = model(c.x, c.y + 0.02, c.z, c.h, c.pitch || 0, c.roll || 0);
  draw(m, tex, M);
  for (const x of [-0.8, 0.8])
    for (const z of [1.3, -1.28]) draw(wheelM, tex, mul(M, model(x, 0.33, z, z > 0 ? -steer * 0.45 : 0, -c.wheel)));
}
function render(dt) {
  const { W, H } = VIEW,
    T = world.T,
    asp = W / H,
    f = 1.02 + clamp(P.v / 60, 0, 1) * 0.16;
  gl.viewport(0, 0, W, H);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);
  let ex, ey, ez, lx, ly, lz;
  const race = G.mode === 'race' && !G.over;
  if ((race && G.t > -3) || (race && cam.init && false)) {
    const vh = P.v > 4 ? Math.atan2(P.vx, P.vz) : P.h,
      th = P.h + clamp(wrapA(vh - P.h), -0.6, 0.6) * 0.5;
    if (cam.init) {
      cam.h = th;
      cam.init = false;
    }
    cam.h += wrapA(th - cam.h) * Math.min(1, dt * 6);
    if (OPT.cam) {
      ex = P.x + Math.sin(P.h) * 0.5;
      ez = P.z + Math.cos(P.h) * 0.5;
      ey = P.y + 1.28;
      lx = ex + Math.sin(P.h) * 10;
      lz = ez + Math.cos(P.h) * 10;
      ly = ey - 0.5 + Math.sin(P.pitch) * 10;
    } else {
      const d = 6.1 - clamp(P.v / 60, 0, 1) * 0.5;
      ex = P.x - Math.sin(cam.h) * d;
      ez = P.z - Math.cos(cam.h) * d;
      cam.y = cam.y0 === G.run ? lerp(cam.y, P.y, Math.min(1, dt * 11)) : P.y;
      cam.y0 = G.run;
      const l = locate(T, ex, ez, P.i);
      ey = Math.max(cam.y + 2.35, l.y + 1.3);
      lx = P.x + Math.sin(cam.h) * 5;
      lz = P.z + Math.cos(cam.h) * 5;
      ly = cam.y + 1.05;
    }
  } else {
    const a =
        P.h +
        (race
          ? 2.7 + (G.t + 4.2) * 0.5
          : G.mode === 'menu'
            ? 2.55 + Math.sin(performance.now() / 5200) * 0.55
            : performance.now() / 2600),
      d = G.mode === 'menu' ? 6.4 : 7;
    ex = P.x + Math.sin(a) * d;
    ez = P.z + Math.cos(a) * d;
    const l = locate(T, ex, ez, P.i);
    if (Math.abs(l.lat) > LIM) {
      const p = at(T, l.s, Math.sign(l.lat) * LIM);
      ex = p.x;
      ez = p.z;
    }
    ey = Math.max(P.y, l.y) + 1.55;
    lx = P.x;
    lz = P.z;
    ly = P.y + 0.75;
    if (G.mode === 'menu') {
      const o = 1.7;
      lx += Math.cos(a) * -o;
      lz += Math.sin(a) * o;
    }
  }
  const sh = cam.sh > 0.01 && !matchMedia('(prefers-reduced-motion:reduce)').matches ? (Math.random() - 0.5) * cam.sh : 0;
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
    fov = asp > 1.9 ? f * 0.9 : f;
  gl.uniform3fv(U.R, R);
  /* Himmel als Panorama */
  const yaw = Math.atan2(F[0], F[2]),
    pit = Math.asin(F[1]),
    hw = Math.atan(Math.tan(fov / 2) * asp),
    u0 = (-yaw / TAU) * 2,
    vs = 128 / 1.15,
    hor = 104 / 128,
    s = [];
  const du = (hw / TAU) * 2,
    v = a => hor - (a * vs) / 128;
  quad(
    s,
    [-1, -1, 0.999],
    [1, -1, 0.999],
    [1, 1, 0.999],
    [-1, 1, 0.999],
    [u0 - du, v(pit + fov / 2), u0 + du, v(pit - fov / 2)],
    W3,
  );
  gl.uniformMatrix4fv(U.V, false, ID);
  gl.uniform4f(U.F, ...world.fog, 0);
  gl.uniform2f(U.G, 1, 2);
  gl.disable(gl.DEPTH_TEST);
  fill(skyM, s, gl.DYNAMIC_DRAW);
  draw(skyM, world.sky);
  gl.enable(gl.DEPTH_TEST);
  gl.uniformMatrix4fv(U.V, false, mul(persp(fov, asp, 0.35, 520), V));
  gl.uniform4f(U.F, ...world.fog, 1);
  gl.uniform2f(U.G, ...world.fogR);
  for (const t of world.tiles) {
    const dx = t.x - ex,
      dz = t.z - ez;
    if (Math.hypot(dx, dz) > world.fogR[1] + 65 || dx * F[0] + dz * F[2] < -66) continue;
    for (const [m, k] of t.parts) draw(m, layerTex(k));
  }
  if (!(OPT.cam && race && G.t > -3)) drawCar(carM[CARS.indexOf(P.spec)], carT[CARS.indexOf(P.spec)], P, P.steer);
  for (const r of rivals)
    if (Math.abs(r.dist - P.dist) < 260 && r.x != null && Math.hypot(r.x - ex, r.z - ez) > 3.4)
      drawCar(carM[r.car], rivT[r.car][r.tex], r, r.slip * -1.2);
  const a = [],
    blk = [0.1, 0.07, 0.1];
  for (const [m, k] of skids)
    (quad(a, m[0], m[1], k[1], k[0], SPR.white, blk, 0),
      [0, 1].forEach(i => {
        const w = 0.11,
          p = m[i],
          q = k[i],
          rx = -Math.cos(P.h) * 0 + 0.11;
        const dx = q[0] - p[0],
          dz = q[2] - p[2],
          l = Math.hypot(dx, dz) || 1,
          ox = (-dz / l) * w,
          oz = (dx / l) * w;
        quad(
          a,
          [p[0] - ox, p[1], p[2] - oz],
          [p[0] + ox, p[1], p[2] + oz],
          [q[0] + ox, q[1], q[2] + oz],
          [q[0] - ox, q[1], q[2] - oz],
          SPR.white,
          blk,
          0.45,
        );
      }));
  const shadow = c => {
    const g = at(T, c.dist ?? 0).y + edgeY(c.lat) + 0.05,
      sx = Math.sin(c.h),
      cz = Math.cos(c.h),
      pt = Math.sin(c.pitch || 0),
      Q = (x, z) => [c.x + cz * x + sx * z, g + pt * z, c.z - sx * x + cz * z];
    quad(a, Q(1.12, -2.35), Q(-1.12, -2.35), Q(-1.12, 2.3), Q(1.12, 2.3), SPR.white, blk, 0.62);
  };
  shadow(P);
  for (const r of rivals) if (r.x != null && Math.abs(r.dist - P.dist) < 120) shadow(r);
  for (const p of parts) {
    const z = 0.35 + (1 - p.l) * 1.7;
    board(a, p.x, p.y, p.z, z, z, SPR.staub, p.c, p.l * 0.8);
  }
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(-2, -4);
  fill(dyn, a, gl.DYNAMIC_DRAW);
  draw(dyn, TEX.atlas);
  gl.disable(gl.POLYGON_OFFSET_FILL);
}

/* ---------- Anzeigen im Rennen ---------- */
const fmt = t => {
  const c = Math.max(0, Math.round(t * 100));
  return ((c / 6000) | 0) + "'" + String(((c / 100) | 0) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0');
};
const GEARS = [0, 13, 22, 32, 42, 99];
function pedal(x, y, w, h, on, col, label) {
  const r = (c, i, j, a, b) => {
      hud.fillStyle = c;
      hud.fillRect((x + i) | 0, (y + j) | 0, a | 0, b | 0);
    },
    d = on ? 2 : 0;
  hud.globalAlpha = on ? 0.95 : 0.72;
  r('#1b1420', -2, -2, w + 4, h + 4);
  r(on ? col : '#4a4358', 0, d, w, h - d);
  r(on ? '#fff' : '#837a96', 0, d, w, 1);
  for (let j = 8; j < h - 12; j += 6) r('#1b1420', 4, j + d, w - 8, 2);
  hud.globalAlpha = 1;
  textO(hud, label, x + w / 2, y + h - 9 + d / 2, 1, '#fff', 0.5);
}
function drawHud() {
  const { W, H, u } = VIEW,
    c = hud,
    sl = VIEW.sl / u + 8,
    sr = W - VIEW.sr / u - 8,
    sb = H - VIEW.sb / u - 8;
  c.clearRect(0, 0, W, H);
  if (G.mode !== 'race' || G.paused || $('ui').querySelector('.screen.on')) return;
  const T = world.T,
    R = (col, x, y, w, h) => {
      c.fillStyle = col;
      c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
  if (G.kind === 'cup') {
    textO(c, 'Position', sl, 8, 1, '#ffe27a');
    textO(c, G.pos, sl, 18, 3);
    textO(c, '/15', sl + textW(G.pos, 3) + 4, 32, 1);
    const low = G.tl < 10 && !G.over;
    textO(c, 'Zeit', W / 2, 6, 1, '#ffe27a', 0.5);
    textO(c, Math.ceil(G.tl), W / 2, 16, 4, G.ext ? '#9be36b' : low && G.t % 0.5 < 0.25 ? '#ff6b4a' : '#fff', 0.5);
  } else {
    textO(c, 'Gesamt', W / 2, 6, 1, '#ffe27a', 0.5);
    textO(c, fmt(G.total), W / 2, 16, 2, '#fff', 0.5);
  }
  const rx = sr - 34;
  textO(c, G.kind === 'cup' ? `Etappe ${G.stage + 1}/${STAGES.length}` : STAGES[G.stage].name, rx, 8, 1, '#ffe27a', 1);
  if (G.kind === 'cup') textO(c, fmt(G.total), rx, 18, 2, '#fff', 1);
  else if (G.old) textO(c, 'Best ' + fmt(G.old), rx, 18, 1, '#9be36b', 1);
  roadMap(c, sl, G.kind === 'cup' ? 44 : 8);
  /* Pedale */
  const pw = 34,
    t = OPT.lenk === 'tasten' || !IN.up;
  if (touch) {
    const p = pads();
    pedal(p.G[0], sb - p.G[2], p.G[1], p.G[2], IN.gas, '#3f9e57', 'Gas');
    pedal(p.B[0], sb - p.B[2], p.B[1], p.B[2], IN.brake, '#d5382c', p.L ? 'Brems.' : 'Bremse');
    if (p.L)
      for (const [q, ch, k] of [
        [p.L, '◀', IN.l],
        [p.R, '▶', IN.r],
      ]) {
        c.globalAlpha = k ? 0.95 : 0.72;
        R('#1b1420', q[0] - 2, sb - 40, q[1] + 4, 42);
        R(k ? '#e2482d' : '#4a4358', q[0], sb - 38, q[1], 38);
        c.globalAlpha = 1;
        textO(c, ch, q[0] + 19, sb - 30, 3, '#fff', 0.5);
      }
  }
  /* Tacho */
  const kmh = Math.abs(P.v) * 3.6,
    g = G.gear || 1,
    cx = touch ? Math.min(W / 2 + 94, sr - pw * (t ? 2 : 1) - 60) : sr - 60,
    ty = sb - 30;
  textO(c, Math.round(kmh), cx + 6, ty, 3, '#fff', 1);
  textO(c, 'km/h', cx + 12, ty + 14);
  textO(c, P.v < -0.5 ? 'R' : g, cx + 12, ty - 4, 2, '#ffe27a');
  const rp = G.rpm || 0;
  for (let i = 0; i < 20; i++)
    R(i / 20 < rp ? (i > 16 ? '#ff6b4a' : i > 12 ? '#ffe27a' : '#9be36b') : '#1b1420', cx - 42 + i * 4, ty + 25, 3, 5);
  if (tiltOn()) {
    R('#1b1420', cx - 31, ty - 10, 62, 3);
    R('#fff', cx + IN.steer * 28 - 2, ty - 11, 5, 5);
  }
  /* Kurvenansage klein oben rechts, die Fahrbahn bleibt frei */
  if (note && !G.over) {
    const n = note.n,
      x = sr - 20,
      y = 38;
    R('#1b1420', x - 1, y - 1, 22, 22);
    R(['#3a9b62', '#3a9b62', '#ff8a3c', '#e2482d', '#f3c13a', '#3e8fd6'][n.c], x, y, 20, 20);
    arrow(c, x, y, n.dir, n.c);
    textO(c, n.short, x - 5, y + 7, 1, '#fff', 1);
  }
  if (G.t < 0) {
    const n = Math.ceil(-G.t);
    if (n <= 3) textO(c, n, W / 2, H / 2 - 28, 8, '#ffe27a', 0.5);
    else {
      textO(c, STAGES[G.stage].name, W / 2, H / 2 - 30, textW(STAGES[G.stage].name, 4) < W - 20 ? 4 : 3, '#ffe27a', 0.5);
      textO(c, STAGES[G.stage].info, W / 2, H / 2 + 4, 1, '#fff', 0.5);
    }
  } else if (G.wrong > 1) textO(c, 'Falsche Richtung', W / 2, H / 2 - 10, 2, G.t % 0.6 < 0.3 ? '#ff6b4a' : '#fff', 0.5);
  else if (msg) textO(c, msg.t, W / 2, msg.k > 2 ? H / 2 - 22 : 48, msg.k, msg.col, 0.5);
}
/* Kartenausschnitt in Fahrtrichtung: das Auto steht unten, darüber die nächsten gut 200 Meter */
function roadMap(c, x, y) {
  const T = world.T,
    w = 50,
    h = 56,
    k = 0.23,
    cx = x + w / 2,
    cy = y + h - 9,
    a = P.th ?? P.h;
  /* gedämpft mitdrehen, sonst zappelt die Karte in Wechselkurven */
  roadMap.h = roadMap.run === G.run ? roadMap.h + wrapA(a - roadMap.h) * 0.08 : a;
  roadMap.run = G.run;
  const sh = Math.sin(roadMap.h),
    ch = Math.cos(roadMap.h),
    put = (px, pz, s, col) => {
      const dx = px - P.x,
        dz = pz - P.z;
      c.fillStyle = col;
      c.fillRect(Math.round(cx - (dx * ch - dz * sh) * k - s / 2), Math.round(cy - (dx * sh + dz * ch) * k - s / 2), s, s);
    };
  c.save();
  c.globalAlpha = 0.55;
  c.fillStyle = '#1b1420';
  c.fillRect(x, y, w, h);
  c.globalAlpha = 1;
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const s0 = Math.max(0, P.s - 60),
    s1 = Math.min(T.L, P.s + 280);
  for (const [size, col] of [
    [6, '#1b1420'],
    [4, '#fff'],
  ])
    for (let s = s0; s < s1; s += 4) {
      const p = at(T, s);
      put(p.x, p.z, size, col);
    }
  for (const s of [T.start, ...T.cps, T.goal])
    if (s > s0 && s < s1)
      for (let l = -10; l <= 10; l += 4) {
        const p = at(T, s, l);
        put(p.x, p.z, 2, s === T.goal ? '#e2482d' : '#f3a01a');
      }
  for (const r of rivals) if (r.x != null) put(r.x, r.z, 3, '#3e7bd6');
  put(P.x, P.z, 5, '#1b1420');
  put(P.x, P.z, 3, '#e2482d');
  c.restore();
  const km = Math.max(0, T.goal - P.s) / 1000;
  textO(c, km.toFixed(2).replace('.', ',') + ' km', x + w / 2, y + h + 4, 1, km < 0.5 ? '#9be36b' : '#fff', 0.5);
}
/* Symbole der Ansage als 20x20-Pixelbild: Pfeil je schärfer desto stärker gebogen, Sprungkuppe, Eiskristall */
const ICONS = [
  [
    '..........##',
    '.........###',
    '........####',
    '..........##',
    '.........##.',
    '........##..',
    '.......##...',
    '.......##...',
    '.......##...',
    '.......##...',
    '.......##...',
    '.......##...',
  ],
  [
    '.........#..',
    '.........##.',
    '....#######.',
    '...########.',
    '..###....##.',
    '..##.....#..',
    '..##........',
    '..##........',
    '..##........',
    '..##........',
    '..##........',
    '..##........',
  ],
  [
    '............',
    '........#...',
    '........##..',
    '.#########..',
    '.##########.',
    '.#########..',
    '.##.....##..',
    '.##.....#...',
    '.##.........',
    '.##.........',
    '.##.........',
    '.##.........',
  ],
  [
    '...#####....',
    '..#######...',
    '.###...###..',
    '.##.....##..',
    '.##.....##..',
    '.##.....##..',
    '.##.....##..',
    '.##...######',
    '.##....####.',
    '.##.....##..',
    '.##.........',
    '.##.........',
  ],
  [
    '............',
    '............',
    '......##....',
    '.....####...',
    '....######..',
    '......##....',
    '............',
    '....####....',
    '..########..',
    '.####..####.',
    '###......###',
    '............',
  ],
  [
    '.....##.....',
    '..#..##..#..',
    '...#.##.#...',
    '.#..####..#.',
    '..##.##.##..',
    '############',
    '############',
    '..##.##.##..',
    '.#..####..#.',
    '...#.##.#...',
    '..#..##..#..',
    '.....##.....',
  ],
];
function arrow(c, x, y, dir, k) {
  c.fillStyle = '#fff';
  ICONS[k].forEach((row, j) =>
    [...row].forEach((q, i) => q === '#' && c.fillRect(x + 4 + (dir < 0 ? 11 - i : i), y + 4 + j, 1, 1)),
  );
}
