#!/usr/bin/env python3
"""Baut die Tondatei des Spiels: public/klang.mp3 und src/ui/klang-karte.json.

Quellen (nur zum Bauen nötig, nicht zum Spielen):
  VCSL   https://github.com/sgossner/VCSL       CC0  -> VCSL=/pfad/zu/vcsl
  FluidR3_GM.sf2  (Ubuntu: fluid-soundfont-gm)  MIT  -> SF2=/usr/share/sounds/sf2/FluidR3_GM.sf2
Aufruf: python3 scripts/klang/bauen.py [Ordner für Einzelspuren]
"""
import glob, hashlib, json, os, struct, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
sys.path.insert(0, os.path.dirname(__file__))
from dsp import *
from effekte import effekte
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); VC = os.environ.get('VCSL', '/home/user/sgossner/vcsl'); SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')

def lade(p):
    x, sr = sf.read(p); x = x.mean(1) if x.ndim > 1 else x
    if sr != SR: g = np.gcd(sr, SR); x = resample_poly(x, SR // g, sr // g)
    return x
def trim(x, th=.02):
    i = int(np.argmax(np.abs(x) > th * np.abs(x).max())); return x[max(0, i - 90):]
def V(name):
    h = sorted(glob.glob(f'{VC}/*/*/{glob.escape(name)}*.wav')) or sorted(glob.glob(f'{VC}/*/*/{glob.escape(name)}*/*.wav'))
    if not h: raise SystemExit('fehlt in VCSL: ' + name)
    x = trim(lade(h[0])); return x / np.abs(x).max()

def tonhoehe(x, m):
    """genaue Tonhöhe nahe der erwarteten MIDI-Note (Abweichung in Halbtönen)"""
    s = x[n_(.12):n_(.75)]; s = s * np.hanning(len(s)); N = 1 << 19; S = np.abs(np.fft.rfft(s, N)); f0 = 440 * 2 ** ((m - 69) / 12); best = []
    for h in (1, 2, 3):
        a, b = int(f0 * h * .96 * N / SR), int(f0 * h * 1.04 * N / SR); k = a + int(np.argmax(S[a:b])); best.append((S[k], 12 * np.log2(k * SR / N / h / f0)))
    return max(best)[1]
def laut(x):
    """empfundene Lautstärke des lautesten Abschnitts (grobe Ohrkurve)"""
    y = shelf_hi(hp(x, 90, 1), 1500, 4); w = n_(.25); c = np.cumsum(np.concatenate([[0], y ** 2])); return np.sqrt(np.max(c[w:] - c[:-w]) / w) if len(y) > w else np.sqrt((y ** 2).mean())

def zuegig(x, ms=30):
    """träge Einsätze straffen: der Ton ist nach etwa `ms` da, ohne dass sich seine Klangfarbe ändert"""
    w = n_(.03); e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')); ziel = np.median(e[n_(.25):n_(.9)]); i = int(np.argmax(e > .1 * ziel)); x, e = x[i:], e[i:]
    m = n_(.6); g = np.ones(len(x)); g[:m] = np.clip(ziel / (e[:m] + 1e-9), 1, 7) * np.linspace(1, 0, m) + np.linspace(0, 1, m); g[:m] = np.maximum(g[:m], np.clip(.75 * ziel / (e[:m] + 1e-9), 1, 7)); a = n_(ms / 1000)
    y = x * np.convolve(np.pad(g, (200, 200), 'edge'), np.ones(401) / 401, 'valid'); y[:a] *= np.linspace(0, 1, a) ** .7; return y

def fluid(jobs):
    """spielt (Programm, Note, Stärke, Dauer) hintereinander in fluidsynth und schneidet sie einzeln heraus"""
    slot = 6.; ev = []
    for i, (p, m, v, d) in enumerate(jobs): t = int(i * slot * 960); ev += [(t, bytes([0xC0, p])), (t + 10, bytes([0x90, m, v])), (t + 10 + int(d * 960), bytes([0x80, m, 0]))]
    trk = b'\0\xff\x51\x03' + (500000).to_bytes(3, 'big'); last = 0
    def vl(n):
        o = [n & 127]; n >>= 7
        while n: o.append(n & 127 | 128); n >>= 7
        return bytes(o[::-1])
    for t, b in sorted(ev, key=lambda e: e[0]): trk += vl(t - last) + b; last = t
    trk += vl(960 * 6) + b'\xff\x2f\0'
    with tempfile.TemporaryDirectory() as d:
        open(d + '/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(trk)) + trk)
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.8', '-r', str(SR), '-O', 's24', '-F', d + '/a.wav', SF2, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x, _ = sf.read(d + '/a.wav')
    x = x.mean(1); return [trim(x[n_(i * slot):n_(i * slot + slot - .1)], .01) for i in range(len(jobs))]

def schleife(x, a, b, weit=.09):
    """nahtlose Schleife: sucht zwei gleichlaufende Stellen und blendet sie ineinander"""
    w = n_(.05); i = n_(a); ref = x[i - w:i + w]; best = (-2, 0)
    for j in range(n_(b - .22), min(n_(b), len(x) - w), 7):
        s = x[j - w:j + w]; c = float(ref @ s / (np.linalg.norm(ref) * np.linalg.norm(s) + 1e-9)); best = max(best, (c, j))
    j = best[1]; f = n_(weit if best[0] > .8 else .24); g = np.linspace(0, 1, f); y = x[:j + n_(.05)].copy()
    y[j - f:j] = x[j - f:j] * np.sqrt(1 - g) + x[i - f:i] * np.sqrt(g); m = min(n_(.05), len(x) - i); y[j:j + m] = x[i:i + m]; return y, i / SR, j / SR, best[0]

# Instrumente: Noten, Länge, Klangfarbe, Schleife (Sekunden) – Lautstärke wird angeglichen
INS = {
    'harfe': dict(q='vcsl', noten={43: 'E1', 50: 'D2', 56: 'G#2', 62: 'D3', 68: 'G#3', 74: 'D4', 80: 'G#4', 86: 'D5'}, len=2.6, top=5200),
    'gitarre': dict(q=24, noten=[40, 45, 50, 55, 60, 65, 70], v=70, len=2.0, top=4600),
    'bass': dict(q=32, noten=[31, 37, 43, 49], v=82, len=1.6, top=2600),
    'konz': dict(q=23, noten=[55, 60, 65, 70, 75, 80], v=74, len=1.7, top=3600, loop=(.62, 1.5)),
    'geige': dict(q=110, noten=[57, 62, 67, 72, 77, 82], v=76, len=1.9, top=4200, loop=(.8, 1.72)),
    'floete': dict(q='flute', noten={60: 'C3', 64: 'E3', 69: 'A3', 74: 'D4', 79: 'G4', 83: 'B4'}, len=2.0, top=4800, loop=(.9, 1.85)),
    'horn': dict(q=60, noten=[48, 54, 60, 66, 72], v=92, len=1.7, top=3400, loop=(.7, 1.5)),
    'chor': dict(q=52, noten=[45, 52, 59, 65], v=90, len=2.0, top=3000, loop=(.8, 1.8)),
    'streich': dict(q=48, noten=[38, 45, 52, 59, 66], v=80, len=2.2, top=3000, loop=(.9, 2.0)),
    'cello': dict(q=42, noten=[38, 44, 50, 56], v=104, len=.75, top=3200),
    'pauke': dict(q=47, noten=[41, 48], v=100, len=1.7, top=2600),
}
TROMMEL = {
    'rahmen': ('Frame Drum/HDrumL_Hit_v2_rr1', 1.1, .7), 'rahmen2': ('Frame Drum/HDrumL_Hit_v2_rr2', 1.0, .7), 'rand': ('Frame Drum/HDrumS_HitMuted_v2_rr1', .4, .55), 'geister': ('Frame Drum/HDrumS_Hand_v1_rr1', .4, .5),
    'gross': ('Bass Drum 1/BDrumNew_hit_v5_rr1', 1.7, .9), 'snare': ('Snare Drum, Rope Tension/Low/RopeSnare_low_sn_Main_vl2_rr1', .45, .7), 'snare2': ('Snare Drum, Rope Tension/Low/RopeSnare_low_sn_Main_vl2_rr2', .45, .7),
    'schuettel': ('Shaker, Small/Mid_ShakerLowFaster_Down_rr1', .22, .4), 'schuettel2': ('Shaker, Small/Mid_ShakerLowFaster_Up_rr1', .22, .4), 'becken': ('Suspended Cymbal 1/susCymb1_cresc_2s', 3.4, .7),
}

def main():
    out = {}; jobs = [(k, m, (d['q'], m, d['v'], d['len'] + .3 if d.get('loop') else d['len'])) for k, d in INS.items() if isinstance(d['q'], int) for m in d['noten']]
    fl = dict(((k, m), x) for (k, m, _), x in zip(jobs, fluid([j for *_, j in jobs])))
    for k, d in INS.items():
        for m in d['noten']:
            x = V('Folk Harp/EWHarp_Normal_%s_v3' % d['noten'][m]) if d['q'] == 'vcsl' else V('Baroque Tenor Recorder/SusVib/TenRecorder_SusVib_%s_' % d['noten'][m]) if d['q'] == 'flute' else fl[k, m]
            ab = tonhoehe(x, m) if isinstance(d['q'], str) else 0.; x = hp(lp(x[:n_(d['len'] + .4)], d['top'], 1), 35 if m < 50 else 90)
            if d['q'] == 'flute': x = lp(x, 6000)
            if k in ('konz', 'geige', 'floete', 'horn', 'cello'): x = zuegig(x)
            e = dict(m=round(m + ab, 3)); y = x[:n_(d['len'])]
            if d.get('loop'):
                y, a, b, c = schleife(x, *d['loop']); e.update(a=a, b=b)
                if c < .8 and k not in ('chor', 'streich'): print(f'  Schleife {k} {m}: Gleichlauf nur {c:.2f}')
            y = fade(y, .002, .004 if d.get('loop') else d['len'] * .35); y = y * (.12 / laut(y)); p = np.abs(y).max()
            if p > .92: y *= .92 / p; e['g'] = round(float(p / .92), 3)
            out[f'{k}{m}'] = (y, e)
            if abs(ab) > .3: print(f'  Stimmung {k} {m}: {ab:+.2f} Halbtöne')
    for k, (p, L, g) in TROMMEL.items(): x = V(p); x = lp(x, 7000)[:n_(L)]; out[k] = (norm(fade(x, .001, L * .4), g), {})
    for k, (y, g, r) in effekte(V).items(): out[k] = (norm(fade(hp(y, 24), .0006, r), g), {})
    # aneinanderreihen; ein Knacks am Anfang dient als Messpunkt, weil MP3-Dekoder verschieden viel Vorlauf lassen
    band = [np.zeros(n_(.1)), np.array([.9, -.9]), np.zeros(n_(.15))]; pos = sum(map(len, band)); t0 = n_(.1); karte = {}
    for k, (y, e) in out.items():
        karte[k] = {'t': round((pos - t0) / SR, 5), 'd': round(len(y) / SR, 4), **{q: round(v, 5) for q, v in e.items()}}; band += [y, np.zeros(n_(.05))]; pos += len(y) + n_(.05)
    x = np.concatenate(band).astype(np.float32); os.makedirs(ROOT + '/public', exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/k.wav', x, SR, subtype='PCM_24'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', d + '/k.wav', '-ac', '1', '-c:a', 'libmp3lame', '-q:a', '5', '-map_metadata', '-1', ROOT + '/public/klang.mp3'], check=True)
    karte['_'] = {'v': hashlib.md5(open(ROOT + '/public/klang.mp3', 'rb').read()).hexdigest()[:8]}  # Fassung, damit Browser nie eine alte Datei zur neuen Karte laden
    json.dump(karte, open(ROOT + '/src/ui/klang-karte.json', 'w'), separators=(',', ':'))
    print(len(karte) - 1, 'Klänge,', round(len(x) / SR, 1), 's,', os.path.getsize(ROOT + '/public/klang.mp3') // 1024, 'KB')
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        for k, (y, _) in out.items(): sf.write(f'{sys.argv[1]}/{k}.wav', y, SR)
main()
