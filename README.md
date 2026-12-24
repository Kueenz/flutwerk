# Flutwerk

Browser-Schiffs-MMO (Prototyp) in einer versunkenen Welt nach der «Grossen Flut».
Grafik und Modelle sind aus Code gebaut: Three.js (3D im Browser), TypeScript, Vite. Musik und Effekte kommen aus einer kleinen Tondatei (siehe «Ton»).

**Stand:** Grafik- und Inhaltsrunde – neues Licht, versunkene Welt unter dem Wasser, Blitze und Feuer als echte Lichtquellen; zehn Meere bis Stufe 60, Sturmrochen und Glutdrachen, Bosse mit Sperrfeuer, Flutschild, Blitzspule, Ausbau bis Stufe 35 und vier neue Schiffe. Konten mit Cloud-Spielstand. Mehrspieler mit gemeinsamer Welt und Seegefechten.

- Breitseiten-Kampf gegen Schlammaale, Leuchtquallen und Plünderer; Harpune; fünf Munitionsarten mit eigener Chemie
- Angriffe mit Ansage: Kreise und Kegel auf dem Wasser zeigen, wo Blitz, Feuer oder Granaten einschlagen
- Warnzeichen vor gegnerischen Angriffen, Einschlagsmarken zum Ausweichen, Volltreffer, Rammen (Panzerbarke mit Stahlbug)
- Elite-Gegner (goldene Aura), Nebelfahrer (Geisterschiff, nachts), Zwischenboss Kapitän Rostzahn mit Verstärkung
- 21 Schiffsklassen mit eigenen 3D-Modellen – vom Treibholz-Floss bis zum Sternenkoloss mit Reaktor und Tesla-Spulen
- Logbuch: Kapitän & Talente, Aufträge (Kopfgeld-Brett), Laderaum mit Seltenheiten und Chemie, Werft mit 3D-Vorschau, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte, Einstellungen
- Aufträge mit Anzeige im HUD, Crew-Sprüche, Glimmerschwarm, Sturm mit Regen und Blitzen
- Bordkapelle: 13 ruhige Seemannsweisen und 4 Kampflieder, alle eigens geschrieben und jedes Mal neu gesetzt (Instrumente, Tonart, Ablauf), dazu Kanonen, Einschläge und Fundstücke mit eigenem Klang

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
- Übers Internet: Das Repository enthält `render.yaml` – bei Render.com «New → Blueprint» wählen, fertig. Der kostenlose Plan schläft nach 15 Minuten ohne Besucher ein und braucht beim ersten Aufruf rund eine Minute. Das Spiel fängt das ab: Solange es in einem sichtbaren Tab offen ist, klopft es alle 9 Minuten kurz an (`/health`), damit der Server wach bleibt; beim Öffnen des Mehrspieler-Fensters weckt es ihn im Hintergrund, und Anmelden, Konto erstellen und Verbinden warten bis zu 90 Sekunden mit der Anzeige «Server wacht auf …». Ein einzelner Dienst bleibt so auch dauernd wach unter den 750 Gratis-Stunden pro Monat.
- Im Claude-Artefakt geht kein Mehrspieler (die Seite darf keine Verbindung zu einem Spielserver aufbauen).
- Entwickeln: `npm run server` und `npm run dev` parallel; das Spiel auf Port 5173 verbindet sich mit dem Server auf 2567.

**Regeln:** PvP überall ausser am Ankerplatz eines Meeres und an den Aussenposten, erst ab Stufe 3 (Neulingsschutz). Der Server prüft Winkel, Reichweite und Nachladen und entscheidet jeden Treffer beim Aufschlag – ausweichen geht. Wer einen Spieler versenkt, bekommt Kopfgeld und Ruhm. Enter öffnet den Chat, P die Rangliste.

**Seegefechte (PvP):**
- Serie und «Gesucht»: ab 3 Versenkungen in Folge sehen alle den Kapitän auf Karte und Namensschild, auf seinem Kopf liegt Gold (steigt mit jeder weiteren Versenkung).
- Rache: wer dich versenkt hat, ist 5 Minuten markiert – erwischst du ihn, gibt es 50 % mehr.
- Fairness: 6 oder mehr Stufen tiefer versenken bringt nichts, der Verlierer verliert dann auch kein Wrackgut.
- Wrackgut: wer versenkt wird, verliert die Hälfte des versunkenen Goldes und 12 % der Ladung an eine treibende Kiste – wer sie zuerst birgt, behält sie.
- Ruhm sinkt nie; 6 Ränge mit eigenem Segel (Logbuch → Ruhm).
- Event «Goldflotte»: eine Goldgaleone mit zwei Geleitschiffen umrundet das Seegebiet, ihre Schatztruhe gehört dem, der sie zuerst birgt; Kopfgeld und Ruhm zählen doppelt. Testen: `FW_EVENT=goldflotte npm run server`.

**Gemeinsame Welt (3b):** Gegner, Elite-Gegner, Nebelfahrer, Kapitän Rostzahn samt Maaten, Tageszeit und Sturm rechnet der Server – alle sehen dieselben Gegner und jagen sie gemeinsam. Wer innerhalb der letzten 30 Sekunden Schaden gemacht hat, bekommt beim Sieg seine eigene Beute und Erfahrung. Gegner greifen den nächsten Spieler an; ihre Treffer entscheidet ebenfalls der Server.

**Spielstand:** Ohne Konto liegt er im eigenen Browser. Mit Konto (siehe unten) sichert der Server ihn automatisch. Der Server prüft den Fortschritt nicht im Detail, nur grobe Obergrenzen – für Runden unter Freunden reicht das.

## Konten und Cloud-Spielstand

Im Mehrspieler-Fenster (Personen-Symbol unten rechts) gibt es «Konto erstellen» und «Anmelden». Der Name gehört danach nur dir, der Spielstand wird laufend gesichert und lässt sich auf jedem Gerät weiterspielen. Wenn zwei Geräte unterschiedliche Stände haben, fragt das Spiel, welcher gilt. Passwörter werden mit scrypt gehasht.

Wo die Konten liegen:

- **Ohne `DATABASE_URL`:** in einer Datei unter `DATA_DIR` (Standard `./data`). Lokal reicht das. **Auf dem kostenlosen Render-Plan geht diese Datei bei jedem Neustart und jedem Deploy verloren** – Konten und Spielstände sind dann weg. Das Spiel warnt dann im Konto-Fenster.
- **Mit `DATABASE_URL`:** in PostgreSQL, dauerhaft. Die Tabelle legt der Server beim Start selbst an.

### Datenbank einrichten (Neon, kostenlos, ca. 5 Minuten)

1. Auf [neon.tech](https://neon.tech) mit GitHub oder Google anmelden und ein Projekt anlegen. Name z. B. `flutwerk`; als Region dieselbe wie der Render-Dienst (Render → Dienst → «Settings» → «Region»; ohne Angabe in `render.yaml` ist das Oregon, bei Neon «AWS US West 2 (Oregon)»).
2. Im Projekt auf «Connect» klicken und den Connection String kopieren. Er beginnt mit `postgresql://` und enthält `sslmode=require`.
3. Im [Render-Dashboard](https://dashboard.render.com) den Dienst `flutwerk` öffnen → «Environment» → «Add Environment Variable»: Key `DATABASE_URL`, Value = der kopierte String → «Save, rebuild, and deploy».
4. Nach dem Deploy `https://<dein-dienst>.onrender.com/health` öffnen. Dort muss `"konten":"Datenbank"` stehen. Steht dort `"Datei (geht verloren)"` und `datenbankFehler`, stimmt die URL nicht.

Die URL ist ein Passwort: nur in Render eintragen, nie ins Repository.

Konten, die vorher in der Datei lagen, ziehen nicht mit um – sie waren auf Render ohnehin nach dem letzten Deploy weg. Wer sein Konto verloren hat, legt es einfach neu an; der Spielstand im Browser bleibt erhalten und wird der erste Stand im neuen Konto.

Robustheit: Schläft die Datenbank (Neon pausiert nach ein paar Minuten ohne Anfragen), wacht sie bei der nächsten Anfrage auf. Ist sie beim Serverstart nicht erreichbar, versucht der Server es viermal und arbeitet sonst mit der Datei weiter (und meldet das in `/health` und im Spiel). Fällt sie im Betrieb aus, bekommt das Spiel eine Fehlermeldung, der Server läuft weiter.

Alternative: Render Postgres («New → Postgres», dann die «Internal Database URL» nehmen). Der kostenlose Plan dort läuft nach einer Frist ab (bisher 30 Tage) – der von Neon nicht.

Die Bestenliste (Logbuch → Ruhm) liest aus demselben Speicher.

## Meere und Fortschritt

| Meer | ab Stufe | Besonderheit |
|---|---|---|
| Startbucht | 1 | Ankerstadt, Kapitän Rostzahn |
| Leuchtalgen-Meer | 4 | Quallen, Admiralin Nesselfang |
| Rostsee | 6 | Rostkrebse, Der Schrottkönig |
| Schwefelgraben | 10 | Säurewürmer, Die Schwefelhexe |
| Nebelmeer | 13 | dichter Nebel, Schiffsfriedhof am Grund, Sturmrochen, Silber, Die Graue Kapitänin |
| Eismeer | 16 | Packeis, Eisberge, Kryolith, Der Eiskaiser |
| Der Abgrund | 24 | fast dunkel, Mangan, Die Tiefenmutter |
| Der Mahlstrom | 32 | Dauersturm, Strudel, Neodym, Admiral Mahlstrom |
| Die Glutsee | 40 | Lava unter dem Kiel, Glutdrachen, Titan, Der Schlackenfürst |
| Das Sternenmeer | 50 | Sternenhimmel im Wasser, Rochen und Drachen, Iridium, Der Sternenfresser |

- **Aussenposten:** In jedem Meer liegen drei kleine Schutzzonen (Steg, Hütte, grüne Lampe). Dort wird nicht geschossen, man taucht nach dem Sinken am nächsten auf, und Talente lassen sich zurücksetzen.
- **Ausbau bis Stufe 35:** ab Stufe 11 braucht es Kryolith, ab 16 Mangan, ab 21 Neodym, ab 26 Titan, ab 31 Iridium. Rumpf, Kanonen, Harpune und Bergungsnetz wachsen ab 11 multiplikativ. Grosse Zahlen werden als «1,4 Mio» usw. angezeigt.
- **Magnetspule (Werft):** zieht Glimmer, Beute und Flaschenpost heran. Radius 12 m ohne Ausbau, 37 m auf Stufe 10, 58 m voll ausgebaut; grosse Schiffe ziehen entsprechend ihrem grösseren Sichtfeld weiter (bis ×1,75). Wrackgut aus PvP bleibt beim festen Greifradius, damit umkämpfte Kisten fair bleiben.
- **Flutschild (Werft):** fängt Schaden vor dem Rumpf ab. Lädt sich neu, sobald 7 Sekunden kein Treffer kam. Der blaue Streifen über dem Rumpfbalken zeigt den Stand.
- **Blitzspule (Waffenkammer):** schleudert alle 4 Sekunden von selbst einen Kettenblitz auf kämpfende Gegner im Umkreis von 32 m. **Schwerkern** macht Volltreffer wuchtiger.
- **Neue Gegner:** Der Sturmrochen ruft Blitze auf deinen Kurs (Tempo oder Richtung ändern), der Glutdrache speit einen Feuerkegel nach vorn (hinter ihn fahren, Frost wirkt fast doppelt). Bosse ab Stufe 14 schiessen Sperrfeuer, unter halbem Rumpf dichter.
- **Grosse Schiffe:** Sturmrufer (Stufe 16), Dampffregatte (18), Drachenboot (20, braucht 30 Drachenschuppen), Panzerkreuzer (24), Leviathan (32), Glimmer-Titan (42), Glutbrecher (50), Sternenkoloss (60) – schneller, mehr Rumpf, mehr Kanonen, deutlich teurer.
- **Talente:** fünf Bäume (Kanonier, Harpunier, Navigator, Chemiker, Händler) mit je sechs Talenten. Ränge pro Talent, tiefere Reihen öffnen sich mit 5, 10 und 15 Punkten im Baum, ganz unten ein Schlussstein. Zurücksetzen kostet Gold.
- **Balance prüfen:** `npx tsx scripts/balance.ts` zeigt für typische Ausbaustände Rumpf, Schaden pro Sekunde, Zeit bis zum Sieg und Überlebens-Index je Meer.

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
- T: Zeit anhalten · M: Seekarte · L: Ton · N: Musik · K: Anzeige einklappen (auch per Pfeil-Knopf unten rechts, bleibt gespeichert) · H: Oberfläche ganz ausblenden · Enter: Chat (im Mehrspieler)

## Testhilfen

- `scripts/shot.cjs`: Screenshots per Playwright (URL-Parameter `hour`, `zoom`, `x`, `z`, `tx`, `tz`, `warp`, `ui=0`, `hud=compact`, `paused=1`)
- `scripts/fight.cjs`: simuliert Gefechte gegen alle drei Gegnertypen und gibt das Ergebnis aus
- `scripts/scenario.cjs`: Screenshots von Harpune, Beute und Untergang
- `scripts/menutest.cjs`: klickt sich durchs Logbuch und prüft, ob Käufe die Werte ändern
- `scripts/strictpow.cjs`: emuliert GPU-Verhalten (`pow` mit negativer Basis = NaN) und prüft, dass das Bild nicht schwarz wird
- `scripts/ghost.cjs`, `scripts/boss.cjs`: Nebelfahrer, Elite-Gegner und Zwischenboss im Test
- `scripts/handytest.cjs hoch | quer | kauf`: Werft am Handy – Schiff antippen, Werte und Knopf ohne Scrollen sichtbar, kaufen, schliessen (sechs Bildschirmgrössen, dazu Laptop)
- `scripts/handytafel.cjs laderaum | album | bedienung`: dieselbe Tafel für Gegenstände und Sammelstücke – alle Stücke ohne Scrollen sichtbar (sieben Bildschirmgrössen), abholen, schliessen, Laptop
- `scripts/menushots.cjs`: Screenshots aller Logbuch-Reiter
- `scripts/monster.cjs`: Nahaufnahmen aller Gegnerarten (Vorlage für Concept Art, Vorher/Nachher)
- `scripts/bosstest.cjs [zone …]`: Boss-Balken und Crew-Sprüche nennen den richtigen Namen, der Tiefenkalmar holt aus, schlägt und versinkt
- `scripts/fenster.cjs`: Screenshots von Anzeige, Seekarte, Rätsel, Meldungen und Einstellungen
- `scripts/kontrast.cjs`: misst Textfarbe gegen Untergrund im ganzen Logbuch
- `scripts/mptest.cjs`: drei Spieler gegen den lokalen Server – sehen, Chat, PvP-Treffer, Neulingsschutz, Kopfgeld (vorher `npm run server`)
- `scripts/mppvp.cjs`: zwei Spieler im Seegefecht – Kopfgeld, Wrackgut bergen, Serie, «Gesucht», Rache (Server mit `FW_EVENT=goldflotte`)
- `scripts/galleontest.ts`: Goldgaleone ohne Browser (Route, Geleitschiffe, Truhe) und die PvP-Belohnungsformeln (`npx tsx scripts/galleontest.ts`)
- `scripts/coop.cjs`: zwei Spieler jagen gemeinsam einen Server-Gegner – gleiche Position, Treffer, Beute für beide, Uhr synchron (`ZONE=mahlstrom KIND=raider`)
- `scripts/marktest.cjs`: Angriffe mit Ansage, Flutschild und Kettenblitz im Mehrspieler (`ZONE=glut KIND=drake DEMO='end&lvl=42'`)
- `scripts/accounttest.cjs`: Konto erstellen, auf zweitem Gerät anmelden, Stand übernehmen, Konflikt, Abmelden
- `scripts/zonefight.cjs`: Gefecht in jedem Meer (`BASE=http://localhost:2567/ DEMO='end&lvl=32' CASES=mahlstrom:raider`)
- `scripts/balance.ts`: Balance-Tabelle ohne Browser
- `scripts/wsprobe.mjs`: kurzer Verbindungstest (Gegner, Uhr, Sturm aus den Schnappschüssen)
- `scripts/jitter.mjs`: Netz-Ruckler (gebündelte Pakete) – der Server muss der Position weiter folgen
- `scripts/foehits.mjs [jelly|serpent|raider]`: Breitseiten ohne Browser, zählt Treffer an einem Server-Gegner
- `scripts/pvpfresh.cjs`: zwei frische Spieler (Stufe 1) – zeigt Hafen und Neulingsschutz
- `scripts/playthrough.cjs`: Autopilot spielt einige Minuten (Kampf, Aufträge, Logbuch, Nacht, Geist, Schwarm, Boss)
- `scripts/klang/live.cjs [URL]`: Ton im laufenden Spiel – Datei geladen, kein Effekt stumm, keine Fehler
- URL-Parameter für Tests: `fresh`, `demo`, `demo=end&lvl=32` (Endspiel-Stand), `zone=mahlstrom`, `ship=fregatte`, `fight=raider`, `ghost`, `elite`, `storm`, `swarm`, `menu=werft`

## Trailer

Sechs Hochkant-Clips (1080×1920, 30 Bilder/s) direkt aus dem Spiel, ohne Bildschirmaufnahme. Eine virtuelle Uhr rechnet Bild für Bild, darum läuft es auch ohne Grafikkarte ruckelfrei (alle sechs: rund 40 Minuten; `--preview`: rund 5).

```
npm run build
node scripts/trailer/record.cjs clips --preview      # kleine Vorschau; ohne --preview volle Auflösung
node scripts/trailer/cut.cjs clips --preview         # Text, Musik, Effekte → clips/fertig/*.mp4 (braucht ffmpeg); --ton: nur die Tonspuren
```

- `clips.cjs`: Drehbuch (Einstellungen, Kamerafahrten, Texte; alle Schnitte liegen auf dem Takt der Musik). Mit `--only 5-chemie/saeure` nur eine Einstellung neu aufnehmen
- `stage.js`: Regie im Spiel (Kamera, Gegner setzen, Salven auslösen, Schadenssumme), `clock.js`: virtuelle Uhr
- Texte zum Posten: `docs/TRAILER_TEXTE.md`

## Startseite

`public/start/` ist die Seite für den Link im Profil: Film aus dem Spiel, kurzes Chemie-Quiz, Schiffe. Beim Öffnen fragt sie `/health` ab und weckt so den schlafenden Server. Wer zu früh auf «Jetzt spielen» tippt, übt so lange und wird dann weitergeleitet. Ohne Cookies, ohne fremde Dienste, Schriften liegen bei (OFL).

- Beim Spiel selbst: `/start/` (schläft mit dem Server ein)
- Immer wach: den Ordner als statische Seite hosten, zum Beispiel bei Render über New → Static Site mit diesem Repo, Build Command leer, Publish Directory `public/start`. Danach `og:image` in `index.html` auf die neue Adresse setzen, damit die Linkvorschau auch bei schlafendem Server klappt
- Bilder und Film neu bauen: `node scripts/trailer/startseite.cjs clips` (braucht das Rohmaterial aus `record.cjs`)
- Die Schadenswerte im Quiz stehen in `index.html` und müssen zu `AMMO_DEFS` und den Faktoren in `combat.ts` passen

## Ton

Das Spiel lädt nach dem Start eine einzige Datei (`public/klang.mp3`, rund 1,1 MB) mit 109 kurzen Klängen. Daraus spielt es die Musik Note für Note selbst.

- `src/ui/melodien.ts` – die Melodien als Text (Noten, Akkorde, Tonart, Tempo)
- `src/ui/music.ts` – die Bordkapelle: wählt Stück, Instrumente und Ablauf, macht Pausen, lässt die Melodie rund zwei Drittel der Zeit weg, legt im Gefecht Trommeln dazu, spielt bei Bossen Kampflieder
- `src/ui/sound.ts` – Effekte, Meer, Wind, Regen, Begrenzer. Fundstücke klettern auf der Tonleiter der laufenden Musik nach oben, grosse Schiffe donnern tiefer
- `src/ui/klang.ts` – lädt die Tondatei und spielt einzelne Klänge
- `scripts/klang/bauen.py` – baut die Tondatei neu (braucht Python mit numpy, scipy, soundfile, dazu ffmpeg, fluidsynth und die Sammlungen unten; Pfade per `VCSL` und `SF2`)
- `scripts/klang/noten.ts` – prüft die Melodien (Taktlängen, Tonumfang, Akkordtöne): `npx tsx scripts/klang/noten.ts`
- `scripts/klang/hoeren.cjs <Ordner> [szene,…]` – Hörproben als WAV samt Lautheit (`tag`, `nacht`, `gefecht`, `boss`, `sammeln`, `kanonen`, `einschlaege`, `effekte`)

Klangmaterial: [VCSL](https://github.com/sgossner/VCSL) (CC0) und Fluid R3 GM (MIT, © Frank Wen). Der Lizenztext liegt in `public/klang-lizenz.txt` und wird mit ausgeliefert.

## Oberfläche (Holz, Messing, Pergament)

- `src/holz/holz.css` legt das Material über das Grundgerüst aus `src/style.css` und `src/menu/menu.css` und wird in `main.ts` zuletzt geladen. Regel: Lesen auf Pergament, Anfassen auf Holz und Messing, Zahlen ins Holz eingelassen.
- Karten sind Pergament (`.card`). Mit der Klasse `tafel` werden sie zur dunklen Holztafel, gesperrte Karten liegen auf altem Papier.
- Texturen rechnet `scripts/holz/textur.py` (numpy, scipy, Pillow), die Schatten sind schon drin. Zusammen rund 80 KB. Schrift für Schilder: Almendra (OFL, siehe `src/holz/LIZENZ.txt`), Zahlen bleiben in Barlow Condensed.
- Nach Änderungen: `node scripts/kontrast.cjs` prüft die Lesbarkeit in allen Reitern, `node scripts/fenster.cjs` macht Bilder aller Fenster und Meldungen.

## Aufbau

- `docs/ART_DIRECTION.md` – Leitfaden für die Grafik (Licht, Farben, Regeln, Leistungsbudget)
- `src/gfx/` – Wasser, versunkene Welt (`seabed.ts`), Lichter, Blitze und Regen, Partikel, Tag/Nacht, Nachbearbeitung, Kamera
- `src/world/` – Höhenkarte, Gelände, Vegetation, Hafenstadt, Wahrzeichen, Schiff, Glimmer, Leben
- `src/combat/` – Kampfsystem, Geschosse, Gegner (KI), Beute
- `src/game/` – Fortschritt, Wirtschaft, Kosten, abgeleitete Kampfwerte, Speichern
- `src/menu/` – Logbuch-Menü und Illustrationen (SVG aus Code)
- `src/game/quests.ts` – Aufträge vom Kopfgeld-Brett
- `src/ui/` – Seekarte, Ton, Musik, Kampf-HUD, Crew-Sprüche
- `src/net/` – Verbindung, andere Spieler (Interpolation, Namensschilder), Mehrspieler-Oberfläche und Chat
- `src/shared/` – Regeln und Nachrichten, die Spiel und Server gemeinsam nutzen
- `server/` – Mehrspieler-Server (Node, WebSocket) und gemeinsame Welt (`server/world.ts`: Gegner-KI, Uhr, Wetter)
