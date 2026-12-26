// Himmel, Wasser, Landschaft
import * as THREE from 'three';
import { REAL, foot } from './spots.js';
import { Blobs } from './life.js';
import { lamps } from './houses.js';
import { tageslicht, BEGINN } from './tageslauf.js';
import { wetterlicht, ANFANG } from './wetter.js';
import { trees, grassTex, shadeMap, marks } from './trees.js';

// ---------- Tonkurve ----------
// Wie ein Foto: gerade Mitten, weiche Lichter, Schatten bleiben durchgezeichnet. Sehr helle Farben laufen zu Weiß aus
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 c ){ c=max(c*toneMappingExposure,0.); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(l),.02+.33*smoothstep(.7,3.,l));
  const float m=.2,k=.42,a=1.12; vec3 t=m*pow(c/m,vec3(1.36)), n=m+a*(c-m); float s0=m+k*.8/a, S0=m+a*(s0-m), C=a/(1.-S0);
  vec3 s=1.-(1.-S0)*exp(-C*(c-s0)); vec3 w0=1.-smoothstep(vec3(0.),vec3(m),c), w2=step(vec3(s0),c); return clamp(t*w0+n*(1.-w0-w2)+s*w2,0.,1.); }`);

// Dunst wächst überall gleich, auf dem Wasser wie an Land: schon ein paar hundert Meter machen die Luft sichtbar
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );', 'float fogFactor = 1.0 - exp( - pow( vFogDepth * fogDensity * 0.8, 1.3 ) );');

// ---------- Rauschen ----------
const ih = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return (ih(a, b) * (1 - u) + ih(a + 1, b) * u) * (1 - v) + (ih(a, b + 1) * (1 - u) + ih(a + 1, b + 1) * u) * v;
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s / n; };
export const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
let seed = 7; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Tageszeiten ----------
export const LIGHTS = { // fog: Dichte des Nebels, amb: Helligkeit des Wassers
  tag: { cu: 0.43, az: 0.9, el: 0.72, zen: [0.045, 0.19, 0.47], hor: [0.50, 0.71, 0.86], sun: [1, 0.95, 0.86], si: 3.6, glow: 0.35, cover: 0.5, exp: 0.82, env: 0.75, amb: 1.45 },
  abend: { cu: 0.4, az: -2.2, el: 0.14, zen: [0.10, 0.17, 0.36], hor: [0.95, 0.55, 0.32], sun: [1, 0.6, 0.32], si: 3.4, glow: 1.1, cover: 0.46, exp: 0.9, env: 0.9, amb: 0.85 },
  regen: { cu: 0.70, hell: 0.26, az: 0.5, el: 0.6, zen: [0.20, 0.25, 0.30], hor: [0.44, 0.49, 0.53], sun: [0.85, 0.92, 1], si: 0.9, glow: 0.05, cover: 0.2, exp: 0.85, env: 0.95, fog: 0.0012, amb: 0.72 },
  nebel: { az: 0.9, el: 0.5, zen: [0.62, 0.66, 0.69], hor: [0.74, 0.77, 0.79], sun: [1, 0.97, 0.92], si: 1.1, glow: 0.1, cover: 0.9, exp: 0.85, env: 1, fog: 0.0042, amb: 0.95 },
  grau: { cu: 0.62, hell: 0.52, az: 0.5, el: 0.6, zen: [0.33, 0.40, 0.48], hor: [0.66, 0.71, 0.76], sun: [0.9, 0.93, 1], si: 1.5, glow: 0.12, cover: 0.27, exp: 0.85, env: 1 },
  lauf: { dyn: true }, // Tageslauf: Werte aus tageslauf.js, sie ändern sich während der Fahrt
  wechsel: { dyn: 'wetter' }, // Wechselhaft: Werte aus wetter.js, gemischt aus tag, grau und regen
};
// Die Himmelskuppel liegt als Quadrat in der Textur: Mitte ist der Zenit, der Rand der Horizont. Dort ist sie am feinsten, und nichts läuft oben zu Streifen zusammen
export const KUPPEL = /* glsl */`
vec2 kup(vec3 d){ d.y=max(d.y,0.); d/=abs(d.x)+d.y+abs(d.z); vec2 p=vec2(d.x+d.z,d.x-d.z); float r=max(max(abs(p.x),abs(p.y)),1e-4); return p/r*(1.-pow(max(1.-r,0.),.625))*.499+.5; }`;
// Rückweg: Richtung d zum Bildpunkt v
export const ZURUECK = 'vec3 d; { vec2 q=(v-.5)/.499; float s=max(max(abs(q.x),abs(q.y)),1e-4); q*=(1.-pow(max(1.-s,0.),1.6))/s; d=vec3((q.x+q.y)*.5,0.,(q.x-q.y)*.5); d.y=max(1.-abs(d.x)-abs(d.z),0.); d=normalize(d); }';
export const SKY_FN = /* glsl */`
uniform sampler2D uSky; uniform vec3 uSun,uSunC; ${KUPPEL}
vec3 sky(vec3 d){ return texture2D(uSky,kup(d)).rgb; }`;

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene;
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false };
    this.hemi = new THREE.WebGLRenderTarget(1792, 1792, { ...opt, wrapS: THREE.ClampToEdgeWrapping }); this.eq = new THREE.WebGLRenderTarget(512, 256, opt);
    this.eq.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.u = { uSky: { value: this.hemi.texture }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() } };
    this.bake = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sun: this.u.uSun, glow: { value: 0 }, cover: { value: 0 }, full: { value: 0 }, cu: { value: 0 }, hell: { value: 1 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`varying vec2 v; uniform vec3 zen,hor,sunC,sun; uniform float glow,cover,full,cu,hell;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<7;i++){s+=a*n(p);p=m*p+3.1;a*=.5;}return s;}
      float f4(vec2 p){float s=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){s+=a*n(p);p=m*p+3.1;a*=.5;}return s;}
      uint u1(uint q){ q^=q>>16; q*=0x7feb352du; q^=q>>15; q*=0x846ca68bu; return q^(q>>16); }
      float h3(ivec3 q){ return float(u1(uint(q.x)*73856093u^uint(q.y)*19349663u^uint(q.z)*83492791u)>>8)/16777215.; }
      float n3(vec3 p){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*(3.-2.*f); vec4 a=vec4(h3(i),h3(i+ivec3(1,0,0)),h3(i+ivec3(0,1,0)),h3(i+ivec3(1,1,0))),b=vec4(h3(i+ivec3(0,0,1)),h3(i+ivec3(1,0,1)),h3(i+ivec3(0,1,1)),h3(i+1)); a=mix(a,b,f.z); a.xy=mix(a.xz,a.yw,f.x); return mix(a.x,a.y,f.y); }
      // Haufenwolken: flache Unterseite, runde Köpfe wie Blumenkohl. Dichte an der Stelle p (x, z waagerecht), Höhe y von 0 (Unterseite) bis 1 (Kopf). fein: auch die kleinen Knollen
      float cum(vec2 p,float y,bool fein){ float b=n(p*.42+3.)*.62+n(p*1.5+8.)*.42+n(p*3.7)*.2, t=(b-1.12+cu)*3.4; if(t-y*1.05<0.) return 0.; vec3 q=vec3(p.x,y*.30,p.y); float bi=abs(n3(q*6.5)*2.-1.)*.52+abs(n3(q*14.+4.)*2.-1.)*.29; if(fein) bi+=abs(n3(q*31.+9.)*2.-1.)*.17+abs(n3(q*67.+2.)*2.-1.)*.10; else bi+=.13; return smoothstep(0.,.13,y)*(min(t,1.25)-y*1.05-bi*.82); }
      void main(){
        vec3 e; if(full>.5){ float el=(v.y-.5)*3.14159265, az=(v.x-.5)*6.2831853; e=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)); }
        else { ${ZURUECK} e=d; } vec3 d=e; float y=max(d.y,0.);
        vec3 c=mix(hor,zen,1.-exp(-y*3.6)); float sd=max(dot(d,sun),0.);
        c+=sunC*(pow(sd,6.)*.16+pow(sd,48.)*.35+pow(sd,400.)*.8)*glow; c=mix(c,hor*1.04,exp(-y*16.)*.55);
        vec2 p=d.xz/(y+.13)*.95; vec2 w=vec2(fb(p*.7+4.),fb(p*.7+9.)); float q=fb(p+w*1.1);
        float den=smoothstep(cover,cover+.26,q)*smoothstep(.01,.16,y);
        float q2=fb(p+w*1.1+normalize(sun.xz+1e-3)*.16); float lit=clamp(.62+(q-q2)*3.4,0.,1.);
        vec3 cl=mix(mix(zen,hor,.55)*.75,mix(vec3(1.02),sunC,.45)*1.12,lit); cl+=sunC*pow(sd,10.)*.5*(1.-den)*glow;
        c=mix(c,mix(cl,hor,exp(-y*7.)*.75),den*.92);
        if(cu>0.&&y>.02){ // Schicht zwischen 1 und 1,3 Einheiten Höhe, von vorn nach hinten durchlaufen, mit zwei Blicken zur Sonne
          float T=1.,h0=1./(y+.025); vec3 L=vec3(0.); vec2 dir=d.xz*h0; vec3 lo=mix(mix(zen,hor,.7),vec3(dot(hor,vec3(.33))),.45), hi=mix(vec3(1.),sunC,.6)*1.62*hell; vec3 sl=vec3(normalize(sun.xz+1e-3)*max(length(sun.xz),.35),max(sun.y,.18)); float jit=h(gl_FragCoord.xy*.137)*.8, dk=1.; if(hell<1.){ vec2 q=dir*.8+17.; dk=n(q*.8+5.)*.55+n(q*2.3+n(q*1.7)*1.5)*.3+n(q*5.7)*.15; dk=mix(1.,mix(1.32,.50,smoothstep(.22,.72,dk)),smoothstep(1.,.8,hell)); /* zieht es zu, kommt das Muster allmählich */ } /* geschlossene Decke: dicke Stellen sind von unten dunkel */
          for(int i=0;i<38;i++){ float k=(float(i)+jit)/38.; vec2 q=dir*(1.+.3*k)*.8+17.; float s=cum(q,k,true); if(s>0.){ float o=1.-exp(-s*mix(6.,2.2,smoothstep(.12,.6,y))), a1=max(cum(q+sl.xy*.045,k+sl.z*.15,true),0.), a2=max(cum(q+sl.xy*.13,k+sl.z*.42,false),0.), li=exp(-2.2*a1-1.5*a2);
            vec3 cc=lo*dk*(.60+.60*k+.26*exp(-s*5.))+hi*li*(.34+.66*k)*(1.-.35*exp(-s*9.)); cc+=sunC*pow(sd,12.)*.6*exp(-s*5.); L+=T*o*cc; T*=1.-o; } if(T<.02) break; }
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
        float a=max(s,0.), fr=texture2D(uSky,kup(uSun)).a; c+=(.004+.996*fr*fr)*uSunC*step(.5,uSunC.r)*(smoothstep(.99984,.99997,s)*14.+pow(a,9000.)*1.6+pow(a,900.)*.35+pow(a,90.)*.1)*smoothstep(-.02,.0,n.y); /* Scheibe mit Hof */gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 1, far: 60 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.fill); // Streulicht: oben vom Himmel, unten vom Wasser zurückgeworfen
    this.pm = new THREE.PMREMGenerator(renderer); this.uhr = BEGINN; this.wuhr = ANFANG;
    // Blätter und Gras blenden ihre Kanten über die Deckkraft weich. Die darf nicht im fertigen Bild stehen bleiben, sonst scheint die Seite dahinter durch und ferne Bäume bekommen dunkle Punkte
    const gl = renderer.getContext(); scene.onAfterRender = () => { if (renderer.getRenderTarget()) return; gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); };
  }
  set(name, storm = 0) {
    const key = `${name} ${storm.toFixed(2)}`; if (key === this.key) return; this.key = key; // gleicher Himmel, nichts neu zu malen
    this.storm = storm; const D = LIGHTS[name]; if (D.dyn) { this.wx = D.dyn === 'wetter'; this.lauf = this.wx ? this.lw ||= {} : this.lt ||= {}; } this.L = D.dyn ? this.rechne() : D; this.farben(); this.malen(); this.umgebung();
  }
  // Licht, das sich während der Fahrt ändert: Tageslauf nach der Uhr, wechselhaftes Wetter nach seiner eigenen (wuhr)
  rechne() { return this.wx ? wetterlicht(this.wuhr, LIGHTS, this.lauf) : tageslicht(this.uhr, this.lauf);
  }
  // Farben und Lichter aus this.L
  farben() {
    const L = this.L, b = this.bake.uniforms, storm = this.storm;
    this.u.uSun.value.set(Math.cos(L.el) * Math.cos(L.az), Math.sin(L.el), Math.cos(L.el) * Math.sin(L.az));
    this.u.uSunC.value.setRGB(...L.sun).multiplyScalar(L.si / 3.6);
    b.zen.value.set(...L.zen); b.hor.value.set(...L.hor); b.sunC.value.set(...L.sun); b.glow.value = L.glow; b.hell.value = L.hell || 1; b.cu.value = L.cu ? L.cu + 0.05 * storm : 0; b.cover.value = L.cu ? 0.72 : L.cover - 0.13 * storm; lamps(L.el < 0.2 ? 1.5 * ss(0.2, 0.14, L.el) : L.si < 1.2 ? 0.5 : 0); landU.uSd.value.copy(this.u.uSun.value); { const k = L === this.lauf ? ss(0.5, 3.2, L.si) : L.si < 2 ? 0 : 1; landU.uSs.value = 0.15 + 0.4 * k; landU.uCs.value = 0.12 + (0.38 + 0.15 * storm) * k; }
    const F = L.hor; this.scene.environmentIntensity = L.env; this.fill.color.setRGB(...F); this.fill.groundColor.setRGB(F[0] * 0.42, F[1] * 0.55, F[2] * 0.52); this.fill.intensity = 0.24 + 0.1 * L.si;
    this.sun.color.setRGB(...L.sun); this.sun.intensity = L.si; this.r.toneMappingExposure = L.exp;
    const f = this.scene.fog ||= new THREE.FogExp2(0, 0); f.color.setRGB(...F).multiplyScalar(0.93); f.density = L.fog || 0.00028;
  }
  // Himmel in Streifen malen, damit kein einzelner Auftrag die Grafikkarte am Handy zu lange belegt. von, bis: Streifen, n: so viele sind es
  malen(von = 0, bis = 4, n = 4) {
    const R = this.r, tm = R.toneMapping, h = 1792 / n; R.toneMapping = THREE.NoToneMapping; this.bake.uniforms.full.value = 0; this.hemi.scissorTest = true;
    for (let i = von; i < bis; i++) { this.hemi.scissor.set(0, i * h, 1792, h); R.setRenderTarget(this.hemi); R.render(this.qs, this.cam); } R.setRenderTarget(null); R.toneMapping = tm;
  }
  // Umgebungslicht für alle Oberflächen aus demselben Himmel
  umgebung() {
    const R = this.r, tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; this.bake.uniforms.full.value = 1; R.setRenderTarget(this.eq); R.render(this.qs, this.cam); R.setRenderTarget(null); R.toneMapping = tm;
    this.env = this.pm.fromEquirectangular(this.eq.texture, this.env || null); this.scene.environment = this.env.texture;
  }
  // Tageslauf: Die Uhr läuft weiter, je Bild entsteht ein schmaler Streifen Himmel neu. In zwei Sekunden ist er einmal durch, so sieht man keinen Wechsel. Liefert true, wenn auch das Umgebungslicht neu ist
  tick(dt) {
    if (this.L !== this.lauf || !this.lauf) return false; if (this.wx) this.wuhr += dt; else this.uhr += dt; this.rechne(); this.farben(); this.acc = Math.min(4, (this.acc || 0) + dt * 32); for (; this.acc >= 1; this.acc--) { this.str = ((this.str || 0) + 1) % 64; this.malen(this.str, this.str + 1, 64); }
    this.ut = (this.ut || 0) + dt; if (this.ut < 6) return false; this.ut = 0; this.umgebung(); return true;
  }
  follow(p, cam) { this.dome.position.copy(cam); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.u.uSun.value, 30); }
}

// ---------- Landschaften ----------
export const SPOTS = {
  fluss: {
    name: 'Flusswelle', wind: -1.5, water: { deep: [0.026, 0.080, 0.062], shal: [0.085, 0.215, 0.160], sand: [0.2, 0.25, 0.18] }, bounds: [-20, -80, 40, 160],
    h(x, z) { const a = Math.abs(x); return a < 7.5 ? -1.6 : 1.35 + ss(9, 60, a) * 3 * fbm(x / 20, z / 26) + ss(60, 260, a) * 7; },
  },
  ...REAL,
};

const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export { canvas }; export { Water, WAKE, WAKE_M } from './wasser.js';

function crossGeo(w, h) {
  const p = [], n = [], u = [], ix = [];
  for (let k = 0; k < 2; k++) { const c = Math.cos(k * 1.57) * w / 2, s = Math.sin(k * 1.57) * w / 2, b = p.length / 3; p.push(-c, 0, -s, c, 0, s, c, h, s, -c, h, -s); for (let i = 0; i < 4; i++) n.push(0, 0.9, 0.3); u.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
const leaf = (t, sway = 0, at = 0.35) => { const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: at, side: THREE.DoubleSide, alphaToCoverage: true }); m.customProgramCacheKey = () => `blatt-${sway}`; m.onBeforeCompile = s => { landU.uNz.value ||= noiseTex(); Object.assign(s.uniforms, landU); s.vertexShader = 'varying vec3 vI;varying float vH;uniform float uLt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vI=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vH=uv.y;transformed.x+=${sway.toFixed(3)}*uv.y*uv.y*(sin(uLt*1.7+vI.x*.13+vI.z*.09)+.5*sin(uLt*4.1+vI.x));`); s.fragmentShader = 'varying vec3 vI;varying float vH;\n' + CLOUD + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=cloudSh(vI.xz)*mix(.42,1.12,smoothstep(0.,.8,vH));').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); }; return m; };
const tone = (c, l) => { const v = l * (0.78 + rnd() * 0.44), y = (rnd() - 0.5) * 0.16; return c.setRGB(v * (1 + y) * tint[0], v * tint[1], v * (1 - y) * tint[2]); }, tint = [0.84, 1, 0.92]; // helle und dunkle, etwas gelbere und grünere Büschel
let hill = null; const q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(); // Gras steht senkrecht auf dem Hang
export function scatter(tex, w, h, n, place, sway = 0.12, lum = 1) {
  const m = new THREE.InstancedMesh(crossGeo(w, h), leaf(tex, sway, h < 2 ? 0.55 : 0.35), n), o = new THREE.Object3D(), c = new THREE.Color(); let k = 0;
  for (let i = 0; i < n * 14 && k < n; i++) { const q = place(); if (!q) continue; o.position.set(q[0], q[1] - 0.12 - 0.1 * h, q[2]); q4.setFromAxisAngle(up, rnd() * 6.28); if (hill) { const e = 0.8; o.quaternion.setFromUnitVectors(up, v3.set(q[1] - hill(q[0] + e, q[2]), e, q[1] - hill(q[0], q[2] + e)).normalize()).multiply(q4); } else o.quaternion.copy(q4); const s = (q[3] || 1) * (0.6 + rnd() * 0.8); o.scale.set(s, s * (0.85 + rnd() * 0.3), s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, tone(c, lum)); k++; }
  m.count = k; m.frustumCulled = false; return m;
}
export const mat = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
export const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
// Feste Bauteile zu wenigen Netzen zusammenfassen: Farbe wandert in die Eckpunkte, ein Netz je Oberflächenart
// Mauerwerk aus behauenen Quadern in sechs Lagen: Farbe und Relief aus denselben Steinen. nass: Saum und Bewuchs an der Wasserlinie einer Ufermauer
function mauerwerk(nass) {
  let s = nass ? 91 : 57; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, W = 512, H = 256, hh = H / 6, steine = [], tau = Math.PI * 2 / W;
  for (let j = 0; j < 6; j++) { const b = []; let sum = 0; while (sum < W) { const w = 44 + r() * 62; b.push(w); sum += w; } let x = r() * 60; for (const w of b) { const v = w * W / sum; steine.push([x % W, j * hh, v, hh, 108 + r() * 40, r() * 1.4 - 0.4, r()]); x += v; } }
  const jeder = f => { for (const q of steine) for (const d of [0, -W]) if (q[0] + d + q[2] > 0) f(q[0] + d, ...q.slice(1)); };
  const farbe = canvas(W, H, c => { c.fillStyle = '#3b3832'; c.fillRect(0, 0, W, H);
    jeder((x, y, w, h, k, t) => { c.fillStyle = `rgb(${k + t * 9},${k * 0.97},${k * 0.88 - t * 7})`; c.fillRect(x + 1.5, y + 1.5, w - 3, h - 3); c.fillStyle = 'rgba(255,250,235,.11)'; c.fillRect(x + 1.5, y + 1.5, w - 3, 2); c.fillStyle = 'rgba(0,0,0,.17)'; c.fillRect(x + 1.5, y + h - 3.5, w - 3, 2); });
    for (let i = 0; i < 6000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.055)'; c.fillRect(r() * W, r() * H, 1 + r() * 2.5, 1 + r() * 2.5); }
    for (let i = 0; i < 30; i++) { const x = r() * W, y = r() * H, q = 8 + r() * 24, f = r() < 0.55 ? '74,84,46' : '24,24,21'; for (const d of [-W, 0, W]) { const g = c.createRadialGradient(x + d, y, 0, x + d, y, q); g.addColorStop(0, `rgba(${f},.30)`); g.addColorStop(1, `rgba(${f},0)`); c.fillStyle = g; c.fillRect(x + d - q, y - q, 2 * q, 2 * q); } } // Flechten und Regenspuren
    if (nass) for (let x = 0; x < W; x += 2) { const n = Math.sin(x * tau * 3 + 1) + 0.6 * Math.sin(x * tau * 7 + 2) + 0.4 * Math.sin(x * tau * 17), yw = H * 0.456, e = yw - 24 - 6 * n; // die Wasserlinie liegt knapp über der Mitte der Mauer
      c.fillStyle = 'rgba(18,24,20,.26)'; c.fillRect(x, e, 2, H - e); c.fillRect(x, e + 9, 2, H - e); c.fillStyle = 'rgba(40,66,30,.5)'; c.fillRect(x, yw - 5 + 3 * n, 2, H); } });
  const relief = canvas(W, H, c => { c.fillStyle = '#383838'; c.fillRect(0, 0, W, H); jeder((x, y, w, h, k, t, q) => { const v = 150 + q * 80; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x + 2.5, y + 2.5, w - 5, h - 5); }); for (let i = 0; i < 3000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.10)'; c.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 3); } });
  relief.colorSpace = THREE.NoColorSpace; for (const t of [farbe, relief]) t.wrapS = t.wrapT = THREE.RepeatWrapping; return [farbe, relief];
}
export function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), sets = new Map(), gone = [], live = o => { for (; o && o !== g; o = o.parent) if (o.userData.spin || o.userData.float || o.userData.weht) return true; return false; };
  g.traverse(o => { const m = o.material; if (!o.isMesh || o.isInstancedMesh || !m.isMeshStandardMaterial || m.map || m.vertexColors && !m.userData.att || m.transparent || live(o)) return; const at = m.userData.att, k = at ? m.uuid : [m.roughness.toFixed(1), m.metalness, m.emissive.getHex(), m.side].join(); if (!sets.has(k)) sets.set(k, { m, at, p: [], n: [], c: [], ix: [], x: (at || []).map(() => []) }); const S = sets.get(k), G = o.geometry, p = G.attributes.position, n = G.attributes.normal, b = S.p.length / 3; M.multiplyMatrices(inv, o.matrixWorld); N3.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); S.p.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); S.n.push(v.x, v.y, v.z); S.c.push(...(at ? [G.attributes.color.getX(i), G.attributes.color.getY(i), G.attributes.color.getZ(i)] : [m.color.r, m.color.g, m.color.b])); } (at || []).forEach((a, j) => { for (const v of G.attributes[a].array) S.x[j].push(v); }); if (G.index) for (const i of G.index.array) S.ix.push(b + i); else for (let i = 0; i < p.count; i++) S.ix.push(b + i); gone.push(o); });
  gone.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); for (const S of sets.values()) { const G = new THREE.BufferGeometry(), m = S.at ? S.m : S.m.clone(); if (!S.at) { m.color.set(0xffffff); m.vertexColors = true; } (S.at || []).forEach((a, j) => G.setAttribute(a, new THREE.Float32BufferAttribute(S.x[j], S.x[j].length / (S.p.length / 3)))); for (const [k, a] of [['position', S.p], ['normal', S.n], ['color', S.c]]) G.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); G.setIndex(S.ix); const o = new THREE.Mesh(G, m); o.frustumCulled = false; g.add(o); } return g;
}
// Rauschtextur: R grob, G fein, B/A Gefälle von R
function tex(d, S) { const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
let nz; function noiseTex() {
  if (nz) return nz; const S = 256, h = new Float32Array(S * S), d = new Uint8Array(S * S * 4), per = (x, y, n, sd) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (i, j) => ih(((i % n) + n) % n + sd, ((j % n) + n) % n + sd * 3); return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0, a = 0.5, n = 6; for (let o = 0; o < 6; o++) { s += a * per(x / S * n, y / S * n, n, o * 31 + 5); n *= 2; a *= 0.52; } h[y * S + x] = s; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, k = i * 4; d[k] = clampB(h[i] * 255); d[k + 1] = clampB((per(x / S * 48, y / S * 48, 48, 9) * 0.5 + per(x / S * 96, y / S * 96, 96, 4) * 0.5) * 255); d[k + 2] = clampB(128 + (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * 900); d[k + 3] = clampB(128 + (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 900); }
  return (nz = tex(d, S));
}
const clampB = v => Math.max(0, Math.min(255, v));
export const landU = { uSd: { value: new THREE.Vector3(0.5, 0.7, 0.5) }, uSs: { value: 0.5 }, uNz: { value: null }, uLt: { value: 0 }, uCs: { value: 0.5 }, uSw: { value: 0.2 } };
// Ziehende Wolkenschatten, gleich für Boden und Bäume
export const CLOUD = 'uniform sampler2D uNz;uniform float uLt,uCs,uSw;float cloudSh(vec2 p){return 1.-uCs*smoothstep(.44,.6,texture2D(uNz,p*.00021+vec2(uLt*.0011,uLt*.0004)).r);}';
// Luftbilder: Mitte und Kanten in uB (x, z, Breite, Tiefe), am Rand gehen sie weich ineinander über
const FOTO = `uniform sampler2D uP0,uP1,uP2;uniform vec4 uB0,uB1,uB2;
vec3 foto(vec2 p){ vec2 a=(p-uB0.xy)/uB0.zw,b=(p-uB1.xy)/uB1.zw,c=(p-uB2.xy)/uB2.zw; vec2 e=(.5-abs(b))*uB1.zw,f=(.5-abs(c))*uB2.zw;
  vec3 v=texture2D(uP0,a+.5).rgb; v=mix(v,texture2D(uP1,b+.5).rgb,smoothstep(0.,140.,min(e.x,e.y))); return mix(v,texture2D(uP2,c+.5,.8).rgb,smoothstep(0.,40.,min(f.x,f.y))); }
`;
function ground(key, tree) {
  const S = SPOTS[key]; landU.uNz.value = noiseTex(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  const body = {
    /* Farbe aus drei Luftbildern (Umland, Nahbereich, Startplatz), das Korn dazu rechnet der Shader: Gras, wo es grün ist, sonst Sand und Kies */
    echt: `vec3 ph=foto(vW.xz)*${(S.licht || 1).toFixed(2)}; ph/=1.+.22*dot(ph,ph); ph=mix(ph,vec3(.64,.56,.42),.55*smoothstep(.25,.55,ph.b)); /* überstrahlter Sand bekommt wieder Farbe */ float a=n1.r+n2.r*.6-.8, gv=smoothstep(.0,.13,(ph.g-ph.r)/(ph.g+ph.r+.002)), sl=1.-wn.y;
      float rip=sin(dot(vW.xz,vec2(.8,3.1))*2.2+n4.r*9.+n3.r*14.)*.5+.5; vec3 sa=ph*(.80+.36*n4.g+.10*(rip-.5)*near*${S.alp ? '0.' : '1.'})*(.9+.2*n3.r), ge=ph*(.52+.86*n4.g)*(.78+.44*n3.g)*mix(vec3(1.),vec3(1.06,1.,.86),n2.r); vec3 c=mix(sa,ge,gv);
      ${S.alp ? 'c*=mix(1.,.72+.56*n4.r,smoothstep(.25,.5,sl)*(1.-gv));' : ''}
      float wt=smoothstep(uSw+.13,uSw-.05,vW.y+a*.08); c*=mix(vec3(1.),vec3(.56,.54,.52),wt); ${S.alp ? '' : 'float kel=smoothstep(.07,.0,abs(vW.y-uSw-.42-a*.3))*smoothstep(.5,.62,n4.r); c=mix(c,vec3(.07,.06,.035),kel*.6*(1.-gv));'}
      bump=mix(.5,.9,gv)*(1.-.8*wt)+smoothstep(.2,.5,sl)*.5; rgh=mix(.95,.25,wt);`,
    fluss: `vec3 c=mix(vec3(.085,.15,.03),vec3(.19,.23,.07),n2.r*.8+n3.g*.4-.2)*(.55+.9*n4.g); float path=smoothstep(1.6,1.1,abs(abs(vW.x)-13.5-n1.r*2.)); c=mix(c,vec3(.36,.32,.26)*(.6+.7*n4.g),path);
      c*=1.-.55*smoothstep(.5,.66,n2.g*.4+n1.r*.7)*(1.-path*.3); bump=.6; rgh=.95;`,
  }[S.real ? 'echt' : key], F = S.real && S.bilder();
  m.customProgramCacheKey = () => `boden-${key}`; /* sonst teilen sich alle Reviere den zuerst übersetzten Boden */ m.onBeforeCompile = s => {
    Object.assign(s.uniforms, landU, tree, F || {}); s.vertexShader = 'varying vec3 vW;varying vec3 vWn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;vWn=normal;');
    s.fragmentShader = (F ? FOTO : '') + 'varying vec3 vW;varying vec3 vWn;float bump,rgh;vec2 gB;uniform sampler2D uTs;uniform vec4 uTb;uniform vec3 uSd;uniform float uSs;float ts(vec2 p){return texture2D(uTs,(p-uTb.xy)*uTb.zw).r;}\n' + CLOUD + '\n' + s.fragmentShader.replace('#include <color_fragment>', `vec3 wn=normalize(vWn); if(wn.y<0.) wn=-wn; float near=exp(-length(cameraPosition-vW)*.02);
      vec4 n1=texture2D(uNz,vW.xz*.0017),n2=texture2D(uNz,vW.xz*.0091),n3=texture2D(uNz,vW.zx*.047),n4=texture2D(uNz,vW.xz*.31); { ${body} vec2 so=uSd.xz/max(uSd.y,.25)*5.5+(n4.ba-.5)*5.; float tr=max(ts(vW.xz+(n4.rg-.5)*3.)*.75,max(ts(vW.xz+so*.5),ts(vW.xz+so))*uSs*1.7); diffuseColor.rgb=c*cloudSh(vW.xz)*(1.-.62*clamp(tr,0.,1.)); }
      gB=(n2.ba-.5)*1.1+(n3.ab-.5)*.8+(n4.ba-.5)*.6*near;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <normal_fragment_maps>', 'normal=normalize(normal-(viewMatrix*vec4(gB.x,0.,gB.y,0.)).xyz*bump);');
  };
  return m;
}

export function buildLand(key) {
  seed = 11; marks.length = 0; const S = SPOTS[key], g = new THREE.Group();
  const net = (nx, nz, at, leave, skirt) => { // Netz aus (nx + 1) x (nz + 1) Punkten, leave lässt Vierecke weg
    const pos = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z, dy = 0] = at(i, j); pos.push(x, S.h(x, z) + dy, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; if (!leave(pos, a, b, i)) ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); G.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); G.setIndex(ix); G.computeVertexNormals();
    if (skirt) for (let k = 0; k <= nx; k++) for (const v of [k, nz * (nx + 1) + k, k * (nx + 1), k * (nx + 1) + nx]) { G.attributes.position.setY(v, pos[v * 3 + 1] - 1.2); G.attributes.normal.setXYZ(v, 0, 1, 0); } /* Rand als Schürze nach unten, damit keine Lücke bleibt */ return G;
  }, nets = [];
  if (S.real) {
    const [n, a, b, c, d] = S.mesh, [fx, fz] = S.fein, R = 256, inn = (x, z, m) => Math.max(Math.abs(x - fx), Math.abs(z - fz)) < R - m, deep = (p, a, b) => Math.max(p[a * 3 + 1], p[a * 3 + 4], p[b * 3 + 1], p[b * 3 + 4]) < -5;
    nets.push(net(n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, x = a * u + b * u ** 5, z = c * v + d * v ** 5; return [x, z, inn(x, z, 4) ? -0.35 : 0]; }, (p, a, b) => deep(p, a, b) || [a, a + 1, b, b + 1].every(k => inn(p[k * 3], p[k * 3 + 2], 4))));
    nets.push(net(258, 258, (i, j) => [i, j].map((q, o) => S.fein[o] + (Math.min(256, Math.max(0, q - 1)) / 128 - 1) * R), deep, true)); // Startplatz alle 2 m
  } else nets.push(net(80, 90, (i, j) => { const u = i / 80 * 2 - 1, s = u < 0 ? -1 : 1; return [s * (7.4 + 330 * Math.abs(u) ** 2), -240 + j / 90 * 480]; }, (p, a, b, i) => i === 39));
  const tree = { uTs: { value: null }, uTb: { value: new THREE.Vector4(S.bounds[0], S.bounds[1], 1 / S.bounds[2], 1 / S.bounds[3]) } }, gm = ground(key, tree);
  nets.forEach(n => g.add(new THREE.Mesh(n, gm)));

  hill = (x, z) => S.h(x, z); if (S.real) { S.gm = gm; S.deco(g, S); g.userData.live = []; g.traverse(o => { if (o.userData.spin || o.userData.float || o.userData.weht) g.userData.live.push(o); }); g.userData.live.forEach(bake); }
  else {
    // Ufermauern aus Quadern, darauf Abdecksteine mit Fugen
    const [st, sr] = mauerwerk(true), fuge = canvas(128, 16, (c, W, H) => { c.fillStyle = '#a69f8f'; c.fillRect(0, 0, W, H); for (let i = 0; i < 300; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.08)'; c.fillRect(i * 37 % W, i * 11 % H, 2, 2); } c.fillStyle = '#5d584e'; c.fillRect(0, 0, 2, H); }); st.repeat.set(80, 1); sr.repeat.set(80, 1); fuge.wrapS = THREE.RepeatWrapping; fuge.repeat.set(320, 1);
    const wm = new THREE.MeshStandardMaterial({ map: st, bumpMap: sr, bumpScale: 2.2, roughness: 0.93 }), dm = new THREE.MeshStandardMaterial({ map: fuge, roughness: 0.85 });
    for (const s of [-1, 1]) { const w = mesh(new THREE.BoxGeometry(480, 3.4, 0.7), wm, s * 7.7, -0.15, 0), d = mesh(new THREE.BoxGeometry(480, 0.2, 1.1), dm, s * 7.7, 1.62, 0); w.rotation.y = d.rotation.y = Math.PI / 2; g.add(w, d); }
    g.add(trees('laub', 10, 13, 420, () => { const x = (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * rnd() * 190), z = (rnd() * 2 - 1) * 220; return [x, S.h(x, z), z]; }, 0.22), scatter(grassTex(), 0.9, 0.42, 3800, () => { const x = (rnd() < 0.5 ? -1 : 1) * (8.6 + rnd() * rnd() * 22), z = (rnd() * 2 - 1) * 60; return Math.abs(Math.abs(x) - 14.3) > 1.7 && [x, S.h(x, z), z]; }, 0.05));
    // Steinbrücke
    const [bt, br] = mauerwerk(false); bt.repeat.set(1 / 6, 1 / 3); br.repeat.set(1 / 6, 1 / 3); const bs = new THREE.Shape(); bs.moveTo(-22, 0.8); bs.lineTo(-22, 6.6); bs.lineTo(22, 6.6); bs.lineTo(22, 0.8); bs.lineTo(8, 0.8); bs.absellipse(0, 0.8, 8, 4.4, 0, Math.PI, false, 0); const b = mesh(new THREE.ExtrudeGeometry(bs, { depth: 7, bevelEnabled: false, curveSegments: 24 }), new THREE.MeshStandardMaterial({ map: bt, bumpMap: br, bumpScale: 2.2, roughness: 0.95 }), 0, -3.2, 26); b.scale.y = 1.12; g.add(b);
    // Bogensteine: ein Kranz aus Keilen fasst den Bogen ein, der Schlussstein im Scheitel steht vor
    { const N = 19, P = [], C = [], e = (t, o) => [Math.cos(t) * (8 + o), 0.8 + Math.sin(t) * (4.4 + o)], q = (a, b, c, d) => P.push(...a, ...c, ...b, ...a, ...d, ...c);
      for (let i = 0; i < N; i++) { const mitte = i === N >> 1, t0 = i / N * Math.PI + 0.006, t1 = (i + 1) / N * Math.PI - 0.006, o = mitte ? 1.0 : 0.72, v = mitte ? 0.24 : 0.12, k = 0.60 + 0.12 * ((i * 7) % 5) / 4, n = P.length;
        const [a, b, c, d] = [e(t0, -0.06), e(t1, -0.06), e(t1, o), e(t0, o)], f = p => [...p, -v], h = p => [...p, 7 + v]; q(f(a), f(d), f(c), f(b)); q(h(a), h(b), h(c), h(d)); q(f(d), h(d), h(c), f(c)); q(f(b), h(b), h(a), f(a)); q(f(a), h(a), h(d), f(d)); q(f(c), h(c), h(b), f(b));
        for (let j = n; j < P.length; j += 3) C.push(k, k * 0.97, k * 0.89); }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); bg.computeVertexNormals(); const r = mesh(bg, mat(0xc9c2b2, 0.9, { vertexColors: true }), 0, -3.2, 26); r.scale.y = 1.12; g.add(r); }
    for (const z of [26, 32.6]) g.add(mesh(new THREE.BoxGeometry(44, 1, 0.4), mat(0xb0a896), 0, 4.6, z + 0.2), mesh(new THREE.BoxGeometry(44.4, 0.24, 0.62), mat(0xa39c8c), 0, 3.98, z + 0.2)); // Brüstung und Gesims
  }
  { const f = g.userData.feet || [], b = new Blobs(f.length || 1); for (const [x, z, r, h, k] of f) if (S.h(x, z) > 0.1) b.add(S, x, z, r, h, k); g.add(b.done()); }
  bake(g); tree.uTs.value = shadeMap(S.bounds);
  // Höhenkarte des Grunds für Wasser und Physik
  const D = 512, dd = new Float32Array(D * D), hf = new Uint16Array(D * D), b = S.bounds; for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const k = j * D + i; dd[k] = key === 'fluss' ? -1.6 : Math.max(-12, Math.min(30, S.h(b[0] + (i + 0.5) / D * b[2], b[1] + (j + 0.5) / D * b[3]))); hf[k] = THREE.DataUtils.toHalfFloat(dd[k]); }
  const dt = new THREE.DataTexture(hf, D, D, THREE.RedFormat, THREE.HalfFloatType); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true; g.userData.tex = dt; g.userData.map = { d: dd, n: D, b }; return g;
}
