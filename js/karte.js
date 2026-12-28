// Kleine Karte: Norden oben, höchstens 1900 m Ausschnitt. Größere Reviere wandern mit dem Fahrer mit
import { SPOTS } from './world.js';
import { clamp, sstep } from './mathe.js';

const MPX = 200; // Kantenlänge in Pixeln
const LAND = [196, 184, 146, 225], FLACH = [86, 158, 164, 215], TIEF = [16, 78, 98, 205];

// Umrechnung zwischen Spiel (x, z) und Karte (Ost, Süd), denn manche Reviere liegen gedreht
function drehung(D) {
  const co = Math.cos(D.dreh || 0), si = Math.sin(D.dreh || 0);
  return { zu: (x, z) => [x * co - z * si, x * si + z * co], von: (e, s) => [e * co + s * si, s * co - e * si] };
}

// Quadrat um alles Wasser, mit Rand
function rahmen(D, h, zu) {
  const [a, b, c, d] = D.lim; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let z = c; z <= d; z += 20) for (let x = a; x <= b; x += 20) if (h(x, z) < -0.1) { const [e, s] = zu(x, z); x0 = Math.min(x0, e); x1 = Math.max(x1, e); z0 = Math.min(z0, s); z1 = Math.max(z1, s); }
  x0 -= 70; x1 += 70; z0 -= 70; z1 += 70;
  const side = Math.min(1900, Math.max(x1 - x0, z1 - z0)), weiten = (lo, hi) => { const e = Math.max(0, side - hi + lo) / 2; return [lo - e, hi + e]; };
  [x0, x1] = weiten(x0, x1); [z0, z1] = weiten(z0, z1); return { x0, x1, z0, z1, side };
}

export class Karte {
  constructor(canvas, waves) { this.canvas = canvas; this.c = canvas.getContext('2d'); this.waves = waves; this.reviere = {}; }
  revier(key) { return this.reviere[key] ||= this.zeichneRevier(SPOTS[key]); }

  // Land, Flachwasser und tiefes Wasser einmal je Revier malen
  zeichneRevier(D) {
    const { waves } = this, [a, b, c, d] = D.lim, [bx, bz, bw, bl] = waves.map.b, { zu, von } = drehung(D);
    const h = (x, z) => (x > bx && x < bx + bw && z > bz && z < bz + bl ? waves.ground(x, z) : D.h(x, z)), { x0, x1, z0, z1, side } = rahmen(D, h, zu);
    const m = side / MPX, cv = document.createElement('canvas'), W = cv.width = Math.round((x1 - x0) / m), H = cv.height = Math.round((z1 - z0) / m), g = cv.getContext('2d'), im = g.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const [x, z] = von(x0 + (i + 0.5) * m, z0 + (j + 0.5) * m), y = h(x, z), C = y > 0 ? LAND : y > -1.2 ? FLACH : TIEF, k = x < a || x > b || z < c || z > d ? 0.6 : 1; // hinter der Grenze dunkler
      im.data.set([C[0] * k, C[1] * k, C[2] * k, C[3]], (j * W + i) * 4);
    }
    g.putImageData(im, 0, 0); return { cv, x0, x1, z0, z1, side, m, zu, von };
  }

  // Windlöcher als helle Flecken auf die Karte legen, neu bei jeder Windrichtung
  maleFlauten(M) {
    const { waves } = this, s = 4, cv = M.fl ||= document.createElement('canvas'), w = cv.width = Math.ceil(M.cv.width / s), h = cv.height = Math.ceil(M.cv.height / s), g = cv.getContext('2d'), im = g.createImageData(w, h), wind = {}; M.F = waves.F;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const [x, z] = M.von(M.x0 + (i + 0.5) * s * M.m, M.z0 + (j + 0.5) * s * M.m);
      if (waves.ground(x, z) < -0.1) im.data.set([214, 220, 224, 235 * sstep(0.84, 0.5, waves.wind(x, z, wind).lo)], (j * w + i) * 4);
    }
    g.putImageData(im, 0, 0);
  }

  // Der Teil um den Fahrer. at rechnet einen Ort im Spiel in Pixel um
  ausschnitt(key, P) {
    const M = this.revier(key), ecke = (p, lo, hi) => clamp(p - M.side / 2, lo, Math.max(lo, hi - M.side)), [px, pz] = M.zu(P.x, P.z), x = ecke(px, M.x0, M.x1), z = ecke(pz, M.z0, M.z1);
    return { M, x, z, at: (a, b) => { const [e, s] = M.zu(a, b); return [(e - x) / M.m, (s - z) / M.m]; } };
  }

  // kite: Ort des Kites im Bild (-1 bis 1) oder null
  verdeckt(kite) {
    if (!kite) return false;
    const b = this.canvas.getBoundingClientRect(), u = (kite.x + 1) / 2 * innerWidth, v = (1 - kite.y) / 2 * innerHeight, r = 34;
    return kite.z < 1 && u > b.left - r && u < b.right + r && v > b.top - r && v < b.bottom + r;
  }

  male(key, P, { andere, boje, kite }) {
    const { c, waves } = this, { M, x, z, at } = this.ausschnitt(key, P), D = SPOTS[key];
    this.canvas.style.opacity = this.verdeckt(kite) ? 0.35 : 1; // steht der Kite dahinter, wird die Karte durchsichtig
    c.clearRect(0, 0, MPX, MPX); c.drawImage(M.cv, (M.x0 - x) / M.m, (M.z0 - z) / M.m);
    if (waves.F) { if (M.F !== waves.F) this.maleFlauten(M); c.drawImage(M.fl, (M.x0 - x) / M.m, (M.z0 - z) / M.m, M.cv.width, M.cv.height); }
    for (const m of andere) this.punkt(at(m.g.position.x, m.g.position.z), 3.5, 'rgba(232,244,243,.75)');
    if (D.tower) this.turm(at(...D.tower));
    if (boje.visible) { const p = at(boje.position.x, boje.position.z); this.punkt(p, 8, '#0e2a47', 9); this.punkt(p, 6, '#ff6a1f', 9); }
    this.norden(); this.fahrer(at(P.x, P.z), Math.PI - P.yaw + (D.dreh || 0));
  }
  // rand: so weit bleibt der Punkt vom Kartenrand weg, auch wenn der Ort außerhalb liegt
  punkt([x, y], r, farbe, rand = 0) { const { c } = this, halt = v => (rand ? clamp(v, rand, MPX - rand) : v); c.fillStyle = farbe; c.beginPath(); c.arc(halt(x), halt(y), r, 0, 7); c.fill(); }
  turm([a, b]) { const { c } = this; c.fillStyle = '#0e2a47'; c.fillRect(a - 2, b - 8, 4, 16); c.fillRect(a - 6, b - 4, 12, 4); }
  norden() { const { c } = this; c.font = '600 18px "Space Grotesk",sans-serif'; c.textAlign = 'right'; c.fillStyle = '#e8f4f3'; c.strokeStyle = 'rgba(14,42,71,.8)'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeText('N', 192, 22); c.fillText('N', 192, 22); }
  fahrer(ort, winkel) {
    const { c } = this; c.save(); c.translate(...ort); c.rotate(winkel); c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath();
    c.strokeStyle = '#0e2a47'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#fff'; c.fill(); c.restore();
  }
}
