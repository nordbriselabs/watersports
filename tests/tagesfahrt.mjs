// Tagesfahrt ohne Browser: Tag, Aufgaben, Uhr, Rekord und der Text zum Teilen
import { tagVon, Fahrt, DAUER, BONUS, rekord, merke, teiltext } from '../js/tagesfahrt.js';
import { TRICKS } from '../js/tricks.js';
let n = 0, fehler = 0; const ok = (b, t) => { n++; if (!b) { fehler++; console.log('FEHLER', t); } }, gleich = (a, b, t) => ok(JSON.stringify(a) === JSON.stringify(b), `${t}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`);

// Der Tag folgt nur aus dem Datum am Ort des Spielers
gleich(tagVon(new Date(2026, 11, 26, 0, 1)), tagVon(new Date(2026, 11, 26, 23, 59)), 'gleicher Tag'); gleich(tagVon(new Date(2026, 11, 26)).key, '2026-12-26', 'Schlüssel'); gleich(tagVon(new Date(2026, 11, 26)).name, 'Samstag, 26. Dezember', 'Name'); gleich(tagVon(new Date(2027, 0, 3)).key, '2027-01-03', 'Schlüssel mit Nullen');
const WOCHE = ['kite', 'wing', 'kite', 'wind', 'kite', 'sup', 'kite'], reviere = {}, arten = new Set(); let vor = null;
for (let i = 0; i < 400; i++) {
  const d = new Date(2026, 11, 26 + i), t = tagVon(d), A = t.aufgaben, L = TRICKS[t.cfg.sport]; gleich(t.cfg.sport, WOCHE[d.getDay()], `Sportart ${t.key}`); (reviere[t.cfg.sport] ||= new Set()).add(t.cfg.spot);
  ok(A.length === 3 && A[0].art === 'bojen' && new Set(A.map(a => a.art)).size === 3 && A.every(a => a.text && !/undefined|NaN|\./.test(a.text)), `Aufgaben ${t.key}: ${A.map(a => a.text)}`); A.forEach(a => arten.add(`${t.cfg.sport} ${a.art}`));
  const plaetze = t.tricks.filter(id => id !== 'l'); ok(plaetze.length >= 4 && plaetze.length <= 6 && t.tricks.every(id => L.some(x => x.id === id)) && new Set(t.tricks).size === t.tricks.length, `Tricks ${t.key}: ${t.tricks}`); const tr = A.find(a => a.art === 'trick'); ok(!tr || t.tricks.includes(tr.id), `Aufgabe nicht wählbar ${t.key}`); ok((t.cfg.sport === 'kite') === t.tricks.includes('l'), `Loop ${t.key}`);
  gleich([t.cfg.kite, t.cfg.board, t.cfg.size, t.cfg.start, t.cfg.sup, t.cfg.dir], ['freeride', 'twintip', 'passt', 'wasser', 'normal', null], `Material ${t.key}`); ok(!vor || vor.cfg.spot !== t.cfg.spot || vor.cfg.sport !== t.cfg.sport, `zweimal dasselbe ${t.key}`); vor = t;
}
gleich(reviere.kite.size, 6, 'Kiten kommt in alle Reviere'); for (const s of ['wing', 'wind', 'sup']) ok(reviere[s].size >= 3, `${s} nur in ${[...reviere[s]]}`);
{ const t = tagVon(new Date(2026, 11, 26)), a = new Fahrt(t), b = new Fahrt(t), z = f => Array.from({ length: 40 }, () => f.wurf()); const w = z(a); gleich(w, z(b), 'gleicher Kurs'); ok(w.every(x => x >= 0 && x < 1) && new Set(w).size > 35, 'Würfel'); ok(JSON.stringify(z(new Fahrt(tagVon(new Date(2026, 11, 27))))) !== JSON.stringify(w), 'jeder Tag anders'); }

// Aufgaben: jede wird genau einmal gemeldet
const mit = (...aufgaben) => new Fahrt({ key: 'x', saat: 1, tricks: [], aufgaben: aufgaben.map(a => ({ text: a.art, ...a })) }), neu = f => f.neu().map(a => a.art);
{ const f = mit({ art: 'bojen', v: 2 }, { art: 'hoehe', v: 4.5 }, { art: 'trick', id: 'b' }); gleich(neu(f), [], 'am Anfang nichts'); f.boje(); gleich(neu(f), [], 'eine Boje'); f.boje(); gleich(neu(f), ['bojen'], 'zwei Bojen'); f.boje(); gleich(neu(f), [], 'nur einmal'); f.sprung(4.4, []); gleich(neu(f), [], 'zu niedrig'); f.sprung(4.5, ['g', 'b']); gleich(neu(f), ['hoehe', 'trick'], 'Höhe und Trick zugleich'); gleich(f.stand().map(z => z[0]), [true, true, true], 'Stand'); gleich([f.geschafft, f.bojen, f.hoch], [3, 3, 4.5], 'Zahlen'); }
{ const f = mit({ art: 'tempo', v: 45 }, { art: 'spruenge', v: 2 }, { art: 'kombi' }); f.tick(1, 44.9); gleich(neu(f), [], 'zu langsam'); f.tick(1, 45); gleich(neu(f), ['tempo'], 'schnell genug'); f.sprung(0.6, ['b', 'b']); gleich(neu(f), [], 'zweimal derselbe Trick ist keine Kombi, unter 1 m kein Sprung'); f.sprung(2, ['b', 'g']); gleich(neu(f), ['kombi'], 'Kombi'); f.sprung(1, []); gleich(neu(f), ['spruenge'], 'zwei Sprünge'); }
{ const f = mit({ art: 'trick', id: 'pv' }); f.trick('eb'); gleich(neu(f), [], 'anderer Trick'); f.trick('pv'); gleich(neu(f), ['trick'], 'Trick auf dem Wasser'); }
{ const f = mit({ art: 'bojen', v: 4 }); f.boje(); ok(f.kurz()[0][1].includes('1/4'), `Fortschritt im Bild: ${f.kurz()}`); }

// Uhr
{ const f = mit({ art: 'bojen', v: 1 }); const r = []; for (let i = 0; i < 60 * 130; i++) { const m = f.tick(1 / 60, 0, false); if (m) r.push([m, Math.round(i / 60)]); } gleich(r, [['zehn', 110], ['ende', 120]], 'zehn Sekunden vorher und Ende, je einmal'); gleich(DAUER, 120, 'Dauer'); gleich(f.uhr, '0:00', 'Uhr am Ende'); }
{ const f = mit({ art: 'bojen', v: 1 }); gleich(f.uhr, '2:00', 'Uhr am Anfang'); f.tick(55.5, 0, false); gleich(f.uhr, '1:05', 'Uhr'); let i = 0; f.tick(64.4, 0, true); gleich(f.tick(1, 0, true), undefined, 'in der Luft läuft der Sprung zu Ende'); gleich(f.tick(1, 0, false), 'ende', 'Ende nach der Landung'); }
{ const f = mit({ art: 'bojen', v: 1 }); f.tick(120, 0, true); let i = 0; while (f.tick(0.5, 0, true) !== 'ende' && i < 100) i++; ok(i < 30, `hängt in der Luft fest: ${i}`); }

// Tagesrekord, auch mit kaputtem oder gesperrtem Speicher
const speicher = o => { globalThis.localStorage = { getItem: k => o[k] ?? null, setItem: (k, v) => { o[k] = v; } }; return o; }; speicher({});
gleich(rekord('a'), null, 'noch nicht gefahren'); gleich(merke('a', 900, 1), true, 'erster ist Rekord'); gleich(merke('a', 800, 3), false, 'schlechter'); gleich(rekord('a'), { key: 'a', punkte: 900, geschafft: 1, versuche: 2 }, 'bester zählt'); gleich(merke('a', 1000, 2), true, 'besser'); gleich(rekord('b'), null, 'neuer Tag'); gleich(merke('b', 10, 0), true, 'neuer Tag, neuer Rekord'); gleich(rekord('a'), null, 'gestern ist vorbei');
['{', '7', 'null', '[]', '{"key":"k4"}', '{"key":"k5","punkte":"9","geschafft":1,"versuche":1}'].forEach((s, i) => { speicher({ 'luv-tag': s }); gleich(rekord(`k${i}`), null, `kaputt ${s}`); gleich(merke(`k${i}`, 5, 0), true, `kaputt merken ${s}`); });
Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('gesperrt'); } }); gleich(rekord('c'), null, 'gesperrt'); gleich(merke('c', 5, 0), true, 'gesperrt merken'); gleich(merke('c', 4, 0), false, 'gesperrt, aber in dieser Sitzung gemerkt');

// Text zum Teilen
{ const t = tagVon(new Date(2026, 11, 26)), s = teiltext(t, 2340, [[true, 'A'], [false, 'B'], [true, 'C']], 'https://x.de/'); const z = s.split('\n'); ok(z[0].includes('Tagesfahrt') && z[0].includes('26.12.'), z[0]); ok(s.includes('2.340 Punkte') && s.includes('2 von 3'), s); gleich(z.at(-1), 'https://x.de/#tag', 'Link öffnet die Tagesfahrt'); ok(s.includes('[x] A') && s.includes('[ ] B') && !/\p{Extended_Pictographic}/u.test(s), s); }
gleich(BONUS, 500, 'Punkte je Aufgabe');
console.log(fehler ? `${fehler} von ${n} Prüfungen der Tagesfahrt falsch` : `Tagesfahrt: ${n} Prüfungen in Ordnung`); process.exit(fehler ? 1 : 0);
