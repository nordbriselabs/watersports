// Kitetuch umfärben: Farbkanäle tauschen, Weiß und Schwarz bleiben. Je Farbe eine Textur, die alle Reviere teilen
import * as THREE from 'three';

const TAUSCH = [[2, 1, 0], [1, 0, 2], [0, 0, 2], [0, 2, 1], [2, 0, 0]]; // woher Rot, Grün und Blau kommen
const fertig = [];

function umfaerben(textur, [rot, gruen, blau]) {
  const c = document.createElement('canvas'), w = c.width = textur.image.width, h = c.height = textur.image.height, x = c.getContext('2d');
  x.drawImage(textur.image, 0, 0);
  const bild = x.getImageData(0, 0, w, h), p = bild.data;
  for (let j = 0; j < p.length; j += 4) { const q = [p[j], p[j + 1], p[j + 2]]; p[j] = q[rot]; p[j + 1] = q[gruen]; p[j + 2] = q[blau]; }
  x.putImageData(bild, 0, 0);
  const t = textur.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t;
}
export const dye = (textur, i) => fertig[i] ||= umfaerben(textur, TAUSCH[i % TAUSCH.length]);
