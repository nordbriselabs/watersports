// Gischt: Tropfenfächer und Sprühnebel. Jedes Teilchen ist ein kleines Schild, das sich zur Kamera dreht und in Flugrichtung streckt.
// Die Flugbahn rechnet der Vertexshader aus Start, Tempo und Alter. Zur Grafikkarte gehen je Bild nur die neuen Teilchen.
import * as THREE from 'three';
import { KOPF, male } from './muster.js';
const N = 2600, TROPFEN = 0, NEBEL = 1;
// Vier Felder. r: Dichte eines Wasserfetzens. Wird die Schwelle mit dem Alter höher, bleiben erst Fäden und am Ende einzelne Tropfen übrig. g: weicher Schleier, b: feiner Sprühregen
const FETZEN = /* glsl */`${KOPF}
float dr(vec2 p,float n,float s,float a){ vec2 i=floor(p*n),f=fract(p*n); float o=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=i+g; float r=h1(c,n,s+9.); if(r<a) continue; vec2 d=g+vec2(h1(c,n,s),h1(c,n,s+40.))-f; r=(r-a)/(1.-a); o=max(o,smoothstep(.16+.34*r*r,.04+.1*r,length(d))*(.45+.55*r)); } return o; }
void main(){ vec2 t=floor(v*2.),q=fract(v*2.)*2.-1.; float s=t.x+t.y*2., l=length(q*vec2(1.,1.12)), k=vn(v,14.,s+1.)*.5+vn(v,33.,s+2.)*.3+vn(v,80.,s+3.)*.2, fall=1.-smoothstep(.05,.92,l+(k-.5)*.75);
  float gr=dr(v,84.,s+4.,.45),kl=dr(v,200.,s+5.,.3); float r=fall*(.30+.62*(k-.25))+gr*(.20+.30*fall)*smoothstep(.98,.7,l)+kl*(.14+.16*fall)*smoothstep(.95,.5,l);
  float nb=(1.-smoothstep(0.,.95,l+(vn(v,10.,s+20.)-.5)*.5))*(.55+.9*(vn(v,18.,s+21.)-.3)); gl_FragColor=vec4(clamp(r,0.,1.),clamp(nb,0.,1.)*smoothstep(1.,.8,l),clamp(kl*smoothstep(.97,.5,l),0.,1.),1.); }`;

export class Spray extends THREE.Mesh {
  constructor(R, sky) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }, A = at('aA', 4), B = at('aB', 4), C = at('aC', 4);
    for (let i = 0; i < N; i++) A.array[i * 4 + 3] = -99;
    super(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, w: { value: new THREE.Vector3() }, c: { value: new THREE.Color(1, 1, 1) }, tx: { value: male(R, FETZEN, {}, 1024) }, sun: sky.u.uSun, sc: sky.u.uSunC, hz: { value: new THREE.Color(0.6, 0.7, 0.8) } },
      vertexShader: /* glsl */`attribute vec4 aA,aB,aC; uniform float t; uniform vec3 w,sun; varying vec2 vU,vS; varying vec4 vA; varying float vN;
      void main(){ float a=t-aA.w,l=aC.x; if(a<0.||a>=l){ gl_Position=vec4(2.,2.,2.,1.); return; } float q=a/l,ne=aC.y,k=mix(1.3,3.6,ne),g=mix(8.4,1.7,ne); vec3 W=w*mix(.42,.72,ne);
        float e=exp(-k*a); vec3 p=aA.xyz+W*a+(aB.xyz-W)*(1.-e)/k, vv=W+(aB.xyz-W)*e; p.y-=.5*g*a*a; vv.y-=g*a;
        float s=aB.w*mix(.6+1.7*sqrt(a),.6+2.4*sqrt(a),ne); p.y+=s*.25; vec4 m=viewMatrix*vec4(p,1.); vec2 f=(viewMatrix*vec4(vv,0.)).xy; float fl=length(f), z=max(-m.z,.1);
        float st=mix(min(fl*.05/s,2.4),0.,ne), an=aC.z*6.2831853; vec2 d=mix(vec2(cos(an),sin(an)),f/max(fl,.01),smoothstep(.05,.6,st)); vec2 o=d*position.x*s*(1.+st)+vec2(-d.y,d.x)*position.y*s*(1.-.22*min(st,1.));
        m.xy+=o; gl_Position=projectionMatrix*m; float id=floor(aC.z*64.); vec2 til=vec2(mod(id,2.),mod(floor(id*.5),2.))*.5; vec2 h=position.xy; if(mod(floor(id*.25),2.)>.5) h.y=-h.y; vU=(h*.485+.5)*.5+til;
        vec2 sd=normalize((viewMatrix*vec4(sun,0.)).xy+1e-4); vS=vec2(dot(sd,d),dot(sd,vec2(-d.y,d.x))*sign(h.y*position.y))*.045; float fw=pow(max(dot(normalize(p-cameraPosition),sun),0.),4.);
        vN=ne; vA=vec4(q,aC.w*smoothstep(.7,2.2,z)*mix(1.,.5,smoothstep(40.,120.,z)),fw,smoothstep(3.,40.,z)); }`,
      fragmentShader: /* glsl */`uniform sampler2D tx; uniform vec3 c,sc; varying vec2 vU,vS; varying vec4 vA; varying float vN;
      void main(){ vec3 x=texture2D(tx,vU).rgb; float a,li; 
        if(vN>.5){ a=(x.g*.55+x.g*x.b*1.1)*vA.y*smoothstep(0.,.12,vA.x)*(1.-smoothstep(.25,1.,vA.x)); li=.72+.2*x.g; }
        else { float q=vA.x,th=mix(.17,.56,pow(q,.75)),so=mix(.16,.26,vA.w); a=smoothstep(th,th+so,x.r)*mix(1.,.55,q)*vA.y*(1.-smoothstep(.8,1.,q)); li=.80+clamp((x.r-texture2D(tx,vU+vS).r)*1.6,-.34,.28); }
        if(a<.012) discard; gl_FragColor=vec4(c*li+sc*vA.z*(.35+.6*(1.-a)),min(a,.96));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
    this.max = g.instanceCount = 1500; this.frustumCulled = false; this.renderOrder = 5; this.i = 0; this.von = 0; this.neu = 0; this.at = [A, B, C]; this.t = 0;
  }
  setz(x, y, z, vx, vy, vz, s, l, art, k) { const i = this.i, [A, B, C] = this.at; this.i = (i + 1) % this.max; this.neu++; A.array.set([x, y, z, this.t], i * 4); B.array.set([vx, vy, vz, s], i * 4); C.array.set([l, art, Math.random(), k], i * 4); }
  // Ein Schwall: ein Wasserfetzen, dazu manchmal ein Schleier, den der Wind mitnimmt. s: Größe, l: Lebenszeit in s
  puff(x, y, z, vx, vy, vz, s, l) {
    this.setz(x, y, z, vx, vy, vz, 0.05 + s * 0.85, l * 1.15, TROPFEN, 0.78); if (Math.random() < 0.10 + s * 0.9) this.setz(x, y, z, vx * 0.75, vy * 0.6, vz * 0.75, 0.10 + s * 1.7, l * 1.9, NEBEL, 0.20 + s * 0.35);
  }
  nebel(x, y, z, vx, vy, vz, s, l, k = 0.3) { this.setz(x, y, z, vx, vy, vz, s, l, NEBEL, k); }
  menge(n) { if (n === this.max) return; const A = this.at[0]; for (let i = 0; i < N; i++) A.array[i * 4 + 3] = -99; for (const b of this.at) { b.clearUpdateRanges(); b.needsUpdate = true; } this.max = this.geometry.instanceCount = n; this.i = this.von = this.neu = 0; } // so viele Teilchen gibt es höchstens zugleich
  farbe(k) { this.material.uniforms.c.value.setRGB(0.93, 0.96, 0.98).multiplyScalar(k); }
  step(dt, W) {
    const u = this.material.uniforms; u.t.value = this.t; u.w.value.copy(W); if (this.neu) { const N = this.max, n = Math.min(N, this.neu), a = this.von; for (const b of this.at) { if (b.updateRanges.length > 12) { b.clearUpdateRanges(); b.addUpdateRange(0, N * 4); } /* three leert die Liste nach dem Hochladen selbst */ if (a + n <= N) b.addUpdateRange(a * 4, n * 4); else { b.addUpdateRange(a * 4, (N - a) * 4); b.addUpdateRange(0, (a + n - N) * 4); } b.needsUpdate = true; } this.von = this.i; this.neu = 0; }
    this.t += dt;
  }
}
