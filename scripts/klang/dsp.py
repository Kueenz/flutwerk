# Werkzeugkasten für die Klang-Werkstatt: Rauschen, Filter, Hüllkurven, Resonanzen, Hall.
import numpy as np
from scipy import signal as sg
SR = 44100
rng = np.random.default_rng(7)

def n_(sec): return int(sec * SR)
def t_(sec): return np.arange(n_(sec)) / SR
def noise(sec): return rng.standard_normal(n_(sec)) * .35
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, min(f, SR * .45), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sg.sosfilt(sg.butter(o, [a, min(b, SR * .45)], 'band', fs=SR, output='sos'), x)
def peak(x, f, db, q=1.):
    A = 10 ** (db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A]); return sg.lfilter(b / a[0], a / a[0], x)
def shelf_hi(x, f, db): y = lp(x, f, 1); return y + (x - y) * 10 ** (db / 20)
def env(n, a, d, hold=0.):
    """Anschlag a, Halten, danach exponentiell mit Zeitkonstante d"""
    t = np.arange(n) / SR; e = np.exp(-np.maximum(0, t - a - hold) / d); m = t < a; e[m] = np.sin(t[m] / a * np.pi / 2) if a > 0 else 1; return e
def sweep(sec, f0, f1, tau):
    """Sinus, dessen Tonhöhe von f0 nach f1 gleitet"""
    f = f1 + (f0 - f1) * np.exp(-t_(sec) / tau); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def sweep_lp(x, f0, f1, tau, o=2):
    """Tiefpass mit wandernder Grenze, blockweise mit weichen Übergängen"""
    B = 512; y = np.zeros(len(x) + B * 2); w = np.hanning(B * 2 + 1)[:-1]; p = np.concatenate([np.zeros(B), x, np.zeros(B * 2)])
    for i in range(0, len(x) + B, B):
        f = f1 + (f0 - f1) * np.exp(-i / SR / tau); a = max(0, i - 2048 + B); seg = p[a:i + 2 * B]
        y[i:i + 2 * B] += (lp(seg, max(30, f), o)[-2 * B:] * w)[:len(y) - i]
    return y[B:B + len(x)]
def sat(x, g=1.): return np.tanh(x * g) / np.tanh(g)
def add(dst, x, at=0., g=1.):
    i = n_(at); m = min(len(x), len(dst) - i)
    if m > 0: dst[i:i + m] += x[:m] * g
    return dst
def modes(sec, parts):
    """Summe gedämpfter Eigenschwingungen: (Hz, Stärke, Abklingzeit)"""
    t = t_(sec); y = np.zeros(len(t))
    for f, a, d in parts: y += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
    y[:44] *= np.linspace(0, 1, 44); return y
def crackle(sec, rate, f0, f1, dec):
    """Splitter: dichte, dann seltener werdende kleine Schläge"""
    y = np.zeros(n_(sec))
    for _ in range(rng.poisson(rate * dec)):
        at = rng.exponential(dec); L = rng.uniform(.002, .012)
        if at + .05 > sec: continue
        s = noise(.05) * env(n_(.05), 0, L); f = np.exp(rng.uniform(np.log(f0), np.log(f1))); add(y, bp(s, f * .7, f * 1.5), at, rng.uniform(.3, 1) * np.exp(-at / dec * .5))
    return y
def drops(sec, n, f0, f1, a, b):
    """Tropfen: kurze, nach oben gleitende Bläschentöne"""
    y = np.zeros(n_(sec))
    for _ in range(n):
        at = a + (b - a) * rng.beta(1.3, 2.4); L = rng.uniform(.005, .016); f = np.exp(rng.uniform(np.log(f0), np.log(f1))); t = t_(L * 4)
        if at + L * 4 > sec: continue
        add(y, np.sin(2 * np.pi * f * (t + .05 * t * t / L)) * np.exp(-t / L) * np.minimum(1, t / .002), at, rng.uniform(.15, 1) * (300 / f) ** .3)
    return y
def hall(x, dec=1.2, tone=2500, mix=.25, pre=.018, tail=None):
    """offener Hall: Rauschfahne, die nach hinten dunkler wird"""
    m = n_(dec * 2.2); h = rng.standard_normal(m) * np.exp(-np.arange(m) / SR / dec * 2.2)
    h = sweep_lp(h, tone, tone * .22, dec * .5); h /= np.sqrt((h ** 2).sum()); w = sg.fftconvolve(x, h)
    y = np.zeros(max(len(x), n_(tail)) if tail else len(x)); add(y, x); add(y, w, pre, mix); return y
def fade(x, a=.001, r=.05):
    x = x.copy(); i, j = max(1, n_(a)), min(len(x), max(1, n_(r))); x[:i] *= np.linspace(0, 1, i); x[-j:] *= np.cos(np.linspace(0, np.pi / 2, j)) ** 2; return x
def norm(x, p=.9): return x * (p / (np.abs(x).max() + 1e-9))
def rate(x, r):
    """schneller (r>1, höher) oder langsamer abspielen"""
    m = int(len(x) / r); return np.interp(np.arange(m) * r, np.arange(len(x)), lp(x, SR * .45 / r, 4) if r > 1 else x)
