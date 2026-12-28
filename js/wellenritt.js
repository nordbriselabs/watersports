// Wellenritt: eine Brandungswelle abreiten. Hier steht nur die Rechnung zu Welle und Linie, Fahrer, Kite und Knopf führt js/game.js.
// Die Wellen laufen nach +z auf den Strand zu. Blick und Fahrt sind Winkel wie überall im Spiel: 0 fährt genau mit der Welle, ±π/2 am Kamm entlang
import { clamp, sstep, wrap } from './mathe.js';
export const TRIMM = 0.93; // rad: So schräg läuft er losgelassen am Hang entlang, dann hält er genau das Tempo der Welle
export const HMIN = 0.34, NAH = 14; // m: So hoch muss die Welle sein, und so weit hinter ihm darf der Kamm beim Einsteigen sein
// Wie ein Board auf der Welle dreht. dreh: rad/s, an: so schnell greift die Kante, kante, kmax: Schräglage je Kurvendruck und höchstens (rad), roll: so schnell legt es sich um, zurueck: so weit dreht der Cutback zum Weißwasser (rad)
// lauf, rauf, runter: so schnell geht es am Hang hinauf und hinunter (m/s), halt: so stark zieht es ihn zur Mitte, zug: so direkt folgt die Fahrt dem Board, lippe: so stark wirft ihn die Lippe zurück, platz: so viele Meter bleibt die Brechkante hinter ihm, jagd: so schnell gleicht sie das aus
// zehen: so viel schärfer dreht es auf der Zehenkante zum Kamm hinauf, auf: so weit zeigt es dabei höchstens zurück zum Kamm (rad, π/2 ist parallel), lee: so weit darf es über den Kurs vor dem Wind hinaus (negativ, rad)
export const RUHIG = { dreh: 1.9, an: 7, kante: 0.75, kmax: 0.85, roll: 1, zurueck: 0.45, lauf: 8, rauf: 5, runter: 4, halt: 0.6, zug: 3.2, lippe: 2, platz: 12, jagd: 0.9, zehen: 1, auf: 9, lee: 0.04 };
// Waveboard: Es fährt die ganze Wand aus, vom Tal bis unter die Lippe, und steht dabei fast auf der Kante
export const WAVEBOARD = { dreh: 2.4, an: 11, kante: 1, kmax: 1, roll: 1.5, zurueck: 0.6, lauf: 15, rauf: 11, runter: 7, halt: 0.35, zug: 5.5, lippe: 6, platz: 22, jagd: 1.3, zehen: 1.25, auf: 1.95, lee: -0.7 };
const LUV = 2.2; // rad zum Wind, höher läuft auf der Welle niemand
// Seite, zu der es geht: mit dem Wind, dann schwebt der Kite voraus. Weht er genau auf den Strand oder aufs Meer, zählt die Fahrtrichtung
export function richtung(wind, fx) { const s = Math.abs(wind.x) > 0.25 ? Math.sign(wind.x) : Math.sign(fx) || 1; return Math.abs(wrap(s * TRIMM - Math.atan2(wind.x, wind.z))) <= LUV ? s : -s; }
// Steht hinter dem Fahrer (oder kurz vor ihm, wenn er schneller ist) eine Welle, die er bekommt? flach: so tief muss es am Ende des Anlaufs noch sein. Liefert { n, d } oder null
export function fahrbar(W, p, flach) {
  const S = W.s; if (S.mode !== 1) return null; const o = W.swell(p.x, p.z, {}), schnell = p.vz > S.c + 1;
  if (o.d > NAH || o.d < (schnell ? -4 : clamp((S.c - p.vz) * 0.6, 0, 10))) return null; // fährt er ihr entgegen, braucht er Platz zum Drehen
  if (o.f > 0.15 || o.on > 0.05 && (p.x - o.xp) * o.rd < 6) return null; // hier ist schon Weißwasser
  const an = Math.max(1.5, o.d / 5); for (const t of [an, an + 3]) { const z = o.zc + S.c * t; if (W.swell(p.x, z, {}, W.ts + t).H < HMIN || W.ground(p.x, z) > -flach) return null; } // sie muss noch ein paar Sekunden tragen
  return { n: o.n, d: o.d };
}
// Tempo zur Welle hin (m/s): Zeigt das Board zum Strand, schießt er den Hang hinunter, am Kamm entlang trägt ihn die Welle hoch. Zurück zieht es ihn in die Mitte des Hangs
export const mitte = S => 0.6 * S.wf;
export const lauf = (S, d, fz, T = RUHIG) => clamp(T.lauf * (fz - Math.cos(TRIMM)) - T.halt * (d - mitte(S)), -T.rauf * (0.6 + 0.4 * sstep(0, mitte(S), d)) /* unter der Lippe wird er langsamer */, T.runter);
export const tempo = S => S.c / Math.cos(TRIMM); // so schnell ist er am Hang entlang
// Kurven zählen: Zwischen zwei Umkehrpunkten dreht er das Board um mehr als 0,8 rad. Unten heißt sie Bottom Turn, oben Cutback
export function kurve(r, yaw, hoch) {
  r.y0 ??= r.y1 = yaw; const auf = yaw > r.y1, w = Math.abs(yaw - r.y1); if (r.k && auf === r.k > 0) { r.y1 = yaw; return ''; } if (w < 0.12) return ''; // noch kein Umkehren
  const weit = Math.abs(r.y1 - r.y0), alt = r.k; r.weit = weit; r.k = auf ? 1 : -1; r.y0 = r.y1; r.y1 = yaw; if (!alt || weit < 0.8) return ''; r.turns++; return hoch > 0.5 ? 'Cutback' : 'Bottom Turn';
}
