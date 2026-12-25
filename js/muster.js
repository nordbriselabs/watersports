// Kachelbare Muster für das Wasser, einmal auf der Grafikkarte gemalt: Kräuselwellen und Schaum.
// Das kostet am Handy nur Millisekunden, darum dürfen die Bilder fein sein (1024 x 1024 mit allen Stufen).
import * as THREE from 'three';
export const KOPF = /* glsl */`varying vec2 v;
uint hu(uvec2 q){ q=q*uvec2(1597334677u,3812015801u); uint n=(q.x^q.y)*1597334677u; n^=n>>16; n*=2654435769u; return n^(n>>15); }
float h1(vec2 p,float n,float s){ p=mod(p,n); return float(hu(uvec2(p)+uvec2(uint(s)*71u,uint(s)*37u+5u)))/4294967295.; }
float vn(vec2 p,float n,float s){ p*=n; vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i,n,s),h1(i+vec2(1,0),n,s),f.x),mix(h1(i+vec2(0,1),n,s),h1(i+vec2(1,1),n,s),f.x),f.y); }
// Abstand zum nächsten und zum zweitnächsten Punkt: Ihr Unterschied ist die Blasenwand
vec2 ze(vec2 p,float n,float s){ p*=n; vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),q=g+vec2(h1(i+g,n,s),h1(i+g,n,s+40.))-f; float d=dot(q,q); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(vec2(a,b)); }
`;
// Kräuselwellen als Gefälle (rg) und Höhe (b), +x ist die Windrichtung. Die Kämme sind spitzer als die Täler
const KRAUS = N => /* glsl */`${KOPF}uniform vec4 uQ[${N}]; void main(){ float a=0.; vec2 g=vec2(0.); for(int i=0;i<${N};i++){ vec4 w=uQ[i]; float p=dot(w.xy,v)*6.2831853+w.w, s=sin(p),e=exp(1.1*(s-1.)); a+=e*w.z; g+=cos(p)*e*w.z*w.xy; } a=(a-KM)*KA; gl_FragColor=vec4(.5+g*exp(a*.22)*KG,.5+a*.16,1.); }`;
// Schaum. r: Netz als Rangliste (hoch: hier bleibt Schaum am längsten), g: grobe Zellen, b: feine Bläschen, a: Flecken
const SCHAUM = /* glsl */`${KOPF}
void main(){ vec2 w=v+.055*(vec2(vn(v,6.,1.),vn(v,6.,2.))-.5)+.030*(vec2(vn(v,15.,3.),vn(v,15.,4.))-.5)+.012*(vec2(vn(v,44.,5.),vn(v,44.,6.))-.5);
  vec2 a=ze(w,9.,11.),b=ze(w+.31,24.,12.),c=ze(w+.17,61.,13.),d=ze(v,150.,14.),e=ze(v,18.,15.); float k=vn(v,7.,21.)*.55+vn(v,17.,22.)*.3+vn(v,41.,23.)*.15;
  float n1=1.-smoothstep(0.,.42,a.y-a.x),n2=1.-smoothstep(0.,.5,b.y-b.x),n3=1.-smoothstep(0.,.6,c.y-c.x),ko=1.-smoothstep(0.,.75,d.x);
  float r=n1*.40+n2*(.16+.3*k)+n3*(.10+.16*k)+ko*.13+(k-.5)*.55+(vn(v,120.,31.)-.5)*.12;
  gl_FragColor=vec4(clamp(r*.98+.02,0.,1.),clamp(e.x,0.,1.),clamp(ko*.6+n3*.25+vn(v,230.,33.)*.3-.05,0.,1.),smoothstep(.25,.75,k)); }`;
export function male(R, frag, uniforms = {}, S = 1024) {
  const t = new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 8 }), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q); R.setRenderTarget(t); R.render(s, new THREE.Camera()); R.setRenderTarget(null); m.dispose(); q.geometry.dispose(); return t.texture;
}
export function kraus(R) {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, N = 96, Q = []; let va = 0, vg = 0, ma = 0;
  while (Q.length < N) { const f = 3 * 46 ** (Q.length / N), a = (r() + r() + r() - 1.5) * 1.35, x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f), k = Math.hypot(x, y), am = (0.6 + 0.8 * r()) / k ** 1.06; if (!k) continue; Q.push(new THREE.Vector4(x, y, am, r() * 6.283)); ma += am * 0.4414; va += am * am * 0.0964; vg += am * am * k * k * 0.0482; } /* Mittel und Streuung einer Welle exp(1,1 (sin - 1)) */
  return male(R, KRAUS(N).replaceAll('KA', (1 / Math.sqrt(va)).toFixed(5)).replaceAll('KM', ma.toFixed(5)).replaceAll('KG', (0.125 / Math.sqrt(vg)).toFixed(5)), { uQ: { value: Q } });
}
export const schaum = R => male(R, SCHAUM);
