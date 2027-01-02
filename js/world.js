// Himmel, Wasser, Landschaft
import * as THREE from 'three';
import { REAL, foot } from './spots.js';
import { Blobs } from './life.js';
import { lamps } from './houses.js';
import { tageslicht, BEGINN } from './tageslauf.js';
import { wetterlicht, ANFANG } from './wetter.js';
import { shadeMap, marks } from './trees.js';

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
  constructor(renderer, scene, kante = 1792) {
    this.r = renderer; this.scene = scene; this.kw = kante;
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, depthBuffer: false };
    this.hemi = new THREE.WebGLRenderTarget(kante, kante, { ...opt, wrapS: THREE.ClampToEdgeWrapping }); this.eq = new THREE.WebGLRenderTarget(kante > 1200 ? 512 : 256, kante > 1200 ? 256 : 128, opt);
    this.eq.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.u = { uSky: { value: this.hemi.texture }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() } };
    this.bake = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { zen: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sun: this.u.uSun, glow: { value: 0 }, cover: { value: 0 }, full: { value: 0 }, cu: { value: 0 }, hell: { value: 1 }, schritte: { value: 38 }, turb: { value: 2.2 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */`varying vec2 v; uniform vec3 zen,hor,sunC,sun; uniform float glow,cover,full,cu,hell,schritte,turb;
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
        float mu=dot(d,sun), sd=max(mu,0.), phaseR=.75*(1.+mu*mu), gM=.76, phaseM=1.5*((1.-gM*gM)/pow(max(1.+gM*gM-2.*gM*mu,.02),1.5));
        float zenA=acos(clamp(y,0.,1.)), opt=1./(y+.15*pow(max(93.885-degrees(zenA),1.),-1.253)); /* optische Weglänge nach Preetham */
        float sunA=acos(clamp(sun.y,-1.,1.)), optS=1./(max(sun.y,0.)+.15*pow(max(93.885-degrees(sunA),1.),-1.253));
        vec3 betaR=vec3(.0058,.0135,.0331), betaM=vec3(.004)*turb; /* Rayleigh und Mie */
        vec3 ext=exp(-(betaR*opt*8.4+betaM*opt*1.8)), extS=exp(-(betaR*optS*8.4+betaM*optS*1.8));
        vec3 insc=(betaR*phaseR+betaM*phaseM)*opt*1.15; /* Einfachstreuung entlang des Blicks */
        vec3 c=insc*extS*vec3(1.35,1.22,1.12)+zen*ext*.55;
        c+=sunC*extS*phaseM*.045*glow*smoothstep(-.05,.08,sun.y);
        float horiz=exp(-y*6.4); c=mix(c, mix(hor, sunC, .22*glow)* (0.55+0.7*extS.r), horiz*.92); /* Horizontglut, wenn die Sonne tief steht */
        float limb=smoothstep(.9993,.99996,mu); c+=sunC*extS*limb*(18.+8.*pow(sd,2.))*smoothstep(-.02,.01,sun.y); /* Sonnenscheibe mit Randabdunklung über den Hof */
        c+=sunC*pow(sd,1800.)*4.*extS*smoothstep(-.01,.02,sun.y);
        vec2 p=d.xz/(y+.13)*.95; vec2 w=vec2(fb(p*.7+4.),fb(p*.7+9.)); float q=fb(p+w*1.1);
        float den=smoothstep(cover,cover+.26,q)*smoothstep(.01,.16,y);
        float q2=fb(p+w*1.1+normalize(sun.xz+1e-3)*.16); float lit=clamp(.62+(q-q2)*3.4,0.,1.);
        vec3 cl=mix(mix(zen,hor,.55)*.75,mix(vec3(1.02),sunC,.45)*1.12,lit); cl+=sunC*pow(sd,10.)*.5*(1.-den)*glow;
        c=mix(c,mix(cl,hor,exp(-y*7.)*.75),den*.92);
        if(cu>0.&&y>.02){ // Schicht zwischen 1 und 1,3 Einheiten Höhe, von vorn nach hinten durchlaufen, mit zwei Blicken zur Sonne
          float T=1.,h0=1./(y+.025); vec3 L=vec3(0.); vec2 dir=d.xz*h0; vec3 lo=mix(mix(zen,hor,.7),vec3(dot(hor,vec3(.33))),.45), hi=mix(vec3(1.),sunC,.6)*1.62*hell; vec3 sl=vec3(normalize(sun.xz+1e-3)*max(length(sun.xz),.35),max(sun.y,.18)); float jit=h(gl_FragCoord.xy*.137)*.8, dk=1.; if(hell<1.){ vec2 q=dir*.8+17.; dk=n(q*.8+5.)*.55+n(q*2.3+n(q*1.7)*1.5)*.3+n(q*5.7)*.15; dk=mix(1.,mix(1.32,.50,smoothstep(.22,.72,dk)),smoothstep(1.,.8,hell)); /* zieht es zu, kommt das Muster allmählich */ } /* geschlossene Decke: dicke Stellen sind von unten dunkel */
          int nS=int(schritte); for(int i=0;i<48;i++){ if(i>=nS) break; float k=(float(i)+jit)/float(nS); vec2 q=dir*(1.+.3*k)*.8+17.; float s=cum(q,k,schritte>20.); if(s>0.){ float o=1.-exp(-s*mix(6.4,2.4,smoothstep(.12,.6,y))), a1=max(cum(q+sl.xy*.045,k+sl.z*.15,schritte>20.),0.), a2=max(cum(q+sl.xy*.13,k+sl.z*.42,false),0.), li=exp(-2.4*a1-1.6*a2);
            vec3 cc=lo*dk*(.55+.62*k+.28*exp(-s*5.))+hi*li*(.30+.70*k)*(1.-.38*exp(-s*9.)); cc+=sunC*extS*pow(sd,10.)*.7*exp(-s*5.); L+=T*o*cc; T*=1.-o; } if(T<.02) break; }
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
        float a=max(s,0.), fr=texture2D(uSky,kup(uSun)).a; float mu=clamp(s,0.,1.), limb=.42+.58*sqrt(max(0.,1.-pow(1.-smoothstep(.9994,.99998,s),2.)));
        c+=(.004+.996*fr*fr)*uSunC*step(.5,uSunC.r)*(smoothstep(.99988,.99997,s)*26.*limb+pow(a,7000.)*2.4+pow(a,420.)*.62+pow(a,48.)*.18)*smoothstep(-.02,.0,n.y); /* Sonnenscheibe, Rand dunkler, Hof */ c=mix(c,c*vec3(1.05,.97,.90),smoothstep(.18,.0,n.y)*.42); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 10, bottom: -6, near: 1, far: 70 }); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.015; this.sun.shadow.radius = 2.2;
    this.fern = new THREE.DirectionalLight(0xffffff, 0.0); this.fern.castShadow = false; this.fern.shadow.mapSize.set(1024, 1024);
    Object.assign(this.fern.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 180 }); this.fern.shadow.bias = -0.0004; this.fern.shadow.normalBias = 0.03; this.fern.shadow.radius = 3.5;
    scene.add(this.sun, this.sun.target, this.fern, this.fern.target);
    this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.fill); // Streulicht: oben vom Himmel, unten vom Wasser zurückgeworfen
    this.pm = new THREE.PMREMGenerator(renderer); this.uhr = BEGINN; this.wuhr = ANFANG;
    // Blätter und Gras blenden ihre Kanten über die Deckkraft weich. Die darf nicht im fertigen Bild stehen bleiben, sonst scheint die Seite dahinter durch und ferne Bäume bekommen dunkle Punkte
    const gl = renderer.getContext(); scene.onAfterRender = () => { if (renderer.getRenderTarget()) return; gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); };
  }
  // sonne: eigener Sonnenlauf eines Reviers als [mittags, Aufgang, Untergang] im Winkel der Karte. Auf der Südhalbkugel steht sie im Norden
  stand(L) { const s = this.sonne, l = (a, b, c, d) => c + (d - c) * (L.az - a) / (b - a); if (!s) return L.az; if (L === this.lt) return L.az > -2.2 ? l(1.1, -2.2, s[1], s[2]) : l(-2.2, 1.1 - 2 * Math.PI, s[2], s[1] - 2 * Math.PI); return L.el < 0.2 ? s[2] : L.az - 0.9 + s[0]; }
  set(name, storm = 0, sonne = null) {
    this.sonne = sonne; const key = `${name} ${storm.toFixed(2)} ${sonne}`; if (key === this.key) return; this.key = key; // gleicher Himmel, nichts neu zu malen
    this.storm = storm; const D = LIGHTS[name]; if (D.dyn) { this.wx = D.dyn === 'wetter'; this.lauf = this.wx ? this.lw ||= {} : this.lt ||= {}; } this.L = D.dyn ? this.rechne() : D; this.farben(); this.malen(); this.umgebung();
  }
  // Licht, das sich während der Fahrt ändert: Tageslauf nach der Uhr, wechselhaftes Wetter nach seiner eigenen (wuhr)
  rechne() { return this.wx ? wetterlicht(this.wuhr, LIGHTS, this.lauf) : tageslicht(this.uhr, this.lauf);
  }
  // Farben und Lichter aus this.L
  farben() {
    const L = this.L, b = this.bake.uniforms, storm = this.storm;
    const az = this.stand(L); this.u.uSun.value.set(Math.cos(L.el) * Math.cos(az), Math.sin(L.el), Math.cos(L.el) * Math.sin(az));
    this.u.uSunC.value.setRGB(...L.sun).multiplyScalar(L.si / 3.6);
    b.zen.value.set(...L.zen); b.hor.value.set(...L.hor); b.sunC.value.set(...L.sun); b.glow.value = L.glow; b.hell.value = L.hell || 1; b.cu.value = L.cu ? L.cu + 0.05 * storm : 0; b.cover.value = L.cu ? 0.72 : L.cover - 0.13 * storm; lamps(L.el < 0.2 ? 1.5 * ss(0.2, 0.14, L.el) : L.si < 1.2 ? 0.5 : 0); landU.uSd.value.copy(this.u.uSun.value); { const k = L === this.lauf ? ss(0.5, 3.2, L.si) : L.si < 2 ? 0 : 1; landU.uSs.value = 0.15 + 0.4 * k; landU.uCs.value = 0.12 + (0.38 + 0.15 * storm) * k; }
    const F = L.hor; this.scene.environmentIntensity = L.env; this.fill.color.setRGB(...F); this.fill.groundColor.setRGB(F[0] * 0.42, F[1] * 0.55, F[2] * 0.52); this.fill.intensity = 0.24 + 0.1 * L.si;
    { const el = Math.max(L.el, -0.02), am = 1 / Math.max(0.08, Math.sin(Math.max(el, 0.02))), warm = Math.min(1, (am - 1) / 8); const tr = Math.exp(-0.18 * am); this.sun.color.setRGB(L.sun[0] * (0.72 + 0.28 * tr), L.sun[1] * (0.55 + 0.45 * tr) * (1 - 0.08 * warm), L.sun[2] * (0.35 + 0.65 * tr) * (1 - 0.22 * warm)); this.u.uSunC.value.copy(this.sun.color).multiplyScalar(0.85 + 0.15 * tr); }
    this.sun.intensity = L.si * (0.72 + 0.28 * Math.max(0, Math.sin(Math.max(L.el, 0)))); this.fern.color.copy(this.sun.color); this.r.toneMappingExposure = L.exp * 1.04;
    const f = this.scene.fog ||= new THREE.FogExp2(0, 0); f.color.setRGB(F[0] * 0.98, F[1] * 1.0, Math.min(1.05, F[2] * 1.06)); f.density = (L.fog || 0.00028) * (1.15 + 0.35 * Math.max(0, 0.25 - L.el));
  }
  // Himmel in Streifen malen, damit kein einzelner Auftrag die Grafikkarte am Handy zu lange belegt. von, bis: Streifen, n: so viele sind es
  malen(von = 0, bis = 4, n = 4) {
    const R = this.r, tm = R.toneMapping, k = this.kw, h = k / n; R.toneMapping = THREE.NoToneMapping; this.bake.uniforms.full.value = 0; this.hemi.scissorTest = true;
    for (let i = von; i < bis; i++) { this.hemi.scissor.set(0, i * h, k, h); R.setRenderTarget(this.hemi); R.render(this.qs, this.cam); } R.setRenderTarget(null); R.toneMapping = tm;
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
  follow(p, cam) { this.dome.position.copy(cam); this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(this.u.uSun.value, 30); this.fern.target.position.copy(p); this.fern.position.copy(p).addScaledVector(this.u.uSun.value, 70); }
}

// ---------- Landschaften ----------
export const SPOTS = {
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
export function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), M = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), sets = new Map(), gone = [], live = o => { for (; o && o !== g; o = o.parent) if (o.userData.spin || o.userData.float || o.userData.weht || o.userData.gier) return true; return false; };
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
  const F = S.bilder(), body =
    /* Farbe aus drei Luftbildern (Umland, Nahbereich, Startplatz), das Korn dazu rechnet der Shader: Gras, wo es grün ist, sonst Sand und Kies */
    `vec3 ph=foto(vW.xz)*${(S.licht || 1).toFixed(2)}; ph/=1.+.22*dot(ph,ph); ph=mix(ph,vec3(.64,.56,.42),.55*smoothstep(.25,.55,ph.b)); /* überstrahlter Sand bekommt wieder Farbe */ float a=n1.r+n2.r*.6-.8, gv=smoothstep(.0,.13,(ph.g-ph.r)/(ph.g+ph.r+.002)), sl=1.-wn.y;
      float rip=sin(dot(vW.xz,vec2(.8,3.1))*2.2+n4.r*9.+n3.r*14.)*.5+.5; vec3 sa=ph*(.80+.36*n4.g+.10*(rip-.5)*near*${S.alp ? '0.' : '1.'})*(.9+.2*n3.r), ge=ph*(.52+.86*n4.g)*(.78+.44*n3.g)*mix(vec3(1.),vec3(1.06,1.,.86),n2.r); vec3 c=mix(sa,ge,gv);
      ${S.alp ? 'c*=mix(1.,.72+.56*n4.r,smoothstep(.25,.5,sl)*(1.-gv));' : ''}
      float wt=smoothstep(uSw+.13,uSw-.05,vW.y+a*.08); c*=mix(vec3(1.),vec3(.56,.54,.52),wt); ${S.alp ? '' : 'float kel=smoothstep(.07,.0,abs(vW.y-uSw-.42-a*.3))*smoothstep(.5,.62,n4.r); c=mix(c,vec3(.07,.06,.035),kel*.6*(1.-gv));'}
      bump=mix(.5,.9,gv)*(1.-.8*wt)+smoothstep(.2,.5,sl)*.5; rgh=mix(.95,.25,wt);`;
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
  {
    const [n, a, b, c, d] = S.mesh, [fx, fz] = S.fein, [mx, mz] = S.versatz || [0, 0], R = 256, inn = (x, z, m) => Math.max(Math.abs(x - fx), Math.abs(z - fz)) < R - m, deep = (p, a, b) => Math.max(p[a * 3 + 1], p[a * 3 + 4], p[b * 3 + 1], p[b * 3 + 4]) < -5;
    nets.push(net(n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, x = mx + a * u + b * u ** 5, z = mz + c * v + d * v ** 5; return [x, z, inn(x, z, 4) ? -0.35 : 0]; }, (p, a, b) => deep(p, a, b) || [a, a + 1, b, b + 1].every(k => inn(p[k * 3], p[k * 3 + 2], 4))));
    nets.push(net(258, 258, (i, j) => [i, j].map((q, o) => S.fein[o] + (Math.min(256, Math.max(0, q - 1)) / 128 - 1) * R), deep, true)); // Startplatz alle 2 m
  }
  const tree = { uTs: { value: null }, uTb: { value: new THREE.Vector4(S.bounds[0], S.bounds[1], 1 / S.bounds[2], 1 / S.bounds[3]) } }, gm = ground(key, tree);
  nets.forEach(n => g.add(new THREE.Mesh(n, gm)));

  hill = (x, z) => S.h(x, z); S.gm = gm; S.deco(g, S); g.userData.live = []; g.traverse(o => { if (o.userData.spin || o.userData.float || o.userData.weht || o.userData.gier) g.userData.live.push(o); }); g.userData.live.forEach(bake);
  { const f = g.userData.feet || [], b = new Blobs(f.length || 1); for (const [x, z, r, h, k] of f) if (S.h(x, z) > 0.1) b.add(S, x, z, r, h, k); g.add(b.done()); }
  bake(g); tree.uTs.value = shadeMap(S.bounds);
  // Höhenkarte des Grunds für Wasser und Physik
  const D = 512, dd = new Float32Array(D * D), hf = new Uint16Array(D * D), b = S.bounds; for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) { const k = j * D + i; dd[k] = Math.max(-12, Math.min(30, S.h(b[0] + (i + 0.5) / D * b[2], b[1] + (j + 0.5) / D * b[3]))); hf[k] = THREE.DataUtils.toHalfFloat(dd[k]); }
  const dt = new THREE.DataTexture(hf, D, D, THREE.RedFormat, THREE.HalfFloatType); dt.magFilter = dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true; g.userData.tex = dt; g.userData.map = { d: dd, n: D, b }; return g;
}
