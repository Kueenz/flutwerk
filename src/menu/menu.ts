// Logbuch der Flutwerk: Kapitän, Laderaum, Werft, Waffenkammer, Labor, Crew, Gilde, Bestiarium, Seekarte.
import './menu.css';
import {
  Progress, RES, ResKey, AMMO_DEFS, AMMO_ORDER, AmmoKey, UPGRADES, UpKey, SHIPS, SHIP_ORDER, ShipKey, SAILS, CREW, TALENTS, GUILDS, Sym,
  Cost, upgradeCost, researchCost, have, pay, craftBatch, crewSlots, talentPoints, computeStats, xpNext, bestiaryTier, saveProgress,
} from '../game/progress';
import { iconGold, iconGlimmer, iconRes, iconAmmo, iconTrophy, iconUp, portrait, crest, shipProfile, monster, worldChart, ZoneInfo } from './art';

export interface MenuDeps {
  prog: Progress;
  glimmer: { get(): number; set(n: number): void };
  inHarbor(): boolean;
  goHarbor(): void;
  applied(): void;
  sound(name: string): void;
  toast(t: string): void;
  onOpenChange(open: boolean): void;
}

type Tab = 'kapitaen' | 'laderaum' | 'werft' | 'waffen' | 'labor' | 'crew' | 'gilde' | 'bestiarium' | 'karte';
const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'kapitaen', name: 'Kapitän', icon: '<path d="M4 15 Q12 6 20 15 Z" /><path d="M3 15 H21" /><circle cx="12" cy="11" r="1.6" />' },
  { id: 'laderaum', name: 'Laderaum', icon: '<rect x="4" y="8" width="16" height="12" rx="1.5"/><path d="M4 12 H20 M10 8 V12 M14 8 V12"/>' },
  { id: 'werft', name: 'Werft', icon: '<path d="M3 15 H21 L18 20 H6 Z"/><path d="M12 15 V3 M12 4 Q18 8 12 13"/>' },
  { id: 'waffen', name: 'Waffenkammer', icon: '<rect x="4" y="10" width="13" height="5" rx="2.5"/><circle cx="8" cy="18" r="2.2"/><path d="M17 12.5 H21"/>' },
  { id: 'labor', name: 'Labor', icon: '<path d="M9 3 H15 M10 3 V9 L5 19 Q5 21 7 21 H17 Q19 21 19 19 L14 9 V3"/><path d="M7.5 15 H16.5"/>' },
  { id: 'crew', name: 'Crew', icon: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20 Q8 13 14 20 M10 20 Q16 13 22 20"/>' },
  { id: 'gilde', name: 'Gilde', icon: '<path d="M5 4 H19 V11 Q19 18 12 21 Q5 18 5 11 Z"/><path d="M9 11 L12 8 L15 11 L12 14 Z"/>' },
  { id: 'bestiarium', name: 'Bestiarium', icon: '<path d="M4 5 Q8 3 12 5 Q16 3 20 5 V19 Q16 17 12 19 Q8 17 4 19 Z"/><path d="M12 5 V19"/>' },
  { id: 'karte', name: 'Seekarte', icon: '<path d="M3 6 L9 4 L15 6 L21 4 V18 L15 20 L9 18 L3 20 Z"/><path d="M9 4 V18 M15 6 V20"/>' },
];

const RES_ORDER: ResKey[] = ['schwefel', 'kalk', 'salz', 'schrott', 'algen'];
const TROPHIES: Record<string, { name: string; desc: string }> = {
  aalzahn: { name: 'Aalzahn', desc: 'Ein gebogener Fangzahn eines Schlammaals. Sammler in Ankerstadt zahlen gut dafür – später.' },
  quallenkern: { name: 'Quallenkern', desc: 'Pulsiert noch leise. Enthält Luciferin, den Stoff, der Quallen leuchten lässt.' },
  plundererflagge: { name: 'Plündererflagge', desc: 'Schwarzes Tuch, rote Sägezähne. Beweis eines gewonnenen Gefechts.' },
};
const BEASTS = [
  { kind: 'jelly', name: 'Leuchtqualle', level: 1, zone: 'Startbucht, Leuchtalgen-Meer',
    t1: 'Treibt an der Oberfläche und hält Abstand. Spuckt Nesselkugeln, die man durch Wenden ausweichen kann.',
    t2: 'Schwach gegen Kalkkugeln und Harpunen – der Schirm platzt leicht.',
    t3: 'Leuchtet durch Biolumineszenz: Das Enzym Luciferase oxidiert Luciferin, die Energie wird als Licht frei statt als Wärme.' },
  { kind: 'serpent', name: 'Schlammaal', level: 2, zone: 'Brackwasser-Delta',
    t1: 'Zieht mit Buckeln durchs Wasser, jagt Schiffe und schiesst auf kurze Distanz plötzlich vor.',
    t2: 'Harpune hält ihn fest und unterbricht den Sprint. Kalk wirkt fast doppelt.',
    t3: 'Seine Schuppen sind aus Calciumcarbonat (CaCO₃) – gebrannt ergeben sie Kalk für das Labor.' },
  { kind: 'raider', name: 'Plünderer', level: 3, zone: 'Ruinen, offene See',
    t1: 'Schrottschiffe mit rostroten Segeln. Umkreisen ihr Ziel und zeigen ihm die Breitseite.',
    t2: 'Säurekugeln machen ihre Panzerbleche mürbe. Wer eng wendet, weicht ihren Salven aus.',
    t3: 'Ihre Segel sind mit Eisenoxid (Rost, Fe₂O₃) gefärbt – billig, wetterfest und weithin sichtbar.' },
];
const LOCKED_BEASTS = [
  { kind: 'crab', name: 'Rostkrebs', zone: 'Rostsee · ab Stufe 6' },
  { kind: 'worm', name: 'Säurewurm', zone: 'Schwefelgraben · ab Stufe 10' },
  { kind: 'kraken', name: 'Mutter der Tiefe', zone: 'Der Abgrund · Weltboss' },
];
const ZONES: (ZoneInfo & { pvp: string; foes: string; chem: string })[] = [
  { id: 'anker', name: 'Ankerstadt', x: 170, y: 250, r: 55, color: '#3fb7b0', danger: 'Sicher', level: 1, open: true, pvp: 'Kein PvP', foes: 'Händler, Werft, Labor', chem: '–' },
  { id: 'delta', name: 'Startbucht', x: 320, y: 200, r: 75, color: '#62b07a', danger: 'Niedrig', level: 1, open: true, pvp: 'Neulingsschutz bis Stufe 10', foes: 'Leuchtquallen, Schlammaale, Plünderer', chem: 'Brackwasser: Salz trifft Süss' },
  { id: 'leucht', name: 'Leuchtalgen-Meer', x: 470, y: 120, r: 70, color: '#4a7aff', danger: 'Mittel', level: 4, open: false, pvp: 'Offen', foes: 'Quallenschwärme, Glimmer-Schwärme', chem: 'Biolumineszenz' },
  { id: 'rost', name: 'Rostsee', x: 560, y: 290, r: 70, color: '#c2562f', danger: 'Mittel bis hoch', level: 6, open: false, pvp: 'Offen', foes: 'Rostkrebse, alte Drohnen', chem: 'Eisenoxid, Korrosion' },
  { id: 'schwefel', name: 'Schwefelgraben', x: 420, y: 390, r: 60, color: '#e0b02a', danger: 'Hoch · gesetzlos', level: 10, open: false, pvp: 'Offen, kein Schutz', foes: 'Säurewürmer, Kraken', chem: 'Säure, pH-Wert' },
  { id: 'abgrund', name: 'Der Abgrund', x: 660, y: 140, r: 58, color: '#5a2a8a', danger: 'Endgame', level: 15, open: false, pvp: 'Offen, kein Schutz', foes: 'Bosse, Tiefseewesen', chem: 'Druck, Kälte, Dunkelheit' },
];
const MEMBERS = [['Kapitänin Rhea', 'Admiralin', 1], ['Torge Salzbart', 'Offizier', 1], ['Mila Funkenflug', 'Offizierin', 0], ['Jasper Dunst', 'Matrose', 1], ['Ylva Tang', 'Matrosin', 0], ['Okko Wellenreiter', 'Matrose', 1], ['Nele Kompass', 'Rekrutin', 0]] as const;
const CHAT = [['Torge Salzbart', 'Konvoi um 20 Uhr ab Ankerstadt – wer kommt mit?'], ['Mila Funkenflug', 'Hab 3 Säurekugeln übrig, falls wer gegen Plünderer will.'], ['Kapitänin Rhea', 'Willkommen an Bord! Der Gildenauftrag läuft diese Woche.'], ['Jasper Dunst', 'Im Delta treiben grad zwei Blauglimmer, schnell sein!']] as const;
const SYMS: Sym[] = ['anchor', 'wave', 'flame', 'star', 'gear', 'harpoons', 'kraken', 'compass'];
const COLORS = ['#1f8a87', '#2a3a66', '#7a2a1a', '#2a1e1c', '#6b4a2e', '#3a5a2a', '#5a2a6a', '#a8742a'];
const COLORS2 = ['#e8fbf6', '#e8c878', '#d9573c', '#f2c230', '#9fe4ff', '#ffffff'];

const fmt = (n: number) => n.toLocaleString('de-CH');

export class Menu {
  private root: HTMLElement;
  private body: HTMLElement;
  private tab: Tab = 'kapitaen';
  private sel: string | null = null;
  private guildDraft = { name: '', tag: '', color: COLORS[0], color2: COLORS2[0], symbol: 'anchor' as Sym };
  isOpen = false;

  constructor(private d: MenuDeps) {
    this.root = document.createElement('div');
    this.root.className = 'menu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Logbuch');
    this.root.innerHTML = `
      <div class="m-backdrop" data-act="close"></div>
      <div class="m-frame">
        <header class="m-head">
          <div class="m-title"><span class="m-crest" id="mCrest"></span><div><h2>Logbuch der Flutwerk</h2><p id="mWhere"></p></div></div>
          <div class="m-purse" id="mPurse"></div>
          <button class="m-close" data-act="close" aria-label="Logbuch schliessen" title="Schliessen (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6 L18 18 M18 6 L6 18"/></svg></button>
        </header>
        <nav class="m-tabs" id="mTabs">${TABS.map((t) => `<button class="m-tab" data-act="tab" data-k="${t.id}"><svg viewBox="0 0 24 24">${t.icon}</svg><span>${t.name}</span></button>`).join('')}</nav>
        <main class="m-body" id="mBody"></main>
      </div>`;
    document.getElementById('app')!.appendChild(this.root);
    this.body = this.root.querySelector('#mBody') as HTMLElement;
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
  }

  toggle(tab?: Tab) { if (this.isOpen && (!tab || tab === this.tab)) this.close(); else this.open(tab); }
  open(tab?: Tab) {
    if (tab) this.tab = tab;
    this.isOpen = true;
    this.root.hidden = false;
    this.render();
    this.d.onOpenChange(true);
    requestAnimationFrame(() => this.root.classList.add('in'));
  }
  close() {
    this.isOpen = false;
    this.root.classList.remove('in');
    setTimeout(() => { if (!this.isOpen) this.root.hidden = true; }, 220);
    saveProgress(this.d.prog);
    this.d.onOpenChange(false);
  }

  // ------------------------------------------------------------------ Hilfen
  private get p() { return this.d.prog; }
  private gl() { return this.d.glimmer.get(); }
  private can(c: Cost) { return have(this.p, this.gl(), c); }
  private spend(c: Cost) { const g = pay(this.p, c); if (g) this.d.glimmer.set(this.gl() - g); }
  private costChips(c: Cost) {
    return `<span class="chips">${Object.entries(c).filter(([, n]) => n).map(([k, n]) => {
      const own = k === 'gold' ? this.p.gold : k === 'glimmer' ? this.gl() : this.p.res[k as ResKey];
      const icon = k === 'gold' ? iconGold() : k === 'glimmer' ? iconGlimmer() : iconRes(k);
      return `<span class="cchip ${own >= (n as number) ? '' : 'short'}" title="${k === 'gold' ? 'Gold' : k === 'glimmer' ? 'Glimmer' : RES[k as ResKey].name}: ${fmt(own)} vorhanden">${icon}${fmt(n as number)}</span>`;
    }).join('')}</span>`;
  }
  private harborLock() { return this.d.inHarbor() ? '' : 'disabled title="Nur im Hafen von Ankerstadt"'; }
  private done(msg: string) {
    this.d.sound('level');
    saveProgress(this.p);
    this.d.applied();
    this.render();
    this.d.toast(msg);
    const b = this.body.querySelector('.flash-target');
    b?.classList.add('flash');
  }

  // ------------------------------------------------------------------ Ereignisse
  private onClick(e: Event) {
    const el = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const act = el.dataset.act!, k = el.dataset.k ?? '';
    const p = this.p;
    switch (act) {
      case 'close': this.close(); return;
      case 'tab': this.tab = k as Tab; this.sel = null; this.render(); this.body.scrollTop = 0; return;
      case 'harbor': this.close(); this.d.goHarbor(); return;
      case 'item': this.sel = k; this.render(); return;
      case 'up': {
        const key = k as UpKey, lvl = p.up[key], c = upgradeCost(key, lvl);
        if (lvl >= UPGRADES[key].max || !this.can(c)) return;
        this.spend(c); p.up[key]++;
        this.done(`${UPGRADES[key].name} auf Stufe ${p.up[key]} ausgebaut`);
        return;
      }
      case 'research': {
        const key = k as AmmoKey, c = researchCost(p, key);
        if (!this.can(c)) return;
        this.spend(c); p.research[key] = true; p.ammo[key] += craftBatch(p, key);
        this.done(`${AMMO_DEFS[key].name} erforscht – die erste Charge liegt bereit`);
        return;
      }
      case 'craft': {
        const key = k as AmmoKey, c = AMMO_DEFS[key].recipe;
        if (!this.can(c)) return;
        this.spend(c); const n = craftBatch(p, key); p.ammo[key] += n; p.stats.crafted += n;
        this.done(`${n} ${AMMO_DEFS[key].name}n hergestellt`);
        return;
      }
      case 'buyship': {
        const key = k as ShipKey, c = SHIPS[key].cost;
        if (!this.can(c) || p.level < SHIPS[key].level) return;
        this.spend(c); p.ships.push(key); p.ship = key;
        if (p.crew.length > crewSlots(p)) p.crew.length = crewSlots(p);
        this.done(`Die ${SHIPS[key].name} gehört dir – sie liegt seeklar am Steg`);
        return;
      }
      case 'useship': p.ship = k as ShipKey; if (p.crew.length > crewSlots(p)) p.crew.length = crewSlots(p); this.done(`Du segelst jetzt die ${SHIPS[k as ShipKey].name}`); return;
      case 'buysail': {
        const c = SAILS[k].cost;
        if (!this.can(c)) return;
        this.spend(c); p.sails.push(k); p.sail = k;
        this.done(`Neue Segel: ${SAILS[k].name}`);
        return;
      }
      case 'usesail': p.sail = k; this.done(`Segel gewechselt: ${SAILS[k].name}`); return;
      case 'hire': {
        const c = CREW.find((x) => x.id === k)!;
        if (p.crew.length >= crewSlots(p) || p.gold < c.cost) return;
        p.gold -= c.cost; p.crew.push(k);
        this.done(`${c.name} heuert an: «${c.quote}»`);
        return;
      }
      case 'dismiss': p.crew = p.crew.filter((x) => x !== k); this.done('Abschied am Steg – man sieht sich in der Kneipe'); return;
      case 'talent': {
        const t = TALENTS.find((x) => x.id === k)!;
        const tree = TALENTS.filter((x) => x.tree === t.tree);
        const idx = tree.indexOf(t);
        if (talentPoints(p) <= 0 || p.talents.includes(k) || (idx > 0 && !p.talents.includes(tree[idx - 1].id))) return;
        p.talents.push(k);
        this.done(`Talent gelernt: ${t.name}`);
        return;
      }
      case 'join': {
        const g = GUILDS.find((x) => x.id === k)!;
        if (p.level < g.minLevel) return;
        p.guild = k; p.gq = 0;
        this.done(`Willkommen in der ${g.name} [${g.tag}]`);
        return;
      }
      case 'leave': p.guild = null; p.gq = 0; this.done('Du hast die Gilde verlassen'); return;
      case 'gcolor': this.guildDraft.color = k; this.render(); return;
      case 'gcolor2': this.guildDraft.color2 = k; this.render(); return;
      case 'gsym': this.guildDraft.symbol = k as Sym; this.render(); return;
      case 'gcreate': {
        const dr = this.guildDraft;
        if (dr.name.trim().length < 3 || dr.tag.trim().length < 2 || p.gold < 1000) { this.d.toast('Name (mind. 3 Zeichen), Kürzel (2–4) und 1000 Gold nötig'); return; }
        p.gold -= 1000;
        p.ownGuild = { name: dr.name.trim(), tag: dr.tag.trim().toUpperCase().slice(0, 4), color: dr.color, color2: dr.color2, symbol: dr.symbol };
        p.guild = 'own'; p.gq = 0;
        this.done(`Gilde «${p.ownGuild.name}» gegründet!`);
        return;
      }
    }
  }
  private onInput(e: Event) {
    const t = e.target as HTMLInputElement;
    if (t.id === 'gName') this.guildDraft.name = t.value;
    if (t.id === 'gTag') this.guildDraft.tag = t.value;
    const prev = this.root.querySelector('#gPreview');
    if (prev) prev.innerHTML = this.ownCrestPreview();
  }

  // ------------------------------------------------------------------ Darstellung
  render() {
    const p = this.p;
    const g = this.guildInfo();
    (this.root.querySelector('#mCrest') as HTMLElement).innerHTML = g ? crest(g.color, g.color2, g.symbol, true) : crest('#1f8a87', '#f4ead2', 'wave', true);
    (this.root.querySelector('#mWhere') as HTMLElement).innerHTML = this.d.inHarbor()
      ? '<span class="dot ok"></span>Im Hafen von Ankerstadt – Werft, Labor und Kneipe sind offen'
      : '<span class="dot sea"></span>Auf See – Ausbauen und Anheuern nur im Hafen';
    (this.root.querySelector('#mPurse') as HTMLElement).innerHTML =
      `<span class="purse-i" title="Gold">${iconGold()}<b>${fmt(p.gold)}</b></span><span class="purse-i" title="Glimmer">${iconGlimmer()}<b>${fmt(this.gl())}</b></span>`;
    this.root.querySelectorAll('.m-tab').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.k === this.tab));
    const view = { kapitaen: () => this.vKapitaen(), laderaum: () => this.vLaderaum(), werft: () => this.vWerft(), waffen: () => this.vWaffen(), labor: () => this.vLabor(),
      crew: () => this.vCrew(), gilde: () => this.vGilde(), bestiarium: () => this.vBestiarium(), karte: () => this.vKarte() }[this.tab];
    const harborBanner = !this.d.inHarbor() && ['werft', 'waffen', 'labor', 'crew'].includes(this.tab)
      ? `<div class="banner sea"><span>Du bist auf See. Ausbauen, Forschen, Herstellen und Anheuern geht nur im Hafen von Ankerstadt.</span><button class="btn-brass" data-act="harbor">Kurs auf Ankerstadt</button></div>` : '';
    this.body.innerHTML = `<div class="m-view">${harborBanner}${view()}</div>`;
  }

  private guildInfo(): { name: string; tag: string; color: string; color2: string; symbol: Sym } | null {
    const p = this.p;
    if (!p.guild) return null;
    if (p.guild === 'own' && p.ownGuild) return p.ownGuild;
    return GUILDS.find((x) => x.id === p.guild) ?? null;
  }

  private head(title: string, lead: string) { return `<div class="v-head"><h3>${title}</h3><p>${lead}</p></div>`; }

  // --- Kapitän ---------------------------------------------------------------
  private vKapitaen() {
    const p = this.p, st = computeStats(p), ship = SHIPS[p.ship];
    const need = xpNext(p.level), k = p.xp / need;
    const C = 2 * Math.PI * 52;
    const g = this.guildInfo();
    const kills = p.kills.jelly + p.kills.serpent + p.kills.raider;
    const acc = p.stats.shotsFired ? Math.round((p.stats.hits / p.stats.shotsFired) * 100) : 0;
    const bar = (label: string, val: string, frac: number, hint: string) =>
      `<div class="stat"><div class="stat-t"><span>${label}</span><b>${val}</b></div><div class="stat-b"><i style="width:${Math.min(100, frac * 100)}%"></i></div><small>${hint}</small></div>`;
    const trees = ['Kanonier', 'Harpunier', 'Navigator', 'Chemiker'] as const;
    const pts = talentPoints(p);
    return `
      <section class="hero">
        <div class="hero-ship card">
          <div class="hero-sky"></div>
          ${shipProfile(p.ship, SAILS[p.sail])}
          <div class="hero-cap">
            <span class="kicker">${ship.name} · ${ship.role}</span>
            <h3>Flutwerk ${g ? `<span class="gtag">[${g.tag}]</span>` : ''}</h3>
          </div>
        </div>
        <div class="hero-lvl card">
          <svg class="ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - k)}"/></svg>
          <div class="lvl-n"><small>Stufe</small><b>${p.level}</b></div>
          <p class="lvl-xp">${fmt(p.xp)} / ${fmt(need)} EP</p>
          <p class="lvl-pts ${pts ? 'has' : ''}">${pts ? `${pts} Talentpunkt${pts > 1 ? 'e' : ''} frei` : 'Talentpunkte gibt es mit jeder Stufe'}</p>
        </div>
      </section>
      <section class="grid stats-grid">
        ${bar('Rumpf', fmt(st.maxHp), st.maxHp / 3500, 'Lebenspunkte des Schiffs')}
        ${bar('Panzerung', `${Math.round(st.armor * 100)} %`, st.armor / 0.55, 'Weniger Schaden pro Treffer')}
        ${bar('Tempo', `${st.speed.toFixed(1)} kn`, st.speed / 26, 'Höchstgeschwindigkeit')}
        ${bar('Feuerkraft', `×${st.dmgMul.toFixed(2)}`, st.dmgMul / 3, 'Schaden der Breitseite')}
        ${bar('Nachladen', `${st.reload.toFixed(1)} s`, (3.2 - st.reload) / 1.6, 'Zeit pro Breitseite')}
        ${bar('Reichweite', `${st.range} m`, st.range / 64, 'Wie weit die Kanonen tragen')}
      </section>
      <section class="grid records">
        <div class="rec card"><b>${fmt(kills)}</b><span>Gegner besiegt</span></div>
        <div class="rec card"><b>${fmt(p.stats.goldEarned)}</b><span>Gold erbeutet</span></div>
        <div class="rec card"><b>${acc} %</b><span>Trefferquote</span></div>
        <div class="rec card"><b>${fmt(p.stats.crafted)}</b><span>Kugeln hergestellt</span></div>
        <div class="rec card"><b>${fmt(p.stats.sunk)}</b><span>Mal gesunken</span></div>
      </section>
      ${this.head('Talente', 'Jede Stufe bringt einen Punkt. Innerhalb eines Pfads lernst du von oben nach unten.')}
      <section class="talents">
        ${trees.map((tree) => `<div class="tree card"><h4>${tree}</h4>${TALENTS.filter((t) => t.tree === tree).map((t, i, arr) => {
          const has = p.talents.includes(t.id);
          const open = !has && pts > 0 && (i === 0 || p.talents.includes(arr[i - 1].id));
          return `<button class="tal ${has ? 'has' : open ? 'open' : ''}" data-act="talent" data-k="${t.id}" ${open ? '' : 'disabled'}><span class="tal-dot">${has ? '✓' : i + 1}</span><span><b>${t.name}</b><small>${t.desc}</small></span></button>`;
        }).join('<span class="tal-line"></span>')}</div>`).join('')}
      </section>`;
  }

  // --- Laderaum --------------------------------------------------------------
  private vLaderaum() {
    const p = this.p;
    type It = { k: string; name: string; n: string; icon: string; desc: string; from: string; use: string; dim?: boolean };
    const uses = (r: ResKey) => {
      const u: string[] = [];
      for (const [k, d] of Object.entries(UPGRADES)) if ((d.res as Cost)[r]) u.push(d.name);
      for (const k of AMMO_ORDER) if ((AMMO_DEFS[k].recipe as Cost)[r]) u.push(AMMO_DEFS[k].name);
      return u.join(', ');
    };
    const groups: [string, It[]][] = [
      ['Währung', [
        { k: 'gold', name: 'Gold', n: fmt(p.gold), icon: iconGold(), desc: 'Das Zahlungsmittel von Ankerstadt.', from: 'Beute aus Kämpfen', use: 'Werft, Labor, Crew, Gilde' },
        { k: 'glimmer', name: 'Glimmer', n: fmt(this.gl()), icon: iconGlimmer(), desc: 'Leuchtende Kristalle aus den versunkenen Laboren. Blauglimmer zählen dreifach.', from: 'Treibt auf dem Wasser, Beute', use: 'Forschung, Segel, Lafetten' },
      ]],
      ['Rohstoffe', RES_ORDER.map((r) => ({ k: r, name: RES[r].name, n: fmt(p.res[r]), icon: iconRes(r), desc: RES[r].desc, from: RES[r].from, use: uses(r) }))],
      ['Munition', AMMO_ORDER.map((a) => ({ k: `ammo-${a}`, name: AMMO_DEFS[a].name, n: a === 'iron' ? '∞' : fmt(p.ammo[a]), icon: iconAmmo(a), desc: `${AMMO_DEFS[a].desc}`, from: a === 'iron' ? 'Immer an Bord' : 'Labor, Beute', use: AMMO_DEFS[a].effect, dim: !p.research[a] }))],
      ['Trophäen', Object.entries(TROPHIES).map(([k, t]) => ({ k, name: t.name, n: fmt(p.trophies[k] ?? 0), icon: iconTrophy(k), desc: t.desc, from: 'Seltene Beute', use: 'Sammlung', dim: !(p.trophies[k] > 0) }))],
    ];
    const all = groups.flatMap(([, l]) => l);
    const sel = all.find((x) => x.k === this.sel) ?? all[0];
    return `${this.head('Laderaum', 'Alles, was du erbeutet hast. Tippe auf einen Gegenstand für Details.')}
      <div class="hold">
        <div class="hold-grid">${groups.map(([title, list]) => `<h4>${title}</h4><div class="slots">${list.map((it) =>
          `<button class="islot ${it.k === sel.k ? 'sel' : ''} ${it.dim ? 'dim' : ''}" data-act="item" data-k="${it.k}" title="${it.name}">${it.icon}<span class="in">${it.n}</span><span class="nm">${it.name}</span></button>`).join('')}</div>`).join('')}</div>
        <aside class="hold-detail card">
          <div class="hd-icon">${sel.icon}</div>
          <h3>${sel.name}</h3><p class="hd-n">${sel.n} an Bord</p>
          <p>${sel.desc}</p>
          <dl><dt>Fundort</dt><dd>${sel.from}</dd><dt>Verwendung</dt><dd>${sel.use || '–'}</dd></dl>
        </aside>
      </div>`;
  }

  // --- Upgrade-Karte ---------------------------------------------------------
  private upCard(k: UpKey) {
    const d = UPGRADES[k], lvl = this.p.up[k], max = lvl >= d.max, c = max ? {} : upgradeCost(k, lvl);
    const ok = !max && this.can(c) && this.d.inHarbor();
    return `<div class="up card ${max ? 'max' : ''}">
      <div class="up-icon">${iconUp(k)}</div>
      <div class="up-main"><h4>${d.name}</h4><p>${d.desc}</p>
        <div class="pips">${Array.from({ length: d.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}<span>${d.per} pro Stufe</span></div></div>
      <div class="up-buy">${max ? '<span class="maxed">Voll ausgebaut</span>' : `${this.costChips(c)}<button class="btn-brass" data-act="up" data-k="${k}" ${ok ? '' : 'disabled'} ${this.harborLock()}>Ausbauen</button>`}</div>
    </div>`;
  }

  // --- Werft -------------------------------------------------------------------
  private vWerft() {
    const p = this.p;
    return `${this.head('Werft', 'Planken, Bleche und Tuch – und neue Schiffe, wenn die Stufe stimmt.')}
      <div class="stack">${(['hull', 'armor', 'sails'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>
      ${this.head('Flotte', 'Jedes Schiff hat eigene Werte und Plätze für die Crew.')}
      <div class="grid fleet">${SHIP_ORDER.map((k) => {
        const s = SHIPS[k], own = p.ships.includes(k), active = p.ship === k;
        const lockLvl = p.level < s.level;
        let action = '';
        if (s.retired) action = '<span class="tagline">Liegt als Erinnerung am Steg</span>';
        else if (active) action = '<span class="badge on">Aktiv</span>';
        else if (own) action = `<button class="btn-ghost" data-act="useship" data-k="${k}" ${this.harborLock()}>Einsetzen</button>`;
        else if (s.event) action = `<span class="badge event">Event: ${s.event}</span>`;
        else if (lockLvl) action = `<span class="badge lock">Ab Stufe ${s.level}</span>`;
        else action = `${this.costChips(s.cost)}<button class="btn-brass" data-act="buyship" data-k="${k}" ${this.can(s.cost) && this.d.inHarbor() ? '' : 'disabled'}>Kaufen</button>`;
        return `<div class="ship card ${active ? 'active' : ''} ${k === 'irrlicht' ? 'ghost' : ''}">
          <div class="ship-art">${shipProfile(k, SAILS[p.sail], own || active || !!s.event)}</div>
          <h4>${s.name}</h4><p class="role">${s.role}</p><p class="desc">${s.desc}</p>
          <ul class="mini"><li><span>Rumpf</span><b>${fmt(s.hp)}</b></li><li><span>Tempo</span><b>${s.speed}</b></li><li><span>Feuer</span><b>×${s.dmg}</b></li><li><span>Crew</span><b>${s.slots}</b></li></ul>
          <div class="ship-act">${action}</div></div>`;
      }).join('')}</div>
      ${this.head('Segel', 'Kosmetik für dein Schiff – reine Optik, bezahlt mit Glimmer.')}
      <div class="grid sails">${Object.entries(SAILS).map(([k, s]) => {
        const own = p.sails.includes(k), active = p.sail === k;
        return `<div class="sail card ${active ? 'active' : ''}"><div class="sail-sw" style="background:linear-gradient(180deg, ${s.top}, ${s.bottom})"><i style="background:${s.stripe}"></i></div>
          <h4>${s.name}</h4>${active ? '<span class="badge on">Gesetzt</span>' : own ? `<button class="btn-ghost" data-act="usesail" data-k="${k}">Setzen</button>`
          : `${this.costChips(s.cost)}<button class="btn-brass" data-act="buysail" data-k="${k}" ${this.can(s.cost) && this.d.inHarbor() ? '' : 'disabled'}>Kaufen</button>`}</div>`;
      }).join('')}</div>`;
  }

  // --- Waffenkammer --------------------------------------------------------------
  private vWaffen() {
    const st = computeStats(this.p);
    const live = (label: string, v: string) => `<div class="live"><span>${label}</span><b>${v}</b></div>`;
    return `${this.head('Waffenkammer', 'Mehr Wucht, schneller laden, weiter schiessen – und die Harpune schärfen.')}
      <div class="arm-hero card">
        <div class="arm-art">${iconUp('cannons')}</div>
        <div class="lives">${live('Schaden pro Eisenkugel', String(Math.round(34 * st.dmgMul)))}${live('Breitseite (3 Kugeln)', String(Math.round(34 * 3 * st.dmgMul)))}${live('Nachladen', `${st.reload.toFixed(2)} s`)}${live('Reichweite', `${st.range} m`)}</div>
      </div>
      <h4 class="sub">Breitseite</h4>
      <div class="stack">${(['cannons', 'reload', 'range'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>
      <div class="arm-hero card">
        <div class="arm-art">${iconUp('harpoonDmg')}</div>
        <div class="lives">${live('Harpune gegen Wesen', String(Math.round(120 * st.harpoonMul)))}${live('gegen Schiffe', String(Math.round(55 * st.harpoonMul)))}${live('Haltezeit', `${st.harpoonHold.toFixed(1)} s`)}${live('Abklingzeit', `${st.harpoonCd.toFixed(1)} s`)}</div>
      </div>
      <h4 class="sub">Harpune</h4>
      <div class="stack">${(['harpoonDmg', 'harpoonHold', 'harpoonCd'] as UpKey[]).map((k) => this.upCard(k)).join('')}</div>`;
  }

  // --- Labor -----------------------------------------------------------------------
  private vLabor() {
    const p = this.p;
    const flasks = `<svg viewBox="0 0 220 120" class="lab-art"><defs><linearGradient id="lb1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fffb0"/><stop offset="1" stop-color="#1fa860"/></linearGradient><linearGradient id="lb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#e0702a"/></linearGradient><linearGradient id="lb3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe8ff"/><stop offset="1" stop-color="#3a8fc8"/></linearGradient></defs>
      <path d="M10 112 H210" stroke="#d6b26a" stroke-width="3"/>
      <path d="M40 20 H56 M44 20 V46 L24 96 Q22 108 34 108 H66 Q78 108 76 96 L56 46 V20" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><path d="M30 84 H70 L76 96 Q78 108 66 108 H34 Q22 108 24 96 Z" fill="url(#lb1)"/>
      <path d="M100 36 H116 M104 36 V60 Q86 66 86 84 Q86 108 108 108 Q130 108 130 84 Q130 66 112 60 V36" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><path d="M88 80 Q108 74 128 80 Q130 106 108 106 Q86 106 88 80 Z" fill="url(#lb2)"/>
      <rect x="150" y="40" width="22" height="68" rx="8" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><rect x="152" y="70" width="18" height="36" rx="6" fill="url(#lb3)"/><rect x="180" y="50" width="18" height="58" rx="7" fill="#dff8ff22" stroke="#e8f8ff" stroke-width="2.5"/><rect x="182" y="84" width="14" height="22" rx="5" fill="url(#lb1)"/>
      <circle cx="104" cy="54" r="3" fill="#ffd27a" class="bub"/><circle cx="48" cy="70" r="2.5" fill="#9fffb0" class="bub b2"/><circle cx="160" cy="62" r="2.5" fill="#bfe8ff" class="bub b3"/></svg>`;
    return `<div class="lab-head card">${flasks}<div><h3>Prof. Qs Labor</h3><p>Aus Rohstoffen wird Munition. Jede Kugel hat ihre Chemie – wer will, liest nach, warum sie wirkt.</p>
      <p class="hint-s">Pro Herstellung entstehen ${craftBatch(p, 'fire')} Kugeln${p.crew.includes('lina') ? ' (Dr. Kolben hilft mit)' : ''}.</p></div></div>
      <div class="grid ammo-grid">${AMMO_ORDER.map((k) => {
        const d = AMMO_DEFS[k], done = p.research[k];
        const rc = researchCost(p, k), lv = d.research.level ?? 1, lvOk = p.level >= lv;
        let act = '';
        if (k === 'iron') act = '<span class="badge on">Immer an Bord</span>';
        else if (done) act = `${this.costChips(d.recipe)}<button class="btn-brass" data-act="craft" data-k="${k}" ${this.can(d.recipe) && this.d.inHarbor() ? '' : 'disabled'}>${craftBatch(p, k)} herstellen</button>`;
        else if (!lvOk) act = `<span class="badge lock">Ab Stufe ${lv}</span>`;
        else act = `${this.costChips(rc)}<button class="btn-brass" data-act="research" data-k="${k}" ${this.can(rc) && this.d.inHarbor() ? '' : 'disabled'}>Erforschen</button>`;
        return `<div class="ammo card ${done ? '' : 'undone'}">
          <div class="ammo-top"><div class="ammo-ic">${iconAmmo(k)}</div><div><h4>${d.name}</h4><p class="eff">${d.effect}</p><p class="own">${k === 'iron' ? '∞' : fmt(p.ammo[k])} an Bord · Taste ${AMMO_ORDER.indexOf(k) + 1}</p></div></div>
          <p>${d.desc}</p>
          <details><summary>Warum funktioniert das?</summary><p>${d.why}</p></details>
          <div class="ammo-act">${act}</div></div>`;
      }).join('')}
        <div class="ammo card undone soon"><div class="ammo-top"><div class="ammo-ic">${iconAmmo('iron')}</div><div><h4>Rauch- & Leuchtkugel</h4><p class="eff">Tarnen und Aufdecken</p></div></div>
          <p>Aerosole und Chemolumineszenz – kommen mit den nächsten Zonen.</p><div class="ammo-act"><span class="badge lock">Bald</span></div></div>
      </div>`;
  }

  // --- Crew -----------------------------------------------------------------------
  private vCrew() {
    const p = this.p, slots = crewSlots(p);
    const hired = p.crew.map((id) => CREW.find((c) => c.id === id)!).filter(Boolean);
    const free = CREW.filter((c) => !p.crew.includes(c.id));
    return `${this.head('Deine Crew', `${hired.length} von ${slots} Plätzen besetzt – grössere Schiffe haben mehr Kojen.`)}
      <div class="grid crew-grid">${hired.map((c) => `<div class="mate card hired">
          ${portrait(c.seed, c.role)}<div><h4>${c.name} <span>«${c.nick}»</span></h4><p class="role">${c.role}</p><p class="bonus">${c.bonus}</p><p class="quote">«${c.quote}»</p>
          <button class="btn-ghost" data-act="dismiss" data-k="${c.id}">Entlassen</button></div></div>`).join('')}
        ${Array.from({ length: Math.max(0, slots - hired.length) }, () => `<div class="mate card empty"><div class="empty-port">+</div><div><h4>Freie Koje</h4><p>Heuere in der Kneipe jemanden an.</p></div></div>`).join('')}
      </div>
      <div class="tavern card">
        <div class="tav-sign"><svg viewBox="0 0 64 64"><path d="M14 10 H50 M18 10 V20 M46 10 V20" stroke="#d6b26a" stroke-width="3"/><rect x="10" y="20" width="44" height="30" rx="5" fill="#5a3a24" stroke="#d6b26a" stroke-width="2.5"/><path d="M32 26 V42 M24 30 H40 M22 38 Q32 48 42 38" stroke="#e8c878" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg></div>
        <div><h3>Hafenkneipe «Zum rostigen Anker»</h3><p>Wer hier sitzt, sucht eine Koje. Jede Person bringt einen eigenen Bonus mit.</p></div>
      </div>
      <div class="grid crew-grid">${free.map((c) => {
        const ok = p.gold >= c.cost && hired.length < slots && this.d.inHarbor();
        return `<div class="mate card">${portrait(c.seed, c.role)}<div><h4>${c.name} <span>«${c.nick}»</span></h4><p class="role">${c.role}</p><p class="bonus">${c.bonus}</p><p class="quote">«${c.quote}»</p>
          <div class="mate-buy">${this.costChips({ gold: c.cost })}<button class="btn-brass" data-act="hire" data-k="${c.id}" ${ok ? '' : 'disabled'} ${hired.length >= slots ? 'title="Keine freie Koje"' : ''}>Anheuern</button></div></div></div>`;
      }).join('')}</div>`;
  }

  // --- Gilde --------------------------------------------------------------------
  private ownCrestPreview() { const d = this.guildDraft; return crest(d.color, d.color2, d.symbol); }
  private vGilde() {
    const p = this.p, g = this.guildInfo();
    const note = '<p class="sample-note">Bis zum Mehrspieler (Meilenstein 3) sind die anderen Gilden, Mitglieder und der Chat Beispiele. Boni und Gildenauftrag wirken schon echt.</p>';
    if (g) {
      const def = GUILDS.find((x) => x.id === p.guild);
      const perk = def ? def.bonus : '+3 % Gold';
      const gqTarget = 25;
      return `<section class="ghome card" style="--gc:${g.color};--gc2:${g.color2}">
          <div class="ghome-crest">${crest(g.color, g.color2, g.symbol)}</div>
          <div><span class="kicker">Deine Gilde</span><h3>${g.name} <span class="gtag">[${g.tag}]</span></h3>
            <p>${def ? def.desc : 'Frisch gegründet – die ersten Kapitäne werden bald anklopfen.'}</p>
            <div class="gperks"><span class="badge on">Gildenbonus: ${perk}</span>${def ? `<span class="badge">${def.focus}</span><span class="badge">Stufe ${def.level}</span>` : '<span class="badge">Gründer</span>'}</div></div>
        </section>
        <div class="grid g2">
          <div class="card gquest"><h4>Gildenauftrag der Woche</h4><p>Besiegt gemeinsam ${gqTarget} Gegner. Dein Beitrag zählt ab sofort.</p>
            <div class="stat-b big"><i style="width:${Math.min(100, (p.gq / gqTarget) * 100)}%"></i></div><p class="hint-s">${Math.min(p.gq, gqTarget)} / ${gqTarget} – Belohnung: 300 Gold für alle</p></div>
          <div class="card gmembers"><h4>Mitglieder</h4><ul>${[['Du', 'Kapitän', 1] as const, ...MEMBERS].slice(0, def ? 8 : 1).map(([n, r, on]) => `<li><span class="dot ${on ? 'ok' : 'off'}"></span><b>${n}</b><small>${r}</small></li>`).join('')}</ul></div>
          <div class="card gchat"><h4>Gilden-Chat</h4>${def ? CHAT.map(([n, t]) => `<p><b>${n}:</b> ${t}</p>`).join('') : '<p class="hint-s">Noch still hier.</p>'}</div>
        </div>
        ${note}<button class="btn-ghost danger" data-act="leave">Gilde verlassen</button>`;
    }
    const d = this.guildDraft;
    return `${this.head('Gilden', 'Gemeinsam auf Jagd, Konvois fahren, Häfen verteidigen. Jede Gilde bringt einen Bonus.')}
      <div class="grid guilds">${GUILDS.map((x) => `<div class="guild card" style="--gc:${x.color};--gc2:${x.color2}">
          <div class="g-crest">${crest(x.color, x.color2, x.symbol)}</div>
          <h4>${x.name} <span class="gtag">[${x.tag}]</span></h4><p class="role">${x.focus}</p><p class="desc">${x.desc}</p>
          <ul class="mini"><li><span>Mitglieder</span><b>${x.members}/${x.cap}</b></li><li><span>Stufe</span><b>${x.level}</b></li><li><span>Bonus</span><b>${x.bonus}</b></li></ul>
          ${p.level >= x.minLevel ? `<button class="btn-brass" data-act="join" data-k="${x.id}">Beitreten</button>` : `<span class="badge lock">Ab Stufe ${x.minLevel}</span>`}
        </div>`).join('')}</div>
      ${this.head('Eigene Gilde gründen', 'Name, Kürzel, Wappen – die Gründung kostet 1000 Gold und bringt +3 % Gold.')}
      <div class="gcreate card">
        <div class="gc-prev" id="gPreview">${this.ownCrestPreview()}</div>
        <div class="gc-form">
          <label>Name<input id="gName" maxlength="28" placeholder="z. B. Die Glimmerjäger" value="${d.name.replace(/"/g, '&quot;')}"></label>
          <label>Kürzel<input id="gTag" maxlength="4" placeholder="GJ" value="${d.tag.replace(/"/g, '&quot;')}"></label>
          <div class="gc-row"><span>Feld</span>${COLORS.map((c) => `<button class="sw ${d.color === c ? 'on' : ''}" style="background:${c}" data-act="gcolor" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
          <div class="gc-row"><span>Zeichen</span>${COLORS2.map((c) => `<button class="sw ${d.color2 === c ? 'on' : ''}" style="background:${c}" data-act="gcolor2" data-k="${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
          <div class="gc-row syms">${SYMS.map((s) => `<button class="sym ${d.symbol === s ? 'on' : ''}" data-act="gsym" data-k="${s}" aria-label="${s}"><svg viewBox="0 0 120 136">${crest('#1a3a4a', '#f4ead2', s).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg></button>`).join('')}</div>
          <div class="gc-buy">${this.costChips({ gold: 1000 })}<button class="btn-brass" data-act="gcreate">Gilde gründen</button></div>
        </div>
      </div>${note}`;
  }

  // --- Bestiarium ------------------------------------------------------------------
  private vBestiarium() {
    const p = this.p;
    return `${this.head('Bestiarium', 'Je öfter du ein Wesen besiegst, desto mehr verrät es. Ab 10 Siegen kennst du es so gut, dass du +5 % Schaden machst.')}
      <div class="grid beasts">${BEASTS.map((b) => {
        const n = p.kills[b.kind as 'jelly'], tier = bestiaryTier(n);
        const row = (need: number, label: string, text: string) => `<li class="${tier >= need ? 'open' : ''}"><span>${label}</span><p>${tier >= need ? text : `Nach ${[0, 1, 5, 10][need]} Sieg${need > 1 ? 'en' : ''} sichtbar`}</p></li>`;
        return `<div class="beast card ${tier ? '' : 'unknown'}">
          <div class="beast-art">${monster(b.kind, tier === 0)}</div>
          <div class="beast-top"><h4>${tier ? b.name : 'Unbekanntes Wesen'}</h4><span class="badge">${n} besiegt</span></div>
          <p class="role">Stufe ${b.level} · ${b.zone}</p>
          <div class="stat-b"><i style="width:${Math.min(100, (n / 10) * 100)}%"></i></div>
          <ul class="lore">${row(1, 'Verhalten', b.t1)}${row(2, 'Schwäche', b.t2)}${row(3, 'Wissenschaft', b.t3)}</ul>
          ${tier >= 3 ? '<span class="badge on">Kenner: +5 % Schaden</span>' : ''}
        </div>`;
      }).join('')}
      ${LOCKED_BEASTS.map((b) => `<div class="beast card locked"><div class="beast-art">${monster(b.kind, true)}</div><div class="beast-top"><h4>???</h4></div><p class="role">${b.zone}</p><p class="hint-s">Noch nicht entdeckt.</p></div>`).join('')}
      </div>`;
  }

  // --- Seekarte & Events -----------------------------------------------------------
  private vKarte() {
    const p = this.p;
    const now = new Date();
    const next = new Date(now);
    next.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7 || 7));
    next.setHours(20, 0, 0, 0);
    const ms = next.getTime() - now.getTime();
    const dd = Math.floor(ms / 864e5), hh = Math.floor((ms % 864e5) / 36e5);
    return `${this.head('Seekarte', 'Die Welt nach der Grossen Flut. Neue Zonen öffnen sich mit deiner Stufe und den nächsten Meilensteinen.')}
      <div class="wchart card">${worldChart(ZONES)}</div>
      <div class="grid zones">${ZONES.map((z) => `<div class="zone card ${z.open ? '' : 'locked'}" style="--zc:${z.color}">
          <div class="zone-top"><h4>${z.name}</h4><span class="badge ${z.open ? 'on' : 'lock'}">${z.open ? z.danger : `Ab Stufe ${z.level}`}</span></div>
          <dl><dt>PvP</dt><dd>${z.pvp}</dd><dt>Gegner</dt><dd>${z.foes}</dd><dt>Chemie</dt><dd>${z.chem}</dd></dl></div>`).join('')}</div>
      ${this.head('Events', 'Zeitlich begrenzt – wer dabei ist, bekommt Seltenes.')}
      <div class="event card">
        <div class="event-art">${shipProfile('irrlicht', SAILS.klassisch, true)}</div>
        <div><span class="kicker">Nächstes Event · Vorschau</span><h3>Nebelnacht</h3>
          <p>Dichter Nebel zieht über die Bucht, Geisterschiffe erscheinen. Wer sie versenkt, sammelt Nebelmarken – und mit Glück taucht das <b>Irrlicht</b> auf: ein halb durchsichtiges Geisterschiff, das nur aus diesem Event zu haben ist.</p>
          <div class="countdown"><span><b>${dd}</b>Tage</span><span><b>${hh}</b>Std.</span><span class="ev-when">Samstag, 20:00</span></div>
          <p class="sample-note">Das Event kommt mit Meilenstein 5. Die Uhr zeigt schon mal, wann es bei dir Samstagabend wäre.</p></div>
      </div>`;
  }
}

export { AMMO_ORDER };
