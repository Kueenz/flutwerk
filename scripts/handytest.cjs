// Handy-Test der Werft: Schiff antippen → Werte, Preis und Knopf müssen ohne Scrollen sichtbar sein. Kaufen, schliessen, Laptop unverändert.
// Aufruf: node scripts/handytest.cjs hoch | quer | kauf  (drei Teile, gleichzeitig startbar; ohne Angabe alles. Vite muss auf :5173 laufen). Bilder: shots/handy_<Format>.png
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5173/';
const TEIL = process.argv[2] || 'alles';
const FORMATE = [['klein', 360, 560, 'hoch'], ['mittel', 390, 664, 'hoch'], ['gross', 412, 800, 'hoch'], ['quer', 844, 390, 'quer'], ['quer-breit', 932, 430, 'quer'], ['tablet', 820, 1180, 'quer']].filter((f) => TEIL === 'alles' || f[3] === TEIL || f[0] === TEIL);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let schlecht = 0; const err = [];
  const ok = (gut, text) => { if (!gut) schlecht++; console.log(gut ? '✓' : '✗', text); };
  const p = await b.newPage({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, hasTouch: true });
  p.on('pageerror', (e) => err.push(e.message));
  await p.goto(`${BASE}?shot=1&paused=1&hour=17&demo=guild&quality=mittel&menu=werft`);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 90000 }); await p.waitForTimeout(1500);
  const sicht = () => p.evaluate(() => {
    const el = [...document.querySelectorAll('.m-sheet .sc-info h3, .m-sheet .cmp-list li, .m-sheet .sc-act, .m-sheet .sc-act > *')];
    const drin = (r) => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5;
    const s = document.querySelector('.m-sheet-in');
    return { n: el.length, weg: el.filter((e) => !drin(e.getBoundingClientRect())).map((e) => e.className || e.tagName + ' ' + e.textContent.slice(0, 20)), rollt: s ? s.scrollHeight - s.clientHeight : -1, name: document.querySelector('.m-sheet h3')?.textContent };
  });
  /** wartet, bis nur die Tafel zu ist (langsamer Rechner: bis 3 s) */
  const zu = () => p.waitForFunction(() => document.getElementById('mSheet').hidden && !!document.querySelector('.menu.in'), null, { timeout: 3000 }).then(() => true, () => false);
  const tippe = async (k) => { await p.locator(`.ship[data-k="${k}"]`).scrollIntoViewIfNeeded(); await p.tap(`.ship[data-k="${k}"] .ship-row`); await p.waitForTimeout(500); };
  const alle = await p.evaluate(() => [...document.querySelectorAll('.ship')].map((e) => e.dataset.k));
  for (const [name, w, h] of FORMATE) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
    await tippe('fregatte'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const r = document.createRange(), h = document.querySelector('.m-title h2'); r.selectNodeContents(h); return r.getBoundingClientRect().right <= document.querySelector('.m-title').getBoundingClientRect().right + 1; }), `${name}: Titel «Logbuch der Flutwerk» passt`);
    const s = await sicht(); await p.screenshot({ path: `shots/handy_${name}.png` });
    ok(s.name && !s.weg.length, `${name} ${w}×${h}: ${s.name} – Werte und Knopf sichtbar${s.weg.length ? ', nicht sichtbar: ' + s.weg.join(' | ') : ''}`);
    // alle Schiffe durchgehen: wo muss man in der Tafel noch rollen?
    // (alles in einem Rutsch, damit der Testrechner nicht nach jedem Schiff das 3D-Bild neu zeichnet)
    const lang = await p.evaluate((alle) => alle.map((k) => {
      document.querySelector(`.ship[data-k="${k}"]`).click();
      const weg = [...document.querySelectorAll('.m-sheet .sc-info h3, .m-sheet .cmp-list li, .m-sheet .sc-act, .m-sheet .sc-act > *')].filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.left < 0 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5; });
      const i = document.querySelector('.m-sheet-in');
      return weg.length ? `${k} (${i.scrollHeight - i.clientHeight} px)` : '';
    }).filter(Boolean), alle);
    ok(!lang.length, `${name}: ${alle.length - lang.length} von ${alle.length} Schiffen ganz sichtbar${lang.length ? ' – nicht: ' + lang.join(', ') : ''}`);
    await p.tap('.m-sheet > .m-close');
    ok(await zu(), `${name}: X schliesst nur die Tafel`);
  }
  if (TEIL === 'alles' || TEIL === 'kauf') {
  await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(300);
  await p.evaluate(() => { const q = window.__fw.combat.prog; q.gold = 9e6; q.level = 30; for (const k in q.res) q.res[k] = 9999; });
  await tippe('fregatte');
  const oben = () => p.evaluate(() => document.getElementById('mBody').scrollTop);
  const vor = await oben();
  await p.tap('.m-sheet [data-act="buyship"]'); await p.waitForTimeout(700);
  const nach = await p.evaluate(() => ({ schiff: window.__fw.combat.prog.ship, text: document.querySelector('.m-sheet .sc-act')?.textContent.trim(), aktiv: document.querySelector('.ship.active')?.dataset.k }));
  await p.screenshot({ path: 'shots/handy_gekauft.png' });
  ok(nach.schiff === 'fregatte' && nach.aktiv === 'fregatte' && /segelst/.test(nach.text), `Kaufen aus der Tafel: ${JSON.stringify(nach)}`);
  ok(Math.abs((await oben()) - vor) < 4, 'Liste bleibt nach dem Kauf an derselben Stelle');
  await p.touchscreen.tap(195, 20);
  ok(await zu(), 'Tippen neben die Tafel schliesst nur die Tafel');
  await tippe('kutter'); await p.keyboard.press('Escape');
  ok(await zu(), 'Esc schliesst zuerst die Tafel');
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('.ship[data-k="schoner"]').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.getElementById('mSheet').hidden && document.querySelector('#mBody .showcase h3')?.textContent === 'Schoner' && !!document.querySelector('#mBody .prev-slot canvas')), 'Laptop: Schaufenster wie bisher in der Seite, keine Tafel');
  await p.screenshot({ path: 'shots/handy_laptop.png' });
  }
  console.log('Fehler:', err.length ? err : 'keine', '| nicht bestanden:', schlecht);
  await b.close(); process.exit(schlecht || err.length ? 1 : 0);
})();
