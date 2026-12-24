// Echte Reviere: Gelände aus freien Höhendaten (tools/build_spots.py), dazu Farben, Wind, Start und Wahrzeichen.
// x zeigt nach Osten, z nach Süden (beim Brouwersdam gedreht: die Nordsee liegt bei -z). 0 ist der Wasserspiegel.
import * as THREE from 'three';
import { noise, fbm, ridged, ss, rnd, mat, mesh, scatter, forest } from './world.js';
import { house, blocks } from './houses.js';
import { trees, grassTex } from './trees.js';
const N = 320, M = 160, ART = 200, data = {}, extra = {};
// Kubischer B-Spline über ein Raster von n x n Höhen mit den Kanten w, d
function field(a, n, w, d, e) {
  const B = t => { const u = 1 - t; return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6]; }, c = i => (i < 0 ? 0 : i >= n ? n - 1 : i);
  return (x, z) => { const u = (x / w + 0.5) * n - 0.5, v = (z / d + 0.5) * n - 0.5, i = Math.floor(u), j = Math.floor(v), p = B(u - i), q = B(v - j); let s = 0; for (let b = 0; b < 4; b++) { const r = c(j - 1 + b) * n; let l = 0; for (let k = 0; k < 4; k++) l += p[k] * a[r + c(i - 1 + k)]; s += l * q[b]; } return s * e; };
}
export async function loadSpot(key) {
  const S = REAL[key]; if (!S || data[key]) return; const r = await fetch(new URL(`../assets/spots/${key}.bin`, import.meta.url)); if (!r.ok) throw new Error(`Gelände ${key}: ${r.status}`); const b = await r.arrayBuffer();
  const near = field(new Int16Array(b, 0, N * N), N, S.near[0], S.near[1], S.unit), far = field(new Int16Array(b, N * N * 2, M * M), M, S.far, S.far, S.unit);
  if (S.photo) { // Bodenfarben aus dem Satellitenbild, Landarten und Gebäude hinter den Höhen
    const p = await fetch(new URL(`../assets/spots/${key}.jpg`, import.meta.url)); if (!p.ok) throw new Error(`Bild ${key}: ${p.status}`); const im = await createImageBitmap(await p.blob()), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const o = (N * N + M * M) * 2; extra[key] = { px: g.getImageData(0, 0, c.width, c.height).data, n: im.height, w: im.width, art: new Uint8Array(b, o, ART * ART), haus: new Int16Array(b, o + ART * ART) };
  }
  data[key] = (x, z) => { const m = Math.min(S.near[0] / 2 - Math.abs(x), S.near[1] / 2 - Math.abs(z)); return m <= 0 ? far(x, z) : m > 160 ? near(x, z) : near(x, z) * ss(0, 160, m) + far(x, z) * (1 - ss(0, 160, m)); };
}
const at = (key, x, z) => { const f = data[key]; if (!f) throw new Error(`Gelände ${key} ist noch nicht geladen`); return f(x, z); };
// Farbe des Bodens (linear) an einem Ort. Links im Bild liegt der Nahbereich, rechts das Umland
function photo(key, x, z) {
  const S = REAL[key], E = extra[key], n = E.n, near = Math.max(Math.abs(x), Math.abs(z)) < S.near[0] / 2 - 20, w = near ? S.near[0] : S.far, u = Math.min(n - 1.01, Math.max(0, (x / w + 0.5) * n - 0.5)), v = Math.min(n - 1.01, Math.max(0, (z / w + 0.5) * n - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = near ? 0 : n;
  const c = [0, 1, 2].map(k => { const q = (p, r) => E.px[((j + r) * E.w + i + p + o) * 4 + k]; return ((q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b) / 255; }).map(v => 0.85 * v ** 1.3), e = Math.min(1, Math.max(0, (c[0] - 0.12) * 6)); c[0] = Math.max(c[0], c[1] * 0.62 * (1 - e)); c[2] = Math.min(c[2], c[1] * (0.42 + 0.4 * e)); return c; // Dunst und Wasserfarbe am Ufer herausnehmen
}
// Landart: 0 offen, 1 Wald, 2 Kies und Sand, 3 bebaut, 4 Wasser
const land = (key, x, z) => { const w = REAL[key].near[0], i = Math.floor((x / w + 0.5) * ART), j = Math.floor((z / w + 0.5) * ART); return i < 0 || j < 0 || i >= ART || j >= ART ? 0 : extra[key].art[j * ART + i]; };
// Dünen: Die Daten kennen nur die groben Rücken, die Kuppen dazwischen ergänzt Rauschen
const dunes = (h, x, z, amp, lo = 1.2) => (h < lo ? h : h + ss(lo, lo + 2.2, h) * amp * (fbm(x / 34, z / 30) * (0.7 + 0.6 * noise(x / 120, z / 120)) - 0.28));

// ---------- Bauteile ----------
const bb = new THREE.Box3(), put = (g, S, o, x, z, ry = 0, dy = 0) => { o.position.set(x, S.h(x, z) + dy, z); o.rotation.y = 0; o.updateMatrixWorld(true); bb.setFromObject(o); o.rotation.y = ry; g.add(o); foot(g, x, z, bb, ry); return o; };
// Schattenfleck merken, der Bau des Reviers legt sie alle auf einmal an. Lange Dinge bekommen zwei
export function foot(g, x, z, b, ry = 0) { const w = (b.max.x - b.min.x) / 2, d = (b.max.z - b.min.z) / 2, h = b.max.y - b.min.y, r = Math.min(w, d), l = Math.max(w, d) - r, sx = w > d ? Math.cos(ry) : Math.sin(ry), sz = w > d ? -Math.sin(ry) : Math.cos(ry); if (h > 14 || w > 14 || d > 14) return; for (const k of l > r * 0.5 ? [-1, 0, 1] : [0]) (g.userData.feet ||= []).push([x + sx * l * k, z + sz * l * k, r * 1.25, h * 0.6, l > r * 0.5 ? 0.62 : 0.9]); }
const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z), cyl = (a, b, h, m, x = 0, y = 0, z = 0, n = 16) => mesh(new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
// Straße als Band übers Gelände, mit Mittelstreifen
function road(g, S, pts, w, color = 0x85857f, dash = true) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), n = Math.ceil(c.getLength() / 9), strip = (wd, off, m, skip) => { const p = [], ix = []; for (let i = 0; i <= n; i++) { const q = c.getPointAt(i / n), t = c.getTangentAt(i / n), l = Math.hypot(t.x, t.z), y = Math.max(S.h(q.x + t.z / l * w / 2, q.z - t.x / l * w / 2), S.h(q.x, q.z), S.h(q.x - t.z / l * w / 2, q.z + t.x / l * w / 2)) + off; for (const s of [-1, 1]) p.push(q.x + s * t.z / l * wd / 2, y, q.z - s * t.x / l * wd / 2); if (i < n && !(skip && i % 2)) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); m.side = THREE.DoubleSide; g.add(new THREE.Mesh(G, m)); };
  { const p = [], ix = []; for (let i = 0; i <= n; i++) { const q = c.getPointAt(i / n), t = c.getTangentAt(i / n), l = Math.hypot(t.x, t.z), e = [-1, 1].map(s => [q.x + s * t.z / l * w / 2, q.z - s * t.x / l * w / 2, s * t.z / l, -s * t.x / l]), y = Math.max(...e.map(a => S.h(a[0], a[1])), S.h(q.x, q.z)) + 0.14; for (const [x, z, nx, nz] of e) { const d = Math.max(0.6, (y - S.h(x, z)) * 1.7), X = x + nx * d, Z = z + nz * d; p.push(x, y, z, X, S.h(X, Z) - 0.4, Z); } if (i < n) for (const o of [0, 2]) { const a = i * 4 + o; ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); } } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setIndex(ix); G.computeVertexNormals(); const N = G.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); const col = []; for (let i = 0; i < p.length; i += 3) col.push(...(S.photo ? S.tint(p[i], p[i + 2]) : [0, 0, 0])); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.add(new THREE.Mesh(G, S.gm)); } // Böschung bis ins Gelände
  strip(w, 0.16, mat(color, 0.95)); if (dash) strip(0.16, 0.2, mat(0xd8d6cc, 0.8), true);
}
const COL = [0xe9e9e4, 0x2f4d63, 0x9b2f28, 0x3c3f42, 0x7d8a8f, 0xc9b27a, 0x466b4f];
function van(i) {
  const g = new THREE.Group(), c = mat(COL[i % 7], 0.35, { metalness: 0.2 }), gl = mat(0x16222a, 0.12, { metalness: 0.4 }), k = mat(0x17181a, 0.9), bus = i % 3 !== 1; const h = bus ? 1.55 : 0.8, l = bus ? 4.9 : 4.3;
  g.add(box(1.85, h, l, c, 0, 0.4 + h / 2, 0)); if (bus) g.add(box(1.87, 0.55, l * 0.82, gl, 0, 1.55, 0.1), box(1.6, 0.5, 0.06, gl, 0, 1.5, l / 2), box(1.75, 0.12, l * 0.8, c, 0, 2, 0)); else g.add(box(1.55, 0.6, 2.3, gl, 0, 1.45, -0.15), box(1.5, 0.08, 1.9, c, 0, 1.78, -0.15));
  for (const x of [-0.85, 0.85]) for (const z of [-l * 0.31, l * 0.31]) { const w = cyl(0.33, 0.33, 0.22, k, x, 0.33, z, 14); w.rotation.z = Math.PI / 2; g.add(w); } if (i % 4 === 0) g.add(box(0.6, 0.12, 2.6, mat(0xf4f1e8, 0.4), 0, bus ? 2.14 : 1.9, 0)); return g;
}
// Glied zwischen zwei Punkten
const limb = (a, b, r, m) => { const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length(), o = mesh(new THREE.CapsuleGeometry(r, l, 3, 7), m); o.position.copy(p).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o; };
// Einfache Figur für die Ferne, schaut nach +z. Mit ride steht sie auf dem Board: Füße längs auseinander, Blick und Arme nach +x
export function person(i, ride) {
  const p = new THREE.Group(), c = mat([0xc84b3c, 0x2c5f8a, 0xe0b040, 0x24303a, 0xe8e6e0, 0x1d4f55][i % 6]), leg = mat([0x20262e, 0x3b4a63, 0x20262e, 0x8a7a60][ride ? 0 : i % 4]), skin = mat([0xc99b7d, 0xb98463, 0xd9ae90, 0x8a5a3e][i % 4]), hair = mat([0x2b1d14, 0x6b4a2b, 0xb8925a, 0x1a1512][(i * 3 + 1) % 4], 0.95), body = new THREE.Group(), w = ride ? 0.32 : 0.1 + i % 3 * 0.04, hip = ride ? 0.8 : 0.9, po = i % 4;
  for (const s of [-1, 1]) { const f = [s * w, 0.05, ride ? 0 : s * (po === 1 ? 0.14 : 0.02)], h = [s * 0.09, hip, 0], k = [(f[0] + h[0]) / 2 + s * (ride ? 0.05 : 0.01), hip * 0.52, ride ? 0.14 : 0.03]; body.add(limb(h, k, 0.075, leg), limb(k, f, 0.052, leg), limb([f[0], 0.04, f[2] - 0.05], [f[0], 0.04, f[2] + 0.13], 0.04, ride || i % 2 ? skin : leg));
    const sh = [s * 0.19, hip + 0.5, 0], [e, n] = ride ? [[s * 0.22, hip + 0.3, 0.2], [s * 0.17, hip + 0.36, 0.44]] : po === 2 ? [[s * 0.34, hip + 0.26, -0.04], [s * 0.15, hip + 0.06, 0.07]] : po === 3 && s > 0 ? [[0.32, hip + 0.42, 0.14], [0.12, hip + 0.72, 0.16]] : [[s * 0.25, hip + 0.24, -0.02], [s * 0.24, hip, 0.09]]; body.add(limb(sh, e, 0.05, c), limb(e, n, 0.04, ride ? c : skin)); }
  const t = mesh(new THREE.CapsuleGeometry(0.145, 0.3, 4, 10), c, 0, hip + 0.29, 0); t.scale.set(1.15, 1, 0.78); const hd = mesh(new THREE.SphereGeometry(0.1, 12, 10), skin, 0, hip + 0.75, 0.01), hr = mesh(new THREE.SphereGeometry(0.108, 12, 8, 0, Math.PI * 2, 0, 1.7), hair, 0, hip + 0.765, -0.012); hd.scale.y = 1.2; hr.rotation.x = -0.35; body.add(t, hd, hr, limb([0, hip + 0.52, 0], [0, hip + 0.66, 0], 0.045, skin)); if (ride) body.rotation.y = Math.PI / 2;
  p.add(body); p.scale.setScalar(0.96 + rnd() * 0.12); return p;
}
// Am Strand liegender Kite
function parked(i) { const g = new THREE.Group(), s = new THREE.Shape(); s.absarc(0, 0, 3.4, 0.25, Math.PI - 0.25, false); s.absarc(0, -0.5, 2.2, Math.PI - 0.1, 0.1, true); const a = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 18 }), mat([0xd8452e, 0x1f7fb5, 0xf0b429, 0x57a05a][i % 4], 0.6, { side: THREE.DoubleSide }), 0, 0.12, 0); a.rotation.x = -1.35; const t = mesh(new THREE.TorusGeometry(3.4, 0.11, 8, 26, Math.PI - 0.5), mat(0x15202a, 0.6), 0, 0.2, 0); t.rotation.set(-1.35, 0, 0); t.rotateZ(0.25); g.add(a, t); return g; }
function flag(c) { const g = new THREE.Group(); g.add(cyl(0.05, 0.07, 6, mat(0xdedbd2), 0, 3, 0, 8)); const f = mesh(new THREE.PlaneGeometry(0.9, 3.2, 3, 6), mat(c, 0.7, { side: THREE.DoubleSide }), 0.5, 4.2, 0); g.add(f); return g; }
function pavilion(w, d) { const g = new THREE.Group(), wood = mat(0x8a7257, 0.9), gl = mat(0x203541, 0.1, { metalness: 0.5 }); g.add(box(w + 9, 0.3, d + 11, wood, 0, 2.1, 3), box(w, 3, d, mat(0x6b5844, 0.85), 0, 3.7, 0), box(w * 0.92, 2, 0.1, gl, 0, 3.7, d / 2 + 0.03), box(0.1, 2, d * 0.8, gl, w / 2 + 0.03, 3.7, 0), box(w + 1.6, 0.3, d + 1.6, mat(0x3d4246, 0.8), 0, 5.35, 0)); for (let x = -1; x <= 1; x += 0.5) for (const z of [-1, 0, 1]) g.add(cyl(0.18, 0.18, 4.4, wood, x * (w / 2 + 4), 0, 3 + z * (d / 2 + 4), 8)); for (let i = 0; i < 9; i++) g.add(box(0.06, 1, 0.06, wood, (i / 8 - 0.5) * (w + 9), 2.7, d / 2 + 8.4)); g.add(box(w + 9, 0.08, 0.1, wood, 0, 3.2, d / 2 + 8.4)); for (let i = 0; i < 4; i++) { const u = mesh(new THREE.ConeGeometry(1.5, 0.6, 8), mat([0xe8e2d4, 0xc7523a][i % 2], 0.8), (i / 3 - 0.5) * w, 4.6, d / 2 + 5); g.add(u, cyl(0.04, 0.04, 2.6, wood, u.position.x, 3.5, u.position.z, 6)); } return g; }
function lighthouse(h, r, bands, lantern) { const g = new THREE.Group(), n = bands.length; for (let i = 0; i < n; i++) g.add(cyl(r * (1 - 0.32 * (i + 1) / n), r * (1 - 0.32 * i / n), h * 0.8 / n, mat(bands[i], 0.55), 0, h * 0.8 * (i + 0.5) / n, 0, 24)); g.add(cyl(r * 0.95, r * 0.8, h * 0.025, mat(0x2a2a2a), 0, h * 0.81, 0, 24), cyl(r * 0.5, r * 0.5, h * 0.1, mat(0xfff2c0, 0.1, { emissive: 0xffd77a, emissiveIntensity: 0.5 }), 0, h * 0.87, 0), mesh(new THREE.ConeGeometry(r * 0.66, h * 0.08, 20), mat(lantern, 0.5), 0, h * 0.96, 0)); return g; }
const marram = (S, cx, cz, rx, rz, n, lo, dry = 0.36) => scatter(grassTex(), 2.0, 0.95, Math.round(n * 2), () => { const x = cx + (rnd() + rnd() - 1) * rx, z = cz + (rnd() + rnd() - 1) * rz, h = S.h(x, z); return h > lo && noise(x / 9, z / 9) > dry && [x, h, z]; }, 0.16, 1.85);

// ---------- Reviere ----------
export const REAL = {
  brouwersdam: {
    hint: 'Zeeland, Nordseeseite des Damms: breiter Strand, flache Sandbank, kleine Wellen. Westsüdwest weht am Strand entlang.',
    name: 'Brouwersdam', real: true, wave: 0.72, wind: 0.15, near: [2600, 2600], far: 16000, unit: 0.02, water: { deep: [0.030, 0.085, 0.085], shal: [0.10, 0.25, 0.21], sand: [0.40, 0.34, 0.24] },
    bounds: [-1200, -1100, 2400, 1500], lim: [-1080, 1080, -1020, 380], start: [60, -215], shore: [0, -200, 0], mesh: [320, 1000, 6500, 1000, 6500], soil: [2.2, 4.6, 0.1],
    h(x, z) { const h = at('brouwersdam', x, z); return z < 200 ? dunes(h, x, z, 5.5, 1.6) + (h > -6 ? 0.12 * (noise(x / 26, z / 13) - 0.5) : 0) : h; },
    deco(g, S) {
      const crest = x => { let b = 0, m = -9; for (let z = -40; z < 190; z += 10) { const h = at('brouwersdam', x, z); if (h > m) { m = h; b = z; } } return b; }, line = d => Array.from({ length: 23 }, (_, i) => { const x = -1210 + i * 110; let s = 0; for (let k = -2; k <= 2; k++) s += crest(x + k * 60) / 5; return [x, s + d]; }); // N57 auf dem Damm, daneben der Radweg
      const N57 = line(34); road(g, S, N57, 8); road(g, S, line(14), 3, 0xa06a58, false); const zAt = x => { const i = Math.min(21, Math.max(0, Math.floor((x + 1210) / 110))), t = (x + 1210) / 110 - i; return N57[i][1] * (1 - t) + N57[i + 1][1] * t; };
      for (let i = 0; i < 46; i++) { const x = -330 + i * 13 + rnd() * 5; if (rnd() < 0.82) put(g, S, van(Math.floor(rnd() * 40)), x, zAt(x) + 7.5, Math.PI / 2 + rnd() * 0.06, 0.1); }
      const wl = x => { let z = 120; while (S.h(x, z) > 0.1 && z > -260) z -= 2; return z; }; // Wasserlinie
      for (const [x, w] of [[-150, 20], [265, 16], [-620, 15]]) put(g, S, pavilion(w, 11), x, wl(x) + 52, Math.PI, -0.6); [0xe2572b, 0x1f7fb5, 0xf0b429, 0xe8e6e0].forEach((c, i) => put(g, S, flag(c), -122 + i * 5, wl(-122) + 40, -0.2));
      for (let i = 0; i < 9; i++) { const x = -90 + i * 34 + rnd() * 14; put(g, S, parked(i), x, wl(x) + 13 + rnd() * 12, 2.9 + rnd() * 0.4); }
      g.add(marram(S, 40, 40, 620, 125, 11000, 1.9, 0.3), marram(S, 0, 40, 1200, 130, 3500, 2.4)); g.add(trees('busch', 6, 4, 380, () => { const x = 300 + rnd() * 900, z = 170 + rnd() * 700, h = S.h(x, z); return h > 1.2 && noise(x / 60, z / 60) > 0.55 && [x, h, z]; }));
      // Port Zélande am Grevelingenmeer: Ferienhäuser, Kuppelbad und Hafen
      for (let i = 0; i < 44; i++) { const x = 640 + (i % 11) * 34 + rnd() * 8, z = 330 + Math.floor(i / 11) * 46 + rnd() * 8; if (S.h(x, z) > 0.9) put(g, S, house(8, 9, 5, [0xf1ede2, 0xe6d9bf, 0xd9e0e2][i % 3], [0x8b3f2f, 0x5b4a40][i % 2]), x, z, 0.2 + rnd() * 0.3, -0.5); }
      put(g, S, mesh(new THREE.SphereGeometry(19, 28, 12, 0, 6.3, 0, 1.45), mat(0xbfd3d8, 0.15, { metalness: 0.4 })), 830, 300, 0, -1); for (let i = 0; i < 40; i++) { const x = 1010 + (i % 10) * 16, z = 560 + Math.floor(i / 10) * 22; if (S.h(x, z) < -0.6) { const b = new THREE.Group(); b.add(box(2.4, 1.1, 8, mat(0xf2f0ea, 0.4)), cyl(0.07, 0.09, 11, mat(0xd6d9db), 0, 6, 0, 6)); b.position.set(x, 0.3, z); g.add(b); } }
      // Gelbe Bojen begrenzen die Kitezone
      for (let i = 0; i < 8; i++) { const x = -560 + i * 150, z = wl(x) - 330; const b = new THREE.Group(); b.add(mesh(new THREE.SphereGeometry(0.75, 18, 12), mat(0xf2c200, 0.5), 0, 0.25, 0), cyl(0.05, 0.05, 1.6, mat(0x333333), 0, 1.3, 0, 6)); b.position.set(x, 0, z); b.userData.float = true; g.add(b); }
    },
  },
  reschensee: {
    hint: 'Vinschgau, 1498 m hoch: konstanter Südwind durchs Tal. Der Kirchturm von Alt-Graun steht wirklich im Wasser, also Abstand halten.',
    name: 'Reschensee', real: true, wind: -1.82, near: [3000, 4600], far: 15000, unit: 0.05, calm: true, alp: 0.42, water: { deep: [0.012, 0.10, 0.115], shal: [0.075, 0.33, 0.31], sand: [0.33, 0.33, 0.28] },
    bounds: [-1450, -2250, 2900, 4500], lim: [-1500, 1000, -2350, 2350], start: [20, -225], view: [349, -302], shore: [250, -70, 1.57], mesh: [380, 1350, 5600, 2000, 5000],
    h(x, z) { const h = at('reschensee', x, z); if (h < 0.5) return h; const m = ss(40, 420, h); return h + ss(1, 5, h) * 1.6 * (fbm(x / 40, z / 40) - 0.45) + m * (130 * (ridged(x / 620 + 3, z / 620 + 1) - 0.42) + 26 * (fbm(x / 90, z / 90) - 0.5)); },
    // Wald an den Hängen, Wiesen auf dem Schwemmkegel und an der Ostseite unten
    wood(x, z, h) { return Math.min(1, forest(x, z, h * 0.42 + 14) * 1.2 + 0.75 * ss(70, 130, h) * ss(640, 500, h + 90 * noise(x / 90, z / 90)) * ss(0.3, 0.45, noise(x / 260 + 4, z / 260))) * (x > 0 ? ss(25, 110, h + 50 * noise(x / 120, z / 120)) : 1); },
    deco(g, S) {
      // Kirchturm von Alt-Graun: 14. Jahrhundert, steht seit der Stauung 1950 im Wasser
      const stone = mat(0xa9a090, 0.95), dark = mat(0x1a1a1c, 1), t = new THREE.Group(), [tx, tz] = S.tower; t.add(box(5.6, 30, 5.6, stone, 0, 0, 0), box(6.1, 0.35, 6.1, mat(0x8f8778, 0.95), 0, 9.2, 0), box(6.1, 0.35, 6.1, mat(0x8f8778, 0.95), 0, 4.6, 0), box(6.3, 0.5, 6.3, mat(0x8f8778, 0.95), 0, 15, 0)); const roof = mesh(new THREE.ConeGeometry(4.35, 7, 4), mat(0x5b3f33, 0.85), 0, 18.7, 0); roof.rotation.y = Math.PI / 4; t.add(roof, cyl(0.05, 0.05, 1.8, dark, 0, 23, 0, 6), box(0.9, 0.08, 0.08, dark, 0, 23.2, 0));
      for (let s = 0; s < 4; s++) { const f = new THREE.Group(); for (const [y, n, w, h] of [[12.2, 2, 0.95, 2.6], [7.1, 2, 0.75, 1.9], [2.6, 1, 0.6, 1.4]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w * 1.35; f.add(box(w, h, 0.12, dark, x, y, 2.8)); const a = mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.12, 14), dark, x, y + h / 2, 2.8); a.rotation.x = Math.PI / 2; f.add(a); } const c = mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 22), mat(0xe9e4d6, 0.7), 0, 10, 2.8); c.rotation.x = Math.PI / 2; f.add(c); f.rotation.y = s * Math.PI / 2; t.add(f); } t.position.set(tx, 0, tz); t.rotation.y = 0.25; g.add(t);
      // Graun auf dem Schwemmkegel, Reschen am Nordende
      const vill = (cx, cz, n, r) => { for (let i = 0; i < n * 3 && n > 0; i++) { const a = rnd() * 6.28, q = Math.sqrt(rnd()) * r, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q * 0.8, h = S.h(x, z); if (h < 2.5 || h > 60) continue; n--; put(g, S, house(10 + rnd() * 5, 11 + rnd() * 4, 6 + Math.floor(rnd() * 2) * 2.8, [0xf3eee2, 0xefe3cb, 0xf7f4ee, 0xe7dcc8][n % 4], [0x5a4a40, 0x6e4334, 0x4b4f52][n % 3], { wood: n % 3 > 0 }), x, z, rnd() * 6, -1.2); } }; vill(960, 60, 44, 230); vill(-420, -2120, 46, 330); vill(640, 900, 5, 120);
      const ch = new THREE.Group(); ch.add(house(9, 20, 9, 0xf6f3ea, 0x54443b, { bare: true, steep: 1.3 }), box(5, 21, 5, mat(0xf6f3ea), 0, 10, 12)); const sp = mesh(new THREE.ConeGeometry(3.7, 13, 4), mat(0x7a3a2c, 0.6), 0, 27, 12); sp.rotation.y = 0.785; ch.add(sp); put(g, S, ch, 900, 20, 1.2, -1);
      const sh = z => { let x = 200; while (S.h(x, z) < 1 && x < 1400) x += 4; return x; }, st = []; for (let z = -1250; z <= 2100; z += 150) st.push([sh(z) + (Math.abs(z - 80) < 330 ? 60 : 36), z]); road(g, S, st, 8); // Staatsstraße am Ostufer
      const hut = house(9, 6, 3, 0x8a6a4a, 0x43474a), kx = sh(330); put(g, S, hut, kx + 16, 330, -1.4, -0.3); for (let i = 0; i < 9; i++) put(g, S, van(i * 3 + 1), kx + 30 + (i % 2), 300 + i * 6 + 12, 1.5, 0.1); for (let i = 0; i < 6; i++) put(g, S, parked(i + 1), sh(230 + i * 24) + 9, 230 + i * 24, 1 + rnd());
      const ok = (rx, rz, solo) => () => { const x = (rnd() + rnd() + rnd() - 1.5) * rx, z = (rnd() + rnd() + rnd() - 1.5) * rz, h = S.h(x, z); if (h < 3 || h > 720) return; const f = S.wood(x, z, h); const dx = Math.abs(S.h(x + 5, z) - h), dz = Math.abs(S.h(x, z + 5) - h); return dx + dz < 9 && rnd() < (solo ? 0.1 * (1 - f) : f) && [x, h, z, 1.1 - h / 1500]; };
      g.add(trees('fichte', 8, 20, 9000, ok(2600, 3300), 0.12, 1.7), trees('fichte', 11, 22, 9000, ok(4400, 5400), 0, 1.7), trees('laub', 7, 9, 420, ok(2200, 3000, 1), 0.2));
    },
    tower: [349, -302],
  },
  ellenbogen: {
    hint: 'Königshafen bei Hochwasser: spiegelglatt und fast überall stehtief, im Norden die Dünen des Ellenbogens und der Leuchtturm List-Ost.',
    name: 'Sylt, Ellenbogen', real: true, wind: -0.12, near: [3200, 3200], far: 16000, unit: 0.02, calm: true, water: { deep: [0.028, 0.095, 0.09], shal: [0.12, 0.29, 0.24], sand: [0.42, 0.36, 0.26] },
    bounds: [-1500, -1500, 3000, 3000], lim: [-1450, 1450, -1450, 1450], start: [230, 40], shore: [-120, -70, Math.PI], mesh: [330, 1250, 6300, 1250, 6300], soil: [1.9, 4.2, 0.05],
    h(x, z) { return dunes(at('ellenbogen', x, z), x, z, 10, 1.7); },
    deco(g, S) {
      const W = 0xf1eee6, Rd = 0xb5261f; put(g, S, lighthouse(13, 2.3, [W, W, Rd, W], 0x9c241d), 498, -406 + 0, 0, -0.4); put(g, S, lighthouse(11, 2.3, [W, W, W, W], Rd), -2150, -820, 0, -0.4); // List-Ost mit roter Bauchbinde, List-West ganz weiß
      const south = x => { let z = 700; while (S.h(x, z) < 0.1 && z > -700) z -= 3; return z; }, rd = []; for (let x = -1500; x <= 420; x += 160) rd.push([x, south(x) - 95]); road(g, S, rd, 4.2, 0x9a958a, false);
      for (let i = 0; i < 17; i++) { const x = -110 + i * 6.4; put(g, S, van(i * 5 + 2), x, south(x) - 84, 0.05, 0.15); } for (let i = 0; i < 7; i++) { const x = -150 + i * 32; put(g, S, parked(i), x, south(x) - 14 - rnd() * 6, rnd()); }
      const wool = mat(0xe6e0d0, 1), leg = mat(0x2b2723, 1); for (let i = 0; i < 30; i++) { const x = -700 + rnd() * 1250, z = south(x) - 40 - rnd() * 130; if (S.h(x, z) < 1.4) continue; const s = new THREE.Group(), b = mesh(new THREE.SphereGeometry(0.42, 12, 9), wool, 0, 0.62, 0); b.scale.set(0.85, 0.85, 1.35); s.add(b, mesh(new THREE.SphereGeometry(0.17, 10, 8), leg, 0, 0.72, 0.66)); for (const a of [-0.18, 0.18]) for (const c of [-0.3, 0.3]) s.add(cyl(0.045, 0.04, 0.5, leg, a, 0.22, c, 6)); put(g, S, s, x, z, rnd() * 6); }
      g.add(marram(S, 180, -170, 620, 260, 11000, 1.8, 0.28), marram(S, 0, -230, 1400, 330, 3500, 1.9, 0.3)); for (let i = 0; i < 40; i++) { const x = 500 + rnd() * 900, z = 2500 + rnd() * 800; if (S.h(x, z) > 1.5) put(g, S, house(11, 9, 5, [0x9c4a35, 0xf0ece0][i % 2], [0x57493c, 0x6a5d4d][i % 2], { steep: 1.15 }), x, z, rnd() * 3, -0.5); }
      for (let i = 0; i < 6; i++) { const b = new THREE.Group(); b.add(cyl(0.05, 0.07, 4.5, mat(0xf2c200, 0.6), 0, 0, 0, 8), box(0.5, 0.35, 0.05, mat(0xf2c200, 0.6), 0, 2.1, 0)); b.position.set(-420 + i * 24, 0.4, 330 + i * 125); g.add(b); } // Pricken an der Grenze der Schutzzone
    },
  },
  gold: {
    hint: 'Orther Reede: großes, flaches Stehrevier mit Südwestwind. Im Südosten steht die Fehmarnsundbrücke.',
    name: 'Fehmarn, Gold', real: true, wind: -0.62, near: [2800, 2800], far: 16000, unit: 0.02, calm: true, water: { deep: [0.016, 0.105, 0.115], shal: [0.10, 0.36, 0.33], sand: [0.44, 0.40, 0.29] },
    bounds: [-1350, -1350, 2700, 2700], lim: [-1300, 1300, -1300, 1300], start: [150, 0], view: [1425, 2127], shore: [190, 0, 1.57], mesh: [320, 1100, 6400, 1100, 6400], soil: [0.5, 1.0, 0.92],
    h(x, z) { const h = at('gold', x, z); return h > 0.8 ? h + 0.5 * (fbm(x / 60, z / 60) - 0.45) : h; },
    deco(g, S) {
      const wl = z => { let x = 0; while (S.h(x, z) < 0.1 && x < 1300) x += 3; return x; };
      // Fehmarnsundbrücke: 963 m lang, Netzwerkbogen über 248 m, Scheitel 69 m über dem Wasser
      const br = new THREE.Group(), st = mat(0xaeb9bd, 0.6), con = mat(0x9b9a94, 0.9), L = 963; br.add(box(21, 2.6, 270, st, 0, 25.5, 0)); for (const s of [-1, 1]) { const r = box(21, 2.6, (L - 268) / 2, st, 0, 21.5, s * (134 + (L - 268) / 4)); r.rotation.x = s * 0.024; br.add(r); for (let i = 0; i < 4; i++) br.add(box(16, 30 - i * 1.7, 3.6, con, 0, 9.5 - i * 0.9, s * (134 + i * 88))); const pts = Array.from({ length: 33 }, (_, i) => { const u = i / 16 - 1, q = 1 - u * u; return new THREE.Vector3(s * (10.2 - 7.6 * q), 26 + 43 * q, u * 124); }); br.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 1.15, 8), st)); const hp = []; for (let i = 2; i < 31; i++) for (const d of [-26, 26]) { const p = pts[i], z = Math.max(-122, Math.min(122, p.z + d)); hp.push(p.x, p.y, p.z, s * 10.2, 26, z); } const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); br.add(new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0x8f9a9e }))); }
      br.position.set(1425, 0, 2127); br.rotation.y = -0.42 + Math.PI; g.add(br);
      put(g, S, lighthouse(9, 1.5, [0xf1eee6, 0xb5261f, 0xf1eee6], 0xb5261f), wl(1080) + 34, 1080, 0, -0.3); const fl = new THREE.Group(); fl.add(cyl(3.1, 4.2, 31, mat(0xc7a45c, 0.85), 0, 15.5, 0, 8), cyl(3.7, 3.7, 0.8, mat(0x333333), 0, 31, 0, 8), cyl(2, 2, 3.4, mat(0xb5261f, 0.5), 0, 33, 0, 12), mesh(new THREE.ConeGeometry(2.4, 2.2, 12), mat(0xb5261f, 0.5), 0, 35.8, 0)); fl.position.set(-4620, 1, -2450); g.add(fl); // Strukkamphuk und Flügge
      const tw = mat(0xeef0f0, 0.5); for (const [x, z] of [[2600, -1500], [3000, -1750], [3400, -1450], [2850, -2200], [3300, -2400], [3800, -1950], [2300, -2600], [2700, -3000]]) { const t = new THREE.Group(), r = new THREE.Group(); t.add(cyl(1.1, 2.1, 78, tw, 0, 39, 0, 12), box(2.6, 2.6, 7, tw, 0, 78.5, 0)); for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.add(box(1.5, 36, 0.4, tw, 0, 18, 0)); b.rotation.z = i * 2.094; r.add(b); } r.position.set(0, 78.5, 4.2); r.userData.spin = 0.9; t.add(r); put(g, S, t, x, z, -2.2); }
      for (let i = 0; i < 24; i++) { const z = -120 + i * 7; put(g, S, van(i * 5 + 3), wl(z) + 74 + (i % 2), z, 1.55, 0.1); } for (const [z, c] of [[-150, 0xf0ece0], [70, 0x3a6f8c]]) put(g, S, house(11, 6, 3, c, 0x474b4e), wl(z) + 62, z, 1.57, -0.2); [0xe2572b, 0xf0b429, 0x1f7fb5, 0xe8e6e0].forEach((c, i) => put(g, S, flag(c), wl(90) + 46, 84 + i * 5, 1.2));
      for (let i = 0; i < 10; i++) { const z = -150 + i * 27; put(g, S, parked(i), wl(z) + 9 + rnd() * 6, z, 1.3 + rnd() * 0.5); }
      for (let i = 0; i < 26; i++) { const x = 800 + rnd() * 1500, z = -1200 + rnd() * 2200; if (S.h(x, z) > 0.7) put(g, S, house(12, 16, 5, [0x9c4a35, 0x8a3f2e, 0xe9e2d2][i % 3], [0x4d4438, 0x6b3a2c][i % 2]), x, z, rnd() * 3, -0.5); }
      g.add(trees('laub', 9, 11, 700, () => { const x = 560 + rnd() * 2400, z = (rnd() * 2 - 1) * 2300, h = S.h(x, z); return h > 0.8 && noise(x / 130, z / 130) > 0.6 && [x, h, z]; }), scatter(grassTex(), 2.2, 0.5, 9000, () => { const z = (rnd() + rnd() - 1) * 700, x = 330 + rnd() * 200, h = S.h(x, z); return h > 0.75 && [x, h, z]; }, 0.12, 1.7));
    },
  },
  lauterbourg: {
    hint: 'Baggersee im Elsass bei Karlsruhe, Südwest weht frei über den See. In echt ist Kiten hier laut Spotführern nur im Schulungsbetrieb erlaubt. Karte © OpenStreetMap, Bild Copernicus Sentinel.',
    name: 'Lauterbourg', real: true, photo: true, wind: -0.7, near: [4000, 4000], far: 16000, unit: 0.02, calm: true, water: { deep: [0.012, 0.135, 0.165], shal: [0.11, 0.37, 0.36], sand: [0.46, 0.42, 0.31] },
    bounds: [-900, -1000, 1800, 1950], lim: [-800, 720, -880, 860], start: [-70, -450], view: [420, 190], shore: [0, -690, Math.PI], mesh: [340, 1150, 6300, 1150, 6300], soil: [0.35, 0.95, 1],
    h(x, z) { const h = at('lauterbourg', x, z); return h > 1 ? h + ss(1, 3, h) * 0.5 * (fbm(x / 45, z / 45) - 0.45) : h; },
    tint(x, z) { return photo('lauterbourg', x, z); },
    deco(g, S) {
      const L = (x, z) => land('lauterbourg', x, z), H = extra.lauterbourg.haus, n = H.length / 6, up = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), c = new THREE.Color();
      // 1776 echte Grundrisse: Häuser mit Satteldach, große Hallen und Wohnwagen mit flachem Dach
      const wall = new THREE.BoxGeometry(1, 1, 1); wall.translate(0, 0.5, 0); const tri = new THREE.Shape(); tri.moveTo(-0.56, 0); tri.lineTo(0.56, 0); tri.lineTo(0, 1); const gab = new THREE.ExtrudeGeometry(tri, { depth: 1.06, bevelEnabled: false }); gab.translate(0, 0, -0.53);
      const inst = (geo, m, k) => { const o = new THREE.InstancedMesh(geo, m, k); o.count = 0; o.frustumCulled = false; g.add(o); return o; }, add = (o, w, h, d, col) => { M4.compose(p, q, new THREE.Vector3(w, h, d)); o.setMatrixAt(o.count, M4); o.setColorAt(o.count++, c.setHex(col)); };
      const A = inst(wall, blocks(1), n), B = inst(gab, blocks(3), n), F = inst(wall, mat(0xffffff, 0.7), n);
      for (let i = 0; i < n; i++) { const [x, z, w, d, a, h] = [H[i * 6], H[i * 6 + 1], H[i * 6 + 2] / 10, H[i * 6 + 3] / 10, H[i * 6 + 4] / 1000, H[i * 6 + 5] / 10], big = w * d > 700, camp = w * d < 75 && z < -600 && z > -960 && x > -460 && x < 40, y = S.h(x, z); p.set(x, y - 0.6, z); q.setFromAxisAngle(up, a); const v = Math.floor(rnd() * 5);
        add(A, w, h + 0.6, d, camp ? [0xf3f2ec, 0xe6e2d6, 0xf7f7f4, 0xd9dfe0, 0xece4d2][v] : big ? [0x9aa4a8, 0xb9bcb8, 0x7f8f96, 0xc9c6bb, 0xa9a49a][v] : [0xf0e6d2, 0xe9d9bd, 0xf4f0e6, 0xe2cfae, 0xdcd8cd][v]); p.y = y + h; if (big || camp) add(F, w + 0.5, 0.35, d + 0.5, camp ? 0xf5f5f2 : 0x6f777a); else add(B, w, w * 0.42, d, [0x9a4a35, 0x8a3f2e, 0xa85a40, 0x6e4a3c, 0x7a4334][v]); }
      // Dreifaltigkeitskirche in der Stadt, auf der Terrasse über dem See
      const [kx, kz] = S.kirche, ch = new THREE.Group(); ch.add(box(6.4, 27, 6.4, mat(0xe3cfae, 0.9), 0, 13.5, 0)); const sp = mesh(new THREE.ConeGeometry(4.9, 13, 8), mat(0x4a4f52, 0.6), 0, 33.5, 0); ch.add(sp, mesh(new THREE.SphereGeometry(2.6, 14, 10), mat(0x4a4f52, 0.6), 0, 28, 0)); put(g, S, ch, kx, kz, 0.2, -0.5);
      // Bäume dort, wo das Satellitenbild Wald zeigt, am Ufer dichter
      const wet = (x, z, r) => { for (let i = 0; i < 8; i++) if (S.h(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r) < 0 && L(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r) === 4) return true; return false; };
      const tree = (r, near) => () => { const x = (rnd() * 2 - 1) * r, z = (rnd() * 2 - 1) * r - (near ? 20 : 0); if (L(x, z) !== 1) return; const h = S.h(x, z); if (h < 0.7 || near && !wet(x, z, 60)) return; return [x, h, z, 0.75 + rnd() * 0.5]; };
      g.add(trees('laub', 10, 14, 3200, tree(850, true), 0.18, 0.95), trees('laub', 12, 17, 4200, tree(1100), 0.12, 0.9), trees('laub', 14, 18, 3800, tree(1980), 0, 0.85));
      g.add(trees('busch', 5.5, 4.2, 3600, () => { const x = (rnd() * 2 - 1) * 800, z = (rnd() * 2 - 1) * 850 - 20; if (L(x, z) !== 1) return; const h = S.h(x, z); return h > 0.45 && wet(x, z, 32) && [x, h - 0.9, z]; }, 0.2, 0.85)); // Gebüsch am Ufer
      g.add(trees('laub', 9, 11, 150, () => { const x = -430 + rnd() * 640, z = -970 + rnd() * 330, h = S.h(x, z); return h > 1.4 && L(x, z) !== 1 && !wet(x, z, 34) && [x, h, z]; }, 0.18, 1)); // Liegewiese und Camping
      const tw = (x, z, dx, dz) => { for (let i = 0; i < 260 && S.h(x, z) > 0.05; i++) { x += dx; z += dz; } return [x, z]; }; // vom Land zur Wasserlinie
      g.add(scatter(grassTex(), 1.6, 1.5, 3200, () => { let x = (rnd() * 2 - 1) * 700, z = (rnd() * 2 - 1) * 800 - 20, k = 0; if (S.h(x, z) > 0) return; const a = rnd() * 6.283; while (S.h(x, z) < -0.05 && k++ < 90) { x += Math.sin(a) * 7; z += Math.cos(a) * 7; } x += Math.sin(a) * rnd() * 3; z += Math.cos(a) * rnd() * 3; const h = S.h(x, z); return h > -0.3 && h < 1.2 && L(x, z) !== 2 && !(z < -520 && x < 170) && noise(x / 22, z / 22) > 0.4 && [x, h, z]; }, 0.18, 1.3)); // Schilf
      // Badestrand mit Sonnenschirmen und Leuten, dahinter die Liegewiese
      const beach = u => tw(-255 + u * 385, -700 - 150 * u ** 0.6, 0.35, 1.3); for (let i = 0; i < 12; i++) { const [x, z] = beach(0.12 + i * 0.072), u = new THREE.Group(); u.add(cyl(0.03, 0.03, 2.2, mat(0xe8e6de), 0, 1.1, 0, 6), mesh(new THREE.ConeGeometry(1.3, 0.5, 10), mat([0xe2572b, 0xf0b429, 0x1f7fb5, 0xf4f1e8][i % 4], 0.8), 0, 2.3, 0)); put(g, S, u, x - 3, z - 9 - rnd() * 6, 0); }
      for (let i = 0; i < 12; i++) { const x = -40 + i * 9; put(g, S, van(i * 5 + 1), x, -905 + (i % 2), 0.1, 0.1); }
      // Segelbasis: Haus, Steg, Jollen und Katamarane, Schulkites auf der Wiese
      const [bx, bz] = tw(-330, -560, 1.3, 0.1), wood = mat(0x8a7257, 0.9), hull = mat(0xf2f0ea, 0.4), sail = [0xf4f1e8, 0xe2572b, 0x1f7fb5, 0xf0b429]; put(g, S, house(9, 18, 3.4, 0xe9e2d2, 0x6b4a3c), bx - 38, bz - 6, 0.5, -0.4);
      g.add(box(34, 0.25, 2.4, wood, bx + 15, 0.45, bz - 8)); for (let i = 0; i < 6; i++) g.add(cyl(0.14, 0.14, 4, wood, bx + 2 + i * 6, -0.9, bz - 9.3, 8));
      const boat = (i, cat) => { const o = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, 6.2); s.quadraticCurveTo(-1.6, 3, -2.3, 0); for (const x of cat ? [-1.1, 1.1] : [0]) { const b = mesh(new THREE.SphereGeometry(1, 14, 8), hull, x, 0.25, 0); b.scale.set(cat ? 0.24 : 0.7, 0.32, 2.3); o.add(b); } if (cat) o.add(box(2.3, 0.08, 1.7, mat(0x2a2e32), 0, 0.5, 0)); o.add(cyl(0.04, 0.05, 7, mat(0xc9ccce, 0.4), 0, 3.9, 0.5, 6)); if (i % 3 !== 1) { const t = mesh(new THREE.ShapeGeometry(s), mat(sail[i % 4], 0.8, { side: THREE.DoubleSide }), 0, 0.9, 0.42); t.rotation.y = -Math.PI / 2 + 0.25; o.add(t); } return o; };
      for (let i = 0; i < 9; i++) put(g, S, boat(i, i % 2), bx - 9 - (i % 3) * 5, bz + 6 + Math.floor(i / 3) * 7, 0.7 + rnd() * 0.3); for (let i = 0; i < 4; i++) { const o = boat(i, i % 2); o.position.set(bx + 8 + i * 6.5, 0.05, bz - 12.5); o.userData.float = true; g.add(o); } for (let i = 0; i < 3; i++) put(g, S, parked(i), bx - 14, bz + 34 + i * 14, 1.2 + rnd()); put(g, S, flag(0x1f7fb5), bx - 12, bz - 3, 0.6);
      // Kieswerke: Halden, Förderbänder, Silo. Der Schwimmbagger liegt vor dem Ostufer
      const kies = mat(0xcfc4a8, 1), st = mat(0x5f7f8c, 0.7), rust = mat(0xb06a35, 0.8), band = (x, z, a, l) => { const o = new THREE.Group(), b = box(1.5, 0.5, l, st, 0, l * 0.17 + 1, 0); b.rotation.x = -0.34; o.add(b); for (const k of [-0.2, 0.15, 0.42]) { const y = 1 + l * (0.17 + k * 0.335); o.add(cyl(0.12, 0.12, y + 1, st, -0.6, y / 2 - 0.5, k * l * 0.94, 6), cyl(0.12, 0.12, y + 1, st, 0.6, y / 2 - 0.5, k * l * 0.94, 6)); } put(g, S, o, x, z, a); };
      for (const [x, z, k] of [[420, 520, 7], [-120, 745, 5], [560, -235, 4]]) { for (let i = 0; i < k; i++) { const a = i * 2.4, r = 18 + i * 9, hx = x + Math.cos(a) * r, hz = z + Math.sin(a) * r, R = 7 + rnd() * 7; if (S.h(hx, hz) < 0.6) continue; put(g, S, mesh(new THREE.ConeGeometry(R, R * 0.62, 22), kies), hx, hz, 0, R * 0.29); band(hx + R * 0.7, hz + 13, Math.PI + 0.4, 26); } const w = new THREE.Group(); w.add(box(9, 13, 8, st, 0, 6.5, 0), box(9.6, 0.5, 8.6, mat(0x3d4a50), 0, 13.2, 0), cyl(2.4, 2.4, 11, mat(0xb9c0c2, 0.5, { metalness: 0.3 }), 8, 5.5, 0, 18)); put(g, S, w, x + 8, z + 4, 0.4, -0.3); }
      const bg = new THREE.Group(); bg.add(box(11, 1.5, 24, rust, 0, 0.45, 0), box(5, 4, 7, mat(0xe8e4d8, 0.7), 0, 3.2, 7), box(0.8, 11, 0.8, st, -3.6, 6, -7), box(0.8, 11, 0.8, st, 3.6, 6, -7), box(8.4, 0.9, 0.9, st, 0, 11.4, -7)); const arm = box(1.1, 0.9, 17, st, 0, 6.3, -13); arm.rotation.x = 0.62; bg.add(arm); bg.position.set(500, 0, 285); bg.rotation.y = 0.5; bg.userData.float = true; g.add(bg); for (let i = 0; i < 9; i++) { const b = cyl(0.8, 0.8, 5.4, rust, 507 + i * 5.2, 0.15, 296 + i * 8.6, 12); b.rotation.set(Math.PI / 2, 0, -0.54); g.add(b); }
    },
    kirche: [731, -1340],
  },
};
