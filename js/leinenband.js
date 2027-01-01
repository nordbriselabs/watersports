// Kiteleinen als schmale Bänder, die sich zur Kamera drehen. Die Physik und die Tests lesen weiter die Linien in game.js, das Band folgt denselben Punkten.
import * as THREE from 'three';

const N = 6, LS = 28, VERTS = N * LS * 4;

export function baueLeinenBand() {
  const pos = new Float32Array(VERTS * 3), dir = new Float32Array(VERTS * 3), side = new Float32Array(VERTS), ix = [];
  for (let l = 0; l < N; l++) for (let s = 0; s < LS; s++) {
    const b = (l * LS + s) * 4; side[b] = -1; side[b + 1] = 1; side[b + 2] = -1; side[b + 3] = 1;
    ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  g.setIndex(ix); g.setDrawRange(0, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uCam: { value: new THREE.Vector3() }, uW: { value: 0.013 }, uC: { value: new THREE.Color(0x1b2a32) }, uA: { value: 0.88 } },
    vertexShader: /* glsl */`attribute vec3 aDir; attribute float aSide; uniform vec3 uCam; uniform float uW;
      void main(){ vec3 d=normalize(aDir+1e-5), v=normalize(uCam-position), n=cross(d,v); float l=length(n); n=l>1e-4?n/l:normalize(cross(d,vec3(0.,1.,0.))+1e-4);
        float w=uW*max(1., length(uCam-position)*0.018); vec3 p=position+n*aSide*w; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uA; void main(){ gl_FragColor=vec4(uC,uA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2; m.visible = false; return m;
}

// lines: LineSegments mit 6 Leinen à 28 Abschnitten. Übernimmt die gezeichneten Punkte, auch den Durchhang
export function fuelleLeinenBand(band, lines, cam) {
  const src = lines.geometry.attributes.position, n = Math.min(N, Math.floor((lines.geometry.drawRange.count || 0) / (LS * 2)));
  const pos = band.geometry.attributes.position, dir = band.geometry.attributes.aDir; let o = 0;
  for (let l = 0; l < n; l++) for (let s = 0; s < LS; s++) {
    const i0 = l * LS * 2 + s * 2, i1 = i0 + 1, ax = src.getX(i0), ay = src.getY(i0), az = src.getZ(i0), bx = src.getX(i1), by = src.getY(i1), bz = src.getZ(i1), dx = bx - ax, dy = by - ay, dz = bz - az;
    for (const [x, y, z] of [[ax, ay, az], [ax, ay, az], [bx, by, bz], [bx, by, bz]]) { pos.setXYZ(o, x, y, z); dir.setXYZ(o, dx, dy, dz); o++; }
  }
  pos.needsUpdate = dir.needsUpdate = true; band.geometry.setDrawRange(0, o ? o * 1.5 : 0); band.material.uniforms.uCam.value.copy(cam.position); band.visible = n > 0;
}
