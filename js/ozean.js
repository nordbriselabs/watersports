// GPU-FFT der Windsee: Spektrum fortschreiben, Schmetterling in beide Richtungen, Verschiebung, Neigung und Jacobi.
import * as THREE from 'three';
import { G, TAU } from './mathe.js';
import { wellenzahl } from './spektrum.js';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const OPT = { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };

function ziel(N, linear) {
  const o = { ...OPT }; if (linear) { o.minFilter = o.magFilter = THREE.LinearFilter; o.wrapS = o.wrapT = THREE.RepeatWrapping; }
  return new THREE.WebGLRenderTarget(N, N, o);
}

const EVOLVE = /* glsl */`
varying vec2 v; uniform sampler2D uH0; uniform float uN,uL,uT,uChop;
vec2 mul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
void main(){
  float i=floor(v.x*uN), j=floor(v.y*uN);
  vec2 h0=texture2D(uH0,v).xy;
  vec2 h0m=texture2D(uH0, vec2(1.-v.x+1./uN, 1.-v.y+1./uN)).xy; h0m.y=-h0m.y;
  float n=i<uN*.5?i:i-uN, m=j<uN*.5?j:j-uN, kx=${TAU}*n/uL, kz=${TAU}*m/uL, k=length(vec2(kx,kz)), w=sqrt(${G}*max(k,0.))*uT;
  vec2 e=vec2(cos(w),sin(w)), em=vec2(e.x,-e.y);
  vec2 h=mul(h0,e)+mul(h0m,em);
  float ik=k>1e-5?1./k:0.;
  vec2 dx=vec2(h.y,-h.x)*kx*ik*uChop, dz=vec2(h.y,-h.x)*kz*ik*uChop;
  gl_FragColor=vec4(h, dx);
}`;

const EVOLVE2 = /* glsl */`
varying vec2 v; uniform sampler2D uH; uniform float uN,uL,uChop; uniform int uArt;
void main(){
  float i=floor(v.x*uN), j=floor(v.y*uN);
  vec2 h=texture2D(uH,v).xy;
  float n=i<uN*.5?i:i-uN, m=j<uN*.5?j:j-uN, kx=${TAU}*n/uL, kz=${TAU}*m/uL, k=length(vec2(kx,kz)), ik=k>1e-5?1./k:0.;
  vec2 dz=vec2(h.y,-h.x)*kz*ik*uChop;
  vec2 dhx=vec2(-h.y,h.x)*kx, dhz=vec2(-h.y,h.x)*kz;
  vec2 dxx=h*(kx*kx*ik*uChop), dxz=h*(kx*kz*ik*uChop), dzz=h*(kz*kz*ik*uChop);
  if(uArt==0) gl_FragColor=vec4(dz, dhx);
  else if(uArt==1) gl_FragColor=vec4(dhz, dxx);
  else gl_FragColor=vec4(dxz, dzz);
}`;

const BUTTER = /* glsl */`
varying vec2 v; uniform sampler2D uSrc; uniform float uN,uStage,uDir; uniform int uAchse;
vec2 mul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
vec4 hol(float x,float y){ return texture2D(uSrc, vec2((x+.5)/uN,(y+.5)/uN)); }
void pass(vec4 a, vec4 b, float k, float Ns, out vec4 o){
  float ang=uDir*6.2831853*k/(2.*Ns); vec2 w=vec2(cos(ang),sin(ang));
  vec2 t0=mul(w,b.xy), t1=mul(w,b.zw);
  o = mod(floor(gl_FragCoord.x/Ns) ,2.)<0.5 || uAchse==1 && mod(floor(gl_FragCoord.y/Ns),2.)<0.5
    ? vec4(a.xy+t0, a.zw+t1) : vec4(a.xy-t0, a.zw-t1);
}
void main(){
  float x=floor(gl_FragCoord.x), y=floor(gl_FragCoord.y), Ns=exp2(uStage);
  float idx = uAchse==0 ? x : y;
  float k=mod(idx, Ns);
  float base=floor(idx/(2.*Ns))*Ns + k;
  vec4 a,b,o;
  if(uAchse==0){ a=hol(base,y); b=hol(base+uN*.5,y); }
  else { a=hol(x,base); b=hol(x,base+uN*.5); }
  float ang=uDir*6.2831853*k/(2.*Ns); vec2 w=vec2(cos(ang),sin(ang));
  vec2 t0=mul(w,b.xy), t1=mul(w,b.zw);
  bool oben = mod(floor(idx/Ns),2.)<0.5;
  o = oben ? vec4(a.xy+t0,a.zw+t1) : vec4(a.xy-t0,a.zw-t1);
  gl_FragColor=o;
}`;

const PACK = /* glsl */`
varying vec2 v; uniform sampler2D uA,uB,uC,uD; uniform float uChop;
void main(){
  vec4 a=texture2D(uA,v), b=texture2D(uB,v), c=texture2D(uC,v), d=texture2D(uD,v);
  float h=a.x, dx=a.z, dz=b.x, dhx=b.z, dhz=c.x, dxx=c.z, dxz=d.x, dzz=d.z;
  float J=(1.+dxx)*(1.+dzz)-dxz*dxz;
  gl_FragColor=vec4(dx,h,dz,J);
}`;

const PACKN = /* glsl */`
varying vec2 v; uniform sampler2D uB,uC;
void main(){ vec4 b=texture2D(uB,v), c=texture2D(uC,v); gl_FragColor=vec4(b.z, c.x, 0., 1.); }`;

export class GpuOzean {
  constructor(R) {
    this.R = R; this.N = 0; this.an = false; this.kaskaden = [];
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.q.frustumCulled = false;
    this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
    this.mEv = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uH0: { value: null }, uN: { value: 64 }, uL: { value: 47 }, uT: { value: 0 }, uChop: { value: 1.15 } }, vertexShader: VS, fragmentShader: EVOLVE });
    this.mEv2 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uH: { value: null }, uN: { value: 64 }, uL: { value: 47 }, uChop: { value: 1.15 }, uArt: { value: 0 } }, vertexShader: VS, fragmentShader: EVOLVE2 });
    this.mBut = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uSrc: { value: null }, uN: { value: 64 }, uStage: { value: 0 }, uDir: { value: 1 }, uAchse: { value: 0 } }, vertexShader: VS, fragmentShader: BUTTER });
    this.mPk = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uA: { value: null }, uB: { value: null }, uC: { value: null }, uD: { value: null }, uChop: { value: 1.15 } }, vertexShader: VS, fragmentShader: PACK });
    this.mPn = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uB: { value: null }, uC: { value: null } }, vertexShader: VS, fragmentShader: PACKN });
  }
  frei() { for (const k of this.kaskaden) for (const t of k.tex) t.dispose(); this.kaskaden = []; this.an = false; }
  bauen(cpu) {
    this.frei(); if (!cpu?.an) return;
    const N = cpu.N; this.N = N; this.an = true; this.chop = cpu.chop;
    for (const src of cpu.kaskaden) {
      const data = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { data[i * 4] = src.h0[i * 2]; data[i * 4 + 1] = src.h0[i * 2 + 1]; }
      const h0 = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType); h0.needsUpdate = true; h0.minFilter = h0.magFilter = THREE.NearestFilter; h0.wrapS = h0.wrapT = THREE.RepeatWrapping;
      const mk = () => ziel(N, false);
      const k = { L: src.L, h0, spec: [mk(), mk(), mk(), mk()], ping: [mk(), mk(), mk(), mk()], disp: ziel(N, true), nrm: ziel(N, true), tex: [] };
      k.tex = [h0, ...k.spec, ...k.ping, k.disp, k.nrm]; this.kaskaden.push(k);
    }
  }
  zeichne(mat, rt) { this.q.material = mat; this.R.setRenderTarget(rt); this.R.render(this.s, this.c); }
  fft(k, src, dst) {
    const N = this.N, log = Math.log2(N), u = this.mBut.uniforms; u.uN.value = N; u.uDir.value = 1;
    let a = src, b = dst;
    for (let s = 0; s < log; s++) { u.uSrc.value = a.texture; u.uStage.value = s; u.uAchse.value = 0; this.zeichne(this.mBut, b); [a, b] = [b, a]; }
    for (let s = 0; s < log; s++) { u.uSrc.value = a.texture; u.uStage.value = s; u.uAchse.value = 1; this.zeichne(this.mBut, b); [a, b] = [b, a]; }
    return a;
  }
  sim(t) {
    if (!this.an) return; const R = this.R, alt = R.getRenderTarget(), N = this.N;
    for (const k of this.kaskaden) {
      this.mEv.uniforms.uH0.value = k.h0; this.mEv.uniforms.uN.value = N; this.mEv.uniforms.uL.value = k.L; this.mEv.uniforms.uT.value = t; this.mEv.uniforms.uChop.value = this.chop;
      this.zeichne(this.mEv, k.spec[0]);
      this.mEv2.uniforms.uH.value = k.spec[0].texture; this.mEv2.uniforms.uN.value = N; this.mEv2.uniforms.uL.value = k.L; this.mEv2.uniforms.uChop.value = this.chop;
      for (let art = 0; art < 3; art++) { this.mEv2.uniforms.uArt.value = art; this.zeichne(this.mEv2, k.spec[art + 1]); }
      const out = [];
      for (let i = 0; i < 4; i++) out[i] = this.fft(k, k.spec[i], k.ping[i]);
      this.mPk.uniforms.uA.value = out[0].texture; this.mPk.uniforms.uB.value = out[1].texture; this.mPk.uniforms.uC.value = out[2].texture; this.mPk.uniforms.uD.value = out[3].texture;
      this.zeichne(this.mPk, k.disp);
      this.mPn.uniforms.uB.value = out[1].texture; this.mPn.uniforms.uC.value = out[2].texture; this.zeichne(this.mPn, k.nrm);
    }
    R.setRenderTarget(alt);
  }
}
