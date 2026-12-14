# Flutwerk

Browser-Schiffs-MMO (Prototyp) in einer versunkenen Welt nach der «Grossen Flut».
Alles ist aus Code gebaut: Three.js (3D im Browser), TypeScript, Vite.

**Stand:** Meilenstein 3b – gemeinsame Welt im Mehrspieler: Gegner, Tageszeit und Wetter laufen auf dem Server.

- Breitseiten-Kampf gegen Schlammaale, Leuchtquallen und Plünderer; Harpune; fünf Munitionsarten mit eigener Chemie
- Warnzeichen vor gegnerischen Angriffen, Einschlagsmarken zum Ausweichen, Volltreffer, Rammen (Panzerbarke mit Stahlbug)
- Elite-Gegner (goldene Aura), Nebelfahrer (Geisterschiff, nachts), Zwischenboss Kapitän Rostzahn mit Verstärkung
- Sechs Schiffsklassen mit eigenen 3D-Modellen (Floss, Kutter, Schoner, Fregatte, Panzerbarke, Irrlicht)
- Logbuch: Kapitän & Talente, Aufträge (Kopfgeld-Brett), Laderaum mit Seltenheiten und Chemie, Werft mit 3D-Vorschau, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte, Einstellungen
- Aufträge mit Anzeige im HUD, Crew-Sprüche, Glimmerschwarm, Sturm mit Regen und Blitzen
- Generative Musik (Lo-Fi auf See, Boom-Bap im Kampf) und Klänge – alles aus Code

## Starten

```bash
npm install
npm run dev
```

Dann http://localhost:5173 öffnen.

## Mehrspieler (Meilenstein 3)

Der Server liefert das Spiel aus und verbindet bis zu 20 Spieler pro Raum (WebSocket unter `/ws`).

```bash
npm install
npm start
```

Dann http://localhost:2567 öffnen – für einen Test zwei Fenster nebeneinander. Unten rechts auf das Personen-Symbol klicken, Namen eingeben, «In See stechen».

- Freunde im selben WLAN: `http://<IP deines Rechners>:2567`
- Übers Internet: Das Repository enthält `render.yaml` – bei Render.com «New → Blueprint» wählen, fertig. Der kostenlose Plan schläft nach ein paar Minuten ohne Besucher ein und braucht beim ersten Aufruf rund eine Minute.
- Im Claude-Artefakt geht kein Mehrspieler (die Seite darf keine Verbindung zu einem Spielserver aufbauen).
- Entwickeln: `npm run server` und `npm run dev` parallel; das Spiel auf Port 5173 verbindet sich mit dem Server auf 2567.

**Regeln:** PvP überall ausser im Hafen von Ankerstadt, erst ab Stufe 3 (Neulingsschutz). Der Server prüft Winkel, Reichweite und Nachladen und entscheidet jeden Treffer beim Aufschlag – ausweichen geht. Wer einen Spieler versenkt, bekommt Kopfgeld und Ruhm. Enter öffnet den Chat, P die Rangliste.

**Seegefechte (PvP):**
- Serie und «Gesucht»: ab 3 Versenkungen in Folge sehen alle den Kapitän auf Karte und Namensschild, auf seinem Kopf liegt Gold (steigt mit jeder weiteren Versenkung).
- Rache: wer dich versenkt hat, ist 5 Minuten markiert – erwischst du ihn, gibt es 50 % mehr.
- Fairness: 6 oder mehr Stufen tiefer versenken bringt nichts, der Verlierer verliert dann auch kein Wrackgut.
- Wrackgut: wer versenkt wird, verliert die Hälfte des versunkenen Goldes und 12 % der Ladung an eine treibende Kiste – wer sie zuerst birgt, behält sie.
- Ruhm sinkt nie; 6 Ränge mit eigenem Segel (Logbuch → Ruhm).
- Event «Goldflotte»: eine Goldgaleone mit zwei Geleitschiffen umrundet das Seegebiet, ihre Schatztruhe gehört dem, der sie zuerst birgt; Kopfgeld und Ruhm zählen doppelt. Testen: `FW_EVENT=goldflotte npm run server`.

**Gemeinsame Welt (3b):** Gegner, Elite-Gegner, Nebelfahrer, Kapitän Rostzahn samt Maaten, Tageszeit und Sturm rechnet der Server – alle sehen dieselben Gegner und jagen sie gemeinsam. Wer innerhalb der letzten 30 Sekunden Schaden gemacht hat, bekommt beim Sieg seine eigene Beute und Erfahrung. Gegner greifen den nächsten Spieler an; ihre Treffer entscheidet ebenfalls der Server.

**Noch lokal:** Glimmer, Glimmerschwarm, Aufträge und der ganze Spielstand liegen im eigenen Browser (der Server prüft den Fortschritt nicht – für Tests unter Freunden reicht das).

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
- Leertaste: Harpune (nach vorne) · 1–5: Munition · R: Reparatur · Tab: nächstes Ziel · Esc: Ziel lösen · P: Rangliste (im Mehrspieler)
- B (oder I): Logbuch – Kapitän & Talente, Aufträge, Laderaum, Werft, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte; Zahnrad: Einstellungen
- T: Zeit anhalten · M: Ton · N: Musik · H: Oberfläche ausblenden · Enter: Chat (im Mehrspieler)

## Testhilfen

- `scripts/shot.cjs`: Screenshots per Playwright (URL-Parameter `hour`, `zoom`, `x`, `z`, `tx`, `tz`, `warp`, `ui=0`, `paused=1`)
- `scripts/fight.cjs`: simuliert Gefechte gegen alle drei Gegnertypen und gibt das Ergebnis aus
- `scripts/scenario.cjs`: Screenshots von Harpune, Beute und Untergang
- `scripts/menutest.cjs`: klickt sich durchs Logbuch und prüft, ob Käufe die Werte ändern
- `scripts/strictpow.cjs`: emuliert GPU-Verhalten (`pow` mit negativer Basis = NaN) und prüft, dass das Bild nicht schwarz wird
- `scripts/ghost.cjs`, `scripts/boss.cjs`: Nebelfahrer, Elite-Gegner und Zwischenboss im Test
- `scripts/menushots.cjs`: Screenshots aller Logbuch-Reiter
- `scripts/mptest.cjs`: drei Spieler gegen den lokalen Server – sehen, Chat, PvP-Treffer, Neulingsschutz, Kopfgeld (vorher `npm run server`)
- `scripts/mppvp.cjs`: zwei Spieler im Seegefecht – Kopfgeld, Wrackgut bergen, Serie, «Gesucht», Rache (Server mit `FW_EVENT=goldflotte`)
- `scripts/galleontest.ts`: Goldgaleone ohne Browser (Route, Geleitschiffe, Truhe) und die PvP-Belohnungsformeln (`npx tsx scripts/galleontest.ts`)
- `scripts/coop.cjs`: zwei Spieler jagen gemeinsam einen Server-Gegner – gleiche Position, Treffer, Beute für beide, Uhr synchron
- `scripts/wsprobe.mjs`: kurzer Verbindungstest (Gegner, Uhr, Sturm aus den Schnappschüssen)
- `scripts/jitter.mjs`: Netz-Ruckler (gebündelte Pakete) – der Server muss der Position weiter folgen
- `scripts/foehits.mjs [jelly|serpent|raider]`: Breitseiten ohne Browser, zählt Treffer an einem Server-Gegner
- `scripts/pvpfresh.cjs`: zwei frische Spieler (Stufe 1) – zeigt Hafen und Neulingsschutz
- `scripts/playthrough.cjs`: Autopilot spielt einige Minuten (Kampf, Aufträge, Logbuch, Nacht, Geist, Schwarm, Boss)
- `scripts/music.cjs`: rendert die Musik offline als WAV und misst die Pegel
- URL-Parameter für Tests: `fresh`, `demo`, `ship=fregatte`, `fight=raider`, `ghost`, `elite`, `storm`, `swarm`, `menu=werft`

## Aufbau

- `src/gfx/` – Wasser, Kielwasser, Wellen, Partikel, Tag/Nacht, Nachbearbeitung, Kamera
- `src/world/` – Höhenkarte, Gelände, Vegetation, Hafenstadt, Wahrzeichen, Schiff, Glimmer, Leben
- `src/combat/` – Kampfsystem, Geschosse, Gegner (KI), Beute
- `src/game/` – Fortschritt, Wirtschaft, Kosten, abgeleitete Kampfwerte, Speichern
- `src/menu/` – Logbuch-Menü und Illustrationen (SVG aus Code)
- `src/game/quests.ts` – Aufträge vom Kopfgeld-Brett
- `src/ui/` – Seekarte, Ton, Musik, Kampf-HUD, Crew-Sprüche
- `src/net/` – Verbindung, andere Spieler (Interpolation, Namensschilder), Mehrspieler-Oberfläche und Chat
- `src/shared/` – Regeln und Nachrichten, die Spiel und Server gemeinsam nutzen
- `server/` – Mehrspieler-Server (Node, WebSocket) und gemeinsame Welt (`server/world.ts`: Gegner-KI, Uhr, Wetter)
