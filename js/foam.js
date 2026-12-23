// Schaum mit Gedächtnis: eine Karte rund um den Fahrer, die jedes Bild aus ihrem Vorgänger entsteht.
// Sie liegt im Ruhezustand des Wassers (siehe waves.js), deshalb schwingt der Schaum von selbst mit den Wellen.
// Rot: frisches Weißwasser, zerfällt schnell. Grün: das Netz aus Blasen, das danach liegen bleibt.
import * as THREE from 'three';
import { WAVE_GLSL } from './waves.js';
export const FOAM_M = 128; // Kantenlänge in m

export class Foam {
  constructor(u, size, wakeM) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(size, size, o); this.b = this.a.clone(); this.fresh = true;
    this.u = { ...u, uPrev: { value: null }, uC0: { value: new THREE.Vector2() }, uC1: { value: new THREE.Vector2() }, uDtm: { value: 0 }, uKeep: { value: 1 } };
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`${WAVE_GLSL}
      varying vec2 v; uniform sampler2D uPrev,uWk,uFt,uDt; uniform vec4 uDb; uniform vec2 uC0,uC1,uWind; uniform vec3 uPl; uniform float uFlow,uDtm,uKeep,uCapJ,uT;
      void main(){
        vec2 q=v*${FOAM_M}.; q+=${FOAM_M}.*floor((uC1-q)/${FOAM_M}.+.5); // Ort dieses Bildpunkts nahe am Fahrer
        vec2 old=texture2D(uPrev,v-(uWind*.22-vec2(0.,uFlow))*uDtm/${FOAM_M}.).rg; vec2 e=abs(q-uC0); if(max(e.x,e.y)>${FOAM_M / 2 - 1}.||uKeep<.5) old=vec2(0.);
        vec3 o,G; vec2 D; chop(q,0.,o,D,G); float dep=texture2D(uDt,clamp((q-uDb.xy)/uDb.zw,.002,.998)).r*10., sh=mix(.12,1.,smoothstep(0.,1.6,dep)); G*=sh; D*=sh;
        float J=(1.+G.x)*(1.+G.z)-G.y*G.y, n=texture2D(uFt,q*.031).b-.42, g=gust(q)*uGu.w;
        float br=1.-smoothstep(uCapJ-.05,uCapJ+.02,J+n*.12-.05*(g-.4));
        vec4 s=swell(q); vec2 w=q+D; float wk=texture2D(uWk,w/${wakeM}.).r*(1.-smoothstep(25.,31.,length(w-uPl.xz)));
        float f=old.r*exp(-uDtm*1.5), l=old.g*exp(-uDtm*.16)-uDtm*.012;
        f=min(1.,max(f+br*uDtm*8.,max(s.y,wk*.85))); l=max(l,f*.85);
        gl_FragColor=vec4(f,max(l,0.),0.,1.); }`,
    });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
  }
  clear() { this.fresh = true; }
  step(R, dt, x, z) {
    const u = this.u; u.uC0.value.copy(u.uC1.value); u.uC1.value.set(x, z); u.uDtm.value = Math.min(dt, 0.1); u.uKeep.value = this.fresh ? 0 : 1; this.fresh = false; u.uPrev.value = this.a.texture;
    R.setRenderTarget(this.b); R.render(this.s, this.c); R.setRenderTarget(null); [this.a, this.b] = [this.b, this.a]; return this.a.texture;
  }
}
