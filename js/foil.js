// Hydrofoil: Auftrieb und Widerstand eines Tragflügels unter Wasser. Das Modul kennt weder Spiel noch Bild, nur Meter, Sekunden und Newton.
// Der Fahrer hält das Foil nicht einfach auf einer Höhe: Er stellt den Flügel über sein Gewicht an, das dauert einen Moment und geht nur in Grenzen.
// Was der Flügel daraus macht, bestimmt die Strömung: Fahrt, Anstellwinkel, das Auf und Ab von Board und Welle und die Nähe zur Oberfläche.
export const WASSER = 1025, TAU_N = 0.07; // Dichte in kg/m³, so träge folgt der Anstellwinkel dem Gewicht (s)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), PI = Math.PI;
// S: Fläche in m², b: Spannweite in m, cl: größter Auftriebsbeiwert, a0: Winkel ohne Auftrieb, cd: Widerstand von Profil, Rumpf und Mast samt Spritzern, bezogen auf S
export const FLUEGEL = {
  wing: { S: 0.08, b: 0.98, cl: 1.17, a0: -0.045, cd: 0.0495 },
  kite: { S: 0.1, b: 0.82, cl: 1.17, a0: -0.04, cd: 0.02 }, // schlanker Mast und kleiner Rumpf: Das Foilboard läuft bei 12 Knoten so schnell wie das Twintip
  sup: { S: 0.24, b: 1.4, cl: 1.17, a0: -0.055, cd: 0.0145 },
};
const E_ = 0.88; // Güte der Auftriebsverteilung
for (const f of Object.values(FLUEGEL)) { f.AR = f.b * f.b / f.S; f.a = 2 * PI * f.AR / (f.AR + 2) /* Anstieg je rad nach der Traglinientheorie */; f.k = 1 / (PI * f.AR * E_); f.as = f.a0 + f.cl / f.a * 1.06; }
// Auftriebsbeiwert über dem Anstellwinkel (rad): erst linear, vor dem Abriss flacher, danach bricht er auf gut die Hälfte ein
export function ca(f, alpha) {
  const x = alpha - f.a0, s = Math.sign(x), y = Math.abs(x) * f.a / f.cl, g = s > 0 ? 1 : 0.7; /* nach unten trägt das gewölbte Profil weniger */
  const c = y < 0.8 ? y : y < 1.25 ? 0.8 + (y - 0.8) - (y - 0.8) ** 2 / 0.9 * 0.55 : Math.max(0.55, 1.126 - (y - 1.25) * 1.1); return s * Math.min(c * f.cl, f.cl * (s > 0 ? 1 : g));
}
// Winkel, den es für einen Beiwert braucht, nur im gesunden Bereich vor dem Abriss
export const winkel = (f, c) => f.a0 + clamp(c, -0.7 * f.cl, 0.985 * f.cl) / f.a;
// Widerstandsbeiwert: Profil und Mast, dazu der induzierte Anteil, der mit dem Quadrat des Auftriebs wächst. Abgerissen bremst der Flügel hart
export const cw = (f, c, alpha) => f.cd + f.k * c * c + 0.9 * clamp((alpha - f.as) / 0.12, 0, 1) ** 2;

export class Foil {
  constructor(f) { this.f = f; this.th = 0.02; this.L = 0; this.D = 0; this.al = 0; this.stall = 0; this.out = { L: 0, d: 0, lo: 0, hi: 0, vy: 0 }; }
  // soll: Auftrieb in N, den der Fahrer haben will. v: Fahrt durchs Wasser, vy: Steigen des Flügels, wy: Steigen des Wassers am Flügel, deep: 1 ganz im Wasser, 0 heraus
  // lo, hi: Grenzen, die der Fahrer einhält. Liefert Auftrieb L und seine Dämpfung d in N je m/s Steigen, für die Teilschritte des Boards
  step(dt, soll, v, vy, wy, deep, lo, hi) {
    const f = this.f, V = Math.max(v, 0.6), q = 0.5 * WASSER * V * V * f.S * deep, w = clamp((vy - wy) / V, -0.6, 0.6); /* steigt der Flügel durchs Wasser, kommt die Strömung von oben und nimmt ihm Anstellung */
    const want = clamp(winkel(f, q > 1 ? clamp(soll, lo, hi) / q : 0) + w, -0.6, f.as + 0.035); this.th += (want - this.th) * (1 - Math.exp(-dt / TAU_N));
    const al = this.al = this.th - w, c = ca(f, al), o = this.out; this.stall = clamp((al - f.as) / 0.08, 0, 1); this.L = q * c; this.D = q * cw(f, c, al);
    o.L = this.L; o.d = al < f.as ? q * f.a / V : 0; o.lo = -0.7 * f.cl * q; o.hi = f.cl * q; o.vy = vy; return o;
  }
  reset(th = 0.02) { this.th = th; this.L = this.D = this.stall = 0; }
}
