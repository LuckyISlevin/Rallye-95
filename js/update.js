'use strict';
/* ---------- Versionsprüfung und Update ---------- */
const UPD = { neu: null, last: 0 };
const newer = (a, b) => {
  const [x, y] = [a, b].map(v => v.split('.').map(Number)),
    i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
/* Fragt immer den Server. Ergebnis: 'neu', 'aktuell' oder 'offline' */
async function checkUpdate() {
  UPD.last = Date.now();
  try {
    /* ?frisch umgeht Browser-, Server- und Offline-Cache */
    const r = await fetch('js/version.js?frisch=' + UPD.last, { cache: 'no-store' }),
      v = r.ok && (await r.text()).match(/VERSION = '([\d.]+)'/)?.[1];
    if (!v) return 'offline';
    UPD.neu = newer(v, VERSION) ? v : null;
    return UPD.neu ? 'neu' : 'aktuell';
  } catch {
    return 'offline';
  }
}
/* Lädt erst alle Dateien neu und startet nur dann, wenn alles da ist. Sonst läuft die alte Version weiter */
async function runUpdate() {
  const files = [...document.querySelectorAll('script[src],link[href]')].map(e => e.src || e.href);
  try {
    const res = await Promise.all(['./', 'js/music.js', ...files].map(f => fetch(f, { cache: 'reload' })));
    if (!res.every(r => r.ok)) return false;
    await (await navigator.serviceWorker?.getRegistration())?.update().catch(() => {});
  } catch {
    return false;
  }
  location.reload();
  return true;
}
