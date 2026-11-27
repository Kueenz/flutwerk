// Macht aus dist/index.html ein Artefakt-Fragment (Titel, Fonts, Style, Markup, Script).
const fs = require('node:fs');
const html = fs.readFileSync('dist/index.html', 'utf8');
const pick = (re) => { const m = html.match(re); if (!m) throw new Error('missing ' + re); return m[0]; };
const title = pick(/<title>[\s\S]*?<\/title>/);
const fonts = html.match(/<link[^>]+fonts\.(googleapis|gstatic)[^>]*>/g).join('\n');
const style = pick(/<style[^>]*>[\s\S]*?<\/style>/);
const script = pick(/<script type="module"[^>]*>[\s\S]*?<\/script>/).replace(' crossorigin', '');
const body = pick(/<body>[\s\S]*<\/body>/).replace(/^<body>/, '').replace(/<\/body>$/, '').replace(/<script[\s\S]*?<\/script>/g, '');
const out = [title, '<meta name="claude:viewport-fit-sides" content="cover">', fonts, style, body.trim(), script].join('\n');
fs.mkdirSync('artifact', { recursive: true });
fs.writeFileSync('artifact/flutwerk.html', out);
console.log('artifact/flutwerk.html', (out.length / 1024).toFixed(0), 'KB');
