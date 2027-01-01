// Körper des Fahrers: ein durchgehendes Netz über 27 Knochen. Die Haltung kommt als Gelenkziele herein, dieses Modul
// rechnet daraus Wirbelsäule, Arme, Beine, Hände und Füße. Netz und Texturen baut tools/build_rider.py.
import * as THREE from 'three';
import { clamp } from './mathe.js';
import { V } from './vektor.js';
const UP = V(0, 1, 0), FW = V(0, 0, 1);
const Qn = () => new THREE.Quaternion(), M = new THREE.Matrix4(), va = V(), vb = V(), vc = V();
// Drehung, die das Achsenpaar (d0, s0) der Ruhelage auf (d, s) legt
function frame(out, d, s) { va.copy(d).normalize(); vb.copy(s).addScaledVector(va, -s.dot(va)); if (vb.lengthSq() < 1e-8) vb.set(va.y, va.z, va.x).addScaledVector(va, -(va.y * va.x + va.z * va.y + va.x * va.z)); vb.normalize(); vc.crossVectors(va, vb); M.makeBasis(vc, va, vb); return out.setFromRotationMatrix(M); }

let data = null;
export async function loadBody() {
  const url = n => new URL(`../assets/${n}`, import.meta.url).href, r = await fetch(url('rider.bin')); if (!r.ok) throw new Error('Fahrerfigur fehlt');
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), tl = new THREE.TextureLoader(), [map, bump] = await Promise.all([tl.loadAsync(url('rider.jpg')), tl.loadAsync(url('rider-bump.jpg'))]);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = bump.anisotropy = 4; data = { buf, base: 4 + n, head, map, bump }; return data;
}
function geo(p) {
  const g = new THREE.BufferGeometry(), A = (T, [o, n]) => new T(data.buf, data.base + o, n), at = (n, T, k, s, norm) => p[n] && g.setAttribute(s, new THREE.BufferAttribute(A(T, p[n]), k, norm));
  const q = A(Int16Array, p.pos), f = new Float32Array(q.length); for (let i = 0; i < f.length; i++) f[i] = q[i] / 32767 * 2; g.setAttribute('position', new THREE.BufferAttribute(f, 3));
  at('nor', Int8Array, 3, 'normal', true); at('si', Uint8Array, 4, 'skinIndex'); at('sw', Uint8Array, 4, 'skinWeight', true); at('uv', Uint16Array, 2, 'uv', true); at('col', Uint8Array, 3, 'color', true); at('lay', Uint8Array, 1, 'lay', true); at('len', Uint8Array, 1, 'len', true);
  g.setIndex(new THREE.BufferAttribute(A(Uint16Array, p.ix), 1)); return g;
}

export class Body {
  constructor() {
    const { head, map, bump } = data; this.g = new THREE.Group(); this.b = {}; this.J = {}; const bones = [], inv = [];
    for (const n in head.joints) { const b = new THREE.Bone(), j = this.J[n] = V(...head.joints[n]); b.position.copy(j); this.b[n] = b; bones.push(b); inv.push(new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z)); this.g.add(b); }
    this.sk = new THREE.Skeleton(bones, inv); const I = new THREE.Matrix4(), add = (n, m) => { const o = new THREE.SkinnedMesh(geo(head.parts[n]), m); o.bind(this.sk, I); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.g.add(o); return o; };
    this.skin = add('body', new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 3.4, roughnessMap: bump, roughness: 0.92, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x8aa0aa) }));
    this.skin.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vNht;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNht=uv;'); s.fragmentShader = 'varying vec2 vNht;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float nx=abs(fract(vNht.x*18.)-.5), ny=abs(fract(vNht.y*14.)-.5); float naht=smoothstep(.46,.5,max(nx,ny)); diffuseColor.rgb*=1.-naht*.16;`); };
    this.harness = add('harness', new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.32, metalness: 0.04 }));
    // Haare: neun Lagen, jede lässt weniger Strähnen durch. len läuft vom Haaransatz (0) zum vollen Haar (1) und bestimmt Grenze und Länge je Bildpunkt
    const S = 128, d = new Uint8Array(S * S); for (let i = 0, r = 9; i < d.length; i++) { r = r * 16807 % 2147483647; d[i] = r & 255; } const nt = new THREE.DataTexture(d, S, S, THREE.RedFormat); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = 4; nt.needsUpdate = true;
    const hm = new THREE.MeshStandardMaterial({ color: 0x4a3323, roughness: 0.55, envMapIntensity: 0.45, side: THREE.DoubleSide });
    hm.onBeforeCompile = s => { s.uniforms.hn = { value: nt }; s.vertexShader = 'attribute float lay,len;varying vec3 vH;varying vec2 vU;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=vec3(lay,len,position.y);vU=uv*4.;'); s.fragmentShader = 'uniform sampler2D hn;varying vec3 vH;varying vec2 vU;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float sw=(texture2D(hn,vU*vec2(.09,.05)).r-.5)*.05; vec2 hu=vU+vec2(sw,0.); float h1=texture2D(hn,hu*vec2(2.6,.16)).r,h2=texture2D(hn,hu*vec2(.8,.07)).r,h3=texture2D(hn,hu*vec2(.3,.045)).r,hs=h1*.45+h2*.35+h3*.2;
  float kante=smoothstep(.26,.62,vH.y+(h2-.5)*.13); if(hs<mix(.86,.2,kante)+vH.x*.42)discard; diffuseColor.rgb*=.34+.62*vH.x+.7*(hs-.5)+.25*(h1-.5);`); };
    this.hair = add('hair', hm); this.hair.castShadow = false;
    // Prallschutzweste: Schaumstege, Einfassung und Keil malt der Shader aus der Ruhelage
    const vm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }); vm.onBeforeCompile = s => { s.vertexShader = 'attribute float len;varying vec3 vR;varying float vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vL=(len-.5)*.08;'); s.fragmentShader = `varying vec3 vR;varying float vL;uniform vec3 wa,wb,wc;
  float steg(){float a=abs(vR.x),v=vR.z>0.?1.:0.; float q=(vR.y-1.135+a*mix(.12,-.3,v))/.047,k=abs(fract(q)-.5)*2.; float s=smoothstep(.98,.8,k)*smoothstep(.0,.011,abs(a-mix(.062,.0,v))); if(v>.5)s*=smoothstep(.0,.004,a-.002); return s*smoothstep(.006,.013,vL);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if(vL<0.)discard; float sg=steg(); float ob=smoothstep(1.325,1.327,vR.y+abs(vR.x)*mix(.12,-.3,step(0.,vR.z))); diffuseColor.rgb=mix(wa,wb,ob)*mix(.42,1.,sg); diffuseColor.rgb=mix(wc,diffuseColor.rgb,smoothstep(.0055,.0065,vL));`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float hb=steg()*.0034; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 gr=sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2); vec3 nn=abs(dt)*normal-gr; normal=normalize(mix(normal,normalize(nn),step(.45,dot(normalize(nn),normal)))); }`); Object.assign(s.uniforms, this.wf); }; this.wf = { wa: { value: new THREE.Color(0x1b232b) }, wb: { value: new THREE.Color(0xe2572b) }, wc: { value: new THREE.Color(0x0c1014) } }; this.vest = add('vest', vm); this.vest.visible = false;
    const J = this.J, X = head.axes, L = (a, b) => J[a].distanceTo(J[b]), D = (a, b) => V().subVectors(J[b], J[a]).normalize(); this.hook = V(...head.hook); this.rest = {}; this.len = {};
    for (const s of 'LR') {
      const r = this.rest[s] = { ua: D('ua' + s, 'fa' + s), fa: D('fa' + s, 'hand' + s), th: D('th' + s, 'sh' + s), sh: D('sh' + s, 'foot' + s), hand: D('hand' + s, 'fin' + s), kn: V(...X[s].knuckle), palm: V(...X[s].palm), toe: V(...X[s].toe), thumb: V(...X[s].thumb) };
      r.elb = V().crossVectors(r.ua, r.fa).normalize(); r.knee = V().crossVectors(FW, V().subVectors(J['foot' + s], J['th' + s])).normalize(); { const seit = V().copy(r.kn).multiplyScalar(Math.sign(r.kn.dot(r.thumb)) || 1); r.dA = V().addScaledVector(r.palm, 0.8).addScaledVector(r.hand, 0.45).addScaledVector(seit, 0.35).normalize(); r.dB = V().addScaledVector(r.palm, 0.25).addScaledVector(r.hand, 0.85).addScaledVector(seit, -0.25).normalize(); } /* Daumen beim Greifen: Grundglied und Endglied */
      this.len[s] = [L('ua' + s, 'fa' + s), L('fa' + s, 'hand' + s), L('th' + s, 'sh' + s), L('sh' + s, 'foot' + s)];
      const f = (d, a) => frame(Qn(), d, a).invert(); r.qUa = f(r.ua, r.elb); r.qFa = f(r.fa, r.elb); r.qTh = f(r.th, r.knee); r.qSh = f(r.sh, r.knee); r.qH = f(r.hand, r.kn); r.qFt = f(r.toe, UP);
    }
    this.r0 = frame(Qn(), UP, FW).invert(); this.q = { pel: Qn(), sp: Qn(), ch: Qn(), hd: Qn(), nk: Qn(), h: Qn(), t: Qn(), f: Qn() }; this.j = {}; for (const n of ['pel', 'che', 'head', 'hipL', 'hipR', 'shoL', 'shoR', 'elL', 'elR', 'hL', 'hR', 'knL', 'knR', 'fL', 'fR']) this.j[n] = V();
    this.curl = { L: 0.3, R: 0.3 }; this.t = 0;
  }
  put(n, pos, q) { this.b[n].position.copy(pos); if (q) this.b[n].quaternion.copy(q); }
  // Gelenk von Knochen "to", wenn "from" an pos mit Drehung q steht
  at(from, to, pos, q, out) { return out.subVectors(this.J[to], this.J[from]).applyQuaternion(q).add(pos); }
  limb(a, b, l1, l2, pole, mid) { // Zwei-Knochen-Kette, b wird bei Bedarf herangeholt
    const d = V().subVectors(b, a); let D = d.length(); const mx = (l1 + l2) * 0.998, mn = Math.abs(l1 - l2) + 0.06; if (D > mx || D < mn) { const n = clamp(D, mn, mx); if (D < 1e-4) d.set(0, -1, 0); else d.divideScalar(D); D = n; b.copy(a).addScaledVector(d, D); } else d.divideScalar(D);
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = V().copy(pole).addScaledVector(d, -pole.dot(d)); if (n.lengthSq() < 1e-6) n.set(d.y, d.z, d.x).addScaledVector(d, -(d.y * d.x + d.z * d.y + d.x * d.z)); n.normalize(); mid.copy(a).addScaledVector(d, x).addScaledVector(n, h); return n.cross(d); // Scharnierachse
  }
  // p: Gelenkziele, grip: Griffachse je Hand oder leer. o.free: Beine ziehen die Hüfte nicht, o.auf: Lot der Welt im Raum des Boards, hält den Kopf waagerecht,
  // o.rund: runder Rücken (+) oder Hohlkreuz (-), o.atem: Atemzug in Bogenmaß, o.hoch: gehobene Schultern in m, o.hand: Griff von oben (1) oder unten (-1) je Hand
  solve(p, grip = {}, o = {}, dt = 0.016) {
    const { J, j, q, rest, len } = this, lose = o.free, pz = V().copy(p.pel), cz = V().copy(p.che), pel = j.pel, up = V(), ax = V(), f = V(), uC = V(), ank = {}, sp = V(), ch = V(), nk = V(), rund = o.rund || 0;
    // Füße zeigen etwas auseinander, die Knie gehen mit
    const mitte = V().addVectors(p.fL, p.fR).multiplyScalar(0.5), knie = {}, zeh = {}; for (const s of 'LR') { const w = V().subVectors(p['f' + s], mitte).setY(0), l = w.length(); if (l > 1e-3) w.divideScalar(Math.max(l, 0.12)); knie[s] = V().copy(p.kn); zeh[s] = V().copy(p.kn); if (!lose) { knie[s].addScaledVector(w, 0.2); zeh[s].addScaledVector(w, 0.26); } ank[s] = V().copy(p['f' + s]); if (!o.free) ank[s].addScaledVector(UP, 0.079).addScaledVector(zeh[s], -0.035); }
    this.t += dt * 1.9; for (let z = 0; z < 3; z++) {
      up.subVectors(cz, pz).normalize(); ax.copy(p.ax).addScaledVector(up, -p.ax.dot(up)).normalize(); f.crossVectors(ax, up); const leg = V().copy(mitte).sub(pz).normalize();
      // Becken folgt halb den Knien und kippt etwas zu den Beinen, die Brust hält dagegen
      const fp = V().copy(p.kn).addScaledVector(up, -p.kn.dot(up)); if (lose || fp.lengthSq() < 0.05) fp.copy(f); else fp.normalize().lerp(f, 0.5); const uP = V().copy(up).addScaledVector(leg, o.free ? 0 : -0.35).normalize(); uC.copy(up).addScaledVector(up, 0.7).addScaledVector(uP, -0.7).normalize(); uP.addScaledVector(f, -0.7 * rund).normalize();
      uC.addScaledVector(f, (o.atem ?? Math.sin(this.t) * 0.012) + 0.7 * rund).normalize(); frame(q.pel, uP, fp).multiply(this.r0); frame(q.ch, uC, f).multiply(this.r0); q.sp.copy(q.pel).slerp(q.ch, 0.5); pel.copy(pz);
      if (!o.free) for (let i = 0; i < 3; i++) for (const s of 'LR') { const h = this.at('pelvis', 'th' + s, pel, q.pel, va.set(0, 0, 0)), L = (len[s][2] + len[s][3]) * 0.992, D = h.distanceTo(ank[s]); if (D > L) pel.addScaledVector(vb.subVectors(ank[s], h).divideScalar(D), (D - L) * 0.8); }
      this.at('pelvis', 'spine', pel, q.pel, sp); this.at('spine', 'chest', sp, q.sp, ch); this.at('chest', 'neck', ch, q.ch, nk);
      if (!z) { const f = this.frei ||= { haken: V(), schulter: V() }; f.haken.copy(this.hook).sub(J.pelvis).applyQuaternion(q.pel).add(pel); f.schulter.copy(this.at('chest', 'uaL', ch, q.ch, va)).add(this.at('chest', 'uaR', ch, q.ch, vb)).multiplyScalar(0.5); } // Haltung, bevor die Arme am Oberkörper ziehen: Nach ihr richtet sich die Bar beim Kiten
      // Wer festhält, bleibt dran: Reicht ein Arm nicht bis zum Griff, kommt der Oberkörper mit
      const e = V(); if (!lose && z < 2) for (const s of 'LR') { if (!grip[s]) continue; const S = this.at('chest', 'ua' + s, ch, q.ch, va), h = p['h' + s], D = h.distanceTo(S), mx = len[s][0] + len[s][1] + 0.085; if (D > mx) e.addScaledVector(vb.subVectors(h, S).divideScalar(D), (D - mx) * 0.75); } if (e.lengthSq() < 4e-5) break; cz.add(e); pz.addScaledVector(e, 0.5);
    }
    this.put('pelvis', pel, q.pel); this.put('spine', sp, q.sp); this.put('chest', ch, q.ch);
    // Kopf: Blickrichtung, begrenzt gegen die Brust. Die Augen bleiben waagerecht, auch wenn das Board kippt
    const lk = V().copy(p.look).normalize(), cf = V(0, 0, 1).applyQuaternion(q.ch), a = lk.angleTo(cf); if (a > 1.25) lk.lerp(cf, 1 - 1.25 / a).normalize(); const hu = V().copy(uC).lerp(o.auf || UP, o.free ? 0 : o.lot ?? 0.7).normalize(); hu.addScaledVector(lk, -hu.dot(lk)).normalize(); const hf = V().copy(lk); frame(q.hd, hu, hf).multiply(this.r0); q.nk.copy(q.ch).slerp(q.hd, 0.5); const hp = this.at('neck', 'head', nk, q.nk, j.head); this.put('neck', nk, q.nk); this.put('head', hp, q.hd);
    for (const s of 'LR') {
      const r = rest[s], l = len[s], S = s === 'L' ? 1 : -1; this.at('pelvis', 'th' + s, pel, q.pel, j['hip' + s]); let n = this.limb(j['hip' + s], ank[s], l[2], l[3], o['kn' + s] || knie[s], j['kn' + s]); const shd = V().subVectors(ank[s], j['kn' + s]), toe = lose ? V().copy(shd).normalize().addScaledVector(V().crossVectors(n, shd).normalize(), 0.55) : zeh[s].setY(0).normalize(), fu = lose ? V().crossVectors(shd, n).normalize().negate().addScaledVector(shd, -0.4) : V(0, 1, 0);
      // Tief in der Hocke gibt das Sprunggelenk nicht weiter nach, dann hebt sich die Ferse über dem Ballen
      if (!lose) { const vor = Math.atan2(-shd.dot(toe), -shd.y), zu = clamp(vor - 0.62, 0, 0.75) * 0.8; if (zu > 0.01 && shd.y < 0) { const w = Math.sin(zu), c = Math.cos(zu), k = V().copy(ank[s]); k.addScaledVector(toe, 0.14 * (1 - c) + 0.07 * w).y += 0.14 * w - 0.07 * (1 - c); ank[s].copy(k); fu.set(0, c, 0).addScaledVector(toe, w); toe.multiplyScalar(c).y -= w; n = this.limb(j['hip' + s], ank[s], l[2], l[3], o['kn' + s] || knie[s], j['kn' + s]); shd.subVectors(ank[s], j['kn' + s]); } }
      j['f' + s].copy(ank[s]); this.put('th' + s, j['hip' + s], frame(q.t, V().subVectors(j['kn' + s], j['hip' + s]), n).multiply(r.qTh)); this.put('sh' + s, j['kn' + s], frame(q.t, shd, n).multiply(r.qSh)); this.put('foot' + s, ank[s], frame(q.t, toe, fu).multiply(r.qFt));
      // Schulter geht mit dem Arm mit
      const h = V().copy(p['h' + s]), cl = this.at('chest', 'clav' + s, ch, q.ch, V()), cd = V().subVectors(J['ua' + s], J['clav' + s]), cl0 = V().copy(cd).applyQuaternion(q.ch).normalize(), want = V().subVectors(h, cl).normalize(), c1 = V().copy(cl0).addScaledVector(want, 0.5).addScaledVector(uC, (o.hoch || 0) * 5).normalize(); q.t.setFromUnitVectors(cl0, c1).multiply(q.ch); this.put('clav' + s, cl, q.t); const sho = j['sho' + s].copy(cd).applyQuaternion(q.t).add(cl);
      // Arm: Bei einem Griff liegt die Faust um die Achse, das Handgelenk also ein Stück davor
      const g = grip[s], hd = V().subVectors(h, sho).normalize(), kn = V(); let wr = h; const el = V().copy(o['el' + s] || p.el); if (!o['el' + s]) el.addScaledVector(ax, 0.35 * S);
      if (g) { hd.addScaledVector(g, -hd.dot(g)).normalize(); kn.copy(g); wr = V(); } let na;
      for (let i = 0; i < (g ? 2 : 1); i++) {
        if (g) { // Von oben greifen, an stehenden Achsen mit dem Daumen nach oben. Das Vorzeichen der Knöchelachse entscheidet, eine Schwelle verhindert Springen
          const sg = this['sg' + s] || 1, hin = Math.abs(g.y) > 0.8 ? V().copy(ax).multiplyScalar(-S) : V(0, -(o.hand?.[s] || 1), 0); kn.copy(g).multiplyScalar(sg); frame(q.h, hd, kn).multiply(r.qH);
          if (hin.dot(V().copy(r.palm).applyQuaternion(q.h)) < (this['sg' + s] ? -0.2 : 0)) { this['sg' + s] = -sg; kn.negate(); frame(q.h, hd, kn).multiply(r.qH); } else this['sg' + s] = sg;
          wr.copy(h).addScaledVector(V().copy(r.hand).multiplyScalar(0.078).addScaledVector(r.palm, 0.031).applyQuaternion(q.h), -1); }
        na = this.limb(sho, wr, l[0], l[1], el, j['el' + s]); frame(q.f, V().subVectors(wr, j['el' + s]), na).multiply(r.qFa); if (g && !i) { const e = V().subVectors(wr, j['el' + s]).normalize(); hd.lerp(e.addScaledVector(g, -e.dot(g)).normalize(), 0.6).normalize(); }
      }
      this.put('ua' + s, sho, frame(q.t, V().subVectors(j['el' + s], sho), na).multiply(r.qUa));
      if (g) { frame(q.h, hd, kn).multiply(r.qH); q.t.copy(q.f).invert().multiply(q.h); const w = vb.set(q.t.x, q.t.y, q.t.z).dot(r.fa), m = Math.hypot(w, q.t.w) || 1; q.t.set(r.fa.x * w / m, r.fa.y * w / m, r.fa.z * w / m, q.t.w / m); if (q.t.w < 0) q.t.set(-q.t.x, -q.t.y, -q.t.z, -q.t.w); q.t.slerp(Q0, 0.5); q.f.multiply(q.t); } else q.h.copy(q.f); // Hälfte der Handdrehung kommt aus dem Unterarm
      this.put('fa' + s, j['el' + s], q.f); j['h' + s].copy(wr); this.put('hand' + s, wr, q.h);
      const c = this.curl[s] += ((g ? 1 : o.fist ?? 0.22) - this.curl[s]) * (1 - Math.exp(-dt * 12)), bend = (k, par, qp, ang, axis) => { const P = this.at(par, k, this.b[par].position, qp, V()), Qk = Qn().copy(qp).multiply(q.t.setFromAxisAngle(axis, ang)); this.put(k, P, Qk); return Qk; }, cv = this.cv ||= {}; cv[s] ||= Math.sign(V().crossVectors(r.kn, r.hand).dot(r.palm)) || 1;
      const q1 = bend('fin' + s, 'hand' + s, q.h, cv[s] * 1.15 * c, r.kn); bend('tip' + s, 'fin' + s, q1, cv[s] * 1.55 * c, r.kn);
      // Der Daumen legt sich gegenüber den Fingern um die Achse
      const dau = (k, par, qp, ziel) => { const P = this.at(par, k, this.b[par].position, qp, V()), Qk = Qn().copy(q.h).multiply(q.t.setFromUnitVectors(r.thumb, ziel)); this.put(k, P, Qk); return Qk; }, d0 = V().copy(r.thumb).lerp(r.dA, c).normalize(), q2 = dau('tha' + s, 'hand' + s, q.h, d0); dau('thb' + s, 'tha' + s, q2, V().copy(r.thumb).addScaledVector(r.palm, 0.15).lerp(r.dB, c).normalize());
    }
    j.che.addVectors(j.shoL, j.shoR).multiplyScalar(0.5); this.qp = q.pel; this.hookAt = (this.hookAt || V()).copy(this.hook).sub(J.pelvis).applyQuaternion(q.pel).add(pel);
  }
}
const Q0 = new THREE.Quaternion();
