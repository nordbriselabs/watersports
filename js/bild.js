// Farbstimmung nach dem fertigen Bild: etwas mehr Kontrast und Farbe, kühle Schatten, warme Lichter, die Ränder etwas dunkler. Wie ein Foto, nicht wie ein Filter.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Bild {
  constructor() {
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { t: { value: null } },
      vertexShader: VS,
      fragmentShader: /* glsl */`varying vec2 v; uniform sampler2D t;
      void main(){ vec3 c=texture2D(t,v).rgb; float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,1.14); c=(c-.5)*1.12+.5;
        c*=mix(vec3(.93,.97,1.06),vec3(1.05,1.02,.95),smoothstep(.16,.76,l));
        float r=length((v-.5)*vec2(1.15,1.)); c*=mix(.80,1.,smoothstep(1.08,.32,r));
        gl_FragColor=vec4(clamp(c,0.,1.),1.);
      }`,
    });
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); this.g = new THREE.Vector2(); this.null = new THREE.Vector2();
  }
  groesse(w, h) { this.bild?.dispose(); this.w = w; this.h = h; this.bild = new THREE.FramebufferTexture(w, h); this.bild.minFilter = this.bild.magFilter = THREE.LinearFilter; }
  nach(R) {
    R.getDrawingBufferSize(this.g); if (!this.bild || this.w !== this.g.x || this.h !== this.g.y) this.groesse(this.g.x, this.g.y);
    const ac = R.autoClear; R.autoClear = false; R.copyFramebufferToTexture(this.bild, this.null); this.m.uniforms.t.value = this.bild; R.setRenderTarget(null); R.render(this.s, this.c); R.autoClear = ac;
  }
}
