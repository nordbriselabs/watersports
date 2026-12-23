// Fahrer (Gelenkfigur mit inverser Kinematik) und Material: Boards, Segel, Kite, Wing, Paddel
import * as THREE from 'three';
import { canvas } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), lerp = (a, b, t) => a + (b - a) * t;
const std = (c, r = 0.6, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
const q0 = new THREE.Quaternion(), t1 = V(), t2 = V(), t3 = V(), m4 = new THREE.Matrix4();
function rod(m, a, b) { t1.subVectors(b, a); const l = t1.length() || 1e-4; m.position.copy(a); m.quaternion.setFromUnitVectors(UP, t1.divideScalar(l)); m.scale.set(1, l, 1); }
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; } }); return o; };

export class Rider {
  constructor() {
    this.g = new THREE.Group(); const suit = std(0x15191f, 0.55), acc = std(0x0f6f86, 0.5), skin = std(0xc58c68, 0.6), hair = std(0x4a3222, 0.85), boot = std(0x0c0e11, 0.7);
    const limb = (r0, rm, r1, m) => new THREE.Mesh(lathe([[0, -r0 * 0.8], [r0 * 0.75, -r0 * 0.5], [r0, 0], [rm, 0.32], [lerp(rm, r1, 0.6), 0.7], [r1, 1], [r1 * 0.7, 1.03], [0, 1.05]]), m);
    this.l = {};
    for (const s of 'LR') { this.l['th' + s] = limb(0.088, 0.09, 0.062, suit); this.l['sh' + s] = limb(0.062, 0.064, 0.04, suit); this.l['ua' + s] = limb(0.058, 0.055, 0.042, acc); this.l['fa' + s] = limb(0.043, 0.045, 0.029, suit); }
    this.torso = new THREE.Mesh(lathe([[0, -0.13], [0.1, -0.12], [0.158, -0.04], [0.16, 0.05], [0.132, 0.2], [0.15, 0.34], [0.182, 0.46], [0.175, 0.54], [0.1, 0.6], [0.055, 0.63], [0, 0.64]], 22), suit);
    this.vest = new THREE.Mesh(lathe([[0.135, 0.17], [0.143, 0.2], [0.162, 0.34], [0.192, 0.46], [0.186, 0.53], [0.12, 0.592]], 22), acc);
    this.harn = new THREE.Mesh(lathe([[0.168, -0.01], [0.173, 0.05], [0.153, 0.16], [0.146, 0.18]], 22), std(0x23282f, 0.8));
    this.body = new THREE.Group(); this.body.add(this.torso, this.vest, this.harn); this.body.children.forEach(m => { m.scale.z = 0.7; });
    this.head = new THREE.Group(); const sk = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 18), skin); sk.scale.set(0.88, 1.16, 1); sk.position.y = 0.1; const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.045, 8), skin); nose.position.set(0, 0.085, 0.108); nose.rotation.x = 0.5;
    const hr = new THREE.Mesh(new THREE.SphereGeometry(0.114, 22, 16, 0, 6.3, 0, 1.75), hair); hr.scale.set(0.93, 1.13, 1.02); hr.position.set(0, 0.112, -0.012); hr.rotation.x = -0.42; const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 14), skin); neck.position.y = -0.04;
    const gl = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.017, 8, 20, 2.5), std(0x111418, 0.15, { metalness: 0.5 })); gl.rotation.set(Math.PI / 2, 0, 0.32); gl.position.set(0, 0.12, 0.008); this.head.add(sk, nose, hr, neck, gl);
    this.hL = new THREE.Mesh(new THREE.SphereGeometry(0.043, 12, 10), skin); this.hR = this.hL.clone(); this.fL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), boot); this.fL.scale.set(0.85, 0.62, 2.35); this.fR = this.fL.clone();
    this.g.add(this.body, this.head, this.hL, this.hR, this.fL, this.fR, ...Object.values(this.l)); shadow(this.g);
    this.p = {}; for (const k of ['pel', 'che', 'fL', 'fR', 'hL', 'hR', 'ax', 'look', 'kn', 'el']) this.p[k] = V(0, 1, 0);
    this.first = true;
  }
  // T: Zielpose. ax = Schulterachse (rechts nach links), look = Blickrichtung, kn = Knierichtung, el = Ellbogenrichtung
  pose(T, dt, fast = 14, slow = 10) {
    const k = this.first ? 1 : 1 - Math.exp(-dt * slow), kh = this.first ? 1 : 1 - Math.exp(-dt * fast); this.first = false; const p = this.p;
    for (const n in T) p[n].lerp(T[n], n[0] === 'h' ? kh : k);
    const up = t1.subVectors(p.che, p.pel).normalize().clone(), ax = p.ax.clone().addScaledVector(up, -p.ax.dot(up)).normalize(), f = V().crossVectors(ax, up);
    m4.makeBasis(ax, up, f); this.body.quaternion.setFromRotationMatrix(m4); this.body.position.copy(p.pel); const L = p.che.distanceTo(p.pel) / 0.5; this.body.scale.set(1, L, 1);
    this.head.position.copy(p.che).addScaledVector(up, 0.17).addScaledVector(f, 0.015); t1.copy(p.look).normalize(); const hx = V().crossVectors(t2.copy(up).lerp(UP, 0.5), t1).normalize(), hy = V().crossVectors(t1, hx); m4.makeBasis(hx, hy, t1); this.head.quaternion.setFromRotationMatrix(m4);
    for (const s of 'LR') {
      const q = s === 'L' ? 1 : -1, hip = p.pel.clone().addScaledVector(ax, 0.095 * q).addScaledVector(up, -0.03), sho = p.che.clone().addScaledVector(ax, 0.19 * q).addScaledVector(up, -0.01);
      const ank = p['f' + s].clone(); ank.y += 0.05; this.ik(hip, ank, 0.45, 0.45, p.kn, this.l['th' + s], this.l['sh' + s]); const F = this['f' + s]; F.position.copy(ank).addScaledVector(p.kn, 0.045); F.position.y -= 0.02; F.rotation.y = Math.atan2(p.kn.x, p.kn.z);
      const el = p.el.clone().addScaledVector(ax, 0.35 * q); const h = p['h' + s].clone(); this.ik(sho, h, 0.3, 0.29, el, this.l['ua' + s], this.l['fa' + s]); this['h' + s].position.copy(h);
    }
  }
  ik(a, b, l1, l2, pole, A, B) {
    const d = t2.subVectors(b, a); let D = d.length(); const mx = (l1 + l2) * 0.995; if (D > mx) { b.copy(a).addScaledVector(d, mx / D); D = mx; } d.normalize();
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = t3.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), j = a.clone().addScaledVector(d, x).addScaledVector(n, h); rod(A, a, j); rod(B, j, b);
  }
}

// ---------- Boards ----------
function board(L, W, T, nose, tail, rocker, col, deco) {
  const n = 40, m = 12, p = [], uv = [], ix = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = (t - 0.5) * L, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), t > 0.5 ? nose : tail)), 0.55), w = W / 2 * e, y = rocker * (Math.pow(Math.max(0, t - 0.45) / 0.55, 2.6) + 0.3 * Math.pow(Math.max(0, 0.4 - t) / 0.4, 2)), th = T * (0.35 + 0.65 * Math.pow(e, 0.6));
    for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); p.push(w * Math.sign(c) * Math.pow(Math.abs(c), 0.55), y + th / 2 * Math.sign(s) * Math.pow(Math.abs(s), 0.75), z); uv.push((c + 1) / 2, s >= 0 ? 0.5 + t / 2 : t / 2); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const tx = canvas(128, 1024, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); deco(c, w, h / 2); });
  return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.15, side: THREE.DoubleSide }));
}
const pad = (w, l, z, y, c = 0x20262c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, l), std(c, 0.95)); m.position.set(0, y, z); return m; };
const fin = (h, c, z, x = 0) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(-c * 0.5, -h * 0.7, -c * 1.2, -h); s.quadraticCurveTo(-c * 0.75, -h * 0.4, -c, 0); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }), std(0x14181c, 0.3)); m.rotation.y = -Math.PI / 2; m.position.set(x, -0.03, z); return m; };
const strap = (z, x = 0, r = 0.085) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 6, 14, Math.PI), std(0x17191d, 0.9)); m.position.set(x, 0.055, z); return m; };

export function buildCraft(sport) {
  const g = new THREE.Group(), o = { g, deck: 0.05 };
  if (sport === 'surf') {
    g.add(board(1.88, 0.5, 0.062, 2.1, 3.4, 0.13, '#f4f1e8', (c, w, h) => { c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.1, w, h * 0.09); c.fillStyle = '#0f6f86'; c.fillRect(0, h * 0.2, w, h * 0.035); c.fillStyle = '#555'; c.fillRect(w / 2 - 1, 0, 2, h); }), pad(0.3, 0.3, -0.62, 0.05), fin(0.12, 0.11, -0.7), fin(0.11, 0.1, -0.56, 0.16), fin(0.11, 0.1, -0.56, -0.16));
  } else if (sport === 'sup') {
    g.add(board(3.6, 0.8, 0.13, 2.2, 4, 0.16, '#f2efe6', (c, w, h) => { c.fillStyle = '#0f7f8c'; c.fillRect(0, 0, w, h * 0.22); c.fillStyle = '#f0b429'; c.fillRect(0, h * 0.22, w, h * 0.025); c.fillStyle = '#3b4650'; c.fillRect(w * 0.08, h * 0.28, w * 0.84, h * 0.5); }), fin(0.2, 0.18, -1.35)); o.deck = 0.075;
    const pd = new THREE.Group(), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 1.62, 10), std(0x15181b, 0.3)); sh.position.y = -0.81; const bl = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), std(0xe2572b, 0.35)); bl.scale.set(0.1, 0.24, 0.013); bl.position.y = -1.8; const gr = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.08, 4, 8), std(0x15181b)); gr.rotation.z = Math.PI / 2; pd.add(sh, bl, gr); o.paddle = pd; g.add(pd);
  } else if (sport === 'wind') {
    g.add(board(2.38, 0.6, 0.105, 2.2, 5, 0.12, '#f3f0e7', (c, w, h) => { c.fillStyle = '#e8b21f'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = '#15242e'; c.fillRect(0, h * 0.57, w, h * 0.05); c.fillStyle = '#39424a'; c.fillRect(0, h * 0.05, w, h * 0.42); }), fin(0.34, 0.13, -0.98)); for (const x of [-0.16, 0.16]) g.add(strap(-0.38, x), strap(-0.78, x * 0.8)); o.deck = 0.065;
    o.sail = buildSail(); o.sail.g.position.set(0, 0.07, 0.12); g.add(o.sail.g);
  } else if (sport === 'kite') {
    g.add(board(1.4, 0.42, 0.03, 5, 5, 0.03, '#17323f', (c, w, h) => { c.fillStyle = '#e2572b'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(0, h * 0.4); c.fill(); c.fillStyle = '#f3f0e7'; c.beginPath(); c.moveTo(w, h); c.lineTo(0, h); c.lineTo(w, h * 0.6); c.fill(); }), pad(0.26, 0.22, 0.27, 0.022), pad(0.26, 0.22, -0.27, 0.022), fin(0.05, 0.06, 0.6, 0.15), fin(0.05, 0.06, -0.58, 0.15), fin(0.05, 0.06, 0.6, -0.15), fin(0.05, 0.06, -0.58, -0.15)); for (const z of [-0.27, 0.27]) { const s = strap(z, 0, 0.095); s.rotation.y = Math.PI / 2; s.position.y = 0.02; g.add(s); } o.deck = 0.025;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 10), std(0xe2572b, 0.5)); o.bar = bar; g.add(bar); o.kite = buildKite();
  } else {
    g.add(board(1.72, 0.64, 0.11, 2.4, 4, 0.07, '#f0ede4', (c, w, h) => { c.fillStyle = '#2f3a42'; c.fillRect(w * 0.06, h * 0.12, w * 0.88, h * 0.66); c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.86, w, h * 0.05); })); o.deck = 0.07;
    const car = std(0x101316, 0.25, { metalness: 0.3 }), foil = new THREE.Group(), mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 14), car); mast.scale.x = 0.14; mast.position.set(0, -0.46, -0.28); const fus = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.66, 4, 10), car); fus.rotation.x = Math.PI / 2; fus.position.set(0, -0.89, -0.36);
    const wg = (s, c, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10), car); m.scale.set(s / 2, 0.012, c / 2); m.position.set(0, -0.89, z); return m; }; foil.add(mast, fus, wg(0.98, 0.19, -0.06), wg(0.42, 0.09, -0.7)); g.add(foil); o.wing = buildWing(); g.add(o.wing);
  }
  if (sport === 'kite') { o.bd = new THREE.Group(); o.bd.add(...g.children.filter(c => c !== o.bar)); g.add(o.bd); }
  shadow(g); if (o.kite) shadow(o.kite.g); return o;
}

function buildSail() {
  const g = new THREE.Group(), H = 4.45, nu = 14, nv = 26, geo = new THREE.BufferGeometry(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = [], ix = [];
  const chord = v => { const y = v * H; return y < 1.32 ? lerp(0.95, 1.92, Math.pow(y / 1.32, 0.8)) : 1.92 * Math.pow(Math.max(0, 1 - Math.pow((y - 1.32) / (H - 1.32) * 0.985, 1.75)), 0.8) + 0.1; };
  const mast = v => -0.32 * Math.pow(v, 2.6);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) uv.push(i / nu, j / nv);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
  const tx = canvas(512, 1024, (c, W, Ht) => {
    c.fillStyle = 'rgba(214,232,236,.62)'; c.fillRect(0, 0, W, Ht); c.fillStyle = 'rgba(226,87,43,.97)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, Ht * 0.22); c.lineTo(0, Ht * 0.4); c.fill(); c.fillStyle = 'rgba(18,50,63,.97)'; c.beginPath(); c.moveTo(0, Ht * 0.4); c.lineTo(W, Ht * 0.22); c.lineTo(W, Ht * 0.29); c.lineTo(0, Ht * 0.5); c.fill(); c.fillStyle = 'rgba(243,240,231,.96)'; c.fillRect(0, Ht * 0.86, W, Ht * 0.14); c.fillStyle = 'rgba(18,50,63,.97)'; c.fillRect(0, 0, W * 0.09, Ht);
    c.strokeStyle = 'rgba(20,30,36,.28)'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(0, i * 34 - 200); c.lineTo(W, i * 34 + 60); c.stroke(); c.beginPath(); c.moveTo(0, i * 34 + 60); c.lineTo(W, i * 34 - 200); c.stroke(); } c.strokeStyle = 'rgba(12,16,20,.9)'; c.lineWidth = 7; for (const y of [0.1, 0.24, 0.39, 0.55, 0.7, 0.87]) { c.beginPath(); c.moveTo(0, Ht * y + 18); c.lineTo(W, Ht * y); c.stroke(); }
    c.fillStyle = 'rgba(18,50,63,.95)'; c.font = '700 120px sans-serif'; c.fillText('L 27', W * 0.3, Ht * 0.65);
  });
  const sm = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tx, transparent: true, roughness: 0.35, side: THREE.DoubleSide, depthWrite: true, clearcoat: 0.4 })); sm.renderOrder = 3; sm.frustumCulled = false; g.add(sm);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => V(0, i / 8 * H, mast(i / 8)))); g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.024, 8), std(0x14171a, 0.35)));
  const by = 1.36, bm = std(0x1a1e22, 0.4); for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(0, by, 0.06), V(s * 0.17, by, -0.18), V(s * 0.23, by, -0.8), V(s * 0.15, by, -1.55), V(0, by, -2.0)]); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.0155, 8), bm)); }
  const set = camber => { let k = 0; for (let j = 0; j <= nv; j++) { const v = j / nv, c = chord(v), tw = 0.25 * v * v; for (let i = 0; i <= nu; i++) { const u = i / nu; pos[k++] = -camber * (Math.sin(Math.PI * Math.pow(u, 0.62)) * 0.125 * c * (1 - 0.35 * v) + u * c * tw); pos[k++] = v * H + u * (v < 0.3 ? (1 - v / 0.3) * -0.02 : 0.02); pos[k++] = mast(v) - u * c; } } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
  set(1); return { g, set, by };
}
function buildKite() {
  const g = new THREE.Group(), nu = 40, nv = 10, p = [], uv = [], ix = [], span = a => { const t = a * 1.28; return [3.5 * Math.sin(t) * 1.12, 3.0 * (Math.cos(t) - 1)]; }, le = a => 0.95 - 1.25 * a * a, ch = a => 2.35 * Math.pow(1 - Math.pow(Math.abs(a), 2.6) * 0.86, 0.75);
  for (let i = 0; i <= nu; i++) { const a = i / nu * 2 - 1, [x, y] = span(a), nx = Math.sin(a * 1.28), ny = Math.cos(a * 1.28); for (let j = 0; j <= nv; j++) { const v = j / nv, b = 0.24 * Math.sin(Math.PI * Math.pow(v, 0.6)) + 0.03 * Math.abs(Math.sin(a * 11)) * v; p.push(x + nx * b, y + ny * b, le(a) - v * ch(a)); uv.push(i / nu, 1 - v); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const tx = canvas(1024, 256, (c, W, H) => { c.fillStyle = '#e2572b'; c.fillRect(0, 0, W, H); c.fillStyle = '#12323f'; c.fillRect(0, 0, W * 0.2, H); c.fillRect(W * 0.8, 0, W * 0.2, H); c.fillStyle = '#f3f0e7'; c.beginPath(); c.moveTo(W * 0.4, 0); c.lineTo(W * 0.62, 0); c.lineTo(W * 0.56, H); c.lineTo(W * 0.34, H); c.fill(); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2; for (let i = 0; i < 26; i++) { c.beginPath(); c.moveTo(i / 25 * W, 0); c.lineTo(i / 25 * W, H); c.stroke(); } });
  const u = { t: { value: 0 }, f: { value: 0.3 } }, cm = new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.13 });
  cm.onBeforeCompile = s => { s.uniforms.kt = u.t; s.uniforms.kf = u.f; s.vertexShader = 'uniform float kt,kf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat te=1.-uv.y;transformed+=normal*kf*te*te*(.075*sin(uv.x*70.+kt*34.)+.05*sin(uv.x*31.-kt*23.+te*5.));'); };
  g.add(new THREE.Mesh(geo, cm));
  const tub = std(0x12323f, 0.5), pts = []; for (let i = 0; i <= 24; i++) { const a = i / 12 - 1, [x, y] = span(a); pts.push(V(x, y, le(a))); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.115, 10), tub));
  for (const a of [-0.72, -0.37, 0, 0.37, 0.72]) { const [x, y] = span(a), nx = Math.sin(a * 1.28), ny = Math.cos(a * 1.28), q = []; for (let i = 0; i < 6; i++) { const v = i / 5 * 0.95, b = 0.24 * Math.sin(Math.PI * Math.pow(v, 0.6)) - 0.06; q.push(V(x + nx * b, y + ny * b, le(a) - v * ch(a))); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 12, 0.055, 8), tub)); }
  const [tx1, ty1] = span(1); return { g, u, tip: [tx1, ty1, le(1) - 0.2], mid: span(0.45).concat(le(0.45)) };
}
function buildWing() { // Spannweite = y, Profiltiefe = -z, Unterseite = +x (Luv)
  const g = new THREE.Group(), nu = 30, nv = 9, p = [], uv = [], ix = [], sp = 1.62, le = a => 0.55 - 0.72 * Math.pow(Math.abs(a), 1.8), ch = a => 1.22 * Math.pow(1 - Math.pow(Math.abs(a), 2.4) * 0.9, 0.7), dh = a => 0.32 * Math.pow(Math.abs(a), 1.5);
  for (let i = 0; i <= nu; i++) { const a = i / nu * 2 - 1; for (let j = 0; j <= nv; j++) { const v = j / nv; p.push(dh(a) - 0.14 * Math.sin(Math.PI * Math.pow(v, 0.6)), a * sp, le(a) - v * ch(a)); uv.push(i / nu, 1 - v); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const tx = canvas(512, 256, (c, W, H) => { c.fillStyle = '#f0b429'; c.fillRect(0, 0, W, H); c.fillStyle = '#12323f'; c.fillRect(0, 0, W * 0.16, H); c.fillRect(W * 0.84, 0, W * 0.16, H); c.fillStyle = 'rgba(243,240,231,1)'; c.fillRect(W * 0.41, 0, W * 0.18, H); c.fillStyle = 'rgba(190,220,228,1)'; c.fillRect(W * 0.24, H * 0.4, W * 0.12, H * 0.3); c.fillRect(W * 0.64, H * 0.4, W * 0.12, H * 0.3); });
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.55, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.1 })));
  const tub = std(0x12323f, 0.5), q = []; for (let i = 0; i <= 20; i++) { const a = i / 10 - 1; q.push(V(dh(a) + 0.02, a * sp, le(a))); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 50, 0.075, 10), tub));
  const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 1.05, 4, 10), tub); st.rotation.x = Math.PI / 2; st.position.set(0.05, 0, 0); g.add(st); const hd = std(0x15181b, 0.6); for (const z of [0.22, -0.28]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), hd); h.rotation.set(0, Math.PI / 2, -Math.PI / 2); h.position.set(0.09, 0, z); g.add(h); } return g;
}

// ---------- Pose je Sportart ----------
const vec = (x, y, z) => V(x, y, z);
export function poseRider(o, R, st, dt) {
  const { sport, side: s, hike: h, crouch: c, turn, t, prone, air } = st, d = o.deck, T = {}; let fast = 14;
  if (sport === 'surf') {
    if (prone > 0.5) {
      const a = t * 4.2, p = i => vec(i * 0.3, 0.1 + 0.26 * Math.max(0, Math.sin(a + (i > 0 ? 0 : Math.PI))) - 0.1, 0.35 + 0.42 * Math.cos(a + (i > 0 ? 0 : Math.PI)));
      Object.assign(T, { pel: vec(0, d + 0.13, -0.28), che: vec(0, d + 0.27, 0.2), fL: vec(0.09, d + 0.02, -1.16), fR: vec(-0.09, d + 0.02, -1.16), hL: st.pad ? p(1) : vec(0.24, d, 0.3), hR: st.pad ? p(-1) : vec(-0.24, d, 0.3), ax: vec(1, 0, 0), look: vec(0, 0.12, 1), kn: vec(0, -1, 0.01), el: vec(0, 0.6, -0.4) });
    } else {
      const k = 0.24 + c * 0.2, l = turn * 0.12;
      Object.assign(T, { pel: vec(-0.1 + l, d + 0.86 - k, -0.14), che: vec(0.06 + l * 1.8, d + 1.29 - k * 1.15, 0.08), fL: vec(0.0, d, 0.33), fR: vec(-0.02, d, -0.52), hL: vec(0.3 + l, d + 1.12 - k * 0.6 + turn * 0.15, 0.62), hR: vec(0.1 + l * 2, d + 1.3 - k - turn * 0.2, -0.62), ax: vec(0.45, 0, 0.9), look: vec(-turn * 0.5, -0.1, 1), kn: vec(0.86, 0, 0.5), el: vec(0.1, -0.7, 0) });
    }
  } else if (sport === 'sup') {
    const q = st.stroke, ps = st.pside, k = 0.09 + c * 0.2, z = 0.72 * Math.cos(q), lift = Math.max(0, -Math.sin(q)), blade = vec(ps * (0.5 + lift * 0.18), -0.32 + lift * 0.42, z * 0.85 + 0.18), top = vec(ps * (0.16 - lift * 0.05), d + 1.42 + lift * 0.1, 0.34 + z * 0.1);
    if (!st.pad) { blade.set(ps * 0.58, -0.02, -0.25); top.set(ps * 0.12, d + 1.36, 0.36); }
    st._b = (st._b || blade.clone()).lerp(blade, 1 - Math.exp(-dt * 12)); st._p = (st._p || top.clone()).lerp(top, 1 - Math.exp(-dt * 12)); const dir = V().subVectors(st._b, st._p).normalize(); o.paddle.position.copy(st._p); o.paddle.quaternion.setFromUnitVectors(V(0, -1, 0), dir); const low = st._p.clone().addScaledVector(dir, 0.78), f = st.pad ? 0.08 + 0.1 * Math.cos(q) : 0; fast = 40;
    Object.assign(T, { pel: vec(-ps * 0.02, d + 0.9 - k, -0.12), che: vec(ps * 0.05, d + 1.36 - k * 1.3 - f * 0.35, 0.06 + f), fL: vec(0.17, d, 0.02), fR: vec(-0.17, d, 0.02), hL: ps > 0 ? low : st._p.clone(), hR: ps > 0 ? st._p.clone() : low, ax: vec(1, 0, -ps * 0.35 * Math.cos(q) * (st.pad ? 1 : 0)), look: vec(turn * -0.3, -0.12, 1), kn: vec(0, 0, 1), el: vec(0, -0.8, -0.3) });
  } else if (sport === 'wind') {
    const S = o.sail.g, b = st.boom; S.rotation.set(0, 0, 0); S.quaternion.setFromEuler(new THREE.Euler(-0.1 - 0.05 * h, s * b, -s * (0.1 + 0.17 * h), 'ZXY')); if (Math.abs(st._c - s) > 0.02 || st._c === undefined) { st._c = s; o.sail.set(s); } S.updateMatrix();
    const g = z => vec(s * 0.2, o.sail.by, z).applyMatrix4(S.matrix), h1 = g(-0.42), h2 = g(-0.95), k = c * 0.16, m = h1.clone().add(h2).multiplyScalar(0.5);
    const che = vec(m.x + s * (0.44 + 0.06 * h), d + 1.36 - 0.12 * h - k, m.z - 0.02), pel = vec(s * (0.28 + 0.36 * h), d + 0.92 - 0.12 * h - k, m.z - 0.02); che.x = lerp(che.x, pel.x + s * 0.12, 0.35); const F = s > 0;
    Object.assign(T, { pel, che, fL: vec(s * 0.16, d, F ? -0.78 : -0.36), fR: vec(s * 0.16, d, F ? -0.36 : -0.78), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(0.12 * s, 0, F ? -1 : 1), look: vec(-s * 0.55, 0, 0.9), kn: vec(-s, 0, 0.25), el: vec(s * 0.2, -0.9, 0) }); fast = 30;
  } else if (sport === 'kite') {
    const k = c * 0.2, a = air ? 0.3 : 0, pel = vec(s * (0.12 + 0.5 * h), d + 0.86 - 0.24 * h - k - a * 0.6, -0.03), che = vec(s * (0.2 + 0.78 * h), d + 1.33 - 0.33 * h - k * 1.1 - a * 0.4, 0.0), L = st.lineDir, bc = che.clone().addScaledVector(L, 0.53 - 0.14 * st.sheet).add(vec(0, -0.12, 0)); st._bar = (st._bar || bc.clone()).lerp(bc, 1 - Math.exp(-dt * 14)); const B = st._bar, F = s > 0, bx = V().crossVectors(L, vec(s, 0.2, 0)).normalize(); if (bx.z < 0) bx.negate(); bx.applyAxisAngle(L, st.steer * 0.5 * s); o.bar.position.copy(B); o.bar.quaternion.setFromUnitVectors(UP, bx); st.barAxis = bx;
    const h1 = B.clone().addScaledVector(bx, 0.17), h2 = B.clone().addScaledVector(bx, -0.17);
    Object.assign(T, { pel, che, fL: vec(0, d, F ? -0.27 : 0.27), fR: vec(0, d, F ? 0.27 : -0.27), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(0, 0, F ? -1 : 1), look: vec(-s * 0.5, 0.05, 0.9), kn: vec(-s, 0.0, 0), el: vec(0, -1, 0) }); fast = 30;
    const gr = st.grab || 0, off = st.off || 0, hb = F ? 'hL' : 'hR', hf = F ? 'hR' : 'hL'; // hintere Hand greift, vordere bleibt an der Bar
    if (gr > 0.01) { T.pel.lerp(vec(s * 0.24, d + 0.5, -0.08), gr); T.che.lerp(vec(s * 0.1, d + 0.88, -0.14), gr); T[hb].lerp(vec(-s * 0.2, d + 0.02, -0.18), gr); T.look.lerp(vec(-s * 0.6, -0.4, 0.5), gr); }
    if (off > 0.01) { const H = vec(-s * 0.12, d + 0.78, -0.72); T[hb].lerp(H, off); T.fL.lerp(vec(-s * 0.05, d + 0.02, F ? -0.12 : 0.1), off); T.fR.lerp(vec(-s * 0.05, d + 0.02, F ? 0.1 : -0.12), off); T.pel.y += 0.1 * off; T.che.y += 0.1 * off; T[hf].copy(B); }
    o.bd.position.set(-s * 0.34 * off, 0.6 * off, -0.8 * off); o.bd.rotation.set(0.5 * off, 0, s * 1.35 * off);
  } else {
    const k = c * 0.18, b = st.boom, C = vec(-s * Math.sin(b), 0, -Math.cos(b)), lat = vec(s * Math.cos(b), 0, -Math.sin(b)), sp = vec(0, 0.72, 0).addScaledVector(lat, 0.69).normalize(), F = s > 0, W = o.wing, pel = vec(s * (0.06 + 0.24 * h), d + 0.86 - k, -0.1), che = vec(s * (0.1 + 0.3 * h), d + 1.33 - k * 1.1, 0.02), cen = vec(che.x - s * 0.44, d + 1.62 - k, 0.2);
    const zz = C.clone().negate(), yy = sp, xx = V().crossVectors(yy, zz); W.scale.x = xx.dot(lat) > 0 ? 1 : -1; m4.makeBasis(xx, yy, zz); const q = new THREE.Quaternion().setFromRotationMatrix(m4); W.quaternion.slerp(q, 1 - Math.exp(-dt * 9)); W.position.lerp(cen, 1 - Math.exp(-dt * 12)); W.updateMatrix(); const g = z => vec(0.16, 0, z).applyMatrix4(W.matrix), h1 = g(0.22), h2 = g(-0.28);
    Object.assign(T, { pel, che, fL: vec(s * 0.03, d, F ? -0.42 : 0.24), fR: vec(s * 0.03, d, F ? 0.24 : -0.42), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(0.5, 0, F ? -0.85 : 0.85), look: vec(-s * 0.2, -0.05, 1), kn: vec(-s * 0.8, 0, 0.6), el: vec(0, -1, 0) }); fast = 30;
  }
  R.pose(T, dt, fast, sport === 'kite' ? 24 : 10);
}
