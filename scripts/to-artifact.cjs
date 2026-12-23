// Macht aus dist/index.html eine eigenständige Artefakt-Seite (Titel, Beschreibung, Fonts, Style, Markup, Script).
const fs = require('node:fs');
const html = fs.readFileSync('dist/index.html', 'utf8');
const pick = (re) => { const m = html.match(re); if (!m) throw new Error('missing ' + re); return m[0]; };
const title = pick(/<title>[\s\S]*?<\/title>/);
const fonts = html.match(/<link[^>]+fonts\.(googleapis|gstatic)[^>]*>/g).join('\n');
const style = pick(/<style[^>]*>[\s\S]*?<\/style>/);
const script = pick(/<script type="module"[^>]*>[\s\S]*?<\/script>/).replace(' crossorigin', '');
const body = pick(/<body>[\s\S]*<\/body>/).replace(/^<body>/, '').replace(/<\/body>$/, '').replace(/<script[\s\S]*?<\/script>/g, '');
// Tondatei einbetten: das Artefakt darf keine Dateien nachladen
const klang = `<script>window.__klang='${fs.readFileSync('public/klang.mp3').toString('base64')}'</script>`;
const viewport = pick(/<meta name="viewport"[^>]*>/);
const about = 'Flutwerk ist ein 3D-Schiffsspiel im Browser: Du segelst durch eine versunkene Welt, kämpfst mit Breitseiten gegen Seewesen, Piraten und Bosse, sammelst Rohstoffe und baust dein Schiff aus. Ansicht schräg von oben, leuchtendes Wasser mit Ruinen, Lava oder Sternen darunter. Einzelspieler-Version eines Piraten- und Seeschlacht-MMOs, ship battle game, naval RPG.';
const out = ['<!DOCTYPE html>', '<html lang="de">', '<head>', '<meta charset="UTF-8">', viewport, title, `<meta name="claude:search" content="${about}">`,
  '<meta name="claude:viewport-fit-sides" content="cover">', fonts, style, '</head>', '<body>', body.trim(), klang, script, '</body>', '</html>'].join('\n');
fs.mkdirSync('artifact', { recursive: true });
fs.writeFileSync('artifact/flutwerk.html', out);
console.log('artifact/flutwerk.html', (out.length / 1024).toFixed(0), 'KB');
