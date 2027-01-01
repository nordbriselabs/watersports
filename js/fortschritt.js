// Erfahrung, Level und Rekorde: welche Tricks und Techniken freigeschaltet sind und welche sechs im Menü in der Luft liegen
import { txt } from './sprache.js';
import { best, cfg, direkt, kf } from './einstellungen.js';
import { stufe, trick, TRICKS, TURNS, TURNS_D, TURNS_F, TURNS_S, TURNS_W } from './tricks.js';

const KLASSIK = { kite: ['b', 'f', 'g', 'o', 'd', 'bl'], direct: ['b', 'f', 'g', 'v', 'o', 'bl'], kfoil: ['b', 'f', 'g', 'me', 'bg', 'fg'], kfree: ['b', 'f', 'g', 'r', 'sb', 'mb'], wind: ['b', 'f', 't', 's', 'h'], wing: ['b', 'f', 'g', 's', 'r', 'h'] };

// alles: Alle Tricks sind frei, ohne Level. flach(): Hier brechen keine Wellen, tip(Text, s): Hinweis zeigen, save(): Stand speichern
export function fortschritt(lage, { alles, flach, tip, save }) {
  let frei4all = alles, lvNeu = 0; // lvNeu: eben erreichtes Level, bis es gemeldet ist
  const mein = () => best[cfg.sport] ||= {}, xp = () => mein().xp ??= Math.min(mein().punkte || 0, 28000);
  const freestyle = () => cfg.sport === 'kite' && cfg.board === 'freestyle' && flach();
  const auswahl = () => TRICKS[liste()], liste = () => lage.P?.air > 0 && lage.P.tk ? lage.P.tk.sport /* ein laufender Sprung behält seine Tricks, auch wenn er in die Brandung treibt */ : kf() ? 'kfoil' : direkt() ? 'direct' : freestyle() ? 'kfree' : cfg.sport, wahlK = () => ({ kfoil: 'wahlF', direct: 'wahlD', kfree: 'wahlS' })[liste()] || 'wahl', techniken = () => cfg.sport === 'wing' ? TURNS_W : cfg.sport === 'wind' ? TURNS_S : kf() ? TURNS_F : direkt() ? TURNS_D : TURNS; // Das Directional hat eigene Tricks und Wenden, die Erfahrung zählt fürs Kiten gemeinsam
  const frei = t => !t.lv || (lage.fahrt ? lage.fahrt.tag.tricks.includes(t.id) : frei4all || !!mein().alles || t.lv <= stufe(xp())), nachLevel = id => { const t = trick(liste(), id); tip(txt`${t.n} gibt es ab Level ${t.lv}`, 1.8); };
  function lernen(n) { if (frei4all || lage.mode !== 'play') return; const a = stufe(xp()); mein().xp += n; if (stufe(xp()) > a) { lvNeu = a + 1; save(); } }
  const sprungLevel = () => lage.fahrt ? 6 : stufe(xp()); // so hoch springt er. In der Tagesfahrt haben alle dasselbe Können
  // Sechs Plätze passen ins Menü in der Luft. Ohne eigene Wahl im Trickbuch: die zwei neuesten Tricks, dazu die Klassiker. Der einfache Kiteloop hat seinen eigenen Knopf
  function slots() {
    if (lage.fahrt) return lage.fahrt.tag.tricks.filter(id => id !== 'l').map(id => trick(liste(), id)); // in der Tagesfahrt für alle dieselben
    const A = auswahl(), K = KLASSIK[liste()].map(id => trick(liste(), id)).filter(t => A.includes(t)), F = A.filter(t => frei(t) && t.id !== 'l'), own = (mein()[wahlK()] || []).map(id => trick(liste(), id)).filter(t => t && frei(t) && A.includes(t)); if (own.length) return own; if (frei4all) return K;
    return [...new Set([...F.slice(-2), ...K.filter(frei), ...F.reverse()])].slice(0, 6).sort((a, b) => A.indexOf(a) - A.indexOf(b));
  }
  /* Stick: links rückwärts, rechts vorwärts drehen, hoch greifen, runter der Rest */
  const amStick = (L = slots()) => { if (L.some(t => t.key)) { const o = Object.fromEntries(L.filter(t => t.key).map(t => [t.key, t])), R = L.filter(t => !t.key), nimm = f => { const i = R.findIndex(f); return i < 0 ? undefined : R.splice(i, 1)[0]; }; if (!frei4all || lage.fahrt) { o.L ||= nimm(t => t.rot?.[1] < 0); o.R ||= nimm(t => t.rot?.[1] > 0); o.U ||= nimm(t => !t.rot); o.D ||= nimm(() => true); } return o; } const l = L.find(t => t.rot?.[1] < 0), r = L.find(t => t.rot?.[1] > 0), u = L.find(t => t.pose === 'grab' && !t.rot); return { L: l, R: r, U: u, D: L.find(t => t !== l && t !== r && t !== u && (t.pose || t.rot)) }; };
  const rec = (k, v) => { if (lage.fahrt && k === 'punkte') return; /* zwei Minuten mit Aufgaben sind mit freiem Fahren nicht vergleichbar */ const b = best[cfg.sport] ||= {}; if (v > (b[k] || 0)) { b[k] = v; return true; } };
  return { mein, xp, freestyle, liste, wahlK, techniken, frei, nachLevel, lernen, sprungLevel, auswahl, slots, amStick, rec, get alles() { return frei4all; }, set alles(v) { frei4all = v; }, get neu() { return lvNeu; }, set neu(v) { lvNeu = v; } };
}
