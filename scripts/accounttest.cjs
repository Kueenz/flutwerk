// Konten im Browser: Konto erstellen, Spielstand sichern, auf zweitem Gerät anmelden (Stand kommt mit),
// Konflikt zwischen zwei Geräten, Neuladen mit Konflikt. Vorher: Server mit frischem DATA_DIR starten.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:2567/';
const NAME = process.env.NAME || `Ole${Date.now() % 100000}`;
(async () => {
  const browsers = []; // je Gerät ein eigener Browser (eigener Grafikprozess)
  const errors = [];
  const dev = async (label) => {
    const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); browsers.push(b);
    const ctx = await b.newContext({ viewport: { width: 640, height: 420 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(label + ': ' + e.message));
    await p.goto(BASE + '?hour=12&quality=1');
    await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
    return p;
  };
  const openMp = async (p) => { await p.evaluate(() => { const d = document.querySelector('.mp-dlg'); if (d.hidden) document.querySelector('.mp-btn').click(); }); await p.waitForTimeout(300); };
  const api = async (p, path) => p.evaluate(async (path) => { const s = JSON.parse(localStorage.getItem('flutwerk-account')); const r = await fetch(`${s.base}/api/${path}`, { headers: { authorization: `Bearer ${s.token}` } }); return r.json(); }, path);
  const tap = (p, sel) => p.evaluate((sel) => { const el = document.querySelector(sel); el?.click(); return !!el; }, sel);
  const ok = (c, msg) => { console.log(c ? '✓' : '✗', msg); if (!c) process.exitCode = 1; };

  // Gerät A: Konto erstellen
  const A = await dev('A');
  await A.evaluate(() => { window.__fw.prog.gold = 4321; });
  await openMp(A);
  await A.click('[data-mp="acc-mreg"]');
  await A.fill('#accName', NAME); await A.fill('#accPass', 'geheim123');
  await A.click('[data-mp="acc-go"]');
  await A.waitForSelector('.acc-me', { timeout: 15000 });
  ok((await A.textContent('.acc-me')).includes(NAME), 'A: Konto erstellt, Name angezeigt');
  let srv = await api(A, 'save');
  ok(srv.save && JSON.parse(srv.save).gold === 4321, `A: Spielstand im Konto (Gold ${srv.save && JSON.parse(srv.save).gold})`);
  // A spielt weiter → sichern
  await A.evaluate(() => { window.__fw.prog.gold = 5555; window.__fw.prog.level = 3; });
  await tap(A, '[data-mp="acc-save"]'); await A.waitForTimeout(1500);
  srv = await api(A, 'save');
  ok(JSON.parse(srv.save).gold === 5555, `A: «Jetzt sichern» → Gold ${JSON.parse(srv.save).gold}`);
  if (process.env.OUT) await A.screenshot({ path: `${process.env.OUT}/acc-a.png` });

  // Gerät B: frisch, anmelden → Konto-Stand wird geladen (Seite lädt neu)
  const B = await dev('B');
  await openMp(B);
  await B.fill('#accName', NAME.toLowerCase()); await B.fill('#accPass', 'geheim123');
  await Promise.all([B.waitForNavigation({ timeout: 60000 }), B.click('[data-mp="acc-go"]')]);
  await B.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  const bp = await B.evaluate(() => ({ gold: window.__fw.prog.gold, level: window.__fw.prog.level }));
  ok(bp.gold === 5555 && bp.level === 3, `B: nach Anmelden Konto-Stand geladen (Gold ${bp.gold}, Stufe ${bp.level})`);

  // B spielt und sichert; A (veraltet) sichert danach → Konflikt
  await B.evaluate(() => { window.__fw.prog.gold = 9999; });
  await openMp(B); await tap(B, '[data-mp="acc-save"]'); await B.waitForTimeout(1500);
  await A.evaluate(() => { window.__fw.prog.gold = 1111; });
  await tap(A, '[data-mp="acc-save"]'); await A.waitForTimeout(2500);
  srv = await api(A, 'save');
  ok(JSON.parse(srv.save).gold === 9999, `Konflikt: A überschreibt B nicht (Konto-Gold ${JSON.parse(srv.save).gold})`);
  const st = await A.evaluate(() => document.querySelector('.mp-acc')?.textContent ?? '');
  ok(/Konto-Stand laden/.test(st), 'A: Konflikt-Auswahl angezeigt');
  if (process.env.OUT) await A.screenshot({ path: `${process.env.OUT}/acc-conflict.png` });

  // A lädt neu: der veraltete Stand darf das Konto weiterhin nicht überschreiben
  await A.reload(); await A.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  await A.waitForTimeout(1500);
  await openMp(A);
  const st2 = await A.evaluate(() => document.querySelector('.mp-acc')?.textContent ?? '');
  ok(/Konto-Stand laden/.test(st2), 'A nach Neuladen: Konflikt bleibt bestehen');
  // A nimmt den Konto-Stand
  const navA = A.waitForNavigation({ timeout: 90000 });
  console.log('  Knopf gefunden:', await tap(A, '[data-mp="acc-pullc"]'), '· Konto:', await A.evaluate(() => JSON.stringify({ st: window.__fw.account.status, c: window.__fw.account.conflict })));
  await navA;
  await A.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  ok((await A.evaluate(() => window.__fw.prog.gold)) === 9999, 'A: Konto-Stand übernommen');

  // Mehrspieler: Name kommt vom Konto, Gast mit gleichem Namen wird umbenannt
  await A.evaluate(() => { document.querySelector('.mp-btn').click(); });
  await A.waitForTimeout(300);
  await tap(A, '[data-mp="go"]');
  await A.waitForFunction(() => window.__fw.net.online, null, { timeout: 30000 });
  ok((await A.evaluate(() => window.__fw.net.myName)) === NAME, `MP: Name vom Konto (${await A.evaluate(() => window.__fw.net.myName)})`);
  await B.close();
  const G = await dev('G');
  await G.evaluate((n) => { localStorage.setItem('flutwerk-name', n); }, NAME);
  await openMp(G);
  await G.fill('#mpName', NAME);
  await tap(G, '[data-mp="go"]');
  await G.waitForFunction(() => window.__fw.net.online, null, { timeout: 120000 });
  ok((await G.evaluate(() => window.__fw.net.myName)).endsWith('(Gast)'), `Gast mit Kontonamen → «${await G.evaluate(() => window.__fw.net.myName)}»`);
  console.log('Fehler:', errors.length ? errors : 'keine');
  await Promise.all(browsers.map((q) => q.close()));
})().catch((e) => { console.error(e); process.exit(1); });
