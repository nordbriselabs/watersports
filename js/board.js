// Board und Fahrer als zwei Massen: Das Board schwimmt auf drei Punkten, der Fahrer steht darüber auf federnden Beinen.
// Das Modul kennt weder Spiel noch Bild und rechnet nur in Metern, Sekunden und Newton.
const G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LEN = 0.52, MB = 7, INERTIA = 2.2; // Abstand der Endpunkte von der Mitte, Masse und Trägheit des Boards samt Füßen
const LEG = 5200, LEGD = 800, PLANE = 210, HULL = 330, BODY = 1500; // Beinfeder und Dämpfung, Gleitauftrieb je m und (m/s)², Auftrieb von Board und eingetauchtem Fahrer je m
const SUB = 8; // Teilschritte je Rechenschritt, die Federn sind steif

export class BoardBody {
  constructor() { this.pt = [{}, {}, {}]; this.reset(0); }
  reset(y, vy = 0, pitch = 0) { this.y = y; this.vy = vy; this.pitch = pitch; this.wp = 0; this.leg = 0; this.vr = vy; this.wet = 1; this.deep = 0; this.nose = 0; this.load = 1; this.slam = 0; this.dry = 0; }
  // Punkt i (Heck, Mitte, Nase): Wasserhöhe h, Neigung sl in Fahrtrichtung und rate, die Hebung der Fläche unter dem fahrenden Board
  // v: Fahrt durchs Wasser, mass: Fahrer, up: Zug nach oben in N, trim: gewünschter Winkel zur Wasserfläche (Nase hoch ist positiv)
  // rail: Wie tief die Kante unter der Boardmitte greift, in m. Sie hält das Board im Wasser, auch wenn der Kite hebt.
  step(dt, v, mass, up, trim, rail = 0) {
    const hold = -mass * G * clamp(rail / 0.08, 0, 1), n = SUB, q = dt / n, v2 = Math.min(v * v, 260), p = this.pt; let wet = 0, deep = 0, slam = 0, load = 0; const sl = (p[0].sl + p[1].sl + p[2].sl) / 3;
    for (let s = 0; s < n; s++) {
      let F = 0, M = 0, sum = 0; const sp = Math.sin(this.pitch);
      for (let i = 0; i < 3; i++) {
        const l = (i - 1) * LEN, w = i === 1 ? 0.4 : 0.3, y = this.y + l * sp, im = p[i].h + p[i].rate * q * s - y; if (im + rail <= 0) continue;
        const rel = p[i].rate - this.vy - l * this.wp, k = PLANE * v2 + HULL + BODY * Math.max(0, im - 0.25) / Math.max(im, 0.25), c = 260 + 95 * Math.sqrt(v2); // schnelles Eintauchen bremst zusätzlich
        const f = w * Math.max(hold, k * im + clamp((im + rail) / 0.03, 0, 1) * (c * rel + (rel > 0 ? 420 * rel * rel : 0))); F += f; M += f * l; sum += w * clamp((im + rail) / 0.02, 0, 1); deep += w * im / n;
      }
      const legF = clamp(LEG * this.leg + LEGD * (this.vy - this.vr) + mass * G - up, 0, 9000); // Beine tragen den Fahrer, ziehen das Board aber nicht hoch
      this.vy += (F - legF - MB * G) / MB * q; this.vr += (legF + up - mass * G) / mass * q;
      const want = Math.atan(sl) + trim; this.wp += (M * 0.25 + (want - this.pitch) * 190 - this.wp * 34) / INERTIA * q; this.pitch = clamp(this.pitch + this.wp * q, -0.9, 0.9);
      this.y += this.vy * q; this.leg = this.leg + (this.vy - this.vr) * q; if (this.leg > 0.42 || this.leg < -0.22) { this.leg = clamp(this.leg, -0.22, 0.42); const m = (this.vy * MB + this.vr * mass) / (MB + mass); this.vy = this.vr = m; }
      wet += sum / n; slam = Math.max(slam, F); load += legF / n;
    }
    this.wet = wet; this.deep = deep; this.slam = slam / (mass * G); this.load = load / (mass * G); this.dry = wet > 0.05 ? 0 : this.dry + dt; this.nose = Math.max(0, p[2].h - (this.y + LEN * Math.sin(this.pitch)));
  }
  shift(d) { this.y += d; }
}
