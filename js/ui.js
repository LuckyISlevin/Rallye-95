'use strict';
/* ---------- Menüs ---------- */
const ui = $('ui');
function btn(label, fn, o = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', norm(label) === label ? label : label);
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
function logo() {
  const c = canvas(220, 40),
    x = c.getContext('2d');
  c.className = 'px';
  c.style.cssText = 'width:calc(var(--u)*220);height:calc(var(--u)*40)';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', 'Rallye-95');
  const t = canvas(220, 40),
    y = t.getContext('2d');
  text(y, 'Rallye-95', 0, 0, 4, '#fff', 0, null);
  y.globalCompositeOperation = 'source-atop';
  ['#fff3b8', '#ffe27a', '#ffc24a', '#ff9a3c', '#f06a2e', '#d5382c', '#d5382c'].forEach((k, i) => {
    y.fillStyle = k;
    y.fillRect(0, i * 4, 220, 4);
  });
  const o = canvas(220, 40),
    z = o.getContext('2d');
  text(z, 'Rallye-95', 0, 0, 4, '#1b1420', 0, null);
  for (let i = 5; i > 0; i--) x.drawImage(o, i > 3 ? 3 : i, i);
  x.drawImage(t, 0, 0);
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
      s = pxText('Pixel-Rallyespiel', 1, '#fff');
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
    g.append(...['lenk', 'sens', 'level', 'cam', 'musikVol', 'fxVol', 'copilot'].map(k => cyc(k)), versionButton());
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
  acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (window.__hold) return;
  step(Math.min(0.05, (now - last) / 1000 || 0));
  last = now;
}
function step(dt) {
  if (gl.isContextLost()) return;
  checkFlip();
  readInput(dt);
  if (!G.paused) {
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      tick(DT);
    }
  }
  if (G.mode === 'race' && !G.paused && !G.over) driveSound(soundState(dt));
  render(dt);
  drawHud();
}
if (!gl) {
  document.body.textContent = 'Dieses Spiel braucht WebGL. Bitte in einem aktuellen Browser öffnen.';
} else {
  glc.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    pause();
  });
  glc.addEventListener('webglcontextrestored', () => {
    world = null;
    for (const k in roadT) delete roadT[k];
    const m = G.mode,
      s = G.stage;
    assets();
    buildWorld(s);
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
