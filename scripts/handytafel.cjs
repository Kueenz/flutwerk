// Handy-Test für Laderaum und Album: Gegenstand antippen → alles muss ohne Scrollen auf der Tafel stehen. Abholen, schliessen, Laptop unverändert.
// Aufruf: node scripts/handytafel.cjs laderaum | album | bedienung  (gleichzeitig startbar; Vite muss auf :5173 laufen). Bilder: shots/tafel_<reiter>_<format>.png
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5173/', TEIL = process.argv[2] || 'laderaum';
const FORMATE = [['klein', 360, 560], ['mittel', 390, 664], ['gross', 412, 800], ['quer', 844, 390], ['quer-breit', 932, 430], ['quer-klein', 667, 375], ['tablet', 820, 1180]];
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let schlecht = 0; const err = [];
  const ok = (gut, text) => { if (!gut) schlecht++; console.log(gut ? '✓' : '✗', text); };
  const p = await b.newPage({ viewport: { width: 390, height: 664 }, hasTouch: true }); p.on('pageerror', (e) => err.push(e.message));
  const tab = TEIL === 'album' || TEIL === 'bedienung' ? 'sammlung' : 'laderaum';
  await p.goto(`${BASE}?shot=1&paused=1&hour=17&demo=collector&quality=niedrig&menu=${tab}`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 60000 }); await p.waitForTimeout(800);
  const zu = () => p.waitForFunction(() => document.getElementById('mSheet').hidden && !!document.querySelector('.menu.in'), null, { timeout: 3000 }).then(() => true, () => false);
  const knopf = tab === 'sammlung' ? '.alb-ic' : '.islot';
  if (TEIL !== 'bedienung') {
    const ruhig = await p.addStyleTag({ content: '.m-sheet, .m-sheet-bg { transition: none !important; }' }); void ruhig; // messen, ohne dass die Tafel gerade hereinfährt
    ok(await p.evaluate(() => !document.querySelector('#mBody .hold-detail, #mBody .alb-detail, #mBody .sel')), 'Liste ohne eingeschobene Karte, nichts vorgewählt');
    for (const [name, w, h] of FORMATE) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
      // alle Stücke durchgehen, einmal mit Bestand und Medaillen zum Abholen, einmal leer
      const r = await p.evaluate(async ([knopf, tab]) => {
        const q = window.__fw.combat.prog, alt = JSON.stringify([q.trophies, q.collected, q.album]), out = { n: 0, weg: [], hoch: 0, bruch: new Set() };
        const keys = [...document.querySelectorAll('#mBody ' + knopf)].map((e) => e.dataset.k);
        for (const voll of tab === 'sammlung' ? [true, false] : [true]) {
          if (tab === 'sammlung') { for (const k of keys) q.collected[k] = voll ? 99999 : 0; }
          for (const k of keys) {
            document.querySelector(`#mBody ${knopf}[data-k="${k}"]`).click(); out.n++;
            const s = document.querySelector('.m-sheet-in'), c = s.firstElementChild, X = document.querySelector('.m-sheet > .m-close').getBoundingClientRect();
            const el = [...c.querySelectorAll('h3, p, dt, dd, li, button, .hd-icon, .rar-tag, .chem b')];
            const raus = el.filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5; });
            const deckt = el.filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].some((a) => a.width && a.right > X.left + 1 && a.left < X.right - 1 && a.bottom > X.top + 1 && a.top < X.bottom - 1); });
            const breit = el.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline');
            // Wörter im Namen dürfen nicht ohne Trennstrich brechen
            const h = c.querySelector('h3'), t = h.firstChild, wort = [...t.data.matchAll(/[^\s-]+/g)].filter((m) => { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); return new Set([...r.getClientRects()].map((a) => Math.round(a.top))).size > 1; }).map((m) => m[0]);
            if (wort.length) out.bruch.add(wort[0]);
            out.hoch = Math.max(out.hoch, c.getBoundingClientRect().height);
            if (raus.length || deckt.length || breit.length || s.scrollHeight > s.clientHeight + 1) out.weg.push(`${k}${voll ? '' : ' (leer)'}: ${s.scrollHeight - s.clientHeight} px${deckt.length ? ', unter dem X: ' + deckt[0].textContent.slice(0, 20) : ''}${breit.length ? ', zu breit: ' + breit[0].textContent.slice(0, 20) : ''}`);
          }
        }
        const [a, b2, c2] = JSON.parse(alt); Object.assign(q.trophies, a); for (const k in q.collected) q.collected[k] = b2[k] ?? 0; if (c2) q.album = c2;
        out.bruch = [...out.bruch]; return out;
      }, [knopf, tab]);
      ok(!r.weg.length, `${name} ${w}×${h}: ${r.n - r.weg.length} von ${r.n} ganz sichtbar, höchste Karte ${Math.round(r.hoch)} px${r.weg.length ? ' – ' + r.weg.slice(0, 5).join(' | ') : ''}${r.bruch.length ? ' (Trennung im Namen: ' + r.bruch.join(', ') + ')' : ''}`);
      await p.evaluate(([knopf, k]) => document.querySelector(`#mBody ${knopf}[data-k="${k}"]`).click(), [knopf, tab === 'sammlung' ? 'kalmartinte' : 'kupfer']);
      await p.waitForTimeout(400); await p.screenshot({ path: `shots/tafel_${TEIL}_${name}.png` });
      await p.tap('.m-sheet > .m-close'); ok(await zu(), `${name}: X schliesst nur die Tafel`);
    }
  } else {
    // echtes Antippen weit unten in der Liste, Medaille abholen, schliessen
    const oben = () => p.evaluate(() => document.getElementById('mBody').scrollTop), k = await p.evaluate(() => [...document.querySelectorAll('.alb-ic')].pop().dataset.k);
    await p.evaluate((k) => { const q = window.__fw.combat.prog; q.collected[k] = 99999; }, k);
    await p.locator(`.alb-ic[data-k="${k}"]`).scrollIntoViewIfNeeded(); const vor = await oben(); await p.tap(`.alb-ic[data-k="${k}"]`); await p.waitForTimeout(500);
    ok(vor > 800 && (await p.locator('.m-sheet h3').isVisible()), `Letztes Stück im Album (${Math.round(vor)} px weit unten): Tafel sofort da`);
    const g0 = await p.evaluate(() => window.__fw.combat.prog.gold); await p.tap('.m-sheet [data-act="aclaim"]'); await p.waitForTimeout(500);
    const n = await p.evaluate(() => ({ gold: window.__fw.combat.prog.gold, haken: document.querySelectorAll('.m-sheet .alb-tiers i').length, offen: !document.getElementById('mSheet').hidden }));
    ok(n.gold > g0 && n.haken >= 1 && n.offen, `Medaille aus der Tafel abholen: Gold ${g0} → ${n.gold}, Tafel bleibt offen`);
    ok(Math.abs((await oben()) - vor) < 4, 'Liste bleibt an derselben Stelle'); await p.screenshot({ path: 'shots/tafel_abgeholt.png' });
    await p.touchscreen.tap(195, 20); ok(await zu(), 'Tippen neben die Tafel schliesst nur die Tafel');
    await p.evaluate(() => document.querySelector('.m-tab[data-k="laderaum"]').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.getElementById('mSheet').hidden && !document.querySelector('#mBody .sel')), 'Reiter wechseln: keine Tafel, nichts vorgewählt');
    await p.locator('.islot[data-k="kupfer"]').scrollIntoViewIfNeeded(); await p.tap('.islot[data-k="kupfer"]'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.querySelector('.m-sheet h3')?.textContent === 'Kupferblech' && document.querySelectorAll('.islot.sel').length === 1), 'Laderaum: Kupferblech angetippt, markiert, Tafel da');
    await p.keyboard.press('Escape'); ok(await zu(), 'Esc schliesst zuerst die Tafel');
    await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.islot[data-k="titan"]').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.getElementById('mSheet').hidden && document.querySelector('#mBody .hold-detail h3')?.textContent === 'Titan'), 'Laptop: Karte wie bisher neben der Liste, keine Tafel');
  }
  console.log('Fehler:', err.length ? err : 'keine', '| nicht bestanden:', schlecht); await b.close(); process.exit(schlecht || err.length ? 1 : 0);
})();
