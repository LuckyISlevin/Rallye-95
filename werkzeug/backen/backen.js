/* Startet einen lokalen Server über die Quellpakete und lässt pflanzen.js im Browser rendern (Aufruf siehe README) */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const [src, out, only = ''] = process.argv.slice(2), Q = path.resolve(src), Z = path.resolve(out);
const TYP = { js: 'text/javascript', json: 'application/json', html: 'text/html', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', glb: 'model/gltf-binary' };
(async () => {
  const s = http.createServer((q, a) => {
    const u = decodeURIComponent(q.url.split('?')[0]), [root, rest] = u.startsWith('/werk/') ? [__dirname, u.slice(6)] : u.startsWith('/spiel/') ? [path.join(__dirname, '../../js'), u.slice(7)] : u.startsWith('/bilder/') ? [path.join(__dirname, '../../bilder'), u.slice(8)] : [Q, u], f = path.join(root, rest);
    if (!f.startsWith(root) || !fs.existsSync(f)) return a.writeHead(404).end();
    a.writeHead(200, { 'content-type': TYP[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(f));
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => console.log('FEHLER', e.message));
  p.on('console', m => /GPU stall|swiftshader/i.test(m.text()) || console.log(m.text().slice(0, 300)));
  await p.goto(`http://127.0.0.1:${s.address().port}/werk/seite.html`);
  await p.waitForFunction('window.liste');
  for (const n of await p.evaluate('liste')) {
    if (only && !only.split(',').some(k => n.startsWith(k))) continue;
    const t = Date.now(), r = await p.evaluate(n => backe(n), n);
    for (const k of ['farbe', 'normale']) fs.writeFileSync(`${Z}/${n}.${k}.png`, Buffer.from(r[k].split(',')[1], 'base64'));
    fs.writeFileSync(`${Z}/${n}.json`, JSON.stringify({ w: r.w, h: r.h }));
    console.log(n, r.w.toFixed(1), r.h.toFixed(1), Date.now() - t, 'ms');
  }
  await b.close();
  s.close();
})();
