// Andere Wingfoiler und Windsurfer (art 'wind') auf dem Wasser. Sie fahren liegende Achten: auf den Schlägen leicht gegen den Wind, an beiden Enden eine Halse vor dem Wind.
// Je Fahrer zwei Netze (Mensch mit Board und Foil, Wing), damit auch viele das Handy nicht bremsen
import * as THREE from 'three';
import { bake } from './world.js';
import { person } from './spots.js';
import { liegt, weiche } from './verkehr.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const G = 9.81, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), xx = V(), yy = V(), zz = V(), lat = V(), LIEGT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(1, 0, 0), V(0, 0, -1))); // LIEGT: Wing flach auf dem Wasser
const TUCH = [[0xf0b429, 0x12323f, 0xf3f0e7], [0xe2572b, 0xf3f0e7, 0x24303a], [0x1f7fb5, 0xf3f0e7, 0xf0b429], [0x57a05a, 0x12323f, 0xf3f0e7], [0xe8e6e0, 0xc8372b, 0x24303a], [0x7a4fa3, 0xf3f0e7, 0x35c0c0], [0x24303a, 0xe2572b, 0xe8e6e0]], BRETT = [0xf3f0e7, 0xe2572b, 0x24303a, 0xf0b429, 0x35a0b0];

export function wingNetz(i) { // Spannweite = y, Profiltiefe = -z, Unterseite = +x wie beim Wing des Spielers
  const f = TUCH[i % TUCH.length].map(c => new THREE.Color(c)), nu = 18, nv = 4, p = [], c = [], ix = [], sp = 1.55, le = a => 0.55 - 0.72 * Math.pow(Math.abs(a), 1.8), ch = a => 1.22 * Math.pow(1 - Math.pow(Math.abs(a), 2.4) * 0.9, 0.7), dh = a => 0.32 * Math.pow(Math.abs(a), 1.5);
  for (let u = 0; u <= nu; u++) { const a = u / nu * 2 - 1, k = Math.abs(a) > 0.7 ? f[1] : Math.abs(a) < 0.2 ? f[2] : f[0]; for (let j = 0; j <= nv; j++) { const v = j / nv; p.push(dh(a) - 0.14 * Math.sin(Math.PI * Math.pow(v, 0.6)), a * sp, le(a) - v * ch(a)); c.push(k.r, k.g, k.b); } }
  for (let u = 0; u < nu; u++) for (let j = 0; j < nv; j++) { const a = u * (nv + 1) + j; ix.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); }
  const add = (geo, col) => { const b = p.length / 3, q = geo.attributes.position; for (let j = 0; j < q.count; j++) { p.push(q.getX(j), q.getY(j), q.getZ(j)); c.push(col.r, col.g, col.b); } for (const j of geo.index.array) ix.push(b + j); geo.dispose(); }, rohr = []; for (let u = 0; u <= 10; u++) { const a = u / 5 - 1; rohr.push(V(dh(a) + 0.02, a * sp, le(a))); }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rohr), 18, 0.075, 6), f[1]); const st = new THREE.CapsuleGeometry(0.05, 1.05, 2, 6); st.rotateX(Math.PI / 2); st.translate(0.06, 0, 0); add(st, f[1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
}
function fahrerNetz(i) { // Füße bei y = 0, Fahrtrichtung +z
  const g = new THREE.Group(), p = person(i * 2 + 1, true), dreh = new THREE.Group(), teil = (geo, col, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 })); m.position.set(x, y, z); return m; };
  const b = teil(new THREE.SphereGeometry(1, 14, 8), BRETT[i % BRETT.length], 0, -0.05, 0.12); b.scale.set(0.32, 0.055, 0.84); const mast = teil(new THREE.BoxGeometry(0.02, 0.85, 0.12), 0x101316, 0, -0.5, -0.24), rumpf = teil(new THREE.BoxGeometry(0.035, 0.035, 0.7), 0x101316, 0, -0.92, -0.32), fl = teil(new THREE.SphereGeometry(1, 10, 5), 0x101316, 0, -0.92, -0.05), hi = teil(new THREE.SphereGeometry(1, 8, 4), 0x101316, 0, -0.92, -0.64); fl.scale.set(0.48, 0.014, 0.09); hi.scale.set(0.2, 0.01, 0.045);
  dreh.add(p); g.add(b, mast, rumpf, fl, hi, dreh); g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.roughness = 0.8; o.material.metalness = 0; } }); return bake(g);
}

// Windsurfer: langes Brett ohne Foil, der Fahrer steht in Luv und lehnt sich zurück
function surferNetz(i) {
  const g = new THREE.Group(), p = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshStandardMaterial({ color: BRETT[(i * 2 + 1) % BRETT.length], roughness: 0.6 })); b.scale.set(0.33, 0.07, 1.2); b.position.set(0, 0, 0.1); p.add(person(i * 2 + 4, true)); p.position.set(-0.12, 0.05, -0.5); p.rotation.z = 0.26; g.add(b, p); return bake(g);
}
function segelNetz(i) { // Mast = y, Segel nach -z, Gabelbaum auf 1,35 m
  const f = TUCH[(i + 2) % TUCH.length].map(c => new THREE.Color(c)), klar = new THREE.Color(0xdfe9ea), p = [], c = [], ix = [], nu = 14, nv = 5, H = 4.5, ch = u => (u < 0.27 ? 1.15 + 0.85 * u / 0.27 : 2 * Math.pow(1 - (u - 0.27) / 0.73, 0.75) + 0.16);
  for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) { const a = u / nu, z = -v / nv * ch(a); p.push(0.16 * Math.sin(Math.PI * Math.pow(v / nv, 0.6)) * (1 - a * 0.6), 0.25 + a * (H - 0.25), z); const k = a > 0.8 ? f[1] : a > 0.52 ? f[0] : a > 0.3 ? klar : v > 2 ? f[0] : f[2]; c.push(k.r, k.g, k.b); }
  for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const a = u * (nv + 1) + v; ix.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); }
  const add = (geo, col) => { const b = p.length / 3, q = geo.attributes.position; for (let j = 0; j < q.count; j++) { p.push(q.getX(j), q.getY(j), q.getZ(j)); c.push(col.r, col.g, col.b); } for (const j of geo.index.array) ix.push(b + j); geo.dispose(); }, dunkel = new THREE.Color(0x15181b), mast = new THREE.CylinderGeometry(0.018, 0.03, H, 6); mast.translate(0, H / 2, 0); add(mast, dunkel);
  for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, 1.4, 0.04), V(s * 0.42, 1.36, -0.9), V(0, 1.32, -2.02)), 10, 0.018, 5), dunkel);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
}

const breit = A => Math.min(16, 5 + A * 0.12); // Ausschlag der Acht nach Luv und Lee
/* Bahnen auf dem Revier verteilen: je Feld n Achten rund um mitte, höchstens r weit weg. frei(x, z, Winkel) ist die freie Strecke übers Wasser, tief(x, z) sagt, ob dort jemand fahren darf */
export function bahnen(felder, b, wd, frei, tief) {
  const out = [], qx = Math.sin(b), qz = Math.cos(b);
  for (const { n, mitte, r, art } of felder) for (let i = 0, da = 0; i < n * 8 && da < n; i++) { const o = ((i * 0.618034 + 0.31) % 1 * 2 - 1) * r, k = ((i * 0.754878 + 0.17) % 1 * 2 - 1) * Math.sqrt(Math.max(0, r * r - o * o)), x = mitte[0] + wd.x * o + qx * k, z = mitte[1] + wd.z * o + qz * k; if (!tief(x, z)) continue; const l = frei(x, z, b), m = frei(x, z, b + Math.PI), A = Math.min(55 + (i * 37 % 60), (l + m) / 2 - 14); if (A < 38) continue;
    const s = clamp(0, A + 12 - m, l - A - 12), X = x + qx * s, Z = z + qz * s; if (out.some(p => Math.abs((p.x - X) * wd.x + (p.z - Z) * wd.z) < 11 && Math.abs((p.x - X) * qx + (p.z - Z) * qz) < p.A + A)) continue;
    let eng = false; for (let k = 0; k < 12 && !eng; k++) { const t = k * 0.5236, e = A * Math.sin(t), c = -breit(A) * Math.sin(2 * t), px = X + qx * e + wd.x * c, pz = Z + qz * e + wd.z * c; eng = !tief(px, pz); for (let a = 0; a < 8 && !eng; a++) eng = !tief(px + 20 * Math.sin(a * 0.7854), pz + 20 * Math.cos(a * 0.7854)); } /* die ganze Acht mit Platz zum Ausweichen */ if (eng) continue; out.push({ x: X, z: Z, A, art }); da++; }
  return out;
}

export class Foiler {
  constructor(scene) { this.scene = scene; this.alle = []; this.vor = []; }
  // bahnen: [{ x, z, A }], b: Richtung quer zum Wind, wd: wohin der Wind weht, wms: Windstärke in m/s
  setzen(bahnen, b, wd, wms) {
    for (const f of this.alle) this.scene.remove(f.g, f.w); this.alle = []; this.wd = wd; this.q = [Math.sin(b), Math.cos(b)];
    bahnen.forEach((o, i) => { const v = this.vor[(o.art === 'wind' ? 1000 : 0) + i] ||= o.art === 'wind' ? { g: surferNetz(i), w: segelNetz(i) } : { g: fahrerNetz(i), w: wingNetz(i) }; this.scene.add(v.g, v.w); this.alle.push({ ...v, ...o, B: breit(o.A), t: i * 2.4 + Math.random(), v: 5, hoch: 1, s: 0, ph: Math.random() * 6, ab: 8 + Math.random() * 40, tief: 0, kipp: 0, ks: 1, ziel: clamp(5.6 + wms * 0.24, 5.5, 10) * (0.88 + 0.24 * ((i * 0.618) % 1)), ox: 0, oz: 0, roll: 0, neu: true }); if (o.art === 'wind') { const f = this.alle.at(-1); f.hoch = 0; f.ziel *= 1.12; f.auf = 0; } });
  }
  get dabei() { return this.alle; }
  // regeln: ob gerade die Vorfahrtsregeln gelten
  step(dt, P, hoehe, spritz, tief = () => true, regeln = false) {
    const { wd, q } = this; if (!dt) return;
    for (const f of this.alle) {
      const c = Math.cos(f.t), d1 = f.A * c, d2 = -2 * f.B * Math.cos(2 * f.t), l = Math.hypot(d1, d2); // Ableitung der Acht: quer zum Wind und nach Lee
      const um = f.um > 0; if (liegt(f, dt)) f.tief = 4.4; else if (um) f.v = 0.5; /* aufgerappelt: Wasserstart, anpumpen, wieder aufs Foil */ const kipp = f.kipp;
      const surf = f.art === 'wind'; f.ab -= dt; if (f.ab < 0 && !surf) { f.tief = 4 + Math.random() * 4; f.ab = 25 + Math.random() * 45; } f.tief = Math.max(0, f.tief - dt); const pump = f.tief > 0 && f.tief < 2.6 ? 1 : 0;
      f.v = damp(f.v, f.um > 0 ? 0 : f.tief > 2.6 ? 1.8 : pump ? 4.6 : f.ziel * (0.82 + 0.18 * Math.abs(c)), f.um > 0 ? 3 : f.tief > 2.6 ? 1.1 : 0.8, dt); f.hoch = surf ? 0 : damp(f.hoch, ss(3.4, 4.8, f.v), 2.2, dt); f.t += f.v * dt / l; f.ph += dt * (pump ? 7 : 2);
      const e = f.A * Math.sin(f.t), n = -f.B * Math.sin(2 * f.t), px = f.x + q[0] * e + wd.x * n, pz = f.z + q[1] * e + wd.z * n; const ex = (q[0] * d1 + wd.x * d2) / l, ez = (q[1] * d1 + wd.z * d2) / l; weiche(f, dt, px + f.ox, pz + f.oz, ex * f.v, ez * f.v, P, tief, f.um > 0, regeln ? wd : null);
      const x = f.x0 = px + f.ox, z = f.z0 = pz + f.oz, vx = f.vx = ex * f.v + f.wx, vz = f.vz = ez * f.v + f.wz, vf = Math.max(f.v, 3), yaw = kipp > 0.5 && !f.neu ? f.yaw : Math.atan2(ex * vf + f.wx, ez * vf + f.wz), quer = Math.cos(yaw) * wd.x - Math.sin(yaw) * wd.z, s = -clamp(quer * 2.2, -1, 1), dy = f.neu ? 0 : Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) / dt; f.yaw = yaw; f.s = f.neu ? s : damp(f.s, s, 5, dt); /* s: Luvseite, 1 links */
      f.roll = damp(f.roll, clamp(Math.atan(f.v * dy / G), -0.5, 0.5) * f.hoch + f.s * (0.05 + 0.13 * f.hoch), 4, dt); const y = hoehe(x, z) * (1 - 0.6 * f.hoch) + 0.09 + 0.5 * f.hoch + 0.04 * f.hoch * Math.sin(f.ph) + pump * 0.05 * Math.sin(f.ph) - 0.12 * kipp;
      f.g.position.set(x, y, z); f.g.rotation.set(f.hoch * 0.02 - pump * 0.05 * Math.sin(f.ph), yaw, -f.roll * (1 - kipp) - f.ks * 1.42 * kipp, 'YXZ'); f.g.scale.x = f.s > 0 ? -1 : 1; f.g.updateMatrixWorld();
      if (surf) { // Segel: am Wind dicht, vor dem Wind offen. In der Halse schwingt es herum
        const a = Math.abs(f.s), auf = (Math.sign(f.s) || 1) * (0.28 + 1.1 * (1 - a)); f.auf = f.neu ? auf : damp(f.auf, auf, 5, dt); (f.wq ||= new THREE.Quaternion()).setFromAxisAngle(yy.set(0, 1, 0), f.auf); Q.setFromAxisAngle(zz.set(0, 0, 1), -0.2 * f.s).multiply(f.wq); if (kipp) Q.slerp(LIEGT, kipp);
        f.w.scale.x = f.auf > 0 ? -1 : 1; f.w.position.set(x + Math.sin(yaw) * 0.3, y + 0.05, z + Math.cos(yaw) * 0.3); f.w.quaternion.setFromAxisAngle(yy.set(0, 1, 0), yaw).multiply(Q); f.neu = false; const nah = Math.hypot(x - P.x, z - P.z); if (nah < 60 && kipp < 0.5 && f.v > 3 && Math.random() < dt * 16) spritz(x - ex * 1.1, z - ez * 1.1, 0); continue; }
      const m = Math.sign(f.s) || 1, a = Math.abs(f.s), bo = 0.35 + 0.3 * pump * Math.max(0, Math.sin(f.ph)); lat.set(m * Math.cos(bo), 0, -Math.sin(bo)); yy.set(0, 0.72, 0).addScaledVector(lat, 0.75 * a).normalize(); zz.set(m * Math.sin(bo), 0, Math.cos(bo)); zz.addScaledVector(yy, -zz.dot(yy)).normalize(); xx.crossVectors(yy, zz); f.w.scale.x = xx.dot(lat) > 0 ? 1 : -1; Q.setFromRotationMatrix(M4.makeBasis(xx, yy, zz)); if (kipp) Q.slerp(LIEGT, kipp);
      f.wq = f.neu ? Q.clone() : f.wq.slerp(Q, 1 - Math.exp(-dt * 6)); f.w.position.set(-m * a * 0.42 + f.roll * 1.4, 1.62 + 0.35 * (1 - a) + 0.12 * pump * Math.sin(f.ph), 0.22); f.w.position.applyAxisAngle(yy.set(0, 1, 0), yaw); f.w.position.x += x; f.w.position.y += y; f.w.position.z += z; if (kipp) { const a = x + wd.x * 1.7, b = z + wd.z * 1.7; f.w.position.lerp(lat.set(a, hoehe(a, b) + 0.2, b), kipp); } f.w.quaternion.setFromAxisAngle(yy, yaw).multiply(f.wq); f.neu = false;
      const nah = Math.hypot(x - P.x, z - P.z); if (nah < 60 && kipp < 0.5 && Math.random() < dt * (f.hoch > 0.6 ? 6 : 14)) spritz(x - ex * 0.4, z - ez * 0.4, f.hoch);
    }
  }
}
