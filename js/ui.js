'use strict';
/* ---------- Menüs ---------- */
const ui = $('ui');
function btn(label, fn, o = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.append(pxText(label, o.k || 1, o.col || '#fff'));
  if (o.go) b.className = 'go';
  b.addEventListener('click', () => {
    audioInit();
    SFX.ui();
    fn(b);
  });
  return b;
}
const CYC = {
  lenk: ['Lenkung', { neigen: 'Neigen', tasten: 'Tasten' }],
  sens: ['Empfindl.', ['Sanft', 'Normal', 'Direkt']],
  level: ['Gegner', ['Leicht', 'Normal', 'Profi']],
  cam: ['Kamera', ['Verfolger', 'Haube']],
  musikVol: ['Musik', ['Aus', 'Leise', 'Normal', 'Laut']],
  fxVol: ['Effekte', ['Aus', 'Leise', 'Normal', 'Laut']],
  grafik: ['Grafik', ['Automatisch', 'Voll', 'Sparsam']],
  wisch: ['Unschärfe', ['Aus', 'An']],
  copilot: ['Copilot', ['Stumm', 'Spricht']],
  car: ['Auto', CARS.map(c => c.name)],
};
function cyc(key, after) {
  const [name, vals] = CYC[key],
    ks = Object.keys(vals),
    b = document.createElement('button');
  b.type = 'button';
  b.className = 'opt';
  const paint = () => {
    b.textContent = '';
    b.append(pxText(name, 1, '#b9a9d6'), pxText(vals[OPT[key]], 1, '#ffe27a'));
    b.setAttribute('aria-label', name + ': ' + vals[OPT[key]]);
  };
  b.addEventListener('click', async () => {
    audioInit();
    SFX.ui();
    const n = ks[(ks.indexOf(String(OPT[key])) + 1) % ks.length];
    OPT[key] = isNaN(n) ? n : +n;
    if (key === 'lenk') wish = n;
    setVolume();
    saveOpt();
    paint();
    if (key === 'lenk') {
      zones();
      if (OPT.lenk === 'neigen') {
        const m = await motionStart();
        if (m !== 'an') {
          OPT.lenk = 'tasten';
          zones();
          paint();
          hint(noTilt(m));
        }
      }
    }
    after?.();
  });
  paint();
  return b;
}
const noTilt = r => (r === 'abgelehnt' ? 'Sensor nicht erlaubt, Tasten aktiv' : 'Kein Neigungssensor, Tasten aktiv');
const isIOS = /iPhone|iPod/.test(navigator.userAgent),
  installed = matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches || navigator.standalone;
let cur = null,
  hintEl;
function hint(s) {
  if (hintEl) {
    hintEl.textContent = '';
    if (s) hintEl.append(pxText(s, 1, '#ff9a5c'));
  }
  $('live').textContent = s || '';
}
function show(build, dim) {
  cur?.remove();
  cur = null;
  hintEl = null;
  $('pauseBtn').style.display = build ? 'none' : 'flex';
  if (!build) return;
  const d = document.createElement('div');
  d.className = 'screen on' + (dim ? ' dim' : '');
  cur = d;
  build(d);
  ui.append(d);
}
const row = (...k) => {
    const r = document.createElement('div');
    r.className = 'row';
    r.append(...k);
    return r;
  },
  sp = () => Object.assign(document.createElement('div'), { className: 'sp' });
const hintBox = () => {
  hintEl = document.createElement('div');
  hintEl.style.minHeight = 'calc(var(--u)*8)';
  return hintEl;
};
/* Farbverlauf in festen Stufen */
const shade = (c, f) => c.map(v => v * f);
const ramp = (cols, n = 9) => {
  const c = cols.map(rgb),
    out = [];
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (c.length - 1),
      k = Math.min(c.length - 2, f | 0);
    out.push(blend(c[k], c[k + 1], f - k));
  }
  return t => out[clamp(Math.round(t * (n - 1)), 0, n - 1)];
};
function logo() {
  const c = canvas(220, 40),
    x = c.getContext('2d');
  c.className = 'px';
  c.style.cssText = 'width:calc(var(--u)*220);height:calc(var(--u)*40)';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', 'Rallye-95');
  /* Chromverlauf: heller Himmel, dunkle Horizontlinie, glühender Boden. Dazu Fase und tiefer Schatten */
  const layer = (col, dy = 0) => {
      const o = canvas(220, 40);
      text(o.getContext('2d'), 'Rallye-95', 0, dy, 4, col, 0, null);
      return o;
    },
    t = layer('#fff'),
    y = t.getContext('2d'),
    r1 = ramp(['#fffdf0', '#ffe88a', '#ffb838'], 14),
    r2 = ramp(['#8a1a1c', '#e2482d', '#ffb04a'], 14);
  y.globalCompositeOperation = 'source-atop';
  for (let j = 0; j < 28; j++) {
    y.fillStyle = `rgb(${(j < 14 ? r1(j / 13) : r2((j - 14) / 13)).map(v => v | 0)})`;
    y.fillRect(0, j, 220, 1);
  }
  const d = layer('#0e0a14'),
    w = layer('#ffffff'),
    e = layer('#7a1420');
  for (let i = 7; i > 0; i--) x.drawImage(i > 4 ? d : e, Math.min(i, 5), i + 1);
  for (const [i, j] of [
    [0, 1],
    [2, 1],
    [1, 0],
    [1, 2],
  ])
    x.drawImage(d, i, j);
  x.drawImage(w, 1, 1);
  x.drawImage(t, 0, 1, 219, 39, 1, 2, 219, 39);
  return c;
}
async function go(fn) {
  goFullscreen();
  hint('');
  if (wish === 'neigen') {
    OPT.lenk = wish;
    zones();
    if (!IN.up) hint('Sensor wird gestartet');
    const m = await motionStart();
    if (m !== 'an') {
      OPT.lenk = 'tasten';
      zones();
      hint(noTilt(m));
      if (touch) {
        await new Promise(r => setTimeout(r, 1700));
      }
    }
  }
  fn();
}
const begin = (si, kind, pos) => {
  G.run = (G.run || 0) + 1;
  startRace(si, kind, pos);
  keepAwake(true);
  if (!tiltOn() && touch) say2('Lenken mit den Pfeilen links', '#ffe27a', 3, 1);
};
function titleScreen() {
  menuScene();
  show(d => {
    const l = logo(),
      s = pxText('Pixelrallye in fünf Etappen', 1, '#fff');
    d.append(
      l,
      s,
      sp(),
      btn(
        'Meisterschaft',
        () =>
          go(() => {
            G.cup = [];
            begin(0, 'cup', 15);
          }),
        { go: 1, k: 2 },
      ),
      row(btn('Zeitfahren', stageScreen), btn('Optionen', optScreen), updateSlot()),
      cyc('car', () => {
        P.spec = CARS[OPT.car];
        info();
      }),
    );
    const h = hintBox();
    d.append(h);
    const info = () => {
      h.textContent = '';
      h.append(pxText(CARS[OPT.car].info, 1, '#fff'));
    };
    info();
    const v = pxText('Version ' + VERSION, 1, '#fff');
    v.id = 'ver';
    v.setAttribute('role', 'img');
    v.setAttribute('aria-label', 'Version ' + VERSION);
    d.append(v);
    const old = store.get('version', null);
    if (old && old !== VERSION) hint('Aktualisiert auf Version ' + VERSION);
    store.set('version', VERSION);
  });
}
/* Platz im Startmenü, der sich füllt, sobald eine neue Version gefunden ist */
function updateSlot() {
  const s = document.createElement('span');
  s.id = 'updSlot';
  fillSlot(s);
  return s;
}
function fillSlot(s = $('updSlot')) {
  if (s && UPD.neu) s.replaceChildren(btn('Update ' + UPD.neu, doUpdate, { go: 1 }));
}
async function doUpdate() {
  hint('Update wird geladen');
  if (!(await runUpdate())) hint('Update fehlgeschlagen, bitte nochmal versuchen');
}
/* Zeile in den Optionen: zeigt die Version, sucht auf Tippen und wird bei einem Fund zum Update-Button */
function versionButton() {
  const b = document.createElement('button');
  b.type = 'button';
  const paint = (l, r, go) => {
    b.className = go ? 'opt go' : 'opt';
    b.replaceChildren(pxText(l, 1, go ? '#fff' : '#b9a9d6'), pxText(r, 1, '#ffe27a'));
    b.setAttribute('aria-label', l + ': ' + r);
  };
  const idle = () => (UPD.neu ? paint('Update laden', UPD.neu, 1) : paint('Version ' + VERSION, 'Update suchen'));
  idle();
  b.addEventListener('click', async () => {
    audioInit();
    SFX.ui();
    if (b.busy) return;
    b.busy = true;
    let r = null;
    if (UPD.neu) await doUpdate();
    else {
      paint('Version ' + VERSION, 'Suche');
      r = await checkUpdate();
      hint(
        r === 'neu'
          ? 'Neue Version gefunden, zum Laden antippen'
          : r === 'aktuell'
            ? 'Du hast die neueste Version'
            : 'Keine Verbindung',
      );
    }
    b.busy = false;
    if (UPD.neu || !r) idle();
    else paint('Version ' + VERSION, r === 'aktuell' ? 'Aktuell' : 'Offline');
  });
  return b;
}
/* Beim Start und beim Zurückkehren still nachsehen, höchstens alle zehn Minuten */
async function autoCheck() {
  if (document.hidden || Date.now() - UPD.last < 6e5) return;
  if ((await checkUpdate()) === 'neu') fillSlot();
}
document.addEventListener('visibilitychange', autoCheck);
function stageScreen() {
  show(d => {
    const b = store.get('zeiten', {}),
      g = document.createElement('div'),
      head = row(pxText('Zeitfahren', 3, '#ffe27a'), sp(), btn('Zurück', titleScreen));
    head.style.cssText = 'align-self:stretch;align-items:center';
    g.className = 'grid';
    STAGES.forEach((s, i) => {
      const k = btn(s.name, () => go(() => begin(i, 'time', 1)), { k: 1 }),
        t = b[s.id];
      k.className = 'opt';
      k.append(pxText(t ? fmt(t) : s.info, 1, t ? '#9be36b' : '#b9a9d6'));
      k.setAttribute('aria-label', s.name + ', ' + (t ? 'Bestzeit ' + fmt(t) : s.info));
      g.append(k);
    });
    d.append(head, g, hintBox());
  }, 1);
}
function optScreen() {
  show(d => {
    const g = document.createElement('div');
    g.className = 'grid';
    g.append(
      ...['lenk', 'sens', 'level', 'cam', 'grafik', 'wisch', 'musikVol', 'fxVol', 'copilot'].map(k => cyc(k)),
      versionButton(),
    );
    const head = row(pxText('Optionen', 3, '#ffe27a'), sp(), btn('Zurück', titleScreen));
    head.style.cssText = 'align-self:stretch;align-items:center';
    d.append(head, g, hintBox());
    if (isIOS && !installed) hint('Vollbild: Teilen, dann zum Home-Bildschirm');
  }, 1);
}
function pause() {
  if (G.mode !== 'race' || G.over || G.paused) return;
  G.paused = true;
  driveSound(null);
  music(MUS.want, 0.35);
  if (window.speechSynthesis)
    try {
      speechSynthesis.cancel();
    } catch {}
  show(d => {
    const g = document.createElement('div');
    g.className = 'grid';
    g.append(...['lenk', 'sens', 'cam', 'musikVol', 'fxVol'].map(k => cyc(k)));
    d.append(
      pxText('Pause', 3, '#ffe27a'),
      row(
        btn(
          'Weiter',
          () => {
            G.paused = false;
            keepAwake(true);
            if (tiltOn()) {
              const a = tiltAngle();
              IN.zero = Math.abs(a) < 12 ? a : 0;
            }
            music(MUS.want);
            show(null);
          },
          { go: 1, k: 2 },
        ),
        btn('Neustart', () => begin(G.stage, G.kind, G.start)),
        btn('Aufgeben', titleScreen),
      ),
      g,
      hintBox(),
    );
    hint(tiltOn() ? 'Weiter setzt die aktuelle Haltung als Mitte' : '');
    hintEl.firstChild || 0;
  }, 1);
}
function resultScreen(ok) {
  show(d => {
    const cup = G.kind === 'cup',
      last = G.stage === STAGES.length - 1,
      champ = ok && cup && last && G.pos === 1;
    const line = (a, b, c = '#fff') => {
      const r = row(pxText(a, 1, '#b9a9d6'), pxText(b, 1, c));
      return r;
    };
    d.append(
      pxText(
        !ok ? 'Zeit ist um' : champ ? 'Rallyemeister!' : cup && last ? 'Endstand' : STAGES[G.stage].name,
        3,
        ok ? '#ffe27a' : '#ff6b4a',
      ),
    );
    if (ok && cup) d.append(pxText('Platz ' + G.pos, 4, champ ? '#9be36b' : '#fff'));
    if (ok)
      d.append(
        line('Gesamtzeit', fmt(G.total) + (G.rec ? '  Rekord!' : ''), G.rec ? '#9be36b' : '#fff'),
        line('Schnitt', Math.round(((world.T.goal - world.T.start) / G.total) * 3.6) + ' km/h'),
      );
    if (ok && cup && last) d.append(line('Rallye', G.cup.map(c => fmt(c.t)).join('  ')));
    if (!ok) d.append(pxText('Auf Leicht gibt es mehr Zeit', 1, '#fff'));
    d.append(
      sp(),
      row(
        ...(ok && cup && !last
          ? [btn('Weiter: ' + STAGES[G.stage + 1].name, () => begin(G.stage + 1, 'cup', G.pos), { go: 1, k: 1 })]
          : [
              btn('Nochmal', () => (cup && ok ? ((G.cup = []), begin(0, 'cup', 15)) : begin(G.stage, G.kind, G.start)), {
                go: 1,
                k: 1,
              }),
            ]),
        btn('Menü', titleScreen),
      ),
    );
  }, 1);
}
{
  const b = document.createElement('button');
  b.id = 'pauseBtn';
  b.type = 'button';
  b.setAttribute('aria-label', 'Pause');
  const c = canvas(14, 14),
    x = c.getContext('2d');
  c.className = 'px';
  c.style.cssText = 'width:calc(var(--u)*14);height:calc(var(--u)*14)';
  x.fillStyle = '#1b1420';
  x.fillRect(1, 1, 5, 13);
  x.fillRect(9, 1, 5, 13);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 5, 12);
  x.fillRect(8, 0, 5, 12);
  b.append(c);
  b.style.right = 'var(--sr)';
  b.addEventListener('click', pause);
  ui.append(b);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    keepAwake(false);
    SND.ctx?.suspend();
  } else SND.ctx?.resume().catch(() => {});
});

/* ---------- Hauptschleife ---------- */
let last = 0,
  acc = 0,
  wartet = false;
/* Solange die Fotos einer Etappe noch laden, liegt ein ruhiges Bild darüber und der Start wartet.
   Bei schlechtem Netz geht es nach zwölf Sekunden trotzdem los, die Bilder kommen dann nach */
const vorhang = $('lade');
vorhang.append(pxText('Etappe wird geladen', 1, '#b9a9d6'));
function vorhangAuf(now) {
  world.seit ??= now;
  wartet = !world.fertig && now - world.seit < 12000;
  vorhang.classList.toggle('an', wartet);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (window.__hold) return;
  const ms = now - last;
  vorhangAuf(now);
  step(Math.min(0.05, ms / 1000 || 0));
  last = now;
  autoDetail(ms);
}
/* Schafft das Handy über drei Sekunden keine 45 Bilder, wird das 3D-Bild eine Stufe gröber.
   Bringt das nichts, bremst etwas anderes (etwa der Stromsparmodus): dann zurück und nicht weiter probieren */
let slowN = 0,
  slowT = 0,
  before = 0,
  settled = false;
function autoDetail(ms) {
  if (settled || G.mode !== 'race' || G.paused || G.t < 1 || ms > 250) return void (slowN = slowT = 0);
  slowN++;
  slowT += ms;
  if (slowT < 3000) return;
  const avg = slowT / slowN;
  slowN = slowT = 0;
  if (avg > 22 && OPT.grafik === 0 && !VIEW.schonen) {
    /* zuerst die teuren Lichteffekte weglassen, erst danach gröbere Pixel */
    VIEW.schonen = true;
    return;
  }
  if (before && avg > before * 0.88) {
    VIEW.grob--;
    settled = true;
    layout();
  } else if (avg > 22 && VIEW.gH > 170) {
    before = avg;
    VIEW.grob = (VIEW.grob || 0) + 1;
    layout();
  } else before = 0;
}
function step(dt) {
  if (gl.isContextLost()) return;
  checkFlip();
  readInput(dt);
  if (!G.paused && !wartet) {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      remember();
      tick(DT);
    }
  }
  if (G.mode === 'race' && !G.paused && !G.over) driveSound(soundState(dt));
  renderBetween(dt, G.paused ? 1 : acc / DT);
  drawHud();
}
if (!gl) {
  document.body.textContent = 'Dieses Spiel braucht WebGL 2. Das gibt es am iPhone ab iOS 15 und in jedem aktuellen Browser.';
} else {
  glc.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    pause();
  });
  glc.addEventListener('webglcontextrestored', () => {
    world = null;
    for (const k in BILD) delete BILD[k];
    assets();
    buildWorld(G.stage);
  });
  assets();
  layout();
  titleScreen();
  autoCheck();
  requestAnimationFrame(frame);
  /* Zugriff für tests/ und die Browserkonsole */
  window.__game = {
    G,
    IN,
    VIEW,
    OPT,
    step,
    begin,
    get P() {
      return P;
    },
    get world() {
      return world;
    },
    get rivals() {
      return rivals;
    },
    tick,
    tiltAngle,
    onOrient,
  };
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
