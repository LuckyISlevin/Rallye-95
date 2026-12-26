"""Macht aus den Fotoquellen die Himmel und Bodentexturen in bilder/. Aufruf: python3 -I flaechen.py <quellen> <ziel> [himmel|boden]"""
import sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
Q, Z, NUR = sys.argv[1], sys.argv[2], (sys.argv + [''])[3]
A, E = Q + '/env/package/asset/', Q + '/ez-tree-1.1.0/package/src/app/public/'
rng = np.random.default_rng(95)
arr = lambda im: np.asarray(im.convert('RGB'), np.float32) / 255
img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
size = lambda a, w, h: np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((w, h), Image.BICUBIC)) for k in range(a.shape[2])], 2)
lum = lambda a: a @ np.array([0.3, 0.59, 0.11], np.float32)


def noise(h, w, py, px, okt=5, seed=0, gain=0.5):
    """nahtloses Rauschen, -1 bis 1"""
    r, out, amp, tot = np.random.default_rng(seed), np.zeros((h, w), np.float32), 1.0, 0
    for _ in range(okt):
        g = r.random((py, px), np.float32) * 2 - 1
        y, x = np.arange(h) / h * py, np.arange(w) / w * px
        i, j = y.astype(int), x.astype(int)
        s = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
        v, u = s(y - i)[:, None], s(x - j)[None]
        i1, j1 = (i + 1) % py, (j + 1) % px
        i, j = i % py, j % px
        out += amp * ((g[np.ix_(i, j)] * (1 - u) + g[np.ix_(i, j1)] * u) * (1 - v) + (g[np.ix_(i1, j)] * (1 - u) + g[np.ix_(i1, j1)] * u) * v)
        tot += amp
        amp *= gain
        py, px = min(py * 2, h), min(px * 2, w)
    return out / tot


def fill(a, m):
    """maskierte Stellen (m = 1) aus der Umgebung auffüllen, grob nach fein, waagrecht umlaufend"""
    a = np.concatenate([a, a, a], 1); m = np.concatenate([m, m, m], 1)
    lv, w = [], (1 - m)[..., None]
    c = a * w
    while min(c.shape[:2]) > 2:
        lv.append((c, w))
        h2, w2 = c.shape[0] // 2 * 2, c.shape[1] // 2 * 2
        p = lambda t: (t[:h2:2, :w2:2] + t[1:h2:2, :w2:2] + t[:h2:2, 1:w2:2] + t[1:h2:2, 1:w2:2]) / 4
        c, w = p(c), p(w)
        k = np.where(w > 0, np.minimum(1, w * 4) / np.maximum(w, 1e-6), 0)
        c, w = c * k, w * k
    o = c / np.maximum(w, 1e-4)
    for c, w in reversed(lv):
        o = size(o, c.shape[1], c.shape[0])
        o = c + o * (1 - w)
    n = a.shape[1] // 3
    return o[:, n:2 * n]


def pano(name, w=4096):
    im = Image.open(A + 'backstops/' + name)
    im.draft('RGB', (w, w // 2))
    return arr(im.convert('RGB').resize((w, w // 2), Image.LANCZOS))[: w // 4 + 24]


def clean(a, el, thr, grow, wires=0, weg=()):
    """dunkle Hindernisse unterhalb von el Grad entfernen"""
    H = a.shape[0]
    if wires:
        im = img(a)
        t = im.filter(ImageFilter.MaxFilter(wires)).filter(ImageFilter.MinFilter(wires))
        # Stromleitungen: nur dort weichzeichnen, wo sie hängen
        t = arr(t.filter(ImageFilter.GaussianBlur(22)))
        x, y = np.arange(a.shape[1]) / a.shape[1], 90 - np.arange(H := a.shape[0]) / (a.shape[0] - 24) * 90
        w = (np.clip((0.47 - x) / 0.03, 0, 1) + np.clip((x - 0.95) / 0.02, 0, 1))[None] * np.clip((y - 18) / 6, 0, 1)[:, None]
        a = a * (1 - w[..., None]) + t * w[..., None]
    l, y0 = lum(a), int((90 - el) / 90 * (H - 24))
    ref = np.quantile(l, 0.75, axis=1, keepdims=True)
    m = ((l < ref * thr) | (a[..., 0] > a[..., 2] * 1.35) * 0).astype(np.float32)
    m[:y0] = 0
    m[H - 24 - 12:] = 1
    mm = Image.fromarray((m * 255).astype(np.uint8))
    for _ in range(grow):
        mm = mm.filter(ImageFilter.MaxFilter(9))
    m = (np.asarray(mm) > 99).astype(np.float32)
    # unter einem Hindernis kommt kein Himmel mehr
    m[y0:] = np.maximum.accumulate(m[y0:], 0)
    for u0, u1, e0, e1 in weg:
        yy = lambda e: int((90 - e) / 90 * (H - 24))
        m[max(0, yy(e1)):yy(e0), int(u0 * a.shape[1]):int(u1 * a.shape[1])] = 1
    f = fill(a, m)
    s = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(12)), np.float32)[..., None] / 255
    return a * (1 - s) + f * s


def sun(a):
    s = size(a, 256, a.shape[0] // 16)
    s = lum(s)
    y, x = np.unravel_index(s.argmax(), s.shape)
    return round(float(x / 256), 3), round(float(90 - y / (s.shape[0]) * 92), 1)


def himmel():
    def save(n, a, q=80):
        print(n, a.shape, 'Sonne', sun(a))
        img(a).save(f'{Z}/himmel-{n}.jpg', quality=q, progressive=True, subsampling=2)
    a = clean(pano('abandoned_tank_farm_02.jpg'), 32, 0.8, 5, 9, ((0, 0.42, -2, 27), (0.1, 0.18, -2, 44), (0.88, 0.95, -2, 42), (0.36, 0.67, -2, 14), (0.66, 0.86, -2, 25), (0.84, 1, -2, 24)))
    save('duenental', a)
    a = clean(pano('winter_lake_01.jpg'), 9, 0.72, 2, 0, ((0, 1, -2, 5),))
    save('alpenpass', a)
    a = clean(pano('the_sky_is_on_fire.jpg'), 16, 0.62, 3, 0, ((0.205, 0.255, -2, 36), (0, 0.05, -2, 17), (0.92, 1, -2, 16), (0, 1, -2, 2.5)))
    save('kueste', a)
    # bedeckter Himmel: dieselben Wolken, gespiegelt, grau und hell
    b = a[:, ::-1]
    l = lum(b)
    l = l / np.asarray(Image.fromarray(l).filter(ImageFilter.GaussianBlur(260)) if False else size(size(l[..., None], 16, 6), l.shape[1], l.shape[0]))[..., 0]
    e = np.linspace(1, 0, l.shape[0])[:, None]
    g = np.clip(0.62 + (l - 1) * 0.42 + (1 - e) ** 3 * 0.16, 0, 0.97)[..., None]
    save('bayerwald', g * np.array([0.93, 0.98, 1.03], np.float32) + 0.01)
    # Nacht: Sterne aus dem Foto, dazu Verlauf und Nordlicht
    n = pano('dikhololo_night_edit.jpg')
    st = np.maximum(0, n - size(size(n, 512, 131), n.shape[1], n.shape[0]))
    H, W = n.shape[:2]
    e = np.linspace(90, -2, H)[:, None, None] / 90
    st = st * np.clip((e - 0.42) / 0.1, 0, 1) * 2.6
    sky = np.array([0.012, 0.022, 0.06]) * (1 - np.clip(1 - e, 0, 1) ** 3) + np.array([0.05, 0.1, 0.19]) * np.clip(1 - e, 0, 1) ** 3
    sky = sky.astype(np.float32) + st
    yy = np.arange(H, dtype=np.float32)[:, None]
    for sd, y0, hgt, k in ((1, 0.80, 250, 0.62), (4, 0.62, 330, 0.5), (9, 0.70, 200, 0.4)):
        base = (y0 + 0.11 * noise(1, W, 1, 5, 4, sd)[0] * 1.6) * H
        ray = 0.62 + 0.38 * noise(1, W, 1, 90, 4, sd + 20, 0.6)[0]
        on = np.clip(noise(1, W, 1, 4, 3, sd + 30)[0] * 2.4 + 0.62, 0, 1)
        d = (base[None] - yy) / (hgt * (0.75 + 0.5 * ray)[None])
        v = np.where(d < 0, np.exp(-((d * 5) ** 2)), np.exp(-d * 2.4)) * ray[None] * on[None] * k
        t = np.clip(d, 0, 1)[..., None]
        sky += v[..., None] * (np.array([0.1, 0.92, 0.5]) * (1 - t) + np.array([0.32, 0.22, 0.75]) * t).astype(np.float32)
    save('polarnacht', np.clip(sky, 0, 1) ** 0.86, 84)


def norm_of(h, k):
    dx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    n = np.stack([dx, -dy, np.ones_like(h)], 2)
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def flat(a, t=0.7):
    """große Helligkeitsflecken abschwächen, damit sich die Kachel nicht verrät"""
    b = size(np.pad(size(a, 8, 8), ((2, 2), (2, 2), (0, 0)), 'wrap'), a.shape[1] * 12 // 8, a.shape[0] * 12 // 8)
    o = a.shape[0] // 4
    b = b[o:o + a.shape[0], o:o + a.shape[1]]
    return a * (1 + t * (b.mean((0, 1)) / np.maximum(b, 0.02) - 1))


def tone(a, col, sat=1.0, con=1.0):
    """mittlere Farbe setzen, Sättigung und Kontrast anpassen"""
    col = np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    l = lum(a)[..., None]
    a = l + (a - l) * sat
    m = a.mean((0, 1))
    return np.clip(col * (1 + (a / m - 1) * con), 0, 1)


def boden():
    r = lambda p, s=1024: size(arr(Image.open(p)), s, s)
    def save(n, a, nrm, q=78):
        img(a).save(f'{Z}/{n}.webp', quality=q, method=6)
        img(size(nrm, 512, 512)).save(f'{Z}/{n}-n.webp', quality=82, method=6)
    fg, sc, rk, mo, ag = [r(A + f'{k}_2k_jpg/{k}_diff_2k.jpg') for k in ('forrest_ground_03', 'sandstone_cracks', 'rock_05', 'mossy_rock', 'aerial_grass_rock')]
    import glob
    def nm(k):
        f = [x for x in glob.glob(A + k + '/*') if 'nor' in x.lower()][0]
        a = r(f)
        a[..., 1] = a[..., 1]
        return a
    ao = lambda a: np.clip(0.5 + (lum(flat(a, 1)) - lum(a).mean()) * 1.6, 0, 1)
    def pack(nr, a):
        nr = nr.copy(); nr[..., 2] = ao(a); return nr
    nfg = nm('forrest_ground_03_2k_jpg')
    # Schotter: Erde mit eingestreuten Steinen
    H = 1024
    yy, xx = np.mgrid[0:H, 0:H].astype(np.float32)
    ho, sh = np.zeros((H, H), np.float32), np.zeros((H, H), np.float32)
    for _ in range(5200):
        rad = 2.2 + rng.random() ** 4 * 9
        cx, cy, an, f = rng.random() * H, rng.random() * H, rng.random() * 3.14, 0.6 + rng.random() * 0.4
        q = int(rad) + 2
        iy, ix = (np.arange(int(cy) - q, int(cy) + q + 1)), (np.arange(int(cx) - q, int(cx) + q + 1))
        dy, dx = np.meshgrid(iy - cy, ix - cx, indexing='ij')
        u, v = dx * np.cos(an) + dy * np.sin(an), (dy * np.cos(an) - dx * np.sin(an)) / f
        d = 1 - (np.abs(u) ** 2.6 + np.abs(v) ** 2.6) / rad ** 2.6
        g = np.where(d > 0, np.clip(d, 0, 1) ** 0.4 * rad * 0.6, 0)
        I = np.ix_(iy % H, ix % H)
        w = g > ho[I]
        ho[I] = np.where(w, g, ho[I]); sh[I] = np.where(w, 0.72 + 0.62 * ((cx * 7.3 + cy * 3.1) % 1), sh[I])
    st = (ho > 0.5).astype(np.float32)[..., None]
    g = flat(fg, 0.8)
    stone = (np.array([0.55, 0.51, 0.46]) * sh[..., None]).astype(np.float32) * (0.8 + 0.35 * noise(H, H, 90, 90, 3, 5)[..., None])
    ks = g * (1 - st) + stone * st
    k = norm_of(ho, 0.55)
    nk = np.where(st > 0, k, nfg * 0.5 + k * 0.5)
    save('schotter', tone(ks, '#8f7f6a', 0.8, 1.1), pack(nk, ks), 74)
    save('erde', tone(flat(fg, 0.8), '#a58a68', 1.0, 1.15), pack(nfg, fg))
    save('sand', tone(flat(fg, 0.9), '#cda26c', 1.0, 0.75), pack(nfg, fg))
    save('sandstein', tone(flat(sc, 0.6), '#c08a5a', 1.05, 1.1), pack(nm('sandstone_cracks_2k_jpg'), sc))
    save('fels', tone(flat(rk, 0.6), '#8a8073', 0.55, 1.15), pack(nm('rock_05_2k_jpg'), rk))
    save('moosfels', tone(flat(mo, 0.6), '#6f7258', 0.8, 1.0), pack(nm('mossy_rock_2k_jpg'), mo))
    gr = r(E + 'grass.jpg')
    l = lum(gr)
    clump = noise(H, H, 14, 14, 5, 3)[..., None]
    gb = tone(gr, '#59683a', 1.05, 1.35) * (1 + clump * 0.28) + clump * np.array([0.03, 0.01, 0], np.float32)
    save('gras', gb, pack(norm_of(l + noise(H, H, 60, 60, 4, 8) * 0.12, 5), gr), 74)
    save('wiese', tone(flat(ag, 0.35), '#8a8450', 0.72, 1.05), pack(nm('aerial_grass_rock_2k_jpg'), ag), 74)
    di = r(E + 'dirt_color.jpg')
    save('waldboden', tone(di, '#5b4a38', 0.9, 1.0), pack(r(E + 'dirt_normal.jpg'), di), 74)
    save('matsch', tone(di * 0.6 + flat(fg) * 0.4, '#5a4836', 0.9, 0.8), pack(r(E + 'dirt_normal.jpg') * 0.5 + nfg * 0.5, di))
    s3, s4 = r(A + 'Snow003_2K-JPG/Snow003_2K_Color.jpg'), r(A + 'Snow004_2K-JPG/Snow004_2K_Color.jpg')
    save('schnee', tone(flat(s3, 0.8), '#dfe5ee', 0.5, 1.2), pack(nm('Snow003_2K-JPG'), s3), 82)
    ruts = noise(H, H, 40, 6, 5, 12)
    save('schneefahrbahn', np.clip(tone(flat(s4, 0.8), '#cdd6e2', 0.6, 1.4) * (1 + ruts[..., None] * 0.1), 0, 1), pack(nm('Snow004_2K-JPG') * 0.6 + norm_of(ruts, 9) * 0.4, s4), 82)
    # Asphalt: Körnung aus Splitt, feine Risse, Flickstellen
    hh = noise(H, H, 256, 256, 2, 31) * 0.6 + noise(H, H, 512, 512, 1, 32) * 0.4
    c = np.abs(noise(H, H, 5, 5, 6, 33)); c2 = np.abs(noise(H, H, 7, 7, 6, 34))
    riss = np.clip(1 - c / 0.006, 0, 1) * (noise(H, H, 3, 3, 3, 35) > 0.12) + np.clip(1 - c2 / 0.005, 0, 1) * (noise(H, H, 3, 3, 3, 36) > 0.2)
    grain = np.clip(0.5 + hh * 1.3 + (rng.random((H, H)) - 0.5) * 0.35, 0, 1)
    a = 0.27 + grain * 0.2 + noise(H, H, 6, 6, 5, 37) * 0.045 - riss * 0.17
    a = a[..., None] * np.array([1.0, 0.985, 0.955], np.float32)
    save('asphalt', a, pack(norm_of(hh - riss * 1.2, 0.9), a))
    # Eis: blaugrün, Sprünge und Schlieren
    v = sum(np.clip(1 - np.abs(noise(H, H, p, p, 5, s)) / t, 0, 1) for p, s, t in ((4, 41, 0.012), (6, 42, 0.008), (9, 43, 0.006)))
    f = np.clip(noise(H, H, 8, 8, 6, 44) * 1.5 + 0.35, 0, 1)
    a = np.array([0.42, 0.57, 0.66]) * (1 - f[..., None]) + np.array([0.7, 0.8, 0.87]) * f[..., None] + v[..., None] * 0.22
    save('eis', a.astype(np.float32), pack(norm_of(noise(H, H, 16, 16, 5, 45) * 0.5 - v * 0.3, 2.5), a.astype(np.float32)))
    # Wasser: nur Normalen
    w = noise(H, H, 9, 9, 6, 51, 0.55)
    w = 1 - np.abs(w)
    img(size(norm_of(np.asarray(img(np.repeat(w[..., None], 3, 2)).filter(ImageFilter.GaussianBlur(2)), np.float32)[..., 0] / 255, 22), 512, 512)).save(f'{Z}/wasser-n.webp', quality=88, method=6)
    # Hauswände und Holz
    pl = r(A + 'brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg', 512)
    img(pl).save(f'{Z}/holz.webp', quality=80, method=6)


if NUR != 'boden': himmel()
if NUR != 'himmel': boden()
