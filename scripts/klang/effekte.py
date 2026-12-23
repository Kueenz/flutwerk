# Alle Effekte des Spiels, vorgerechnet: Rauschen, Resonanzen und echte Trommeln (VCSL, CC0) übereinandergelegt.
import numpy as np
from dsp import *

def effekte(V):
    """V(name) lädt eine VCSL-Aufnahme, mono und getrimmt. Rückgabe: {name: (Ton, Spitze, Ausblenden)}"""
    F = {}
    bd = V('Bass Drum 2/bassdrum_hit_ff'); bdf = V('Bass Drum 2/bassdrum_hit_f'); fd = V('Frame Drum/HDrumL_Hit_v3_rr1'); fd2 = V('Frame Drum/HDrumL_Hit_v3_rr2')

    # --- Kanone: Knall, Druckwelle, Bauch, grosse Trommel, dann rollt das Echo über das Wasser zurück
    for k, (f0, f1, br, ech) in enumerate([(120, 31, 5200, (.31, .62, 1.05)), (108, 29, 4300, (.27, .7, 1.2)), (132, 34, 6000, (.36, .58, .98))]):
        y = np.zeros(n_(3.1)); N = n_(.09)
        add(y, bp(noise(1.2), 260, 2300) * env(n_(1.2), .001, .075), .001, 3.1)                            # Druckwelle in den Mitten: trägt auch auf Handy-Lautsprechern
        add(y, sweep_lp(noise(1.5), br, 240, .1) * env(n_(1.5), .002, .15), .002, 2.3)                     # Pulver, wird schnell dunkler
        add(y, sat(sweep(1.2, f0, f1, .07), 1.8) * env(n_(1.2), .003, .2), .001, .95)                      # Bauch
        add(y, sat(sweep(.5, f0 * 2.4, f1 * 2.6, .045), 2.2) * env(n_(.5), .002, .1), .001, .8)            # Schlag mit Obertönen
        add(y, rate(bd, .82 + k * .05), .002, .6)
        y = sat(y, 1.5)
        add(y, hp(noise(.09), 1100) * env(N, 0, .006), 0, 1.9); add(y, bp(noise(.09), 500, 3500) * env(N, 0, .014), 0, 1.5)   # Knall obendrauf, ungezähmt
        for i, e in enumerate(ech):                                                                       # Echos
            add(y, bp(noise(.9), 130, 1100 / (i * .6 + 1)) * env(n_(.9), .015 + i * .015, .12 + i * .06), e, .85 / (i + 1))
        roll = bp(noise(2.9), 60, 420) * np.interp(np.arange(n_(2.9)) / SR, np.linspace(0, 2.9, 22), np.abs(rng.normal(.8, .45, 22))) * env(n_(2.9), .12, .7)
        add(y, roll, .1, .85)
        F[f'kanone{k + 1}'] = (hall(peak(y, 62, -4), 1.5, 1900, .3), .97, .6)

    # Drei Einschläge, die man auch leise sofort auseinanderhält: Holz ist hart und hell und zerfällt in einzelne Brüche,
    # Wasser rauscht weich auf und regnet zurück, Seewesen geben nur einen dumpfen, nassen Stoss. Tiefbass bleibt den Kanonen.
    for k, b in enumerate((1., .88, 1.13, .8)):                                                            # Holz: Schlag, brechende Planken, fallende Splitter
        y = np.zeros(n_(1.35))
        add(y, bp(noise(.1), 900, 6000) * env(n_(.1), 0, .009), 0, 3.4)
        add(y, modes(.6, [(f * b, a, d) for f, a, d in [(196, .7, .06), (318, 1., .06), (467, .95, .05), (702, .8, .04), (1060, .6, .03), (1630, .42, .02), (2380, .25, .012)]]), .001, .95)
        add(y, sat(sweep(.3, 210 * b, 95, .03), 1.8) * env(n_(.3), .002, .045), .001, .6)
        add(y, crackle(.5, 260, 900, 5200, .09), .012, 1.5)
        at = .055
        for i in range(5):                                                                                # Planken brechen nacheinander
            f = rng.uniform(430, 1150) * b; v = 1.15 * .76 ** i
            add(y, bp(noise(.05), 1000, 5500) * env(n_(.05), 0, .0045), at, 2.2 * v); add(y, modes(.25, [(f, 1., .032), (f * 1.62, .6, .02), (f * 2.7, .3, .011)]), at, .62 * v)
            at += rng.uniform(.035, .085)
        for i in range(11):                                                                               # Splitter fallen auf Deck
            f = rng.uniform(900, 2300); c = rng.uniform(.34, 1.05); add(y, modes(.1, [(f, 1., .013), (f * 1.9, .4, .007)]), c, .3 * (1.2 - c) * rng.uniform(.5, 1.2))
        F[f'treffer{k + 1}'] = (hall(hp(sat(y, 1.25), 95), .6, 3200, .13), .93, .35)
    for k, (b, len_) in enumerate([(1., 1.9), (.86, 2.1), (1.16, 1.75)]):                                   # Wasser: kurzes Plumpsen, Fontäne rauscht auf, Regen zurück
        y = np.zeros(n_(len_)); t = t_(.3)
        add(y, bp(noise(.2), 450, 2600) * env(n_(.2), .004, .03), 0, 1.)
        add(y, np.sin(2 * np.pi * np.cumsum(b * (150 + 190 * np.minimum(1, t / .16) ** 2)) / SR) * env(len(t), .012, .05), .015, .5)
        add(y, bp(noise(1.4), 800 * b, 4600) * env(n_(1.4), .13, .24), .02, 2.1)
        add(y, bp(noise(1.5), 1900 * b, 6800) * env(n_(1.5), .24, .3), .24, 1.05)
        add(y, drops(len_, 150, 700, 2600, .4, len_ - .15), 0, .3)
        F[f'platsch{k + 1}'] = (hall(hp(y, 170), .6, 4200, .12), .7, .4)
    for k, b in enumerate((1., .86, 1.12)):                                                                 # Seewesen: dumpf und nass
        y = np.zeros(n_(.7))
        add(y, sat(sweep(.4, 185 * b, 78, .04), 1.8) * env(n_(.4), .003, .07), 0, 1.); add(y, bp(noise(.3), 180, 900) * env(n_(.3), .002, .035), 0, 2.4)
        t = t_(.3); add(y, bp(noise(.3), 420 * b, 1500) * (.6 + .4 * np.sin(2 * np.pi * 38 * t)) * env(len(t), .03, .06), .035, 1.1)
        F[f'koerper{k + 1}'] = (hall(lp(hp(sat(y, 1.2), 70), 2300), .5, 1400, .12), .85, .2)

    # --- Explosion (Bomben, Bosse, sinkende Gegner)
    for k, b in enumerate((1., .86)):
        y = np.zeros(n_(3.4))
        add(y, hp(noise(.1), 900) * env(n_(.1), 0, .012), 0, 2.2)
        add(y, bp(noise(1.6), 230, 1900) * env(n_(1.6), .002, .15), 0, 3.4)
        add(y, sweep_lp(noise(2.4), 4600, 160, .2) * env(n_(2.4), .004, .34), 0, 2.4)
        add(y, sat(sweep(2.2, 98 * b, 29, .12), 2.2) * env(n_(2.2), .004, .32), 0, 1.)
        add(y, rate(bd, .62 * b), .002, .7); add(y, rate(bdf, .55), .06, .35)
        add(y, crackle(2.2, 130, 500, 3800, .4), .08, 1.3)
        for i, e in enumerate((.42, .9, 1.5)): add(y, lp(noise(1.) * env(n_(1.), .03, .22), 420 / (i + 1) + 120), e, .7 / (i + 1))
        F[f'knall{k + 1}'] = (hall(peak(sat(y, 1.35), 58, -4), 1.7, 1700, .32), .98, .8)

    # --- Donner: Riss, Schlag, langes Rollen
    for k, b in enumerate((1., .85)):
        y = np.zeros(n_(4.2))
        for _ in range(9): add(y, hp(noise(.06), 1500) * env(n_(.06), 0, .006), rng.uniform(0, .13), rng.uniform(.5, 1.5))
        add(y, sweep_lp(noise(1.2), 6500, 240, .13) * env(n_(1.2), .002, .16), .02, 2.2)
        add(y, sat(sweep(1.6, 82 * b, 31, .18), 2.4) * env(n_(1.6), .01, .3), .05, .8)
        s = np.interp(np.arange(n_(4.)) / SR, np.linspace(0, 4, 34), np.abs(rng.normal(.7, .55, 34))); add(y, hp(sweep_lp(noise(4.), 1500, 160, 1.1), 55) * s * env(n_(4.), .12, 1.15), .1, 2.6)
        add(y, rate(V('Gong 1/gong_f'), .5)[:n_(3.)], .05, .28)
        F[f'donner{k + 1}'] = (hall(sat(y, 1.2), 1.6, 1200, .25), .95, 1.)

    # --- Kreaturen und Technik
    y = np.zeros(n_(1.0))                                                                                 # Biss
    for i, a in enumerate((0, .055, .1)): add(y, bp(noise(.09), 700 - i * 120, 3400 - i * 500) * env(n_(.09), .001, .014), a, 1.5 - i * .25); add(y, modes(.2, [(260 - i * 30, 1, .03), (430, .6, .02)]), a, .7)
    add(y, sat(sweep(.5, 105, 46, .08), 2) * env(n_(.5), .004, .13), .004, 1.); add(y, crackle(.8, 90, 800, 3000, .13), .1, .6); F['biss'] = (hall(sat(y, 1.4), .5, 2000, .15), .85, .3)
    y = np.zeros(n_(.9)); t = t_(.35)                                                                     # Spucken
    add(y, np.sin(2 * np.pi * np.cumsum(520 * np.exp(-t / .16) + 130 + 38 * np.sin(2 * np.pi * 27 * t)) / SR) * env(len(t), .012, .09), 0, .55); add(y, bp(noise(.4), 350, 1900) * env(n_(.4), .02, .07), 0, 1.); add(y, drops(.8, 14, 300, 900, .08, .5), 0, .25); F['spucke'] = (hall(y, .4, 1800, .12), .7, .25)
    y = np.zeros(n_(1.2))                                                                                 # Blitzwaffe
    for i in range(26): a = rng.exponential(.13); add(y, bp(noise(.03), 1600, 7500) * env(n_(.03), 0, rng.uniform(.002, .008)), min(a, .8), rng.uniform(.5, 1.6) * np.exp(-a / .25))
    t = t_(.5); add(y, sat(np.sign(np.sin(2 * np.pi * 96 * t)) * .5 + noise(.5), 1.5) * env(len(t), .001, .09) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 31 * t))), 0, .45); add(y, sat(sweep(.5, 170, 48, .05), 2) * env(n_(.5), .002, .1), 0, .9); F['blitz'] = (hall(lp(y, 6500), .7, 3000, .2), .8, .3)
    y = np.zeros(n_(1.7)); w = np.interp(np.arange(n_(1.6)) / SR, np.linspace(0, 1.6, 40), np.abs(rng.normal(1, .3, 40)))            # Flammenstoss
    add(y, lp(noise(1.6), 420) * w * env(n_(1.6), .14, .5, .3), 0, 3.4); add(y, bp(noise(1.6), 500, 2400) * w * env(n_(1.6), .09, .33, .25), 0, .95); add(y, crackle(1.6, 60, 700, 3500, .6), .1, .4); F['flamme'] = (hall(sat(y, 1.2), .6, 1600, .15), .88, .4)
    y = np.zeros(n_(1.5))                                                                                 # Schild bricht: Glas, dann fällt die Spannung ab
    add(y, modes(1.2, [(f, a, d) for f, a, d in [(1174, .5, .2), (1568, .45, .17), (2093, .35, .13), (2790, .22, .09), (587, .5, .26)]]), 0, .5); add(y, crackle(.9, 160, 1800, 6500, .1), 0, .5); t = t_(.8); add(y, np.sin(2 * np.pi * np.cumsum(420 * np.exp(-t / .22) + 70) / SR) * env(len(t), .004, .2), 0, .75); F['schild'] = (hall(lp(y, 7000), .9, 3500, .25), .75, .4)
    y = np.zeros(n_(1.1))                                                                                 # Harpune: Sehne schnalzt, Seil surrt
    add(y, modes(.5, [(98, 1, .1), (147, .8, .08), (294, .5, .05), (612, .3, .025)]), 0, .8); add(y, bp(noise(.08), 900, 4200) * env(n_(.08), 0, .007), 0, 1.3); t = t_(.7); add(y, bp(noise(.7), 700, 3200) * (.55 + .45 * np.sin(2 * np.pi * np.cumsum(46 - 26 * t / .7) / SR)) * env(len(t), .05, .17), .03, .85); add(y, rate(fd, 1.1), 0, .5); F['harpune'] = (hall(y, .5, 2200, .15), .82, .3)
    y = np.zeros(n_(.8)); a = V('Anvil/Anvil_Hit1_v3'); add(y, lp(rate(a, .8), 5200)[:n_(.7)], 0, .5); add(y, sat(sweep(.4, 230, 70, .035), 2) * env(n_(.4), .001, .06), 0, .8); add(y, bp(noise(.06), 900, 5000) * env(n_(.06), 0, .008), 0, 1.2); F['wucht'] = (hall(y, .6, 2600, .2), .8, .3)   # kritischer Treffer
    y = np.zeros(n_(4.6)); t = t_(4.4)                                                                    # Schiff geht unter: Balken ächzen, Wasser gurgelt
    f = 74 + 14 * np.sin(2 * np.pi * .43 * t) - 7 * t; saw = 2 * ((np.cumsum(f) / SR) % 1) - 1; g = np.clip(np.sin(2 * np.pi * .55 * t + .4), 0, 1) ** .7
    add(y, bp(saw, 160, 900) * g * env(len(t), .2, 1.7), 0, .55); add(y, rate(bd, .55), 0, .8); add(y, lp(noise(4.4), 520) * env(len(t), .8, 1.5), 0, 1.7); add(y, drops(4.4, 90, 130, 620, .5, 4.), 0, .3); add(y, crackle(3.5, 24, 400, 2200, 1.), 0, .7); F['untergang'] = (hall(sat(y, 1.1), 1.4, 1300, .28), .9, 1.)

    # --- Handwerk und Logbuch: Holz, Papier, Münzen – leise und trocken
    for k, r in enumerate((1., 1.09)):
        y = np.zeros(n_(.5)); add(y, modes(.3, [(330 * r, 1, .035), (790 * r, .6, .02), (1480 * r, .35, .012)]), 0, .7); add(y, bp(noise(.03), 800, 4000) * env(n_(.03), 0, .004), 0, .9); add(y, sweep(.2, 150, 80, .03) * env(n_(.2), .001, .04), 0, .6); F[f'hammer{k + 1}'] = (hall(y, .4, 2400, .14), .7, .15)
    y = np.zeros(n_(1.4)); add(y, lp(V('Anvil/Anvil_Hit2_v2'), 4500)[:n_(1.2)], 0, .8); add(y, modes(.3, [(210, 1, .04), (480, .5, .02)]), 0, .6); F['amboss'] = (hall(y, .8, 2600, .2), .65, .4)
    y = np.zeros(n_(.14)); add(y, modes(.12, [(520, 1, .014), (1180, .5, .008)]), 0, .7); add(y, bp(noise(.03), 1200, 4200) * env(n_(.03), .001, .005), 0, .35); F['tick'] = (y, .45, .03)
    for k, r in enumerate((1., 1.06, .93)):                                                               # Münzen: vier Stück fallen in den Beutel
        y = np.zeros(n_(.75))
        for i, a in enumerate((0, .052, .092, .16)): q = r * rng.uniform(.95, 1.06); add(y, modes(.4, [(1480 * q, .55, .05), (2310 * q, .42, .04), (3370 * q, .22, .028), (4620 * q, .08, .018)]), a + rng.uniform(0, .012), (1, .75, .6, .45)[i])
        add(y, lp(noise(.2), 900) * env(n_(.2), .004, .03), .16, .5); F[f'muenzen{k + 1}'] = (hall(lp(y, 5200), .5, 3000, .16), .55, .2)
    for nm, a, b2, L in (('auf', 700, 3000, .5), ('zu', 260, 1500, .36)):                                  # Buch
        y = np.zeros(n_(L + .15)); e = np.sin(np.linspace(0, np.pi, n_(L * .7))) ** 1.5; add(y, bp(noise(L * .7), a, b2) * e, 0, 1.); add(y, crackle(L, 40, 1200, 4200, .09), .02, .25)
        if nm == 'zu': add(y, sweep(.2, 170, 75, .03) * env(n_(.2), .002, .05), L * .5, 1.2)
        F['buch_' + nm] = (hall(y, .3, 2200, .1), .5, .1)
    y = np.zeros(n_(.45))                                                                                 # Nein: zweimal dumpf auf Holz
    for a, q in ((0, 1.), (.12, .84)): add(y, modes(.25, [(196 * q, 1, .04), (412 * q, .5, .022)]), a, .8); add(y, bp(noise(.03), 400, 1800) * env(n_(.03), .001, .006), a, .5)
    F['nein'] = (y, .55, .08)

    # --- Glocke, Nebelhorn, Geist
    y = np.zeros(n_(3.2)); add(y, modes(3.1, [(440 * r, a, d) for r, a, d in [(.5, .5, 1.3), (1, 1, 1.), (1.19, .55, .8), (1.5, .3, .6), (2., .55, .55), (2.74, .3, .3), (3.76, .16, .16), (5.1, .07, .07)]]), 0, .5); add(y, bp(noise(.05), 900, 4500) * env(n_(.05), 0, .007), 0, .4); F['glocke'] = (hall(y, 1.3, 2600, .25), .75, .8)
    y = np.zeros(n_(3.8)); t = t_(3.3); e = np.minimum(1, t / .16) * np.minimum(1, (3.3 - t) / .5)            # Nebelhorn: zwei Rohre, leicht verstimmt
    for f, a in ((82.4, 1.), (82.9, .8), (123.5, .5)): ph = np.cumsum(f * (1 - .03 * np.exp(-t / .12))) / SR; add(y, sum(np.sin(2 * np.pi * ph * h + h) * a / h ** 1.15 * np.exp(-((h * f - 330) / 520) ** 2 * .5) for h in range(1, 14)) * e, 0, .5)
    add(y, bp(noise(3.3), 150, 700) * e, 0, .16); F['nebelhorn'] = (hall(sat(y, 1.2), 2., 1100, .4), .85, .8)
    y = np.zeros(n_(4.2)); g = V('Wine Glasses/Sustains/Slow/glass2_F#4_Slow_1'); g2 = V('Wine Glasses/Sustains/Slow/glass1_D#4_Slow_1')
    for s, a, q, k in ((g, 0, .5, 1.), (g2, .5, .5, .8), (g, 1.1, .4725, .9)): s = rate(s, q)[:n_(3.)]; add(y, s / np.abs(s).max() * np.sin(np.linspace(0, np.pi, len(s))), a, k * .6)
    add(y, bp(noise(4.), 250, 900) * np.sin(np.linspace(0, np.pi, n_(4.))) ** 2, 0, .22); F['geist'] = (hall(y, 2., 1500, .45), .6, .8)

    # --- Kalimba zum Einsammeln: weiche Zunge auf Holz, mit etwas Harfe
    H = {60: 'C3', 68: 'G#3', 76: 'E4', 84: 'C5'}
    for m, h in H.items():
        f = 440 * 2 ** ((m - 69) / 12); L = 1.9 - (m - 60) * .025; y = np.zeros(n_(L)); t = t_(L)
        add(y, np.sin(2 * np.pi * f * t) * env(len(t), .004, .42 - (m - 60) * .007), 0, .8); add(y, np.sin(2 * np.pi * f * 2.003 * t) * env(len(t), .003, .2), 0, .24); add(y, np.sin(2 * np.pi * f * 3.01 * t) * env(len(t), .003, .09), 0, .07)
        add(y, np.sin(2 * np.pi * f * min(6.27, 5200 / f) * t) * env(len(t), .001, .02), 0, .07); add(y, modes(.15, [(185, 1, .025), (310, .5, .018)]), 0, .13); add(y, lp(noise(.02), 2200) * env(n_(.02), .002, .004), 0, .16)
        s = V(f'Folk Harp/EWHarp_Normal_{h}_v2'); s = s[:n_(L)]; add(y, lp(s / np.abs(s).max(), 3800), 0, .3)
        F[f'kal{m}'] = (y, .7, .3)
    return F
