// Regenfäden in der Luft. Ringe auf dem Wasser zeichnet wasser.js, das Rauschen macht sound.js
import * as THREE from 'three';
import { V } from './vektor.js';

// n: Zahl der Fäden
export function baueRegen(n) {
  const p = [], c = [], ix = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const a = [Math.random() * 26, Math.random() * 16, Math.random() * 26]; for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { p.push(...a); c.push(e, s); } const k = i * 4; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(c, 2)); g.setIndex(ix);
  // Regenfäden: dünne, blasse Striche, nah lang und schnell, fern nur ein Schleier. k: Stärke des Regens, sie lässt auch die Zahl der Fäden wachsen. Jeder Faden hat seine eigene Länge und Helligkeit
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { o: { value: V() }, w: { value: V() }, k: { value: 1 }, c: { value: new THREE.Color(0.8, 0.86, 0.9) } }, vertexShader: `attribute vec2 corner; uniform vec3 o,w; uniform float k; varying vec2 a; void main(){ vec3 b=vec3(26.,16.,26.), q=mod(position+o-cameraPosition,b)-b*.5; float z=fract(position.x*7.31+position.z*3.17), l=length(q); vec3 d=w*(.022+.02*z), s=normalize(cross(d,q));
      a=vec2(corner.y,smoothstep(13.,8.,l)*smoothstep(.7,2.2,l)*(1.-.6*corner.x)*(.35+.65*z)*k*step(fract(position.y*5.77),.25+.75*k)); gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+q-d*corner.x+s*corner.y*(.0011+.00075*l),1.); }`, fragmentShader: 'uniform vec3 c; varying vec2 a; void main(){ float al=a.y*(1.-a.x*a.x)*.42; if(al<.004) discard; gl_FragColor=vec4(c,al); }' }));
  m.frustumCulled = false; m.renderOrder = 5; m.visible = false; return m;
}
