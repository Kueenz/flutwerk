// Welt-Events nach festem Zeitplan (UTC). Spiel und Server rechnen dasselbe aus der Uhrzeit – es braucht keine Nachricht.
// Alle zwei Stunden beginnt ein Event und dauert eine Stunde; am Wochenende läuft zusätzlich das Flutfest.

export type EventId = 'glimmerflut' | 'nebelnacht' | 'schillerzeit' | 'legendenjagd' | 'kaperfahrt' | 'sturmfront' | 'goldflotte' | 'kalmar' | 'flutfest';

export interface EventMods {
  glimmer: number; shiny: number; legend: number; marks: number; xp: number; gold: number; eliteAdd: number;
  /** Nebelfahrer auch bei Tag und öfter */
  ghosts: boolean;
  /** Sturm erzwingen */
  storm: boolean;
  /** Weltboss Tiefenkalmar */
  kraken: boolean;
  /** Plünderer: Beute-Faktor */
  raiderLoot: number;
  /** PvP: Faktor für Kopfgeld und Ruhm */
  pvp: number;
  /** Goldgaleone kreuzt durch das Seegebiet */
  galleon: boolean;
}
export const NO_MODS: EventMods = { glimmer: 1, shiny: 1, legend: 1, marks: 1, xp: 1, gold: 1, eliteAdd: 0, ghosts: false, storm: false, kraken: false, raiderLoot: 1, pvp: 1, galleon: false };

export interface EventDef { id: EventId; name: string; short: string; desc: string; science: string; color: string; mods: Partial<EventMods> }

export const EVENTS: Record<EventId, EventDef> = {
  glimmerflut: { id: 'glimmerflut', name: 'Glimmerflut', short: 'Doppelter Glimmer', color: '#6fffe0',
    desc: 'Die Kristalle treiben in Schwärmen an die Oberfläche. Jede Beute bringt doppelt so viel Glimmer.',
    science: 'Glimmer (Muskovit) spaltet in hauchdünne Blättchen – Schichtsilikate mit schwachen Bindungen zwischen den Lagen.',
    mods: { glimmer: 2 } },
  nebelnacht: { id: 'nebelnacht', name: 'Nebelnacht', short: 'Nebelfahrer überall · Nebelmarken ×2', color: '#9ff6ea',
    desc: 'Dichter Nebel, auch am Tag. Der Nebelfahrer kreuzt öfter auf und lässt doppelt so viele Nebelmarken fallen.',
    science: 'Nebel entsteht, wenn feuchte Luft unter den Taupunkt abkühlt: Wasserdampf kondensiert an winzigen Salzkristallen.',
    mods: { ghosts: true, marks: 2 } },
  schillerzeit: { id: 'schillerzeit', name: 'Schillerzeit', short: 'Schillernde Wesen ×5', color: '#ff9cf2',
    desc: 'Das Wasser bricht das Licht in allen Farben. Schillernde Varianten tauchen fünfmal so oft auf.',
    science: 'Schillern ist Interferenz: Licht wird an dünnen Schichten mehrfach reflektiert, manche Wellenlängen verstärken sich, andere löschen sich aus.',
    mods: { shiny: 5 } },
  legendenjagd: { id: 'legendenjagd', name: 'Legendenjagd', short: 'Legenden ×6', color: '#ffd24a',
    desc: 'Die Legenden der Tiefe sind unruhig. Sie zeigen sich sechsmal so oft in den äusseren Ringen – die Sichtung wird mit Feld gemeldet.',
    science: 'Viele Tiefseetiere wandern nachts hunderte Meter nach oben – die grösste tägliche Wanderung von Biomasse auf der Erde.',
    mods: { legend: 6 } },
  kaperfahrt: { id: 'kaperfahrt', name: 'Kaperfahrt', short: 'Plünderer: Beute ×2, mehr Elite', color: '#ff7a4a',
    desc: 'Die Plünderer bringen ihre Beute in Sicherheit. Jedes versenkte Plündererschiff trägt doppelte Beute, viele davon als Elite.',
    science: 'Schwarzpulver: 75 % Salpeter (KNO₃) liefert den Sauerstoff, Schwefel und Holzkohle sind der Brennstoff.',
    mods: { raiderLoot: 2, eliteAdd: 0.15 } },
  sturmfront: { id: 'sturmfront', name: 'Sturmfront', short: 'Dauersturm · Gold ×1,5', color: '#8fb4ff',
    desc: 'Eine Front zieht über alle Seegebiete. Hohe Wellen, Blitze, viele Elite-Gegner – und anderthalbfache Goldbeute.',
    science: 'Blitze entstehen durch Ladungstrennung in Gewitterwolken: Eiskristalle und Graupel reiben aneinander.',
    mods: { storm: true, gold: 1.5, eliteAdd: 0.1 } },
  goldflotte: { id: 'goldflotte', name: 'Goldflotte', short: 'Goldgaleone · PvP: Kopfgeld und Ruhm ×2', color: '#ffc23a',
    desc: 'Eine schwer bewachte Goldgaleone umrundet das Seegebiet. Wer mitkämpft, bekommt Beute – die Schatztruhe aber nur, wer sie zuerst birgt. Kopfgeld und Ruhm zählen doppelt.',
    science: 'Gold ist gelb, weil seine Elektronen so schnell um den schweren Kern rasen, dass Einsteins Relativität wirkt: Das 6s-Orbital schrumpft, die Lücke zu den 5d-Elektronen wird klein genug, dass Blau verschluckt und Gelb zurückgeworfen wird.',
    mods: { pvp: 2, galleon: true } },
  kalmar: { id: 'kalmar', name: 'Der Tiefenkalmar', short: 'Weltboss', color: '#c48aff',
    desc: 'Aus der Tiefe steigt der Tiefenkalmar. Sein Feld wird gemeldet – alle Kapitäne, die mitkämpfen, bekommen Beute und Kalmartinte.',
    science: 'Tintenfischtinte ist Melanin – derselbe Farbstoff wie in unserer Haut, ein Polymer aus Indol-Bausteinen.',
    mods: { kraken: true } },
  flutfest: { id: 'flutfest', name: 'Flutfest', short: 'Wochenende: EP ×1,5 · Gold ×1,25', color: '#ffe08a',
    desc: 'Am Wochenende feiert Ankerstadt das Flutfest: anderthalbfache Erfahrung und mehr Gold auf allen Meeren.',
    science: 'Feuerwerk: Strontium färbt rot, Natrium gelb, Kupfer blaugrün, Barium grün – angeregte Elektronen geben Licht bestimmter Farbe ab.',
    mods: { xp: 1.5, gold: 1.25 } },
};

const H = 3600_000;
export const SLOT = 2 * H;
export const LEN = 1 * H;
const ROT: EventId[] = ['glimmerflut', 'nebelnacht', 'schillerzeit', 'kaperfahrt', 'legendenjagd', 'sturmfront', 'goldflotte'];

export interface EventRun { def: EventDef; start: number; end: number }

/** Event, das im Zeitfenster `slot` beginnt (Zeitfenster = 2 Stunden ab 00:00 UTC) */
export function slotEvent(slot: number): EventId {
  const hour = (slot * 2) % 24;
  if (hour === 18 || hour === 20) return 'kalmar';
  const day = Math.floor(slot / 12);
  return ROT[(slot * 5 + day * 7) % ROT.length];
}

const weekend = (ms: number) => { const d = new Date(ms).getUTCDay(); return d === 0 || d === 6; };

/** Laufende Events (0, 1 oder 2) */
export function activeEvents(ms: number): EventRun[] {
  const out: EventRun[] = [];
  const s = Math.floor(ms / SLOT), start = s * SLOT;
  if (ms - start < LEN) out.push({ def: EVENTS[slotEvent(s)], start, end: start + LEN });
  if (weekend(ms)) {
    const d0 = Math.floor(ms / (24 * H)) * 24 * H;
    const sat = new Date(ms).getUTCDay() === 6;
    out.push({ def: EVENTS.flutfest, start: sat ? d0 : d0 - 24 * H, end: sat ? d0 + 48 * H : d0 + 24 * H });
  }
  return out;
}

/** Die nächsten n Events (ohne Flutfest) ab jetzt, auch das laufende */
export function upcomingEvents(ms: number, n: number): EventRun[] {
  const out: EventRun[] = [];
  let s = Math.floor(ms / SLOT);
  if (ms - s * SLOT >= LEN) s++;
  while (out.length < n) { out.push({ def: EVENTS[slotEvent(s)], start: s * SLOT, end: s * SLOT + LEN }); s++; }
  return out;
}

export function eventMods(ms: number): EventMods {
  const m: EventMods = { ...NO_MODS };
  for (const r of activeEvents(ms)) {
    const d = r.def.mods;
    for (const k of Object.keys(d) as (keyof EventMods)[]) {
      const v = d[k];
      if (typeof v === 'boolean') (m as unknown as Record<string, unknown>)[k] = v || (m[k] as boolean);
      else if (k === 'eliteAdd') m.eliteAdd += v as number;
      else (m as unknown as Record<string, number>)[k] = (m[k] as number) * (v as number);
    }
  }
  return m;
}

/** Ort des Tiefenkalmars im Seegebiet: fest je Event-Fenster, damit alle Spieler (und der Server) denselben Ort kennen */
export function krakenSpotFor(heightAt: (x: number, z: number) => number, slot: number) {
  const spots: { x: number; z: number }[] = [];
  for (const r of [470, 560, 700, 820]) for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + r * 0.01, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    let ok = true;
    for (let j = 0; j < 8 && ok; j++) { const b = (j / 8) * Math.PI * 2; if (heightAt(x + Math.cos(b) * 14, z + Math.sin(b) * 14) > -8) ok = false; }
    if (ok && heightAt(x, z) < -10) spots.push({ x, z });
  }
  if (!spots.length) return { x: 500, z: 500 };
  return spots[(slot * 7 + 3) % spots.length];
}

/**
 * Kurs der Goldgaleone: einmal rund um das Seegebiet (Abstand 520–760 m vom Hafen), nur über tiefes Wasser.
 * Spiel und Server rechnen denselben Kurs aus der Karte und der Nummer der Fahrt.
 */
export function galleonRoute(heightAt: (x: number, z: number) => number, n: number) {
  const N = 28, a0 = ((n * 137) % 360) * (Math.PI / 180), dir = n % 2 ? -1 : 1;
  const radii = [640, 600, 680, 560, 720, 520, 760];
  const deep = (x: number, z: number) => heightAt(x, z) < -6;
  const clear = (x0: number, z0: number, x1: number, z1: number) => {
    const d = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.ceil(d / 8));
    for (let i = 0; i <= k; i++) if (!deep(x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k)) return false;
    return true;
  };
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const a = a0 + (dir * i * Math.PI * 2) / N, prev = pts[pts.length - 1];
    let best: { x: number; z: number } | null = null;
    for (const r of radii) {
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!deep(x, z)) continue;
      if (!prev || clear(prev.x, prev.z, x, z)) { best = { x, z }; break; }
      if (!best) best = { x, z };
    }
    if (best) pts.push(best);
  }
  return pts;
}

/** Restzeit als Text */
export function fmtLeft(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}
