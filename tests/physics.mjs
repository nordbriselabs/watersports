// Prüft Wellen und Board ohne Browser. Starten: node tests/physics.mjs
import { Waves, SEA } from '../js/waves.js';
import { BoardBody } from '../js/board.js';
import { Ragdoll } from '../js/ragdoll.js';
import { rauigkeit, windfeld, lies } from '../js/wind.js';
import { BAHN, BAHN_KITE, LAEUFE, WERT, ZONEN, spannung, zeiger, zone } from '../js/skala.js';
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
  let am = 0, auf = true; for (let x = 0; x <= 1; x += 0.01) { if (spannung(x) > spannung(am)) am = x; if (x > 0.01 && x < 0.4) auf &&= spannung(x) > spannung(x - 0.01); } ok('Spannung ist bei Grün am größten', zone(am) === 'gruen' && auf && spannung(0) < 0.05 && nah(spannung(0.5), 1) && spannung(1) < 0.4, `am größten bei ${am.toFixed(2)}`);
  for (const [n, b] of [['Kite', BAHN_KITE], ['sonst', BAHN]]) { const g = ZONEN.find(z => z[0] === 'gruen')[1] - 0.4; ok(`Grün ist treffbar, ${n}`, g * b > 0.18 && g * b < 0.6 && LAEUFE === 3, `${Math.round(g * b * 1000)} ms breit`); }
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
