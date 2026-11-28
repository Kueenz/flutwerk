// Kampf-Oberfläche: Lebens- und Erfahrungsbalken, Zielrahmen, Waffenleiste, Namensschilder, Schadenszahlen.
import * as THREE from 'three';
import { Combat } from '../combat/combat';
import { Enemy } from '../combat/units';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export class Hud {
  private plates = new Map<number, { el: HTMLElement; bar: HTMLElement }>();
  private platesLayer: HTMLElement;
  private v = new THREE.Vector3();
  private els = {
    lvl: $('lvl'), hpBar: $('hpBar'), hpT: $('hpT'), xpBar: $('xpBar'),
    tframe: $('tframe'), tName: $('tName'), tLvl: $('tLvl'), tHp: $('tHp'), tHpT: $('tHpT'),
    relPort: $('relPort'), relStar: $('relStar'), sidePort: $('sidePort'), sideStar: $('sideStar'),
    slotIron: $('slotIron'), slotFire: $('slotFire'), fireN: $('fireN'), slotHarp: $('slotHarp'), slotRep: $('slotRep'),
    goldN: $('goldN'), dead: $('dead'), hud: $('hud'),
  };

  constructor() {
    this.platesLayer = $('plates');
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
    e.hpT.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    e.xpBar.style.width = `${(c.xp / c.xpNext) * 100}%`;
    e.goldN.textContent = String(c.gold);

    // Zielrahmen
    const t = c.target;
    e.tframe.hidden = !t;
    if (t) {
      e.tName.textContent = t.name;
      e.tLvl.textContent = String(t.level);
      e.tHp.style.width = `${Math.max(0, t.hp / t.maxHp) * 100}%`;
      e.tHpT.textContent = `${Math.max(0, Math.ceil(t.hp))} / ${t.maxHp}`;
    }

    // Breitseiten: Nachladen und ob das Ziel im Feuerbereich liegt
    const aim = t ? p.broadside.aim(p.ship, t.x, t.z) : null;
    for (const [side, bar, box] of [[1, e.relPort, e.sidePort], [-1, e.relStar, e.sideStar]] as [number, HTMLElement, HTMLElement][]) {
      bar.style.width = `${p.broadside.progress(side) * 100}%`;
      box.classList.toggle('ready', p.broadside.ready(side));
      box.classList.toggle('active', !!aim && aim.side === side && aim.inArc && aim.inRange);
    }
    e.slotIron.classList.toggle('on', c.ammo === 'iron');
    e.slotFire.classList.toggle('on', c.ammo === 'fire');
    e.slotFire.classList.toggle('empty', c.fireAmmo <= 0);
    e.fireN.textContent = String(c.fireAmmo);
    e.slotHarp.style.setProperty('--cd', String(c.harpoonCd / c.harpoonTime));
    e.slotRep.style.setProperty('--cd', String(c.repairCd / c.repairTime));
    e.slotHarp.classList.toggle('cooling', c.harpoonCd > 0);
    e.slotRep.classList.toggle('cooling', c.repairCd > 0);

    // Namensschilder über Gegnern
    for (const en of c.enemies) this.plate(en, c, camera);
  }

  private plate(en: Enemy, c: Combat, camera: THREE.Camera) {
    let pl = this.plates.get(en.id);
    if (!pl) {
      const el = document.createElement('div');
      el.className = `plate plate-${en.kind}`;
      el.innerHTML = `<span class="pl-n"><b>${en.level}</b> ${en.name}</span><span class="pl-bar"><i></i></span>`;
      this.platesLayer.appendChild(el);
      pl = { el, bar: el.querySelector('i') as HTMLElement };
      this.plates.set(en.id, pl);
    }
    const p = c.player;
    const d = Math.hypot(en.x - p.x, en.z - p.z);
    const show = en.alive && (en === c.target || en.aggro || en.hp < en.maxHp || d < 50);
    if (!show) { pl.el.hidden = true; return; }
    this.v.set(en.x, en.kind === 'raider' ? 12.5 : en.kind === 'jelly' ? 4 : 3.6, en.z).project(camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { pl.el.hidden = true; return; }
    pl.el.hidden = false;
    pl.el.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * innerWidth}px, ${(-this.v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    pl.bar.style.width = `${Math.max(0, en.hp / en.maxHp) * 100}%`;
    pl.el.classList.toggle('targeted', en === c.target);
    pl.el.classList.toggle('aggro', en.aggro);
  }
}
