// Kites: Kennwerte je Bauart und ihre Modelle, vom Tubekite mit Latten bis zur Matte mit Kammern
import { txt } from './sprache.js';
import * as THREE from 'three';
import { canvas } from './world.js';
import { TAU, lerp } from './mathe.js';
import { V } from './vektor.js';
// n, d: Name und Zeile im Menü. m: Größen je Wind (klein, passt, groß), foil: dasselbe fürs Foilboard, das es nur bei 12 Knoten gibt.
// Flug, alles im Verhältnis zum Freeride-Kite: E Gleitzahl, C Auftrieb, T Drehen, R Radius im Loop, Z Zug im Loop, H Absprung, B Sinken im einfachen Modus
// (die Matte trägt weiter), D Driften mit loser Leine, S so lange hält er lose Leinen aus, bevor er stallt, hoch: so viel Höhe (rad) läuft das Board mehr, takt: Dauer der S-Kurve
export const KITE = {
  freeride: { n: 'Freeride', d: txt('fünf Latten, springt hoch'), m: { 12: [14, 17, 19], 18: [10, 12, 14], 25: [7, 9, 11], 33: [5, 6, 7] }, foil: [9, 10, 12], E: 1, C: 1, T: 1, R: 1, Z: 1, H: 1, B: 1, D: 1, S: 1, hoch: 0, takt: 1,
    form: { ar: 5.5, spitze: 0.27, p: 2.25, pfeil: 1.62, q: 2.1, bogen: 1.4, rund: 0.62, wolb: 0.23, rohr: [0.135, 0.05], latten: [-0.74, -0.4, 0, 0.4, 0.74], bauch: 0.085, waage: [0.15, 0.36, 0.6] }, farbe: { tuch: '#138a86', feld: '#e8f4f3', spitze: '#0e2a47', kante: '#0e2a47', rohr: 0x0e2a47, naht: 0x5fd3c9, ende: 0x5fd3c9 } },
  wave: { n: 'Wave', d: txt('drei Latten, dreht eng, schwebt auf der Welle mit'), m: { 12: [12, 14, 17], 18: [8, 10, 12], 25: [6, 8, 9], 33: [4, 5, 6] }, foil: [8, 9, 11], E: 0.94, C: 0.97, T: 1.32, R: 0.8, Z: 0.86, H: 0.84, B: 1.06, D: 2.2, S: 1.7, hoch: -0.03, takt: 0.82,
    form: { ar: 4.5, spitze: 0.33, p: 2.5, pfeil: 1.5, q: 1.9, bogen: 1.45, rund: 0.7, wolb: 0.25, rohr: [0.145, 0.055], latten: [-0.56, 0, 0.56], bauch: 0.12, waage: [0.2, 0.5] }, farbe: { tuch: '#e2572b', feld: '#e8f4f3', spitze: '#0e2a47', kante: '#0e2a47', rohr: 0xdfe3e2, naht: 0x0e2a47, ende: 0x0e2a47 } },
  c: { n: 'C-Kite', d: txt('direkt, harter Loop, viel Pop'), m: { 12: [14, 17, 19], 18: [10, 12, 14], 25: [7, 9, 11], 33: [5, 6, 7] }, foil: [9, 10, 12], E: 0.95, C: 1, T: 1.16, R: 0.88, Z: 1.24, H: 0.88, B: 1.12, D: 0.75, S: 0.85, hoch: -0.04, takt: 0.92,
    form: { ar: 5, spitze: 0.52, p: 3.4, pfeil: 0.72, q: 2.4, bogen: 1.74, rund: 0.86, wolb: 0.26, rohr: [0.14, 0.075], latten: [-0.8, -0.42, 0, 0.42, 0.8], bauch: 0.07, waage: null }, farbe: { tuch: '#f0b429', feld: '#0e2a47', spitze: '#e2572b', kante: '#e8f4f3', rohr: 0x20262c, naht: 0xe2572b, ende: 0xe8f4f3 } },
  matte: { n: txt('Matte'), d: txt('gleitet weit, stark bei wenig Wind'), m: { 12: [15, 18, 21], 18: [10, 12, 15], 25: [6, 8, 10], 33: [4, 5, 6] }, foil: [9, 11, 12], E: 1.22, C: 1.15, T: 0.72, R: 1.34, Z: 0.8, H: 1, B: 0.72, D: 0.7, S: 0.75, hoch: 0.095, takt: 1.3,
    form: { ar: 5.6, spitze: 0.36, p: 2.35, pfeil: 0.98, q: 2.3, ecke: 0.3, bogen: 1.3, rund: 0.72, wolb: 0.045, dick: 0.17, zellen: 31, bauch: 0.062 }, farbe: { tuch: '#cc2f47', feld: '#e8f4f3', spitze: '#0e2a47', kante: '#f0b429' } },
};
const FL = 18.75; // Tuchfläche des Modells, damit der Maßstab in draw für jede Bauart stimmt

// Grundriss und Bogen: a läuft von -1 bis 1 über die flache Spannweite, v von der Anströmkante (0) zur Abströmkante (1)
function flaeche(f) {
  const N = 80, zu = a => Math.pow(1 - Math.pow(Math.abs(a), f.p) * (1 - Math.pow(f.spitze, 1 / 0.7)), 0.7); let m = 0; for (let i = 0; i < N; i++) m += zu((i + 0.5) / N) / N;
  const B = Math.sqrt(f.ar * FL) / 2, c0 = FL / (2 * B * m), w = a => f.bogen * (f.rund * a + (1 - f.rund) * a * a * a), px = [0], py = [0]; for (let i = 0; i < N; i++) { const t = w((i + 0.5) / N); px.push(px[i] + Math.cos(t) * B / N); py.push(py[i] - Math.sin(t) * B / N); }
  const ab = (T, a) => { const q = Math.min(Math.abs(a), 1) * N, i = Math.min(N - 1, q | 0); return lerp(T[i], T[i + 1], q - i); }, S = Math.sign, z0 = c0 * 0.44, eck = a => f.ecke ? f.ecke * Math.pow(Math.max(0, Math.abs(a) - 0.84) / 0.16, 2.6) : 0 /* vorn gerundetes Ohr */, le = a => z0 - f.pfeil * Math.pow(Math.abs(a), f.q) - eck(a), ch = a => c0 * zu(a) - eck(a), nor = a => { const t = w(Math.abs(a)) * S(a); return V(Math.sin(t), Math.cos(t), 0); };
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

// g: Modell (erstes Kind ist das Tuch, nur das trägt eine Textur), u: Uniforms, tip/mid: Ansatz der Steuer- und Frontleinen, hand(q): Griff des Helfers an der Anströmkante, rand: Punkte am Umriss
export function buildKite(art, stoff, groesse, fein = true) {
  const S = KITE[art] || KITE.freeride, f = S.form, F = flaeche(f), u = { t: { value: 0 }, f: { value: 0.3 }, l: { value: 0.8 }, s: { value: 0 } }, k = (f.zellen ? matte : tube)(S, f, F, u, stoff, groesse, fein);
  k.g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); const xyz = v => [v.x, v.y, v.z]; return { g: k.g, u, art, tip: xyz(k.tip), mid: xyz(k.mid), hand: q => xyz(F.at(q * 0.5, 0, 0)), rand: [-1, -0.75, -0.4, 0, 0.4, 0.75, 1].flatMap(a => [0, 0.5, 1].map(v => xyz(F.at(a, v)))) };
}
function tube(S, f, F, u, stoff, groesse, fein = true) {
  const g = new THREE.Group(), K = S.farbe, L = f.latten, rl = a => lerp(f.rohr[0], f.rohr[1], Math.pow(Math.abs(a), 1.4));
  // Profil: tangential vom Rohr weg, vorn am dicksten, zur Abströmkante flach. Zwischen den Latten steht das Tuch als Bauch heraus
  const prof = (a, v) => rl(a) * 0.92 * (1 - v) + f.wolb * F.ch(a) / F.c0 * Math.sin(Math.PI * Math.pow(Math.min(v, 1), 0.62)), kn = [-1, ...L, 1], bauch = (a, v) => { let i = 0; while (i < kn.length - 2 && a > kn[i + 1]) i++; const m = (a - kn[i]) / (kn[i + 1] - kn[i]) * 2 - 1, b = (kn[i + 1] - kn[i]) / 0.36; return f.bauch * Math.min(b, 1.4) * (1 - m * m) * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.7)); };
  const as = []; for (let i = 0; i < kn.length - 1; i++) { const n = Math.max(fein ? 10 : 6, Math.round((kn[i + 1] - kn[i]) * (fein ? 48 : 22))); for (let j = 0; j < n; j++) as.push(lerp(kn[i], kn[i + 1], j / n)); } as.push(1);
  const nv = fein ? 32 : 16, p = [], uv = [], wf = [], ix = [], q = V(); for (const a of as) for (let j = 0; j <= nv; j++) { const v = Math.pow(j / nv, 1.18), b = bauch(a, v), seam = Math.min(...L.map(x => Math.abs(a - x))); const rip = seam < 0.02 ? 0.016 : (Math.abs(((a + 1) * 7) % 1 - 0.5) < 0.03 ? 0.006 : 0); const te = v > 0.96 ? 0.01 : 0; q.copy(F.at(a, v, prof(a, v) + b * 0.5 + rip + te)); p.push(q.x, q.y, q.z); uv.push(a / 2 + 0.5, 1 - v); wf.push(v, b * 0.7); }
  for (let i = 0; i < as.length - 1; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); }
  const tx = canvas(fein ? 1024 : 512, fein ? 512 : 256, (c, W, H) => malTube(c, W, H, S, L, groesse)), cm = stoff(huelle(new THREE.MeshPhysicalMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.42, transmission: fein ? 0.18 : 0, thickness: 0.025, sheen: fein ? 0.48 : 0, sheenRoughness: 0.46, transparent: true, opacity: 0.96 }), u, true), 0.95); g.add(new THREE.Mesh(gitter(p, uv, wf, ix), cm)); /* dünnes Tuch: die Sonne scheint von hinten durch */
  // Gestell: segmentierte Anströmkante mit Wülsten an den Panelstößen, Latten mit Manschette, Ventil und Abströmkanten-Pigtails
  const N = new Netz(), n = fein ? 112 : 48, ts = [], panele = []; for (let i = 0; i <= 10; i++) panele.push(-0.92 + i * 0.184); const naht = [...L.flatMap(a => [a - 0.07, a + 0.07]), ...panele, -0.92, 0.92].filter(a => Math.abs(a) < 0.97).sort((a, b) => a - b); let s = 0; const e = 0.0035, rand = a => Math.abs(a) > 0.92 ? K.ende : K.rohr;
  for (let i = 0; i <= n; i++) { const a = i / n * 2 - 1; while (s < naht.length && naht[s] < a) { const b = naht[s++]; ts.push([b - e, rand(b - e)], [b - e, K.naht], [b + e, K.naht], [b + e, rand(b + e)]); } ts.push([a, rand(a)]); } ts.unshift([-1.004, K.ende]); ts.push([1.004, K.ende]);
  const LE = a => F.at(Math.max(-1, Math.min(1, a)), 0, 0).addScaledVector(V(Math.cos(f.bogen) * Math.sign(a), -Math.sin(f.bogen), 0), Math.max(0, Math.abs(a) - 1) * F.B);
  const bulge = a => { let d = 1; for (const p of panele) d = Math.min(d, Math.abs(a - p)); return 1 + (d < 0.03 ? 0.06 * (1 - d / 0.03) : 0); };
  N.rohr(LE, a => Math.abs(a) > 1 ? 0.004 : rl(a) * bulge(a), a => F.nor(a), ts, fein ? 12 : 7);
  for (const a of L) { const w = 1 - 0.3 * Math.abs(a), o = F.nor(a), r = v => v > 1.005 ? 0.004 : (lerp(0.082, 0.034, v) + 0.055 * Math.exp(-((v / 0.09) ** 2))) * w, P = v => F.at(a, v, prof(a, v) - r(Math.min(v, 1)) * 0.96), vs = [0.02, 0.06, 0.1, 0.16, 0.28, 0.42, 0.56, 0.7, 0.84, 0.93].map(v => [v, v < 0.12 ? 0x14181c : K.rohr]); vs.splice(3, 0, [0.11, K.naht], [0.13, K.rohr]); vs.push([0.93, K.ende], [1.0, K.ende], [1.012, K.ende]); N.rohr(P, r, () => o, vs, fein ? 9 : 6);
    const h = V(0.06 * w, 0, 0).applyAxisAngle(V(0, 0, 1), -Math.atan2(o.x, o.y)), A = F.at(a, 0, -rl(a) * 0.75).add(h), Z = P(0.2).addScaledVector(o, -r(0.2) * 0.8).add(h), M = A.clone().lerp(Z, 0.5).addScaledVector(o, -0.1), cu = new THREE.QuadraticBezierCurve3(A, M, Z); N.rohr(t => cu.getPoint(Math.max(0, Math.min(1, t))), () => 0.014, () => h.clone().normalize(), [0.02, 0.25, 0.5, 0.75, 0.98].map(t => [t, 0xd9dcd8]), fein ? 6 : 4);
    if (fein) { const ventil = F.at(a, 0.08, prof(a, 0.08) - r(0.08) * 1.15); N.rohr(t => ventil.clone().addScaledVector(o, -0.012 * t), () => 0.011, () => o, [[0, 0x1a1e22], [1, 0x2a3036]], 6); }
  }
  // Abströmkante: verstärkter Saum und kurze Latten
  const te = []; for (let i = 0; i <= (fein ? 40 : 16); i++) { const a = i / (fein ? 40 : 16) * 2 - 1; te.push([a, K.kante]); } N.rohr(a => F.at(a, 0.985, prof(a, 0.985) + 0.004), () => fein ? 0.012 : 0.01, a => F.nor(a), te, fein ? 6 : 4);
  const Msh = N.geo(); g.add(new THREE.Mesh(Msh, huelle(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.24 }), u)));
  // Waage: Frontleinen an der Anströmkante, Pigtails an den Anknüpfpunkten, der C-Kite hängt an den Ecken
  const seg = [], tip = F.at(0.995, 0.82, -0.03); let mid; for (const s of [-1, 1]) { if (f.waage) { const A = f.waage.map(a => F.at(a * s, 0, -rl(a) * 0.9)), kno = F.at(f.waage[f.waage.length - 1] * 0.86 * s, 0, 0).add(V(-0.1 * s, -1.75, 0.06)); if (A.length > 2) { const ro = A[0].clone().lerp(A[1], 0.6).lerp(kno, 0.5); seg.push([A[0], ro], [A[1], ro], [ro, kno], [A[2], kno]); } else for (const a of A) seg.push([a, kno]); if (fein) for (const a of A) { const pigtail = a.clone().add(V(0, -0.045, 0.01)); seg.push([a, pigtail]); } if (s > 0) mid = kno; } else { const ecke = F.at(0.97 * s, 0.78, -0.02); seg.push([ecke, ecke.clone().add(V(-0.02 * s, -0.08, 0.02))]); if (s > 0) mid = F.at(0.985, 0.04, -0.06); } }
  if (fein) for (const a of [-0.7, -0.35, 0, 0.35, 0.7]) { const p = F.at(a, 0.99, prof(a, 0.99)); seg.push([p, p.clone().add(V(0, -0.03, 0.02))]); }
  if (seg.length) g.add(faden(seg));
  return { g, tip, mid };
}
// Tuch des Tubekites: große Farbfelder zwischen den Latten, dunkle Verstärkung an Spitzen und Abströmkante, feine Nähte
function malTube(c, W, H, S, L, groesse) {
  const K = S.farbe, X = a => (a / 2 + 0.5) * W, feld = (col, ...q) => { c.fillStyle = col; c.beginPath(); q.forEach(([a, v], i) => c[i ? 'lineTo' : 'moveTo'](X(a), v * H)); c.fill(); }; c.fillStyle = K.tuch; c.fillRect(0, 0, W, H); const a1 = L[L.length - 1], a0 = L[L.length - 2] || 0.01;
  for (const s of [-1, 1]) { feld(K.feld, [0, 0.0], [s * a0 * 0.98, 0], [s * a0 * 0.98, 0.34], [0, 0.72]); feld(K.spitze, [s, 0], [s * a1, 0], [s * (a1 - 0.02), 0.5], [s * (a1 + 0.1), 1], [s, 1]); feld(K.kante, [s * a1, 0.86], [s * a0, 0.8], [s * a0, 1], [s * a1, 1]); feld('rgba(255,255,255,.16)', [s * a0, 0.34], [s * a1, 0.18], [s * a1, 0.3], [s * a0, 0.5]); }
  c.fillStyle = K.kante; c.fillRect(0, H * 0.955, W, H * 0.045); c.fillRect(0, 0, W, H * 0.035); c.strokeStyle = 'rgba(10,20,26,.22)'; c.lineWidth = 1.6; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, H * i / 9); c.lineTo(W, H * i / 9); c.stroke(); }
  c.strokeStyle = 'rgba(10,20,26,.18)'; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(W * i / 12, 0); c.lineTo(W * i / 12, H); c.stroke(); } // Panelstöße über die Spannweite
  c.fillStyle = 'rgba(16,24,30,.55)'; for (const a of L) c.fillRect(X(a) - 6, 0, 12, H); c.fillStyle = 'rgba(16,24,30,.45)'; for (let i = 0; i < L.length - 1; i++) { const a = (L[i] + L[i + 1]) / 2; c.fillRect(X(a) - 2.5, H * 0.68, 5, H * 0.32); } // Segellatten in der Abströmkante
  c.fillStyle = 'rgba(232,244,243,.55)'; for (const a of L) { c.beginPath(); c.arc(X(a), H * 0.08, 5, 0, 7); c.fill(); } // Ventilflicken an der Fronttube
  if (groesse) { c.font = `800 ${H * 0.15}px sans-serif`; c.textAlign = 'center'; c.fillStyle = K.spitze; const a = (L[(L.length - 1) / 2] + L[(L.length + 1) / 2]) / 2; c.save(); c.translate(X(a), H * 0.17); c.scale(0.62, 1); c.fillText(groesse, 0, H * 0.05); c.restore(); } // Größe, von unten lesbar
}
// Matte: Kammern aus einem Stück um die Nase herum, s läuft von der Abströmkante unten (-1) über die Nase (0) zur Abströmkante oben (1), v = s². An den Rippen hält die Naht,
// dazwischen bläst der Staudruck das Tuch auf, vorn prall, hinten flach. Die Normalen kommen aus der Fläche selbst, so bleibt jede Naht ein scharfer Knick
const nase = s => 0.4 * Math.abs(s) + 0.6 * s * s; // Weg auf der Textur: die Nase bekommt mehr Platz als die flache Mitte
function matte(S, f, F, u, stoff, groesse, fein = true) {
  const g = new THREE.Group(), n = f.zellen, m = 4, A1 = 1 - 2 / n, naca = s => { const v = s * s; return 2.97 * Math.abs(s) - 1.26 * v - 3.52 * v * v + 2.84 * v ** 3 - 1.036 * v ** 4; }; // größte Dicke 1
  const zu = a => Math.sqrt(Math.max(0, 1 - (Math.max(0, Math.abs(a) - A1) / (1 - A1)) ** 2)) /* die letzte Kammer schließt sich rund */, hoch = (a, s) => F.ch(a) * (f.wolb * Math.sin(Math.PI * Math.pow(s * s, 0.7)) + Math.sign(s) * f.dick * naca(s) * (s > 0 ? 0.62 : 0.38) * zu(a)), prall = s => { const v = s * s; return s > 0 ? 1 - 0.74 * Math.pow(v, 0.6) : lerp(1, 0.42, Math.min(1, v * 9)) * (1 - 0.45 * v); };
  const blas = (a, h, s) => f.bauch * 4 * h * (1 - h) * prall(s) * (0.3 + 0.7 * zu(a)) * (0.55 + 0.45 * F.ch(a) / F.c0), P = (i, h, s) => { const a = Math.max(-1, Math.min(1, (i + h) / n * 2 - 1)), e = 0.01, s0 = Math.max(-1, s - e), s1 = Math.min(1, s + e), c = F.ch(a), dz = -(s1 * s1 - s0 * s0) * c, dy = hoch(a, s1) - hoch(a, s0), l = Math.hypot(dz, dy) || 1, b = blas(a, h, s); const q = F.at(a, s * s, hoch(a, s) - dz / l * b); q.z += dy / l * b; return q; };
  const ss = [-1, -0.9, -0.76, -0.6, -0.44, -0.3, -0.18, -0.08, 0, 0.08, 0.17, 0.27, 0.38, 0.5, 0.62, 0.74, 0.87, 1], M = ss.length, p = [], no = [], uv = [], wf = [], ix = [], e = 0.012, weh = (a, v) => { const o = F.nor(a), w = 0.32 * v * v; return [o.x * w, o.y * w]; };
  for (let i = 0; i < n; i++) { const b0 = p.length / 3; for (let k = 0; k <= m; k++) { const h = k / m, a = (i + h) / n * 2 - 1; for (const s of ss) { const q = P(i, h, s), da = P(i, Math.min(h + e, i === n - 1 ? 1 : 2), s).sub(P(i, Math.max(h - e, i ? -1 : 0), s)), ds = P(i, h, Math.min(1, s + e)).sub(P(i, h, Math.max(-1, s - e))), N = da.cross(ds).normalize().negate(); p.push(q.x, q.y, q.z); no.push(N.x, N.y, N.z); uv.push(a / 2 + 0.5, 0.5 + Math.sign(s) * nase(s) * 0.499); wf.push(...weh(a, s * s), blas(a, h, s) * 0.5); } }
    for (let k = 0; k < m; k++) for (let j = 0; j < M - 1; j++) { const a = b0 + k * M + j; ix.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); } }
  const netz = (g, o) => { for (const [k, a, n] of o) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }, G = netz(new THREE.BufferGeometry(), [['position', p, 3], ['normal', no, 3], ['uv', uv, 2], ['wf', wf, 3]]); G.setIndex(ix);
  // Eigene Verformung: oben und unten flattern gemeinsam, mit Druck stehen die Kammern praller. Die Waage macht alles mit, uv.y sagt bei ihr, wie viel davon (1 am Tuch, 0 am Knoten)
  const flug = (m, leine) => { m.onBeforeCompile = s => { s.uniforms.kt = u.t; s.uniforms.kf = u.f; s.uniforms.kl = u.l; s.uniforms.ks = u.s; s.vertexShader = zerr + 'attribute vec3 wf;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.xy+=wf.xy*kf*(.07*sin(uv.x*76.+kt*34.)+.045*sin(uv.x*33.-kt*23.+2.)+.05*sin(uv.x*17.+kt*9.));${leine ? '' : 'transformed+=normal*wf.z*(kl-.8);'}${dreh}${leine ? 'transformed=mix(position,transformed,uv.y);' : ''}`); }; return m; };
  g.add(new THREE.Mesh(G, stoff(flug(new THREE.MeshStandardMaterial({ map: canvas(fein ? 1024 : 512, fein ? 256 : 128, (c, W, H) => malMatte(c, W, H, S, n, groesse)), side: THREE.DoubleSide, roughness: 0.36 })), 0.64)));
  // Waage: vier Reihen an jeder zweiten Rippe, je zwei Leinen laufen zusammen, dann noch einmal, am Ende die Stammleinen. Die rote Reihe an der Abströmkante sind die Bremsen
  const lp = [], lu = [], lw = [], lc = [], O = [0, 0], punkt = (q, w, fa, a = 0, v = 0) => { lp.push(q.x, q.y, q.z); lu.push(a / 2 + 0.5, w); lw.push(...(w === 1 ? weh(a, v) : O), 0); lc.push(...fa); }, tuch = (a, v) => { const s = -Math.sqrt(v); return F.at(a, v, hoch(a, s)); };
  let mid, tip; for (const s of [-1, 1]) { const mi = F.at(0.56 * s, 0.24, 0).add(V(-0.5 * s, -3.5, 0)), br = F.at(0.82 * s, 1, 0).add(V(-0.45 * s, -2.75, 0.1)); if (s > 0) { mid = mi; tip = br; }
    for (const [v, z] of [[0.05, 0.12], [0.25, 0.04], [0.5, -0.04], [0.74, -0.12], [1, 0]]) { const Z = v === 1 ? br : mi, rgb = v === 1 ? [0.5, 0.05, 0.03] : [0.1, 0.13, 0.15], fa = k => [...rgb, k], an = Array.from({ length: n + 1 >> 2 }, (_, k) => (k * 4 + 1) / n * s).slice(v === 1 ? 1 : 0); let L = an.map(a => ({ q: tuch(a, v), a, w: 1 }));
      for (const [t, w, k] of [[0.3, 0.5, 0.26], [0.62, 0.2, 0.42]]) { const N = []; for (let i = 0; i < L.length; i += 2) { const x = L.slice(i, i + 2), q = x.reduce((q, l) => q.add(l.q), V()).multiplyScalar(1 / x.length).lerp(Z, t === 0.3 ? 0.3 : 0.46); q.z += z * 0.5; for (const l of x) { punkt(l.q, l.w, fa(k), l.a, v); punkt(q, w, fa(k)); } N.push({ q, a: 0, w }); } L = N; } for (const l of L) { punkt(l.q, l.w, fa(0.65)); punkt(Z, 0, fa(0.65)); } } }
  const l = new THREE.LineSegments(netz(new THREE.BufferGeometry(), [['position', lp, 3], ['uv', lu, 2], ['wf', lw, 3], ['color', lc, 4]]), flug(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), true)); l.frustumCulled = false; g.add(l);
  return { g, tip, mid };
}
// Tuch der Matte: Abströmkante oben und unten am Bildrand, Nase in der Mitte. Große Felder, deren Ränder auf den Rippen liegen. x zählt Kammern von der Mitte zur Spitze
function malMatte(c, W, H, S, n, groesse) {
  const K = S.farbe, z = W / n, X = (x, s) => W / 2 + s * x * z, Y = (v, o) => H / 2 - o * nase(Math.sqrt(v)) * H / 2;
  for (const o of [1, -1]) for (const s of [-1, 1]) { const feld = (col, ...q) => { c.fillStyle = col; c.beginPath(); q.forEach(([x, v], i) => c[i ? 'lineTo' : 'moveTo'](X(x, s), Y(v, o))); c.fill(); }, e = n / 2;
    feld(K.tuch, [-0.1, 0], [e, 0], [e, 1], [-0.1, 1]); const v = o > 0 ? 0.3 : 0.18; feld(K.spitze, [-0.1, 0], [8.5, 0], [8.5, 1], [6.5, v], [-0.1, v]);
    feld(K.feld, [8.5, 0], [e, 0], [e, 1], [8.5, 1]); feld(K.kante, [7.5, 0], [8.5, 0], [8.5, 0.62], [7.5, 0.4]); feld(K.spitze, [11.5, 0.24], [e, 0.24], [e, 1], [11.5, 1]); feld(K.tuch, [14.5, 0], [e, 0], [e, 1], [14.5, 1]);
    if (groesse) { c.save(); c.translate(X(13, s), Y(0.55, o)); c.rotate(-s * Math.PI / 2); c.scale(0.62, 1); c.font = `800 ${z * 2.2}px sans-serif`; c.textAlign = 'center'; c.fillStyle = K.feld; c.fillText(groesse, 0, z * 0.78); c.restore(); } }
  const quer = (q, col) => { c.fillStyle = col; c.beginPath(); for (const [x, v] of q) c.lineTo(W / 2 + x * z, Y(v, -1)); c.fill(); }; quer([[-7, 0.18], [7, 0.18], [6.5, 0.3], [-6.5, 0.3]], 'rgba(20,34,44,.2)'); for (let i = -14; i < 14; i++) for (const s of [-1, 1]) quer([[i, 0.12], [i + 0.5 + s * 0.42, 0.62], [i + 0.5 + s * 0.2, 0.62], [i + 0.5 - s * 0.5, 0.12]], 'rgba(20,34,44,.07)'); // das Obersegel und die Schrägrippen schimmern durchs Untersegel
  // Schatten zur Naht hin, oben weich und breit, unten eine feine dunkle Linie.
  for (let i = 1; i < n; i++) { const x = i * z; for (const [y, b, k] of [[0, z * 0.3, 0.34], [H / 2, z * 0.2, 0.3]]) { const q = c.createLinearGradient(x - b, 0, x + b, 0); q.addColorStop(0, 'rgba(8,16,24,0)'); q.addColorStop(0.5, `rgba(8,16,24,${k})`); q.addColorStop(1, 'rgba(8,16,24,0)'); c.fillStyle = q; c.fillRect(x - b, y, b * 2, H / 2); } c.fillStyle = 'rgba(8,14,20,.4)'; c.fillRect(x - 1, 0, 2, H / 2); c.fillStyle = 'rgba(8,14,20,.75)'; c.fillRect(x - 1.5, H / 2, 3, H / 2); }
  c.fillStyle = 'rgba(8,14,20,.3)'; for (const v of [0.25, 0.74]) c.fillRect(0, Y(v, -1) - 0.5, W, 1); c.fillStyle = 'rgba(8,14,20,.7)'; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) for (const v of [0.05, 0.25, 0.5, 0.74]) c.fillRect(X(i * 2 + 0.5, s) - 3, Y(v, -1) - 3, 6, 6); // Quernaht und Leinenschlaufen
  c.fillStyle = 'rgba(10,16,20,.6)'; c.fillRect(0, 0, W, 4); c.fillRect(0, H - 4, W, 4);
  for (const k of [-10, -6, -2, 2, 6, 10]) { const x = X(k, 1), a = Y(0.016, -1), b = Y(0.075, -1), l = (b - a) * 0.3; c.fillStyle = '#c3cfd3'; c.beginPath(); for (const [u, y] of [[-0.42, a], [0.42, a], [0.42, b - l], [0.22, b], [-0.22, b], [-0.42, b - l]]) c.lineTo(x + z * u, y); c.fill(); c.fillStyle = '#0c1318'; c.fillRect(x - z * 0.42, a, z * 0.84, l); } // Einlässe: wenige Schlitze unter der Nase, dahinter die helle Klappe
}
// Schattenriss für das Menü, schräg von vorn: Umriss, Anströmkante und Latten oder Rippen als SVG-Pfade im Feld 0 0 64 34, bei der Matte dazu die Farbfelder
export function umriss(art) {
  const S = KITE[art], f = S.form, F = flaeche(f), q = (a, v) => { const p = F.at(a, v, 0); return [p.x, -p.y * 0.9 - p.z * 0.62]; }, A = Array.from({ length: 25 }, (_, i) => i / 12 - 1), alle = A.flatMap(a => [q(a, 0), q(a, 1)]), y0 = Math.min(...alle.map(p => p[1])), h = Math.max(...alle.map(p => p[1])) - y0, w = Math.max(...alle.map(p => p[0])) * 2, k = Math.min(60 / w, 30 / h), P = (a, v) => { const p = q(a, v); return `${(32 + p[0] * k).toFixed(1)} ${(2 + (p[1] - y0) * k).toFixed(1)}`; };
  const vorn = A.map(a => P(a, 0)), rippen = f.latten || Array.from({ length: 15 }, (_, i) => (i - 7) / 7.75), K = S.farbe, stk = (a, b, v, w) => { const L = Array.from({ length: 9 }, (_, i) => lerp(a, b, i / 8)); return `M${L.map(a => P(a, v)).join('L')}L${L.reverse().map(a => P(a, w)).join('L')}Z`; };
  return { felder: f.zellen ? [-1, 1].flatMap(s => [[stk(s * 0.55, s, 0, 1), K.feld], [stk(s * 0.48, s * 0.55, 0, 1), K.kante], [stk(s * 0.88, s, 0, 1), K.tuch]]) : [], tuch: `M${vorn.join('L')}L${A.map(a => P(-a, 1)).join('L')}Z`, vorn: `M${vorn.join('L')}`, latten: rippen.map(a => `M${P(a, 0)}L${P(a, 1)}`).join(''), farbe: f.zellen ? { ...K, kante: K.feld } : K, rohr: !f.zellen };
}
