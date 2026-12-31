"""Rauheit der Böden als Graustufen (schwarz = spiegelglatt, weiß = stumpf), im selben Pixelraster wie die Farben.
Wo das Material eine eigene Rauheitskarte mitbringt, wird sie benutzt, sonst entsteht sie aus Helligkeit und Höhe.
Aufruf: python3 -I rauheit.py <npm> <bilder>"""
import sys

import numpy as np
from PIL import Image

NPM, ZIEL = sys.argv[1:3]
A = NPM + '/env/package/asset/'
G = 128
# Name: (Karte oder None, Mittelwert, Spanne)
KARTEN = {
    'sandstein': ('sandstone_cracks_2k_jpg/sandstone_cracks_rough_2k.jpg', 0.8, 0.9),
    'fels': ('rock_05_2k_jpg/rock_05_rough_2k.jpg', 0.72, 1),
    'moosfels': ('mossy_rock_2k_jpg/mossy_rock_rough_2k.jpg', 0.7, 1),
    'wiese': ('aerial_grass_rock_2k_jpg/aerial_grass_rock_rough_2k.jpg', 0.85, 0.8),
    'schnee': ('Snow003_2K-JPG/Snow003_2K_Roughness.jpg', 0.6, 1.2),
    'schneefahrbahn': ('Snow004_2K-JPG/Snow004_2K_Roughness.jpg', 0.45, 1.2),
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
for name, (karte, mitte, spanne) in KARTEN.items():
    if karte:
        a = np.asarray(Image.open(A + karte).convert('L').resize((G, G), Image.BOX)).astype(np.float32) / 255
    else:
        f = np.asarray(Image.open(f'{ZIEL}/{name}.png').convert('L')).astype(np.float32) / 255
        h = np.asarray(Image.open(f'{ZIEL}/{name}-n.png').convert('RGB').resize((G, G), Image.BOX)).astype(np.float32)[..., 2] / 255
        a = f * 0.6 + h * 0.4
    a = np.clip(mitte + (a - a.mean()) / a.std() * 0.11 * spanne, 0.06, 1)
    b = Image.fromarray(np.round(a * 15).astype(np.uint8) * 17)
    b.save(f'{ZIEL}/{name}-r.png', optimize=True)
    print(name, round(float(a.mean()), 2), round(float(a.std()), 3))
