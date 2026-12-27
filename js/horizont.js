// Fernsicht hinter dem Umland: Vor Kapstadt stehen Tafelberg, Innenstadt und Robben Island 9 bis 25 km weit weg.
// Zwei Höhenraster und ein Satellitenbild (tools/build_spots.py, horizont), dazu die Hochhäuser der Innenstadt und das Tafeltuch
import * as THREE from 'three';
import { landU } from './world.js';
const HORIZONT = [[-6750, -7000, 30500, 26000, 300, 256], [-10700, -12000, 9000, 9000, 200, 200]], UMLAND = 7900; // Mitte x, z, Kanten, Punkte: weit und Tafelberg. Bis UMLAND zeichnet das Revier selbst
const DUNST = 0.16; // Anteil des Dunstes, der über Wasser und Umland liegt. Über dem kalten Atlantik ist die Luft klar, sonst sähe man den Berg nie
const FERN = `#ifdef USE_FOG
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-vFogDepth*fogDensity*${DUNST.toFixed(3)}));
#endif`;
const matt = o => { const m = new THREE.MeshLambertMaterial(o); m.customProgramCacheKey = () => `horizont-${!!o.map}`; m.onBeforeCompile = s => {
  s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  s.fragmentShader = 'varying vec3 vO;\n' + s.fragmentShader.replace('#include <color_fragment>', o.map ? `#include <color_fragment>
 { /* Sandstein in waagerechten Bändern: nur dort, wo es steil ist */ vec3 n=normalize(cross(dFdx(vO),dFdy(vO))); float st=smoothstep(.45,.8,1.-abs(n.y)),b=.5+.5*sin(vO.y*.052+sin(vO.x*.004)*1.6+sin(vO.z*.006)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.285,.265)*(.72+.5*b),st*.6*smoothstep(150.,420.,vO.y)); }` : '#include <color_fragment>').replace('#include <fog_fragment>', FERN); }; return m; };

export function fernsicht(buf, bild, S) {
  const g = new THREE.Group(), nh = new Int32Array(buf, 0, 1)[0]; let o = 4; const raster = HORIZONT.map(([, , , , nx, nz]) => { const a = new Int16Array(buf, o, nx * nz); o += a.byteLength; return a; }), haus = new Int16Array(buf, o, nh * 5);
  const t = new THREE.Texture(bild); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; const m = matt({ map: t }), [X, Z, W, D] = HORIZONT[0], berg = HORIZONT[1], innen = (x, z, r) => Math.abs(x - berg[0]) < berg[2] / 2 - r && Math.abs(z - berg[1]) < berg[3] / 2 - r;
  HORIZONT.forEach(([cx, cz, w, d, nx, nz], k) => {
    const a = raster[k], p = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), ix = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, x = cx - w / 2 + (i + 0.5) / nx * w, z = cz - d / 2 + (j + 0.5) / nz * d; p[q * 3] = x; p[q * 3 + 1] = Math.max(-3, a[q] / 10); p[q * 3 + 2] = z; uv[q * 2] = (x - X) / W + 0.5; uv[q * 2 + 1] = (z - Z) / D + 0.5; }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = j * nx + i, x = p[q * 3], z = p[q * 3 + 2]; if (Math.max(a[q], a[q + 1], a[q + nx], a[q + nx + 1]) < 8 || Math.max(Math.abs(x), Math.abs(z)) < UMLAND - 100 || !k && innen(x, z, 160)) continue; ix.push(q, q + nx, q + 1, q + 1, q + nx, q + nx + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(p, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setIndex(ix); G.computeVertexNormals(); g.add(new THREE.Mesh(G, m));
  });
  const hoch = (x, z) => { const [cx, cz, w, d, nx, nz] = innen(x, z, 60) ? berg : HORIZONT[0], a = raster[innen(x, z, 60) ? 1 : 0], i = Math.floor(((x - cx) / w + 0.5) * nx), j = Math.floor(((z - cz) / d + 0.5) * nz); return a[Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))] / 10; };
  // Innenstadt: echte Lage und Höhe. Das WM-Stadion von 2010 ist die helle Schale vor dem Signal Hill
  const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, 0.5, 0); const I = new THREE.InstancedMesh(q, matt({ color: 0xffffff }), nh), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), c = new THREE.Color(); let n = 0;
  for (let i = 0; i < nh; i++) { const [x, z, s, h, stadion] = haus.subarray(i * 5, i * 5 + 5), y = Math.max(2, hoch(x, z)); if (stadion) { const r = new THREE.CylinderGeometry(s * 0.5, s * 0.43, h, 40); r.translate(x, y + h / 2, z); g.add(new THREE.Mesh(r, matt({ color: 0xe9ecec }))); continue; } I.setMatrixAt(n, M.compose(new THREE.Vector3(x, y - 4, z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5), new THREE.Vector3(s, h + 4, s))); I.setColorAt(n++, c.setHex([0xc9c6bd, 0x8fa0ab, 0xdad8d2, 0xa89f92, 0x6f8391][i % 5])); }
  I.count = n; I.frustumCulled = false; g.add(I);
  // Tafeltuch: Drückt der Südost feuchte Luft über den Berg, liegt oben eine Wolke und fließt über die Nordkante herunter, bis sie sich auflöst
  const an = (la, lo) => { const e = (lo - S.ort[1]) * 111320 * Math.cos(S.ort[0] * Math.PI / 180), s = (S.ort[0] - la) * 111320, a = S.dreh; return [e * Math.cos(a) + s * Math.sin(a), -e * Math.sin(a) + s * Math.cos(a)]; }, A = an(-33.9615, 18.3905), B = an(-33.9565, 18.4265), U = 1500, hin = Math.hypot((A[0] + B[0]) / 2, (A[1] + B[1]) / 2), vor = 750 / hin;
  const P = [], uv = [], ix = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = A[0] + (B[0] - A[0]) * (i * 1.24 - 0.12), z = A[1] + (B[1] - A[1]) * (i * 1.24 - 0.12); P.push(x * (1 - vor), j ? U : 560, z * (1 - vor)); uv.push(i, j); } ix.push(0, 1, 2, 1, 3, 2);
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(ix);
  const tuch = new THREE.Mesh(G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uLt: landU.uLt, k: { value: 0 }, hell: { value: new THREE.Color(1, 1, 1) }, dunst: { value: new THREE.Color() }, weg: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`varying vec2 v; uniform float uLt,k,weg; uniform vec3 hell,dunst;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
    float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
    void main(){ float y=560.+v.y*${U - 560}.; /* Höhe in m */ float t=uLt*.035, w=fb(vec2(v.x*7.,y*.004+t*2.)), fl=fb(vec2(v.x*22.+w*2.,y*.0045+t*3.));
      float oben=1165.+90.*(fb(vec2(v.x*5.-t*.6,3.))-.4)+45.*(fb(vec2(v.x*19.-t,8.))-.5), unten=1010.-420.*k*smoothstep(.32,.85,fl)*(.55+.45*sin(v.x*9.+1.));
      float a=smoothstep(oben+45.,oben-35.,y)*smoothstep(unten-30.,unten+190.,y)*smoothstep(0.,.13,v.x)*smoothstep(1.,.87,v.x); a*=.62+.5*fl; float li=.80+.24*smoothstep(950.,1200.,y)+.18*(fl-.5);
      gl_FragColor=vec4(mix(hell*li,dunst,weg),clamp(a,0.,.96)*smoothstep(0.,.35,k));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); tuch.renderOrder = 1; tuch.frustumCulled = false; g.add(tuch);
  // staerke: wie kräftig der Südost weht (0: kein Tuch), dazu Licht und Dunst des Himmels je Bild
  g.userData.tuch = (staerke, L, fog) => { const u = tuch.material.uniforms; tuch.visible = staerke > 0.02; u.k.value = staerke; const s = 0.42 + 0.16 * L.si; u.hell.value.setRGB(...L.sun).multiplyScalar(s * 0.75).add(new THREE.Color().setRGB(...L.hor).multiplyScalar(0.4)); u.dunst.value.copy(fog.color); u.weg.value = 1 - Math.exp(-hin * fog.density * DUNST); };
  return g;
}
// Weht es so, dass das Tuch liegt? von: Richtung, aus der der Wind kommt (Grad), kn: Knoten
export const tuchStaerke = (von, kn, light) => light === 'nebel' || light === 'regen' ? 0 : Math.max(0, 1 - Math.abs(((von - 155 + 540) % 360) - 180) / 55) ** 0.5 * Math.min(1, Math.max(0, (kn - 13) / 13));
