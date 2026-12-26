// Prüft Wellen und Board ohne Browser. Starten: node tests/physics.mjs
import { Waves, SEA } from '../js/waves.js';
import { BoardBody } from '../js/board.js';
import { Ragdoll } from '../js/ragdoll.js';
import { rauigkeit, windfeld, lies } from '../js/wind.js';
import { BAHN, BAHN_KITE, LAEUFE, WERT, ZONEN, gelbWert, haelt, hoeher, schwung, spannung, treffer, zeiger, zone } from '../js/skala.js';
import { beruehrt, weiche, vorfahrt } from '../js/verkehr.js';
import { bahn, beginn, fallzeit, tiefgang, zaeh } from '../js/relaunch.js';
import * as THREE from 'three';

let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok    ' : 'FEHLER'} ${name}${info ? `: ${info}` : ''}`); };
const sea = (spot, wind) => { const w = new Waves(); w.setSwell({ H: 0, c: 1, L: 100, bz: 0, vp: 0, wf: 3, wb: 6, mode: 0 }); w.setSea(SEA[spot][wind], 0.35, 1, wind); for (let i = 0; i < 600; i++) w.tick(1 / 60); return w; };

for (const spot of ['brouwersdam', 'reschensee']) for (const wind of [12, 18, 25, 33]) {
  const w = sea(spot, wind), o = {}; let err = 0, fold = 9, vmax = 0, dv = 0, ds = 0, brk = 0; const n = 3000;
  for (let i = 0; i < n; i++) {
    const x = (i * 7.31) % 400 - 200, z = (i * 13.77) % 400 - 200; w.rest(x, z, o); err = Math.max(err, Math.hypot(o.x + o.X - x, o.z + o.Z - z)); const J = (1 + o.xx) * (1 + o.zz) - o.xz ** 2; fold = Math.min(fold, J); if (J < w.u.uCapJ.value) brk++; vmax = Math.max(vmax, Math.hypot(o.u, o.v));
  }
  for (let i = 0; i < 200; i++) { // Neigung und Höhenänderung gegen Differenzen
    const x = i * 1.7 - 150, z = i * 2.3 - 200, s = w.surface(x, z, {}), e = 0.01; ds = Math.max(ds, Math.abs((w.height(x + e, z) - w.height(x - e, z)) / (2 * e) - s.sx));
    const a = w.height(x, z); w.tick(0.004); dv = Math.max(dv, Math.abs((w.height(x, z) - a) / 0.004 - s.ht)); w.tick(-0.004);
  }
  ok(`Wellen ${spot} ${wind} kn`, err < 0.01 && fold > 0.1 && ds < 0.05 && dv < 0.15 && brk / n < 0.15, `Umkehrung ${(err * 1000).toFixed(1)} mm, engste Stelle ${fold.toFixed(2)}, Strömung bis ${vmax.toFixed(1)} m/s, brechend ${(brk / n * 100).toFixed(1)} %, Abweichung Neigung ${ds.toFixed(3)}, Hub ${dv.toFixed(3)} m/s`);
}

// ---------- Andere auf dem Wasser ----------
{ // Ein anderer fährt mit 7 m/s geradeaus, der Spieler kommt aus allen Richtungen. zielt: Er lenkt mit Vorhalt auf ihn zu, sonst hält er seinen Kurs genau auf Kollision
  const D = 1 / 60, wr = a => Math.atan2(Math.sin(a), Math.cos(a)), tief = () => true;
  const fahrt = (winkel, v, daneben, zielt, V = 7, T = 9, t0 = 5) => {
    const f = { ox: 0, oz: 0 }, P = { vx: Math.sin(winkel) * v, vz: Math.cos(winkel) * v }, o = { nah: 99, quer: 0, ruck: 0, weg: 0, traf: false }; let yaw = winkel, z = 0;
    P.x = -P.vx * t0 + daneben * Math.cos(winkel); P.z = V * t0 - P.vz * t0 - daneben * Math.sin(winkel); // ohne Ausweichen treffen sie sich nach t0 Sekunden
    for (let i = 0; i < T / D; i++) {
      const a = f.wx || 0, b = f.wz || 0; z += V * D; weiche(f, D, f.ox, z + f.oz, 0, V, P, tief); const x = f.ox, y = z + f.oz, r = Math.hypot(x - P.x, y - P.z);
      if (zielt) { const th = Math.min(3, r / v), want = Math.atan2(x + f.wx * th - P.x, y + (V + f.wz) * th - P.z); yaw += Math.max(-1.3, Math.min(1.3, wr(want - yaw) * 3)) * D; P.vx = Math.sin(yaw) * v; P.vz = Math.cos(yaw) * v; }
      P.x += P.vx * D; P.z += P.vz * D; o.nah = Math.min(o.nah, r); o.traf ||= beruehrt(f, x, 0, y, P); o.quer = Math.max(o.quer, Math.hypot(f.wx, f.wz)); o.ruck = Math.max(o.ruck, Math.hypot(f.wx - a, f.wz - b) / D); o.weg = Math.max(o.weg, Math.hypot(f.ox, f.oz));
    }
    o.rest = Math.hypot(f.ox, f.oz); return o; };
  // Wie auf dem Wasser beobachtet: Der Spieler ändert dreh Sekunden vor dem Treffpunkt noch seinen Kurs, und die Bahn des anderen ist gebogen (bogen, rad/s)
  const spaet = (winkel, v, knick, bogen, dreh = 2.2, V = 7, t0 = 5) => {
    const f = { ox: 0, oz: 0 }, bahn = []; let x = 0, z = 0; for (let i = 0; i < 8 / D; i++) { const a = bogen * (i * D - t0); x += Math.sin(a) * V * D; z += Math.cos(a) * V * D; bahn.push([x, z, Math.sin(a) * V, Math.cos(a) * V]); }
    const kurs = t => winkel + (t < t0 - dreh ? knick : 0), P = {}; [P.x, P.z] = bahn[Math.round(t0 / D)]; for (let i = Math.round(t0 / D); i > 0; i--) { P.x -= Math.sin(kurs(i * D)) * v * D; P.z -= Math.cos(kurs(i * D)) * v * D; } let nah = 99;
    bahn.forEach(([x, z, vx, vz], i) => { const a = kurs(i * D); P.vx = Math.sin(a) * v; P.vz = Math.cos(a) * v; weiche(f, D, x + f.ox, z + f.oz, vx, vz, P, tief); P.x += P.vx * D; P.z += P.vz * D; nah = Math.min(nah, Math.hypot(x + f.ox - P.x, z + f.oz - P.z)); }); return nah; };
  const knapp = [], neben = []; for (let w = 1; w < 24; w++) for (const v of [3, 7, 11]) for (const knick of [-0.6, 0, 0.6]) for (const bogen of [-0.4, 0, 0.4]) knapp.push(spaet(w * Math.PI / 12, v, knick, bogen)); for (const w of [-0.15, 0.15]) for (const v of [6.5, 7.5, 8.5]) neben.push(spaet(w, v, 0, 0));
  ok('Andere weichen auch aus, wenn der Kurs sich ändert', knapp.filter(n => n < 1.3).length <= knapp.length * 0.01, `${knapp.length} Begegnungen, ${knapp.filter(n => n < 1.3).length} Treffer, engste ${Math.min(...knapp).toFixed(1)} m`);
  ok('Andere machen Platz, wenn man neben ihnen herfährt', Math.min(...neben) > 1.6, `engste ${Math.min(...neben).toFixed(1)} m`);
  const stur = [], ziel = []; for (let w = 0; w < 24; w++) for (const v of [5, 9, 14]) { if (w % 24 === 0 && v < 8) continue; /* hinterher und langsamer: erreicht ihn nie */ for (const d of [-1.5, 0, 1.5]) stur.push(fahrt(w * Math.PI / 12, v, d, false)); if (v > 8) ziel.push(fahrt(w * Math.PI / 12, v, 0, true, 7, 20)); }
  const m = (L, k) => Math.max(...L.map(o => o[k])), treffer = L => L.filter(o => o.traf).length;
  ok('Andere weichen aus', !treffer(stur) && Math.min(...stur.map(o => o.nah)) > 2, `${stur.length} Kollisionskurse, engste Begegnung ${Math.min(...stur.map(o => o.nah)).toFixed(1)} m`);
  ok('Ausweichen sieht nach Lenken aus', m([...stur, ...ziel], 'quer') < 4 && m([...stur, ...ziel], 'ruck') < 14 && m([...stur, ...ziel], 'weg') < 12, `höchstens ${m([...stur, ...ziel], 'quer').toFixed(1)} m/s zur Seite, ${m([...stur, ...ziel], 'weg').toFixed(1)} m neben der Bahn`);
  ok('Danach zurück auf die Bahn', fahrt(Math.PI / 2, 9, 0, false, 7, 25).rest < 0.5);
  ok('Wer darauf zuhält, trifft', treffer(ziel) > ziel.length * 0.6, `${treffer(ziel)} von ${ziel.length}`);
  const steht = [-2, -0.5, 0, 0.5, 2].map(d => fahrt(Math.PI / 2, 0.01, d, false)); ok('Niemand fährt den Wartenden um', !treffer(steht) && Math.min(...steht.map(o => o.nah)) > 2, `Abstand ${Math.min(...steht.map(o => o.nah)).toFixed(1)} m`);
  { const f = { ox: 0, oz: 0 }, P = { vx: 0, vz: -9, x: -1, z: 60 }; let z = 0, flach = 0; for (let i = 0; i < 600; i++) { z += 7 * D; weiche(f, D, f.ox, z + f.oz, 0, 7, P, x => x < 2); P.z += P.vz * D; flach = Math.max(flach, f.ox); } ok('Ausweichen bleibt im tiefen Wasser', flach < 2.5, `${flach.toFixed(1)} m Richtung Ufer`); }
  { // Vorfahrt: Der Wind weht nach +z. Wer nach +x fährt, hat ihn von links, wer nach -x fährt, von rechts
    const wd = { x: 0, z: 1 }, F = (x, z, grad, v) => ({ x, z, vx: Math.sin(grad * Math.PI / 180) * v, vz: Math.cos(grad * Math.PI / 180) * v }), sagt = (a, b) => { const r = vorfahrt(a, b, wd); return `${r.ich ? 'ich' : 'er'} ${r.regel}`; };
    const faelle = [[F(0, 0, 90, 10), F(80, 0, 270, 10), 'er bug'], [F(80, 0, 270, 10), F(0, 0, 90, 10), 'ich bug'], [F(0, -20, 80, 10), F(4, 0, 95, 9), 'er luv'], [F(4, 0, 95, 9), F(0, -20, 80, 10), 'ich luv'], [F(0, 3, 90, 12), F(30, 0, 90, 7), 'er hol'], [F(30, 0, 90, 7), F(0, 3, 90, 12), 'ich hol'], [F(0, 0, 60, 14), F(20, 20, 280, 6), 'er bug']];
    const falsch = faelle.filter(([a, b, soll]) => sagt(a, b) !== soll); ok('Vorfahrt nach den drei Regeln', !falsch.length, `${faelle.length} Fälle, falsch: ${falsch.map(([a, b, soll]) => `${soll} statt ${sagt(a, b)}`).join(', ') || 'keiner'}`);
    let uneins = 0; for (let i = 0; i < 500; i++) { const z = n => (Math.sin(i * 12.9898 + n * 78.233) * 43758.5453 % 1 + 1) % 1, a = F(z(1) * 60, z(2) * 60, z(3) * 360, 4 + z(4) * 10), b = F(z(5) * 60, z(6) * 60, z(7) * 360, 4 + z(8) * 10), r = vorfahrt(a, b, wd), q = vorfahrt(b, a, wd); if (r.ich === q.ich || r.regel !== q.regel) uneins++; } ok('Immer hat genau einer Vorfahrt', !uneins, `500 Begegnungen, ${uneins} ohne klare Antwort`);
    // Der andere fährt mit 7 m/s nach +z und hat den Wind von rechts. Der Spieler kommt mit dem Wind von links, daneben Meter versetzt. weicht: Sekunden nach der Warnung lenkt er weg, 0 nie
    const wr = { x: 1, z: 0 }, treff = (winkel, v, daneben, weicht, wind = wr) => { const f = { ox: 0, oz: 0 }, P = { vx: Math.sin(winkel) * v, vz: Math.cos(winkel) * v }, o = { nah: 99, frist: 0, traf: false, frueh: 0, regel: '' }; let z = 0, w = 0, yaw = winkel; P.x = -P.vx * 7 + daneben * Math.cos(winkel); P.z = 49 - P.vz * 7 - daneben * Math.sin(winkel);
      for (let i = 0; i < 12 / D; i++) { z += 7 * D; weiche(f, D, f.ox, z + f.oz, 0, 7, P, tief, false, wind); const x = f.ox, y = z + f.oz, r = Math.hypot(x - P.x, y - P.z); if (f.rolle && !f.rolle.ich) { w += D; if (!o.frist) { o.frist = f.rolle.t; o.regel = f.rolle.regel; } if (f.rolle.t > 0.8) o.frueh = Math.max(o.frueh, Math.hypot(f.wx, f.wz)); }
        if (weicht && w > weicht && w < weicht + 0.6) { const s = Math.sign((x - P.x) * Math.cos(yaw) - (y - P.z) * Math.sin(yaw)) || 1; yaw -= s * 0.9 * D; P.vx = Math.sin(yaw) * v; P.vz = Math.cos(yaw) * v; } P.x += P.vx * D; P.z += P.vz * D; o.nah = Math.min(o.nah, r); o.traf ||= beruehrt(f, x, 0, y, P); } return o; };
    const reihe = (weicht, wind) => [150, 165, 180, 195, 210].flatMap(g => [7, 10, 14].flatMap(v => [-1, -0.5, 0, 0.5, 1].map(d => treff(g * Math.PI / 180, v, d, weicht, wind)))), stur = reihe(0), brav = reihe(1), andere = reihe(0, { x: -1, z: 0 }), T = L => L.filter(o => o.traf).length;
    ok('Wer Vorfahrt hat, hält Kurs', stur.every(o => o.frist > 3.5 && o.regel === 'bug' && o.frueh < 0.05), `Warnung ${Math.min(...stur.map(o => o.frist)).toFixed(1)} s vorher, bis dahin höchstens ${Math.max(...stur.map(o => o.frueh)).toFixed(2)} m/s zur Seite`);
    ok('Wer die Vorfahrt nimmt, riskiert den Zusammenstoß', T(stur) > stur.length * 0.4 && T(stur) < stur.length, `${T(stur)} von ${stur.length}`);
    ok('Wer eine Sekunde nach der Warnung ausweicht, trifft keinen', !T(brav), `engste Begegnung ${Math.min(...brav.map(o => o.nah)).toFixed(1)} m`);
    ok('Mit Vorfahrt darf man Kurs halten', !T(andere) && andere.every(o => !o.frist), `engste Begegnung ${Math.min(...andere.map(o => o.nah)).toFixed(1)} m`); }
  { const nahe = (v, y, h = 0) => { const f = {}, P = { x: 0, y, z: 0, vx: 0, vz: 0 }; let t = false; for (let x = -20; x < 20; x += v / 20) t ||= beruehrt(f, x, h, 0.4, P); return t; }; // 20 Bilder je Sekunde, auch bei 100 km/h fährt keiner durch den anderen hindurch
    ok('Berührung', nahe(28, 0) && nahe(5, 0.5) && !nahe(9, 3) && !nahe(9, 0, 3), 'auch bei 20 Bildern je Sekunde, wer hoch genug springt, fliegt drüber');
    const f = {}, P = { x: 0, y: 0, z: 0 }; beruehrt(f, 0, 0, 50, P); P.z = 90; ok('Ein Neustart zählt nicht als Fahrt', !beruehrt(f, 0, 0, 50, P)); }
}

// ---------- Windfeld ----------
{ // See mit 15 m hohem Wald im Westen (x < 0), der Wind weht einmal quer, einmal schräg vom Wald her und einmal aufs Ufer zu
  const lim = [-300, 1500, -900, 900], R = rauigkeit(x => (x < 0 ? 1 : -3), x => (x < 0 ? 1 : 0), lim, 15), h = 16, reihe = (F, k) => [3, 5, 10, 20, 60].map(n => lies(F, n * h, 0, k));
  for (const [n, a] of [['quer', 0], ['schräg', 0.6]]) { const F = windfeld(R, lim, Math.cos(a), Math.sin(a), 900), u = reihe(F, 0), o = reihe(F, 1), t = reihe(F, 2), s = reihe(F, 3), auf = r => r.every((v, i) => !i || v >= r[i - 1] - 0.01); ok(`Windschatten ${n}`, auf(u) && auf(o) && auf(s) && auf(t.map(v => -v)) && u[1] > 0.3 && u[1] < 0.55 && u[2] > 0.5 && u[2] < 0.8 && u[4] > 0.9 && o[1] > u[1] + 0.05 && t[0] > 0.8 && t[4] < 0.35 && s[0] < 0.35, `Wind in 3, 5, 10, 20, 60 Waldhöhen ${u.map(v => v.toFixed(2)).join(' ')}, am Kite ${o.map(v => v.toFixed(2)).join(' ')}, Wellen ${s.map(v => v.toFixed(2)).join(' ')}`); }
  const F = windfeld(R, lim, -1, 0, 900); ok('Auflandiger Wind', lies(F, 160, 0, 0) > 0.85 && lies(F, 160, 0, 2) < 0.3 && lies(F, 160, 0, 3) > 0.9, `160 m vor dem Ufer ${lies(F, 160, 0, 0).toFixed(2)}`);
}

// ---------- Sprung-Skala ----------
{
  const nah = (a, b) => Math.abs(a - b) < 1e-9; ok('Zeiger läuft hin und her', nah(zeiger(0, 2), 0) && nah(zeiger(1, 2), 0.5) && nah(zeiger(2, 2), 1) && nah(zeiger(3, 2), 0.5) && nah(zeiger(4, 2), 0) && nah(zeiger(5, 2), 0.5));
  ok('Zonen', [0, 0.27, 0.3, 0.41, 0.5, 0.59, 0.7, 0.73, 1].map(zone).join() === 'frueh,frueh,gelb,gruen,gruen,gruen,gelb,spaet,spaet' && ZONEN.at(-1)[1] === 1);
  ok('Wert je Zone', WERT.gruen === 1 && WERT.gelb > WERT.frueh && WERT.gelb < 1 && WERT.frueh >= 0 && WERT.spaet < 0);
  { let gut = hoeher(1, 1) === 1 && treffer(0.5) === 1 && treffer(0.41) < 0.2 && treffer(0.3) === 0 && nah(gelbWert(0.4), 0.65) && nah(gelbWert(0.72), 0.35); for (let l = 1; l < 12; l++) gut &&= hoeher(l + 1, 1) > hoeher(l, 1) && hoeher(l + 1, 0) > hoeher(l, 0); for (let t = 0; t < 0.95; t += 0.1) gut &&= hoeher(1, t + 0.1) > hoeher(1, t) && hoeher(12, t + 0.1) > hoeher(12, t); ok('Höher mit Level und Treffer', gut && hoeher(12, 1) > 2.1 && hoeher(12, 1) < 2.5 && hoeher(12, 0) < 1.1, `Level 12: knapp ${hoeher(12, 0).toFixed(2)}, genau ${hoeher(12, 1).toFixed(2)}`); }
  { let gut = schwung(1, 1, 1) === 1 && schwung(1.4, 12, 0) === 1; for (const l of [1, 6, 12]) { for (let r = 0.3; r < haelt(l) - 0.05; r += 0.05) gut &&= schwung(r + 0.05, l, 1) > schwung(r, l, 1); gut &&= schwung(2, l, 1) === schwung(haelt(l), l, 1); } ok('Tempo bringt Höhe, mit dem Level mehr', gut && schwung(1.6, 12, 1) > schwung(1.6, 6, 1) && schwung(1.6, 6, 1) > schwung(1.6, 1, 1) && schwung(0.4, 12, 1) < 0.7, `mit viel Tempo: Level 1 ${schwung(1.6, 1, 1).toFixed(2)}, Level 12 ${schwung(1.6, 12, 1).toFixed(2)}, langsam ${schwung(0.4, 12, 1).toFixed(2)}`); }
  let am = 0, auf = true; for (let x = 0; x <= 1; x += 0.01) { if (spannung(x) > spannung(am)) am = x; if (x > 0.01 && x < 0.4) auf &&= spannung(x) > spannung(x - 0.01); } ok('Spannung ist bei Grün am größten', zone(am) === 'gruen' && auf && spannung(0) < 0.05 && nah(spannung(0.5), 1) && spannung(1) < 0.4, `am größten bei ${am.toFixed(2)}`);
  for (const [n, b] of [['Kite', BAHN_KITE], ['sonst', BAHN]]) { const g = ZONEN.find(z => z[0] === 'gruen')[1] - 0.4; ok(`Grün ist treffbar, ${n}`, g * b > 0.18 && g * b < 0.6 && LAEUFE === 3, `${Math.round(g * b * 1000)} ms breit`); }
}

// ---------- Kitestart aus dem Wasser ----------
{
  const L = 22, V = (x, y, z) => new THREE.Vector3(x, y, z), rand = [[-3.6, -3, 0], [3.6, -3, 0], [0, 0, 1.6], [0, 0, -2]], ab = (a, b) => Math.acos(Math.min(1, a.dot(b))) * 57.3, wo = [['mitten im Fenster', V(0.98, 0.05, 0.2), V(-0.1, -1, 0)], ['am Rand', V(0.3, 0.05, 0.95), V(-1, 0, 0.3)], ['auf der falschen Seite', V(0.6, 0.05, -0.8), V(-0.8, 0.2, -0.6)], ['hoch oben', V(-0.13, 0.75, 0.65), V(-1, 0, 0)]], dauer = [];
  for (const [name, k, h] of wo) {
    k.normalize(); h.addScaledVector(k, -h.dot(k)).normalize(); const b = beginn(k, h, L), T = b.T * zaeh(12, 9.3), F = fallzeit(k.y, L), a = bahn(b, 0, 0); dauer.push(T); let l = a, weg = 0, dreh = 0, unter = 0, x; for (let t = 0; t <= F + T; t += 1 / 60) { x = bahn(b, Math.min(1, t / F), Math.max(0, t - F) / T); weg = Math.max(weg, ab(l.k, x.k)); dreh = Math.max(dreh, ab(l.c, x.c), ab(l.n, x.n)); unter = Math.min(unter, x.k.y); l = x; } x = bahn(b, 1, 1);
    const hoch = Math.asin(x.k.y) * 57.3; ok(`Kitestart ${name}`, ab(a.k, k) < 0.1 && ab(a.n, h) < 0.1 && weg * 60 / 57.3 * L < 26 && dreh < 6 && unter > -0.01 && ab(x.c, x.k) < 0.5 && Math.abs(x.n.dot(x.k)) < 0.01 && hoch > 45 && hoch < 60 && x.nass === 0 && x.k.x > 0.2, `${T.toFixed(1)} s, höchstens ${(weg * 60 / 57.3 * L).toFixed(0)} m/s, je Bild ${dreh.toFixed(1)}° gedreht, am Ende ${hoch.toFixed(0)}° hoch`);
  }
  ok('Kitestart dauert bei wenig Wind länger', dauer[0] > 3 && dauer[0] < 4.5 && dauer[2] > dauer[0] && zaeh(17, 6.2) > 1.5 && zaeh(6, 17) < 1 && zaeh(17, 0) < 2, [[17, 6.2], [12, 9.3], [9, 12.9], [6, 17]].map(q => (dauer[1] * zaeh(...q)).toFixed(1)).join(', ') + ' s');
  ok('Kite schwimmt', tiefgang(rand, V(0, -1, 0), V(-1, 0, 0), 0.8) < 0.1 && tiefgang(rand, V(0, 0, 1), V(-1, 0, 0), 0.8) > 2.5 && tiefgang(rand, V(1, 0, 0), V(0, -1, 0), 0.8) > 1, 'auf dem Rücken flach, auf der Flügelspitze hoch, auf der Vorderkante dazwischen');
}

// ---------- Sturz ----------
for (const [name, v, spin] of [['im Stand', [0, 0, 1], 0.4], ['bei 40 km/h', [3, 1, 11], 1.2], ['aus 8 m Höhe', [6, -12, 6], 1.3]]) {
  const J = { hipL: [0.11, 0.97, 0], hipR: [-0.11, 0.97, 0], shoL: [0.2, 1.43, 0], shoR: [-0.2, 1.43, 0], head: [0, 1.66, 0.03], elL: [0.35, 1.2, 0.05], elR: [-0.35, 1.2, 0.05], hL: [0.4, 1.1, 0.3], hR: [-0.4, 1.1, 0.3], knL: [0.13, 0.53, 0.06], knR: [-0.13, 0.53, 0.06], fL: [0.15, 0.08, 0], fR: [-0.15, 0.08, 0] };
  const j = Object.fromEntries(Object.entries(J).map(([k, a]) => [k, new THREE.Vector3(...a)])), wave = (x, z) => ({ h: 0.25 * Math.sin(x * 0.2 + z * 0.3), vx: 0.3, vz: 0 }), d = new Ragdoll(j, new THREE.Vector3(...v), new THREE.Vector3(...v).setY(0).normalize(), spin); let up = 0, deep = 0, fine = true, stretch = 0, hits = 0;
  for (let i = 0; i < 480; i++) { d.step(1 / 60, wave, () => -5, () => hits++); const h = d.p.head.x, w = h.y - wave(h.x, h.z).h; deep = Math.min(deep, w); if (w < -0.1) up = i / 60; fine &&= Object.values(d.p).every(q => Number.isFinite(q.x.x + q.x.y + q.x.z)); for (const [a, b, l] of d.ll) stretch = Math.max(stretch, Math.abs(d.p[a].x.distanceTo(d.p[b].x) / l - 1)); }
  const h = d.p.head.x, w = h.y - wave(h.x, h.z).h; ok(`Sturz ${name}`, fine && hits > 3 && up < 2.1 && w > -0.05 && w < 0.6 && stretch < 0.2, `Kopf taucht ${(-deep).toFixed(1)} m tief, nach ${up.toFixed(1)} s wieder oben, treibt bei ${(w * 100).toFixed(0)} cm, Gelenke geben höchstens ${(stretch * 100).toFixed(0)} % nach`);
}

// ---------- Board ----------
const flat = b => b.pt.forEach(p => { p.h = 0; p.sl = 0; p.rate = 0; });
const run = (b, sec, v, up = 0, hz = 60, rail = 0) => { let lo = 9, hi = -9; for (let i = 0; i < sec * hz; i++) { flat(b); b.step(1 / hz, v, 85, up, 0.05, rail); lo = Math.min(lo, b.y); hi = Math.max(hi, b.y); } return { lo, hi }; };
{
  const b = new BoardBody(); run(b, 4, 9, 250); ok('Board gleitet bei 9 m/s', b.deep > 0.02 && b.deep < 0.1 && Math.abs(b.vy) < 0.01, `${(b.deep * 100).toFixed(1)} cm tief`);
  run(b, 5, 0.5, 250); const d = b.deep; ok('Board sinkt im Stand ein', d > 0.3 && d < 0.8, `${(d * 100).toFixed(0)} cm tief`); run(b, 3, 7, 250); ok('Board kommt wieder ins Gleiten', b.deep < 0.12, `${(b.deep * 100).toFixed(1)} cm tief`);
  for (const vy of [-3, -8, -14]) { const c = new BoardBody(); c.reset(0.05, vy); const r = run(c, 0.5, 11, 300); let leg = c.leg; run(c, 3, 11, 300); ok(`Aufprall mit ${-vy} m/s`, Number.isFinite(c.y) && r.lo > -1.1 && r.hi < 1.2 && c.deep < 0.1 && Math.abs(c.vy) < 0.02, `taucht ${(-r.lo * 100).toFixed(0)} cm ein, federt bis ${(r.hi * 100).toFixed(0)} cm zurück, Beine ${(leg * 100).toFixed(0)} cm`); }
}
for (const wind of [12, 18, 25, 33]) { // über echten Seegang fahren, einmal mit 60 und einmal mit 30 Bildern
  const rms = {}, dry = {}; let worst = 0;
  for (const hz of [60, 30]) {
    const w = sea('brouwersdam', wind), b = new BoardBody(), o = {}, v = 10; let x = 0, z = 0, s = 0, n = 0, d = 0; b.reset(w.height(0, 0));
    for (let i = 0; i < 20 * hz; i++) { w.tick(1 / hz); x += v / hz; for (let k = 0; k < 3; k++) { w.surface(x + (k - 1) * 0.52, z, o); const p = b.pt[k]; p.h = o.h; p.sl = o.sx; p.rate = o.ht + o.sx * v; } b.step(1 / hz, v, 85, 550, 0.05, 0.06); const e = b.y - b.pt[1].h; if (i > hz) { s += e * e; n++; worst = Math.max(worst, Math.abs(e)); if (b.wet < 0.05) d++; } }
    rms[hz] = Math.sqrt(s / n); dry[hz] = d / n;
  }
  ok(`Fahrt durch Seegang bei ${wind} kn`, worst < 1.6 && dry[60] < 0.15 && Math.abs(rms[60] - rms[30]) < 0.12, `Abstand zum Wasser ${(rms[60] * 100).toFixed(0)} cm, höchstens ${(worst * 100).toFixed(0)} cm, ohne Kontakt ${(dry[60] * 100).toFixed(0)} % der Zeit, bei 30 Bildern ${(rms[30] * 100).toFixed(0)} cm`);
}

process.exitCode = bad ? 1 : 0;
console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung');
