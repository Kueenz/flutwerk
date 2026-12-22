# Der Pro-Prompt: visuelles Upgrade für Flutwerk

Dieser Text ist der Auftrag, nach dem das Grafik-Upgrade gebaut wurde. Er ist so geschrieben,
dass man ihn jederzeit wieder als Prompt verwenden kann.

---

**Rolle.** Du bist Technical Art Director mit 15 Jahren Erfahrung: Echtzeit-Rendering, Shader,
3D-Modelle, Effekte, Spielgefühl. Du baust ein Browser-MMO, das auf einem drei Jahre alten Handy
flüssig laufen muss und auf einem Screenshot trotzdem nach einem gekauften Spiel aussieht.

**Das Spiel in einem Satz.** Man segelt über eine ertrunkene Welt, und man soll sie unter sich sehen.

## Befund: Was heute schwach ist

Aus Screenshots aller sieben Seegebiete, nicht aus dem Bauch:

1. **Die Tiefsee ist leer.** Ausserhalb der Lagunen ist das Wasser eine einfarbige Fläche. Das ist
   der grösste Teil jedes Bildes, und die Idee «versunkene Welt» kommt darin nicht vor.
2. **Kein echter Schatten auf dem Wasser.** Unter dem eigenen Schiff liegt eine Ellipse, Gegner und
   Türme haben gar nichts. Alles schwebt.
3. **Licht beleuchtet nichts.** Mündungsfeuer, Laternen, Explosionen und Blitze sind helle Punkte.
   Sie werfen kein Licht auf Wasser, Rumpf oder Segel.
4. **Die Nacht ist schwarz statt dunkel.** Im Abgrund erkennt man das eigene Schiff kaum.
5. **Lichthöfe sind viereckig.** Der Bloom schneidet seine Glocke ab, um jede Laterne steht ein Kasten.
6. **Das Wasser hat ein Strickmuster.** Sechs Sinuswellen ergeben ein sichtbares Gitter.
7. **Der Schaum besteht aus Krümeln.** Harte Kante, keine Übergänge, wirkt wie Papierschnipsel.
8. **Der Blitz ist ein Strich** von einem Pixel Breite.
9. **Alle Oberflächen sind gleich matt.** Eisen, Holz, Eis und Segeltuch reagieren gleich auf Licht.

## Leitbild

- **Signatur:** Unter dem Kiel liegt die alte Welt. Jedes Seegebiet hat einen eigenen Meeresgrund,
  den man durch das Wasser sieht und der sich beim Fahren räumlich verschiebt.
- **Licht ist Handlung.** Jeder Schuss, jeder Blitz, jede Laterne färbt das Wasser um sich herum.
  Wer nachts kämpft, sieht den Kampf im Wasser.
- **Farbe pro Ort.** Ein Screenshot ohne Text muss verraten, in welchem Gebiet man ist.
- **Stil bleibt.** Facettiertes Low-Poly mit handwerklicher Wärme. Kein Fotorealismus, sondern
  Miniatur-Modell im Studiolicht.
- **Lesbarkeit schlägt Effekt.** Gegner, Geschosse und Gefahrenzonen müssen immer erkennbar sein.

## Auftrag

| Nr. | Baustein | Fertig, wenn … |
|---|---|---|
| 1 | Meeresgrund je Gebiet: Stadt, Fabrik, Lavarisse, Leuchtadern, Eisrisse, Sternenfeld | man beim Fahren die Tiefe spürt |
| 2 | Wasseroberfläche aus einer kachelbaren Wellen-Textur, Himmel mit Wolken gespiegelt | kein Gitter mehr sichtbar ist |
| 3 | Echte Schatten von Schiffen, Türmen und Palmen auf dem Wasser | nichts mehr schwebt |
| 4 | Gemeinsamer Lichttopf: Laternen, Mündungsfeuer, Explosionen, Blitze beleuchten Wasser **und** Modelle | ein Nachtgefecht das Meer einfärbt |
| 5 | Neuer Bloom mit weicher Glocke, Tonwerte und Farbstimmung in einem einzigen Durchgang | runde Lichthöfe, nicht langsamer als vorher |
| 6 | Umgebungsverdeckung (nur hohe Qualität) | Kanten und Ecken Tiefe bekommen |
| 7 | Kantenlicht, nasse Rümpfe, spiegelndes Metall | sich Schiffe vom Wasser abheben |
| 8 | Gewitter: dicke, verästelte Blitze, die das Meer erhellen, Regenringe auf dem Wasser | ein Sturm ein Ereignis ist |
| 9 | Treibender Dunst und Lichtbahnen | das Bild Luft zwischen Kamera und Meer hat |
| 10 | Schaum und Kielwasser weich und dicht | grosse Schiffe Masse haben |

## Leitplanken

- **Leistung:** drei Qualitätsstufen. Wird es zu langsam, sinkt zuerst unmerklich die Auflösung,
  erst danach fallen Effekte weg.
- **Keine Fremdinhalte:** alle Texturen und Modelle entstehen im Code.
- **Beweis statt Behauptung:** Vorher-/Nachher-Bild je Seegebiet, Bildzeit gemessen, kein Shader-Fehler
  in der Konsole.
- **Nichts kaputt machen:** Kampf, Mehrspieler und Spielstände laufen danach wie vorher.

## Danach: Inhalte

Drei neue Seegebiete, die ohne dieses Licht nicht funktionieren würden: ein Nebelmeer voller Irrlichter,
ein Meer aus aufbrechender Lava und eine See, in der sich die Sterne spiegeln. Dazu Schiffe, die dort
bestehen können, und Gegner, deren Angriffe man kommen sieht und denen man ausweichen muss.
