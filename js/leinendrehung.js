// Zählt, wie oft Rollen und Loops die Leinen zwischen Bar und Kite verdreht haben, und lässt den Fahrer sie wieder ausdrehen
import { sstep, wrap } from './mathe.js';
import { V } from './vektor.js';

// Verdrehte Leinen: Dreht sich der Fahrer unter dem Kite oder fliegt der Kite einen Loop, wickeln sich die Leinen über der Bar umeinander.
// w: Winkel von der Bar zum Kite, durchgezählt. Der Kite fliegt damit weiter. Nach der Landung dreht der Fahrer die Bar zurück (st.dreh), bis sie wieder frei sind
export const VD = { w: 0, a: 0, sg: 1, n: 0, t: 0, f: 0, k: V() };
const kreuz = V();
// kx: Querachse des Kites, ax: Achse der Bar, faehrt: Das Spiel läuft und der Fahrer ist nicht gestürzt
export function leinenDrehung(P, st, kx, ax, faehrt, dt) {
  const K = P.K, d = kx.dot(ax), seite = d > 0 ? 1 : -1, roh = Math.atan2(kreuz.crossVectors(kx, ax).dot(st.kd) * VD.sg, d * VD.sg), frei = P.air && !P.hop || K.loop; VD.k.copy(kx);
  if (!faehrt || K !== VD.K || K.down > 0 || P.ss || !VD.n && !VD.off && !frei) { VD.K = K; VD.w = VD.n = VD.t = VD.f = VD.a = st.dreh = st.dw = 0; VD.off = false; VD.sg = seite; return VD; } /* freie Leinen: nichts zu zählen */
  if (frei && !VD.off) { VD.off = true; VD.a = VD.n || VD.w ? VD.a : roh; if (VD.t) { VD.t = 0; st.dreh = st.dw = 0; } } VD.w += wrap(roh - VD.a); VD.a = roh;
  if (frei) VD.f = 0; else { VD.f += dt; if (VD.off && VD.f > 0.25) { VD.off = false; if (seite !== VD.sg) { VD.sg = seite; VD.w -= Math.PI * Math.sign(VD.w); VD.a = wrap(VD.a + Math.PI); } VD.n = Math.round(VD.w / 6.2832); } }
  if (VD.n && !VD.off && !VD.t && VD.f > 0.7 && !P.mv && !P.hz && !K.stall) VD.t = 1e-3; /* erst wenn er wieder sicher fährt */
  if (VD.t) { const T = 0.3 + 0.62 * Math.abs(VD.n), h = (VD.t = Math.min(T, VD.t + dt)) / T; st.dreh = -VD.n * 6.2832 * (h * h * (3 - 2 * h)); st.dw = sstep(0, 0.12, h) * (1 - sstep(0.88, 1, h)); if (VD.t >= T) VD.n = VD.t = st.dreh = st.dw = 0; }
  return VD;
}
