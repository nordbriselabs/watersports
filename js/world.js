// Himmel, Wasser, Landschaft
import * as THREE from 'three';
import { WAVE_GLSL, SHORE_GLSL } from './waves.js';
import { Foam, FOAM_M } from './foam.js';
import { REAL } from './spots.js';

// ---------- Tonkurve ----------
// Wie ein Foto: gerade Mitten, weiche Lichter, Schatten bleiben durchgezeichnet. Sehr helle Farben laufen zu Weiß aus
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 c ){ c=max(c*toneMappingExposure,0.); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(l),.02+.33*smoothstep(.7,3.,l));
  const float m=.2,k=.42,a=1.12; vec3 t=m*pow(c/m,vec3(1.36)), n=m+a*(c-m); float s0=m+k*.8/a, S0=m+a*(s0-m), C=a/(1.-S0);
  vec3 s=1.-(1.-S0)*exp(-C*(c-s0)); vec3 w0=1.-smoothstep(vec3(0.),vec3(m),c), w2=step(vec3(s0),c); return clamp(t*w0+n*(1.-w0-w2)+s*w2,0.,1.); }`);

// ---------- Rauschen ----------
const ih = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (ih(a, b) * (1 - u) + ih(a + 1, b) * u) * (1 - v) + (ih(a, b + 1) * (1 - u) + ih(a + 1, b + 1) * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s / n; };
// Rauschen mit Ableitung: Hänge werden glatter, Grate bleiben scharf (wirkt wie Erosion)
function erode(x, y, oct = 8) {
  let s = 0, a = 0.5, dx = 0, dy = 0;
  for (let i = 0; i < oct; i++) {
    const p = Math.floor(x), q = Math.floor(y), u = x - p, v = y - q, su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10), du = 30 * u * u * (u * (u - 2) + 1), dv = 30 * v * v * (v * (v - 2) + 1);
    const A = ih(p, q), B = ih(p + 1, q), C = ih(p, q + 1), D = ih(p + 1, q + 1), k = A - B - C + D; dx += du * (B - A + k * sv); dy += dv * (C - A + k * su);
    s += a * (A + (B - A) * su + (C - A) * sv + k * su * sv) / (1 + dx * dx + dy * dy); a *= 0.5; const t = 1.6 * x - 1.2 * y + 7; y = 1.2 * x + 1.6 * y + 3; x = t;
  }
  return s;
}
export const ridged = (x, y) => { let s = 0, a = 0.55; for (let i = 0; i < 5; i++) { const r = 1 - Math.abs(noise(x, y) * 2 - 1); s += a * r * r; x = x * 2.1 + 5; y = y * 2.1 + 3; a *= 0.48; } return s; };
export const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
let seed = 7; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Tageszeiten ----------
export const LIGHTS = { // fog: Dichte des Nebels, amb: Helligkeit des Wassers
  tag: { cu: 0.43, az: 0.9, el: 0.72, zen: [0.045, 0.19, 0.47], hor: [0.50, 0.71, 0.86], sun: [1, 0.95, 0.86], si: 3.6, glow: 0.35, cover: 0.5, exp: 0.82, env: 0.75, amb: 1.45 },
  abend: { cu: 0.4, az: -2.2, el: 0.14, zen: [0.10, 0.17, 0.36], hor: [0.95, 0.55, 0.32], sun: [1, 0.6, 0.32], si: 3.4, glow: 1.1, cover: 0.46, exp: 0.9, env: 0.9, amb: 0.85 },
  regen: { az: 0.5, el: 0.6, zen: [0.20, 0.25, 0.30], hor: [0.44, 0.49, 0.53], sun: [0.85, 0.92, 1], si: 0.9, glow: 0.05, cover: 0.2, exp: 0.85, env: 0.95, fog: 0.0012, amb: 0.72 },
  nebel: { az: 0.9, el: 0.5, zen: [0.62, 0.66, 0.69], hor: [0.74, 0.77, 0.79], sun: [1, 0.97, 0.92], si: 1.1, glow: 0.1, cover: 0.9, exp: 0.85, env: 1, fog: 0.0042, amb: 0.95 },
  grau: { az: 0.5, el: 0.6, zen: [0.33, 0.40, 0.48], hor: [0.66, 0.71, 0.76], sun: [0.9, 0.93, 1], si: 1.5, glow: 0.12, cover: 0.27, exp: 0.85, env: 1 },
};
const SKY_FN = /* glsl */`
uniform sampler2D uSky; uniform vec3 uSun,uSunC;
vec3 sky(vec3 d){ float el=asin(clamp(d.y,0.,1.))/1.5707963; return texture2D(uSky,vec2(atan(d.z,d.x)/6.2831853+.5,sqrt(el)*.998+.001)).rgb; }`;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene;
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false };
    this.hemi = new THREE.WebGLRenderTarget(3072, 1024, opt); this.eq = new THREE.WebGLRenderTarget(512, 256, opt);
    this.eq.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.u = { uSky: { value: this.hemi.texture }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() } };
    this.bake = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sun: this.u.uSun, glow: { value: 0 }, cover: { value: 0 }, full: { value: 0 }, cu: { value: 0 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`varying vec2 v; uniform vec3 zen,hor,sunC,sun; uniform float glow,cover,full,cu;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<7;i++){s+=a*n(p);p=m*p+3.1;a*=.5;}return s;}
      float f4(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){s+=a*n(p);p=m*p+3.1;a*=.5;}return s;}
      // Haufenwolken: flache Unterseite, runde Köpfe. Dichte an der Stelle p, Höhe y von 0 (Unterseite) bis 1 (Kopf)
      float cum(vec2 p,float y){ float b=n(p*.42+3.)*.62+n(p*1.5+8.)*.42+n(p*3.7)*.2, t=(b-1.12+cu)*3.4; if(t<0.) return 0.; vec2 w=p+y*vec2(.05,-.04); float bi=abs(n(w*7.)*2.-1.)*.5+abs(n(w*15.+4.)*2.-1.)*.27+abs(n(w*33.+9.)*2.-1.)*.15; return smoothstep(0.,.06,y)*(min(t,1.25)-y*1.05-bi*.75); }
      void main(){
        float el=full>.5?(v.y-.5)*3.14159265:v.y*v.y*1.5707963, az=(v.x-.5)*6.2831853;
        vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)); float y=max(d.y,0.);
        vec3 c=mix(hor,zen,1.-exp(-y*3.6)); float sd=max(dot(d,sun),0.);
        c+=sunC*(pow(sd,6.)*.16+pow(sd,48.)*.35+pow(sd,400.)*.8)*glow; c=mix(c,hor*1.04,exp(-y*16.)*.55);
        vec2 p=d.xz/(y+.13)*.95; vec2 w=vec2(fb(p*.7+4.),fb(p*.7+9.)); float q=fb(p+w*1.1);
        float den=smoothstep(cover,cover+.26,q)*smoothstep(.01,.16,y);
        float q2=fb(p+w*1.1+normalize(sun.xz+1e-3)*.16); float lit=clamp(.62+(q-q2)*3.4,0.,1.);
        vec3 cl=mix(mix(zen,hor,.55)*.75,mix(vec3(1.02),sunC,.45)*1.12,lit); cl+=sunC*pow(sd,10.)*.5*(1.-den)*glow;
        c=mix(c,mix(cl,hor,exp(-y*7.)*.75),den*.92);
        if(cu>0.&&y>.02){ // Schicht zwischen 1 und 1,45 Einheiten Höhe, von vorn nach hinten durchlaufen
          float T=1.,h0=1./(y+.025); vec3 L=vec3(0.); vec2 dir=d.xz*h0; vec3 lo=mix(mix(zen,hor,.7),vec3(dot(hor,vec3(.33))),.45), hi=mix(vec3(1.),sunC,.6)*1.28; vec2 sh=normalize(sun.xz+1e-3)*.05; float jit=h(gl_FragCoord.xy*.137);
          for(int i=0;i<30;i++){ float k=(float(i)+jit)/30.; vec2 q=dir*(1.+.3*k)*.8+17.; float s=cum(q,k); if(s>0.){ float o=clamp(s*4.,0.,1.)*.36, li=clamp(1.-1.5*max(cum(q+sh,k+.11),0.)-.7*max(cum(q+sh*2.6,k+.26),0.),0.,1.);
            vec3 cc=mix(lo*(.6+.5*k+.38*n(q*8.)+.2*n(q*19.)),hi,li*(.5+.5*k)); cc+=sunC*pow(sd,12.)*.55*(1.-clamp(s*2.5,0.,1.)); L+=T*o*cc; T*=1.-o; } if(T<.03) break; }
          float hz=exp(-y*9.); L=mix(L,hor*(1.-T),hz*.8); T=mix(T,1.,smoothstep(.07,.02,y)); c=c*T+L*(1.-smoothstep(.07,.02,y)); den=max(den,1.-T); }
        float ci=smoothstep(.45,.8,fb(vec2(p.x*.5+p.y*.2,p.y*2.2)*.8+20.))*.28*smoothstep(.1,.4,y); c=mix(c,vec3(1.)*max(hor.r,.7),ci*(1.-den));
        if(d.y<0.) c=mix(hor,vec3(.05,.13,.17),smoothstep(0.,-.12,d.y));
        gl_FragColor=vec4(c,1.-den);}`, // Alpha: wie frei der Blick zur Sonne ist
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bake); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.cam = new THREE.Camera();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: SKY_FN + `varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=sky(n);float s=dot(n,uSun);
        float a=max(s,0.), fr=texture2D(uSky,vec2(atan(uSun.z,uSun.x)/6.2831853+.5,sqrt(asin(clamp(uSun.y,0.,1.))/1.5707963)*.998+.001)).a; c+=(.04+.96*fr*fr)*uSunC*step(.5,uSunC.r)*(smoothstep(.99984,.99997,s)*14.+pow(a,9000.)*1.6+pow(a,900.)*.35+pow(a,90.)*.1)*smoothstep(-.02,.0,n.y); /* Scheibe mit Hof */gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 1, far: 60 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.fill); // Streulicht: oben vom Himmel, unten vom Wasser zurückgeworfen
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  set(name, storm = 0) {
    const key = `${name} ${storm.toFixed(2)}`; if (key === this.key) return; this.key = key; // gleicher Himmel, nichts neu zu malen
    const L = LIGHTS[name], b = this.bake.uniforms; this.L = L;
    this.u.uSun.value.set(Math.cos(L.el) * Math.cos(L.az), Math.sin(L.el), Math.cos(L.el) * Math.sin(L.az));
    this.u.uSunC.value.setRGB(...L.sun).multiplyScalar(L.si / 3.6);
    b.zen.value.set(...L.zen); b.hor.value.set(...L.hor); b.sunC.value.set(...L.sun); b.glow.value = L.glow; b.cu.value = L.cu ? L.cu + 0.05 * storm : 0; b.cover.value = L.cu ? 0.72 : L.cover - 0.13 * storm; landU.uCs.value = L.si < 2 ? 0.12 : 0.5 + 0.15 * storm;
    const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping;
    b.full.value = 0; this.r.setRenderTarget(this.hemi); this.r.render(this.qs, this.cam);
    b.full.value = 1; this.r.setRenderTarget(this.eq); this.r.render(this.qs, this.cam); this.r.setRenderTarget(null);
    this.r.toneMapping = tm; this.env?.dispose(); this.env = this.pm.fromEquirectangular(this.eq.texture);
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = L.env;
    this.fill.color.setRGB(...L.hor); this.fill.groundColor.setRGB(...L.hor.map((v, i) => v * [0.42, 0.55, 0.52][i])); this.fill.intensity = 0.24 + 0.1 * L.si;
    this.sun.color.setRGB(...L.sun); this.sun.intensity = L.si; this.r.toneMappingExposure = L.exp;
    this.scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(...L.hor).multiplyScalar(0.93), L.fog || 0.00028);
  }
  follow(p, cam) { this.dome.position.copy(cam); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.u.uSun.value, 30); }
}

// ---------- Texturen für Wasser ----------
// Kräuselwellen als Gefälle, +x ist die Windrichtung. Viele kleine Wellen laufen etwa mit dem Wind, ihre Kämme sind spitzer als die Täler
function normalTex() {
  const S = 512, N = 110, A = new Float32Array(S * S), X = new Float32Array(S * S), Y = new Float32Array(S * S), d = new Uint8Array(S * S * 4);
  for (let i = 0; i < N; i++) {
    const f = 3 * Math.pow(24, i / N), a = (rnd() + rnd() + rnd() - 1.5) * 1.5, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f); if (!kx && !ky) continue;
    const k = Math.hypot(kx, ky), am = (0.6 + 0.8 * rnd()) / k, w = kx / S * 6.2831853, c = Math.cos(w), s = Math.sin(w), p0 = rnd() * 6.283;
    for (let y = 0, q = 0; y < S; y++) { const p = ky * y / S * 6.2831853 + p0; let u = Math.cos(p) * am, v = Math.sin(p) * am; for (let x = 0; x < S; x++, q++) { A[q] += v; X[q] += u * kx; Y[q] += u * ky; const t = u * c - v * s; v = v * c + u * s; u = t; } }
  }
  let va = 0, vg = 0; for (let q = 0; q < A.length; q++) va += A[q] * A[q]; va = 0.55 / Math.sqrt(va / A.length); for (let q = 0; q < A.length; q++) { const e = Math.exp(A[q] * va); X[q] *= e; Y[q] *= e; vg += X[q] * X[q] + Y[q] * Y[q]; } vg = 34 / Math.sqrt(vg / A.length / 2);
  for (let q = 0; q < A.length; q++) { const i = q * 4; d[i] = clampB(128 + X[q] * vg); d[i + 1] = clampB(128 + Y[q] * vg); d[i + 2] = clampB(128 + A[q] * va * 90); d[i + 3] = 255; }
  return tex(d, S);
}
function foamTex() {
  const S = 256, d = new Uint8Array(S * S * 4);
  const cell = (n, sd) => (x, y) => { x *= n; y *= n; const a = Math.floor(x), b = Math.floor(y); let f1 = 9, f2 = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = (a + i + n) % n, q = (b + j + n) % n; const dx = a + i + ih(p + sd, q) - x, dy = b + j + ih(p, q + sd + 77) - y, r = Math.sqrt(dx * dx + dy * dy); if (r < f1) { f2 = f1; f1 = r; } else if (r < f2) f2 = r; } return [f1, f2 - f1]; };
  const vn = (n, sd) => (x, y) => { x *= n; y *= n; const a = Math.floor(x), b = Math.floor(y), u = ss(0, 1, x - a), v = ss(0, 1, y - b), q = (i, j) => ih(((i % n) + n) % n + sd, ((j % n) + n) % n + sd * 3); return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; };
  const A = cell(7, 1), B = cell(17, 50), C = cell(40, 90), wa = vn(6, 11), wb = vn(6, 23), wc = vn(19, 31), wd = vn(19, 43), br = vn(5, 57), bs = vn(14, 71), fi = vn(64, 83);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, wx = u + 0.13 * (wa(u, v) - 0.5) + 0.04 * (wc(u, v) - 0.5), wy = v + 0.13 * (wb(u, v) - 0.5) + 0.04 * (wd(u, v) - 0.5), k = ss(0.25, 0.75, br(u, v) * 0.6 + bs(u, v) * 0.4); // k: hier dicht, dort zerrissen
    const m = t => t - Math.floor(t), a = A(m(wx), m(wy)), b = B(m(wx), m(wy)), c = C(u, v), i = (y * S + x) * 4;
    d[i] = 255 * Math.min(1, (1 - ss(0, 0.1 + 0.4 * k, a[1])) * (0.25 + 0.4 * k) + (1 - ss(0, 0.15 + 0.4 * k, b[1])) * (0.2 + 0.3 * k) + (1 - c[0]) * 0.16 + (fi(u, v) - 0.4) * 0.22); d[i + 1] = 255 * Math.min(1, b[0]); d[i + 2] = 255 * Math.min(1, c[0]); d[i + 3] = 255;
  }
  return tex(d, S);
}
function tex(d, S) { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }

// ---------- Wasser ----------
export const WAKE = 256, WAKE_M = 64;
export class Water {
  constructor(scene, sky, waves, seg, foamSize) {
    this.wake = new Uint8Array(WAKE * WAKE); this.wt = new THREE.DataTexture(this.wake, WAKE, WAKE, THREE.RedFormat);
    this.wt.wrapS = this.wt.wrapT = THREE.RepeatWrapping; this.wt.magFilter = this.wt.minFilter = THREE.LinearFilter;
    this.a = 0.03; this.R = 5000; this.seg = seg;
    const g = new THREE.BufferGeometry(), n = seg + 1, p = new Float32Array(n * n * 3), ix = new Uint32Array(seg * seg * 6);
    const f = i => { const u = i / seg * 2 - 1; return 1500 * this.a * u + (this.R - 1500 * this.a) * Math.pow(u, 5); };
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { p[k++] = f(i); p[k++] = 0; p[k++] = f(j); }
    for (let j = 0, k = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * n + i; ix[k++] = a; ix[k++] = a + n; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = a + n; ix[k++] = a + n + 1; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.snap = 1500 * this.a * 2 / seg;
    this.u = {
      ...waves.u, ...sky.u, uC: { value: new THREE.Vector2() }, uPl: { value: new THREE.Vector3() }, uT: { value: 0 }, uNt: { value: normalTex() }, uFt: { value: foamTex() }, uWk: { value: this.wt },
      uDeep: { value: new THREE.Color() }, uShal: { value: new THREE.Color() }, uSand: { value: new THREE.Color() },
      uWind: { value: new THREE.Vector2(1, 0) }, uFlow: { value: 0 }, uRough: { value: 1 }, uFog: { value: 0.00028 }, uAmb: { value: 1 }, uCap: { value: 0 }, uRef: { value: null }, uShadow: { value: 1 }, uSm: { value: null }, uSx: { value: sky.sun.shadow.matrix }, uSo: { value: 0 }, uBd: { value: new THREE.Matrix4() }, uBs: { value: new THREE.Vector3() }, uFm: { value: null },
    };
    this.foam = new Foam(this.u, foamSize, WAKE_M);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */`${WAVE_GLSL}
      uniform vec2 uC; varying vec3 vP,vN; varying vec4 vF; varying vec2 vQ; varying float vG;
      void main(){ vec2 p=position.xz+uC; vQ=p; float dist=length(position.xz);
        vec3 c,G; vec2 D; chop(p,dist,c,D,G); vec4 s=swell(p); float e=.3, r=shore(p); if(r!=0.) c+=vec3(r,(shore(p+vec2(e,0.))-r)/e,(shore(p+vec2(0.,e))-r)/e);
        float gx=(swell(p+vec2(e,0.)).x-s.x)/e, gz=(swell(p+vec2(0.,e)).x-swell(p-vec2(0.,e)).x)/(2.*e);
        vec3 P=vec3(p.x+D.x,c.x+s.x,p.y+D.y+s.z); P.y-=s.z*s.z*.05;
        P.y+=s.y*.22*sin(p.x*2.3+uTs*5.)*sin(p.y*2.9-uTs*7.);
        vG=gust(p)*uGu.w; vP=P; float hx=c.y+gx, hz=c.z+gz, A=1.+G.x, C=1.+G.z, J=max(.1,A*C-G.y*G.y); vN=vec3((hz*G.y-C*hx)/J,1.,(hx*G.y-A*hz)/J); vF=vec4(s.y,s.w,c.x,s.x);
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: /* glsl */`${SKY_FN}
      ${SHORE_GLSL}
      uniform samplerCube uRef; uniform float uHs; uniform vec4 uGu; uniform sampler2D uNt,uFt,uWk,uFm; uniform vec3 uDeep,uShal,uSand,uPl; uniform vec2 uWind,uC; uniform mat4 uBd; uniform vec3 uBs; uniform float uT,uFlow,uRough,uFog,uAmb,uCap,uShadow,uSo; uniform sampler2D uSm; uniform mat4 uSx;
      #include <packing>
      // Schatten von Fahrer, Segel und Brett auf dem Wasser, vier weiche Proben
      float shade(vec3 p){ vec4 s=uSx*vec4(p,1.); vec2 e=abs(s.xy-.5); if(uSo<.5||max(e.x,e.y)>.49||s.z>1.) return 0.; float z=s.z-.004,o=0.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*.0016; o+=step(unpackRGBAToDepth(texture2D(uSm,s.xy+d)),z); } return o*.25*smoothstep(.49,.42,max(e.x,e.y)); }
      varying vec3 vP,vN; varying vec4 vF; varying vec2 vQ; varying float vG;
      void main(){
        vec3 bl=(uBd*vec4(vP,1.)).xyz; float bz=abs(bl.z)*2./uBs.x; if(uBs.x>0.&&bz<1.&&bl.y>-.02&&bl.y<uBs.z&&abs(bl.x)*2.<uBs.y*.94*pow(1.-pow(bz,2.6),.55)) discard; // unter und auf dem Brett liegt kein Wasser
        float d0=-ground(vP.xz), vD=vP.y+d0; if(vD<-.02) discard;
        vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec2 p=vQ; p.y+=uFlow*uT; // Muster haften am Wasser und schwingen mit
        vec2 w=uWind*uT, wp=vec2(-uWind.y,uWind.x);
        mat2 wm=mat2(uWind,wp), ra=mat2(.94,.342,-.342,.94), rb=mat2(.906,-.423,.423,.906); vec2 q=p*wm; // Windrahmen, darin zwei gedrehte Lagen
        vec2 n0=ra*(texture2D(uNt,q*ra*.47-vec2(uT*.27,0.)).xy-.5), n1=rb*(texture2D(uNt,q*rb*.149-vec2(uT*.15,0.)).xy-.5), n2=texture2D(uNt,q*.041-vec2(uT*.075,0.)).xy-.5, n3=ra*(texture2D(uNt,q*ra*.0097-vec2(uT*.034,0.)).xy-.5);
        n0=wm*n0; n1=wm*n1; n2=wm*n2; n3=wm*n3;
        float near=exp(-dist*.02), mid=exp(-dist*.004);
        vec2 dn=(n0*1.05*near+n1*1.05*mid*mid+n2*1.15*mid+n3*.6)*uRough*(.72+.65*vG);
        // Schaum: nahe am Fahrer aus der Karte, weiter weg aus der Wellenhöhe geschätzt
        vec2 fe=abs(vQ-uC); float in1=1.-smoothstep(${(FOAM_M * 0.36).toFixed(1)},${(FOAM_M * 0.47).toFixed(1)},max(fe.x,fe.y)); vec2 fm=texture2D(uFm,vQ/${FOAM_M}.).rg*in1;
        float brk=texture2D(uFt,p*.013+w*.0016).g*.6+texture2D(uFt,p*.037-w*.002).b*.4, th=mix(.75,.3,uCap)-.1*vG;
        float cap=smoothstep(0.,.12,uCap)*smoothstep(th,th+.25,vF.z/uHs)*smoothstep(.6-.3*uCap,.8-.3*uCap,brk)*(1.-in1); float fr=max(fm.r,max(vF.x,cap)), la=max(fm.g,fr);
        vec3 f1=texture2D(uFt,p*.17+n1*.05).rgb, f2=texture2D(uFt,p*.53+n1*.06).rgb, f3=texture2D(uFt,p*1.7).rgb;
        float pat=f1.r*.5+f2.r*.42+f3.r*.2, lace=smoothstep(1.02-la*.8,1.3-la*.55,pat+.1*f3.b)*smoothstep(.04,.3,la)*(.35+.5*la);
        float thick=smoothstep(.42,.95,fr+(pat-.5)*.75), wind=smoothstep(.8,1.,uCap)*smoothstep(.55,1.1,texture2D(uFt,vec2(dot(p,uWind)*.012-uT*.012,dot(p,wp)*.12)+n2*.08).r+.25*vG)*pat*.4*mid;
        // Ufer: Schaum auf den auslaufenden Wellen, Saum an der Wasserlinie, dazwischen dünnes Netz
        float ws=swash(vQ,d0), sk=smoothstep(.02,.16,uSh.x), wash=max(smoothstep(.62,.95,ws)*smoothstep(-.02,.08,d0)*smoothstep(1.1,.35,d0), smoothstep(.07,.0,vD)*(.35+.65*ws)); wash=max(wash,.42*smoothstep(.6,.05,d0))*sk; float shor=smoothstep(1.02-wash*.8,1.32-wash*.72,pat+.08*f3.b)*step(.01,wash);
        float fo=clamp(max(max(thick,lace),max(shor,wind)),0.,1.);
        vec3 N=normalize(vN+vec3(dn.x,0.,dn.y)*(1.-.5*fo)); if(!gl_FrontFacing) N=-N;
        float nv=dot(N,V); if(nv<.06){ N=normalize(N+V*(.06-nv)); nv=.06; } float sg=mix(.10,.045,near)*uRough, F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5)); // raues Wasser spiegelt flach weniger als glattes
        // Kleine Wellen verwischen die Spiegelung, sonst zeichnet sie Himmelskanten als Ringe nach
        vec3 R=reflect(-V,N); R.y=abs(R.y)+.015+.05*uRough*(1.-.6*near); R=normalize(R); vec3 refl=textureLod(uRef,R,2.+uRough+1.3*(1.-near)).rgb;
        vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.), rg=mix(.16,.075,near)*(.7+.4*uRough), r2=rg*rg, gd=nh*nh*(r2*r2-1.)+1.;
        vec3 spec=uSunC*min(r2*r2/(3.1416*gd*gd),60.)*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*3.2*smoothstep(-.02,.08,uSun.y);
        // Wasserkörper: Tiefe, Grund und Licht, das durch die Kämme scheint
        float dk=1.-exp(-vD*.55); vec3 body=mix(uShal,uDeep,dk);
        vec2 cq=p*.16+n1*.12; float ca=texture2D(uFt,cq+uT*.011).g*texture2D(uFt,cq.yx*1.23-uT*.013).g; float caus=pow(clamp(ca*1.9,0.,1.),2.)*exp(-vD*.5)*smoothstep(.05,.5,vD);
        body=mix(uSand*(.8+1.5*caus),body,1.-exp(-vD*1.15)); body*=1.-.22*vG;
        float up=clamp(vF.z/uHs*.9+.35,0.,1.3)+clamp(vF.w*.35,0.,1.), back=pow(max(dot(-V,normalize(vec3(uSun.x,.08,uSun.z))),0.),3.), tilt=pow(clamp(.5-.5*dot(uSun,N),0.,1.),1.5);
        float lit=.55+.45*max(dot(N,uSun),0.), slope=1.-N.y*N.y;
        vec3 sss=uShal*(up*up*(vec3(.1)+1.6*back*tilt*uSunC*min(1.,uHs*1.6)+1.1*slope*min(1.,uHs))+.35*pow(nv,3.)*up+fm.r*.36+fm.g*.13+vF.y*.4);
        float sh=shade(vP+vec3(dn.x,0.,dn.y)*.22)*uShadow*mix(.4,1.,smoothstep(.1,.45,uSun.y)); vec3 c=mix((body*lit+sss)*uAmb*(1.-.62*sh),refl,F)+spec*(1.-sh); if(!gl_FrontFacing) c=mix(c,uShal*uAmb*(1.5+1.2*uSunC*back)+f1.r*.12,.75*(1.-.85*fo)); // unter der Lippe leuchtet das Wasser durch
        float ld=length(vP.xz-(uPl.xz-uSun.xz/max(uSun.y,.25)*.7)); c*=1.-uShadow*.38*exp(-ld*ld*1.5)*smoothstep(1.4,3.5,uPl.y-vP.y); /* hoch in der Luft zeigt ein Fleck, wo man landet */
        vec3 Nf=normalize(N+vec3(n1.x+n0.x,0.,n1.y+n0.y)*1.1); vec3 fc=vec3(.93,.96,.98)*uAmb*(.42+.45*max(dot(Nf,uSun),0.)+.1*f2.r+.12*thick)*mix(vec3(1.),uSunC/max(uSunC.r,.01),.35)*(1.-.5*sh);
        c=mix(c,fc,fo*mix(.72,.96,thick));
        c*=1.-.10*vG*exp(-dist*.002);
        vec3 hz=sky(normalize(vec3(-V.x,.012,-V.z))); float fg=1.-exp(-pow(dist*uFog,1.3)); c=mix(c,hz,fg);
        gl_FragColor=vec4(c,smoothstep(-.01,.025,vD)*max(mix(.5,1.,smoothstep(.0,.5,vD)),max(fo,F)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, transparent: true,
    }));
    this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m); this.parts = [];
  }
  // Umgebung als Würfel aufnehmen, damit sich Berge, Dünen und Bäume im Wasser spiegeln (eine Seite pro Bild)
  reflect(R, scene, x, z, hide, all) {
    if (!this.cube) { this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cc = new THREE.CubeCamera(0.5, 9000, this.cube); this.cc.coordinateSystem = R.coordinateSystem; this.cc.updateCoordinateSystem(); this.u.uRef.value = this.cube.texture; this.face = 6; this.rx = 1e9; }
    if (all) this.face = 0; else if (this.face > 5) { if (Math.hypot(x - this.rx, z - this.rz) < 45) return; this.face = 0; } if (this.face === 0) { this.rx = x; this.rz = z; }
    const vis = hide.map(o => o.visible), sh = R.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); this.m.visible = false; R.shadowMap.autoUpdate = false; this.cc.position.set(this.rx, 1.6, this.rz); this.cc.updateMatrixWorld(true); const dome = scene.children.find(o => o.renderOrder === -10), dp = dome.position.clone(); dome.position.copy(this.cc.position);
    do { this.cube.texture.generateMipmaps = this.face === 5; R.setRenderTarget(this.cube, this.face); R.render(scene, this.cc.children[this.face]); this.face++; } while (all && this.face < 6);
    R.setRenderTarget(null); dome.position.copy(dp); hide.forEach((o, i) => { o.visible = vis[i]; }); this.m.visible = true; R.shadowMap.autoUpdate = sh;
  }
  follow(x, z) { this.u.uC.value.set(Math.round(x / this.snap) * this.snap, Math.round(z / this.snap) * this.snap); }
  dab(x, z, r, v) {
    const s = WAKE / WAKE_M, cx = x * s, cz = z * s, R = r * s, x0 = Math.floor(cx - R), x1 = Math.ceil(cx + R), z0 = Math.floor(cz - R), z1 = Math.ceil(cz + R);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const q = 1 - ((i - cx) ** 2 + (j - cz) ** 2) / (R * R); if (q > 0) { const k = (j & 255) * WAKE + (i & 255), n = v * q * 255; if (n > this.wake[k]) this.wake[k] = n; } }
  }
  spawn(x, z, vx, vz, r, v, life) { if (this.parts.length < 260) this.parts.push({ x, z, vx, vz, r, v, life, t: 0 }); }
  tick(dt, flow) {
    this.acc = (this.acc || 0) + dt * 75; const f = Math.floor(this.acc); this.acc -= f; const w = this.wake;
    if (f) for (let i = 0; i < w.length; i++) if (w[i]) w[i] = w[i] > f ? w[i] - f : 0;
    this.parts = this.parts.filter(p => (p.t += dt) < p.life);
    for (const p of this.parts) { p.x += p.vx * dt; p.z += (p.vz - flow) * dt; p.r += dt * 0.35; this.dab(p.x, p.z, p.r, p.v * (1 - p.t / p.life)); }
    this.wt.needsUpdate = true;
  }
}

// ---------- Landschaften ----------
export const SPOTS = {
  meer: {
    name: 'Nordsee', wave: 1, wind: 0.35, water: { deep: [0.012, 0.075, 0.10], shal: [0.05, 0.27, 0.27], sand: [0.42, 0.36, 0.25] }, bounds: [-900, -420, 1800, 480], lim: [-850, 850, -820, 400], start: [0, -170], shore: [0, -40, 0],
    h(x, z) {
      z += 9 * (noise(x / 95, 3) - 0.5) + 3 * (noise(x / 21, 9) - 0.5);
      if (z < 0) return Math.max(-10, z * 0.034 - 0.5 * Math.exp(-(((z + 26) / 9) ** 2)));
      return z * 0.042 + ss(38, 78, z) * (3 + 9 * fbm(x / 34, z / 30)) * (0.6 + 0.6 * noise(x / 120, 1)) + ss(120, 500, z) * 6 * fbm(x / 200, z / 160);
    },
  },
  see: {
    name: 'Bergsee', calm: true, wind: 0.12, water: { deep: [0.008, 0.07, 0.085], shal: [0.05, 0.30, 0.27], sand: [0.30, 0.31, 0.24] }, bounds: [-640, -480, 1280, 960], lim: [-900, 900, -900, 900], start: [60, 40], shore: [470, 0, 1.57],
    r(x, z) { const a = Math.atan2(z / 380, x / 520); return Math.hypot(x / 520, z / 380) - 0.2 * (fbm(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2 + 5, 3) - 0.5); },
    h(x, z) {
      const r = this.r(x, z); if (r < 1) return Math.max(-10, (r - 1) * 42);
      const m = ss(1.22, 3.1, r); return (r - 1) * 16 + m * (erode(x / 1000 + 3.3, z / 1000 + 8.1) * 1050 + ridged(x / 1300 + 3, z / 1300 + 1) * 720 - 130) * (0.72 + 0.5 * noise(x / 1500 + 2, z / 1500 + 5)) + ss(1.02, 1.3, r) * 14 * fbm(x / 60, z / 60);
    },
  },
  fluss: {
    name: 'Flusswelle', wind: -1.5, water: { deep: [0.03, 0.13, 0.11], shal: [0.09, 0.34, 0.27], sand: [0.2, 0.25, 0.18] }, bounds: [-20, -80, 40, 160],
    h(x, z) { const a = Math.abs(x); return a < 7.5 ? -1.6 : 1.35 + ss(9, 60, a) * 3 * fbm(x / 20, z / 26) + ss(60, 260, a) * 7; },
  },
  ...REAL,
};

const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export { canvas };
export function treeTex(kind) {
  return canvas(kind === 'laub' ? 512 : 256, kind === 'laub' ? 1024 : 512, (g, W, H) => {
    if (kind === 'fichte') {
      g.fillStyle = '#2b2119'; g.fillRect(W / 2 - 4, H * 0.08, 8, H * 0.92); const tiers = 30;
      for (let i = 0; i < tiers; i++) for (const sd of [-1, 1]) for (let q = 0; q < 3; q++) {
        const t = (i + rnd() * 0.8) / tiers, y = 10 + Math.pow(t, 0.92) * (H - 48), len = (7 + Math.pow(t, 0.85) * 108) * (0.62 + rnd() * 0.42), dr = 0.28 + t * 0.22; // Ast mit hängenden Nadeln
        for (let e = 0; e < len; e += 1.7) { const x = W / 2 + sd * e, yy = y + e * dr - Math.pow(e / len, 2) * len * 0.16, l = (5 + rnd() * 13) * (1 - e / len * 0.45), k = 30 + rnd() * 34 + (e / len) * 34 - q * 6; g.strokeStyle = `rgb(${k * 0.72 | 0},${k * 1.22 + 8 | 0},${k * 0.7 + 7 | 0})`; g.lineWidth = 1 + rnd() * 1.6; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + sd * l * 0.35, yy + l); g.stroke(); }
      }
    } else {
      g.strokeStyle = '#4a3b2c'; g.lineWidth = 26; g.beginPath(); g.moveTo(W / 2, H); g.lineTo(W / 2, H * 0.5); g.stroke();
      g.lineWidth = 11; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(W / 2, H * (0.75 - i * 0.05)); g.lineTo(W * (0.2 + 0.1 * i), H * (0.45 - (i % 3) * 0.08)); g.stroke(); }
      const bl = Array.from({ length: 46 }, () => { const a = rnd() * 6.28, r = Math.sqrt(rnd()); return [W / 2 + Math.cos(a) * r * 182, H * 0.35 + Math.sin(a) * r * 270, 34 + rnd() * 40]; });
      for (let i = 0; i < 21000; i++) { const b = bl[i % 46], a = rnd() * 6.28, r = Math.sqrt(rnd()) * b[2], x = b[0] + Math.cos(a) * r, y = b[1] + Math.sin(a) * r, k = 62 + rnd() * 44 - Math.sin(a) * r / b[2] * 34 - (y / H) * 30; g.fillStyle = `rgb(${k * 0.86 | 0},${k * 1.16 + 6 | 0},${k * 0.45 | 0})`; g.beginPath(); g.ellipse(x, y, 2 + rnd() * 3, 1.4 + rnd() * 1.8, rnd() * 3, 0, 7); g.fill(); }
    }
  });
}
export const grassTex = () => canvas(256, 128, (g, W, H) => { for (let i = 0; i < 210; i++) { const q = rnd() + rnd() - 1, x = W / 2 + q * 95, l = (30 + rnd() * 92) * (1 - 0.72 * q * q), b = (rnd() - 0.3) * 70, k = 105 + rnd() * 80; g.strokeStyle = `rgb(${k | 0},${k * 0.98 | 0},${k * 0.55 | 0})`; g.lineWidth = 1.2 + rnd() * 1.6; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + b * 0.2, H - l * 0.6, x + b, H - l); g.stroke(); } });

function crossGeo(w, h) {
  const p = [], n = [], u = [], ix = [];
  for (let k = 0; k < 2; k++) { const c = Math.cos(k * 1.57) * w / 2, s = Math.sin(k * 1.57) * w / 2, b = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, h, s, -c, h, -s); for (let i = 0; i < 4; i++) n.push(0, 0.9, 0.3); u.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
const leaf = (t, sway = 0, at = 0.35) => { const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: at, side: THREE.DoubleSide, alphaToCoverage: true }); m.customProgramCacheKey = () => `blatt-${sway}`; m.onBeforeCompile = s => { landU.uNz.value ||= noiseTex(); Object.assign(s.uniforms, landU); s.vertexShader = 'varying vec3 vI;varying float vH;uniform float uLt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vI=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vH=uv.y;transformed.x+=${sway.toFixed(3)}*uv.y*uv.y*(sin(uLt*1.7+vI.x*.13+vI.z*.09)+.5*sin(uLt*4.1+vI.x));`); s.fragmentShader = 'varying vec3 vI;varying float vH;\n' + CLOUD + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=cloudSh(vI.xz)*mix(.42,1.12,smoothstep(0.,.8,vH));').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; return m; };
export function scatter(tex, w, h, n, place, sway = 0.12, lum = 1) {
  const m = new THREE.InstancedMesh(crossGeo(w, h), leaf(tex, sway, h < 2 ? 0.55 : 0.35), n), o = new THREE.Object3D(), c = new THREE.Color(); let k = 0;
  for (let i = 0; i < n * 14 && k < n; i++) { const q = place(); if (!q) continue; o.position.set(q[0], q[1] - 0.1, q[2]); o.rotation.y = rnd() * 6.28; const s = (q[3] || 1) * (0.6 + rnd() * 0.8); o.scale.set(s, s * (0.85 + rnd() * 0.3), s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.setRGB(0.78 + rnd() * 0.5, 0.82 + rnd() * 0.4, 0.75 + rnd() * 0.35).multiplyScalar(lum)); k++; }
  m.count = k; m.frustumCulled = false; return m;
}
export const mat = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
export function house(w, d, h, wall, roof) {
  const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(w, h, d), mat(wall), 0, h / 2, 0));
  const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.5, 0); s.lineTo(w / 2 + 0.5, 0); s.lineTo(0, w * 0.48); const r = mesh(new THREE.ExtrudeGeometry(s, { depth: d + 1, bevelEnabled: false }), mat(roof, 0.9), 0, h, -d / 2 - 0.5); g.add(r);
  const win = mat(0x1c2a33, 0.15, { metalness: 0.4 }); for (const z of [-1, 1]) for (let i = -1; i < 2; i += 2) for (let f = 0; f < Math.floor(h / 2.8); f++) g.add(mesh(new THREE.BoxGeometry(1.1, 1.3, 0.1), win, i * w * 0.25, 1.6 + f * 2.8, z * (d / 2 + 0.02)));
  for (const x of [-1, 1]) for (let i = -1; i < 2; i++) g.add(mesh(new THREE.BoxGeometry(0.1, 1.3, 1.1), win, x * (w / 2 + 0.02), 1.6, i * d * 0.3)); return g;
}
// Feste Bauteile zu wenigen Netzen zusammenfassen: Farbe wandert in die Eckpunkte, ein Netz je Oberflächenart
export function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), sets = new Map(), gone = [], live = o => { for (; o && o !== g; o = o.parent) if (o.userData.spin || o.userData.float) return true; return false; };
  g.traverse(o => { const m = o.material; if (!o.isMesh || o.isInstancedMesh || !m.isMeshStandardMaterial || m.map || m.vertexColors || m.transparent || live(o)) return; const k = [m.roughness.toFixed(1), m.metalness, m.emissive.getHex(), m.side].join(); if (!sets.has(k)) sets.set(k, { m, p: [], n: [], c: [], ix: [] }); const S = sets.get(k), G = o.geometry, p = G.attributes.position, n = G.attributes.normal, b = S.p.length / 3; M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); S.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); S.n.push(v.x, v.y, v.z); S.c.push(m.color.r, m.color.g, m.color.b); } if (G.index) for (const i of G.index.array) S.ix.push(b + i); else for (let i = 0; i < p.count; i++) S.ix.push(b + i); gone.push(o); });
  gone.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); for (const S of sets.values()) { const G = new THREE.BufferGeometry(), m = S.m.clone(); m.color.set(0xffffff); m.vertexColors = true; for (const [k, a] of [['position', S.p], ['normal', S.n], ['color', S.c]]) G.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); G.setIndex(S.ix); const o = new THREE.Mesh(G, m); o.frustumCulled = false; g.add(o); } return g;
}
// Rauschtextur: R grob, G fein, B/A Gefälle von R
let nz; function noiseTex() {
  if (nz) return nz; const S = 256, h = new Float32Array(S * S), d = new Uint8Array(S * S * 4), per = (x, y, n, sd) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (i, j) => ih(((i % n) + n) % n + sd, ((j % n) + n) % n + sd * 3); return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0, a = 0.5, n = 6; for (let o = 0; o < 6; o++) { s += a * per(x / S * n, y / S * n, n, o * 31 + 5); n *= 2; a *= 0.52; } h[y * S + x] = s; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, k = i * 4; d[k] = clampB(h[i] * 255); d[k + 1] = clampB((per(x / S * 48, y / S * 48, 48, 9) * 0.5 + per(x / S * 96, y / S * 96, 96, 4) * 0.5) * 255); d[k + 2] = clampB(128 + (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * 900); d[k + 3] = clampB(128 + (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 900); }
  return (nz = tex(d, S));
}
const clampB = v => Math.max(0, Math.min(255, v));
export const landU = { uNz: { value: null }, uLt: { value: 0 }, uCs: { value: 0.5 }, uSw: { value: 0.2 } };
// Ziehende Wolkenschatten, gleich für Boden und Bäume
const CLOUD = 'uniform sampler2D uNz;uniform float uLt,uCs,uSw;float cloudSh(vec2 p){return 1.-uCs*smoothstep(.44,.6,texture2D(uNz,p*.00021+vec2(uLt*.0011,uLt*.0004)).r);}';
function ground(key) {
  const S = SPOTS[key], alp = (S.alp || 1).toFixed(2), [lo, hi, gn] = (S.soil || [2.4, 5.2, 0]).map(v => v.toFixed(2)); landU.uNz.value = noiseTex(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  const body = {
    see: `float sl=(1.-wn.y)*${S.alp ? '.55' : '1.'}; float a=n1.r+n2.r*.6+n3.r*.4-1.; float hh=(vW.y+a*70.)*${alp};
      vec3 gr=mix(vec3(.10,.17,.035),vec3(.20,.24,.07),clamp(n2.r*1.6-.4+n4.g*.3,0.,1.)); gr*=.62+.75*n4.g;
      vec3 fo=${S.alp ? 'vec3(.034,.072,.026)' : 'vec3(.022,.045,.02)'}*(.7+.9*n3.g); gr=mix(gr,fo,vC.r);
      float st=sin(vW.y*.16+n1.r*22.+n2.r*6.)*.5+.5; vec3 ro=mix(vec3(.20,.195,.19),vec3(.42,.40,.375),st*.45+n3.r*.6)*(.55+.9*n4.r); ro=mix(ro,vec3(.30,.25,.19)*(.6+.8*n3.r),smoothstep(.55,.7,n2.r)*.5);
      vec3 sc=vec3(.36,.345,.32)*(.55+.9*n4.g);
      float rk=smoothstep(.2,.34,sl+a*.22+smoothstep(330.,520.,hh)*.24)*(1.-.88*vC.r); vec3 c=mix(gr,mix(sc,ro,smoothstep(.28,.44,sl+a*.1)),rk);
      float sn=smoothstep(430.,560.,hh)*smoothstep(.5,.3,sl+a*.12); c=mix(c,vec3(.84,.88,.95),sn);
      float sh=smoothstep(1.7,.5,vW.y+a*1.2); c=mix(c,vec3(.33,.31,.27)*(.4+1.1*n4.g),sh); float wt=smoothstep(uSw+.12,uSw-.02,vW.y+a*.05); c*=1.-.5*wt;
      bump=mix(.35,1.25,rk)*(1.-sn*.7); rgh=mix(mix(.95,.6,sn),.25,wt);`,
    meer: `float a=n1.r+n2.r*.6-.8; float gv=smoothstep(${lo},${hi},vW.y+a*${S.soil ? '.8' : '3.'})*mix(smoothstep(.34,.52,n3.r*.6+n2.r*.5),1.,${gn});
      float rip=sin(dot(vW.xz,vec2(.8,3.1))*2.2+n4.r*9.+n3.r*14.)*.5+.5; vec3 sa=mix(vec3(.56,.46,.31),vec3(.70,.60,.43),n2.r+rip*.12*near)*(.78+.42*n4.g);
      vec3 ge=mix(vec3(.13,.17,.06),vec3(.33,.31,.15),n3.g*.7+n2.r*.4)*(.6+.8*n4.g); ge=mix(ge,mix(vec3(.10,.19,.04),vec3(.19,.27,.07),n2.r*1.3-.2)*(.65+.7*n4.g),${gn}); vec3 c=mix(sa,ge,gv*.9);
      float wt=smoothstep(uSw+.13,uSw-.05,vW.y+a*.08); c*=mix(vec3(1.),vec3(.46,.44,.43),wt); float kel=smoothstep(.07,.0,abs(vW.y-uSw-.42-a*.3))*smoothstep(.5,.62,n4.r); c=mix(c,vec3(.07,.06,.035),kel*.8);
      ${S.photo ? 'c=mix(c,mix(vec3(dot(vC,vec3(.3,.5,.2))),vC,1.15)*(.62+.8*n4.g)*(.8+.45*n3.r),smoothstep(.12,.75,vW.y)*.9);' : ''} bump=mix(.5,.9,gv)*(1.-.8*wt)+rip*.0; rgh=mix(.95,.2,wt);`,
    fluss: `vec3 c=mix(vec3(.085,.15,.03),vec3(.19,.23,.07),n2.r*.8+n3.g*.4-.2)*(.55+.9*n4.g); float path=smoothstep(1.6,1.1,abs(abs(vW.x)-13.5-n1.r*2.)); c=mix(c,vec3(.36,.32,.26)*(.6+.7*n4.g),path);
      c*=1.-.55*smoothstep(.5,.66,n2.g*.4+n1.r*.7)*(1.-path*.3); bump=.6; rgh=.95;`,
  }[S.alp ? 'see' : S.real ? 'meer' : key];
  m.customProgramCacheKey = () => `boden-${key}`; /* sonst teilen sich alle Reviere den zuerst übersetzten Boden */ m.onBeforeCompile = s => {
    Object.assign(s.uniforms, landU); s.vertexShader = 'varying vec3 vW;varying vec3 vWn;varying vec3 vC;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWn=normal;vC=color;');
    s.fragmentShader = 'varying vec3 vW;varying vec3 vWn;varying vec3 vC;float bump,rgh;vec2 gB;\n' + CLOUD + '\n' + s.fragmentShader.replace('#include <color_fragment>', `vec3 wn=normalize(vWn); if(wn.y<0.) wn=-wn; float near=exp(-length(cameraPosition-vW)*.02);
      vec4 n1=texture2D(uNz,vW.xz*.0017),n2=texture2D(uNz,vW.xz*.0091),n3=texture2D(uNz,vW.zx*.047),n4=texture2D(uNz,vW.xz*.31); { ${body} diffuseColor.rgb=c*cloudSh(vW.xz); }
      gB=(n2.ba-.5)*1.1+(n3.ab-.5)*.8+(n4.ba-.5)*.6*near;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal-(viewMatrix*vec4(gB.x,0.,gB.y,0.)).xyz*bump);');
  };
  return m;
}

// Walddichte am Bergsee: 0 Wiese, 1 dichter Wald
export const forest = (x, z, h) => ss(0.36, 0.56, fbm(x / 170 + 7, z / 170, 3) + ss(30, 110, h) * 0.22) * ss(1.5, 7, h) * ss(350, 270, h + 70 * noise(x / 60, z / 60));
export function buildLand(key) {
  seed = 11; const S = SPOTS[key], g = new THREE.Group(), pos = [], uv = [], col = [], ix = []; let nx, nz, at;
  if (key === 'meer') { nx = 300; nz = 120; at = (i, j) => { const u = i / nx * 2 - 1, v = j / nz; return [900 * u + 1900 * u ** 5, -30 + 170 * v + 900 * v ** 5]; }; }
  else if (S.real) { const [n, a, b, c, d] = S.mesh; nx = nz = n; at = (i, j) => { const u = i / nx * 2 - 1, v = j / nz * 2 - 1; return [a * u + b * u ** 5, c * v + d * v ** 5]; }; }
  else if (key === 'see') { nx = 560; nz = 210; at = (i, j) => { const a = i / nx * 6.28318, v = j / nz, r = 0.75 + 0.9 * v + 5.4 * v ** 3.2; return [520 * r * Math.cos(a), 380 * r * Math.sin(a)]; }; }
  else { nx = 80; nz = 90; at = (i, j) => { const u = i / nx * 2 - 1, s = u < 0 ? -1 : 1; return [s * (7.4 + 330 * Math.abs(u) ** 2), -240 + j / nz * 480]; }; }
  
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const [x, z] = at(i, j), h = S.h(x, z); pos.push(x, h, z); uv.push(0, 0); col.push(key === 'see' ? forest(x, z, h) : S.alp ? S.wood(x, z, h) : 0, 0, 0); if (S.photo) col.splice(-3, 3, ...S.tint(x, z));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (key === 'fluss' && i === nx / 2 - 1) continue; const a = j * (nx + 1) + i, b = a + nx + 1; if (S.real && Math.max(pos[a * 3 + 1], pos[a * 3 + 4], pos[b * 3 + 1], pos[b * 3 + 4]) < -5) continue; if (key === 'see') ix.push(a, a + 1, b, a + 1, b + 1, b); else ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(ix); geo.computeVertexNormals();
  const gm = ground(key);
  g.add(new THREE.Mesh(geo, gm));

  if (S.real) { S.deco(g, S); g.userData.live = []; g.traverse(o => { if (o.userData.spin || o.userData.float) g.userData.live.push(o); }); g.userData.live.forEach(bake); }
  else if (key === 'meer') {
    g.add(scatter(grassTex(), 1.9, 1.15, 9000, () => { const x = (rnd() * 2 - 1) * 480, z = 44 + rnd() * rnd() * 130, h = S.h(x, z); return h > 2.8 && noise(x / 9, z / 9) > 0.36 && [x, h, z]; }, 0.16));
    g.add(scatter(treeTex('laub'), 7, 10, 300, () => { const x = (rnd() * 2 - 1) * 1300, z = 150 + rnd() * 240; return noise(x / 70, z / 70) > 0.52 && [x, S.h(x, z), z]; }));
    // Leuchtturm
    const lt = new THREE.Group(), red = mat(0xb3261e, 0.6), wh = mat(0xf0eee8, 0.6); for (let i = 0; i < 5; i++) lt.add(mesh(new THREE.CylinderGeometry(3.3 - i * 0.35, 3.65 - i * 0.35, 6, 28), i % 2 ? wh : red, 0, 3 + i * 6, 0));
    lt.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.4, 28), mat(0x222222), 0, 30.2, 0), mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 20), mat(0xfff2c0, 0.1, { emissive: 0xffd77a, emissiveIntensity: 0.6 }), 0, 31.7, 0), mesh(new THREE.ConeGeometry(1.9, 1.8, 20), red, 0, 33.9, 0)); lt.position.set(170, S.h(170, 105) - 0.5, 105); g.add(lt);
    [[-60, 118, 9, 13, 5], [-95, 125, 8, 11, 5], [-28, 128, 10, 12, 6], [60, 122, 8, 12, 5], [-220, 120, 9, 12, 5], [330, 130, 9, 14, 6]].forEach(([x, z, w, d, h], i) => { const o = house(w, d, h, [0x9c4a35, 0xe8e2d4, 0x8a3f2e][i % 3], [0x4d4438, 0x3a3f44][i % 2]); o.position.set(x, S.h(x, z) - 0.6, z); o.rotation.y = 0.3 * (rnd() - 0.5); g.add(o); });
    // Strandkörbe
    const wk = mat(0xd9cdb4), cols = [mat(0x2b5f9e), mat(0xb8322a), mat(0x3d7d5a)]; for (let i = 0; i < 46; i++) { const o = new THREE.Group(), c = cols[i % 3]; o.add(mesh(new THREE.BoxGeometry(1.25, 0.55, 0.85), wk, 0, 0.3, 0), mesh(new THREE.BoxGeometry(1.25, 1.15, 0.18), wk, 0, 1.05, 0.35), mesh(new THREE.BoxGeometry(1.29, 0.1, 0.8), c, 0, 1.62, 0.05), mesh(new THREE.BoxGeometry(1.05, 0.75, 0.08), c, 0, 0.95, 0.22)); const x = -150 + (i % 23) * 13 + rnd() * 5, z = 20 + Math.floor(i / 23) * 9 + rnd() * 4; o.position.set(x, S.h(x, z), z); o.rotation.y = (rnd() - 0.5) * 0.9; g.add(o); }
    // Seebrücke
    const wood = mat(0x6d5b48, 0.9), br = new THREE.Group(); br.add(mesh(new THREE.BoxGeometry(4, 0.3, 150), wood, 0, 3.4, -35)); for (let i = 0; i < 16; i++) for (const s of [-1.6, 1.6]) br.add(mesh(new THREE.CylinderGeometry(0.18, 0.2, 13, 8), wood, s, -3, 30 - i * 9.3), mesh(new THREE.BoxGeometry(0.09, 1.1, 0.09), wood, s * 1.15, 4, 30 - i * 9.3)); for (const s of [-1.85, 1.85]) br.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 150), wood, s, 4.5, -35)); br.position.x = -230; g.add(br);
  } else if (key === 'see') {
    const ok = (a, b, e, solo) => () => { const an = rnd() * 6.283, r = a + Math.pow(rnd(), e) * (b - a), x = 520 * r * Math.cos(an), z = 380 * r * Math.sin(an), h = S.h(x, z); if (h < 1.6 || h > 350) return; const f = forest(x, z, h), dx = Math.abs(S.h(x + 5, z) - h), dz = Math.abs(S.h(x, z + 5) - h); return dx + dz < 9 && rnd() < (solo ? 0.12 * (1 - f) : f) && [x, h, z, 1.12 - h / 900]; };
    g.add(scatter(treeTex('fichte'), 8, 19, 7000, ok(1.03, 1.9, 1.3), 0.15, 1.7), scatter(treeTex('fichte'), 10, 22, 6500, ok(1.7, 3.6, 1.2), 0, 1.7), scatter(treeTex('laub'), 10, 12, 520, ok(1.02, 1.6, 1.4, 1), 0.2));
    g.add(scatter(grassTex(), 1.6, 1.3, 1800, () => { const an = rnd() * 6.283, r = 0.985 + rnd() * 0.05, x = 520 * r * Math.cos(an), z = 380 * r * Math.sin(an), h = S.h(x, z); return h > -0.35 && h < 0.7 && noise(x / 14, z / 14) > 0.5 && [x, h, z]; }, 0.12)); // Schilf
    for (let i = 0; i < 20; i++) { const a = 0.55 + (i % 10) * 0.045 + rnd() * 0.02, r = 1.1 + Math.floor(i / 10) * 0.1 + rnd() * 0.03, x = 520 * r * Math.cos(a), z = 380 * r * Math.sin(a), o = house(9 + rnd() * 3, 11, 5.6, [0xf0e9da, 0xe9dcc0, 0xf5f2ea][i % 3], [0x5a3b2a, 0x7a3f2c][i % 2]); o.position.set(x, S.h(x, z) - 1, z); o.rotation.y = -a + rnd() * 0.4; g.add(o); }
    const a = 0.76, x = 520 * 1.26 * Math.cos(a), z = 380 * 1.26 * Math.sin(a), ch = new THREE.Group(); const nave = house(9, 18, 8, 0xf5f2ea, 0x4a3a34); ch.add(nave, mesh(new THREE.BoxGeometry(5, 20, 5), mat(0xf5f2ea), 0, 10, 11), mesh(new THREE.ConeGeometry(3.7, 12, 4), mat(0x35504a, 0.5), 0, 26, 11)); ch.children[2].rotation.y = 0.785; ch.position.set(x, S.h(x, z) - 1, z); g.add(ch);
    const wood = mat(0x7a664f, 0.9); for (const [x0, z0, r] of [[330, 225, 0.75], [365, 195, 0.6]]) { const j = new THREE.Group(); j.add(mesh(new THREE.BoxGeometry(2.4, 0.2, 60), wood, 0, 0.75, 0)); for (let i = 0; i < 11; i++) for (const s of [-1.1, 1.1]) j.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 7), wood, s, -3.2, -28 + i * 5.6)); j.position.set(x0, 0, z0); j.rotation.y = r; g.add(j); }
  } else {
    const st = canvas(256, 128, (c, W, H) => { c.fillStyle = '#6f6b62'; c.fillRect(0, 0, W, H); for (let r = 0; r < 4; r++) for (let i = -1; i < 6; i++) { const k = 105 + rnd() * 55; c.fillStyle = `rgb(${k},${k * 0.97},${k * 0.88})`; c.fillRect(i * 48 + (r % 2) * 24 + 2, r * 32 + 2, 44, 28); } c.fillStyle = 'rgba(40,60,30,.5)'; c.fillRect(0, H * 0.72, W, H * 0.28); }); st.wrapS = THREE.RepeatWrapping; st.repeat.set(80, 1);
    for (const s of [-1, 1]) { const w = mesh(new THREE.BoxGeometry(480, 3.4, 0.7), new THREE.MeshStandardMaterial({ map: st, roughness: 0.9 }), s * 7.7, -0.15, 0); w.rotation.y = Math.PI / 2; g.add(w); g.add(mesh(new THREE.BoxGeometry(1.1, 0.16, 480), mat(0xa39c8c), s * 7.7, 1.6, 0)); }
    g.add(scatter(treeTex('laub'), 10, 13, 420, () => { const x = (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * rnd() * 190), z = (rnd() * 2 - 1) * 220; return [x, S.h(x, z), z]; }, 0.22), scatter(grassTex(), 0.9, 0.42, 3800, () => { const x = (rnd() < 0.5 ? -1 : 1) * (8.6 + rnd() * rnd() * 22), z = (rnd() * 2 - 1) * 60; return Math.abs(Math.abs(x) - 14.3) > 1.7 && [x, S.h(x, z), z]; }, 0.05));
    // Steinbrücke
    const bt = st.clone(); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(0.28, 0.45); bt.needsUpdate = true; const bs = new THREE.Shape(); bs.moveTo(-22, 0.8); bs.lineTo(-22, 6.6); bs.lineTo(22, 6.6); bs.lineTo(22, 0.8); bs.lineTo(8, 0.8); bs.absellipse(0, 0.8, 8, 4.4, 0, Math.PI, false, 0); const b = mesh(new THREE.ExtrudeGeometry(bs, { depth: 7, bevelEnabled: false, curveSegments: 24 }), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.95 }), 0, -3.2, 26); b.scale.y = 1.12; g.add(b);
    for (const z of [26, 32.6]) g.add(mesh(new THREE.BoxGeometry(44, 1, 0.4), mat(0xb0a896), 0, 4.6, z + 0.2));
    // Zuschauer
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, z = -9 + i * 1.5 + rnd(), p = new THREE.Group(), c = mat([0xc84b3c, 0x2c5f8a, 0xe0b040, 0x3b3f45, 0xe8e6e0, 0x4f7d5c][i % 6]); p.add(mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 10), c, 0, 1.12, 0), mesh(new THREE.CapsuleGeometry(0.15, 0.6, 4, 10), mat(0x2a3140), 0, 0.45, 0), mesh(new THREE.SphereGeometry(0.115, 12, 10), mat(0xc99b7d), 0, 1.68, 0)); p.position.set(s * (8.7 + rnd() * 0.8), 1.4, z); p.scale.setScalar(0.93 + rnd() * 0.12); g.add(p); }
  }
  bake(g);
  // Höhenkarte des Grunds für Wasser und Physik
  const D = 512, dd = new Float32Array(D * D), hf = new Uint16Array(D * D), b = S.bounds; for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const k = j * D + i; dd[k] = key === 'fluss' ? -1.6 : Math.max(-12, Math.min(30, S.h(b[0] + (i + 0.5) / D * b[2], b[1] + (j + 0.5) / D * b[3]))); hf[k] = THREE.DataUtils.toHalfFloat(dd[k]); }
  const dt = new THREE.DataTexture(hf, D, D, THREE.RedFormat, THREE.HalfFloatType); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true; g.userData.tex = dt; g.userData.map = { d: dd, n: D, b }; return g;
}
