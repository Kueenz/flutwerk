// Regie-Helfer in der Seite: Kamera, Schiff, Gegner, Ton-Protokoll, Schadenszahlen.
window.__stage = (() => {
  const S = { t: 0, sfx: [], cam: { pitch: 30, dist: 60, yaw: 0, shift: -0.07, look: 1 }, steer: null, showBar: null };
  const D = Math.PI / 180;
  S.init = () => {
    const fw = window.__fw, { rig, ship, combat, sound } = fw;
    document.getElementById('hud').style.display = 'none';
    Object.defineProperty(ship, 'manual', { get: () => S.steer, set() {} });
    let top = ship.maxSpeed; Object.defineProperty(ship, 'maxSpeed', { get: () => S.top ?? top, set(v) { top = v; } }); // S.top = feste Fahrt, das Spiel rechnet sie sonst neu aus
    let fl = 0; Object.defineProperty(fw.dayNight, 'flash', { get: () => fl, set(v) { fl = Math.min(v, S.flashMax ?? 0.4); } }); // Blitze blenden nicht das ganze Bild aus
    sound.sfx = (n, v = 1) => S.sfx.push([S.t, n, v]);
    sound.chime = (k) => S.sfx.push([S.t, 'chime', k]);
    combat.ev.number = () => {};
    // eigene Kamera: frei wählbarer Winkel, sonst wie im Spiel
    rig.update = (dt) => {
      if (S.keep) S.away(); // auch nachgerufene Begleitschiffe aus dem Bild
      const c = S.cam, on = c.on ?? ship, f = c.with ? { x: S.mix(on.x, c.with.x, c.k), z: S.mix(on.z, c.with.z, c.k) } : on;
      rig.target.x = f.x + (c.ox || 0); rig.target.z = f.z + (c.oz || 0);
      rig.dist = rig.distGoal = c.dist / rig.size; rig.yaw = rig.yawGoal = c.yaw;
      const p = c.pitch * D, cam = rig.camera, tx = rig.target.x, tz = rig.target.z;
      cam.position.set(tx + Math.sin(c.yaw) * Math.cos(p) * c.dist, Math.sin(p) * c.dist, tz + Math.cos(c.yaw) * Math.cos(p) * c.dist);
      cam.lookAt(tx, c.look, tz);
      if (rig.shakeAmt > 0.001) { const q = rig.shakeAmt ** 2 * 0.8; cam.position.x += (Math.random() - 0.5) * q; cam.position.y += (Math.random() - 0.5) * q * 0.6; cam.position.z += (Math.random() - 0.5) * q; rig.shakeAmt *= Math.exp(-dt * 7); }
      if (c.shift) cam.setViewOffset(innerWidth, innerHeight, 0, c.shift * innerHeight, innerWidth, innerHeight); else if (cam.view?.enabled) cam.clearViewOffset();
    };
  };
  S.place = (x, z, heading, speed = 1) => { const s = window.__fw.ship; s.x = x; s.z = z; s.heading = heading; s.speed = s.maxSpeed * speed; S.cut = true; };
  /** alle Gegner bis auf die genannten weit weg */
S.clear = (keep = []) => { S.keep = keep; S.away(); };
  S.away = () => { for (const e of window.__fw.combat.enemies) if (!S.keep.includes(e) && Math.abs(e.x) < 2500) { e.x += 5000; if (e.spawnX !== undefined) e.spawnX += 5000; if (e.ship) e.ship.x += 5000; if (e.pts && e.lay) e.lay(e.x, e.z, e.heading); } };
  S.find = (kind, n = 0) => window.__fw.combat.enemies.filter((e) => e.alive && (kind === 'boss' ? e.boss : e.kind === kind && !e.boss && !e.legend)).sort((a, b) => a.level - b.level)[n];
  /** Gegner an eine Stelle setzen, Blick zum Schiff (oder feste Richtung) */
  S.put = (e, x, z, h) => {
    const s = window.__fw.ship; e.x = e.spawnX = x; e.z = e.spawnZ = z; e.heading = h ?? Math.atan2(s.x - x, s.z - z);
    if (e.ship) { e.ship.x = x; e.ship.z = z; e.ship.heading = e.heading; }
    if (e.pts && e.lay) e.lay(x, z, e.heading);
    return e;
  };
  const mix = (a, b, k) => a + (b - a) * k, ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  S.mix = mix; S.ease = ease;
  /** Kamerafahrt: [Winkel, Abstand, Drehung] von a nach b in sec Sekunden */
  S.move = (t, a, b, sec) => { const k = ease(t / sec); S.cam.pitch = mix(a[0], b[0], k); S.cam.dist = mix(a[1], b[1], k); S.cam.yaw = mix(a[2], b[2], k); };
  /** freies Wasser suchen: ringsum und auf dem ganzen Fahrweg (run) tief, ausserhalb der Schutzzonen */
  S.sea = (r = 60, front = 0.6, sx, sz, run = r) => {
    const { ship, combat } = window.__fw, hm = combat.hm; sx ??= ship.x; sz ??= ship.z;
    const HALF = (hm.cell * hm.res) / 2, foam = (x, z) => hm.foam[Math.floor((z + HALF) / hm.cell) * hm.res + Math.floor((x + HALF) / hm.cell)] ?? 0;
    const free = (x, z) => { for (let a = -r * 0.8; a <= run + r * 0.6; a += 2.5) for (let b = -r * 0.5; b <= r * front; b += 2.5) if (hm.heightAt(x + a, z + b) > -4 || foam(x + a, z + b) > 0.15 || combat.safe(x + a, z + b)) return false; return true; };
    for (let d = 0; d < 900; d += 14) for (let a = 0; a < 6.28; a += Math.max(0.15, 14 / (d + 1))) {
      const x = sx + Math.sin(a) * d, z = sz + Math.cos(a) * d; if (Math.abs(x) < 900 && Math.abs(z) < 900 && hm.heightAt(x, z) < -5 && free(x, z)) return [x, z];
    }
    console.error('keine freie See gefunden'); return [sx, sz];
  };
  /** Regie über die Kanonen: hold = keine automatischen Salven, fire = Salve jetzt */
  S.guns = () => {
    const c = window.__fw.combat, orig = c.fireBroadside.bind(c); S.hold = true;
    c.fireBroadside = (ship, side, target, owner, me) => { if (me ? !S.hold : !S.quiet) orig(ship, side, target, owner, me); };
    S.fire = (target, ammo = 'iron') => {
      const s = window.__fw.ship, side = Math.sign((target.x - s.x) * Math.cos(s.heading) - (target.z - s.z) * Math.sin(s.heading)) || 1;
      window.__fw.prog.ammo[ammo] = 99; c.ammo = ammo; if (target.hp !== undefined) { S.last = S.salvo?.sum || S.last; S.salvo = { e: target, hp: target.hp, sum: 0, t: S.t }; } orig(s, side, target, c.player, true);
    };
  };
  /** einmalige Ereignisse nach Zeit: S.at(t, 1.2, () => …) */
  const done = new Set(); S.at = (t, when, f, tag = '') => { const k = when + tag + f.toString(); if (t >= when && !done.has(k)) { done.add(k); f(); } };
  /** letzte Salve soll versenken: Rest höchstens so gross wie die Salve davor */
  S.finish = (e, f = 0.78) => { const v = S.salvo?.sum || S.last; if (v) e.hp = Math.min(e.hp, v * f); };
  S.hero = () => { const p = window.__fw.combat.player; p.ship.hp = p.maxHp; };
  let out, g;
  /** Bild + Schadenszahlen + Lebensbalken → JPEG */
  S.shoot = (q) => {
    const src = document.getElementById('c'); if (!out) { out = document.createElement('canvas'); out.width = src.width; out.height = src.height; g = out.getContext('2d'); }
    const W = out.width, H = out.height, cam = window.__fw.rig.camera, k = W / 1080; g.drawImage(src, 0, 0);
    const pr = (x, y, z) => { const v = window.__fw.rig.target.clone().set(x, y, z).project(cam); return v.z > 1 ? null : [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
    const e = S.showBar;
    if (e) {
      const p = pr(e.x, (e.aimY ?? 2) + (S.barY ?? 5), e.z);
      if (p) {
        const w = 340 * k, h = 22 * k, x = Math.min(W - w - 50 * k, Math.max(50 * k, p[0] - w / 2)), y = Math.max(640 * k, p[1]);
        g.lineJoin = 'round';
        if (e.alive) {
          g.font = `700 ${50 * k}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 9 * k; g.strokeStyle = 'rgba(4,12,20,.75)'; g.fillStyle = '#f4ead2';
          g.strokeText(e.name, x + w / 2, y - 16 * k); g.fillText(e.name, x + w / 2, y - 16 * k);
          g.fillStyle = 'rgba(6,16,26,.8)'; g.beginPath(); g.roundRect(x - 5 * k, y - 5 * k, w + 10 * k, h + 10 * k, 13 * k); g.fill();
          g.fillStyle = '#e8573f'; g.beginPath(); g.roundRect(x, y, Math.max(h, w * Math.max(0, e.hp / e.maxHp)), h, 10 * k); g.fill();
        }
        // Schaden der laufenden Breitseite als eine Summe, die hochzählt (echte Werte aus dem Gefecht)
        const v = S.salvo;
        if (v && v.e === e) {
          const sum = Math.round(v.hp - Math.max(0, e.hp)); if (sum > v.sum) { v.sum = sum; v.t = S.t; v.t0 ??= S.t; }
          const a = S.t - v.t; v.show = (v.show ?? 0) + (v.sum - (v.show ?? 0)) * 0.55;
          if (v.sum && a < 1) {
            const size = 128 * k * (S.numScale || 1) * (1 + 0.22 * Math.max(0, 1 - a / 0.12)); g.globalAlpha = a > 0.7 ? 1 - (a - 0.7) / 0.3 : 1;
            g.font = `800 ${size}px "Barlow Condensed", sans-serif`; g.textAlign = 'center'; g.lineWidth = 15 * k; g.strokeStyle = 'rgba(4,12,20,.85)'; g.fillStyle = S.numColor || '#ffd84a';
            const txt = '−' + Math.round(v.show > v.sum * 0.985 ? v.sum : v.show).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'"), ty = y - 92 * k, tw = g.measureText(txt).width / 2 + 40 * k, tx = Math.min(W - tw, Math.max(tw, x + w / 2)); g.strokeText(txt, tx, ty); g.fillText(txt, tx, ty); g.globalAlpha = 1;
          }
        }
      }
    }
    return out.toDataURL('image/jpeg', q);
  };
  return S;
})();
