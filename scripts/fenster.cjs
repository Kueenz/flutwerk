// Bilder aller Fenster und Meldungen ausserhalb des Logbuchs. Aufruf: W=1280 H=800 node scripts/fenster.cjs <prefix> [schritt,schritt]
const { chromium } = require('playwright');
(async () => {
  const pre = process.argv[2] || 'fe', nur = (process.argv[3] || '').split(',').filter(Boolean), w = Number(process.env.W || 1280), h = Number(process.env.H || 800);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR || 1), hasTouch: w < 700 });
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('http://localhost:5173/?shot=1&paused=1&hour=17&demo=guild&quality=mittel'); await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 60000 }); await p.waitForTimeout(500);
  const an = (s, an = true) => p.evaluate(([s, an]) => { document.querySelectorAll(s).forEach((e) => { e.hidden = !an; }); }, [s, an]);
  const alles = {
    see: async () => { await p.addStyleTag({ content: '#tframe[hidden] { display: block !important; }' }); await p.evaluate(() => { document.getElementById('tName').textContent = 'Plünderer'; document.getElementById('tHpT').textContent = '210 / 420'; document.getElementById('tHp').style.width = '50%'; }); },
    boss: async () => { await p.addStyleTag({ content: '#bossBar[hidden] { display: block !important; }' }); await p.evaluate(() => { const t = document.querySelector('.toast'); if (t) { t.textContent = 'Auftrag erfüllt: «Feuertaufe» – Belohnung im Logbuch abholen'; t.classList.add('show'); } window.__fw.barks.say?.('crit', 1); }); },
    stufe: async () => { await p.addStyleTag({ content: '#bossBar[hidden], #tframe[hidden] { display: none !important; }' }); await an('#lvlUp'); },
    gesunken: async () => { await an('#lvlUp', false); await an('#dead'); },
    banner: async () => { await an('#dead', false); await p.evaluate(() => { const b = document.querySelector('.pvp-banner'); b.className = 'pvp-banner k-red show'; b.innerHTML = '<b>Gesucht!</b><span>Auf deinen Kopf sind 850 Gold ausgesetzt</span>'; }); },
    uhr: async () => { await p.evaluate(() => document.querySelector('.pvp-banner').classList.remove('show')); await p.evaluate(() => { document.getElementById('clockChip').click(); }); },
    klein: async () => { await p.evaluate(() => { document.getElementById('clockChip').click(); }); await p.keyboard.press('k'); },
    mehrspieler: async () => { await p.keyboard.press('k'); await p.evaluate(() => document.querySelector('.mp-btn').click()); },
    karte: async () => { await p.evaluate(() => document.querySelector('.mp-btn').click()); await p.keyboard.press('m'); await p.waitForTimeout(500); },
    raetsel: async () => { await p.keyboard.press('Escape'); await p.evaluate(async () => { const { makeRiddle } = await import('/src/game/riddles.ts'); const r = window.__fw.riddleDlg; const d = makeRiddle(1, 'startbucht', 'in der Startbucht', 4, () => true); r.open(d); }).catch((e) => console.log('Rätsel:', e.message.slice(0, 120))); },
    einstellungen: async () => { await p.evaluate(() => { window.__fw.riddleDlg.close(); document.activeElement?.blur(); document.querySelector('.btn-log').click(); }); await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('[data-act="settings"], .m-gear')?.click()); },
  };
  for (const [k, f] of Object.entries(alles)) { await f(); if (nur.length && !nur.includes(k)) continue; await p.waitForTimeout(350); await p.screenshot({ path: `shots/${pre}_${k}.png` }); }
  await b.close(); console.log(pre, 'fertig');
})();
