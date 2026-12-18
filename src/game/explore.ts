// Erkundung: Orte entdecken, Wracks & Co. durchsuchen, Wasserproben nehmen, Flaschenpost fischen, Schätze heben.
// Läuft nur im Spiel (Einzel- und Mehrspieler), der Fortschritt liegt im Spielstand.
import * as THREE from 'three';
import { zone, ringOf, Poi } from '../world/zones';
import { cellOf } from '../world/grid';
import { box, cyl, merge, paint, place } from '../gfx/geo';
import { flatMat } from '../gfx/materials';
import { waveHeight } from '../gfx/waves';
import type { Heightmap } from '../world/heightmap';
import type { Progress, ResKey } from './progress';
import { ZONE_RES } from './progress';
import type { QuestKind, QuestCtx, QuestReward } from './quests';
import type { Riddle } from './riddles';

export interface ExploreHooks {
  toast(t: string): void;
  sound(n: string): void;
  grant(r: QuestReward): void;
  quest(kind: QuestKind, ctx: QuestCtx): void;
  /** Flaschenpost aufgefischt → Rätsel erzeugen und zeigen */
  bottle(): void;
  /** Schatz gehoben */
  treasure(rd: Riddle): void;
  /** Sammelstück-Chance (Sammelalbum) */
  relic?(source: 'search' | 'treasure', ring: number): void;
  save(): void;
}

const SEARCH: Record<string, { verb: string; time: number }> = {
  wrack: { verb: 'durchsuchen', time: 3.5 }, turm: { verb: 'durchsuchen', time: 3.5 }, ruinen: { verb: 'durchsuchen', time: 3.5 },
  plattform: { verb: 'plündern', time: 4 }, riff: { verb: 'Proben nehmen', time: 3 }, kristall: { verb: 'Kristalle abbauen', time: 3.5 },
  schlot: { verb: 'Schwefel kratzen', time: 3.5 }, eisberg: { verb: 'Eiskerne bohren', time: 3.5 },
};
const COOLDOWN = 10 * 60 * 1000; // ein Ort füllt sich nach 10 Minuten wieder
const R = Math.random;
const ri = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));

type Action = { kind: 'search'; poi: Poi } | { kind: 'probe'; cell: string };

export class Explore {
  readonly group = new THREE.Group();
  private prompt: HTMLButtonElement;
  private promptTxt: HTMLElement;
  private promptBar: HTMLElement;
  private action: Action | null = null;
  private busy: { a: Action; t: number; dur: number; x: number; z: number } | null = null;
  private scanT = 0;
  private cell = '';
  // Flaschenpost
  private bottle: THREE.Group;
  private bottleAt: { x: number; z: number; life: number } | null = null;
  private bottleT = 70 + R() * 60;
  /** Anziehungsradius der Magnetspule (wird jedes Bild gesetzt) */
  magnet = 12;
  // Schatzkiste
  private chest: THREE.Group;
  private chestRd: Riddle | null = null;
  private beamMat: THREE.MeshBasicMaterial;

  constructor(private hm: Heightmap, private prog: Progress, private hooks: ExploreHooks, hud: HTMLElement) {
    this.prompt = document.createElement('button');
    this.prompt.className = 'act-prompt';
    this.prompt.type = 'button';
    this.prompt.hidden = true;
    this.prompt.innerHTML = '<b>F</b><span></span><i></i>';
    hud.appendChild(this.prompt);
    this.promptTxt = this.prompt.querySelector('span')!;
    this.promptBar = this.prompt.querySelector('i')!;
    this.prompt.addEventListener('click', () => this.interact());

    // Flaschenpost: grünes Glas, Korken, Papierrolle
    const glass = new THREE.MeshStandardMaterial({ color: '#7fd8a8', emissive: '#2a8a6a', emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 });
    this.bottle = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.8, 10), glass);
    body.rotation.z = Math.PI / 2;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 0.3, 10), glass);
    neck.rotation.z = Math.PI / 2; neck.position.x = 0.55;
    const inner = new THREE.Mesh(merge([cyl(0.06, 0.06, 0.25, 6, '#a0703a', { x: 0.75, rz: Math.PI / 2 }), cyl(0.12, 0.12, 0.6, 8, '#f4ead2', { rz: Math.PI / 2 })]), flatMat());
    this.bottle.add(body, neck, inner);
    this.beamMat = new THREE.MeshBasicMaterial({ color: '#9ff0ff', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.6, 9, 10, 1, true), this.beamMat);
    bb.position.y = 4.5;
    this.bottle.add(bb);
    this.bottle.visible = false;
    this.bottle.scale.setScalar(1.5);

    // Schatzkiste mit goldener Lichtsäule
    this.chest = new THREE.Group();
    const chestGeo = merge([
      box(1.8, 0.9, 1.2, '#7a4a24', { y: 0.45 }, 0.08), box(1.85, 0.5, 1.25, '#8a5a2c', { y: 1.15 }, 0.08),
      box(0.16, 1.45, 1.3, '#d6b26a', { x: -0.6, y: 0.72 }, 0.02), box(0.16, 1.45, 1.3, '#d6b26a', { x: 0.6, y: 0.72 }, 0.02),
      box(0.3, 0.3, 0.1, '#e8c85a', { y: 0.85, z: 0.64 }, 0.02),
    ]);
    this.chest.add(new THREE.Mesh(chestGeo, flatMat({ metalness: 0.2 })));
    const goldBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.6, 40, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffd77a', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    goldBeam.position.y = 20;
    this.chest.add(goldBeam);
    this.chest.visible = false;
    this.group.add(this.bottle, this.chest);
    void paint; void place;
  }

  /** Taste F oder Klick auf den Hinweis */
  interact() {
    if (this.busy || !this.action) return;
    const a = this.action;
    // Nele (Taucherin) sucht doppelt so schnell
    const dur = (a.kind === 'probe' ? 3 : SEARCH[a.poi.kind]?.time ?? 3.5) * (this.prog.crew.includes('nele') ? 0.5 : 1);
    const at = a.kind === 'search' ? { x: a.poi.x, z: a.poi.z } : { x: this.lastX, z: this.lastZ };
    this.busy = { a, t: 0, dur, ...at };
    this.hooks.sound('tab');
  }

  private lastX = 0; private lastZ = 0;
  /** Edda (Kartografin): Orte füllen sich doppelt so schnell, +25 % EP aus Entdeckungen */
  private get edda() { return this.prog.crew.includes('edda'); }
  private get cooldown() { return COOLDOWN * (this.edda ? 0.5 : 1); }
  private ep(xp: number) { return Math.round(xp * (this.edda ? 1.25 : 1)); }
  /** offene Flaschenpost-Rätsel (für Seekarte und Hinweise) */
  get open() { return this.prog.riddles.filter((r) => !r.found); }

  update(dt: number, t: number, ship: { x: number; z: number; speed: number; alive: boolean }) {
    const zn = zone(), p = this.prog;
    this.lastX = ship.x; this.lastZ = ship.z;
    // --- Entdecken und Feldwechsel (zweimal pro Sekunde)
    if ((this.scanT -= dt) <= 0) {
      this.scanT = 0.5;
      for (const poi of zn.pois) {
        if (p.found.includes(poi.id)) continue;
        const reach = poi.kind === 'insel' ? 110 : poi.kind === 'hafen' ? 140 : 75;
        if (Math.hypot(poi.x - ship.x, poi.z - ship.z) > reach) continue;
        p.found.push(poi.id);
        const xp = this.ep((25 + p.level * 8) * (1 + ringOf(poi.x, poi.z) * 0.5));
        this.hooks.grant({ gold: 0, xp });
        this.hooks.toast(`Neuer Ort entdeckt: ${poi.name} (${cellOf(poi.x, poi.z)}) · +${xp} EP`);
        this.hooks.sound('chime');
        this.hooks.save();
      }
      const c = cellOf(ship.x, ship.z);
      if (c !== this.cell) { this.cell = c; this.hooks.quest('survey', { zone: zn.id, cell: c }); }
    }

    // --- mögliche Aktion an dieser Stelle
    let act: Action | null = null;
    let label = '';
    if (ship.alive) {
      const probe = p.quests.find((q) => q.kind === 'probe' && q.zone === zn.id && q.cell === this.cell && q.have < q.need);
      if (probe) { act = { kind: 'probe', cell: this.cell }; label = `Wasserprobe nehmen (${this.cell})`; }
      else {
        let best: Poi | null = null, bd = 34;
        for (const poi of zn.pois) {
          if (!SEARCH[poi.kind]) continue;
          const d = Math.hypot(poi.x - ship.x, poi.z - ship.z);
          if (d < bd) { bd = d; best = poi; }
        }
        if (best) {
          const left = (p.searched[best.id] ?? 0) + this.cooldown - Date.now();
          if (left > 0) label = `${best.name}: schon durchsucht · wieder in ${Math.ceil(left / 60000)} min`;
          else { act = { kind: 'search', poi: best }; label = `${best.name} ${SEARCH[best.kind].verb}`; }
        }
      }
    }
    this.action = act;

    // --- laufende Suche
    if (this.busy) {
      const b = this.busy;
      const away = Math.hypot(ship.x - b.x, ship.z - b.z) > (b.a.kind === 'search' ? 45 : 70);
      if (!ship.alive || away || ship.speed > 7) {
        this.busy = null;
        this.hooks.toast('Abgebrochen – für die Suche langsam fahren oder anhalten');
      } else if ((b.t += dt) >= b.dur) {
        this.busy = null;
        this.finish(b.a);
      }
    }
    // Hinweis-Knopf
    const show = !!label;
    if (this.prompt.hidden === show) this.prompt.hidden = !show;
    if (show) {
      const txt = this.busy ? `${this.busy.a.kind === 'probe' ? 'Probe wird genommen' : 'Suche läuft'} …` : label;
      if (this.promptTxt.textContent !== txt) this.promptTxt.textContent = txt;
      this.prompt.classList.toggle('idle', !act && !this.busy);
      this.promptBar.style.width = this.busy ? `${Math.min(100, (this.busy.t / this.busy.dur) * 100)}%` : '0%';
    }

    // --- Flaschenpost treibt heran
    if (!this.bottleAt) {
      if (ship.alive && (this.bottleT -= dt * (ringOf(ship.x, ship.z) > 0 ? 1.6 : 1)) <= 0) {
        this.bottleT = 120 + R() * 120;
        for (let k = 0; k < 20; k++) {
          const a = R() * Math.PI * 2, d = 45 + R() * 55, x = ship.x + Math.sin(a) * d, z = ship.z + Math.cos(a) * d;
          if (this.hm.heightAt(x, z) > -3) continue;
          this.bottleAt = { x, z, life: 150 };
          this.hooks.toast('Da treibt etwas Grünes im Wasser … eine Flaschenpost?');
          this.hooks.sound('chime');
          break;
        }
      }
      this.bottle.visible = false;
    } else {
      const b = this.bottleAt;
      b.life -= dt;
      const d = Math.hypot(b.x - ship.x, b.z - ship.z);
      if (b.life <= 0 || d > 400) { this.bottleAt = null; }
      else if (d < 8 && ship.alive) {
        this.bottleAt = null;
        p.explore.bottles++;
        this.hooks.sound('coin');
        this.hooks.bottle();
      } else {
        // langsam zum Schiff hin, wenn nah (wie Glimmer)
        const reach = Math.max(22, this.magnet + 10);
        if (d < reach) { const v = Math.min(d, dt * 6 * reach / 22); b.x += ((ship.x - b.x) / d) * v; b.z += ((ship.z - b.z) / d) * v; }
        this.bottle.visible = true;
        this.bottle.position.set(b.x, waveHeight(b.x, b.z, t) + 0.15, b.z);
        this.bottle.rotation.set(Math.sin(t * 1.3) * 0.25, t * 0.4, Math.sin(t * 1.7) * 0.15);
        this.beamMat.opacity = 0.25 + 0.15 * Math.sin(t * 3);
      }
    }

    // --- Schatzkisten aus gelösten Rätseln
    const rd = p.riddles.find((r) => r.solved && !r.found && r.zone === zn.id && Math.hypot(r.x - ship.x, r.z - ship.z) < 180) ?? null;
    this.chestRd = rd;
    this.chest.visible = !!rd;
    if (rd) {
      this.chest.position.set(rd.x, waveHeight(rd.x, rd.z, t) - 0.3, rd.z);
      this.chest.rotation.set(Math.sin(t * 0.9) * 0.08, 0.6, Math.sin(t * 1.1) * 0.06);
      if (Math.hypot(rd.x - ship.x, rd.z - ship.z) < 10 && ship.alive) {
        rd.found = true;
        p.explore.treasures++;
        const k = zn.tier.reward * (1 + 0.4 * ringOf(rd.x, rd.z));
        const rare = ZONE_RES[zn.id as keyof typeof ZONE_RES];
        const res: Partial<Record<ResKey, number>> = { schrott: ri(2, 4), salz: ri(1, 3) };
        if (rare) res[rare] = ri(2, 4);
        this.hooks.grant({ gold: Math.round((180 + p.level * 45) * k), xp: this.ep((120 + p.level * 35) * Math.sqrt(k)), glimmer: ri(6, 14), res });
        this.hooks.sound('level');
        this.hooks.treasure(rd);
        if (R() < 0.4) this.hooks.relic?.('treasure', ringOf(rd.x, rd.z));
        this.hooks.save();
      }
    }
  }

  private finish(a: Action) {
    const zn = zone(), p = this.prog;
    if (a.kind === 'probe') {
      this.hooks.quest('probe', { zone: zn.id, cell: a.cell });
      this.hooks.toast(`Probe aus ${a.cell} genommen – zurück zum Kopfgeld-Brett (B), um sie abzugeben`);
      this.hooks.sound('chime');
      this.hooks.save();
      return;
    }
    const poi = a.poi, ring = ringOf(poi.x, poi.z), k = zn.tier.reward * (1 + 0.35 * ring);
    const first = !p.searched[poi.id];
    p.searched[poi.id] = Date.now();
    p.explore.searches++;
    const rare = ZONE_RES[zn.id as keyof typeof ZONE_RES];
    const res: Partial<Record<ResKey, number>> = {};
    let glim = 0;
    switch (poi.kind) {
      case 'wrack': res.schrott = ri(2, 4); if (R() < 0.5) res.salz = ri(1, 2); break;
      case 'turm': case 'ruinen': res.schrott = ri(1, 3); res.kalk = ri(1, 2); break;
      case 'plattform': res.schrott = ri(2, 3); res.schwefel = ri(1, 2); break;
      case 'riff': res.algen = ri(2, 4); res.kalk = ri(1, 3); break;
      case 'kristall': glim = ri(4, 8); break;
      case 'schlot': res.schwefel = ri(3, 6); break;
    }
    if (rare && (ring > 0 || R() < 0.4)) res[rare] = (res[rare] ?? 0) + ri(1, ring + 1);
    const gold = Math.round(ri(30, 70) * k);
    const xp = this.ep((first ? 60 + p.level * 15 : 20 + p.level * 5) * Math.sqrt(k));
    this.hooks.grant({ gold, xp, glimmer: glim, res });
    this.hooks.quest('search', { zone: zn.id, poi: poi.id, cell: cellOf(poi.x, poi.z) });
    this.hooks.toast(`${poi.name} ${first ? '(Erstfund!) ' : ''}durchsucht: +${gold} Gold, +${xp} EP${glim ? `, +${glim} Glimmer` : ''}`);
    this.hooks.sound('coin');
    // Wracks bergen manchmal eine Flaschenpost, manchmal ein Sammelstück
    if (poi.kind === 'wrack' && R() < 0.3) setTimeout(() => this.hooks.bottle(), 900);
    else if (R() < 0.12 + ring * 0.06) this.hooks.relic?.('search', ring);
    this.hooks.save();
  }

  /** Testhilfe: Flaschenpost direkt neben das Schiff */
  dropBottle(x: number, z: number) { this.bottleAt = { x: x + 4, z, life: 60 }; }
}
