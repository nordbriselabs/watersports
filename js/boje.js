// Die Wendeboje
import * as THREE from 'three';

export function baueBoje() {
  const rot = new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.45 }), weiss = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.5 });
  const rumpf = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, 1.9, 24), rot); rumpf.position.y = 0.55;
  const streifen = new THREE.Mesh(new THREE.CylinderGeometry(0.695, 0.74, 0.42, 24), weiss); streifen.position.y = 0.6;
  const kappe = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 10, 0, 6.3, 0, 1.57), rot); kappe.position.y = 1.5; kappe.scale.y = 0.45;
  return new THREE.Group().add(rumpf, streifen, kappe);
}
