// Überstrahlen: Sonne, Glitzern und nasse Kanten sind heller, als ein Bildschirm zeigen kann. Im Auge und in der Kamera läuft dieses Licht über den Rand.
// Das fertige Bild wird verkleinert kopiert, die hellsten Stellen werden in drei Größen verwischt und weich darübergelegt.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Glanz {
  constructor() {
    const mat = (f, u, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: VS, fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec2 p; ${f}`, uniforms: { t: { value: null }, p: { value: new THREE.Vector2() }, ...u }, ...o });
    // Nur was fast weiß ist, zählt. Vier Proben mitteln, helle einzelne Punkte wiegen weniger, sonst flimmert es
    this.hell = mat(`void main(){ vec3 s=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec3 c=texture2D(t,v+p*vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)).rgb; c*=c; float l=min(min(c.r,c.g)*1.15,1.), h=smoothstep(.74,1.,l), g=1./(1.+h); s+=c*h*g; w+=g; } gl_FragColor=vec4(s/w,1.); }`);
    this.weich = mat('void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316+(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }');
    this.dazu = mat('uniform sampler2D t2,t3; uniform float k; void main(){ vec3 c=(texture2D(t,v).rgb*.5+texture2D(t2,v).rgb*.6+texture2D(t3,v).rgb*.7)*k; gl_FragColor=vec4(sqrt(c+1e-5)*smoothstep(0.,.01,max(c.r,c.g)),1.); }', { t2: { value: null }, t3: { value: null }, k: { value: 0.12 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.hell); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); this.g = new THREE.Vector2(); this.null = new THREE.Vector2(); this.rt = [];
  }
  groesse(w, h) {
    this.weg(); this.w = w; this.h = h; this.bild = new THREE.FramebufferTexture(w, h); this.bild.minFilter = this.bild.magFilter = THREE.LinearFilter;
    for (let i = 0; i < 3; i++) { const o = () => new THREE.WebGLRenderTarget(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)), { depthBuffer: false }); this.rt.push([o(), o()]); }
  }
  weg() { this.bild?.dispose(); this.bild = null; for (const p of this.rt) for (const r of p) r.dispose(); this.rt.length = 0; }
  male(R, m, ziel) { this.q.material = m; R.setRenderTarget(ziel); R.render(this.s, this.c); }
  // nach dem fertigen Bild aufrufen
  nach(R) {
    R.getDrawingBufferSize(this.g); if (!this.bild || this.w !== this.g.x || this.h !== this.g.y) this.groesse(this.g.x, this.g.y);
    const ac = R.autoClear, sa = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false; R.copyFramebufferToTexture(this.bild, this.null); let q = this.bild, qw = this.w, qh = this.h;
    for (let i = 0; i < 3; i++) { const [a, b] = this.rt[i], e = i ? this.weich : this.hell; e.uniforms.t.value = q; e.uniforms.p.value.set(1 / qw, i ? 0 : 1 / qh); this.male(R, e, a); const u = this.weich.uniforms; u.t.value = a.texture; u.p.value.set(1 / a.width, 0); this.male(R, this.weich, b); u.t.value = b.texture; u.p.value.set(0, 1 / a.height); this.male(R, this.weich, a); q = a.texture; qw = a.width; qh = a.height; }
    const u = this.dazu.uniforms; u.t.value = this.rt[0][0].texture; u.t2.value = this.rt[1][0].texture; u.t3.value = this.rt[2][0].texture; this.male(R, this.dazu, null); R.autoClear = ac; R.shadowMap.autoUpdate = sa;
  }
}
