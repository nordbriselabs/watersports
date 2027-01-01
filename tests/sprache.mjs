// Prüft ohne Browser, ob jeder Text im Spiel eine englische Übersetzung hat und beide Fassungen dieselben Werte einsetzen. Starten: node tests/sprache.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { ENGLISCH } from '../js/englisch.js';
import { TRICKS, TURNS, TURNS_D, TURNS_S, TURNS_W } from '../js/tricks.js';

const JS = new URL('../js/', import.meta.url), texte = new Map(), merke = (t, wo) => texte.set(t, wo), roh = s => Function(`return '${s}'`)();
// Text einer Vorlage ab dem Zeichen hinter dem `, eingesetzte Werte als {0}, {1} …
function vorlage(s, i) {
  let t = '', n = 0; while (s[i] !== '`') {
    if (s[i] === '\\') { t += s.slice(i, i += 2); continue; } if (s[i] !== '$' || s[i + 1] !== '{') { t += s[i++]; continue; }
    t += `{${n++}}`; i = ende(s, i + 2);
  } return [t, i + 1];
}
function ende(s, i) { // hinter die Klammer, die einen eingesetzten Wert schließt
  for (let tief = 1; ;) { const c = s[i++]; if (c === '{') tief++; else if (c === '}' && !--tief) return i; else if (c === '`') i = vorlage(s, i)[1]; else if (c === "'") { while (s[i] !== "'") i += s[i] === '\\' ? 2 : 1; i++; } }
}
for (const f of readdirSync(JS).filter(f => f.endsWith('.js') && f !== 'englisch.js' && f !== 'sprache.js')) {
  const s = readFileSync(new URL(f, JS), 'utf8'); for (const m of s.matchAll(/\btxt\('((?:[^'\\]|\\.)*)'\)/g)) merke(roh(m[1]), f); for (const m of s.matchAll(/\btxt`/g)) merke(vorlage(s, m.index + 4)[0], f);
}
for (const m of readFileSync(new URL('neu.js', JS), 'utf8').matchAll(/^ +\{ nr: \d+, was: \[(.*)\] \},?$/gm)) for (const t of m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)) merke(roh(t[1]), 'neu.js');
for (const t of [...Object.values(TRICKS), TURNS, TURNS_D, TURNS_S, TURNS_W].flat()) { merke(t.t, 'tricks.js'); if (/[äöüß]|halse|wende|ausgehakt/i.test(t.n)) merke(t.n, 'tricks.js'); }

const werte = t => [...new Set(t.match(/\{\d+\}/g))].sort().join(), fehler = [];
for (const [t, f] of texte) if (!Object.hasOwn(ENGLISCH, t)) fehler.push(`${f}: ohne Übersetzung: ${t}`);
for (const [d, e] of Object.entries(ENGLISCH)) { if (werte(d) !== werte(e)) fehler.push(`andere Werte: ${d} → ${e}`); if (/[äöüß„]/.test(e.replace(/Königshafen/g, ''))) fehler.push(`noch deutsch: ${e}`); }
console.log(fehler.length ? fehler.join('\n') : `Sprache: ${texte.size} Texte übersetzt`); process.exit(fehler.length ? 1 : 0);
