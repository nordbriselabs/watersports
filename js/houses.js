// Häuser aus Metern statt aus Bildern: Wand, Fenster, Türen und Dachziegel rechnet der Shader aus der Lage auf der Fläche
import * as THREE from 'three';
import { rnd } from './world.js';

const lampU = { uLamp: { value: 0 } }; export const lamps = v => { lampU.uLamp.value = v; }; // abends brennt in manchen Fenstern Licht
const GLSL = /* glsl */`varying vec2 vQ; flat varying vec4 vF; uniform float uLamp; float gls;
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float bx(vec2 p,vec2 c,vec2 r){ vec2 d=abs(p-c)-r; float e=max(d.x,d.y); return clamp(.5-e/max(fwidth(e),1e-4),0.,1.); }
vec3 facade(vec3 c,out vec3 glow){ glow=vec3(0.); gls=0.; vec2 q=vQ; float ty=vF.x,L=vF.y,H=vF.z,sd=(floor(vF.w*64.)+.5)/64.,fw=length(fwidth(q));
  if(ty>2.5){ /* Dach: Reihen von Ziegeln, Moos, First */ float rw=.34,r=q.y/rw,row=floor(r),cx=q.x/.26+.5*mod(row,2.),k=h1(vec2(floor(cx),row)),d=1.-smoothstep(.12,.4,fw);
    c*=mix(1.,(.72+.5*k)*(1.-.45*smoothstep(.72,1.,fract(r)))*(1.-.25*smoothstep(.8,1.,abs(fract(cx)*2.-1.))),d)*(.82+.36*n1(q*.55+sd*9.)); return mix(c,vec3(.10,.12,.05),.35*smoothstep(.62,.85,n1(q*.9+sd*31.))); }
  if(sd<0.){ /* Klinker */ c=mix(c,vec3(dot(c,vec3(.34)))*vec3(1.35,.95,.78),.55); float r=q.y/.075,row=floor(r),b=q.x/.24+.5*mod(row,2.),d=1.-smoothstep(.02,.09,fw); c*=.8+.4*mix(.5,h1(vec2(floor(b),row)),d); c=mix(c,vec3(.32,.30,.27),d*.7*max(step(.84,fract(r)),step(.94,fract(b)))); }
  else c*=.9+.16*n1(q*3.)+.05*n1(q*19.);
  c*=1.-.3*smoothstep(.5,0.,q.y)*(.5+n1(q*vec2(4.,1.5))); /* Spritzwasser unten */ c*=1.-.28*smoothstep(.55,0.,H-q.y); /* Schatten des Dachs */
  if(ty<.5) return c; float n=max(1.,floor(L/2.5)),bw=L/n,i=floor(q.x/bw),fl=floor((q.y-.25)/2.75); vec2 p=vec2(q.x-(i+.5)*bw,q.y-.25-fl*2.75); if(fl*2.75+2.45>H||q.y<.25) return c;
  float id=h1(vec2(i+abs(sd)*57.,fl*7.+floor(vF.y*3.+.5))); if(id<.13) return c; bool door=fl<.5&&id>.86; vec2 ce=door?vec2(0.,1.02):vec2(0.,1.5),hr=door?vec2(.5,1.06):vec2(.52,.66);
  if(!door&&abs(sd)>.62){ /* Läden */ float s=bx(vec2(abs(p.x),p.y),vec2(hr.x+.3,ce.y),vec2(.25,hr.y)); c=mix(c,mix(vec3(.05,.11,.06),vec3(.16,.08,.04),step(.8,abs(sd)))*(.75+.35*step(.5,fract(p.y*9.))),s); }
  c=mix(c,vec3(.62,.60,.55),bx(p,ce,hr+.09)*(door?.6:1.)); c*=1.-.4*bx(p,ce-vec2(0.,hr.y+.13),vec2(hr.x+.1,.05)); float in1=bx(p,ce,hr);
  if(door){ vec3 dc=mix(vec3(.13,.07,.035),vec3(.06,.12,.15),step(.93,id)); return mix(c,dc*(.8+.4*bx(vec2(abs(p.x),p.y),vec2(.22,1.),vec2(.14,.75))),in1); }
  float bar=max(bx(p,ce,vec2(.028,hr.y)),bx(p,ce+vec2(0.,.22),vec2(hr.x,.022))); vec3 g=mix(vec3(.020,.028,.034),vec3(.075,.095,.115),smoothstep(-.6,.7,p.y-ce.y)); float cur=step(.45,h1(vec2(id,3.)))*bx(vec2(abs(p.x),p.y),vec2(hr.x-.1,ce.y),vec2(.16,hr.y)); g=mix(g,vec3(.34,.32,.28),cur*.8);
  g*=1.-.55*smoothstep(hr.y-.2,hr.y,p.y-ce.y); float on=step(.52,h1(vec2(id,9.))); glow=vec3(1.,.62,.27)*uLamp*on*in1*(1.-bar)*(.55+.5*cur); gls=in1*(1.-bar)*(1.-cur); return mix(c,mix(g,vec3(.6,.58,.53),bar),in1); }`;
// inst: Quader mit Maß aus der Instanz (Lauterbourg), sonst Maße in den Eckpunkten. type legt dann Wand oder Dach fest
const build = (inst, type) => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, vertexColors: !inst }); m.userData.att = ['aF', 'aQ'];
  m.customProgramCacheKey = () => `haus-${inst}-${type}`; m.onBeforeCompile = s => { Object.assign(s.uniforms, lampU);
    s.vertexShader = (inst ? '' : 'attribute vec4 aF; attribute vec2 aQ;') + 'varying vec2 vQ; flat varying vec4 vF;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (inst ? `vec3 sc=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2])); float rs=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9,78.2)))*4375.5);
      ${type > 2 ? 'float up=abs(normal.z)>.7?0.:3.; vQ=vec2(position.z*sc.z,position.y*length(vec2(sc.x*.56,sc.y))); vF=vec4(up,9.,99.,rs);' : 'vec2 a=abs(normal.x)>.5?vec2(position.z,sc.z):vec2(position.x,sc.x); vQ=vec2((a.x+.5)*a.y,position.y*sc.y); vF=vec4(abs(normal.y)>.5?0.:1.,a.y,sc.y,rs*.95);'}` : 'vQ=aQ; vF=aF;'));
    s.fragmentShader = GLSL + '\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nvec3 glw; diffuseColor.rgb=facade(diffuseColor.rgb,glw);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.08,gls);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=glw;'); }; return m; };
let one; export const facade = () => one ||= build(false, 0), blocks = type => build(true, type);

// Haus mit Satteldach. Ursprung mitten auf dem Boden, First entlang z
export function house(w, d, h, wall, roof, o = {}) {
  const P = [], N = [], C = [], F = [], Q = [], X = [], cw = new THREE.Color(wall), cr = new THREE.Color(roof), sd = 0.05 + rnd() * 0.9, brick = cw.r > cw.b * 3 ? -1 : 1, a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const face = (v, q, t, L, H, c) => { const k = P.length / 3; a.set(...v[1]).sub(b.set(...v[0])); n.set(...v[2]).sub(b).cross(a).negate().normalize(); v.forEach((e, i) => { P.push(...e); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); F.push(t, L, H, t > 2 ? sd : sd * brick); Q.push(...q[i]); }); for (let i = 2; i < v.length; i++) X.push(k, k + i - 1, k + i); };
  const block = (x, z, w, d, h, turn, over = 0.55) => { // Wände, Giebel und zwei Dachflächen mit Überstand
    const T = turn ? (u, y, v) => [x + v, y, z - u] : (u, y, v) => [x + u, y, z + v], W = w / 2, D = d / 2, r = W * (o.steep || 0.92), e = -0.8, q = (L, y0, y1) => [[0, y0], [L, y0], [L, y1], [0, y1]];
    const wt = o.bare ? 0 : 1; face([T(-W, e, D), T(W, e, D), T(W, h, D), T(-W, h, D)], q(w, e, h), wt, w, h + 0.4, cw); face([T(W, e, -D), T(-W, e, -D), T(-W, h, -D), T(W, h, -D)], q(w, e, h), wt, w, h + 0.4, cw); face([T(W, e, D), T(W, e, -D), T(W, h, -D), T(W, h, D)], q(d, e, h), wt, d, h, cw); face([T(-W, e, -D), T(-W, e, D), T(-W, h, D), T(-W, h, -D)], q(d, e, h), wt, d, h, cw);
    const g = o.wood ? new THREE.Color(0x5a4030) : cw; face([T(-W, h, D), T(W, h, D), T(0, h + r, D)], [[0, h], [w, h], [W, h + r]], 0, w, 99, g); face([T(W, h, -D), T(-W, h, -D), T(0, h + r, -D)], [[0, h], [w, h], [W, h + r]], 0, w, 99, g);
    if (r > 2.6) for (const s of [1, -1]) face([T(-0.55 * s, h + 0.1, D * s + 0.02 * s), T(0.55 * s, h + 0.1, D * s + 0.02 * s), T(0.55 * s, h + 1.9, D * s + 0.02 * s), T(-0.55 * s, h + 1.9, D * s + 0.02 * s)], [[0.7, 0.75], [1.8, 0.75], [1.8, 2.55], [0.7, 2.55]], 1, 2.5, 3, g);
    const sl = Math.hypot(W, r), ov = over / sl * W, oy = over / sl * r, y = h - oy, t = 0.17, V = D + over, len = sl + over, sq = [[0, 0], [2 * V, 0], [2 * V, len], [0, len]], dk = cr.clone().multiplyScalar(0.45);
    for (const s of [1, -1]) { const p = [T(s * (W + ov), y + t, s * V), T(s * (W + ov), y + t, -s * V), T(0, h + r + t, -s * V), T(0, h + r + t, s * V)], l = [T(s * (W + ov), y, s * V), T(s * (W + ov), y, -s * V), T(0, h + r, -s * V), T(0, h + r, s * V)]; face(p, sq, 3, 9, 99, cr); face([l[1], l[0], l[3], l[2]], sq, 0, 9, 99, dk); const st = [[0, 5], [1, 5], [1, 5], [0, 5]]; face([l[0], l[1], p[1], p[0]], st, 0, 9, 99, dk); face([l[3], l[0], p[0], p[3]], st, 0, 9, 99, dk); face([l[1], l[2], p[2], p[1]], st, 0, 9, 99, dk); } };
  block(0, 0, w, d, h, false); if (w > 7 && !o.bare && rnd() < 0.45) { const s = rnd() < 0.5 ? 1 : -1, W = w * 0.55; block(s * w * 0.45, (rnd() - 0.5) * d * 0.35, W, w * 0.75, h * 0.94, true); } // manchmal ein Anbau quer zum First
  const cb = (x, y, z, w, h, d, c) => { const v = [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]].map(p => [x + p[0] * w / 2, y + p[1] * h / 2, z + p[2] * d / 2]), st = [[0, 5], [1, 5], [1, 6], [0, 6]]; for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [1, 4, 7, 2], [5, 0, 3, 6], [3, 2, 7, 6]]) face(f.map(i => v[i]), st, 0, 9, 99, c); };
  if (o.bare) for (const s of [1, -1]) for (let i = -1.5; i < 2; i++) cb(s * w / 2, h * 0.55, i * d * 0.2, 0.08, h * 0.5, 0.9, new THREE.Color(0x26303a)); // Kirchenfenster
  if (!o.bare) { const r = w / 2 * (o.steep || 0.92); cb(w * 0.12, h + r + 0.15, d * (rnd() - 0.5) * 0.6, 0.6, 1.9, 0.75, new THREE.Color(0x6b3a2c)); }
  if (o.wood) for (let f = 1; f * 2.75 < h; f++) { const br = new THREE.Color(0x6a4a30); for (const s of [1, -1]) { cb(s * (w / 2 + 0.55), f * 2.75 + 0.1, 0, 1.1, 0.14, d * 0.86, br); cb(s * (w / 2 + 1.06), f * 2.75 + 0.62, 0, 0.07, 0.85, d * 0.86, br); } } // Holzbalkone im Gebirge
  const G = new THREE.BufferGeometry(); for (const [k, v, l] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aF', F, 4], ['aQ', Q, 2]]) G.setAttribute(k, new THREE.Float32BufferAttribute(v, l)); G.setIndex(X); const g = new THREE.Group(); g.add(new THREE.Mesh(G, facade())); return g;
}
