// Schaum mit Gedächtnis: eine Karte rund um den Fahrer, die jedes Bild aus ihrem Vorgänger entsteht.
// Sie liegt im Ruhezustand des Wassers (siehe waves.js), deshalb schwingt der Schaum von selbst mit den Wellen.
// Rot: frisches Weißwasser, zerfällt schnell. Grün: das Netz aus Blasen, das danach liegen bleibt.
// Blau und Alpha: kleine Wellen, die Brett und Einschläge auslösen, als Höhe (m) und Steigen (m/s) einer Wellengleichung. Sie laufen, überlagern sich und klingen ab.
// Sie sind nur Bild: ein paar Zentimeter hoch, das Brett spürt sie nicht.
import * as THREE from 'three';
import { WAVE_GLSL } from './waves.js';
export const FOAM_M = 128; // Kantenlänge in m

export class Foam {
  constructor(u, size, wakeM) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(size, size, o); this.b = this.a.clone(); this.fresh = true;
    this.u = { ...u, uPrev: { value: null }, uC0: { value: new THREE.Vector2() }, uC1: { value: new THREE.Vector2() }, uDtm: { value: 0 }, uKeep: { value: 1 }, uBrett: { value: new THREE.Vector4() }, uRing: { value: new THREE.Vector4(0, 0, 1, 0) }, uTexel: { value: 1 / size }, uCw: { value: 2.4 }, uRi: u.uRi };
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`${WAVE_GLSL}
      uniform sampler2D uD0,uD1,uD2; uniform vec3 uKL; uniform float uFft,uKas;
      varying vec2 v; uniform sampler2D uPrev,uWk,uFt; uniform vec2 uC0,uC1,uWind; uniform vec3 uPl; uniform float uDtm,uKeep,uCapJ,uCap,uT,uTexel,uRi,uCw; uniform vec4 uBrett,uRing;
      void main(){
        vec2 q=v*${FOAM_M}.; q+=${FOAM_M}.*floor((uC1-q)/${FOAM_M}.+.5); // Ort dieses Bildpunkts nahe am Fahrer
        vec2 old=texture2D(uPrev,v-uWind*.22*uDtm/${FOAM_M}.).rg; vec2 e=abs(q-uC0); if(max(e.x,e.y)>${FOAM_M / 2 - 1}.||uKeep<.5) old=vec2(0.);
        vec3 o,G; vec2 D; float J;
        if(uFft>.5){
          float h=.6; vec2 d0=texture2D(uD0,q/uKL.x).xz, dx0=texture2D(uD0,(q+vec2(h,0.))/uKL.x).xz, dz0=texture2D(uD0,(q+vec2(0.,h))/uKL.x).xz;
          if(uKas>1.5){ d0+=texture2D(uD1,q/uKL.y).xz; dx0+=texture2D(uD1,(q+vec2(h,0.))/uKL.y).xz; dz0+=texture2D(uD1,(q+vec2(0.,h))/uKL.y).xz; }
          if(uKas>2.5){ d0+=texture2D(uD2,q/uKL.z).xz; dx0+=texture2D(uD2,(q+vec2(h,0.))/uKL.z).xz; dz0+=texture2D(uD2,(q+vec2(0.,h))/uKL.z).xz; }
          float n0=.86+.3*sin(q.x*.021+q.y*.013-uTs*.09)*sin(q.y*.024-q.x*.011+uTs*.07); n0*=mix(.06,1.,smoothstep(0.,1.6,-ground(q)))*windf(q).a;
          vec2 qe=q+vec2(h,0.), qz=q+vec2(0.,h); float ne=.86+.3*sin(qe.x*.021+qe.y*.013-uTs*.09)*sin(qe.y*.024-qe.x*.011+uTs*.07); ne*=mix(.06,1.,smoothstep(0.,1.6,-ground(qe)))*windf(qe).a;
          float nz=.86+.3*sin(qz.x*.021+qz.y*.013-uTs*.09)*sin(qz.y*.024-qz.x*.011+uTs*.07); nz*=mix(.06,1.,smoothstep(0.,1.6,-ground(qz)))*windf(qz).a;
          vec2 D0=d0*n0, Dx=dx0*ne, Dz=dz0*nz; float xx=(Dx.x-D0.x)/h, zx=(Dx.y-D0.y)/h, xz=(Dz.x-D0.x)/h, zz=(Dz.y-D0.y)/h;
          o=vec3(0.); D=D0; G=vec3(0.); J=(1.+xx)*(1.+zz)-xz*zx;
        }
        else { chop(q,0.,o,D,G); J=(1.+G.x)*(1.+G.z)-G.y*G.y; }
        float n=texture2D(uFt,q*.031).b-.42, g=gust(q)*uGu.w;
        float schwelle=uCapJ-(uFft>.5&&uKas<2.5?.015:0.); /* zwei Kaskaden auf dem gröberen Netz falten etwas früher; die Menge bleibt dieselbe */
        float br=(1.-smoothstep(schwelle-.05,schwelle+.02,J+n*.12-.05*(g-.4)))*smoothstep(.03,.2,uCap); /* Schaumkronen erst, wenn der Wind reicht, auf jeder Qualitätsstufe gleich */
        vec4 s=swell(q); vec2 w=q+D; float wk=texture2D(uWk,w/${wakeM}.).r*(1.-smoothstep(25.,31.,length(w-uPl.xz)));
        float f=old.r*exp(-uDtm*1.5), l=old.g*exp(-uDtm*.16)-uDtm*.012;
        f=min(1.,max(f+br*uDtm*8.,max(s.y,wk*.85)))*smoothstep(-.02,.05,.3-ground(q)); l=max(l,f*.85);
        vec2 hv=vec2(0.); if(uRi>.5&&uKeep>.5&&max(e.x,e.y)<${FOAM_M / 2 - 2}.){ vec2 a=v; vec3 d=vec3(uTexel,-uTexel,0.); vec4 c=texture2D(uPrev,a);
          float dx=${FOAM_M}.*uTexel, dt=min(uDtm,dx*.6/uCw), lap=(texture2D(uPrev,a+d.xz).b+texture2D(uPrev,a+d.yz).b+texture2D(uPrev,a+d.zx).b+texture2D(uPrev,a+d.zy).b-4.*c.b)/(dx*dx); // kleiner Schritt, damit die Rechnung stabil bleibt
          vec2 r=w-uBrett.xy, k=w-uRing.xy; float rk=length(k)/uRing.z, flach=smoothstep(.02,.5,-ground(q));
          hv.y=(c.a+dt*(uCw*uCw*lap-6.*c.b-uBrett.z*exp(-dot(r,r)/uBrett.w)))*exp(-dt*(1.1+6.*(1.-flach)))+uRing.w*(rk*rk*.9-1.)*exp(-rk*rk*1.6); hv.x=(c.b+dt*hv.y)*flach; hv=clamp(hv,vec2(-.35,-4.),vec2(.35,4.)); }
        gl_FragColor=vec4(f,max(l,0.),hv); }`,
    });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera();
  }
  clear() { this.fresh = true; }
  groesse(n) { if (n === this.a.width) return; this.a.setSize(n, n); this.b.setSize(n, n); this.u.uTexel.value = 1 / n; this.fresh = true; }
  ring(x, z, r, v) { this.u.uRing.value.set(x, z, Math.max(r, 256 / this.a.width), v); } // Einschlag: v m/s drückt er das Wasser in der Mitte weg, außen quillt es hoch
  // Hinter jedem Boot öffnet sich der Keil der Bugwellen um dieselben 19,5 Grad nach beiden Seiten (Kelvin), weil zu mehr Fahrt längere und schnellere Wellen gehören. Darum laufen sie hier mit einem Drittel des Tempos v
  brett(x, z, k, v) { const c = this.u.uCw.value = Math.min(3.2, Math.max(0.6, v * 0.334)); this.u.uBrett.value.set(x, z, k * Math.min(1, c / 1.6), Math.max(0.16, (128 / this.a.width) ** 2 * 2)); } // k: so stark verdrängt das Brett (m/s²)
  step(R, dt, x, z) {
    const u = this.u; u.uC0.value.copy(u.uC1.value); u.uC1.value.set(x, z); u.uDtm.value = Math.min(dt, 0.1); u.uKeep.value = this.fresh ? 0 : 1; this.fresh = false; u.uPrev.value = this.a.texture;
    R.setRenderTarget(this.b); R.render(this.s, this.c); R.setRenderTarget(null); [this.a, this.b] = [this.b, this.a]; u.uRing.value.w = 0; return this.a.texture;
  }
}
