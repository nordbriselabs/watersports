// Haltung des Fahrers je Sportart und Material: Boards, Segel, Kite, Wing, Paddel
import * as THREE from 'three';
import { landPose } from './strand.js';
import { jibePose, feet, facing } from './jibe.js';
import { canvas, bake } from './world.js';
import { buildKite } from './kites.js';
import { Body } from './body.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const std = (c, r = 0.6, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
const m4 = new THREE.Matrix4(), E1 = new THREE.Euler();
// Dünner Stoff: Sonne und Himmel scheinen von der Rückseite durch
const thin = (m, k = 0.55, old = m.onBeforeCompile) => { m.onBeforeCompile = (s, r) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 tc=material.diffuseColor*mix(material.diffuseColor,vec3(1.),.35)*float(${k})*RECIPROCAL_PI;
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse+=tc*directionalLights[0].color*max(-dot(geometryNormal,directionalLights[0].direction),0.);
  #endif
  #ifdef USE_ENVMAP
    reflectedLight.indirectDiffuse+=tc*getIBLIrradiance(-geometryNormal);
  #endif
  }`); }; m.customProgramCacheKey = () => `stoff-${k}-${old.toString().length}`; return m; };
const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; } }); return o; };

export class Rider {
  constructor() {
    this.body = new Body(); this.g = this.body.g; this.p = {}; for (const k of ['pel', 'che', 'fL', 'fR', 'hL', 'hR', 'ax', 'look', 'kn', 'el']) this.p[k] = V(0, 1, 0);
    this.first = true;
  }
  // T: Zielpose. ax = Schulterachse (rechts nach links), look = Blickrichtung, kn = Knierichtung, el = Ellbogenrichtung. grip: Griffachse je Hand
  pose(T, dt, fast = 14, slow = 10, grip = {}, o = {}) {
    const k = this.first ? 1 : 1 - Math.exp(-dt * slow), kh = this.first ? 1 : 1 - Math.exp(-dt * fast); this.first = false; const p = this.p;
    for (const n in T) p[n].lerp(T[n], n[0] === 'h' ? kh : k); this.body.solve(p, grip, o, dt);
  }
  // Haltung aus den Massepunkten des Sturzes, in Weltkoordinaten
  fall(doll, dt) {
    const p = this.p, d = n => doll.p[n].x, mid = (a, b) => V().addVectors(d(a), d(b)).multiplyScalar(0.5), o = { free: true, fist: 0.35 }; p.pel.copy(mid('hipL', 'hipR')); p.che.copy(mid('shoL', 'shoR')); p.ax.subVectors(d('shoL'), d('shoR'));
    const up = V().subVectors(p.che, p.pel), f = V().crossVectors(p.ax, up).normalize(); p.look.copy(f).addScaledVector(up.normalize(), 0.15); p.kn.copy(f); p.el.copy(f).negate();
    for (const s of 'LR') { p['f' + s].copy(d('f' + s)); p['h' + s].copy(d('h' + s)); o['kn' + s] = V().subVectors(d('kn' + s), mid('hip' + s, 'f' + s)).addScaledVector(f, 0.06); o['el' + s] = V().subVectors(d('el' + s), mid('sho' + s, 'h' + s)).addScaledVector(f, -0.06); }
    this.body.solve(p, {}, o, dt); this.first = true;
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

/* Mast, Rumpf und Flügel eines Foils. sp und ch: Spannweite und Tiefe des vorderen Flügels */
function hydrofoil(sp, ch, z0, hoch = 1) {
  const car = std(0x101316, 0.25, { metalness: 0.3 }), foil = new THREE.Group(), mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 14), car); mast.scale.x = 0.14; mast.position.set(0, -0.46, -0.28 + z0); const fus = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.66, 4, 10), car); fus.rotation.x = Math.PI / 2; fus.position.set(0, -0.89, -0.36 + z0);
  const wg = (s, c, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10), car); m.scale.set(s / 2, 0.012, c / 2); m.position.set(0, -0.89, z + z0); return m; }; foil.add(mast, fus, wg(sp, ch, -0.06), wg(sp * 0.43, ch * 0.47, -0.7)); foil.scale.y = hoch; return foil;
}
export function buildCraft(sport, sf, opt = {}) {
  const g = new THREE.Group(), o = { g, deck: 0.05 };
  if (sport === 'surf') {
    g.add(board(1.88, 0.5, 0.062, 2.1, 3.4, 0.13, '#f4f1e8', (c, w, h) => { c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.1, w, h * 0.09); c.fillStyle = '#0f6f86'; c.fillRect(0, h * 0.2, w, h * 0.035); c.fillStyle = '#555'; c.fillRect(w / 2 - 1, 0, 2, h); }), pad(0.3, 0.3, -0.62, 0.05), fin(0.12, 0.11, -0.7), fin(0.11, 0.1, -0.56, 0.16), fin(0.11, 0.1, -0.56, -0.16));
  } else if (sport === 'sup') {
    if (sf) { g.add(board(2.3, 0.54, 0.13, 2.1, 3.4, 0.12, '#f2efe6', (c, w, h) => { c.fillStyle = '#0f7f8c'; c.fillRect(0, 0, w, h * 0.2); c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.2, w, h * 0.03); c.fillStyle = '#2f3a42'; c.fillRect(w * 0.08, h * 0.3, w * 0.84, h * 0.56); }), hydrofoil(1.2, 0.2, 0.16, 0.9)); o.sf = true; } else g.add(board(3.6, 0.8, 0.13, 2.2, 4, 0.16, '#f2efe6', (c, w, h) => { c.fillStyle = '#0f7f8c'; c.fillRect(0, 0, w, h * 0.22); c.fillStyle = '#f0b429'; c.fillRect(0, h * 0.22, w, h * 0.025); c.fillStyle = '#3b4650'; c.fillRect(w * 0.08, h * 0.28, w * 0.84, h * 0.5); }), fin(0.2, 0.18, -1.35)); o.deck = 0.075;
    const pd = new THREE.Group(), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 1.62, 10), std(0x15181b, 0.3)); sh.position.y = -0.81; const bl = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), std(0xe2572b, 0.35)); bl.scale.set(0.1, 0.24, 0.013); bl.position.y = -1.8; const gr = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.08, 4, 8), std(0x15181b)); gr.rotation.z = Math.PI / 2; pd.add(sh, bl, gr); o.paddle = pd; g.add(pd);
  } else if (sport === 'wind') {
    g.add(board(2.38, 0.6, 0.105, 2.2, 5, 0.12, '#f3f0e7', (c, w, h) => { c.fillStyle = '#e8b21f'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = '#15242e'; c.fillRect(0, h * 0.57, w, h * 0.05); c.fillStyle = '#39424a'; c.fillRect(0, h * 0.05, w, h * 0.42); }), fin(0.34, 0.13, -0.98)); for (const x of [-0.16, 0.16]) g.add(strap(-0.38, x), strap(-0.78, x * 0.8)); o.deck = 0.065;
    o.sail = buildSail(); o.sail.g.position.set(0, 0.07, 0.12); g.add(o.sail.g);
  } else if (sport === 'kite') {
    if (opt.board === 'direct') { /* Directional: Wellenbrett ohne Schlaufen, drei Finnen, hinten ein Pad */
      g.add(board(1.78, 0.47, 0.052, 2.3, 3.6, 0.12, '#f3f0e7', (c, w, h) => { c.fillStyle = '#1f8f96'; c.beginPath(); c.moveTo(0, h * 0.72); c.lineTo(w, h * 0.8); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = '#f0b429'; c.beginPath(); c.moveTo(0, h * 0.67); c.lineTo(w, h * 0.75); c.lineTo(w, h * 0.785); c.lineTo(0, h * 0.705); c.fill(); c.fillStyle = 'rgba(20,48,60,.92)'; c.fillRect(0, 0, w, h * 0.06); c.fillStyle = 'rgba(60,60,60,.7)'; c.fillRect(w / 2 - 1, 0, 2, h); }), pad(0.31, 0.3, -0.6, 0.036), pad(0.3, 0.035, -0.755, 0.052), pad(0.27, 0.42, 0.13, 0.031, 0xd9d6cc), fin(0.115, 0.105, -0.68), fin(0.11, 0.1, -0.53, 0.155), fin(0.11, 0.1, -0.53, -0.155)); o.deck = 0.034; o.direct = true;
    } else {
      g.add(board(1.4, 0.42, 0.03, 5, 5, 0.03, '#17323f', (c, w, h) => { c.fillStyle = '#e2572b'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(0, h * 0.4); c.fill(); c.fillStyle = '#f3f0e7'; c.beginPath(); c.moveTo(w, h); c.lineTo(0, h); c.lineTo(w, h * 0.6); c.fill(); }), pad(0.26, 0.22, 0.27, 0.022), pad(0.26, 0.22, -0.27, 0.022), fin(0.05, 0.06, 0.6, 0.15), fin(0.05, 0.06, -0.58, 0.15), fin(0.05, 0.06, 0.6, -0.15), fin(0.05, 0.06, -0.58, -0.15)); for (const z of [-0.27, 0.27]) { const s = strap(z, 0, 0.095); s.rotation.y = Math.PI / 2; s.position.y = 0.02; g.add(s); } o.deck = 0.025;
    }
    o.bar = buildBar(); g.add(o.bar); o.kite = spielKite(opt.kite, opt.A);
  } else {
    g.add(board(1.72, 0.64, 0.11, 2.4, 4, 0.07, '#f0ede4', (c, w, h) => { c.fillStyle = '#2f3a42'; c.fillRect(w * 0.06, h * 0.12, w * 0.88, h * 0.66); c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.86, w, h * 0.05); })); o.deck = 0.07;
    g.add(hydrofoil(0.98, 0.19, 0)); o.wing = buildWing(); g.add(o.wing);
  }
  o.size = { surf: [1.88, 0.5, 0.09], sup: sf ? [2.3, 0.54, 0.14] : [3.6, 0.8, 0.14], wind: [2.38, 0.6, 0.12], kite: opt.board === 'direct' ? [1.2, 0.47, 0.07] : [1.4, 0.42, 0.05] }[sport] || [1.72, 0.64, 0.12]; o.bd = new THREE.Group(); o.bd.add(...g.children.filter(c => ![o.bar, o.paddle, o.wing, o.sail?.g].includes(c))); g.add(o.bd);
  shadow(g); return o;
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
  const sm = new THREE.Mesh(geo, thin(new THREE.MeshPhysicalMaterial({ map: tx, transparent: true, roughness: 0.35, side: THREE.DoubleSide, depthWrite: true, clearcoat: 0.4 }), 0.7)); sm.renderOrder = 3; sm.frustumCulled = false; g.add(sm);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => V(0, i / 8 * H, mast(i / 8)))); g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.024, 8), std(0x14171a, 0.35)));
  const by = 1.36, bm = std(0x1a1e22, 0.4); for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(0, by, 0.06), V(s * 0.17, by, -0.18), V(s * 0.23, by, -0.8), V(s * 0.15, by, -1.55), V(0, by, -2.0)]); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.0155, 8), bm)); }
  const set = camber => { let k = 0; for (let j = 0; j <= nv; j++) { const v = j / nv, c = chord(v), tw = 0.25 * v * v; for (let i = 0; i <= nu; i++) { const u = i / nu; pos[k++] = -camber * (Math.sin(Math.PI * Math.pow(u, 0.62)) * 0.125 * c * (1 - 0.35 * v) + u * c * tw); pos[k++] = v * H + u * (v < 0.3 ? (1 - v / 0.3) * -0.02 : 0.02); pos[k++] = mast(v) - u * c; } } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
  set(1); return { g, set, by };
}
// Bar: Mitte dunkel, linke Hälfte rot, rechte blau, Schwimmer an den Enden. Die Achse ist y, links liegt oben
function buildBar() {
  const g = new THREE.Group(), z = (r, h, y, c, k = 0.55) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), std(c, k)); m.position.y = y; g.add(m); }; z(0.014, 0.5, 0, 0x1b2025, 0.8); z(0.0165, 0.15, 0.13, 0xc4372b, 0.8); z(0.0165, 0.15, -0.13, 0x2b6cb0, 0.8); z(0.024, 0.075, 0, 0x101418, 0.4); z(0.026, 0.05, 0.255, 0x2a3036, 0.7); z(0.026, 0.05, -0.255, 0x2a3036, 0.7); return bake(g);
}
let letzter; // Der Kite des Spielers bleibt über Neustarts erhalten, solange Bauart und Größe gleich sind
const spielKite = (art, A) => { const k = art + A; if (letzter?.k !== k) { letzter?.o.g.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); letzter = { k, o: buildKite(art, thin, A) }; } return letzter.o; };
export const mateKite = art => buildKite(art, thin);
function buildWing() { // Spannweite = y, Profiltiefe = -z, Unterseite = +x (Luv)
  const g = new THREE.Group(), nu = 30, nv = 9, p = [], uv = [], ix = [], sp = 1.62, le = a => 0.55 - 0.72 * Math.pow(Math.abs(a), 1.8), ch = a => 1.22 * Math.pow(1 - Math.pow(Math.abs(a), 2.4) * 0.9, 0.7), dh = a => 0.32 * Math.pow(Math.abs(a), 1.5);
  for (let i = 0; i <= nu; i++) { const a = i / nu * 2 - 1; for (let j = 0; j <= nv; j++) { const v = j / nv; p.push(dh(a) - 0.14 * Math.sin(Math.PI * Math.pow(v, 0.6)), a * sp, le(a) - v * ch(a)); uv.push(i / nu, 1 - v); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const tx = canvas(512, 256, (c, W, H) => { c.fillStyle = '#f0b429'; c.fillRect(0, 0, W, H); c.fillStyle = '#12323f'; c.fillRect(0, 0, W * 0.16, H); c.fillRect(W * 0.84, 0, W * 0.16, H); c.fillStyle = 'rgba(243,240,231,1)'; c.fillRect(W * 0.41, 0, W * 0.18, H); c.fillStyle = 'rgba(190,220,228,1)'; c.fillRect(W * 0.24, H * 0.4, W * 0.12, H * 0.3); c.fillRect(W * 0.64, H * 0.4, W * 0.12, H * 0.3); });
  g.add(new THREE.Mesh(geo, thin(new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.55 }))));
  const tub = std(0x12323f, 0.5), q = []; for (let i = 0; i <= 20; i++) { const a = i / 10 - 1; q.push(V(dh(a) + 0.02, a * sp, le(a))); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 50, 0.075, 10), tub));
  const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 1.05, 4, 10), tub); st.rotation.x = Math.PI / 2; st.position.set(0.05, 0, 0); g.add(st); const hd = std(0x15181b, 0.6); for (const z of [0.22, -0.28]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI), hd); h.rotation.set(0, Math.PI / 2, -Math.PI / 2); h.position.set(0.09, 0, z); g.add(h); } return g;
}

// ---------- Pose je Sportart ----------
const vec = (x, y, z) => V(x, y, z);
// Tricks auf dem Wasser: dreh wendet den ganzen Körper um die Hochachse und verschiebt ihn auf dem Brett
const windig = s => s === 'wind' || s === 'wing', PH = ['pel', 'che', 'fL', 'fR', 'hL', 'hR'], PD = ['ax', 'look', 'kn', 'el'], rampe = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function wasserPose(o, T, grip, st, d) {
  const p = st.wp, w = st.wb, po = st.wt, dreh = (a, z = 0, y = 0) => { for (const k of PH) { T[k].applyAxisAngle(UP, a); T[k].z += z; T[k].y += y; } for (const k of PD) T[k].applyAxisAngle(UP, a); if (o.paddle) { o.paddle.position.applyAxisAngle(UP, a); o.paddle.position.z += z; o.paddle.position.y += y; o.paddle.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, a)); } };
  const neig = a => { for (const k of ['pel', 'che', 'hL', 'hR']) T[k].z += (T[k].y - d) * Math.tan(a); if (o.paddle) o.paddle.position.z += (o.paddle.position.y - d) * Math.tan(a); }; /* das Brett kippt, der Körper bleibt im Lot */
  const paddel = (c, dir, k) => { const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dir.clone().normalize()); o.paddle.quaternion.slerp(q, k); o.paddle.position.lerp(c.clone().addScaledVector(dir.clone().normalize(), -0.85), k); };
  if (po === 'arch') { T.pel.lerp(vec(0.2, d + 0.93, -0.02), w); T.che.lerp(vec(-0.02, d + 1.38, 0.0), w); T.hL.lerp(vec(-0.34, d + 1.0, 0.3), w); T.hR.lerp(vec(-0.34, d + 0.94, -0.3), w); T.look.lerp(vec(0.2, 0.35, 1), w); }
  else if (po === 'layback') { T.pel.lerp(vec(0.02, d + 0.42, -0.42), w); T.che.lerp(vec(0.16, d + 0.56, -0.92), w); T.hR.lerp(vec(0.5, d - 0.1, -1.3), w); T.hL.lerp(vec(-0.1, d + 1.12, -0.6), w); T.look.lerp(vec(0.2, 0.1, 1), w); }
  else if (po === 'slide' || po === 'rund') { const k = po === 'rund' ? 0.75 * w : w; T.pel.lerp(vec(-0.12, d + 0.58, -0.16), k); T.che.lerp(vec(0.12, d + 0.94, 0.12), k); T.hL.lerp(vec(0.5, d + 0.9, 0.6), k); T.hR.lerp(vec(-0.3, d + 1.1, -0.55), k); }
  else if (po === 'pivot') { T.fL.lerp(vec(0.1, d, 0.24), w); T.fR.lerp(vec(-0.12, d, -0.34), w); T.pel.y -= 0.16 * w; T.che.y -= 0.18 * w; neig(0.3 * w); dreh(0, -0.98 * w); }
  else if (po === 'nase') { T.fL.lerp(vec(0.1, d, 0.2), w); T.fR.lerp(vec(-0.12, d, -0.3), w); T.pel.y -= 0.14 * w; T.che.y -= 0.16 * w; neig(0.22 * w); dreh(Math.PI * rampe(0, 0.18, p) + Math.PI * rampe(0.84, 1, p), 1.1 * w); }
  else if (po === 'finne') { neig(0.15 * w); dreh(Math.PI * rampe(0.02, 0.24, p) + Math.PI * rampe(0.8, 1, p), 1.08 * w); }
  else if (po === 'zehn') { const g = Math.abs(Math.sin(p * 40)) * (w > 0.02 && w < 0.98 ? 0.08 : 0); T.fL.y += g; T.fR.y += 0.08 * (g > 0) - g; T.fL.x += -0.05 * w; T.fR.x += 0.05 * w; T.pel.z += -0.08 * w; T.che.z += -0.2 * w; T.pel.y += 0.02 * w; dreh(0, 1.66 * w); }
  else if (po === 'dreh') { const h = 0.42 * 4 * clamp((p - 0.12) / 0.66, 0, 1) * (1 - clamp((p - 0.12) / 0.66, 0, 1)); T.pel.y -= 0.18 * w; T.che.y -= 0.2 * w; T.fL.y += 0.14 * (h > 0.05); T.fR.y += 0.14 * (h > 0.05); dreh(6.2832 * rampe(0.1, 0.8, p), 0, h); }
  else if (po === 'bein') { const s = st.pside > 0 ? -1 : 1, f = s > 0 ? 'fL' : 'fR'; T[f].lerp(vec(s * 0.2, d + 0.92, -0.98), w); T[s > 0 ? 'fR' : 'fL'].lerp(vec(-s * 0.04, d, 0), w); T.pel.x -= s * 0.05 * w; T.che.x -= s * 0.1 * w; T.che.z += 0.26 * w; T.che.y -= 0.06 * w; }
  else if (po === 'wirbel') { const a = p * 25, c = T.che.clone().add(vec(0, 0.66, 0.08)); paddel(c, vec(Math.cos(a), 0.08, Math.sin(a)), w); T.hL.lerp(c.clone().add(vec(0.05, 0, 0)), w); T.hR.lerp(c.clone().add(vec(-0.05, 0, 0)), w); grip.L = grip.R = null; }
  else if (po === 'kopf') { const u = rampe(0.02, 0.26, p) * rampe(0.99, 0.78, p), a = rampe(0, 0.35, u), b = rampe(0.3, 1, u), sp = 0.42 * Math.sin(Math.PI * clamp((p - 0.4) / 0.25, 0, 1)); paddel(vec(0, d + 0.03, -0.75), vec(0, 0, 1), Math.min(1, u * 5)); /* erst in die Hocke, Kopf und Hände aufs Brett, dann die Beine hoch */
    T.pel.lerp(vec(0, d + 0.62, -0.12), a).lerp(vec(0, d + 0.92, 0.18), b); T.che.lerp(vec(0, d + 0.5, 0.26), a).lerp(vec(0, d + 0.48, 0.22), b); for (const [f, h, e] of [['fL', 'hL', 1], ['fR', 'hR', -1]]) { T[h].lerp(vec(e * 0.27, d + 0.02, 0.08), a); T[f].lerp(vec(e * 0.14, d + 0.02, -0.4), a).lerp(vec(e * (0.07 + sp), d + 1.72 - sp * 0.3, 0.14 + e * sp * 0.6), b); } T.look.lerp(vec(0, -0.2, -1), a); T.kn.lerp(vec(0, 0, -1), b); grip.L = grip.R = null; }
}
export function poseRider(o, R, st, dt) {
  if (st.land) return landPose(o, R, st, dt);
  const { sport, side: s, hike: h, crouch: c, turn, t, prone = 0, air, lean = 0, fly = 0, load = 0 } = st, d = o.deck, T = {}, grip = {}, jib = st.jq > 0; let fast = 14;
  if (sport === 'surf') {
    if (prone > 0.5) {
      const a = t * 4.2, p = i => vec(i * 0.3, 0.1 + 0.26 * Math.max(0, Math.sin(a + (i > 0 ? 0 : Math.PI))) - 0.1, 0.35 + 0.42 * Math.cos(a + (i > 0 ? 0 : Math.PI)));
      Object.assign(T, { pel: vec(0, d + 0.13, -0.28), che: vec(0, d + 0.27, 0.2), fL: vec(0.09, d + 0.02, -1.16), fR: vec(-0.09, d + 0.02, -1.16), hL: st.pad ? p(1) : vec(0.24, d, 0.3), hR: st.pad ? p(-1) : vec(-0.24, d, 0.3), ax: vec(1, 0, 0), look: vec(0, 0.12, 1), kn: vec(0, -1, 0.01), el: vec(0, 0.6, -0.4) });
    } else {
      const k = 0.18 + c * 0.22, l = lean, fr = Math.max(0, l), ba = Math.max(0, -l), w = 0.05 * Math.sin(t * 2.3); // fr: Bogen über die Zehen, die hintere Hand sucht das Wasser. ba: über die Fersen, der Fahrer setzt sich hinein
      Object.assign(T, { pel: vec(-0.1 + l * 0.2 - ba * 0.12, d + 0.88 - k - ba * 0.06, -0.14 - load * 0.06), che: vec(0.08 + l * 0.42, d + 1.32 - k * 1.2 - fr * 0.16, 0.08 + load * 0.05), fL: vec(0.0, d, 0.33), fR: vec(-0.02, d, -0.52), hL: vec(0.36 + l * 0.42, d + 1.08 - k * 0.7 + w + ba * 0.2 + fly * 0.25, 0.66), hR: vec(0.14 + fr * 0.75 - ba * 0.35, d + 1.24 - k - fr * 0.62 + ba * 0.12 - w + fly * 0.35, -0.6 + fr * 0.35), ax: vec(0.45 - l * 0.35, -fr * 0.25, 0.9), look: vec(l * 0.8, -0.1, 1), kn: vec(0.86, 0, 0.5), el: vec(0.1, -0.7, 0) });
    }
  } else if (sport === 'sup') {
    const q = st.stroke, ps = st.pside, sf = o.sf ? 1 : 0, pm = (st.pump || 0) * Math.sin(st.pq || 0), k = 0.09 + c * 0.2 + sf * (0.02 + 0.08 * (st.pump || 0) - 0.12 * pm), z = 0.72 * Math.cos(q), lift = Math.max(0, -Math.sin(q)), blade = vec(ps * (0.5 + lift * 0.18), -0.32 + lift * 0.42, z * 0.85 + 0.18), top = vec(ps * (0.16 - lift * 0.05), d + 1.42 + lift * 0.1, 0.34 + z * 0.1);
    if (!st.pad) { const f = st.ff || 0; blade.set(ps * (0.58 + 0.1 * f), -0.02 + 0.42 * f, -0.25 - 0.4 * f); top.set(ps * (0.12 - 0.2 * f), d + 1.36 - 0.2 * f, 0.36 + 0.24 * f); } /* auf dem Foil trägt er das Paddel über dem Wasser */
    const kp = 1 - Math.exp(-dt * (12 + 14 * Math.max(0, (st.cad || 0) - 0.9))); st._b = (st._b || blade.clone()).lerp(blade, kp); st._p = (st._p || top.clone()).lerp(top, kp); const dir = V().subVectors(st._b, st._p).normalize(); grip[ps > 0 ? 'L' : 'R'] = dir.clone().negate(); o.paddle.position.copy(st._p); o.paddle.quaternion.setFromUnitVectors(V(0, -1, 0), dir); const low = st._p.clone().addScaledVector(dir, 0.78), f = st.pad ? (0.08 + 0.1 * Math.cos(q)) * (1 + 0.6 * Math.max(0, (st.cad || 0) - 0.9)) : 0; fast = 40; grip[ps > 0 ? 'R' : 'L'] = V(1, 0, 0).applyQuaternion(o.paddle.quaternion);
    Object.assign(T, { pel: vec(-ps * 0.02 + lean * 0.2, d + 0.9 - k, -0.12), che: vec(ps * 0.05 + lean * 0.45, d + 1.36 - k * 1.3 - f * 0.35, 0.06 + f), fL: sf ? vec(0.1, d, 0.24) : vec(0.17, d, 0.02), fR: sf ? vec(-0.11, d, -0.3) : vec(-0.17, d, 0.02), hL: ps > 0 ? low : st._p.clone(), hR: ps > 0 ? st._p.clone() : low, ax: vec(1, 0, -ps * 0.35 * Math.cos(q) * (st.pad ? 1 : 0)), look: vec(turn * -0.3, -0.12, 1), kn: vec(0, 0, 1), el: vec(0, -0.8, -0.3) });
  } else if (jib) { const j = jibePose(o, st, d, dt); Object.assign(T, j.T); Object.assign(grip, j.grip); fast = 30;
  } else if (sport === 'wind') {
    const S = o.sail.g, b = st.boom; S.rotation.set(0, 0, 0); S.quaternion.setFromEuler(new THREE.Euler(-0.1 - 0.06 * h - 0.16 * fly, s * b, -s * (0.08 + 0.2 * h + 0.1 * fly), 'ZXY')); /* im Trapez zieht der Fahrer das Rigg nach Luv, im Flug hängt er darunter */ S.position.set(0, 0.07, 0.12).applyEuler(E1.set(st.bp || 0, 0, st.br || 0)); S.position.y += 0.15 * fly; if (Math.abs(st._c - s) > 0.02 || st._c === undefined) { st._c = s; o.sail.set(s); } S.updateMatrix();
    const g = z => vec(s * 0.2, o.sail.by, z).applyMatrix4(S.matrix), h1 = g(-0.42), h2 = g(-0.95), k = c * 0.15, m = h1.clone().add(h2).multiplyScalar(0.5);
    const che = vec(m.x + s * (0.4 + 0.14 * h), d + 1.4 - 0.3 * h - k * 0.9, m.z - 0.02), pel = vec(lerp(s * 0.16, che.x, 0.74 + 0.1 * h), d + 0.94 - 0.24 * h - k, m.z - 0.02 - 0.06 * h); const F = s > 0;
    Object.assign(T, { pel, che, fL: vec(s * 0.16, d, F ? -0.78 : -0.36), fR: vec(s * 0.16, d, F ? -0.36 : -0.78), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(0.12 * s, 0, F ? -1 : 1), look: vec(-s * 0.55, 0, 0.9), kn: vec(-s, 0, 0.25), el: vec(s * 0.2, -0.9, 0) }); fast = 30; grip.L = grip.R = V(0, 0, 1).applyQuaternion(S.quaternion);
  } else if (sport === 'kite') {
    // face: wohin die Zehen zeigen (-s: normal, Zug auf der Ferse, s: switch, Zug auf den Zehen). Beim Fußwechsel läuft es durch 0, dann steht er nach vorn
    const q = st.face ?? -s, w = clamp(q * s, 0, 1), k = c * 0.2, a = air ? 0.3 : 0, wh = st.hk === 'w' ? st.hw || 0 : 0, al = q * lerp(1.571, 1.2, w), be = lerp(q * 1.571, s * 0.3, w), toe = vec(Math.sin(al), 0, Math.cos(al)), F = q < 0; // F: linker Fuß vorn
    const pel = vec(s * (lerp(0.12, 0.05, w) + lerp(0.5, 0.36, w) * h), d + 0.86 - 0.24 * h - k - a * 0.6 - 0.05 * w, -0.03 - 0.05 * w), che = vec(s * (lerp(0.2, 0.1, w) + lerp(0.78, 0.66, w) * h), d + 1.33 - 0.33 * h - k * 1.1 - a * 0.4 - 0.03 * w, 0.06 * w);
    if (wh > 0.01) { pel.lerp(vec(s * 0.36, d + 0.55, -0.1), wh); che.lerp(vec(s * 0.74, d + 0.76, 0.06), wh); } if (st.ral > 0.01) { pel.lerp(vec(s * 0.02, d + 0.94, -0.02), st.ral); che.lerp(vec(s * 0.1, d + 1.4, 0), st.ral); } /* Raley: Körper lang gestreckt, die Arme auch */ const up = (st.hopk || 0) * (1 - q * q), L = st.lineDir, ax = vec(Math.cos(be), 0, -Math.sin(be)); pel.y += up * 0.8; che.y += up * 0.8;
    const bc = che.clone().addScaledVector(L, lerp(0.53 - 0.14 * st.sheet, 0.72, st.ral || 0)).add(vec(0, -0.12, 0)); st._bar = (st._bar || bc.clone()).lerp(bc, 1 - Math.exp(-dt * 14)); const B = st._bar.clone(); if (st.pass > 0.01) B.lerp(pel.clone().add(vec(s * 0.24, 0.02, 0)), st.pass); /* Handlepass hinter dem Rücken */ const bx = ax.clone().addScaledVector(L, -ax.dot(L)); if (bx.lengthSq() < 0.02) bx.copy(st.barAxis || ax); bx.normalize().addScaledVector(L, st.steer * 0.35).normalize(); if (st.dreh) bx.applyAxisAngle(L, st.dreh); /* Leinen ausdrehen */ o.bar.position.copy(B); o.bar.quaternion.setFromUnitVectors(UP, bx); st.barAxis = bx; // Bar quer vor der Brust, die Seite der Lenkung wird herangezogen
    const D = !!o.direct, dir = Math.sign(st.fz ?? q) || 1, sz = D && q * s > 0 ? -s : s /* wohin die Fersen zeigen, auf Toeside nach Lee */, foot = D ? e => { // Directional: hinten auf dem Pad, vorn vor der Mitte. Beim Wechsel geht erst der hintere Fuß vor, dann der vordere zurück
      const neu = e > 0 === dir < 0, w = clamp((1 + q * dir) / 2, 0, 1), p = neu ? rampe(0, 0.58, w) : rampe(0.42, 1, w), b = Math.sin(Math.PI * p); return vec(dir * (neu ? 0.1 : -0.08) * b, d + up + 0.07 * b, neu ? lerp(-0.5, 0.2, p) : lerp(0.2, -0.5, p)); } : e => vec(e * 0.1 * Math.cos(al), d + up, -e * 0.27 * Math.sin(al)); if (D) { pel.z -= 0.13; che.z -= 0.1; }
    Object.assign(T, { pel, che, fL: foot(1), fR: foot(-1), hL: B.clone().addScaledVector(bx, 0.17), hR: B.clone().addScaledVector(bx, -0.17), ax, look: vec(-s * lerp(0.5, 0.2, w), 0.05, 0.9), kn: toe, el: vec(0, -1, 0) }); fast = 30;
    if (st.auf > 0) { const q = st.auf * st.auf * (3 - 2 * st.auf); T.pel.lerp(vec(s * 0.52, -0.2, 0), q); T.che.lerp(vec(s * 0.84, 0.2, 0), q); } /* Wasserstart: aus dem Sitzen hoch aufs Board */
    const gr = Math.max(st.grab || 0, D && st.kante || 0), off = st.off || 0, hb = F ? 'hR' : 'hL', hf = F ? 'hL' : 'hR'; grip.L = grip.R = bx; if (gr > 0.3 || off > 0.3) grip[hb[1]] = null; if (st.hang > 0.01) { const w = st.hang; T.pel.lerp(vec(sz * 0.1, d + 0.92, -0.03), w); T.che.lerp(vec(sz * 0.12, d + 1.4, 0), w); for (const q of [1, -1]) T[q > 0 ? 'hL' : 'hR'].lerp(vec(sz * 0.12, d + 1.86, q * 0.3 * (F ? 1 : -1)), w); if (w > 0.25) grip.L = grip.R = null; } // hintere Hand greift, vordere bleibt an der Bar
    if (gr > 0.01) { const [vorn, x, z] = st.gr || [0, 1, -0.18], w = Math.abs(z), H = vorn ? hf : hb; if (H !== hb) { grip[hb[1]] = bx; if (gr > 0.3) grip[hf[1]] = null; } T.pel.lerp(vec(sz * (0.24 - 0.3 * (x < 0)), d + (D ? 0.45 : 0.5), z * (w > 0.3 ? 0.25 : 0.45)), gr); T.che.lerp(vec(sz * (x < 0 ? 0.3 : 0.1), d + 0.88 - 0.12 * (w > 0.3 || D), z * (w > 0.3 ? 0.62 : 0.78)), gr); T[H].lerp(vec(-sz * 0.2 * x, d + 0.02, z), gr); T.look.lerp(vec(-sz * 0.6, -0.4, 0.5), gr); }
    if (st.foot > 0.01) { const w = st.foot; T.pel.lerp(vec(sz * 0.2, d + 0.56, -0.14), w); T.che.lerp(vec(sz * 0.12, d + 0.92, -0.24), w); T[hb].lerp(vec(-sz * 0.19, d + 0.02, -0.05), w); T[F ? 'fL' : 'fR'].lerp(vec(-sz * 0.5, d + 0.02, 0.56), w); if (w > 0.3) grip[hb[1]] = null; } /* vorderer Fuß aus der Schlaufe */
    if (st.pass > 0.05) { const e = st.hp < 0.53 ? hf : hb; T[e].lerp(T.che.clone().add(vec(sz * 0.1, -0.05, e === hf ? 0.55 : -0.55)), Math.min(1, st.pass * 1.5) * (1 - 0.8 * Math.exp(-(((st.hp - 0.53) / 0.05) ** 2)))); grip[e[1]] = null; }
    if (off > 0.01) { const H = vec(-sz * 0.12, d + 0.78, -0.72); T[hb].lerp(H, off); T.fL.lerp(vec(-sz * 0.05, d + 0.02, F ? 0.1 : -0.12), off); T.fR.lerp(vec(-sz * 0.05, d + 0.02, F ? -0.12 : 0.1), off); T.pel.y += 0.1 * off; T.che.y += 0.1 * off; T[hf].copy(B); }
    if (st.dw > 0.01) { const r = Math.sign(st.dreh) || 1, u = ((((st.dreh * r) / Math.PI + 0.5) % 1) + 1) % 1, zur = u > 0.86 ? (u - 0.86) / 0.28 : u < 0.14 ? (u + 0.14) / 0.28 : -1, a = r * Math.PI * (zur < 0 ? u - 0.5 : lerp(0.36, -0.36, zur)), H = ax.clone().addScaledVector(L, -ax.dot(L)).normalize().applyAxisAngle(L, a + (F ? Math.PI : 0)); /* Leinen ausdrehen: die vordere Hand hält die Mitte, die hintere schiebt das Barende herum und greift nach jeder halben Runde nach */
      T[hf].lerp(B.clone().addScaledVector(L, 0.045), st.dw); T[hb].lerp(B.clone().addScaledVector(H, 0.17).addScaledVector(L, zur < 0 ? 0 : -0.1 * Math.sin(zur * Math.PI)), st.dw); if (zur >= 0) grip[hb[1]] = null; T.look.lerp(L.clone().add(vec(0, 0.1, 0)), 0.6 * st.dw); }
    if (st.hw > 0.01 && st.hand) { const n = 'h' + st.hand, e = st.hand === 'L' ? 1 : -1; T[n].lerp(wh ? vec(s * 1.15, d - 0.06, 0.12) : che.clone().addScaledVector(ax, 0.62 * e).add(vec(0, 0.1, 0.12)), st.hw); if (st.hw > 0.3) grip[st.hand] = null; } // eine Hand ist frei: im Wasser als Drehpunkt oder zum Ausbalancieren
    o.bd.position.set(-sz * 0.34 * off, 0.6 * off, -0.8 * off); o.bd.rotation.set(0.5 * off, off > 0.01 ? st.spinB || 0 : 0, sz * 1.35 * off, 'XYZ'); if (off > 0.5 && st.spinB > 0.2 && st.spinB < 6.1) { T[hb].y += 0.22; T[hb].x += sz * 0.12; }
    const sh = D && st.shove || 0; if (sh > 0.01) { const tic = st.tic ? 1 : 0, H = st.spinB < 3.3 ? hf : hb; /* das Brett dreht sich unter den angezogenen Beinen, beim Tic Tac an der Hand */ for (const k of ['fL', 'fR']) { T[k].y += (0.3 + 0.24 * tic) * sh; T[k].z = lerp(T[k].z, T[k].z * 0.6, sh); } T.pel.y += (0.1 + 0.06 * tic) * sh; T.che.lerp(vec(sz * (tic ? 0.02 : 0.12), d + (tic ? 1.06 : 1.3), 0.04), sh * 0.85); T.look.lerp(vec(-sz * 0.4, -0.7, 0.5), sh); o.bd.position.y = (tic ? 0.27 : -0.12) * sh; o.bd.rotation.set(0, st.spinB || 0, (st.flipB || 0) + sz * 0.22 * tic * sh, 'XZY'); if (tic) { T[H].lerp(vec(-sz * 0.2, d + 0.27, -0.04), Math.min(1, sh * 1.4)); if (sh > 0.3) grip[H[1]] = null; } }
  } else {
    const pu = st.pump || 0, pc = pu * Math.cos(st.pq || 0), ps = pu * Math.sin(st.pq || 0) /* Zug: der Wing schwingt von vorn oben nach hinten unten, der Fahrer federt mit */, k = c * 0.18 + 0.07 * (pu - pc), b = st.boom + 0.32 * Math.max(0, ps), C = vec(-s * Math.sin(b), 0, -Math.cos(b)), lat = vec(s * Math.cos(b), 0, -Math.sin(b)), sp = vec(0, 0.72 - 0.4 * fly, 0).addScaledVector(lat, 0.69 + 0.25 * fly).normalize(), F = s > 0, W = o.wing, pel = vec(s * (0.06 + 0.32 * h) + lean * 0.1, d + 0.88 - 0.05 * h - k, -0.12), che = vec(s * (0.1 + 0.46 * h) + lean * 0.22, d + 1.35 - 0.1 * h - k * 1.1, 0.02 + 0.09 * pc), cen = vec(che.x - s * (0.44 - 0.2 * fly), d + 1.62 - 0.06 * h - k + 0.36 * fly + 0.16 * pc, 0.2 + 0.27 * pc);
    if (st.grab > 0.01) { cen.y -= 0.36 * st.grab; cen.z += (st.gr ? st.gr[2] * 0.55 : 0) * st.grab; } /* beim Greifen kommt der Wing mit nach unten */ const zz = C.clone().negate(), yy = sp, xx = V().crossVectors(yy, zz); W.scale.x = xx.dot(lat) > 0 ? 1 : -1; m4.makeBasis(xx, yy, zz); const q = new THREE.Quaternion().setFromRotationMatrix(m4); if (st.wj) { W.quaternion.copy(q); st.wj = 0; } else W.quaternion.slerp(q, 1 - Math.exp(-dt * 9)); W.position.lerp(cen, 1 - Math.exp(-dt * 12)); W.updateMatrix(); const g = z => vec(0.16, 0, z).applyMatrix4(W.matrix), h1 = g(0.22), h2 = g(-0.28);
    Object.assign(T, { pel, che, fL: vec(s * 0.03, d, F ? -0.42 : 0.24), fR: vec(s * 0.03, d, F ? 0.24 : -0.42), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(0.5, 0, F ? -0.85 : 0.85), look: vec(-s * 0.2, -0.05, 1), kn: vec(-s * 0.8, 0, 0.6), el: vec(0, -1, 0) }); fast = 30; grip.L = grip.R = V(0, 0, 1).applyQuaternion(W.quaternion);
  }
  const swap = (...k) => { [T['f' + k[0]], T['f' + k[1]]] = [T['f' + k[1]], T['f' + k[0]]]; [T['h' + k[0]], T['h' + k[1]]] = [T['h' + k[1]], T['h' + k[0]]]; [grip[k[0]], grip[k[1]]] = [grip[k[1]], grip[k[0]]]; T.ax.negate(); }, mir = !jib && (sport === 'wind' || sport === 'wing') || sport === 'surf' && prone < 0.5;
  const w1 = st.grab || 0, w2 = Math.max(st.one || 0, st.hf || 0), w3 = st.shove || 0; // Tricks ohne Kite
  if (sport !== 'kite' && prone < 0.5) {
    if (st.wt) wasserPose(o, T, grip, st, d);
    const hb = sport === 'surf' ? 'hR' : sport === 'sup' ? (st.pside > 0 ? 'hL' : 'hR') : s > 0 ? 'hL' : 'hR', hf = hb === 'hL' ? 'hR' : 'hL', fv = sport === 'surf' ? 'fL' : s > 0 ? 'fR' : 'fL' /* vorderer Fuß */, w4 = Math.max(st.foot || 0, st.hf || 0), w5 = st.sup || 0, w6 = st.hang || 0, w7 = st.ral || 0, r = sport === 'surf' ? 1 : sport === 'sup' ? Math.sign(st.pside) || 1 : -s;
    E1.set(st.bp || 0, 0, st.br || 0); const kante = (x, z) => { const v = vec(x, d + 0.02, z).applyEuler(E1); v.y += 0.15 * fly; return v; }; /* die Hand greift das gekippte Brett */
    if (w1 > 0.01) { const [wer, x, z] = st.gr || [0, 1, -0.08], e = Math.abs(z), ende = e > 0.5, X = r * x * (sport === 'sup' && !o.sf ? 0.38 : 0.25); /* wer: 0 hintere, 1 vordere Hand, 2 beide. x: Zehen- oder Fersenkante */
      T.pel.lerp(vec(-r * 0.16 * (x < 0 ? -0.6 : 1), d + 0.5, ende ? z * 0.32 : -0.1), w1); T.che.lerp(vec(r * (x < 0 ? -0.2 : ende ? 0 : 0.06), d + (ende ? 0.74 : 0.86), ende ? z * 0.66 : z * 0.5), w1); if (wer !== 1) T[hb].lerp(kante(X, wer === 2 ? -0.24 : z), w1); if (wer) { T[hf].lerp(kante(X, wer === 2 ? 0.3 : z), w1); if (w1 > 0.3) grip[hf[1]] = null; } if (st.gr) T.look.lerp(vec(X * 1.5, -0.5, 0.6), w1 * 0.6); }
    if (w4 > 0.01) { T[fv].lerp(vec(-r * 0.12 + (windig(sport) ? s * 0.1 : 0), d + 0.1, 0.92), w4); T.pel.z -= 0.08 * w4; } /* Fuß aus der Schlaufe nach vorn gestreckt */
    if (w5 > 0.01) { T.pel.lerp(vec(0.05, d + 0.66, -1.0), w5); T.che.lerp(vec(0.03, d + 0.56, -0.48), w5); T.fL.lerp(vec(0.14, d + 0.86, -1.82), w5); T.fR.lerp(vec(-0.1, d + 0.8, -1.86), w5); T.hL.lerp(kante(-0.24, 0.12), w5); T.hR.lerp(kante(0.24, 0.12), w5); T.ax.lerp(vec(-1, 0, 0), w5); T.look.lerp(vec(0, 0.1, 1), w5); T.kn.lerp(vec(0, -1, 0.1), w5); }
    if (w6 > 0.01) { for (const [h, e] of [[hb, -1], [hf, 1]]) T[h].lerp(T.che.clone().add(vec(s * 0.34, 0.4, e * 0.5)), w6); if (w6 > 0.2) grip.L = grip.R = null; } if (w7 > 0.01) { T.pel.lerp(vec(s * 0.04, d + 0.94, T.pel.z), w7); T.che.lerp(vec(s * 0.12, d + 1.4, T.che.z), w7); }
    if (w2 > 0.01) T[hb].lerp(T.che.clone().add(vec(s * 0.5, 0.42, -0.42)), w2); if (w1 > 0.3 || w2 > 0.2) grip[hb[1]] = null;
    if (w3 > 0.01) { for (const k of ['fL', 'fR']) T[k].y += 0.3 * w3; T.pel.y += 0.12 * w3; T.che.y += 0.1 * w3; } o.bd.position.y = -0.14 * w3 + 0.15 * fly; o.bd.rotation.set(st.bp || 0, st.spinB || 0, (st.br || 0) + (st.flipB || 0), 'XZY'); E1.set(st.bp || 0, 0, st.br || 0); for (const k of ['fL', 'fR']) { T[k].applyEuler(E1); T[k].y += 0.15 * fly; } // in der Luft bewegen die Beine das Brett unter dem Körper
  }
  if (mir) swap('L', 'R'); /* oben ist die Haltung spiegelverkehrt notiert: Brust und Zehen zeigen in dieselbe Richtung */ if (sport === 'wing' && !jib && !air && st.fs && (st.fp > 0 || st.fs * s < 0)) { feet(T, sport, d, st.fs, st.fp); const e = st.fs * s < 0 ? st.fp : 1; facing(T, -s * lerp(0.5, 1.04, e)); T.kn = V(-s * 0.8 * e, 0, 0.6 + 0.4 * (1 - e)); } /* nach der Halse steht er noch verkehrt herum, dann wechseln die Füße */ R.body.harness.visible = sport === 'kite' || sport === 'wind'; R.pose(T, dt, fast, sport === 'kite' ? 24 : 10, grip, { prone: sport === 'surf' && prone > 0.5 });
}
