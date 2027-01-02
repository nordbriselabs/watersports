// Wasser: Fläche, Schaum darauf, Spiegelung und Kielwasser
import * as THREE from 'three';
import { WAVE_GLSL, SHORE_GLSL, N, SHARP, MEAN } from './waves.js';
const FERN = Math.min(11, N); // so viele der längsten Teilwellen rechnet das ferne Wasser je Bildpunkt nach
import { Foam, FOAM_M } from './foam.js';
import { SKY_FN, ZURUECK, CLOUD, landU } from './world.js';
import { kraus, schaum } from './muster.js';
import { GpuOzean } from './ozean.js';
const leer = () => { const t = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const FFT_GLSL = /* glsl */`
uniform sampler2D uD0,uD1,uD2,uN0,uN1,uN2; uniform vec3 uKL; uniform float uFft,uKas;
vec4 fftD(vec2 p,float dist){ vec4 d=texture2D(uD0,p/uKL.x); if(uKas>1.5) d+=texture2D(uD1,p/uKL.y); if(uKas>2.5) d+=texture2D(uD2,p/uKL.z)*(1.-smoothstep(90.,280.,dist)); return d; }
vec2 fftN(vec2 p,float dist){ vec2 n=texture2D(uN0,p/uKL.x).xy; if(uKas>1.5) n+=texture2D(uN1,p/uKL.y).xy; if(uKas>2.5) n+=texture2D(uN2,p/uKL.z).xy*(1.-smoothstep(90.,280.,dist)); return n; }`;

export const WAKE = 256, WAKE_M = 64;
export class Water {
  constructor(scene, sky, waves, seg, foamSize) {
    const geo = this.netz(seg), g = this.g; this.wake = new Uint8Array(WAKE * WAKE); this.wt = new THREE.DataTexture(this.wake, WAKE, WAKE, THREE.RedFormat);
    this.wt.wrapS = this.wt.wrapT = THREE.RepeatWrapping; this.wt.magFilter = this.wt.minFilter = THREE.LinearFilter;
    this.u = {
      ...waves.u, ...sky.u, uC: { value: new THREE.Vector2() }, uPl: { value: new THREE.Vector3() }, uT: { value: 0 }, uNt: { value: kraus(sky.r) }, uFt: { value: schaum(sky.r) }, uWk: { value: this.wt },
      uDeep: { value: new THREE.Color() }, uShal: { value: new THREE.Color() }, uSand: { value: new THREE.Color() },
      uWind: { value: new THREE.Vector2(1, 0) }, uRough: { value: 1 }, uRuh: { value: 0 }, /* 1: Wo Sandbänke die Wellen abhalten, ist auch die Oberfläche glatt */ uFog: { value: 0.00028 }, uAmb: { value: 1 }, uCap: { value: 0 }, uRef: { value: null }, uShadow: { value: 1 }, uSm: { value: null }, uSx: { value: sky.sun.shadow.matrix }, uSo: { value: 0 }, uSm2: { value: null }, uSx2: { value: sky.fern ? sky.fern.shadow.matrix : new THREE.Matrix4() }, uSo2: { value: 0 }, uBd: { value: new THREE.Matrix4() }, uBs: { value: new THREE.Vector3() }, uFm: { value: null }, uBv: { value: 0 }, uDk: { value: 0.18 * g }, uPr: { value: null }, uPm: { value: new THREE.Matrix4() }, uUw: { value: null }, uUd: { value: null }, uRes: { value: new THREE.Vector4(1, 1, 0.25, 9000) }, uNz: landU.uNz, uLt: landU.uLt, uCs: landU.uCs, uSw: landU.uSw, uNah: { value: 0 }, uFe: { value: 1 }, uRi: { value: 1 }, uTx: { value: 1 / foamSize }, uBr: { value: 0 }, /* 1: Hier brechen Wellen vor dem Strand */ uRg: { value: 0 }, uNahR: { value: 0 }, uSz: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([8, 24, 32, 255]), 1, 1); t.needsUpdate = true; return t; })() }, uSzM: { value: new THREE.Matrix4() }, uSsr: { value: 0 },
    };
    Object.assign(this.u, { uFft: { value: 0 }, uKas: { value: 3 }, uKL: { value: new THREE.Vector3(173, 47, 13.7) }, uD0: { value: leer() }, uD1: { value: leer() }, uD2: { value: leer() }, uN0: { value: leer() }, uN1: { value: leer() }, uN2: { value: leer() } });
    this.waves = waves; this.gpu = null;
    this.foam = new Foam(this.u, foamSize, WAKE_M);
    this.m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */`${WAVE_GLSL}
      ${FFT_GLSL}
      uniform vec2 uC; uniform vec3 uPl; uniform float uRuh,uCap,uCapJ; varying vec3 vP,vN; varying vec4 vF; varying vec2 vQ; varying float vG,vW,vE,vS;
      // Jacobi aus dem summierten Versatz, nicht aus der Summe der Kaskaden-Jacobis. Sonst läge J bei zwei Kaskaden um 2 und bei drei um 3
      float fftSee(vec2 p){ float n=.86+.3*sin(p.x*.021+p.y*.013-uTs*.09)*sin(p.y*.024-p.x*.011+uTs*.07); return n*mix(.06,1.,smoothstep(0.,1.6,-ground(p)))*windf(p).a; }
      float fftJ(vec2 p,float dist){ float h=.6; vec2 d=fftD(p,dist).xz*fftSee(p), dx=fftD(p+vec2(h,0.),dist).xz*fftSee(p+vec2(h,0.)), dz=fftD(p+vec2(0.,h),dist).xz*fftSee(p+vec2(0.,h)); float xx=(dx.x-d.x)/h, zx=(dx.y-d.y)/h, xz=(dz.x-d.x)/h, zz=(dz.y-d.y)/h; return (1.+xx)*(1.+zz)-xz*zx; }
      // Ort eines Punkts der Dünung. In der Brandung kippt die Welle vor der Brechkante über: Die obere Wand biegt sich nach vorn zur Decke einer Röhre, der Kamm wird zur fallenden Lippe,
      // der Rücken legt sich als Außenhaut darüber. Die Lippe wirft zuerst an der Spitze und rollt dann ganz ein. k: Schaum an der Lippe, Dehnung der Fläche fürs Muster
      vec3 brand(vec2 p,out vec4 s,out vec2 k){ vec4 e; s=swellE(p,e); k=vec2(0.); vec3 o=vec3(p.x,s.x,p.y); if(uS2.w<.5) return o;
        float d=e.x,H=e.y,wf=e.z,dx=e.w,wb=uS2.z,q=d>0.?exp(-d*d/(wf*wf)):exp(-d*d/(wb*wb));
        k.y=.6*sign(d)*H*(1.-q)*(1.-smoothstep(.3,.48,abs(d)/uS.z)); /* auf der steilen Wand ist die Fläche länger als ihr Grundriss */
        float kp=smoothstep(12.,-1.,dx), w=smoothstep(-9.,-2.5,dx)*smoothstep(0.,.25,kp)*smoothstep(.9,1.5,H/mix(1.,.5,1.-smoothstep(-7.,5.,dx))), /* nur Wellen ab gut einem Meter werfen eine Lippe, kleinere laufen schäumend aus */ d0=1.025*wf, d1=1.2*wf; if(w<.01||d>d0||d<-d1) return o;
        float u,th=0.,b=w; if(d>=0.) u=1.-d/d0; else { float v=1.+d/d1; u=mix(.5,1.,v); th=.2*H*(1.-v); b=w*smoothstep(0.,.6,v); }
        float ph=3.9*kp, pw=mix(3.,1.2,kp), y0=H*.3497, ym=y0, al=3.14159; vec2 c=vec2(d0,y0), at=c;
        for(int i=0;i<10;i++){ float t=(float(i)+.5)*.1, dd=d0*(1.-t), hs=2.*dd/(wf*wf)*H*exp(-dd*dd/(wf*wf)), a=3.14159-atan(hs)-ph*pow(t,pw); vec2 st=d0*.1*sqrt(1.+hs*hs)*vec2(cos(a),sin(a));
          float f=clamp((u-float(i)*.1)*10.,0.,1.); if(f>0.){ at=c+st*f; al=a; } c+=st; ym=max(ym,c.y); }
        at.y=y0+(at.y-y0)*min(1.,(1.15*H-y0)/max(ym-y0,.01)); /* die Lippe steigt kaum über den Kamm */ at+=th*vec2(-sin(al),cos(al));
        vec2 m=(at-vec2(d,H*q))*b; o.z+=m.x; o.y+=m.y; k.x=b*smoothstep(.3,1.,kp)*smoothstep(.72,1.,u); return o; }
      void main(){ vec2 p=position.xz+uC; vQ=p; float dist=length(position.xz);
        vec3 c,G; vec2 D; float Jf=1.;
        if(uFft>.5){ vec4 fd=fftD(p,dist); vec2 fn=fftN(p,dist); float n=.86+.3*sin(p.x*.021+p.y*.013-uTs*.09)*sin(p.y*.024-p.x*.011+uTs*.07); n*=mix(.06,1.,smoothstep(0.,1.6,-ground(p)))*windf(p).a; c=vec3(fd.y*n, fn*n); D=fd.xz*n; G=vec3(0.); Jf=fftJ(p,dist); vE=n; }
        else { vE=chop(p,dist,c,D,G); }
        float e=.3, r=shore(p); if(r!=0.) c+=vec3(r,(shore(p+vec2(e,0.))-r)/e,(shore(p+vec2(0.,e))-r)/e);
        vec4 s,s1; vec2 k,k1; vec3 B=brand(p,s,k), ns=normalize(cross((brand(p+vec2(0.,.2),s1,k1)-B)/.2,(brand(p+vec2(.2,0.),s1,k1)-B)/.2));
        vec3 P=vec3(B.x+D.x,c.x+B.y,B.z+D.y);
        P.y+=s.y*smoothstep(1.,5.,length(p-uPl.xz))*(.20*sin(p.x*2.3+uTs*5.)*sin(p.y*2.9-uTs*7.)+.26*sin(p.x*.83-uTs*2.1+sin(p.y*.7))*sin(p.x*.31+p.y*.9+uTs*1.3)+.16*sin(p.x*4.7-p.y*1.9+uTs*6.)); P.y-=s.y*.22*(1.-smoothstep(1.,4.,length(p-uPl.xz))); /* Weißwasser brodelt; am Brett nicht (die Physik kennt diese Höhe nicht), dort liegt es etwas tiefer, damit das Heck frei bleibt */
        vG=gust(p)*uGu.w; { vec4 wf=windf(p); vW=wf.r*mix(1.,.56+.44*smoothstep(.3,.75,wf.a),uRuh); } vP=P;
        if(uFft>.5){ vN=normalize(ns+vec3(-c.y,1.,-c.z)); vF=vec4(max(s.y,max(k.x,smoothstep(uCapJ+.04,uCapJ-.08,Jf)*smoothstep(.04,.22,uCap))),s.w,c.x,s.x); }
        else { float A=1.+G.x, C=1.+G.z, J=max(.1,A*C-G.y*G.y); vN=ns+vec3((c.z*G.y-C*c.y)/J,0.,(c.y*G.y-A*c.z)/J); vF=vec4(max(s.y,k.x),s.w,c.x,s.x); }
        vS=k.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: /* glsl */`${SKY_FN}
      ${SHORE_GLSL}
      ${CLOUD}
      ${FFT_GLSL}
      uniform sampler2D uRef; uniform float uHs,uBr; uniform vec4 uGu; uniform sampler2D uNt,uFt,uFm; uniform vec3 uDeep,uShal,uSand,uPl; uniform vec2 uWind,uC; uniform mat4 uBd; uniform vec3 uBs; uniform float uT,uRough,uFog,uAmb,uCap,uShadow,uSo,uSo2,uBv,uDk,uNahR,uSsr; uniform sampler2D uSm,uSm2,uSz; uniform mat4 uSx,uSx2,uSzM; uniform vec4 uW[${N}]; uniform float uP[${N}]; uniform sampler2D uPr,uUw,uUd; uniform mat4 uPm; uniform vec4 uRes; uniform float uNah,uFe,uRi,uTx,uRg;
      #include <packing>
      // Schatten von Fahrer, Segel und Brett auf dem Wasser, vier weiche Proben
      float shade(vec3 p){ vec4 s=uSx*vec4(p,1.); vec2 e=abs(s.xy-.5); if(uSo<.5||max(e.x,e.y)>.49||s.z>1.) return 0.; float z=s.z-.004,o=0.; 
        #ifdef SCHLICHT
        o=4.*step(unpackRGBAToDepth(texture2D(uSm,s.xy)),z);
        #else
        for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*.0016; o+=step(unpackRGBAToDepth(texture2D(uSm,s.xy+d)),z); }
        #endif
        return o*.25*smoothstep(.49,.42,max(e.x,e.y)); }
      // Regen: Jeder Tropfen schlägt einen Ring, der sich weitet und verläuft. Zwei Raster, je Zelle ein Tropfen mit eigenem Takt. xy: Neigung der Ringe, z: Krone beim Einschlag
      float rh(vec2 c){ c=mod(c,251.); vec2 p=fract(c*vec2(.1031,.1030)+.137); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
      vec3 tropfen(vec2 p,float t){ vec3 o=vec3(0.); for(int i=0;i<2;i++){ vec2 q=p*(i==0?2.6:4.3)+float(i)*19.7, c=floor(q); float r1=rh(c), r2=rh(c+71.3), a=fract(t*(1.3+.6*r1)+r2*9.); if(r2>.25+.75*uRg) continue; /* bei wenig Regen bleiben Zellen leer */
        vec2 d=fract(q)-.5-(vec2(r1,r2)-.5)*.42; float l=length(d), x=(l-.03-a*.25)*34., w=(1.-a)*(1.-a); o.xy-=d/max(l,1e-3)*sin(2.*x)*exp(-x*x)*w; o.z+=smoothstep(.045,.0,l)*smoothstep(.16,.0,a); } return o; }
      varying vec3 vP,vN; varying vec4 vF; varying vec2 vQ; varying float vG,vW,vE,vS;
      void main(){
        #ifndef NAH
        if(uNahR>.5&&length(vP.xz-uC)<uNahR*.94) discard; /* das feine Netz um den Fahrer zeichnet diese Fläche */
        #endif
        float boe=smoothstep(.36,.80,vG); float ro=uRough*mix(.22,1.,smoothstep(.35,.92,vW))*(1.+.3*uRg)*(1.+.34*boe); /* Regen nimmt dem Wasser den Glanz; Böen kräuseln als dunkle Flecken (Katzenpfoten) */ /* im Windschatten ist das Wasser glatt */
        { float fw=length(fwidth(vN.xz)); ro=sqrt(ro*ro+fw*fw*.22); } /* unterabgetastete Kämme sonst als weiße Flecken, die wie Schaumkronen aussehen */
        vec3 bl=(uBd*vec4(vP,1.)).xyz; float bz=abs(bl.z)*2./uBs.x; if(uBs.x>0.&&bz<1.&&bl.y>-.02&&bl.y<uBs.z&&abs(bl.x)*2.<uBs.y*.94*pow(1.-pow(bz,2.6),.55)) discard; // unter und auf dem Brett liegt kein Wasser
        vec2 ob=abs((vP.xz-uDb.xy)/uDb.zw-.5); float d0=-ground(vP.xz); if(max(ob.x,ob.y)>.5) d0=max(d0,2.5); float vD=vP.y+d0; /* jenseits der Tiefenkarte verdeckt das Land selbst */ if(vD<-.02) discard;
        vec3 V=cameraPosition-vP; float dist=length(V); V/=dist;
        // Fernes Wasser: Was das Netz dort nicht mehr formen kann, rechnet jeder Bildpunkt selbst nach, als Neigung und Höhe. Wellen, die kleiner sind als ein Bildpunkt, bleiben weg
        vec2 fs=vec2(0.); float fh=0., fu=max(length(dFdx(vQ)),length(dFdy(vQ))); if(uFft<.5&&dist>25.&&uFe>.5){ float pd=length(vQ-uC); for(int i=0;i<${FERN};i++){ vec4 w=uW[i]; float m=(1.-exp(-pd*w.z*uDk))*(1.-smoothstep(.5,1.5,w.z*fu)); if(m<.02) continue;
          float th=w.z*dot(w.xy,vQ)-uP[i], e=exp(${SHARP}*(sin(th)-1.)); fh+=w.w*m*(e-${MEAN}); fs+=w.w*m*${SHARP}*cos(th)*e*w.z*w.xy; } fs*=vE; fh*=vE; } float hC=vF.z+fh; vec2 p=vQ; p.y+=vS; // Muster haften am Wasser und schwingen mit
        vec2 w=uWind*uT, wp=vec2(-uWind.y,uWind.x); float near=exp(-dist*.018), mid=exp(-dist*.0035);
        // Kräuselwellen: fünf Lagen von zwei Zentimetern bis hundert Metern, jede läuft in eigener Richtung so schnell wie echte Wellen dieser Länge
        mat2 wm=mat2(uWind,wp), ra=mat2(.94,.342,-.342,.94), rb=mat2(.906,-.423,.423,.906), rc=mat2(.77,.638,-.638,.77); vec2 q=p*wm;
        #ifdef SCHLICHT
        vec2 nk=vec2(0.); // schlichtes Wasser: ohne die feinste Lage, ohne Lichtnetz am Grund und ohne Relief im Schaum
        #else
        vec2 nk=rc*(texture2D(uNt,q*rc*.83-vec2(uT*.31,0.)).xy-.5);
        #endif
        vec2 n0=ra*(texture2D(uNt,q*ra*.37-vec2(uT*.21,0.)).xy-.5), n1=rb*(texture2D(uNt,q*rb*.127-vec2(uT*.12,0.)).xy-.5), n2=texture2D(uNt,q*.036-vec2(uT*.066,0.)).xy-.5, n3=ra*(texture2D(uNt,q*ra*.0097-vec2(uT*.034,0.)).xy-.5);
        nk=wm*nk; n0=wm*n0; n1=wm*n1; n2=wm*n2; n3=wm*n3;
        // Kräuseln sammeln sich in Flecken, dazwischen bleibt es blanker
        float fl=.58+.95*vG+.22*boe+.9*(n2.x+n3.x);
        vec2 dn=((nk*1.35+n0*1.7)*near*fl+n1*2.1*mix(1.,fl,.5)*mid+n2*1.7+n3*.85)*ro*(uFft>.5?.62:1.); /* feinere Kräusel, die das Licht brechen */
        float rk=0.; if(uRg>.01&&dist<42.){ vec3 rt=tropfen(vQ,uT)*smoothstep(42.,24.,dist); dn+=rt.xy*.6; rk=rt.z; }
        // Brett: Abstand zur Kante, Bugwelle und Kontaktschatten
        float bd=9.; if(uBs.x>0.&&dist<30.){ vec2 hb=uBs.yx*.5,bq=abs(bl.xz)-hb+hb.x*.96; bd=length(max(bq,0.))+min(max(bq.x,bq.y),0.)-hb.x*.96; bd=max(bd,0.)+max(bl.y-uBs.z,0.)*1.5+max(-bl.y-.12,0.)*3.; }
        float bw=exp(-bd*7.); if(bw>.01){ vec3 bn=vec3(sign(bl.x)*(1.-smoothstep(.5,1.,bz)),0.,sign(bl.z)*smoothstep(.55,1.,bz))*mat3(uBd); dn-=bn.xz*bw*(.12+.5*uBv)*(.5+.9*n1.x+.8*n0.y); }
        // Schaum: nahe am Fahrer aus der Karte, weiter weg aus der Wellenhöhe geschätzt. h ist die Rangliste: Wo sie hoch ist, hält sich Schaum am längsten
        vec2 fe=abs(vQ-uC); float in1=1.-smoothstep(${(FOAM_M * 0.36).toFixed(1)},${(FOAM_M * 0.47).toFixed(1)},max(fe.x,fe.y)); vec2 fm=texture2D(uFm,vQ/${FOAM_M}.).rg*in1;
        if(uRi>.5&&dist<70.&&in1>0.){ vec2 fq=vQ/${FOAM_M}., d=vec2(uTx,0.); vec2 rg=vec2(textureLod(uFm,fq+d,0.).b-textureLod(uFm,fq-d,0.).b,textureLod(uFm,fq+d.yx,0.).b-textureLod(uFm,fq-d.yx,0.).b)/(2.*uTx*${FOAM_M}.); dn+=clamp(rg,-.4,.4)*1.7*in1*smoothstep(70.,40.,dist); } // Bugwellen und Ringe
        float wl=dot(p,uWind), wq=dot(p,wp); vec2 brk=texture2D(uFt,vec2(wl*.0075+uT*.0016,wq*.0145)).ga; /* Schaumkronen sind in Windrichtung gestreckt */ float bk=brk.x*.6+brk.y*.4, th=mix(.75,.3,uCap)-.1*vG;
        float cap=smoothstep(0.,.12,uCap)*smoothstep(th,th+.25,hC/uHs)*smoothstep(.62-.3*uCap,.82-.3*uCap,bk)*(1.-in1); vec4 f1=texture2D(uFt,p*.117+n1*.05), f2=texture2D(uFt,rc*p*.31+n1*.09+n0*.03), f3=texture2D(uFt,p*1.9); // Weißwasser der Brandung: vorn und hinten ausgefranst, nach hinten löst es sich in Flecken auf
        float wz=vF.x*max(smoothstep(.10,.62,vF.x*1.15+(f1.a-.5)*.75+(bk-.5)*.9),smoothstep(.5,.8,vF.x)) /* die Walze selbst ist dicht weiß */, fr=max(min(fm.r,mix(1.,wz/max(vF.x,.05),step(.05,vF.x)*mix(.8,1.,smoothstep(.5,.8,vF.x)))),max(wz,cap)), la=max(fm.g,fr);
        float h=f1.r*.52+f2.r*.40+f3.b*.12, am=max(fr*1.05,la*.66)+.25*(vG*uCap*.2), so=mix(.30,.045+.10*fr,near), sw=1.04-am*.98;
        float ne=smoothstep(sw-so,sw+so,h)*smoothstep(.02,.16,la), thick=smoothstep(.30,.85,fr+(h-.5)*1.1)*smoothstep(.02,.12,max(la,fr)); /* das Schaummuster formt vorhandenen Schaum, es erzeugt keinen */
        // Schaumstreifen: Ab Windstärke 6 zieht der Wind den Schaum zu langen Bahnen in Windrichtung aus, im Sturm liegen sie dicht. Zwei Lagen von Bahnen, in denen das Blasennetz stehen bleibt
        float wind=0.; if(uCap>.63){ vec2 sq=vec2(wl*.0026-uT*.004,wq*.021)+n3*.05; float ba=texture2D(uFt,sq).a*.6+texture2D(uFt,sq*vec2(1.9,2.6)+.37).a*.4+.12*vG, st=smoothstep(.62,1.,uCap);
          ba=smoothstep(.66-.16*st,.86-.12*st,ba); wind=ba*smoothstep(.82-.42*ba,.98-.30*ba,h)*mix(.5,.85,mid)*st*smoothstep(.6,.9,vW); }
        // Ufer: Schaum auf den auslaufenden Wellen, Saum an der Wasserlinie, dazwischen dünnes Netz
        float ws=swash(vQ,d0), sk=smoothstep(.02,.16,uSh.x), wash=max(smoothstep(.62,.95,ws)*smoothstep(-.02,.08,d0)*smoothstep(mix(1.1,.5,uBr),mix(.35,.15,uBr),d0)*mix(1.,.75,uBr) /* wo Wellen brechen, liegt am Ufer nur ein schmaler Saum */, smoothstep(.07,.0,vD)*(.35+.65*ws)); wash=max(wash,.42*smoothstep(.6,.05,d0))*sk; float shor=smoothstep(1.0-wash*.86-.05,1.0-wash*.86+.10,h)*step(.01,wash);
        float bf=exp(-bd*bd*260.)*step(bd,8.)*smoothstep(.1,.5,uBv)*smoothstep(.55,.85,h+.25*uBv)*.8; // Wasser quillt an der Brettkante weiß auf
        float steil=smoothstep(.46,.78,length(vN.xz)), fo=clamp(max(max(max(max(thick,ne*(.55+.4*fr)),max(shor,wind)),bf),steil*smoothstep(.45,.85,hC/max(uHs,.2))*uCap),0.,1.); /* nur wirklich steile Kämme schäumen, und erst wenn der Wind reicht */
        vec3 N=normalize(vN-vec3(fs.x,0.,fs.y)+vec3(dn.x,0.,dn.y)*(1.+.7*fm.r-.4*fo)); if(uFft>.5){ vec2 fn=fftN(vQ,dist); N=normalize(N+vec3(-fn.x,0.,-fn.y)*1.35); } if(!gl_FrontFacing) N=-N;
        float n0v=dot(N,V), nv=min(1.,.5*(n0v+sqrt(n0v*n0v+.035))); N=normalize(N+V*(nv-n0v)); /* abgewandte Hänge verdeckt in echt der Kamm davor, weich begrenzt statt abgeschnitten */ float sg=mix(.12,.03,near)*ro, F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5)); // raues Wasser spiegelt flach weniger als glattes
        F=mix(F,max(F,.74),smoothstep(22.,120.,dist)*(1.-fo)); /* fern spiegelt das Wasser den Himmel, wie auf einem Foto */
        // Kleine Wellen verwischen die Spiegelung. Fern sieht man nur die Hänge, die einem zugewandt sind: Sie spiegeln höheren, dunkleren Himmel
        vec3 R=reflect(-V,N); float re0=.012+ro*.17; R.y=sqrt(R.y*R.y+re0*re0)+ro*.04*(1.-near); /* weich gespiegelt, sonst zieht der Horizont eine dunkle Linie um jede kleine Welle */ R=normalize(R); vec3 refl=textureLod(uRef,kup(R),1.5+ro+1.5*(1.-near)).rgb;
        // Fahrer, Brett, Kite und Bojen spiegeln sich aus einem eigenen Bild von unterhalb der Wasserfläche. Eine geneigte Welle verschiebt das Spiegelbild, als stünde das Gespiegelte drei Meter hinter ihr
        if(uNah>.5&&dist<400.){ vec3 Rs=reflect(-V,N); vec4 pq=uPm*vec4(vP+(Rs-reflect(-V,vec3(0.,1.,0.)))*3.,1.); vec4 pr=textureLod(uPr,pq.xy/pq.w,ro*1.6); refl=mix(refl,pr.rgb,pr.a*step(0.,pq.w)*smoothstep(400.,250.,dist)*(1.-.35*ro)); }
        if(uSsr>.5&&dist<180.){ vec3 Rw=reflect(-V,N); vec4 cl=uSzM*vec4(vP+Rw*14.,1.); vec2 su=cl.xy/cl.w*.5+.5; float inn=step(0.,cl.w)*smoothstep(0.,.04,su.x)*smoothstep(1.,.96,su.x)*smoothstep(0.,.04,su.y)*smoothstep(1.,.96,su.y); if(inn>.01){ vec3 sc=textureLod(uSz,su,1.2+ro).rgb; refl=mix(refl,sc,inn*.55*smoothstep(180.,40.,dist)); } } /* Spiegelung aus dem vorigen Bild, Ufer und Himmel */
        vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.), rg=mix(.15,.055,near)*(.7+.4*ro), r2=mix(rg*rg,.05+.15*min(ro,1.3),1.-near), gd=nh*nh*(r2*r2-1.)+1.; /* fern sind die kleinen Wellen feiner als ein Bildpunkt: Ihre Neigungen streuen die Sonne zu einer breiten Bahn, je rauer das Wasser, desto breiter */
        float gl=mix(1.,.35+3.2*smoothstep(.60,.80,f3.b+1.6*nk.x+.9*n0.y),.75*mid); // Glitzern: einzelne Splitter statt einer Fläche
        vec3 spec=uSunC*min(r2*r2/(3.1416*gd*gd),70.)*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*5.2*gl*smoothstep(-.02,.08,uSun.y)*smoothstep(.5,.9,uShadow); /* hinter geschlossenen Wolken glitzert nichts */
        // Wasserkörper: Tiefe, Grund und Licht, das durch die Kämme scheint
        float dk=1.-exp(-vD*.72); vec3 body=mix(uShal,uDeep,dk)*vec3(.70,.86,1.10); body=mix(body,uDeep*vec3(.85,.95,1.05),dk*.32); /* tieferes Meer, die Mulden dunkler */
        float caus=0., lo=log2(max(dist*dist*.0016/max(V.y,.05),.5)); /* Stufe von Hand: In Verzweigungen kennt die Grafikkarte sie nicht */ 
        #ifndef SCHLICHT
        if(vD<6.&&dist<90.){ vec2 cq=p*.13+n1*.12; float ca=textureLod(uFt,cq+uT*.011,lo).g*textureLod(uFt,cq.yx*1.23-uT*.013,lo).g; caus=pow(clamp(ca*1.9,0.,1.),2.)*exp(-vD*.5)*smoothstep(.05,.5,vD)*smoothstep(90.,50.,dist); }
        #endif
        vec3 tr=exp(-vD*vec3(1.75,1.05,1.2)); body=uSand*(.72+1.6*caus)*tr+body*(1.-tr); body*=1.-.22*vG;
        float up=clamp(hC/uHs*.9+.35,0.,1.3)+clamp(vF.w*.45,0.,.35), /* Brandungswelle */ back=pow(max(dot(-V,normalize(vec3(uSun.x,.08,uSun.z))),0.),3.), tilt=pow(clamp(.5-.5*dot(uSun,N),0.,1.),1.5);
        float lit=.38+.62*max(dot(N,uSun),0.), slope=min(1.-N.y*N.y,mix(1.,.10,smoothstep(1.,2.2,vF.w))); /* hohe Brandungswellen sind dicker, sie leuchten nicht bis unten durch */
        float wa=clamp(vF.w*.34,0.,.62); vec3 sss=uShal*(wa*wa*(.62+1.7*slope+2.1*back*uSunC)+up*up*(vec3(.12)+2.7*back*tilt*uSunC*min(1.,uHs*1.6)+1.7*slope*min(1.,uHs))+.26*pow(nv,3.)*up+vF.y*.62)+(uShal*.8+vec3(.03,.06,.06))*(fm.r*.75+fm.g*.30)*(.6+.5*f1.a); /* Kämme leuchten durch, wenn die Sonne dahinter steht */
        float sh=(dist>45.?0.:shade(vP+vec3(dn.x,0.,dn.y)*.22))*uShadow*mix(.4,1.,smoothstep(.1,.45,uSun.y)); if(uSo2>.5&&dist<90.){ vec4 s2=uSx2*vec4(vP,1.); vec2 e2=abs(s2.xy-.5); if(max(e2.x,e2.y)<.48&&s2.z<1.) sh=max(sh,step(unpackRGBAToDepth(texture2D(uSm2,s2.xy)),s2.z-.003)*uShadow*.55); } float cl=uCs>0.?clamp((cloudSh(vP.xz)-1.+uCs)/uCs,0.,1.):1., cd=1.-.55*uCs*(1.-cl); /* Wolkenschatten ziehen übers Wasser wie über das Land: Dort fehlt die Sonne, der Himmel spiegelt sich weiter */
        vec3 un=(body*lit+sss)*uAmb*(1.-.62*sh)*cd*(1.-.11*boe); /* in der Böe liegt das Wasser dunkler, der Wind zeichnet sich ab */
        // Was unter Wasser liegt (Foil, Brett, Beine, Bojen), scheint gebrochen und vom Wasser gefärbt durch, je tiefer, desto schwächer
        if(uNah>.5&&dist<60.){ vec2 sc=gl_FragCoord.xy*uRes.xy, ru=sc+N.xz*.018; float zw=perspectiveDepthToViewZ(gl_FragCoord.z,uRes.z,uRes.w), pa=zw-perspectiveDepthToViewZ(texture2D(uUd,ru).x,uRes.z,uRes.w); vec4 uo=texture2D(uUw,ru);
          if(uo.a<.5||pa<0.){ ru=sc; uo=texture2D(uUw,ru); pa=zw-perspectiveDepthToViewZ(texture2D(uUd,ru).x,uRes.z,uRes.w); }
          if(uo.a>.5&&pa>0.) un=mix(un,uo.rgb*exp(-pa*vec3(1.1,.5,.6))+un*(1.-exp(-pa*vec3(1.1,.5,.6)))*.6,exp(-pa*.55)*(1.-fo)); }
        vec3 c=mix(un,refl,F)+spec*(1.-sh)*cl*cl; c*=1.-.14*uCs*(1.-cl); if(!gl_FrontFacing) c=mix(c,uShal*uAmb*(1.5+1.2*uSunC*back)+f1.r*.12,.75*(1.-.85*fo)); // unter der Lippe leuchtet das Wasser durch
        c*=1.-.45*exp(-bd*14.)*step(bd,8.); // dicht am Brett ist das Wasser dunkel, dort verdeckt es den Himmel
        float ld=length(vP.xz-(uPl.xz-uSun.xz/max(uSun.y,.25)*.7)); c*=1.-uShadow*.38*exp(-ld*ld*1.5)*smoothstep(1.4,3.5,uPl.y-vP.y); /* hoch in der Luft zeigt ein Fleck, wo man landet */
        // Schaum hat Körper: ein zweiter Blick in Richtung Sonne gibt den Bläschenhaufen Licht und Schatten
        float re=0.;
        #ifndef SCHLICHT
        if(fo>.03&&dist<60.) re=clamp((h-(textureLod(uFt,p*.117+n1*.05+uSun.xz*.006,lo).r*.52+textureLod(uFt,rc*p*.31+n1*.09+n0*.03+rc*uSun.xz*.012,lo+1.4).r*.40+f3.b*.12))*2.6*near,-.5,.5);
        #endif
        vec3 Nf=normalize(N+vec3(n1.x+n0.x,0.,n1.y+n0.y)*1.1); vec3 fc=vec3(.96,.97,.98)*uAmb*mix(1.,.58+.64*f1.a,smoothstep(.3,.9,fr)*.75)*(.40+.46*max(dot(Nf,uSun),0.)+re*.62*uShadow+.18*f3.b*near+.16*thick)*mix(vec3(1.),uSunC/max(uSunC.r,.01),.38)*(1.-.32*sh);
        c=mix(c,fc*mix(1.,cd,.8),fo*mix(.68,.97,thick)); /* Schaum bleibt gebrochen, die dichten Stellen weiß */
        c*=1.-.10*vG*exp(-dist*.002); c+=vec3(.55,.6,.62)*rk*uAmb;
        vec3 hz=sky(normalize(vec3(-V.x,.012,-V.z))); float fg=1.-exp(-pow(dist*uFog*1.18,1.22)); c=mix(c,hz,fg); /* die Ferne liegt im Dunst */
        gl_FragColor=vec4(c,smoothstep(-.01,.025,vD)*max(mix(.5,1.,smoothstep(.0,.5,vD)),max(fo,F)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, transparent: true,
    }));
    this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m); this.parts = [];
    const nahMat = this.m.material.clone(); nahMat.uniforms = this.u; nahMat.defines = { NAH: '' }; nahMat.needsUpdate = true; this.nahM = new THREE.Mesh(this.nahNetz(96), nahMat); this.nahM.frustumCulled = false; this.nahM.renderOrder = 2; this.nahM.visible = false; scene.add(this.nahM);
  }
  netz(seg) {
    // Netz: in der Mitte ein feines Quadrat, außen Ringe, die vom Quadrat zum Kreis werden und mit der Entfernung wachsen.
    // Jeder Ring ist um einen festen Anteil seines Abstands breiter als der davor, so bleibt das Netz im Bild überall etwa gleich fein
    const R = 5000; this.seg = seg; const S = seg, n = S / 4, d = this.snap = 1 / 3, h = n / 2 * d, g = this.g = seg > 400 ? 0.02 : 0.045, rad = [h]; while (rad[rad.length - 1] < R) { const r = rad[rad.length - 1]; rad.push(r + Math.max(d, r * g)); }
    const M = rad.length - 1, p = new Float32Array(((n + 1) * (n + 1) + M * S) * 3), ix = new Uint32Array((n * n + M * S) * 6), rand = [], sm = t => t * t * (3 - 2 * t); let k = 0, q = 0;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { p[k++] = (i / n * 2 - 1) * h; p[k++] = 0; p[k++] = (j / n * 2 - 1) * h; }
    for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) rand.push([[i, 0], [n, i], [n - i, n], [0, n - i]][e]);
    const at = (j, i) => (j ? (n + 1) * (n + 1) + (j - 1) * S + i % S : rand[i % S][1] * (n + 1) + rand[i % S][0]), tri = (a, b, c) => { // Oberseite nach oben
      const ux = p[b * 3] - p[a * 3], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vz = p[c * 3 + 2] - p[a * 3 + 2]; ix[q++] = a; if (uz * vx - ux * vz > 0) { ix[q++] = b; ix[q++] = c; } else { ix[q++] = c; ix[q++] = b; } };
    for (let j = 1; j <= M; j++) for (let i = 0; i < S; i++) { const [a, b] = rand[i], x = a / n * 2 - 1, z = b / n * 2 - 1, l = Math.hypot(x, z), t = sm(Math.min(1, j / 70)), r = rad[j]; p[k++] = r * (x + (x / l - x) * t); p[k++] = 0; p[k++] = r * (z + (z / l - z) * t); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; tri(a, a + n + 1, a + 1); tri(a + 1, a + n + 1, a + n + 2); }
    for (let j = 0; j < M; j++) for (let i = 0; i < S; i++) { const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i), e = at(j + 1, i + 1); tri(a, c, b); tri(b, c, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setIndex(new THREE.BufferAttribute(ix, 1)); return geo;
  }
  // Feines Netz um den Fahrer. Dieselbe Wellenformel wie die Physik, nur dichter, damit die Kämme als Fläche stehen
  nahNetz(n, s = 0.08) {
    const h = n * s / 2, p = [], ix = []; this.nahR = h;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push((i / n * 2 - 1) * h, 0, (j / n * 2 - 1) * h);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
  }
  nahFein(n) {
    this.nahM.visible = n > 0; this.u.uNahR.value = n > 0 ? this.nahR : 0; if (!n || this.nahM.geometry.userData.n === n) return;
    const alt = this.nahM.geometry, s = n > 240 ? 0.11 : n > 140 ? 0.12 : 0.16; this.nahM.geometry = this.nahNetz(n, s); this.nahM.geometry.userData.n = n; alt.dispose(); this.u.uNahR.value = this.nahR;
  }
  // Umgebung als Würfel aufnehmen, damit sich Berge, Dünen und Bäume im Wasser spiegeln (eine Seite pro Bild)
  reflect(R, scene, x, z, hide, all) {
    if (!this.cube) { this.cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); this.cc = new THREE.CubeCamera(0.5, 9000, this.cube); this.cc.coordinateSystem = R.coordinateSystem; this.cc.updateCoordinateSystem(); this.face = 6;
      // Der Würfel wird danach auf dieselbe Kuppel umgezeichnet wie der Himmel: ein einfaches Bild statt sechs Seiten mit Nähten
      const o = this.kt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: this.cube.texture } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v; uniform samplerCube t; void main(){ ${ZURUECK} gl_FragColor=vec4(textureLod(t,d,0.).rgb,1.); }` })); q.frustumCulled = false; this.ks = new THREE.Scene(); this.ks.add(q); this.kc = new THREE.Camera(); this.u.uRef.value = o.texture;  this.rx = 1e9; }
    if (all) this.face = 0; else if (this.face > 5) { if (!this.neu && Math.hypot(x - this.rx, z - this.rz) < 45) return; this.neu = false; this.face = 0; } if (this.face === 0) { this.rx = x; this.rz = z; }
    const vis = hide.map(o => o.visible), nahAn = this.nahM.visible, sh = R.shadowMap.autoUpdate; hide.forEach(o => { o.visible = false; }); this.m.visible = false; this.nahM.visible = false; R.shadowMap.autoUpdate = false; this.cc.position.set(this.rx, 1.6, this.rz); this.cc.updateMatrixWorld(true); const dome = scene.children.find(o => o.renderOrder === -10), dp = dome.position.clone(); dome.position.copy(this.cc.position);
    do { R.setRenderTarget(this.cube, this.face); R.render(scene, this.cc.children[this.face]); this.face++; } while (all && this.face < 6);
    if (this.face === 6) { R.setRenderTarget(this.kt); R.render(this.ks, this.kc); }
    R.setRenderTarget(null); dome.position.copy(dp); hide.forEach((o, i) => { o.visible = vis[i]; }); this.m.visible = true; this.nahM.visible = nahAn; R.shadowMap.autoUpdate = sh;
  }
  // Zwei kleine Bilder nur mit dem, was sich bewegt (objs): einmal von unter der Wasserfläche gespiegelt, einmal normal mit Tiefe für alles, was eingetaucht ist.
  // y0: Höhe des Wassers beim Fahrer, dort liegt der Spiegel. lights: Lampen, die auch in diesen Bildern leuchten
  nah(R, scene, cam, objs, lights, y0) {
    if (this.sparsam) return;
    const S = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, S.x >> 1), h = Math.max(2, S.y >> 1), L = 2;
    if (!this.pr) { const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.pr = new THREE.WebGLRenderTarget(w, h, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.ub = new THREE.WebGLRenderTarget(w, h, { ...o, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
      this.vc = new THREE.PerspectiveCamera(); this.vc.layers.set(L); this.u.uPr.value = this.pr.texture; this.u.uUw.value = this.ub.texture; this.u.uUd.value = this.ub.depthTexture; this.u.uNah.value = 1; }
    if (this.pr.width !== w || this.pr.height !== h) { this.pr.setSize(w, h); this.ub.setSize(w, h); }
    for (const o of objs) o.traverse(c => c.layers.enable(L)); for (const l of lights) l.layers.enable(L);
    const sh = R.shadowMap.autoUpdate, col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(), v = this.vc, a = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0); R.shadowMap.autoUpdate = false; R.setClearColor(0, 0); cam.updateMatrixWorld();
    // Spiegelkamera: Ort, Blickziel und Oben an der Wasserfläche gespiegelt
    v.position.copy(cam.position); v.position.y = 2 * y0 - cam.position.y; a.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position); a.y = 2 * y0 - a.y; v.up.set(0, 1, 0).applyQuaternion(cam.quaternion).reflect(n); v.lookAt(a); v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    this.u.uPm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    { // Die nahe Schnittebene liegt schräg in der Wasserfläche: Was eingetaucht ist, spiegelt sich nicht
      const pl = new THREE.Plane(n, -y0 - 0.03).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4(), e = v.projectionMatrix.elements;
      q.x = (Math.sign(c.x) + e[8]) / e[0]; q.y = (Math.sign(c.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14]; c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; }
    R.setRenderTarget(this.pr); R.render(scene, v);
    const m = cam.layers.mask; cam.layers.set(L); R.setRenderTarget(this.ub); R.render(scene, cam); cam.layers.mask = m; this.u.uRes.value.set(1 / S.x, 1 / S.y, cam.near, cam.far);
    R.setRenderTarget(null); R.setClearColor(col, al); R.shadowMap.autoUpdate = sh;
  }
  // Feinheit von Netz und Schaumkarte, Bugwellen an oder aus (Qualitätsstufe)
  fein(seg, schaum, ringe) {
    if (seg !== this.seg) { const alt = this.m.geometry; this.m.geometry = this.netz(seg); alt.dispose(); this.u.uDk.value = 0.18 * this.g; } this.foam.groesse(schaum); this.u.uTx.value = 1 / schaum; this.u.uRi.value = ringe ? 1 : 0;
  }
  // Sparsam: ohne Spiegelbilder, ohne Durchscheinen und ohne das Nachrechnen des fernen Wassers. Für Handys und langsame Rechner
  // Schlicht: der Farbteil des Wassers kommt mit weniger Blicken in die Texturen aus. Für die niedrigste Stufe
  schlicht(an) { const d = this.m.material.defines ||= {}; if (('SCHLICHT' in d) === an) return; if (an) d.SCHLICHT = ''; else delete d.SCHLICHT; this.m.material.needsUpdate = true; }
  spare(an) { this.sparsam = an; this.u.uFe.value = an ? 0 : 1; this.u.uNah.value = an || !this.pr ? 0 : 1; }
  follow(x, z) { this.u.uC.value.set(Math.round(x / this.snap) * this.snap, Math.round(z / this.snap) * this.snap); }
  dab(x, z, r, v) {
    const s = WAKE / WAKE_M, cx = x * s, cz = z * s, R = r * s, x0 = Math.floor(cx - R), x1 = Math.ceil(cx + R), z0 = Math.floor(cz - R), z1 = Math.ceil(cz + R);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const q = 1 - ((i - cx) ** 2 + (j - cz) ** 2) / (R * R); if (q > 0) { const k = (j & 255) * WAKE + (i & 255), n = v * q * 255; if (n > this.wake[k]) this.wake[k] = n; } }
  }
  spawn(x, z, vx, vz, r, v, life) { if (this.parts.length < 260) this.parts.push({ x, z, vx, vz, r, v, life, t: 0 }); }
  // FFT der Windsee auf der Grafikkarte, dieselben Kaskaden wie die Physik
  sim(R, t) {
    const w = this.waves; if (!w?.fftOn) { this.u.uFft.value = 0; return; }
    if (!this.gpu) this.gpu = new GpuOzean(R);
    const key = `${w.cpu.N}:${w.cpu.kaskaden.length}:${w.seeHs}:${w.seeLp}:${w.seeAng}:${w.seeWind}`;
    if (!this.gpu.an || this.gpuKey !== key) { this.gpu.bauen(w.cpu); this.gpuKey = key; }
    this.gpu.sim(t); this.u.uFft.value = 1; this.u.uKas.value = this.gpu.kaskaden.length;
    const L = this.u.uKL.value; this.gpu.kaskaden.forEach((k, i) => { L.setComponent(i, k.L); this.u['uD' + i].value = k.disp.texture; this.u['uN' + i].value = k.nrm.texture; });
    this.nahM.material.uniforms = this.u;
  }
  tick(dt) {
    { const p = this.u.uPl.value, l = this.pl ||= p.clone(), v = dt > 0 ? Math.hypot(p.x - l.x, p.z - l.z) / dt : 0; l.copy(p); this.bv = (this.bv || 0) + (Math.min(1, v / 9) - (this.bv || 0)) * Math.min(1, dt * 6); this.u.uBv.value = this.bv; } // Tempo des Bretts durchs Wasser, 1 bei 9 m/s
    this.acc = (this.acc || 0) + dt * 36; const f = Math.floor(this.acc); this.acc -= f; const w = this.wake; /* die Schaumspur hinter dem Brett bleibt länger liegen */
    if (f) for (let i = 0; i < w.length; i++) if (w[i]) w[i] = w[i] > f ? w[i] - f : 0;
    this.parts = this.parts.filter(p => (p.t += dt) < p.life);
    for (const p of this.parts) { p.x += p.vx * dt; p.z += p.vz * dt; p.r += dt * 0.35; this.dab(p.x, p.z, p.r, p.v * (1 - p.t / p.life)); }
    this.wt.needsUpdate = true;
  }
}
