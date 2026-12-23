// Prüft die Lesbarkeit im Logbuch: Textfarbe gegen Untergrund (Pergament, altes Papier, Holz) in allen Reitern.
// Aufruf: node scripts/kontrast.cjs [query] [mindestwert]   (Entwicklungsserver auf 5173)
const { chromium } = require('playwright');
(async () => {
  const q = process.argv[2] || 'demo=guild', min = Number(process.argv[3] || 3.5);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: Number(process.env.W || 1280), height: 800 } });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto(`http://localhost:5173/?shot=1&paused=1&hour=17&${q}&menu=kapitaen`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 60000 });
  await p.addStyleTag({ content: '#menu *, .menu * { animation: none !important; transition: none !important; }' });
  let n = 0;
  for (const t of 'kapitaen crew auftraege werft waffen labor laderaum karte events sammlung bestiarium gilde ruhm'.split(' ')) {
    await p.click(`[data-act="tab"][data-k="${t}"]`); await p.waitForTimeout(300);
    const r = await p.evaluate((min) => {
      document.querySelectorAll('#mBody details').forEach((d) => { d.open = true; });
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const mix = (u, o) => u.map((v, i) => (i < 3 ? v * (1 - o[3]) + o[i] * o[3] : 1));
      const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const grund = { zettel: [234, 211, 162, 1], alt: [169, 143, 104, 1], messing: [224, 179, 88, 1], holz: [66, 40, 20, 1], brett: [122, 78, 40, 1] };
      const out = {};
      const w = document.createTreeWalker(document.querySelector('.m-frame'), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const s = w.currentNode.textContent.trim(), el = w.currentNode.parentElement;
        if (!s || el.closest('svg, style, option, .hero-cap') || !el.offsetParent) continue;
        const kette = []; let base = grund.holz, op = 1;
        for (let e = el; e && !e.classList.contains('m-frame'); e = e.parentElement) {
          const c = getComputedStyle(e), bi = c.borderImageSource; op *= Number(c.opacity);
          if (bi.includes('zettel-alt')) { base = grund.alt; break; }
          if (bi.includes('zettel')) { base = grund.zettel; break; }
          if (bi.includes('schild') || bi.includes('brett')) { base = grund.brett; break; }
          if (e.matches('.btn-brass')) { base = grund.messing; break; }
          if (e.matches('.m-badge, .up-lv, .seal')) { base = [140, 22, 18, 1]; break; }
          kette.unshift(rgba(c.backgroundColor));
          const g = c.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/); if (g && c.backgroundImage.includes('gradient') && !c.backgroundImage.includes('url')) kette.splice(1, 0, rgba(g[0]));
        }
        let bg = base; for (const k of kette) bg = mix(bg, k);
        const cs = getComputedStyle(el); if (cs.webkitBackgroundClip === 'text' || cs.backgroundClip === 'text') continue;
        const f = rgba(cs.color); f[3] *= op; const fg = mix(bg, f);
        const [a, z] = [lum(fg), lum(bg)].sort((x, y) => y - x), k = (a + 0.05) / (z + 0.05);
        if (k < min) { const id = `${el.closest('[class]').className.toString().slice(0, 40)} <${el.tagName.toLowerCase()}>`; (out[id] ??= { k: 99, s: '' }); if (k < out[id].k) out[id] = { k: +k.toFixed(2), s: s.slice(0, 40) + (min > 9 ? '' : ` [${cs.color} auf ${bg.map(Math.round).slice(0, 3)}]`) }; }
      }
      return out;
    }, min);
    for (const [k, v] of Object.entries(r)) { n++; console.log(t.padEnd(10), String(v.k).padEnd(5), k, '·', v.s); }
  }
  console.log(n ? `${n} schwache Stellen` : 'alles lesbar', `(${q}, Mindestwert ${min})`);
  await b.close();
})();
