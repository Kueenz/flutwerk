// Emuliert echtes GPU-Verhalten: pow() mit negativer Basis ergibt NaN. Zählt danach fast schwarze Pixel.
const { chromium } = require('playwright');
const name = process.argv[2] || 'strict';
const extra = process.argv[3] || '';
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  await p.addInitScript(() => {
    const lib = `
float strictPow(float a, float b){ return a < 0.0 ? uintBitsToFloat(0x7fc00000u) : pow(a, b); }
vec2 strictPow(vec2 a, vec2 b){ return vec2(strictPow(a.x, b.x), strictPow(a.y, b.y)); }
vec3 strictPow(vec3 a, vec3 b){ return vec3(strictPow(a.x, b.x), strictPow(a.y, b.y), strictPow(a.z, b.z)); }
vec4 strictPow(vec4 a, vec4 b){ return vec4(strictPow(a.x, b.x), strictPow(a.y, b.y), strictPow(a.z, b.z), strictPow(a.w, b.w)); }
`;
    const orig = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
      if (src.includes('#version 300 es') && src.includes('precision highp float;')) {
        src = src.replace(/\bpow\s*\(/g, 'strictPow(');
        src = src.replace('precision highp float;', 'precision highp float;\n' + lib);
      }
      return orig.call(this, sh, src);
    };
  });
  p.on('console', (m) => { if (/error|ERROR/.test(m.type() + m.text())) console.log('[c]', m.text().slice(0, 300)); });
  p.on('pageerror', (e) => console.log('[pe]', e.message));
  await p.goto('http://localhost:5173/?shot=1&hour=15&paused=1&tx=60&tz=-20&warp=3&ui=0&nearglim=0&zoom=45' + extra);
  await p.waitForFunction(() => window.__fw && window.__fw.ready, null, { timeout: 120000 });
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `shots/${name}.png` });
  const dark = await p.evaluate(() => {
    const c = document.getElementById('c');
    const tmp = document.createElement('canvas'); tmp.width = 240; tmp.height = 135;
    const x = tmp.getContext('2d'); x.drawImage(c, 0, 0, 240, 135);
    const d = x.getImageData(0, 0, 240, 135).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 12) n++;
    return (100 * n / (240 * 135)).toFixed(1);
  });
  console.log(name, 'fast schwarze Pixel:', dark + '%');
  await b.close();
})();
