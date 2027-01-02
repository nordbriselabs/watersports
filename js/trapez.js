// Hüfttrapez für die Rocketbox-Figur. Es folgt dem Becken, damit es in jeder Haltung außen am Neopren bleibt.
// Spreaderbar, Pad und Haken sitzen vorn. Der Chickenloop der Bar hängt am Haken, die Lage des Hakens bleibt hookAt.
import * as THREE from 'three';
import { V } from './vektor.js';

const neopren = (c, r = 0.72) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0.02 });
const stahl = () => new THREE.MeshPhysicalMaterial({ color: 0xc5ced4, roughness: 0.28, metalness: 0.82, clearcoat: 0.35, clearcoatRoughness: 0.22 });

function ring(rx, rz, tube, y, mat, seg = 28) {
  const p = [], nrm = [], ix = [], m = 8;
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, cx = Math.cos(a) * rx, cz = Math.sin(a) * rz;
    const tx = -Math.sin(a) * rx, tz = Math.cos(a) * rz, tl = Math.hypot(tx, tz) || 1;
    const nx = tz / tl, nz = -tx / tl;
    for (let j = 0; j <= m; j++) {
      const b = j / m * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
      p.push(cx + nx * cb * tube, y + sb * tube, cz + nz * cb * tube);
      nrm.push(nx * cb, sb, nz * cb);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, q = a + m + 1; ix.push(a, q, a + 1, a + 1, q, q + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(ix);
  return new THREE.Mesh(g, mat);
}

export function baueTrapez(fein = true) {
  const g = new THREE.Group();
  g.name = 'trapez';
  const dunkel = neopren(0x14181c, 0.78), orange = neopren(0xd4532a, 0.62), polster = neopren(0x1c2228, 0.88), metall = stahl();
  const n = fein ? 32 : 16;
  // Gurt und Rückenpolster, etwas weiter als die Taille der Figur
  g.add(ring(0.182, 0.15, fein ? 0.02 : 0.026, 0.0, dunkel, n));
  g.add(ring(0.176, 0.144, 0.012, 0.03, orange, n));
  const ruecken = new THREE.Mesh(new THREE.SphereGeometry(0.12, fein ? 14 : 8, fein ? 10 : 6, 0, Math.PI, 0.35, 1.5), polster);
  ruecken.scale.set(1.15, 0.72, 0.55);
  ruecken.position.set(0, 0.03, -0.12);
  g.add(ruecken);
  // Seitliche Spanngurte
  for (const s of [-1, 1]) {
    const gurt = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.09, 0.07), orange);
    gurt.position.set(s * 0.148, 0.02, 0.015);
    g.add(gurt);
    if (fein) {
      const schnalle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.018), metall);
      schnalle.position.set(s * 0.188, 0.03, 0.055);
      g.add(schnalle);
    }
  }
  // Spreaderbar mit Pad und Haken, vorn am Bauch
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.028, 0.018), metall);
  bar.position.set(0, 0.01, 0.15);
  g.add(bar);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.03), polster);
  pad.position.set(0, 0.012, 0.132);
  g.add(pad);
  const haken = new THREE.Group();
  haken.name = 'haken';
  const buegel = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, fein ? 16 : 10, Math.PI * 1.35), metall);
  buegel.rotation.y = Math.PI / 2;
  buegel.rotation.z = -0.4;
  haken.add(buegel);
  const steck = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.05, 8), metall);
  steck.rotation.x = Math.PI / 2;
  steck.position.z = -0.02;
  haken.add(steck);
  haken.position.set(0, 0.0, 0.175);
  g.add(haken);
  g.userData.haken = haken;
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  return g;
}

const up = V(), fwd = V(), right = V(), pel = V(), spine = V(), hook = V();
const m = new THREE.Matrix4(), q = new THREE.Quaternion();

// pelvis und spine: Weltlagen der Rocketbox-Knochen. hookAt liegt im Raum von body.g
export function richteTrapez(g, body, figur) {
  const pelvis = figur.bones.Bip01_Pelvis, spineB = figur.bones.Bip01_Spine;
  if (!pelvis || !spineB || !body.hookAt) return;
  body.g.updateMatrixWorld(true);
  pelvis.getWorldPosition(pel);
  spineB.getWorldPosition(spine);
  hook.copy(body.hookAt);
  body.g.localToWorld(hook);
  pel.lerp(spine, 0.78); /* Hüftgurt sitzt über dem Becken, auf der Taille */
  up.subVectors(spine, pel).normalize();
  fwd.subVectors(hook, pel);
  fwd.addScaledVector(up, -fwd.dot(up));
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
  fwd.normalize();
  right.crossVectors(up, fwd).normalize();
  fwd.crossVectors(right, up).normalize();
  m.makeBasis(right, up, fwd);
  q.setFromRotationMatrix(m);
  g.position.copy(pel);
  g.quaternion.copy(q);
  // Gruppe liegt in der Szene unter body.g: Weltlage zurück in den Raum der Figur
  body.g.worldToLocal(g.position);
  const pq = new THREE.Quaternion();
  body.g.getWorldQuaternion(pq);
  g.quaternion.premultiply(pq.invert());
  const haken = g.userData.haken;
  if (haken) {
    haken.position.set(0, 0, 0.175);
    // Haken auf hookAt ziehen, ohne den Gurt vom Körper zu lösen
    const ziel = hook.clone();
    g.worldToLocal(ziel);
    haken.position.lerp(ziel, 0.85);
  }
}
