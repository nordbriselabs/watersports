// Tastenleiste am PC: welche Tasten es in dieser Lage gibt. Ein Eintrag ist [Tasten, Wirkung, geht gerade]
const LENKEN = [['A', 'D'], 'Lenken', true];
export function belegung(z) {
  const L = lage(z); if (z.welle && !z.start && !z.land) L.push([['R'], z.welle === 'Welle' ? 'Welle abreiten' : 'Von der Welle', z.r]); return L; // nur an der Brandung
}
function lage(z) {
  if (z.start) return [[['Leertaste'], z.act, true], [['Enter'], 'Überspringen', z.weg]];
  if (z.land) return [[['Leertaste'], 'Ins Wasser', true]];
  const kraft = [['E'], z.kraft, z.e], q = [['Q'], z.seite, z.q], laden = [['Leertaste'], 'Halten, bei Grün los: Springen', true];
  if (z.sport === 'kite') return [LENKEN, laden, kraft, [['F'], 'Loop', z.f], q];
  if (z.sport === 'wing') return [LENKEN, [['W', 'S'], 'Gewicht vor: Foil sinkt, zurück: steigt', true], laden, kraft, q];
  return [LENKEN, [['W', 'S'], 'Mehr, weniger Zug', true], laden, q];
}
const IMMER = [[['C'], 'Kamera', true], [['Esc'], 'Menü', true], [['H'], 'Leiste aus', true]];
export function zeichne(el, z) { // baut nur neu, wenn sich etwas ändert
  const L = [...belegung(z), ...IMMER], s = JSON.stringify(L); if (el.dataset.s === s) return; el.dataset.s = s;
  el.replaceChildren(...L.map(([t, n, an]) => { const d = document.createElement('span'); d.className = an ? '' : 'aus'; d.append(...t.map(k => { const b = document.createElement('kbd'); b.textContent = k; return b; }), n); return d; }));
}
