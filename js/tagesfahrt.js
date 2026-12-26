// Tagesfahrt: zwei Minuten, an einem Tag für alle gleich. Sportart, Revier, Wind, Wetter, Bojenkurs, Aufgaben und Tricks folgen allein aus dem Datum,
// deshalb braucht es keinen Server. Diese Datei kennt weder Bild noch Physik, js/game.js meldet Bojen, Landungen, Tricks und Zeit (tests/tagesfahrt.mjs)
import { TRICKS, trick } from './tricks.js';
export const DAUER = 120, BONUS = 500, NACHSPIEL = 10; // Sekunden, Punkte je Aufgabe, so lange darf ein Sprung nach Ablauf noch dauern
const WOCHE = ['kite', 'wing', 'kite', 'wind', 'kite', 'sup', 'kite']; // ab Sonntag. Kitefun ist ein Kiteverein. Surfen fehlt, dort gibt es keine Bojen
// Je Revier: Wind, Bojen, Sprunghöhe (m) und Tempo (km/h), die ein sicherer Fahrer dort in zwei Minuten schafft. Gemessen mit tests/play.py --teil tagesfahrt2
const ORTE = {
  kite: [['brouwersdam', 18, 5, 4.5, 45], ['lauterbourg', 18, 5, 2.5, 40], ['gold', 25, 5, 5, 50], ['epplesee', 25, 5, 3, 45], ['ellenbogen', 18, 5, 4.5, 45], ['reschensee', 18, 5, 3.5, 40]],
  wing: [['epplesee', 25, 4, 1.5, 35], ['brouwersdam', 18, 4, 1.3, 35], ['gold', 25, 4, 2, 38], ['lauterbourg', 25, 4, 1.5, 35]],
  wind: [['gold', 25, 5, 1.5, 45], ['brouwersdam', 25, 5, 1.5, 42], ['ellenbogen', 25, 5, 1.5, 45], ['reschensee', 25, 5, 1.2, 38]],
  sup: [['lauterbourg', 12, 4, 0, 11], ['gold', 12, 4, 0, 11], ['reschensee', 12, 4, 0, 11], ['epplesee', 12, 4, 0, 11], ['ellenbogen', 12, 4, 0, 11]],
};
export const ZIELE = c => { const [, , bojen, hoehe, tempo] = ORTE[c.sport].find(o => o[0] === c.spot); return { bojen, hoehe, tempo }; }; // für den Test
// Trickleiste des Tages und daraus oder dazu die Tricks, die als Aufgabe kommen. Auf dem SUP gehen nur Tricks auf dem Wasser
const LEISTE = { kite: ['g', 'b', 'f', 'o', 'd', 'bl'], wing: ['h', 'g', 's', 'r', 'b', 'f'], wind: ['h', 't', 's', 'f', 'b'], sup: ['pv', 'pw', 'eb', 'ht', 'k3'] };
const GEFRAGT = { kite: ['g', 'b', 'f', 'o', 'l', 'bg', 'tg'], wing: ['h', 'g', 's', 'of', 'tg'], wind: ['h', 'of', 't', 's'], sup: ['pv', 'pw', 'eb', 'ht'] };
const DAZU = { kite: ['hoehe', 'tempo', 'spruenge', 'tricks'], wing: ['hoehe', 'tempo', 'spruenge', 'tricks'], wind: ['hoehe', 'tempo', 'spruenge', 'tricks'], sup: ['tempo', 'tricks'] };
const WETTER = ['tag', 'tag', 'tag', 'abend', 'abend', 'grau', 'regen'];
const zahl = v => v.toLocaleString('de-DE');

// Zufall mit fester Saat: gleiche Saat, gleiche Folge (mulberry32)
const wuerfel = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function tagVon(d = new Date()) {
  const [y, m, t] = [d.getFullYear(), d.getMonth() + 1, d.getDate()], z = n => String(n).padStart(2, '0'), saat = y * 10000 + m * 100 + t, w = wuerfel(saat), aus = a => a[Math.floor(w() * a.length)];
  const nr = Math.round(Date.UTC(y, m - 1, t) / 864e5), tag = d.getDay(), woche = (nr - tag + 4) / 7, sport = WOCHE[tag], je = WOCHE.filter(s => s === sport).length, folge = woche * je + WOCHE.slice(0, tag).filter(s => s === sport).length; // jede Sportart geht ihre Reviere der Reihe nach durch
  const [spot, wind, bojen, hoehe, tempo] = ORTE[sport][folge % ORTE[sport].length], art = aus(DAZU[sport]), id = aus(GEFRAGT[sport]), kombi = sport === 'kite' && w() < 0.2, name = trick(sport, id).n;
  const DAZUTEXT = { hoehe: [hoehe, `${zahl(hoehe)} m hoch springen`, `${zahl(hoehe)} m hoch`], tempo: [tempo, `${tempo} km/h fahren`, `${tempo} km/h`], spruenge: [3, '3 Sprünge über 1 m landen', 'Sprünge'], tricks: [3, '3 verschiedene Tricks zeigen', 'Tricks'] }[art];
  return {
    key: `${y}-${z(m)}-${z(t)}`, name: d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), kurz: `${t}.${m}.`, saat, cfg: { sport, spot, wind, dir: null, light: aus(WETTER), size: 'passt', start: 'wasser', sup: 'normal', kite: 'freeride', board: 'twintip' },
    aufgaben: [{ art: 'bojen', v: bojen, text: `${bojen} Bojen anfahren`, kurz: 'Bojen' }, { art, v: DAZUTEXT[0], text: DAZUTEXT[1], kurz: DAZUTEXT[2] }, kombi ? { art: 'kombi', text: 'Zwei Tricks in einem Sprung', kurz: 'Zwei Tricks' } : { art: 'trick', id, text: `„${name}“ ${id === 'l' ? 'im Sprung fliegen' : sport === 'sup' ? 'zeigen' : 'landen'}`, kurz: name }],
    tricks: [...[...new Set([...(kombi || id === 'l' ? [] : [id]), ...LEISTE[sport]])].slice(0, 6), ...(sport === 'kite' ? ['l'] : [])],
  };
}

// Eine Fahrt: Uhr, Zähler und welche Aufgaben geschafft sind
export class Fahrt {
  constructor(tag) { this.tag = tag; this.rest = DAUER; this.bojen = this.hoch = this.tempo = this.spruenge = 0; this.arten = new Set(); this.kombi = false; this.wurf = wuerfel(tag.saat ^ 0x5bd1e995); this.da = new Set(); this.aus = false; }
  // luft: Der Fahrer ist noch im Sprung. Dann zählt der Sprung, auch wenn die Zeit um ist
  tick(dt, kmh, luft) {
    if (this.aus) return; const vor = this.rest; this.rest -= dt; if (!luft && vor > 0) this.tempo = Math.max(this.tempo, kmh);
    if (this.rest <= 0 && (!luft || this.rest < -NACHSPIEL)) { this.aus = true; return 'ende'; } if (vor > 10 && this.rest <= 10) return 'zehn';
  }
  boje() { this.bojen++; }
  sprung(h, seq) { this.hoch = Math.max(this.hoch, h); if (h >= 1) this.spruenge++; for (const id of seq) this.arten.add(id); if (new Set(seq).size > 1) this.kombi = true; }
  trick(id) { this.arten.add(id); }
  wert(a) { return { bojen: this.bojen, hoehe: this.hoch, tempo: this.tempo, spruenge: this.spruenge, tricks: this.arten.size, trick: +this.arten.has(a.id), kombi: +this.kombi }[a.art]; }
  neu() { return this.tag.aufgaben.filter(a => !this.da.has(a) && this.wert(a) >= (a.v ?? 1) && this.da.add(a)); } // was seit dem letzten Aufruf geschafft wurde
  get geschafft() { return this.da.size; }
  stand() { return this.tag.aufgaben.map(a => [this.da.has(a), a.text]); }
  kurz() { return this.tag.aufgaben.map(a => [this.da.has(a), /^(bojen|spruenge|tricks)$/.test(a.art) && !this.da.has(a) ? `${a.kurz ?? a.text} ${this.wert(a)}/${a.v}` : a.kurz ?? a.text]); } // für die Anzeige im Bild
  get uhr() { const s = Math.max(0, Math.ceil(this.rest - 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
}

// Bestes Ergebnis von heute. Ohne Speicher (privates Fenster) gilt es bis zum Schließen
let hier = null; const gut = o => o && typeof o.key === 'string' && [o.punkte, o.geschafft, o.versuche].every(Number.isFinite);
export function rekord(key) { let o = null; try { o = JSON.parse(localStorage.getItem('luv-tag')); } catch { } if (!gut(o) || o.key !== key) o = hier; return o?.key === key ? o : null; }
export function merke(key, punkte, geschafft) {
  const a = rekord(key), besser = !a || punkte > a.punkte; hier = { key, punkte: besser ? punkte : a.punkte, geschafft: besser ? geschafft : a.geschafft, versuche: (a?.versuche || 0) + 1 }; try { localStorage.setItem('luv-tag', JSON.stringify(hier)); } catch { } return besser;
}
export const teiltext = (tag, punkte, stand, url, wo = '') => [`Luv und Lee, Tagesfahrt ${tag.kurz}`, ...(wo ? [wo] : []), `${zahl(punkte)} Punkte, ${stand.filter(z => z[0]).length} von ${stand.length} Aufgaben`, ...stand.map(([ok, t]) => `[${ok ? 'x' : ' '}] ${t}`), `${url}#tag`].join('\n');
