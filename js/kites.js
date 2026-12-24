// Kites: Kennwerte je Bauart und ihre Modelle, vom Tubekite mit Latten bis zur Matte mit Kammern
import * as THREE from 'three';
import { canvas } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
// n, d: Name und Zeile im Menü. m: Größen je Wind (klein, passt, groß).
// Flug, alles im Verhältnis zum Freeride-Kite: E Gleitzahl, C Auftrieb, T Drehen, R Radius im Loop, Z Zug im Loop, H Absprung, B Sinken im einfachen Modus
// (die Matte trägt weiter), D Driften mit loser Leine, S so lange hält er lose Leinen aus, bevor er stallt, hoch: so viel Höhe (rad) läuft das Board mehr, takt: Dauer der S-Kurve
export const KITE = {
  freeride: { n: 'Freeride', d: 'fünf Latten, springt hoch', m: { 12: [14, 17, 19], 18: [10, 12, 14], 25: [7, 9, 11], 33: [5, 6, 7] }, E: 1, C: 1, T: 1, R: 1, Z: 1, H: 1, B: 1, D: 1, S: 1, hoch: 0, takt: 1,
    form: { ar: 5.5, spitze: 0.27, p: 2.25, pfeil: 1.62, q: 2.1, bogen: 1.4, rund: 0.62, wolb: 0.23, rohr: [0.135, 0.05], latten: [-0.74, -0.4, 0, 0.4, 0.74], bauch: 0.085, waage: [0.15, 0.36, 0.6] }, farbe: { tuch: '#e2572b', feld: '#f3f0e7', spitze: '#14303c', kante: '#1a2126', rohr: 0x1b2329, naht: 0xf0b429, ende: 0xe2572b } },
  wave: { n: 'Wave', d: 'drei Latten, dreht eng, driftet', m: { 12: [12, 14, 17], 18: [8, 10, 12], 25: [6, 8, 9], 33: [4, 5, 6] }, E: 0.94, C: 0.97, T: 1.32, R: 0.8, Z: 0.86, H: 0.84, B: 1.06, D: 2.2, S: 1.7, hoch: -0.03, takt: 0.82,
    form: { ar: 4.5, spitze: 0.33, p: 2.5, pfeil: 1.5, q: 1.9, bogen: 1.45, rund: 0.7, wolb: 0.25, rohr: [0.145, 0.055], latten: [-0.56, 0, 0.56], bauch: 0.12, waage: [0.2, 0.5] }, farbe: { tuch: '#1f8f96', feld: '#f0b429', spitze: '#f3f0e7', kante: '#12323f', rohr: 0xdfe3e2, naht: 0x12323f, ende: 0xf0b429 } },
  c: { n: 'C-Kite', d: 'direkt, harter Loop, viel Pop', m: { 12: [14, 17, 19], 18: [10, 12, 14], 25: [7, 9, 11], 33: [5, 6, 7] }, E: 0.95, C: 1, T: 1.16, R: 0.88, Z: 1.24, H: 0.88, B: 1.12, D: 0.75, S: 0.85, hoch: -0.04, takt: 0.92,
    form: { ar: 5, spitze: 0.52, p: 3.4, pfeil: 0.72, q: 2.4, bogen: 1.74, rund: 0.86, wolb: 0.26, rohr: [0.14, 0.075], latten: [-0.8, -0.42, 0, 0.42, 0.8], bauch: 0.07, waage: null }, farbe: { tuch: '#f0b429', feld: '#14303c', spitze: '#e2572b', kante: '#f3f0e7', rohr: 0x20262c, naht: 0xe2572b, ende: 0xf3f0e7 } },
  matte: { n: 'Matte', d: 'gleitet weit, stark bei wenig Wind', m: { 12: [15, 18, 21], 18: [10, 12, 15], 25: [6, 8, 10], 33: [4, 5, 6] }, E: 1.22, C: 1.15, T: 0.72, R: 1.34, Z: 0.8, H: 1, B: 0.72, D: 0.7, S: 0.75, hoch: 0.07, takt: 1.3,
    form: { ar: 6.3, spitze: 0.2, p: 2.1, pfeil: 0.78, q: 2.2, bogen: 1.16, rund: 1, wolb: 0.05, dick: 0.15, zellen: 47 }, farbe: { tuch: '#e2572b', feld: '#f3f0e7', spitze: '#14303c', kante: '#f0b429' } },
};
const FL = 18.75; // Tuchfläche des Modells, damit der Maßstab in draw für jede Bauart stimmt

// Grundriss und Bogen: a läuft von -1 bis 1 über die flache Spannweite, v von der Anströmkante (0) zur Abströmkante (1)
function flaeche(f) {
  const N = 80, zu = a => Math.pow(1 - Math.pow(Math.abs(a), f.p) * (1 - Math.pow(f.spitze, 1 / 0.7)), 0.7); let m = 0; for (let i = 0; i < N; i++) m += zu((i + 0.5) / N) / N;
  const B = Math.sqrt(f.ar * FL) / 2, c0 = FL / (2 * B * m), w = a => f.bogen * (f.rund * a + (1 - f.rund) * a * a * a), px = [0], py = [0]; for (let i = 0; i < N; i++) { const t = w((i + 0.5) / N); px.push(px[i] + Math.cos(t) * B / N); py.push(py[i] - Math.sin(t) * B / N); }
  const ab = (T, a) => { const q = Math.min(Math.abs(a), 1) * N, i = Math.min(N - 1, q | 0); return lerp(T[i], T[i + 1], q - i); }, S = Math.sign, z0 = c0 * 0.44, le = a => z0 - f.pfeil * Math.pow(Math.abs(a), f.q), ch = a => c0 * zu(a), nor = a => { const t = w(Math.abs(a)) * S(a); return V(Math.sin(t), Math.cos(t), 0); };
  return { B, c0, le, ch, nor, at: (a, v = 0, b = 0) => nor(a).multiplyScalar(b).add(V(ab(px, a) * S(a), ab(py, a), le(a) - v * ch(a))) };
}
// Netz aus Rohren und Flicken, Farbe in den Eckpunkten: ein Aufruf für das ganze Gestell
class Netz {
  p = []; n = []; c = []; ix = [];
  // P(t): Mitte, r(t): Halbmesser, N(t): Richtung nach außen, ts: Liste [t, Farbe]
  rohr(P, r, N, ts, m = 8) {
    const b0 = this.p.length / 3, e = 1e-3, k = new THREE.Color(); ts.forEach(([t, col]) => { const o = P(t), T = P(t + e).sub(P(t - e)).normalize(), n = N(t).clone().addScaledVector(T, -N(t).dot(T)).normalize(), b = V().crossVectors(T, n), R = r(t); k.set(col);
      for (let j = 0; j <= m; j++) { const w = j / m * TAU, d = n.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); this.p.push(o.x + d.x * R, o.y + d.y * R, o.z + d.z * R); this.n.push(d.x, d.y, d.z); this.c.push(k.r, k.g, k.b); } });
    for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < m; j++) { const a = b0 + i * (m + 1) + j, q = a + m + 1; this.ix.push(a, a + 1, q, a + 1, q + 1, q); }
  }
  flick(pts, n, col) { const b = this.p.length / 3, k = new THREE.Color(col); for (const p of pts) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); } for (let i = 1; i < pts.length - 1; i++) this.ix.push(b, b + i, b + i + 1); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.ix); return g; }
}
// Verformung im Shader, für Tuch und Gestell gleich: Lenken verdreht den Kite über die Spannweite, unter Last wölbt sich das Tuch zwischen den Latten, lose flattert die Abströmkante
const zerr = 'uniform float kt,kf,kl,ks;\n', dreh = 'float kx=clamp(transformed.x*.24,-1.2,1.2);transformed.y+=ks*kx*abs(kx)*(transformed.z-.5);transformed.z-=abs(ks)*.18*max(0.,kx*sign(ks))*abs(kx);';
const huelle = (m, u, tuch) => { m.onBeforeCompile = s => { s.uniforms.kt = u.t; s.uniforms.kf = u.f; s.uniforms.kl = u.l; s.uniforms.ks = u.s; s.vertexShader = zerr + (tuch ? 'attribute vec2 wf;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${tuch ? 'transformed+=normal*(wf.y*kl+kf*wf.x*wf.x*(.07*sin(uv.x*76.+kt*34.)+.045*sin(uv.x*33.-kt*23.+wf.x*5.)));' : ''}${dreh}`); }; return m; };
const faden = seg => { const q = new Float32Array(seg.length * 6); seg.forEach(([a, b], i) => { a.toArray(q, i * 6); b.toArray(q, i * 6 + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x20303a, transparent: true, opacity: 0.6 })); l.frustumCulled = false; return l; };
const gitter = (p, uv, wf, ix) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', p, 3], ['uv', uv, 2], ['wf', wf, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(ix); g.computeVertexNormals(); return g; };

// g: Modell (erstes Kind ist das Tuch, nur das trägt eine Textur), u: Uniforms, tip/mid: Ansatz der Steuer- und Frontleinen, hand(q): Griff des Helfers an der Anströmkante
export function buildKite(art, stoff, groesse) {
  const S = KITE[art] || KITE.freeride, f = S.form, F = flaeche(f), u = { t: { value: 0 }, f: { value: 0.3 }, l: { value: 0.8 }, s: { value: 0 } }, k = (f.zellen ? matte : tube)(S, f, F, u, stoff, groesse);
  k.g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); const xyz = v => [v.x, v.y, v.z]; return { g: k.g, u, art, tip: xyz(k.tip), mid: xyz(k.mid), hand: q => xyz(F.at(q * 0.5, 0, 0)) };
}
function tube(S, f, F, u, stoff, groesse) {
  const g = new THREE.Group(), K = S.farbe, L = f.latten, rl = a => lerp(f.rohr[0], f.rohr[1], Math.pow(Math.abs(a), 1.4));
  // Profil: tangential vom Rohr weg, vorn am dicksten, zur Abströmkante flach. Zwischen den Latten steht das Tuch als Bauch heraus
  const prof = (a, v) => rl(a) * 0.92 * (1 - v) + f.wolb * F.ch(a) / F.c0 * Math.sin(Math.PI * Math.pow(Math.min(v, 1), 0.62)), kn = [-1, ...L, 1], bauch = (a, v) => { let i = 0; while (i < kn.length - 2 && a > kn[i + 1]) i++; const m = (a - kn[i]) / (kn[i + 1] - kn[i]) * 2 - 1, b = (kn[i + 1] - kn[i]) / 0.36; return f.bauch * Math.min(b, 1.4) * (1 - m * m) * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.7)); };
  const as = []; for (let i = 0; i < kn.length - 1; i++) { const n = Math.max(6, Math.round((kn[i + 1] - kn[i]) * 26)); for (let j = 0; j < n; j++) as.push(lerp(kn[i], kn[i + 1], j / n)); } as.push(1);
  const nv = 10, p = [], uv = [], wf = [], ix = [], q = V(); for (const a of as) for (let j = 0; j <= nv; j++) { const v = Math.pow(j / nv, 1.25), b = bauch(a, v); q.copy(F.at(a, v, prof(a, v) + b * 0.45)); p.push(q.x, q.y, q.z); uv.push(a / 2 + 0.5, 1 - v); wf.push(v, b * 0.55); }
  for (let i = 0; i < as.length - 1; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); }
  const tx = canvas(1024, 512, (c, W, H) => malTube(c, W, H, S, L, groesse)), cm = stoff(huelle(new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.55 }), u, true), 0.6); g.add(new THREE.Mesh(gitter(p, uv, wf, ix), cm));
  // Gestell: Anströmkante aus Segmenten mit schmalen farbigen Nähten, Latten mit Manschette am Ansatz, kleine Luftschläuche dazwischen
  const N = new Netz(), n = 56, ts = [], naht = L.flatMap(a => [a - 0.075, a + 0.075]).concat(-0.92, 0.92).filter(a => Math.abs(a) < 0.97).sort((a, b) => a - b); let s = 0; const e = 0.004, rand = a => Math.abs(a) > 0.92 ? K.ende : K.rohr;
  for (let i = 0; i <= n; i++) { const a = i / n * 2 - 1; while (s < naht.length && naht[s] < a) { const b = naht[s++]; ts.push([b - e, rand(b - e)], [b - e, K.naht], [b + e, K.naht], [b + e, rand(b + e)]); } ts.push([a, rand(a)]); } ts.unshift([-1.004, K.ende]); ts.push([1.004, K.ende]);
  const LE = a => F.at(Math.max(-1, Math.min(1, a)), 0, 0).addScaledVector(V(Math.cos(f.bogen) * Math.sign(a), -Math.sin(f.bogen), 0), Math.max(0, Math.abs(a) - 1) * F.B); N.rohr(LE, a => Math.abs(a) > 1 ? 0.004 : rl(a), a => F.nor(a), ts, 10);
  for (const a of L) { const w = 1 - 0.3 * Math.abs(a), o = F.nor(a), r = v => v > 1.005 ? 0.004 : (lerp(0.078, 0.036, v) + 0.05 * Math.exp(-((v / 0.09) ** 2))) * w, P = v => F.at(a, v, prof(a, v) - r(Math.min(v, 1)) * 0.96), vs = [0.03, 0.07, 0.12, 0.2, 0.32, 0.46, 0.6, 0.74, 0.87, 0.93].map(v => [v, v < 0.13 ? 0x14181c : K.rohr]); vs.splice(3, 0, [0.12, K.rohr]); vs.push([0.93, K.ende], [1.0, K.ende], [1.012, K.ende]); N.rohr(P, r, () => o, vs, 7);
    const h = V(0.06 * w, 0, 0).applyAxisAngle(V(0, 0, 1), -Math.atan2(o.x, o.y)), A = F.at(a, 0, -rl(a) * 0.75).add(h), Z = P(0.2).addScaledVector(o, -r(0.2) * 0.8).add(h), M = A.clone().lerp(Z, 0.5).addScaledVector(o, -0.1), cu = new THREE.QuadraticBezierCurve3(A, M, Z); N.rohr(t => cu.getPoint(Math.max(0, Math.min(1, t))), () => 0.013, () => h.clone().normalize(), [0.02, 0.25, 0.5, 0.75, 0.98].map(t => [t, 0xd9dcd8]), 5); }
  const M = N.geo(); g.add(new THREE.Mesh(M, huelle(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48 }), u)));
  // Waage: Frontleinen greifen an der Anströmkante an, der C-Kite hat keine und hängt an den Ecken
  const seg = [], tip = F.at(0.995, 0.82, -0.03); let mid; for (const s of [-1, 1]) { if (f.waage) { const A = f.waage.map(a => F.at(a * s, 0, -rl(a) * 0.9)), kno = F.at(f.waage[f.waage.length - 1] * 0.86 * s, 0, 0).add(V(-0.1 * s, -1.75, 0.06)); if (A.length > 2) { const ro = A[0].clone().lerp(A[1], 0.6).lerp(kno, 0.5); seg.push([A[0], ro], [A[1], ro], [ro, kno], [A[2], kno]); } else for (const a of A) seg.push([a, kno]); if (s > 0) mid = kno; } else if (s > 0) mid = F.at(0.985, 0.04, -0.06); } if (seg.length) g.add(faden(seg));
  return { g, tip, mid };
}
// Tuch des Tubekites: große Farbfelder zwischen den Latten, dunkle Verstärkung an Spitzen und Abströmkante, feine Nähte
function malTube(c, W, H, S, L, groesse) {
  const K = S.farbe, X = a => (a / 2 + 0.5) * W, feld = (col, ...q) => { c.fillStyle = col; c.beginPath(); q.forEach(([a, v], i) => c[i ? 'lineTo' : 'moveTo'](X(a), v * H)); c.fill(); }; c.fillStyle = K.tuch; c.fillRect(0, 0, W, H); const a1 = L[L.length - 1], a0 = L[L.length - 2] || 0.01;
  for (const s of [-1, 1]) { feld(K.feld, [0, 0.0], [s * a0 * 0.98, 0], [s * a0 * 0.98, 0.34], [0, 0.72]); feld(K.spitze, [s, 0], [s * a1, 0], [s * (a1 - 0.02), 0.5], [s * (a1 + 0.1), 1], [s, 1]); feld(K.kante, [s * a1, 0.86], [s * a0, 0.8], [s * a0, 1], [s * a1, 1]); feld('rgba(255,255,255,.16)', [s * a0, 0.34], [s * a1, 0.18], [s * a1, 0.3], [s * a0, 0.5]); }
  c.fillStyle = K.kante; c.fillRect(0, H * 0.965, W, H * 0.035); c.fillRect(0, 0, W, H * 0.03); c.strokeStyle = 'rgba(10,20,26,.16)'; c.lineWidth = 1.5; for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(0, H * i / 7); c.lineTo(W, H * i / 7); c.stroke(); }
  c.fillStyle = 'rgba(16,24,30,.55)'; for (const a of L) c.fillRect(X(a) - 5, 0, 10, H); c.fillStyle = 'rgba(16,24,30,.4)'; for (let i = 0; i < L.length - 1; i++) { const a = (L[i] + L[i + 1]) / 2; c.fillRect(X(a) - 2, H * 0.72, 4, H * 0.28); } // Segellatten in der Abströmkante
  if (groesse) { c.font = `800 ${H * 0.15}px sans-serif`; c.textAlign = 'center'; c.fillStyle = K.spitze; const a = (L[(L.length - 1) / 2] + L[(L.length + 1) / 2]) / 2; c.save(); c.translate(X(a), H * 0.17); c.scale(0.62, 1); c.fillText(groesse, 0, H * 0.05); c.restore(); } // Größe, von unten lesbar
}
// Matte: geschlossene Kammern zwischen Rippen, Ober- und Untersegel, Waage mit drei Ebenen und Bremsleinen
function matte(S, f, F, u, stoff, groesse) {
  const g = new THREE.Group(), n = f.zellen, vs = [0, 0.015, 0.05, 0.12, 0.24, 0.4, 0.6, 0.8, 1], p = [], uv = [], wf = [], ix = [], m = vs.length, dick = v => 2.97 * Math.sqrt(v) - 1.26 * v - 3.52 * v * v + 2.84 * v ** 3 - 1.03 * v ** 4; // NACA-Dicke, größte Dicke 1
  for (const o of [1, -1]) for (let i = 0; i < n; i++) { const b0 = p.length / 3; for (let h = 0; h < 3; h++) { const a = (i + h / 2) / n * 2 - 1; for (let j = 0; j < m; j++) { const v = vs[j], c = F.ch(a), bl = h === 1 ? 0.034 * Math.min(1, v * 12) * (1 - v * 0.75) : 0, w = f.wolb * c * Math.sin(Math.PI * Math.pow(v, 0.7)), t = f.dick * c * Math.max(0, dick(v)) * (o > 0 ? 0.62 : 0.38), q = F.at(a, v, w + o * (t + bl)); p.push(q.x, q.y, q.z); uv.push(a / 2 + 0.5, 0.5 + o * (0.5 - 0.5 * v) * 0.998); wf.push(v * 0.55 * (v > 0.5 ? 1 : 0), 0); } }
    for (let h = 0; h < 2; h++) for (let j = 0; j < m - 1; j++) { const a = b0 + h * m + j; if (o > 0) ix.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); else ix.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); } }
  const tx = canvas(2048, 512, (c, W, H) => { const K = S.farbe, X = a => (a / 2 + 0.5) * W; for (const o of [0, 1]) { const y = v => o ? H * (1 - v * 0.5) : H * v * 0.5, feld = (col, ...q) => { c.fillStyle = col; c.beginPath(); q.forEach(([a, v], i) => c[i ? 'lineTo' : 'moveTo'](X(a), y(v))); c.fill(); }; feld(K.tuch, [-1, 0], [1, 0], [1, 1], [-1, 1]);
      for (const s of [-1, 1]) { feld(K.feld, [0, 0], [s * 0.36, 0], [s * 0.1, 1], [0, 1]); feld(K.spitze, [s, 0], [s * 0.74, 0], [s * 0.56, 1], [s, 1]); feld(K.kante, [s * 0.7, 0], [s * 0.74, 0], [s * 0.56, 1], [s * 0.52, 1]); } if (o) { c.fillStyle = '#10181d'; for (let i = 4; i < n - 4; i += 2) c.fillRect((i + 0.16) / n * W, y(0.075), W / n * 0.68, H * 0.022); } /* Einlässe an der Unterseite */ }
    c.strokeStyle = 'rgba(12,22,28,.34)'; c.lineWidth = 2; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i / n * W, 0); c.lineTo(i / n * W, H); c.stroke(); } if (groesse) { c.font = `800 ${H * 0.12}px sans-serif`; c.textAlign = 'center'; c.fillStyle = K.spitze; c.save(); c.translate(W * 0.5, H * 0.72); c.scale(0.8, -1); c.fillText(groesse, 0, H * 0.05); c.restore(); } });
  g.add(new THREE.Mesh(gitter(p, uv, wf, ix), stoff(huelle(new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.62 }), u, true), 0.5)));
  const seg = []; let mid, tip; const unten = (a, v) => F.at(a, v, f.wolb * F.ch(a) * Math.sin(Math.PI * Math.pow(v, 0.7)) - f.dick * F.ch(a) * dick(v) * 0.38); for (const s of [-1, 1]) { const haupt = F.at(0.52 * s, 0.2, 0).add(V(-0.35 * s, -3.3, 0.05)), br = F.at(0.9 * s, 0.9, 0).add(V(-0.25 * s, -1.7, 0)); for (const [v, z] of [[0.09, 0.18], [0.36, 0], [0.62, -0.2]]) for (const gr of [[0.08, 0.2, 0.33], [0.46, 0.58, 0.7], [0.8, 0.88, 0.95]]) { const A = gr.map(a => unten(a * s, v)), kn = A[1].clone().lerp(haupt, 0.45); kn.z = lerp(kn.z, haupt.z + z, 0.4); for (const a of A) seg.push([a, kn]); seg.push([kn, haupt]); } for (const a of [0.3, 0.46, 0.62, 0.76, 0.88, 0.97]) seg.push([F.at(a * s, 1, 0), br]); if (s > 0) { mid = haupt; tip = br; } } g.add(faden(seg));
  return { g, tip, mid };
}
// Schattenriss für das Menü, schräg von vorn: Umriss, Anströmkante und Latten oder Rippen als SVG-Pfade im Feld 0 0 64 34
export function umriss(art) {
  const S = KITE[art], f = S.form, F = flaeche(f), q = (a, v) => { const p = F.at(a, v, 0); return [p.x, -p.y * 0.9 - p.z * 0.62]; }, A = Array.from({ length: 25 }, (_, i) => i / 12 - 1), alle = A.flatMap(a => [q(a, 0), q(a, 1)]), y0 = Math.min(...alle.map(p => p[1])), h = Math.max(...alle.map(p => p[1])) - y0, w = Math.max(...alle.map(p => p[0])) * 2, k = Math.min(60 / w, 30 / h), P = (a, v) => { const p = q(a, v); return `${(32 + p[0] * k).toFixed(1)} ${(2 + (p[1] - y0) * k).toFixed(1)}`; };
  const vorn = A.map(a => P(a, 0)), rippen = f.latten || Array.from({ length: 13 }, (_, i) => (i - 6) / 7); return { tuch: `M${vorn.join('L')}L${A.map(a => P(-a, 1)).join('L')}Z`, vorn: `M${vorn.join('L')}`, latten: rippen.map(a => `M${P(a, 0)}L${P(a, 1)}`).join(''), farbe: S.farbe, rohr: !f.zellen };
}
