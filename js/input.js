'use strict';
/* ---------- Eingabe ---------- */
const IN = { steer: 0, gas: 0, brake: 0, l: 0, r: 0, keys: {}, tilt: 0, zero: 0, up: null, seen: 0, side: 1, state: 'aus' };
/* Lagesensor: "oben" der Welt im Gerätekoordinatensystem (W3C-Achsen, auf iOS und Android gleich) */
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = (e.beta * Math.PI) / 180,
    g = (e.gamma * Math.PI) / 180;
  IN.up = [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
  IN.seen = performance.now();
  IN.state = 'an';
}
const scrAngle = () => mod(screen.orientation?.angle ?? window.orientation ?? 0, 360);
/* Lenkwinkel in Grad: wie weit die rechte Bildkante absinkt. Klappt aufrecht, schräg und fast flach gehalten */
function tiltAngle() {
  const u = IN.up;
  if (!u) return 0;
  let q = VIEW.rot ? VIEW.rot : scrAngle();
  if (!VIEW.rot && Math.abs(u[0]) > 0.45 && Math.abs(u[0]) > Math.abs(u[1]) && innerWidth > innerHeight && q % 180 === 0)
    q = u[0] > 0 ? 90 : 270; /* Browser meldet keinen Winkel */
  const r = q === 90 ? [0, -1] : q === 270 ? [0, 1] : q === 180 ? [-1, 0] : [1, 0];
  return (Math.asin(clamp(-(u[0] * r[0] + u[1] * r[1]), -1, 1)) * 180) / Math.PI;
}
let listening = false;
const NEEDS_ASK = [window.DeviceMotionEvent, window.DeviceOrientationEvent].filter(
  E => typeof E?.requestPermission === 'function',
);
/* Muss direkt aus einem Tap kommen, sonst fragt iOS nicht nach. Ergebnis: 'an', 'abgelehnt' oder 'fehlt' */
async function motionStart() {
  if (IN.state === 'an' && performance.now() - IN.seen < 1500) return 'an';
  if (NEEDS_ASK.length) {
    const r = await Promise.allSettled(NEEDS_ASK.map(E => E.requestPermission()));
    if (!r.some(v => v.value === 'granted')) return 'abgelehnt';
  }
  if (!listening) {
    listening = true;
    addEventListener('deviceorientation', onOrient);
  }
  const t0 = performance.now();
  while (performance.now() - t0 < 1200) {
    if (IN.up && IN.seen >= t0) return 'an';
    await new Promise(r => setTimeout(r, 60));
  }
  return 'fehlt';
}
/* Android: Vollbild und Querformat sperren. Auf iPhones übernimmt das die Webapp vom Home-Bildschirm */
async function goFullscreen() {
  if (!touch || NEEDS_ASK.length || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {}
}
/* Beim Neigen berührt man kaum den Bildschirm, er soll trotzdem anbleiben */
let wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake) {
      wake = await navigator.wakeLock?.request('screen');
      wake?.addEventListener('release', () => {
        wake = null;
      });
    } else if (!on) {
      await wake?.release();
      wake = null;
    }
  } catch {}
}
const tiltOn = () => OPT.lenk === 'neigen' && IN.up;
function readInput(dt) {
  const k = IN.keys,
    L = IN.l || k.ArrowLeft || k.KeyA,
    R = IN.r || k.ArrowRight || k.KeyD;
  if (tiltOn() && !L && !R) {
    IN.tilt = tiltAngle() - IN.zero;
    const full = [36, 27, 19][OPT.sens],
      a = Math.abs(IN.tilt) < 1.5 ? 0 : (Math.abs(IN.tilt) - 1.5) / (full - 1.5);
    IN.steer = Math.sign(IN.tilt) * Math.min(1, a) ** 1.15;
  } else {
    const t = (R ? 1 : 0) - (L ? 1 : 0);
    IN.steer += clamp(t - IN.steer, -dt * (t ? 5 : 8), dt * (t ? 5 : 8));
  }
  const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
  let pg = 0,
    pb = 0;
  if (pad) {
    if (Math.abs(pad.axes[0]) > 0.12) IN.steer = pad.axes[0];
    pg = pad.buttons[7]?.value || pad.buttons[0]?.value || 0;
    pb = pad.buttons[6]?.value || pad.buttons[2]?.value || 0;
  }
  IN.gas = IN.gT || k.ArrowUp || k.KeyW ? 1 : pg;
  IN.brake = IN.bT || k.ArrowDown || k.KeyS || k.Space ? 1 : pb;
}
addEventListener('keydown', e => {
  if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
  if (/^Arrow|Space/.test(e.code) && G.mode === 'race') e.preventDefault();
  IN.keys[e.code] = 1;
  if (e.code === 'Escape' || e.code === 'KeyP') pause();
  if (e.code === 'KeyC' && G.mode === 'race') {
    OPT.cam ^= 1;
    saveOpt();
  }
});
addEventListener('keyup', e => {
  IN.keys[e.code] = 0;
});

/* ---------- Ansicht: immer quer, auch wenn die Drehsperre an ist ---------- */
const VIEW = { rot: 0, w: 0, h: 0, W: 0, H: 0, u: 1, sl: 0, sr: 0, st: 0, sb: 0 };
const stage = $('stage'),
  hudC = $('hud'),
  hud = hudC.getContext('2d');
function layout() {
  const vw = innerWidth,
    vh = innerHeight,
    cs = getComputedStyle($('safe')),
    s = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(cs['padding' + k]) || 0);
  let w = vw,
    h = vh,
    x = 0,
    y = 0,
    rot = 0;
  if (touch && vh > vw) {
    rot = VIEW.rot || 90;
    w = vh;
    h = vw;
  } else if (vw / vh < 1.45) {
    h = Math.round(vw / 1.6);
    y = ((vh - h) / 2) | 0;
  }
  VIEW.rot = rot;
  VIEW.w = w;
  VIEW.h = h;
  [VIEW.st, VIEW.sr, VIEW.sb, VIEW.sl] = rot === 90 ? [s[1], s[2], s[3], s[0]] : rot === 270 ? [s[3], s[0], s[1], s[2]] : s;
  stage.style.width = w + 'px';
  stage.style.height = h + 'px';
  stage.style.transform =
    rot === 90
      ? `translate(${vw}px,0) rotate(90deg)`
      : rot === 270
        ? `translate(0,${vh}px) rotate(-90deg)`
        : `translate(${x}px,${y}px)`;
  const dpr = devicePixelRatio || 1,
    k = Math.max(1, Math.round((h * dpr) / 232)),
    W = Math.ceil((w * dpr) / k),
    H = Math.ceil((h * dpr) / k),
    /* Zeilen des 3D-Bilds: 720 sind auf dem Handy scharf genug, die Kanten sind schon geglättet */
    zeilen = Math.min(720, h * dpr) * [1, 0.8, 0.64, 0.5][VIEW.grob || 0];
  VIEW.u = k / dpr;
  VIEW.gW = Math.round((zeilen * w) / h);
  VIEW.gH = Math.round(zeilen);
  VIEW.W = W;
  VIEW.H = H;
  VIEW.k = k;
  glc.width = VIEW.gW;
  glc.height = VIEW.gH;
  hudC.width = W * k;
  hudC.height = H * k;
  hud.setTransform(k, 0, 0, k, 0, 0);
  glc.style.width = w + 'px';
  glc.style.height = h + 'px';
  hudC.style.width = W * VIEW.u + 'px';
  hudC.style.height = H * VIEW.u + 'px';
  stage.style.setProperty('--u', VIEW.u + 'px');
  stage.style.setProperty('--sl', VIEW.sl + 'px');
  stage.style.setProperty('--sr', VIEW.sr + 'px');
  stage.style.setProperty('--sb', VIEW.sb + 'px');
  zones();
}
/* Hochkant mit Drehsperre: Bild zur Seite drehen, die gerade oben ist */
function checkFlip() {
  if (!VIEW.rot || !IN.up || (G.mode === 'race' && !G.paused && G.t > 0)) return;
  const want = IN.up[0] > 0.5 ? 90 : IN.up[0] < -0.5 ? 270 : VIEW.rot;
  if (want !== VIEW.rot) {
    VIEW.rot = want;
    layout();
  }
}
/* Tastenlage in HUD-Pixeln [x, Breite, Höhe]. Anzeige und Touchflächen nutzen dieselben Werte */
function pads() {
  const { W, u } = VIEW,
    l = VIEW.sl / u + 8,
    r = W - VIEW.sr / u - 8;
  return OPT.lenk === 'tasten'
    ? { L: [l, 38, 38], R: [l + 50, 38, 38], B: [r - 86, 34, 40], G: [r - 34, 34, 50] }
    : { B: [l, 40, 44], G: [r - 34, 34, 50] };
}
/* Bildschirmpunkt -> x in HUD-Pixeln, auch bei gedrehtem Bild */
const hudX = e => (VIEW.rot === 90 ? e.clientY : VIEW.rot === 270 ? innerHeight - e.clientY : e.clientX) / VIEW.u;
/* Eine Fläche links, eine rechts. Die Grenze liegt mittig zwischen den Tasten, der Daumen darf hinüberrutschen */
function zones() {
  const z = $('zones'),
    p = pads(),
    W = VIEW.W;
  z.textContent = '';
  IN.l = IN.r = IN.gT = IN.bT = 0;
  const add = (x0, x1, keyAt) => {
    const d = document.createElement('div'),
      ids = new Map();
    d.className = 'zone';
    d.style.cssText = `left:${x0 * VIEW.u}px;width:${(x1 - x0) * VIEW.u}px;height:75%`;
    let used = [];
    const set = () => {
      for (const k of used) IN[k] = 0;
      used = [...ids.values()];
      for (const k of used) IN[k] = 1;
    };
    d.addEventListener('pointerdown', e => {
      e.preventDefault();
      ids.set(e.pointerId, keyAt(hudX(e)));
      try {
        d.setPointerCapture(e.pointerId);
      } catch {}
      set();
      audioInit();
    });
    d.addEventListener('pointermove', e => {
      if (ids.has(e.pointerId)) {
        ids.set(e.pointerId, keyAt(hudX(e)));
        set();
      }
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
      d.addEventListener(n, e => {
        ids.delete(e.pointerId);
        set();
      });
    z.append(d);
  };
  if (p.L) {
    const a = (p.L[0] + p.L[1] + p.R[0]) / 2,
      b = (p.B[0] + p.B[1] + p.G[0]) / 2;
    add(0, p.R[0] + p.R[1] + 24, x => (x < a ? 'l' : 'r'));
    add(p.B[0] - 24, W, x => (x < b ? 'bT' : 'gT'));
  } else {
    add(0, W * 0.4, () => 'bT');
    add(W * 0.6, W, () => 'gT');
  }
}
document.addEventListener(
  'touchstart',
  e => {
    if (!e.target.closest('.screen,button')) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());
addEventListener('resize', () => layout());
addEventListener('orientationchange', () => setTimeout(layout, 250));
