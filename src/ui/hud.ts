// Kampf-Oberfläche: Lebens- und Erfahrungsbalken, Zielrahmen, Waffenleiste, Namensschilder, Schadenszahlen.
import { big } from '../shared/num';
import * as THREE from 'three';
import { Combat } from '../combat/combat';
import { Enemy } from '../combat/units';
import { AMMO_DEFS, AMMO_ORDER, AmmoKey, BOMB_DEFS, MORTAR_LEVEL, bombCd } from '../game/progress';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export class Hud {
  private plates = new Map<number, { el: HTMLElement; bar: HTMLElement; name: string }>();
  private platesLayer: HTMLElement;
  private v = new THREE.Vector3();
  private els = {
    lvl: $('lvl'), hpBar: $('hpBar'), hpT: $('hpT'), xpBar: $('xpBar'),
    tframe: $('tframe'), tName: $('tName'), tLvl: $('tLvl'), tHp: $('tHp'), tHpT: $('tHpT'),
    relPort: $('relPort'), relStar: $('relStar'), sidePort: $('sidePort'), sideStar: $('sideStar'),
    ammoSlots: $('ammoSlots'), slotHarp: $('slotHarp'), slotRep: $('slotRep'), slotBomb: $('slotBomb'), bombIco: $('bombIco'), bombCnt: $('bombCnt'),
    goldN: $('goldN'), dead: $('dead'), hud: $('hud'),
  };

  private ammoKey = '';
  private low = false;
  private shMax = -1;
  private ammoBtns = new Map<AmmoKey, { el: HTMLElement; cnt: HTMLElement }>();
  onAmmo?: (k: AmmoKey) => void;

  constructor() {
    this.platesLayer = $('plates');
  }

  /** Munitionsplätze nach Forschungsstand aufbauen */
  private buildAmmo(c: Combat) {
    const list = AMMO_ORDER.filter((k) => c.prog.research[k]);
    const key = list.join(',');
    if (key === this.ammoKey) return;
    this.ammoKey = key;
    const box = this.els.ammoSlots;
    box.innerHTML = '';
    this.ammoBtns.clear();
    list.forEach((k, i) => {
      const d = AMMO_DEFS[k];
      const b = document.createElement('button');
      b.className = 'slot';
      b.title = `${d.name} (${i + 1}): ${d.effect}`;
      b.innerHTML = `<span class="ico ammo ammo-${k}"></span><b>${AMMO_ORDER.indexOf(k) + 1}</b><span class="cnt"></span>`;
      b.addEventListener('click', () => this.onAmmo?.(k));
      box.appendChild(b);
      this.ammoBtns.set(k, { el: b, cnt: b.querySelector('.cnt') as HTMLElement });
    });
  }

  /** schwebende Zahl über einem Weltpunkt */
  number(camera: THREE.Camera, x: number, y: number, z: number, text: string, kind: string) {
    this.v.set(x, y, z).project(camera);
    if (this.v.z > 1) return;
    const el = document.createElement('div');
    el.className = `float-pop fp-${kind}`;
    el.textContent = text;
    el.style.left = `${(this.v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 24}px`;
    el.style.top = `${(-this.v.y * 0.5 + 0.5) * innerHeight}px`;
    this.els.hud.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  setDead(dead: boolean) { this.els.dead.hidden = !dead; }

  update(c: Combat, camera: THREE.Camera) {
    const p = c.player, e = this.els;
    e.lvl.textContent = String(p.level);
    const hpK = Math.max(0, p.hp / p.maxHp);
    e.hpBar.style.width = `${hpK * 100}%`;
    e.hpBar.classList.toggle('low', hpK < 0.35);
    const sh = c.stats.shield;
    if (sh !== this.shMax) { this.shMax = sh; $('shRow').hidden = !sh; }
    if (sh) { $('shBar').style.width = `${(c.shield / sh) * 100}%`; $('shRow').classList.toggle('empty', c.shield <= 0); }
    const low = p.alive && hpK < 0.3;
    if (low !== this.low) { this.low = low; $('hurtFx').classList.toggle('low', low); if (low) $('hurtFx').classList.remove('hit'); }
    e.hpT.textContent = `${big(Math.ceil(p.hp))} / ${big(p.maxHp)}`;
    e.xpBar.style.width = `${(c.xp / c.xpNext) * 100}%`;
    e.goldN.textContent = big(c.gold);

    // Zielrahmen
    const t = c.target;
    e.tframe.hidden = !t;
    if (t) {
      e.tName.textContent = t.name;
      e.tframe.classList.toggle('elite', !!(t as Enemy).elite);
      e.tframe.classList.toggle('ghost', !!(t as Enemy).ghost);
      e.tframe.classList.toggle('boss', !!(t as Enemy).boss);
      e.tLvl.textContent = String(t.level);
      e.tHp.style.width = `${Math.max(0, t.hp / t.maxHp) * 100}%`;
      e.tHpT.textContent = `${big(Math.max(0, Math.ceil(t.hp)))} / ${big(t.maxHp)}`;
    }

    // Breitseiten: Nachladen und ob das Ziel im Feuerbereich liegt
    const aim = t ? p.broadside.aim(p.ship, t.x, t.z) : null;
    for (const [side, bar, box] of [[1, e.relPort, e.sidePort], [-1, e.relStar, e.sideStar]] as [number, HTMLElement, HTMLElement][]) {
      bar.style.width = `${p.broadside.progress(side) * 100}%`;
      box.classList.toggle('ready', p.broadside.ready(side));
      box.classList.toggle('active', !!aim && aim.side === side && aim.inArc && aim.inRange);
    }
    this.buildAmmo(c);
    for (const [k, b] of this.ammoBtns) {
      b.el.classList.toggle('on', c.ammo === k);
      const n = c.prog.ammo[k];
      b.el.classList.toggle('empty', k !== 'iron' && n <= 0);
      b.cnt.textContent = k === 'iron' ? '∞' : String(n);
    }
    e.slotHarp.style.setProperty('--cd', String(c.harpoonCd / c.harpoonTime));
    e.slotRep.style.setProperty('--cd', String(c.repairCd / c.repairTime));
    e.slotHarp.classList.toggle('cooling', c.harpoonCd > 0);
    // Mörser
    const mortar = c.prog.level >= MORTAR_LEVEL;
    if (e.slotBomb.hidden === mortar) e.slotBomb.hidden = !mortar;
    if (mortar) {
      const bk = c.prog.bomb, cls = `ico bombico bomb-${bk}`;
      if (e.bombIco.className !== cls) { e.bombIco.className = cls; e.slotBomb.title = `${BOMB_DEFS[bk].name} (G): ${BOMB_DEFS[bk].effect} · 7–0 wählt die Bombe`; }
      e.bombCnt.textContent = String(c.prog.bombs[bk]);
      e.slotBomb.classList.toggle('empty', c.prog.bombs[bk] <= 0);
      e.slotBomb.style.setProperty('--cd', String(c.bombCdT / bombCd(c.prog)));
    }
    e.slotRep.classList.toggle('cooling', c.repairCd > 0);

    // Boss-Balken oben in der Mitte
    const boss = c.enemies.find((x) => x.boss && x.alive && (x.aggro || x === c.target) && Math.hypot(x.x - p.x, x.z - p.z) < 140);
    const bb = $('bossBar');
    if (!!boss !== !bb.hidden) bb.hidden = !boss;
    if (boss) {
      const nm = `${boss.level}|${boss.name}`;
      if (nm !== this.bossNm) { this.bossNm = nm; $('bossName').textContent = boss.name; $('bossLv').textContent = `Stufe ${boss.level}`; }
      $('bossHp').style.width = `${Math.max(0, boss.hp / boss.maxHp) * 100}%`;
      $('bossHpT').textContent = `${big(Math.max(0, Math.ceil(boss.hp)))} / ${big(boss.maxHp)}`;
    }

    // Namensschilder über Gegnern (Schilder verschwundener Gegner entfernen)
    for (const en of c.enemies) this.plate(en, c, camera, en === boss && en.kind === 'kraken');
    if (this.plates.size > c.enemies.length) {
      const ids = new Set(c.enemies.map((x) => x.id));
      for (const [id, pl] of this.plates) if (!ids.has(id)) { pl.el.remove(); this.plates.delete(id); }
    }
  }

  private bossNm = '';
  /** named = steht schon im Boss-Balken, kein Schild mitten im Gesicht */
  private plate(en: Enemy, c: Combat, camera: THREE.Camera, named = false) {
    let pl = this.plates.get(en.id);
    if (!pl) {
      const el = document.createElement('div');
      el.className = `plate plate-${en.kind}`;
      el.innerHTML = `<span class="pl-warn">!</span><span class="pl-n"></span><span class="pl-bar"><i></i></span>`;
      this.platesLayer.appendChild(el);
      pl = { el, bar: el.querySelector('i') as HTMLElement, name: '' };
      this.plates.set(en.id, pl);
    }
    const nm = `${en.level}|${en.name}`;
    if (pl.name !== nm) {
      pl.name = nm;
      (pl.el.querySelector('.pl-n') as HTMLElement).innerHTML = `<b>${en.level}</b> ${en.name}`;
      pl.el.classList.toggle('elite', en.elite);
      pl.el.classList.toggle('ghost', en.ghost);
      pl.el.classList.toggle('boss', en.boss);
    }
    const p = c.player;
    const d = Math.hypot(en.x - p.x, en.z - p.z);
    const show = en.alive && !named && (en === c.target || en.aggro || en.hp < en.maxHp || d < 50);
    if (!show) { pl.el.hidden = true; return; }
    this.v.set(en.x, en.kind === 'raider' ? 12.5 : en.kind === 'jelly' ? 4 : en.kind === 'kraken' ? 22 : 3.6, en.z).project(camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { pl.el.hidden = true; return; }
    pl.el.hidden = false;
    pl.el.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * innerWidth}px, ${(-this.v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    pl.bar.style.width = `${Math.max(0, en.hp / en.maxHp) * 100}%`;
    pl.el.classList.toggle('targeted', en === c.target);
    pl.el.classList.toggle('aggro', en.aggro);
    pl.el.classList.toggle('warn', en.warn > 0);
  }
}
