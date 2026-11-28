# Flutwerk

Browser-Schiffs-MMO (Prototyp) in einer versunkenen Welt nach der «Grossen Flut».
Alles ist aus Code gebaut: Three.js (3D im Browser), TypeScript, Vite.

**Stand:** Meilenstein 2 + Logbuch – Kampf-Prototyp: Breitseiten-Kampf gegen Schlammaale, Leuchtquallen und Plünderer, Harpune, Brandkugeln, Beute, Gold, Erfahrung und Stufen.

## Starten

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen.

## Bauen

```bash
npm run build
node scripts/to-artifact.cjs
```

`npm run build` erzeugt eine einzelne HTML-Datei in `dist/`. Das zweite Kommando macht daraus `artifact/flutwerk.html`.

## Steuerung

- Klick aufs Wasser: Kurs setzen
- Gedrückt halten und ziehen: Schiff folgt der Maus
- WASD / Pfeiltasten: direkt steuern
- Mausrad: Zoom · Q/E oder rechte Maustaste: Kamera drehen
- Klick auf einen Gegner: Ziel erfassen – die Kanonen feuern automatisch, sobald das Ziel seitlich in einer Breitseite liegt
- Leertaste: Harpune (nach vorne) · 1/2: Eisen-/Brandkugeln · R: Reparatur · Tab: nächstes Ziel · Esc: Ziel lösen
- B (oder I): Logbuch – Kapitän & Talente, Laderaum, Werft, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte
- T: Zeit anhalten · M: Ton · H: Oberfläche ausblenden

## Testhilfen

- `scripts/shot.cjs`: Screenshots per Playwright (URL-Parameter `hour`, `zoom`, `x`, `z`, `tx`, `tz`, `warp`, `ui=0`, `paused=1`)
- `scripts/fight.cjs`: simuliert Gefechte gegen alle drei Gegnertypen und gibt das Ergebnis aus
- `scripts/scenario.cjs`: Screenshots von Harpune, Beute und Untergang
- `scripts/menutest.cjs`: klickt sich durchs Logbuch und prüft, ob Käufe die Werte ändern
- `scripts/strictpow.cjs`: emuliert GPU-Verhalten (`pow` mit negativer Basis = NaN) und prüft, dass das Bild nicht schwarz wird

## Aufbau

- `src/gfx/` – Wasser, Kielwasser, Wellen, Partikel, Tag/Nacht, Nachbearbeitung, Kamera
- `src/world/` – Höhenkarte, Gelände, Vegetation, Hafenstadt, Wahrzeichen, Schiff, Glimmer, Leben
- `src/combat/` – Kampfsystem, Geschosse, Gegner (KI), Beute
- `src/game/` – Fortschritt, Wirtschaft, Kosten, abgeleitete Kampfwerte, Speichern
- `src/menu/` – Logbuch-Menü und Illustrationen (SVG aus Code)
- `src/ui/` – Seekarte, Ton, Kampf-HUD
