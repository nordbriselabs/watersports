// Trägheit und Leben im Körper des Fahrers. rider.js gibt die Haltung vor, dieses Modul legt darüber, was ein echter Körper von selbst tut:
// Hüfte, Brust und freie Arme federn nach, wenn das Board stößt, Kopf und Schultern gehen einer Drehung voraus, der Blick bleibt ruhig, der Atem geht mit der Anstrengung.
// Alles entsteht aus der Bewegung des Boards im Bild und aus st. Die Fahrphysik merkt davon nichts.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const p0 = V(), a0 = V(), a1 = V(), Q = new THREE.Quaternion(), D = new THREE.Quaternion();
// Gedämpfte Feder je Achse: w Eigenfrequenz in 1/s, z Dämpfung, mx größter Ausschlag
class Feder {
  constructor(w, z, mx) { this.x = V(); this.v = V(); this.w = w; this.z = z; this.mx = mx; }
  step(kraft, dt, ziel) { const n = Math.ceil(dt * 90), h = dt / n; for (let i = 0; i < n; i++) { a1.copy(this.x); if (ziel) a1.sub(ziel); this.v.addScaledVector(a1, -this.w * this.w * h).addScaledVector(this.v, -Math.min(0.9, 2 * this.z * this.w * h)); if (kraft) this.v.addScaledVector(kraft, h); this.x.addScaledVector(this.v, h); } if (this.mx && this.x.lengthSq() > this.mx * this.mx) { this.x.setLength(this.mx); this.v.multiplyScalar(0.6); } return this.x; }
  ruhe(x) { this.v.set(0, 0, 0); if (x) this.x.copy(x); else this.x.set(0, 0, 0); }
}
export { Feder };
// Ruhiges Schwanken aus drei Sinuswellen, die sich nie wiederholen. k trennt die Kanäle
export const rau = (t, k) => 0.5 * Math.sin(1.13 * t + k) + 0.32 * Math.sin(2.37 * t + 1.7 * k) + 0.18 * Math.sin(4.3 * t + 0.6 * k);

export class Schwung {
  constructor() { this.t = Math.random() * 40; this.pos = V(); this.v = V(); this.mv = V(); this.ma = V(); this.a = V(); this.q = new THREE.Quaternion(); this.w = V(); this.w0 = V(); this.dw = V(); this.auf = V(0, 1, 0); this.blick = V(0, 0, 1); this.huf = new Feder(13, 0.32, 0.13); this.bru = new Feder(9.5, 0.3, 0.12); this.arm = new Feder(7, 0.28, 0.22); this.puls = 0.15; this.ph = 0; this.luft = 0; this.boden = 9; this.steh = 9; this.im = 0; this.frei = 0; this.rauh = 0; this.weich = 1; this.lean = 0; this.dl = 0; this.neu = 2; }
  // m: Lage des Boards in der Welt. Liefert Beschleunigung a und Drehrate w im Raum des Boards, auf: Lot der Welt darin
  step(m, st, dt) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1); this.t += dt; p0.setFromMatrixPosition(m); Q.setFromRotationMatrix(m); const air = !!st.air;
    a0.subVectors(p0, this.pos).divideScalar(dt); D.copy(Q).multiply(this.q.invert()); if (D.w < 0) D.set(-D.x, -D.y, -D.z, -D.w); a1.set(D.x, D.y, D.z).multiplyScalar(2 / dt); this.pos.copy(p0); this.q.copy(Q); Q.invert();
    if (this.neu || a0.length() > 45 || a1.length() > 25) { this.v.copy(a0).clampLength(0, 45); this.mv.copy(this.v); this.ma.set(0, 0, 0); this.a.set(0, 0, 0); this.w.set(0, 0, 0); this.w0.set(0, 0, 0); this.dw.set(0, 0, 0); if (this.neu) { for (const f of [this.huf, this.bru, this.arm]) f.ruhe(); this.blick.set(0, 0, 1).applyQuaternion(this.q); this.neu--; } }
    else { // geglättet, damit die wechselnde Bildrate nicht zittert. ma ist die träge Beschleunigung, gefühlt wird nur der Stoß darüber
      p0.copy(this.mv); this.mv.lerp(a0, 1 - Math.exp(-dt * 26)); this.v.copy(a0); p0.subVectors(this.mv, p0).divideScalar(dt).clampLength(0, 45); this.ma.lerp(p0, 1 - Math.exp(-dt * 2.6)); p0.sub(this.ma).applyQuaternion(Q); this.a.lerp(p0, 1 - Math.exp(-dt * 30)); a1.applyQuaternion(Q); this.w.lerp(a1, 1 - Math.exp(-dt * 14)); p0.subVectors(this.w, this.w0).divideScalar(dt); this.dw.lerp(p0, 1 - Math.exp(-dt * 8)); this.w0.copy(this.w); }
    this.auf.set(0, 1, 0).applyQuaternion(Q);
    // Zeiten seit Absprung, Landung und Aufstehen
    if (air) { if (!this.luft) this.boden = 9; this.luft += dt; this.im = Math.max(0, -this.mv.y); } else { if (this.luft > 0.25) this.boden = 0; this.luft = 0; this.boden += dt; } if ((st.prone || 0) > 0.5) this.steh = -1; else this.steh = this.steh < 0 ? 0 : this.steh + dt;
    const lr = ((st.lean || 0) - this.lean) / dt; this.lean = st.lean || 0; this.dl += (clamp(lr, -8, 8) - this.dl) * (1 - Math.exp(-dt * 12));
    // Anstrengung und Atem
    const last = clamp(Math.max(st.pad ? ((st.cad || 0.9) - 0.7) / 1 : 0, st.pump || 0, (st.hike || 0) * 0.55, air ? 0.7 : 0), 0, 1); this.puls += (last - this.puls) * (1 - Math.exp(-dt * (last > this.puls ? 0.25 : 0.07))); this.ph += dt * 6.283 * (0.24 + 0.42 * this.puls); this.atem = (0.35 * Math.sin(this.ph) + 0.12 * Math.sin(2 * this.ph)) * (0.03 + 0.07 * this.puls);
    if (!air) this.rauh += (this.a.length() - this.rauh) * (1 - Math.exp(-dt * 0.6)); // wie ruppig das Wasser gerade ist
    const g = air ? 0.22 : 1; a0.copy(this.a).multiplyScalar(-g); a0.y *= 0.8; this.huf.step(a0, dt); a0.multiplyScalar(0.75); this.bru.step(a0, dt); a0.multiplyScalar(1.5); this.arm.step(a0, dt);
  }
  kehrt(um) { for (const v of [this.a, this.w, this.w0, this.dw, this.huf.x, this.huf.v, this.bru.x, this.bru.v, this.arm.x, this.arm.v]) um(v); this.q.multiply(Q.set(0, 1, 0, 0)); } // das Board fährt andersherum weiter
  // Auf die fertige Haltung legen. grip: Griffe je Hand, k: Stärke, fuss: so unruhig steht er (Foil mehr als Finne)
  leben(T, grip, st, k, dt, unruh = 1) {
    const t = this.t, h = this.huf.x, b = this.bru.x, w = this.w, r = unruh * k, air = st.air ? 1 : 0;
    T.pel.addScaledVector(h, k); T.pel.x += 0.014 * r * rau(t, 1); T.pel.z += 0.012 * r * rau(t, 5); T.pel.y += 0.008 * r * rau(t * 0.8, 9);
    T.che.addScaledVector(h, 0.8 * k).addScaledVector(b, k); T.che.x += 0.02 * r * rau(t * 0.9, 3); T.che.z += 0.016 * r * rau(t * 0.9, 7);
    // Kopf und Schultern drehen voraus: der Drehrate und schon ihrem Anlauf nach
    const vor = p0.copy(w).multiplyScalar(air ? 0.07 : 0.1).addScaledVector(this.dw, 0.012), l = vor.length(); if (l > 0.42) vor.multiplyScalar(0.42 / l); if (air) vor.multiplyScalar(st.turnArt ?? 1);
    if (l > 1e-4) { D.setFromAxisAngle(a0.copy(vor).normalize(), Math.min(l, 0.42) * k); a1.subVectors(T.che, T.pel).applyQuaternion(D); T.che.copy(T.pel).add(a1); T.ax.applyQuaternion(D); T.look.applyQuaternion(D).applyQuaternion(D); }
    // Der Blick ruht in der Welt, das Board wackelt darunter. In schnellen Drehungen läuft er mit
    a0.copy(T.look).normalize(); if (!st.wt) { a0.x += 0.09 * k * rau(t * 0.6, 11); a0.y += 0.05 * k * rau(t * 0.5, 13); a0.applyQuaternion(this.q); this.blick.lerp(a0, 1 - Math.exp(-dt * (6 + 5 * w.length()))).normalize(); T.look.copy(this.blick).applyQuaternion(Q.copy(this.q).invert()); } else this.blick.copy(a0).applyQuaternion(this.q);
    for (const s of 'LR') if (!grip[s]) { const H = T['h' + s]; H.addScaledVector(h, 0.7 * k).addScaledVector(b, k).addScaledVector(this.arm.x, k * this.weich); H.y += 0.03 * k * rau(t * 1.3, s === 'L' ? 17 : 23); H.x += 0.02 * k * rau(t * 1.2, s === 'L' ? 29 : 31); }
  }
}
export { ss, lerp, clamp };
