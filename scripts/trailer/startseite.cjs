// Bilder und Video-Schleife der Startseite aus dem Trailer-Rohmaterial (record.cjs) bauen.
// Aufruf: node scripts/trailer/startseite.cjs <Rohmaterial-Ordner>   → public/start/{schleife.mp4,poster.webp,vorschau.jpg,bild/*.webp}
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const IN = path.resolve(process.argv[2] ?? 'clips'), OUT = path.join(__dirname, '..', '..', 'public', 'start'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'start-'));
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a]);
const bild = (shot, n) => path.join(IN, shot, String(n).padStart(4, '0') + '.jpg');
fs.mkdirSync(path.join(OUT, 'bild'), { recursive: true });
// [Einstellung, erstes Bild, Anzahl Bilder]: das Sonnige zuerst, weil es zugleich das Standbild ist
const TEILE = [['5-chemie/saeure', 40, 54], ['4-drache/frost', 0, 48], ['6-boss/sperrfeuer', 42, 50], ['2-schiffe/glimmertitan', 0, 34], ['3-rochen/treffer', 28, 46], ['1-meere/eis', 0, 21], ['1-meere/sternen', 0, 42]];
TEILE.forEach(([s, a, n], i) => ff('-framerate', '30', '-start_number', String(a), '-i', path.join(IN, s, '%04d.jpg'), '-frames:v', String(n), '-vf', 'scale=720:1280:flags=lanczos,hqdn3d=1.5:1.5:4:4', '-c:v', 'libx264', '-qp', '8', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', path.join(TMP, i + '.mp4')));
fs.writeFileSync(path.join(TMP, 'l.txt'), TEILE.map((_, i) => `file '${i}.mp4'\n`).join(''));
ff('-f', 'concat', '-i', path.join(TMP, 'l.txt'), '-an', '-c:v', 'libx264', '-preset', 'slower', '-crf', '32', '-pix_fmt', 'yuv420p', '-g', '60', '-movflags', '+faststart', path.join(OUT, 'schleife.mp4'));
ff('-i', bild('5-chemie/saeure', 40), '-vf', 'scale=720:-1:flags=lanczos', '-c:v', 'libwebp', '-quality', '68', path.join(OUT, 'poster.webp'));
const webp = (shot, n, filter, name, q = 74) => ff('-i', bild(shot, n), '-vf', filter, '-c:v', 'libwebp', '-quality', String(q), path.join(OUT, 'bild', name + '.webp'));
for (const [s, n] of [['kutter', 60], ['schoner', 12], ['sturmvogel', 12], ['flutbrecher', 12], ['leviathan', 15], ['glimmertitan', 24], ['glutbrecher', 24], ['sternenkoloss', 40]]) webp('2-schiffe/' + s, n, 'crop=1080:1296:0:360,scale=500:600:flags=lanczos', s);
webp('5-chemie/krebs', 20, 'crop=1080:810:0:560,scale=880:660:flags=lanczos', 'krebs'); webp('4-drache/feuer', 20, 'crop=1080:810:0:590,scale=880:660:flags=lanczos', 'drache'); webp('3-rochen/konter', 0, 'crop=1080:810:0:640,scale=880:660:flags=lanczos', 'rochen');
// Vorschaubild für geteilte Links (WhatsApp, Discord …)
ff('-i', bild('2-schiffe/glimmertitan', 24), '-vf', 'crop=1080:567:0:760,scale=1200:630:flags=lanczos', '-q:v', '4', path.join(OUT, 'vorschau.jpg'));
fs.rmSync(TMP, { recursive: true });
for (const f of ['schleife.mp4', 'poster.webp', 'vorschau.jpg', ...fs.readdirSync(path.join(OUT, 'bild')).map((x) => 'bild/' + x)]) console.log(f, (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB');
