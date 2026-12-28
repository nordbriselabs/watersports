// Sterne, Prüfungen, Ränge, Serie und Abnutzung ohne Browser. Spielstände prüft --teil meistern in play.py
import { STERN, vergib, sterne, pruefung, bestanden, rang, rangXp, rangSterne, Serie, Abnutzung } from '../js/meister.js';
import { TRICKS, STUFEN } from '../js/tricks.js';
let n = 0, fehler = 0; const ok = (b, t) => { n++; if (!b) { fehler++; console.log('FEHLER', t); } }, gleich = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), `${t}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);

// Sterne: jeder einmal, Foilboard und Waveboard teilen sich das Buch
{ const s = {}; gleich(vergib(s, 'kite', ['b'], 'sauber'), [['b', 1]], 'gelandet'); gleich(vergib(s, 'kite', ['b', 'b'], 'perfekt'), [['b', 2]], 'perfekt, zweimal derselbe ist keine Kombi'); gleich(vergib(s, 'kite', ['b', 'g'], 'wackelt'), [['b', 4], ['g', 5]], 'Kombi'); gleich(vergib(s, 'kite', ['b', 'g'], 'sauber'), [], 'nichts doppelt'); gleich(sterne(s), 5, 'Summe'); vergib(s, 'kfoil', ['g']); gleich(s.direct, { g: 1 }, 'Foilboard zählt im Buch ohne Schlaufen'); gleich(sterne(undefined), 0, 'ohne Sterne'); }

// Prüfungen: ab Level 5, abwechselnd perfekt und Kombi, in jeder Liste machbar
gleich([1, 2, 3, 4].map(l => pruefung('kite', l)), [null, null, null, null], 'bis Level 4 keine');
for (const L of Object.keys(TRICKS)) for (let l = 5; l <= 12; l++) { const p = pruefung(L, l); ok(p.ids.length > 0 && p.stern === (l % 2 ? STERN.perfekt : STERN.kombi) && !/undefined/.test(p.text), `Prüfung ${L} ${l}: ${p?.text}`); }
ok(!bestanden('kite', {}, 5) && bestanden('kite', {}, 4), 'offen'); ok(bestanden('kite', { kite: { l: 2 } }, 5), 'Kiteloop perfekt'); ok(!bestanden('kite', { kite: { l: 5 } }, 5), 'gelandet und Kombi reichen nicht'); ok(bestanden('kite', { kfree: { r: 2 } }, 5), 'auf anderem Board bestanden'); ok(!bestanden('wind', { kite: { l: 2 } }, 5), 'andere Sportart'); ok(!bestanden('kite', { kite: { b: 7 } }, 5), 'zu leichter Trick');

// Ränge
gleich(rang(1e9, 29), 0, 'ohne Sterne kein Rang'); gleich(rang(STUFEN.at(-1), 200), 0, 'erst weiter fahren'); gleich(rang(rangXp(1), rangSterne(1)), 1, 'Rang 1'); gleich(rang(rangXp(20), 75), 20, 'Sterne sind nie das Ende'); for (const L of ['wind', 'wing']) ok(TRICKS[L].length * 3 >= rangSterne(99), `${L} hat genug Sterne`);

// Serie: nur neue Tricks, höchstens ×3
{ const s = new Serie(); gleich(s.landung(['b'], 100, 'sauber'), 1, 'erster'); gleich(s.landung(['b'], 100, 'sauber'), 1, 'Wiederholung'); gleich([s.n, s.summe], [1, 100], 'zählt nicht mit'); gleich(s.landung(['f'], 100, 'perfekt'), 1.25, 'zweiter'); gleich(s.landung(['g'], 100, 'wackelt'), 1.25, 'wacklig'); gleich([s.n, s.summe], [2, 225], 'wacklig zählt nicht mit'); gleich(s.landung([], 100), 1, 'ohne Trick'); for (const id of 'acdehijkl') s.landung([id], 100, 'sauber'); gleich(s.faktor, 3, 'Deckel'); gleich(s.landung(['z', 'b'], 100, 'sauber'), 3, 'Kombi mit einem neuen'); const e = s.ende(); ok(e.n === 12 && e.summe > 1000, 'Ergebnis'); gleich([s.n, s.summe, s.faktor], [0, 0, 1], 'danach leer'); }

// Abnutzung
{ const a = new Abnutzung(); gleich([1, 2, 3, 4, 5].map(() => a.zeig(['b'], 5)), [1, 0.7, 0.5, 0.3, 0.3], 'immer derselbe'); ['f', 'g', 'o', 'd', 'tg'].forEach(x => a.zeig([x], 5)); gleich(a.zeig(['b'], 5), 1, 'erholt'); gleich(a.zeig([], 5), 1, 'ohne Trick'); }
{ const a = new Abnutzung(); gleich([1, 2, 3].map(() => a.zeig(['b'], 4)), [1, 0.5, 0.5], 'bis Level 4 wie bisher'); a.zeig(['g'], 4); gleich(a.zeig(['b'], 4), 1, 'abwechseln'); gleich(new Abnutzung().zeig(['g', 'b'], 9), 1, 'Kombi'); }

console.log(fehler ? `${fehler} von ${n} Prüfungen falsch` : `Meistern: ${n} Prüfungen in Ordnung`); process.exit(fehler ? 1 : 0);
