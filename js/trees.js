// Bäume und Gras. Jeder Baum entsteht einmal als echtes Modell aus Ästen und Blättern und wird aus acht Richtungen
// in einen Atlas gemalt, mit Farbe, Richtung der Oberfläche und Tiefe. In der Landschaft steht dann nur noch ein Schild,
// das sich zur Kamera dreht, die beiden nächsten Ansichten überblendet und trotzdem Licht von der richtigen Seite bekommt
import * as THREE from 'three';
import { landU, CLOUD, canvas, rnd } from './world.js';

const VIEWS = 8, TW = 256, TH = 384, KINDS = ['fichte', 'buche', 'esche', 'busch', 'eiche']; export const atlas = { uA: { value: null }, uN: { value: null } };
export const marks = []; // Standorte für die Schatten am Boden

// ---------- Modelle ----------
function model(kind) {
  let s = 7 + KINDS.indexOf(kind) * 131; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, rr = a => (r() * 2 - 1) * a, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const p = [], n = [], c = [], u = [], ix = [], a = V(), b = V(), t = V();
  const leaf = (o, d, l, w, nor, col, ao) => { // Blatt oder Zweig: längs d, quer dazu zufällig gedreht
    a.copy(d).normalize(); b.set(rr(1), rr(1), rr(1)).cross(a).normalize(); const k = p.length / 3, q = 0.8 + r() * 0.4; nor.normalize(); for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { t.copy(o).addScaledVector(b, x * w / 2).addScaledVector(a, y * l); p.push(t.x, t.y, t.z); n.push(nor.x, nor.y, nor.z); c.push(col[0] * q, col[1] * q, col[2] * q, ao); u.push(x, y * 2 - 1); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const wood = (o, e, r0, r1, col, bend = 0) => { const N = 5, M = bend ? 5 : 1, ax = V().subVectors(e, o), l = ax.length(), sx = V(1, 0.01, 0).cross(ax).normalize(), sz = V().crossVectors(ax, sx).normalize(), k = p.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const w = i / N * 6.283, v = j / M, q = lerp(r0, r1, v), f = 0.75 + r() * 0.5; t.copy(o).addScaledVector(ax, v); t.y += Math.sin(v * Math.PI) * bend * l; const nx = V().addScaledVector(sx, Math.cos(w)).addScaledVector(sz, Math.sin(w)); t.addScaledVector(nx, q); p.push(t.x, t.y, t.z); n.push(nx.x, nx.y, nx.z); c.push(col[0] * f, col[1] * f, col[2] * f, 0.75); u.push(0, 0); if (i < N && j < M) { const m = k + j * (N + 1) + i; ix.push(m, m + 1, m + N + 1, m + 1, m + N + 2, m + N + 1); } } }, lerp = (x, y, v) => x + (y - x) * v;
  let W, H;
  if (kind === 'fichte') {
    W = 7.6; H = 20; wood(V(0, 0, 0), V(0, H * 0.97, 0), 0.26, 0.02, [0.09, 0.062, 0.045]);
    for (let i = 0; i < 58; i++) { const v = i / 57, y = 1.5 + v * (H - 2), L = (3.5 * (1 - v) ** 0.8 + 0.22), m = v > 0.9 ? 5 : 8; for (let j = 0; j < m; j++) { const an = (j + r() * 0.7) / m * 6.283 + i * 1.7, l = L * (0.72 + r() * 0.36), d = V(Math.cos(an), 0, Math.sin(an)), sd = V(-d.z, 0, d.x), at = q => V(0, y + 0.1 - l * 0.42 * q + l * 0.2 * q * q, 0).addScaledVector(d, l * q);
      for (let e = 0.12; e < 1; e += 0.13 / l) { const o = at(e), g = 0.5 + r() * 0.5; for (const z of [-1, 1]) leaf(o, V().copy(sd).multiplyScalar(z * 0.8).addScaledVector(d, 0.75).add(V(rr(0.2), -0.55 + rr(0.25), rr(0.2))), (0.3 + 0.42 * (1 - e)) * (0.7 + r() * 0.5) * Math.min(1, 0.35 + l * 0.3), 0.19, V().copy(d).multiplyScalar(0.75).add(V(rr(0.35), 0.55 + rr(0.3), rr(0.35))), [0.024 + 0.022 * g + 0.021 * e, 0.048 + 0.038 * g + 0.030 * e, 0.026 + 0.015 * g], (0.14 + 0.86 * e ** 0.9) * (0.75 + 0.25 * v)); } } }
    leaf(V(0, H - 0.9, 0), V(0, 1, 0), 0.9, 0.12, V(0, 1, 0), [0.05, 0.1, 0.04], 1);
  } else {
    // Laubbaum: ein paar starke Äste tragen je eine eigene Teilkrone, darauf sitzen die Laubballen. So wird der Umriss unregelmäßig und zwischen den Teilkronen liegen Schatten
    // W, H: Maß des Bildes, cy, rx, ry: Mitte und Halbmesser der Krone, m: Teilkronen, n: Laubballen mit Halbmesser b, l: Blätter je Ballen, s: Blattgröße, k: Farbe, t: Stamm
    const o = { buche: { W: 11, H: 13, cy: 6.9, rx: 3.8, ry: 5.0, m: 11, n: 74, b: [0.6, 1.25], l: 400, s: 0.25, k: [0.076, 0.128, 0.030], bark: [0.085, 0.070, 0.055], t: 0.24 }, esche: { W: 7.6, H: 14, cy: 7.4, rx: 2.3, ry: 5.9, m: 11, n: 70, b: [0.45, 0.95], l: 360, s: 0.22, k: [0.100, 0.146, 0.046], bark: [0.16, 0.145, 0.12], t: 0.17 }, eiche: { W: 14, H: 11.5, cy: 5.9, rx: 5.2, ry: 4.4, m: 13, n: 84, b: [0.7, 1.35], l: 390, s: 0.28, k: [0.066, 0.108, 0.028], bark: [0.075, 0.062, 0.05], t: 0.36 }, busch: { W: 5.2, H: 3.4, cy: 1.1, rx: 1.9, ry: 1.35, m: 9, n: 40, b: [0.3, 0.62], l: 330, s: 0.14, k: [0.084, 0.118, 0.040], bark: [0.08, 0.06, 0.045], t: 0.05 } }[kind]; ({ W, H } = o); const low = kind === 'busch', top = o.cy + o.ry * 0.45;
    if (!low) { wood(V(0, -0.2, 0), V(0.15, o.cy - o.ry * 0.3, 0.1), o.t * 1.25, o.t * 0.8, o.bark, 0.001); wood(V(0.15, o.cy - o.ry * 0.3, 0.1), V(0, top, 0), o.t * 0.8, 0.04, o.bark, 0.001); }
    const L = [], d = V(), tw = V(), tc = V(), tl = V(), tn = V(); for (let i = 0; i < o.m; i++) { const y = i ? 0.86 - 1.62 * (i - 0.5) / (o.m - 1) + rr(0.12) : 0.62, an = i * 2.39996 + rr(0.5), h = i ? Math.sqrt(Math.max(0.05, 1 - y * y)) * (0.42 + 0.30 * r()) : 0.08, c = V(Math.cos(an) * h * o.rx, o.cy + y * o.ry * 0.76, Math.sin(an) * h * o.rx), R = o.rx * (0.43 + 0.24 * r()) * (i ? 1 - 0.28 * Math.abs(y) : 0.85); if (low) c.y = Math.max(c.y, R * 0.7); L.push({ c, R, tint: 0.88 + r() * 0.24, yel: rr(0.010), i: 1 / (R + 0.45) ** 2 }); wood(low ? V(rr(0.2), 0, rr(0.2)) : V(0.06, Math.max(o.cy - o.ry * 0.72, Math.min(top - 0.4, c.y - 1.5 - h * 1.4)), 0.05), c, o.t * 0.5, 0.05, o.bark, 0.07); }
    for (let i = 0; i < o.n; i++) { const { c: C, R, tint, yel } = L[i % L.length], a1 = r() * 6.283, y = 1 - 1.75 * r(), h = Math.sqrt(1 - y * y), f = R * (0.62 + 0.42 * r()), B = lerp(o.b[0], o.b[1], r() * r()), q = V(C.x + Math.cos(a1) * h * f, C.y + y * f * 0.92, C.z + Math.sin(a1) * h * f); if (low) q.y = Math.max(q.y, B * 0.5); wood(C, q, o.t * 0.16, 0.015, o.bark, 0.05);
      for (let e = 0; e < o.l; e++) { d.set(rr(1), rr(1), rr(1)); const dl = d.lengthSq(); if (dl > 1 || dl < 0.01) { e--; continue; } d.normalize(); const g = 0.35 + 0.75 * Math.sqrt(r()) * (0.8 + 0.4 * r()), w = tw.copy(q).addScaledVector(d, B * g); w.y -= B * 0.18 * g * g; if (w.y < 0.05) continue;
        let tief = 9; for (let j = 0; j < L.length; j++) { const l = L[j], X = w.x - l.c.x, Y = w.y - l.c.y, Z = w.z - l.c.z, k = (X * X + Y * Y + Z * Z) * l.i; if (k < tief) tief = k; } tief = Math.sqrt(tief); /* wie weit außen das Blatt in der nächsten Teilkrone sitzt */ const cr = tc.set(w.x / o.rx, (w.y - o.cy) / o.ry, w.z / o.rx), lo = tl.subVectors(w, C).normalize(), nor = tn.copy(d).multiplyScalar(0.55).addScaledVector(lo, 0.7).addScaledVector(cr, 0.35); nor.x += rr(0.35); nor.y += rr(0.35) + 0.15; nor.z += rr(0.35);
        leaf(w, d.set(rr(1), rr(1) - 0.25, rr(1)), o.s * (0.7 + r() * 0.6), o.s * 0.66, nor, [(o.k[0] + yel) * tint, o.k[1] * tint, o.k[2] * tint], Math.min(1, (0.10 + 0.90 * Math.min(1, tief) ** 2.2) * (0.62 + 0.38 * (lo.y * 0.5 + 0.5)) * (0.6 + 0.4 * (cr.y * 0.5 + 0.5)) * (0.55 + 0.45 * Math.min(1, g * 1.1)) * 1.3)); } }
  }
  const G = new THREE.BufferGeometry(); for (const [k, d, l] of [['position', p, 3], ['normal', n, 3], ['tint', c, 4], ['uv', u, 2]]) G.setAttribute(k, new THREE.Float32BufferAttribute(d, l)); G.setIndex(ix); return { G, W, H };
}
// Alle Ansichten malen: Farbe als Wurzel und mit Deckung vorgerechnet, damit kleine Stufen keine dunklen Ränder bekommen
export function bakeTrees(R) {
  if (atlas.uA.value) return; const rt = new THREE.WebGLRenderTarget(TW * VIEWS, TH * KINDS.length, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0, 60), keep = [R.autoClear, R.getClearColor(new THREE.Color()), R.getClearAlpha()];
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: 'in vec4 tint; out vec4 c; out vec3 n; out vec2 q; void main(){ c=tint; q=uv; n=(modelViewMatrix*vec4(normal,0.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'layout(location=0) out vec4 A; layout(location=1) out vec4 B; in vec4 c; in vec3 n; in vec2 q; void main(){ if(abs(q.x)>1.02-q.y*q.y*.9) discard; A=vec4(sqrt(clamp(c.rgb*2.,0.,1.)),1.); B=vec4(normalize(n)*.5+.5,c.a); }' });
  R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.autoClear = false;
  KINDS.forEach((kind, j) => { const { G, W, H } = model(kind), o = new THREE.Mesh(G, m); o.frustumCulled = false; sc.add(o); Object.assign(cam, { left: -W / 2, right: W / 2, top: H * 1.02, bottom: -H * 0.005 }); cam.position.z = 30; cam.updateProjectionMatrix(); for (let i = 0; i < VIEWS; i++) { o.rotation.y = -i / VIEWS * Math.PI * 2; rt.viewport.set(i * TW, j * TH, TW, TH); rt.scissor.copy(rt.viewport); R.setRenderTarget(rt); R.render(sc, cam); } sc.remove(o); G.dispose(); });
  R.setRenderTarget(null); R.autoClear = keep[0]; R.setClearColor(keep[1], keep[2]); m.dispose(); [atlas.uA.value, atlas.uN.value] = rt.textures; rt.textures.forEach(t => { t.anisotropy = 4; });
}

// ---------- In der Landschaft ----------
const flat = new THREE.PlaneGeometry(1, 1); flat.translate(0, 0.5, 0);
const mats = {}; const board = sway => mats[sway] ||= (() => {
  const m = new THREE.MeshLambertMaterial({ alphaTest: 0.36, alphaToCoverage: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => `baum-${sway}`;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, landU, atlas); s.vertexShader = 'attribute vec2 aT; varying vec4 vU; varying vec3 vI,vR,vD; varying float vF,vH; uniform float uLt;\n' + s.vertexShader.replace('#include <begin_vertex>', `
    vI=instanceMatrix[3].xyz; vec2 d=cameraPosition.xz-vI.xz; d/=max(length(d),.01); vD=vec3(d.x,0.,d.y); vR=vec3(d.y,0.,-d.x); vH=uv.y;
    float f=fract((atan(d.x,d.y)+aT.y)/6.2831853+1.)*${VIEWS}., a=floor(f); vF=smoothstep(.25,.75,f-a); vec2 q=vec2(uv.x*.98+.01,uv.y*.985+.004);
    vU=vec4((mod(a,${VIEWS}.)+q.x)/${VIEWS}.,(mod(a+1.,${VIEWS}.)+q.x)/${VIEWS}.,(aT.x+q.y)/${KINDS.length}.,0.);
    float w=${sway.toFixed(3)}*uv.y*uv.y*(sin(uLt*1.7+vI.x*.13+vI.z*.09)+.5*sin(uLt*4.1+vI.x)); vec3 transformed=vR*position.x+vec3(0.,position.y,0.); transformed.xz+=vR.xz*w*.1;`);
    s.fragmentShader = 'uniform sampler2D uA,uN; varying vec4 vU; varying vec3 vI,vR,vD; varying float vF,vH;\n' + CLOUD + '\n' + s.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec4 ta=mix(texture2D(uA,vU.xz),texture2D(uA,vU.yz),vF), tn=mix(texture2D(uN,vU.xz),texture2D(uN,vU.yz),vF); float cv=max(ta.a,.004), lod=max(0.,log2(length(fwidth(vU.xz*vec2(${TW * VIEWS}.,${TH * KINDS.length}.)))));
    vec3 tc=ta.rgb/cv; float ao=clamp(tn.a/cv,0.,1.); diffuseColor.rgb*=tc*tc*.5*(1.+(texture2D(uNz,vU.xz*vec2(22.,15.)).g-.5)*1.1*(1.-smoothstep(-.5,1.5,log2(length(fwidth(vU.xz*vec2(22.,15.)*256.)))-1.)))*cloudSh(vI.xz)*mix(.42,1.62,ao)*mix(.66,1.,smoothstep(0.,.35,vH)); diffuseColor.a=ta.a*(1.+.22*min(lod,4.))*(1.-smoothstep(.6,1.4,lod)*smoothstep(.93,.95,vH)); /* von fern mischt sich oben die Nachbarreihe hinein */`)
    .replace('#include <normal_fragment_begin>', `vec3 no=tn.xyz/cv*2.-1.; no=vR*no.x+vec3(0.,no.y,0.)+vD*no.z; vec3 normal=normalize((viewMatrix*vec4(no,0.)).xyz);
    #if NUM_DIR_LIGHTS > 0
      normal=normalize(normal+.5*directionalLights[0].direction); /* Blätter lassen Licht durch, die Schattenseite wird nicht hart */
    #endif
    vec3 nonPerturbedNormal=normal;`); }; return m; })();
// Bäume setzen: place liefert [x, y, z, Größe] oder nichts. laub mischt runde und schlanke Kronen
export function trees(kind, w, h, n, place, sway = 0.12, lum = 1) {
  const g = flat.clone(), T = new Float32Array(n * 2), m = new THREE.InstancedMesh(g, board(sway), n), M = new THREE.Matrix4(), c = new THREE.Color(), one = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3(); let k = 0;
  for (let i = 0; i < n * 14 && k < n; i++) { const q = place(); if (!q) continue; const u = rnd(), e = kind === 'laub' && u < 0.27, ei = kind === 'laub' && u > 0.66, row = kind === 'laub' ? (e ? 2 : ei ? 4 : 1) : KINDS.indexOf(kind), s = (q[3] || 1) * (0.62 + rnd() * 0.72), W = w * s * (e ? 0.72 : ei ? 1.42 : 1.1), v = 0.82 + rnd() * 0.46, y = (rnd() - 0.5) * 0.3; P.set(q[0], q[1] - 0.12, q[2]); Z.set(W, h * s * (0.88 + rnd() * 0.24) * (e ? 1.16 : ei ? 0.94 : 1.04), W); m.setMatrixAt(k, M.compose(P, one, Z)); m.setColorAt(k, c.setRGB(v * (1 + y), v, v * (1 - y * 0.6)).multiplyScalar(lum)); T[k * 2] = row; T[k * 2 + 1] = rnd() * 6.283; marks.push([q[0], q[2], W * 0.36]); k++; }
  g.setAttribute('aT', new THREE.InstancedBufferAttribute(T, 2)); m.count = k; m.frustumCulled = false; return m;
}
// Schatten aller Bäume von oben, im Bereich der Höhenkarte
export function shadeMap(b) {
  const D = 1024, d = new Uint8Array(D * D), sx = D / b[2], sz = D / b[3]; for (const [x, z, r] of marks) { const cx = (x - b[0]) * sx, cz = (z - b[1]) * sz, rx = Math.max(1, r * sx * 1.25), ry = Math.max(1, r * sz * 1.25); if (cx < -rx || cz < -ry || cx > D + rx || cz > D + ry) continue; for (let j = Math.max(1, Math.floor(cz - ry)); j <= Math.min(D - 2, cz + ry); j++) for (let i = Math.max(1, Math.floor(cx - rx)); i <= Math.min(D - 2, cx + rx); i++) { const q = 1 - ((i - cx) / rx) ** 2 - ((j - cz) / ry) ** 2; if (q > 0) { const k = j * D + i; d[k] = Math.min(255, d[k] + 235 * Math.min(1, q * 1.5)); } } }
  marks.length = 0; const t = new THREE.DataTexture(d, D, D, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// Streifen aus feinen Halmen, oben unregelmäßig, damit benachbarte Büschel ineinander wachsen
export const grassTex = () => canvas(512, 160, (g, W, H) => { const hi = Array.from({ length: 12 }, () => 0.35 + rnd() * 0.65); for (let i = 0; i < 760; i++) { const u = 0.05 + rnd() * 0.9, e = Math.min(1, Math.min(u - 0.03, 0.97 - u) * 6), q = u * 10, x = u * W, l = H * (0.22 + 0.76 * rnd() ** 0.7) * (hi[Math.floor(q)] * (1 - q % 1) + hi[Math.floor(q) + 1] * (q % 1)) * (0.25 + 0.75 * e), b = (rnd() - 0.4) * l * 0.75, k = 88 + rnd() * 62, y = rnd() * 0.1, f = g.createLinearGradient(0, H, 0, H - l); f.addColorStop(0, `rgb(${k * 0.72 | 0},${k * 0.74 | 0},${k * 0.45 | 0})`); f.addColorStop(0.5, `rgb(${k * (0.94 + y) | 0},${k | 0},${k * 0.58 | 0})`); f.addColorStop(1, `rgb(${k * 1.24 | 0},${k * 1.18 | 0},${k * 0.8 | 0})`); g.strokeStyle = f; g.lineWidth = 1.2 + rnd() * 1.3; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + b * 0.2, H - l * 0.65, x + b, H - l); g.stroke(); } });
