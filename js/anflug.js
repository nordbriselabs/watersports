// Überflug zum Start: von hoch über dem Spot in einem Bogen zur Kamera hinter dem Fahrer, der schon unterwegs ist
import * as THREE from 'three';
import { clamp, lerp, sstep } from './mathe.js';
import { V } from './vektor.js';

export const FLY = 7.5; // Sekunden
const fA = V(), fB = V(), fC = V(), fT = V(), fQ = new THREE.Quaternion();

// D: Revier, P: Fahrer. Liefert den Anflug: t läuft von 0 bis FLY, a und b sind die Stützpunkte des Bogens
export function beginneAnflug(D, P) {
  const nah = p => p && Math.hypot(p[0] - P.x, p[1] - P.z) < 900, ueber = (x, z, h) => V(x, Math.max(h, D.h(x, z) + h * 0.45), z);
  const [x, z] = nah(D.view) ? D.view : D.shore, l = Math.hypot(x - P.x, z - P.z) || 1, u = (x - P.x) / l, w = (z - P.z) / l;
  return { t: 0, x, z, u, w, a: ueber(x + (u * 190 + w * 150), z + (w * 190 - u * 150), 135), b: ueber(x + (u * 10 - w * 70), z + (w * 10 + u * 70), 62) };
}
export const kuerzeAnflug = fly => { fly.t = Math.max(fly.t, FLY - 0.9); };

// Setzt die Kamera auf den Bogen. cam steht vorher dort, wo sie beim Fahren stünde. Liefert true, wenn der Anflug vorbei ist
export function fliege(fly, cam, D, P, dt) {
  fly.t += dt; const e = clamp(fly.t / FLY, 0, 1), s = e * e * (3 - 2 * e), r = 1 - s, c = cam.position; if (e >= 1) return true;
  // kommt von hinten oben an und fliegt außen am Fahrer vorbei, nicht über ihn hinweg
  fC.copy(c); fT.set(P.x, P.y + 1, P.z); fB.copy(c).sub(fT); const o = 55 * (1 - (fB.x * fly.u + fB.z * fly.w) / (Math.hypot(fB.x, fB.z) || 1)) / 2;
  fB.multiplyScalar(5).add(fT); fB.x -= fly.w * o; fB.z += fly.u * o; fB.y = Math.max(fB.y, P.y + 20);
  fA.copy(fly.a).multiplyScalar(r * r * r).addScaledVector(fly.b, 3 * r * r * s).addScaledVector(fB, 3 * r * s * s).addScaledVector(fC, s * s * s);
  fA.y = Math.max(fA.y, D.h(fA.x, fA.z) + 18 * r * (1 - s ** 6)); fQ.copy(cam.quaternion); c.copy(fA);
  const q = sstep(0.12, 0.62, e); fT.set(lerp(fly.x, P.x, q), lerp(2, P.y + 1, q), lerp(fly.z, P.z, q));
  cam.lookAt(fT); cam.quaternion.slerp(fQ, sstep(0.66, 1, e)); cam.updateMatrixWorld(); return false;
}
