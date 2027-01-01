// Wind und Kräfte in der Luft und an der Finne. Ohne Spiel und Bild, in Metern, Sekunden und Newton.
// ---------- Wind ----------
// Große Böen und Winddreher ziehen als gefrorenes Muster mit dem Wind über das Revier (Taylor). Wer kreuzt, fährt durch sie hindurch, und
// der Kite 20 m weiter in Lee steht in anderer Luft als der Fahrer. s: Ort in Windrichtung, q: quer dazu, t: Zeit, U: Windtempo
import { clamp, sstep } from './mathe.js';
export const LINE = 22, MASS = 85, RHO = 1.22; // Leinen in m, Fahrer mit Brett in kg, Dichte der Luft
export const grossBoe = (s, q, t, U) => { const a = t - s / Math.max(U * 0.8, 3); return 1 + 0.1 * Math.sin(a * 0.37 + q * 0.004) + 0.06 * Math.sin(a * 1.13 + 2 - q * 0.011); };
// Winddreher in rad: im offenen Wind wenige Grad, hinter Land (tu bis 1) pendelt er kräftig. g: Böe 0 bis 1, in ihr dreht der Wind rechts
export const dreher = (s, q, t, U, tu, g) => { const a = t - s / Math.max(U * 0.8, 3); return (0.022 + 0.108 * tu) * Math.sin(a * 0.31 + q * 0.006) + (0.01 + 0.06 * tu) * Math.sin(a * 0.83 + 1 - q * 0.009) + 0.035 * (g - 0.42); };
// ---------- Kite ----------
// Der Beiwert C gilt für den Kite im Gleichgewicht: Er fliegt so schnell, dass die Luft genau unter dem Gleitwinkel ankommt. Trifft ihn eine Böe oder
// zieht der Fahrer an, kommt sie steiler an (dA in rad mehr): Der Auftrieb steigt sofort, bis die Strömung abreißt. Schießt der Kite voraus, sinkt er.
export const KA = 4.1, CAMAX = 1.42; // Anstieg je rad bei der Streckung eines Kites, höchster Beiwert
export function kiteBeiwert(C, dA, o = {}) {
  const c = C + KA * dA, m = CAMAX; o.ab = clamp((c - m) / 0.7, 0, 1); /* 0 anliegend, 1 abgerissen */ const k = 0.8 * m; o.C = c < k ? Math.max(0.02, c) : Math.max(0.6 * m, k + (m - k) * Math.tanh((c - k) / (m - k)) - 0.55 * m * o.ab); return o;
}
// Anströmwinkel aus Zugrichtung (v, m/s) und Querströmung (w)
export const anstroemung = (v, w) => Math.atan2(v, Math.max(w, 0.5));
// Powerzone: lee 0 am Fensterrand bis 1 tief in Lee, hoch = k.y (1 im Zenit). Am Rand und hoch oben zieht der Kite weniger, tief in Lee und unten mehr.
export function powerzone(lee, hoch) {
  const fenster = sstep(-0.04, 0.58, lee), tief = 1 - clamp(hoch, 0.08, 1);
  return 0.86 + 0.24 * fenster * (0.38 + 0.62 * tief);
}
// ---------- Finne und Foilmast ----------
// Seitlich steht das Brett nie still: Damit die Finne den Druck des Segels hält, muss sie ein paar Grad schräg durchs Wasser laufen (Abdrift).
// Liefert die Dämpfung je s, aus a / finne folgt das seitliche Tempo. Ihr Halt wächst mit der Fahrt, im Stand rutscht das Brett weg
export const finne = (v, foil = 0) => (1.6 + 1.25 * v) * (1 - foil) + (3 + 2.2 * v) * foil;
export { sstep };
