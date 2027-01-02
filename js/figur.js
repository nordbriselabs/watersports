// Sichtbarer Fahrer: Microsoft-Rocketbox-Figur Sports_Male_01, auf das Spiel-Skelett umgerechnet.
// Die Haltung bleibt in Body.solve. Diese Datei dreht nur die Knochen der Figur mit.
import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from './lib/utils/SkeletonUtils.js';
import { baueTrapez, richteTrapez } from './trapez.js';
import { cfg } from './einstellungen.js';
import { geraet } from './qualitaet.js';

const MAP = [
  ['pelvis', 'Bip01_Pelvis'], ['spine', 'Bip01_Spine'], ['chest', 'Bip01_Spine2'], ['neck', 'Bip01_Neck'], ['head', 'Bip01_Head'],
  ['clavL', 'Bip01_L_Clavicle'], ['uaL', 'Bip01_L_UpperArm'], ['faL', 'Bip01_L_Forearm'], ['handL', 'Bip01_L_Hand'],
  ['clavR', 'Bip01_R_Clavicle'], ['uaR', 'Bip01_R_UpperArm'], ['faR', 'Bip01_R_Forearm'], ['handR', 'Bip01_R_Hand'],
  ['thL', 'Bip01_L_Thigh'], ['shL', 'Bip01_L_Calf'], ['footL', 'Bip01_L_Foot'],
  ['thR', 'Bip01_R_Thigh'], ['shR', 'Bip01_R_Calf'], ['footR', 'Bip01_R_Foot'],
];
// Finger der Rocketbox: drei Glieder je Finger, der kleine Finger fehlte bisher. Die Knochen zeigen nach lokal +X, die Beugung läuft um Z
const FINGER = {
  L: [['Bip01_L_Finger1', 'Bip01_L_Finger11', 'Bip01_L_Finger12'], ['Bip01_L_Finger2', 'Bip01_L_Finger21', 'Bip01_L_Finger22'], ['Bip01_L_Finger3', 'Bip01_L_Finger31', 'Bip01_L_Finger32'], ['Bip01_L_Finger4', 'Bip01_L_Finger41', 'Bip01_L_Finger42']],
  R: [['Bip01_R_Finger1', 'Bip01_R_Finger11', 'Bip01_R_Finger12'], ['Bip01_R_Finger2', 'Bip01_R_Finger21', 'Bip01_R_Finger22'], ['Bip01_R_Finger3', 'Bip01_R_Finger31', 'Bip01_R_Finger32'], ['Bip01_R_Finger4', 'Bip01_R_Finger41', 'Bip01_R_Finger42']],
};
const DAUMEN = { L: ['Bip01_L_Finger0', 'Bip01_L_Finger01', 'Bip01_L_Finger02'], R: ['Bip01_R_Finger0', 'Bip01_R_Finger01', 'Bip01_R_Finger02'] };
const KNICK = [1.02, 1.22, 0.82]; // Grund-, Mittel- und Endgelenk. Die Beugung der Rocketbox-Finger läuft um die lokale Z-Achse

let vorlage = null;
export async function loadFigur() {
  if (vorlage) return vorlage;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const url = new URL('../assets/rider/sports_male.glb', import.meta.url).href;
  vorlage = await loader.loadAsync(url);
  vorlage.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
  return vorlage;
}

// Auf dem Handy reichen 512er Karten. Die Vorlage bleibt unangetastet, jede Figur bekommt ihre eigene verkleinerte Kopie
function klein(tex, max) {
  const bild = tex.image; if (!bild || !(bild.width > max)) { tex.anisotropy = Math.min(tex.anisotropy || 1, 4); return tex; }
  const c = document.createElement('canvas'); c.width = c.height = max; c.getContext('2d').drawImage(bild, 0, 0, max, max);
  const t = new THREE.CanvasTexture(c); t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = 2; t.needsUpdate = true; return t;
}
function anzug(mat) {
  mat.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 u=vMapUv; bool hand=(u.x>0.76&&u.x<0.98&&u.y>0.83&&u.y<0.95)||(u.x>0.02&&u.x<0.24&&u.y>0.83&&u.y<0.95);
      bool fuss=(u.x>0.59&&u.x<0.80&&u.y>0.72)||(u.x>0.20&&u.x<0.41&&u.y>0.72);
      if(!hand&&!fuss){ float l=dot(diffuseColor.rgb,vec3(0.30,0.50,0.20)); diffuseColor.rgb=vec3(0.028,0.032,0.038)*(0.45+1.15*l); }
    `);
  };
  mat.customProgramCacheKey = () => 'neopren';
  mat.roughness = 0.62; mat.metalness = 0.02;
  return mat;
}

export class Figur {
  constructor(body) {
    const src = vorlage.scene; this.root = cloneSkinned(src); this.body = body; this.bones = {}; this.rest = {};
    const handy = geraet().phone, kante = handy ? 512 : 1024;
    this.root.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh && o.material) { o.material = o.material.clone(); for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k] = klein(o.material[k], kante); if (o.material.name === 'm021_body' || o.name.includes('static')) anzug(o.material); o.castShadow = o.receiveShadow = true; } });
    body.g.add(this.root);
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Quaternion();
    body.g.getWorldQuaternion(inv).invert();
    for (const [, name] of MAP) { const b = this.bones[name]; if (!b) continue; const q = new THREE.Quaternion(); b.getWorldQuaternion(q); this.rest[name] = inv.clone().multiply(q); }
    this.q = new THREE.Quaternion(); this.pq = new THREE.Quaternion(); this.wq = new THREE.Quaternion();
    body.skin.visible = false; body.hair.visible = false; if (body.vest) body.vest.visible = false; body.harness.visible = false;
    this.ruhe = {};
    for (const s of ['L', 'R']) for (const n of [...FINGER[s].flat(), ...DAUMEN[s]]) { const b = this.bones[n]; if (b) this.ruhe[n] = b.quaternion.clone(); }
    const fein = cfg.grafik === 'hoch' || cfg.grafik === 'ultra' || (cfg.grafik === 'auto' && !handy);
    this.trapez = baueTrapez(fein);
    body.g.add(this.trapez);
    const schatten = fein;
    this.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = schatten; });
  }
  griff(s, c) {
    const z = s === 'L' ? 1 : -1;
    for (const kette of FINGER[s]) kette.forEach((n, i) => { const b = this.bones[n], r = this.ruhe[n]; if (!b || !r) return; b.quaternion.copy(r); b.rotateZ(z * KNICK[i] * c); });
    const [a, m, e] = DAUMEN[s];
    const set = (n, fn) => { const b = this.bones[n], r = this.ruhe[n]; if (!b || !r) return; b.quaternion.copy(r); fn(b); };
    // Daumen unter die Bar: abspreizen, dann gegen die Finger legen
    set(a, b => { b.rotateX(z * 0.85 * c); b.rotateZ(-0.45 * c); b.rotateY(0.35 * c); });
    set(m, b => { b.rotateZ(z * 0.7 * c); b.rotateX(0.25 * c); });
    set(e, b => b.rotateZ(z * 0.5 * c));
  }
  follow() {
    const g = this.body.g; g.updateMatrixWorld(true);
    const pelvis = this.bones['Bip01_Pelvis'], gp = this.body.b.pelvis;
    if (pelvis && gp) {
      this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true);
      const want = gp.position, have = new THREE.Vector3(); pelvis.getWorldPosition(have); g.worldToLocal(have);
      this.root.position.copy(want).sub(have);
    }
    for (const [game, name] of MAP) {
      const bone = this.bones[name], src = this.body.b[game]; if (!bone || !src || !this.rest[name]) continue;
      this.wq.copy(src.quaternion).multiply(this.rest[name]);
      bone.parent.getWorldQuaternion(this.pq); g.getWorldQuaternion(this.q);
      this.pq.premultiply(this.q.invert());
      bone.quaternion.copy(this.pq.invert().multiply(this.wq));
      bone.updateMatrixWorld(true);
    }
    for (const s of ['L', 'R']) this.griff(s, this.body.curl[s] || 0);
    if (this.trapez) { const an = this.body.harness.visible; this.body.harness.visible = false; this.trapez.visible = an; if (an) richteTrapez(this.trapez, this.body, this); }
  }
}
