// Deutsch oder Englisch. Im Code steht überall der deutsche Text, js/englisch.js hält dazu die Übersetzung. Was dort fehlt, bleibt deutsch.
// txt('Weiter') übersetzt einen festen Text, txt`Noch ${n} Sekunden` einen mit Werten. Im Wörterbuch heißen die Werte der Reihe nach {0}, {1} …
// Die Sprache steht beim Laden fest, ein Wechsel lädt die Seite neu. Ohne Browser (Tests in Node) gilt Deutsch
import { ENGLISCH } from './englisch.js';

const MERKE = 'luv-sprache', hier = typeof document !== 'undefined';
function wahl() {
  if (!hier) return 'de'; try { const s = localStorage.getItem(MERKE); if (s === 'de' || s === 'en') return s; } catch { } // gesperrter Speicher
  return /^de\b/i.test(navigator.language || 'de') ? 'de' : 'en';
}
export const EN = wahl() === 'en', LOKAL = EN ? 'en-US' : 'de-DE';

const schluessel = new WeakMap(); // je Textstelle einmal zusammengesetzt, das HUD fragt ständig
const key = t => { let k = schluessel.get(t); if (!k) schluessel.set(t, k = t.reduce((a, s, i) => `${a}{${i - 1}}${s}`)); return k; };
const fuelle = (s, w) => s.replace(/\{(\d+)\}/g, (_, i) => w[i]);
export function txt(t, ...w) {
  if (typeof t === 'string') return EN ? ENGLISCH[t] ?? t : t;
  const k = key(t); return fuelle(EN ? ENGLISCH[k] ?? k : k, w);
}
export const dezimal = v => EN ? String(v) : String(v).replace('.', ','); // 4.5 oder 4,5

// Umschalten im Menü: speichern und neu laden, dabei ohne Intro. Darf der Browser nichts speichern, bleibt der Knopf weg
export const merkbar = (() => { try { localStorage.getItem(MERKE); return hier; } catch { return false; } })();
export function wechsle() { try { localStorage.setItem(MERKE, EN ? 'de' : 'en'); sessionStorage.setItem(MERKE, 'gewechselt'); } catch { } location.reload(); }
export function gewechselt() { try { const g = sessionStorage.getItem(MERKE); sessionStorage.removeItem(MERKE); return !!g; } catch { return false; } }

// Feste Texte in index.html
if (EN) {
  document.documentElement.lang = 'en'; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3) { const s = n.data.trim(); if (ENGLISCH[s]) n.data = ENGLISCH[s]; } else { const a = n.getAttribute('aria-label'); if (a) n.setAttribute('aria-label', txt(a)); }
  const l = document.getElementById('wl'); l.textContent = 'Deutsch'; l.lang = 'de';
}
