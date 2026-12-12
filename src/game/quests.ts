// Aufträge vom Kopfgeld-Brett in Ankerstadt: immer drei offen, Fortschritt über Spielereignisse.
import type { Progress, EnemyKind, ResKey } from './progress';

export type QuestKind = 'kill' | 'elite' | 'glimmer' | 'craft' | 'harpoon' | 'sail' | 'crit';
export interface QuestReward { gold: number; xp: number; glimmer?: number; res?: Partial<Record<ResKey, number>> }
export interface Quest {
  id: number; kind: QuestKind; foe?: EnemyKind;
  need: number; have: number;
  title: string; text: string; short: string;
  reward: QuestReward;
  seal: string; // Farbe des Wachssiegels
}

const FOE = {
  jelly: { one: 'Leuchtqualle', many: 'Leuchtquallen' },
  serpent: { one: 'Schlammaal', many: 'Schlammaale' },
  raider: { one: 'Plünderer', many: 'Plünderer' },
  crab: { one: 'Rostkrebs', many: 'Rostkrebse' },
  worm: { one: 'Säurewurm', many: 'Säurewürmer' },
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
];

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
export function questEvent(p: Progress, kind: QuestKind, n = 1, foe?: EnemyKind): Quest[] {
  const done: Quest[] = [];
  for (const q of p.quests) {
    if (q.kind !== kind || q.have >= q.need) continue;
    if (q.foe && q.foe !== foe) continue;
    q.have = Math.min(q.need, q.have + n);
    if (q.have >= q.need) done.push(q);
  }
  return done;
}

export const questDone = (q: Quest) => q.have >= q.need;
export const foeName = (k: EnemyKind, many = true) => (many ? FOE[k].many : FOE[k].one);
