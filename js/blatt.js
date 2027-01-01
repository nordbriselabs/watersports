// Blatt über dem angehaltenen Spiel: Pause und Ergebnis der Tagesfahrt. Im Menü zeigt es die Anleitung zum Installieren
import { txt } from './sprache.js';
const $ = i => document.getElementById(i), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const HAKEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.6"/><path d="M5.8 10.4l3 3 5.4-6.4"/></svg>';
let beiEsc = null;
$('blatt').addEventListener('keydown', e => { if (e.repeat && /^(Space|Enter|NumpadEnter)$/.test(e.code)) e.preventDefault(); }); // noch vom Sprung gehalten, das soll keinen Knopf drücken

// Aufgaben als Liste, abgehakt oder offen. Auch das Menü nutzt sie
export function aufgabenListe(zeilen) {
  const u = el('ul', 'aufg'); u.append(...zeilen.map(([ok, text]) => { const l = el('li', ok ? 'ok' : ''); l.innerHTML = HAKEN; l.append(el('span', '', text)); if (ok) l.setAttribute('aria-label', txt`${text}, geschafft`); return l; })); return u;
}
// knoepfe: [Text, Wirkung], der erste ist der wichtigste und bekommt den Fokus. Die Wirkung schließt das Blatt selbst
// sperre: so viele Millisekunden zählt kein Druck, damit der letzte Tipp aus der Fahrt nichts auslöst
// schritte: nummerierte Anleitung
export function zeigeBlatt({ titel, gross = '', unter = '', zeilen = [], schritte = [], knoepfe, esc, sperre = 0 }) {
  const ab = performance.now() + sperre, reif = f => (...a) => { if (performance.now() >= ab) f(...a); };
  const h = el('h1', '', titel), k = el('div', 'knoepfe'), b = knoepfe.map(([t, f], i) => { const e = el('button', i ? 'neben' : 'go', t); e.onclick = reif(() => f(e)); return e; }); h.id = 'bt'; k.append(...b); const s = el('ol'); s.append(...schritte.map(t => el('li', '', t)));
  $('blatt').firstElementChild.replaceChildren(h, ...(gross ? [el('p', 'gross', gross)] : []), ...(unter ? [el('p', 'unter', unter)] : []), ...(zeilen.length ? [aufgabenListe(zeilen)] : []), ...(schritte.length ? [s] : []), k); beiEsc = reif(esc); $('blatt').hidden = false; $('blatt').scrollTop = 0; b[0].focus({ preventScroll: true });
}
export function zeigeText(text) { // zum Kopieren von Hand
  const t = el('textarea', 'text'); t.readOnly = true; t.value = text; t.rows = text.split('\n').length; t.setAttribute('aria-label', txt('Text zum Kopieren')); $('blatt').querySelector('.text')?.remove(); $('blatt').querySelector('.knoepfe').before(t); t.focus(); t.select();
}
export function schliesse() { $('blatt').hidden = true; beiEsc = null; }
export const escape = () => beiEsc?.();
