"""Texturen für das Holz-Menü: Planken, Bretter, Pergament und Seil, komplett gerechnet (keine fremden Bilder).
Aufruf: python3 scripts/holz/textur.py   → src/holz/*.webp   (braucht numpy, scipy, Pillow)
Schatten sind in Bretter und Zettel eingerechnet: Das spart dem Handy teure CSS-Filter."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as abstand, gaussian_filter as weich

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'holz')
DUNKEL = ['#150c06', '#2a180c', '#3e2513', '#54341b', '#6c4626']
MITTEL = ['#2e1a0c', '#55331a', '#7a4d28', '#9a683a', '#b98650']
ROT = ['#4a1d10', '#7a3118', '#a34a22', '#c46a34', '#dc8c50']
TAFEL = ['#1a0e06', '#2e1b0d', '#432814', '#57361c', '#6b4526']
ALT = ['#6e5534', '#8e744c', '#a98f68', '#bba37c', '#c9b48f']
PERGAMENT = ['#c49a5c', '#dcbc84', '#ecd6a6', '#f5e7c4', '#fbf2da']


def rausch(h, w, sy, sx, rng):
    a = weich(rng.standard_normal((h, w)), (sy, sx), mode='wrap')
    return (a - a.mean()) / (a.std() + 1e-9)


def farbe(t, stufen):
    t = np.clip(t, 0, 1) * (len(stufen) - 1)
    i = np.minimum(t.astype(int), len(stufen) - 2)
    f = (t - i)[..., None]
    c = np.array([[int(x[k:k + 2], 16) for k in (1, 3, 5)] for x in stufen], float)
    return c[i] * (1 - f) + c[i + 1] * f


def maser(h, w, rng, aeste=1):
    """Jahrringe, um Äste herum verbogen, plus feine Fasern in Laufrichtung"""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    f = y + rausch(h, w, 9, 120, rng) * 5 + rausch(h, w, 3, 60, rng) * 1.6
    for _ in range(aeste):
        kx, ky = rng.uniform(.1, .9) * w, rng.uniform(.25, .75) * h
        dx = (x - kx + w / 2) % w - w / 2
        r = np.sqrt((dx / 3.4) ** 2 + (y - ky) ** 2)
        f = f + np.sign(y - ky) * 14 * np.exp(-(r / 13) ** 2)
    ring = .5 + .5 * np.sin(f * 2 * np.pi / 11 + rausch(h, w, 14, 160, rng) * 2.2)
    return .5 + .18 * (ring - .5) + .085 * rausch(h, w, .55, 34, rng) + .04 * rausch(h, w, .9, 9, rng) + .10 * rausch(h, w, 16, 150, rng)


def planken(name, w, reihen, ph, stufen, q, stoss):
    """Kachelbare Bordwand; mit stoss: Plankenstösse mit je vier Nägeln"""
    aus = np.zeros((reihen * ph, w, 3))
    for r in range(reihen):
        rng = np.random.default_rng(100 + r * 7)
        v = maser(ph, w, rng, rng.integers(0, 3)) + rng.uniform(-.09, .09)
        y, x = np.mgrid[0:ph, 0:w].astype(float)
        kante = 1 - .92 * np.exp(-(y / 1.7) ** 2) - .75 * np.exp(-((ph - 1 - y) / 2.6) ** 2) + .22 * np.exp(-((y - 4) / 1.5) ** 2)
        if stoss:
            jx = int(w * (.23 + .37 * ((r * 2) % 3) / 1.3)) % w
            d = np.abs((x - jx + w / 2) % w - w / 2)
            kante = kante * (1 - .85 * np.exp(-(d / 1.6) ** 2)) * (1 + .18 * np.exp(-((x - jx - 4) / 1.6) ** 2))
        c = farbe(v, stufen) * kante[..., None]
        if stoss:
            for ox in (-15, 15):
                for oy in (ph * .27, ph * .73):
                    dx = (x - (jx + ox) + w / 2) % w - w / 2
                    c *= (1 - .55 * np.clip(1 - (np.sqrt(dx ** 2 + (y - oy - 1.6) ** 2) - 4) / 3, 0, 1))[..., None]
                    m = np.clip(5 - np.sqrt(dx ** 2 + (y - oy) ** 2), 0, 1)[..., None]
                    licht = np.clip(.42 - (dx * .05 + (y - oy) * .07), .1, 1)[..., None]
                    c = c * (1 - m) + m * np.array([120, 104, 88]) * licht * 1.5
        aus[r * ph:(r + 1) * ph] = c
    Image.fromarray(np.clip(aus, 0, 255).astype('uint8')).save(os.path.join(OUT, name), quality=q, method=6)


def mit_schatten(name, c, a, rand, tiefe, sigma, staerke, q):
    """Form auf grössere, durchsichtige Fläche legen und den Schlagschatten gleich einrechnen"""
    h, w = a.shape
    al = np.zeros((h + 2 * rand, w + 2 * rand))
    al[rand:rand + h, rand:rand + w] = weich(a.astype(float), .6)
    co = np.zeros((*al.shape, 3))
    co[rand:rand + h, rand:rand + w] = np.clip(c, 0, 255)
    s = weich(np.roll(al, tiefe, 0), sigma) * staerke
    ges = al + s * (1 - al)
    co = co * (al / np.maximum(ges, 1e-6))[..., None] + np.array([14, 6, 1]) * ((s * (1 - al)) / np.maximum(ges, 1e-6))[..., None]
    Image.fromarray(np.dstack([co, ges * 255]).astype('uint8')).save(os.path.join(OUT, name), quality=q, method=6)


def brett(name, w, h, stufen, seed, rauh, q=80):
    """Einzelnes Brett mit ausgefransten Enden, 9-teilig dehnbar"""
    rng = np.random.default_rng(seed)
    v = maser(h, w, rng, 1)
    ende = lambda n: 2 + np.abs(np.repeat(rng.uniform(0, rauh, h // n + 1), n)[:h] + weich(rng.standard_normal(h), 2) * 1.2)
    xl, xr = ende(5), ende(4)
    yt, yb = 1.5 + weich(rng.standard_normal(w), 14, mode='wrap') * 3, 1.5 + weich(rng.standard_normal(w), 18, mode='wrap') * 3
    y, x = np.mgrid[0:h, 0:w].astype(float)
    a = (x > xl[:, None]) & (x < w - 1 - xr[:, None]) & (y > yt) & (y < h - 1 - yb)
    b = np.exp(-(abstand(np.pad(a, 1))[1:-1, 1:-1] / 2.3) ** 2)
    c = farbe(v, stufen) * (1 + np.where(y < h / 2, .55, -.6) * b)[..., None] * (1 - .35 * np.exp(-(np.minimum(x, w - x) / 9) ** 2))[..., None]
    mit_schatten(name, c, a, 12, 4, 3.2, .6, q)


def bogen(h, w, rng, stufen=PERGAMENT):
    return farbe(.56 + rausch(h, w, 26, 26, rng) * .10 + rausch(h, w, 8, 8, rng) * .05 + rausch(h, w, 1, 1, rng) * .018 + rausch(h, w, .6, 7, rng) * .02, stufen)


def zettel(name, s, seed, stufen=PERGAMENT):
    """Pergament mit gerissenem, gebräuntem Rand, 9-teilig dehnbar"""
    rng = np.random.default_rng(seed)
    c = bogen(s, s, rng, stufen)
    y, x = np.mgrid[0:s, 0:s].astype(float)
    e = lambda: weich(rng.standard_normal(s), 1.4, mode='wrap') * 1.6 + weich(rng.standard_normal(s), 6, mode='wrap') * 4
    a = (x > 4 + e()[:, None]) & (x < s - 5 - e()[:, None]) & (y > 4 + e()) & (y < s - 5 - e())
    d = abstand(np.pad(a, 1))[1:-1, 1:-1]
    k = np.exp(-(d / 9) ** 2) * .42 + np.exp(-(d / 2.2) ** 2) * .38
    mit_schatten(name, c * (1 - k[..., None] * np.array([.62, .86, 1.1])), a, 16, 6, 5, .62, 82)


def rahmen(s, b):
    """Bilderrahmen auf Gehrung, Kanten gebrochen, 9-teilig dehnbar"""
    y, x = np.mgrid[0:s, 0:s].astype(float)
    quer = np.minimum(x, s - 1 - x) < np.minimum(y, s - 1 - y)
    v = np.where(quer, maser(s, s, np.random.default_rng(31), 0).T, maser(s, s, np.random.default_rng(32), 0))
    d = np.minimum.reduce([x, y, s - 1 - x, s - 1 - y])
    oben = np.where(quer, x < s / 2, y < s / 2)
    k = 1 + .5 * np.exp(-((d - 4) / 2.5) ** 2) * np.where(oben, 1, -.7) - .8 * np.exp(-(d / 1.4) ** 2) - .6 * np.exp(-((b - 1 - d) / 3) ** 2)
    k *= 1 - .7 * np.exp(-((np.minimum(x, s - 1 - x) - np.minimum(y, s - 1 - y)) / 1.3) ** 2)
    c = farbe(v, MITTEL) * k[..., None]
    Image.fromarray(np.dstack([np.clip(c, 0, 255), (d < b) * 255.]).astype('uint8')).save(os.path.join(OUT, 'rahmen.webp'), quality=80, method=6)


def seil():
    w, h = 36, 14
    y, x = np.mgrid[0:h * 4, 0:w * 4].astype(float) / 4
    u = (x + (y - h / 2) * 1.15) % 12 / 12
    rund = np.sqrt(np.clip(1 - ((y - h / 2 + .5) / (h / 2)) ** 2, 0, 1))
    c = farbe(.12 + .78 * np.sin(u * np.pi) ** .7 * rund + .05 * np.sin(x * 1.6 - y * 2.6), ['#2a190b', '#6e4c25', '#ab8147', '#d8b576', '#f0d9a4'])
    b = Image.fromarray(np.dstack([c, (rund > .06) * 255.]).astype('uint8')).resize((w * 2, h * 2), Image.LANCZOS)
    b.save(os.path.join(OUT, 'seil.webp'), quality=88, method=6)
    b.rotate(90, expand=True).save(os.path.join(OUT, 'seil-hoch.webp'), quality=88, method=6)


if __name__ == '__main__':
    planken('planken.webp', 1100, 6, 104, DUNKEL, 72, True)
    planken('latten.webp', 640, 3, 80, MITTEL, 74, False)
    brett('brett.webp', 420, 60, MITTEL, 3, 5)
    brett('brett-rot.webp', 420, 60, ROT, 5, 5)
    brett('schild.webp', 900, 120, MITTEL, 11, 8)
    brett('tafel.webp', 900, 200, TAFEL, 23, 8)
    zettel('zettel.webp', 240, 9)
    zettel('zettel-alt.webp', 240, 14, ALT)
    rahmen(160, 30)
    seil()
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))
