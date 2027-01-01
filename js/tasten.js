// Tastenleiste am PC: welche Tasten es in dieser Lage gibt. Ein Eintrag ist [Tasten, Wirkung, geht gerade]
import { txt } from './sprache.js';
const LENKEN = [['A', 'D'], txt('Lenken'), true];
export function belegung(z) {
  if (z.start) return [[[txt('Leertaste')], z.act, true], [['Enter'], txt('Überspringen'), z.weg]];
  if (z.land) return [[[txt('Leertaste')], txt('Ins Wasser'), true]];
  const kraft = [['E'], z.kraft, z.e], q = [['Q'], z.seite, z.q], laden = [[txt('Leertaste')], txt('Halten, bei Grün los: Springen'), true];
  if (z.sport === 'kite') return [LENKEN, laden, kraft, [['F'], 'Loop', z.f], q];
  if (z.sport === 'wing') return [LENKEN, [['W', 'S'], txt('Gewicht vor: Foil sinkt, zurück: steigt'), true], laden, kraft, q];
  return [LENKEN, [['W', 'S'], txt('Mehr, weniger Zug'), true], laden, q];
}
const IMMER = [[['C'], txt('Kamera'), true], [['Esc'], txt('Menü'), true], [['H'], txt('Leiste aus'), true]];
export function zeichne(el, z) { // baut nur neu, wenn sich etwas ändert
  const L = [...belegung(z), ...IMMER], s = JSON.stringify(L); if (el.dataset.s === s) return; el.dataset.s = s;
  el.replaceChildren(...L.map(([t, n, an]) => { const d = document.createElement('span'); d.className = an ? '' : 'aus'; d.append(...t.map(k => { const b = document.createElement('kbd'); b.textContent = k; return b; }), n); return d; }));
}
