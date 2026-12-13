// Flaschenpost-Rätsel: Die Lösung ist ein Feld der Seekarte (z. B. «D17»).
// Spalte und Zeile verstecken sich in Chemie-Fragen. Bei falschen Antworten gibt es gezielte Hinweise
// (wo liegt der Denkfehler?) statt der Lösung – erst nach zwei Fehlversuchen darf man nachschlagen.
import { COLS, NCELL, CELL } from '../world/grid';
import { HALF } from '../config';

export interface Clue { text: string; value: number; hint: string; explain: string }
export interface Riddle {
  id: number; zone: string; cell: string; x: number; z: number;
  story: string; col: Clue; row: Clue;
  tries: number; solved: boolean; found: boolean; peeked?: boolean;
}

// Z, Symbol, Name, Valenzelektronen, Periode, häufigste Massenzahl
const EL: [number, string, string, number, number, number][] = [
  [1, 'H', 'Wasserstoff', 1, 1, 1], [2, 'He', 'Helium', 2, 1, 4], [3, 'Li', 'Lithium', 1, 2, 7], [4, 'Be', 'Beryllium', 2, 2, 9],
  [5, 'B', 'Bor', 3, 2, 11], [6, 'C', 'Kohlenstoff', 4, 2, 12], [7, 'N', 'Stickstoff', 5, 2, 14], [8, 'O', 'Sauerstoff', 6, 2, 16],
  [9, 'F', 'Fluor', 7, 2, 19], [10, 'Ne', 'Neon', 8, 2, 20], [11, 'Na', 'Natrium', 1, 3, 23], [12, 'Mg', 'Magnesium', 2, 3, 24],
  [13, 'Al', 'Aluminium', 3, 3, 27], [14, 'Si', 'Silicium', 4, 3, 28], [15, 'P', 'Phosphor', 5, 3, 31], [16, 'S', 'Schwefel', 6, 3, 32],
  [17, 'Cl', 'Chlor', 7, 3, 35], [18, 'Ar', 'Argon', 8, 3, 40], [19, 'K', 'Kalium', 1, 4, 39], [20, 'Ca', 'Calcium', 2, 4, 40],
];
const sup = (n: number) => String(n).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
const sub = (s: string) => s.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

type Gen = (r: () => number) => Clue[];
const colLetter = (n: number) => COLS[n - 1];

// ---------------------------------------------------------------- Spalten (1–20 → A–T)
const COL_EASY: Gen = () => EL.map(([z, s, n]) => ({
  value: z, text: `Spalte: der n-te Buchstabe des Alphabets – n ist die Ordnungszahl von ${n}.`,
  hint: 'Die Ordnungszahl zählt die Protonen im Kern. Sie steht im Periodensystem über dem Symbol – nicht die Masse darunter.',
  explain: `${n} (${s}) hat ${z} Protonen → Ordnungszahl ${z} → ${z}. Buchstabe = ${colLetter(z)}.`,
}));
const COL_ELECTRONS: Gen = () => EL.map(([z, s, n]) => ({
  value: z, text: `Spalte: n-ter Buchstabe – n ist die Zahl der Elektronen in einem neutralen ${n}-Atom.`,
  hint: 'Ein neutrales Atom hat genau so viele Elektronen wie Protonen.',
  explain: `Neutrales ${s}: Elektronen = Protonen = ${z} → ${colLetter(z)}.`,
}));
const COL_IONS: Gen = () => {
  const ions: [number, string, number][] = [[11, 'Na', 1], [12, 'Mg', 2], [13, 'Al', 3], [19, 'K', 1], [20, 'Ca', 2], [17, 'Cl', -1], [16, 'S', -2], [8, 'O', -2], [9, 'F', -1], [3, 'Li', 1]];
  return ions.map(([z, s, q]) => ({
    value: z, text: `Spalte: n-ter Buchstabe – n ist die Zahl der Protonen im ${s}${sup(Math.abs(q)).replace('¹', '')}${q > 0 ? '⁺' : '⁻'}-Ion.`,
    hint: 'Bei der Ionenbildung ändern sich nur die Elektronen – die Protonen im Kern bleiben gleich.',
    explain: `${s} hat ${z} Protonen, egal ob als Atom oder Ion → ${colLetter(z)}.`,
  }));
};
const COL_SUM: Gen = () => {
  const out: Clue[] = [];
  for (const [a, sa, na] of EL) for (const [b, sb, nb] of EL) {
    if (a >= b || a + b > NCELL || a < 3) continue;
    out.push({ value: a + b, text: `Spalte: n-ter Buchstabe – n ist die Summe der Ordnungszahlen von ${na} und ${nb}.`,
      hint: 'Ordnungszahlen im Periodensystem nachschlagen und addieren – nicht die Massenzahlen.',
      explain: `${sa}: ${a}, ${sb}: ${b} → ${a} + ${b} = ${a + b} → ${colLetter(a + b)}.` });
  }
  return out;
};

// ---------------------------------------------------------------- Zeilen (1–20)
const ROW_VALENCE: Gen = () => EL.filter(([z]) => z !== 2).map(([, s, n, v]) => ({
  value: v, text: `Zeile: die Zahl der Valenzelektronen von ${n}.`,
  hint: 'Valenzelektronen sitzen in der äussersten Schale. Bei Hauptgruppenelementen: Hauptgruppennummer = Valenzelektronen.',
  explain: `${n} (${s}) steht in der ${v}. Hauptgruppe → ${v} Valenzelektronen.`,
}));
const ROW_ALKANE: Gen = () => ['Methan', 'Ethan', 'Propan', 'Butan', 'Pentan', 'Hexan', 'Heptan', 'Octan', 'Nonan', 'Decan', 'Undecan', 'Dodecan'].map((n, i) => ({
  value: i + 1, text: `Zeile: die Zahl der Kohlenstoffatome in ${n}.`,
  hint: 'Meth- 1, Eth- 2, Prop- 3, But- 4 – danach griechische Zahlwörter: Pent(a) 5, Hex(a) 6, Hept(a) 7 …',
  explain: `${n}: Stamm «${n.slice(0, -2)}» → ${i + 1} C-Atome (C${sub(String(i + 1))}H${sub(String(2 * (i + 1) + 2))}).`,
}));
const ROW_ATOMS: Gen = () => ([
  ['H2O', 'Wasser', 3, '2 H + 1 O'], ['CO2', 'Kohlendioxid', 3, '1 C + 2 O'], ['NH3', 'Ammoniak', 4, '1 N + 3 H'], ['CH4', 'Methan', 5, '1 C + 4 H'],
  ['NaOH', 'Natronlauge (fest)', 3, '1 Na + 1 O + 1 H'], ['CaCO3', 'Kalk', 5, '1 Ca + 1 C + 3 O'], ['HNO3', 'Salpetersäure', 5, '1 H + 1 N + 3 O'],
  ['C2H4', 'Ethen', 6, '2 C + 4 H'], ['H2SO4', 'Schwefelsäure', 7, '2 H + 1 S + 4 O'], ['H3PO4', 'Phosphorsäure', 8, '3 H + 1 P + 4 O'],
  ['CH3COOH', 'Essigsäure', 8, '2 C + 4 H + 2 O'], ['C2H5OH', 'Ethanol', 9, '2 C + 6 H + 1 O'], ['C3H8', 'Propan', 11, '3 C + 8 H'],
  ['C6H6', 'Benzol', 12, '6 C + 6 H'], ['C4H10', 'Butan', 14, '4 C + 10 H'], ['(NH4)2SO4', 'Ammoniumsulfat', 15, '2·(1 N + 4 H) + 1 S + 4 O'],
  ['C5H12', 'Pentan', 17, '5 C + 12 H'], ['C6H14', 'Hexan', 20, '6 C + 14 H'], ['Al2O3', 'Aluminiumoxid', 5, '2 Al + 3 O'],
] as [string, string, number, string][]).map(([f, n, v, how]) => ({
  value: v, text: `Zeile: die Zahl aller Atome in einem Teilchen ${sub(f)} (${n}).`,
  hint: 'Alle tiefgestellten Zahlen zusammenzählen; ohne Zahl zählt ein Atom einmal. Eine Zahl hinter der Klammer gilt für alles in der Klammer.',
  explain: `${sub(f)}: ${how} = ${v} Atome.`,
}));
const ROW_NEUTRONS: Gen = () => EL.filter(([z, , , , , a]) => a - z >= 1 && a - z <= NCELL).map(([z, s, n, , , a]) => ({
  value: a - z, text: `Zeile: die Zahl der Neutronen im Atomkern von ${s}-${a} (${n}).`,
  hint: 'Massenzahl = Protonen + Neutronen. Also: Neutronen = Massenzahl − Ordnungszahl.',
  explain: `${s}-${a}: ${a} − ${z} = ${a - z} Neutronen.`,
}));
const ROW_PH: Gen = () => {
  const out: Clue[] = [];
  for (let n = 1; n <= 5; n++) out.push({ value: n, text: `Zeile: der pH-Wert einer Salzsäure mit c(HCl) = ${(10 ** -n).toLocaleString('de-CH', { maximumFractionDigits: 6 })} mol/L.`,
    hint: 'HCl ist eine starke Säure: c(H₃O⁺) = c(HCl). pH = −log c(H₃O⁺) – die Zahl der Nachkommastellen bis zur 1 zählen.',
    explain: `c(H₃O⁺) = 10⁻${sup(n).replace('¹', '¹')} mol/L → pH = ${n}.` });
  for (let n = 1; n <= 4; n++) out.push({ value: 14 - n, text: `Zeile: der pH-Wert einer Natronlauge mit c(NaOH) = ${(10 ** -n).toLocaleString('de-CH', { maximumFractionDigits: 6 })} mol/L (25 °C).`,
    hint: 'Bei Laugen zuerst den pOH bestimmen: pOH = −log c(OH⁻). Dann pH = 14 − pOH.',
    explain: `c(OH⁻) = 10⁻${sup(n)} mol/L → pOH = ${n} → pH = 14 − ${n} = ${14 - n}.` });
  return out;
};
const ROW_IONS: Gen = () => ([
  ['Na', 11, 1], ['Mg', 12, 2], ['Al', 13, 3], ['K', 19, 1], ['Ca', 20, 2], ['Cl', 17, -1], ['S', 16, -2], ['O', 8, -2], ['F', 9, -1], ['Li', 3, 1], ['N', 7, -3],
] as [string, number, number][]).map(([s, z, q]) => ({
  value: z - q, text: `Zeile: die Zahl der Elektronen im ${s}${sup(Math.abs(q)).replace('¹', '')}${q > 0 ? '⁺' : '⁻'}-Ion.`,
  hint: 'Positive Ladung = Elektronen abgegeben, negative Ladung = Elektronen aufgenommen. Start: Elektronen = Ordnungszahl.',
  explain: `${s}: ${z} Elektronen im Atom, Ladung ${q > 0 ? '+' : '−'}${Math.abs(q)} → ${z} ${q > 0 ? '−' : '+'} ${Math.abs(q)} = ${z - q}.`,
}));
const ROW_OX: Gen = () => ([
  ['H2SO4', 'S', 6, '2·(+1) + x + 4·(−2) = 0'], ['HNO3', 'N', 5, '(+1) + x + 3·(−2) = 0'], ['KMnO4', 'Mn', 7, '(+1) + x + 4·(−2) = 0'],
  ['CO2', 'C', 4, 'x + 2·(−2) = 0'], ['Fe2O3', 'Fe', 3, '2x + 3·(−2) = 0'], ['K2Cr2O7', 'Cr', 6, '2·(+1) + 2x + 7·(−2) = 0'],
  ['HClO4', 'Cl', 7, '(+1) + x + 4·(−2) = 0'], ['SO2', 'S', 4, 'x + 2·(−2) = 0'], ['H3PO4', 'P', 5, '3·(+1) + x + 4·(−2) = 0'],
  ['CO', 'C', 2, 'x + (−2) = 0'], ['MnO2', 'Mn', 4, 'x + 2·(−2) = 0'], ['NaClO3', 'Cl', 5, '(+1) + x + 3·(−2) = 0'],
] as [string, string, number, string][]).map(([f, e, v, eq]) => ({
  value: v, text: `Zeile: die Oxidationszahl von ${e} in ${sub(f)}.`,
  hint: 'Sauerstoff zählt meist −2, Wasserstoff +1, Alkalimetalle +1. Die Summe aller Oxidationszahlen ergibt die Ladung des Teilchens (hier 0).',
  explain: `${sub(f)}: ${eq} → x = +${v}.`,
}));
const ROW_MOLAR: Gen = () => ([
  ['H2', 2, '2·1'], ['He', 4, '4'], ['CH4', 16, '12 + 4·1'], ['NH3', 17, '14 + 3·1'], ['H2O', 18, '2·1 + 16'], ['HF', 20, '1 + 19'], ['LiH', 8, '7 + 1'], ['C', 12, '12'], ['BH3', 14, '11 + 3·1'],
] as [string, number, string][]).map(([f, v, how]) => ({
  value: v, text: `Zeile: die molare Masse von ${sub(f)} in g/mol (gerundet).`,
  hint: 'Atommassen addieren (gerundet): H 1, He 4, Li 7, B 11, C 12, N 14, O 16, F 19.',
  explain: `M(${sub(f)}) = ${how} = ${v} g/mol.`,
}));

/** Schwierigkeit 0–2 je nach Stufe des Kapitäns */
function banks(diff: number) {
  const col: Gen[] = [COL_EASY, COL_ELECTRONS];
  const row: Gen[] = [ROW_VALENCE, ROW_ALKANE, ROW_ATOMS];
  if (diff >= 1) { col.push(COL_IONS); row.push(ROW_NEUTRONS, ROW_PH, ROW_IONS); }
  if (diff >= 2) { col.push(COL_SUM); row.push(ROW_OX, ROW_MOLAR); }
  return { col, row };
}

const STORIES = [
  (zn: string) => `Das Papier ist fleckig, die Tinte verlaufen: «Wer dies findet – unsere Kiste liegt ${zn}. Wir haben die Stelle verschlüsselt, damit kein Plünderer sie liest.»`,
  (zn: string) => `Eine Laborantin vor der Flut hat ihren Notvorrat versenkt. Auf dem Zettel: «Nur wer Chemie versteht, findet ihn – irgendwo ${zn}.»`,
  (zn: string) => `Ein Kapitän schreibt: «Mein Schiff sinkt. Den Glimmer habe ich in eine Kiste gepackt und ${zn} versenkt. Lies die Koordinaten wie ein Chemiker.»`,
  (zn: string) => `Ein Brief der alten Seekarten-Gilde: «Prüfung für Lotsen. Finde das Feld ${zn} – dort wartet dein Lohn.»`,
];

/** neues Rätsel würfeln; water(x, z) prüft, ob an der Stelle tiefes Wasser ist */
export function makeRiddle(id: number, zoneId: string, zoneLoc: string, level: number, water: (x: number, z: number) => boolean, r: () => number = Math.random): Riddle | null {
  const diff = level < 6 ? 0 : level < 12 ? 1 : 2;
  const b = banks(diff);
  const cols = b.col.flatMap((g) => g(r)).filter((c) => c.value >= 1 && c.value <= NCELL);
  const rows = b.row.flatMap((g) => g(r)).filter((c) => c.value >= 1 && c.value <= NCELL);
  for (let t = 0; t < 200; t++) {
    const col = cols[Math.floor(r() * cols.length)], row = rows[Math.floor(r() * rows.length)];
    const i = col.value - 1, j = row.value - 1;
    // eine Stelle mit tiefem Wasser im Feld suchen
    for (let k = 0; k < 12; k++) {
      const x = -HALF + (i + 0.2 + r() * 0.6) * CELL, z = -HALF + (j + 0.2 + r() * 0.6) * CELL;
      if (!water(x, z)) continue;
      return { id, zone: zoneId, cell: `${COLS[i]}${j + 1}`, x, z, story: STORIES[Math.floor(r() * STORIES.length)](zoneLoc), col, row, tries: 0, solved: false, found: false };
    }
  }
  return null;
}

/** Antwort prüfen: gibt Rückmeldung zu Spalte und Zeile getrennt */
export function checkRiddle(rd: Riddle, answer: string): { ok: boolean; colOk: boolean; rowOk: boolean; msg: string } {
  const m = /^\s*([A-Za-z])\s*-?\s*(\d{1,2})\s*$/.exec(answer);
  if (!m) return { ok: false, colOk: false, rowOk: false, msg: 'Gib ein Feld ein: erst den Buchstaben (Spalte), dann die Zahl (Zeile) – zum Beispiel D17.' };
  const col = m[1].toUpperCase(), row = Number(m[2]);
  const colOk = col === rd.cell[0], rowOk = row === Number(rd.cell.slice(1));
  if (colOk && rowOk) return { ok: true, colOk, rowOk, msg: `Richtig! ${rd.col.explain} ${rd.row.explain}` };
  const parts: string[] = [];
  if (colOk) parts.push('Die Spalte stimmt.');
  else {
    const g = COLS.indexOf(col) + 1;
    parts.push(`Die Spalte stimmt nicht (${col} = ${g}. Buchstabe). ${rd.col.hint}`);
  }
  if (rowOk) parts.push('Die Zeile stimmt.');
  else parts.push(`Die Zeile stimmt nicht. ${rd.row.hint}`);
  return { ok: false, colOk, rowOk, msg: parts.join(' ') };
}
