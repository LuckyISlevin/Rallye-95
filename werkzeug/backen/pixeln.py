"""Macht aus den Fotos und gebackenen Tafeln Pixelgrafik: grobes Raster, je Bild eine eigene kleine Farbpalette.
Aufruf: python3 -I pixeln.py <Ordner mit den Fotos> <Ausgabeordner> [Namensanfang]"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

QUELLE, ZIEL = sys.argv[1:3]
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47


def palette(p, k, runden=14):
    """k-Mittelwerte, Start an den Quantilen der Helligkeit"""
    r = np.random.default_rng(95)
    q = p[r.choice(len(p), min(len(p), 12000), replace=False)].astype(np.float32)
    q = q[np.argsort(q @ [0.3, 0.59, 0.11])]
    m = q[np.linspace(0, len(q) - 1, k).astype(int)].copy()
    for _ in range(runden):
        n = ((q[:, None] - m[None]) ** 2).sum(-1).argmin(1)
        for i in range(k):
            if (n == i).any():
                m[i] = q[n == i].mean(0)
    return m


def zuordnen(a, m):
    f = a.reshape(-1, 3).astype(np.float32)
    n = np.concatenate([((t[:, None] - m[None]) ** 2).sum(-1).argmin(1) for t in np.array_split(f, max(1, len(f) // 40000))])
    return n.reshape(a.shape[:2]).astype(np.uint8)


def speichern(n, m, name):
    b = Image.fromarray(n, 'P')
    b.putpalette(np.clip(m, 0, 255).round().astype(np.uint8).tobytes())
    b.save(f'{ZIEL}/{name}.png', optimize=True)


def boden(f, name, gr=128, k=14):
    """Kachel: verkleinern, Kontrast heben, Palette. Rand wird umlaufend geschärft, damit die Kachel nahtlos bleibt"""
    b = Image.open(f).convert('RGB').resize((gr, gr), Image.BOX)
    w = Image.fromarray(np.tile(np.asarray(b), (3, 3, 1))).filter(ImageFilter.UnsharpMask(1.2, 120, 0))
    a = np.asarray(w)[gr : 2 * gr, gr : 2 * gr].astype(np.float32)
    speichern(zuordnen(a, m := palette(a.reshape(-1, 3), k)), m, name)


def normalen(f, name, gr):
    Image.open(f).convert('RGB').resize((gr, gr), Image.BOX).save(f'{ZIEL}/{name}.png', optimize=True)


def tafel(id, gr=768, k=96):
    c = np.asarray(Image.open(f'{QUELLE}/tafel-{id}.webp').convert('RGB')).astype(np.float32)
    a = np.asarray(Image.open(f'{QUELLE}/tafel-{id}-a.webp').convert('L')).astype(np.float32) / 255
    kl = lambda x: np.asarray(Image.fromarray(x).resize((gr, gr), Image.BOX))
    d = kl(a)
    # Farbe nach Deckung gewichtet verkleinern, sonst mischt sich der Hintergrund in die Ränder
    f = np.stack([kl(c[..., i] * a) / np.maximum(d, 1e-3) for i in range(3)], -1)
    g = np.stack([kl(c[..., i]) for i in range(3)], -1)
    f = np.where(d[..., None] > 0.04, f, g)
    s = np.asarray(Image.fromarray(np.clip(f, 0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1, 90, 0))).astype(np.float32)
    voll = d > 0.42
    m = palette(s[voll], k)
    speichern(zuordnen(s, m), m, f'tafel-{id}')
    Image.fromarray(np.where(voll, 255, 0).astype(np.uint8)).convert('1').save(f'{ZIEL}/tafel-{id}-a.png', optimize=True)
    normalen(f'{QUELLE}/tafel-{id}-n.webp', f'tafel-{id}-n', gr // 2)


def himmel(f, name, breite=2048, k=40):
    b = Image.open(f).convert('RGB')
    h = round(b.height * breite / b.width)
    a = np.asarray(b.resize((breite, h), Image.BOX)).astype(np.float32)
    if name == 'himmel-duenental':
        # Unter den Wolken ist der Himmel ergänzt und leicht streifig: dort waagrecht weich ziehen, umlaufend
        x = np.fft.rfftfreq(breite)
        glatt = np.fft.irfft(np.fft.rfft(a, axis=1) * np.exp(-2 * (np.pi * x * 70) ** 2)[None, :, None], breite, axis=1)
        t = np.clip((np.arange(h) / h - 0.76) / 0.12, 0, 1)[:, None, None]
        a = (a + (glatt - a) * t * t * (3 - 2 * t)).astype(np.float32)
    m = palette(a.reshape(-1, 3), k)
    # geordnetes Raster zwischen den beiden nächsten Tönen
    r = np.tile(BAYER, (h // 4 + 1, breite // 4))[:h, :breite, None]
    speichern(zuordnen(a + r * 13, m), m, name)


NUR = sys.argv[3] if len(sys.argv) > 3 else ''
os.makedirs(ZIEL, exist_ok=True)
for f in sorted(glob.glob(f'{QUELLE}/{NUR}*')):
    name = os.path.basename(f).rsplit('.', 1)[0]
    if name.startswith('himmel-'):
        himmel(f, name)
        tafel(name[7:])
    elif name.startswith('tafel-'):
        continue
    elif name.endswith('-n'):
        normalen(f, name, 256 if name == 'wasser-n' else 128)
    else:
        boden(f, name)
