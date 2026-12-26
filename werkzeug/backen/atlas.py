"""Packt die gerenderten Bildtafeln je Etappe in einen Atlas: Farbe, Deckung und Normalen getrennt.
Aufruf: python3 -I atlas.py <tafeln> <ziel bilder> <ziel js/tafeln.js>"""
import json
import sys
import numpy as np
from PIL import Image
V, Z, JS = sys.argv[1:4]
N = 2048
M = [f'mensch{i}' for i in range(1, 10)]
SETS = {
    'duenental': ['kaktus1', 'kaktus2', 'kaktus3', 'akazie1', 'akazie2', 'dorn1', 'busch1', 'fels1', 'fels2', 'fels3', 'halme1', 'halme2', 'kamel1'],
    'kueste': ['zypresse1', 'zypresse2', 'palme1', 'palme2', 'kiefer2', 'busch1', 'busch2', 'fels1', 'fels3', 'halme1', 'gras2', 'ziege1'],
    'bayerwald': ['fichte1', 'fichte2', 'fichte3', 'birke1', 'laub1', 'laub2', 'busch1', 'busch2', 'fels1', 'gras1', 'gras2', 'hirsch1'],
    'alpenpass': ['fichte1', 'fichte2', 'fichte3', 'schneefichte1', 'schneefichte2', 'birke2', 'busch1', 'fels1', 'fels2', 'gras1', 'gras2', 'kuh1'],
    'polarnacht': ['schneefichte1', 'schneefichte2', 'schneefichte3', 'schneebusch1', 'schneefels1', 'schneefels2', 'schneegras1', 'hirsch1'],
}
# Größe im Atlas und Farbkorrektur (Helligkeit, Sättigung, Farbstich) je Art
GR = {'busch': 0.55, 'dorn': 0.5, 'schneebusch': 0.6, 'fels': 0.42, 'schneefels': 0.42, 'gras': 0.42, 'halme': 0.42, 'schneegras': 0.35, 'mensch': 0.27, 'hirsch': 0.3, 'kuh': 0.32, 'ziege': 0.3, 'kamel': 0.36, 'kaktus': 0.7}
FA = {'fichte': (1.75, 0.8, (1, 1, 1.08)), 'kiefer': (1.7, 0.85, (1.02, 1, 1)), 'zypresse': (1.8, 0.8, (1, 1, 1.05)), 'busch': (1.3, 0.62, (1.1, 1, 0.92)), 'laub': (1.35, 0.7, (1.08, 1, 0.9)), 'birke': (1.35, 0.68, (1.05, 1, 1)), 'akazie': (1.3, 0.55, (1.14, 1, 0.92)), 'dorn': (1.25, 0.5, (1.18, 1, 0.9)), 'fels': (1.7, 0.8, (1, 1, 1)), 'palme': (1.15, 0.85, (1, 1, 1)), 'schneefichte': (1.12, 0.9, (1, 1, 1)), 'kaktus': (0.9, 0.62, (1, 1, 1))}
art = lambda n: n.rstrip('0123456789')
out = {}
for st, names in SETS.items():
    pics = {}
    for n in names + M:
        im = Image.open(f'{V}/{n}.farbe.png').convert('RGBA')
        pics[n] = (im, Image.open(f'{V}/{n}.normale.png').convert('RGB'), json.load(open(f'{V}/{n}.json')))
    def pack(s):
        L = []
        for n, (im, _, _) in pics.items():
            k = s * GR.get(art(n), 1) * 1024 / max(im.size)
            L.append((n, max(8, round(im.width * k)), max(8, round(im.height * k))))
        L.sort(key=lambda t: -t[2])
        free, pos = [(0, 0, N, N)], {}
        for n, w, h in L:
            w2, h2 = w + 12, h + 12
            b = min((f for f in free if f[2] >= w2 and f[3] >= h2), key=lambda f: min(f[2] - w2, f[3] - h2), default=None)
            if not b: return None
            x, y = b[:2]
            pos[n] = (x + 6, y + 6, w, h)
            nf = []
            for a in free:
                if x >= a[0] + a[2] or x + w2 <= a[0] or y >= a[1] + a[3] or y + h2 <= a[1]: nf.append(a); continue
                if x > a[0]: nf.append((a[0], a[1], x - a[0], a[3]))
                if x + w2 < a[0] + a[2]: nf.append((x + w2, a[1], a[0] + a[2] - x - w2, a[3]))
                if y > a[1]: nf.append((a[0], a[1], a[2], y - a[1]))
                if y + h2 < a[1] + a[3]: nf.append((a[0], y + h2, a[2], a[1] + a[3] - y - h2))
            free = [a for a in nf if not any(b != a and b[0] <= a[0] and b[1] <= a[1] and b[0] + b[2] >= a[0] + a[2] and b[1] + b[3] >= a[1] + a[3] for b in nf)]
        return pos
    lo, hi = 0.2, 1.6
    for _ in range(12):
        m = (lo + hi) / 2
        if pack(m): lo = m
        else: hi = m
    pos = pack(lo)
    F, A, Nn = np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32), np.full((N, N, 3), (0.5, 0.5, 1), np.float32)
    uv = {}
    for n, (x, y, w, h) in pos.items():
        im, nr, sz = pics[n]
        a = np.asarray(im, np.float32) / 255
        pm = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], 2)
        rs = lambda t: np.stack([np.asarray(Image.fromarray(t[..., k]).resize((w, h), Image.BOX if w < im.width else Image.BILINEAR)) for k in range(t.shape[2])], 2)
        q, nq = rs(pm), rs(np.asarray(nr, np.float32) / 255 * a[..., 3:])
        al = q[..., 3]
        c = q[..., :3] / np.maximum(al, 1e-3)[..., None]
        g, sat, ti = FA.get(art(n), (1, 1, (1, 1, 1)))
        if art(n) == 'fels': ti = {'duenental': (1.35, 0.98, 0.72), 'kueste': (1.12, 1, 0.86), 'alpenpass': (0.98, 1, 1.12)}.get(st, ti); sat = 0.35 if st != 'bayerwald' else 0.8
        l = c.mean(2, keepdims=True)
        c = np.clip((l + (c - l) * sat) * (g * np.array(ti, np.float32)), 0, 1)
        F[y:y + h, x:x + w] = c * (al > 0.02)[..., None]; A[y:y + h, x:x + w] = al
        Nn[y:y + h, x:x + w] = np.where(al[..., None] > 0.02, nq / np.maximum(al, 1e-3)[..., None], Nn[y:y + h, x:x + w])
        uv[n] = [round(v / N, 5) for v in (x, y, x + w, y + h)] + [round(sz['w'] / sz['h'], 3)]
    # Farbe über den Rand hinaus fortsetzen, damit entfernte Bäume keine dunklen Säume bekommen
    w = (A > 0.25).astype(np.float32)[..., None]
    f, ws, lv = F * w, w, []
    while f.shape[0] > 4:
        lv.append((f, ws))
        p = lambda t: (t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2])
        f, ws = p(f), p(ws)
        k = 1 / np.maximum(ws, 1); f, ws = f * k, ws * k
    o = f / np.maximum(ws, 1e-4)
    for f, ws in reversed(lv):
        o = np.repeat(np.repeat(o, 2, 0), 2, 1)
        o = np.where(ws > 0.01, f / np.maximum(ws, 0.01) * np.minimum(ws, 1) + o * (1 - np.minimum(ws, 1)), o)
    I = lambda t: Image.fromarray(np.uint8(np.clip(t, 0, 1) * 255 + 0.5))
    I(o).save(f'{Z}/tafel-{st}.webp', quality=76, method=6)
    I(A).save(f'{Z}/tafel-{st}-a.webp', quality=70, method=6)
    I(Nn).resize((N // 2, N // 2), Image.BOX).save(f'{Z}/tafel-{st}-n.webp', quality=78, method=6)
    out[st] = uv
    print(st, round(lo, 2), f'{np.mean(A > 0):.2f}')
open(JS, 'w').write("'use strict';\n/* Erzeugt von werkzeug/backen/atlas.py: Lage der Bildtafeln im Atlas [u0, v0, u1, v1, Breite zu Höhe] */\nconst TAFELN = " + json.dumps(out) + ';\n')
