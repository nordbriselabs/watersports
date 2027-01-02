// Qualitätsstufen: Was ein Bild kosten darf. Die Physik bleibt in allen Stufen dieselbe.
// aufl: höchste Auflösung (Bildpunkte je CSS-Pixel), netz: Feinheit der Wasserfläche, schaum: Kantenlänge der Schaumkarte, schatten: der Schattenkarte, gischt: Teilchen,
// spiegel: Fahrer und Kite spiegeln sich, Foil und Beine scheinen durchs Wasser, fern: ferne Wellen je Bildpunkt, ringe: Bugwellen und Ringe laufen übers Wasser, glanz: Sonne und Glitzern überstrahlen, bild: Farbstimmung und Randabfall, ssao: Fugen dunkler, fxaa: Kanten glätten, schlicht: Wasser ohne feinste Kräusel, Lichtnetz am Grund und Schaumrelief
import { txt } from './sprache.js';
// Handy: grober Zeiger oder mehrere Touchpunkte. Schwach: wenig Speicher (Chrome), wenige Kerne oder eine alte GPU.
// Safari auf dem iPhone meldet keinen Gerätespeicher, deshalb zählen dort Kerne, GPU-Name und später die Bildzeit der Automatik
function gpuName() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
  } catch { return ''; }
}
const ALT = /Mali-4|Mali-T[0-7]\d|Adreno \(TM\) [1-4]\d\d|Apple A([7-9]|10)\b|PowerVR SGX|Intel\(R\) HD Graphics [2-4]/i;
let gemerkt = null;
export function geraet() {
  if (gemerkt) return gemerkt;
  const phone = typeof matchMedia === 'function' && (matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints || 0) > 1);
  const mem = navigator.deviceMemory || 0, kerne = navigator.hardwareConcurrency || 0, gpu = phone ? gpuName() : '';
  const schwach = phone && ((mem > 0 && mem <= 3) || (kerne > 0 && kerne <= 2) || ALT.test(gpu));
  return gemerkt = { phone, schwach, gpu, mem, kerne, dpr: (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1 };
}
export const STUFE = {
  niedrig: { n: txt('Niedrig'), d: txt('Für ältere Handys und schwache Rechner'), aufl: 1, netz: 240, schaum: 256, schatten: 512, gischt: 500, spiegel: false, fern: false, ringe: false, glanz: false, bild: false, ssao: false, fxaa: false, nah: 0, kaskade: false, ssr: false, schlicht: true, fft: 0, fftN: 64, fftK: 1, wolken: 8 },
  mittel: { n: txt('Mittel'), d: txt('Für die meisten Handys'), aufl: 2, netz: 240, schaum: 256, schatten: 768, gischt: 1000, spiegel: false, fern: false, ringe: true, glanz: false, bild: true, ssao: false, fxaa: true, nah: 120, kaskade: false, ssr: false, fft: 1, fftN: 64, fftK: 2, wolken: 12 },
  hoch: { n: txt('Hoch'), d: txt('Für Laptops und Rechner'), aufl: 2, netz: 480, schaum: 512, schatten: 1536, gischt: 1500, spiegel: true, fern: true, ringe: true, glanz: true, bild: true, ssao: true, fxaa: true, nah: 280, kaskade: true, ssr: true, fft: 1, fftN: 256, fftK: 3, wolken: 36 },
  ultra: { n: 'Ultra', d: txt('Für starke Grafikkarten'), aufl: 3, netz: 640, schaum: 1024, schatten: 2048, gischt: 2600, spiegel: true, fern: true, ringe: true, glanz: true, bild: true, ssao: true, fxaa: true, nah: 360, kaskade: true, ssr: true, fft: 1, fftN: 256, fftK: 3, wolken: 48 },
};
const REIHE = Object.keys(STUFE), LANGSAM = 0.024, FLOTT = 0.0185, FENSTER = 90; // Sekunden je Bild, Bilder je Messung
// Automatik: misst die Bildzeit und geht eine Stufe tiefer, wenn es ruckelt, danach mit der Auflösung herunter. Läuft es lange flüssig, versucht sie es wieder höher.
// Eine Stufe, die schon einmal zu langsam war, probiert sie nicht noch einmal: Sonst schwankt das Bild ständig
export class Automatik {
  constructor(handy, schwach = false) { this.start = schwach ? 'niedrig' : handy ? 'mittel' : 'hoch'; this.stufe = this.start; this.teil = 1; this.n = 0; this.s = 0; this.gut = 0; this.zu = new Set(); }
  // raw: Sekunden seit dem letzten Bild. Liefert true, wenn sich etwas geändert hat
  bild(raw) {
    if (raw > 0.5) return false; this.n++; this.s += raw; if (this.n < FENSTER) return false; const m = this.s / this.n, dauer = this.s; this.n = this.s = 0; const i = REIHE.indexOf(this.stufe);
    if (m > LANGSAM) { this.gut = 0; if (i > 0 && this.teil === 1) { this.zu.add(this.stufe); this.stufe = REIHE[i - 1]; return true; } if (this.teil > 0.65) { this.zu.add(`${this.stufe} ${this.teil}`); this.teil = Math.max(0.65, this.teil * 0.85); return true; } return false; }
    this.gut = m < FLOTT ? this.gut + dauer : 0; if (this.gut < 25) return false; this.gut = 0;
    if (this.teil < 1) { const t = Math.min(1, this.teil / 0.85 + 1e-9); if (this.zu.has(`${this.stufe} ${t > 0.99 ? 1 : t}`)) return false; this.teil = t > 0.99 ? 1 : t; return true; }
    const h = REIHE[i + 1]; if (!h || i + 1 > REIHE.indexOf(this.start) || this.zu.has(h)) return false; this.stufe = h; return true;
  }
}
