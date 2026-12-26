// Fester Takt für die Physik. Der Bildschirm zeigt 30, 60 oder 144 Bilder je Sekunde, gerechnet wird immer in gleich langen Schritten:
// Sprünge, Foil und Kite verhalten sich so auf jedem Gerät gleich. Was zwischen zwei Schritten liegt, füllt das Bild mit Zwischenwerten.
export const H = 1 / 60;
export class Takt {
  constructor() { this.rest = 0; }
  // liefert, wie viele Schritte jetzt fällig sind. Ein Rundungsrest darf keinen Schritt kosten
  schritte(dt) { this.rest += dt; let n = 0; while (this.rest >= H - 1e-7) { this.rest = Math.max(0, this.rest - H); n++; } return n; }
  get anteil() { return this.rest / H; }
}
// Zwischenbild: merkt sich Zahlen und Vektoren vor dem Schritt und setzt sie für die Dauer eines Bildes auf den Wert dazwischen. Ohne neue Objekte je Bild
export class Zwischen {
  constructor() { this.von = []; this.ist = []; this.n = 0; this.da = false; }
  // felder: Liste aus [Objekt, Schlüssel, Winkel?]. Ein Objekt darf fehlen
  merke(felder) { felder.forEach(([o, k], i) => { this.von[i] = o ? o[k] : undefined; }); this.n = felder.length; this.da = true; }
  setze(felder, a) {
    felder.forEach(([o, k, w], i) => { if (!o) return; const v = this.von[i], b = this.ist[i] = o[k]; if (typeof v !== 'number' || typeof b !== 'number') return; const d = w ? Math.atan2(Math.sin(b - v), Math.cos(b - v)) : b - v; o[k] = b - d * (1 - a); });
  }
  zurueck(felder) { felder.forEach(([o, k], i) => { if (o && this.ist[i] !== undefined) o[k] = this.ist[i]; }); }
}
