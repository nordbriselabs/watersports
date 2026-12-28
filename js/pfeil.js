// Pfeil über einem Fahrer, dem man ausweichen muss
import * as THREE from 'three';
import { V } from './vektor.js';

export function bauePfeil() {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64;
  x.lineJoin = 'round'; x.beginPath(); x.moveTo(8, 12); x.lineTo(56, 12); x.lineTo(32, 54); x.closePath();
  x.strokeStyle = '#0e2a47'; x.lineWidth = 10; x.stroke(); x.fillStyle = '#f0b429'; x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false, fog: false, toneMapped: false }));
  s.center.set(0.5, 0); s.scale.setScalar(0.045); s.renderOrder = 9; s.visible = false; return s;
}

// Setzt den Pfeil über den Ort, oder an den Bildrand, wenn er daneben ist. Liefert, wo man ihn sieht: -1 links, 1 rechts, 0 in der Mitte
const imBild = V();
export function zeigeAuf(pfeil, ort, cam) {
  cam.updateMatrixWorld(); imBild.copy(ort).y += 2.5; pfeil.position.copy(imBild); imBild.applyMatrix4(cam.matrixWorldInverse);
  const { x, z } = imBild, weit = -z * Math.tan(cam.fov * Math.PI / 360) * cam.aspect, seite = z < 0 && Math.abs(x) < 0.94 * weit ? 0 : Math.sign(x) || 1;
  pfeil.material.rotation = seite * Math.PI / 2; pfeil.center.set(0.5, seite ? 0.5 : 0);
  if (seite) pfeil.position.set(seite * (cam.aspect < 1 ? 0.88 : 0.95), 0.12, 0.5).unproject(cam);
  return seite || (Math.abs(x) < 0.5 * weit ? 0 : Math.sign(x));
}
