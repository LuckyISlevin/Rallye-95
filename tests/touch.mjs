// Prüft mit echten Touch-Eingaben in mehreren Displaygrößen: jede Taste löst genau ihre Funktion aus,
// Lenken geht in die richtige Richtung, Bremse bei Stillstand fährt rückwärts, Neigen lenkt, offline läuft weiter.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  webmanifest: 'application/manifest+json',
};
let serverVersion = null; // gesetzt = auf dem Server liegt schon ein neuerer Stand
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.replace(/^\/spiel\//, '') || 'index.html'; // Unterordner wie bei GitHub Pages
  try {
    let body = await readFile(root + path);
    if (serverVersion && path === 'js/version.js') body = String(body).replace(/'[\d.]+'/, `'${serverVersion}'`);
    res.writeHead(200, { 'content-type': types[path.split('.').pop()], 'cache-control': 'max-age=600' }).end(body); // wie GitHub Pages
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
await new Promise(r => server.once('listening', r));
const url = `http://localhost:${server.address().port}/spiel/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/* malen = false: Die Prüfung braucht kein Bild. Zeichnen ohne Grafikkarte würde sie nur bremsen */
async function open(width, height, opt, malen = false) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  page.on('pageerror', e => {
    throw e;
  });
  page.on('response', r => assert.ok(r.ok(), `${r.url()} ${r.status()}`));
  await page.addInitScript(o => {
    window.__hold = 1;
    localStorage.setItem('rallye95.opt', JSON.stringify(o));
    DeviceMotionEvent.requestPermission = async () => {
      setInterval(
        () => dispatchEvent(Object.assign(new Event('deviceorientation'), window.__lage ?? { beta: 0, gamma: -60 })),
        20,
      );
      return 'granted';
    };
  }, opt);
  await page.goto(url);
  if (!malen) await page.evaluate(() => void (render = () => {}));
  return page;
}

async function buttons([width, height, inset]) {
  const page = await open(width, height, { lenk: 'tasten' });
  await page.evaluate(i => {
    const s = document.getElementById('safe').style,
      land = innerWidth > innerHeight;
    s.padding = land ? `0 ${i}px` : `${i}px 0`;
    dispatchEvent(new Event('resize'));
    __game.begin(0, 'time', 1);
    for (let n = 0; n < 600; n++) __game.tick(1 / 120);
  }, inset);
  const cdp = await page.context().newCDPSession(page);
  const g = await page.evaluate(() => ({
    p: pads(),
    u: VIEW.u,
    y: VIEW.H - VIEW.sb / VIEW.u - 28,
    rot: VIEW.rot,
    vw: innerWidth,
  }));
  const press = async (k, f = 0.5) => {
    const x = (g.p[k][0] + g.p[k][1] * f) * g.u,
      y = g.y * g.u;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g.rot ? { x: g.vw - y, y: x } : { x, y }] });
  };
  const release = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  for (const k in g.p)
    for (const f of [0.05, 0.5, 0.95]) {
      await press(k, f);
      const hit = await page.evaluate(() =>
        Object.entries({ L: IN.l, R: IN.r, B: IN.bT, G: IN.gT })
          .filter(e => e[1])
          .map(e => e[0])
          .join(),
      );
      await release();
      assert.equal(hit, k, `${width}x${height}: Taste ${k} bei ${f}`);
    }
  const hold = async (k, sec) => {
    await press(k);
    const r = await page.evaluate(s => {
      const h = __game.P.h;
      for (let i = 0; i < s * 60; i++) __game.step(1 / 60);
      return { v: __game.P.v, dh: __game.P.h - h };
    }, sec);
    await release();
    await page.evaluate(() => {
      for (let i = 0; i < 20; i++) __game.step(1 / 60);
    }); // Lenkung zurück zur Mitte
    return r;
  };
  assert.ok((await hold('G', 2)).v > 15);
  assert.ok((await hold('R', 0.4)).dh < -0.05, 'rechts');
  assert.ok((await hold('L', 0.4)).dh > 0.05, 'links');
  assert.ok((await hold('B', 4)).v < -5, 'rückwärts');
  await page.close();
}

async function tilt() {
  const page = await open(844, 390, { lenk: 'neigen' });
  await page.getByRole('button', { name: 'Meisterschaft' }).tap();
  await page.waitForFunction(() => __game.G.mode === 'race');
  for (const [beta, sign] of [
    [20, 1],
    [-20, -1],
  ]) {
    await page.evaluate(b => {
      window.__lage = { beta: b, gamma: -60 };
    }, beta);
    await page.waitForTimeout(100);
    const s = await page.evaluate(() => {
      __game.step(1 / 60);
      return IN.steer;
    });
    assert.ok(s * sign > 0.3, `Neigung ${beta} ergibt ${s}`);
  }
  await page.close();
}

async function sound() {
  const page = await open(844, 390, { lenk: 'tasten', copilot: 0 });
  await page.getByRole('button', { name: 'Meisterschaft' }).tap();
  for (const stage of [0, 1, 2, 3, 4]) {
    await page.evaluate(s => __game.begin(s, 'cup', 15), stage);
    await page.waitForFunction(s => MUS.playing === STAGES[s].tune, stage, { polling: 100 });
  }
  const level = await page.evaluate(async () => {
    const ear = SND.ctx.createAnalyser(),
      d = new Float32Array(2048),
      peak = () => (ear.getFloatTimeDomainData(d), Math.max(...d.map(Math.abs)));
    SND.out.connect(ear);
    for (const k in SFX) SFX[k](5);
    for (let i = 0; i < 240; i++) __game.step(1 / 60);
    await new Promise(r => setTimeout(r, 300));
    return [SND.ctx.state, peak()];
  });
  assert.equal(level[0], 'running');
  assert.ok(level[1] > 0.02, `Pegel ${level[1]}`);
  await page.close();
}

/* Jede Etappe vom Start bis ins Ziel: Restkilometer sinken, alle Checkpoints zählen, Bestzeit wird gespeichert */
async function stages() {
  const page = await open(844, 390, { lenk: 'tasten', copilot: 0 }, true);
  const runs = await page.evaluate(() => {
    window.__auto = 1;
    return STAGES.map((st, i) => {
      __game.begin(i, 'time', 1);
      let left = Infinity,
        rising = 0;
      for (let n = 0; n < 120 * 200 && !G.over; n++) {
        __game.tick(1 / 120);
        if (n % 2400 === 0) __game.step(1 / 60); // ab und zu auch zeichnen
        const now = world.T.goal - P.s;
        if (now > left + 5) rising++;
        left = Math.min(left, now);
      }
      return { id: st.id, over: G.over, cp: G.cp, cps: world.T.cps.length, rising, best: store.get('zeiten', {})[st.id] };
    });
  });
  assert.equal(runs.length, 5);
  for (const r of runs) {
    assert.equal(r.over, 1, `${r.id} nicht im Ziel`);
    assert.equal(r.cp, r.cps, r.id);
    assert.equal(r.rising, 0, r.id);
    assert.ok(r.best > 40, `${r.id} ohne Bestzeit`);
  }
  await page.close();
}

/* Drift auf freier Fläche: kurz bremsen leitet ihn ein, Gas und Lenken halten ihn, geradestellen fängt ihn ab */
async function drift() {
  const page = await open(844, 390, { lenk: 'tasten', copilot: 0 });
  const runs = await page.evaluate(() => {
    const flat = { s: 300, lat: 0, h: 0, i: 75, y: 0 },
      out = [];
    at = () => ({ y: 0, h: 0 });
    for (const surf of ['schotter', 'asphalt', 'matsch', 'schnee', 'eis'])
      for (const dir of [1, -1]) {
        locate = () => ({ ...flat, surf });
        const c = { ...newCar(world.T, 300, 0, CARS[0]), x: 0, y: 0, z: 0, h: 0, vz: 28, v: 28, surf },
          go = (sec, steer, gas, brake) => {
            for (let i = 0; i < sec * 120; i++) {
              const h = c.h;
              stepCar(world.T, c, { steer, gas, brake }, 1 / 120);
              const rate = wrapA(c.h - h) * 120;
              jerk = Math.max(jerk, Math.abs(rate - last));
              last = rate;
            }
          };
        let jerk = 0,
          last = 0;
        go(1, dir, 1, 0);
        const grip = c.drift;
        go(0.12, dir, 1, 1);
        go(2, dir, 1, 0);
        const held = c.drift * c.beta,
          speed = Math.hypot(c.vx, c.vz);
        go(1.2, 0, 1, 0);
        out.push({ surf, dir, grip, held, speed, after: c.drift, slip: Math.abs(c.slip), yaw: Math.abs(c.yaw), jerk });
      }
    return out;
  });
  for (const r of runs) {
    const m = JSON.stringify(r);
    assert.equal(r.grip, 0, 'Drift ohne Bremse: ' + m);
    assert.ok(r.held * r.dir > 0.4 && r.held * r.dir < 0.8, 'Drift hält nicht: ' + m);
    assert.ok(r.jerk < 0.25, 'Drift ruckt: ' + m);
    assert.ok(r.speed > 18, 'Drift bremst zu stark: ' + m);
    assert.ok(r.after === 0 && r.slip < 1.5 && r.yaw < 0.1, 'Drift nicht abgefangen: ' + m);
  }
  await page.close();
}

/* Auffahren auf einen Gegner: Die Kamera auf der Motorhaube muss immer hinter seinem Heck bleiben */
async function bumper() {
  const page = await open(844, 390, { lenk: 'tasten', copilot: 0, cam: 1 });
  const [gap, hits] = await page.evaluate(() => {
    __game.begin(0, 'cup', 2);
    window.__auto = () => ({ steer: 0, gas: 1, brake: 0 });
    G.t = 1;
    const r = rivals[0];
    let gap = Infinity,
      hits = 0;
    for (let n = 0; n < 240; n++) {
      r.lat = P.lat;
      __game.tick(1 / 120);
      if (P.hit) hits++;
      const f = [Math.sin(P.h), Math.cos(P.h)];
      gap = Math.min(gap, (r.x - P.x) * f[0] + (r.z - P.z) * f[1] - ZL - 0.5);
      r.v = Math.min(r.v, 4);
    }
    return [gap, hits];
  });
  assert.ok(hits > 0, 'kein Kontakt');
  assert.ok(gap > 0.8, `Kamera nur ${gap} m hinter dem Heck`);
  await page.close();
}

async function offline() {
  const page = await open(844, 390, {});
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload(); // erst ein Seitenaufruf holt alle Bilder in den Speicher
  await page.waitForFunction(async () => !!(await (await caches.open('rallye95')).match('bilder/himmel-polarnacht.jpg')), null, {
    polling: 200,
  });
  await page.context().setOffline(true);
  await page.reload();
  const fehlt = await page.evaluate(async () => {
    const warn = console.warn,
      out = [];
    console.warn = m => out.push(m);
    for (let s = 0; s < 5; s++) {
      buildWorld(s);
      await world.da;
    }
    console.warn = warn;
    return out;
  });
  assert.deepEqual(fehlt, [], 'Bilder fehlen ohne Netz');
  await page.close();
}

async function update(withWorker) {
  serverVersion = null;
  const page = await open(844, 390, {}),
    text = () => page.evaluate(() => document.getElementById('live').textContent),
    search = page.getByRole('button', { name: /^Version/ });
  if (withWorker) {
    await page.evaluate(() => navigator.serviceWorker.register('sw.js'));
    await page.waitForFunction(() => navigator.serviceWorker.controller);
  }
  await page.getByRole('button', { name: 'Optionen' }).tap();
  await search.tap();
  await page.waitForFunction(() => document.getElementById('live').textContent);
  assert.equal(await text(), 'Du hast die neueste Version');
  await page.context().setOffline(true);
  await search.tap();
  await page.waitForFunction(() => document.getElementById('live').textContent === 'Keine Verbindung');
  await page.context().setOffline(false);
  serverVersion = '99.0.0';
  await search.tap();
  await page.getByRole('button', { name: 'Update laden: 99.0.0' }).tap();
  await page.waitForFunction(() => VERSION === '99.0.0');
  assert.equal(await text(), 'Aktualisiert auf Version 99.0.0');
  await page.close();
}

try {
  await Promise.all([
    ...[
      [844, 340, 47],
      [667, 300, 0],
      [390, 664, 0],
      [1024, 700, 0],
    ].map(buttons),
    tilt(),
    sound(),
    stages(),
    bumper(),
    drift(),
  ]);
  await offline();
  await update(false);
  await update(true);
  console.log('Alles in Ordnung');
} finally {
  await browser.close();
  server.close();
}
