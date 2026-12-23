// Aufträge vom Kopfgeld-Brett in Ankerstadt: immer drei offen, Fortschritt über Spielereignisse.
import type { Progress, EnemyKind, ResKey } from './progress';
import { zone, ringOf, ZoneDef } from '../world/zones';
import { cellOf, NCELL, COLS } from '../world/grid';

export type QuestKind = 'kill' | 'elite' | 'glimmer' | 'craft' | 'harpoon' | 'sail' | 'crit' | 'search' | 'probe' | 'survey' | 'hunt' | 'bomb' | 'relic' | 'ghost';
/** wo ein Ereignis passiert ist (für Raster-Aufträge) */
export interface QuestCtx { zone?: string; cell?: string; poi?: string }
export interface QuestReward { gold: number; xp: number; glimmer?: number; res?: Partial<Record<ResKey, number>> }
export interface Quest {
  id: number; kind: QuestKind; foe?: EnemyKind;
  need: number; have: number;
  title: string; text: string; short: string;
  reward: QuestReward;
  seal: string; // Farbe des Wachssiegels
  /** Raster-Aufträge: Seegebiet, Feld, Ort, Felderliste (Vermessung) und Zielpunkt für die Seekarte */
  zone?: string; cell?: string; poi?: string; cells?: string[]; got?: string[]; x?: number; z?: number;
}

const FOE = {
  jelly: { one: 'Leuchtqualle', many: 'Leuchtquallen' },
  serpent: { one: 'Schlammaal', many: 'Schlammaale' },
  raider: { one: 'Plünderer', many: 'Plünderer' },
  crab: { one: 'Rostkrebs', many: 'Rostkrebse' },
  worm: { one: 'Säurewurm', many: 'Säurewürmer' },
  kraken: { one: 'Tiefenkalmar', many: 'Tiefenkalmare' },
  ray: { one: 'Sturmrochen', many: 'Sturmrochen' },
  drake: { one: 'Glutdrache', many: 'Glutdrachen' },
} as const;

type Tpl = (lvl: number, r: () => number) => Omit<Quest, 'id' | 'have'> | null;
const pick = <T,>(a: readonly T[], r: () => number) => a[Math.floor(r() * a.length)];

const TEMPLATES: Tpl[] = [
  (lvl, r) => {
    const n = 3 + Math.floor(r() * 2) + Math.floor(lvl / 3);
    return { kind: 'kill', foe: 'jelly', need: n, title: 'Quallenplage', short: `${n} Leuchtquallen besiegen`, seal: '#c94a8a',
      text: pick(['Die Fischer klagen: Leuchtquallen treiben in die Netze.', 'Nachts leuchten sie hübsch – tagsüber verbrennen sie Fischerhände.'], r) + ` Versenke ${n} davon.`,
      reward: { gold: 60 + lvl * 30, xp: 50 + lvl * 25, res: { algen: 2 } } };
  },
  (lvl, r) => {
    const n = 2 + Math.floor(r() * 2) + (lvl >= 6 ? 1 : 0);
    return { kind: 'kill', foe: 'serpent', need: n, title: 'Aaljagd im Delta', short: `${n} Schlammaale besiegen`, seal: '#3a7a4a',
      text: `Schlammaale bedrohen die Fähre nach Ankerstadt. Besiege ${n} – die Harpune hält sie fest.`,
      reward: { gold: 80 + lvl * 35, xp: 70 + lvl * 30, res: { kalk: 2 } } };
  },
  (lvl, r) => {
    const n = 1 + (lvl >= 4 ? 1 : 0) + (r() < 0.3 ? 1 : 0);
    return { kind: 'kill', foe: 'raider', need: n, title: 'Kopfgeld: Plünderer', short: `${n} Plünderer versenken`, seal: '#8a2a20',
      text: `Der Hafenmeister zahlt für jedes versenkte Rostschiff. Versenke ${n} ${n > 1 ? 'davon' : ''} – und halte Abstand zu ihren Breitseiten.`,
      reward: { gold: 140 + lvl * 50, xp: 110 + lvl * 40, res: { schrott: 3 } } };
  },
  (lvl, r) => {
    if (lvl < 6) return null;
    const n = 3 + Math.floor(r() * 3);
    return { kind: 'kill', foe: 'crab', need: n, title: 'Scherenbruch in der Rostsee', short: `${n} Rostkrebse besiegen`, seal: '#a8502f',
      text: pick(['Rostkrebse zerschneiden die Ankerketten der Bergungsschiffe.', 'Die Schrottsammler trauen sich nicht mehr ins Wrackfeld.'], r) + ` Besiege ${n} – Säurekugeln fressen sich durch ihren Panzer.`,
      reward: { gold: 220 + lvl * 60, xp: 180 + lvl * 55, res: { schrott: 4, kalk: 2 } } };
  },
  (lvl, r) => {
    if (lvl < 10) return null;
    const n = 3 + Math.floor(r() * 2);
    return { kind: 'kill', foe: 'worm', need: n, title: 'Säure im Graben', short: `${n} Säurewürmer besiegen`, seal: '#b8b020',
      text: `Prof. Q will wissen, wie die Würmer ihre Säure herstellen. Besiege ${n} und bring Proben mit – Kalk neutralisiert ihre Spucke.`,
      reward: { gold: 300 + lvl * 70, xp: 240 + lvl * 65, res: { schwefel: 4 }, glimmer: 4 } };
  },
  (lvl, r) => {
    if (lvl < 13) return null;
    const n = 3 + Math.floor(r() * 2);
    return { kind: 'kill', foe: 'ray', need: n, title: 'Gewitter unter Wasser', short: `${n} Sturmrochen besiegen`, seal: '#3a7ab8',
      text: `Im Nebelmeer schlagen Blitze ein, obwohl kein Gewitter steht. Besiege ${n} Sturmrochen – und bleib nie auf geradem Kurs.`,
      reward: { gold: 420 + lvl * 90, xp: 340 + lvl * 85, res: { silber: 3, kupfer: 2 }, glimmer: 5 } };
  },
  (lvl, r) => {
    if (lvl < 16) return null;
    const n = 2 + Math.floor(r() * 2);
    return { kind: 'kill', foe: 'drake', need: n, title: 'Drachenjagd', short: `${n} Glutdrachen besiegen`, seal: '#c2401e',
      text: `Ein Bergungsschiff kam verkohlt zurück. Besiege ${n} Glutdrachen. Ganz hinten im Schwefelgraben jagen die ersten – Frostkugeln mitnehmen.`,
      reward: { gold: 600 + lvl * 120, xp: 480 + lvl * 110, res: { schwefel: 6, salpeter: 3 }, glimmer: 8 } };
  },
  (lvl) => ({ kind: 'elite', need: 1, title: 'Goldener Schrecken', short: '1 Elite-Gegner besiegen', seal: '#c9932a',
    text: 'Ein golden umrandeter Gegner wurde gesichtet. Besiege einen Elite-Gegner – nachts zeigen sie sich häufiger.',
    reward: { gold: 180 + lvl * 50, xp: 160 + lvl * 45, glimmer: 6 } }),
  (lvl, r) => {
    const n = 8 + Math.floor(r() * 6) + lvl;
    return { kind: 'glimmer', need: n, title: 'Glimmerfischer', short: `${n} Glimmer sammeln`, seal: '#d6a020',
      text: `Prof. Q braucht Nachschub für das Labor. Sammle ${n} Glimmer – sie treiben überall auf dem Wasser.`,
      reward: { gold: 70 + lvl * 25, xp: 60 + lvl * 25, res: { schwefel: 2 } } };
  },
  (lvl, r) => {
    const n = 12 + Math.floor(r() * 2) * 6;
    return { kind: 'craft', need: n, title: 'Für Prof. Qs Labor', short: `${n} Kugeln herstellen`, seal: '#1fa860',
      text: `Das Labor will sehen, ob du sauber arbeitest. Stelle ${n} Kugeln her – egal welche.`,
      reward: { gold: 50 + lvl * 20, xp: 80 + lvl * 25, glimmer: 4 } };
  },
  (lvl, r) => {
    const n = 3 + Math.floor(r() * 3);
    return { kind: 'harpoon', need: n, title: 'Harpunier-Prüfung', short: `${n}× mit der Harpune treffen`, seal: '#2a5a8a',
      text: `Ivo Tiefgang will wissen, ob du ein ruhiges Händchen hast. Triff ${n}× mit der Harpune (Leertaste).`,
      reward: { gold: 70 + lvl * 25, xp: 70 + lvl * 25 } };
  },
  (lvl, r) => {
    const n = (12 + Math.floor(r() * 8)) * 100;
    return { kind: 'sail', need: n, title: 'Patrouillenfahrt', short: `${n.toLocaleString('de-CH')} m segeln`, seal: '#2e8b88',
      text: `Die Küstenwache ist knapp besetzt. Segle ${n.toLocaleString('de-CH')} m durch die Bucht und halte die Augen offen.`,
      reward: { gold: 60 + lvl * 25, xp: 60 + lvl * 20, res: { salz: 3 } } };
  },
  (lvl, r) => {
    const n = 3 + Math.floor(r() * 3);
    return { kind: 'crit', need: n, title: 'Meisterschütze', short: `${n} Volltreffer landen`, seal: '#e0702a',
      text: `Jola Brenner wettet, dass du keine ${n} Volltreffer schaffst. Zeig es ihr.`,
      reward: { gold: 80 + lvl * 30, xp: 80 + lvl * 30 } };
  },
  // Mörser (ab Stufe 3)
  (lvl, r) => {
    if (lvl < 3) return null;
    const n = 4 + Math.floor(r() * 4);
    return { kind: 'bomb', need: n, title: 'Probe für den Mörser', short: `${n} Gegner mit Bomben treffen`, seal: '#c86a2a',
      text: `Oskar Lunte will wissen, ob der neue Mörser hält, was er verspricht. Triff ${n}× einen Gegner mit einer Bombe (G) – mehrere auf einmal zählen einzeln.`,
      reward: { gold: 120 + lvl * 40, xp: 110 + lvl * 35, res: { schwefel: 2, schrott: 2 } } };
  },
  // Relikte beim Durchsuchen
  (lvl) => ({ kind: 'relic', need: 1, title: 'Für das Museum', short: '1 Relikt finden', seal: '#5a8a7a',
    text: 'Der Hafenmeister baut eine Sammlung über die Zeit vor der Flut auf. Durchsuche Wracks, Türme und Ruinen, bis du ein Relikt findest – weiter draussen ist die Chance grösser.',
    reward: { gold: 150 + lvl * 45, xp: 140 + lvl * 40, glimmer: 6 } }),
  // Nebelfahrer (ab Stufe 5)
  (lvl) => lvl < 5 ? null : ({ kind: 'ghost', need: 1, title: 'Jagd im Nebel', short: '1 Nebelfahrer versenken', seal: '#3a8a8a',
    text: 'Ein Geisterschiff macht die Fischer nervös. Versenke einen Nebelfahrer – er kommt nachts, und während der Nebelnacht auch am Tag.',
    reward: { gold: 260 + lvl * 60, xp: 240 + lvl * 55, glimmer: 10 } }),
];

// ---------------------------------------------------------------- Raster-Aufträge (Seekarte)
const SEARCHABLE = new Set(['wrack', 'turm', 'plattform', 'riff', 'kristall', 'schlot', 'ruinen', 'eisberg']);
const MEASURE: Record<string, { what: string; why: string; res: Partial<Record<ResKey, number>> }> = {
  bucht: { what: 'den Salzgehalt', why: 'Prof. Q will wissen, wie viel Meersalz die Flut zurückgelassen hat.', res: { salz: 4 } },
  leucht: { what: 'die Dichte der Leuchtalgen', why: 'Die Algen leuchten durch Biolumineszenz – Prof. Q sucht die Stelle mit den meisten.', res: { algen: 4, perlmutt: 1 } },
  rost: { what: 'den Eisengehalt', why: 'Rostbraunes Wasser heisst gelöstes Eisen(III). Prof. Q will den Gehalt messen.', res: { schrott: 3, kupfer: 1 } },
  schwefel: { what: 'den pH-Wert', why: 'Im Schwefelgraben ist das Wasser sauer. Wie sauer genau? Prof. Q braucht Messwerte.', res: { schwefel: 4, salpeter: 1 } },
  nebel: { what: 'die Luftfeuchte', why: 'Nebel entsteht, wenn feuchte Luft unter den Taupunkt abkühlt: Wasser kondensiert an winzigen Salzkörnern. Prof. Q will wissen, wie viele es sind.', res: { salz: 4, silber: 1 } },
  eis: { what: 'den Gefrierpunkt', why: 'Salzwasser gefriert erst bei etwa −1,9 °C – gelöste Ionen stören das Eisgitter. Prof. Q will wissen, wie salzig das Eismeer ist.', res: { salz: 6, kryolith: 1 } },
  abgrund: { what: 'den Druck', why: 'Alle 10 m Wassertiefe kommt 1 bar dazu. Prof. Q lässt ein Messgerät in den Graben hinab.', res: { schrott: 6, mangan: 1 } },
  mahlstrom: { what: 'die Leitfähigkeit', why: 'Blitze schlagen ins Meer – Salzwasser leitet Strom über seine Ionen. Prof. Q misst, wie gut.', res: { kupfer: 4, neodym: 1 } },
  glut: { what: 'die Temperatur', why: 'Am Meeresboden kocht Wasser erst weit über 100 °C, weil der Druck so hoch ist. Prof. Q will wissen, wie heiss es an den Rissen wird.', res: { schwefel: 8, titan: 1 } },
  sternen: { what: 'den Iridiumgehalt', why: 'Meteoriten bringen Iridium mit, das auf der Erde fast fehlt. Prof. Q sucht den Krater.', res: { silber: 4, iridium: 1 } },
};
const zoneScale = (zn: ZoneDef, x: number, z: number) => zn.tier.reward * (1 + 0.4 * ringOf(x, z));
/** eine Stelle im Wasser (Gegner-Reviere liegen immer im tiefen Wasser), möglichst ausserhalb des Kerns */
const waterSpot = (zn: ZoneDef, r: () => number) => {
  const far = zn.foes.filter((f) => ringOf(f.x, f.z) > 0);
  const list = far.length && r() < 0.8 ? far : zn.foes;
  return list[Math.floor(r() * list.length)];
};
const GRID_TEMPLATES: Tpl[] = [
  (lvl, r) => {
    const zn = zone(), ps = zn.pois.filter((p) => SEARCHABLE.has(p.kind));
    if (!ps.length) return null;
    const p = pick(ps, r), c = cellOf(p.x, p.z), k = zoneScale(zn, p.x, p.z);
    return { kind: 'search', zone: zn.id, poi: p.id, cell: c, x: p.x, z: p.z, need: 1, title: 'Bergungsauftrag', short: `${p.name} durchsuchen (${c})`, seal: '#7a5a3a',
      text: `Die Bergungsgilde zahlt für alles, was ${zn.loc} bei «${p.name}» in Feld ${c} liegt. Fahre hin, halte an und durchsuche den Ort (Taste F).`,
      reward: { gold: Math.round((90 + lvl * 30) * k), xp: Math.round((90 + lvl * 30) * Math.sqrt(k)), res: { schrott: 2 } } };
  },
  (lvl, r) => {
    const zn = zone(), f = waterSpot(zn, r);
    if (!f) return null;
    const c = cellOf(f.x, f.z), m = MEASURE[zn.id] ?? MEASURE.bucht, k = zoneScale(zn, f.x, f.z);
    return { kind: 'probe', zone: zn.id, cell: c, x: f.x, z: f.z, need: 1, title: 'Wasserprobe', short: `Probe nehmen in ${c}`, seal: '#2a8a87',
      text: `${m.why} Miss ${m.what} in Feld ${c} (${zn.name}): hinfahren, anhalten, Probe nehmen (Taste F).`,
      reward: { gold: Math.round((70 + lvl * 25) * k), xp: Math.round((100 + lvl * 30) * Math.sqrt(k)), res: m.res } };
  },
  (lvl, r) => {
    const zn = zone(), f = waterSpot(zn, r);
    if (!f) return null;
    const i = COLS.indexOf(cellOf(f.x, f.z)[0]), j = Number(cellOf(f.x, f.z).slice(1)) - 1;
    const cells = [[i, j], [i + (r() < 0.5 ? 1 : -1), j], [i, j + (r() < 0.5 ? 1 : -1)]]
      .map(([a, b]) => [Math.max(0, Math.min(NCELL - 1, a)), Math.max(0, Math.min(NCELL - 1, b))]).map(([a, b]) => `${COLS[a]}${b + 1}`);
    const uniq = [...new Set(cells)], k = zoneScale(zn, f.x, f.z);
    return { kind: 'survey', zone: zn.id, cells: uniq, got: [], cell: uniq[0], x: f.x, z: f.z, need: uniq.length, title: 'Lotung für die Seekarte', short: `Felder ${uniq.join(', ')} vermessen`, seal: '#3a5a8a',
      text: `Die Seekarten-Gilde braucht neue Lotungen ${zn.loc}. Fahre durch die Felder ${uniq.join(', ')} – die Seekarte (M) zeigt sie dir.`,
      reward: { gold: Math.round((80 + lvl * 25) * k), xp: Math.round((80 + lvl * 25) * Math.sqrt(k)), glimmer: 3 } };
  },
  (lvl, r) => {
    const zn = zone(), far = zn.foes.filter((f) => ringOf(f.x, f.z) > 0);
    if (!far.length) return null;
    const f = pick(far, r), c = cellOf(f.x, f.z), n = Math.min(3, zn.foes.filter((o) => cellOf(o.x, o.z) === c).length) || 1, k = zoneScale(zn, f.x, f.z);
    return { kind: 'hunt', zone: zn.id, cell: c, x: f.x, z: f.z, need: n, title: 'Revier säubern', short: `${n} Gegner aus Revier ${c} besiegen`, seal: '#8a2a20',
      text: `In Feld ${c} (${zn.name}) hat sich ein Rudel eingenistet. Besiege ${n} Gegner aus diesem Revier – weit draussen sind sie stärker, aber die Beute ist besser.`,
      reward: { gold: Math.round((140 + lvl * 45) * k), xp: Math.round((130 + lvl * 40) * Math.sqrt(k)), glimmer: 4 } };
  },
];
// Raster-Aufträge kommen häufiger (doppelt im Topf)
TEMPLATES.push(...GRID_TEMPLATES, ...GRID_TEMPLATES);

/** Neuen Auftrag würfeln, der sich nicht mit offenen Aufträgen doppelt */
export function makeQuest(p: Progress, r: () => number = Math.random): Quest {
  const busy = new Set(p.quests.map((q) => q.kind + (q.foe ?? '')));
  for (let tries = 0; tries < 30; tries++) {
    const t = TEMPLATES[Math.floor(r() * TEMPLATES.length)](p.level, r);
    if (!t || busy.has(t.kind + (t.foe ?? ''))) continue;
    return { ...t, id: ++p.questN, have: 0 };
  }
  const t = TEMPLATES[0](p.level, r)!;
  return { ...t, id: ++p.questN, have: 0 };
}

/** Die ersten drei Aufträge führen durch die Grundlagen */
function starters(p: Progress): Quest[] {
  const q = (kind: QuestKind, need: number, title: string, short: string, text: string, reward: QuestReward, seal: string, foe?: EnemyKind): Quest =>
    ({ id: ++p.questN, kind, foe, need, have: 0, title, short, text, reward, seal });
  return [
    q('glimmer', 5, 'Erste Glimmer', '5 Glimmer sammeln', 'Klicke aufs Wasser, um Kurs zu setzen – oder halte gedrückt, um zu folgen. Fahre über leuchtende Glimmer, um sie einzusammeln.', { gold: 80, xp: 60 }, '#d6a020'),
    q('kill', 1, 'Feuertaufe', '1 Leuchtqualle besiegen', 'Klicke auf eine Leuchtqualle, um sie anzuvisieren. Die Kanonen feuern von selbst, sobald sie seitlich neben dir liegt.', { gold: 120, xp: 90, res: { algen: 2 } }, '#c94a8a', 'jelly'),
    q('harpoon', 1, 'Harpune ausprobieren', '1× mit der Harpune treffen', 'Die Harpune (Leertaste) schiesst nach vorn und hält Gegner fest. Ziel mit dem Bug auf ein Wesen und triff einmal.', { gold: 90, xp: 70 }, '#2a5a8a'),
  ];
}

export function ensureQuests(p: Progress) {
  if (!p.quests) p.quests = [];
  if (p.questN === 0 && p.quests.length === 0) p.quests.push(...starters(p));
  while (p.quests.length < 3) p.quests.push(makeQuest(p));
}

/** Ereignis melden; gibt die dadurch gerade erfüllten Aufträge zurück */
export function questEvent(p: Progress, kind: QuestKind, n = 1, foe?: EnemyKind, ctx?: QuestCtx): Quest[] {
  const done: Quest[] = [];
  for (const q of p.quests) {
    if (q.kind !== kind || q.have >= q.need) continue;
    if (q.foe && q.foe !== foe) continue;
    if (q.zone && q.zone !== ctx?.zone) continue;
    if (q.kind === 'survey') {
      if (!ctx?.cell || !q.cells?.includes(ctx.cell) || q.got?.includes(ctx.cell)) continue;
      q.got = [...(q.got ?? []), ctx.cell];
      q.have = q.got.length;
      if (q.have >= q.need) done.push(q);
      continue;
    }
    if (q.cell && q.cell !== ctx?.cell) continue;
    if (q.poi && q.poi !== ctx?.poi) continue;
    q.have = Math.min(q.need, q.have + n);
    if (q.have >= q.need) done.push(q);
  }
  return done;
}

export const questDone = (q: Quest) => q.have >= q.need;
export const foeName = (k: EnemyKind, many = true) => (many ? FOE[k].many : FOE[k].one);
