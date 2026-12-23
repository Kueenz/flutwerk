// Weitere Illustrationen: Album-Stücke (Legenden, Relikte, Kalmartinte), Bomben, Event-Symbole.
let uid = 0;
const id = (p: string) => `${p}x${++uid}`;
const svg = (vb: string, body: string, cls = '') => `<svg class="${cls}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
const sparkle = (x: number, y: number, s: number, c = '#fff') => `<path d="M${x} ${y - s} L${x + s * 0.28} ${y - s * 0.28} L${x + s} ${y} L${x + s * 0.28} ${y + s * 0.28} L${x} ${y + s} L${x - s * 0.28} ${y + s * 0.28} L${x - s} ${y} L${x - s * 0.28} ${y - s * 0.28} Z" fill="${c}"/>`;

/** Schillernde Variante eines Symbols: Farbverschiebung plus Funkeln */
export function shinyWrap(icon: string) {
  return icon.replace('<svg class="', '<svg style="filter:hue-rotate(160deg) saturate(1.7) brightness(1.08)" class="shiny-ic ')
    .replace('</svg>', `${sparkle(50, 12, 6)}${sparkle(12, 46, 4, '#ffe8ff')}${sparkle(54, 50, 3, '#e0ffff')}</svg>`);
}

/** Symbole für neue Sammelstücke; null = gibt es hier nicht */
export function iconItem(k: string): string | null {
  const g = id('i');
  switch (k) {
    case 'perlmuttherz': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="40%" cy="35%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#ffe0f4"/><stop offset=".75" stop-color="#c8e8ff"/><stop offset="1" stop-color="#b89ad8"/></radialGradient></defs>
      <circle cx="32" cy="32" r="29" fill="#ffd6f4" opacity=".18"/><path d="M32 54 Q8 38 10 22 Q12 10 24 10 Q30 10 32 18 Q34 10 40 10 Q52 10 54 22 Q56 38 32 54 Z" fill="url(#${g})" stroke="#a88ac8" stroke-width="1.6"/>
      <path d="M18 22 Q22 16 28 18" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>${sparkle(46, 20, 4)}`);
    case 'sternenschuppe': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8aa8ff"/><stop offset="1" stop-color="#1a2470"/></linearGradient></defs>
      <path d="M32 6 Q54 18 54 36 Q54 56 32 58 Q10 56 10 36 Q10 18 32 6 Z" fill="url(#${g})" stroke="#c8d8ff" stroke-width="1.6"/>
      <path d="M14 30 Q32 22 50 30 M12 42 Q32 34 52 42" stroke="#6a84e8" stroke-width="1.4" fill="none"/>
      ${sparkle(26, 22, 4)}${sparkle(40, 34, 3, '#cfe0ff')}${sparkle(30, 46, 3.5, '#fff8c0')}${sparkle(44, 18, 2)}`);
    case 'ankerbrecherschere': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8c4d0"/><stop offset=".6" stop-color="#5a6670"/><stop offset="1" stop-color="#2a3036"/></linearGradient></defs>
      <path d="M12 54 Q14 34 30 26 Q34 10 50 8 Q58 14 52 22 Q44 20 40 28 Q52 26 56 34 Q48 42 38 36 Q30 46 22 56 Z" fill="url(#${g})" stroke="#1a1e22" stroke-width="1.6"/>
      <path d="M6 14 h10 M11 9 v10 M6 14 a5 5 0 0 0 10 0" stroke="#c9a25a" stroke-width="2" fill="none"/><circle cx="11" cy="7" r="2" fill="none" stroke="#c9a25a" stroke-width="1.6"/>
      <path d="M20 46 l4 -2 M26 40 l4 -2" stroke="#ffb070" stroke-width="2"/>`);
    case 'goldwurmzahn': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c0"/><stop offset=".5" stop-color="#e8b830"/><stop offset="1" stop-color="#8a6010"/></linearGradient></defs>
      <path d="M20 8 Q50 12 50 40 Q50 54 42 58 Q38 40 30 30 Q22 22 20 8 Z" fill="url(#${g})" stroke="#6a4a08" stroke-width="1.5"/>
      <rect x="10" y="40" width="12" height="12" fill="#d8a828" stroke="#6a4a08" transform="rotate(12 16 46)"/><rect x="40" y="10" width="8" height="8" fill="#e8c040" stroke="#6a4a08" transform="rotate(-10 44 14)"/>${sparkle(36, 24, 3.5)}`);
    case 'nordlichtschuppe': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9affd8"/><stop offset=".5" stop-color="#2ab88a"/><stop offset="1" stop-color="#5a3a9a"/></linearGradient></defs>
      <path d="M32 6 Q54 18 54 36 Q54 56 32 58 Q10 56 10 36 Q10 18 32 6 Z" fill="url(#${g})" stroke="#d8fff0" stroke-width="1.6"/>
      <path d="M14 28 Q22 20 30 28 T46 28 T56 26 M12 40 Q22 32 32 40 T52 40" stroke="#c8ffe8" stroke-width="2" fill="none" opacity=".8"/>${sparkle(40, 18, 3.5, '#e8fff4')}`);
    case 'roehrenwurmkrone': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6a7a"/><stop offset="1" stop-color="#a8121e"/></linearGradient></defs>
      <rect x="26" y="34" width="12" height="26" rx="4" fill="#f2ece0" stroke="#8a8070" stroke-width="1.4"/>
      ${[-24, -14, -5, 5, 14, 24].map((a) => `<path d="M32 36 Q${32 + a * 0.6} 20 ${32 + a} ${10 + Math.abs(a) * 0.4}" stroke="url(#${g})" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}
      ${sparkle(46, 12, 3)}`);
    case 'zitterorgan': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfeaff"/><stop offset="1" stop-color="#2a6a9a"/></linearGradient></defs>
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M14 ${14 + i * 9} Q32 ${8 + i * 9} 50 ${14 + i * 9} V${20 + i * 9} Q32 ${14 + i * 9} 14 ${20 + i * 9} Z" fill="url(#${g})" stroke="#123450" stroke-width="1.3"/>`).join('')}
      <path d="M36 4 L26 28 H34 L24 58 L46 24 H37 L44 4 Z" fill="#fff6b0" stroke="#b88a10" stroke-width="1.4"/>`);
    case 'drachenschuppe': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a4a"/><stop offset=".5" stop-color="#b03a22"/><stop offset="1" stop-color="#4a1410"/></linearGradient></defs>
      <path d="M32 5 Q54 14 54 34 Q50 52 32 60 Q14 52 10 34 Q10 14 32 5 Z" fill="url(#${g})" stroke="#2a0a08" stroke-width="1.8"/><path d="M32 8 V56 M18 18 Q24 32 32 40 Q40 32 46 18 M14 34 Q22 46 32 52 Q42 46 50 34" stroke="#ffc07a" stroke-width="1.8" fill="none" opacity=".75"/>${sparkle(23, 20, 3.5, '#fff0d0')}`);
    case 'silberflosse': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#b8c8d8"/><stop offset="1" stop-color="#5a6a80"/></linearGradient></defs>
      <path d="M8 50 Q12 16 56 8 Q46 20 50 28 Q38 28 38 40 Q26 38 24 52 Q16 46 8 50 Z" fill="url(#${g})" stroke="#2e3a4a" stroke-width="1.7"/><path d="M12 46 Q22 24 48 13 M16 46 Q30 32 46 26 M22 47 Q30 38 36 37" stroke="#fff" stroke-width="1.6" fill="none" opacity=".8"/>${sparkle(44, 44, 5, '#e8f6ff')}${sparkle(20, 16, 3)}`);
    case 'aschenkrone': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a6468"/><stop offset="1" stop-color="#1e1a1e"/></linearGradient></defs>
      <path d="M8 50 L10 20 L21 34 L26 8 L34 30 L46 10 L46 34 L56 20 L54 50 Z" fill="url(#${g})" stroke="#0c0a0c" stroke-width="1.8"/><path d="M12 44 H52 M16 38 L21 44 L28 36 L34 44 L40 36 L46 44" stroke="#ff7a2a" stroke-width="2.2" fill="none"/>
      ${[[26, 10], [46, 12], [10, 22], [55, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#ffb04a"/>`).join('')}<path d="M8 50 H54 V57 H8 Z" fill="#3a3236" stroke="#0c0a0c" stroke-width="1.6"/>`);
    case 'galaxienherz': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="50%" cy="45%"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="#ffc8f4"/><stop offset=".6" stop-color="#6a3ad8"/><stop offset="1" stop-color="#120a3a"/></radialGradient></defs>
      <path d="M32 58 Q6 40 8 22 Q12 6 26 10 Q31 12 32 18 Q33 12 38 10 Q52 6 56 22 Q58 40 32 58 Z" fill="url(#${g})" stroke="#0a0628" stroke-width="1.8"/>
      <path d="M32 30 Q42 24 46 32 Q46 42 34 42 Q20 40 20 28 Q24 16 38 18" stroke="#fff" stroke-width="1.8" fill="none" opacity=".8"/>${sparkle(18, 22, 3)}${sparkle(46, 20, 3.5, '#ffe8ff')}${sparkle(32, 50, 2.6)}`);
    case 'donnerschere': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8f0ff"/><stop offset=".6" stop-color="#7a8aa8"/><stop offset="1" stop-color="#2a3448"/></linearGradient></defs>
      <path d="M12 54 Q14 34 30 26 Q34 10 50 8 Q58 14 52 22 Q44 20 40 28 Q52 26 56 34 Q48 42 38 36 Q30 46 22 56 Z" fill="url(#${g})" stroke="#1a2030" stroke-width="1.6"/>
      <path d="M8 10 L16 22 L11 23 L19 36" stroke="#ffe86a" stroke-width="2.6" fill="none" stroke-linejoin="round"/>${sparkle(46, 30, 3, '#cfe8ff')}`);
    case 'kalmartinte': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#6a4a2e"/><stop offset=".5" stop-color="#9a6a3e"/><stop offset="1" stop-color="#5a3a24"/></linearGradient></defs>
      <ellipse cx="32" cy="58" rx="16" ry="3" fill="#000" opacity=".3"/><path d="M16 16 Q14 34 16 54 H48 Q50 34 48 16 Z" fill="url(#${g})" stroke="#2a180c" stroke-width="2"/>
      <path d="M15 24 H49 M15 46 H49" stroke="#2b2e33" stroke-width="4"/><ellipse cx="32" cy="16" rx="16" ry="4" fill="#120818" stroke="#2a180c" stroke-width="2"/>
      <path d="M28 14 Q30 4 36 6 Q34 10 38 12" stroke="#2a1036" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 30 Q32 26 38 30 Q36 40 32 40 Q28 40 26 30 Z" fill="#7a3a8a" opacity=".85"/>`);
    case 'kompass': return svg('0 0 64 64', `<circle cx="32" cy="32" r="24" fill="#c9a25a" stroke="#6a4a1a" stroke-width="2.5"/><circle cx="32" cy="32" r="18" fill="#f4ead2"/>
      <path d="M32 16 L36 32 L32 48 L28 32 Z" fill="#c94a32"/><path d="M32 32 L36 32 L32 48 L28 32 Z" fill="#2a3a4a"/><circle cx="32" cy="32" r="2.5" fill="#6a4a1a"/><text x="32" y="22" font-size="6" text-anchor="middle" fill="#6a4a1a" font-weight="700">N</text><circle cx="32" cy="6" r="3" fill="none" stroke="#c9a25a" stroke-width="2"/>`);
    case 'taucheruhr': return svg('0 0 64 64', `<rect x="24" y="2" width="16" height="14" rx="3" fill="#2a3a44"/><rect x="24" y="48" width="16" height="14" rx="3" fill="#2a3a44"/>
      <circle cx="32" cy="32" r="19" fill="#1a2228" stroke="#9aa3aa" stroke-width="4"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => { const a = (i / 12) * Math.PI * 2; return `<circle cx="${32 + Math.sin(a) * 13}" cy="${32 - Math.cos(a) * 13}" r="${i % 3 ? 1.2 : 2}" fill="#9fffc8"/>`; }).join('')}
      <path d="M32 32 V21 M32 32 L40 36" stroke="#9fffc8" stroke-width="2.4" stroke-linecap="round"/>`);
    case 'gluehbirne': return svg('0 0 64 64', `<defs><radialGradient id="${g}"><stop offset="0" stop-color="#fff8c0" stop-opacity=".9"/><stop offset="1" stop-color="#fff8c0" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="26" r="24" fill="url(#${g})"/>
      <path d="M32 6 Q48 6 48 24 Q48 34 40 40 V46 H24 V40 Q16 34 16 24 Q16 6 32 6 Z" fill="#e8f8ff" fill-opacity=".55" stroke="#c8d8e0" stroke-width="2"/>
      <path d="M27 40 V30 L30 24 L32 30 L34 24 L37 30 V40" stroke="#ffb040" stroke-width="1.8" fill="none"/><rect x="24" y="46" width="16" height="10" fill="#9aa3aa"/><path d="M24 49 H40 M24 53 H40" stroke="#5a6068" stroke-width="1.5"/>`);
    case 'sextant': return svg('0 0 64 64', `<path d="M10 50 L32 8 L54 50 Q32 62 10 50 Z" fill="none" stroke="#c9a25a" stroke-width="3"/><path d="M12 50 Q32 60 52 50" stroke="#8a6a2a" stroke-width="6" fill="none"/>
      ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${16 + i * 5.3} ${51 + Math.sin((i / 6) * Math.PI) * 4} v3" stroke="#f4ead2" stroke-width="1"/>`).join('')}<path d="M32 8 L40 52" stroke="#d8dde2" stroke-width="2.5"/><rect x="24" y="22" width="8" height="6" fill="#9fd8ff" stroke="#6a4a1a"/><circle cx="32" cy="8" r="3" fill="#c9a25a"/>`);
    case 'kolben': return svg('0 0 64 64', `<path d="M27 6 H37 M28 6 V24 Q12 30 12 44 Q12 58 32 58 Q52 58 52 44 Q52 30 36 24 V6" fill="#dff8ff" fill-opacity=".25" stroke="#e8f8ff" stroke-width="2.5"/>
      <path d="M14 42 Q32 38 50 42 Q52 56 32 56 Q12 56 14 42 Z" fill="#6fe0a8"/><circle cx="26" cy="48" r="2" fill="#fff" opacity=".7"/><circle cx="36" cy="46" r="1.5" fill="#fff" opacity=".6"/><path d="M20 32 Q22 28 26 28" stroke="#fff" stroke-width="2" fill="none" opacity=".6"/>`);
    case 'tafel': return svg('0 0 64 64', `<path d="M6 12 L58 8 L56 52 L30 56 L22 48 L8 50 Z" fill="#2a3a34" stroke="#6b4a2e" stroke-width="3"/>
      ${[['H', 12, 20], ['He', 44, 18], ['Li', 12, 30], ['C', 26, 30], ['N', 36, 30], ['O', 46, 30], ['Na', 12, 42], ['Fe', 30, 42]].map(([t, x, y]) => `<rect x="${(x as number) - 1}" y="${(y as number) - 7}" width="10" height="9" fill="none" stroke="#e8e4d0" stroke-width=".8" opacity=".6"/><text x="${(x as number) + 4}" y="${y}" font-size="6" text-anchor="middle" fill="#f4f0e0" font-weight="700">${t}</text>`).join('')}`);
    case 'muenze': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="40%" cy="35%"><stop offset="0" stop-color="#e8a070"/><stop offset="1" stop-color="#8a4a2a"/></radialGradient></defs>
      <circle cx="32" cy="32" r="24" fill="url(#${g})" stroke="#5a2a14" stroke-width="2"/><circle cx="32" cy="32" r="18" fill="none" stroke="#5a2a14" stroke-width="1.2" opacity=".6"/>
      <path d="M14 40 Q20 34 26 42 Q30 48 22 52 Q14 50 14 40 Z M40 14 Q50 16 52 26 Q46 26 40 20 Z" fill="#4ab898" opacity=".9"/><text x="32" y="37" font-size="13" text-anchor="middle" fill="#5a2a14" font-weight="800">5</text>`);
    case 'akku': return svg('0 0 64 64', `<rect x="10" y="18" width="44" height="36" rx="4" fill="#2b2e33" stroke="#0e1012" stroke-width="2"/><rect x="16" y="12" width="8" height="6" fill="#c94a32"/><rect x="40" y="12" width="8" height="6" fill="#9aa3aa"/>
      <text x="20" y="11" font-size="8" text-anchor="middle" fill="#ff8a6a" font-weight="800">+</text><text x="44" y="11" font-size="9" text-anchor="middle" fill="#c8d0d8" font-weight="800">−</text>
      <rect x="14" y="26" width="36" height="8" fill="#ffd24a"/><text x="32" y="32.5" font-size="6" text-anchor="middle" fill="#2b2e33" font-weight="800">Pb · 12 V</text><path d="M18 42 H46 M18 47 H40" stroke="#4a5058" stroke-width="2"/>`);
  }
  return null;
}

/** Bomben für Mörser und Labor */
export function iconBomb(k: string) {
  const g = id('b');
  const c: Record<string, string[]> = { splitter: ['#9aa0a8', '#3a3e44', '#111'], thermit: ['#ffd0a0', '#c8602a', '#4a1a08'], natrium: ['#ffffff', '#ddd8c8', '#8a8470'], phosphor: ['#ffffff', '#e8ffd8', '#8ac080'] };
  const [a, b, d] = c[k] ?? c.splitter;
  const mark = k === 'thermit' ? '<text x="32" y="44" font-size="9" text-anchor="middle" fill="#ffe0b0" font-weight="800">Fe/Al</text>'
    : k === 'natrium' ? '<text x="32" y="44" font-size="11" text-anchor="middle" fill="#6a6450" font-weight="800">Na</text>'
    : k === 'phosphor' ? '<text x="32" y="44" font-size="11" text-anchor="middle" fill="#4a7a40" font-weight="800">P₄</text>'
    : '<path d="M24 38 l6 4 l-2 6 M38 36 l-4 6 l5 3" stroke="#8a9098" stroke-width="1.5" fill="none"/>';
  return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="38%" cy="34%"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${d}"/></radialGradient></defs>
    <ellipse cx="32" cy="58" rx="16" ry="3.5" fill="#000" opacity=".3"/><circle cx="32" cy="38" r="19" fill="url(#${g})"/><rect x="27" y="14" width="10" height="8" rx="2" fill="#5a6068"/>
    <path d="M32 14 Q34 6 42 6" stroke="#c8a070" stroke-width="2.4" fill="none"/>${sparkle(44, 6, 5, '#ffd060')}${mark}<ellipse cx="25" cy="30" rx="5" ry="3.5" fill="#fff" opacity=".3"/>`);
}

/** Symbol je Event (für Kalender und Hinweis) */
export function iconEvent(id0: string, color: string) {
  const s = `stroke="${color}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const body: Record<string, string> = {
    glimmerflut: `<path d="M32 8 L44 30 L32 56 L20 30 Z" ${s}/><path d="M20 30 H44 M32 8 V56" ${s} opacity=".6"/>`,
    nebelnacht: `<path d="M10 26 H40 M16 34 H52 M8 42 H38 M22 50 H50" ${s}/><path d="M44 10 A10 10 0 1 0 54 22 A8 8 0 0 1 44 10 Z" fill="${color}" opacity=".8"/>`,
    schillerzeit: `${sparkle(32, 32, 18, color)}${sparkle(50, 14, 6, '#fff')}${sparkle(14, 50, 5, '#fff')}`,
    legendenjagd: `<path d="M12 44 Q22 20 34 32 Q46 44 54 18" ${s}/><circle cx="52" cy="16" r="4" fill="${color}"/><path d="M8 52 Q32 46 56 52" ${s} opacity=".6"/>`,
    kaperfahrt: `<path d="M14 40 H50 L44 50 H20 Z" fill="${color}" opacity=".85"/><path d="M32 40 V8 M32 10 L50 22 L32 30" ${s}/><path d="M22 16 l4 4 m0 -4 l-4 4" ${s}/>`,
    sturmfront: `<path d="M14 30 Q14 18 26 18 Q30 8 42 12 Q54 12 52 26 Q58 30 52 36 H16 Q10 34 14 30 Z" ${s}/><path d="M34 38 L28 48 H36 L30 58" ${s}/>`,
    kalmar: `<path d="M32 8 Q48 12 46 32 Q44 40 32 40 Q20 40 18 32 Q16 12 32 8 Z" fill="${color}" opacity=".85"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${22 + i * 5} 40 q${i % 2 ? 4 : -4} 8 ${i % 2 ? -2 : 2} 16" ${s}/>`).join('')}<circle cx="27" cy="26" r="3" fill="#fff"/><circle cx="37" cy="26" r="3" fill="#fff"/>`,
    goldflotte: `<path d="M12 40 H52 L46 52 H18 Z" fill="${color}" opacity=".9"/><path d="M24 40 V12 M40 40 V16 M24 14 Q34 20 24 30 M40 18 Q50 24 40 34" ${s}/><circle cx="32" cy="46" r="3" fill="#2a1a04"/>${sparkle(52, 12, 5, '#fff6c0')}`,
    flutfest: `${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i / 8) * Math.PI * 2; return `<path d="M${32 + Math.cos(a) * 8} ${28 + Math.sin(a) * 8} L${32 + Math.cos(a) * 20} ${28 + Math.sin(a) * 20}" ${s}/>`; }).join('')}<circle cx="32" cy="28" r="4" fill="${color}"/><path d="M32 40 V58" ${s} opacity=".5"/>`,
  };
  return svg('0 0 64 64', body[id0] ?? body.glimmerflut, 'ev-ic');
}

/** PvP-Rang als Abzeichen: Schild mit Winkeln (Stufe), Totenkopf ab «Schrecken», Krone für den Admiral */
export function iconRank(i: number, color: string, locked = false) {
  const g = id('rk');
  const chev = Math.min(i, 3);
  const body = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${locked ? '#3a4650' : '#20303e'}"/><stop offset="1" stop-color="#0c1620"/></linearGradient></defs>
    <path d="M32 4 L56 12 V30 Q56 50 32 60 Q8 50 8 30 V12 Z" fill="url(#${g})" stroke="${locked ? '#5a6a74' : color}" stroke-width="2.6"/>
    ${Array.from({ length: chev }, (_, k) => `<path d="M18 ${40 - k * 8} L32 ${32 - k * 8} L46 ${40 - k * 8}" stroke="${locked ? '#5a6a74' : color}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
    ${i === 0 ? `<circle cx="32" cy="30" r="7" fill="none" stroke="${locked ? '#5a6a74' : color}" stroke-width="3"/><path d="M32 23 V42 M25 37 Q32 44 39 37" stroke="${locked ? '#5a6a74' : color}" stroke-width="2.6" fill="none"/>` : ''}
    ${i >= 4 ? `<g transform="translate(32 17)" fill="${locked ? '#5a6a74' : color}"><circle r="6.5"/><rect x="-4" y="4" width="8" height="4" rx="1"/><circle cx="-2.4" cy="-0.5" r="1.7" fill="#0c1620"/><circle cx="2.4" cy="-0.5" r="1.7" fill="#0c1620"/></g>` : ''}
    ${i >= 5 ? `<path d="M20 8 L24 2 L28 7 L32 0 L36 7 L40 2 L44 8 Z" fill="${locked ? '#5a6a74' : '#ffd66e'}"/>` : ''}
    ${!locked && i >= 3 ? sparkle(52, 10, 4, '#fff') : ''}`;
  return svg('0 0 64 64', body, `rank-ic${locked ? ' locked' : ''}`);
}

/** Kopfbilder für die neuen Reiter */
export function bannerArt2(kind: string) {
  const g = id('bn');
  const vb = '0 0 360 150';
  if (kind === 'sammlung') {
    const card = (x: number, y: number, r: number, c: string, inner: string) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-30" y="-40" width="60" height="80" rx="6" fill="#f4ead2" stroke="#8a6a2a" stroke-width="2"/><rect x="-24" y="-34" width="48" height="50" rx="4" fill="${c}"/>${inner}<path d="M-20 26 H20 M-14 32 H14" stroke="#8a6a2a" stroke-width="2"/></g>`;
    return svg(vb, `<defs><radialGradient id="${g}" cx="60%" cy="30%" r="60%"><stop offset="0" stop-color="#ffd6f4" stop-opacity=".55"/><stop offset="1" stop-color="#ffd6f4" stop-opacity="0"/></radialGradient></defs>
      <rect width="360" height="150" fill="url(#${g})"/>
      ${card(150, 84, -12, '#1a3a5a', `<circle cx="0" cy="-10" r="14" fill="#8ff4ff" opacity=".85"/>`)}
      ${card(222, 78, 4, '#3a1a4a', `<path d="M0 -24 L8 -10 L0 4 L-8 -10 Z" fill="#ffd24a"/>`)}
      ${card(292, 88, 16, '#2a4a2a', `<path d="M-12 -2 Q0 -28 12 -2 Z" fill="#ff9cf2"/>`)}
      ${sparkle(190, 30, 8, '#fff6c0')}${sparkle(330, 40, 6, '#e0ffff')}${sparkle(120, 34, 5, '#ffe0ff')}`);
  }
  if (kind === 'ruhm') {
    // zwei Schiffe im Gefecht, Pulverdampf, Kopfgeld-Plakat
    const ship = (x: number, flip: number, sail: string) => `<g transform="translate(${x} 104) scale(${flip} 1)"><path d="M-34 0 H34 L26 14 H-26 Z" fill="#3a2414"/><path d="M-6 0 V-56 M14 0 V-44" stroke="#2a1a0e" stroke-width="3"/><path d="M-6 -54 Q12 -40 -6 -16 Z M14 -42 Q28 -32 14 -12 Z" fill="${sail}"/>${[-22, -10, 2, 14].map((gx) => `<circle cx="${gx}" cy="6" r="2.2" fill="#120a04"/>`).join('')}</g>`;
    return svg(vb, `<defs><radialGradient id="${g}" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#ff7a4a" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a4a" stop-opacity="0"/></radialGradient></defs>
      <rect width="360" height="150" fill="url(#${g})"/>
      ${ship(140, 1, '#e9dcc0')}${ship(300, -1, '#2a2a2e')}
      ${[0, 1, 2, 3].map((k) => `<circle cx="${186 + k * 18}" cy="${100 - (k % 2) * 6}" r="${9 + k * 2}" fill="#d8d0c0" opacity="${0.55 - k * 0.1}"/>`).join('')}
      <path d="M176 104 L240 98" stroke="#ffd66e" stroke-width="2" stroke-dasharray="3 5"/><circle cx="244" cy="98" r="4" fill="#ff9a4a"/>
      <g transform="translate(46 30) rotate(-6)"><rect width="56" height="72" rx="3" fill="#efe2c4" stroke="#8a6a2a" stroke-width="2"/><text x="28" y="16" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="11" text-anchor="middle" fill="#8a1a10">GESUCHT</text><circle cx="28" cy="36" r="11" fill="#c8b088"/><path d="M17 60 H39" stroke="#8a6a2a" stroke-width="2"/><text x="28" y="56" font-family="Barlow Condensed, sans-serif" font-weight="700" font-size="9" text-anchor="middle" fill="#3a2414">850 G</text></g>
      <path d="M0 132 Q40 124 80 132 T160 132 T240 132 T360 132 V150 H0 Z" fill="#0e3a52"/>${sparkle(330, 30, 5, '#ffd66e')}`);
  }
  if (kind === 'events') {
    return svg(vb, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1448"/><stop offset="1" stop-color="#0a1a2c" stop-opacity="0"/></linearGradient></defs>
      <rect width="360" height="150" fill="url(#${g})"/>
      <circle cx="300" cy="36" r="16" fill="#fff2c0" opacity=".9"/><circle cx="306" cy="31" r="14" fill="#2a1448" opacity=".95"/>
      <path d="M150 140 Q170 60 220 54 Q270 60 290 140 Z" fill="#5a2a6a" opacity=".9"/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${168 + i * 22} 140 q${i % 2 ? 14 : -14} -30 ${i % 2 ? -6 : 6} -56" stroke="#7a3a8a" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('')}
      <circle cx="204" cy="92" r="7" fill="#fff2a0"/><circle cx="236" cy="92" r="7" fill="#fff2a0"/><ellipse cx="204" cy="92" rx="2.5" ry="5" fill="#120818"/><ellipse cx="236" cy="92" rx="2.5" ry="5" fill="#120818"/>
      <path d="M0 140 Q40 132 80 140 T160 140 T240 140 T360 140 V150 H0 Z" fill="#0e3a52"/>
      ${sparkle(120, 40, 5, '#c48aff')}${sparkle(340, 90, 4, '#fff')}`);
  }
  return '';
}
