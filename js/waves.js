// Wellenmodell: dieselbe Formel läuft hier (Physik) und im Wasser-Shader (Bild).
import * as THREE from 'three';
const TAU = Math.PI * 2, G = 9.81, SHARP = 1.6, MEAN = 0.32;
const fract = x => x - Math.floor(x);
const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
export const N = 9;
// Seegang je Windstärke (Knoten): signifikante Höhe in m, Länge der Hauptwelle in m
export const SEA = { meer: { 12: [0.42, 13], 18: [0.95, 23], 25: [1.75, 37], 33: [2.7, 54] }, see: { 12: [0.1, 3.6], 18: [0.25, 6.2], 25: [0.5, 10], 33: [0.85, 15] } };
// Umrechnung: eine Teilwelle mit Höhe 1 hat eine Streuung von 0,36, Hs ist das Vierfache der Streuung
const NORM = 1 / (4 * 0.36 * 0.8);
const RATIO = [1.15, 0.8, 0.56, 0.38, 0.25, 0.165, 0.108, 0.07, 0.046], WEIGHT = [0.75, 1, 0.95, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6];

export class Waves {
  constructor() {
    this.t = 0; this.ts = 0; this.comp = [];
    this.u = {
      uW: { value: Array.from({ length: N }, () => new THREE.Vector4()) },   // dx, dz, k, amp
      uP: { value: new Float32Array(N) },                                     // Phase
      uS: { value: new THREE.Vector4() },                                     // Höhe, Tempo, Abstand, Brechzone z
      uS2: { value: new THREE.Vector4() },                                    // Peel-Tempo, Front, Rücken, Modus
      uTs: { value: 0 }, uHs: { value: 1 }, uGu: { value: new THREE.Vector4(1, 0, 0, 1) },
    };
  }
  // Windsee aus Höhe und Länge: kurze Wellen reiten auf langen, Steilheit nimmt zum kurzen Ende leicht ab
  setSea([Hs, Lp], ang, k = 1) {
    const lens = RATIO.map(r => r * Lp), a = RATIO.map((r, i) => (lens[i] < 1.3 ? 0 : WEIGHT[i] * r ** 1.12)), n = Math.sqrt(a.reduce((s, v) => s + v * v, 0));
    this.setChop(lens, a.map(v => v / n * Hs * k * NORM), ang); this.u.uHs.value = Math.max(0.05, Hs * k);
  }
  setWind(dx, dz, speed, amt) { this.g = { dx, dz, speed, amt }; }
  // Böenfeld, zieht mit dem Wind übers Wasser (0 bis 1)
  gust(x, z) {
    const u = this.u.uGu.value, a = u.x * x + u.y * z - u.z, b = -u.y * x + u.x * z, s = Math.sin(a * 0.023 + 1.7 * Math.sin(b * 0.019)) * 0.55 + Math.sin(a * 0.041 - b * 0.027 + 2.1) * 0.45;
    return sstep(0.1, 0.8, s);
  }
  env(x, z) { return 0.86 + 0.3 * Math.sin(x * 0.021 + z * 0.013 - this.ts * 0.09) * Math.sin(z * 0.024 - x * 0.011 + this.ts * 0.07); }
  // lens: Wellenlängen, amp: Skala, dir: Windrichtung (Winkel)
  setChop(lens, amps, ang) {
    const spread = [0.12, -0.22, 0.4, -0.5, 0.68, -0.85, 0.2, 1.05, -1.2];
    this.comp = lens.map((L, i) => {
      const a = ang + spread[i], k = TAU / L;
      return { dx: Math.cos(a), dz: Math.sin(a), k, a: amps[i], w: Math.sqrt(G * k), p: i * 1.7, ph: (Math.sqrt(G * k) * this.t + i * 1.7) % TAU };
    });
    this.comp.forEach((c, i) => this.u.uW.value[i].set(c.dx, c.dz, c.k, c.a));
  }
  setSwell({ H, c, L, bz, vp, wf, wb, mode }) {
    this.s = { H, c, L, bz, vp, wf, wb, mode };
    this.u.uS.value.set(H, c, L, bz); this.u.uS2.value.set(vp, wf, wb, mode);
  }
  tick(dt) {
    this.t += dt; this.ts += dt; this.u.uTs.value = this.ts; if (this.g) this.u.uGu.value.set(this.g.dx, this.g.dz, this.t * this.g.speed * 0.8, this.g.amt);
    this.comp.forEach((c, i) => { c.ph = (c.w * this.t + c.p) % TAU; this.u.uP.value[i] = c.ph; });
  }
  chop(x, z) {
    let h = 0;
    for (const c of this.comp) h += c.a * (Math.exp(SHARP * (Math.sin(c.k * (c.dx * x + c.dz * z) - c.ph) - 1)) - MEAN);
    return h * this.env(x, z);
  }
  // Brandungswelle an Position x,z: Höhe h, Abstand vor dem Kamm d, Schaum f
  swell(x, z, o = {}) {
    const S = this.s; o.h = 0; o.f = 0; o.d = 99; o.H = 0; o.xp = -999; o.zc = 0;
    if (S.mode < 0.5) return o;
    if (S.mode > 1.5) {
      const d = z, p = d > 0 ? Math.exp(-((d / S.wf) ** 2)) : Math.exp(-((d / S.wb) ** 2));
      o.h = S.H * p - S.H * 0.35 * Math.exp(-(((d + 5.2) / 2) ** 2)); o.d = d; o.H = S.H;
      o.f = sstep(-1.6, -4, d) * sstep(-34, -8, d); return o;
    }
    const s = z - S.c * this.ts, n = Math.floor(s / S.L + 0.5), d = s - n * S.L, zc = S.c * this.ts + n * S.L;
    const r = fract(n * 0.6180339), tb = (zc - S.bz) / S.c, xp = (r - 0.5) * 40 + S.vp * tb, dx = x - xp;
    const shoal = 0.3 + 0.7 * sstep(S.bz - 170, S.bz + 10, zc), fade = 1 - sstep(-75, -8, zc), on = sstep(0, 3, tb);
    const br = on * (1 - sstep(-7, 5, dx)), near = on * Math.exp(-((dx / 16) ** 2));
    const H = S.H * (0.85 + 0.3 * r) * shoal * fade * mix(1, 0.5, br);
    const wf = mix(S.wf * mix(1.5, 1, near), S.wf * 0.75, br), p = d > 0 ? Math.exp(-((d / wf) ** 2)) : Math.exp(-((d / S.wb) ** 2));
    o.h = H * p - H * 0.13 * Math.exp(-(((d - 2.3 * S.wf) / (1.3 * S.wf)) ** 2));
    o.d = d; o.H = H; o.xp = xp; o.zc = zc; o.n = n;
    o.f = br * sstep(wf * 2, wf * 0.6, d) * (d > 0 ? 1 : Math.exp(d / 9)) * fade;
    return o;
  }
  height(x, z) { return this.chop(x, z) + this.swell(x, z, tmp).h; }
}
const tmp = {};

export const WAVE_GLSL = /* glsl */`
uniform vec4 uW[${N}]; uniform float uP[${N}]; uniform vec4 uS, uS2; uniform float uTs; uniform vec4 uGu;
float gust(vec2 p){ float a=dot(p,uGu.xy)-uGu.z, b=dot(p,vec2(-uGu.y,uGu.x));
  return smoothstep(.1,.8,sin(a*.023+1.7*sin(b*.019))*.55+sin(a*.041-b*.027+2.1)*.45); }
// x: Höhe, y: Schaum, z: Vorwurf der Lippe, w: Nähe zur Brechkante
vec4 swell(vec2 p){
  if(uS2.w<.5) return vec4(0.);
  if(uS2.w>1.5){ float d=p.y; float q=d>0.?exp(-d*d/(uS2.y*uS2.y)):exp(-d*d/(uS2.z*uS2.z));
    float e=(d+5.2)/2.; return vec4(uS.x*q-uS.x*.35*exp(-e*e), smoothstep(-1.6,-4.,d)*smoothstep(-34.,-8.,d),0.,0.); }
  float s=p.y-uS.y*uTs, n=floor(s/uS.z+.5), d=s-n*uS.z, zc=uS.y*uTs+n*uS.z;
  float r=fract(n*.6180339), tb=(zc-uS.w)/uS.y, dx=p.x-((r-.5)*40.+uS2.x*tb);
  float shoal=.3+.7*smoothstep(uS.w-170.,uS.w+10.,zc), fade=1.-smoothstep(-75.,-8.,zc), on=smoothstep(0.,3.,tb);
  float br=on*(1.-smoothstep(-7.,5.,dx)), near=on*exp(-dx*dx/256.);
  float H=uS.x*(.85+.3*r)*shoal*fade*mix(1.,.5,br);
  float wf=mix(uS2.y*mix(1.5,1.,near),uS2.y*.75,br), q=d>0.?exp(-d*d/(wf*wf)):exp(-d*d/(uS2.z*uS2.z));
  float e=(d-2.3*uS2.y)/(1.3*uS2.y);
  float lip=on*smoothstep(-9.,-1.,dx)*smoothstep(13.,2.,dx)*smoothstep(1.,2.,H);
  float f=br*smoothstep(wf*2.,wf*.6,d)*(d>0.?1.:exp(d/9.))*fade;
  f=max(f, lip*smoothstep(.9,1.,q)*.9);
  return vec4(H*q-H*.13*exp(-e*e), f, lip*H*pow(q,5.)*1.15, near*q*step(1.,H));
}
vec3 chop(vec2 p,float dist){ // Höhe, dh/dx, dh/dz
  vec3 o=vec3(0.);
  for(int i=0;i<${N};i++){ vec4 w=uW[i]; float a=w.w*exp(-dist*w.z*.012);
    float th=w.z*dot(w.xy,p)-uP[i], e=exp(${SHARP}*(sin(th)-1.));
    o.x+=a*(e-${MEAN}); o.yz+=a*${SHARP}*cos(th)*e*w.z*w.xy; }
  return o*(.86+.3*sin(p.x*.021+p.y*.013-uTs*.09)*sin(p.y*.024-p.x*.011+uTs*.07));
}`;
