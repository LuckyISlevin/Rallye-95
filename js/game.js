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
    drift: 0 /* Richtung des Drifts: 1 = rechts, -1 = links */,
    beta: 0 /* Driftwinkel: Nase gegen Fahrtrichtung */,
    tap: 9 /* Sekunden seit dem Antippen der Bremse */,
    bv: 0 /* Änderung von beta je Sekunde */,
    turn: 0 /* Drehrate der Fahrtrichtung im Drift */,
    into: 0,
    hold: 1,
    coast: 0,
    driftT: 0,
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
    gang: 1,
    dreh: 0.12 /* Drehzahl 0 bis 1 */,
    kupplung: 0 /* Sekunden bis der nächste Gang greift */,
    lade: 0 /* Ladedruck 0 bis 1 */,
    last: 0 /* Gewicht: 1 = ganz auf der Hinterachse, -1 = ganz vorn */,
    schlupf: 0 /* durchdrehende Räder */,
  };
}
/* ---------- Antrieb: Gänge, Drehmoment, Ladedruck ---------- */
const GEARS = [0, 13, 22, 32, 42, 99];
function motor(c, inp, dt) {
  const v = Math.abs(c.v);
  let g = c.gang;
  /* Hochschalten erst oberhalb, Zurückschalten erst deutlich unterhalb der Schwelle, sonst flattert das Getriebe */
  while (g < 5 && v > GEARS[g]) g++;
  while (g > 1 && v < GEARS[g - 1] - 2.5) g--;
  if (g > c.gang && inp.gas) c.kupplung = 0.11;
  c.gang = g;
  c.kupplung = Math.max(0, c.kupplung - dt);
  const lo = GEARS[g - 1],
    hi = g === 5 ? 58 : GEARS[g],
    n = (g === 1 ? 0.15 : 0.42) + ((v - lo) / (hi - lo)) * (g === 1 ? 0.83 : 0.56);
  c.schlupf +=
    ((inp.gas && !c.air && g < 3 && c.surf !== 'asphalt' ? 0.22 * (1 - v / 26) : c.air && inp.gas ? 0.25 : 0) - c.schlupf) *
    Math.min(1, dt * 7);
  c.dreh += (clamp(n + Math.max(0, c.schlupf), 0.1, 1) - c.dreh) * Math.min(1, dt * 12);
  c.lade += ((inp.gas && !c.kupplung ? 1 : 0) - c.lade) * Math.min(1, dt * (inp.gas ? 3.2 : 8));
  /* Zugkraft gegenüber dem Mittelwert: unten im Drehzahlband schlapp, in der Mitte am stärksten, beim Schalten kurz weg */
  return c.kupplung ? 0.15 : (0.86 + 0.24 * Math.sin(Math.PI * clamp((c.dreh - 0.2) / 0.95, 0, 1))) * (0.86 + 0.18 * c.lade);
}
/* ---------- Federung ----------
   Reine Darstellung: Aufbau und Räder folgen Unebenheiten, Beschleunigung und Kurvenlage als gedämpfte Federn.
   Auf Lenkung und Tempo wirkt das nicht, damit sich das Auto weiter ruhig fährt */
const RAU = { schotter: 0.011, asphalt: 0.0025, matsch: 0.017, schnee: 0.009, eis: 0.003, rand: 0.026 };
const uneben = (s, q) => Math.sin(s * 2.7 + q * 2.1) * 0.5 + Math.sin(s * 1.13 + q * 4.7) * 0.75 + Math.sin(s * 0.57 + q) * 0.6;
function federn(c, dt, ax) {
  const k = Math.abs(c.lat) > HW + 0.3 ? 'rand' : c.surf || world.T.surf[c.i],
    a = RAU[k] * clamp(c.v / 12, 0, 1),
    s = c.s ?? c.dist,
    sp = (n, ziel, w, z) => {
      const vn = 'v_' + n;
      c[vn] = (c[vn] || 0) + (w * w * (ziel - (c[n] || 0)) - 2 * z * w * (c[vn] || 0)) * dt;
      c[n] = (c[n] || 0) + c[vn] * dt;
    };
  c.radhub ||= [0, 0, 0, 0];
  let vorn = 0,
    hinten = 0,
    links = 0;
  for (let i = 0; i < 4; i++) {
    const v = i % 2 === 0,
      h = c.air ? -0.09 : a * uneben(s + (v ? 1.3 : -1.28), i < 2 ? 0 : 1);
    c.radhub[i] += (h - c.radhub[i]) * Math.min(1, dt * (c.air ? 9 : 45));
    if (c.air) continue;
    if (v) vorn += h / 2;
    else hinten += h / 2;
    links += i < 2 ? -h / 2 : h / 2;
  }
  c.ax = (c.ax || 0) + (clamp(ax, -20, 14) - (c.ax || 0)) * Math.min(1, dt * 14);
  if (c.land > 1.5) c.v_feder = (c.v_feder || 0) - Math.min(1.1, c.land * 0.13);
  sp('feder', c.air ? 0.03 : (vorn + hinten) * 0.8, 12.5, 0.32);
  sp('nick', c.air ? 0 : c.ax * 0.0036 + (vorn - hinten) * 0.45, 11, 0.36);
  sp('roll', clamp(-(c.yaw || 0) * Math.abs(c.v) * 0.0026, -0.085, 0.085) + (c.air ? 0 : links * 0.3), 9.5, 0.45);
  c.feder = clamp(c.feder, -0.085, 0.07);
}
/* Drift
   einleiten: in der Kurve kurz die Bremse antippen und Gas geben (oder stehen lassen)
   halten:    Gas halten, der Lenkeinschlag bestimmt Winkel und Bogen
   abfangen:  geradestellen oder leicht gegenlenken, oder Gas weg. Die Nase dreht sauber in Fahrtrichtung zurück
   Im Drift zählt die Fahrtrichtung, die Nase steht nur um beta weiter innen. Dadurch kann sich das Auto nicht drehen */
function driftStart(c, inp, dt) {
  c.tap = inp.brake > 0.3 ? (c.braking ? c.tap + dt : 0) : c.tap + dt;
  c.braking = inp.brake > 0.3;
  if (c.drift || c.air || c.v < 11 || !inp.gas || c.tap > 0.55 || Math.abs(inp.steer) < 0.35) return;
  c.drift = Math.sign(inp.steer);
  c.beta = c.drift * wrapA(Math.atan2(c.vx, c.vz) - c.h);
  /* mit der Drehung übernehmen, die das Auto gerade hat, damit nichts springt */
  c.turn = c.yaw * c.drift;
  c.bv = c.coast = c.driftT = 0;
  c.into = c.k * c.drift;
  c.hold = 1;
}
function stepDrift(c, inp, sf, dt) {
  const sp = c.spec,
    ease = r => 1 - Math.exp(-dt * r);
  /* into: 1 = voll in die Kurve, -1 = voll gegengelenkt. Geglättet, damit Sensorzittern nicht durchschlägt */
  c.into += (c.k * c.drift - c.into) * ease(9);
  c.coast = inp.gas ? 0 : c.coast + dt;
  c.hold += ((c.coast > 0.2 ? 0 : 1) - c.hold) * ease(4);
  const into = c.into,
    want = 0.6 * smooth(0, 0.8, into) * c.hold - 0.1 * smooth(0.12, -0.6, into) - 0.03;
  /* Der Winkel folgt wie eine gedämpfte Feder: weich anlaufen, weich ankommen */
  const w = into < 0 ? 7.5 : want < c.beta ? 6.5 : 5.5;
  c.bv += (w * w * (want - c.beta) - 2 * w * c.bv) * dt;
  c.beta += c.bv * dt;
  const zug = motor(c, inp, dt);
  let v = Math.hypot(c.vx, c.vz),
    dir = Math.atan2(c.vx, c.vz);
  const b = Math.max(0, c.beta),
    turn = ((2.05 * sp.turn) / (1 + v / 33)) * (0.8 + 0.05 * sf.grip) * (0.05 + 1.17 * clamp(into, -0.2, 1)) + b * 0.35,
    vm = sp.vmax * sf.v * 0.97;
  c.turn += (turn - c.turn) * ease(8);
  dir -= c.drift * c.turn * dt;
  if (inp.gas) v += inp.gas * sp.acc * zug * (v < vm ? 1 - v / (vm * 1.08) : -0.6) * dt;
  v -= (1.2 + 9 * b * b + (inp.brake ? (inp.gas ? 7 : 14) : 0) + (inp.gas ? 0 : 2)) * dt;
  c.h = dir - c.drift * c.beta;
  c.yaw = c.drift * (c.turn + c.bv);
  c.vx = Math.sin(dir) * v;
  c.vz = Math.cos(dir) * v;
  c.driftT += dt;
  if (v < 8 || (c.driftT > 0.3 && c.beta < 0.03 && c.bv < 0.1)) c.drift = 0;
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
  driftStart(c, inp, dt);
  if (c.drift && !c.air) {
    stepDrift(c, inp, sf, dt);
    vF = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h);
    vL = -c.vx * Math.cos(c.h) + c.vz * Math.sin(c.h);
  } else {
    if (!c.air) {
      const vm = sp.vmax * sf.v,
        zug = motor(c, inp, dt);
      if (inp.gas) vF += inp.gas * sp.acc * zug * (vF < vm ? 1 - Math.max(vF, 0) / (vm * 1.08) : -0.6) * dt;
      else if (!inp.brake || vF > 0.8) vF -= clamp(vF, -1, 1) * 2.2 * dt + vF * 0.05 * dt;
      if (vF > vm) vF -= (vF - vm) * 1.4 * dt;
      if (inp.brake) {
        if (vF > 0.8) vF -= sf.brems * dt;
        else if (!inp.gas) vF = Math.max(vF - 9 * dt, -11); /* aus dem Stand: rückwärts */
      }
      /* Gewicht wandert beim Bremsen und Gaswegnehmen nach vorn: vorn mehr Biss, das Heck wird leicht.
         Unter Zug schiebt das Auto dafür etwas über die Vorderräder */
      c.last += ((inp.brake && vF > 3 ? -1 : inp.gas ? 0.35 : -0.35) - c.last) * Math.min(1, dt * 5);
      const Y = ((2.05 * sp.turn) / (1 + av / 33)) * (1.03 - 0.07 * c.last);
      c.yaw += (c.k * Y * clamp(vF / 6, -1, 1) - c.yaw) * Math.min(1, dt * 7.5);
      const d = vL * (1 - Math.exp(-sf.grip * sp.grip * (1 + 0.16 * Math.min(0, c.last)) * dt));
      vL -= d;
      if (av > 3) vF += Math.sign(vF) * Math.min(Math.abs(vL * d) / av, Math.abs(d)) * 0.92;
      vF -= Math.sign(vF) * Math.abs(vL) * 0.16 * dt;
      /* bergauf zäher, bergab schneller */
      if (av > 2) vF -= 5 * Math.sin(c.steig || 0) * dt;
    } else c.yaw += (c.k * 0.5 - c.yaw) * Math.min(1, dt * 1.5);
    c.vx = fx * vF + rx * vL;
    c.vz = fz * vF + rz * vL;
    c.h -= c.yaw * dt;
  }
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.v = vF;
  c.slip = vL;
  /* Räder: beim Anfahren drehen sie durch, beim harten Bremsen auf losem Boden stehen sie fast */
  c.wheel += (vF * (1 + 1.6 * c.schlupf) * (inp.brake && vF > 6 && c.surf !== 'asphalt' ? 0.35 : 1) * dt) / 0.33;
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
        c.drift = 0;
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
  c.steig = Math.atan(slope);
  const tp = c.air ? clamp(c.vy * 0.02, -0.2, 0.2) : c.steig;
  c.pitch += (tp - c.pitch) * Math.min(1, dt * 9);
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
  c.yaw = c.stuck = c.drift = 0;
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
    r.vx = Math.sin(r.h) * r.v;
    r.vz = Math.cos(r.h) * r.v;
    if (Math.abs(gap) < 90) {
      r.surf = T.surf[q.i];
      r.yaw = p.k * r.v;
      federn(r, dt, clamp(v - r.v, -14, 7));
    }
    r.brems = go && v < r.v - 1.5;
    r.dreck = 0.5;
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
    const pg = P.pg,
      v0 = P.v;
    stepCar(T, P, inp, dt);
    federn(P, dt, (P.v - v0) / dt);
    if (pg && !inp.gas && P.v > 18 && run) SFX.turbo();
    P.pg = inp.gas;
    if (P.air && !P.wasAir && run) SFX.jump();
    P.wasAir = P.air;
  }
  P.inp = inp;
  if (run && !window.__auto && P.drift && P.driftT > 0.8 && !store.get('drift', 0)) store.set('drift', 1);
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
  /* Funken, wo Blech an Mauer oder Leitplanke schleift, und Flammen aus dem Auspuff bei Fehlzündungen */
  if (Math.abs(P.lat) > LIM - 0.15 && P.v > 5 && !P.air && Math.random() < dt * (20 + P.v * 2.5)) funke(P, Math.sign(P.lat));
  if (P.knall) {
    P.knall = 0;
    flamme(P);
  }
  /* Staub und Spuren */
  const q = Math.abs(P.slip);
  if (!P.air && P.v > 6) {
    P.dd =
      (P.dd || 0) +
      dt *
        (P.surf === 'asphalt' && Math.abs(P.lat) < HW ? (q > 5 ? 14 + Math.min(q, 8) : 0) : 20 + P.v * 0.3 + Math.min(q, 8) * 4);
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
        if (P.lastSk && P.skN === G.t0)
          skids.push([P.lastSk, cur, clamp(0.25 + q * 0.07, 0.3, P.surf === 'asphalt' ? 0.7 : 0.5)]);
        P.lastSk = cur;
        P.skN = G.t0;
        if (skids.length > 130) skids.shift();
      }
    } else P.lastSk = null;
  } else P.lastSk = null;
  for (const r of rivals) if (r.v > 8 && Math.abs(r.dist - P.dist) < 120 && Math.random() < dt * 22) dust(r, 1);
  parts = parts.filter(p => (p.l -= dt * p.f) > 0);
  for (const p of parts) {
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;
    if (p.b < 0) {
      if (p.vy) p.vy -= 9.8 * dt;
      continue;
    }
    const b = 1 - dt * 1.6;
    p.vx *= b;
    p.vz *= b;
    p.vy *= b;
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
      /* Wer noch nie gedriftet ist, bekommt vor passenden Kurven den Tipp dazu */
      if (n.c >= 1 && n.c <= 3 && !msg && !store.get('drift', 0)) say2('Drift: kurz bremsen, Gas halten', '#ffe27a', 2.6, 1);
    }
  }
  G.wrong = Math.cos(P.h - P.th) < -0.2 && P.v > 2 ? G.wrong + dt : 0;
}
/* Zustand des Autos für die Fahrgeräusche */
function soundState(dt) {
  const run = G.t >= 0,
    v = Math.abs(P.v);
  const g = (G.gear = P.gang);
  G.rpm = run ? P.dreh : lerp(G.rpm || 0, IN.gas ? 0.75 : 0.12, Math.min(1, dt * 12));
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
function funke(c, seite) {
  const fx = Math.sin(c.h),
    fz = Math.cos(c.h),
    o = seite * 0.88,
    l = (Math.random() - 0.5) * 3.4;
  parts.push({
    x: c.x + fx * l - fz * o,
    z: c.z + fz * l + fx * o,
    y: c.y + 0.3 + Math.random() * 0.4,
    vx: c.vx * 0.55 + fz * seite * 2 * Math.random() + (Math.random() - 0.5) * 3,
    vz: c.vz * 0.55 - fx * seite * 2 * Math.random() + (Math.random() - 0.5) * 3,
    vy: 1 + Math.random() * 3,
    l: 1,
    f: 1.7 + Math.random(),
    b: -2,
    g: 0.07 + Math.random() * 0.07,
    w: 0,
    c: [1, 0.72, 0.28],
  });
}
function flamme(c) {
  const fx = Math.sin(c.h),
    fz = Math.cos(c.h);
  for (let i = 0; i < 3; i++)
    parts.push({
      x: c.x - fx * (2.25 + i * 0.13) + fz * 0.5,
      z: c.z - fz * (2.25 + i * 0.13) - fx * 0.5,
      y: c.y + 0.3,
      vx: c.vx * 0.97,
      vz: c.vz * 0.97,
      vy: 0,
      l: 1,
      f: 11 + i * 3,
      b: -2,
      g: 0.42 - i * 0.09,
      w: Math.random() * 3,
      c: i ? [1, 0.55, 0.16] : [1, 0.8, 0.5],
    });
}
/* Staub, Matsch, Schnee oder Reifenrauch. b = Bild, g = Größe, d = Dichte, w = Drehung */
const STAUB = {
  schotter: [1.3, 1, 0.8],
  asphalt: [0.9, 0.5, 1.2],
  matsch: [0.6, 0.95, 1.7],
  schnee: [1.15, 1, 0.95],
  eis: [0.8, 0.6, 1.3],
};
function dust(c, n) {
  const st = world.st,
    off = Math.abs(c.lat) > HW,
    k = off && world.T.surf[c.i] === 'asphalt' ? 'schotter' : world.T.surf[c.i],
    [g, d, f] = STAUB[k],
    col = k === 'asphalt' ? [0.72, 0.72, 0.74] : k === 'matsch' ? [0.2, 0.15, 0.1] : hex(st.dust).map(linear),
    fx = Math.sin(c.h),
    fz = Math.cos(c.h);
  for (let i = 0; i < n; i++) {
    const o = Math.random() < 0.5 ? -0.75 : 0.75,
      q = Math.random();
    parts.push({
      x: c.x - fx * 1.6 - fz * o,
      z: c.z - fz * 1.6 + fx * o,
      y: c.y + 0.12,
      vx: (Math.random() - 0.5) * 2.2 + c.vx * 0.5,
      vz: (Math.random() - 0.5) * 2.2 + c.vz * 0.5,
      vy: 0.5 + Math.random() * (k === 'matsch' ? 2 : 1.1),
      l: 1,
      f: f * (0.55 + Math.random() * 0.4),
      b: (Math.random() * 4) | 0,
      g: g * (0.8 + q * 0.5),
      d: d * (0.7 + q * 0.5),
      w: (Math.random() - 0.5) * 3,
      c: col.map(v => v * (0.9 + q * 0.25)),
    });
  }
  /* Steinchen und Brocken, die von den Rädern hochfliegen */
  if (k !== 'asphalt' && k !== 'eis' && Math.random() < 0.55) {
    const o = Math.random() < 0.5 ? -0.75 : 0.75;
    parts.push({
      x: c.x - fx * 1.7 - fz * o,
      z: c.z - fz * 1.7 + fx * o,
      y: c.y + 0.08,
      vx: (Math.random() - 0.5) * 2.4 + c.vx * 0.55,
      vz: (Math.random() - 0.5) * 2.4 + c.vz * 0.55,
      vy: 1.2 + Math.random() * 2.6,
      l: 1,
      f: 1.5,
      b: -1,
      g: 0.025 + Math.random() * (k === 'schotter' ? 0.045 : 0.07),
      w: 0,
      c: col.map(v => v * (k === 'schnee' ? 1 : 0.55)),
    });
  }
  if (parts.length > 170) parts.splice(0, parts.length - 170);
}

/* ---------- Anzeigen im Rennen ---------- */
const fmt = t => {
  const c = Math.max(0, Math.round(t * 100));
  return ((c / 6000) | 0) + "'" + String(((c / 100) | 0) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0');
};
/* Fläche mit gestuftem Verlauf, heller Ober- und dunkler Unterkante */
function plate(c, x, y, w, h, col, on = 0) {
  const q = rgb(col),
    n = 5;
  x = Math.round(x);
  y = Math.round(y);
  c.fillStyle = '#0e0a14';
  c.fillRect(x - 2, y - 1, w + 4, h + 2);
  c.fillRect(x - 1, y - 2, w + 2, h + 4);
  for (let i = 0; i < n; i++) {
    const t = on ? (n - 1 - i) / (n - 1) : i / (n - 1),
      j = Math.round((i * h) / n);
    c.fillStyle = `rgb(${shade(q, 1.28 - t * 0.56).map(v => Math.min(255, v) | 0)})`;
    c.fillRect(x, y + j, w, Math.round(((i + 1) * h) / n) - j);
  }
  c.fillStyle = on ? '#00000055' : '#ffffff66';
  c.fillRect(x, y, w, 1);
  c.fillRect(x, y, 1, h);
  c.fillStyle = on ? '#ffffff44' : '#00000066';
  c.fillRect(x, y + h - 1, w, 1);
  c.fillRect(x + w - 1, y, 1, h);
}
function pedal(x, y, w, h, on, col, label) {
  const c = hud,
    d = on ? 2 : 0;
  c.globalAlpha = on ? 0.95 : 0.74;
  plate(c, x, y + d, w, h - d, on ? col : '#5a5470', on);
  for (let j = 7; j < h - 14; j += 6) {
    c.fillStyle = '#0e0a14';
    c.fillRect((x + 5) | 0, (y + j + d) | 0, w - 10, 2);
    c.fillStyle = '#ffffff40';
    c.fillRect((x + 5) | 0, (y + j + d + 2) | 0, w - 10, 1);
  }
  c.globalAlpha = 1;
  textO(c, label, x + w / 2, y + h - 10 + d / 2, 1, '#fff', 0.5);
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
        plate(c, q[0], sb - 38, q[1], 38, k ? '#e2482d' : '#5a5470', k);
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
  if (P.drift && P.driftT > 0.15 && !G.over) {
    /* Driftanzeige: Balken zeigt den Winkel */
    textO(c, 'Drift', cx - 42, ty - 10, 1, P.beta > 0.42 ? '#ff9a3c' : '#ffe27a');
    R('#0e0a14', cx - 10, ty - 10, 34, 7);
    R(P.beta > 0.42 ? '#ff9a3c' : '#ffe27a', cx - 9, ty - 9, clamp(P.beta / 0.6, 0, 1) * 32, 5);
    R('#ffffff66', cx - 9, ty - 9, clamp(P.beta / 0.6, 0, 1) * 32, 1);
  } else if (tiltOn()) {
    R('#1b1420', cx - 31, ty - 10, 62, 3);
    R('#fff', cx + IN.steer * 28 - 2, ty - 11, 5, 5);
  }
  /* Kurvenansage klein oben rechts, die Fahrbahn bleibt frei */
  if (note && !G.over) {
    const n = note.n,
      x = sr - 20,
      y = 38;
    plate(c, x, y, 20, 20, ['#3a9b62', '#3a9b62', '#ff8a3c', '#e2482d', '#e0a92e', '#3e8fd6'][n.c]);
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
  c.globalAlpha = 0.42;
  plate(c, x, y, w, h, '#2c2a4a');
  c.globalAlpha = 1;
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const s0 = Math.max(0, P.s - 60),
    s1 = Math.min(T.L, P.s + 280);
  for (const [size, col] of [
    [6, '#1b1420'],
    [4, '#c9cfe4'],
    [2, '#fff'],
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
