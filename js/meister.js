// Tricks meistern: Sterne je Trick, Prüfungen für den Aufstieg, Ränge nach Level 12, Serie und Abnutzung. Rechnet ohne Browser
import { STUFEN, TRICKS } from './tricks.js';

export const STERN = { gelandet: 1, perfekt: 2, kombi: 4 };
export const STERNE = [[1, 'gelandet'], [2, 'perfekt gelandet'], [4, 'in einer Kombi']];
const LISTEN = { kite: ['kite', 'direct', 'kfree'], wind: ['wind'], wing: ['wing'] };
export const heft = liste => liste === 'kfoil' ? 'direct' : liste; // Das Foilboard fliegt die Tricks des Waveboards und teilt sich die Sterne mit ihm
const zahl = b => STERNE.filter(([s]) => b & s).length;
// Trägt die Sterne einer Landung ein und liefert, was neu ist: [[Trick, neue Sterne], …]
export function vergib(S, liste, seq, art = '') {
  const L = S[heft(liste)] ||= {}, ids = [...new Set(seq)], b = STERN.gelandet | (art === 'perfekt' ? STERN.perfekt : 0) | (ids.length > 1 ? STERN.kombi : 0);
  return ids.map(id => { const neu = b & ~(L[id] || 0); if (neu) L[id] = (L[id] || 0) | b; return [id, neu]; }).filter(([, neu]) => neu);
}
export const sterne = S => Object.values(S || {}).flatMap(Object.values).reduce((n, b) => n + zahl(b), 0);

// Prüfung für ein Level: ein Stern bei einem beliebigen Trick des Levels davor. Es zählt jedes Board der Sportart
export const AB = 5; // darunter reicht die Erfahrung
const oder = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} oder ${a.at(-1)}` : a[0];
export function pruefung(liste, lv) {
  if (lv < AB || lv > STUFEN.length) return null; const T = TRICKS[heft(liste)].filter(t => t.lv === lv - 1), stern = lv % 2 ? STERN.perfekt : STERN.kombi, n = oder(T.map(t => t.n));
  return { lv, stern, ids: T.map(t => t.id), text: stern === STERN.perfekt ? `${n} perfekt landen` : `${n} mit einem zweiten Trick im selben Sprung` };
}
export const bestanden = (sport, S, lv) => lv < AB || LISTEN[sport].some(l => { const p = pruefung(l, lv); return p?.ids.some(id => (S?.[l]?.[id] || 0) & p.stern); });

// Ränge nach Level 12, offen nach oben. Die Sterne reichen in jeder Sportart
export const rangXp = r => STUFEN.at(-1) + 30000 * r * (r + 1), rangSterne = r => Math.min(75, 30 + 4 * r);
export function rang(xp, n) { let r = 0; while (xp >= rangXp(r + 1) && n >= rangSterne(r + 1)) r++; return r; }
export const titel = r => r > 9 ? 'Legende' : r > 4 ? 'Meister' : r > 0 ? 'Könner' : '';

// Serie: Landungen mit Tricks, die in ihr noch fehlen, ohne Sturz dazwischen. Der Faktor gilt nur für Punkte
export class Serie {
  constructor() { this.leer(); }
  leer() { this.n = this.summe = 0; this.da = new Set(); }
  get faktor() { return Math.min(3, 1 + 0.25 * Math.max(0, this.n - 1)); }
  // liefert den Faktor für diese Landung
  landung(seq, pts, art) {
    if (!seq.length) return 1; if (art === 'wackelt' || seq.every(id => this.da.has(id))) return this.faktor;
    this.n++; for (const id of seq) this.da.add(id); this.summe += Math.round(pts * this.faktor); return this.faktor;
  }
  ende() { const { n, summe } = this; this.leer(); return { n, summe }; }
}

// Derselbe Sprung bringt bei jeder Wiederholung weniger und erholt sich, wenn er andere zeigt
export class Abnutzung {
  constructor() { this.letzte = []; }
  zeig(seq, lv) {
    if (!seq.length) return 1; const q = [...seq].sort().join(), L = this.letzte, n = L.filter(x => x === q).length, w = lv < AB ? (L.at(-1) === q ? 0.5 : 1) : [1, 0.7, 0.5, 0.3][Math.min(3, n)];
    L.push(q); if (L.length > 5) L.shift(); return w;
  }
}
