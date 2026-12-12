// Erfolge: Medaillen für Meilensteine – zum Sammeln, mit kleiner Glimmer-Belohnung.
import type { Progress } from './progress';

export interface Achievement {
  id: string; name: string; desc: string; tier: 'bronze' | 'silber' | 'gold'; reward: number;
  prog: (p: Progress) => [number, number];
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'start', name: 'Leinen los', desc: 'Schliesse den ersten Auftrag ab.', tier: 'bronze', reward: 3, prog: (p) => [p.questsDone, 1] },
  { id: 'quallen', name: 'Quallenfischer', desc: 'Besiege 10 Leuchtquallen.', tier: 'bronze', reward: 5, prog: (p) => [p.kills.jelly, 10] },
  { id: 'aale', name: 'Aalbändiger', desc: 'Besiege 10 Schlammaale.', tier: 'bronze', reward: 5, prog: (p) => [p.kills.serpent, 10] },
  { id: 'pluenderer', name: 'Schrecken der Plünderer', desc: 'Versenke 10 Plünderer.', tier: 'silber', reward: 8, prog: (p) => [p.kills.raider, 10] },
  { id: 'glimmer', name: 'Glimmersammler', desc: 'Sammle insgesamt 150 Glimmer.', tier: 'silber', reward: 8, prog: (p) => [p.stats.glimmer ?? 0, 150] },
  { id: 'labor', name: 'Laborratte', desc: 'Stelle 60 Kugeln her.', tier: 'bronze', reward: 5, prog: (p) => [p.stats.crafted, 60] },
  { id: 'krit', name: 'Scharfes Auge', desc: 'Lande 30 Volltreffer.', tier: 'silber', reward: 8, prog: (p) => [p.stats.crits ?? 0, 30] },
  { id: 'elite', name: 'Goldjäger', desc: 'Besiege 3 Elite-Gegner.', tier: 'silber', reward: 10, prog: (p) => [p.stats.elites ?? 0, 3] },
  { id: 'auftraege', name: 'Zuverlässig', desc: 'Schliesse 15 Aufträge ab.', tier: 'silber', reward: 10, prog: (p) => [p.questsDone, 15] },
  { id: 'crew', name: 'Volle Kojen', desc: 'Habe 4 Crew-Mitglieder an Bord.', tier: 'bronze', reward: 5, prog: (p) => [p.crew.length, 4] },
  { id: 'flotte', name: 'Reeder', desc: 'Besitze 4 Schiffe.', tier: 'silber', reward: 10, prog: (p) => [p.ships.length, 4] },
  { id: 'nebel', name: 'Nebelbrecher', desc: 'Versenke den Nebelfahrer.', tier: 'gold', reward: 15, prog: (p) => [p.stats.ghosts ?? 0, 1] },
  { id: 'boss', name: 'Rostzahns Ende', desc: 'Versenke Kapitän Rostzahn.', tier: 'gold', reward: 20, prog: (p) => [p.stats.bosses ?? 0, 1] },
  { id: 'seebaer', name: 'Seebär', desc: 'Erreiche Stufe 10.', tier: 'gold', reward: 20, prog: (p) => [p.level, 10] },
  { id: 'krebse', name: 'Scherenbrecher', desc: 'Besiege 15 Rostkrebse.', tier: 'silber', reward: 10, prog: (p) => [p.kills.crab ?? 0, 15] },
  { id: 'wuermer', name: 'Säurefest', desc: 'Besiege 15 Säurewürmer.', tier: 'silber', reward: 12, prog: (p) => [p.kills.worm ?? 0, 15] },
  { id: 'werft10', name: 'Meisterwerft', desc: 'Baue eine Werft- oder Waffenlinie auf Stufe 10 aus.', tier: 'gold', reward: 20, prog: (p) => [Math.max(...Object.values(p.up)), 10] },
  { id: 'herrscher', name: 'Herrscherjäger', desc: 'Versenke 5 Bosse.', tier: 'gold', reward: 25, prog: (p) => [p.stats.bosses ?? 0, 5] },
  { id: 'admiral', name: 'Flottenadmiral', desc: 'Besitze 8 Schiffe.', tier: 'gold', reward: 30, prog: (p) => [p.ships.length, 8] },
  { id: 'legende', name: 'Legende der Flut', desc: 'Erreiche Stufe 20.', tier: 'gold', reward: 30, prog: (p) => [p.level, 20] },
];

/** Neu erreichte Erfolge eintragen und zurückgeben */
export function checkAchievements(p: Progress): Achievement[] {
  const got: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (p.achievements.includes(a.id)) continue;
    const [h, n] = a.prog(p);
    if (h >= n) { p.achievements.push(a.id); got.push(a); }
  }
  return got;
}
