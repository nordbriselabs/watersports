// Erfahrung, Level, Sterne und Rekorde: welche Tricks und Techniken freigeschaltet sind und welche sechs im Menü in der Luft liegen
import { best, cfg, direkt, kf } from './einstellungen.js';
import { bestanden, heft, pruefung, rang, rangSterne, rangXp, sterne, titel, vergib } from './meister.js';
import { spanne, STUFEN, stufe as nachXp, trick, TRICKS, TURNS, TURNS_D, TURNS_F, TURNS_S, TURNS_W } from './tricks.js';

const KLASSIK = { kite: ['b', 'f', 'g', 'o', 'd', 'bl'], direct: ['b', 'f', 'g', 'v', 'o', 'bl'], kfoil: ['b', 'f', 'g', 'me', 'bg', 'fg'], kfree: ['b', 'f', 'g', 'r', 'sb', 'mb'], wind: ['b', 'f', 't', 's', 'h'], wing: ['b', 'f', 'g', 's', 'r', 'h'] };

// alles: Alle Tricks sind frei, ohne Level. flach(): Hier brechen keine Wellen, tip(Text, s): Hinweis zeigen, save(): Stand speichern
export function fortschritt(lage, { alles, flach, tip, save }) {
  let frei4all = alles, lvNeu = 0, rangNeu = 0, offen = false; // lvNeu, rangNeu: eben erreicht, bis es gemeldet ist. offen: Eben wurde eine Prüfung fällig
  const mein = () => best[cfg.sport] ||= {}, xp = () => mein().xp ??= Math.min(mein().punkte || 0, 28000);
  const freestyle = () => cfg.sport === 'kite' && cfg.board === 'freestyle' && flach();
  const auswahl = () => TRICKS[liste()], liste = () => lage.P?.air > 0 && lage.P.tk ? lage.P.tk.sport /* ein laufender Sprung behält seine Tricks, auch wenn er in die Brandung treibt */ : kf() ? 'kfoil' : direkt() ? 'direct' : freestyle() ? 'kfree' : cfg.sport, wahlK = () => ({ kfoil: 'wahlF', direct: 'wahlD', kfree: 'wahlS' })[liste()] || 'wahl', techniken = () => cfg.sport === 'wing' ? TURNS_W : cfg.sport === 'wind' ? TURNS_S : kf() ? TURNS_F : direkt() ? TURNS_D : TURNS; // Das Directional hat eigene Tricks und Wenden, die Erfahrung zählt fürs Kiten gemeinsam
  const frei = t => !t.lv || (lage.fahrt ? lage.fahrt.tag.tricks.includes(t.id) : frei4all || !!mein().alles || t.lv <= stufe()), nachLevel = id => { const t = trick(liste(), id); tip(`${t.n} gibt es ab Level ${t.lv}`, 1.8); };
  // Level: Die Erfahrung muss reichen, ab Level 5 auch die Prüfung bestanden sein. Wer schon höher war, bevor es Prüfungen gab, behält sein Level (lv entsteht beim ersten Mal aus der Erfahrung)
  const stufe = () => frei4all ? nachXp(xp()) : mein().lv ??= nachXp(xp()), rangJetzt = () => stufe() < STUFEN.length ? 0 : rang(xp(), sterne(mein().sterne));
  const faellig = () => { const l = stufe() + 1; return l <= STUFEN.length && xp() >= STUFEN[l - 1] && !bestanden(cfg.sport, mein().sterne, l) ? l : 0; };
  function steigt(tu) { const a = stufe(), r = rangJetzt(), f = faellig(); tu(); while (stufe() < STUFEN.length && xp() >= STUFEN[stufe()] && !faellig()) mein().lv++; if (stufe() > a) lvNeu = stufe(); if (rangJetzt() > r) rangNeu = rangJetzt(); if (faellig() && faellig() !== f) offen = true; if (stufe() > a || rangJetzt() > r) save(); }
  function lernen(n) { if (!frei4all && lage.mode === 'play') steigt(() => { mein().xp = xp() + n; }); }
  // Sterne für eine Landung, liefert die neuen
  function werten(seq, art) { let neu = []; if (!frei4all && lage.mode === 'play' && seq.length) steigt(() => { neu = vergib(mein().sterne ||= {}, liste(), seq, art); }); return neu; }
  const stern = id => mein().sterne?.[heft(liste())]?.[id] || 0;
  function stand() { // fürs Menü: Level oder Rang und was zum nächsten fehlt
    const l = stufe(), S = sterne(mein().sterne), o = { l, sterne: S, rang: 0, titel: '', pruefung: null }; if (l < STUFEN.length) { const s = spanne(xp()), f = xp() >= STUFEN[l]; return { ...o, teil: f ? 1 : s.l < l ? 0 : s.teil, rest: f ? 0 : Math.ceil(STUFEN[l] - xp()), pruefung: bestanden(cfg.sport, mein().sterne, l + 1) ? null : pruefung(liste(), l + 1) }; }
    const r = rangJetzt(), v = r ? rangXp(r) : STUFEN.at(-1), z = rangXp(r + 1); return { ...o, rang: r, titel: titel(r), teil: Math.min(1, Math.max(0, (xp() - v) / (z - v))), rest: Math.max(0, Math.ceil(z - xp())), fehlt: Math.max(0, rangSterne(r + 1) - S) };
  }
  const sprungLevel = () => lage.fahrt ? 6 : stufe(); // so hoch springt er. In der Tagesfahrt haben alle dasselbe Können
  // Sechs Plätze passen ins Menü in der Luft. Ohne eigene Wahl im Trickbuch: die zwei neuesten Tricks, dazu die Klassiker. Der einfache Kiteloop hat seinen eigenen Knopf
  function slots() {
    if (lage.fahrt) return lage.fahrt.tag.tricks.filter(id => id !== 'l').map(id => trick(liste(), id)); // in der Tagesfahrt für alle dieselben
    const A = auswahl(), K = KLASSIK[liste()].map(id => trick(liste(), id)).filter(t => A.includes(t)), F = A.filter(t => frei(t) && t.id !== 'l'), own = (mein()[wahlK()] || []).map(id => trick(liste(), id)).filter(t => t && frei(t) && A.includes(t)); if (own.length) return own; if (frei4all) return K;
    return [...new Set([...F.slice(-2), ...K.filter(frei), ...F.reverse()])].slice(0, 6).sort((a, b) => A.indexOf(a) - A.indexOf(b));
  }
  /* Stick: links rückwärts, rechts vorwärts drehen, hoch greifen, runter der Rest */
  const amStick = (L = slots()) => { if (L.some(t => t.key)) { const o = Object.fromEntries(L.filter(t => t.key).map(t => [t.key, t])), R = L.filter(t => !t.key), nimm = f => { const i = R.findIndex(f); return i < 0 ? undefined : R.splice(i, 1)[0]; }; if (!frei4all || lage.fahrt) { o.L ||= nimm(t => t.rot?.[1] < 0); o.R ||= nimm(t => t.rot?.[1] > 0); o.U ||= nimm(t => !t.rot); o.D ||= nimm(() => true); } return o; } const l = L.find(t => t.rot?.[1] < 0), r = L.find(t => t.rot?.[1] > 0), u = L.find(t => t.pose === 'grab' && !t.rot); return { L: l, R: r, U: u, D: L.find(t => t !== l && t !== r && t !== u && (t.pose || t.rot)) }; };
  const rec = (k, v) => { if (lage.fahrt && k === 'punkte') return; /* zwei Minuten mit Aufgaben sind mit freiem Fahren nicht vergleichbar */ const b = best[cfg.sport] ||= {}; if (v > (b[k] || 0)) { b[k] = v; return true; } };
  return { mein, xp, stufe, stand, stern, werten, freestyle, liste, wahlK, techniken, frei, nachLevel, lernen, sprungLevel, auswahl, slots, amStick, rec, get alles() { return frei4all; }, set alles(v) { frei4all = v; }, get neu() { return lvNeu; }, set neu(v) { lvNeu = v; }, get neuRang() { return rangNeu; }, set neuRang(v) { rangNeu = v; }, get offen() { return offen; }, set offen(v) { offen = v; } };
}
