// Der Kite beim Wellenreiten: wohin er fliegt, wie die Bar steht und wie straff die Leinen sind. Fliegen lässt ihn js/game.js (schweben).
// Bottom Turn: Er steigt und schwenkt zur Welle, die Bar kommt heran. Zeigt das Board zum Kamm, fliegt er schon wieder nach vorn und hinunter. Top Turn: Er steht tief und vorn, die Bar ist offen
import { clamp, damp, sstep } from './mathe.js';
export const RUHE = 0.8; // rad: So hoch steht er losgelassen, rund 45°
// Weg des Kites: bei wenig Wind groß, ab 25 Knoten gut halb so groß. land: Anteil des Winds zum Strand hin, dann muss er mehr arbeiten
export const weg = (kn, land) => clamp(1 - 0.45 * sstep(16, 25, kn) + 0.25 * Math.max(0, land), 0, 1.1);
export const neu = () => ({ hoch: 0, vor: 0, spann: 0, bar: 0.35, halt: 2.5, los: 0, takt: 0.5, web: 0, turns: 0, el: RUHE, quer: 0 });
// lenk: Lenkung von 1 (zum Kamm hinauf) bis -1 (zum Strand hinunter), auf: Kurs zur Welle in rad (0 zum Strand, π/2 am Kamm entlang), turns: Kurven bisher
// el: Höhe über dem Wasser in rad, quer: so weit schwenkt er zur Welle (+) oder zum Strand (-), spann: Zug aus der Kante, takt: Rhythmus der Kurven, los: So lose dürfen die Leinen sein, je von 0 bis 1.
// Wer lenkt, hat straffe Leinen, auch bei kleinem Ausschlag und noch 2,5 s danach (halt). Erst auf langer Geradeausfahrt kommt Lose hinein
export function fuehre(k, dt, { lenk, auf, turns, kn, land }) {
  const rauf = sstep(0.15, 0.6, lenk), runter = sstep(0.15, 0.6, -lenk), oben = sstep(0.75, 1.25, auf), A = weg(kn, land);
  k.hoch = damp(k.hoch, rauf * (1 - oben), 8, dt); k.vor = damp(k.vor, Math.max(runter, 0.7 * rauf * oben), 8, dt); k.spann = damp(k.spann, rauf, 10, dt); k.bar = damp(k.bar, 0.35 + 0.4 * rauf - 0.27 * runter, 10, dt);
  k.takt = turns > k.turns ? Math.min(1, k.takt + 0.4) : Math.max(0, k.takt - dt / 7); k.turns = turns;
  k.halt = lenk ? 2.5 : Math.max(0, k.halt - dt); k.los = k.halt ? damp(k.los, 0, 25, dt) : damp(k.los, 1, 0.8, dt);
  k.web += dt * 1.9; const w = 1 - Math.max(k.hoch, k.vor); /* zwischen den Kurven und geradeaus fliegt er kleine Achten, das hält die Leinen straff */
  k.el = RUHE + A * (0.62 * k.hoch - 0.2 * k.vor) + w * 0.06 * Math.sin(2 * k.web); k.quer = A * (0.65 * k.hoch - 0.45 * k.vor) + w * 0.13 * Math.sin(k.web); return k;
}
