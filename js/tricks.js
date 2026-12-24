// Tricks in der Luft für alle Sportarten. Es gibt zwei Spuren, die sich überlagern dürfen: eine Drehung und eine Körperhaltung.
// rot: Drehachse im Boardsystem (rechts, hoch, vorn), y und z wechseln mit der Fahrtseite. swing: hin und zurück statt einer vollen Runde.
// min: so viele Sekunden bis zum Wasser braucht der Trick, pts: Punkte, key: Richtung am Stick
export const TRICKS = {
  /* Reihenfolge angelehnt an den Trickbaum von https://kitesurfingofficial.com/tricks, die Verteilung auf zwölf Level ist eigen. lv: ab diesem Level frei, gr: Griff [0 hintere, 1 vordere Hand, Zehenkante 1 bis Fersenkante -1, Heck -.66 bis Nase .66],
     x: Zahl der Drehungen, tw: Schraube um die Körperachse (-1 frontside, 1 backside), pass: Bar hinter dem Rücken übergeben, u: ausgehakt, Kite steht tief, loop: so viele Kiteloops gehören dazu, art: mega oder contra, toe: landet auf der Zehenkante */
  kite: [
    { id: 'tg', n: 'Tail Grab', lv: 1, cat: 'Grabs', pts: 90, min: 0.75, pose: 'grab', gr: [0, 0, -0.66], t: 'Hintere Hand ans Heck' }, { id: 'g', n: 'Indy Grab', lv: 1, cat: 'Grabs', pts: 100, min: 0.8, pose: 'grab', t: 'Hintere Hand an die Zehenkante' },
    { id: 'b', n: 'Backroll', lv: 2, cat: 'Rotationen', pts: 180, min: 0.75, rot: [0, -0.74, -0.67], t: 'Rolle rückwärts' }, { id: 'ng', n: 'Nose Grab', lv: 2, cat: 'Grabs', pts: 110, min: 0.8, pose: 'grab', gr: [1, 0, 0.66], t: 'Vordere Hand an die Nase' },
    { id: 'f', n: 'Frontroll', lv: 3, cat: 'Rotationen', pts: 200, min: 0.75, rot: [0, 0.74, 0.67], t: 'Rolle über die vordere Schulter' }, { id: 'mu', n: 'Mute Grab', lv: 3, cat: 'Grabs', pts: 120, min: 0.8, pose: 'grab', gr: [1, 1, 0.16], t: 'Vordere Hand an die Zehenkante' }, { id: 'sf', n: 'Stalefish', lv: 3, cat: 'Grabs', pts: 130, min: 0.85, pose: 'grab', gr: [0, -1, -0.12], t: 'Hintere Hand hinter dem Bein an die Fersenkante' },
    { id: 'l', n: 'Kiteloop', lv: 4, cat: 'Kiteloops', pts: 350, min: 0.55, loop: 1, t: 'Der Kite fliegt eine Runde durch die Powerzone' }, { id: 'of', n: 'One-Footer', lv: 4, cat: 'Board-offs', pts: 220, min: 1.1, pose: 'foot', dur: 1.1, t: 'Board greifen, vorderen Fuß raus und wieder rein' }, { id: 'bg', n: 'Backroll Grab', lv: 4, cat: 'Rotationen', pts: 300, min: 1, rot: [0, -0.74, -0.67], pose: 'grab', gr: [0, 0, -0.66], t: 'Backroll mit der Hand am Heck' },
    { id: 'o', n: 'Board-off', lv: 5, cat: 'Board-offs', pts: 350, min: 1.9, pose: 'off', dur: 1.7, t: 'Board in die Hand, beide Füße raus' }, { id: 'fg', n: 'Frontroll Grab', lv: 5, cat: 'Rotationen', pts: 320, min: 1, rot: [0, 0.74, 0.67], pose: 'grab', t: 'Frontroll mit Indy Grab' }, { id: 'bt', n: 'Backroll Toeside', lv: 5, cat: 'Rotationen', pts: 260, min: 0.8, rot: [0, -0.74, -0.67], toe: 1, t: 'Backroll, Landung auf der Zehenkante' },
    { id: 'bb', n: 'Double Backroll', lv: 6, cat: 'Rotationen', pts: 420, min: 1.4, rot: [0, -0.74, -0.67], x: 2, dur: 2.1, t: 'Zwei Backrolls in einem Zug' }, { id: 'bi', n: 'Inverted Backroll', lv: 6, cat: 'Rotationen', pts: 330, min: 1, rot: [0, -0.3, -0.95], t: 'Backroll kopfüber, Board am höchsten Punkt' }, { id: 'hr', n: 'Hooked Raley', lv: 6, cat: 'Ausgehakt', pts: 300, min: 1, rot: [0, 0, 1], swing: 1.1, dur: 1.3, pose: 'ral', t: 'Körper fliegt gestreckt hinter dem Kite her, noch eingehakt' },
    { id: 'ff', n: 'Double Frontroll', lv: 7, cat: 'Rotationen', pts: 450, min: 1.4, rot: [0, 0.74, 0.67], x: 2, dur: 2.1, t: 'Zwei Frontrolls in einem Zug' }, { id: 'fi', n: 'Inverted Frontroll', lv: 7, cat: 'Rotationen', pts: 360, min: 1, rot: [0, 0.3, 0.95], t: 'Frontroll kopfüber, Vorstufe zum Boogie Loop' }, { id: 'd', n: 'Deadman', lv: 7, cat: 'Board-offs', pts: 380, min: 1.6, rot: [0, 0, 1], swing: 2.5, dur: 1.9, pose: 'hang', t: 'Kopfüber hängen, beide Hände los' },
    { id: 'r', n: 'Raley', lv: 8, cat: 'Ausgehakt', pts: 450, min: 1.05, rot: [0, 0, 1], swing: 1.5, dur: 1.35, pose: 'ral', u: 1, t: 'Ausgehakt, Körper und Board fliegen gestreckt nach hinten' }, { id: 'bl', n: 'Backroll Kiteloop', lv: 8, cat: 'Kiteloops', pts: 700, min: 1.2, rot: [0, -0.74, -0.67], loop: 1, t: 'Auch F-16: Backroll, während der Kite loopt' }, { id: 'ov', n: 'Board-off Varial', lv: 8, cat: 'Board-offs', pts: 550, min: 2, pose: 'off', vari: 1, dur: 1.8, t: 'Board loslassen, einmal drehen lassen, fangen' },
    { id: 'kr', n: 'Krypt', lv: 9, cat: 'Ausgehakt', pts: 520, min: 1.05, rot: [0, 0, 1], swing: 1.5, dur: 1.35, pose: 'ral', u: 1, toe: 1, t: 'Raley, Landung auf der Zehenkante' }, { id: 'sb', n: 'S-Bend', lv: 9, cat: 'Ausgehakt', pts: 650, min: 1.2, rot: [0, 0, 1], swing: 1.5, dur: 1.5, pose: 'ral', u: 1, tw: 1, t: 'Raley mit einer Schraube um den gestreckten Körper' }, { id: 'fl', n: 'Frontroll Kiteloop', lv: 9, cat: 'Kiteloops', pts: 750, min: 1.2, rot: [0, 0.95, 0.3], loop: 1, t: 'Frontroll um die Körperachse, während der Kite loopt' },
    { id: 'ml', n: 'Megaloop', lv: 10, cat: 'Kiteloops', pts: 900, min: 1.6, loop: 1, art: 'mega', t: 'Weiter Loop, der Kite taucht bis auf deine Höhe ab' }, { id: 'bo', n: 'Boogie Loop', lv: 10, cat: 'Kiteloops', pts: 950, min: 1.4, rot: [0, 0.3, 0.95], loop: 1, t: 'Kiteloop mit Frontroll kopfüber' }, { id: 't3', n: '313', lv: 10, cat: 'Ausgehakt', pts: 1000, min: 1.25, rot: [0, 0, 1], swing: 1.4, dur: 1.5, pose: 'ral', u: 1, tw: -1, pass: 1, t: 'Raley mit 360 frontside und Handlepass' },
    { id: 'lc', n: 'Contraloop', lv: 11, cat: 'Kiteloops', pts: 1000, min: 1.4, loop: 1, art: 'contra', t: 'Kiteloop andersherum, mit der vorderen Hand gezogen' }, { id: 'll', n: 'Double Loop', lv: 11, cat: 'Kiteloops', pts: 1100, min: 2.2, loop: 2, t: 'Zwei volle Kiteloops in einem Sprung' }, { id: 'lo', n: 'Kiteloop Board-off', lv: 11, cat: 'Kiteloops', pts: 1150, min: 2, pose: 'off', dur: 1.7, loop: 1, t: 'Board aus- und anziehen, während der Kite loopt' }, { id: 'bj', n: 'Blind Judge 3', lv: 11, cat: 'Ausgehakt', pts: 1100, min: 1.25, rot: [0, 0, 1], swing: 1.4, dur: 1.5, pose: 'ral', u: 1, tw: 1, pass: 1, t: 'Raley mit 360 backside und Handlepass' },
    { id: 'do', n: 'Doobie Loop', lv: 12, cat: 'Kiteloops', pts: 1500, min: 1.9, rot: [0, 0.3, 0.95], x: 2, dur: 2.3, loop: 1, t: 'Kiteloop mit zwei Frontrolls kopfüber' }, { id: 'bx', n: 'Double Backroll Loop', lv: 12, cat: 'Kiteloops', pts: 1350, min: 1.9, rot: [0, -0.74, -0.67], x: 2, dur: 2.3, loop: 1, t: 'Kiteloop mit zwei Backrolls' }, { id: 'mb', n: 'Back Mobe', lv: 12, cat: 'Ausgehakt', pts: 1400, min: 1.35, rot: [0, -0.3, -0.95], dur: 1.6, u: 1, tw: -1, pass: 1, t: 'Backroll und 360 frontside mit Handlepass' }, { id: 'ha', n: 'Heart Attack', lv: 12, cat: 'Ausgehakt', pts: 1600, min: 1.5, rot: [0, 0, 1], swing: 1.5, dur: 1.8, pose: 'ral', u: 1, tw: 2, pass: 1, t: 'S-Bend mit 360 und Handlepass' },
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
// Erfahrung bis zum nächsten Level: Landungen, Bojen und Seitenwechsel bringen ihre Punkte, jeder gefahrene Meter einen halben
const STUFEN = [0, 1500, 4500, 9500, 17000, 28000, 43000, 63000, 90000, 125000, 170000, 230000];
export const stufe = xp => STUFEN.filter(v => xp >= v).length, spanne = xp => { const l = stufe(xp), a = STUFEN[l - 1], b = STUFEN[l]; return b ? { l, teil: (xp - a) / (b - a), rest: Math.ceil(b - xp) } : { l, teil: 1, rest: 0 }; };
export const trick = (sport, id) => TRICKS[sport].find(t => t.id === id);

export class Tricks {
  constructor(sport) { this.sport = sport; this.seq = []; this.rot = this.pos = null; this.wish = []; this.w = { grab: 0, off: 0, one: 0, hang: 0, shove: 0, foot: 0, ral: 0, pass: 0 }; this.spin = 0; this.lr = []; /* Tricks, zu denen Kiteloops gehören */ }
  // 0: zu spät, 1: knapp, 2: reicht
  can(id, left) { const m = trick(this.sport, id).min; return left < m * 0.8 ? 0 : left < m ? 1 : 2; }
  busy(id) { return this.rot?.d.id === id || this.pos?.d.id === id; }
  start(id, left) {
    const d = trick(this.sport, id), k = d.rot ? 'rot' : 'pos'; if (this[k]) { if (this.wish.length < 2 && this[k].p > 0.25) this.wish.push(id); return true; } if (!this.can(id, left)) return false;
    this[k] = { d, p: 1e-4, dur: d.pose === 'grab' && !d.rot ? 0.75 : clamp(left * (d.rot && !d.swing ? 0.62 : 0.8), 0.5, d.dur || 1.25) }; return true;
  }
  // held: Trick, dessen Stickrichtung gehalten wird. Drehungen hängen dann weitere an, der Grab dauert länger
  step(dt, left, held) {
    const go = k => { const a = this[k]; if (!a) return; const d = a.d, rate = Math.min(1 / (0.42 * (d.x || 1)), Math.max(1 / a.dur, (1 - a.p) / Math.max(0.12, left - 0.15))); a.p += rate * dt; if (d.pose === 'grab' && !d.rot && held === d.id && left > 0.45) a.p = Math.min(a.p, 0.6);
      if (a.p >= 1) { this.seq.push(d.id); this[k] = null; if (held === d.id && left > 1 && d.pose !== 'grab' && !d.loop) this.start(d.id, left); } };
    go('rot'); go('pos'); if (this.wish.length && !(trick(this.sport, this.wish[0]).rot ? this.rot : this.pos)) this.start(this.wish.shift(), left);
    const h = this.rot?.d.pass ? this.rot.p : -1; this.hp = h; /* Handlepass: erst lässt die eine Hand los, hinter dem Rücken übernimmt die andere */
    for (const n in this.w) { if (n === 'pass') { this.w.pass = ss(0.26, 0.46, h) * (1 - ss(0.6, 0.8, h)); continue; } const a = this.pos?.d.pose === n ? this.pos : this.rot?.d.pose === n ? this.rot : null; this.w[n] = a ? (n === 'grab' ? Math.min(1, this.w[n] + dt * 7) : bump(a.p)) : Math.max(0, this.w[n] - dt * 6); } this.spin = this.pos?.d.pose === 'shove' ? TAU * ss(0.1, 0.9, this.pos.p) : this.pos?.d.vari ? TAU * ss(0.3, 0.7, this.pos.p) : 0;
  }
  // Drehwinkel um die Achse der laufenden Drehung
  get ang() { const r = this.rot; if (!r) return 0; if (r.d.swing) return r.d.swing * bump(r.p); const a = r.p * TAU; return (r.d.x || 1) * (a - Math.sin(a) * 0.35); }
  // Schraube um die Körperachse
  get dreh() { const r = this.rot; return r?.d.tw ? r.d.tw * TAU * ss(0.1, 0.9, r.p) : 0; }
  get griff() { return (this.pos?.d.gr || this.rot?.d.pose === 'grab' && this.rot.d.gr) || null; }
  // Landet er mitten in der Drehung oder ohne Board unter den Füßen?
  get half() { const r = this.rot, q = this.pos; return !!(r && (r.d.swing ? Math.abs(this.ang) > 0.8 : this.ang > 0.9 && this.ang < (r.d.x || 1) * TAU - 0.9)) || !!(q && (q.d.pose === 'off' || q.d.pose === 'shove') && this.w[q.d.pose] > 0.25); }
  // Was am Ende zählt, n geflogene Kiteloops. Ein Trick mit Loop gilt nur, wenn Kite und Körper beide fertig sind
  fertig(n) {
    const seq = [...this.seq]; for (const id of this.lr) { const d = trick(this.sport, id), i = seq.indexOf(id), solo = !d.rot && !d.pose; if (n >= d.loop && (solo || i >= 0)) { n -= d.loop; if (solo) seq.push(id); } else if (i >= 0) seq.splice(i, 1); }
    return [...seq, ...Array(n).fill('l')];
  }
}
// Name und Punkte einer Landung. Verschiedene Tricks in einem Sprung erhöhen den Faktor
export function rate(sport, seq, plain) {
  const cnt = {}; for (const q of seq) cnt[q] = (cnt[q] || 0) + 1; const ks = Object.keys(cnt), nm = ks.map(q => `${cnt[q] > 1 ? cnt[q] + '× ' : ''}${trick(sport, q).n}`), mul = 1 + 0.5 * Math.max(0, ks.length - 1);
  return { name: nm.length > 1 ? `${nm.slice(0, -1).join(', ')} und ${nm[nm.length - 1]}` : nm[0] || plain, pts: seq.reduce((v, q) => v + trick(sport, q).pts, 0) * mul, mul };
}
