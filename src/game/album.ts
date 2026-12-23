// Sammelalbum: Trophäen, schillernde Stücke, Legenden, Relikte. Jedes Stück hat Meilensteine (Medaillen),
// jedes Set eine Belohnung. Gezählt wird, was man insgesamt gesammelt hat – verbrauchte Trophäen zählen weiter.
import { Progress, ShipKey, collect } from './progress';

export type ItemGroup = 'beute' | 'kronen' | 'schiller' | 'legenden' | 'relikte';
export interface AlbumItem { id: string; name: string; group: ItemGroup; desc: string; from: string; science?: string; tiers: [number, number, number] }

const T = (a: number, b: number, c: number): [number, number, number] => [a, b, c];
export const ITEMS: Record<string, AlbumItem> = {
  // Trophäen der Meere
  aalzahn: { id: 'aalzahn', name: 'Aalzahn', group: 'beute', from: 'Schlammaale', tiers: T(10, 100, 1000), desc: 'Ein gebogener Fangzahn eines Schlammaals.', science: 'Zahnschmelz ist Hydroxylapatit, Ca₅(PO₄)₃OH – das härteste Material im Körper.' },
  quallenkern: { id: 'quallenkern', name: 'Quallenkern', group: 'beute', from: 'Leuchtquallen', tiers: T(10, 100, 1000), desc: 'Pulsiert noch leise.', science: 'Quallen bestehen zu über 95 % aus Wasser. Ihr Leuchten kommt von Luciferin, das mit Sauerstoff reagiert.' },
  plundererflagge: { id: 'plundererflagge', name: 'Plündererflagge', group: 'beute', from: 'Plünderer', tiers: T(10, 100, 1000), desc: 'Schwarzes Tuch, rote Sägezähne.', science: 'Schwarzer Stoff wurde früher mit Eisen-Gerbstoff-Komplexen gefärbt – derselben Chemie wie Eisengallustinte.' },
  krebsschere: { id: 'krebsschere', name: 'Krebsschere', group: 'beute', from: 'Rostkrebse', tiers: T(10, 100, 1000), desc: 'Schwer wie ein Anker.', science: 'Krebspanzer: Chitin (ein Polysaccharid wie Cellulose, aber mit Stickstoff) verstärkt mit Calciumcarbonat.' },
  saeuredruese: { id: 'saeuredruese', name: 'Säuredrüse', group: 'beute', from: 'Säurewürmer', tiers: T(10, 100, 1000), desc: 'Prall gefüllt und warm.', science: 'Ameisensäure (HCOOH) ist die einfachste Carbonsäure – auch Brennnesseln und Ameisen nutzen sie.' },
  zitterorgan: { id: 'zitterorgan', name: 'Zitterorgan', group: 'beute', from: 'Sturmrochen', tiers: T(10, 100, 1000), desc: 'Kribbelt noch in den Fingern.', science: 'Elektrozyten sind umgebaute Muskelzellen. Jede liefert rund 0,15 Volt, in Reihe geschaltet werden daraus über 200 Volt.' },
  drachenschuppe: { id: 'drachenschuppe', name: 'Drachenschuppe', group: 'beute', from: 'Glutdrachen', tiers: T(10, 100, 1000), desc: 'Warm wie ein Ofenstein. 30 Stück kleiden ein Drachenboot ein.', science: 'Der Bombardierkäfer mischt Hydrochinon mit Wasserstoffperoxid und schiesst das kochende Gemisch auf Angreifer.' },
  // Kronen und Säbel
  rostzahnsaebel: { id: 'rostzahnsaebel', name: 'Rostzahns Säbel', group: 'kronen', from: 'Kapitän Rostzahn', tiers: T(1, 10, 50), desc: 'Schartig, rostig, gefürchtet.', science: 'Rost wächst, weil Eisenoxid mehr Volumen hat als Eisen – die Schicht platzt ab und legt frisches Metall frei.' },
  bosskrone: { id: 'bosskrone', name: 'Herrscherkrone', group: 'kronen', from: 'Bosse der fernen Gewässer', tiers: T(1, 10, 50), desc: 'Jeder Herrscher der fernen Gewässer trägt eine.', science: 'Gold ist so edel, weil seine Elektronen relativistisch schnell sind – das macht es auch gelb.' },
  nebelmarke: { id: 'nebelmarke', name: 'Nebelmarke', group: 'kronen', from: 'Nebelfahrer', tiers: T(10, 100, 1000), desc: 'Kühl und leicht wie Dunst. 10 rufen das Irrlicht, 100 die Nebelgaleone, 1000 die Nebelkaiserin.', science: 'Trockeneis (festes CO₂) sublimiert bei −78 °C direkt zu Gas und kühlt die Luft – so entsteht Bühnennebel.' },
  kalmartinte: { id: 'kalmartinte', name: 'Kalmartinte', group: 'kronen', from: 'Tiefenkalmar (Event)', tiers: T(1, 10, 50), desc: 'Ein Fass voll tiefschwarzer Tinte.', science: 'Sepia-Tinte ist Melanin. Früher schrieb und malte man damit – daher der Name für braune Fotos.' },
  // Schillernde Wesen
  schillerkern: { id: 'schillerkern', name: 'Schillerkern', group: 'schiller', from: 'Schillernde Leuchtqualle', tiers: T(1, 10, 50), desc: 'Leuchtet in allen Farben, je nach Blickwinkel.', science: 'Strukturfarbe: Nanometer-dünne Schichten lassen nur bestimmte Wellenlängen konstruktiv interferieren.' },
  schillerzahn: { id: 'schillerzahn', name: 'Schillerzahn', group: 'schiller', from: 'Schillernder Schlammaal', tiers: T(1, 10, 50), desc: 'Golden schimmernder Fangzahn.', science: 'Perlmuttglanz entsteht durch viele Lagen Aragonit-Plättchen, getrennt von Proteinschichten.' },
  schillerschere: { id: 'schillerschere', name: 'Schillerschere', group: 'schiller', from: 'Schillernder Rostkrebs', tiers: T(1, 10, 50), desc: 'Blau angelaufen wie Stahl im Feuer.', science: 'Angelassener Stahl wird blau, weil eine Oxidschicht von etwa 70 nm Dicke blaues Licht verstärkt.' },
  schillerdruese: { id: 'schillerdruese', name: 'Schillerdrüse', group: 'schiller', from: 'Schillernder Säurewurm', tiers: T(1, 10, 50), desc: 'Wechselt die Farbe, wenn man sie schüttelt.', science: 'Viele Farbstoffe sind pH-Indikatoren: Rotkohlsaft ist rot in Säure und grün in Lauge.' },
  schillerflosse: { id: 'schillerflosse', name: 'Schillerorgan', group: 'schiller', from: 'Schillernder Sturmrochen', tiers: T(1, 10, 50), desc: 'Funkt in Regenbogenfarben.', science: 'Welche Farbe ein Gas beim Funken hat, bestimmen seine Elektronenniveaus: Neon leuchtet rot, Argon violett, Natriumdampf gelb.' },
  schillerschuppe: { id: 'schillerschuppe', name: 'Schillerschuppe', group: 'schiller', from: 'Schillernder Glutdrache', tiers: T(1, 10, 50), desc: 'Kühl und bunt, als hätte jemand das Feuer eingefroren.', science: 'Titan wird bunt, wenn man es anodisiert: Je dicker die Oxidschicht, desto anders die Farbe – ganz ohne Farbstoff.' },
  // Legenden der Tiefe
  perlmuttherz: { id: 'perlmuttherz', name: 'Perlmuttherz', group: 'legenden', from: 'Perlmuttqualle (Startbucht, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Das Herz der Perlmuttqualle, hart wie Stein.', science: 'Aragonit und Calcit sind beide CaCO₃ – nur das Kristallgitter ist anders (Polymorphie).' },
  sternenschuppe: { id: 'sternenschuppe', name: 'Sternenschuppe', group: 'legenden', from: 'Sternenaal (Leuchtalgen-Meer, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Eine Schuppe voller winziger Lichter.', science: 'Biolumineszenz ist «kaltes Licht»: fast die ganze Energie wird zu Licht, kaum etwas zu Wärme.' },
  ankerbrecherschere: { id: 'ankerbrecherschere', name: 'Ankerbrecher-Schere', group: 'legenden', from: 'Ankerbrecher (Rostsee, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Hat schon Ankerketten durchgekniffen.', science: 'Eisen(III)-oxid Fe₂O₃ ist Hämatit – rot gemahlen der älteste Farbstoff der Menschheit.' },
  goldwurmzahn: { id: 'goldwurmzahn', name: 'Goldwurmzahn', group: 'legenden', from: 'Goldwurm (Schwefelgraben, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Glänzt wie Gold – ist es aber nicht.', science: 'Pyrit FeS₂ kristallisiert in perfekten Würfeln. Ein Schlag mit Stahl gibt Funken – daher «Feuerstein der Alten».' },
  nordlichtschuppe: { id: 'nordlichtschuppe', name: 'Nordlichtschuppe', group: 'legenden', from: 'Nordlichtaal (Eismeer, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Flackert grün und violett, auch im Dunkeln.', science: 'Angeregte Atome geben beim Zurückfallen Licht ganz bestimmter Wellenlängen ab – jedes Element hat sein eigenes Linienspektrum.' },
  roehrenwurmkrone: { id: 'roehrenwurmkrone', name: 'Röhrenwurmkrone', group: 'legenden', from: 'Riesenröhrenwurm (Der Abgrund, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Eine blutrote Federkrone aus der ewigen Nacht.', science: 'Sein Hämoglobin bindet Sauerstoff und Schwefelwasserstoff zugleich und bringt beides zu den Bakterien im Körperinneren.' },
  donnerschere: { id: 'donnerschere', name: 'Donnerschere', group: 'legenden', from: 'Donnerkrebs (Der Mahlstrom, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Riecht nach Gewitter.', science: 'Der Geruch nach dem Blitz ist Ozon (O₃): Die Entladung spaltet O₂, die freien Atome lagern sich an andere O₂-Moleküle an.' },
  silberflosse: { id: 'silberflosse', name: 'Silberflosse', group: 'legenden', from: 'Silberschwinge (Nebelmeer, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Eine Flosse wie aus gegossenem Mondlicht.', science: 'Silber wirft über 95 % des sichtbaren Lichts zurück – mehr als jedes andere Metall. Darum steckt es in guten Spiegeln.' },
  aschenkrone: { id: 'aschenkrone', name: 'Aschenkrone', group: 'legenden', from: 'Aschenkaiser (Die Glutsee, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Hörner aus schwarzem Glas, in den Rissen glimmt es noch.', science: 'Obsidian ist Lava, die zu schnell erstarrt ist, um Kristalle zu bilden – ein natürliches Glas aus SiO₂.' },
  galaxienherz: { id: 'galaxienherz', name: 'Galaxienherz', group: 'legenden', from: 'Galaxienqualle (Das Sternenmeer, äussere Ringe)', tiers: T(1, 5, 25), desc: 'Wer lange hineinschaut, sieht Sterne entstehen.', science: 'Alle Elemente schwerer als Eisen entstehen nicht im normalen Sternenbrennen, sondern durch Neutroneneinfang – etwa wenn Neutronensterne verschmelzen.' },
  // Relikte der Alten Welt (beim Durchsuchen und in Schatzkisten)
  kompass: { id: 'kompass', name: 'Messingkompass', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Die Nadel zeigt noch immer nach Norden.', science: 'Messing ist eine Legierung aus Kupfer und Zink. Die Nadel ist magnetisiertes Eisen – die Erde ist ein riesiger Stabmagnet.' },
  taucheruhr: { id: 'taucheruhr', name: 'Taucheruhr', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Die Ziffern leuchten schwach im Dunkeln.', science: 'Nachleuchtende Farbe: Strontiumaluminat speichert Lichtenergie in Elektronenfallen und gibt sie langsam ab.' },
  gluehbirne: { id: 'gluehbirne', name: 'Glühbirne', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Ein Glaskolben mit einem feinen Draht.', science: 'Der Draht ist Wolfram (Schmelzpunkt 3422 °C). Im Kolben ist Argon statt Luft, damit er nicht verbrennt.' },
  sextant: { id: 'sextant', name: 'Sextant', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Mit Spiegeln misst man den Winkel der Sonne.', science: 'Der Winkel der Mittagssonne über dem Horizont verrät den Breitengrad – reine Geometrie.' },
  kolben: { id: 'kolben', name: 'Rundkolben', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Laborglas, nicht ein Kratzer.', science: 'Borosilikatglas enthält Bortrioxid B₂O₃ und dehnt sich bei Wärme kaum aus – es springt nicht, wenn man es erhitzt.' },
  tafel: { id: 'tafel', name: 'Periodentafel', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Ein Bruchstück einer Wandtafel mit Elementsymbolen.', science: 'Mendelejew liess 1869 Lücken für noch unbekannte Elemente – Gallium, Scandium und Germanium wurden später genau so gefunden.' },
  muenze: { id: 'muenze', name: 'Grüne Münze', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Eine Kupfermünze mit grüner Kruste.', science: 'Patina ist basisches Kupfercarbonat Cu₂(OH)₂CO₃ – sie schützt das Kupfer darunter.' },
  akku: { id: 'akku', name: 'Bleiakku', group: 'relikte', from: 'Orte durchsuchen, Schatzkisten', tiers: T(1, 5, 20), desc: 'Schwer, verbeult – und noch ein Rest Spannung.', science: 'Pb + PbO₂ + 2 H₂SO₄ → 2 PbSO₄ + 2 H₂O: Beim Entladen wird beides zu Bleisulfat, je Zelle 2 Volt.' },
};

export interface SetReward { text: string; gold?: number; glimmer?: number; ship?: ShipKey; sail?: string; crew?: string }
export interface AlbumSet { id: ItemGroup; name: string; desc: string; reward: SetReward }
export const SETS: AlbumSet[] = [
  { id: 'beute', name: 'Trophäen der Meere', desc: 'Von jedem Wesen und Schiff eine Trophäe.', reward: { text: '2500 Gold, 25 Glimmer, Segel «Trophäenjäger»', gold: 2500, glimmer: 25, sail: 'jaeger' } },
  { id: 'kronen', name: 'Kronen und Säbel', desc: 'Beute der Bosse, des Nebelfahrers und des Tiefenkalmars.', reward: { text: '5000 Gold, 40 Glimmer, Segel «Nebelflor»', gold: 5000, glimmer: 40, sail: 'nebel' } },
  { id: 'schiller', name: 'Schillernde Wesen', desc: 'Jede schillernde Variante einmal besiegt.', reward: { text: 'Schiff «Schillerschoner», Segel «Regenbogen»', ship: 'schillerschoner', sail: 'regenbogen' } },
  { id: 'legenden', name: 'Legenden der Tiefe', desc: 'Jede Legende der Seegebiete einmal besiegt.', reward: { text: 'Crew: Perla Schillerling (legendär), 80 Glimmer, Segel «Perlmutt»', glimmer: 80, crew: 'perla', sail: 'perlmutt' } },
  { id: 'relikte', name: 'Relikte der Alten Welt', desc: 'Acht Fundstücke aus der Zeit vor der Flut.', reward: { text: '8000 Gold, 60 Glimmer, Segel «Seekarte»', gold: 8000, glimmer: 60, sail: 'seekarte' } },
];
export const MEDAL = ['bronze', 'silber', 'gold'] as const;
const TIER_REWARD = [{ gold: 250, glimmer: 3 }, { gold: 2500, glimmer: 20 }, { gold: 20000, glimmer: 120 }];

export const itemsOf = (g: ItemGroup) => Object.values(ITEMS).filter((i) => i.group === g);
export const count = (p: Progress, id: string) => p.collected[id] ?? 0;
export const setDone = (p: Progress, g: ItemGroup) => itemsOf(g).every((i) => count(p, i.id) > 0);
export const setClaimed = (p: Progress, g: ItemGroup) => p.albumClaimed.includes(`set:${g}`);
export const tierClaimed = (p: Progress, id: string, k: number) => p.albumClaimed.includes(`${id}:${k}`);

/** Belohnung einer Medaille (selten gefundene Stücke zählen mehr) */
export function tierReward(it: AlbumItem, k: number) {
  const r = TIER_REWARD[k], rare = it.tiers[0] === 1 ? (it.group === 'legenden' ? 3 : 1.6) : 1;
  return { gold: Math.round(r.gold * rare / 10) * 10, glimmer: Math.round(r.glimmer * rare) };
}

/** Wie viele Belohnungen warten aufs Abholen? (für die Marke am Reiter) */
export function claimable(p: Progress) {
  let n = 0;
  for (const it of Object.values(ITEMS)) it.tiers.forEach((t, k) => { if (count(p, it.id) >= t && !tierClaimed(p, it.id, k)) n++; });
  for (const s of SETS) if (setDone(p, s.id) && !setClaimed(p, s.id)) n++;
  return n;
}

/** Stücke, Medaillen und Sets: Fortschritt 0..1 */
export function albumProgress(p: Progress) {
  const all = Object.values(ITEMS);
  return { found: all.filter((i) => count(p, i.id) > 0).length, total: all.length, medals: all.reduce((a, i) => a + i.tiers.filter((t) => count(p, i.id) >= t).length, 0), medalsTotal: all.length * 3 };
}

export const RELICS = itemsOf('relikte').map((i) => i.id);
/** Zufälliges Relikt (fehlende bevorzugt) */
export function rollRelic(p: Progress, R = Math.random) {
  const miss = RELICS.filter((id) => count(p, id) === 0);
  const pool = miss.length && R() < 0.7 ? miss : RELICS;
  const id = pool[Math.floor(R() * pool.length)];
  collect(p, id);
  return ITEMS[id];
}
