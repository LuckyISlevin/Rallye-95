"""Malt den Fichtenzweig für die 3D-Bäume: links der Ansatz am Stamm, rechts die Spitze. Oben grün, unten verschneit.
Dazu rechts daneben die Rinde. Aufruf: python3 -I zweig.py <npm> <bilder>"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

NPM, ZIEL = sys.argv[1:3]
S, W, H = 3, 896, 512
r = np.random.default_rng(95)
gesamt = Image.new('RGB', (1024, 1024))
deckung = Image.new('L', (1024, 1024))
for reihe in (0, 1):
    im, al = Image.new('RGB', (W * S, H * S), (30, 38, 24)), Image.new('L', (W * S, H * S))
    d, a = ImageDraw.Draw(im), ImageDraw.Draw(al)
    mitte = H * S / 2

    def nadeln(x0, y0, x1, y1, lang, ton, dicht=1.0):
        """Trieb mit Nadeln zu beiden Seiten"""
        l = np.hypot(x1 - x0, y1 - y0)
        ux, uy = (x1 - x0) / l, (y1 - y0) / l
        d.line((x0, y0, x1, y1), fill=(66, 48, 32), width=2 * S)
        a.line((x0, y0, x1, y1), fill=255, width=2 * S)
        for i in range(int(l / S / 1.5 * dicht)):
            t = r.random()
            for q in (-1, 1):
                w = 0.75 + r.random() * 0.45
                n = lang * S * (0.7 + r.random() * 0.5) * (1 - t * 0.45)
                bx, by = x0 + ux * l * t, y0 + uy * l * t
                dx, dy = ux * np.cos(w) - uy * np.sin(w) * q, uy * np.cos(w) + ux * np.sin(w) * q
                h = ton * (0.6 + r.random() * 0.75)
                f = tuple(int(np.clip(v * h, 0, 255)) for v in ((58, 82, 44) if r.random() > 0.12 else (92, 98, 52)))
                d.line((bx, by, bx + dx * n, by + dy * n), fill=f, width=int(1.9 * S))
                a.line((bx, by, bx + dx * n, by + dy * n), fill=255, width=int(1.9 * S))

    triebe = []
    x = 20.0
    while x < W * 0.93:
        t = x / W
        # Umriss: am Stamm schmal, in der Mitte breit, spitz zulaufend
        weit = H * 0.47 * np.clip(t * 4 + 0.25, 0, 1) * np.clip((1.04 - t) / 0.72, 0, 1) ** 0.8
        for q in (-1, 1):
            w = weit * (0.72 + r.random() * 0.34)
            wi = 0.95 - t * 0.3 + (r.random() - 0.5) * 0.25
            x1, y1 = x + w * np.cos(wi) / np.sin(wi) * 0.9, w * q
            triebe.append((x, 0, x1, y1, t))
        x += 30 + r.random() * 16
    r.shuffle(triebe)
    for x0, _, x1, y1, t in triebe:
        ton = 0.72 + r.random() * 0.5
        P = lambda k: (x0 + (x1 - x0) * k, y1 * k ** 1.12)
        X = lambda p: (p[0] * S, mitte + p[1] * S)
        for k in np.arange(0.25, 0.95, 0.23):
            p = P(k)
            le = np.hypot(x1 - x0, y1) * 0.34 * (1.1 - k)
            for q in (-1, 1):
                w = np.arctan2(y1, x1 - x0) + q * 0.7
                nadeln(*X(p), *X((p[0] + np.cos(w) * le, p[1] + np.sin(w) * le)), 11, ton * (0.62 + 0.75 * k))
        nadeln(*X(P(0)), *X(P(0.5)), 11, ton * 0.7)
        nadeln(*X(P(0.5)), *X(P(1)), 12, ton * 1.35)
    nadeln(0, mitte, W * 0.985 * S, mitte, 10, 1.1, 1.2)
    d.line((0, mitte, W * 0.8 * S, mitte), fill=(74, 54, 38), width=4 * S)
    c = np.asarray(im.resize((W, H), Image.BOX), np.float32)
    m = np.asarray(al.resize((W, H), Image.BOX), np.float32) / 255
    if reihe:
        # Schnee liegt in Polstern auf den dichten Stellen, Nadelspitzen schauen heraus
        g = r.random((H // 16, W // 16)).astype(np.float32)
        g2 = r.random((H // 5, W // 5)).astype(np.float32)
        z = lambda q: np.asarray(Image.fromarray(q).resize((W, H), Image.BICUBIC))
        dicht = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
        s = np.clip((dicht * 1.1 + (z(g) - 0.5) * 0.9 + (z(g2) - 0.5) * 0.6 - 0.60) / 0.16, 0, 1)
        s = np.asarray(Image.fromarray((s * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
        lh = 0.80 + 0.2 * z(g2) + 0.06 * z(g)
        weiss = np.stack([224 * lh, 231 * lh, 243 * lh], 2)
        c = c * (1 - s[..., None]) + weiss * s[..., None]
        m = np.maximum(m, s * (dicht > 0.3))
    # Farbe unter durchsichtigen Stellen fortsetzen
    f = np.asarray(Image.fromarray(np.uint8(np.clip(c, 0, 255))).filter(ImageFilter.GaussianBlur(4)), np.float32)
    c = np.where(m[..., None] > 0.25, c, f * 0.6 + np.array([60, 74, 48]) * 0.4 * (2.2 if reihe else 1))
    gesamt.paste(Image.fromarray(np.uint8(np.clip(c, 0, 255))), (0, reihe * 512))
    deckung.paste(Image.fromarray(np.uint8(np.clip(m * 1.15, 0, 1) * 255)), (0, reihe * 512))
b = Image.open(NPM + '/ez-tree-1.1.0/package/src/lib/assets/bark/pine_color_1k.jpg').convert('RGB').resize((128, 512), Image.BOX)
for y in (0, 512):
    gesamt.paste(b, (896, y))
    deckung.paste(255, (896, y, 1024, y + 512))
gesamt.save(f'{ZIEL}/zweig.webp', quality=82, method=6)
deckung.save(f'{ZIEL}/zweig-a.webp', quality=80, method=6)
