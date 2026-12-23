// Drehbuch der Clips. Alle Längen in Schlägen (84 bpm): so fällt jeder Schnitt auf den Takt.
// shots[].run läuft in der Seite (fw = Spiel, S = Regie-Helfer aus stage.js) und gibt eine Funktion je Bild zurück.
// text: from/to in Schlägen ab Clip-Beginn; *Wort* wird farbig. Änderungen am Text brauchen keine neue Aufnahme.
const BEAT = 60 / 84;
const Z = {
  bucht: 'demo=1&zone=bucht&x=60&z=40', leucht: 'demo=1&zone=leucht', rost: 'demo=1&zone=rost', schwefel: 'demo=end&lvl=11&zone=schwefel', nebel: 'demo=end&lvl=14&zone=nebel&x=30&z=60',
  eis: 'demo=end&lvl=18&zone=eis', abgrund: 'demo=end&lvl=25&zone=abgrund', mahl: 'demo=end&lvl=33&zone=mahlstrom&storm=1', glut: 'demo=end&lvl=42&zone=glut&x=30&z=20', stern: 'demo=end&lvl=60&zone=sternen&x=60&z=40',
};
const H = Math.PI / 2; // alle fahren nach rechts (+x); Kamera-Drehung 0 = Seitenansicht, 1.57 = genau von vorn
/** Schönwetter-Einstellung: freie See, Kamerafahrt von a nach b ([Winkel, Abstand, Drehung]) */
const view = (id, beats, zone, ship, hour, a, b, extra = '', v = 20) => ({ id, beats, q: `${Z[zone]}&ship=${ship}&hour=${hour}`, run: `(fw,S)=>{
  S.clear(); S.top =${v}; const [x,z]=S.sea(45,.7,undefined,undefined,${(v * (1.5 + beats * BEAT)).toFixed(0)}); S.place(x,z,${H}); S.steer={throttle:1,turn:0};
  return (t)=>{ S.move(t,${JSON.stringify(a)},${JSON.stringify(b)},${(beats * BEAT).toFixed(3)}); ${extra} }; }` });
/** Schiffs-Einstellung: gleiche Kamera für alle, eine Breitseite auf den Schlag */
const ship = (key, beats, zone, hour, { dist = 66, pitch = 15, yaw = 0.78 } = {}) => ({ id: key, beats, q: `${Z[zone]}&ship=${key}&hour=${hour}`, run: `(fw,S)=>{
  S.clear(); S.guns(); S.top =18; const [x,z]=S.sea(45,.7,undefined,undefined,${(18 * (1.5 + beats * BEAT)).toFixed(0)}); S.place(x,z,${H}); S.steer={throttle:1,turn:0};
  return (t)=>{ S.move(t,[${pitch},${dist},${yaw}],[${pitch - 1},${(dist * 0.93).toFixed(1)},${yaw + 0.05 * beats}],${(beats * BEAT).toFixed(3)});
    for(const w of ${JSON.stringify(beats > 4 ? [0.03, 1.46] : [0.03])}) S.at(t,w,()=>{S.fire({x:fw.ship.x+4+w,z:fw.ship.z+75,vx:0,vz:0,aimY:1,alive:true});}); }; }` });
/** Gefecht: Gegner im Vordergrund, Schiff mit der Breitseite dahinter; Salven zu festen Zeiten, die Summe zählt hoch */
const volley = (id, beats, q, kind, ammo, { dz, hp, kill, at = [0.06, 1.46], color, scale = 1, a, b, k = 0.42, crit = false, each = '', barY = 5 }) => ({ id, beats, q, run: `(fw,S)=>{
  const e=S.find('${kind}'); S.clear([e]); S.guns(); const [x,z]=S.sea(75); S.place(x,z,${H},.3); S.steer={throttle:0,turn:0}; e.aggro=true; fw.combat.zapCd=1e9; ${crit ? '' : 'fw.combat.stats.crit=0;'}
  S.showBar=e; S.barY=${barY}; S.numColor='${color}'; S.numScale=${scale}; S.cam.with=e; S.cam.k=${k};
  const T=${JSON.stringify(at)}; return (t)=>{ S.move(t,${JSON.stringify(a)},${JSON.stringify(b)},${(beats * BEAT).toFixed(2)}); e.shotCd=99; e.dashCd=99; ${each}
    if(t<0.05){ S.put(e,fw.ship.x+1.5,fw.ship.z+${dz}); e.hp=e.maxHp*${hp}; }
    T.forEach((w,i)=>S.at(t,w,()=>{ if(${!!kill}&&i===T.length-1) S.finish(e); S.fire(e,'${ammo}'); },i)); }; }` });
const END = (from, to) => ({ end: true, from, to });
const STURM = `${Z.mahl}&ship=sturmrufer&hour=21`, GLUT = `${Z.glut}&ship=glimmertitan&hour=20.4`, SCHWEFEL = `${Z.schwefel}&ship=sturmvogel&hour=18.6`, STERN = `${Z.stern}&ship=sternenkoloss&hour=23`;

const CLIPS = [
  { id: '1-meere', title: 'Zehn Meere', shots: [
    view('glut', 4, 'glut', 'glimmertitan', 20.2, [30, 92, 0.5], [15, 74, 1.0]),
    view('stadt', 2, 'bucht', 'schoner', 21.6, [58, 60, 0.3], [40, 52, 0.7], '', 12),
    view('leucht', 2, 'leucht', 'fregatte', 22, [30, 58, 0.5], [20, 50, 0.9]),
    view('rost', 1, 'rost', 'panzerbarke', 17.6, [18, 46, 2.2], [17, 44, 2.35]),
    view('schwefel', 1, 'schwefel', 'sturmvogel', 20, [27, 52, 0.7], [26, 50, 0.85]),
    view('nebel', 1, 'nebel', 'flutbrecher', 8.4, [15, 52, 2.2], [14, 50, 2.35]),
    view('eis', 1, 'eis', 'sturmrufer', 11, [24, 54, 0.8], [23, 52, 0.95]),
    view('abgrund', 2, 'abgrund', 'panzerkreuzer', 23, [34, 74, 0.5], [22, 64, 0.95]),
    view('mahlstrom', 2, 'mahl', 'leviathan', 20.5, [15, 72, 0.7], [12, 66, 0.95], `S.at(t,0.12,()=>{fw.storm.strike(fw.ship.x-30,fw.ship.z-30,30);fw.dayNight.flash=.4;S.sfx.push([t,'thunder',1]);});`),
    view('sternen', 8, 'stern', 'sternenkoloss', 23, [38, 112, 0.35], [13, 84, 1.15]),
  ], text: [
    { from: 0, to: 3.95, hook: ['Das ist ein', '*Browserspiel*'] }, { from: 4, to: 5.95, label: 'Startbucht' }, { from: 6, to: 7.95, label: 'Leuchtalgen-Meer' },
    { from: 8, to: 8.95, label: 'Rostsee' }, { from: 9, to: 9.95, label: 'Schwefelgraben' }, { from: 10, to: 10.95, label: 'Nebelmeer' }, { from: 11, to: 11.95, label: 'Eismeer' },
    { from: 12, to: 13.95, label: 'Der Abgrund' }, { from: 14, to: 15.95, label: 'Der Mahlstrom' }, { from: 16, to: 19.2, label: 'Das Sternenmeer', sub: 'Meer 10 von 10' }, END(19.5, 24),
  ] },
  { id: '2-schiffe', title: 'Vom Kutter zum Sternenkoloss', shots: [
    ship('kutter', 4, 'bucht', 17.8, { dist: 40, pitch: 17 }), ship('schoner', 1, 'bucht', 18.8), ship('fregatte', 1, 'leucht', 21), ship('sturmvogel', 1, 'rost', 17.4), ship('flutbrecher', 1, 'nebel', 8.4),
    ship('sturmrufer', 1, 'eis', 16.5), ship('dampffregatte', 1, 'eis', 21.5), ship('panzerkreuzer', 1, 'abgrund', 23), ship('leviathan', 1, 'mahl', 20), ship('glimmertitan', 2, 'glut', 18.5, { dist: 70 }), ship('glutbrecher', 2, 'glut', 21, { dist: 74 }), ship('sternenkoloss', 8, 'stern', 23, { dist: 92 }),
  ], text: [
    { from: 0, to: 3.95, hook: ['So fängst du an.', '*Und dann …*'] }, { from: 0, to: 3.95, label: 'Kutter', key: 'kutter' },
    ...['Schoner', 'Fregatte', 'Sturmvogel', 'Flutbrecher', 'Sturmrufer', 'Dampffregatte', 'Panzerkreuzer', 'Leviathan'].map((n, i) => ({ from: 4 + i, to: 4.95 + i, label: n, key: n.toLowerCase() })),
    { from: 12, to: 13.95, label: 'Glimmer-Titan', key: 'glimmertitan' }, { from: 14, to: 15.95, label: 'Glutbrecher', key: 'glutbrecher' }, { from: 16, to: 19.2, label: 'Sternenkoloss', key: 'sternenkoloss' }, END(19.5, 24),
  ] },
  { id: '3-rochen', title: 'Er zielt dorthin, wo du gleich bist', shots: [
    { id: 'treffer', beats: 5, q: STURM, run: (fw, S) => {
      const e = S.find('ray'); S.clear([e]); S.guns(); const [x, z] = S.sea(70, 0.8, 260, 260), s = fw.ship; S.top = 14; S.place(x, z, Math.PI / 2); S.steer = { throttle: 1, turn: 0 }; fw.combat.zapCd = 1e9; e.aggro = true;
      return (t) => { S.move(t, [22, 58, 0.75], [27, 60, 0.45], 3.5); S.cam.ox = 7; S.cam.oz = 4; if (t < 0.9) S.put(e, s.x + 12, s.z + 14); if (t < 0.5) e.shotCd = 99; S.at(t, 0.5, () => { e.shotCd = 0; }); };
    } },
    { id: 'ausweichen', beats: 6, q: STURM, run: (fw, S) => {
      const e = S.find('ray'); S.clear([e]); S.guns(); const [x, z] = S.sea(70, 0.9, 260, 260), s = fw.ship, P = { x: 0, z: 0 }; S.top = 15; S.place(x, z, Math.PI / 2); fw.combat.zapCd = 1e9; e.aggro = true; S.cam.on = P; let X, Z;
      return (t) => { S.move(t, [38, 82, 0.3], [30, 74, 0.5], 4.2); if (t < 0.02) { X = s.x; Z = s.z; S.put(e, s.x + 8, s.z - 18); } const k = S.ease((t - 1.5) / 1.6); P.x = S.mix(X + 14, s.x + 6, k); P.z = S.mix(Z + 6, s.z - 1, k);
        S.at(t, 0.2, () => { e.shotCd = 0; }); S.at(t, 2.2, () => { e.shotCd = 0; }, 2); if (t < 0.2 || (t > 0.4 && t < 2.2) || t > 2.4) e.shotCd = 99;
        S.steer = { throttle: 1, turn: t > 0.38 && t < 0.95 ? -0.9 : t > 2.42 && t < 2.98 ? 0.9 : 0 }; };
    } },
    volley('konter', 5, STURM, 'ray', 'iron', { dz: 19, hp: 0.085, kill: true, color: '#ffd84a', a: [27, 58, 0.3], b: [22, 50, 0.6], crit: true, each: 'if(t<1.4){S.put(e,fw.ship.x+1.5,fw.ship.z+19,1.2);}' }),
    view('ende', 8, 'mahl', 'sturmrufer', 21, [24, 60, 0.4], [13, 48, 1.0]),
  ], text: [
    { from: 0, to: 4.95, hook: ['Dieser Gegner zielt dorthin,', 'wo du *gleich* sein wirst'] }, { from: 5.05, to: 10.9, hook: ['Kreis auf dem Wasser?', '*Kurs ändern!*'] }, { from: 11.05, to: 15.9, hook: ['Dann bist *du* dran'] }, END(16.5, 24),
  ] },
  { id: '4-drache', title: 'Was hilft gegen einen Drachen?', shots: [
    { id: 'feuer', beats: 4, q: GLUT, run: (fw, S) => {
      const e = S.find('drake'); S.clear([e]); S.guns(); const [x, z] = S.sea(75); S.place(x, z, Math.PI / 2, 0.3); S.steer = { throttle: 0, turn: 0 }; fw.combat.zapCd = 1e9; e.aggro = true; e.shotCd = 99; S.cam.with = e; S.cam.k = 0.62;
      return (t) => { S.move(t, [19, 64, 0.8], [26, 74, 0.45], 2.86); if (t < 0) S.put(e, fw.ship.x + 3, fw.ship.z + 25); S.at(t, 0.02, () => { e.shotCd = 0; }); };
    } },
    volley('brand', 4, GLUT, 'drake', 'fire', { dz: 25, hp: 0.36, color: '#ff9a4a', scale: 0.8, a: [26, 72, 0.4], b: [24, 66, 0.55], k: 0.62 }),
    volley('frost', 7, GLUT, 'drake', 'frost', { dz: 25, hp: 0.3, kill: true, at: [0.06, 1.46, 2.88], color: '#9fe4ff', scale: 1.25, a: [26, 78, 0.5], b: [21, 68, 0.75], k: 0.6 }),
    view('ende', 5, 'glut', 'glimmertitan', 20.4, [30, 92, 0.4], [15, 76, 0.95]),
  ], text: [
    { from: 0, to: 3.95, hook: ['Womit bekämpft man', 'einen *Drachen?*'] }, { from: 4.05, to: 7.95, hook: ['Mit Feuer?', 'Kratzt ihn *kaum*'] }, { from: 8.05, to: 14.9, hook: ['Mit *Frost:*', 'mehr als *3-mal* so viel'], tint: '#9fe4ff' }, END(15.3, 20),
  ] },
  { id: '5-chemie', title: 'Hier zählt echte Chemie', shots: [
    { id: 'krebs', beats: 4, q: SCHWEFEL, run: (fw, S) => {
      const e = S.find('crab'); S.clear([e]); S.guns(); const [x, z] = S.sea(75); S.place(x, z, Math.PI / 2, 0.3); S.steer = { throttle: 0, turn: 0 }; fw.combat.zapCd = 1e9; e.aggro = true; S.cam.with = e; S.cam.k = 0.9;
      return (t) => { S.move(t, [15, 25, 0.75], [20, 36, 0.4], 2.86); if (t < 0) S.put(e, fw.ship.x + 5, fw.ship.z + 22); e.dashCd = t < 1.2 ? 9 : 0; };
    } },
    volley('eisen', 4, SCHWEFEL, 'crab', 'iron', { dz: 15, hp: 1, color: '#e8edf2', scale: 0.8, a: [27, 46, 0.3], b: [24, 42, 0.45], k: 0.5, each: 'e.windup=.4;', barY: 3 }),
    volley('saeure', 7, SCHWEFEL, 'crab', 'acid', { dz: 15, hp: 1, kill: true, at: [0.06, 1.46, 2.88], color: '#b8f05a', scale: 1.25, a: [27, 45, 0.45], b: [21, 37, 0.7], k: 0.5, each: 'if(e.alive)e.windup=.4;', barY: 3 }),
    view('ende', 5, 'schwefel', 'sturmvogel', 20, [30, 58, 0.4], [16, 48, 0.95]),
  ], text: [
    { from: 0, to: 3.95, hook: ['In diesem Spiel gewinnt,', 'wer *Chemie* versteht'] }, { from: 4.05, to: 7.95, hook: ['Eisenkugeln prallen', 'am Panzer *ab*'] },
    { from: 8.05, to: 14.9, hook: ['Der Panzer ist Kalk.', '*Säure löst ihn auf*'], tint: '#b8f05a' }, { from: 9.5, to: 14.9, formula: 'CaCO₃ + 2 H⁺ → Ca²⁺ + H₂O + CO₂↑' }, END(15.3, 20),
  ] },
  { id: '6-boss', title: 'Der Sternenfresser', shots: [
    { id: 'auftritt', beats: 4, q: STERN, run: (fw, S) => {
      const b = S.find('boss'); S.clear([b]); S.guns(); S.quiet = true; const [x, z] = S.sea(85); S.place(x - 10, z - 70, Math.PI / 2, 0); S.steer = { throttle: 0, turn: 0 }; b.aggro = false; let X = x - 12; S.cam.on = b;
      return (t) => { X += 11 / 30; S.put(b, X, z, Math.PI / 2); b.ship.speed = 11; S.move(t, [9, 74, 1.2], [15, 96, 0.8], 2.86); S.cam.ox = 5; };
    } },
    { id: 'sperrfeuer', beats: 6, q: STERN, run: (fw, S) => {
      const b = S.find('boss'); S.clear([b]); S.guns(); S.quiet = true; const [x, z] = S.sea(85, 0.8), s = fw.ship, P = { x: 0, z: 0 }; S.top = 16; S.place(x, z, Math.PI / 2, 1); fw.combat.zapCd = 1e9; b.barrageCd = 99; b.hp = b.maxHp * 0.45; S.cam.on = P; let X, Z, B;
      return (t) => { b.aggro = true; S.move(t, [40, 128, 0.25], [27, 112, 0.5], 4.2); if (t < 0.02) { X = s.x + 20; Z = s.z - 2; B = s.x + 14; } B += 7 / 30; S.put(b, B, z - 44, Math.PI / 2); b.ship.speed = 7;
        const k = S.ease((t - 0.9) / 1.9); P.x = S.mix(X, s.x + 9, k); P.z = S.mix(Z, s.z - 12, k); S.at(t, 0.05, () => { b.barrageCd = 0; }); S.steer = { throttle: 1, turn: t > 0.3 && t < 1.0 ? -0.75 : t > 2.6 && t < 3.2 ? 0.6 : 0 }; };
    } },
    { id: 'duell', beats: 6, q: STERN, run: (fw, S) => {
      const b = S.find('boss'); S.clear([b]); S.guns(); S.quiet = false; const [x, z] = S.sea(85, 1.1); S.place(x, z, Math.PI / 2, 0.4); S.steer = { throttle: 1, turn: 0 }; S.top = 11; fw.combat.zapCd = 1e9; b.aggro = true; b.barrageCd = 99; S.showBar = b; S.barY = 16; S.cam.with = b; S.cam.k = 0.5;
      return (t) => { S.move(t, [17, 122, 1.15], [21, 106, 0.95], 4.3); if (b.alive) { S.put(b, fw.ship.x + 2, fw.ship.z + 33, Math.PI / 2); b.ship.speed = 11; } if (t < 0.05) b.hp = b.maxHp * 0.06;
        S.at(t, 0.05, () => S.fire(b)); S.at(t, 1.45, () => { S.fire(b); void 1; }); S.at(t, 2.5, () => { S.finish(b, 0.55); S.fire(b); }); };
    } },
    view('ende', 8, 'stern', 'sternenkoloss', 23, [38, 112, 0.35], [14, 84, 1.05]),
  ], text: [
    { from: 0, to: 3.95, hook: ['Dieser Boss hat', "*200'000'000* Rumpf"] }, { from: 4.05, to: 9.95, hook: ['Unter halbem Rumpf:', '*acht* Blitze hintereinander'] }, { from: 10.05, to: 15.9, hook: ['Versenkst du ihn allein', 'oder *mit Freunden?*'] }, END(16.5, 24),
  ] },
];
module.exports = { CLIPS, BEAT };
