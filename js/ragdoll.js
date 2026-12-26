// Sturz: Der Körper wird zu 13 Massepunkten mit festen Abständen, die fallen, eintauchen und wieder auftreiben.
import * as THREE from 'three';
const V = () => new THREE.Vector3(), NAMES = ['hipL', 'hipR', 'shoL', 'shoR', 'head', 'elL', 'elR', 'hL', 'hR', 'knL', 'knR', 'fL', 'fR'];
const LINKS = [['hipL', 'hipR'], ['shoL', 'shoR'], ['hipL', 'shoL'], ['hipR', 'shoR'], ['hipL', 'shoR'], ['hipR', 'shoL'], ['head', 'shoL'], ['head', 'shoR'], ['shoL', 'elL'], ['shoR', 'elR'], ['elL', 'hL'], ['elR', 'hR'], ['hipL', 'knL'], ['hipR', 'knR'], ['knL', 'fL'], ['knR', 'fR']];
const FAR = [['shoL', 'hL', 0.2], ['shoR', 'hR', 0.2], ['hipL', 'fL', 0.36], ['hipR', 'fR', 0.36], ['knL', 'knR', 0.14], ['fL', 'fR', 0.14], ['head', 'hipL', 0.6], ['head', 'hipR', 0.6], ['knL', 'shoL', 0.3], ['knR', 'shoR', 0.3], ['hL', 'head', 0.2], ['hR', 'head', 0.2]]; // Mindestabstände statt Gelenkanschlägen
const LIFT = { shoL: 2.6, shoR: 2.6, head: 2.4, hipL: 1.4, hipR: 1.4 }; // Neopren und Lunge tragen oben, der Kopf kommt zuerst hoch

export class Ragdoll {
  // j: Gelenke in der Welt, vel: Geschwindigkeit, dir: Fallrichtung, spin: wie stark es den Oberkörper herumreißt
  constructor(j, vel, dir, spin) {
    this.p = {}; const c = V().addVectors(j.hipL, j.hipR).multiplyScalar(0.5); this.ll = LINKS.map(([a, b]) => [a, b, j[a].distanceTo(j[b])]); this.t = 0;
    for (const n of NAMES) { const x = j[n].clone(), h = x.y - c.y, v = vel.clone().addScaledVector(dir, spin * h * 1.6); v.y += 0.6 - spin * 0.25 * x.clone().sub(c).dot(dir); v.x += (Math.random() - 0.5) * 0.9; v.y += (Math.random() - 0.3) * 0.8; v.z += (Math.random() - 0.5) * 0.9; this.p[n] = { x, v, wet: false }; }
  }
  // water(x, z) liefert { h, vx, vz }, floor(x, z) die Höhe des Grunds, hit meldet einen Punkt, der eintaucht
  step(dt, water, floor, hit) {
    const n = 4, h = dt / n, S = {}, up = Math.min(1, Math.max(0, (this.t - 0.5) * 1.5)); this.t += dt; /* nach dem Schreck hält er den Kopf hoch, die Beine sinken */ for (const k of NAMES) { const w = water(this.p[k].x.x, this.p[k].x.z); S[k] = [w.h, w.vx, w.vz, floor(this.p[k].x.x, this.p[k].x.z)]; }
    for (let i = 0; i < n; i++) {
      for (const k of NAMES) {
        const q = this.p[k], [wy, wx, wz, fl] = S[k], s = Math.min(1, Math.max(0, (wy - q.x.y + (k === 'head' ? 0.3 : 0.06)) / 0.2)), rx = q.v.x - wx * s, rz = q.v.z - wz * s, sp = Math.hypot(rx, q.v.y, rz), d = Math.exp(-s * (1.1 + 1.3 * sp) * h) * Math.exp(-0.05 * h); if (s > 0.2 && !q.wet) { q.wet = true; if (sp > 1.5) hit?.(q.x, sp, k); }
        q.v.set(wx * s + rx * d, q.v.y * d, wz * s + rz * d); q.v.y += 9.81 * (s * (LIFT[k] || 1.02) - 1) * h; if (up && s > 0) { if (k === 'head') q.v.y += up * 30 * Math.min(1, Math.max(0, wy + 0.22 - q.x.y) * 4) * h; else if (k[0] === 'f' || k[0] === 'k') q.v.y -= up * 3 * h; } q.o = (q.o || V()).copy(q.x); q.x.addScaledVector(q.v, h); if (q.x.y < fl + 0.06) { q.x.y = fl + 0.06; q.o.lerp(q.x, 0.4); }
      }
      for (let r = 0; r < 6; r++) { for (const [a, b, l] of this.ll) this.tie(a, b, l, false); for (const [a, b, l] of FAR) this.tie(a, b, l, true); }
      for (const k of NAMES) { const q = this.p[k]; q.v.subVectors(q.x, q.o).divideScalar(h); const m = q.v.length(); if (m > 22) q.v.multiplyScalar(22 / m); }
    }
  }
  // Zwischenbild: q.v zeigt, wo der Punkt im letzten Schritt herkam
  zwischen(a) { for (const k of NAMES) { const q = this.p[k]; q.i = (q.i || V()).copy(q.x); if (q.o) q.x.addScaledVector(q.v, -(1 - a) / 60); } }
  zurueck() { for (const k of NAMES) if (this.p[k].i) this.p[k].x.copy(this.p[k].i); }
  tie(a, b, l, min) { const p = this.p[a].x, q = this.p[b].x, d = tv.subVectors(q, p), D = d.length() || 1e-4; if (min && D >= l) return; d.multiplyScalar((D - l) / D * 0.5); p.add(d); q.sub(d); }
  center(o = V()) { return o.addVectors(this.p.hipL.x, this.p.hipR.x).multiplyScalar(0.5); }
}
const tv = V();
