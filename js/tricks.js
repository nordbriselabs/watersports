// Tricks in der Luft für alle Sportarten. Es gibt zwei Spuren, die sich überlagern dürfen: eine Drehung und eine Körperhaltung.
// rot: Drehachse im Boardsystem (rechts, hoch, vorn), y und z wechseln mit der Fahrtseite. swing: hin und zurück statt einer vollen Runde.
// min: so viele Sekunden bis zum Wasser braucht der Trick, pts: Punkte, key: Richtung am Stick
export const TRICKS = {
  kite: [
    { id: 'b', n: 'Backroll', pts: 180, min: 0.75, rot: [0, -0.74, -0.67], key: 'L' }, { id: 'f', n: 'Frontroll', pts: 200, min: 0.75, rot: [0, 0.74, 0.67], key: 'R' },
    { id: 'g', n: 'Grab', pts: 100, min: 0.8, pose: 'grab', key: 'U' }, { id: 'o', n: 'Board-off', pts: 350, min: 1.9, pose: 'off', dur: 1.7, key: 'D' },
    { id: 'l', n: 'Kiteloop', pts: 350, min: 0.55 }, { id: 'd', n: 'Deadman', pts: 260, min: 1.6, rot: [0, 0, 1], swing: 2.5, dur: 1.9, pose: 'hang' },
  ],
  wind: [
    { id: 'b', n: 'Backloop', pts: 320, min: 1.0, rot: [-0.62, -0.78, 0], key: 'L' }, { id: 'f', n: 'Frontloop', pts: 340, min: 0.95, rot: [0.9, 0.42, 0], key: 'R' },
    { id: 't', n: 'Tabletop', pts: 180, min: 0.75, rot: [0, 0, 1], swing: 1.5, key: 'U' }, { id: 's', n: 'Shaka', pts: 240, min: 0.8, rot: [0, 1, 0], key: 'D' },
    { id: 'h', n: 'Einhändig', pts: 120, min: 0.6, pose: 'one', dur: 0.8 },
  ],
  wing: [
    { id: 'b', n: 'Backflip', pts: 320, min: 0.95, rot: [-1, 0, 0], key: 'L' }, { id: 'f', n: 'Frontflip', pts: 340, min: 0.95, rot: [1, 0, 0], key: 'R' },
    { id: 'g', n: 'Grab', pts: 110, min: 0.65, pose: 'grab', key: 'U' }, { id: 's', n: '360', pts: 200, min: 0.7, rot: [0, 1, 0], key: 'D' },
    { id: 'r', n: 'Backroll', pts: 260, min: 0.9, rot: [0, -0.74, -0.67] }, { id: 'h', n: 'Einhändig', pts: 120, min: 0.6, pose: 'one', dur: 0.8 },
  ],
  surf: [
    { id: 's', n: 'Air Reverse', pts: 240, min: 0.6, rot: [0, 1, 0], key: 'L' }, { id: 'a', n: 'Alley-oop', pts: 280, min: 0.65, rot: [0, -0.94, 0.34], key: 'R' },
    { id: 'g', n: 'Grab', pts: 110, min: 0.5, pose: 'grab', key: 'U' }, { id: 'b', n: 'Backflip', pts: 420, min: 0.85, rot: [-1, 0, 0], key: 'D' },
    { id: 'v', n: 'Shove-it', pts: 260, min: 0.65, pose: 'shove', dur: 0.6 },
  ],
  sup: [
    { id: 's', n: '360', pts: 220, min: 0.6, rot: [0, 1, 0], key: 'L' }, { id: 'v', n: 'Shove-it', pts: 260, min: 0.6, pose: 'shove', dur: 0.6, key: 'R' },
    { id: 'g', n: 'Grab', pts: 110, min: 0.45, pose: 'grab', key: 'U' }, { id: 'b', n: 'Backflip', pts: 450, min: 0.8, rot: [-1, 0, 0], key: 'D' },
  ],
};
// Seitenwechsel beim Kiten nach https://www.kiteschule-nrw.eu/kite-wiki/kitesurfen-grundlagen/wendetechniken/
// sw: beginnt im switch (Zug auf den Zehen), t: was dabei passiert
export const TURNS = [
  { id: 'hi', n: 'Halse into switch', pts: 80, sw: false, t: 'Kite früh umlenken, über die Zehen carven' }, { id: 'ho', n: 'Halse aus switch', pts: 80, sw: true, t: 'Kite früh umlenken, Gewicht auf die Fersen' },
  { id: 'fi', n: 'Fußwechsel into switch', pts: 50, sw: false, t: 'Kite auf 12:30, vordere Hand los, Füße tauschen' }, { id: 'fo', n: 'Fußwechsel aus switch', pts: 50, sw: true, t: 'Kite auf 11 oder 1 Uhr, Füße tauschen' },
  { id: 'w', n: 'Wende', pts: 120, sw: false, t: 'Kite auf 12 Uhr, ankanten, dann umspringen' }, { id: 'wr', n: 'Wende mit 180° Rotation', pts: 200, sw: false, t: 'Kräftig anluven, der Kite hebt dich durch den Wind' },
];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, bump = p => ss(0, 0.32, p) * (1 - ss(0.66, 1, p)), TAU = Math.PI * 2;
export const trick = (sport, id) => TRICKS[sport].find(t => t.id === id);

export class Tricks {
  constructor(sport) { this.sport = sport; this.seq = []; this.rot = this.pos = null; this.wish = []; this.w = { grab: 0, off: 0, one: 0, hang: 0, shove: 0 }; this.spin = 0; }
  // 0: zu spät, 1: knapp, 2: reicht
  can(id, left) { const m = trick(this.sport, id).min; return left < m * 0.8 ? 0 : left < m ? 1 : 2; }
  busy(id) { return this.rot?.d.id === id || this.pos?.d.id === id; }
  start(id, left) {
    const d = trick(this.sport, id), k = d.rot ? 'rot' : 'pos'; if (this[k]) { if (this.wish.length < 2 && this[k].p > 0.25) this.wish.push(id); return true; } if (!this.can(id, left)) return false;
    this[k] = { d, p: 1e-4, dur: d.pose === 'grab' ? 0.75 : clamp(left * (d.rot && !d.swing ? 0.62 : 0.8), 0.5, d.dur || 1.25) }; return true;
  }
  // held: Trick, dessen Stickrichtung gehalten wird. Drehungen hängen dann weitere an, der Grab dauert länger
  step(dt, left, held) {
    const go = k => { const a = this[k]; if (!a) return; const d = a.d, rate = Math.min(1 / 0.42, Math.max(1 / a.dur, (1 - a.p) / Math.max(0.12, left - 0.15))); a.p += rate * dt; if (d.pose === 'grab' && held === d.id && left > 0.45) a.p = Math.min(a.p, 0.6);
      if (a.p >= 1) { this.seq.push(d.id); this[k] = null; if (held === d.id && left > 1 && d.pose !== 'grab') this.start(d.id, left); } };
    go('rot'); go('pos'); if (this.wish.length && !(trick(this.sport, this.wish[0]).rot ? this.rot : this.pos)) this.start(this.wish.shift(), left);
    for (const n in this.w) { const a = this.pos?.d.pose === n ? this.pos : this.rot?.d.pose === n ? this.rot : null; this.w[n] = a ? (n === 'grab' ? Math.min(1, this.w[n] + dt * 7) : bump(a.p)) : Math.max(0, this.w[n] - dt * 6); } this.spin = this.pos?.d.pose === 'shove' ? TAU * ss(0.1, 0.9, this.pos.p) : 0;
  }
  // Drehwinkel um die Achse der laufenden Drehung
  get ang() { const r = this.rot; if (!r) return 0; if (r.d.swing) return r.d.swing * bump(r.p); const a = r.p * TAU; return a - Math.sin(a) * 0.35; }
  // Landet er mitten in der Drehung oder ohne Board unter den Füßen?
  get half() { const r = this.rot, q = this.pos; return !!(r && (r.d.swing ? Math.abs(this.ang) > 0.8 : this.ang > 0.9 && this.ang < 5.4)) || !!(q && (q.d.pose === 'off' || q.d.pose === 'shove') && this.w[q.d.pose] > 0.25); }
}
// Name und Punkte einer Landung. Verschiedene Tricks in einem Sprung erhöhen den Faktor
export function rate(sport, seq, plain) {
  const cnt = {}; for (const q of seq) cnt[q] = (cnt[q] || 0) + 1; const ks = Object.keys(cnt), nm = ks.map(q => `${cnt[q] > 1 ? cnt[q] + '× ' : ''}${trick(sport, q).n}`), mul = 1 + 0.5 * Math.max(0, ks.length - 1);
  return { name: nm.length > 1 ? `${nm.slice(0, -1).join(', ')} und ${nm[nm.length - 1]}` : nm[0] || plain, pts: seq.reduce((v, q) => v + trick(sport, q).pts, 0) * mul, mul };
}
