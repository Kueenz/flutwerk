// Virtuelle Uhr für Aufnahmen: Das Spiel läuft Bild für Bild mit fester Schrittweite, egal wie lange ein Bild rechnet.
// Wird vor dem Spiel in die Seite geladen. Der Zufall ist gesetzt, damit jede Aufnahme gleich ausfällt.
(() => {
  const RAF = window.requestAnimationFrame.bind(window), PN = performance.now.bind(performance), ST = window.setTimeout.bind(window);
  let on = false, vt = 0, fv = 0, id = 1e6;
  const rafs = [], timers = [];
  let s = Number(new URLSearchParams(location.search).get('seed') || 7) * 7919;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.requestAnimationFrame = (f) => (on ? (rafs.push(f), ++id) : RAF(f));
  performance.now = () => (on ? vt : PN());
  window.setTimeout = (f, ms = 0, ...a) => { if (!on) return ST(f, ms, ...a); timers.push({ at: vt + ms, f, a }); return ++id; };
  const due = () => { for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= vt) { const [q] = timers.splice(i, 1); q.f(...q.a); } };
  window.__clock = {
    async start() { vt = fv = PN(); on = true; await new Promise((r) => { const w = () => (rafs.length ? r() : ST(w, 20)); w(); }); },
    /** nur rechnen, kein Bild */
    skip(ms) { vt += ms; due(); window.__fw.step(ms / 1000 - 1e-6); },
    /** rechnen und zeichnen */
    tick(ms) { vt += ms; fv += ms; due(); for (const f of rafs.splice(0)) f(fv); },
  };
})();
