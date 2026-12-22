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
  musik: ['Musik', ['Aus', 'An']],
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
  const c = canvas(204, 40),
    x = c.getContext('2d');
  c.className = 'px';
  c.style.cssText = 'width:calc(var(--u)*204);height:calc(var(--u)*40)';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', "Schotter '95");
  const t = canvas(204, 40),
    y = t.getContext('2d');
  text(y, 'Schotter', 0, 0, 4, '#fff', 0, null);
  y.globalCompositeOperation = 'source-atop';
  ['#fff3b8', '#ffe27a', '#ffc24a', '#ff9a3c', '#f06a2e', '#d5382c', '#d5382c'].forEach((k, i) => {
    y.fillStyle = k;
    y.fillRect(0, i * 4, 204, 4);
  });
  const o = canvas(204, 40),
    z = o.getContext('2d');
  text(z, 'Schotter', 0, 0, 4, '#1b1420', 0, null);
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
      s = pxText("Pixel-Rallye '95", 1, '#fff');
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
      row(btn('Zeitfahren', stageScreen), btn('Optionen', optScreen)),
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
  });
}
function stageScreen() {
  show(d => {
    const b = store.get('best', {});
    d.append(pxText('Zeitfahren', 3, '#ffe27a'));
    STAGES.forEach((s, i) => {
      const k = btn(s.name, () => go(() => begin(i, 'time', 1)), { k: 1 });
      k.className = 'opt';
      k.append(pxText(b[i] ? fmt(b[i]) : s.info, 1, b[i] ? '#9be36b' : '#b9a9d6'));
      k.setAttribute('aria-label', s.name + ', ' + (b[i] ? 'Bestzeit ' + fmt(b[i]) : s.info));
      d.append(k);
    });
    d.append(sp(), row(btn('Zurück', titleScreen)), hintBox());
  }, 1);
}
function optScreen() {
  show(d => {
    const g = document.createElement('div');
    g.className = 'grid';
    g.append(...['lenk', 'sens', 'level', 'cam', 'musik', 'copilot'].map(k => cyc(k)));
    d.append(pxText('Optionen', 3, '#ffe27a'), g, sp(), row(btn('Zurück', titleScreen)), hintBox());
    if (isIOS && !installed) hint('Vollbild: Teilen, dann zum Home-Bildschirm');
  }, 1);
}
function pause() {
  if (G.mode !== 'race' || G.over || G.paused) return;
  G.paused = true;
  engine(false, 0, 0, 0, '', 0);
  MUS.on = false;
  if (window.speechSynthesis)
    try {
      speechSynthesis.cancel();
    } catch {}
  show(d => {
    const g = document.createElement('div');
    g.className = 'grid';
    g.append(...['lenk', 'sens', 'cam', 'musik'].map(k => cyc(k)));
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
            MUS.on = !!OPT.musik;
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
      last = G.stage === 2,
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
        line('Beste Runde', fmt(G.best)),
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
  if (G.mode === 'race' && !G.paused && !G.over) {
    const g = Math.max(
        1,
        GEARS.findIndex(v => P.v < v),
      ),
      a = GEARS[g - 1],
      b = g === 5 ? 58 : GEARS[g],
      w =
        G.t < 0 ? (IN.gas ? 0.75 : 0.15) : clamp(0.35 + ((Math.max(0, P.v) - a) / (b - a)) * 0.62 - (g === 1 ? 0.2 : 0), 0.12, 1);
    G.rpm = lerp(G.rpm || 0, w, Math.min(1, dt * 12));
    engine(true, G.rpm, P.inp.gas, Math.abs(P.slip), P.air ? '' : Math.abs(P.lat) > HW ? 'rand' : P.surf, Math.abs(P.v));
  }
  musicTick();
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
