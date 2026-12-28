// Was der Browser sich merkt: die Einstellungen aus dem Menü und die Rekorde
import { REAL } from './spots.js';
import { WEATHER } from './menu.js';
import { KITE } from './kites.js';
import { SPORTS } from './sportarten.js';

export const CHOICE = { sport: Object.keys(SPORTS), spot: Object.keys(REAL), wind: [12, 18, 25, 33], light: Object.keys(WEATHER), size: ['klein', 'passt', 'gross'], start: ['strand', 'wasser'], kite: Object.keys(KITE), board: ['twintip', 'freestyle', 'direct', 'foil'] };
const FIRST = { sport: 'kite', spot: 'lauterbourg', wind: 18, dir: null, light: 'tag', size: 'passt', start: 'strand', kite: 'freeride', board: 'twintip', grafik: 'auto' }; // dir: Grad, aus denen der Wind kommt, oder null für die typische Richtung

export const cfg = { ...FIRST }, best = {};

// Was aus der Wahl folgt. kf: Kite mit Foil, hf: irgendein Foil am Board, direkt: Kiteboard ohne Schlaufen, tief: Tiefgang des Materials in m
export const kf = () => cfg.sport === 'kite' && cfg.board === 'foil', hf = () => !!SPORTS[cfg.sport].foil || kf(), direkt = () => cfg.sport === 'kite' && (cfg.board === 'direct' || cfg.board === 'foil');
const DRAFT = { wind: 0.36, get kite() { return kf() ? 0.95 : direkt() ? 0.14 : 0.05; }, wing: 0.95 };
export const tief = () => DRAFT[cfg.sport];

function laden() {
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem('luv-cfg') || 'null'));
    Object.assign(best, JSON.parse(localStorage.getItem('luv-best') || '{}'));
  } catch { } // gesperrter oder kaputter Speicher: Es gelten die Vorgaben
  for (const k in CHOICE) if (!CHOICE[k].includes(cfg[k])) cfg[k] = FIRST[k];
  if (!(cfg.dir >= 0 && cfg.dir < 360)) cfg.dir = null;
  cfg.stumm = !!cfg.stumm;
}
laden();

// eigen: die eigenen Einstellungen während einer Tagesfahrt, sonst null. Deren Revier und Wind sollen nicht hängen bleiben, Tastenleiste, Ton und Grafik schon
export function speichern(eigen) {
  const merken = eigen ? { ...eigen.cfg, leiste: cfg.leiste, stumm: cfg.stumm, grafik: cfg.grafik } : cfg;
  try {
    localStorage.setItem('luv-cfg', JSON.stringify(merken));
    localStorage.setItem('luv-best', JSON.stringify(best));
  } catch { }
}
