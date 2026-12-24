// Crew-Sprüche: angeheuerte Crew kommentiert das Geschehen – mit Porträt, kurz und mit Abklingzeit.
import { CREW, Progress } from '../game/progress';
import { portrait } from '../menu/art';

export type BarkEvent = 'crit' | 'kill' | 'elite' | 'lowhp' | 'level' | 'ghost' | 'boss' | 'harbor' | 'quest' | 'harpoon' | 'sunk';

// Eigene Sprüche einzelner Crew-Mitglieder; sonst allgemeine
const OWN: Record<string, Partial<Record<BarkEvent, string[]>>> = {
  jola: { crit: ['Volltreffer! Hast du das gesehen?', 'Genau zwischen die Planken!', 'Die Kanone und ich – wir verstehen uns.'], kill: ['Eins, zwei – weg.'], boss: ['Rostzahn? Dem zähl ich gern bis drei.'] },
  ivo: { harpoon: ['Hängt fest! Jetzt drauf!', 'Haken sitzt.', 'Den lass ich nicht mehr los.'], elite: ['Ein Goldener! Der kommt an die Wand.'] },
  mara: { lowhp: ['Abdrehen, Kapitän – Kurs Ankerstadt!', 'Wir laufen voll, der Wind ist auf unserer Seite – zurück!'], harbor: ['Ankerstadt voraus. Endlich festen Boden.'], ghost: ['Den Kurs dieses Schiffs verzeichnet keine Karte …'] },
  bodo: { lowhp: ['Leck im Rumpf! Reparieren – Taste R!', 'Ich stopf, was ich kann – aber mach R!'], sunk: ['Holz schwimmt. Meistens.'] },
  lina: { ghost: ['Phosphorwasserstoffe! Das erklärt das kalte Leuchten.', 'Selbstentzündliches Gas … faszinierend. Und gruselig.'], crit: ['Exotherm. Sehr exotherm.'], quest: ['Protokoll führen, Belohnung abholen – so läuft Wissenschaft.'] },
  kalle: { elite: ['Gold am Horizont – ein Elite-Gegner!'], ghost: ['Da … im Nebel … ein Schiff ohne Licht!'], boss: ['Fregatte mit roten Segeln – das ist Rostzahn!'] },
  ronja: { lowhp: ['Halt dich fest, ich hol uns raus!'], kill: ['Saubere Wende, Käpt’n.'] },
  fenna: { level: ['Darauf gibt’s heute Abend Fischsuppe!'], harbor: ['Zeit für was Warmes.'], lowhp: ['Erst flicken, dann essen!'] },
};
const ANY: Record<BarkEvent, string[]> = {
  crit: ['Volltreffer!', 'Das hat gesessen!', 'Mitten rein!'],
  kill: ['Versenkt!', 'Der kommt nicht wieder hoch.', 'Gut gezielt!'],
  elite: ['Ein Elite-Gegner – fette Beute!', 'Der glänzt ja richtig.'],
  lowhp: ['Wir nehmen Wasser! Reparieren (R)!', 'Der Rumpf ächzt – Vorsicht!'],
  level: ['Stufe aufgestiegen! Talentpunkt im Logbuch.', 'Wir werden besser!'],
  ghost: ['Ein Geisterschiff … der Nebelfahrer!', 'Mir wird kalt. Da draussen ist etwas.'],
  boss: ['Kapitän Rostzahn! Bereit machen!', 'Das ist er – der Schrecken der Bucht!'],
  harbor: ['Heimathafen!', 'Ankerstadt – Werft und Labor warten.'],
  quest: ['Auftrag erledigt – ab zum Brett!', 'Das gibt Gold vom Hafenmeister.'],
  harpoon: ['Getroffen!', 'Hängt am Haken!'],
  sunk: ['Wir sinken!', 'Alle Mann von Bord!'],
};
/** Bosse ausser Rostzahn: der Name kommt aus dem Seegebiet */
const BOSS = (n: string) => [`${n}! Bereit machen!`, `${n} voraus – alle an die Kanonen!`];
const KALMAR = ['Der Tiefenkalmar! Hebt er die Arme, dann nichts wie weg!', 'Seht ihr die Harpunen in seiner Haut? Wir sind nicht die Ersten …'];
const KALMAR_OWN: Record<string, string[]> = { ada: ['Acht Arme. Ich habe zwei. Und eine Harpune.'], lina: ['Blaues Blut! Kupfer statt Eisen, das nennt man Hämocyanin.'], jola: ['Der ist ja grösser als unser Mast!'] };
const CD: Partial<Record<BarkEvent, number>> = { crit: 14, kill: 10, harpoon: 16, lowhp: 30, harbor: 60 };

export class Barks {
  private el: HTMLElement;
  private last = new Map<BarkEvent, number>();
  private hideT = 0;
  private busyUntil = 0;

  constructor(private prog: Progress) {
    this.el = document.createElement('div');
    this.el.className = 'bark';
    this.el.hidden = true;
    this.el.setAttribute('role', 'status');
    document.getElementById('hud')!.appendChild(this.el);
  }

  /** Sagt eventuell etwas (Zufall + Abklingzeit, nur mit Crew an Bord) */
  say(ev: BarkEvent, chance = 1, boss = 'Kapitän Rostzahn') {
    const crew = this.prog.crew;
    if (!crew.length) return;
    const now = performance.now() / 1000;
    if (now < this.busyUntil && ev !== 'boss' && ev !== 'ghost') return;
    if (now - (this.last.get(ev) ?? -999) < (CD[ev] ?? 6)) return;
    if (Math.random() > chance) return;
    // wer etwas Eigenes zu sagen hat, spricht bevorzugt
    const squid = ev === 'boss' && boss === 'Tiefenkalmar', other = ev === 'boss' && !squid && boss !== 'Kapitän Rostzahn';
    const mine = (id: string) => (squid ? KALMAR_OWN[id] : other ? undefined : OWN[id]?.[ev]);
    const own = crew.filter((id) => mine(id)?.length);
    const id = own.length && Math.random() < 0.8 ? own[Math.floor(Math.random() * own.length)] : crew[Math.floor(Math.random() * crew.length)];
    const c = CREW.find((x) => x.id === id);
    if (!c) return;
    const lines = mine(c.id) ?? (squid ? KALMAR : other ? BOSS(boss) : ANY[ev]);
    const line = lines[Math.floor(Math.random() * lines.length)];
    this.last.set(ev, now);
    this.busyUntil = now + 3.2;
    this.el.innerHTML = `<span class="bark-p">${portrait(c.seed, c.role)}</span><span class="bark-t"><b>${c.nick}</b><span>${line}</span></span>`;
    this.el.hidden = false;
    this.el.classList.remove('in'); void this.el.offsetWidth; this.el.classList.add('in');
    clearTimeout(this.hideT);
    this.hideT = window.setTimeout(() => { this.el.hidden = true; }, 3600);
  }
}
