// Prüft Wellen und Board ohne Browser. Starten: node tests/physics.mjs
import { Waves, SEA } from '../js/waves.js';
import { BoardBody } from '../js/board.js';
import { Ragdoll } from '../js/ragdoll.js';
import { rauigkeit, windfeld, lies } from '../js/wind.js';
import { BAHN, BAHN_KITE, LAEUFE, WERT, ZONEN, gelbWert, haelt, hoeher, schwung, spannung, treffer, zeiger, zone } from '../js/skala.js';
import { beruehrt, weiche, vorfahrt } from '../js/verkehr.js';
import { bahn, beginn, fallzeit, tiefgang, zaeh } from '../js/relaunch.js';
import { Foil, FLUEGEL, ca, cw, winkel, WASSER } from '../js/foil.js';
import { anstroemung, dreher, finne, grossBoe, kiteBeiwert, powerzone, CAMAX } from '../js/aero.js';
import { H, Takt, Zwischen } from '../js/takt.js';
import { wetter, wetterlicht, RUNDE, ZU, REGEN, NACH } from '../js/wetter.js';
import { fahrbar, kurve, lauf, mitte, richtung, tempo, TRIMM, HMIN } from '../js/wellenritt.js';
import { fuehre, neu as neuerRittkite, RUHE, weg } from '../js/rittkite.js';
import { beginneDownloop, beginneLoop, fliegeDownloop, fliegeLoop } from '../js/loops.js';
import * as THREE from 'three';

let bad = 0;
const ok = (name, pass, info = '') => { if (!pass) bad++; console.log(`${pass ? 'ok    ' : 'FEHLER'} ${name}${info ? `: ${info}` : ''}`); };
const sea = (spot, wind) => { const w = new Waves(); w.setSwell({ H: 0, c: 1, L: 100, bz: 0, vp: 0, wf: 3, wb: 6, mode: 0 }); w.setSea(SEA[spot][wind], 0.35, 1, wind, spot === 'kapstadt' ? Math.PI / 2 : null); for (let i = 0; i < 600; i++) w.tick(1 / 60); return w; };

for (const spot of ['brouwersdam', 'reschensee', 'kapstadt', 'maasvlakte']) for (const wind of [12, 18, 25, 33]) {
  const w = sea(spot, wind), o = {}; let err = 0, fold = 9, vmax = 0, dv = 0, ds = 0, brk = 0; const n = 3000;
  for (let i = 0; i < n; i++) {
    const x = (i * 7.31) % 400 - 200, z = (i * 13.77) % 400 - 200; w.rest(x, z, o); err = Math.max(err, Math.hypot(o.x + o.X - x, o.z + o.Z - z)); const J = (1 + o.xx) * (1 + o.zz) - o.xz ** 2; fold = Math.min(fold, J); if (J < w.u.uCapJ.value) brk++; vmax = Math.max(vmax, Math.hypot(o.u, o.v));
  }
  for (let i = 0; i < 200; i++) { // Neigung und Höhenänderung gegen Differenzen
    const x = i * 1.7 - 150, z = i * 2.3 - 200, s = w.surface(x, z, {}), e = 0.01; ds = Math.max(ds, Math.abs((w.height(x + e, z) - w.height(x - e, z)) / (2 * e) - s.sx));
    const a = w.height(x, z); w.tick(0.004); dv = Math.max(dv, Math.abs((w.height(x, z) - a) / 0.004 - s.ht)); w.tick(-0.004);
  }
  ok(`Wellen ${spot} ${wind} kn`, err < 0.01 && fold > 0.08 && ds < 0.05 && dv < 0.45 && brk / n < 0.22, `Umkehrung ${(err * 1000).toFixed(1)} mm, engste Stelle ${fold.toFixed(2)}, Strömung bis ${vmax.toFixed(1)} m/s, brechend ${(brk / n * 100).toFixed(1)} %, Abweichung Neigung ${ds.toFixed(3)}, Hub ${dv.toFixed(3)} m/s`);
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

// ---------- Wind ----------
for (const U of [6.2, 9.3, 12.9, 17]) { // Große Böen: im Mittel unverändert, begrenzt, und sie ziehen mit dem Wind
  let m = 0, lo = 9, hi = 0, zug = 0, dm = 0, dx = 0, sprung = 0; const n = 60 * 1200; let alt = grossBoe(0, 0, 0, U);
  for (let i = 0; i < n; i++) { const t = i / 60, g = grossBoe(0, 0, t, U), d = dreher(0, 0, t, U, 0.1, 0.42); m += g / n; lo = Math.min(lo, g); hi = Math.max(hi, g); dm += d / n; dx = Math.max(dx, Math.abs(d)); sprung = Math.max(sprung, Math.abs(g - alt) * 60); alt = g; }
  for (let i = 0; i < 500; i++) { const s = i * 3.7, t = i * 0.31, T = 4; zug = Math.max(zug, Math.abs(grossBoe(s, 0, t, U) - grossBoe(s + U * 0.8 * T, 0, t + T, U))); }
  ok(`Böen bei ${(U / 0.5144).toFixed(0)} kn`, Math.abs(m - 1) < 0.01 && lo > 0.8 && hi < 1.2 && zug < 1e-9 && sprung < 0.12 && Math.abs(dm) < 0.004 && dx < 0.08, `Mittel ${m.toFixed(3)}, ${lo.toFixed(2)} bis ${hi.toFixed(2)}, höchstens ${(sprung * 100).toFixed(0)} % je s, ziehen mit ${(U * 0.8).toFixed(1)} m/s, Dreher bis ${(dx * 57.3).toFixed(1)}°`);
}
{ const nah = grossBoe(0, 0, 5, 9), fern = grossBoe(20, 0, 5, 9); let a = 0; for (let t = 0; t < 200; t++) a = Math.max(a, Math.abs(grossBoe(0, 0, t, 9) - grossBoe(20, 0, t, 9))); ok('Wind am Kite 20 m in Lee ist ein anderer als beim Fahrer', a > 0.03 && a < 0.3, `Unterschied bis ${(a * 100).toFixed(0)} %`);
  let land = 0, meer = 0; for (let t = 0; t < 400; t++) { land = Math.max(land, Math.abs(dreher(0, 0, t, 9, 1, 0.42))); meer = Math.max(meer, Math.abs(dreher(0, 0, t, 9, 0.1, 0.42))); } ok('Hinter Land dreht der Wind stärker', land > 3 * meer && land < 0.25, `${(meer * 57.3).toFixed(1)}° gegen ${(land * 57.3).toFixed(1)}°`); }

// ---------- Kitezug ----------
{ // Kräfte am Kite: im Gleichgewicht der eingestellte Beiwert, mit mehr Anstellung mehr, nach dem Abriss weniger
  const C = 0.6, ruhe = kiteBeiwert(C, 0).C, mehr = kiteBeiwert(C, 0.1).C, weniger = kiteBeiwert(C, -0.1).C; let gip = 0, bei = 0; for (let a = 0; a < 0.6; a += 0.005) { const c = kiteBeiwert(C, a).C; if (c > gip) { gip = c; bei = a; } } const tief = kiteBeiwert(C, 0.6);
  ok('Kite: Zug folgt dem Anstellwinkel und reißt ab', Math.abs(ruhe - C) < 1e-9 && mehr > C * 1.4 && weniger < C * 0.5 && gip <= CAMAX && tief.C < gip * 0.8 && tief.ab > 0.9, `Beiwert ${ruhe.toFixed(2)}, 6° steiler ${mehr.toFixed(2)}, 6° flacher ${weniger.toFixed(2)}, höchstens ${gip.toFixed(2)} bei ${(bei * 57.3).toFixed(0)}° mehr, abgerissen ${tief.C.toFixed(2)}`);
  let st = 0; for (let a = -0.4, v = kiteBeiwert(C, a).C; a < 0.8; a += 0.001) { const c = kiteBeiwert(C, a).C; st = Math.max(st, Math.abs(c - v)); v = c; } ok('Kite: Beiwert ohne Sprünge', st < 0.03, `höchstens ${st.toFixed(3)} je 0,06°`);
  // Eine Böe trifft einen fliegenden Kite: Der Zug steigt sofort stärker als mit dem Quadrat des Windes, dann holt der Kite auf
  const E = 4.5, tau = 0.22, A = 10; let v = 3, w = E * v, T0 = 0, spitze = 0, ende = 0; const zug = () => 0.5 * 1.22 * A * kiteBeiwert(C, anstroemung(v, w) - anstroemung(1, E)).C * (v * v + w * w); T0 = zug(); v *= 1.3; for (let i = 0; i < 180; i++) { spitze = Math.max(spitze, zug()); w += (E * v - w) * (1 - Math.exp(-1 / 60 / tau)); ende = zug(); }
  ok('Kite: Böe von 30 %', Math.abs(ende / T0 - 1.69) < 0.02 && spitze / T0 > 1.4 && spitze < ende * 1.15, `Zug ${T0.toFixed(0)} N, steigt sofort auf ${spitze.toFixed(0)} N, eingependelt ${ende.toFixed(0)} N`);
  const rand = powerzone(0.02, 0.92), fenster = powerzone(0.35, 0.78), zone = powerzone(0.72, 0.28); ok('Kite: Powerzone zieht stärker als der Fensterrand', rand < fenster && fenster < zone && rand > 0.84 && zone < 1.12 && zone > 1.02, `Rand ${rand.toFixed(2)}, Fahrt ${fenster.toFixed(2)}, tief ${zone.toFixed(2)}`);
}

// ---------- Foil ----------
for (const [name, W] of [['wing', 942], ['kite', 900]]) {
  const f = FLUEGEL[name]; let cm = 0, am = 0; for (let a = -0.2; a < 0.5; a += 0.001) { const c = ca(f, a); if (c > cm) { cm = c; am = a; } }
  const heb = v => 0.5 * WASSER * v * v * f.S * cm, ab = Math.sqrt(W / heb(1)), a5 = winkel(f, W / (0.5 * WASSER * 36 * f.S)), a10 = winkel(f, W / (0.5 * WASSER * 100 * f.S));
  ok(`Foil ${name}: Auftrieb wächst mit v², Abriss bei ${(am * 57.3).toFixed(0)}°`, Math.abs(heb(8) / heb(4) - 4) < 1e-9 && ca(f, am + 0.14) < 0.75 * cm && ab > 2.4 && ab < 4.6 && a5 > a10 + 0.02 && a10 > f.a0, `trägt ihn ab ${(ab * 3.6).toFixed(1)} km/h, Anstellwinkel ${(a5 * 57.3).toFixed(1)}° bei 22 km/h, ${(a10 * 57.3).toFixed(1)}° bei 36 km/h`);
  // Widerstand: langsam bremst der induzierte Anteil, schnell das Profil. Dazwischen liegt das Tempo mit dem kleinsten Widerstand
  let best = 1e9, vb = 0; const D = v => { const q = 0.5 * WASSER * v * v * f.S, c = Math.min(cm, W / q); return q * cw(f, c, winkel(f, c)); }; for (let v = ab; v < 14; v += 0.1) if (D(v) < best) { best = D(v); vb = v; } ok(`Foil ${name}: Widerstand`, vb > ab * 0.99 && vb < 8 && D(12) > 2 * best && best > 25 && best < 110, `kleinster ${best.toFixed(0)} N bei ${(vb * 3.6).toFixed(0)} km/h, bei 43 km/h ${D(12).toFixed(0)} N, Gleitzahl ${(W / best).toFixed(0)}`);
}
{ // Es schwebt nicht von selbst: Ein Fahrer mit 85 kg auf 11 kg Board, das Foil 60 cm unter Wasser, hält mit einfacher Regelung die Höhe. v gibt vor, ob es dafür reicht
  const flug = (v, hz, nass = () => 1, wy = () => 0, sec = 6) => { const F = new Foil(FLUEGEL.wing), M = 96; let y = 0, vy = 0, lo = 9, hi = -9; for (let i = 0; i < sec * hz; i++) { const t = i / hz, o = F.step(1 / hz, M * (9.81 + (0 - y) * 18 - vy * 6.6), v, vy, wy(t), nass(t, y), -470, 9e3), n = 8; for (let k = 0; k < n; k++) { const L = Math.min(o.hi, Math.max(o.lo, o.L + o.d / (1 + o.d / hz / n / M) * (o.vy - vy))); vy += (L - M * 9.81) / M / hz / n; y += vy / hz / n; } if (t > 1) { lo = Math.min(lo, y); hi = Math.max(hi, y); } if (y < -1.5) return { fiel: t, lo: y, hi, F }; } return { fiel: 0, y, lo, hi, F }; };
  const zu = flug(3.6, 60), gut = flug(7, 60), dt = [30, 60, 120].map(h => flug(7, h, () => 1, t => 0.6 * Math.sin(t * 2.2))); ok('Foil: zu langsam sinkt es ab, mit Fahrt trägt es', zu.fiel > 0 && !gut.fiel && Math.abs(gut.y) < 0.05, `bei 13 km/h nach ${zu.fiel.toFixed(1)} s unten, bei 25 km/h ${(gut.y * 100).toFixed(1)} cm neben der Sollhöhe`);
  ok('Foil: Seegang hebt und senkt es, bei jeder Bildrate gleich', dt.every(r => !r.fiel && r.hi - r.lo > 0.02 && r.hi - r.lo < 0.5) && Math.abs((dt[0].hi - dt[0].lo) - (dt[2].hi - dt[2].lo)) < 0.08, dt.map(r => `${((r.hi - r.lo) * 100).toFixed(0)} cm`).join(', ') + ' bei 30, 60 und 120 Schritten');
  const luft = flug(7, 60, t => t > 2 && t < 2.6 ? 0 : 1); ok('Foil: aus dem Wasser trägt es nicht', luft.lo < -0.8, `nach 0,6 s ohne Wasser ${(-luft.lo * 100).toFixed(0)} cm gefallen`);
}

// ---------- Finne ----------
{ const w = [3, 6, 9, 12].map(v => Math.atan2(5.5 / finne(v), v) * 57.3); ok('Abdrift: je schneller, desto weniger', w.every((x, i) => !i || x < w[i - 1]) && w[2] > 1 && w[2] < 6 && w[0] > 8, w.map((x, i) => `${x.toFixed(1)}° bei ${[11, 22, 32, 43][i]} km/h`).join(', ')); }

// ---------- Fester Takt ----------
{
  const lauf = hz => { const t = new Takt(); let n = 0, max = 0; for (let i = 0; i < hz * 20; i++) { const k = t.schritte(1 / hz); n += k; max = Math.max(max, k); } return [n, max, t.anteil]; }, r = [24, 30, 60, 75, 90, 120, 144, 165, 240].map(h => [h, ...lauf(h)]);
  ok('Fester Takt: 20 Sekunden sind bei jeder Bildrate 1200 Schritte', r.every(x => Math.abs(x[1] - 1200) <= 1 && x[3] >= 0 && x[3] < 1), r.map(x => `${x[0]}: ${x[1]}`).join(', '));
  const t = new Takt(); let gut = true; for (let i = 0; i < 5000; i++) gut &&= t.schritte(H) === 1; ok('Fester Takt: ein Bild von 1/60 s ist genau ein Schritt', gut);
  const o = { x: 0, a: 3.1 }, f = [[o, 'x'], [o, 'a', 1], [null, 'x']], z = new Zwischen(); z.merke(f); o.x = 1; o.a = -3.1; z.setze(f, 0.25); const x = o.x, a = o.a; z.zurueck(f); ok('Zwischenbild', Math.abs(x - 0.25) < 1e-12 && Math.abs(Math.cos(a) - Math.cos(3.1208)) < 1e-4 && Math.sin(a) > 0 && o.x === 1 && o.a === -3.1, `ein Viertel des Wegs, Winkel auf dem kurzen Weg: ${a.toFixed(3)}`);
}

// ---------- Wechselhaftes Wetter ----------
{
  const o = {}, w = []; let sprung = 0, summe = true, l = null; for (let u = 0; u <= RUNDE; u += 0.5) { const x = { ...wetter(u, o) }; w.push(x); summe &&= Math.abs(x.sonne + x.grau + x.dunkel - 1) < 1e-9 && x.sonne >= 0 && x.grau >= -1e-9 && x.dunkel >= 0; if (l) sprung = Math.max(sprung, ...['sonne', 'grau', 'dunkel', 'regen', 'wind', 'dreh'].map(k => Math.abs(x[k] - l[k]))); l = x; }
  const an = (f, k = 'regen') => w.findIndex(x => f(x[k])) * 0.5, sonne = w.filter(x => x.sonne > 0.98).length * 0.5, nass = w.filter(x => x.regen > 0.5).length * 0.5, wmax = Math.max(...w.map(x => x.wind)), wmin = Math.min(...w.map(x => x.wind));
  ok('Wetter: Anteile ergeben immer einen ganzen Himmel, nichts springt', summe && sprung < 0.04, `größter Schritt in einer halben Sekunde ${sprung.toFixed(3)}`);
  ok('Wetter: Die Runde schließt sich', ['sonne', 'grau', 'dunkel', 'regen', 'wind', 'dreh'].every(k => Math.abs(w[0][k] - w[w.length - 1][k]) < 1e-6) && w[0].sonne === 1 && w[0].regen === 0);
  ok('Wetter: erst Sonne, dann Schauer', sonne > 60 && nass > 45 && nass < 110 && wetter(ZU - 1).sonne === 1 && wetter((REGEN + NACH) / 2).regen === 1, `${sonne} s Sonne, ${nass} s Regen`);
  ok('Wetter: Die Böenfront kommt vor dem Regen', an(v => v > 0.5, 'front') < an(v => v > 0.5) - 5 && an(v => v > 1.1, 'wind') < an(v => v > 0.5), `Front ab ${an(v => v > 0.5, 'front')} s, Regen ab ${an(v => v > 0.5)} s`);
  ok('Wetter: Wind frischt höchstens um ein Sechstel auf, dahinter ein Loch', wmax > 1.12 && wmax <= 1.17 && wmin < 0.92 && wmin > 0.85, `${wmin.toFixed(2)} bis ${wmax.toFixed(2)}`);
  const S = { tag: { zen: [0, 0, 1], hor: [1, 1, 1], sun: [1, 1, 1], si: 3.6, glow: 0.3, exp: 0.8, env: 0.7, amb: 1.4, cu: 0.43, az: 0.9, el: 0.7, cover: 0.5 }, grau: { zen: [0.3, 0.4, 0.5], hor: [0.6, 0.7, 0.8], sun: [1, 1, 1], si: 1.5, glow: 0.1, exp: 0.85, env: 1, cu: 0.62, hell: 0.52 }, regen: { zen: [0.2, 0.2, 0.3], hor: [0.4, 0.5, 0.5], sun: [1, 1, 1], si: 0.9, glow: 0.05, exp: 0.85, env: 0.95, cu: 0.7, hell: 0.26, fog: 0.0012, amb: 0.72 } };
  const a = wetterlicht(0, S, {}), si0 = a.si, cu0 = a.cu, b = wetterlicht((REGEN + NACH) / 2, S, {}); ok('Wetter: Himmel wie „Sonnig“ und im Schauer wie „Regen“', si0 === 3.6 && cu0 === 0.43 && Math.abs(b.si - 0.9) < 1e-9 && Math.abs(b.fog - 0.0012) < 1e-9 && Math.abs(b.hell - 0.26) < 1e-9 && b.el === 0.7 && b.regen === 1, `Sonne ${si0} und ${b.si.toFixed(1)}, Dunst ${b.fog}`);
}

// ---------- Wellenritt ----------
{
  const brandung = () => { const w = sea('brouwersdam', 25); w.setSwell({ H: 1.9, c: 6.5, L: 62, bz: -105, vp: 9, wf: 4.4, wb: 8, mode: 1 }); return w; }, W = brandung(), S = W.s, tief = () => -8; W.ground = tief; let n = 0, falsch = '', da = 0;
  for (let i = 0; i < 6000; i++) { W.tick(0.05); const p = { x: (i % 41) * 5 - 100, z: S.bz - 20 + (i % 7) * 4, vz: (i % 5) - 1 }, w = fahrbar(W, p, 1); if (!w) continue; n++; const o = W.swell(p.x, p.z, {}); if (o.n !== w.n || o.f > 0.15 || o.H < 0.01) falsch = `n ${w.n}/${o.n}, Schaum ${o.f}`; W.ground = () => -0.5; if (fahrbar(W, p, 1)) da++; W.ground = tief; }
  ok('Wellenritt: nimmt nur grüne Wellen und keine über zu flachem Grund', n > 50 && !falsch && !da, falsch || `${n} Gelegenheiten`);
  ok('Wellenritt: ohne Brandung keine Welle', fahrbar(sea('reschensee', 25), { x: 0, z: 0, vz: 0 }, 1) === null);
  let schlimm = 0; for (const d0 of [-3, 0, 4, 12, 28]) { let d = d0; for (let t = 0; t < 40; t += 1 / 60) d += lauf(S, d, Math.cos(TRIMM)) / 60; schlimm = Math.max(schlimm, Math.abs(d - mitte(S))); }
  ok('Wellenritt: losgelassen findet er in die Mitte des Hangs', schlimm < 0.05, `${schlimm.toFixed(3)} m daneben`);
  ok('Wellenritt: zum Strand hin hinunter, am Kamm entlang hinauf', lauf(S, mitte(S), 1) > 1 && lauf(S, mitte(S), 0) < -1 && Math.abs(tempo(S) * Math.cos(TRIMM) - S.c) < 1e-9);
  let luv = 0; for (let g = 0; g < 360; g += 5) { const wind = { x: Math.sin(g * Math.PI / 180), z: Math.cos(g * Math.PI / 180) }, a = richtung(wind, 1) * TRIMM; if (Math.abs(a - Math.atan2(wind.x, wind.z)) % (2 * Math.PI) > 2.25 && Math.cos(a - Math.atan2(wind.x, wind.z)) < Math.cos(2.25)) luv++; }
  ok('Wellenritt: führt bei keinem Wind gegen den Wind', luv === 0, `${luv} Richtungen`);
  const r = { turns: 0 }, q = { turns: 0 }; for (let t = 0; t < 10; t += 1 / 60) { kurve(r, 0.9 + 0.7 * Math.sin(t * 2), 0.2); kurve(q, 0.9 + 0.2 * Math.sin(t * 6), 0.2); }
  ok('Wellenritt: Kurven zählen, Wackeln nicht', r.turns >= 4 && r.turns <= 7 && q.turns === 0, `${r.turns} und ${q.turns}`);
  // Die gerittene Welle bricht hinter dem Fahrer, nicht über ihm
  const V = brandung(); V.ground = tief; let u = null; const p = { x: 0, z: S.bz - 25, vz: 3 }; for (let i = 0; i < 4000 && !u; i++) { V.tick(0.05); u = fahrbar(V, p, 1); }
  let nass = 0; if (u) { V.reite(u.n, p.x - 24, 1, 2.5); V.u.uRit2.value.z = 1.32 * S.c; for (let i = 0; i < 200; i++) { V.tick(0.05); const x = p.x + i * 0.05 * tempo(S) * Math.sin(TRIMM), o = {}; for (let z = S.bz; z < 0; z += 2) { V.swell(x, z, o); if (o.n === u.n && Math.abs(o.d - mitte(S)) < 1) nass = Math.max(nass, o.f); } } }
  ok('Wellenritt: Die Brechkante bleibt hinter ihm', !!u && nass < 0.35, `Schaum höchstens ${nass.toFixed(2)}`);
}

{ // Kite auf der Welle: Der Fahrer schwingt zwischen Strand und Kamm hin und her, wie im Spiel mit dem Stick
  const D = 1 / 60, ritt = (kn, land, s = 12) => { const k = neuerRittkite(), z = { turns: 0 }; let auf = 0.93, yr = 0, rauf = true; const o = { unten: 0, oben: 9, kamm: 0, zu: 0, offen: 1, top: 0 };
    for (let t = 0; t < s; t += D) { if (auf > 1.4) rauf = false; else if (auf < 0.1) rauf = true; const lenk = rauf ? 0.9 : -0.9; yr += (lenk * 1.9 - yr) * (1 - Math.exp(-7 * D)); auf += yr * D; kurve(z, auf, auf > 0.9 ? 1 : 0); fuehre(k, D, { lenk, auf, turns: z.turns, kn, land }); if (t < 3) continue;
      if (rauf) { o.unten = Math.max(o.unten, k.el); o.zu = Math.max(o.zu, k.bar); if (auf > 1.38) o.kamm = Math.max(o.kamm, k.el); } else { o.oben = Math.min(o.oben, k.el); o.offen = Math.min(o.offen, k.bar); } } return { ...o, takt: k.takt }; };
  const w = ritt(12, 0), m = ritt(18, 0), v = ritt(25, 0), l = ritt(25, 0.8), g = x => Math.round(x * 57.3), i = `12 kn ${g(w.unten)}° bis ${g(w.oben)}°, 25 kn ${g(v.unten)}° bis ${g(v.oben)}°`;
  ok('Rittkite: steigt im Bottom Turn, steht im Top Turn höchstens bei 45°', [w, m, v, l].every(r => r.unten > RUHE + 0.05 && r.oben <= Math.PI / 4), i);
  ok('Rittkite: vor dem Top Turn schon wieder auf dem Weg nach unten', [w, m, v].every(r => r.kamm < r.unten - 0.3 * (r.unten - r.oben)), `am Kamm ${g(w.kamm)}° nach ${g(w.unten)}°`);
  ok('Rittkite: bei wenig Wind großer Weg, bei viel Wind kleiner, auflandig größer', w.unten - w.oben > 1.5 * (v.unten - v.oben) && v.unten - v.oben > 0.25 && m.unten - m.oben > 1.4 * (v.unten - v.oben) && l.unten - l.oben > 1.2 * (v.unten - v.oben), i);
  ok('Rittkite: Bar im Bottom Turn heran, im Top Turn auf', w.zu > 0.6 && w.offen < 0.2, `${w.zu.toFixed(2)} und ${w.offen.toFixed(2)}`);
  const k = neuerRittkite(); for (let t = 0; t < 8; t += D) fuehre(k, D, { lenk: 0, auf: 0.93, turns: 0, kn: 25, land: 0 }); ok('Rittkite: Kurven halten den Rhythmus, geradeaus geht er verloren', w.takt > 0.6 && k.takt === 0 && Math.abs(k.el - RUHE) < 0.07);
  ok('Rittkite: Weg bleibt bei jedem Wind in Grenzen', [0, 12, 18, 25, 33, 50].every(n => [-1, 0, 1].every(q => weg(n, q) >= 0.25 && weg(n, q) <= 1.1)));
}

process.exitCode = bad ? 1 : 0;
{ // Kiteloops: Wind weht nach +x, der Kite steht seitlich am Fensterrand und fliegt nach oben
  const D = 1 / 60, wind = new THREE.Vector3(1, 0, 0), werte = { R: 1, Z: 1 }, kite = ks => { const k = new THREE.Vector3(0.3, 0.6, 0.74 * ks).normalize(), h = new THREE.Vector3(0, 1, 0); h.addScaledVector(k, -h.dot(k)).normalize(); return { A: 12, ks, k, h, v: h.clone().multiplyScalar(6), T: 700, zp: 700, trim: 0.6, wx: 1, wz: 0 }; };
  const straff = K => Math.abs(K.k.length() - 1) < 1e-6 && Math.abs(K.h.dot(K.k)) < 1e-6 && Number.isFinite(K.T);
  for (const ks of [1, -1]) for (const art of [undefined, 'mega', 'heli', 'contra']) {
    const K = kite(ks); beginneLoop(K, werte, art); let t = 0, gut = true, zug = 0; while (Math.abs(K.lt) < 6.2832 && t < 6) { fliegeLoop(K, D, { werte, C: 1, luft: wind.clone().multiplyScalar(9), wind, wms: 9 }); t += D; gut &&= straff(K); zug = Math.max(zug, K.T); }
    ok(`Kiteloop ${art || 'normal'}, Seite ${ks}`, gut && t < 4 && Math.sign(K.lt) === (art === 'contra' ? -ks : ks) && zug <= 4200 && (art !== 'heli' || zug <= 1.1 * 85 * 9.81 + 1e-6), `Runde ${t.toFixed(1)} s, Zug bis ${zug.toFixed(0)} N`);
  }
  const fahre = halten => { const K = kite(1); beginneDownloop(K, werte, 9); let t = 0, gut = true, tief = 1; while (K.loop && t < 20) { fliegeDownloop(K, D, { werte, C: 1, luft: wind.clone().multiplyScalar(9), wl: 9, fahrt: 7, halten: t < halten, wendig: () => 1.5, zeit: t }); t += D; gut &&= straff(K); tief = Math.min(tief, K.k.y); } return { t, gut, tief, runden: Math.abs(K.lt), ende: !K.loop && !K.fahr }; };
  const kurz = fahre(0), lang = fahre(4);
  ok('Downloop: Tippen fliegt eine Runde, Halten hängt weitere an', kurz.gut && lang.gut && kurz.ende && lang.ende && lang.t > kurz.t + 1.5, `${kurz.t.toFixed(1)} und ${lang.t.toFixed(1)} s`); ok('Downloop: Der Kite bleibt über dem Wasser', kurz.tief > 0 && lang.tief > 0, `tiefster Punkt ${Math.min(kurz.tief, lang.tief).toFixed(2)}`);
}
console.log(bad ? `${bad} Fehler` : 'Alles in Ordnung');
