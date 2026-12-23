// Der Meeresgrund unter der Tiefsee: die versunkene Welt, je Seegebiet eine andere.
// Alles im Wasser-Shader gezeichnet und räumlich verschoben (Parallaxe) – es kostet keine Modelle.
export const BED = { keins: 0, stadt: 1, risse: 2, adern: 3, eis: 4, sterne: 5, friedhof: 6, fabrik: 7 } as const;
export type BedKind = keyof typeof BED;

export const SEABED_GLSL = /* glsl */ `
uniform float uBedKind;
uniform vec3 uBedA;
uniform vec3 uBedB;
uniform float uBedVis;

// Zellgrenzen mit fester Lage: x = Abstand zur Grenze, y = Zellwert
vec2 plates(vec2 p){
  vec2 n = floor(p), fr = fract(p), id = vec2(0.0); float d1 = 8.0, d2 = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + 0.12 + 0.76 * hash22(n + g) - fr;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = n + g; } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d2) - sqrt(d1), hash12(id + 3.7));
}

// Grundriss eines Gebäudes, Tanks oder Rumpfs; <0 = innen
float footprint(vec2 f, vec2 h, float cellH){
  if (uBedKind > 5.5 && uBedKind < 6.5) {
    float a = cellH * 6.283; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f;
    // Schiffsrumpf: zwei Kreisbögen, ein Heck
    float r = 0.95; float w = length(vec2(abs(f.x) + r - 0.105, f.y)) - r;
    return max(w, -f.y - 0.31);
  }
  if (uBedKind > 6.5 && cellH > 0.55) return length(f) - h.x * 0.95;
  vec2 q = abs(f) - h;
  float a = max(q.x, q.y);
  // Hof oder Anbau: viele Gebäude sind winklig statt rechteckig
  if (cellH < 0.6) { vec2 k = abs(f - h * vec2(cellH < 0.3 ? 0.62 : -0.62, 0.6)) - h * 0.52; a = max(a, -max(k.x, k.y)); }
  return a;
}

// Stadt, Fabrik und Schiffsfriedhof: Körper, die aus der Tiefe aufragen
vec4 bedSolid(vec2 p, vec2 off, float t, float night, out vec3 glow){
  glow = vec3(0.0);
  bool ships = uBedKind > 5.5 && uBedKind < 6.5;
  float S = ships ? 34.0 : 19.0;
  const mat2 M = mat2(0.921, 0.389, -0.389, 0.921);
  p = M * p; off = M * off;
  float d0 = 5.0, d1 = 25.0;
  int n = uQuality > 0.5 ? 10 : 5;
  float pd = d0;
  for (int i = 0; i < 10; i++){
    if (i >= n) break;
    float d = mix(d0, d1, float(i) / float(n - 1));
    vec2 q = (p + off * d) / S, c = floor(q), f = q - c - 0.5;
    vec2 h = hash22(c + 7.0), g = hash22(c + 31.0);
    float roof = ships ? 13.0 + h.x * 7.0 : mix(6.5, 24.0, pow(h.x, 0.42));
    vec2 hs = vec2(0.24 + g.x * 0.17, 0.24 + g.y * 0.17);
    if (h.y > 0.86 || d < roof) { pd = d; continue; }
    float fp = footprint(f, hs, g.x);
    if (fp > 0.0) { pd = d; continue; }
    vec2 tf = (p + off * roof) / S - c - 0.5;
    float ft = footprint(tf, hs, g.x);
    vec3 base = uBedA * mix(vec3(0.42), vec3(1.05, 1.0, 0.92), h.y * h.y) * (0.75 + 0.5 * g.y);
    if (ft <= 0.0) {
      // Dach: Rand, Aufbauten, Bewuchs
      float rim = smoothstep(-0.035, -0.012, ft);
      vec2 u = floor(tf * 14.0);
      float unit = step(0.8, hash12(u + c * 3.0)) * step(ft, -0.06);
      float moss = vnoise(tf * 11.0 + c), hole = smoothstep(0.62, 0.7, vnoise(tf * 7.0 + c * 2.0)) * (1.0 - rim);
      vec3 col = base * (1.0 + rim * 0.28 + unit * 0.4) * (0.7 + 0.5 * moss) * (1.0 - hole * 0.62);
      // eingestürzte Dächer zeigen die Decken darunter
      col += base * hole * 0.35 * step(0.6, fract(tf.x * 26.0));
      if (ships) { col *= 0.7 + 0.5 * step(0.5, fract(tf.y * 22.0 + tf.x * 6.0)); glow += uBedB * exp(-dot(tf, tf) * 90.0) * step(0.55, h.y) * (0.6 + 0.4 * sin(t * 1.3 + h.x * 40.0)); }
      else if (h.x < 0.16) glow += uBedB * exp(-dot(tf, tf) * 260.0) * (0.5 + 0.5 * sin(t * 1.7 + g.x * 30.0)) * 1.2; // Warnlicht auf hohen Dächern
      return vec4(col, roof);
    }
    // Fassade: genaue Tiefe suchen, dann Stockwerke und Fenster
    float a = pd, b = d;
    for (int k = 0; k < 3; k++){ if (uQuality < 0.5) break; float m = (a + b) * 0.5; if (footprint((p + off * m) / S - c - 0.5, hs, g.x) > 0.0) a = m; else b = m; }
    vec2 wf = (p + off * b) / S - c - 0.5;
    float side = abs(wf.x) / hs.x > abs(wf.y) / hs.y ? wf.y : wf.x;
    vec3 col = base * (0.5 + 0.22 * step(abs(wf.y) / hs.y, abs(wf.x) / hs.x));
    if (!ships) {
      vec2 wi = vec2(floor(side * S / 1.5), floor(b / 1.5));
      vec2 wq = abs(fract(vec2(side * S / 1.5, b / 1.5)) - 0.5);
      float win = step(max(wq.x, wq.y), 0.3), r = hash12(wi + c * 7.0);
      col *= 1.0 - win * 0.45;
      glow += uBedB * win * step(0.68, r) * (0.7 + 0.3 * sin(t * (0.3 + r) + r * 50.0)) * 1.7;
    }
    return vec4(col, b);
  }
  // Strassen am Grund
  vec2 q = (p + off * d1) / S; vec2 st = abs(fract(q) - 0.5);
  float road = smoothstep(0.43, 0.46, max(st.x, st.y));
  vec3 col = uBedA * (0.3 + 0.14 * vnoise(q * 6.0));
  if (!ships) { vec2 lc = floor(q * 4.0); glow += uBedB * exp(-dot(fract(q * 4.0) - 0.5, fract(q * 4.0) - 0.5) * 60.0) * step(0.8, hash12(lc)) * road * 0.8; }
  return vec4(col * (1.0 - road * 0.3), d1);
}

// liefert Farbe (wird beleuchtet), Eigenlicht und Deckkraft
float seabed(vec2 p, vec3 V, vec3 N, float t, float night, out vec3 col, out vec3 glow){
  col = vec3(0.0); glow = vec3(0.0);
  if (uBedKind < 0.5) return 0.0;
  // Blick unter Wasser: gebrochen und durch die Wellen verzerrt
  vec2 off = -V.xz / max(V.y, 0.3) * 0.72 + N.xz * 0.13 / (1.0 + uStorm * 1.6);
  if (uBedKind < 1.5 || uBedKind > 5.5) {
    float area = smoothstep(0.34, 0.52, fbm2(p * 0.0062 + 4.0));
    if (area < 0.01) return 0.0;
    vec4 b = bedSolid(p, off, t, night, glow);
    float ext = exp(-(b.w - 5.0) * 0.062);
    col = b.rgb; glow *= ext * area * (0.12 + night * 0.95);
    return ext * area;
  }
  if (uBedKind < 2.5) {
    // Lavarisse: treibende Krustenplatten, dazwischen Glut
    vec2 q = p + off * 2.6 + vec2(t * 0.16, t * 0.09);
    vec2 warp = vec2(vnoise(q * 0.09), vnoise(q * 0.09 + 9.0)) * 5.0;
    vec2 a = plates((q + warp) * 0.052);
    float fine = texture2D(uTile, q * 0.021).b;
    float heat = smoothstep(0.3, 0.75, fbm2(q * 0.017 + t * 0.006));
    float wide = 0.035 + heat * 0.12;
    float crack = 1.0 - smoothstep(0.0, wide, a.x);
    float hair = smoothstep(0.55, 0.9, fine) * (0.25 + heat * 0.6);
    float pulse = 0.75 + 0.25 * sin(t * 0.8 + a.y * 20.0);
    col = uBedA * (0.5 + a.y * 0.5) * (0.7 + 0.5 * vnoise(q * 0.7));
    glow = uBedB * (pow(crack, 2.2) * 2.6 + hair * 0.55 + exp(-a.x * 9.0) * 0.28 * heat) * pulse;
    glow += (uBedB * 0.6 + 0.4) * pow(crack, 9.0) * 1.5 * heat;
    // ruhige, dunkle Flächen zwischen den Glutfeldern: sonst geht jedes Schiff darin unter
    glow *= (0.5 + night * 0.4) * (0.22 + 0.78 * smoothstep(0.36, 0.62, fbm2(q * 0.0085 + 31.0)));
    return 0.92;
  }
  if (uBedKind < 3.5) {
    // Leuchtadern in zwei Tiefen, durch die Lichtpulse laufen
    for (int k = 0; k < 2; k++) {
      if (k == 1 && uQuality < 0.5) break;
      float d = k == 0 ? 5.0 : 15.0; vec2 q = p + off * d;
      vec2 w = vec2(vnoise(q * 0.03 + t * 0.01), vnoise(q * 0.03 + 17.0)) * 16.0;
      float v = fbm2((q + w) * (k == 0 ? 0.026 : 0.036) + float(k) * 9.0);
      float line = exp(-abs(v - 0.5) * (k == 0 ? 95.0 : 60.0)) + 0.5 * exp(-abs(v - 0.62) * 130.0);
      float run = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(dot(q, vec2(0.05, 0.08)) + v * 30.0 - t * 0.9), 3.0);
      glow += mix(uBedA, uBedB, k == 0 ? smoothstep(0.35, 0.7, vnoise(q * 0.02)) : 0.85) * line * run * (k == 0 ? 0.9 : 0.5);
    }
    vec2 c = floor((p + off * 9.0) * 0.32), f = fract((p + off * 9.0) * 0.32) - 0.5; float h = hash12(c);
    glow += uBedB * exp(-dot(f, f) * 40.0) * step(0.93, h) * (0.5 + 0.5 * sin(t * (0.6 + h) + h * 90.0));
    glow *= 0.16 + night * 0.95;
    col = uBedA * 0.22;
    return 0.35;
  }
  if (uBedKind < 4.5) {
    // Eisplatten tief unter dem Kiel, mit hellen Rissen
    vec2 q = p + off * 6.0; vec2 warp = vec2(vnoise(q * 0.11), vnoise(q * 0.11 + 5.0)) * 3.0;
    vec2 a = plates((q + warp) * 0.035), b = plates((p + off * 14.0) * 0.06 + 20.0);
    float cr = exp(-a.x * 34.0), cr2 = exp(-b.x * 26.0);
    col = uBedA * (0.42 + 0.75 * a.y) + uBedB * (cr * 0.42 + cr2 * 0.16);
    glow = uBedB * (cr * 0.2 + cr2 * 0.09) * night;
    return 0.62 * smoothstep(0.3, 0.55, fbm2(p * 0.007 + 2.0) + 0.12);
  }
  // Sternensee: Nebelbänder und Sterne in drei Tiefen
  vec2 q = p + off * 30.0;
  float neb = fbm2(q * 0.011 + vec2(t * 0.004, 0.0)), n2 = fbm2(q * 0.019 - 7.0);
  // Milchstrassen-Band, wiederholt sich alle 1.3 Einheiten (Verzerrung vor dem Runden, sonst entsteht eine Kante)
  float bx = dot(q, vec2(0.62, 0.78)) * 0.006 + (neb - 0.5) * 1.6; bx -= 1.3 * floor(bx / 1.3 + 0.5);
  float band = exp(-bx * bx * 9.0);
  glow = (uBedA * smoothstep(0.35, 0.85, neb) * 0.5 + uBedB * smoothstep(0.45, 0.9, n2) * 0.42) * (0.45 + band) + mix(uBedA, vec3(1.0), 0.4) * band * 0.16;
  for (int k = 0; k < 3; k++) {
    float fk = float(k), sc = 0.16 + fk * 0.13; vec2 s = (p + off * (14.0 + fk * 26.0)) * sc, c = floor(s), f = fract(s) - 0.5;
    vec2 h = hash22(c + fk * 19.0); f -= (h - 0.5) * 0.7;
    float tw = 0.55 + 0.45 * sin(t * (1.0 + h.x * 3.0) + h.y * 60.0), m = step(0.62, hash12(c + 5.0 + fk));
    float dd = dot(f, f);
    glow += mix(vec3(0.75, 0.86, 1.0), mix(uBedB, vec3(1.0, 0.85, 0.6), h.x), h.y * 0.7) * (exp(-dd * 420.0) * 2.4 + exp(-dd * 60.0) * 0.16) * m * tw * (0.4 + h.x);
  }
  glow *= 0.55 + night * 0.35;
  col = vec3(0.0);
  return 0.55;
}
`;
