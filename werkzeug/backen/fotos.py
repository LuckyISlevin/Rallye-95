"""Legt die fertigen Bilder für das Spiel ab: Böden 1024er Farbe, 512er Normalen, 256er Rauheit, Himmel, Bildtafeln.
Schnee und Schneefahrbahn entstehen hier aus Höhenfeldern, die Fotos davon sind zu weich.
Aufruf: python3 -I fotos.py <npm> <fotos> <bilder>"""
import glob
import os
import shutil
import sys

import numpy as np
from PIL import Image, ImageFilter

NPM, FOTOS, ZIEL = sys.argv[1:4]
A = NPM + '/env/package/asset/'
H = 1024
img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
arr = lambda i: np.asarray(i.convert('RGB'), np.float32) / 255


def noise(py, px, okt=5, seed=0, gain=0.5, h=H, w=H):
    """nahtloses Rauschen, -1 bis 1"""
    r, out, amp, tot = np.random.default_rng(seed), np.zeros((h, w), np.float32), 1.0, 0
    s = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    for _ in range(okt):
        g = r.random((py, px), np.float32) * 2 - 1
        y, x = np.arange(h) / h * py, np.arange(w) / w * px
        i, j = y.astype(int), x.astype(int)
        v, u = s(y - i)[:, None], s(x - j)[None]
        i1, j1 = (i + 1) % py, (j + 1) % px
        out += amp * ((g[np.ix_(i, j)] * (1 - u) + g[np.ix_(i, j1)] * u) * (1 - v) + (g[np.ix_(i1, j)] * (1 - u) + g[np.ix_(i1, j1)] * u) * v)
        tot += amp
        amp *= gain
        py, px = min(py * 2, h), min(px * 2, w)
    return out / tot


def weich(a, r):
    b = np.fft.rfft2(a)
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(b * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy)), a.shape).astype(np.float32)


def normale(h, k):
    dx, dy = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    n = np.stack([dx, -dy, np.ones_like(h)], 2)
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def brocken(n, r0, r1, seed, h):
    """Klumpen einstreuen: halb eingesunkene, unregelmäßige Kuppen"""
    r = np.random.default_rng(seed)
    for _ in range(n):
        rad = r0 + r.random() ** 3 * (r1 - r0)
        cx, cy, an, f = r.random() * H, r.random() * H, r.random() * 3.14, 0.55 + r.random() * 0.45
        q = int(rad) + 2
        iy, ix = np.arange(int(cy) - q, int(cy) + q + 1), np.arange(int(cx) - q, int(cx) + q + 1)
        dy, dx = np.meshgrid(iy - cy, ix - cx, indexing='ij')
        u, v = dx * np.cos(an) + dy * np.sin(an), (dy * np.cos(an) - dx * np.sin(an)) / f
        d = 1 - (np.abs(u) ** 2.3 + np.abs(v) ** 2.3) / rad**2.3
        h[np.ix_(iy % H, ix % H)] += np.clip(d, 0, 1) ** 0.6 * rad * 0.4
    return h


def ablegen(name, farbe, nor, rau):
    """Normalenbild: Blau trägt die Höhe, damit der Boden an Kanten ineinander greift"""
    img(farbe).save(f'{ZIEL}/{name}.webp', quality=76, method=6)
    img(nor).resize((512, 512), Image.BOX).save(f'{ZIEL}/{name}-n.webp', quality=86, method=6)
    img(rau).resize((256, 256), Image.BOX).save(f'{ZIEL}/{name}-r.webp', quality=80, method=6)


def schnee():
    # Pulverschnee: Windwellen, weiche Mulden, feine Körnung und einzelne Klumpen
    h = noise(5, 4, 4, 1) * 16 + (1 - np.abs(noise(9, 5, 5, 2))) * 9 + noise(90, 90, 3, 3) * 1.6
    h = weich(brocken(900, 2, 11, 4, h), 1.0) + noise(300, 300, 2, 5) * 0.55
    tief = np.clip((h - weich(h, 14)) / 5, -1, 1)
    f = np.array([0.90, 0.93, 0.975]) * (0.95 + 0.07 * tief + 0.02 * noise(400, 400, 1, 6))[..., None]
    n = normale(h, 0.30)
    n[..., 2] = np.clip(0.5 + tief * 0.45, 0, 1)
    ablegen('schnee', f, n, 0.62 - tief * 0.12 + noise(256, 256, 1, 7) * 0.1)
    # Fahrbahn: festgefahren, Reifenabdrücke längs (senkrecht im Bild), dazwischen lose Klumpen
    x = np.arange(H) / H
    h = noise(4, 26, 5, 11) * 9 + noise(60, 60, 4, 12) * 4
    spur = np.zeros((H, H), np.float32)
    y = np.arange(H)[:, None]
    r = np.random.default_rng(8)
    for k in range(7):
        m, b, fase = r.random(), 0.026 + r.random() * 0.012, r.random() * 6.28
        d = (x[None] - m - 0.018 * np.sin(y / H * 6.2832 + fase) + 0.5) % 1 - 0.5
        w = np.clip((b - np.abs(d)) / 0.006, 0, 1)
        stollen = np.clip(np.sin((y / H * 64 + np.abs(d) / b * 1.6) * 6.2832) * 3, -1, 1) * 0.5 + 0.5
        spur = np.maximum(spur, w * (0.6 + r.random() * 0.4))
        h = h * (1 - w * 0.75) - w * (5 + stollen * 3.2) + np.clip(1 - np.abs(np.abs(d) - b - 0.008) / 0.009, 0, 1) * 3.5
    lose = np.zeros((H, H), np.float32)
    brocken(2600, 1.5, 12, 14, lose)
    h = weich(h + lose * (1 - spur * 0.85), 0.8) + noise(300, 300, 2, 15) * 0.6
    tief = np.clip((h - weich(h, 12)) / 5, -1, 1)
    f = np.array([0.84, 0.88, 0.94]) * (0.90 + 0.11 * tief - 0.10 * spur)[..., None]
    n = normale(h, 0.30)
    n[..., 2] = np.clip(0.5 + tief * 0.4, 0, 1)
    ablegen('schneefahrbahn', f, n, 0.55 - spur * 0.2 - tief * 0.1)


# Name: (eigene Rauheitskarte oder None, Mittelwert, Spanne)
RAU = {
    'sandstein': ('sandstone_cracks_2k_jpg/sandstone_cracks_rough_2k.jpg', 0.8, 0.9),
    'fels': ('rock_05_2k_jpg/rock_05_rough_2k.jpg', 0.72, 1),
    'moosfels': ('mossy_rock_2k_jpg/mossy_rock_rough_2k.jpg', 0.7, 1),
    'wiese': ('aerial_grass_rock_2k_jpg/aerial_grass_rock_rough_2k.jpg', 0.85, 0.8),
    # helle Steine und Körner sind glatter als der Boden dazwischen
    'schotter': (None, 0.72, -0.9),
    'erde': (None, 0.88, -0.4),
    'sand': (None, 0.82, -0.7),
    'gras': (None, 0.74, -0.7),
    'waldboden': (None, 0.8, -0.6),
    # Mulden im Matsch glänzen feucht, Splitt im Asphalt ist poliert, Kratzer im Eis sind stumpf
    'matsch': (None, 0.5, 1.1),
    'asphalt': (None, 0.62, -0.9),
    'eis': (None, 0.2, 0.9),
}


def himmel():
    for n in ('duenental', 'kueste', 'bayerwald', 'alpenpass'):
        shutil.copy(f'{FOTOS}/himmel-{n}.jpg', f'{ZIEL}/himmel-{n}.jpg')
    # Tiefstehende Wintersonne im Dunst: Winterhimmel gespiegelt, entsättigt, nach unten in Altrosa und Gold
    a = arr(Image.open(f'{FOTOS}/himmel-alpenpass.jpg'))[:, ::-1]
    hh, w = a.shape[:2]
    l = (a @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    el = np.clip(np.linspace(90, -2, hh) / 90, 0, 1)[:, None, None]
    x = (np.arange(w) / w - 0.402 + 0.5) % 1 - 0.5
    warm = np.exp(-((x / 0.13) ** 2))[None, :, None]
    oben, rosa, gold = np.array([0.50, 0.56, 0.68]), np.array([0.74, 0.66, 0.66]), np.array([1.0, 0.80, 0.56])
    unten = rosa * (1 - warm) + gold * warm
    t = np.clip(el / 0.55, 0, 1) ** 0.7
    ton = unten * (1 - t) + oben * t
    b = weich(np.pad(l[..., 0], ((0, 8), (0, 0)), 'edge'), 60)[:hh, :, None]
    # Unten verschwinden die Wolken im Dunst
    f = 1 + (l / np.maximum(b, 0.05) - 1) * np.clip((el - 0.03) / 0.2, 0, 1) * 0.9
    img((ton * f * (0.97 + 0.12 * warm * (1 - t))).astype(np.float32)).save(f'{ZIEL}/himmel-polarnacht.jpg', quality=82, progressive=True, subsampling=2)


os.makedirs(ZIEL, exist_ok=True)
schnee()
himmel()
for name, (karte, mitte, spanne) in RAU.items():
    n = Image.open(f'{FOTOS}/{name}-n.webp').convert('RGB')
    if karte:
        a = arr(Image.open(A + karte).resize((256, 256), Image.BOX))[..., 0]
    else:
        a = arr(Image.open(f'{FOTOS}/{name}.webp').resize((256, 256), Image.BOX)).mean(2) * 0.6 + arr(n.resize((256, 256), Image.BOX))[..., 2] * 0.4
    a = np.clip(mitte + (a - a.mean()) / a.std() * 0.11 * spanne, 0.06, 1)
    img(a).save(f'{ZIEL}/{name}-r.webp', quality=80, method=6)
    Image.open(f'{FOTOS}/{name}.webp').save(f'{ZIEL}/{name}.webp', quality=70, method=6)
    shutil.copy(f'{FOTOS}/{name}-n.webp', f'{ZIEL}/{name}-n.webp')
for f in glob.glob(f'{FOTOS}/tafel-*.webp') + [f'{FOTOS}/holz.webp', f'{FOTOS}/wasser-n.webp']:
    shutil.copy(f, ZIEL)
