// Illustrationen aus Code (SVG): Rohstoffe, Munition, Trophäen, Crew-Porträts, Wappen, Schiffe, Monster, Weltkarte.
import { rng } from '../noise';
import type { Sym, ShipKey, SailDef } from '../game/progress';
import { iconItem, shinyWrap } from './art2';

let uid = 0;
const id = (p: string) => `${p}${++uid}`;
const svg = (vb: string, body: string, cls = '') => `<svg class="${cls}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;

// ------------------------------------------------------------------ Icons
export function iconGold() {
  const g = id('g');
  const coin = (x: number, y: number) => `<ellipse cx="${x}" cy="${y + 3}" rx="16" ry="6" fill="#8a5a10"/><rect x="${x - 16}" y="${y - 1}" width="32" height="4" fill="#b07a18"/><ellipse cx="${x}" cy="${y - 1}" rx="16" ry="6" fill="url(#${g})"/><ellipse cx="${x}" cy="${y - 1}" rx="10" ry="3.4" fill="none" stroke="#a8700c" stroke-width="1.2"/>`;
  return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="40%" cy="30%"><stop offset="0" stop-color="#fff6c4"/><stop offset=".55" stop-color="#f2b631"/><stop offset="1" stop-color="#b47a10"/></radialGradient></defs>
    ${coin(26, 50)}${coin(38, 44)}${coin(28, 38)}${coin(34, 31)}${coin(30, 24)}`);
}

export function iconGlimmer(blue = false) {
  const g = id('gl');
  const [a, b, c] = blue ? ['#e8fdff', '#5fe0ff', '#1a7fb0'] : ['#fff6d0', '#ffc24a', '#c47a10'];
  return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
    <radialGradient id="${g}h"><stop offset="0" stop-color="${b}" stop-opacity=".55"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient></defs>
    <circle cx="32" cy="34" r="28" fill="url(#${g}h)"/>
    <path d="M32 6 L41 22 L36 52 L28 52 L23 22 Z" fill="url(#${g})"/><path d="M32 6 L36 52 L32 52 Z" fill="#fff" opacity=".35"/>
    <path d="M18 24 L26 32 L24 54 L16 52 L12 34 Z" fill="url(#${g})" opacity=".9"/><path d="M46 26 L53 34 L50 52 L42 54 L40 34 Z" fill="url(#${g})" opacity=".85"/>
    <path d="M14 56 Q32 60 50 56" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`);
}

export function iconRes(k: string) {
  const g = id('r');
  switch (k) {
    case 'schwefel': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff7a0"/><stop offset=".6" stop-color="#f2cf2a"/><stop offset="1" stop-color="#b08a0a"/></linearGradient></defs>
      <path d="M10 52 L20 30 L30 40 L34 18 L44 34 L52 26 L56 52 Z" fill="url(#${g})"/><path d="M20 30 L24 52 M34 18 L36 52 M52 26 L48 52" stroke="#a07a08" stroke-width="1.4" opacity=".6"/>
      <path d="M8 54 H58" stroke="#7a5a08" stroke-width="3" stroke-linecap="round"/>`);
    case 'kalk': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="35%" cy="30%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c8c0b0"/></radialGradient></defs>
      <path d="M8 46 Q10 34 22 32 Q30 24 40 30 Q54 30 56 44 Q52 54 34 54 Q14 56 8 46 Z" fill="url(#${g})"/>
      <path d="M22 20 Q28 12 36 18 Q40 26 30 28 Q20 28 22 20 Z" fill="url(#${g})"/>
      <circle cx="24" cy="42" r="2" fill="#b0a898"/><circle cx="42" cy="40" r="1.6" fill="#b0a898"/><circle cx="34" cy="47" r="1.4" fill="#b0a898"/>`);
    case 'salz': {
      const cube = (x: number, y: number, s: number) => `<path d="M${x} ${y} l${s} ${-s * 0.55} l${s} ${s * 0.55} l${-s} ${s * 0.55} Z" fill="#ffffff"/><path d="M${x} ${y} v${s} l${s} ${s * 0.55} v${-s} Z" fill="#cfe6f2"/><path d="M${x + s * 2} ${y} v${s} l${-s} ${s * 0.55} v${-s} Z" fill="#a8cde0"/>`;
      return svg('0 0 64 64', `${cube(8, 34, 11)}${cube(30, 38, 12)}${cube(20, 18, 10)}`);
    }
    case 'schrott': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c2c8cc"/><stop offset="1" stop-color="#6a7076"/></linearGradient></defs>
      <rect x="8" y="22" width="34" height="26" rx="3" fill="url(#${g})" transform="rotate(-8 25 35)"/>
      ${[12, 20, 28, 36].map((x) => `<circle cx="${x}" cy="27" r="1.6" fill="#4a5056"/>`).join('')}
      <rect x="10" y="40" width="22" height="6" fill="#a8582e" opacity=".55" transform="rotate(-8 25 35)"/>
      <g transform="translate(44 40)"><circle r="12" fill="#8a9096"/>${Array.from({ length: 8 }, (_, i) => `<rect x="-3" y="-16" width="6" height="7" fill="#8a9096" transform="rotate(${i * 45})"/>`).join('')}<circle r="4.5" fill="#3a3e42"/></g>`);
    case 'algen': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fffb0"/><stop offset="1" stop-color="#1fa860"/></linearGradient>
      <radialGradient id="${g}g"><stop offset="0" stop-color="#5fffa0" stop-opacity=".6"/><stop offset="1" stop-color="#5fffa0" stop-opacity="0"/></radialGradient></defs>
      <circle cx="32" cy="40" r="26" fill="url(#${g}g)"/>
      <rect x="27" y="8" width="10" height="8" rx="2" fill="#a0784a"/><path d="M26 16 H38 V26 Q50 32 48 46 Q46 58 32 58 Q18 58 16 46 Q14 32 26 26 Z" fill="#dff8ff" opacity=".35" stroke="#e8f8ff" stroke-width="2"/>
      <path d="M18 40 Q32 34 46 40 Q46 56 32 56 Q18 56 18 40 Z" fill="url(#${g})"/><circle cx="26" cy="46" r="2" fill="#fff" opacity=".7"/><circle cx="36" cy="50" r="1.4" fill="#fff" opacity=".6"/>`);
    case 'perlmutt': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf6ff"/><stop offset=".35" stop-color="#c8e8ff"/><stop offset=".6" stop-color="#ffd8f0"/><stop offset="1" stop-color="#b8f0e0"/></linearGradient></defs>
      <path d="M32 54 Q8 50 8 30 Q8 14 32 10 Q56 14 56 30 Q56 50 32 54 Z" fill="url(#${g})" stroke="#9ab8c8" stroke-width="1.5"/>
      ${[0, 1, 2, 3, 4].map((i) => `<path d="M32 52 L${14 + i * 9} ${16 + Math.abs(2 - i) * 3}" stroke="#a8c0d0" stroke-width="1.2" opacity=".7"/>`).join('')}
      <ellipse cx="24" cy="24" rx="6" ry="3" fill="#fff" opacity=".6"/>`);
    case 'kupfer': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0a070"/><stop offset=".55" stop-color="#c06a3a"/><stop offset="1" stop-color="#7a3a1a"/></linearGradient></defs>
      <rect x="8" y="18" width="40" height="28" rx="3" fill="url(#${g})" transform="rotate(-10 28 32)"/>
      <path d="M12 40 Q20 34 26 42 Q32 48 40 40" fill="#4ab89a" opacity=".75" transform="rotate(-10 28 32)"/>
      <rect x="20" y="30" width="36" height="22" rx="3" fill="url(#${g})" stroke="#6a2e12" stroke-width="1.2"/>
      <path d="M22 46 Q30 40 38 48 L50 50 L52 44 Q44 40 40 44" fill="#5ac8a8" opacity=".8"/>${[26, 34, 42, 50].map((x) => `<circle cx="${x}" cy="34" r="1.5" fill="#6a2e12"/>`).join('')}`);
    case 'salpeter': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8dce8"/></linearGradient></defs>
      <path d="M6 54 H58" stroke="#8a8478" stroke-width="3" stroke-linecap="round"/>
      ${[[14, 54, 7, 26], [24, 54, 6, 38], [33, 54, 8, 30], [43, 54, 6, 22], [50, 54, 5, 32]].map(([x, y, w, h]) => `<path d="M${x - w / 2} ${y} L${x - w / 2} ${y - h + w} L${x} ${y - h} L${x + w / 2} ${y - h + w} L${x + w / 2} ${y} Z" fill="url(#${g})" stroke="#a8acb8" stroke-width="1"/>`).join('')}
      <path d="M22 22 L24 18 M31 28 L34 25" stroke="#fff" stroke-width="1.5"/>`);
    case 'kryolith': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#cfefff"/><stop offset="1" stop-color="#7ab8e0"/></linearGradient></defs>
      <path d="M32 6 L52 18 L52 44 L32 58 L12 44 L12 18 Z" fill="url(#${g})" stroke="#6aa0c8" stroke-width="1.6"/>
      <path d="M32 6 L32 32 L52 44 M32 32 L12 44" stroke="#9ad0ee" stroke-width="1.4" fill="none"/>
      <path d="M20 20 L26 16 M18 26 L22 24" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`);
    case 'mangan': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="38%" cy="32%"><stop offset="0" stop-color="#6a6470"/><stop offset=".6" stop-color="#2e2a34"/><stop offset="1" stop-color="#141218"/></radialGradient></defs>
      <ellipse cx="32" cy="56" rx="22" ry="4" fill="#000" opacity=".25"/>
      <path d="M14 38 Q10 22 24 14 Q38 8 48 18 Q58 30 50 44 Q40 56 26 52 Q16 48 14 38 Z" fill="url(#${g})" stroke="#0c0a10" stroke-width="1.5"/>
      ${[[24, 24, 3], [38, 20, 2.5], [44, 36, 3.5], [28, 40, 2.8], [34, 30, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4a4452" stroke="#1a1820" stroke-width=".8"/>`).join('')}
      <path d="M20 22 Q24 16 30 16" stroke="#9a92a8" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
    case 'silber': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#c2ccd6"/><stop offset="1" stop-color="#6a7684"/></linearGradient></defs>
      <path d="M10 46 L18 30 H46 L54 46 Z" fill="url(#${g})" stroke="#3a4450" stroke-width="1.6"/><path d="M18 30 L24 24 H42 L46 30 Z" fill="#eef4fa" stroke="#3a4450" stroke-width="1.4"/>
      <path d="M20 24 L26 12 H44 L50 24 Z" fill="url(#${g})" stroke="#3a4450" stroke-width="1.5"/><path d="M26 12 L30 8 H42 L44 12 Z" fill="#f6fafd" stroke="#3a4450" stroke-width="1.2"/>
      <text x="32" y="43" font-size="10" font-weight="800" text-anchor="middle" fill="#3a4450">Ag</text><path d="M24 20 L28 15" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`);
    case 'titan': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ad0ff"/><stop offset=".35" stop-color="#b48aff"/><stop offset=".65" stop-color="#ffb86a"/><stop offset="1" stop-color="#5a6a8a"/></linearGradient></defs>
      <path d="M32 6 L54 18 V44 L32 58 L10 44 V18 Z" fill="#8a94a4" stroke="#2e3644" stroke-width="1.8"/><path d="M32 6 L54 18 L32 31 L10 18 Z" fill="#dfe6f0"/><path d="M32 31 L54 18 V44 L32 58 Z" fill="url(#${g})" opacity=".75"/>
      <path d="M10 18 L32 31 V58 M32 31 L54 18" stroke="#2e3644" stroke-width="1.4" fill="none"/><text x="21" y="43" font-size="11" font-weight="800" text-anchor="middle" fill="#f2f6fb">Ti</text>`);
    case 'iridium': return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="36%" cy="30%"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#d8d0ff"/><stop offset=".75" stop-color="#8a78d8"/><stop offset="1" stop-color="#2e2460"/></radialGradient></defs>
      <circle cx="32" cy="32" r="27" fill="#8a7aff" opacity=".18"/><path d="M20 12 L42 10 L54 26 L50 46 L32 56 L14 48 L9 28 Z" fill="url(#${g})" stroke="#1e1848" stroke-width="1.8"/>
      <path d="M20 12 L28 28 L9 28 M28 28 L42 10 M28 28 L36 44 L54 26 M36 44 L50 46 M36 44 L32 56 M36 44 L14 48 L28 28" stroke="#fff" stroke-width="1.1" opacity=".55" fill="none"/>
      <path d="M46 8 l1.6 4 l4 1.6 l-4 1.6 l-1.6 4 l-1.6 -4 l-4 -1.6 l4 -1.6 Z" fill="#fff"/>`);
    case 'neodym': return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8eef6"/><stop offset=".5" stop-color="#9aa8b8"/><stop offset="1" stop-color="#4a5664"/></linearGradient></defs>
      <rect x="10" y="22" width="44" height="22" rx="3" fill="url(#${g})" stroke="#2a323c" stroke-width="1.6"/>
      <rect x="10" y="22" width="22" height="22" rx="3" fill="#c83a3a" opacity=".55"/><text x="21" y="38" font-size="12" font-weight="800" text-anchor="middle" fill="#fff">N</text><text x="43" y="38" font-size="12" font-weight="800" text-anchor="middle" fill="#1a2430">S</text>
      <path d="M8 16 Q32 2 56 16 M8 50 Q32 64 56 50" stroke="#7fd8ff" stroke-width="1.6" fill="none" stroke-dasharray="3 3"/>`);
  }
  return '';
}

export function iconAmmo(k: string) {
  const g = id('a');
  const cols: Record<string, string[]> = {
    iron: ['#9aa0a8', '#3a3e44', '#15171a'], fire: ['#fff2b0', '#ff8a2a', '#b2300c'], acid: ['#f4ffc8', '#8fdc3a', '#3a7010'],
    lime: ['#ffffff', '#eee6d4', '#a8a090'], frost: ['#ffffff', '#9fe4ff', '#2f7fb8'], chain: ['#b8bec6', '#5a6068', '#1e2226'],
  };
  if (k === 'chain') return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="38%" cy="32%"><stop offset="0" stop-color="#c8ced6"/><stop offset=".55" stop-color="#5a6068"/><stop offset="1" stop-color="#1e2226"/></radialGradient></defs>
    <ellipse cx="32" cy="58" rx="20" ry="3.5" fill="#000" opacity=".25"/><path d="M20 34 Q32 22 44 34" stroke="#8a9098" stroke-width="3" fill="none" stroke-dasharray="4 3"/>
    <circle cx="16" cy="38" r="11" fill="url(#${g})"/><circle cx="48" cy="38" r="11" fill="url(#${g})"/><ellipse cx="13" cy="34" rx="3" ry="2" fill="#fff" opacity=".35"/><ellipse cx="45" cy="34" rx="3" ry="2" fill="#fff" opacity=".35"/>`);
  const [a, b, c] = cols[k] ?? cols.iron;
  const extra = k === 'fire' ? `<path d="M22 14 Q26 4 32 12 Q36 2 42 14" stroke="#ffb43a" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : k === 'acid' ? `<path d="M40 50 q2 6 0 8 q-2 -2 0 -8 M24 52 q2 5 0 7 q-2 -2 0 -7" fill="#8fdc3a"/>`
    : k === 'frost' ? `<g stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".85"><path d="M32 22 V46 M21.6 28 L42.4 40 M21.6 40 L42.4 28"/></g>` : '';
  return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="38%" cy="32%"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
    <ellipse cx="32" cy="56" rx="16" ry="4" fill="#000" opacity=".25"/><circle cx="32" cy="34" r="20" fill="url(#${g})"/><ellipse cx="25" cy="26" rx="6" ry="4" fill="#fff" opacity=".35"/>${extra}`);
}

const SHINY_BASE: Record<string, string> = { schillerkern: 'quallenkern', schillerzahn: 'aalzahn', schillerschere: 'krebsschere', schillerdruese: 'saeuredruese', schillerflosse: 'zitterorgan', schillerschuppe: 'drachenschuppe' };
export function iconTrophy(k: string): string {
  if (SHINY_BASE[k]) return shinyWrap(iconTrophy(SHINY_BASE[k]));
  const extra = iconItem(k);
  if (extra) return extra;
  const g = id('t');
  if (k === 'aalzahn') return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" x2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d8ccb0"/></linearGradient></defs>
    <path d="M18 10 Q46 14 48 40 Q48 54 40 58 Q36 40 28 30 Q22 22 18 10 Z" fill="url(#${g})" stroke="#a89878" stroke-width="1.5"/><path d="M14 8 Q22 6 26 12" stroke="#6b4a2e" stroke-width="3" fill="none"/>`);
  if (k === 'quallenkern') return svg('0 0 64 64', `<defs><radialGradient id="${g}"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ff8ad0"/><stop offset="1" stop-color="#ff8ad0" stop-opacity="0"/></radialGradient></defs>
    <circle cx="32" cy="32" r="28" fill="url(#${g})"/><circle cx="32" cy="32" r="11" fill="#ffd0ee" stroke="#ff6ac0" stroke-width="2"/><path d="M26 30 q6 -6 12 0" stroke="#fff" stroke-width="2" fill="none"/>`);
  if (k === 'rostzahnsaebel') return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8e0d8"/><stop offset=".5" stop-color="#a8705a"/><stop offset="1" stop-color="#6a3a24"/></linearGradient></defs>
    <path d="M14 50 Q22 30 46 8 Q50 6 52 9 Q30 34 22 54 Z" fill="url(#${g})" stroke="#4a2a1a" stroke-width="1.5"/>
    <path d="M26 40 l3 2 M32 32 l3 2 M38 24 l3 2" stroke="#7a3a1a" stroke-width="2"/>
    <path d="M10 46 L22 56" stroke="#c9a25a" stroke-width="5" stroke-linecap="round"/><path d="M8 58 L16 50" stroke="#5a3a24" stroke-width="5" stroke-linecap="round"/><circle cx="7" cy="59" r="3" fill="#c9a25a"/>`);
  if (k === 'nebelmarke') return svg('0 0 64 64', `<defs><radialGradient id="${g}"><stop offset="0" stop-color="#e8fff8"/><stop offset=".5" stop-color="#6fffe0"/><stop offset="1" stop-color="#1a8a7a"/></radialGradient><radialGradient id="${g}h"><stop offset="0" stop-color="#6fffe0" stop-opacity=".5"/><stop offset="1" stop-color="#6fffe0" stop-opacity="0"/></radialGradient></defs>
    <circle cx="32" cy="32" r="30" fill="url(#${g}h)"/><path d="M32 6 L54 32 L32 58 L10 32 Z" fill="url(#${g})" stroke="#bffff0" stroke-width="2"/>
    <path d="M22 30 q5 -6 10 0 t10 0 M22 38 q5 -6 10 0 t10 0" stroke="#0e4a44" stroke-width="2.5" fill="none" stroke-linecap="round"/>`);
  if (k === 'krebsschere') return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e07a4a"/><stop offset="1" stop-color="#7a2e14"/></linearGradient></defs>
    <path d="M12 54 Q14 34 30 26 Q34 10 50 8 Q58 14 52 22 Q44 20 40 28 Q52 26 56 34 Q48 42 38 36 Q30 46 22 56 Z" fill="url(#${g})" stroke="#4a1e0e" stroke-width="1.6"/>
    <circle cx="24" cy="44" r="2" fill="#c8a070"/><circle cx="30" cy="38" r="1.6" fill="#c8a070"/><path d="M44 14 q4 2 6 0" stroke="#ffd0b0" stroke-width="1.5" fill="none"/>`);
  if (k === 'saeuredruese') return svg('0 0 64 64', `<defs><radialGradient id="${g}" cx="40%" cy="35%"><stop offset="0" stop-color="#fbffb0"/><stop offset=".6" stop-color="#c8d838"/><stop offset="1" stop-color="#5a6a10"/></radialGradient></defs>
    <ellipse cx="32" cy="58" rx="14" ry="3" fill="#000" opacity=".25"/><path d="M32 8 Q50 26 50 38 Q50 54 32 54 Q14 54 14 38 Q14 26 32 8 Z" fill="url(#${g})" stroke="#3a4a08" stroke-width="1.6"/>
    <circle cx="26" cy="36" r="3" fill="#fff" opacity=".5"/><circle cx="38" cy="44" r="2" fill="#fff" opacity=".35"/><path d="M44 52 q2 6 -2 8" stroke="#c8d838" stroke-width="2" fill="none"/>`);
  if (k === 'bosskrone') return svg('0 0 64 64', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6a0"/><stop offset=".6" stop-color="#d4943a"/><stop offset="1" stop-color="#8a4a1a"/></linearGradient></defs>
    <path d="M10 46 L8 18 L22 32 L32 12 L42 32 L56 18 L54 46 Z" fill="url(#${g})" stroke="#5a2e0e" stroke-width="1.6"/><rect x="10" y="46" width="44" height="8" rx="2" fill="#b0702a" stroke="#5a2e0e" stroke-width="1.4"/>
    <circle cx="32" cy="38" r="4" fill="#6fffe0"/><circle cx="20" cy="40" r="2.6" fill="#ff6a6a"/><circle cx="44" cy="40" r="2.6" fill="#6a9aff"/>`);
  return svg('0 0 64 64', `<rect x="12" y="6" width="4" height="54" rx="2" fill="#5a3a24"/><path d="M16 8 H54 L50 22 L54 36 H16 Z" fill="#1e1614"/>
    <path d="M16 24 L22 30 L28 24 L34 30 L40 24 L46 30 L52 24 V36 H16 Z" fill="#c94a32"/>`);
}

export function iconUp(k: string) {
  const s = 'stroke="#f4ead2" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  const m: Record<string, string> = {
    hull: `<path d="M8 30 H56 L48 46 H16 Z" ${s}/><path d="M12 38 H52" ${s}/>`,
    armor: `<path d="M32 8 L52 16 V30 Q52 46 32 56 Q12 46 12 30 V16 Z" ${s}/><circle cx="24" cy="24" r="2" fill="#f4ead2"/><circle cx="40" cy="24" r="2" fill="#f4ead2"/><circle cx="32" cy="40" r="2" fill="#f4ead2"/>`,
    sails: `<path d="M30 6 V54" ${s}/><path d="M30 10 Q50 22 30 46" ${s}/><path d="M28 14 Q14 26 28 40" ${s}/>`,
    cannons: `<rect x="14" y="24" width="34" height="12" rx="6" ${s}/><circle cx="22" cy="44" r="6" ${s}/><path d="M48 30 H56" ${s}/>`,
    reload: `<path d="M48 26 A16 16 0 1 0 50 38" ${s}/><path d="M50 16 V28 H38" ${s}/>`,
    range: `<circle cx="32" cy="32" r="20" ${s}/><circle cx="32" cy="32" r="8" ${s}/><path d="M32 4 V14 M32 50 V60 M4 32 H14 M50 32 H60" ${s}/>`,
    harpoonDmg: `<path d="M10 54 L46 18" ${s}/><path d="M54 10 L42 14 L50 22 Z" fill="#f4ead2"/><path d="M40 24 L34 22 M40 24 L42 30" ${s}/>`,
    harpoonHold: `<path d="M8 40 Q20 20 32 40 T56 40" ${s}/><circle cx="8" cy="40" r="3" fill="#f4ead2"/><circle cx="56" cy="40" r="3" fill="#f4ead2"/>`,
    harpoonCd: `<circle cx="32" cy="34" r="20" ${s}/><path d="M32 22 V34 L40 40" ${s}/><path d="M26 8 H38" ${s}/>`,
    pumps: `<path d="M20 56 V22 H38 V56" ${s}/><path d="M29 22 V10 H46" ${s}/><path d="M46 10 V16" ${s}/><path d="M38 34 H50 Q56 34 56 42 V48" ${s}/><path d="M53 52 q3 4 0 6 q-3 -2 0 -6" fill="#f4ead2"/>`,
    salvage: `<path d="M8 14 Q32 26 56 14" ${s}/><path d="M10 16 L18 52 H46 L54 16" ${s}/><path d="M14 30 H50 M16 42 H48 M24 18 L26 52 M32 20 V52 M40 18 L38 52" stroke="#f4ead2" stroke-width="1.6" fill="none"/>`,
    magnet: `<path d="M18 10 V32 A14 14 0 0 0 46 32 V10" ${s}/><path d="M12 10 H24 M40 10 H52" ${s}/><path d="M12 18 H24 M40 18 H52" stroke="#f4ead2" stroke-width="2"/><path d="M26 54 l3 -5 M32 56 v-6 M38 54 l-3 -5" stroke="#f4ead2" stroke-width="2" stroke-linecap="round"/>`,
    shield: `<path d="M32 6 L54 18 V44 L32 58 L10 44 V18 Z" ${s}/><path d="M32 20 L43 26 V38 L32 44 L21 38 V26 Z" ${s}/><path d="M32 6 V20 M54 18 L43 26 M54 44 L43 38 M32 58 V44 M10 44 L21 38 M10 18 L21 26" stroke="#f4ead2" stroke-width="1.6"/>`,
    tesla: `<path d="M22 56 H42 M26 56 V30 M38 56 V30 M24 50 H40 M24 43 H40 M24 36 H40" ${s}/><ellipse cx="32" cy="25" rx="13" ry="5" ${s}/><path d="M44 20 L52 14 L49 10 L58 4 M20 20 L12 15 L15 11 L7 6" stroke="#8fe0ff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    critDmg: `<circle cx="26" cy="36" r="15" ${s}/><circle cx="26" cy="36" r="6" fill="#f4ead2"/><path d="M42 22 L56 8 M46 32 L58 28 M32 18 L36 6" ${s}/><path d="M50 14 L56 8 L56 16" ${s}/>`,
    powder: `<path d="M22 14 H42 L46 22 Q54 30 52 44 Q48 56 32 56 Q16 56 12 44 Q10 30 18 22 Z" ${s}/><path d="M26 8 H38 V14 H26 Z" ${s}/><path d="M24 40 l4 -6 l4 6 l4 -6 l4 6" ${s}/>`,
  };
  return svg('0 0 64 64', m[k] ?? '');
}

// ------------------------------------------------------------ Crew-Porträt
export const RAR_COL: Record<string, string> = { 'gewöhnlich': '#d6b26a', selten: '#5ab8ff', episch: '#c48aff', 'legendär': '#ffcf4a' };
const SKIN = ['#f3d2b8', '#e8b994', '#c98f62', '#a86c42', '#7a4a2c', '#f6dccb'];
const HAIR = ['#2a1a12', '#5a3a1e', '#a8642a', '#d8b46a', '#b8b0a8', '#7a2a1a', '#1a1a1a'];
export function portrait(seed: number, role: string, rarity = 'gewöhnlich') {
  const R = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const skin = pick(SKIN), hair = pick(HAIR);
  const bg: Record<string, string[]> = {
    Kanonierin: ['#c94a32', '#7a2a1a'], Harpunier: ['#1f6f8a', '#0e3a4a'], Navigatorin: ['#2a5a8a', '#14284a'], Zimmermann: ['#8a6a3a', '#4a3a1e'],
    Chemikerin: ['#2a8a5a', '#0e4a2e'], Ausguck: ['#6a5a9a', '#2e2a4a'], Steuerfrau: ['#b86a2a', '#5a2e10'], Smutje: ['#a8a03a', '#4a4410'],
    Taucherin: ['#1a8aa8', '#0a3a4a'], Sprengmeister: ['#c86a2a', '#4a1a0a'], Kartografin: ['#a88a4a', '#4a3a1a'], Bootsmann: ['#4a5a7a', '#1a2234'],
    Alchemistin: ['#5ad8c8', '#14504a'], Geisterseher: ['#6fd8d0', '#0e3a40'], Perlentaucherin: ['#e8a8d8', '#5a2a6a'], 'Kalmarjägerin': ['#7a3a8a', '#1a0a2a'],
  };
  const [b1, b2] = bg[role] ?? ['#2a8a87', '#0e3a3a'];
  const g = id('p');
  const cloth = pick(['#2f4a6a', '#6a3a2a', '#3a5a3a', '#5a4a3a', '#2a2e3a', '#7a5a2a']);
  const female = ['Kanonierin', 'Navigatorin', 'Chemikerin', 'Steuerfrau', 'Smutje', 'Taucherin', 'Kartografin', 'Alchemistin', 'Perlentaucherin', 'Kalmarjägerin'].includes(role);
  const eyeY = 58, faceW = 23 + R() * 3;
  let back = '', front = '', hat = '';
  // Haare hinten
  if (female) back = role === 'Steuerfrau'
    ? `<path d="M36 50 Q36 26 60 24 Q84 26 84 50 L86 88 Q80 92 78 70 L42 70 Q40 92 34 88 Z" fill="${hair}"/>`
    : `<path d="M34 54 Q34 24 60 22 Q86 24 86 54 Q88 74 80 80 L40 80 Q32 74 34 54 Z" fill="${hair}"/>`;
  // Gesicht
  const face = `<ellipse cx="60" cy="58" rx="${faceW}" ry="27" fill="${skin}"/><ellipse cx="${60 - faceW}" cy="60" rx="4" ry="6" fill="${skin}"/><ellipse cx="${60 + faceW}" cy="60" rx="4" ry="6" fill="${skin}"/>`;
  const eyes = `<ellipse cx="50" cy="${eyeY}" rx="2.6" ry="3.2" fill="#241812"/><ellipse cx="70" cy="${eyeY}" rx="2.6" ry="3.2" fill="#241812"/>
    <circle cx="51" cy="${eyeY - 1}" r=".9" fill="#fff"/><circle cx="71" cy="${eyeY - 1}" r=".9" fill="#fff"/>
    <path d="M45 ${eyeY - 7} Q50 ${eyeY - 10} 55 ${eyeY - 7}" stroke="${hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M65 ${eyeY - 7} Q70 ${eyeY - 10} 75 ${eyeY - 7}" stroke="${hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const nose = `<path d="M60 ${eyeY + 2} Q57 ${eyeY + 10} 61 ${eyeY + 11}" stroke="#00000033" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  const smile = R() < 0.5 ? `<path d="M52 ${eyeY + 17} Q60 ${eyeY + 23} 68 ${eyeY + 17}" stroke="#6a2a1e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : `<path d="M53 ${eyeY + 18} Q60 ${eyeY + 21} 67 ${eyeY + 17}" stroke="#6a2a1e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const blush = `<ellipse cx="45" cy="${eyeY + 10}" rx="5" ry="3" fill="#ff7a6a" opacity=".22"/><ellipse cx="75" cy="${eyeY + 10}" rx="5" ry="3" fill="#ff7a6a" opacity=".22"/>`;
  // Haare vorne
  if (female) front = `<path d="M36 52 Q38 28 60 30 Q76 30 84 50 Q74 38 60 40 Q46 38 36 52 Z" fill="${hair}"/>`;
  else if (R() < 0.7) front = `<path d="M36 50 Q38 28 60 28 Q82 28 84 50 Q78 38 64 38 Q48 36 36 50 Z" fill="${hair}"/>`;
  const beard = !female && R() < 0.6 ? `<path d="M40 64 Q42 90 60 92 Q78 90 80 64 Q72 76 60 76 Q48 76 40 64 Z" fill="${hair}"/>` : '';
  const moust = !female && !beard && R() < 0.6 ? `<path d="M50 ${eyeY + 14} Q60 ${eyeY + 10} 70 ${eyeY + 14} Q60 ${eyeY + 17} 50 ${eyeY + 14} Z" fill="${hair}"/>` : '';
  // Rollen-Ausstattung
  switch (role) {
    case 'Kanonierin': hat = `<path d="M34 44 Q60 22 86 44 Q84 34 60 30 Q36 34 34 44 Z" fill="#c94a32"/><path d="M84 40 l10 6 l-8 4 Z" fill="#c94a32"/><ellipse cx="72" cy="70" rx="5" ry="3" fill="#3a3030" opacity=".35"/>`; break;
    case 'Harpunier': hat = `<path d="M34 46 Q34 22 60 20 Q86 22 86 46 Z" fill="#2f5a6a"/><rect x="33" y="40" width="54" height="8" rx="4" fill="#24485a"/>`; break;
    case 'Navigatorin': hat = `<ellipse cx="60" cy="36" rx="38" ry="7" fill="#3a2a1e"/><path d="M42 36 Q44 16 60 16 Q76 16 78 36 Z" fill="#4a3624"/><rect x="42" y="30" width="36" height="4" fill="#c9a25a"/>`; break;
    case 'Zimmermann': hat = `<path d="M34 42 Q40 24 60 24 Q82 24 88 40 L94 44 Q70 40 34 42 Z" fill="#5a4a3a"/><rect x="82" y="44" width="16" height="3" rx="1.5" fill="#e3b13c" transform="rotate(-30 90 45)"/>`; break;
    case 'Chemikerin': hat = `<g><rect x="38" y="34" width="44" height="10" rx="5" fill="#3a3a3a"/><circle cx="48" cy="39" r="7" fill="#8fe8d0" stroke="#c9a25a" stroke-width="2.5"/><circle cx="72" cy="39" r="7" fill="#8fe8d0" stroke="#c9a25a" stroke-width="2.5"/></g>
      <circle cx="50" cy="${eyeY}" r="7" fill="none" stroke="#2a2a2a" stroke-width="1.6"/><circle cx="70" cy="${eyeY}" r="7" fill="none" stroke="#2a2a2a" stroke-width="1.6"/><path d="M57 ${eyeY} H63" stroke="#2a2a2a" stroke-width="1.6"/>`; break;
    case 'Ausguck': hat = `<path d="M36 44 Q36 18 60 16 Q84 18 84 44 Z" fill="#6a5a9a"/><circle cx="60" cy="14" r="6" fill="#e9dcc0"/><path d="M36 42 H84" stroke="#4a3a7a" stroke-width="6"/>`; break;
    case 'Steuerfrau': hat = `<path d="M36 40 Q60 30 84 40" stroke="#e8b44a" stroke-width="5" fill="none"/><circle cx="36" cy="86" r="5" fill="${hair}"/><circle cx="84" cy="86" r="5" fill="${hair}"/>`; break;
    case 'Smutje': hat = `<path d="M38 40 Q34 18 48 18 Q52 8 62 12 Q72 6 76 18 Q88 18 82 40 Z" fill="#ffffff"/><rect x="38" y="36" width="44" height="8" fill="#f0ece4"/>`; break;
    case 'Taucherin': hat = `<path d="M34 50 Q34 22 60 20 Q86 22 86 50" fill="none" stroke="#2a3a44" stroke-width="5"/><rect x="40" y="${eyeY - 9}" width="40" height="16" rx="8" fill="#9fe8ff" fill-opacity=".45" stroke="#2a3a44" stroke-width="3"/><path d="M84 50 Q96 46 96 30" stroke="#e8c040" stroke-width="4" fill="none"/>`; break;
    case 'Sprengmeister': hat = `<path d="M34 46 Q34 26 60 24 Q86 26 86 46 Z" fill="#3a3030"/><rect x="34" y="42" width="52" height="6" fill="#c86a2a"/><path d="M44 ${eyeY - 4} H76" stroke="#1a1a1a" stroke-width="3"/><circle cx="50" cy="${eyeY}" r="7" fill="#ffd27a" fill-opacity=".35" stroke="#3a3030" stroke-width="2.5"/><circle cx="70" cy="${eyeY}" r="7" fill="#ffd27a" fill-opacity=".35" stroke="#3a3030" stroke-width="2.5"/><path d="M86 36 q8 -6 6 -14" stroke="#c8a070" stroke-width="2" fill="none"/><circle cx="92" cy="21" r="3" fill="#ffb040"/>`; break;
    case 'Kartografin': hat = `<path d="M30 40 Q60 26 90 40 Q76 30 60 30 Q44 30 30 40 Z" fill="#6b4a2e"/><path d="M44 32 Q60 14 76 32" fill="#7b5a3a"/><path d="M78 28 l10 -14" stroke="#f4ead2" stroke-width="2.5"/><path d="M86 16 l4 -6 l-2 8 Z" fill="#c94a32"/>`; break;
    case 'Bootsmann': hat = `<path d="M34 44 Q34 24 60 22 Q86 24 86 44 Z" fill="#1a2234"/><rect x="34" y="40" width="52" height="7" rx="3" fill="#2a3a5a"/><path d="M72 ${eyeY + 22} q4 6 0 10" stroke="#c9a25a" stroke-width="2" fill="none"/><circle cx="60" cy="30" r="3.5" fill="#c9a25a"/>`; break;
    case 'Alchemistin': hat = `<path d="M60 4 L84 40 H36 Z" fill="#2a6a64"/><path d="M36 40 H84" stroke="#5ad8c8" stroke-width="4"/>${[0, 1, 2].map((i) => `<path d="M${54 + i * 6} ${18 + i * 6} l2 -4 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 Z" fill="#fff8c0"/>`).join('')}`; break;
    case 'Geisterseher': hat = `<path d="M30 50 Q30 16 60 14 Q90 16 90 50 Q84 34 60 32 Q36 34 30 50 Z" fill="#1e3a3e" opacity=".95"/><circle cx="70" cy="${eyeY}" r="7" fill="#6fffe0" opacity=".45"/><circle cx="70" cy="${eyeY}" r="8" fill="none" stroke="#c9a25a" stroke-width="2"/><path d="M78 ${eyeY} q6 10 2 20" stroke="#c9a25a" stroke-width="1.5" fill="none"/>`; break;
    case 'Perlentaucherin': hat = `${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${40 + i * 6.7}" cy="${38 - Math.sin((i / 6) * Math.PI) * 6}" r="3.4" fill="#fff6fb" stroke="#d8b8e8" stroke-width="1"/>`).join('')}<circle cx="46" cy="${eyeY + 22}" r="3" fill="#fff6fb"/>`; break;
    case 'Kalmarjägerin': hat = `<path d="M34 44 Q36 22 60 20 Q84 22 86 44 Q72 36 60 38 Q48 36 34 44 Z" fill="#2a1a3a"/><path d="M80 30 L100 10" stroke="#9aa3aa" stroke-width="3"/><path d="M100 10 l-8 2 l6 6 Z" fill="#c9d2d8"/><path d="M38 ${eyeY - 2} q-6 14 2 24" stroke="#7a3a8a" stroke-width="4" fill="none" stroke-linecap="round"/>`; break;
  }
  const body = `<path d="M18 120 Q22 92 46 86 L74 86 Q98 92 102 120 Z" fill="${cloth}"/><path d="M50 84 L60 98 L70 84" fill="${skin}"/><rect x="52" y="78" width="16" height="10" fill="${skin}"/>`;
  const extraBody = role === 'Chemikerin' ? `<path d="M18 120 Q22 92 46 86 L56 120 Z M102 120 Q98 92 74 86 L64 120 Z" fill="#f4f2ec"/>`
    : role === 'Smutje' ? `<rect x="44" y="96" width="32" height="24" rx="4" fill="#f4f2ec"/>`
    : role === 'Navigatorin' ? `<circle cx="60" cy="104" r="6" fill="#c9a25a" stroke="#8a6a2a" stroke-width="2"/><path d="M60 100 L62 106 L58 106 Z" fill="#c94a32"/>` : '';
  return svg('0 0 120 120', `<defs><radialGradient id="${g}" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></radialGradient>
    <clipPath id="${g}c"><circle cx="60" cy="60" r="58"/></clipPath></defs>
    <circle cx="60" cy="60" r="58" fill="url(#${g})"/>
    <g clip-path="url(#${g}c)">${back}${body}${extraBody}${face}${beard}${blush}${eyes}${nose}${moust}${smile}${front}${hat}</g>
    <circle cx="60" cy="60" r="57" fill="none" stroke="${RAR_COL[rarity] ?? '#d6b26a'}" stroke-width="${rarity === 'gewöhnlich' ? 3 : 4.5}"/>
    ${rarity === 'legendär' ? `<circle cx="60" cy="60" r="57" fill="none" stroke="#fff6c0" stroke-width="1.5" stroke-dasharray="3 9" opacity=".9"/>` : ''}`, `portrait r-${rarity === 'legendär' ? 'leg' : rarity === 'episch' ? 'epic' : rarity === 'selten' ? 'rare' : 'common'}`);
}

// ------------------------------------------------------------ Wappen
export function symbolPath(sym: Sym, c: string) {
  const s = `stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (sym) {
    case 'anchor': return `<circle cx="60" cy="38" r="7" ${s}/><path d="M60 45 V92 M44 56 H76 M34 78 Q40 94 60 94 Q80 94 86 78" ${s}/>`;
    case 'wave': return `<path d="M30 56 q7.5 -12 15 0 t15 0 t15 0 t15 0" ${s}/><path d="M30 74 q7.5 -12 15 0 t15 0 t15 0 t15 0" ${s}/><path d="M38 92 q7.5 -10 15 0 t15 0 t15 0" ${s}/>`;
    case 'flame': return `<path d="M60 30 Q78 52 70 70 Q80 64 80 56 Q92 80 74 94 Q60 102 46 94 Q30 82 42 62 Q44 72 52 74 Q44 52 60 30 Z" fill="${c}"/>`;
    case 'star': return `<path d="M60 30 L68 54 L94 54 L73 69 L81 94 L60 79 L39 94 L47 69 L26 54 L52 54 Z" fill="${c}"/>`;
    case 'gear': return `<g transform="translate(60 64)">${Array.from({ length: 8 }, (_, i) => `<rect x="-6" y="-34" width="12" height="14" fill="${c}" transform="rotate(${i * 45})"/>`).join('')}<circle r="24" fill="${c}"/><circle r="9" fill="#00000055"/></g>`;
    case 'harpoons': return `<path d="M34 92 L86 36 M86 92 L34 36" ${s}/><path d="M90 30 L76 34 L86 44 Z M30 30 L44 34 L34 44 Z" fill="${c}"/>`;
    case 'kraken': return `<circle cx="60" cy="46" r="16" fill="${c}"/>${[-30, -14, 0, 14, 30].map((dx) => `<path d="M${60 + dx * 0.4} 58 Q${60 + dx} 76 ${60 + dx * 1.2} 88 q6 2 4 -6" ${s}/>`).join('')}`;
    case 'compass': return `<circle cx="60" cy="64" r="28" ${s}/><path d="M60 36 L66 64 L60 92 L54 64 Z" fill="${c}"/><path d="M32 64 L60 58 L88 64 L60 70 Z" fill="${c}" opacity=".6"/>`;
  }
}
export function crest(color: string, color2: string, sym: Sym, small = false) {
  const g = id('c');
  return svg('0 0 120 136', `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".85"/><stop offset="1" stop-color="${color}"/></linearGradient>
    <clipPath id="${g}k"><path d="M10 10 H110 V64 Q110 112 60 130 Q10 112 10 64 Z"/></clipPath></defs>
    <path d="M10 10 H110 V64 Q110 112 60 130 Q10 112 10 64 Z" fill="url(#${g})"/>
    <g clip-path="url(#${g}k)"><path d="M10 10 L110 110 L110 130 L90 130 L-10 30 Z" fill="${color2}" opacity=".14"/><path d="M10 10 H110 V22 H10 Z" fill="${color2}" opacity=".3"/></g>
    ${symbolPath(sym, color2)}
    <path d="M10 10 H110 V64 Q110 112 60 130 Q10 112 10 64 Z" fill="none" stroke="#d6b26a" stroke-width="${small ? 6 : 5}"/>
    <path d="M18 18 H102 V64 Q102 106 60 121 Q18 106 18 64 Z" fill="none" stroke="#d6b26a" stroke-width="1.5" opacity=".5"/>`, 'crest');
}

// ------------------------------------------------------------ Schiffsprofil
export function shipProfile(key: ShipKey, sail: SailDef, owned = true, raider = false) {
  const g = id('s');
  const p = ({ floss: [0.55, 1], kutter: [0.8, 2], schoner: [0.92, 2], fregatte: [1.05, 3], panzerbarke: [1.12, 3], sturmvogel: [1.02, 3], flutbrecher: [1.25, 3], glimmerklipper: [1.12, 3], irrlicht: [0.95, 2],
    nebelgaleone: [1.18, 3], nebelkaiserin: [1.3, 4], schillerschoner: [0.98, 2], kalmarjaeger: [1.15, 3],
    dampffregatte: [1.22, 2], panzerkreuzer: [1.27, 1], leviathan: [1.3, 2], glimmertitan: [1.33, 2], sturmrufer: [1.16, 3], drachenboot: [1.18, 2], glutbrecher: [1.35, 2], sternenkoloss: [1.38, 1] } as Record<string, [number, number]>)[key] ?? [1, 2];
  const [len, masts] = p;
  const W = 320, cx = 160, wl = 120;
  const half = 120 * len;
  const ghost = key === 'irrlicht' || key === 'nebelgaleone' || key === 'nebelkaiserin';
  const steam = ({ dampffregatte: 1, panzerkreuzer: 2, leviathan: 3, glimmertitan: 3, glutbrecher: 3, sternenkoloss: 1 } as Record<string, number>)[key] ?? 0;
  const armored = key === 'panzerbarke' || key === 'flutbrecher' || key === 'kalmarjaeger' || steam > 0;
  const hullC = ghost ? '#6fe8ff' : key === 'glutbrecher' ? '#2e2a2c' : key === 'sternenkoloss' ? '#2a2850' : key === 'drachenboot' ? '#6a2a1e' : key === 'sturmrufer' ? '#3e5068' : armored ? '#4a5058' : raider ? '#4a2e20' : '#7b4b2a';
  const stripe = ghost ? '#c8fbff' : raider ? '#8a2a20' : ({ glutbrecher: '#ff6a1e', sternenkoloss: '#9a7aff', drachenboot: '#e8b04a', sturmrufer: '#58b8ff' } as Record<string, string>)[key] ?? '#2e8b88';
  const sTop = raider ? '#c47a58' : ghost ? '#c8fbff' : sail.top, sBot = raider ? '#8f4c38' : ghost ? '#6fe8ff' : sail.bottom;
  const x0 = cx - half, x1 = cx + half;
  const hull = key === 'floss'
    ? `<rect x="${x0}" y="${wl - 8}" width="${half * 2}" height="14" rx="4" fill="#8a6a48"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${x0 + (i + 1) * half * 2 / 8} ${wl - 8} v14" stroke="#5a4028" stroke-width="2"/>`).join('')}`
    : `<path d="M${x0} ${wl - 22} L${x1 + 18} ${wl - 30} Q${x1 + 6} ${wl - 6} ${x1 - 20} ${wl + 12} L${x0 + 18} ${wl + 12} Q${x0 + 2} ${wl} ${x0} ${wl - 22} Z" fill="${hullC}" ${ghost ? 'opacity=".55"' : ''}/>
       <path d="M${x0 + 2} ${wl - 16} L${x1 + 12} ${wl - 24}" stroke="${stripe}" stroke-width="5"/>
       ${Array.from({ length: Math.round(len * 5) }, (_, i) => `<rect x="${x0 + 30 + i * (half * 2 - 60) / Math.max(1, Math.round(len * 5) - 1) - 4}" y="${wl - 12}" width="8" height="7" rx="1.5" fill="#1a120a"/>`).join('')}
       ${armored ? Array.from({ length: 6 }, (_, i) => `<rect x="${x0 + 20 + i * half * 0.32}" y="${wl - 6}" width="${half * 0.28}" height="14" fill="#6a7076" stroke="#3a3e42"/>`).join('') + `<path d="M${x1 + 18} ${wl - 30} L${x1 + 36} ${wl - 4} L${x1 - 4} ${wl + 6}" fill="#5a6068"/>` : ''}
       <path d="M${x0 + 8} ${wl + 6} H${x1 - 14}" stroke="#9e3f30" stroke-width="6" opacity="${ghost ? 0 : 0.9}"/>`;
  let rig = '';
  const mastXs = masts === 1 ? [cx] : masts === 2 ? [cx - half * 0.25, cx + half * 0.35] : masts === 3 ? [cx - half * 0.45, cx + half * 0.05, cx + half * 0.5] : [cx - half * 0.6, cx - half * 0.22, cx + half * 0.16, cx + half * 0.54];
  mastXs.forEach((mx, i) => {
    const h = (i === Math.floor(masts / 2) || masts === 1 ? 92 : 78) * (0.8 + len * 0.25);
    const top = wl - 24 - h;
    rig += `<path d="M${mx} ${wl - 20} V${top}" stroke="#5a3a22" stroke-width="4"/>`;
    const sw = 30 * len + 10;
    for (let k = 0; k < 2; k++) {
      const y0 = top + 8 + k * (h * 0.45), y1 = y0 + h * 0.4;
      rig += `<path d="M${mx - sw * (0.85 - k * 0.1)} ${y0} Q${mx + 8} ${(y0 + y1) / 2} ${mx - sw * (0.95 - k * 0.1)} ${y1} L${mx + sw * (0.95 - k * 0.1)} ${y1} Q${mx + 18} ${(y0 + y1) / 2} ${mx + sw * (0.85 - k * 0.1)} ${y0} Z" fill="url(#${g})" ${ghost ? 'opacity=".6"' : ''} stroke="#00000022"/>`;
      rig += `<path d="M${mx - sw * (0.9 - k * 0.1)} ${y0} H${mx + sw * (0.9 - k * 0.1)}" stroke="#5a3a22" stroke-width="2.5"/>`;
    }
    if (i === mastXs.length - 1 && key !== 'floss') rig += `<path d="M${mx} ${top + 6} L${x1 + 30} ${wl - 30} L${mx + 6} ${wl - 30} Z" fill="url(#${g})" opacity=".92"/><path d="M${x1 - 4} ${wl - 26} L${x1 + 34} ${wl - 38}" stroke="#5a3a22" stroke-width="3"/>`;
    if (i === 0) rig += `<path d="M${mx} ${top} l-22 6 l22 6 Z" fill="${raider ? '#1e1614' : '#2a8a87'}"/>`;
  });
  // Dampfschlote
  if (steam) {
    const fx = steam === 1 ? [cx + half * 0.05] : steam === 2 ? [cx - half * 0.32, cx - half * 0.08] : [cx - half * 0.3, cx - half * 0.08, cx + half * 0.14];
    const fh = 44 + steam * 6, fw = 13 + steam * 1.5;
    rig += fx.map((x) => `<rect x="${x - fw / 2}" y="${wl - 22 - fh}" width="${fw}" height="${fh}" rx="2" fill="#2a2e33"/><rect x="${x - fw / 2}" y="${wl - 22 - fh * 0.78}" width="${fw}" height="${fh * 0.14}" fill="${({ glimmertitan: '#3fd8e8', glutbrecher: '#ff6a1e', sternenkoloss: '#9a7aff' } as Record<string, string>)[key] ?? '#2e8b88'}"/><rect x="${x - fw / 2 - 1.5}" y="${wl - 24 - fh}" width="${fw + 3}" height="5" fill="#14171a"/>
      <circle cx="${x - 6}" cy="${wl - 34 - fh}" r="9" fill="#8a8a8a" opacity=".35"/><circle cx="${x - 18}" cy="${wl - 46 - fh}" r="13" fill="#9a9a9a" opacity=".22"/>`).join('');
    rig += `<rect x="${cx - half * 0.62}" y="${wl - 46}" width="${half * 0.34}" height="26" rx="3" fill="#d8d0c0" stroke="#4a4038" stroke-width="2"/>${Array.from({ length: 4 }, (_, i) => `<rect x="${cx - half * 0.6 + 4 + i * half * 0.08}" y="${wl - 40}" width="${half * 0.05}" height="7" fill="#2a3a4a"/>`).join('')}`;
  }
  // Tesla-Spulen mit Lichtbogen
  const coils = key === 'sturmrufer' ? [-0.62, 0.24] : key === 'sternenkoloss' ? [-0.5, 0.42, 0.7] : [];
  if (coils.length) {
    const top = coils.map((f) => [cx + half * f, wl - 84] as const);
    rig += top.map(([x, y]) => `<path d="M${x - 5} ${wl - 22} L${x - 3} ${y} H${x + 3} L${x + 5} ${wl - 22} Z" fill="#b87a3a" stroke="#4a2e14" stroke-width="1.2"/><path d="M${x - 5} ${wl - 34} h10 M${x - 4} ${wl - 46} h8 M${x - 4} ${wl - 58} h8 M${x - 3} ${wl - 70} h6" stroke="#6a4220" stroke-width="2"/><ellipse cx="${x}" cy="${y}" rx="11" ry="4.5" fill="#dfe8f0" stroke="#4a5868" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="15" fill="#6fc4ff" opacity=".25"/>`).join('');
    for (let k = 1; k < top.length; k++) { const [a, b] = [top[k - 1], top[k]], n = 6; rig += `<path d="M${a[0]} ${a[1]} ${Array.from({ length: n - 1 }, (_, i) => `L${a[0] + (b[0] - a[0]) * (i + 1) / n} ${a[1] - 12 + (i % 2 ? 9 : -7)}`).join(' ')} L${b[0]} ${b[1]}" stroke="#bfe8ff" stroke-width="2.2" fill="none" stroke-linejoin="round"/>`; }
  }
  // Reaktor des Sternenkoloss
  if (key === 'sternenkoloss') rig += `<circle cx="${cx - half * 0.12}" cy="${wl - 44}" r="34" fill="#9a7aff" opacity=".25"/><circle cx="${cx - half * 0.12}" cy="${wl - 44}" r="19" fill="#d8c8ff" stroke="#3a2e78" stroke-width="3"/><ellipse cx="${cx - half * 0.12}" cy="${wl - 44}" rx="30" ry="9" fill="none" stroke="#7a68d8" stroke-width="3.5"/>`;
  // Drachenkopf am Bug
  if (key === 'drachenboot') rig += `<path d="M${x1 - 4} ${wl - 26} Q${x1 + 12} ${wl - 40} ${x1 + 8} ${wl - 62} Q${x1 + 10} ${wl - 76} ${x1 + 26} ${wl - 74} L${x1 + 42} ${wl - 64} L${x1 + 28} ${wl - 60} L${x1 + 38} ${wl - 54} L${x1 + 24} ${wl - 54} Q${x1 + 28} ${wl - 36} ${x1 + 16} ${wl - 24} Z" fill="#e0a83e" stroke="#5a2e10" stroke-width="1.8"/><path d="M${x1 + 14} ${wl - 74} l-12 -14 l20 10" fill="#f4e2b0" stroke="#5a2e10" stroke-width="1.2"/><circle cx="${x1 + 24}" cy="${wl - 67}" r="2.4" fill="#ff3a1e"/>`;
  if (key === 'floss') rig = `<path d="M${cx} ${wl - 8} V${wl - 70}" stroke="#5a3a22" stroke-width="3"/><path d="M${cx} ${wl - 66} Q${cx + 34} ${wl - 44} ${cx} ${wl - 16} Z" fill="url(#${g})"/>`;
  const glow = key === 'glutbrecher' || key === 'sternenkoloss' || key === 'sturmrufer' ? `<ellipse cx="${cx}" cy="${wl - 40}" rx="${half + 20}" ry="70" fill="${key === 'glutbrecher' ? '#ff7a2a' : key === 'sternenkoloss' ? '#8a6aff' : '#58b8ff'}" opacity=".13"/>` : ghost ? `<ellipse cx="${cx}" cy="${wl - 40}" rx="${half + 30}" ry="70" fill="#6fe8ff" opacity=".12"/>` : key === 'schillerschoner' ? `<ellipse cx="${cx}" cy="${wl - 50}" rx="${half + 20}" ry="80" fill="#ff9cf2" opacity=".16"/><ellipse cx="${cx + 30}" cy="${wl - 60}" rx="${half}" ry="60" fill="#8ff4ff" opacity=".12"/>` : key === 'glimmertitan' ? `<ellipse cx="${cx}" cy="${wl - 50}" rx="${half + 20}" ry="80" fill="#7fe8ff" opacity=".14"/>${Array.from({ length: 8 }, (_, i) => `<path d="M${x0 + 30 + i * (half * 2 - 60) / 7} ${wl + 2} l4 -7 l4 7 l-4 7 Z" fill="#7fe8ff"/>`).join('')}` : key === 'glimmerklipper' ? `<ellipse cx="${cx}" cy="${wl - 50}" rx="${half + 20}" ry="80" fill="#6fffe0" opacity=".16"/>${Array.from({ length: 6 }, (_, i) => `<path d="M${x0 + 30 + i * (half * 2 - 60) / 5} ${wl + 2} l4 -7 l4 7 l-4 7 Z" fill="#6fffe0"/>`).join('')}` : '';
  return svg(`0 0 ${W} 150`, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sTop}"/><stop offset="1" stop-color="${sBot}"/></linearGradient>
    <linearGradient id="${g}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fb7b0" stop-opacity=".9"/><stop offset="1" stop-color="#0d4a72" stop-opacity="0"/></linearGradient></defs>
    ${glow}<g ${owned ? '' : 'opacity=".38" style="filter:grayscale(1)"'}>${rig}${hull}</g>
    <path d="M0 ${wl + 4} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 V150 H0 Z" fill="url(#${g}w)"/>
    <path d="M10 ${wl + 4} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#e8fbf6" stroke-width="1.5" fill="none" opacity=".6"/>`, 'ship-art');
}

// ------------------------------------------------------------ Monster
export function monster(kind: string, locked = false) {
  const g = id('m');
  const sil = locked ? 'fill="#0e1e2c" stroke="#2a4a5e" stroke-width="2"' : '';
  const water = `<path d="M0 96 q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V140 H0 Z" fill="#0d4a72" opacity=".55"/><path d="M0 96 q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" stroke="#bff3ec" stroke-width="1.5" fill="none" opacity=".5"/>`;
  let body = '';
  switch (kind) {
    case 'jelly':
      body = `<defs><radialGradient id="${g}" cx="50%" cy="35%"><stop offset="0" stop-color="#ffe6f6"/><stop offset=".6" stop-color="#f3a6d6"/><stop offset="1" stop-color="#c25a9a"/></radialGradient>
        <radialGradient id="${g}g"><stop offset="0" stop-color="#ff7ac8" stop-opacity=".5"/><stop offset="1" stop-color="#ff7ac8" stop-opacity="0"/></radialGradient></defs>
        <circle cx="105" cy="70" r="62" fill="url(#${g}g)"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${70 + i * 14} 92 q-8 14 0 24 t0 22" stroke="#e88ac4" stroke-width="3" fill="none" opacity=".8"/>`).join('')}
        <path d="M58 92 Q58 30 105 28 Q152 30 152 92 Q140 86 130 92 Q118 86 105 92 Q92 86 80 92 Q70 86 58 92 Z" fill="url(#${g})" ${sil}/>
        <circle cx="105" cy="62" r="13" fill="#ffd0ee" opacity=".9"/><ellipse cx="88" cy="48" rx="10" ry="6" fill="#fff" opacity=".4"/>`;
      break;
    case 'serpent':
      body = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a9a72"/><stop offset="1" stop-color="#355840"/></linearGradient></defs>
        ${[[30, 96, 26], [74, 96, 24], [116, 96, 20]].map(([x, y, r]) => `<path d="M${x - r} ${y} A${r} ${r} 0 0 1 ${x + r} ${y}" fill="url(#${g})" ${sil}/><path d="M${x - 6} ${y - r + 2} l6 -12 l6 12" fill="#d9752f" ${locked ? 'opacity="0"' : ''}/>`).join('')}
        <path d="M140 96 Q146 50 176 46 Q200 46 202 62 Q196 70 180 68 Q166 70 162 96 Z" fill="url(#${g})" ${sil}/>
        <circle cx="184" cy="56" r="4.5" fill="#ffd040"/><circle cx="185" cy="56" r="2" fill="#2a1a0a"/>
        <path d="M188 66 l4 6 l3 -6 M196 64 l3 6 l2 -6" fill="#fffaf0"/><path d="M164 52 l-10 -14 l16 8" fill="#d9752f" ${locked ? 'opacity="0"' : ''}/>`;
      break;
    case 'raider':
      return shipProfile('kutter', { name: '', top: '', bottom: '', stripe: '', patch: [], cost: {} }, true, true);
    case 'crab':
      body = `<path d="M60 92 Q60 56 105 54 Q150 56 150 92 Z" ${sil || 'fill="#a8502f"'}/>
        <path d="M60 70 Q30 50 34 30 Q50 26 52 44 Q44 40 46 52 Q58 60 64 66 Z M150 70 Q180 50 176 30 Q160 26 158 44 Q166 40 164 52 Q152 60 146 66 Z" ${sil || 'fill="#c2562f"'}/>
        ${[0, 1, 2].map((i) => `<path d="M${70 + i * 10} 90 l-${14 + i * 4} 16 M${140 - i * 10} 90 l${14 + i * 4} 16" stroke="${locked ? '#2a4a5e' : '#8a3a1e'}" stroke-width="4"/>`).join('')}`;
      break;
    case 'worm':
      body = `<path d="M40 96 Q40 40 80 36 Q120 32 126 60 Q130 84 150 80 Q170 76 170 96 Z" ${sil || 'fill="#d4c43a"'}/><circle cx="72" cy="52" r="14" ${sil || 'fill="#3a2e10"'}/>`;
      break;
    case 'ray':
      body = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb0d0"/><stop offset="1" stop-color="#274a6a"/></linearGradient></defs>
        ${locked ? '' : '<ellipse cx="105" cy="62" rx="92" ry="44" fill="#58b8ff" opacity=".16"/>'}
        <path d="M105 104 Q112 118 96 130" stroke="${locked ? '#2a4a5e' : '#2f5578'}" stroke-width="5" fill="none" stroke-linecap="round"/>
        <path d="M92 28 L98 14 L104 27 L112 14 L118 28 Q150 34 196 66 Q160 72 134 90 Q118 104 105 106 Q92 104 76 90 Q50 72 14 66 Q60 34 92 28 Z" ${sil || `fill="url(#${g})"`}/>
        ${locked ? '' : `${[0, 1, 2, 3, 4].map((i) => `<circle cx="${88 - i * 13}" cy="${50 + i * 4}" r="${4.4 - i * 0.5}" fill="#d8f6ff"/><circle cx="${122 + i * 13}" cy="${50 + i * 4}" r="${4.4 - i * 0.5}" fill="#d8f6ff"/>`).join('')}<circle cx="94" cy="36" r="3" fill="#0a1a2a"/><circle cx="116" cy="36" r="3" fill="#0a1a2a"/>
        <path d="M40 58 L30 40 L37 38 L26 18 M170 58 L180 40 L173 38 L184 18" stroke="#c8f0ff" stroke-width="3" fill="none" stroke-linejoin="round"/>`}`;
      break;
    case 'drake':
      body = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8442e"/><stop offset="1" stop-color="#5a1c18"/></linearGradient>
        <linearGradient id="${g}f" x1="0" x2="1"><stop offset="0" stop-color="#fff2a0"/><stop offset=".4" stop-color="#ff9a2a"/><stop offset="1" stop-color="#ff3a10" stop-opacity="0"/></linearGradient></defs>
        ${[[24, 96, 20], [62, 96, 25]].map(([x, y, r]) => `<path d="M${x - r} ${y} A${r} ${r} 0 0 1 ${x + r} ${y}" ${sil || `fill="url(#${g})"`}/>${locked ? '' : `<path d="M${x - 7} ${y - r + 2} l7 -14 l7 14" fill="#e0703a"/>`}`).join('')}
        ${locked ? '' : `<path d="M154 50 L210 28 Q206 54 210 84 Z" fill="url(#${g}f)"/><path d="M92 74 Q60 50 40 30 Q74 34 86 46 Q80 30 82 18 Q100 34 108 58 Z" fill="#8a3224" stroke="#3a1210" stroke-width="1.6"/>`}
        <path d="M86 96 Q90 52 116 40 Q130 32 146 38 L162 44 L154 50 L138 52 L158 62 L148 68 Q132 66 124 72 Q116 82 118 96 Z" ${sil || `fill="url(#${g})"`}/>
        ${locked ? '' : '<path d="M118 40 Q108 24 90 18 Q112 14 128 34 Z" fill="#ecdcb4" stroke="#5a4020" stroke-width="1.4"/><circle cx="134" cy="44" r="3.6" fill="#ffd040"/><circle cx="135" cy="44" r="1.6" fill="#2a0a06"/><path d="M142 52 l3 6 l3 -5 M149 51 l3 5 l2 -5" fill="#fffaf0"/><path d="M96 92 Q98 66 114 54 M104 94 Q106 74 118 62" stroke="#ff9a4a" stroke-width="2.4" fill="none" opacity=".8"/>'}`;
      break;
    case 'kraken':
      body = locked ? `<path d="M70 96 Q60 20 105 16 Q150 20 140 96 Z" ${sil}/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${50 + i * 22} 96 q${i % 2 ? 12 : -12} -40 ${i % 2 ? -4 : 4} -70" stroke="#2a4a5e" stroke-width="9" fill="none" stroke-linecap="round"/>`).join('')}`
        : `<defs><radialGradient id="${g}" cx="45%" cy="30%"><stop offset="0" stop-color="#c88ad8"/><stop offset=".6" stop-color="#7a3a8a"/><stop offset="1" stop-color="#3a1448"/></radialGradient></defs>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${50 + i * 22} 98 q${i % 2 ? 14 : -14} -40 ${i % 2 ? -4 : 4} -66" stroke="#8a4a9a" stroke-width="10" fill="none" stroke-linecap="round"/>${[0, 1, 2].map((j) => `<circle cx="${50 + i * 22 + (i % 2 ? 4 : -4) * (j / 3)}" cy="${86 - j * 16}" r="2.2" fill="#f0c8f4"/>`).join('')}`).join('')}
        <path d="M74 96 Q62 26 105 14 Q148 26 136 96 Z" fill="url(#${g})"/><path d="M92 20 L105 0 L118 20" fill="#5a2a6a"/>
        <circle cx="92" cy="66" r="9" fill="#fff2a0"/><circle cx="118" cy="66" r="9" fill="#fff2a0"/><ellipse cx="92" cy="66" rx="3" ry="6" fill="#120818"/><ellipse cx="118" cy="66" rx="3" ry="6" fill="#120818"/>
        ${[[84, 40], [110, 34], [126, 48], [100, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#4a1e5a"/>`).join('')}`;
      break;
  }
  const q = locked ? `<text x="105" y="76" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="40" fill="#3a6a86">?</text>` : '';
  return svg('0 0 210 140', `${body}${water}${q}`, 'monster-art');
}

// ------------------------------------------------------------ Weltkarte
export interface ZoneInfo { id: string; name: string; x: number; y: number; r: number; color: string; danger: string; level: number; open: boolean }
export function worldChart(zones: ZoneInfo[]) {
  const g = id('w');
  const R = rng(9);
  const blob = (x: number, y: number, r: number) => {
    let d = '';
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2, rr = r * (0.75 + R() * 0.45);
      d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr * 0.8).toFixed(1)}`;
    }
    return d + 'Z';
  };
  const islands = Array.from({ length: 26 }, () => `<path d="${blob(40 + R() * 720, 40 + R() * 420, 6 + R() * 16)}" fill="#e8d4a0" stroke="#b89a60" stroke-width="1.2"/>`).join('') + Array.from({ length: 8 }, () => `<path d="${blob(790 + R() * 180, 40 + R() * 420, 6 + R() * 14)}" fill="#d8b890" stroke="#a07850" stroke-width="1.2"/>`).join('');
  const grid = Array.from({ length: 11 }, (_, i) => `<path d="M${i * 100} 0 V500 M0 ${i * 62.5} H1000" stroke="#d6b26a" stroke-width=".6" opacity=".18"/>`).join('');
  const zs = zones.map((z) => `<g class="zone ${z.open ? 'open' : 'locked'}" data-zone="${z.id}">
      <path d="${blob(z.x, z.y, z.r)}" fill="${z.color}" opacity="${z.open ? 0.55 : 0.25}" stroke="${z.open ? '#f4ead2' : '#7a8a96'}" stroke-width="2" stroke-dasharray="${z.open ? '0' : '6 6'}"/>
      ${z.open ? '' : `<path d="${blob(z.x, z.y, z.r * 0.9)}" fill="url(#${g}f)"/>`}
      <text x="${z.x}" y="${z.y - 4}" text-anchor="middle" class="zl">${z.name}</text>
      <text x="${z.x}" y="${z.y + 16}" text-anchor="middle" class="zs">${z.open ? z.danger : `Ab Stufe ${z.level}`}</text></g>`).join('');
  const route = zones.slice(1).map((z, i) => `<path d="M${zones[i].x} ${zones[i].y} Q${(zones[i].x + z.x) / 2 + 30} ${(zones[i].y + z.y) / 2 - 40} ${z.x} ${z.y}" stroke="#f4ead2" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round" fill="none" opacity=".55"/>`).join('');
  const rose = `<g transform="translate(80 430) scale(.8)"><circle r="44" fill="none" stroke="#d6b26a" stroke-width="1.5" opacity=".7"/><circle r="36" fill="none" stroke="#d6b26a" stroke-width=".8" opacity=".5"/>
    <path d="M0 -42 L7 0 L0 42 L-7 0 Z" fill="#d6b26a"/><path d="M-42 0 L0 -7 L42 0 L0 7 Z" fill="#d6b26a" opacity=".7"/><text y="-50" text-anchor="middle" class="zs">N</text></g>`;
  return svg('0 0 1000 500', `<defs><radialGradient id="${g}" cx="45%" cy="40%" r="80%"><stop offset="0" stop-color="#1a6a8a"/><stop offset=".6" stop-color="#0f3f5e"/><stop offset="1" stop-color="#08243a"/></radialGradient>
    <pattern id="${g}f" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#0b2232" opacity=".4"/><path d="M0 0 V10" stroke="#9fb4c4" stroke-width="1.5" opacity=".25"/></pattern></defs>
    <rect width="1000" height="500" fill="url(#${g})"/>${grid}${islands}${route}${zs}${rose}`, 'world-chart');
}

// ------------------------------------------------------------------ Reiter-Banner (rechte Bildhälfte des Kopfbereichs)
export function bannerArt(kind: string) {
  const g = id('bn');
  const vb = '0 0 360 150';
  switch (kind) {
    case 'laderaum': {
      const crate = (x: number, y: number, w: number, h: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${c}" stroke="#2a180c" stroke-width="2"/>
        <path d="M${x + 4} ${y + 4} L${x + w - 4} ${y + h - 4} M${x + w - 4} ${y + 4} L${x + 4} ${y + h - 4}" stroke="#3e2614" stroke-width="3" opacity=".55"/><rect x="${x}" y="${y}" width="${w}" height="6" fill="#00000030"/>`;
      return svg(vb, `<defs><radialGradient id="${g}" cx="62%" cy="18%" r="60%"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".7"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs>
        <rect width="360" height="150" fill="url(#${g})"/>
        <path d="M0 132 H360" stroke="#3e2614" stroke-width="6"/>
        ${crate(150, 70, 62, 62, '#9a6a3a')}${crate(212, 88, 46, 44, '#8a5e34')}${crate(166, 30, 44, 40, '#a8773e')}
        <ellipse cx="292" cy="130" rx="26" ry="6" fill="#00000040"/>
        <path d="M268 84 Q266 108 270 130 H314 Q318 108 316 84 Q292 76 268 84 Z" fill="#7a5230" stroke="#2a180c" stroke-width="2"/>
        <path d="M267 96 H317 M268 118 H316" stroke="#2b2e33" stroke-width="5"/>
        <path d="M100 132 Q96 108 112 98 Q128 92 136 104 Q144 120 136 132 Z" fill="#c8b48a" stroke="#6a5430" stroke-width="2"/><path d="M110 98 Q118 90 128 96" stroke="#6a5430" stroke-width="3" fill="none"/>
        <g class="swing"><path d="M232 0 V22" stroke="#2b2e33" stroke-width="2"/><rect x="224" y="22" width="16" height="22" rx="3" fill="#ffcf7a" stroke="#2b2e33" stroke-width="2.5"/><circle cx="232" cy="33" r="16" fill="#ffcf7a" opacity=".25"/></g>
        ${[[120, 128], [132, 130], [144, 127], [262, 131]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="3" fill="#f2b631" stroke="#a8700c" stroke-width="1"/>`).join('')}
        <path d="M60 40 l4 -9 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 Z" fill="#fff2c0" class="twinkle"/><path d="M330 50 l3 -6 l3 6 l6 3 l-6 3 l-3 6 l-3 -6 l-6 -3 Z" fill="#fff2c0" class="twinkle t2"/>`);
    }
    case 'werft': return svg(vb, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf9a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf9a" stop-opacity="0"/></linearGradient></defs>
        <circle cx="300" cy="44" r="26" fill="#ffd68a" opacity=".55"/><rect width="360" height="110" fill="url(#${g})"/>
        <path d="M0 128 H360 V150 H0 Z" fill="#0c2a3c"/><path d="M0 128 H360" stroke="#5a3b22" stroke-width="5"/>
        <path d="M70 130 L118 20 L166 130" stroke="#3e2614" stroke-width="7" fill="none" stroke-linejoin="round"/><path d="M84 100 H152 M96 72 H140 M106 48 H130" stroke="#3e2614" stroke-width="4"/>
        <path d="M118 20 L250 14" stroke="#3e2614" stroke-width="6"/><path d="M236 15 V58" stroke="#2b2e33" stroke-width="2"/><path d="M230 58 q6 12 12 0" stroke="#2b2e33" stroke-width="3" fill="none"/>
        <g class="swing s2"><rect x="222" y="62" width="28" height="18" rx="2" fill="#8a5e34" stroke="#2a180c" stroke-width="2"/></g>
        <path d="M190 118 Q230 136 300 118" stroke="#6b4a2e" stroke-width="7" fill="none" stroke-linecap="round"/>
        ${[200, 222, 244, 266, 288].map((x, i) => `<path d="M${x} ${120 + (i === 0 || i === 4 ? -2 : 4)} Q${x - 14} ${96} ${x - 4} ${70 + Math.abs(i - 2) * 6}" stroke="#7b4b2a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M${x} ${120 + (i === 0 || i === 4 ? -2 : 4)} Q${x + 14} ${96} ${x + 4} ${70 + Math.abs(i - 2) * 6}" stroke="#7b4b2a" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}
        <path d="M184 76 Q244 60 306 76" stroke="#8a5e34" stroke-width="4" fill="none"/>
        <path d="M30 128 V96 H46 V128 M38 96 V84" stroke="#3e2614" stroke-width="4" fill="none"/><circle cx="38" cy="80" r="5" fill="#ffcf7a" class="twinkle"/>`);
    case 'waffen': return svg(vb, `<defs><radialGradient id="${g}" cx="40%" cy="40%"><stop offset="0" stop-color="#5a6a78"/><stop offset="1" stop-color="#1a2028"/></radialGradient></defs>
        <path d="M150 30 L330 120 M330 30 L150 120" stroke="#6b4a2e" stroke-width="6" stroke-linecap="round" opacity=".9"/>
        <path d="M322 26 l14 -6 l-6 14 Z M158 26 l-14 -6 l6 14 Z" fill="#c9cfd6"/>
        <path d="M60 104 L160 88 Q174 86 176 96 L178 104 Q178 112 166 114 L66 122 Q52 122 52 112 Q52 106 60 104 Z" fill="url(#${g})" stroke="#0c1014" stroke-width="2"/>
        <rect x="58" y="100" width="12" height="26" rx="3" fill="#c9a25a"/><rect x="142" y="90" width="8" height="26" rx="2" fill="#c9a25a"/>
        <path d="M74 122 H170 L176 134 H68 Z" fill="#5a3b22" stroke="#2a180c" stroke-width="2"/>
        <circle cx="92" cy="136" r="10" fill="#3e2614" stroke="#c9a25a" stroke-width="2"/><circle cx="150" cy="136" r="10" fill="#3e2614" stroke="#c9a25a" stroke-width="2"/>
        ${[[230, 136], [250, 136], [270, 136], [290, 136], [240, 119], [260, 119], [280, 119], [250, 102], [270, 102], [260, 85]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5" fill="url(#${g})" stroke="#0c1014" stroke-width="1.5"/><circle cx="${x - 3}" cy="${y - 3}" r="2.5" fill="#ffffff" opacity=".35"/>`).join('')}
        <path d="M176 96 l18 -8 l-4 10 l18 2 l-18 6 l6 10 l-20 -8" fill="#ffcf7a" opacity=".85" class="twinkle"/>`);
    case 'crew': return svg(vb, `<defs><radialGradient id="${g}" cx="50%" cy="20%"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".6"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs>
        <rect width="360" height="150" fill="url(#${g})"/>
        <path d="M40 30 Q130 92 220 30" stroke="#c8a46e" stroke-width="3" fill="none"/><path d="M48 36 Q130 112 212 36 Q130 84 48 36 Z" fill="#d8c39a" stroke="#8a6a3e" stroke-width="2"/>
        <path d="M200 50 Q280 104 350 46" stroke="#c8a46e" stroke-width="3" fill="none"/><path d="M208 56 Q280 124 342 52 Q280 98 208 56 Z" fill="#c9b08a" stroke="#8a6a3e" stroke-width="2"/>
        <path d="M0 138 H360" stroke="#5a3b22" stroke-width="8"/>
        <path d="M92 138 V112 Q92 104 100 104 H118 Q126 104 126 112 V138" fill="#c9a25a" stroke="#6b5020" stroke-width="2"/><path d="M126 114 Q138 114 138 122 Q138 130 126 130" stroke="#c9a25a" stroke-width="4" fill="none"/>
        <path d="M94 104 Q104 96 112 102 Q120 94 126 104" fill="#fff6e0"/>
        <path d="M250 138 V118 H266 V138 M248 118 H268" stroke="#3e2614" stroke-width="3" fill="#7a5230"/>
        <circle cx="300" cy="126" r="11" fill="#3a5a7a" stroke="#c8a46e" stroke-width="2"/><path d="M300 115 L300 104" stroke="#3a5a7a" stroke-width="3"/>`);
    case 'gilde': {
      const flag = (x: number, c: string, c2: string, d: number) => `<g class="swing" style="animation-delay:${d}s;transform-origin:${x + 24}px 18px"><path d="M${x} 18 H${x + 48}" stroke="#3e2614" stroke-width="4" stroke-linecap="round"/>
        <path d="M${x + 4} 20 H${x + 44} V100 L${x + 24} 88 L${x + 4} 100 Z" fill="${c}" stroke="#d6b26a" stroke-width="2"/>
        <circle cx="${x + 24}" cy="52" r="12" fill="none" stroke="${c2}" stroke-width="4"/><path d="M${x + 24} 40 V64 M${x + 12} 52 H${x + 36}" stroke="${c2}" stroke-width="3"/></g>`;
      return svg(vb, `${flag(120, '#1f8a87', '#e8fbf6', 0)}${flag(190, '#7a2a1a', '#f2c230', 0.6)}${flag(260, '#2a3a66', '#e8c878', 1.2)}
        <path d="M100 140 H340" stroke="#5a3b22" stroke-width="6"/><path d="M60 140 L60 60 M50 70 L70 70" stroke="#c9a25a" stroke-width="4"/><circle cx="60" cy="54" r="7" fill="#ffcf7a" class="twinkle"/>`);
    }
    case 'bestiarium': return svg(vb, `<defs><radialGradient id="${g}" cx="70%" cy="60%"><stop offset="0" stop-color="#2ff5d8" stop-opacity=".35"/><stop offset="1" stop-color="#2ff5d8" stop-opacity="0"/></radialGradient></defs>
        <rect width="360" height="150" fill="url(#${g})"/>
        <path d="M360 150 Q300 120 290 80 Q284 50 310 40 Q330 34 330 56 Q330 70 316 70" stroke="#0a1a24" stroke-width="16" fill="none" stroke-linecap="round"/>
        ${[0, 1, 2, 3, 4].map((k) => `<circle cx="${304 + k * 6}" cy="${112 - k * 16}" r="3.4" fill="#2a5a6a"/>`).join('')}
        <g class="bobg"><ellipse cx="200" cy="58" rx="30" ry="22" fill="#e8a0ff" opacity=".85"/><ellipse cx="200" cy="62" rx="30" ry="10" fill="#b060d8" opacity=".6"/>
        ${[-18, -9, 0, 9, 18].map((dx) => `<path d="M${200 + dx} 70 q4 14 -2 26 q-4 12 2 22" stroke="#e8a0ff" stroke-width="2.5" fill="none" opacity=".7"/>`).join('')}<circle cx="200" cy="56" r="40" fill="#e8a0ff" opacity=".12"/></g>
        <path d="M60 120 q20 -18 40 0 t40 0 t40 0" stroke="#3a6a4a" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="180" cy="116" r="7" fill="#3a6a4a"/><circle cx="183" cy="114" r="2" fill="#ffe14a"/>
        ${[[120, 40, 4], [140, 20, 3], [250, 30, 5], [90, 70, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#9fe4ff" stroke-width="1.5" opacity=".6" class="bub"/>`).join('')}`);
    case 'karte': return svg(vb, `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8d8b0"/><stop offset="1" stop-color="#c8b48a"/></linearGradient></defs>
        <path d="M110 40 L250 30 L262 128 L118 136 Z" fill="url(#${g})" stroke="#8a6a3e" stroke-width="2"/>
        <path d="M140 70 Q170 50 190 74 Q210 96 236 80" stroke="#c94a32" stroke-width="2.5" stroke-dasharray="5 5" fill="none"/><path d="M232 74 l8 8 m0 -8 l-8 8" stroke="#c94a32" stroke-width="3"/>
        <path d="M130 100 q10 -10 22 -2 q10 8 20 0" fill="#9fb48a" opacity=".8"/><path d="M200 112 q12 -8 24 0 q-12 10 -24 0" fill="#9fb48a" opacity=".8"/>
        <ellipse cx="108" cy="88" rx="10" ry="48" fill="#b89a6a" stroke="#6a5430" stroke-width="2"/><ellipse cx="264" cy="79" rx="9" ry="50" fill="#b89a6a" stroke="#6a5430" stroke-width="2"/>
        <g class="spin" style="transform-origin:310px 60px"><circle cx="310" cy="60" r="34" fill="#0c2234" stroke="#d6b26a" stroke-width="3"/><path d="M310 30 L316 60 L310 90 L304 60 Z" fill="#d6b26a"/><path d="M280 60 L310 54 L340 60 L310 66 Z" fill="#8a6a3e"/><path d="M310 30 L316 60 L304 60 Z" fill="#c94a32"/></g>
        <path d="M40 130 L70 40 L80 130" stroke="#c9a25a" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="70" cy="40" r="5" fill="#c9a25a"/>`);
    case 'auftraege': {
      const note = (x: number, y: number, w: number, h: number, r: number, c: string) => `<g transform="rotate(${r} ${x + w / 2} ${y})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#efe2c0" stroke="#a88a5a" stroke-width="1.5"/>
        <path d="M${x + 8} ${y + 16} H${x + w - 8} M${x + 8} ${y + 26} H${x + w - 14} M${x + 8} ${y + 36} H${x + w - 10}" stroke="#8a7050" stroke-width="2"/><circle cx="${x + w / 2}" cy="${y + 5}" r="4.5" fill="${c}"/><circle cx="${x + w - 14}" cy="${y + h - 12}" r="8" fill="${c}" opacity=".85"/></g>`;
      return svg(vb, `<rect x="110" y="14" width="230" height="122" rx="6" fill="#6b4a2e" stroke="#3e2614" stroke-width="5"/>
        <path d="M110 44 H340 M110 76 H340 M110 108 H340" stroke="#5a3b22" stroke-width="2"/>
        ${note(124, 24, 62, 70, -5, '#c94a8a')}${note(196, 30, 62, 64, 3, '#8a2a20')}${note(268, 22, 60, 74, -2, '#2e8b88')}${note(150, 92, 54, 38, 6, '#c9932a')}
        <path d="M60 140 V70 M50 76 H70" stroke="#c9a25a" stroke-width="4"/><circle cx="60" cy="64" r="7" fill="#ffcf7a" class="twinkle"/>`);
    }
    default: return '';
  }
}

// ------------------------------------------------------------------ Medaillen für Erfolge
export function medal(tier: 'bronze' | 'silber' | 'gold', done: boolean, glyph: string) {
  const g = id('md');
  const [a, b, c] = tier === 'gold' ? ['#fff6c4', '#f2b631', '#9a6a10'] : tier === 'silber' ? ['#ffffff', '#c8d2dc', '#6a7884'] : ['#ffe0c0', '#d0844a', '#7a4320'];
  const rib = tier === 'gold' ? '#c94a32' : tier === 'silber' ? '#2e8b88' : '#5a6aa8';
  return svg('0 0 64 72', `<defs><radialGradient id="${g}" cx="38%" cy="32%"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
    <path d="M18 2 L28 30 L22 34 L10 6 Z" fill="${rib}"/><path d="M46 2 L36 30 L42 34 L54 6 Z" fill="${rib}" opacity=".85"/>
    <circle cx="32" cy="44" r="22" fill="url(#${g})" stroke="${c}" stroke-width="2"/>
    <circle cx="32" cy="44" r="16" fill="none" stroke="${a}" stroke-width="1.5" opacity=".7" stroke-dasharray="2 3"/>
    <text x="32" y="50" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-weight="800" font-size="17" fill="${c}">${glyph}</text>`, done ? 'medal' : 'medal off');
}
