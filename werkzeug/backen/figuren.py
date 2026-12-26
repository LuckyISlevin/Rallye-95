"""Zuschauer und Tiere aus weich verschmolzenen Grundkörpern, gerendert wie pflanzen.js: Farbe mal Umgebungsschatten, Normalen.
Aufruf: python3 -I figuren.py <ziel>"""
import json
import sys
import numpy as np
from PIL import Image
Z = sys.argv[1]
hx = lambda c: [(int(c[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


def render(name, prims, w, h, ppm):
    """prims: (a, b, ra, rb, farbe, k) Rundkegel von a nach b, k = Verschmelzung mit den vorigen"""
    A = np.array([p[0] for p in prims], np.float32); B = np.array([p[1] for p in prims], np.float32)
    RA = np.array([p[2] for p in prims], np.float32); RB = np.array([p[3] for p in prims], np.float32)
    C = np.array([hx(p[4]) for p in prims], np.float32); K = [p[5] for p in prims]
    def f(P, col=False):
        d, c = None, None
        for i in range(len(prims)):
            ab, ap = B[i] - A[i], P - A[i]
            t = np.clip((ap @ ab) / max(1e-6, ab @ ab), 0, 1)
            e = np.sqrt(((ap - t[:, None] * ab) ** 2).sum(1)) - (RA[i] + (RB[i] - RA[i]) * t)
            if d is None: d, c = e, np.repeat(C[i][None], len(P), 0)
            else:
                k = K[i]
                m = np.clip(0.5 + 0.5 * (d - e) / k, 0, 1)
                d = d * (1 - m) + e * m - k * m * (1 - m)
                if col: c = np.where((m > 0.5)[:, None], C[i], c)
        return (d, c) if col else d
    S = 2
    W, H = int(w * ppm) * S, int(h * ppm) * S
    x, y = np.meshgrid((np.arange(W) + 0.5) / ppm / S - w / 2, h - (np.arange(H) + 0.5) / ppm / S)
    P = np.stack([x.ravel(), y.ravel(), np.full(W * H, 1.6)], 1).astype(np.float32)
    on = np.arange(W * H); hit = np.zeros(W * H, bool)
    for _ in range(64):
        d = f(P[on]); P[on, 2] -= d * 0.85
        done = d < 0.0025; hit[on[done]] = True
        on = on[~done & (P[on, 2] > -1.6)]
        if not len(on): break
    I = np.where(hit)[0]; Q = P[I]
    _, c = f(Q, True)
    e = 0.006
    n = np.stack([f(Q + np.eye(3, dtype=np.float32)[k] * e) - f(Q - np.eye(3, dtype=np.float32)[k] * e) for k in range(3)], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-6
    # Faltenwurf und Fell als feine Störung
    g = np.random.default_rng(7)
    w3 = sum(np.sin(Q @ (g.normal(size=3) * fr) + g.random() * 6) for fr in (18, 30, 55, 90)) / 4
    ao = np.ones(len(Q))
    for s in (0.05, 0.14, 0.3):
        ao -= np.clip(s - f(Q + (n * 0.6 + np.array([0, 0.6, 0.3], np.float32)) * s), 0, None) / s * 0.24
    a = c * (np.clip(ao, 0.25, 1) * (1 + 0.09 * w3))[:, None]
    F, N, M = np.zeros((W * H, 3)), np.zeros((W * H, 3)), np.zeros(W * H)
    F[I], N[I], M[I] = a, n, 1
    box = lambda t: t.reshape(H // S, S, W // S, S, -1).mean((1, 3))
    F, N, M = box(F), box(N), box(M)[..., 0]
    k = np.maximum(M, 1e-3)[..., None]
    F, N = np.clip(F / k, 0, 1) ** (1 / 2.2), N / k * 0.5 + 0.5
    al = np.uint8(M * 255)[..., None]
    Image.fromarray(np.concatenate([np.uint8(F * 255), al], 2)).save(f'{Z}/{name}.farbe.png')
    Image.fromarray(np.concatenate([np.uint8(np.clip(N, 0, 1) * 255), np.full_like(al, 255)], 2)).save(f'{Z}/{name}.normale.png')
    json.dump({'w': W / S / ppm, 'h': H / S / ppm}, open(f'{Z}/{name}.json', 'w'))
    print(name, W // S, H // S)


def mensch(jacke, hose, haar, haut='#c98e6e', pose=0, muetze=None, weste=None):
    p = []
    add = lambda a, b, r, s, c, k=0.02: p.append((a, b, r, s, c, k))
    schuh = '#2a2422'
    for q in (-1, 1):
        add((q * 0.10, 0.05, 0.02), (q * 0.13, 0.04, 0.13), 0.05, 0.04, schuh)
        add((q * 0.10, 0.10, 0), (q * 0.09, 0.48, 0.02), 0.052, 0.068, hose, 0.015)
        add((q * 0.09, 0.48, 0.02), (q * 0.075, 0.86, 0), 0.07, 0.098, hose, 0.03)
    add((-0.05, 0.90, 0), (0.05, 0.90, 0), 0.125, 0.125, hose, 0.05)
    add((0, 0.98, 0), (0, 1.18, 0.01), 0.15, 0.165, jacke, 0.03)
    add((-0.10, 1.34, 0), (0.10, 1.34, 0), 0.11, 0.11, jacke, 0.10)
    add((0, 1.45, 0), (0, 1.55, 0.01), 0.055, 0.052, haut, 0.02)
    add((0, 1.62, 0.02), (0, 1.69, 0.01), 0.082, 0.098, haut, 0.02)
    add((0, 1.625, 0.115), (0, 1.645, 0.105), 0.014, 0.012, haut, 0.015)
    if muetze:
        add((0, 1.735, 0), (0, 1.74, -0.01), 0.104, 0.1, muetze, 0.01)
        add((-0.04, 1.725, 0.12), (0.04, 1.725, 0.12), 0.022, 0.022, muetze, 0.02)
    else:
        add((0, 1.72, -0.03), (0, 1.74, -0.03), 0.104, 0.09, haar, 0.012)
        add((0, 1.62, -0.06), (0, 1.55, -0.07), 0.085, 0.05, haar, 0.02)
    arm = [((0.36, 1.62, 0.05), (0.27, 1.92, 0.06)), ((0.33, 1.14, 0.05), (0.14, 1.12, 0.17)), ((0.3, 1.2, 0.12), (0.09, 1.56, 0.2)), ((0.27, 1.12, -0.02), (0.29, 0.88, 0.05)), ((0.42, 1.42, 0.05), (0.52, 1.72, 0.06))][pose % 5]
    arm2 = [arm, arm, arm, arm, ((0.27, 1.12, -0.02), (0.29, 0.88, 0.05))][pose % 5]
    for q, (e, h) in ((-1, arm), (1, arm2)):
        s = (q * 0.19, 1.36, 0)
        e, h = (q * e[0], e[1], e[2]), (q * h[0], h[1], h[2])
        add(s, e, 0.068, 0.052, jacke, 0.03)
        add(e, tuple(e[i] + (h[i] - e[i]) * 0.86 for i in range(3)), 0.052, 0.042, jacke, 0.015)
        add(h, tuple(h[i] + (h[i] - e[i]) * 0.2 for i in range(3)), 0.036, 0.03, haut, 0.01)
    if pose % 5 == 2: add((-0.06, 1.62, 0.2), (0.06, 1.62, 0.2), 0.045, 0.045, '#17171a', 0.004)
    if weste:
        add((-0.085, 1.0, 0.075), (-0.095, 1.36, 0.055), 0.09, 0.075, weste, 0.02)
        add((0.085, 1.0, 0.075), (0.095, 1.36, 0.055), 0.09, 0.075, weste, 0.02)
    return p


def vierbeiner(o):
    """Seitenansicht, Kopf rechts. o: Maße in Metern"""
    p, f, d = [], o['fell'], o.get('dunkel', o['fell'])
    add = lambda a, b, r, s, c=f, k=0.05: p.append((a, b, r, s, c, k))
    L, H, R = o['laenge'], o['bein'], o['bauch']
    y = H + R * 0.8
    add((-L / 2, y, 0), (L / 2, y + o.get('steigt', 0), 0), R * 0.92, R)
    add((-L * 0.1, y - R * 0.18, 0), (L * 0.2, y - R * 0.12, 0), R, R * 0.98, o.get('bauchfarbe', f), 0.08)
    add((-L * 0.5, y + R * 0.1, 0), (-L * 0.42, y - R * 0.2, 0), R * 0.86, R * 0.8, f, 0.1)
    for x, z, v in ((-L * 0.52, 0.12, -0.05), (-L * 0.45, -0.12, 0.10), (L * 0.42, 0.12, 0.03), (L * 0.5, -0.12, -0.08)):
        b = o['beinr']
        kn = (x + v * 0.4 + (-0.06 if x < 0 else 0.02), H * 0.52, z)
        add((x, y - R * 0.3, z), kn, b * 2.0, b * 1.05, f, 0.06)
        add(kn, (x + v, 0.05, z), b * 1.0, b * 0.75, d, 0.02)
        add((x + v, 0.05, z), (x + v + 0.03, 0.02, z), b * 0.95, b, '#1c1714', 0.01)
    n0, n1, n2 = o['hals']
    add((L * 0.46, y + R * 0.2, 0), n0, R * 0.72, o['halsr'] * 1.25, f, 0.08)
    add(n0, n1, o['halsr'] * 1.25, o['halsr'], f, 0.05)
    hr = o['kopfr']
    add(n1, n2, hr, hr * 0.62, f, 0.03)
    add(n2, (n2[0] + hr * 0.25, n2[1] - hr * 0.1, 0), hr * 0.6, hr * 0.55, o.get('maul', '#241c18'), 0.02)
    for z in (-1, 1): add((n1[0] - hr * 0.3, n1[1] + hr * 0.7, z * hr * 0.6), (n1[0] - hr * 0.9, n1[1] + hr * 1.25, z * hr * 1.3), hr * 0.3, hr * 0.16, f, 0.01)
    add((n1[0] + hr * 0.4, n1[1] + hr * 0.42, hr * 0.78), (n1[0] + hr * 0.42, n1[1] + hr * 0.42, hr * 0.8), hr * 0.13, hr * 0.13, '#0c0a08', 0.004)
    s = o['schwanz']
    add((-L * 0.5 - R * 0.75, y + R * 0.4, 0), (-L * 0.5 - R * 0.95, y + R * 0.4 - s, 0), 0.035, 0.03, f, 0.03)
    for a in o.get('extra', []): add(*a)
    return p


farben = [('#a8322c', '#2c3448', '#3a2a1e', 0, None), ('#2f5d9a', '#54504a', '#6e4a28', 2, '#c8402c'), ('#d8a52c', '#28303e', '#1c1612', 4, None), ('#3f6b48', '#5e4f3e', '#8a6a42', 1, '#e8e4da'), ('#e6e2da', '#33456a', '#2a1e16', 0, '#2c4f8c'), ('#403c48', '#24242c', '#a08058', 3, None), ('#c8602c', '#6a6458', '#241a14', 2, None), ('#6a3f7c', '#2a2c34', '#4a3020', 4, '#33333a'), ('#4a4a50', '#2c3040', '#2a2018', 3, '#d8c23c')]
for i, (j, h, hr, po, mu) in enumerate(farben):
    render(f'mensch{i + 1}', mensch(j, h, hr, ('#c98e6e', '#a86e4e', '#d8a084')[i % 3], po, mu, '#e07818' if i == 8 else None), 1.16, 2.04, 125)
geweih = []
for z in (-1, 1):
    r = [(1.0, 1.92, z * 0.05), (0.86, 2.12, z * 0.2), (0.9, 2.38, z * 0.3), (1.06, 2.52, z * 0.3)]
    geweih += [(r[i], r[i + 1], 0.024 - i * 0.004, 0.02 - i * 0.004, '#b49a70', 0.01) for i in range(3)]
    geweih += [(r[1], (1.12, 2.2, z * 0.24), 0.017, 0.008, '#b49a70', 0.01), (r[2], (1.14, 2.36, z * 0.36), 0.015, 0.007, '#b49a70', 0.01), (r[0], (1.2, 1.98, z * 0.1), 0.016, 0.007, '#b49a70', 0.01)]
render('hirsch1', vierbeiner(dict(fell='#8a5c38', dunkel='#5c4230', bauchfarbe='#a67c56', laenge=0.95, bein=0.78, bauch=0.27, beinr=0.04, hals=((0.74, 1.42, 0), (0.98, 1.78, 0), (1.26, 1.66, 0)), halsr=0.1, kopfr=0.11, schwanz=0.12, extra=geweih)), 2.9, 2.6, 130)
kuh = [((-0.3, 1.18, 0.22), (0.05, 1.05, 0.24), 0.16, 0.13, '#e8e0d2', 0.02), ((0.5, 1.2, 0.2), (0.55, 1.05, 0.2), 0.13, 0.12, '#e8e0d2', 0.02), ((-0.5, 0.66, 0.05), (-0.42, 0.62, 0.05), 0.11, 0.09, '#d8a890', 0.03)] + [((1.02, 1.5, z * 0.1), (1.04, 1.62, z * 0.24), 0.028, 0.012, '#d8cdb8', 0.01) for z in (-1, 1)]
render('kuh1', vierbeiner(dict(fell='#7c4224', dunkel='#e0d6c6', laenge=1.35, bein=0.66, bauch=0.36, beinr=0.055, hals=((0.95, 1.3, 0), (1.12, 1.4, 0), (1.42, 1.22, 0)), halsr=0.16, kopfr=0.14, schwanz=0.7, maul='#d8a890', extra=kuh)), 3.2, 1.9, 130)
render('ziege1', vierbeiner(dict(fell='#d9d2c4', dunkel='#b8ad9a', laenge=0.72, bein=0.42, bauch=0.2, beinr=0.034, hals=((0.5, 0.9, 0), (0.64, 1.08, 0), (0.82, 0.98, 0)), halsr=0.075, kopfr=0.08, schwanz=0.02, extra=[((0.6, 1.14, z * 0.04), (0.42, 1.3, z * 0.09), 0.02, 0.008, '#6a5a48', 0.005) for z in (-1, 1)] + [((0.82, 0.92, 0), (0.8, 0.78, 0), 0.03, 0.012, '#e8e2d6', 0.02)])), 2.0, 1.4, 150)
render('kamel1', vierbeiner(dict(fell='#b98a58', dunkel='#a57a4c', laenge=1.3, bein=1.05, bauch=0.36, beinr=0.055, hals=((1.12, 1.35, 0), (1.42, 1.98, 0), (1.78, 1.92, 0)), halsr=0.12, kopfr=0.13, schwanz=0.45, maul='#8a6440', extra=[((-0.05, 1.6, 0), (-0.02, 1.88, 0), 0.32, 0.12, '#a5784a', 0.12)])), 4.2, 2.3, 110)
