// Spielablauf, Fahrphysik, Kamera, Steuerung, Ton
import * as THREE from 'three';
import { Waves, SEA } from './waves.js';
import { Sky, Water, SPOTS, buildLand, landU } from './world.js';
import { Rider, buildCraft, poseRider } from './rider.js';
const $ = i => document.getElementById(i), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 9.81, UP = V(0, 1, 0), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// ---------- Auswahl ----------
const SPORTS = {
  surf: { n: 'Surfen', act: 'Paddeln', hint: { meer: 'Halte Paddeln, wenn die Welle kommt. Dann schräg vor dem Weißwasser an der grünen Schulter entlangfahren.', see: 'Stehende Welle im Fluss: Nase gegen die Strömung halten und zwischen den Mauern hin und her carven.' } },
  wind: { n: 'Windsurfen', act: 'Sprung', hint: { meer: 'Quer zum Wind ins Gleiten kommen und die Brandungswellen als Rampe nutzen.', see: 'Flaches Wasser, thermischer Wind: ideal für Topspeed und schnelle Halsen.' }, K: 0.0235, CL: 1.12, hump: 0.075, plane: 3.6, c0: 0.4, c2: 0.0185, turn: 1.15, jump: 4.8, grav: 8.8 },
  kite: { n: 'Kitesurfen', act: 'Sprung', hint: { meer: 'Sprung halten schickt den Kite nach oben, bei 12 Uhr loslassen. In der Luft dreht der Stick, noch einmal Sprung fliegt einen Kiteloop.', see: 'Glattes Wasser für hohe Sprünge und saubere Landungen vor Bergkulisse.' }, K: 0.027, CL: 1.15, hump: 0.055, plane: 3, c0: 0.45, c2: 0.021, turn: 1.45, jump: 10.6, grav: 5.4 },
  wing: { n: 'Wingfoil', act: 'Sprung', hint: { meer: 'Ab etwa 15 km/h hebt das Board ab und schwebt über den Wellen.', see: 'Lautlos über den See foilen. Läuft auch bei wenig Wind.' }, K: 0.0205, CL: 1.15, hump: 0.05, plane: 4, c0: 0.42, c2: 0.0125, turn: 1.05, jump: 5, grav: 8.2, foil: 1 },
  sup: { n: 'SUP', act: 'Paddeln', hint: { meer: 'Paddeln halten, lenken und die Dünung zum Anschieben nutzen.', see: 'Ruhig über den See gleiten und die Bojen abfahren.' } },
};
const OPT = { sport: Object.fromEntries(Object.entries(SPORTS).map(([k, s]) => [k, s.n])), spot: { meer: 'Meer', see: 'Binnenland' }, wind: { 12: 'Leicht', 18: 'Frisch', 25: 'Stark', 33: 'Sturm' }, light: { tag: 'Sonnig', abend: 'Abend', grau: 'Bedeckt' } };
let cfg = { sport: 'kite', spot: 'meer', wind: 18, light: 'tag' }, best = {}, muted = false;
try { Object.assign(cfg, JSON.parse(localStorage.getItem('luv-cfg') || '{}')); best = JSON.parse(localStorage.getItem('luv-best') || '{}'); } catch { }
const save = () => { try { localStorage.setItem('luv-cfg', JSON.stringify(cfg)); localStorage.setItem('luv-best', JSON.stringify(best)); } catch { } };

// ---------- Szene ----------
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = matchMedia('(pointer:coarse)').matches; let pr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(pr);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 9000), waves = new Waves(), sky = new Sky(R, scene), water = new Water(scene, sky, waves, phone ? 210 : 270);
const pivot = new THREE.Group(), craftG = new THREE.Group(); pivot.add(craftG); scene.add(pivot); const rider = new Rider();
const resize = () => { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
// Gischt
const NP = 1100, sp = { p: new Float32Array(NP * 3), a: new Float32Array(NP * 2), v: new Float32Array(NP * 3), l: new Float32Array(NP), m: new Float32Array(NP), i: 0 };
const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp.p, 3)); sg.setAttribute('a', new THREE.BufferAttribute(sp.a, 2));
const spray = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 }, c: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'attribute vec2 a;varying float o;uniform float h;void main(){vec4 m=viewMatrix*vec4(position,1.);o=a.y*smoothstep(1.5,5.,-m.z);gl_Position=projectionMatrix*m;gl_PointSize=min(a.x*h/max(.4,-m.z),90.);}', fragmentShader: 'varying float o;uniform vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.1,r)*o;if(a<.01)discard;gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); spray.frustumCulled = false; spray.renderOrder = 5; scene.add(spray);
function puff(x, y, z, vx, vy, vz, s, l) { const i = sp.i = (sp.i + 1) % NP; sp.p.set([x, y, z], i * 3); sp.v.set([vx, vy, vz], i * 3); sp.a[i * 2] = s; sp.l[i] = sp.m[i] = l; }
const rr = a => (Math.random() * 2 - 1) * a;
// Leinen und Boje
const LS = 9, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LS * 4 * 6), 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x20303a, transparent: true, opacity: 0.75 })); lines.frustumCulled = false; scene.add(lines);
const buoy = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.45 }), w = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.5 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, 1.9, 24), m), b = new THREE.Mesh(new THREE.CylinderGeometry(0.695, 0.74, 0.42, 24), w), c = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 10, 0, 6.3, 0, 1.57), m); a.position.y = 0.55; b.position.y = 0.6; c.position.y = 1.5; c.scale.y = 0.45; buoy.add(a, b, c); scene.add(buoy); }

// ---------- Zustand ----------
const lands = {}; // einmal gebaute Reviere behalten
let needRef = true, rig = 1, mode = 'menu', craft, land, landKey, P, st, W = V(), wdir = V(1), wms = 9, spotKey, camYaw = 0, camPos = V(), camLook = V(), camN = 0, lookOff = 0, shake = 0, score = 0, hold = 0, dead = 0, msgT = 0, tipT = 0, bt = 0, nB = 0, busy = false, time = 0, missT = 0;
const inp = { x: 0, y: 0, a: false, ax: 0, ay: 0 }, S = () => SPORTS[cfg.sport], windy = () => !!S().K, river = () => spotKey === 'fluss', oceanSurf = () => cfg.sport === 'surf' && spotKey === 'meer';

function setup() {
  spotKey = cfg.sport === 'surf' && cfg.spot === 'see' ? 'fluss' : cfg.spot; const D = SPOTS[spotKey], w = D.water, u = water.u;
  if (landKey !== spotKey) { if (land) scene.remove(land); land = lands[spotKey] ||= buildLand(spotKey); landKey = spotKey; scene.add(land); }
  wms = cfg.wind * 0.5144; rig = Math.min(1, (27 / cfg.wind) ** 1.7); /* bei Sturm kleineres Material */ wdir.set(Math.cos(D.wind), 0, Math.sin(D.wind)); const f = wms / 9.3;
  if (!river()) waves.setSea(SEA[spotKey][cfg.wind], D.wind, cfg.sport === 'surf' ? 0.42 : 1);
  else { waves.setChop([7, 5, 3.7, 2.8, 2.1, 1.5, 1.3, 1, 1], [0.03, 0.03, 0.03, 0.025, 0.02, 0.016, 0.01, 0, 0], -1.57); waves.u.uHs.value = 0.2; }
  if (oceanSurf()) { const [H, c] = { 12: [1.5, 6.3], 18: [2.3, 7.1], 25: [3.1, 7.8], 33: [3.8, 8.4] }[cfg.wind]; waves.setSwell({ H, c, L: 13.4 * c, bz: -340, vp: c * 0.79, wf: 1.4 * H, wb: 4 * H, mode: 1 }); }
  else if (spotKey === 'meer') waves.setSwell({ H: { 12: 0.6, 18: 1.2, 25: 1.9, 33: 2.6 }[cfg.wind] * (cfg.sport === 'sup' ? 0.6 : 1), c: 6.5, L: 62, bz: -105, vp: 9, wf: 4.4 + f, wb: 8 + 2 * f, mode: 1 });
  else if (river()) waves.setSwell({ H: 1.0, c: 0, L: 1e5, bz: 0, vp: 0, wf: 2.5, wb: 2.3, mode: 2 }); else waves.setSwell({ H: 0, c: 1, L: 100, bz: 0, vp: 0, wf: 3, wb: 6, mode: 0 });
  sky.set(cfg.light, clamp((cfg.wind - 18) / 15, 0, 1)); const L = sky.L; u.uDeep.value.setRGB(...w.deep); u.uShal.value.setRGB(...w.shal); u.uSand.value.setRGB(...w.sand); u.uDt.value = land.userData.depth; u.uDb.value.set(...D.bounds); u.uWind.value.set(wdir.x, wdir.z); u.uFlow.value = river() ? 5 : 0; u.uRough.value = river() ? 0.7 : { 12: 0.42, 18: 0.78, 25: 1.02, 33: 1.2 }[cfg.wind] * (spotKey === 'see' ? 0.85 : 1); u.uAmb.value = { tag: 1.45, abend: 0.85, grau: 1 }[cfg.light]; u.uCap.value = river() ? 0 : { 12: 0, 18: 0.52, 25: 0.85, 33: 1 }[cfg.wind] * (spotKey === 'see' ? 0.75 : 1);
  waves.setWind(wdir.x, wdir.z, wms, river() ? 0 : { 12: 0.7, 18: 0.85, 25: 1, 33: 1 }[cfg.wind]); u.uShadow.value = cfg.light === 'grau' ? 0.4 : 1; const k = u.uAmb.value; spray.material.uniforms.c.value.setRGB(0.92, 0.95, 0.97).multiplyScalar(k * 0.85);
  if (craft) { craftG.remove(craft.g); if (craft.kite) scene.remove(craft.kite.g); } craft = buildCraft(cfg.sport); craftG.add(craft.g, rider.g); if (craft.kite) scene.add(craft.kite.g); lines.visible = !!craft.kite; rider.first = true;
  needRef = true; score = 0; nB = 0; water.parts = []; water.wake.fill(0); respawn(true);
}
function respawn(first) {
  const b = Math.atan2(wdir.x, wdir.z); let x = 0, z = 0, yaw = 0, u = 0;
  if (oceanSurf()) { const s = waves.s; // Welle so takten, dass die nächste gleich anrollt
    z = s.bz + 14; const want = z - 34, cur = s.c * waves.ts, k = Math.ceil((want - cur) / s.L); let n = k; waves.ts += (want - (cur + n * s.L)) / s.c + (want < cur + n * s.L ? s.L / s.c : 0); const sw = waves.swell(0, want); x = sw.xp + s.vp * (z - want) / s.c + 13; yaw = 0; }
  else if (river()) { z = 1.6; x = 0; }
  else if (spotKey === 'meer') { x = first ? 0 : P.x; z = first ? (cfg.sport === 'sup' ? -110 : -170) : Math.min(P.z, -60); yaw = windy() ? b + Math.PI / 2 : Math.PI; if (windy() && Math.cos(yaw) > 0) yaw += Math.PI; }
  else { x = first ? 60 : P.x; z = first ? 40 : P.z; yaw = windy() ? b + Math.PI / 2 : -2.2; if (SPOTS.see.h(x, z) > -2) { x *= 0.8; z *= 0.8; } }
  P = { x, y: waves.height(x, z), z, vx: Math.sin(yaw) * 2, vy: 0, vz: river() ? 0 : Math.cos(yaw) * 2, yaw, yr: 0, bank: 0, pit: 0, rol: 0, air: 0, h: 0, spin: 0, flip: 0, sr: 0, fr: 0, foil: 0, py: 0, svy: 0, on: 0, take: 0, u: 2, maxh: 0, sx: 0, sz: 0, load: 0, ride: 0, inpk: 0, assist: 0, kf: 0, kw: 0, kde: 0.2, ks: 1, kv: 0, kt: 0.6, loop: 0, loops: 0, kax: wdir.x, kaz: wdir.z, prs: 0, pr: 0, rr: 0, tq: 0 };
  st = { sport: cfg.sport, side: 1, hike: 0.3, crouch: 0, turn: 0, t: 0, prone: cfg.sport === 'surf' && !river() ? 1 : 0, boom: 0.5, stroke: 0, pside: 1, pad: false, lineDir: V(-0.5, 0.7, 0.4).normalize(), kd: V(wdir.x * 0.25, 1, wdir.z * 0.25).normalize(), le: V(-wdir.x, 0.3, -wdir.z).normalize(), steer: 0, sheet: 0.5, slack: 0 };
  rider.first = true; dead = 0; hold = 0; missT = 0; camYaw = yaw; if (river()) P.on = 1; if (first) { camPos.set(0, 0, 0); placeBuoy(); } camPos.set(P.x - Math.sin(yaw) * 7, P.y + 3, P.z - Math.cos(yaw) * 7); camLook.set(P.x, P.y + 1, P.z);
}
const gameBuoy = () => cfg.sport !== 'surf';
function placeBuoy() {
  buoy.visible = gameBuoy() && mode === 'play'; if (!gameBuoy()) return; const h = SPOTS[spotKey].h.bind(SPOTS[spotKey]), sup = cfg.sport === 'sup', base = Math.atan2(wdir.x, wdir.z);
  for (let i = 0; i < 60; i++) { const s = (nB + i) % 2 ? 1 : -1, a = sup ? P.yaw + rr(1.3 + i * 0.03) : base + s * (Math.PI / 2 + rr(0.32)), d = sup ? 45 + Math.random() * 30 : 130 + Math.random() * 90, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; if (h(x, z) < -2.6 && Math.abs(x) < 800 && z > -780) { buoy.position.set(x, 0, z); break; } } bt = 0;
}
const reset = (t, s) => { if (busy) return; busy = true; $('fade').style.opacity = 1; setTimeout(() => { respawn(oceanSurf() || false); busy = false; $('fade').style.opacity = 0; if (t) say(t, s); }, 300); };
function say(t, s = '', d = 1.7) { if (mode !== 'play') return; const m = $('msg'); m.textContent = t; if (s) { const e = document.createElement('small'); e.textContent = s; m.append(e); } m.style.opacity = 1; msgT = d; }
function tip(t, d = 5) { if (mode !== 'play') return; $('tip').textContent = t; $('tip').style.opacity = 1; tipT = d; }
const add = (n, t, s) => { score += n; say(t, `${s ? s + ', ' : ''}+${n} Punkte`); };
const rec = (k, v) => { const b = best[cfg.sport] ||= {}; if (v > (b[k] || 0)) { b[k] = v; return true; } };
function crash(t = 'Sturz') { if (dead || mode !== 'play') return; dead = 1.5; shake = 0.5; splash(P.x, P.y, P.z, 60, 5); snd.splash(1); say(t); P.air = 0; missT = 0; rec('punkte', score); save(); }
function splash(x, y, z, n, v) { for (let i = 0; i < n; i++) puff(x + rr(0.6), y + 0.1, z + rr(0.6), rr(v * 0.6), v * (0.3 + Math.random() * 0.8), rr(v * 0.6), 0.1 + Math.random() * 0.28, 0.6 + Math.random() * 0.7); for (let i = 0; i < 12; i++) water.spawn(x, z, rr(1.6), rr(1.6), 0.5, 0.9, 2.5); }

// ---------- Kite im Windfenster ----------
// kf: Uhrposition (0 = 12 Uhr, Bogenmaß zur Seite), kde: Tiefe im Fenster, kw: Fluggeschwindigkeit, kt: Leinenzug
const kD = V(), kO = V(), kPrev = V(), kH = V();
function kiteStep(dt, iy) {
  let ax = W.x - P.vx, az = W.z - P.vz; const ah = Math.hypot(ax, az), aw = P.aw = Math.sqrt(ah * ah + (P.air && P.vy < 0 ? P.vy * P.vy * 0.5 : 0));
  if (ah < 3.5) { ax = lerp(W.x, ax, ah / 3.5); az = lerp(W.z, az, ah / 3.5); } const an = Math.hypot(ax, az) || 1; P.kax = damp(P.kax, ax / an, 3.5, dt); P.kaz = damp(P.kaz, az / an, 3.5, dt); const n = Math.hypot(P.kax, P.kaz) || 1, wx = P.kax / n, wz = P.kaz / n, lx = wz, lz = -wx;
  const py = P.yaw + (P.air ? 0 : P.yr * 0.75), c = Math.sin(py) * lx + Math.cos(py) * lz; if (Math.abs(c) > 0.2) P.ks = Math.sign(c);
  const slowK = clamp((5.2 - P.u) / 2.5, 0, 1), base = iy >= 0 ? 0.84 + 0.2 * iy : 0.84 + 0.55 * iy; let tgt;
  if (P.air) tgt = P.vy > 0.8 ? -0.12 * P.ks : 0.62 * P.ks; else if (P.load > 0) tgt = -0.24 * P.ks; else tgt = clamp(c * 2, -1, 1) * base + P.ks * 0.34 * slowK * Math.sin(st.t * 2.1);
  const wm = clamp(aw * 0.1, 0.3, 1.6), des = clamp((tgt - P.kf) * 3, -wm, wm); P.kw = damp(P.kw, des, 4.5, dt); P.kf += P.kw * dt; P.kde = damp(P.kde, 0.15 + 0.3 * Math.min(1, Math.abs(P.kw) / 1.2) + 0.012 * Math.sin(time * 2.3), 3, dt);
  let f = P.kf, d = P.kde; if (P.loop > 0) { const v = clamp(aw / 11, 0.7, 1.25) * 3.7; P.loop += v * dt; if (P.loop >= 6.2832) { P.loop = 0; P.loops++; } else { f += P.ks * 0.52 * Math.sin(P.loop); d += 0.5 * (1 - Math.cos(P.loop)); } }
  kPrev.set(P.pf ?? f, P.pd ?? d, 0); const vf = (f - kPrev.x) / dt, vd = (d - kPrev.y) / dt; P.pf = f; P.pd = d; P.kv = damp(P.kv, Math.hypot(vf, vd), 10, dt);
  const cf = Math.cos(f), sf = Math.sin(f), cd = Math.cos(d), sd = Math.sin(d); kD.set(cd * sf * lx + sd * wx, cd * cf, cd * sf * lz + sd * wz); st.kd.copy(kD);
  // Anströmkante: geparkt zum Fensterrand, sonst in Flugrichtung
  kO.set(-sd * sf * lx + cd * wx, -sd * cf, -sd * sf * lz + cd * wz); kH.set(cf * lx, -sf, cf * lz).multiplyScalar(vf * 1.25).addScaledVector(kO, -0.75 + vd * 1.25); kH.y += 0.12; st.le.lerp(kH.normalize(), 1 - Math.exp(-dt * 7)); if (st.le.lengthSq() < 0.05) st.le.copy(kH); st.le.normalize();
  P.kt = damp(P.kt, rig * (aw / 13) ** 2 * (0.75 + 0.5 * P.kv), 8, dt); st.steer = damp(st.steer, clamp((des - P.kw) * 1.4 + P.kw * 0.35 + (P.loop ? P.ks : 0), -1, 1), 9, dt); st.sheet = damp(st.sheet, P.air || P.load > 0.4 ? 1 : 0.5 + 0.4 * iy, 7, dt); st.slack = damp(st.slack, clamp(0.55 - P.kt, 0, 0.55), 4, dt);
}

// ---------- Physik ----------
const so = {};
function step(dt) {
  const s = S(), sport = cfg.sport; let ix = inp.x, iy = inp.y, a = inp.a; const gust = 1 + 0.1 * Math.sin(time * 0.37) + 0.06 * Math.sin(time * 1.13 + 2); W.copy(wdir).multiplyScalar(wms * gust * (river() ? 1 : 0.94 + 0.24 * waves.gust(P.x, P.z)));
  if (mode === 'menu') { // Demo-Fahrt
    a = sport === 'sup' || (sport === 'surf' && !P.on); iy = 0.6; const want = river() ? Math.sin(time * 0.9) * 0.6 : oceanSurf() ? (P.on ? 0.98 + 0.12 * Math.sin(time) : 0.15) : windy() ? Math.atan2(wdir.x, wdir.z) + (spotKey === 'meer' ? 1 : -1) * (Math.PI / 2 + 0.12 * Math.sin(time * 0.2)) : P.yaw + 0.05; ix = clamp(-wrap(want - P.yaw) * 2.2, -1, 1); if (dead <= 0 && (SPOTS[spotKey].h(P.x, P.z) > -1.8 && !river() || P.z < -700 || Math.hypot(P.x, P.z) > 700)) respawn(true); }
  const depth = -SPOTS[spotKey].h(P.x, P.z), flow = river() ? 5 : 0;
  const hy = (x, z) => waves.height(x, z), y0 = hy(P.x, P.z), sw = waves.swell(P.x, P.z, so), e = 0.7, gx = (hy(P.x + e, P.z) - hy(P.x - e, P.z)) / (2 * e), gz = (hy(P.x, P.z + e) - hy(P.x, P.z - e)) / (2 * e); P.sx = damp(P.sx, gx, 14, dt); P.sz = damp(P.sz, gz, 14, dt);
  const svy = clamp((y0 - P.py) / dt, -12, 12); P.svy = P.py ? damp(P.svy, svy, 20, dt) : 0; P.py = y0; st.t += dt; st.pad = false;
  if (dead > 0) { dead -= dt; const k = Math.exp(-2.5 * dt); P.vx *= k; P.vz = (P.vz + flow) * k - flow; P.x += P.vx * dt; P.z += P.vz * dt; P.y = y0; P.rol = damp(P.rol, 1.75, 5, dt); if (dead <= 0) { if (oceanSurf() || river()) { dead = 0.01; reset(); } else { const y = P.yaw, x = P.x, z = P.z; respawn(false); P.x = x; P.z = Math.min(z, spotKey === 'meer' ? -45 : z); P.yaw = y; camYaw = y; P.vx = P.vz = 0; } } return; }
  P.pr = a && !P.prs; P.prs = a; if (craft.kite) kiteStep(dt, iy);
  if (P.air) return craft.kite ? kiteAir(dt, y0, ix, iy) : airStep(dt, y0, ix, iy);
  // Kurs
  let fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rvz = P.vz + flow, u = P.vx * fx + rvz * fz, lat = P.vx * fz - rvz * fx; const v = Math.abs(u);
  let rate = 0; if (windy()) rate = s.turn * (0.55 + 0.45 * Math.min(1, v / 6)) * (v > 14 ? 14 / v : 1); else if (sport === 'sup') rate = 0.95 - 0.2 * Math.min(1, v / 3) + (iy < -0.4 ? 0.5 : 0); else rate = P.on ? 2.3 : 1.5;
  let turn = ix; if (windy() && v < 1.6) { const up = Math.cos(P.yaw - Math.atan2(-wdir.x, -wdir.z)); if (up > 0.6) turn += Math.sign(Math.sin(P.yaw - Math.atan2(-wdir.x, -wdir.z))) * -0.8; }
  P.yr = damp(P.yr, -turn * rate, 7, dt); P.yaw += P.yr * dt; if (river()) { P.yaw = clamp(P.yaw, -1.15, 1.15); }
  fx = Math.sin(P.yaw); fz = Math.cos(P.yaw); u = P.vx * fx + rvz * fz; lat = P.vx * fz - rvz * fx; lat *= Math.exp(-(sport === 'surf' ? 4.5 : sport === 'sup' ? 3 : 6) * dt); u += Math.abs(P.yr) * Math.abs(lat) * 0.1 * dt;
  const slope = P.sx * fx + P.sz * fz; let acc = -G * slope * (sport === 'surf' ? 0.95 : sport === 'sup' ? 0.75 : P.foil > 0.5 ? 0.35 : 0.5);
  let hike = 0, boom = 0.5, side = st.sideT || 1;
  if (windy()) {
    const ax = W.x - (P.vx), az = W.z - P.vz, aw = Math.hypot(ax, az) || 1e-3, dot = (fx * ax + fz * az) / aw, cr = (fz * ax - fx * az) / aw, sinG = Math.abs(cr); if (sinG > 0.12) side = -Math.sign(cr); // Wind kommt von dieser Seite
    let pow = 0.82 + 0.24 * Math.max(0, iy); if (iy < -0.25) pow = Math.max(0, 0.82 + (iy + 0.25) * 1.2); if (sport !== 'kite' && a) pow *= 0.9; if (sport === 'kite') pow *= clamp(Math.hypot(st.kd.x, st.kd.z) / 0.78 * (0.94 + 0.5 * P.kv), 0.2, 1.75); const cd = 0.17 + 0.95 * Math.max(0, dot) ** 2, drive = s.K * rig * aw * aw * pow * (s.CL * sinG + cd * dot); acc += drive; hike = clamp(s.K * rig * aw * aw * pow * sinG * 0.42, 0, 1); if (sport === 'kite') hike = clamp(P.kt * 0.75 * Math.hypot(st.kd.x, st.kd.z) * (0.55 + 0.45 * Math.min(1, v / 5)) + P.load * 0.3, 0, 0.92) * (1 - 0.35 * Math.min(1, Math.abs(P.yr))); boom = lerp(0.16, 1.25, sstep(-0.85, 0.9, dot));
    P.foil = s.foil ? damp(P.foil, v > 4.1 && depth > 1.3 ? 1 : v < 3.3 ? 0 : P.foil, 1.6, dt) : 0; const pl = Math.min(v, s.plane), dr = s.foil ? lerp(s.hump * v * v, 0.42 + s.c2 * v * v, P.foil) : v < s.plane ? s.hump * v * v : Math.max(s.c0 + s.c2 * v * v, s.hump * pl * pl * Math.exp(-(v - s.plane) * 0.9)); acc -= Math.sign(u) * dr * (1 + Math.abs(P.yr) * 0.18); if (iy < -0.25) acc -= u * -iy * 0.35;
  } else if (sport === 'sup') {
    if (a || iy > 0.35) { st.pad = true; const w0 = st.stroke; st.stroke += dt * (a ? 5.6 : 4.4); if (Math.floor(w0 / 6.2832) !== Math.floor(st.stroke / 6.2832)) { st.n = (st.n || 0) + 1; if (Math.abs(ix) > 0.3) st.psT = ix > 0 ? 1 : -1; else if (st.n % 5 === 0) st.psT = -(st.psT || 1); } const q = Math.sin(st.stroke); st.pside = damp(st.pside, st.psT || 1, 9, dt); if (q > 0) { acc += q * (a ? 2.5 : 1.7); if (Math.random() < 0.3) { const px = P.x + (fz * st.pside) * 0.5 + fx * 0.3 * Math.cos(st.stroke), pz = P.z - fx * st.pside * 0.5 + fz * 0.3 * Math.cos(st.stroke); water.spawn(px, pz, 0, 0, 0.16, 0.6, 1.1); } if (w0 % 6.2832 < 0.12) snd.splash(0.12); } } acc -= u * v * 0.22 + u * 0.08; if (iy < -0.4) acc -= u * 1.2;
  } else {
    const d = sw.d, face = sw.H > 0.55 && d > -1.2 && d < waves.s.wf * 2.5, fc = sstep(-1.2, 0.4, d) * sstep(waves.s.wf * 2.5, waves.s.wf * 1.2, d), cg = river() ? 0 : waves.s.c;
    if (!P.on) { st.pad = a; if (a) { acc += 1.7; if (Math.random() < 0.2) water.spawn(P.x + rr(0.4), P.z + 0.3, 0, 0, 0.2, 0.6, 1); } acc -= u * v * 0.3; if (face && a && d < waves.s.wf * 1.6 && fz > 0.3) { P.take += dt; acc += 7 * fc; if (P.vz > cg * 0.62 || P.take > 0.75) { P.on = 1; P.ride = 0; u = Math.max(u, cg * 1.05); say('Take-off', '', 0.9); tip('Lenke zur grünen Schulter, weg vom Weißwasser'); } } else P.take = Math.max(0, P.take - dt); if (!river() && d < -9 && d > -30) { missT += dt; if (missT > 1.6) { missT = -99; reset('Welle verpasst', 'Halte Paddeln, sobald sie anrollt'); } } }
    else { P.ride += dt; acc -= u * v * 0.016 + 0.25 * Math.sign(u) + Math.abs(P.yr) * v * 0.05; if (iy < -0.3) acc -= u * 0.35; if (iy > 0.3) acc += 0.9;
      const want = cg + 4.6 * (fz - 0.6) - (d - waves.s.wf * 0.62) * 0.95 + (river() ? 0.4 * iy : 0); P.assist = damp(P.assist, (want - P.vz) * fc, 9, dt);
      if (sw.f > 0.45 && d > -1.5 && !river()) { P.foamT = (P.foamT || 0) + dt; acc -= u * 0.35; if (P.foamT > 1.5) return crash('Vom Weißwasser erwischt'); } else P.foamT = 0;
      const dx = P.x - sw.xp; if (!river() && dx > -4 && dx < 9 && fc > 0.5) { P.inpk += dt; if (P.inpk > 1) { P.inpk = 0; score += 60; tip('Im Pocket, direkt vor der Lippe: +60', 1.2); } } if (Math.floor(P.ride) !== Math.floor(P.ride - dt)) score += 10;
      if (d < -2.6 || (d > waves.s.wf * 3.6)) { P.off = (P.off || 0) + dt; if (P.off > 0.7) { const t = P.ride; P.on = 0; P.off = 0; if (river()) { return crash('Abgetrieben'); } const n = Math.round(t); rec('welle', n); rec('punkte', score); save(); reset(d < 0 ? 'Über die Schulter raus' : 'Welle verloren', `${n} s auf der Welle`); } } else P.off = 0;
      if (!river() && P.z > -24) { const n = Math.round(P.ride); add(300, 'Bis zum Strand', `${n} s auf der Welle`); rec('welle', n); rec('punkte', score); save(); P.on = 0; reset(); } }
  }
  u += acc * dt; u = clamp(u, -2, 24); P.vx = u * fx + lat * fz; P.vz = u * fz - lat * fx - flow; 
  if (river()) { if (Math.abs(P.x) > 6.5) { P.x = Math.sign(P.x) * 6.5; P.vx *= -0.3; P.yaw *= 0.9; } }
  if (!river() && depth < 1.1) { const D = SPOTS[spotKey], gxh = D.h(P.x + 4, P.z) - D.h(P.x - 4, P.z), gzh = D.h(P.x, P.z + 4) - D.h(P.x, P.z - 4), l = Math.hypot(gxh, gzh) || 1; P.vx -= gxh / l * dt * 9; P.vz -= gzh / l * dt * 9; P.yaw += clamp(wrap(Math.atan2(-gxh, -gzh) - P.yaw), -1, 1) * dt * 3; tip('Flachwasser: zurück ins Tiefe', 1.5); }
  if (!river() && (Math.abs(P.x) > 850 || P.z < -820)) { P.x *= 0.2; P.z = -170; reset('Zurück ins Revier'); }
  P.x += P.vx * dt; P.z += P.vz * dt; if (sport === 'surf' && P.on) P.z += P.assist * dt * 0.95; P.u = Math.hypot(P.vx, P.vz + flow); if (mode === 'play') { rec('kmh', Math.round(P.u * 3.6)); }
  // Vertikale
  const ride = P.foil * 0.62 + (P.u > 4 ? 0.05 : 0.0), ty = y0 + ride + 0.03; if (P.foil > 0.5) P.y = damp(P.y, ty, 5, dt); else P.y = Math.max(ty, damp(P.y, ty, 24, dt)); P.gvy = damp(P.gvy || 0, P.svy, 12, dt);
  // Absprung
  const can = windy() || (sport === 'surf' && P.on); if (can && a) P.load = Math.min(1, P.load + dt * (sport === 'kite' ? 1.15 : 2.2)); else if (P.load > 0.08) { const l = P.load, sp = clamp(P.u / 9, 0.25, 1.25), g = windy() ? clamp(wms / 9.3, 0.7, 1.25) : 1; if (sport === 'kite') { const q = P.tq = Math.exp(-(((P.kf * P.ks - 0.08) / 0.36) ** 2)); jump((2 + 4.1 * l * Math.min(sp, 1.1)) * (0.62 + 0.38 * q) + Math.max(0, P.gvy) * 0.6); P.jq = 0.74 + 0.26 * q; P.loops = 0; if (q > 0.72 && mode === 'play' && l > 0.5) tip('Perfektes Timing: Kite im Zenit', 1.6); else if (l > 0.3 && mode === 'play') tip(P.kf * P.ks > 0.08 ? 'Etwas zu früh, der Kite war noch nicht oben' : 'Zu spät, der Kite war schon über den Zenit', 2.2); } else jump((sport === 'surf' ? 2.6 : s.jump) * (0.45 + 0.55 * l) * (0.4 + 0.6 * sp) * g + Math.max(0, P.gvy) * (sport === 'kite' ? 0.5 : 0.8)); P.load = 0; } else P.load = 0;
  if (!P.air && windy() && P.foil < 0.5 && P.u > 7.5 && P.gvy > 2.6 && P.svy < P.gvy - 1.6) jump(P.gvy * 0.9 + 0.6);
  // Haltung
  st.sideT = side; st.side = damp(st.side, side, 5, dt); st.hike = damp(st.hike, hike, 4, dt); st.boom = damp(st.boom, boom, 4, dt); st.turn = damp(st.turn, -P.yr / 2, 8, dt); st.crouch = damp(st.crouch, clamp(P.load + (windy() ? 0.1 : 0.25) + Math.abs(P.svy) * 0.04, 0, 1), 8, dt); st.prone = sport === 'surf' && !P.on ? 1 : 0;
  const bank = P.yr * (sport === 'surf' ? 0.33 : sport === 'sup' ? 0.1 : P.foil > 0.5 ? 0.38 : 0.25) * Math.min(1, P.u / 5); P.bank = damp(P.bank, bank, 8, dt); const edge = sport === 'kite' ? st.side * st.hike * 0.42 : P.foil > 0.5 ? st.side * st.hike * 0.16 : 0;
  const sl = P.foil > 0.5 ? 0.25 : 1; P.pit = damp(P.pit, -Math.atan(P.sx * fx + P.sz * fz) * sl - (windy() && P.foil < 0.5 ? 0.05 * Math.min(1, P.u / 6) : 0), 12, dt); P.rol = damp(P.rol, Math.atan((P.sx * fz - P.sz * fx)) * sl * (sport === 'surf' && P.on ? 0.55 : 0.8) - P.bank - edge, 12, dt); P.spin = P.flip = 0;
  wakeFx(dt, fx, fz);
}
function jump(vy) { P.air = 1e-3; P.vy = vy; P.y0 = P.y; P.maxh = 0; P.spin = P.flip = 0; P.sr = P.fr = 0; snd.splash(0.35); for (let i = 0; i < 16; i++) puff(P.x + rr(0.3), P.y, P.z + rr(0.3), P.vx * 0.5 + rr(1), 1 + Math.random() * 2.4, P.vz * 0.5 + rr(1), 0.12 + Math.random() * 0.2, 0.5 + Math.random() * 0.5); }
function airStep(dt, y0, ix, iy) {
  const s = S(), g = cfg.sport === 'kite' ? (P.vy > 0 ? s.grav * 0.95 : s.grav * (inp.a ? 0.8 : 1)) : s.grav || G; P.air += dt; P.vy -= g * dt; if (cfg.sport === 'kite' && P.vy < -5.4) P.vy = damp(P.vy, -5.4, 5, dt); P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; const h = P.y - y0; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1));
  const soon = P.vy < 0 && h < 2.4, near = x => Math.round(x / 6.2832) * 6.2832; P.sr = damp(P.sr, Math.abs(ix) > 0.35 ? -ix * 6.4 : 0, 6, dt); P.fr = damp(P.fr, Math.abs(iy) > 0.5 ? iy * 6 : 0, 6, dt); P.spin += P.sr * dt; P.flip += P.fr * dt;
  if (Math.abs(ix) < 0.35) P.spin = damp(P.spin, near(P.spin), soon ? 7 : 1.6, dt); if (Math.abs(iy) < 0.5) P.flip = damp(P.flip, near(P.flip), soon ? 7 : 1.6, dt);
  P.pit = damp(P.pit, 0.12, 3, dt); P.rol = damp(P.rol, 0, 4, dt); st.crouch = damp(st.crouch, 0.85, 6, dt); st.hike = damp(st.hike, 0.12, 4, dt); st.air = 1; P.foil = S().foil ? 1 : 0;
  if (h <= (P.foil ? 0.2 : 0.03) && P.vy < 1) {
    st.air = 0; const es = Math.abs(P.spin - near(P.spin)), ef = Math.abs(P.flip - near(P.flip)), T = P.air, H = P.maxh, n = Math.round(Math.abs(P.spin) / 6.2832), f = Math.round(Math.abs(P.flip) / 6.2832), im = -P.vy; P.air = 0; P.y = y0; P.spin = P.flip = 0; splash(P.x, y0, P.z, 14 + im * 4, 1.5 + im * 0.35); snd.splash(clamp(im / 9, 0.2, 1)); shake = clamp(im / 40, 0, 0.3); P.gvy = 0; P.svy = 0;
    if (es > 1.05 || ef > 0.95) return crash('Verkantet gelandet'); P.vx *= 0.9; P.vz = river() ? P.vz : P.vz * 0.9; if (mode !== 'play') return;
    const hm = Math.round(H * 10) / 10; if (n || f || H > 1.1) { const nm = [f > 1 ? `${f}× ` : '', f ? (P.fr < 0 ? 'Backloop' : 'Loop') : '', f && n ? ' mit ' : '', n ? `${n * 360}er` : '', !f && !n ? (H > 7 ? 'Riesensprung' : 'Sprung') : ''].join(''), r = rec('hoehe', hm); add(Math.round(H * 30 + T * 20 + n * 200 + f * 300), nm, `${hm.toFixed(1).replace('.', ',')} m${r && hm > 2 ? ' (Rekord)' : ''}`); rec('punkte', score); save(); }
  }
}
// Flug am Kite: Auftrieb kommt aus Leinenrichtung, Kitegeschwindigkeit und scheinbarem Wind
function kiteAir(dt, y0, ix, iy) {
  P.air += dt; if (P.pr && !P.loop && P.air > 0.35) P.loop = 0.001;
  const L = Math.min(P.loop ? 12.5 : 10.4, KL * rig ** 0.6 * (P.aw / 13) ** 1.25 * (0.88 + 0.3 * Math.min(P.kv, 2)) * (P.jq || 0.8)) * (P.loop ? 1 : 0.35 + 0.65 * Math.exp(-P.air * 0.13)), k = st.kd, dr = Math.exp(-0.05 * dt); P.vx = (P.vx + L * k.x * 0.62 * dt) * dr; P.vz = (P.vz + L * k.z * 0.62 * dt) * dr; P.vy += (L * k.y - G + (P.loop ? 0 : Math.min(9, Math.max(0, -5.5 - P.vy) * 2.6) * (P.jq || 0.8))) * dt; P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; P.u = Math.hypot(P.vx, P.vz); const h = P.y - y0; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1));
  const soon = P.vy < 0 && h < 3.2, near = x => Math.round(x / 6.2832) * 6.2832; P.sr = damp(P.sr, Math.abs(ix) > 0.35 ? -ix * 5.4 : 0, 4.5, dt); P.fr = damp(P.fr, Math.abs(iy) > 0.5 ? iy * 5 : 0, 4.5, dt); P.spin += P.sr * dt; P.flip += P.fr * dt; if (Math.abs(ix) < 0.35) P.spin = damp(P.spin, near(P.spin), soon ? 6 : 1.4, dt); if (Math.abs(iy) < 0.5) P.flip = damp(P.flip, near(P.flip), soon ? 6 : 1.4, dt);
  if (P.vy < 0) P.yaw += clamp(wrap(Math.atan2(P.vx, P.vz) - P.yaw), -1, 1) * dt * 1.5; // zur Landung vor den Wind
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), kx = k.x * fz - k.z * fx, kz = k.x * fx + k.z * fz, g = Math.min(1, L / 7); // Pendel unter den Leinen
  P.rr += ((-kx * 0.75 * g - P.rol) * 16 - P.rr * 3.2) * dt; P.rol += P.rr * dt; P.pp = (P.pp || 0) + ((kz * 0.5 * g + (soon ? -0.12 : 0.05) - P.pit) * 16 - (P.pp || 0) * 3.2) * dt; P.pit += P.pp * dt;
  st.crouch = damp(st.crouch, soon ? 0.35 : clamp(0.9 - Math.abs(P.vy) * 0.03, 0.5, 0.9), 5, dt); st.hike = damp(st.hike, 0.1, 4, dt); st.air = 1; P.yr = 0;
  if (h <= 0.03 && P.vy < 1) {
    st.air = 0; const es = Math.abs(P.spin - near(P.spin)), ef = Math.abs(P.flip - near(P.flip)), T = P.air, H = P.maxh, n = Math.round(Math.abs(P.spin) / 6.2832), f = Math.round(Math.abs(P.flip) / 6.2832), im = -P.vy, lp = P.loops; P.air = 0; P.y = y0; P.spin = P.flip = 0; P.loops = 0; P.rr = P.pp = 0; splash(P.x, y0, P.z, 12 + im * 5, 1.5 + im * 0.35); snd.splash(clamp(im / 8, 0.2, 1)); shake = clamp(im / 36, 0, 0.3); P.gvy = P.svy = 0; const mid = P.loop > 0; P.loop = 0;
    if (es > 1.05 || ef > 0.95) return crash('Verkantet gelandet'); if (im > 10.5 || (mid && im > 7)) return crash(mid ? 'Kiteloop zu tief' : 'Zu hart gelandet'); P.vx *= 0.93; P.vz *= 0.93; if (mode !== 'play') return;
    const hm = Math.round(H * 10) / 10; if (n || f || lp || H > 1.1) { const pt = [f ? `${f > 1 ? f + '× ' : ''}${iy < 0 || P.fr < 0 ? 'Backroll' : 'Frontroll'}` : '', n ? `${n * 360}er` : '', lp ? `${lp > 1 ? lp + '× ' : ''}Kiteloop` : ''].filter(Boolean).join(' mit ') || (H > 7 ? 'Riesensprung' : 'Sprung'), rc = rec('hoehe', hm); add(Math.round(H * 30 + T * 20 + n * 200 + f * 300 + lp * 350), pt, `${hm.toFixed(1).replace('.', ',')} m, ${T.toFixed(1).replace('.', ',')} s Luft${rc && hm > 2 ? ' (Rekord)' : ''}`); rec('punkte', score); save(); }
  }
}
const KL = 10.2;
let wk = 0;
function wakeFx(dt, fx, fz) {
  const v = P.u, sup = cfg.sport === 'sup', ln = { surf: 0.8, wind: 1, kite: 0.5, wing: 0.7, sup: 1.7 }[cfg.sport]; if (v < 0.7) return; const foil = P.foil > 0.5, bx = P.x - fx * ln * 0.8, bz = P.z - fz * ln * 0.8, k = clamp(v / 9, 0, 1), flow = river() ? 5 : 0; wk += dt * (foil ? 14 : 34);
  while (wk > 1) { wk--; if (foil) water.spawn(bx, bz, rr(0.1), rr(0.1) + flow, 0.14, 0.32, 1.6); else { const o = 0.3 + 0.55 * k; for (const s of [-1, 1]) water.spawn(bx + fz * s * 0.16, bz - fx * s * 0.16, fz * s * o, -fx * s * o + flow * 0, 0.17 + 0.1 * k, (sup ? 0.4 : 0.55) + 0.35 * k, sup ? 1.3 : 2.1); if (v > 4) water.spawn(bx, bz, 0, 0, 0.26, 0.85, 1.5); } }
  if (foil || sup) return; const c = Math.abs(P.yr), edge = cfg.sport === 'kite' ? st.hike * 0.9 : 0, n = (v - 4) * 0.05 * (0.5 + c * 2.2 + edge * 1.8); const q = c > 0.35 ? -Math.sign(P.yr) : cfg.sport === 'kite' ? -st.side : 0;
  for (let i = 0; i < n + Math.random() - 0.3; i++) { const l = Math.random() * ln - ln * 0.7, u = q || (Math.random() < 0.5 ? 1 : -1); puff(P.x + fx * l + fz * u * 0.2, P.y + 0.02, P.z + fz * l - fx * u * 0.2, P.vx * 0.45 + fz * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.8 + Math.random() * (1 + c * 2 + edge * 1.4), P.vz * 0.45 - fx * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.05 + Math.random() * 0.13, 0.35 + Math.random() * 0.5); }
}

// ---------- Darstellung ----------
// Gischt, die der Wind von den Kämmen reißt, und Sprühnebel an der Brechkante
function spindrift(dt) {
  const n = river() ? 0 : { 12: 0, 18: 1, 25: 5, 33: 11 }[cfg.wind], Hs = waves.u.uHs.value; for (let i = 0; i < n * dt * 60; i++) { const x = camPos.x + Math.sin(camYaw) * 22 + rr(24), z = camPos.z + Math.cos(camYaw) * 22 + rr(24), h = waves.chop(x, z); if (h > Hs * (cfg.wind > 30 ? 0.3 : 0.42)) puff(x, h + waves.swell(x, z, sd).h + 0.05, z, W.x * 0.6 + rr(1), 0.5 + Math.random() * 1.1, W.z * 0.6 + rr(1), 0.16 + Math.random() * 0.4 * rig, 0.5 + Math.random() * 0.7); }
  if (waves.s.mode === 1) { waves.swell(P.x, P.z, sd); if (sd.H > 0.9 && Math.abs(sd.xp - P.x) < 45 && Math.abs(sd.zc - P.z) < 40) for (let i = 0; i < 2; i++) { const x = sd.xp - Math.random() * 9 + 3, hh = waves.height(x, sd.zc); puff(x, hh + 0.1, sd.zc + 0.4, rr(0.8) + W.x * 0.12, 1 + Math.random() * 2.2, waves.s.c * (0.5 + Math.random() * 0.7), 0.15 + Math.random() * 0.35, 0.6 + Math.random() * 0.7); } }
}
const sd = {};
const E = new THREE.Euler(), Q = new THREE.Quaternion(), iq = new THREE.Quaternion(), kb = V(), kx = V(), kz = V(), M = new THREE.Matrix4();
function draw(dt) {
  pivot.position.set(P.x, P.y + 0.75, P.z); E.set(P.pit + P.flip, P.yaw + P.spin, P.rol, 'YXZ'); pivot.quaternion.setFromEuler(E); craftG.position.y = -0.75; pivot.updateMatrixWorld();
  iq.copy(pivot.quaternion).invert(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  if (craft.kite) st.lineDir.copy(st.kd).applyQuaternion(iq);
  if (dead > 0) st.crouch = 0.8; poseRider(craft, rider, st, dt); pivot.updateMatrixWorld();
  if (craft.kite) { const b = craft.bar.getWorldPosition(kb), k = craft.kite; k.g.position.copy(b).addScaledVector(st.kd, 18); kz.copy(st.le).addScaledVector(st.kd, -st.le.dot(st.kd)).normalize(); kx.crossVectors(st.kd, kz).normalize(); M.makeBasis(kx, st.kd, kz); k.g.quaternion.setFromRotationMatrix(M); const pw = clamp(P.kt, 0, 1.4); k.g.rotateX(0.16 - 0.2 * st.sheet); k.g.scale.set(1.05 - 0.07 * pw, 0.94 + 0.09 * pw, 1); k.u.t.value = time; k.u.f.value = clamp(0.9 - P.kt * 0.7, 0.12, 0.9) + Math.min(0.5, Math.abs(st.steer) * 0.35); k.g.updateMatrixWorld();
    const ax = st.barAxis.clone().transformDirection(craft.bar.parent.matrixWorld), sg = ax.dot(kx) > 0 ? 1 : -1, p = lg.attributes.position; let i = 0; const cable = (A, B, sag) => { for (let j = 0; j < LS; j++) for (const e of [j / LS, (j + 1) / LS]) { const q = 4 * e * (1 - e) * sag; p.setXYZ(i++, lerp(A.x, B.x, e) + wdir.x * q * 0.7, lerp(A.y, B.y, e) - q, lerp(A.z, B.z, e) + wdir.z * q * 0.7); } };
    for (const q of [-1, 1]) { const w = V(k.tip[0] * q, k.tip[1], k.tip[2]).applyMatrix4(k.g.matrixWorld), c = V(k.mid[0] * q, k.mid[1], k.mid[2]).applyMatrix4(k.g.matrixWorld), e = b.clone().addScaledVector(ax, 0.25 * q * sg); cable(e, w, 0.12 + st.slack * 2.6 + Math.max(0, -st.steer * q) * 0.35); cable(b, c, 0.05 + st.slack * 1.2); } p.needsUpdate = true; }
  // Kamera
  const D = [[7.2, 2.5], [4.7, 1.75], [12, 5]][camN], kite = cfg.sport === 'kite', spd = Math.hypot(P.vx, P.vz), tall = innerHeight > innerWidth; let d = D[0] * (tall ? 1.16 : 1) + (kite ? (mode === 'play' ? 4 : 1.6) : 0), h = D[1], ty = P.yaw + lookOff; if (oceanSurf() && P.on) { ty = clamp(P.yaw * 0.4 + 1.6, 1.5, 2.3) + lookOff; h = 1.7; } if (kite && mode === 'play') { P.cy = damp(P.cy || 0, clamp(wrap(Math.atan2(st.kd.x, st.kd.z) - P.yaw), -1.2, 1.2) * Math.min(1, Math.hypot(st.kd.x, st.kd.z) * 1.4) * (P.loop ? 0.95 : 0.45), 1.6 + 2.6 * Math.min(1, P.kv), dt); ty += P.cy; h += 0.4; } if (river()) ty = P.yaw * 0.3 + lookOff + (mode === 'menu' ? 2.5 : 0);
  if (mode === 'menu') { ty = P.yaw + 2.45 + 0.35 * Math.sin(time * 0.13); d = kite ? 8.4 : 6.6; h = 1.5; if (oceanSurf()) ty = 2.7; }
  camYaw += wrap(ty - camYaw) * (1 - Math.exp(-dt * (mode === 'menu' ? 2.2 : P.loop ? 6 : 3.4))); if (P.air) d += Math.min(kite ? 7 : 4, P.maxh * 0.5 + (P.loop ? 2.5 : 0));
  const tx = P.x - Math.sin(camYaw) * d, tz = P.z - Math.cos(camYaw) * d, tY = P.y + h - (P.air ? Math.min(P.y - waves.height(P.x, P.z), 6) * 0.35 : 0), k = 1 - Math.exp(-dt * 9); camPos.x += P.vx * dt; camPos.z += P.vz * dt; camPos.x = lerp(camPos.x, tx, k); camPos.z = lerp(camPos.z, tz, k); camPos.y = lerp(camPos.y, tY, 1 - Math.exp(-dt * 5)); const wy = waves.height(camPos.x, camPos.z) + 0.75; if (camPos.y < wy) camPos.y = lerp(camPos.y, wy, 0.35); camPos.y = Math.max(camPos.y, wy - 0.3, SPOTS[spotKey].h(camPos.x, camPos.z) + 0.7);
  if (river()) camPos.x = clamp(camPos.x, -6.6, 6.6); shake = Math.max(0, shake - dt); cam.position.copy(camPos); cam.position.x += rr(shake * 0.25); cam.position.y += rr(shake * 0.25); const lh = mode === 'menu' ? (tall ? (windy() ? -2.3 : -1.9) : 1.3) : tall ? 1.1 : 1.35, off = mode === 'menu' && !tall ? 2.2 : 0; camLook.x += P.vx * dt; camLook.z += P.vz * dt; const lk = 1 - Math.exp(-dt * 14); camLook.x = lerp(camLook.x, P.x + Math.sin(camYaw) * 1.5 + Math.cos(camYaw) * off, lk); camLook.z = lerp(camLook.z, P.z + Math.cos(camYaw) * 1.5 - Math.sin(camYaw) * off, lk); camLook.y = lerp(camLook.y, P.y + lh, 1 - Math.exp(-dt * 7));
  if (kite && mode === 'play') { // Fahrer und Kite gemeinsam im Bild halten
    const c = cam.position, dx = camLook.x - c.x, dy = camLook.y - 0.6 - c.y, dz = camLook.z - c.z, Kx = P.x + st.kd.x * 18 - c.x, Ky = P.y + 1.3 + st.kd.y * 18 - c.y, Kz = P.z + st.kd.z * 18 - c.z, hk = Math.hypot(Kx, Kz), a0 = Math.atan2(dx, dz), e0 = Math.atan2(dy, Math.hypot(dx, dz)), da = wrap(Math.atan2(Kx, Kz) - a0) * Math.min(1, hk / 7), de = Math.atan2(Ky, hk) - e0, vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    P.ca = damp(P.ca || 0, clamp(da * (P.loop ? 0.62 : 0.5), -hf * 0.68, hf * 0.68), P.loop ? 7 : 4, dt); P.ce = damp(P.ce || 0, clamp(de * 0.56, 0, vf * (tall ? 0.62 : 0.72)), 4, dt); const a = a0 + P.ca, e = e0 + P.ce; kH.set(c.x + Math.sin(a) * Math.cos(e), c.y + Math.sin(e), c.z + Math.cos(a) * Math.cos(e)); cam.lookAt(kH);
  } else cam.lookAt(camLook);
  const fv = (tall ? 70 : 58) + clamp(spd - 5, 0, 12) * 0.75 + (kite ? (mode === 'play' ? 9 : 5) : 0); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov = damp(cam.fov, fv, 3, dt); cam.updateProjectionMatrix(); }
  sky.follow(pivot.position, cam.position); water.follow(P.x, P.z); water.u.uPl.value.set(P.x, P.y, P.z); water.u.uT.value = time; water.tick(dt, river() ? 5 : 0); if (buoy.visible) { const b = buoy.position; b.y = waves.height(b.x, b.z); buoy.rotation.set(0.12 * Math.sin(time * 1.3), 0, 0.1 * Math.sin(time * 1.7)); }
  spindrift(dt);
  for (let i = 0; i < NP; i++) { if (sp.l[i] <= 0) { sp.a[i * 2 + 1] = 0; continue; } sp.l[i] -= dt; const j = i * 3; sp.v[j + 1] -= 8 * dt; sp.v[j] += (W.x * 0.5 - sp.v[j]) * dt * 0.8; sp.v[j + 2] += (W.z * 0.5 - sp.v[j + 2]) * dt * 0.8; for (let q = 0; q < 3; q++) sp.p[j + q] += sp.v[j + q] * dt; sp.a[i * 2] *= 1 + dt * 1.1; sp.a[i * 2 + 1] = clamp(sp.l[i] / sp.m[i], 0, 1) * 0.5; } sg.attributes.position.needsUpdate = sg.attributes.a.needsUpdate = true; spray.material.uniforms.h.value = innerHeight * pr / (2 * Math.tan(cam.fov * Math.PI / 360));
  landU.uLt.value = time; water.reflect(R, scene, P.x, P.z, [pivot, spray, lines, buoy, ...(craft.kite ? [craft.kite.g] : [])], needRef); needRef = false;
  R.render(scene, cam);
}
const kc = $('kw').getContext('2d'), kSide = () => { const x = st.kd.x * Math.cos(camYaw) - st.kd.z * Math.sin(camYaw); if (Math.abs(x) > 0.25) P.scr = Math.sign(-x) * (P.kf * P.ks >= 0 ? 1 : -1); return P.scr || 1; };
const rc = $('rose').getContext('2d'); let ht = 0;
function hud(dt) {
  if ((msgT -= dt) < 0) $('msg').style.opacity = 0; if ((tipT -= dt) < 0) $('tip').style.opacity = 0; $('ld').firstElementChild.style.strokeDashoffset = 371 * (1 - P.load); if ((ht += dt) < 0.08) return; ht = 0;
  $('vn').textContent = Math.round(P.u * 3.6); const b = best[cfg.sport] || {}; $('sub').textContent = P.air && P.maxh > 1 ? `${(P.y - waves.height(P.x, P.z)).toFixed(1).replace('.', ',')} m hoch` : `${score} Punkte${b.punkte ? `, Rekord ${b.punkte}` : ''}`;
  $('act').textContent = cfg.sport === 'sup' || (cfg.sport === 'surf' && !P.on) ? 'Paddeln' : craft.kite && P.air ? 'Loop' : 'Sprung';
  $('kw').hidden = !craft.kite; if (craft.kite) { const c = kc; c.clearRect(0, 0, 132, 84); c.lineWidth = 5; c.lineCap = 'round'; c.strokeStyle = 'rgba(246,243,234,.45)'; c.beginPath(); c.arc(66, 72, 56, Math.PI, 0); c.stroke(); c.strokeStyle = '#f0b429'; c.lineWidth = 8; const m = -Math.PI / 2 + kSide() * 0.12; c.beginPath(); c.arc(66, 72, 56, m - 0.2, m + 0.2); c.stroke(); const a = (P.pf || 0) * kSide() * P.ks, r = 56 - ((P.pd || 0.15) - 0.15) * 44; c.fillStyle = '#e2572b'; c.strokeStyle = '#f6f3ea'; c.lineWidth = 3; c.beginPath(); c.arc(66 + Math.sin(a) * r, 72 - Math.cos(a) * r, 9, 0, 7); c.fill(); c.stroke(); }
  const c = rc; c.clearRect(0, 0, 132, 132); c.save(); c.translate(66, 66); c.fillStyle = 'rgba(8,36,48,.5)'; c.beginPath(); c.arc(0, 0, 64, 0, 7); c.fill(); const dr = (yaw, f) => { c.save(); c.rotate(camYaw - yaw); f(); c.restore(); }; dr(Math.atan2(wdir.x, wdir.z), () => { c.fillStyle = '#f6f3ea'; c.beginPath(); c.moveTo(0, -40); c.lineTo(15, -12); c.lineTo(5, -15); c.lineTo(5, 38); c.lineTo(-5, 38); c.lineTo(-5, -15); c.lineTo(-15, -12); c.fill(); }); if (buoy.visible) dr(Math.atan2(buoy.position.x - P.x, buoy.position.z - P.z), () => { c.fillStyle = '#ff6a1f'; c.beginPath(); c.arc(0, -54, 8.5, 0, 7); c.fill(); }); c.restore();
}

// ---------- Ton ----------
const snd = { on: false, start() { if (this.on) { this.x.resume?.(); return; } try { const x = this.x = new (window.AudioContext || window.webkitAudioContext)(), n = x.createBuffer(1, x.sampleRate * 3, x.sampleRate), d = n.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.04 * w) / 1.04; d[i] = w * 0.35 + l * 4; } this.b = n; this.m = x.createGain(); this.m.gain.value = muted ? 0 : 0.6; this.m.connect(x.destination); const ch = (type, f, q) => { const s = x.createBufferSource(), F = x.createBiquadFilter(), g = x.createGain(); s.buffer = n; s.loop = true; F.type = type; F.frequency.value = f; F.Q.value = q; g.gain.value = 0; s.connect(F).connect(g).connect(this.m); s.start(0, Math.random() * 2); return { F, g }; }; this.wind = ch('bandpass', 420, 0.8); this.wat = ch('highpass', 1100, 0.3); this.surf = ch('lowpass', 420, 0.4); this.on = true; } catch { } }, tick() { if (!this.on) return; const t = this.x.currentTime, aw = Math.hypot(W.x - P.vx, W.z - P.vz), s = (g, v) => g.setTargetAtTime(v, t, 0.15); s(this.wind.g.gain, clamp(aw / 40, 0, 0.5)); s(this.wind.F.frequency, 260 + aw * 28); s(this.wat.g.gain, P.air || dead > 0 ? 0 : clamp(P.u / 60, 0, 0.22) * (P.foil > 0.5 ? 0.3 : 1) + (river() ? 0.12 : 0)); s(this.surf.g.gain, river() ? 0.4 : spotKey === 'meer' ? 0.22 + clamp(waves.swell(P.x, P.z, so).H * 0.1, 0, 0.35) : 0.04); }, splash(v) { if (!this.on) return; const x = this.x, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(), t = x.currentTime; s.buffer = this.b; f.type = 'lowpass'; f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(350, t + 0.7); g.gain.setValueAtTime(v * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8); s.connect(f).connect(g).connect(this.m); s.start(t, Math.random() * 2, 0.85); } };

// ---------- Eingabe ----------
const keys = {}; const readKeys = () => { const k = (...a) => a.some(c => keys[c]); const x = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), y = (k('ArrowUp', 'KeyW') ? 1 : 0) - (k('ArrowDown', 'KeyS') ? 1 : 0); inp.x = clamp(inp.ax + x, -1, 1); inp.y = clamp(inp.ay + y, -1, 1); inp.a = !!(keys.Space || inp.btn); };
addEventListener('keydown', e => { if (mode !== 'play') return; if (e.code === 'Escape') return menu(); if (e.code === 'KeyC') camN = (camN + 1) % 3; if (/Arrow|Space/.test(e.code)) e.preventDefault(); keys[e.code] = 1; }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; inp.btn = false; });
let sid = null, lid = null, sx0 = 0, sy0 = 0, lx = 0; const stick = $('stick'), knob = $('knob');
addEventListener('pointerdown', e => { if (mode !== 'play' || e.target.closest('button')) return; if (sid === null && e.clientX < innerWidth * 0.55 && e.pointerType !== 'mouse') { sid = e.pointerId; const r = stick.getBoundingClientRect(); sx0 = r.left + 66; sy0 = r.top + 66; if (Math.hypot(e.clientX - sx0, e.clientY - sy0) > 90) { sx0 = e.clientX; sy0 = e.clientY; } mv(e); } else if (lid === null) { lid = e.pointerId; lx = e.clientX; } });
const mv = e => { let x = (e.clientX - sx0) / 54, y = (e.clientY - sy0) / 54; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.ax = Math.abs(x) < 0.12 ? 0 : x; inp.ay = Math.abs(y) < 0.2 ? 0 : -y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); else if (e.pointerId === lid) { lookOff = clamp(lookOff - (e.clientX - lx) * 0.008, -3.1, 3.1); lx = e.clientX; } });
const pu = e => { if (e.pointerId === sid) { sid = null; inp.ax = inp.ay = 0; knob.style.transform = ''; } if (e.pointerId === lid) lid = null; }; addEventListener('pointerup', pu); addEventListener('pointercancel', pu);
const act = $('act'), press = v => e => { e.preventDefault(); inp.btn = v; act.classList.toggle('on', v); if (v) try { act.setPointerCapture(e.pointerId); } catch { } }; act.addEventListener('pointerdown', press(true)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) act.addEventListener(n, press(false)); addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (mode === 'play') e.preventDefault(); }, { passive: false });
$('bm').onclick = () => menu(); $('bc').onclick = () => { camN = (camN + 1) % 3; }; $('bs').onclick = () => { muted = !muted; $('sw').style.opacity = muted ? 0 : 1; if (snd.on) snd.m.gain.value = muted ? 0 : 0.6; };

// ---------- Menü ----------
for (const k in OPT) for (const v in OPT[k]) { const b = document.createElement('button'); b.textContent = OPT[k][v]; b.dataset.k = k; b.dataset.v = v; b.onclick = () => { cfg[k] = k === 'wind' ? +v : v; save(); marks(); setup(); }; $(k).append(b); }
function marks() { document.querySelectorAll('#menu .row button').forEach(b => b.setAttribute('aria-pressed', String(cfg[b.dataset.k]) === b.dataset.v)); const b = best[cfg.sport] || {}, r = [b.kmh && `${b.kmh} km/h`, b.hoehe && `${String(b.hoehe).replace('.', ',')} m hoch`, b.welle && `${b.welle} s auf der Welle`, b.punkte && `${b.punkte} Punkte`].filter(Boolean); $('hint').textContent = S().hint[cfg.spot] + (r.length ? ` Deine Rekorde: ${r.join(', ')}.` : ''); }
function menu() { rec('punkte', score); save(); mode = 'menu'; $('hud').hidden = true; $('menu').hidden = false; marks(); setup(); }
function play() { mode = 'play'; snd.start(); lookOff = 0; $('menu').hidden = true; $('hud').hidden = false; setup(); say(S().n, river() ? 'Flusswelle' : `${SPOTS[spotKey].name}, ${cfg.wind} Knoten Wind`, 2); const m = !phone; tip(oceanSurf() ? (m ? 'Leertaste halten zum Paddeln, Pfeiltasten lenken' : 'Paddeln halten, wenn die Welle von hinten kommt') : river() ? 'Links und rechts lenken, vor der Kante bleiben' : cfg.sport === 'sup' ? (m ? 'Leertaste paddelt, Pfeiltasten lenken' : 'Paddeln halten, mit dem Stick lenken') : m ? 'Pfeiltasten lenken und geben Zug, Leertaste halten und loslassen springt' : 'Stick lenkt, nach oben gibt Zug. Sprung halten und loslassen', 7); if (cfg.sport === 'kite') tip(m ? 'Leertaste halten: Der Kite steigt. Loslassen, wenn er im gelben Bereich ist' : 'Sprung halten: Der Kite steigt. Loslassen, wenn er oben im gelben Bereich ist', 8); }
$('go').onclick = play;

// ---------- Schleife ----------
let last = 0, slow = 0, frames = 0;
function advance(dt) {
  readKeys(); let r = dt; while (r > 1e-5) { const h = Math.min(r, 1 / 60); time += h; waves.tick(h); step(h); r -= h; } if (lid === null) lookOff = damp(lookOff, 0, 1.2, dt);
  if (mode === 'play' && buoy.visible) { bt += dt; const d = Math.hypot(P.x - buoy.position.x, P.z - buoy.position.z); if (d < 9) { nB++; add(100 + Math.max(0, Math.round(150 - bt * 3)), `Boje ${nB}`, `${Math.round(bt)} s`); placeBuoy(); } }
}
function loop(t) { requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = clamp(raw, 0.001, 0.05); last = t; if (document.hidden) return; advance(dt); draw(dt); if (mode === 'play') hud(dt); snd.tick();
  if (raw < 0.5) { frames++; slow += raw; if (frames >= 90) { const a = slow / frames; if (a > 0.024 && pr > 0.8) { pr = Math.max(0.8, pr * 0.85); R.setPixelRatio(pr); resize(); } frames = slow = 0; } } }
setTimeout(() => { setup(); marks(); $('menu').hidden = false; const l = $('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 600);
  if (location.hash === '#test') window.T = { scene, advance, draw, hud, play, menu, setup, marks, cfg, inp, waves, keys, cam, R, get P() { return P; }, get st() { return st; }, get score() { return score; }, set look(v) { lookOff = v; }, set camN(v) { camN = v; }, get dead() { return dead; }, msg: () => $('msg').textContent }; else requestAnimationFrame(t => { last = t; loop(t); }); }, 30);
