// Sucht Plätze auf dem Wasser: wo es losgeht, wo der Fahrer nach einem Sturz weiterfährt und wo die nächste Boje liegt
import { SPOTS } from './world.js';
import { rr } from './mathe.js';
import { tief } from './einstellungen.js';

// n, need: so tief muss es mindestens sein, in m. Ohne passenden Platz liefern kurs und bojenPlatz nichts, dann bleibt die Boje liegen
export function startplatz(lage, waves) {
  const wK = {};
  const slopeAt = (x, z, e = 6) => { const gx = waves.ground(x + e, z) - waves.ground(x - e, z), gz = waves.ground(x, z + e) - waves.ground(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  const free = (x, z, a, n) => { let d = 0; while (d < 700 && waves.ground(x + Math.sin(a) * d, z + Math.cos(a) * d) < -n && waves.wind(x + Math.sin(a) * d, z + Math.cos(a) * d, wK).lo > 0.6) d += 20; return d; }; // freie Strecke in Richtung a, Windlöcher beenden sie
  function seaward(x, z, need) { for (let i = 0; i < 160 && waves.ground(x, z) > -need; i++) { let [a, b] = slopeAt(x, z, 6 + i); if (!a && !b) { const c = SPOTS[lage.spotKey].start, l = Math.hypot(c[0] - x, c[1] - z) || 1; a = (x - c[0]) / l; b = (z - c[1]) / l; } x -= a * 3; z -= b * 3; } return [x, z]; }
  // Neustart nie im kleinen Becken am Kirchturm, dort säße man hinter dem Damm fest, sondern draußen am Start
  const offTower = (x, z) => { const D = SPOTS[lage.spotKey], b = D.becken; return b && x > b[0] && x < b[1] && z > b[2] && z < b[3] ? D.start : [x, z]; };
  // Liegt der Start bei dieser Windrichtung im Windloch, geht es am nächsten Platz los, an dem es weht
  function imWind(x, z, n) {
    if (!waves.F || waves.wind(x, z, wK).lo > 0.85) return [x, z]; let b = [x, z], v = wK.lo; const L = SPOTS[lage.spotKey].lim;
    for (let r = 40; r <= 600; r += 40) { for (let i = 0; i < 20; i++) { const a = x + Math.cos(i * 0.314) * r, c = z + Math.sin(i * 0.314) * r; if (a < L[0] + 120 || a > L[1] - 120 || c < L[2] + 120 || c > L[3] - 120 || waves.ground(a, c) > -n) continue; let ok = true; for (let k = 30; k < r && ok; k += 30) ok = waves.ground(x + (a - x) * k / r, z + (c - z) * k / r) < -0.3; /* nur übers Wasser, nicht in den Nachbarsee */ const w = ok ? waves.wind(a, c, wK).lo : 0; if (w > v) { v = w; b = [a, c]; } } if (v > 0.88) break; }
    return b;
  }
  // Die Tagesfahrt startet so weit in Luv, wie freies Wasser liegt. Der Kurs driftet nach Lee und braucht dort Platz
  function nachLuv(x, z, n) { const { wdir, spotKey } = lage, a = Math.atan2(-wdir.x, -wdir.z), L = SPOTS[spotKey].lim; let d = Math.min(free(x, z, a, n) - 60, 400); for (; d > 0; d -= 20) { const p = x + Math.sin(a) * d, q = z + Math.cos(a) * d; if (p > L[0] + 160 && p < L[1] - 160 && q > L[2] + 160 && q < L[3] - 160 && waves.wind(p, q, wK).lo > 0.85 && Math.max(free(p, q, a + 1.6, n), free(p, q, a - 1.6, n)) > 240) return [p, q]; } return [x, z]; }
  // Bojenkurs der Tagesfahrt: für alle gleich. Er hängt nur am Tag und an der letzten Boje, nicht daran, wo der Fahrer gerade ist. Die Schläge gehen abwechselnd nach links und rechts, leicht nach Lee, damit niemand kreuzen muss
  function kurs() {
    const { P, wdir, fahrt, spotKey } = lage, D = SPOTS[spotKey], w = fahrt.wurf, base = Math.atan2(wdir.x, wdir.z), [x0, z0, k0, s0] = fahrt.von ||= [P.x, P.z, P.yaw, Math.sign(Math.sin(P.yaw - base)) || 1], [a0, a1, b0, b1] = D.lim, m = 60, s = s0 * (fahrt.bojen % 2 ? -1 : 1);
    for (let i = 0; i < 240; i++) {
      const v = i < 60 ? [0.05, 0.2] : i < 120 ? [-0.05, 0.5] : [-0.35, 1.2], a = base + s * (i < 180 ? 1 : -1) * (Math.PI / 2 - v[0] - w() * v[1]), d = (110 + w() * 50) * (i < 120 ? 1 : 0.75), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
      if (D.h(x, z) < -tief() - 0.4 && x > a0 + m && x < a1 - m && z > b0 + m && z < b1 - m && free(x0, z0, a, tief() + 0.2) >= d) { fahrt.von = [x, z, k0, s0]; return [x, z]; }
    }
  }
  // Boje beim freien Fahren: abwechselnd links und rechts, halbwinds zum Fahrer. nB: wie viele er schon hat
  function bojenPlatz(nB) {
    const { P, wdir, spotKey } = lage, h = SPOTS[spotKey].h.bind(SPOTS[spotKey]), base = Math.atan2(wdir.x, wdir.z);
    for (let i = 0; i < 60; i++) { const s = (nB + i) % 2 ? 1 : -1, a = base + s * (Math.PI / 2 + rr(0.32)), d = 130 + Math.random() * 90, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; const [a0, a1, b0, b1] = SPOTS[spotKey].lim, m = 60; if (h(x, z) < -tief() - 0.4 && x > a0 + m && x < a1 - m && z > b0 + m && z < b1 - m && free(P.x, P.z, a, tief() + 0.2) >= Math.min(d, 680)) return [x, z]; }
  }
  return { slopeAt, free, seaward, offTower, imWind, nachLuv, kurs, bojenPlatz };
}
