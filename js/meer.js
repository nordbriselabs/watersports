// Tiere im offenen Meer: Wale, Haie, Delfine und Robben, dazu Seehunde auf Sandbänken. Sie halten sich in ihrer Zone auf, gemessen als Abstand zum Strand (-z), und tauchen in der Nähe des Fahrers auf.
// Das Wasser verdeckt alles, was unter der Oberfläche ist. Ein Tier taucht also einfach auf, indem es steigt
import * as THREE from 'three';
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, rr = a => (Math.random() * 2 - 1) * a, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- Körper ----------
// Ringe entlang z (vorn +): [z, y der Mitte, halbe Breite, halbe Höhe]. farbe(oben, z, w) liefert die Farbe des Punkts, oben von -1 (Bauch) bis 1 (Rücken)
class Leib {
  constructor() { this.p = []; this.c = []; this.x = []; this.f = new THREE.Color(); }
  punkt(x, y, z, hex) { this.f.setHex(hex); this.p.push(x, y, z); this.c.push(this.f.r, this.f.g, this.f.b); return this.p.length / 3 - 1; }
  rumpf(ringe, farbe, N = 14, fein = 4) {
    const R = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); // glatt zwischen den Ringen
    for (let i = 0; i < ringe.length - 1; i++) for (let k = 0; k < fein; k++) { const q = [ringe[Math.max(0, i - 1)], ringe[i], ringe[i + 1], ringe[Math.min(ringe.length - 1, i + 2)]]; R.push([0, 1, 2, 3].map(j => cr(q[0][j], q[1][j], q[2][j], q[3][j], k / fein))); } R.push(ringe.at(-1));
    const b = this.p.length / 3; R.forEach(([z, y, w, h], j) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU, s = Math.sin(a); this.punkt(Math.cos(a) * Math.max(0.001, w), y + s * Math.max(0.001, h), z, farbe(s, z, i)); if (j && i) { const m = b + j * (N + 1) + i; this.x.push(m - N - 2, m - 1, m, m - N - 2, m, m - N - 1); } } }); return this;
  }
  // Flosse aus Umriss: Wurzel a bis b, Spitze c, dick in der Mitte
  flosse(a, b, c, d, hex, hinten = 0.35) {
    const V = q => new THREE.Vector3(...q), A = V(a), B = V(b), C = V(c), n = new THREE.Vector3().crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize(), S = 7, k0 = this.p.length / 3;
    for (let j = 0; j <= S; j++) { const t = j / S, r = Math.pow(t, 0.85), v = A.clone().lerp(C, r), h = B.clone().lerp(C, t); h.addScaledVector(A.clone().sub(B), hinten * Math.sin(Math.PI * t) * (1 - t) ** 0.5); v.addScaledVector(A.clone().sub(B), 0.12 * Math.sin(Math.PI * t)); const m = v.clone().lerp(h, 0.4), q = d * (1 - t * 0.85); for (const w of [v, m.clone().addScaledVector(n, q), h, m.clone().addScaledVector(n, -q)]) this.punkt(w.x, w.y, w.z, hex); if (j) for (let i = 0; i < 4; i++) { const e = k0 + (j - 1) * 4 + i, f = k0 + (j - 1) * 4 + (i + 1) % 4; this.x.push(e, f, e + 4, f, f + 4, e + 4); } } return this;
  }
  // spec: lang (Länge), welle: Schlag der hinteren Hälfte, quer: seitlich wie beim Hai statt auf und ab
  netz(quer, rauh = 0.32) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.x); g.computeVertexNormals();
    const u = { bieg: { value: 0 }, ph: { value: 0 }, amp: { value: 0.1 }, lang: { value: Math.max(...this.p.filter((_, i) => i % 3 === 2)) } }, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rauh, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
    m.customProgramCacheKey = () => `tier-${quer}`; m.onBeforeCompile = s => { Object.assign(s.uniforms, u); const a = quer ? 'x' : 'y';
      s.vertexShader = 'uniform float bieg,ph,amp,lang;\nfloat bg(float z){ float q=clamp(.35-z/lang,0.,2.); return amp*lang*q*q*sin(ph-q*2.2)-bieg*z*z/lang; }\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n{ float e=.02*lang, d=(bg(position.z+e)-bg(position.z-e))/(2.*e); objectNormal=normalize(vec3(objectNormal.xy,objectNormal.z)-vec3(0.,0.,d*objectNormal.${a})); }`).replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.${a}+=bg(position.z);`); };
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; return { o, u };
  }
}
const mix = (a, b, t) => { const A = new THREE.Color(a), B = new THREE.Color(b); return A.lerp(B, t).getHex(); };
// Südkaper, 14 m: fast schwarz, keine Rückenfinne, helle Schwielen am Kopf, breite Brustflossen
function suedkaper() {
  const s = 0x23272b, l = new Leib().rumpf([[7, -0.5, 0.05, 0.05], [6.6, -0.25, 0.75, 0.55], [5.4, 0, 1.45, 1.05], [3.6, -0.1, 1.95, 1.55], [1.2, -0.15, 2.1, 1.75], [-1.6, 0, 1.75, 1.5], [-4, 0.15, 0.95, 0.9], [-5.8, 0.2, 0.42, 0.5], [-7, 0.2, 0.16, 0.2]], (o, z) => mix(s, 0x343a3f, clamp(o, 0, 1) * 0.6 + 0.1 * Math.sin(z * 3)), 18, 5);
  for (const e of [-1, 1]) { l.flosse([e * 0.15, 0.22, -6.2], [e * 0.1, 0.22, -7.2], [e * 2.5, 0.3, -7.9], 0.09, s, 0.12); l.flosse([e * 1.7, -0.8, 3.4], [e * 1.7, -0.9, 2], [e * 3.7, -1.5, 1.5], 0.14, s, -0.2); }
  for (const [x, y, z, r] of [[0, 0.62, 6.1, 0.42], [0.55, 0.5, 5.8, 0.24], [-0.6, 0.48, 5.75, 0.26], [0, 0.95, 5.1, 0.24], [0.85, 0.55, 5.0, 0.2], [-0.85, 0.6, 4.9, 0.2], [0.3, 0.85, 5.5, 0.17], [-0.35, 0.8, 5.6, 0.18]]) l.rumpf([[z + r, y, 0.02, 0.02], [z + r * 0.5, y, r * 0.8, r * 0.4], [z, y, r, r * 0.5], [z - r * 0.6, y, r * 0.7, r * 0.4], [z - r, y, 0.02, 0.02]], (o, q, i) => i % 3 ? 0xcfc8b2 : 0xa9a28c, 7, 1);
  return l.netz(false, 0.28);
}
// Buckelwal, 13 m: dunkler Rücken, weißer Bauch mit Furchen, sehr lange weiße Brustflossen, kleine Finne
function buckelwal() {
  const l = new Leib().rumpf([[6.6, -0.2, 0.05, 0.05], [6, -0.15, 0.7, 0.45], [4.6, -0.1, 1.2, 0.95], [2.8, -0.2, 1.5, 1.4], [0.6, -0.1, 1.5, 1.45], [-1.8, 0.05, 1.15, 1.15], [-4, 0.15, 0.62, 0.7], [-5.6, 0.2, 0.28, 0.38], [-6.5, 0.2, 0.12, 0.16]], (o, z, i) => z > -1 && o < -0.25 ? (i % 2 ? 0xd9dcd8 : 0x9aa2a4) : 0x2b3238, 24, 5);
  l.flosse([0, 1.05, -1.7], [0, 0.95, -2.9], [0, 1.62, -2.9], 0.09, 0x2b3238); for (const e of [-1, 1]) { l.flosse([e * 0.12, 0.22, -5.8], [e * 0.08, 0.22, -6.7], [e * 2.2, 0.3, -7.3], 0.08, 0x30373d, 0.15); l.flosse([e * 1.25, -0.6, 3], [e * 1.25, -0.7, 2], [e * 4.6, -1, 0.7], 0.12, 0xdfe2de, 0.05); } return l.netz(false, 0.3);
}
// Weißer Hai, 4,5 m
function hai() {
  const g = 0x59656b, l = new Leib().rumpf([[2.3, 0.02, 0.02, 0.02], [2.05, 0, 0.2, 0.16], [1.5, 0, 0.38, 0.36], [0.6, 0, 0.5, 0.52], [-0.4, 0, 0.42, 0.46], [-1.4, 0.03, 0.2, 0.24], [-2, 0.05, 0.1, 0.09], [-2.2, 0.05, 0.05, 0.07]], (o, z) => o > -0.12 + 0.06 * Math.sin(z * 9) ? g : 0xe4e6e1, 16, 4);
  l.flosse([0, 0.4, 0.72], [0, 0.4, -0.22], [0, 1.46, -0.46], 0.055, g, 0.3).flosse([0, 0.05, -1.95], [0, 0.05, -2.25], [0, 0.78, -2.65], 0.03, g, 0.35).flosse([0, 0.06, -1.95], [0, 0.03, -2.25], [0, -0.72, -2.6], 0.03, g, 0.3).flosse([0, 0.22, -1.35], [0, 0.2, -1.5], [0, 0.36, -1.58], 0.015, g); for (const e of [-1, 1]) { l.flosse([e * 0.4, -0.14, 0.95], [e * 0.38, -0.16, 0.4], [e * 1.25, -0.42, 0.1], 0.035, g, 0.25); l.rumpf([[1.87, 0.09, 0.005, 0.005], [1.83, 0.09, 0.27, 0.035], [1.79, 0.09, 0.005, 0.005]], () => 0x0a0b0c, 8, 2); } return l.netz(true, 0.4);
}
// Schwarzdelfin (Dusky), 1,8 m: grauer Rücken, heller Bauch und helle Streifen zum Schwanz
function delfin() {
  const l = new Leib().rumpf([[0.95, -0.03, 0.02, 0.02], [0.86, -0.03, 0.05, 0.04], [0.74, 0, 0.12, 0.13], [0.45, 0, 0.19, 0.2], [0.05, 0, 0.2, 0.22], [-0.4, 0.02, 0.12, 0.15], [-0.75, 0.03, 0.045, 0.07], [-0.9, 0.03, 0.025, 0.035]], (o, z) => o < -0.2 ? 0xe9ebe8 : o < 0.35 && z < 0.1 ? 0x9aa5ab : 0x2d3840, 14, 4);
  l.flosse([0, 0.19, 0.12], [0, 0.18, -0.14], [0, 0.46, -0.2], 0.02, 0x27323a); for (const e of [-1, 1]) { l.flosse([e * 0.02, 0.03, -0.78], [e * 0.02, 0.03, -0.92], [e * 0.27, 0.04, -1.02], 0.015, 0x27323a, 0.1); l.flosse([e * 0.15, -0.08, 0.5], [e * 0.15, -0.09, 0.35], [e * 0.34, -0.22, 0.24], 0.02, 0x27323a); } return l.netz(false, 0.22);
}
// Südafrikanischer Seebär, 1,9 m: braun, spitze Schnauze
function robbe() {
  const l = new Leib().rumpf([[0.95, 0.03, 0.02, 0.02], [0.9, 0.03, 0.05, 0.05], [0.76, 0.06, 0.12, 0.13], [0.55, 0.02, 0.14, 0.15], [0.2, 0, 0.25, 0.25], [-0.2, 0, 0.23, 0.22], [-0.65, 0, 0.1, 0.1], [-0.85, 0, 0.04, 0.05]], o => o > -0.3 ? 0x4a3a2c : 0x7d6850, 12, 4);
  for (const e of [-1, 1]) { l.flosse([e * 0.05, 0, -0.75], [e * 0.03, 0, -0.88], [e * 0.2, 0, -1.15], 0.015, 0x2c221a); l.flosse([e * 0.2, -0.1, 0.36], [e * 0.2, -0.1, 0.14], [e * 0.55, -0.16, -0.05], 0.02, 0x2c221a); l.flosse([e * 0.11, 0.11, 0.72], [e * 0.11, 0.11, 0.69], [e * 0.15, 0.08, 0.64], 0.01, 0x2c221a); } return l.netz(false, 0.5);
}
// Seehund, bis 1,8 m: rundlich, grau bis sandbraun mit dunklen Flecken, runder Kopf ohne Ohren
function seehund(i) {
  const g = [0x8b8578, 0x77736b, 0x9b907c, 0x66645f][i % 4], k = 0.82 + (i * 7 % 5) * 0.045, l = new Leib().rumpf([[0.93, 0.04, 0.02, 0.02], [0.89, 0.04, 0.07, 0.06], [0.76, 0.08, 0.125, 0.125], [0.58, 0.03, 0.15, 0.15], [0.25, 0, 0.27, 0.24], [-0.15, 0, 0.28, 0.24], [-0.55, 0, 0.15, 0.14], [-0.8, 0, 0.06, 0.06]], (o, z, n) => (o < -0.35 ? 0xb9b1a0 : Math.sin(z * 31 + n * 5.3 + i) * Math.sin(z * 17 - n * 3.1) > 0.42 ? mix(g, 0x2b2a28, 0.55) : g), 14, 5);
  for (const e of [-1, 1]) { l.flosse([e * 0.04, 0, -0.72], [e * 0.02, 0, -0.84], [e * 0.17, 0.02, -1.1], 0.02, 0x4a4742); l.flosse([e * 0.22, -0.1, 0.36], [e * 0.22, -0.1, 0.18], [e * 0.42, -0.17, 0.06], 0.02, 0x4a4742); l.rumpf([[0.86, 0.1, 0.004, 0.004], [0.845, 0.1, 0.02, 0.02], [0.825, 0.1, 0.004, 0.004]].map(r => r), () => 0x0c0c0c, 6, 1); }
  const n = l.netz(false, 0.55); n.o.scale.setScalar(k); return n;
}

// ---------- Verhalten ----------
// zone: Abstand vom Strand in m, ab dem es sie gibt. weit: So weit vom Fahrer dürfen sie sein, danach tauchen sie woanders auf. lang: halbe Länge
export const ARTEN = {
  suedkaper: { bau: suedkaper, zone: 750, weit: 420, lang: 7, v: 1.6, n: 'Südkaper' }, buckelwal: { bau: buckelwal, zone: 900, weit: 460, lang: 6.6, v: 2.6, n: 'Buckelwal' },
  hai: { bau: hai, zone: 520, weit: 240, lang: 2.3, v: 3, n: 'Weißer Hai' }, delfin: { bau: delfin, zone: 230, weit: 220, lang: 0.95, v: 7.5, n: 'Delfine' }, robbe: { bau: robbe, zone: 160, weit: 200, lang: 0.95, v: 2.2, n: 'Robbe' },
  seehund: { bau: seehund, zone: -1e9, weit: 1e9, sicht: 130, lang: 0.93, v: 1.5, n: 'Seehund' },
};
const WAL = a => a === 'suedkaper' || a === 'buckelwal';

export class Meer {
  constructor(scene, spritz, schaum) { this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.alle = []; this.gruppen = {}; this.spritz = spritz; this.schaum = schaum; this.gesehen = {}; }
  // liste: { suedkaper: 2, … }, null: hier gibt es keine Tiere. baenke: Sandbänke der Seehunde als [x, z, Halbmesser, Zahl]
  setzen(liste, tief, baenke = []) {
    this.g.visible = !!liste; this.tief = tief; this.gesehen = {}; for (const a of this.alle) { a.da = false; a.o.visible = false; } this.alle = []; if (!liste) return; const key = JSON.stringify(liste); this.alle = this.gruppen[key] ||= [];
    if (!this.alle.length) for (const [art, n] of Object.entries(liste)) for (let i = 0; i < n; i++) { const { o, u } = ARTEN[art].bau(i); o.rotation.order = 'YXZ'; this.g.add(o); this.alle.push({ art, i, o, u, A: ARTEN[art] }); }
    for (const a of this.alle) { a.da = false; a.o.visible = false; a.warte = a.i * 2 + Math.random() * 5; }
    const S = this.alle.filter(a => a.art === 'seehund'); for (const [x, z, r, n] of baenke) for (let i = 0, erst = null; i < n && S.length; i++) { const a = S.shift(); for (let k = 0; k < 400; k++) { const w = Math.random() * TAU, q = r * Math.sqrt(Math.random()), X = x + Math.sin(w) * q, Z = z + Math.cos(w) * q; if (tief(X, Z) > -0.07 || k < 300 && (tief(X, Z) < -0.22 || erst && Math.hypot(X - erst[0], Z - erst[1]) > 8 + k / 15) /* als Rudel, fluchtbereit nah an der Wasserlinie */ || this.alle.some(b => b.da && b.heim && Math.hypot(b.x - X, b.z - Z) < 2.4)) continue; erst ||= [X, Z]; Object.assign(a, { x: X, z: Z, heim: [X, Z], yaw: Math.random() * TAU, da: true, t: Math.random() * 20, tu: 'ruht', nick: 0, roll: 0, lage: -0.4, weg: 0, scheu: 26 + Math.random() * 22 }); break; } }
  }
  // Neue Stelle suchen: vor dem Fahrer, weit genug weg und weit genug draußen
  auf(a, P) {
    const fuehrt = a.art === 'delfin' && a.i && this.alle.find(q => q.art === 'delfin' && !q.i); if (fuehrt) { if (!fuehrt.da) return false; Object.assign(a, { x: fuehrt.x + rr(6), z: fuehrt.z + rr(6), yaw: fuehrt.yaw, da: true, t: a.i * 0.9, tu: 'zieh', y: -3 }); return true; }
    const w = a.A.weit * (WAL(a.art) ? 0.6 : 1), r0 = WAL(a.art) ? 60 : a.art === 'hai' ? 45 : 35;
    for (let i = 0; i < 12; i++) { const b = Math.atan2(P.vx || 0, P.vz || 0) + rr(1.5), r = r0 + Math.random() * (w * 0.6 - r0), x = P.x + Math.sin(b) * r, z = P.z + Math.cos(b) * r; if (-z < a.A.zone || this.tief(x, z) < a.A.lang * 0.75) continue; Object.assign(a, { x, z, yaw: Math.random() * TAU, v: a.A.v, da: true, t: Math.random() * 5, tu: 'zieh', y: -a.A.lang, naechst: 6 + Math.random() * 14 }); return true; }
    return false;
  }
  // Liefert die Art, die man gerade zum ersten Mal gut sieht
  step(dt, time, P, hoehe) {
    if (!this.g.visible || !dt) return null; let neu = null;
    for (const a of this.alle) {
      const { A, o, u } = a; if (!a.da) { o.visible = false; if (a.art === 'seehund') continue; if ((a.warte -= dt) < 0 && !this.auf(a, P)) a.warte = 1.5; continue; }
      const dx = P.x - a.x, dz = P.z - a.z, d = Math.hypot(dx, dz); if (d > A.weit || -a.z < A.zone * 0.8) { a.da = false; a.warte = 1 + Math.random() * 4; continue; }
      a.t += dt; this[a.art === 'seehund' ? 'seehund' : a.art === 'hai' ? 'hai' : a.art === 'delfin' ? 'delfin' : a.art === 'robbe' ? 'robbe' : 'wal'](a, dt, P, d, dx, dz, a.art === 'hai' ? Math.min(...[-1.4, 0, 1.4].map(q => hoehe(a.x + Math.sin(a.yaw) * q, a.z + Math.cos(a.yaw) * q))) : hoehe(a.x, a.z)); /* beim Hai zählt das Wellental, sonst käme der Rücken heraus */
      o.visible = true; o.position.set(a.x, a.hy, a.z); o.rotation.set(-(a.nick || 0), a.yaw, a.roll || 0); u.ph.value += dt * (a.schlag || 1); u.bieg.value = a.bieg || 0;
      if (!this.gesehen[a.art] && a.zeigt && d < (A.sicht || A.weit * 0.45)) { this.gesehen[a.art] = true; neu = a; }
    }
    return neu;
  }
  // Kurs auf Winkel w einschlagen
  dreh(a, w, k, dt) { const q = clamp(wrap(w - a.yaw), -k, k); a.yaw += q * dt; a.x += Math.sin(a.yaw) * a.v * dt; a.z += Math.cos(a.yaw) * a.v * dt; return q; }
  platsch(a, n, v, weit = 1) { const f = Math.sin(a.yaw), c = Math.cos(a.yaw); for (let i = 0; i < n; i++) { const s = rr(a.A.lang * weit); this.spritz(a.x + f * s + rr(1), 0.2, a.z + c * s + rr(1), rr(v * 0.6), v * (0.4 + Math.random() * 0.7), rr(v * 0.6), 0.25 + Math.random() * 0.12 * a.A.lang, 1 + Math.random() * 0.8); } for (let i = 0; i < n / 3; i++) this.schaum(a.x + f * rr(a.A.lang), a.z + c * rr(a.A.lang), 1.5 + a.A.lang * 0.3); }
  // Wal: atmet dreimal an der Oberfläche, krümmt den Rücken, hebt die Fluke und taucht ab. Ab und zu springt er
  wal(a, dt, P, d, dx, dz, y) {
    const L = a.A.lang, weg = d < 40 ? Math.atan2(-dx, -dz) : a.yaw + 0.05 * Math.sin(a.t * 0.1); a.schlag = 0.9; a.u.amp.value = 0.035; a.roll = 0; a.bieg = 0; a.zeigt = false;
    if (a.tu === 'zieh') { a.v = a.A.v; this.dreh(a, weg, d < 40 ? 0.12 : 0.03, dt); const q = (a.t % 9) / 9, s = Math.sin(Math.PI * clamp(q * 1.7, 0, 1)); a.hy = y + lerp(-L * 0.5, -L * 0.055, s); a.nick = 0.1 * Math.cos(Math.PI * clamp(q * 1.7, 0, 1)) * (q < 0.59 ? 1 : 0); a.zeigt = s > 0.8;
      if (q > 0.2 && a.blas !== Math.floor(a.t / 9)) { a.blas = Math.floor(a.t / 9); const f = L * 0.62, x = a.x + Math.sin(a.yaw) * f, z = a.z + Math.cos(a.yaw) * f; for (let i = 0; i < 26; i++) for (const e of a.art === 'suedkaper' ? [-1, 1] : [0]) this.spritz(x, y + 0.7, z, Math.cos(a.yaw) * e * 1.7 + rr(0.5), 7 + Math.random() * 5, -Math.sin(a.yaw) * e * 1.7 + rr(0.5), 0.5 + Math.random() * 0.5, 1.5 + Math.random() * 0.8, 1); } /* der Südkaper bläst v-förmig */
      if (a.t > 27) { a.t = 0; a.blas = -1; a.tu = Math.random() < (a.art === 'buckelwal' ? 0.6 : 0.4) && d > 45 ? 'anlauf' : 'fluke'; } }
    else if (a.tu === 'fluke') { const q = a.t / 6.5; a.v = 1.2; this.dreh(a, weg, 0.02, dt); a.nick = -1.25 * ss(0.1, 0.62, q); a.bieg = 0.3 * Math.sin(Math.PI * clamp(q * 1.5, 0, 1)); a.hy = y - L * lerp(0.1, 0.62, ss(0.1, 0.55, q)) - L * 1.7 * ss(0.68, 1, q); a.zeigt = q > 0.35 && q < 0.75; if (q > 0.45 && q < 0.72 && Math.random() < dt * 25) this.spritz(a.x - Math.sin(a.yaw) * L * 0.3 + rr(2), y + 2 + Math.random() * 2, a.z - Math.cos(a.yaw) * L * 0.3 + rr(2), 0, -0.5, 0, 0.12, 0.8); if (q >= 1) { a.tu = 'tief'; a.t = 0; a.naechst = 8 + Math.random() * 12; } }
    else if (a.tu === 'tief') { a.hy = y - L * 2.2; a.v = a.A.v * 1.6; this.dreh(a, weg + 0.3, 0.1, dt); a.nick = 0; if (a.t > a.naechst) { a.tu = 'zieh'; a.t = 0; a.blas = -1; } }
    else if (a.tu === 'anlauf') { a.v = a.A.v * 1.5; this.dreh(a, weg, 0.03, dt); a.hy = y - L * lerp(0.4, 1.5, ss(0, 3, a.t)); a.nick = 1.1 * ss(1.5, 3.5, a.t); a.schlag = 4; if (a.t > 3.6) { a.tu = 'sprung'; a.t = 0; a.raus = a.rein = false; a.ks = Math.random() < 0.5 ? -1 : 1; } }
    else { const T = 3.4, q = a.t / T, h = 4 * q * (1 - q); a.v = 3; this.dreh(a, a.yaw, 0, dt); a.hy = y + L * (-1.5 + 1.85 * h) + (q > 0.55 ? L * 0.25 * Math.sin(Math.PI * (q - 0.55) / 0.45) : 0); a.nick = 1.15 - 1.55 * ss(0.42, 0.95, q); a.roll = a.ks * 2.2 * ss(0.3, 0.8, q); a.zeigt = h > 0.6; // er kommt steil heraus, dreht sich und fällt auf den Rücken
      if (q > 0.24 && !a.raus) { a.raus = true; this.platsch(a, 40, 6, 0.4); } if (q > 0.76 && !a.rein) { a.rein = true; this.platsch(a, 130, 11); a.knall = true; } if (q >= 1) { a.tu = 'tief'; a.t = 0; a.naechst = 5 + Math.random() * 8; } }
  }
  // Hai: Die Finne schneidet durchs Wasser. Er kommt neugierig näher, umkreist den Fahrer mit Abstand und zieht wieder ab. Mehr als die Flosse sieht man nicht
  hai(a, dt, P, d, dx, dz, y) {
    a.u.amp.value = 0.09; a.zeigt = true;
    const kreis = 11 + 4 * a.i, zu = Math.atan2(dx, dz), s = a.i % 2 ? 1 : -1, ziel = a.t < 22 ? zu + s * (Math.PI / 2 + clamp((kreis - d) / 14, -1.3, 0.9)) : zu + Math.PI + s * 0.5, q = this.dreh(a, ziel, 0.75, dt), v = Math.hypot(P.vx || 0, P.vz || 0); a.v = lerp(a.v ?? 3, clamp(d > kreis * 2 && a.t < 22 ? v * 0.85 + 1 : 3, 2.6, 8.5), Math.min(1, dt)); a.schlag = 2.2 + a.v * 0.9; a.roll = -q * 0.25; a.nick = 0;
    const hoch = a.t > 36 ? 0 : 1; a.lage = lerp(a.lage ?? -3, hoch ? -0.78 : -3.5, Math.min(1, dt * 0.7)); a.hy = y + a.lage + 0.05 * Math.sin(a.t * 1.3); if (a.t > 44) a.t = 0; if (hoch && a.lage > -1 && a.v > 3.5 && Math.random() < dt * 5) this.schaum(a.x, a.z, 0.5);
  }
  // Delfine: eine Schule springt neben dem Fahrer her und reitet mit
  delfin(a, dt, P, d, dx, dz, y) {
    const v = Math.hypot(P.vx || 0, P.vz || 0), k = P.vx || P.vz ? Math.atan2(P.vx, P.vz) : a.yaw, s = a.i % 2 ? 1 : -1, q = 7 + 2.6 * a.i, X = P.x + Math.cos(k) * s * q + Math.sin(k) * (5 - a.i * 2.2), Z = P.z - Math.sin(k) * s * q + Math.cos(k) * (5 - a.i * 2.2), e = Math.hypot(X - a.x, Z - a.z), mit = Math.sin(a.i * 0.2 + a.t * 0.055) > -0.35 && -P.z > a.A.zone; /* zwischendurch ziehen sie ihrer Wege */
    a.v = lerp(a.v ?? 6, mit ? clamp(v + (e - 3) * 0.35 * Math.cos(wrap(Math.atan2(X - a.x, Z - a.z) - k)), 4, 14) : 5.5, Math.min(1, dt * 1.2)); this.dreh(a, mit ? (e > 9 ? Math.atan2(X - a.x, Z - a.z) : k + clamp((Math.cos(k) * (X - a.x) - Math.sin(k) * (Z - a.z)) * 0.08, -0.5, 0.5)) : a.yaw + 0.15 * Math.sin(a.t * 0.3), 1.6, dt);
    const T = 2.3 + 0.25 * (a.i % 3), p = ((a.t + a.i * 0.55) % T) / T, o = p < 0.42, h = o ? Math.sin(Math.PI * p / 0.42) : -Math.sin(Math.PI * (p - 0.42) / 0.58), H = (0.55 + 0.75 * ((a.i * 0.37 + Math.floor(a.t / T) * 0.29) % 1)); a.hy = y + (o ? h * H : h * 0.9) - 0.12; a.nick = 0.75 * Math.cos(o ? Math.PI * p / 0.42 : Math.PI + Math.PI * (p - 0.42) / 0.58); a.bieg = o ? 0.16 * h : 0; a.u.amp.value = 0.09; a.schlag = 11; a.roll = 0; a.zeigt = o; if (o !== a.oben) { a.oben = o; if (d < 90) for (let i = 0; i < 5; i++) this.spritz(a.x + rr(0.3), y + 0.1, a.z + rr(0.3), Math.sin(a.yaw) * 2 + rr(1), 1.5 + Math.random() * 2, Math.cos(a.yaw) * 2 + rr(1), 0.12 + Math.random() * 0.1, 0.7); }
  }
  // Robbe: treibt mit dem Kopf über Wasser, schaut dem Fahrer nach und taucht weg, wenn er zu nahe kommt
  robbe(a, dt, P, d, dx, dz, y) {
    const flucht = d < 14 || a.weg > 0; a.weg = d < 14 ? 5 : Math.max(0, (a.weg || 0) - dt); a.v = lerp(a.v ?? 0, flucht ? 5 : 0.25, Math.min(1, dt * 2)); this.dreh(a, flucht ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz), flucht ? 2.5 : 1, dt); a.lage = lerp(a.lage ?? -1, flucht ? -1.6 : -0.42, Math.min(1, dt * 1.6)); a.nick = lerp(a.nick || 0, flucht ? -0.2 : 0.95, Math.min(1, dt * 2)); a.hy = y + a.lage + 0.04 * Math.sin(a.t * 1.7); a.roll = 0; a.bieg = 0.12; a.u.amp.value = 0.06; a.schlag = flucht ? 10 : 2; a.zeigt = !flucht;
  }
  hinab(a) { const e = 4, x = this.tief(a.x + e, a.z) - this.tief(a.x - e, a.z), z = this.tief(a.x, a.z + e) - this.tief(a.x, a.z - e), l = Math.hypot(x, z) || 1; return [x / l, z / l]; } // Richtung ins Tiefe
  // Seehund: ruht mit erhobenem Kopf und Schwanz auf der Bank. Kommt jemand zu nahe, robbt er ins Wasser, schaut von dort zu und kehrt zurück, wenn es ruhig ist
  seehund(a, dt, P, d, dx, dz, y) {
    const t = this.tief(a.x, a.z), sand = -t, u = a.u, robben = v => { a.v = v * (0.55 + 0.45 * Math.sin(a.t * 8)); a.hy = Math.max(sand + 0.2 + 0.07 * Math.max(0, Math.sin(a.t * 8)), y - 0.3); a.bieg = -0.16 + 0.16 * Math.sin(a.t * 8); a.nick = lerp(a.nick || 0, 0.06, Math.min(1, dt * 4)); };
    if (a.tu === 'ruht') { const wach = d < 110 || Math.sin(a.t * 0.23 + a.i) > 0.45; a.v = 0; a.schlag = 0; u.amp.value = 0; a.hy = sand + 0.19; a.bieg = lerp(a.bieg || 0, wach ? -0.34 - 0.03 * Math.sin(a.t * 0.9) : -0.06, Math.min(1, dt * 1.4)); a.nick = 0; a.roll = lerp(a.roll || 0, wach ? 0 : 0.35 * Math.sin(a.i * 2.3), Math.min(1, dt)); a.zeigt = true; if (d < a.scheu || d < 110 && Math.random() < dt * 0.7 && this.alle.some(b => b.tu === 'flucht' && b.da && Math.hypot(b.x - a.x, b.z - a.z) < 22)) { a.tu = 'flucht'; a.t = 0; } return; } // Flucht steckt die Nachbarn an
    if (a.tu === 'flucht') { const [gx, gz] = this.hinab(a), k = Math.max(d, 1); a.roll = 0; robben(t > 0.25 ? 4.2 : 3.2); this.dreh(a, Math.atan2(gx * 1.4 - dx / k, gz * 1.4 - dz / k) + 0.5 * Math.sin(a.i * 2.4), 2.4, dt); /* jeder etwas anders, sonst laufen alle auf denselben Punkt */ a.zeigt = true; if (t > 0.45) { a.tu = 'schwimmt'; a.t = 0; a.v = 3; a.lage = -0.4; this.schaum(a.x, a.z, 0.8); } return; }
    if (a.tu === 'schwimmt') { this.robbe(a, dt, P, d, dx, dz, y); a.zeigt = false; for (const b of this.alle) { const q = Math.hypot(a.x - b.x, a.z - b.z); if (b.tu === 'schwimmt' && q > 0 && q < 2.5) { a.x += (a.x - b.x) / q * dt * 0.6; a.z += (a.z - b.z) / q * dt * 0.6; } } if (t < 0.7 + a.i % 6 * 0.13) { a.v = Math.max(a.v, 0.8); this.dreh(a, Math.atan2(...this.hinab(a)), 4, dt); } if (Math.hypot(a.x - a.heim[0], a.z - a.heim[1]) > 110 || a.t > 25 && d > 130) { if (d > 70) { a.tu = 'heim'; a.t = 0; } } return; }
    const hx = a.heim[0] - a.x, hz = a.heim[1] - a.z; a.roll = 0; a.schlag = 6; if (t > 0.45) { a.v = 2; a.hy = y - 0.36; a.nick = 0.25; a.bieg = 0; u.amp.value = 0.06; } else { u.amp.value = 0; robben(1.8); } this.dreh(a, Math.atan2(hx, hz), 2.5, dt); a.zeigt = false; if (d < a.scheu) { a.tu = t > 0.45 ? 'schwimmt' : 'flucht'; a.t = 0; } else if (Math.hypot(hx, hz) < 0.8) { a.tu = 'ruht'; a.t = Math.random() * 20; }
  }
  // Wal im Weg? Liefert ihn, wenn der Fahrer gegen seinen Rücken fährt
  rammt(P) { if (!this.g.visible || P.air) return null; for (const a of this.alle) { if (!a.da || !WAL(a.art) || !a.zeigt) continue; const dx = P.x - a.x, dz = P.z - a.z, l = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw), q = dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw); if (Math.abs(l) < a.A.lang * 0.75 && Math.abs(q) < 2) return a; } return null; }
}
