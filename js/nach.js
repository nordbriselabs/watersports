// Nachbearbeitung: Die Szene liegt zuerst linear in einem Bild. Daraus kommen Verdeckung in den Fugen, Überstrahlen der hellen Stellen,
// die ACES-Tonkurve und eine Kantenglättung. Niedrig lässt die schweren Schritte weg, die Physik bleibt dieselbe.
import * as THREE from 'three';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mat = (f, u = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VS, fragmentShader: `varying vec2 v;${f}`, uniforms: u });

export class Nach {
  constructor() {
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.q.frustumCulled = false;
    this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); this.g = new THREE.Vector2();
    this.ao = mat(`uniform sampler2D tD; uniform vec2 px; uniform float nah,fern;
      float z(vec2 u){ float d=texture2D(tD,u).r; return nah*fern/(fern-d*(fern-nah)); }
      void main(){ float c=z(v), o=0.; vec2 r=px*2.4;
        for(int i=0;i<8;i++){ float a=float(i)*0.785398; vec2 d=vec2(cos(a),sin(a))*r*(1.+.35*float(i>3)); float s=z(v+d); o+=smoothstep(0.02,0.18,c-s)*smoothstep(1.6,0.15,c-s); }
        gl_FragColor=vec4(vec3(1.-o*.055),1.); }`, { tD: { value: null }, px: { value: new THREE.Vector2() }, nah: { value: 0.25 }, fern: { value: 9000 } });
    this.hell = mat(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v).rgb; float l=dot(c,vec3(.2126,.7152,.0722)); gl_FragColor=vec4(c*smoothstep(.85,1.6,l),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.weich = mat(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+px*1.385).rgb+texture2D(t,v-px*1.385).rgb)*.316; c+=(texture2D(t,v+px*3.23).rgb+texture2D(t,v-px*3.23).rgb)*.07; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.bild = mat(`uniform sampler2D t,tA,tB; uniform float ao,gl,exp,grad;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      vec3 srgb(vec3 c){ return mix(1.055*pow(max(c,0.),vec3(1./2.4))-.055, c*12.92, step(c,vec3(.0031308))); }
      void main(){ vec3 c=texture2D(t,v).rgb; if(ao>.5) c*=texture2D(tA,v).r; if(gl>.5) c+=texture2D(tB,v).rgb*.55;
        c=aces(c*exp*.70); if(grad>.5){ float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.12); c=(c-.46)*1.14+.46; float r=length((v-.5)*vec2(1.12,1.)); c*=mix(.82,1.,smoothstep(1.05,.32,r)); }
        gl_FragColor=vec4(srgb(clamp(c,0.,1.)),1.); }`, { t: { value: null }, tA: { value: null }, tB: { value: null }, ao: { value: 0 }, gl: { value: 0 }, exp: { value: 1 }, grad: { value: 0 } });
    this.kopie = mat(`uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,v); }`, { t: { value: null } });
    this.fxaa = mat(`uniform sampler2D t; uniform vec2 px; void main(){
        vec3 m=texture2D(t,v).rgb, n=texture2D(t,v+vec2(0.,px.y)).rgb, s=texture2D(t,v-vec2(0.,px.y)).rgb, e=texture2D(t,v+vec2(px.x,0.)).rgb, w=texture2D(t,v-vec2(px.x,0.)).rgb;
        vec3 L=vec3(.299,.587,.114); float lm=dot(m,L), ln=dot(n,L), ls=dot(s,L), le=dot(e,L), lw=dot(w,L);
        float mn=min(lm,min(min(ln,ls),min(le,lw))), mx=max(lm,max(max(ln,ls),max(le,lw)));
        vec2 d=vec2(-((ln+ls)-(le+lw)), (le+lw)-(ln+ls)); float red=max((ln+ls+le+lw)*.03125, .0078125); d=clamp(d/(min(abs(d.x),abs(d.y))+red), -8., 8.)*px;
        vec3 a=.5*(texture2D(t,v+d*(1./3.-.5)).rgb+texture2D(t,v+d*(2./3.-.5)).rgb), b=a*.5+.25*(texture2D(t,v-d*.5).rgb+texture2D(t,v+d*.5).rgb); float lb=dot(b,L);
        gl_FragColor=vec4(lb<mn||lb>mx?a:b,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
  }
  weg() { for (const k of ['hdr', 'aoZ', 'bl0', 'bl1', 'ldr']) { this[k]?.dispose(); this[k] = null; } this.w = 0; }
  groesse(w, h) {
    if (this.w === w && this.h === h) return; this.weg(); this.w = w; this.h = h;
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType;
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: depth });
    this.aoZ = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { depthBuffer: false });
    this.bl0 = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), { type: THREE.HalfFloatType, depthBuffer: false });
    this.bl1 = this.bl0.clone();
    this.ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
  }
  male(R, m, ziel) { this.q.material = m; R.setRenderTarget(ziel); R.render(this.s, this.c); }
  // Szene linear zeichnen und das fertige Bild auf den Schirm legen
  zeichne(R, scene, cam, q) {
    R.getDrawingBufferSize(this.g); this.groesse(this.g.x, this.g.y);
    const tm = R.toneMapping, ac = R.autoClear; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(this.hdr); R.render(scene, cam); R.toneMapping = tm;
    if (q.ssao) { const u = this.ao.uniforms; u.tD.value = this.hdr.depthTexture; u.px.value.set(1 / this.aoZ.width, 1 / this.aoZ.height); u.nah.value = cam.near; u.fern.value = cam.far; this.male(R, this.ao, this.aoZ); }
    if (q.glanz) {
      this.hell.uniforms.t.value = this.hdr.texture; this.male(R, this.hell, this.bl0);
      const w = this.weich.uniforms; w.t.value = this.bl0.texture; w.px.value.set(1 / this.bl0.width, 0); this.male(R, this.weich, this.bl1);
      w.t.value = this.bl1.texture; w.px.value.set(0, 1 / this.bl0.height); this.male(R, this.weich, this.bl0);
    }
    const b = this.bild.uniforms; b.t.value = this.hdr.texture; b.tA.value = this.aoZ.texture; b.tB.value = this.bl0.texture; b.ao.value = q.ssao ? 1 : 0; b.gl.value = q.glanz ? 1 : 0; b.exp.value = R.toneMappingExposure; b.grad.value = q.bild ? 1 : 0;
    if (q.fxaa) { this.male(R, this.bild, this.ldr); this.fxaa.uniforms.t.value = this.ldr.texture; this.fxaa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.male(R, this.fxaa, null); }
    else this.male(R, this.bild, null);
    R.autoClear = ac; R.setRenderTarget(null);
  }
  // Das lineare Bild und die Kamera für die Spiegelung im nächsten Bild
  merken(R, cam) {
    if (!this.hdr) return; if (!this.vorZ || this.vorZ.width !== this.hdr.width) { this.vorZ?.dispose(); this.vorZ = new THREE.WebGLRenderTarget(this.hdr.width, this.hdr.height, { type: THREE.HalfFloatType, depthBuffer: false }); }
    this.kopie.uniforms.t.value = this.hdr.texture; this.male(R, this.kopie, this.vorZ); R.setRenderTarget(null);
    this.vor = this.vorZ.texture; this.vorM ||= new THREE.Matrix4(); this.vorM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
}
