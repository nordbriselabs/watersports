// Spielablauf, Fahrphysik, Kamera, Steuerung, Ton
import * as THREE from 'three';
import { Waves, SEA } from './waves.js';
import { Spray } from './spray.js';
import { Sky, Water, SPOTS, buildLand, landU, bake } from './world.js';
import { loadSpot, REAL, person, rauh } from './spots.js';
import { strandPlatz, leine, helferPose, TIEF, UNTEN } from './strand.js';
import { windfeld } from './wind.js';
import { bakeTrees } from './trees.js';
import { Life } from './life.js';
import { Foiler, bahnen } from './foiler.js';
import { Sound } from './sound.js';
import { createMenu, toAng, WEATHER } from './menu.js';
import { BARL, Rider, YM, buildCraft, mateKite, poseRider, stellBar } from './rider.js';
import { KITE } from './kites.js';
import { BoardBody, HULLS } from './board.js';
import { loadBody } from './body.js';
import { Ragdoll } from './ragdoll.js';
import { TRICKS, TURNS, TURNS_D, TURNS_F, Tricks, rate, trick, stufe, spanne } from './tricks.js';
import { zeichne } from './tasten.js';
import { BAHN, BAHN_KITE, LAEUFE, WERT, spannung, verlauf, zeiger, zone } from './skala.js';
const $ = i => document.getElementById(i), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const G = 9.81, UP = V(0, 1, 0), sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// ---------- Auswahl ----------
const SPORTS = {
  surf: { n: 'Surfen', act: 'Paddeln', hint: { brouwersdam: 'Halte Paddeln, wenn die Welle kommt. Dann schräg vor dem Weißwasser an der grünen Schulter entlangfahren. Enge Bögen und Pumpen bringen Punkte und Tempo, an der Lippe springst du.', fluss: 'Stehende Welle im Fluss: Nase gegen die Strömung halten und zwischen den Mauern hin und her carven.' } },
  wind: { n: 'Windsurfen', act: 'Sprung', hint: { brouwersdam: 'Quer zum Wind ins Gleiten kommen und die Brandungswellen als Rampe nutzen.', lauterbourg: 'Flaches Wasser: ideal für Topspeed und schnelle Halsen.' }, K: 0.04, CL: 1.12, side: 6.2, ind: 0.043, hump: 0.075, plane: 3.6, c0: 0.4, c2: 0.0175, turn: 1.3, jump: 4, grav: 8.8 },
  kite: { n: 'Kitesurfen', act: 'Sprung', hint: { brouwersdam: '„Sprung“ halten schickt den Kite hoch, bei Grün loslassen springt. In der Luft wählst du Tricks im Menü oder am Stick. Der Knopf fliegt den Loop.', reschensee: 'Glattes Wasser für hohe Sprünge und saubere Landungen vor Bergkulisse. Der Kirchturm von Alt-Graun steht im Becken hinter dem Damm.' }, K: 1, turn: 1.45 },
  wing: { n: 'Wingfoil', act: 'Sprung', hint: { brouwersdam: 'Pumpen, bis das Board ab etwa 15 km/h aufs Foil steigt. Danach bringen kurze Züge Tempo und Höhe. Zu viel Druck oder Tempo hebt das Foil aus dem Wasser, und du stürzt.', lauterbourg: 'Erst pumpen, dann lautlos über den See foilen. Bei wenig Wind brauchst du kräftige Züge.', epplesee: 'Hier ist viel los: Ein Dutzend Wingfoiler und mehr kreuzen vor der Wiese. Erst pumpen, dann mitfahren.' }, K: 0.036, CL: 1.15, side: 5.5, ind: 0.036, hump: 0.17, plane: 4, c0: 0.34, c2: 0.0178, turn: 1.35, jump: 4.2, grav: 8.2, foil: 1 },
  sup: { n: 'SUP', act: 'Paddeln', hint: { brouwersdam: 'Mit den Wellen Richtung Ufer paddeln: Wer kräftig zieht, gleitet mit bis zu 25 km/h auf ihnen mit. Mit „Vollgas“ kommst du schneller drauf.', lauterbourg: 'Ruhig über den See gleiten und die Bojen abfahren. „Vollgas“ paddelt mit aller Kraft, der Ring zeigt deine Puste. Gegenwind bremst.' }, hinweis: { alle: 'Vollgas halten, bis das Board ab etwa 11 km/h aufs Foil steigt. Dann in ruhigem Takt pumpen und mit dem Wind über die kleinen Wellen gleiten.', brouwersdam: 'Mit den Wellen Richtung Ufer Vollgas geben, bis das Foil trägt. Danach schiebt dich die Welle ohne Paddeln, pumpen bringt dich zur nächsten.' } },
};
const FOILWIND = 12; // Knoten, nur dann gibt es beim Kiten das Foilboard
const CHOICE = { sport: Object.keys(SPORTS), spot: ['fluss', ...Object.keys(REAL)], wind: [12, 18, 25, 33], light: Object.keys(WEATHER), size: ['klein', 'passt', 'gross'], start: ['strand', 'wasser'], sup: ['foil', 'normal'], kite: Object.keys(KITE), board: ['twintip', 'direct', 'foil'] };
const FIRST = { sport: 'kite', spot: 'lauterbourg', wind: 18, dir: null, light: 'tag', size: 'passt', start: 'strand', sup: 'foil', kite: 'freeride', board: 'twintip' }, cfg = { ...FIRST }; let home = FIRST.spot, best = {}, muted = false, seen = false; // dir: Grad, aus denen der Wind kommt, oder null für die typische Richtung
try { const o = JSON.parse(localStorage.getItem('luv-cfg') || 'null'); seen = !!o; Object.assign(cfg, o); best = JSON.parse(localStorage.getItem('luv-best') || '{}'); } catch { }
for (const k in CHOICE) if (!CHOICE[k].includes(cfg[k])) cfg[k] = FIRST[k]; if (!(cfg.dir >= 0 && cfg.dir < 360)) cfg.dir = null; if (cfg.spot !== 'fluss') home = cfg.spot;
const spotFor = (sport, spot) => (sport !== 'surf' ? (spot === 'fluss' ? home : spot) : SPOTS[spot].wave ? spot : 'fluss'); // Surfen geht am Brouwersdam und in der Flusswelle, alles andere überall außer im Fluss
const save = () => { try { localStorage.setItem('luv-cfg', JSON.stringify(cfg)); localStorage.setItem('luv-best', JSON.stringify(best)); } catch { } };

// ---------- Szene ----------
await Promise.all([loadBody(), ...(location.hash === '#test' ? Object.keys(REAL) : [cfg.spot === 'fluss' ? home : cfg.spot]).map(k => loadSpot(k).catch(() => { cfg.sport = 'surf'; cfg.spot = 'fluss'; }))]); // ohne Netz bleibt die Flusswelle
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.CustomToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = matchMedia('(pointer:coarse)').matches; let pr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(pr);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 9000), waves = new Waves(), sky = new Sky(R, scene), water = new Water(scene, sky, waves, phone ? 240 : 480, phone ? 256 : 512);
bakeTrees(R); const life = new Life(scene); const pivot = new THREE.Group(), craftG = new THREE.Group(); pivot.add(craftG); scene.add(pivot); const rider = new Rider();
const resize = () => { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
// Gischt (js/spray.js)
water.spare(phone); const spray = new Spray(R, sky), puff = (...a) => spray.puff(...a); scene.add(spray);
const rr = a => (Math.random() * 2 - 1) * a;
// Leinen und Boje
const LS = 28, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LS * 6 * 6), 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x20303a, transparent: true, opacity: 0.75 })); lines.frustumCulled = false; scene.add(lines);
const buoy = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.45 }), w = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.5 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.8, 1.9, 24), m), b = new THREE.Mesh(new THREE.CylinderGeometry(0.695, 0.74, 0.42, 24), w), c = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 10, 0, 6.3, 0, 1.57), m); a.position.y = 0.55; b.position.y = 0.6; c.position.y = 1.5; c.scale.y = 0.45; buoy.add(a, b, c); scene.add(buoy); }

// ---------- Zustand ----------
// Andere Kiter auf dem Wasser: fahren halbwinds hin und her, springen ab und zu
// Kitetuch umfärben: Farbkanäle tauschen, Weiß und Schwarz bleiben. Je Farbe eine Textur, die alle Reviere teilen
const dyes = [], dye = (tx, i) => dyes[i] ||= (() => { const c = document.createElement('canvas'), w = c.width = tx.image.width, h = c.height = tx.image.height, x = c.getContext('2d'); x.drawImage(tx.image, 0, 0); const d = x.getImageData(0, 0, w, h), p = d.data, [a, b, e] = [[2, 1, 0], [1, 0, 2], [0, 0, 2], [0, 2, 1], [2, 0, 0]][i % 5];
  for (let j = 0; j < p.length; j += 4) { const q = [p[j], p[j + 1], p[j + 2]]; p[j] = q[a]; p[j + 1] = q[b]; p[j + 2] = q[e]; } x.putImageData(d, 0, 0); const t = tx.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; return t; })();
const mates = [], foiler = new Foiler(scene); function crew() {
  mates.forEach(m => scene.remove(m.g, m.k, m.l)); mates.length = 0; foiler.setzen([], 0, wdir, wms); const D = SPOTS[spotKey]; if (!D.real || cfg.sport === 'surf') return; const b = Math.atan2(wdir.x, wdir.z) + Math.PI / 2, [sx, sz] = seaward(...D.start, 1.1); if (D.foiler) foiler.setzen(bahnen(D.foiler, b, wdir, (x, z, a) => free(x, z, a, 1.3), (x, z) => waves.ground(x, z) < -1.3 && !D.tabu(x, z)), b, wdir, wms); const max = D.kiter ?? 5;
  for (let i = 0; i < 9 && mates.length < max; i++) { const o = (i % 2 ? 1 : -1) * (32 + i * 17), al = (i * 97 % 190) - 95, x = sx + Math.sin(b) * al + Math.sin(b + Math.PI / 2) * o, z = sz + Math.cos(b) * al + Math.cos(b + Math.PI / 2) * o, A = Math.min(130, free(x, z, b, 0.5), free(x, z, b + Math.PI, 0.5)) - 12; if (A < 40) continue;
    const g = new THREE.Group(), p = person(mates.length * 2 + 1, true), bd = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 1.38), new THREE.MeshStandardMaterial({ color: [0xf0b429, 0xe2572b, 0x57a05a, 0xe8e6e0, 0x1f7fb5][mates.length], roughness: 0.4 })); p.add(bd); bake(p); g.add(p); const kind = ['wave', 'freeride', 'c', 'matte'][mates.length % 4], src = (crew.k ||= {})[kind] ||= mateKite(kind), k = src.g.clone(true); const l = new THREE.LineSegments(new THREE.BufferGeometry(), lines.material); l.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); l.frustumCulled = false; k.traverse(q => { if (q.isMesh && q.material.map) { q.material = q.material.clone(); q.material.map = q.material.emissiveMap = dye(q.material.map, mates.length); } }); scene.add(g, k, l); mates.push({ g, p, k, l, x, z, b, A, s: rr(0.8) * A, d: i % 2 ? 1 : -1, v: 6 + Math.random() * 3 * wms / 9, sg: 1, j: 4 + Math.random() * 14, y: 0, vy: 0, tip: src.tip }); }
}
function sail(dt) {
  foiler.step(dt, P, (x, z) => waves.height(x, z), (x, z, h) => water.spawn(x, z, 0, 0, 0.18, 0.5, h > 0.6 ? 1.1 : 1.8));
  for (const m of mates) {
    m.sg = damp(m.sg, m.d, 1.6, dt); m.s += m.v * m.sg * dt; if (Math.abs(m.s) > m.A) m.d = -Math.sign(m.s); m.j -= dt; if (m.j < 0) { m.j = 9 + Math.random() * 16; if (Math.abs(m.sg) > 0.9 && Math.abs(m.s) < m.A * 0.5) m.vy = 4 + Math.random() * 3; } if (m.vy || m.y > 0) { m.y += m.vy * dt; m.vy -= 5.2 * dt; if (m.y <= 0) { m.y = m.vy = 0; } }
    const x = m.x + Math.sin(m.b) * m.s, z = m.z + Math.cos(m.b) * m.s, y = waves.height(x, z) + 0.06 + m.y, a = m.b + (m.sg < 0 ? Math.PI : 0), g = m.g, k = kH.set(Math.sin(m.b) * m.sg * 0.6 + wdir.x * 0.34, m.y > 0 ? 1 : 0.62, Math.cos(m.b) * m.sg * 0.6 + wdir.z * 0.34).normalize(); g.position.set(x, y, z); g.rotation.set(0, a, 0); const side = Math.sign(Math.sin(a) * wdir.z - Math.cos(a) * wdir.x) || 1; m.p.rotation.set(0, side > 0 ? 0 : Math.PI, (m.y > 0 ? 0.1 : 0.55) * Math.abs(m.sg)); m.p.position.y = 0.05;
    const c = m.k; c.position.set(x + k.x * LINE, y + 1.2 + k.y * LINE, z + k.z * LINE); kC.set(-wdir.x, 0.5, -wdir.z).addScaledVector(k, -kC.dot(k)).normalize(); kE.crossVectors(k, kC).normalize(); M.makeBasis(kE, k, kC); c.quaternion.setFromRotationMatrix(M); c.scale.setScalar(0.8); if (Math.abs(m.sg) > 0.6 && !m.y && Math.random() < dt * 9 && Math.hypot(x - P.x, z - P.z) < 28) water.spawn(x, z, 0, 0, 0.3, 0.7, 1.4);
    const q = m.l.geometry.attributes.position; c.updateMatrixWorld(); [-1, 1].forEach((s, i) => { kb.set(m.tip[0] * s, m.tip[1], m.tip[2]).applyMatrix4(c.matrixWorld); q.setXYZ(i * 2, x + k.x * 0.5, y + 1.15 + k.y * 0.5, z + k.z * 0.5); q.setXYZ(i * 2 + 1, kb.x, kb.y, kb.z); }); q.needsUpdate = true;
  }
}
const felder = {}, wK = {}; // Windfeld für Spot und Richtung
const lands = {}; // einmal gebaute Reviere behalten
let needRef = true, rig = 1, mode = 'menu', craft, land, landKey, P, st, W = V(), wdir = V(1), wms = 9, spotKey, camYaw = 0, camPos = V(), camLook = V(), camN = 0, lookOff = 0, shake = 0, score = 0, hold = 0, dead = 0, msgT = 0, tipT = 0, bt = 0, nB = 0, fly = null, doll = null, bd = null, busy = false, time = 0, missT = 0;
const inp = { x: 0, y: 0, a: false, ax: 0, ay: 0, bx: 0, by: 0, tx: 0, ty: 0 }, S = () => SPORTS[cfg.sport], windy = () => !!S().K, river = () => spotKey === 'fluss', oceanSurf = () => cfg.sport === 'surf' && !!SPOTS[spotKey].wave;

function setup() {
  spotKey = cfg.spot = spotFor(cfg.sport, cfg.spot); if (spotKey !== 'fluss') home = spotKey; const D = SPOTS[spotKey], w = D.water, u = water.u, wa = cfg.dir == null || river() ? D.wind : toAng(cfg.dir) - (D.dreh || 0);
  if (landKey !== spotKey) { if (land) scene.remove(land); land = lands[spotKey] ||= buildLand(spotKey); landKey = spotKey; scene.add(land); }
  wms = cfg.wind * 0.5144; rig = Math.min(1, (27 / cfg.wind) ** 1.7); /* bei Sturm kleineres Material */ wdir.set(Math.cos(wa), 0, Math.sin(wa)); const f = wms / 9.3;
  if (!river()) waves.setSea(SEA[spotKey][cfg.wind], wa, cfg.sport === 'surf' ? 0.42 : 1, cfg.wind);
  else { waves.setChop([7, 5, 3.7, 2.8, 2.1, 1.5, 1.3, 1, 1], [0.03, 0.03, 0.03, 0.025, 0.02, 0.016, 0.01, 0, 0], -1.57); waves.u.uHs.value = 0.2; }
  if (oceanSurf()) { const [H, c] = { 12: [1.5, 6.3], 18: [2.3, 7.1], 25: [3.1, 7.8], 33: [3.8, 8.4] }[cfg.wind]; const h = H * D.wave; waves.setSwell({ H: h, c, L: 13.4 * c, bz: -340, vp: c * 0.79, wf: 1.4 * h, wb: 4 * h, mode: 1 }); }
  else if (D.wave) waves.setSwell({ H: D.wave * { 12: 0.6, 18: 1.2, 25: 1.9, 33: 2.6 }[cfg.wind] * (sf() ? 1.15 : cfg.sport === 'sup' ? 0.6 : 1), c: sf() ? 7.4 : 6.5, L: sf() ? 72 : 62, bz: -105, vp: 9, wf: 4.4 + f, wb: 8 + 2 * f, mode: 1 });
  else if (river()) waves.setSwell({ H: 1.0, c: 0, L: 1e5, bz: 0, vp: 0, wf: 2.5, wb: 2.3, mode: 2 }); else waves.setSwell({ H: 0, c: 1, L: 100, bz: 0, vp: 0, wf: 3, wb: 6, mode: 0 });
  sky.set(cfg.light, clamp((cfg.wind - 18) / 15, 0, 1)); const L = sky.L; u.uDeep.value.setRGB(...grey(w.deep, 0.14, 1.1)); u.uShal.value.setRGB(...grey(w.shal, 0.22, 1)); u.uSand.value.setRGB(...w.sand); waves.setGround(land.userData.map, land.userData.tex); { const Hs = waves.u.uHs.value; waves.u.uSh.value.set(river() ? 0 : 0.05 + 0.24 * Math.min(Hs, 1.5), D.calm ? 2.2 : 1.0, 12, 0); landU.uSw.value = waves.u.uSh.value.x * 0.65; } u.uWind.value.set(wdir.x, wdir.z); u.uFlow.value = river() ? 5 : 0; u.uRough.value = river() ? 0.7 : { 12: 0.42, 18: 0.78, 25: 1.02, 33: 1.2 }[cfg.wind] * (D.calm ? 0.85 : 1); u.uAmb.value = L.amb || 1; u.uFog.value = L.fog || 0.00028; rain.visible = cfg.light === 'regen'; u.uCap.value = river() ? 0 : { 12: 0, 18: 0.52, 25: 0.85, 33: 1 }[cfg.wind] * (D.calm ? 0.75 : 1);
  { const k = `${spotKey} ${wa.toFixed(3)}`; if (!felder[k]) { for (const o in felder) { felder[o]?.tex?.dispose(); delete felder[o]; } felder[k] = D.real ? windfeld(rauh(spotKey), D.lim, wdir.x, wdir.z, D.see) : null; } waves.setField(felder[k]); }
  waves.setWind(wdir.x, wdir.z, wms, river() ? 0 : { 12: 0.7, 18: 0.85, 25: 1, 33: 1 }[cfg.wind]); u.uShadow.value = L.si < 2 ? 0.4 : 1; const k = u.uAmb.value; spray.farbe(k * 0.85);
  if (craft) { craftG.remove(craft.g); if (craft.kite) scene.remove(craft.kite.g); } if (cfg.wind !== FOILWIND && cfg.board === 'foil') cfg.board = 'twintip'; craft = buildCraft(cfg.sport, sf(), { kite: cfg.kite, board: cfg.board, A: ksize() }); craftG.add(craft.g, rider.g); if (craft.kite) scene.add(craft.kite.g); lines.visible = !!craft.kite; rider.first = true;
  needRef = true; score = 0; nB = 0; water.parts = []; water.wake.fill(0); water.foam.clear(); respawn(true); crew(); life.place(spotKey, SPOTS[spotKey], (x, z) => waves.ground(x, z), cfg.wind, cfg.light);
}
// Farbe entsättigen und abdunkeln: echtes Wasser ist trüber als Badeschaum
function grey(c, k, f) { const l = 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]; return c.map(v => (v + (l - v) * k) * f); }
function respawn(first) {
  const b = Math.atan2(wdir.x, wdir.z); let x = 0, z = 0, yaw = 0, u = 0;
  if (oceanSurf()) { const s = waves.s; // Welle so takten, dass die nächste gleich anrollt
    z = s.bz + 14; const want = z - 34, cur = s.c * waves.ts, k = Math.ceil((want - cur) / s.L); let n = k; waves.ts += (want - (cur + n * s.L)) / s.c + (want < cur + n * s.L ? s.L / s.c : 0); const sw = waves.swell(0, want); x = sw.xp + s.vp * (z - want) / s.c + 13; yaw = 0; }
  else if (river()) { z = 1.6; x = 0; }
  else { const D = SPOTS[spotKey], n = tief() + 0.6; [x, z] = first ? D.start : [P.x, P.z]; [x, z] = seaward(x, z, n); if (first && windy()) [x, z] = imWind(x, z, n); yaw = b + Math.PI / 2; const l = free(x, z, yaw, n), r = free(x, z, yaw + Math.PI, n), v = first && D.view, side = v && Math.sin(yaw) * (v[0] - x) + Math.cos(yaw) * (v[1] - z) > 0; if (v && (side ? l : r) > 260 ? !side : r > l) yaw += Math.PI; if (!windy()) yaw = Math.atan2(...slopeAt(x, z, 30).map(v => -v)) + 1.1; }
  P = { x, y: waves.height(x, z), z, vx: Math.sin(yaw) * 2, vy: 0, vz: river() ? 0 : Math.cos(yaw) * 2, yaw, yr: 0, bank: 0, pit: 0, rol: 0, air: 0, h: 0, want: null, foil: 0, py: 0, svy: 0, on: 0, take: 0, u: 2, maxh: 0, sx: 0, sz: 0, load: 0, ride: 0, inpk: 0, assist: 0, kv: 0, kt: 0.6, loops: 0, prs: 0, pr: 0, rr: 0, edge: 0.6, sink: 0, lean: 0, lift: 0, pull: 0, lt: 0, lq: false, after: 0, pulled: true, hz: 0, hl: 0, pw: 1, tl: 0, tv: 0, tip: 0, wl: 0, wa: 0, kick: 0, pk: 0, cad: 0, en: 1, tk: null, jibe: 0, jt: 0, rec: 1 };
  st = { sport: cfg.sport, side: 1, hike: 0.3, crouch: 0, turn: 0, t: 0, prone: cfg.sport === 'surf' && !river() ? 1 : 0, boom: 0.5, stroke: 0, pside: 1, pad: false, lineDir: V(-0.5, 0.7, 0.4).normalize(), kd: V(wdir.x * 0.25, 1, wdir.z * 0.25).normalize(), le: V(-wdir.x, 0.3, -wdir.z).normalize(), steer: 0, sheet: 0.5, slack: 0 };
  if (craft.kite) { P.B = new BoardBody(HULLS[liste()]); P.B.reset(P.y); const c = Math.sin(yaw) * -wdir.z + Math.cos(yaw) * wdir.x; P.K = newKite(Math.sign(c) || 1); kiteStart(P.K, P.K.ks * 0.1); if (first) { P.vx *= 2; P.vz *= 2; } st.kd.copy(P.K.k); } else { if (cfg.sport === 'wing') { P.vx *= 0.4; P.vz *= 0.4; } P.B = new BoardBody(HULLS[sf() ? 'supfoil' : cfg.sport]); P.B.reset(P.y); P.gr = 1; P.fw = P.y; }
  calm(); doll = null; craftG.add(rider.g); if (craft.bar) craft.bar.visible = true; rider.first = true; dead = 0; hold = 0; missT = 0; camYaw = yaw; if (river()) P.on = 1; if (first) { camPos.set(0, 0, 0); placeBuoy(); } camPos.set(P.x - Math.sin(yaw) * 7, P.y + 3, P.z - Math.cos(yaw) * 7); camLook.set(P.x, P.y + 1, P.z);
}
// Ufer: Tiefgang des Materials, Weg ins tiefere Wasser, Höhe von Wasser oder Sand
const sf = () => cfg.sport === 'sup' && cfg.sup === 'foil', kf = () => cfg.sport === 'kite' && cfg.board === 'foil', hf = () => !!S().foil || sf() || kf(), tief = () => sf() ? 0.84 : DRAFT[cfg.sport]; /* sf: SUP mit Foil, kf: Kite mit Foil, hf: irgendein Foil am Board */
const DRAFT = { surf: 0.14, wind: 0.36, get kite() { return kf() ? 0.95 : direkt() ? 0.14 : 0.05; }, wing: 0.95, sup: 0.2 }, top = (x, z) => Math.max(waves.height(x, z), waves.ground(x, z) + 0.02);
const slopeAt = (x, z, e = 6) => { const gx = waves.ground(x + e, z) - waves.ground(x - e, z), gz = waves.ground(x, z + e) - waves.ground(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
const free = (x, z, a, n) => { let d = 0; while (d < 700 && waves.ground(x + Math.sin(a) * d, z + Math.cos(a) * d) < -n && (!windy() || waves.wind(x + Math.sin(a) * d, z + Math.cos(a) * d, wK).lo > 0.6)) d += 20; return d; }; // freie Strecke in Richtung a, Windlöcher beenden sie
function seaward(x, z, need) { for (let i = 0; i < 160 && waves.ground(x, z) > -need; i++) { let [a, b] = slopeAt(x, z, 6 + i); if (!a && !b) { const c = SPOTS[spotKey].start, l = Math.hypot(c[0] - x, c[1] - z) || 1; a = (x - c[0]) / l; b = (z - c[1]) / l; } x -= a * 3; z -= b * 3; } return [x, z]; }
// Vom Ufer wieder ins Wasser: Material ins knietiefe Wasser tragen und quer zum Wind neu starten
function wade() { if (busy) return; busy = true; $('fade').style.opacity = 1; const x = P.x, z = P.z; setTimeout(() => { const [a, b] = offTower(...seaward(x, z, tief() + 0.55)); respawn(false); put(a, b, true); busy = false; $('fade').style.opacity = 0; }, 300); }
// Neustart nie im kleinen Becken am Kirchturm, dort säße man hinter dem Damm fest, sondern draußen am Start
const offTower = (x, z) => { const D = SPOTS[spotKey], b = D.becken; return b && x > b[0] && x < b[1] && z > b[2] && z < b[3] ? D.start : [x, z]; };
// Liegt der Start bei dieser Windrichtung im Windloch, geht es am nächsten Platz los, an dem es weht
function imWind(x, z, n) {
  if (!waves.F || waves.wind(x, z, wK).lo > 0.85) return [x, z]; let b = [x, z], v = wK.lo; const L = SPOTS[spotKey].lim;
  for (let r = 40; r <= 600; r += 40) { for (let i = 0; i < 20; i++) { const a = x + Math.cos(i * 0.314) * r, c = z + Math.sin(i * 0.314) * r; if (a < L[0] + 120 || a > L[1] - 120 || c < L[2] + 120 || c > L[3] - 120 || waves.ground(a, c) > -n) continue; let ok = true; for (let k = 30; k < r && ok; k += 30) ok = waves.ground(x + (a - x) * k / r, z + (c - z) * k / r) < -0.3; /* nur übers Wasser, nicht in den Nachbarsee */ const w = ok ? waves.wind(a, c, wK).lo : 0; if (w > v) { v = w; b = [a, c]; } } if (v > 0.88) break; }
  return b;
}
function put(x, z, away) {
  P.x = x; P.z = z; if (away) { const [a, b] = slopeAt(x, z, 14); if (windy()) { const w = Math.atan2(wdir.x, wdir.z); P.yaw = [1, -1].map(s => w + s * 1.6).sort((p, q) => Math.sin(p) * a + Math.cos(p) * b - Math.sin(q) * a - Math.cos(q) * b)[0]; } else P.yaw = Math.atan2(-a, -b); }
  P.y = waves.height(x, z); P.vx = Math.sin(P.yaw) * 1.5; P.vz = Math.cos(P.yaw) * 1.5; camYaw = P.yaw; if (P.B) P.B.reset(P.y); P.fw = P.y; if (P.K) { const c = Math.sin(P.yaw) * -wdir.z + Math.cos(P.yaw) * wdir.x; P.K.ks = Math.sign(c) || 1; kiteStart(P.K, P.K.ks * 0.1); st.kd.copy(P.K.k); }
  camPos.set(x - Math.sin(P.yaw) * 7, P.y + 3, z - Math.cos(P.yaw) * 7); camLook.set(x, P.y + 1, z); rider.first = true;
}
// Grund unter dem Board: Sand bremst, Finne oder Foil hakt bei Tempo ein, danach steht man am Strand
function shoal(dt, y0) {
  const tw = SPOTS[spotKey].tower; if (tw && Math.hypot(P.x - tw[0], P.z - tw[1]) < 4.3 && mode === 'play') { P.vx *= -0.4; P.vz *= -0.4; return crash('Gegen den Kirchturm'); }
  const g = waves.ground(P.x, P.z), dep = y0 - g, dr = tief() - (P.foil > 0.5 ? 0.6 : 0), over = clamp((dr - dep) / Math.max(dr, 0.12), 0, 1.5); P.dep = dep; if (over <= 0 && !(P.dry > 0.35)) { P.dry = 0; return; }
  const v = Math.hypot(P.vx, P.vz), fin = hf() || cfg.sport === 'wind'; if (v > (fin ? 5 : 8.5) && over > 0.35 && mode === 'play') { P.vy = 1; return crash(hf() ? 'Foil im Sand' : cfg.sport === 'wind' ? 'Finne im Sand' : 'Auf den Strand gefahren'); }
  const k = Math.max(0, 1 - (3 + 9 * over) * dt / Math.max(v, 0.05)); P.vx *= k; P.vz *= k; if (v > 1.5 && Math.random() < 0.5) puff(P.x + rr(0.3), Math.max(y0, g) + 0.05, P.z + rr(0.3), P.vx * 0.4 + rr(0.8), 0.6 + Math.random(), P.vz * 0.4 + rr(0.8), 0.08, 0.4);
  P.dry = v < 0.9 || P.dry > 0.35 ? (P.dry || 0) + dt : 0; if (P.dry > 0.35) { P.vx = P.vz = 0; if (mode !== 'play') return; if (P.dry - dt <= 0.35) { say('Am Ufer', '', 1.4); tip(phone ? '„Ins Wasser“ antippen' : 'Leertaste: zurück ins Wasser', 60); } if (P.pr) { tip('', 0); wade(); } }
}
const gameBuoy = () => cfg.sport !== 'surf';
function placeBuoy() {
  buoy.visible = gameBuoy() && mode === 'play'; if (!gameBuoy()) return; const h = SPOTS[spotKey].h.bind(SPOTS[spotKey]), sup = cfg.sport === 'sup', base = Math.atan2(wdir.x, wdir.z);
  for (let i = 0; i < 60; i++) { const s = (nB + i) % 2 ? 1 : -1, a = sup ? P.yaw + rr(1.3 + i * 0.03) : base + s * (Math.PI / 2 + rr(0.32)), d = sup ? 45 + Math.random() * 30 : 130 + Math.random() * 90, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; const [a0, a1, b0, b1] = SPOTS[spotKey].lim, m = 60; if (h(x, z) < (SPOTS[spotKey].real ? -tief() - 0.4 : -2.6) && x > a0 + m && x < a1 - m && z > b0 + m && z < b1 - m && free(P.x, P.z, a, tief() + 0.2) >= Math.min(d, 680)) { buoy.position.set(x, 0, z); break; } } bt = 0;
}
const reset = (t, s) => { if (busy) return; busy = true; $('fade').style.opacity = 1; setTimeout(() => { respawn(oceanSurf() || false); busy = false; $('fade').style.opacity = 0; if (t) say(t, s); }, 300); };
function say(t, s = '', d = 1.7) { if (mode !== 'play') return; const m = $('msg'); m.textContent = t; if (s) { const e = document.createElement('small'); e.textContent = s; m.append(e); } m.style.opacity = 1; msgT = d; }
function tip(t, d = 5) { if (mode !== 'play') return; $('tip').textContent = t; $('tip').style.opacity = 1; tipT = d; }
const add = (n, t, s) => { score += n; lernen(P.nochmal ? n / 2 : n); say(t, `${s ? s + ', ' : ''}+${n} Punkte`); };
// Level: Wer mehr fährt, schaltet Tricks frei, jede Sportart für sich. Alte Rekordpunkte zählen als Vorsprung
const ALLE = location.hash === '#test'; let frei4all = ALLE, lvNeu = 0; const mein = () => best[cfg.sport] ||= {}, xp = () => mein().xp ??= Math.min(mein().punkte || 0, 28000);
const direkt = () => cfg.sport === 'kite' && cfg.board !== 'twintip' /* ohne Schlaufen, auch das Foilboard */, liste = () => kf() ? 'kfoil' : direkt() ? 'direct' : cfg.sport, wahlK = () => kf() ? 'wahlF' : direkt() ? 'wahlD' : 'wahl', techniken = () => kf() ? TURNS_F : direkt() ? TURNS_D : TURNS; // Das Directional hat eigene Tricks und Wenden, die Erfahrung zählt fürs Kiten gemeinsam
const KLASSIK = { kite: ['b', 'f', 'g', 'o', 'l', 'd'], direct: ['b', 'f', 'g', 'v', 'l', 'o'], kfoil: ['b', 'f', 'g', 'me', 'l', 'bg'], wind: ['b', 'f', 't', 's', 'h'], wing: ['b', 'f', 'g', 's', 'r', 'h'], surf: ['s', 'a', 'g', 'b', 'v'], sup: ['s', 'v', 'g', 'b'] };
const LERN = { kite: 1, wind: 1, wing: 1, surf: 2, sup: 2 }; // gleicht aus, dass Surfen und SUP langsamer und mit kleineren Sprüngen punkten. Die Flusswelle läuft ohne Pause, dort zählt es weniger
const frei = t => !t.lv || frei4all || !!mein().alles || t.lv <= stufe(xp()), nachLevel = id => { const t = trick(liste(), id); tip(`${t.n} gibt es ab Level ${t.lv}`, 1.8); };
function lernen(n) { if (frei4all || mode !== 'play') return; const a = stufe(xp()); mein().xp += n * (river() ? 0.6 : LERN[cfg.sport]); if (stufe(xp()) > a) { lvNeu = a + 1; save(); } }
const punkte = n => { score += n; lernen(n); }; // Punkte ohne Meldung in der Bildmitte
/* Mit einem Foil unter dem SUP gehen keine Pivots und keine Boardflips */ const OHNE = ['v', 'kf', 'bv', 'pv', 'np', 'fv'], auswahl = () => sf() ? TRICKS.sup.filter(t => !OHNE.includes(t.id)) : TRICKS[liste()];
// Sechs Plätze passen ins Menü in der Luft. Ohne eigene Wahl im Trickbuch: die zwei neuesten Tricks, dazu die Klassiker
function slots() {
  const A = auswahl(), K = KLASSIK[liste()].map(id => trick(liste(), id)).filter(t => A.includes(t)), F = A.filter(frei), own = (mein()[wahlK()] || []).map(id => trick(liste(), id)).filter(t => t && frei(t) && A.includes(t)); if (own.length) return own; if (frei4all) return K;
  return [...new Set([...F.slice(-2), ...K.filter(frei), ...F.reverse()])].slice(0, 6).sort((a, b) => A.indexOf(a) - A.indexOf(b));
}
/* Stick: links rückwärts, rechts vorwärts drehen, hoch greifen, runter der Rest */
const amStick = (L = slots()) => { L = L.filter(t => !t.wa); if (L.some(t => t.key)) { const o = Object.fromEntries(L.filter(t => t.key).map(t => [t.key, t])), R = L.filter(t => !t.key), nimm = f => { const i = R.findIndex(f); return i < 0 ? undefined : R.splice(i, 1)[0]; }; if (!frei4all) { o.L ||= nimm(t => t.rot?.[1] < 0); o.R ||= nimm(t => t.rot?.[1] > 0); o.U ||= nimm(t => !t.rot); o.D ||= nimm(() => true); } return o; } const l = L.find(t => t.rot?.[1] < 0), r = L.find(t => t.rot?.[1] > 0), u = L.find(t => t.pose === 'grab' && !t.rot); return { L: l, R: r, U: u, D: L.find(t => t !== l && t !== r && t !== u && (t.pose || t.rot)) }; };
const rec = (k, v) => { const b = best[cfg.sport] ||= {}; if (v > (b[k] || 0)) { b[k] = v; return true; } };
function crash(t = 'Sturz') { if (dead > 0 || mode !== 'play') return; dead = 2.8; shake = 0.4; absetzen(); fall(); splash(P.x, P.y, P.z, 60, 5); snd.splash(1); say(t); P.air = 0; missT = 0; rec('punkte', score); save(); }
// Sturz: Der Körper löst sich vom Board und fällt frei ins Wasser, das Board treibt für sich weiter
function fall() {
  place(); poseRider(craft, rider, st, 1 / 60); pivot.updateMatrixWorld(); const j = {}, m = craftG.matrixWorld; for (const n in rider.body.j) j[n] = rider.body.j[n].clone().applyMatrix4(m);
  const v = V(P.vx, clamp(P.vy * (P.air ? 1 : 0), -9, 9), P.vz), sp = v.length(), dir = V(P.vx, 0, P.vz); if (P.K) dir.addScaledVector(P.K.k, P.K.T / 260); else if (windy()) dir.addScaledVector(wdir, 3); dir.y = 0; dir.normalize(); if (sp < 3) v.addScaledVector(dir, 1.5); if (!P.air) v.y = 1.2 + sp * 0.12;
  if (P.tip) { dir.set(Math.cos(P.yaw) * P.tip, 0, -Math.sin(P.yaw) * P.tip); v.addScaledVector(dir, 1.6 + sp * 0.2); } else if (P.bre) { v.set(P.bv[0], 0.5, P.bv[1]); dir.set(P.bv[0], 0, P.bv[1]).normalize(); } /* das Board taucht vorn ein und bleibt stehen, der Fahrer fliegt kopfüber nach vorn */ const vorn = P.bre && !P.tip; doll = new Ragdoll(j, v, dir, vorn ? 1.9 : clamp(sp / 9, 0.35, 1.3)); scene.add(rider.g); bd = { x: P.x, y: P.y, z: P.z, vx: P.vx * (vorn ? 0.3 : 0.55), vy: P.air ? P.vy : 1, vz: P.vz * (vorn ? 0.3 : 0.55), pit: P.pit, rol: P.rol, yaw: P.yaw, wr: rr(1.5), lay: 0 };
}
const wAt = (x, z) => { waves.surface(x, z, so2); return river() ? { h: so2.h, vx: 0, vz: -5 } : { h: so2.h, vx: so2.vx, vz: so2.vz }; }, dC = V();
function falling(dt) {
  if (!doll) return; doll.step(dt, wAt, (x, z) => SPOTS[spotKey].h(x, z), (p, v, n) => { if (/hip|sho|head/.test(n)) { splash(p.x, wAt(p.x, p.z).h, p.z, Math.min(24, v * 3), 1 + v * 0.35); snd.splash(clamp(v / 14, 0.1, 0.8)); } });
  if (P.K && P.K.T > 60 && dead > 1.8) for (const n of ['hipL', 'hipR']) doll.p[n].v.addScaledVector(P.K.k, Math.min(P.K.T, 900) / MASS * dt); // der Kite zieht noch kurz am Trapez
  doll.center(dC); P.vx = (dC.x - P.x) / dt; P.vz = (dC.z - P.z) / dt; if (Math.hypot(P.vx, P.vz) > 25) P.vx = P.vz = 0; P.x = dC.x; P.z = dC.z; P.y = Math.max(dC.y - 0.2, wAt(dC.x, dC.z).h - 0.3, waves.ground(dC.x, dC.z)); P.u = Math.hypot(P.vx, P.vz);
  const b = bd, w = wAt(b.x, b.z), bg = river() ? -9 : waves.ground(b.x, b.z), sand = bg > w.h - 0.05; if (sand) { w.h = bg; w.vx = w.vz = 0; } const wet = b.y < w.h + 0.05, k = Math.exp(-(wet ? sand ? 7 : 1.8 : 0.1) * dt); b.vx = w.vx * (wet ? 1 : 0) + (b.vx - (wet ? w.vx : 0)) * k; b.vz = (wet ? w.vz : 0) + (b.vz - (wet ? w.vz : 0)) * k; b.vy += (wet ? (w.h + 0.04 - b.y) * 90 - b.vy * 9 : -G) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.yaw += b.wr * dt; b.wr *= Math.exp(-0.8 * dt);
  const e = 0.6, sx = (waves.height(b.x + e, b.z) - waves.height(b.x - e, b.z)) / (2 * e), sz = (waves.height(b.x, b.z + e) - waves.height(b.x, b.z - e)) / (2 * e), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); b.pit = damp(b.pit, -Math.atan(sx * fx + sz * fz), 4, dt); b.rol = damp(b.rol, Math.atan(sx * fz - sz * fx) + (S().foil || kf() ? 1.35 : 0), 4, dt); b.lay = damp(b.lay, 1, 3, dt);
}
// Segel, Wing, Paddel und Bar beim Sturz ablegen
function drop(dt) {
  const s = st.side > 0 ? 1 : -1; if (craft.sail) craft.sail.g.quaternion.slerp(Q.setFromEuler(E.set(0, s * 0.7, -s * 1.5 * -1, 'ZXY')), 1 - Math.exp(-dt * 3.5)); if (craft.paddle) { craft.paddle.position.lerp(kb.set(0.9, 0.05, 0.6), 1 - Math.exp(-dt * 3)); craft.paddle.quaternion.slerp(Q.setFromEuler(E.set(Math.PI / 2, 0, 0.3)), 1 - Math.exp(-dt * 3)); }
  if (craft.wing) { const a = wdir.x * 1.3 + bd.x, b = wdir.z * 1.3 + bd.z, W0 = craft.wing; craft.g.updateMatrixWorld(); W0.position.lerp(craft.g.worldToLocal(kb.set(a, waves.height(a, b) + 0.22, b)), 1 - Math.exp(-dt * 4)); Q.setFromEuler(E.set(0, bd.yaw + s, 1.5, 'YXZ')).premultiply(iq); W0.quaternion.slerp(Q, 1 - Math.exp(-dt * 4)); }
  if (craft.bar) { const h = rider.body.hookAt; kb.copy(h).addScaledVector(st.kd, 0.5); craft.g.updateMatrixWorld(); craft.bar.position.copy(craft.g.worldToLocal(kb)); st.barAxis = kx.set(1, 0, 0).applyQuaternion(iq); stellBar(craft.bar, st.barAxis, st.kd.clone().applyQuaternion(iq)); }
}
function splash(x, y, z, n, v) { for (let i = 0; i < n; i++) puff(x + rr(0.6), y + 0.1, z + rr(0.6), rr(v * 0.6), v * (0.3 + Math.random() * 0.8), rr(v * 0.6), 0.1 + Math.random() * 0.28, 0.6 + Math.random() * 0.7); for (let i = 0; i < 12; i++) water.spawn(x, z, rr(1.6), rr(1.6), 0.5, 0.9, 2.5); }

// ---------- Kite ----------
// Punktkite an straffen Leinen: Er fliegt mit seiner Gleitzahl E gegen den Wind, den er selbst spürt. Seitlich bewegt ihn
//   v = W_quer + E * W_radial * h      (h: Richtung der Anströmkante, W: Wind relativ zum Fahrer)
// Am Rand des Windfensters geht W_radial gegen null, dort bleibt er stehen. Gegen den Wind kommt er deshalb nie.
const LINE = 22, MASS = 85, bau = () => KITE[cfg.kite], groessen = () => kf() ? bau().foil : bau().m[cfg.wind], ksize = () => groessen()[CHOICE.size.indexOf(cfg.size)], RHO = 1.22;
const kR = V(), kT = V(), kS = V(), kE = V(), kC = V(), kH = V(), kQ = new THREE.Quaternion();
const newKite = side => ({ k: V(), h: V(0, 1, 0), v: V(), d: 0, sheet: 0.55, T: 0, va: 0, phi: 0, ks: side, hold: null, wx: wdir.x, wz: wdir.z, turn: 0, loop: 0, down: 0, A: ksize(), air: 0 });
function kiteStart(K, phi) { const rx = -wdir.z, rz = wdir.x, d = 0.32; K.k.set(Math.cos(d) * Math.sin(phi) * rx + Math.sin(d) * wdir.x, Math.cos(d) * Math.cos(phi), Math.cos(d) * Math.sin(phi) * rz + Math.sin(d) * wdir.z).normalize(); K.h.set(-wdir.x, 0.3, -wdir.z); K.phi = phi; }
// S-Kurven: Der Kite fliegt im Takt durch die Powerzone, der Fahrtwind an der Tuchfläche und damit der Zug wachsen von selbst.
// P.sk: wie weit er schwingt (0 bis 1), K.sp: Stelle in der S-Kurve. Große Kites drehen langsamer
const SKS = K => clamp((Math.cos(K.sp) > -0.2 ? 0.92 : 0.7) - Math.max(0, K.T - 950) / 900, 0.2, 0.92); // abwärts anziehen, aufwärts etwas öffnen
const S_TAKT = A => (1.5 + 0.075 * A) * bau().takt;
// Loop während der Fahrt: Bei wenig Wind zieht ein Downloop den Kite durch die Powerzone und bringt Schub
const wKite = K => Math.max(2, Math.hypot(W.x, W.z) * (K.wg || 1)); // Wind am Kite in m/s
const LOOPW = 6.9, loopGeht = () => !!craft.kite && !P.air && !P.mv && !P.jibe && !P.hz && !(dead > 0) && !(P.K.down > 0) && !P.K.stall && P.dry < 0.2 && wKite(P.K) < (P.K.loop || !$('lp').hidden ? LOOPW + 1 : LOOPW); // gut 13 Knoten
function sKurve(dt) {
  const K = P.K, frei = !P.air && !P.hz && P.dry < 0.35 && !(K.down > 0) && !K.stall && !P.mv && !P.jibe;
  if (inp.zug) K.sr = S_TAKT(K.A); K.sr = Math.max(0, (K.sr || 0) - dt); const on = frei && !K.loop && (inp.pb || kraftTaste() || K.sr > 0);
  if (inp.loop) { inp.loop = false; if (loopGeht() && !K.loop) { startLoop(K); K.lv = 9; K.sr = 0; tip('Downloop', 1); } } inp.zug = false; if (!frei) K.sr = 0; if (on && !(P.sk > 0.02)) { K.sp = 0; snd.zug(0.2); } P.sk = damp(P.sk || 0, on ? 1 : 0, on ? 3 : 2.2, dt); if (P.sk < 0.02 && !on) P.sk = 0;
  const q = K.sp || 0; if (P.sk) K.sp = q + dt * 6.2832 / S_TAKT(K.A); if (on && Math.floor(q / 6.2832) !== Math.floor(K.sp / 6.2832)) snd.zug(clamp(K.T / 1500, 0.2, 1));
  /* Zu viel Zug auf Dauer: Der Fahrer kann nicht mehr gegenhalten. Bei wenig Wind passiert das nicht */ const o0 = P.ov || 0; P.ov = clamp(o0 + (on ? clamp((K.T - 1000) / 1000, -0.35, 0.6) * sstep(6.8, 9, wKite(K)) : -0.5) * dt, 0, 1); if (o0 < 0.5 && P.ov >= 0.5) tip('Zu viel Power! Kite ruhig stellen', 1.6);
  if (P.ov >= 1 && mode === 'play' && !fly) { P.ov = 0; P.sk = 0; P.vx += K.k.x * 4; P.vz += K.k.z * 4; crash('Vom Kite umgerissen'); tip('Zu viele S-Kurven bei dem Wind: nur kurz Power holen, dann den Kite ruhig stellen', 4); }
}
// Lose Leinen: Trägt der Wind am Kite sein Gewicht nicht mehr, kommt er auf den Fahrer zu. K.s: Lose in Metern, K.sv: wie schnell sie wächst.
// Bleiben die Leinen lose, stallt er. Bar herangezogen: Backstall, er fliegt rückwärts. Bar offen oder über den Fahrer hinausgeschossen: Frontstall, die Nase
// klappt zum Fahrer und er fällt ins Windfenster. K.nah: wie nah der Stall ist (1: jetzt), K.sz: Zeit im Stall, K.re: wie weit er sich gefangen hat
const LOSE = 7, nachSprung = () => time - (P.lz ?? -99); // Sekunden seit der letzten Landung
function losen(K, dt, v, Ta) { // liefert, ob die Leinen Zug übertragen
  const g = (1.4 + 0.16 * K.A) * G * 2.2 /* so viel Zug braucht er, um Leinen und Bar mitzutragen und sauber zu fliegen */, sanft = !K.stall && (P.air || P.mv?.kite !== undefined || P.mv?.t < 2.5 || nachSprung() < 3 || P.carry > 0); // im Sprung, kurz nach der Landung und beim Seitenwechsel wird er nie richtig lose
  const s0 = K.s || 0, soll = Ta < g ? (1 - Ta / g) * 4.5 + Math.max(0, -v) : -(0.5 + 0.9 * Math.max(0, v)); K.sv = damp(K.sv || 0, soll, 5, dt); K.s = clamp(s0 + K.sv * dt, 0, sanft ? 0.5 : P.air ? 1.6 : LOSE); K.smax = Math.max(K.smax || 0, K.s);
  if (!K.s) { if (s0 > 0 && K.smax > 0.6) { const r = clamp(-K.sv * 0.3, 0.1, 1); K.T = Math.max(K.T, 260 * r); snd.zug(r); } K.smax = 0; K.sv = Math.max(0, K.sv); }
  if (K.stall || mode !== 'play' || fly || sanft) { if (!K.stall) K.nah = 0; return sanft || K.s < 0.06; }
  const weg = K.k.x * wdir.x + K.k.z * wdir.z, vorn = weg < 0.1 || K.sheet < 0.6, vorbei = weg < 0.02 && P.u > 2; /* vorbei: Der Fahrer überholt seinen Kite */
  K.nah = clamp((K.nah || 0) + (vorbei ? 3 : K.s > 0.35 ? (0.7 + 0.25 * K.s) / (1.5 * bau().S) : -1.6) * dt, 0, 1);
  if (K.nah > 0.35 && !(K.wt > time) && !(dead > 0)) { K.wt = time + 7; tip('Leinen lose! Gegen den Wind lenken, weg vom Kite', 1.8); }
  if (K.nah >= 1) { K.stall = vorn ? 'front' : 'back'; K.sz = K.re = K.nah = 0; K.sd = Math.sign(K.phi || K.ks) * (vorn ? 0.5 : 0.25); absetzen(); K.sr = 0; say(vorn ? 'Frontstall' : 'Backstall', 'Gegen den Wind lenken', 1.5); $('tip').style.opacity = 0; snd.whoosh(); }
  return K.s < 0.35; // so viel schlucken Leinendehnung und Tampen
}
function stallFly(K, dt) { // Der Kite fliegt nicht mehr. Er fängt sich, wenn der Fahrer wieder von ihm wegzieht und die Bar richtig steht
  const v = kR.dot(K.k), vorn = K.stall === 'front', wa = kR.length(), zu = losen(K, dt, v, 0.5 * RHO * K.A * (vorn ? 0.5 : 0.42) * v * Math.abs(v)); kT.copy(kR).addScaledVector(K.k, -v); kC.set(0, -1, 0).addScaledVector(K.k, K.k.y); K.sz += dt;
  kH.copy(kT).multiplyScalar(vorn ? 0.5 : 0.3).addScaledVector(kC, vorn ? 5.2 : 3.6 + clamp(4 - wa, 0, 3)); if (!vorn) kH.addScaledVector(K.h, -3.4); K.v.lerp(kH, 1 - Math.exp(-dt / 0.3)); K.v.addScaledVector(K.k, -K.v.dot(K.k)); K.k.addScaledVector(K.v, dt / LINE).normalize();
  K.turn = K.sd * (vorn ? 1 + Math.sin(K.sz * 5) : 1); K.h.applyQuaternion(kQ.setFromAxisAngle(K.k, K.turn * dt)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); K.va = Math.abs(v); K.T = damp(K.T, zu ? 0.5 * RHO * K.A * 0.12 * v * v : 0, 14, dt); K.po = damp(K.po || 0, 0, 3, dt);
  const gut = wa > 3.2 && K.s < 0.8 && (vorn ? v > 1.6 : K.sheet < 0.4); K.re = clamp(K.re + (gut ? dt : -dt * 0.5), 0, 1); if (K.sz < 0.6 || K.re < (vorn ? 0.45 : 0.35)) return;
  /* Er öffnet sich dort, wo er gerade steht: tief im Windfenster mit entsprechend viel Zug */ K.stall = null; kE.set(-wdir.x, 0.9, -wdir.z).addScaledVector(kS, Math.sin(K.phi) * 0.4); K.h.copy(kE).addScaledVector(K.k, -kE.dot(K.k)).normalize(); K.v.copy(K.h).multiplyScalar(3); snd.zug(0.8); tip('Der Kite fliegt wieder', 1.4); lernen(40);
}
// Windprofil über Wasser: Die Reibung bremst den Wind unten, er wächst mit der Höhe etwa wie h^0,12. Tief am Fensterrand hat der Kite deshalb
// rund ein Zehntel weniger Wind als im Zenit, im hohen Sprung noch etwas mehr. 6,55 m: In der üblichen Flughöhe beim Fahren (14,5 m) bleibt es beim Faktor 1,1.
const hoehenWind = K => Math.pow(Math.max(2, K.k.y * LINE + 1 + (P.air ? Math.max(0, P.y - waves.height(P.x, P.z)) : 0)) / 6.55, 0.12);
// Gewicht und Trägheit hängen an der Anströmung: Die Luftkraft wächst mit va², das Gewicht von Tuch, Rohren und Leinen bleibt. Bei wenig Wind sackt der Kite
// deshalb stärker durch und reagiert zäh, im Sturm steht ein kleiner Kite wie angenagelt und folgt sofort. Beides ist 1 für 12 m² bei 15,5 m/s Anströmung (18 Knoten in Fahrt).
const VA0 = 15.5, schwer = K => clamp(VA0 / Math.max(K.va, 5) * (1.4 + 0.16 * K.A) / K.A / 0.277, 0.6, 1.7), traege = K => clamp(Math.sqrt(K.A / 12) * VA0 / Math.max(K.va, 6), 0.6, 1.6);
const kiteSoll = K => { const x = zeiger(P.hz, BAHN_KITE); P.k0 ??= clamp(K.phi * K.ks, 0.45, 1.1); if (P.hz > BAHN_KITE) P.k0 = Math.min(P.k0, 0.6); return K.ks * (x < 0.5 ? P.k0 * (1 - sstep(0, 0.47, x)) : -0.4 * sstep(0.53, 1, x)); }; // Uhrposition zum Zeiger: links wie beim Fahren, bei Grün 12 Uhr, rechts dahinter. Nach dem ersten Lauf bleibt er links höher, so weit unten verlöre er auf dem schnellen Rückweg den Zug
// Sauber abgesprungen (P.zug: Güte) hebt der Kite den Fahrer an den Leinen hoch: Beim Abheben ziehen sie mit gut dem Anderthalbfachen seines Gewichts, bis zum Scheitel mit gut der Hälfte.
// Der Kite steigt dabei mit, die Leinen bleiben straff. hebt: Anteil dieser Phase (1 beim Abheben, 0 am Scheitel), danach trägt der Wind allein
const hebt = K => P.zug && P.air && !P.hop && !K.loop ? sstep(0, 1.5, P.vy) : 0, hubZug = () => MASS * G * lerp(0.6, 1.6, Math.exp(-P.air / 0.2)) * lerp(0.75, 1, P.zug || 0);
// Nach so einem Sprung taucht der Kite zur Landung nach Lee und zieht dabei weiter, bis der Fahrer wieder in Fahrt ist. Lenkt er gleich nach Lee, dem Kite hinterher, ist der Zug weg (ab: 0 bis 1)
const landeZug = (K, ab) => P.zug && !P.air && !K.stall && !K.loop && !(dead > 0) ? (P.foil > 0.5 ? 200 : 330) * lerp(0.6, 1, P.zug) * sstep(3.2, 2.2, nachSprung()) * (1 - clamp(ab, 0, 1)) : 0;
function kiteSim(dt, ix, iy) {
  sKurve(dt); const K = P.K, he = hebt(K), wg = hoehenWind(K) * (K.wg = damp(K.wg ?? 1, obenWind(K), 6, dt)); kR.set(W.x * wg - P.vx, P.air ? -P.vy * (1 - he) : 0, W.z * wg - P.vz); // am Kite weht es stärker als am Wasser, je höher er steht, desto mehr
  let hx = kR.x, hz = kR.z; const hn = Math.hypot(hx, hz); if (hn < 4) { hx = lerp(W.x, hx, hn / 4); hz = lerp(W.z, hz, hn / 4); } const hl = Math.hypot(hx, hz) || 1; K.wx = damp(K.wx, hx / hl, 5, dt); K.wz = damp(K.wz, hz / hl, 5, dt); const wl = Math.hypot(K.wx, K.wz) || 1; kS.set(-K.wz / wl, 0, K.wx / wl); // rechts, wenn man nach Lee schaut
  K.phi = Math.atan2(K.k.dot(kS), K.k.y); // Fahrtseite nach dem wahren Wind. Anluven wechselt sie nie, nur eine Halse durch den Vorwindkurs
  const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), sg = Math.sign(off) || 1, away = P.air ? 0 : ix * sg; // away > 0: vom Wind weg gelenkt
  if (!P.air) { if (P.jibe) { P.jt = away < -0.3 && -sg !== P.jibe ? P.jt + dt : 0; if (-sg === P.jibe && Math.abs(off) > 0.95 || P.jt > 0.2) P.jibe = P.jt = 0; } else if (!P.mv && away > 0.5 && Math.abs(off) < 1.3) { P.jt = (P.jt || 0) + dt; if (P.jt > 0.12) { P.jibe = sg; P.jt = 0; P.mv = { id: P.tw ? 'ho' : 'e', t: 0, sg, stick: true, ph: 0 }; } } else P.jt = 0; K.ks = P.jibe || (Math.abs(off) > 0.1 ? -sg : K.ks); }
  if (K.down > 0) { // Kite liegt auf dem Wasser, danach Wasserstart am Fensterrand
    K.down -= dt; K.T = 0; K.va = 0; K.s = K.sv = K.nah = 0; K.stall = null; K.k.y = damp(K.k.y, 0.03, 4, dt); K.k.x = damp(K.k.x, wdir.x * 0.8 + Math.sign(K.phi || 1) * kS.x * 0.6, 3, dt); K.k.z = damp(K.k.z, wdir.z * 0.8 + Math.sign(K.phi || 1) * kS.z * 0.6, 3, dt); K.k.normalize(); if (K.down <= 0) { const sg = Math.sign(K.phi) || K.ks; kiteStart(K, sg * 1.25); K.h.copy(UP); tip('Kite gestartet', 1.5); } st.kd.copy(K.k); st.le.lerp(K.h, 0.2).normalize(); st.slack = damp(st.slack, 0.6, 4, dt); st.steer = 0; P.kt = 0; return; }
  // Bar: Lenkung d (-1 links, 1 rechts) und Anstellung sheet (0 weggeschoben, 1 herangezogen)
  let d = 0, sheet = 0.55, tgt = null, lim = 0.6; const bt = bau(), slowK = clamp((4.6 - P.u) / 2, 0, 1);
  if (K.stall) sheet = K.stall === 'front' ? 0.75 : K.sz > 0.4 ? 0.12 : 0.8; /* er stellt die Bar selbst richtig */
  else if (P.mv && !P.air && P.mv.kite !== undefined) { tgt = P.mv.kite; lim = 1; sheet = clamp((P.mv.id[0] === 'f' ? 0.55 : 0.8) - Math.max(0, K.T - 700) / 1800, 0.1, 0.8); /* zieht er zu stark, Bar auf */ } // die Technik führt den Kite
  else if (K.loop) { // volle Runde, die Bahn rechnet loopFly
    d = K.loop; sheet = 1; if (Math.abs(K.lt) > 6.2) { K.loop = 0; if (P.air) { P.loops++; P.after = 1.2; } else if ((inp.lb || keys.KeyF || keys.KeyL) && loopGeht()) { const v = K.lv; startLoop(K); K.lv = v; } else { K.sheet = 0.35; K.trim = 0.45; K.v.multiplyScalar(0.5); } /* nach der letzten Runde fängt der Fahrer den Kite mit offener Bar ab */ if (P.air && (--P.ln > 0 || inp.a && frei(trick(liste(), 'l')) && airLeft(P.y - waves.height(P.x, P.z)) > 1.4)) startLoop(K); } }
  else if (P.air && P.hop) { sheet = 0.5; tgt = K.ks * 0.78; } // Hüpfer über einen Kamm: Der Kite bleibt, wo er beim Fahren steht
  else if (P.air) { sheet = P.vy > 0 ? lerp(0.5, cfg.wind > 30 ? 0.86 : 1, P.pw) : 0.8; lim = 1; const tti = P.vy < -0.5 ? Math.max(0, P.y - waves.height(P.x, P.z)) / -P.vy : 9; // Sekunden bis zum Wasser
    tgt = K.ks * (tti < 1.5 ? 1 : P.tk?.rot?.d.u ? 0.62 : P.vy < -1 ? 0.2 : P.air < 0.7 ? -0.3 : -0.02); /* ausgehakte Tricks fliegt man mit tiefem Kite */ if (tti < 1.5) sheet = 0.9; }
  else if (P.hz) { sheet = lerp(0.4, 0.62, P.load) - clamp((K.T - 1100) / 2200, 0, 0.3); lim = 1; tgt = kiteSoll(K); /* gegen den Zenit läuft er langsam, die Leinen bleiben straff */ } // Sprung laden: Der Kite steigt mit dem Zeiger in den Zenit, die Bar bleibt bis zum Absprung etwas offen
  else { if (P.jibe) P.dive = 1.1; else P.dive = Math.max(0, (P.dive || 0) - dt); K.hi = damp(K.hi || 0, clamp((K.T - 450) / 700, 0, 1), 0.6, dt);
    const b = 0.88 - 0.12 * K.hi + (P.dive > 0 ? 0.24 : 0) + 0.035 * Math.sin(time * 1.1) + 0.025 * Math.sin(time * 2.7 + 1) + (iy > 0 ? 0.12 : 0.4) * iy + 0.08 * sstep(1.65, 1.95, Math.abs(off)); /* am Wind steht der Kite tiefer und ruhiger */ tgt = K.ks * (b + (P.jibe ? 0 : 0.2 * clamp(away, -1, 1))) + K.ks * slowK * (0.42 * Math.sin(st.t * 2) - 0.1); const pull = (P.foil > 0.5 ? 430 : 800) /* auf dem Foil reicht halb so viel Zug */ + 8 * (cfg.wind - 12) + 90 * sstep(1.5, 1.25, Math.abs(off)) + (iy > 0 ? 200 : 450) * iy; K.trim = clamp((K.trim ?? 0.6) + clamp((pull - K.T) / 700, -1, 1) * 0.5 * dt, 0.3, 0.86); /* Bar nachführen: lässt der Zug nach, heranziehen, wird er zu stark, öffnen */ sheet = clamp(K.trim + 0.12 * slowK - Math.max(0, K.T - pull - 120) / 2200 - Math.max(0, P.lift - 0.75) * 0.6, 0.05, 1); lim = P.jibe || Math.abs(away) > 0.3 ? 1 : 0.75; if (P.sk) { tgt = lerp(tgt, K.ks * (0.9 + 0.42 * Math.sin(K.sp)), P.sk); lim = 1; sheet = lerp(sheet, SKS(K), P.sk); } if (P.jibe) sheet = Math.max(sheet, 0.6); }
  const vr = kR.dot(K.k); kT.copy(kR).addScaledVector(K.k, -vr);
  if (tgt !== null) { // Kurs halten: Anströmkante zum Fensterrand, dazu seitliche Korrektur zur gewünschten Uhrposition
    kC.copy(kT).negate(); if (kC.lengthSq() < 1) kC.set(-K.wx, 0.4, -K.wz); kC.normalize(); const e = clamp((tgt - K.phi) * 3 - K.v.dot(kE) / LINE * 0.5, -2.2, 2.2); kE.copy(kS).multiplyScalar(Math.cos(K.phi)); kE.y -= Math.sin(K.phi); kE.addScaledVector(K.k, -kE.dot(K.k)).normalize(); kC.addScaledVector(kE, e); if (K.k.y < 0.48) kC.y += (0.48 - K.k.y) * 7; kC.addScaledVector(K.k, -kC.dot(K.k)).normalize();
    const cx = kH.crossVectors(K.h, kC).dot(K.k), a = Math.atan2(cx, K.h.dot(kC)); d = clamp(a * 1.25 - K.turn * 0.06, -lim, lim); }
  K.d = damp(K.d, d, 11, dt); K.sheet = damp(K.sheet, sheet, 9, dt);
  const E = lerp(4.9, 4.1, K.sheet) * bt.E * (1 - 0.2 * Math.abs(K.d)), C = lerp(0.07, 1.02, K.sheet ** 1.8) * bt.C * (1 - 0.12 * Math.abs(K.d)), n = 2, zug = 1 + 1.6 * (P.sk || 0) * sstep(0, 5, (K.v.dot(kS) * Math.cos(K.phi) - K.v.y * Math.sin(K.phi)) * K.ks); // S-Kurve: abwärts beschleunigt der Kite und reißt an, aufwärts nicht
  if (K.stall) stallFly(K, dt); else if (K.loop) { K.s = K.sv = 0; loopFly(K, dt, C); } else for (let i = 0; i < n; i++) { const q = dt / n, v = kR.dot(K.k), pull = Math.max(0, v), slack = clamp(1 - v / 1.6, 0, 1); kT.copy(kR).addScaledVector(K.k, -v); // Querwind
    kC.set(0, -1, 0).addScaledVector(K.k, K.k.y); const tx = kH.copy(kT).multiplyScalar(1 - 0.75 * slack).addScaledVector(K.h, E * pull).addScaledVector(kC, 0.9 * schwer(K) + 1.2 * slack / bt.D); K.v.lerp(tx, 1 - Math.exp(-q / (0.22 * traege(K) + 0.3 * slack))); K.v.addScaledVector(K.k, -K.v.dot(K.k));
    kC.copy(kT).sub(K.v); K.va = Math.hypot(v, kC.length()); K.k.addScaledVector(K.v, q / LINE).normalize();
    K.turn = (P.hz ? 1.6 : P.mv?.kite !== undefined ? 1.7 : P.jibe ? 1.15 : 0.7 + 0.9 * (P.sk || 0)) / Math.sqrt(K.A) * bt.T * Math.min(K.va + 4 * (P.sk || 0), K.v.length() + 4 + 5 * (P.sk || 0)) * K.d * lerp(0.3, 1, sstep(0, 90, K.T)); // nur ein Kite, der fliegt, dreht: immer auf einem Bogen. Ohne Zug auf den Leinen kommt die Lenkung kaum an
    K.h.applyQuaternion(kQ.setFromAxisAngle(K.k, K.turn * q)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); const lz = landeZug(K, away), T = Math.max(lerp(Math.min(4200, 0.5 * RHO * K.A * C * K.va * K.va * sstep(0, 1.2, v) * zug), hubZug(), he), lz); K.T = damp(K.T, losen(K, q, he || lz ? Math.max(v, 2 * he, lz / 150) : v, T) ? T : 0, 16, q); if (K.stall) break; } K.po = damp(K.po || 0, 0.5 * RHO * K.A * K.va * K.va * zug, 2, dt); // so viel zöge er mit geschlossener Bar
  if (P.hz && !K.stall && !K.loop) { // egal wie groß der Kite ist und wie der Wind weht: Bei Grün steht er oben. Auch auf dem Rückweg führt der Fahrer ihn seitlich mit
    K.phi = Math.atan2(K.k.dot(kS), K.k.y); kE.copy(kS).multiplyScalar(Math.cos(K.phi)); kE.y -= Math.sin(K.phi); const soll = kiteSoll(K), w = clamp((soll - (K.ps ?? soll)) / dt, -2.5, 2.5) + (soll - K.phi) * 7; K.ps = soll; K.v.addScaledVector(kE, (w * LINE - K.v.dot(kE)) * (1 - Math.exp(-dt * 9))); K.v.addScaledVector(K.k, -K.v.dot(K.k)); } else K.ps = undefined;
  const fall = P.air && !P.hop && P.vy < -0.5 ? Math.max(0, P.y - waves.height(P.x, P.z)) / -P.vy : 9, tauch = K.stall ? 0 : P.air ? sstep(1.1, 0.2, fall) : sstep(2, 1, nachSprung()); /* vor der Landung taucht der Kite nach Lee ins Windfenster: So behält er Druck, wenn der Fahrtwind von unten wegfällt */
  if (P.air || P.carry > 0 || P.hz || tauch > 0) { const l0 = K.k.x * wdir.x + K.k.z * wdir.z, rück = P.hz > BAHN_KITE, l1 = lerp(rück ? 0.34 : P.air || P.carry > 0 || P.hz ? 0.18 : 0, 0.6, tauch); /* läuft der Zeiger zurück, schwingt der Kite schnell zur Seite: tiefer im Windfenster behält er dabei Zug */ if (l0 < l1) K.k.addScaledVector(wdir, (l1 - l0) * (rück ? 12 : 5) * dt).normalize(); if (K.k.y < 0.3) { K.k.y += (0.3 - K.k.y) * 6 * dt; K.k.normalize(); } } // im Sprung, beim Laden und beim Wenden fällt der Kite nicht
  const lee = K.k.x * wdir.x + K.k.z * wdir.z; // Überholt der Fahrer seinen Kite, fällt der ohne Wind vom Himmel
  if (K.k.y < 0.05 || lee < -0.12 && !K.stall) { K.down = K.stall ? 1.6 : 0.9; K.loop = 0; if (mode === 'play') { snd.splash(0.5); say(K.stall ? (K.stall === 'front' ? 'Frontstall' : 'Backstall') + ', Kite im Wasser' : 'Kite im Wasser', 'Er startet gleich wieder', 1.6); } }
  st.kd.copy(K.k); st.le.copy(K.h); P.kv = K.v.length() / LINE; P.kt = K.T / 620; st.steer = damp(st.steer, K.d, 14, dt); st.kn = cfg.wind; st.sheet = K.sheet; st.slack = damp(st.slack, clamp(0.55 - K.T / 260, 0, 0.55), 6, dt); st.sl = damp(st.sl || 0, K.s || 0, K.s < (st.sl || 0) ? 14 : 8, dt); st.nick = damp(st.nick || 0, K.stall === 'front' ? 0.95 + 0.25 * Math.sin(K.sz * 7) : K.stall ? -0.55 : clamp(K.nah || 0, 0, 1) * 0.2, K.stall ? 5 : 7, dt);
}
// ---------- Seitenwechsel ----------
// P.mv ist die laufende Technik: id aus TURNS oder 'e' (einfache Halse, die Füße wechseln nebenbei), sg die Luvseite am Anfang, ph die Phase.
// P.tw: switch, also Füße nicht gewechselt und Zug auf den Zehen. kite: Uhrposition, auf die der Kite gelenkt wird, h: Höhe des Boards beim Umspringen
const leeOff = () => wrap(P.yaw - Math.atan2(wdir.x, wdir.z));
function turnTo(id) {
  if (cfg.sport === 'wing') return id === 'w' && wingWende();
  const d = techniken().find(t => t.id === id), off = leeOff(), sg = Math.sign(off) || 1, old = P.mv; if (d && craft.kite && P.air && P.hop) { P.wish = id; wmOpen = 0; return true; } /* gerade über einer Welle: nach dem Aufsetzen */ if (!d || !craft.kite || P.air || dead > 0 || P.K.down > 0 || P.dry > 0.2 || d.sw !== !!P.tw || old && !old.stick || old && old.sg !== sg) return false;
  if (P.u < 3.5) { tip('Erst etwas Fahrt aufnehmen', 1.5); return false; } absetzen(); P.jibe = P.jt = 0; P.mv = { id, t: 0, sg, ph: 0, t1: 0, h: 0, late: !!old }; if (id[0] === 'h') P.jibe = sg; tip(d.t, 2.6); wmOpen = 0; return true;
}
function turnEnd(ok) {
  const m = P.mv, d = techniken().find(t => t.id === m.id); P.mv = null; P.jibe = 0; if (ok) { P.tw = m.id === 'hi' || m.id === 'wr' || m.id === 'fi' || (m.id === 'e' || m.id === 'w') && direkt(); P.umst = m.id === 'e' && P.tw ? 0.55 : 0; /* nach der einfachen Halse fährt das Directional kurz auf den Zehen, dann wechselt er die Füße */ P.rec = 1; if (d) add(d.pts, d.n, P.tw ? direkt() ? 'du fährst auf den Zehen' : 'du fährst switch' : ''); }
}
function turnStep(dt, v, turn, rate) { // liefert den Boardlenker
  const m = P.mv, K = P.K, off = leeOff(), o = Math.abs(off), over = (Math.sign(off) || 1) !== m.sg; m.t += dt; if (m.t > 7 || P.dry > 0.35 || K.down > 0) { turnEnd(false); return turn; } // abgebrochen: am Strand, Kite im Wasser
  if (m.id === 'e' || m.id[0] === 'h') { // Halsen: durch den Vorwindkurs
    if (m.id === 'hf' && !m.ph && m.t > 0.4 && o < 0.5) { m.ph = 1; snd.splash(0.05); } if (!P.jibe && (m.stick || !over || o > 1.45)) { turnEnd(over); return turn; } if (m.stick) return turn; m.kite = m.sg * (Math.abs(off) < 1.2 ? 1.12 : 0.95); if (m.t < 0.3 && !m.late) return -m.sg * 0.4; /* leicht anluven, der Kite fliegt schon */
    return m.sg * (P.jibe ? lerp(0.7, 1.7, clamp((K.phi * m.sg + 0.75) / 0.9, 0, 1)) : 1); }
  if (m.id[0] === 'f') { // Fußwechsel: Kurs halten, Kite hoch, umstellen
    m.kite = -m.sg * (m.id === 'fi' ? 0.26 : 0.52); if (!m.ph && (Math.abs(K.phi - m.kite) < 0.14 || m.t > 2.2)) { m.ph = 1; P.tw = !P.tw; snd.splash(0.06); } if (m.ph && (m.t1 += dt) > 0.75) { const ok = m.id === 'fi'; turnEnd(true); P.tw = ok; } return m.ph ? 0 : o < 1.95 ? -m.sg * 0.3 : 0; }
  const wr = m.id === 'wr'; // Wenden: durch den Wind
  if (!m.ph) { m.kite = wr ? m.sg * 0.12 : 0; const k = clamp(1.15 - Math.abs(K.phi) / 0.8, 0, 1), up = Math.max(0, 2.75 - o); if (wr ? K.phi * m.sg > -0.14 && m.t > 0.5 || m.t > 3 : (over || o > 2.55) && Math.abs(K.phi) < 0.4 || m.t > 3.5) { m.ph = 1; m.y0 = P.yaw; m.dy = m.sg * (2 * Math.PI - o - 1.75); m.top = 0.45 + 0.35 * clamp(P.lift, 0, 1.4); m.kite = m.sg * (wr ? 0.35 : 0.9); snd.splash(wr ? 0.3 : 0.1); tip(wr ? 'Abheben, mit dem Board durch den Wind' : direkt() ? 'Durch den Wind, Füße stehen lassen' : 'Umspringen', 1); } return -m.sg * lerp(0.35, wr ? 0.9 : 1.7, k) * Math.min(1, up * 3 + 0.15) / rate; }
  m.t1 += dt; if (wr) { const p = clamp(m.t1 / 0.95, 0, 1); m.h = m.top * 4 * p * (1 - p); P.yaw = m.y0 + m.dy * sstep(0, 1, p); P.yr = 0; if (p > 0.45) m.kite = m.sg; if (p >= 1) { m.h = 0; splash(P.x, waves.height(P.x, P.z), P.z, 14, 2); snd.splash(0.3); turnEnd(true); } return 0; }
  m.kite = m.sg * 1.12; if (over && o < 1.85 && m.t1 > 0.6 || m.t1 > 3) { turnEnd(over); return 0; } return -m.sg * 2.2 / rate;
}
function stance(dt) { // wohin die Zehen zeigen und welche Hand die Bar loslässt
  const dk = direkt(); if (P.umst > 0 && (P.umst -= dt) <= 0) { if (P.tw && !P.air && !P.mv) { P.tw = false; snd.splash(0.05); } P.umst = 0; }
  const m = P.mv, s = Math.sign(st.side) || 1, own = m && !m.stick, id = m?.id; let f = (P.tw ? 1 : -1) * s; if (m && (id === 'hi' || id === 'wr' || id === 'e' && dk)) f = -m.sg; else if (id === 'ho' || id === 'wo') f = m.sg; else if (id === 'w') f = m.ph && !dk ? m.sg : -m.sg; /* ohne Schlaufen bleiben die Füße in der Wende stehen, danach liegt der Zug auf den Zehen */ else if (id === 'hf') f = m.ph ? m.sg : -m.sg; st.fz = f;
  st.face = st.face === undefined ? f : st.face + clamp(f - st.face, -dt * (dk ? 2.7 : 4.6), dt * (dk ? 2.7 : 4.6)); st.hopk = damp(st.hopk || 0, id === 'w' && m.ph && !dk ? 0.3 : dk ? 0.04 : 0.1, 8, dt); const wet = own && id === 'hi' && m.t > 0.5 && Math.abs(leeOff()) < 1.45 && P.jibe, air = own && id[0] === 'f';
  if ((wet || air) && !(st.hw > 0.05)) { const F = st.face < 0; st.hand = wet ? (F ? 'R' : 'L') : F ? 'L' : 'R'; st.hk = wet ? 'w' : 'a'; } st.hw = damp(st.hw || 0, wet || air ? 1 : 0, wet || air ? 6 : 5, dt);
  if (wet && st.hw > 0.7 && !P.air) { const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), q = st.side * 1.1, x = P.x + fz * q + fx * 0.1, z = P.z - fx * q + fz * 0.1; for (let i = 0; i < 3; i++) puff(x + rr(0.08), waves.height(x, z) + 0.03, z + rr(0.08), P.vx * 0.5 + rr(0.8), 0.7 + Math.random() * 1.3, P.vz * 0.5 + rr(0.8), 0.05 + Math.random() * 0.1, 0.25 + Math.random() * 0.3); } // die Hand zieht eine Spur
}
let wmOpen = 0; const wm = $('wm'), wbt = $('wk'); // Menü der Techniken: über den Knopf oder von selbst, sobald man zur Halse abfällt
function turnMenu(dt) {
  if (cfg.sport === 'sup') { const on = !P.air && !(dead > 0) && P.dry < 0.2 && !P.wt && !(P.foil > 0.5); tmOpen = on ? Math.max(0, tmOpen - dt) : 0; wm.classList.remove('show'); $('hud').classList.remove('turns'); wbt.hidden = !on || tmOpen > 0; return; }
  if (cfg.sport === 'wing') { wm.classList.remove('show'); $('hud').classList.remove('turns'); wbt.hidden = P.air > 0 || dead > 0 || P.dry > 0.2 || !!P.jb || !(P.foil > 0.5); return; }
  const on = !!craft.kite && (!P.air || P.hop && !P.wish) && !(dead > 0) && !P.hz && P.dry < 0.2, stick = P.mv?.stick && P.mv.id === 'e' && Math.sign(leeOff()) === P.mv.sg; wmOpen = on ? Math.max(0, wmOpen - dt) : 0; const show = on && (stick || wmOpen > 0 && !P.mv); wm.classList.toggle('show', show); $('hud').classList.toggle('turns', show); wbt.hidden = !on || show || !!P.mv; if (!show) return;
  const l = techniken().filter(t => t.sw === !!P.tw), key = liste() + l.map(t => t.id).join(); if (wm.dataset.k === key) return; wm.dataset.k = key; wm.replaceChildren(...l.map((t, i) => { const b = document.createElement('button'), n = document.createElement('b'), p = document.createElement('small'); n.textContent = t.n; p.textContent = `${phone ? '' : `Taste ${i + 1}, `}+${t.pts}`; b.append(n, p); b.dataset.id = t.id; b.onpointerdown = e => { e.preventDefault(); turnTo(t.id); turnMenu(0); }; return b; }));
}
wbt.onpointerdown = e => { e.preventDefault(); if (cfg.sport === 'sup') { tmOpen = 6; trickMenu(); } else if (cfg.sport === 'wing') turnTo('w'); else wmOpen = 5; turnMenu(0); };
// Fahrer auf dem Board: Leinenzug, Gewicht, Kante und Wasserwiderstand. Liefert neue Geschwindigkeit längs und quer.
function kiteBoard(dt, u, lat, fx, fz, iy, slope, cross) {
  const B = P.B, wet = B.wet * (P.mv?.h > 0.05 ? 0.12 : 1), K = P.K, k = K.k, T = K.T, Fz = T * k.y, Fl = T * (k.x * fz - k.z * fx), Fu = T * (k.x * fx + k.z * fz) + 0.16 * (P.sk || 0) * Math.abs(Fl) /* in der S-Kurve lässt er das Board mitlaufen */, N = Math.max(0, MASS * G - Fz), v = Math.abs(u);
  const e = P.edge = damp(P.edge, P.hz ? 0.62 + 0.38 * P.load : clamp(0.62 + (iy < 0 ? -0.35 * iy : 0) + 0.25 * sstep(0.05, -0.4, (fx * wdir.x + fz * wdir.z)), 0.1, 1), 7, dt); // Kante
  if (kf()) return foilFahrt(dt, u, lat, Fl, Fu, Fz, v, slope);
  const dk = !!craft.direct /* Finnen halten auch ohne Kante, das Volumen gleitet früher an, bremst aber bei hohem Tempo */, grip = (dk ? (260 + 66 * v * v) * (0.7 + 0.45 * e) : (180 + 60 * v * v) * (0.35 + 0.9 * e)) * wet, Kl = (dk ? 300 + 110 * v : 260 + 95 * v) * wet + 1e-3, side = clamp(Kl * lat, -grip, grip); lat += (Fl - side) / MASS * dt; if (Math.abs(side) < grip) lat = lerp(lat, clamp(Fl / Kl, -9, 9), 1 - Math.exp(-Kl / MASS * dt)); lat -= G * cross * 0.5 * wet * dt;
  const pl = dk ? sstep(1.3, 3.1, v) : sstep(1.7, 3.7, v), hump = (dk ? 10 : 13) * v * v * (1 - pl), D = wet * (hump + pl * (0.065 * N + (dk ? 0.56 : 0.52) * v * v + (dk ? 0.024 : 0.016) * v * v * v) + 0.13 * (0.6 + 0.8 * e) * Math.abs(side) + Math.abs(P.yr) * v * (P.mv && !P.mv.stick ? 4 : 9) + 60 * Math.max(0, B.nose - 0.14) * v * v) + 0.45 * (1 - wet) * v * v + 0.14 * MASS * G * clamp(B.load - 1, 0, 4); // Nase im Wasser und hartes Aufsetzen bremsen
  u += (Fu - Math.sign(u) * Math.min(D, MASS * v / dt)) / MASS * dt - G * slope * (dk ? 0.95 : 0.75) * wet * dt;
  P.sink = damp(P.sink, (1 - sstep(1.2, 4, v)) * (P.mv && !P.mv.stick ? 0.15 : 1), 3, dt); P.lean = Math.atan2(Math.abs(Fl), Math.max(120, N)); { const n = -Math.sign(Fl); if (!st.sideT || Math.abs(Fl) > 25 && n * leeOff() > 0) st.sideT = n || 1; } /* Die Seite wechselt erst, wenn auch der Kurs durch den Wind ist: Nach einem Sprung fährt er tief vor dem Wind, da zieht der Kite kurz von der anderen Seite, die Füße bleiben aber stehen */ P.lift = Fz / (MASS * G); P.pull = Math.min(1600, Math.max(Math.abs(side), damp(P.pull, Math.abs(side), 3, dt)));
  if (Math.abs(lat) > 7.5) lat = clamp(lat, -7.5, 7.5); if (v < 4 && K.down <= 0) u += (4 - v) * 1.1 * dt; // kleine Anfahrhilfe
  { const lee = u * (fx * wdir.x + fz * wdir.z), mx = wms * (P.mv && !P.mv.stick ? lerp(0.8, 0.55, sstep(9, 15, wms)) : P.jibe ? 0.45 : 0.78); if (lee > mx) u -= (lee - mx) * 2.6 * dt; }
  return [u, lat];
}

// Foilboard am Kite: Bis LIFTK schwimmt das Board, danach trägt das Foil. Der lange Mast hält seitlich ohne Kante, der Widerstand fällt auf einen Bruchteil.
// Darum reicht ein kleiner Kite, und das Board läuft auch durch ein kurzes Windloch weiter
function foilFahrt(dt, u, lat, Fl, Fu, Fz, v, slope) {
  const f0 = P.B.dry > 0.04 && (P.up || P.foil > 0.5); P.foil = damp(P.foil, f0 ? 1 : 0, f0 ? 5 : 2.5, dt); const F = P.foil, K = P.K;
  const Kl = 320 + 150 * v, grip = 420 + 100 * v * v, side = clamp(Kl * lat, -grip, grip); lat += (Fl - side) / MASS * dt; if (Math.abs(side) < grip) lat = lerp(lat, clamp(Fl / Kl, -9, 9), 1 - Math.exp(-Kl / MASS * dt));
  const D = lerp(12 * v * v * (1 - 0.6 * clamp((v / LIFTK) ** 2, 0, 1)), 15 + 0.95 * v * v + 0.03 * v * v * v, F) + 0.055 * Math.abs(side) + Math.abs(P.yr) * v * lerp(9, 3, F); u += (Fu - Math.sign(u) * Math.min(D, MASS * v / dt)) / MASS * dt - G * slope * lerp(0.75, 0.35, F) * dt;
  P.sink = damp(P.sink, 1 - sstep(1.2, 4, v), 3, dt); P.lean = Math.atan2(Math.abs(Fl), Math.max(120, MASS * G - Fz)); st.sideT = Math.abs(Fl) > 25 ? -Math.sign(Fl) : st.sideT || 1; P.lift = Fz / (MASS * G); P.pull = Math.min(1600, Math.max(Math.abs(side), damp(P.pull, Math.abs(side), 3, dt)));
  if (Math.abs(lat) > 7.5) { lat = clamp(lat, -7.5, 7.5); } P.wend = P.mv || P.jibe ? 1.5 : Math.max(0, (P.wend || 0) - dt); if (K.down <= 0) { if (F > 0.5 && P.wend > 0) u += Math.max(0, 4.8 - u) * 3 * dt; /* beim Seitenwechsel pumpt er mit den Beinen und bleibt oben */ else if (v < 4.3) u += (4.3 - v) * 1.1 * dt; /* kleine Anfahrhilfe */ }
  { const lee = u * (Math.sin(P.yaw) * wdir.x + Math.cos(P.yaw) * wdir.z), mx = wms * 0.78; if (lee > mx) u -= (lee - mx) * 2.6 * dt; } // nicht schneller vor dem Wind als der Kite
  if (P.dep < 1.15 && F > 0.5 && !(P.sT > time)) { P.sT = time + 9; tip('Es wird flach: abdrehen, sonst steckt das Foil im Sand', 2.4); }
  return [u, lat];
}

// ---------- Strandstart ----------
// P.ss ist der laufende Start: ph warten (Helfer hält den Kite), daumen, hoch (Kite steigt am Fensterrand), gehen, sitzen, bereit. L: Plätze aus strandPlatz
let helfer = null, platz = {};
function strandAn() {
  if (helfer) helfer.R.g.visible = false; const D = SPOTS[spotKey]; if (!craft.kite || cfg.start !== 'strand' || !D.strand) return; const k = `${spotKey} ${wdir.x.toFixed(3)} ${wdir.z.toFixed(3)} ${kf()}`;
  const T0 = kf() ? 1.25 : TIEF; if (platz.k !== k) platz = { k, L: strandPlatz({ ...D.strand, tief: T0, h: D.h, wx: wdir.x, wz: wdir.z, wind: (x, z) => waves.F ? waves.wind(x, z, wK).lo : 1, frei: (x, z, a) => { let d = 0; while (d < 400 && D.h(x + Math.sin(a) * d, z + Math.cos(a) * d) < (kf() ? -1.05 : d < 12 ? -0.35 : -0.6)) d += 4; return d; } }) }; const L = platz.L; if (!L) return; // kein Platz bei dieser Windrichtung: Start im Wasser
  const K = P.K; P.ss = { ph: 'warten', t: 0, L, phi: UNTEN * L.s, v: 0, weg: 0 }; [P.x, P.z] = L.a; P.y = D.h(P.x, P.z); P.yaw = Math.atan2(L.k[0] - P.x, L.k[1] - P.z); P.vx = P.vz = P.vy = P.u = 0; P.dry = 1; K.ks = L.s; st.land = { g: 0, v: 0, trag: 0, daumen: 0, sitz: 0, luv: 1 };
  if (!helfer) { const R = new Rider(); R.body.skin.material.color.setRGB(0.72, 0.8, 0.95); R.body.hair.material.color.set(0xa07a48); scene.add(R.g); helfer = { R }; } helfer.R.g.visible = true; helfer.R.first = true; helfer.l = { g: 0, v: 0, halt: 1, daumen: 0 }; helfer.t = 0; helfer.weg = 0; strandKite(0.016); { const nah = (x, z, a, b, r) => { const u = b[0] - a[0], w = b[1] - a[1], q = clamp(((x - a[0]) * u + (z - a[1]) * w) / (u * u + w * w), 0, 1); return Math.hypot(x - a[0] - u * q, z - a[1] - w * q) < r; }; life.raus((x, z) => nah(x, z, L.a, L.k, 4.5) || nah(x, z, L.a, L.b, 3)); }
  camYaw = P.yaw + L.dreh; camPos.set(P.x - Math.sin(camYaw) * 7, P.y + 2.6, P.z - Math.cos(camYaw) * 7); camLook.set(P.x, P.y + 1, P.z);
}
function strandKite(dt) { // der Kite folgt einer festen Bahn am Rand des Windfensters
  const s = P.ss, K = P.K, u = Math.abs(s.phi) / UNTEN, l = leine(wdir.x, wdir.z, s.phi + 0.025 * Math.sin(time * 1.3) * sstep(1, 0.8, u), lerp(0.32, 0.2, sstep(0.07, 1, u))); K.v.set(...l).sub(K.k).multiplyScalar(dt > 0 ? Math.min(1 / dt, 60) * LINE : 0); K.k.set(...l).normalize(); K.phi = s.phi; K.wx = wdir.x; K.wz = wdir.z; K.turn = 0; K.d = 0; K.sheet = 0.4; K.wg = 1; const steig = s.ph === 'hoch' ? Math.sin(Math.PI * clamp(s.t / HOCH, 0, 1)) : 0;
  K.T = damp(K.T, s.ph === 'warten' || s.ph === 'daumen' ? 40 : 230 + 160 * steig, 4, dt); K.h.set(-wdir.x, 0.12 + 1.1 * steig * Math.sin(Math.abs(s.phi)), -wdir.z).normalize(); st.kd.copy(K.k); st.le.lerp(K.h, 1 - Math.exp(-dt * 6)).normalize(); P.kv = K.v.length() / LINE; P.kt = K.T / 620; st.steer = 0; st.sheet = 0.4; st.slack = damp(st.slack, s.ph === 'warten' || s.ph === 'daumen' ? 0.12 : 0.03, 5, dt);
}
const HOCH = 5;
function strandStep(dt) {
  const s = P.ss, L = s.L, l = st.land, D = SPOTS[spotKey], a = inp.a && !fly, tap = a && !P.prs, los = ph => { s.ph = ph; s.t = 0; }; P.prs = a; s.t += dt; st.t += dt; P.vx = P.vz = P.u = 0; P.pit = P.rol = P.yr = 0; let yaw = P.yaw;
  if (s.ph === 'warten') { if (tap) { los('daumen'); tip('Daumen hoch: Der Helfer lässt los', 2.5); } }
  else if (s.ph === 'daumen') { if (s.t > 1.1) { los('hoch'); snd.whoosh(); } }
  else if (s.ph === 'hoch') { const q = clamp(s.t / HOCH, 0, 1); s.phi = L.s * lerp(UNTEN, 0.1, q * q * (3 - 2 * q)); if (q >= 1) { los('gehen'); tip(phone ? 'Laufen halten: mit dem Board ins Wasser' : 'Leertaste halten: mit dem Board ins Wasser laufen', 6); } }
  else if (s.ph === 'gehen') {
    const tief = Math.max(0, waves.height(P.x, P.z) - D.h(P.x, P.z)), v = a || inp.ay > 0.4 || keys.ArrowUp || keys.KeyW ? lerp(1.9, 0.85, clamp(tief / TIEF, 0, 1)) : 0; s.v = damp(s.v, l.trag > 0.9 ? v : 0, 5, dt); if (v) l.trag = Math.min(1, l.trag + dt / 0.6); yaw = Math.atan2(L.b[0] - L.a[0], L.b[1] - L.a[1]); s.weg = Math.min(L.d, s.weg + s.v * dt); const q = s.weg / L.d, x = lerp(L.a[0], L.b[0], q), z = lerp(L.a[1], L.b[1], q); P.vx = (x - P.x) / dt; P.vz = (z - P.z) / dt; P.x = x; P.z = z; const g0 = l.g; l.g += s.v * dt * 4.4; l.v = clamp(s.v / 1.7, 0, 1);
    if (Math.floor(g0 / Math.PI) !== Math.floor(l.g / Math.PI) && tief > 0.06) { snd.splash(0.05 + 0.08 * tief); splash(P.x, waves.height(P.x, P.z), P.z, 5, 0.9); } if (s.weg >= L.d) { los('sitzen'); tip('Hinsetzen, Board an die Füße', 2); }
  } else if (s.ph === 'sitzen') { l.v = damp(l.v, 0, 8, dt); yaw = L.yaw; l.sitz = Math.min(1, s.t / 1.6); if (s.t > 1.9) { los('bereit'); tip(phone ? 'Los: Der Kite taucht ab und zieht dich aufs Board' : 'Leertaste: Der Kite taucht ab und zieht dich aufs Board', 6); } }
  else if (tap) return strandLos();
  P.yaw += wrap(yaw - P.yaw) * (1 - Math.exp(-dt * 3.2)); { const c = Math.cos(P.yaw) * wdir.x - Math.sin(P.yaw) * wdir.z; l.luv = -Math.sign(c) || 1; } if (s.ph === 'sitzen' || s.ph === 'bereit') l.luv = Math.sign(Math.sin(L.yaw) * wdir.z - Math.cos(L.yaw) * wdir.x) || 1;
  l.daumen = damp(l.daumen, s.ph === 'daumen' ? 1 : 0, 7, dt); P.y = lerp(D.h(P.x, P.z), waves.height(P.x, P.z) + 0.02, l.sitz); strandKite(dt);
}
// Wasserstart: Der Kite taucht zur Fahrtseite ab, ab hier rechnet wieder die Physik
function strandLos() {
  const L = P.ss.L, c = Math.sin(L.yaw) * -wdir.z + Math.cos(L.yaw) * wdir.x, K = newKite(Math.sign(c) || 1), k = P.K.k.clone(); P.ss = null; life.sperr = null; st.land = null; st.auf = 1; P.dry = 0; P.yaw = L.yaw; P.y = waves.height(P.x, P.z); P.py = 0; P.B.reset(P.y); P.K = K; kiteStart(K, Math.atan2(k.x * -wdir.z + k.z * wdir.x, k.y)); P.vx = Math.sin(P.yaw) * 1.2; P.vz = Math.cos(P.yaw) * 1.2; P.u = 1.2; P.sink = 1; P.prs = 1; craft.bd.position.set(0, 0, 0); craft.bd.rotation.set(0, 0, 0); splash(P.x, P.y, P.z, 20, 2); snd.splash(0.3); score = 0; hints();
}
function strandWeg() { if (!P.ss) return; life.sperr = null; if (helfer) helfer.R.g.visible = false; st.land = null; craft.bd.position.set(0, 0, 0); craft.bd.rotation.set(0, 0, 0); respawn(true); P.prs = 1; hints(); } // überspringen: gleich auf dem Wasser
const hA = V(), hB = V(), hM = new THREE.Matrix4();
function helferDraw(dt) { // steht außen an der Vorderkante, lässt los und geht ein paar Schritte zurück
  const h = helfer; if (!h?.R.g.visible) return; const s = P.ss, l = h.l, halt = s && (s.ph === 'warten' || s.ph === 'daumen'), D = SPOTS[spotKey], g = h.R.g; if (halt) {
    craft.kite.g.updateMatrixWorld(); const e = q => V(...craft.kite.hand(q)).applyMatrix4(craft.kite.g.matrixWorld), u = e(1), o = e(-1); hA.copy(u.y < o.y ? u : o); hB.copy(u.y < o.y ? o : u).sub(hA).normalize(); const r = Math.hypot(P.K.k.x, P.K.k.z); h.dx = P.K.k.x / r; h.dz = P.K.k.z / r; h.x = hA.x + h.dx * 0.26 - wdir.x * 0.34; h.z = hA.z + h.dz * 0.26 - wdir.z * 0.34; h.yaw = Math.atan2(wdir.x * 0.7 - h.dx, wdir.z * 0.7 - h.dz); /* luvseitig neben der Vorderkante, Blick zum Fahrer */ h.t = 0; l.halt = 1; }
  else { h.t += dt; l.halt = Math.max(0, l.halt - dt * 2.5); l.daumen = damp(l.daumen, h.t > 1 && h.t < 3 ? 1 : 0, 6, dt); const v = h.t > 3.2 && h.weg < 4 ? 1.1 : 0; l.v = damp(l.v, v / 1.5, 6, dt); l.g -= v * dt * 4.4; h.weg += v * dt; h.x += h.dx * v * dt; h.z += h.dz * v * dt; }
  g.position.set(h.x, Math.max(D.h(h.x, h.z), waves.height(h.x, h.z) - 0.5), h.z); g.rotation.y = h.yaw; g.updateMatrixWorld(); hM.copy(g.matrixWorld).invert(); helferPose(h.R, l, l.halt > 0 ? hA.clone().applyMatrix4(hM) : null, hB.clone().transformDirection(hM), dt);
}

// ---------- Physik ----------
// Böe am Ort als Faktor. Im freien Wind sanft, in unruhiger Luft (t gegen 1) mit harten Spitzen und Löchern. Ein großes Segel spürt jede Böe
const boe = (x, z, t) => { const g = waves.gust(x, z), u = Math.max(0, t - 0.12); return (cfg.sport === 'wind' ? 0.92 + 0.28 * g : 0.94 + 0.24 * g) + u * (0.55 * (g - 0.42) + 0.07 * Math.sin(time * 2.3 + x * 0.05) + 0.05 * Math.sin(time * 3.7 + z * 0.05)); };
// Wind am Kite im Verhältnis zum Fahrer: Er fliegt weiter in Lee und bis über die Baumwipfel
const obenWind = K => { const y = P.y + K.k.y * LINE, x = P.x + K.k.x * LINE, z = P.z + K.k.z * LINE, w = waves.wind(x, z, wK), h = lerp(w.lo, w.hi, sstep(3, 17, y)); return clamp(lerp(h, 1, sstep(19, 38, y)) * boe(x, z, w.tu) / Math.max(0.2, P.wr || 1), 0.4, 3); };
const so = {};
function step(dt) {
  const s = S(), sport = cfg.sport; let ix = inp.x, iy = inp.y, a = inp.a; const gust = 1 + 0.1 * Math.sin(time * 0.37) + 0.06 * Math.sin(time * 1.13 + 2); { const w = P.wf ||= {}, t = river() ? 0 : (waves.wind(P.x, P.z, w), w.tu), d = 0.13 * t * Math.sin(time * 0.31 + P.x * 0.004) + 0.07 * t * Math.sin(time * 0.83 + 1); /* hinter Land dreht der Wind hin und her */ P.wr = river() ? 1 : w.lo * boe(P.x, P.z, t); W.set(wdir.x * Math.cos(d) - wdir.z * Math.sin(d), 0, wdir.z * Math.cos(d) + wdir.x * Math.sin(d)).multiplyScalar(wms * gust * P.wr); }
  if (P.ss) return strandStep(dt);
  if (st.auf > 0) st.auf = Math.max(0, st.auf - dt / 0.9);
  if (mode === 'menu' || fly) { // Demo-Fahrt, auch während des Überflugs
    a = sport === 'sup' || (sport === 'surf' && !P.on); iy = sport === 'wing' ? 0 : 0.6; const want = river() ? Math.sin(time * 0.9) * 0.6 : oceanSurf() ? (P.on ? 0.98 + 0.12 * Math.sin(time) : 0.15) : windy() ? Math.atan2(wdir.x, wdir.z) + (P.dir ??= Math.sign(wrap(P.yaw - Math.atan2(wdir.x, wdir.z))) || 1) * (Math.PI / 2 + 0.12 * Math.sin(time * 0.2)) : P.yaw + 0.05; ix = clamp(-wrap(want - P.yaw) * 2.2, -1, 1); const D = SPOTS[spotKey]; if (dead <= 0 && !oceanSurf() && D.real && (waves.ground(P.x, P.z) > -tief() - 0.05 || P.x < D.lim[0] + 60 || P.x > D.lim[1] - 60 || P.z < D.lim[2] + 60 || P.z > D.lim[3] - 60)) respawn(true); }
  const depth = P.dep ?? 3, flow = river() ? 5 : 0;
  const hy = river() ? (x, z) => waves.height(x, z) : top, y0 = hy(P.x, P.z), sw = waves.swell(P.x, P.z, so), e = 0.7, gx = (hy(P.x + e, P.z) - hy(P.x - e, P.z)) / (2 * e), gz = (hy(P.x, P.z + e) - hy(P.x, P.z - e)) / (2 * e); P.sx = damp(P.sx, gx, 14, dt); P.sz = damp(P.sz, gz, 14, dt); let cwx = 0, cwz = -flow; if (!P.air) { const c = probe(); if (sport === 'kite') [cwx, cwz] = c; } // Strömung unter dem Board
  const svy = clamp((y0 - P.py) / dt, -12, 12); P.svy = P.py ? damp(P.svy, svy, 20, dt) : 0; P.py = y0; st.t += dt; st.pad = false;
  if (dead > 0 && craft.kite) { absetzen(); P.K.loop = 0; kiteSim(dt, 0, -1); }
  if (dead > 0) { dead -= dt; falling(dt); if (dead < 0.3) $('fade').style.opacity = 1; if (dead <= 0) { if (oceanSurf() || river()) { dead = 0.01; reset(); } else { const [x, z] = offTower(P.x, P.z), y = bd ? P.yaw : 0, [a, b] = offTower(...seaward(x, z, tief() + 0.5)); respawn(false); P.yaw = y; put(a, b, Math.hypot(a - x, b - z) > 2); P.vx = P.vz = 0; $('fade').style.opacity = 0; } } return; }
  P.pr = a && !P.prs; P.prs = a; { const h = mode === 'play' && !fly && (supWasser() && !sf() ? inp.sp : a) && (sport !== 'surf' || !!P.on); P.neu = h && (!P.hd || P.neu) && !(craft.kite && P.air && !P.hop); P.hd = h; } /* P.hd: Sprungknopf gehalten, P.neu: frisch gedrückt und noch nicht verbraucht. Schon vor der Landung gedrückt zählt danach */ if (craft.kite) kiteSim(dt, ix, iy);
  if (craft.kite) st.lad = damp(st.lad || 0, !P.air && P.hz ? 0.3 + 0.7 * P.load : 0, 7, dt); // nur fürs Bild: Der Fahrer lädt den Sprung und stemmt sich gegen den Kite
  if (P.dry > 0.35 && !P.air) { a = false; absetzen(); } if (P.wt && (P.dry > 0.35 || sport === 'surf' && !P.on)) P.wt = null; if (P.wt && sport === 'sup') { a = false; iy = Math.min(iy, 0); } if (P.air) return craft.kite ? kiteAir(dt, y0, ix, iy) : airStep(dt, y0, ix, iy);
  // Kurs
  let fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rvx = P.vx - cwx, rvz = P.vz - cwz, u = rvx * fx + rvz * fz, lat = rvx * fz - rvz * fx; const v = Math.abs(u);
  let rate = 0; if (windy()) rate = s.turn * (0.55 + 0.45 * Math.min(1, v / 6)) * (v > 14 ? 14 / v : 1); else if (sport === 'sup') { rate = 0.95 - 0.2 * Math.min(1, v / 3) + (iy < -0.4 ? 0.5 : 0); supWind(dt, fx, fz, v); } else rate = P.on ? 2.3 : 1.5;
  let turn = ix; if (windy() && mode === 'play') { // Kurshilfe: nicht in den Wind stellen, losgelassen auf gutem Kurs bleiben
    const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), o = Math.abs(off), sg = Math.sign(off) || 1; if (o > 2.05 && -turn * sg > 0) turn *= clamp((2.4 - o) / 0.35, 0, 1); if (Math.abs(ix) < 0.12) { if (o > 1.9) turn += sg * Math.min(0.6, (o - 1.9) * 2); else if (o < 0.95) turn -= sg * Math.min(0.5, (0.95 - o) * 1.5); } }
  if (craft.kite) { const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), o = Math.abs(off), sg = Math.sign(off) || 1; turn = ix;
    const go = sstep(3.8, P.foil > 0.5 ? 5.4 : 7, v), am = (bau().hoch + (kf() ? 0.17 * P.foil : craft.direct ? 0.02 : 0)) * go, hi = lerp(1.66, P.tw ? 1.94 : 2.05, go) + am, keep = lerp(1.62, P.tw ? 1.87 : 1.98, go) + am, lo = lerp(1.5, 1.18, go); /* Höhe gibt es nur mit Fahrt: Wird das Board langsam, fällt es von selbst ab und nimmt neu Fahrt auf */
    if (P.jibe) P.rec = 1; else if (o > 1.63 || Math.abs(ix) > 0.12) P.rec = 0;
    if (o > hi - 0.3 && -turn * sg > 0) turn *= clamp((hi - o) / 0.3, 0, 1); if (-turn * sg > 0 && o > 1.5) turn *= 0.62; /* mit Zug an den Wind ziehen, nicht reißen */ if (!P.jibe && turn * sg > 0 && o < lo + 0.15) turn *= clamp((o - lo + 0.15) / 0.3, 0, 1); if (o > hi && !P.jibe) turn += sg * Math.min(0.5, (o - hi) * 3);
    if (Math.abs(ix) < 0.12) { if (P.jibe) turn = P.jibe; else if (o > keep) turn = sg * Math.min(0.5, (o - keep) * 3); else if (o < (P.rec ? 1.65 : lo)) turn = -sg * Math.min(0.7, ((P.rec ? 1.7 : lo) - o) * 2.2); } /* losgelassen bleibt der gewählte Kurs, nach der Halse geht es wieder leicht an den Wind */
    if (nachSprung() < 4 && !P.jibe && -turn * sg > 0) turn *= lerp(0.12, 1, sstep(90, 380, P.K.T)); /* nach der Landung erst laufen lassen und anluven, wenn der Kite wieder zieht */
    if (P.jibe && turn * P.jibe > 0) { const pr = clamp((P.K.phi * P.jibe + 0.75) / 1.1, 0, 1); turn *= lerp(0.3, 1.1, pr); } }
  if (P.wish) { const id = P.wish; P.wish = null; turnTo(id); } if (P.mv) turn = turnStep(dt, v, turn, rate); if (P.jb?.w) turn = P.jb.x < 2 * Math.PI - 1.65 ? -P.jb.s : 0;
  if (windy() && v < 1.6 && !P.jb?.w && !(P.mv?.ph || P.mv?.id[0] === 'w')) { const up = Math.cos(P.yaw - Math.atan2(-wdir.x, -wdir.z)); if (up > 0.6) turn += Math.sign(Math.sin(P.yaw - Math.atan2(-wdir.x, -wdir.z))) * -0.8; }
  const carve = sport === 'surf' && P.on || P.foil > 0.5 && !craft.kite; if (carve) { // Kurven fährt man über die Schräglage: erst umlegen, dann zieht das Brett herum. Je schneller, desto weiter der Bogen
    P.cb = damp(P.cb || 0, -turn * (sport === 'surf' ? 0.98 : 0.86), sport === 'surf' ? 9 : 7.5, dt); P.yr = damp(P.yr, clamp(G * Math.tan(P.cb) / Math.max(v, 4), -2.5, 2.5), 14, dt); } else { P.cb = P.bank; P.yr = damp(P.yr, -turn * rate + P.kick + P.pk, 7, dt); } P.yaw += P.yr * dt; if (river()) { P.yaw = clamp(P.yaw, -1.15, 1.15); }
  fx = Math.sin(P.yaw); fz = Math.cos(P.yaw); u = rvx * fx + rvz * fz; lat = rvx * fz - rvz * fx; if (sport !== 'kite') lat *= Math.exp(-(sport === 'surf' ? 4.5 : sport === 'sup' && !(P.foil > 0.5) ? lerp(1, 2.2, sstep(0.2, 1.5, v)) : 6) * dt); if (sport === 'sup') lat += P.wl * dt; u += Math.abs(P.yr) * Math.abs(lat) * 0.1 * dt;
  const slope = P.sx * fx + P.sz * fz; let acc = -G * slope * (sport === 'surf' ? 0.95 : sport === 'sup' ? 0.75 : P.foil > 0.5 ? 0.35 : 0.5);
  let hike = 0, boom = 0.5, side = st.sideT || 1;
  if (sport === 'kite') { [u, lat] = kiteBoard(dt, u, lat, fx, fz, iy, slope, P.sx * fz - P.sz * fx); if (dead > 0) return; acc = 0; hike = clamp(P.lean / 1.05, 0.05, 0.84); if (P.hz) hike = Math.max(hike, 0.3 + 0.54 * P.load); side = st.sideT; if (P.mv && !P.mv.stick) { const m = P.mv, w = m.id[0] === 'w'; if (w) { if (craft.direct) hike = Math.min(hike, m.ph ? 0.28 : 0.6); if (m.ph) u += ((P.foil > 0.5 ? 4.6 : 3.4) - u) * (m.id === 'wr' ? 2.4 : 1.3) * dt; /* mit Schwung bleibt er in der Wende auf dem Foil */ side = (w && m.ph ? m.t1 > 0.35 : false) ? -m.sg : m.sg; } else if (m.id[0] === 'h' && m.t > 0.4) { side = -m.sg; hike = Math.sign(leeOff()) === m.sg ? Math.max(hike * 0.8, clamp(Math.atan(v * Math.abs(P.yr) / G) * 0.95, 0, 0.8)) : Math.min(hike, 0.085 * v); if (m.id === 'hf' && Math.abs(leeOff()) < 0.9) hike = Math.min(hike, 0.2); /* zum Umsteigen steht er aufrecht */ } } }
  else if (windy()) {
    const ax = W.x - (P.vx), az = W.z - P.vz, aw = Math.hypot(ax, az) || 1e-3, dot = (fx * ax + fz * az) / aw, cr = (fz * ax - fx * az) / aw, sinG = Math.abs(cr); if (sinG > 0.12) side = -Math.sign(cr); /* Wind kommt von dieser Seite */ side = jibing(dt, side);
    let pow = 0.82 + 0.24 * Math.max(0, iy); if (iy < -0.25) pow = Math.max(0, 0.82 + (iy + 0.25) * 1.2); if (P.jb) pow *= 1 - (s.foil ? 0.12 : 0.7) * Math.sin(Math.PI * clamp((P.jb.q - 0.55) / 0.45, 0, 1)); /* beim Schiften steht kurz kein Druck im Segel */ if (P.jb?.w) pow *= lerp(0.25, 1, sstep(0.3, 1.1, Math.abs(P.jb.x - Math.PI))); /* im Wind liegt der Wing flach über dem Kopf und bremst kaum */ if (sport !== 'kite' && a) pow *= 0.9; if (s.foil) { acc += pump(dt, v, iy, a) * sstep(-0.95, -0.6, dot); const mehr = P.dk || 0; pow *= 1 + 0.35 * mehr; if (iy <= 0.3) pow *= 1 - 0.8 * sstep(11.2 + 2.6 * mehr, 12.7 + 2.6 * mehr, v); /* losgelassen öffnet der Fahrer den Wing, bevor es zu schnell wird */ } const cd = 0.17 + 0.95 * Math.max(0, dot) ** 2, q0 = s.K * lerp(0.57, 1, sstep(3.5, 8, v)) /* erst mit Fahrt liegt die Strömung an */ * rig * aw * aw * pow, press = q0 * (s.CL * Math.max(0, -dot) + 0.17 * sinG), hold = s.side * (1 + 0.6 * Math.max(0, iy)), q = q0 * Math.min(1, hold / Math.max(press, 0.01)), sd = Math.min(press, hold); /* Seitendruck: Mehr, als er mit dem Körper halten kann, lässt der Fahrer aus dem Segel. Finne und Foil bremsen, je mehr sie dagegenhalten. Darum ist Raumwind am schnellsten und Höhe kostet Fahrt */ acc += q * (s.CL * sinG + cd * dot) - Math.sign(u) * s.ind * sd * sd * sstep(0.5, 3, v); hike = clamp(q * sinG * 0.26, 0, 1); boom = lerp(0.16, 1.25, sstep(-0.85, 0.9, dot));
    if (P.jb?.w && P.foil > 0.5) acc += 2.4 * sstep(6.6, 4.8, v); /* ohne Zug pumpt er mit den Beinen, damit das Foil trägt */
    const frei = P.B.dry > 0.04 && (P.up || P.foil > 0.5); P.foil = s.foil ? damp(P.foil, frei ? 1 : 0, frei ? 5 : 2.5, dt) : 0; /* ein Hüpfer über eine Welle ist noch kein Foilen */ const pl = Math.min(v, s.plane), dr = s.foil ? lerp(s.hump * v * v * (1 - 0.55 * clamp((v / LIFTV) ** 2, 0, 1)), s.c0 + s.c2 * v * v, P.foil) : v < s.plane ? s.hump * v * v : Math.max(s.c0 + s.c2 * v * v, s.hump * pl * pl * Math.exp(-(v - s.plane) * 0.9)); acc -= Math.sign(u) * dr * (1 + Math.abs(P.yr) * lerp(0.18, 0.05, P.foil)); if (iy < -0.25) acc -= u * -iy * 0.35;
  } else if (sport === 'sup') {
    if (sf()) acc += P.wa + supFoil(dt, ix, iy, a, v, slope, fx, fz, u); else {
    acc += P.wa + supPaddle(dt, ix, iy, a, fx, fz); const push = !river() && sw.H > 0.35 && fz > 0.35 ? sstep(-1.2, 0.6, sw.d) * sstep(waves.s.wf * 2.2, waves.s.wf * 1.1, sw.d) * clamp(waves.s.c * 1.03 / Math.max(fz, 0.6) - v, 0, 1.6) : 0; if (a || v > 3) acc += push * 3.4; /* kräftig paddelnd nimmt die Welle das Brett mit */ const wash = u * v * 0.15 + u * 0.08; P.gl = damp(P.gl || 0, push > 0.05 || P.ride > 0 ? 1 : 0, 3, dt); acc -= Math.sign(u) * Math.min(Math.abs(wash) + (v > 6.8 ? 9 : 0), v > 1.8 ? 1 + 0.02 * v * v + 0.9 * Math.max(0, v - 6.8) ** 2 + 9 * (1 - P.gl) : 9); /* nur am Hang einer Welle kommt das lange Brett ins Gleiten, bei viel Tempo gräbt sich die lange Nase ein */ if (iy < -0.4) acc -= u * 1.2; if (v > 3.4 && push + P.ride > 0 && slope < 0.04) P.rt = true; else P.rt = false; }
    if (P.rt) { const w0 = P.ride; P.ride += dt; P.off = 0; if (w0 < 0.5 && P.ride >= 0.5) tip(sf() ? 'Welle erwischt: jetzt trägt sie dich, gleiten lassen und lenken' : phone ? 'Welle erwischt: schräg am Hang entlang lenken. Sprung halten zeigt die Tricks' : 'Welle erwischt: schräg am Hang entlang lenken. Leertaste halten zeigt die Tricks', 3); if (P.ride > 1 && Math.floor(P.ride) !== Math.floor(w0)) punkte(15); } else if (P.ride && (P.off = (P.off || 0) + dt) > 0.8) { if (P.ride > 2) { const n = Math.round(P.ride); add(n * 20, 'Welle abgeritten', `${n} s`); rec('welle', n); save(); } P.ride = 0; }
  } else {
    const d = sw.d, face = sw.H > 0.55 && d > -1.2 && d < waves.s.wf * 2.5, fc = sstep(-1.2, 0.4, d) * sstep(waves.s.wf * 2.5, waves.s.wf * 1.2, d), cg = river() ? 0 : waves.s.c;
    if (!P.on) { st.pad = a; if (a) { acc += 1.7; if (Math.random() < 0.2) water.spawn(P.x + rr(0.4), P.z + 0.3, 0, 0, 0.2, 0.6, 1); } acc -= u * v * 0.3; if (face && a && d < waves.s.wf * 1.6 && fz > 0.3) { P.take += dt; acc += 7 * fc; if (P.vz > cg * 0.62 || P.take > 0.75) { P.on = 1; P.ride = 0; u = Math.max(u, cg * 1.05); say('Take-off', '', 0.9); tip('Lenke zur grünen Schulter, weg vom Weißwasser'); } } else P.take = Math.max(0, P.take - dt); if (!river() && d < -9 && d > -30) { missT += dt; if (missT > 1.6) { missT = -99; reset('Welle verpasst', phone ? 'Halte Paddeln, sobald sie anrollt' : 'Halte W, sobald sie anrollt'); } } }
    else { P.ride += dt; acc -= u * v * 0.016 + 0.25 * Math.sign(u) + Math.abs(P.yr) * v * 0.05; if (iy < -0.3) acc -= u * 0.35; if (iy > 0.3) acc += 0.9;
      const want = cg + 4.6 * (fz - 0.6) - (d - waves.s.wf * 0.62) * 0.95 + (river() ? 0.4 * iy : 0); P.assist = damp(P.assist, (want - P.vz) * fc, 9, dt);
      if (sw.f > 0.45 && d > -1.5 && !river()) { P.foamT = (P.foamT || 0) + dt; acc -= u * 0.35; if (P.foamT > 1.5) return crash('Vom Weißwasser erwischt'); } else P.foamT = 0;
      turns(dt, v, d);
      const dx = P.x - sw.xp; if (!river() && dx > -4 && dx < 9 && fc > 0.5) { P.inpk += dt; if (P.inpk > 1) { P.inpk = 0; punkte(60); tip('Im Pocket, direkt vor der Lippe: +60', 1.2); } } if (Math.floor(P.ride) !== Math.floor(P.ride - dt)) punkte(10);
      if (d < -2.6 || (d > waves.s.wf * 3.6)) { P.off = (P.off || 0) + dt; if (P.off > 0.7) { const t = P.ride; P.on = 0; P.off = 0; if (river()) { return crash('Abgetrieben'); } const n = Math.round(t); rec('welle', n); rec('punkte', score); save(); reset(d < 0 ? 'Über die Schulter raus' : 'Welle verloren', `${n} s auf der Welle`); } } else P.off = 0;
      if (!river() && depth < 0.75) { const n = Math.round(P.ride); add(300, 'Bis zum Strand', `${n} s auf der Welle`); rec('welle', n); rec('punkte', score); save(); P.on = 0; return reset(); } }
  }
  if (sport === 'sup') { if (P.foil > 0.5) { P.tl = damp(P.tl, 0, 5, dt); P.tv = P.spr = 0; } else balance(dt, ix, iy, v, fx, fz); if (dead > 0) return; }
  if (s.foil) acc *= lerp(0.6, 0.95, P.foil); /* Board, Fahrer und mitgeschlepptes Wasser sind träge */ u += acc * dt; u = clamp(u, -2, 24); P.vx = u * fx + lat * fz + cwx; P.vz = u * fz - lat * fx + cwz;
  if (river()) { if (Math.abs(P.x) > 6.5) { P.x = Math.sign(P.x) * 6.5; P.vx *= -0.3; P.yaw *= 0.9; } }
  if (!river()) { shoal(dt, waves.height(P.x, P.z)); if (dead > 0) return; const [a, b, c, d] = SPOTS[spotKey].lim; if (P.x < a || P.x > b || P.z < c || P.z > d) reset('Zurück ins Revier', 'Hier endet die Karte'); }
  P.x += P.vx * dt; P.z += P.vz * dt; if (sport === 'surf' && P.on) P.z += P.assist * dt * 0.95; P.u = Math.hypot(P.vx, P.vz + flow); if (mode === 'play') { rec('kmh', Math.round(P.u * 3.6)); }
  // Vertikale
  if (sport === 'kite' && !kf()) float(dt, Math.abs(u), y0); else swim(dt, Math.abs(u), y0, iy); if (P.air || dead > 0) return;
  // Absprung
  if (sport === 'kite') kiteJump(dt); else springen(dt, sw.d); if (dead > 0 || P.air && sport !== 'kite') return;
  wasserStep(dt); if (P.wt) { inp.hop = false; absetzen(); }
  if (sport === 'sup' && inp.hop && !P.air) { inp.hop = false; if (sf() && P.foil < 0.5) { P.want = null; tip('Erst aufs Foil kommen, dann springen', 1.6); } else { jump(3.3 + clamp(P.gvy, 0, 2.5)); return; } }
  // Haltung
  st.sideT = side; st.side = P.jb ? lerp(P.jb.s, -P.jb.s, sstep(0.42, 0.88, P.jb.q)) : damp(st.side, side, 5, dt); st.jq = P.jb?.q || 0; st.js = P.jb?.s; st.jw = !!P.jb?.w; st.fs = P.fs; st.fp = P.fp || 0; if (sport === 'kite') stance(dt); if (sport === 'kite') { P.hv = (P.hv || 0) + ((hike - st.hike) * 42 - (P.hv || 0) * 9) * dt; st.hike = clamp(st.hike + P.hv * dt, 0, 1); } else st.hike = damp(st.hike, hike, 4, dt); st.boom = damp(st.boom, boom, 4, dt); st.turn = damp(st.turn, -P.yr / 2, 8, dt); st.crouch = damp(st.crouch, clamp(P.load + (windy() ? 0.1 : 0.25) + Math.abs(P.svy) * 0.04, 0, 1), 8, dt); if (sport === 'kite') st.crouch = clamp(P.B.leg * 5 + P.load * 0.45 + P.sink * 0.5, 0, 1.8); else { const g = Math.hypot(1, P.u * P.yr / G) - 1; st.load = damp(st.load || 0, clamp(g, 0, 1.2), 7, dt); st.crouch = clamp((sport === 'surf' ? 0.4 : sport === 'wind' ? 0.12 : 0.28) + P.B.leg * 5 + P.load * 0.6 + st.load * 0.5, 0, sport === 'surf' ? 1.35 : 1.7); } /* Fliehkraft und Stöße drücken in die Knie */ st.lean = damp(st.lean || 0, (P.cb || 0) + (sport === 'sup' ? P.tl * 1.7 : 0), 9, dt); if (sport === 'sup') { st.crouch = clamp(st.crouch + Math.abs(P.tl) * 0.9, 0, 1.7); st.cad = P.cad; } st.bp = damp(st.bp || 0, 0, 9, dt); st.br = damp(st.br || 0, 0, 9, dt); st.fly = damp(st.fly || 0, 0, 7, dt); P.gr = damp(P.gr ?? 1, 1, 16, dt); st.prone = sport === 'surf' && !P.on ? 1 : 0;
  if (P.dry > 0.35) { st.hike = damp(st.hike, 0.06, 5, dt); st.crouch = damp(st.crouch, 0.15, 5, dt); P.pit = damp(P.pit, 0, 5, dt); P.rol = damp(P.rol, 0, 5, dt); }
  const bank = sport === 'kite' ? P.foil > 0.5 ? clamp(Math.atan(P.u * P.yr / G) * 0.9, -0.6, 0.6) : craft.direct ? clamp(P.yr * 0.42 * Math.min(1, P.u / 5), ...(P.mv?.id === 'hf' && P.mv.ph ? [-0.25, 0.25] : [-0.6, 0.6])) : P.yr * 0.25 * Math.min(1, P.u / 5) : carve ? P.cb * (sport === 'surf' ? 0.8 : 0.9) : clamp(Math.atan(P.u * P.yr / G) * (sport === 'sup' ? 0.35 : 0.6), -0.5, 0.5); P.bank = damp(P.bank, bank, 8, dt); const edge = sport === 'kite' ? st.side * (st.hike * (P.foil > 0.5 ? 0.2 : craft.direct ? 0.3 : 0.42) + (P.hz ? (P.foil > 0.5 ? 0.08 : 0.24) * P.load : 0)) /* beim Laden kantet er immer stärker an */ : st.side * st.hike * (P.foil > 0.5 ? 0.2 : 0.03);
  const sl = P.foil > 0.5 ? 0.25 : 1; P.pit = -P.B.pitch; P.rol = damp(P.rol, Math.atan((P.sx * fz - P.sz * fx)) * sl * (sport === 'surf' ? 0.95 : 0.85) - P.bank - edge - (P.tl || 0) * 0.35, 12, dt);
  if ((P.foil > 0.5 || P.B.wet > 0.15) && !(P.mv?.h > 0.1)) wakeFx(dt, fx, fz);
}
// Wasser unter Heck, Mitte und Nase des Kiteboards abtasten. Liefert die mittlere Strömung.
function probe() {
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let cx = 0, cz = 0, sx = 0, sz = 0;
  for (let i = 0; i < 3; i++) { const l = (i - 1) * P.B.o.len, o = waves.surface(P.x + fx * l, P.z + fz * l, so2), p = P.B.pt[i], g = river() ? -9 : waves.ground(P.x + fx * l, P.z + fz * l) + 0.02; if (g > o.h) { const [a, b] = slopeAt(P.x, P.z, 2), k = Math.abs(waves.ground(P.x + a * 2, P.z + b * 2) - waves.ground(P.x - a * 2, P.z - b * 2)) / 4; o.h = g; o.sx = a * k; o.sz = b * k; o.vx = o.vz = o.ht = 0; } p.h = o.h; p.sl = o.sx * fx + o.sz * fz; p.rate = o.ht + o.sx * P.vx + o.sz * (P.vz + (P.on ? P.assist * 0.95 : 0)); cx += o.vx / 3; cz += o.vz / 3; sx += o.sx / 3; sz += o.sz / 3; }
  P.sx = sx; P.sz = sz; return [cx, cz];
}
const so2 = {};
// Auf und Ab aller anderen Bretter mit demselben Schwimmkörper. Im Stand trägt das Volumen, in Fahrt der Gleitdruck, beim Wing das Foil
// Wingfoil: Unter LIFTV (m/s) schwimmt das Board, das Foil hängt ganz im Wasser. Mit Zügen am Wing kommt Fahrt ins Board.
// Knopf halten pumpt kräftig, sonst pumpt der Fahrer von selbst sanft. Auf dem Foil bringt Stick nach vorn weitere Züge
const LIFTV = 4.4, LIFTK = 4.2, HOT = 13.2, HOTK = 10.2; // LIFTK, HOTK: dasselbe fürs Foilboard am Kite
function pump(dt, v, iy, a) {
  if (!a) P.ph = false; else if (P.foil < 0.5) P.ph = true; // wer beim Abheben noch hält, lädt nicht gleich den Sprung
  /* Pump-Knopf: Jeder Zug drückt Luft unter den Wing. Der Druck P.dk schiebt und hebt das Foil. Halten zieht im gleichen Takt weiter */
  const hold = inp.pb || kraftTaste() || fly && P.foil < 0.5, fliegt = P.foil > 0.5, d0 = P.dk || 0; P.zt = Math.max(0, (P.zt || 0) - dt); P.zn = hold ? (P.zn ?? 0) - dt : 0;
  if ((inp.zug || hold && P.zn <= 0) && P.dry < 0.35 && !P.bre) { P.zn = 0.42; P.zt = 0.6; P.dk = Math.min(1.25, d0 + 0.23); snd.zug(P.dk); } inp.zug = false;
  P.dk = clamp((P.dk || 0) - (0.12 + 0.35 * d0 + (iy < -0.25 ? 1.5 : 0)) * dt, 0, fliegt ? 1.25 : 0.35); if (d0 < 0.68 && P.dk >= 0.68) tip(phone ? 'Zu viel Druck! Pause machen oder Stick zurück' : 'Zu viel Druck! Pause machen oder S drücken', 1.6);
  const on = P.dry > 0.35 ? 0 : P.ph || P.zt > 0 ? 1 : P.foil < 0.5 ? (iy > -0.25 ? (iy > 0.5 ? 0.8 : 0.42) : 0) : iy > 0.5 ? 0.26 : 0, q0 = st.pq || 0; st.pump = damp(st.pump || 0, on, 6, dt); st.pq = st.pump < 0.02 ? 0 : q0 + dt * (5.4 + 3.4 * on);
  if (Math.floor(q0 / 6.2832) !== Math.floor(st.pq / 6.2832) && st.pump > 0.6) snd.splash(0.05); return Math.max(0, Math.sin(st.pq)) * st.pump * (P.foil > 0.5 ? 3.6 : 4.6);
}
// Zu schnell: Das Foil trägt mehr, als der Fahrer wegdrücken kann. Das Board steigt und wippt, bis das Foil Luft zieht
function tooFast(dt, v, iy, y0) {
  const h0 = P.hot || 0, lim = kf() ? iy > 0.3 ? HOTK : HOTK + 1.5 : iy > 0.3 ? HOT : HOT + 2; P.hot = clamp(h0 + (P.foil < 0.5 ? -2 : v > lim ? Math.min(0.3, (v - lim + 0.4) * 0.4) : iy < -0.25 ? -1.8 : -0.7) * dt, 0, mode === 'play' ? 1.15 : 0.3);
  if (h0 < 0.12 && P.hot >= 0.12) tip(kf() ? 'Zu schnell! S-Kurve loslassen, sonst hebt das Foil aus' : phone ? 'Zu schnell! Stick zurück, sonst hebt das Foil aus' : 'Zu schnell! S drücken, sonst hebt das Foil aus', 1.8); /* beim Kiten gibt es kein Vor und Zurück */
  if (!P.bre && (P.hot > 0.55 || (P.hot || 0) + (P.dk || 0) > 0.88) && P.B.y - y0 > (sf() ? 0.66 : 0.78)) { P.zuviel = P.dk > 0.5; P.bre = 1e-3; P.bv = [P.vx, P.vz]; P.B.vy = P.B.vr = 1.8; snd.splash(0.5); for (let i = 0; i < 34; i++) puff(P.x + rr(0.5), y0 + 0.05, P.z + rr(0.5), P.vx * 0.6 + rr(2), 1 + Math.random() * 3, P.vz * 0.6 + rr(2), 0.1 + Math.random() * 0.25, 0.5 + Math.random() * 0.6); }
  const h = P.B.y - y0; P.fz = P.up && P.foil > 0.5 ? (P.fz || 0) + dt : P.aus > 0 ? P.fz : 0; /* wirft ihn beim Start nur eine Welle hoch, zählt das nicht */ P.aus = P.foil > 0.5 && h > 0.9 ? (P.aus || 0) + dt : 0; if (!P.bre && P.aus > 0) { if (P.B.vr > 1.2 && !(P.dk > 0.6)) { if (kf()) { P.pw = 0.4; P.loops = P.lt = 0; } jump(P.B.vr); P.hop = kf(); P.load = P.rq = 0; return; } /* über den Kamm hinausgeschossen: ein echter Sprung */ const kb = Math.exp(-3 * dt), zu = (P.dk || 0) + (P.hot || 0) + (iy > 0.3 ? 0.08 : iy < -0.25 ? -0.4 : 0); P.vx *= kb; P.vz *= kb; /* Ohne Auftrieb bremst es sofort. Mit Druck im Wing, zu viel Tempo oder Gewicht vorn geht er direkt über den Bug. Hat ihn nur die Welle rausgehoben, klatscht das Board aufs Wasser, ist es zu weit draußen, stürzt er auch. Stick zurück fängt das ab */ if (P.fz > 1 && (zu > 0.45 && (h > 1.05 || P.aus > (zu > 0.55 ? 0.05 : 0.14)) || h > 1.45 && iy > -0.25)) { P.bre = 1e-3; P.bv = [P.vx, P.vz]; P.zuviel = P.dk > 0.5; snd.splash(0.5); } } // ohne Schwung ganz draußen: kein Auftrieb mehr
  if (P.bre) { // Das Foil zieht Luft: Der Auftrieb reißt ab, das Board bremst hart und die Nase schlägt ein. Der Körper behält sein Tempo und geht sofort über den Bug
    P.bre += dt; P.load = 0; const k = Math.exp(-4.5 * dt); P.vx *= k; P.vz *= k; st.bp = lerp(-0.16, 0.4, sstep(0.05, 0.24, P.bre)); st.fly = 0; if (P.bre > 0.24 || P.B.vy < 0 && P.B.y - y0 < 0.6) { P.B.vy = 0; crash('Foil aus dem Wasser'); tip(P.zuviel ? 'Zu viel gepumpt: in kleinen Zügen pumpen, sonst fliegt das Foil raus' : P.hot > 0.4 ? 'Zu schnell gewesen: vorher Stick zurücknehmen' : 'Das Foil kam über der Welle raus: vor dem Kamm nicht pumpen und den Stick zurück', 3); } }
}
function swim(dt, v, y0, iy) {
  const B = P.B, o = B.o, sport = cfg.sport, pl = sstep(3, 6.5, v), W0 = MASS * G, w0 = B.dry; let up = 0, trim = 0.02, lift = 0;
  if (sport === 'surf') { trim = P.on ? 0.06 - 0.03 * iy + 0.05 * P.load : 0.05; up = P.on ? 0 : 0.6 * W0; } /* liegend trägt das Wasser einen Teil des Körpers */ else if (sport === 'wind') { trim = 0.02 + 0.06 * pl; up = 0.16 * W0 * st.hike; } else if (sport === 'sup' && !sf()) trim = 0.01 + 0.012 * Math.sin(st.stroke) * (st.pad ? 1 : 0);
  else { // Foil: Auftrieb wächst mit dem Quadrat der Fahrt. Der Fahrer hält die Höhe über dem geglätteten Wasser, nahe der Oberfläche reißt die Strömung ab
    /* der Fahrer liest die Welle voraus: Das Foil folgt der Dünung und glättet nur die kleinen Wellen */ const yv = P.up ? waves.ahead(P.x + P.vx * 0.16, P.z + P.vz * 0.16, 0.16) : y0, f0 = P.fw ?? y0; P.fw = damp(f0, yv, P.up ? 6 : 5, dt); const fr = (P.fw - f0) / dt; P.fr = damp(P.fr || 0, clamp(fr, -4, 1.4), 12, dt); P.rau = damp(P.rau || 0, Math.abs(fr), Math.abs(fr) > (P.rau || 0) ? 4 : 0.5, dt); /* je steiler die See, desto tiefer fährt er, und durch hohe Kämme schneidet er hindurch */ const LV = sf() ? LO : kf() ? LIFTK : LIFTV; P.up = v > (P.up ? LV - (kf() ? 1 : 0.4) : LV); P.hg = damp(P.hg || 0, P.up ? 0.5 - 0.14 * clamp(P.rau / 1.3 - 0.15, 0, 1) : 0, P.up ? 1.8 : 1.3, dt); const hot = Math.max(P.hot || 0, ((P.dk || 0) - 0.62) * 2), dr = P.dk || 0, bot = B.y, tgt = P.fw + P.hg + (P.hot || 0) * 0.42 + dr * 0.38 + Math.max(0, hot) * 0.05 * Math.sin(time * 11) + 0.07 * clamp(iy, -1, 1) - 0.22 * P.load, deep = clamp((y0 + 0.84 - bot) / 0.22, 0, 1), max = (P.dep ?? 3) > 0.75 && !P.bre ? (sf() ? 125 : kf() ? 60 : 48) * v * v * deep : 0; up = kf() ? Math.min(P.K.T * P.K.k.y, (P.hz ? 0.8 : 0.45) * W0) : 0.12 * W0 * st.hike; let zu = 0; if (P.up && !P.bre) for (const t of [0.2, 0.35, 0.5]) zu = Math.max(zu, bot + B.vy * t - 0.36 * G * t * t - waves.ahead(P.x + P.vx * t, P.z + P.vz * t, t) - 0.62); /* fällt die Welle gleich steil ab, drückt er das Board schon vorher runter. Mit zu viel Druck oder Tempo gelingt das nicht */ lift = clamp((MASS + o.mb) * (G + (tgt - bot) * 18 - (B.vy - (P.up ? P.fr : 0)) * 6.6 - 45 * zu * (1 - clamp(((P.hot || 0) + dr - 0.35) * 2.5, 0, 1))) - up, 0, max); trim = 0.03 + 0.05 * (1 - pl) + 0.05 * Math.max(0, hot) * Math.sin(time * 11 + 1) + 0.035 * (st.pump || 0) * Math.sin(st.pq || 0) + clamp(B.vy * 0.05, -0.06, 0.1); for (const p of B.pt) p.sl *= 1 - 0.85 * P.foil; }
  B.step(dt, v, MASS, up, trim, 0, lift); P.y = B.y + o.h; P.gvy = B.vr; if (hf()) { tooFast(dt, v, iy, y0); if (dead > 0 || P.air) return; } if (P.dep < 0.3) P.y = Math.max(P.y, waves.ground(P.x, P.z) + 0.05);
  if (w0 > 0.08 && B.slam > 1.5 && v > 3) { const n = Math.min(30, B.slam * 6), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, l = rr(o.len); puff(P.x + fx * l + fz * s * 0.28, P.y, P.z + fz * l - fx * s * 0.28, P.vx * 0.5 + fz * s * (1 + Math.random() * 2.4), 0.8 + Math.random() * 2, P.vz * 0.5 - fx * s * (1 + Math.random() * 2.4), 0.07 + Math.random() * 0.18, 0.35 + Math.random() * 0.5); } snd.splash(clamp(B.slam / 14, 0.05, 0.4)); }
  if (sport === 'wind' && B.dry > 0.05 && B.vr > 1.3 && P.y - y0 > 0.25 && v > 6) { jump(B.vr); P.load = P.rq = 0; } // über die Kante der Welle hinaus: Das Brett hebt von selbst ab
}
// SUP: Wind drückt auf Fahrer und Brett. Er bremst oder schiebt, treibt quer ab und dreht die Nase nach Lee, solange kaum Fahrt im Brett ist
function supWind(dt, fx, fz, v) {
  const ax = W.x - P.vx, az = W.z - P.vz, k = river() ? 0 : 0.0028 * Math.hypot(ax, az) * (1 - 0.2 * clamp(st.crouch, 0, 1)); P.wa = k * (ax * fx + az * fz); P.wl = k * (ax * fz - az * fx); P.kick = P.wl * 0.25 * (1 - 0.75 * sstep(0.4, 1.8, v));
}
// Paddeln: Halten zieht kräftig und gleichmäßig. Schnelles Tippen sprintet, jeder Tipp treibt die Schlagzahl. Das kostet Puste, und ohne Puste bringt es wenig
const CAD = 0.89, CADMAX = 1.95; // Schläge je Sekunde
function supPaddle(dt, ix, iy, a, fx, fz) {
  P.pk = 0; P.tap = (P.tap ?? 9) + dt; if (P.pr) { P.tr = P.tap < 0.6 ? damp(P.tr || 1 / P.tap, 1 / P.tap, 3.5, 0.2) : 0; P.tap = 0; } if (P.tap > 0.6) P.tr = 0;
  const kraft = (inp.pb || kraftTaste()) && !P.wt; inp.zug = false; if (kraft) a = true; const go = !(P.ride > 0.5), spr = P.tr > 1.3 ? sstep(1.3, 5, P.tr) : 0, on = go && (a || iy > 0.35 || P.tr > 0), full = a || P.tr > 0, want = on ? (kraft ? lerp(1.2, 1.8, sstep(0.03, 0.35, P.en)) : spr ? lerp(1.15, CADMAX, spr) : full ? CAD : 0.7) : 0; P.cad = damp(P.cad, want, want > P.cad ? 5 : 8, dt);
  const s = sstep(CAD + 0.1, CADMAX, P.cad); P.spr = s; P.krf = damp(P.krf || 0, kraft ? 1 : 0, 3, dt); P.en = clamp(P.en + (kraft ? 1 / 60 - s / 26 : s > 0.05 ? -s / 14 : (on ? 1 / 13 : 1 / 8)) * dt, 0, 1); if (!on) { return 0; }
  st.pad = true; const w0 = st.stroke; st.stroke += dt * 6.2832 * Math.max(P.cad, 0.5); if (Math.floor(w0 / 6.2832) !== Math.floor(st.stroke / 6.2832)) { st.n = (st.n || 0) + 1; if (Math.abs(ix) > 0.3) st.psT = ix > 0 ? 1 : -1; else if (st.n % (s > 0.3 ? 6 : 4) === 0) st.psT = -(st.psT || 1); }
  const q = Math.sin(st.stroke); st.pside = damp(st.pside, st.psT || 1, 9 + 9 * s, dt); if (q <= 0) return 0; P.pk = -(st.psT || 1) * q * (full ? 0.12 + 0.05 * s : 0.08); // jeder Zug schiebt die Nase von der Paddelseite weg
  if (Math.random() < 0.3 + 0.4 * s) { const px = P.x + fz * st.pside * 0.5 + fx * 0.3 * Math.cos(st.stroke), pz = P.z - fx * st.pside * 0.5 + fz * 0.3 * Math.cos(st.stroke); water.spawn(px, pz, 0, 0, 0.16, 0.6, 1.1); if (s > 0.4 && Math.random() < 0.5) puff(px, P.y + 0.05, pz, P.vx * 0.3 + rr(0.8), 0.7 + Math.random() * 1.1, P.vz * 0.3 + rr(0.8), 0.05 + Math.random() * 0.08, 0.3 + Math.random() * 0.3); }
  if (w0 % 6.2832 < 0.12) snd.splash(0.12 + 0.1 * s); return q * (full ? lerp(2.6, 6.9, s) * lerp(1, lerp(0.5, 1, sstep(0, 0.45, P.en)), s) : 1.7);
}
// SUP mit Foil: Bis LO (m/s) schwimmt das Board, dann trägt das große Foil. Oben pumpt der Fahrer mit den Beinen: Jeder Zug kostet Puste, treibt und hebt.
// Läuft er mit einer Welle, zieht ihn die Schwerkraft die Vorderseite hinunter. Dann braucht er gar nicht zu pumpen
const LO = 3;
function supFoil(dt, ix, iy, a, v, slope, fx, fz, u) {
  const fl = P.foil > 0.5, kr = inp.pb || kraftTaste() || fly || mode === 'menu', H = waves.s, d = so.d; if (!a) P.ph = false; else if (!fl) P.ph = true; let acc = 0;
  const push = !river() && so.H > 0.15 && fz > 0.35 ? sstep(0.15, 0.4, so.H) * sstep(-1.6, 0.4, d) * sstep(H.wf * 2.6, H.wf * 1.2, d) * clamp(H.c * 1.06 / Math.max(fz, 0.6) - v, 0, 1.8) : 0; if (a || kr || v > 2.4) acc += push * (fl ? 1.9 : 3.4);
  const mit = clamp((fx * W.x + fz * W.z) / Math.max(1, Math.hypot(W.x, W.z)), 0, 1); if (fl) acc += G * slope * 0.75 - G * slope * (slope < 0 ? 1.1 : lerp(1.1, 0.35, mit)); /* den Hang hinunter treibt es. Wer mit den Wellen läuft, hebt das Foil über den nächsten Kamm und verliert dabei wenig */
  P.zg = damp(P.zg || 0, fl ? acc : 0, 1.6, dt); P.rt = fl && v > LO && P.zg > (P.ride > 0 ? 0.12 : 0.32); const f0 = P.B.dry > 0.04 && (P.up || fl); P.foil = damp(P.foil, f0 ? 1 : 0, f0 ? 5 : 2.5, dt);
  if (!fl) { st.ff = damp(st.ff || 0, 0, 4, dt); if (inp.pb && P.en < 0.2 && !(P.mT > time)) { P.mT = time + 8; tip('Puste weg: kurz loslassen, dann mit Vollgas aufs Foil', 2.4); } P.dk = 0; st.pump = damp(st.pump || 0, 0, 6, dt); acc += supPaddle(dt, ix, iy, a || fly, fx, fz) - Math.sign(u) * (0.15 * v * v * (1 - 0.45 * clamp(v / LO, 0, 1) ** 2) + 0.09 * v); return (iy < -0.4 ? acc - v * 1.2 : acc) * 0.6; }
  if (P.dep < 0.85 && !(P.sT > time)) { P.sT = time + 9; tip('Es wird flach: abdrehen, sonst steckt das Foil im Sand', 2.4); }
  const d0 = P.dk || 0; P.cad = damp(P.cad || 0, 0, 8, dt); P.zt = Math.max(0, (P.zt || 0) - dt); P.zn = kr ? (P.zn ?? 0) - dt : 0;
  if ((inp.zug || kr && P.zn <= 0) && P.dry < 0.35 && !P.bre) { P.zn = 0.65; P.zt = 0.7; P.dk = Math.min(1.25, d0 + 0.2); P.en = Math.max(0, P.en - 0.036); snd.zug(P.dk * 0.6); } inp.zug = false;
  P.dk = clamp((P.dk || 0) - (0.16 + 0.35 * d0 + (iy < -0.25 ? 1.5 : 0)) * dt, 0, 1.25); if (d0 < 0.68 && P.dk >= 0.68) tip('Zu hastig! Ruhiger pumpen, sonst kommt das Foil raus', 1.6);
  P.en = clamp(P.en + dt / (P.zt > 0 ? 45 : 9), 0, 1); if (P.en < 0.08 && !(P.mT > time)) { P.mT = time + 6; tip('Keine Puste mehr: gleiten lassen und eine Welle suchen', 2); }
  st.ff = P.foil; st.pump = damp(st.pump || 0, P.zt > 0 ? 1 : 0, 6, dt); st.pq = st.pump < 0.02 ? 0 : (st.pq || 0) + dt * 9.7;
  return acc + Math.max(0, Math.sin(st.pq)) * st.pump * 2.6 * lerp(0.45, 1, sstep(0, 0.2, P.en)) - (0.4 + 0.0125 * v * v) * (1 + Math.abs(P.yr) * 0.05) - (iy < -0.25 ? v * -iy * 0.2 : 0);
}
// Gleichgewicht: Der Fahrer steht wie ein Pendel auf dem Brett. Wellen von der Seite, Böen, enge Kurven und ein Sprint ohne Puste bringen ihn ins Kippeln.
// Wer ausruht, ruhig weiterpaddelt oder gegenlenkt, fängt sich. Kippt er zu weit, fliegt er vom Brett
const TIP = 0.52;
function balance(dt, ix, iy, v, fx, fz) {
  const sl = P.sx * fz - P.sz * fx, s = P.spr || 0, tired = s * (1 - P.en) * (1 - 0.75 * (P.krf || 0)); P.ts = damp(P.ts ?? sl, sl, 1.2, dt); P.tw0 = damp(P.tw0 ?? P.wl, P.wl, 0.8, dt);
  const calmly = st.pad && s < 0.2 ? 1 : 0, push = -(sl - P.ts) * 17 + (P.wl - P.tw0) * 5 + clamp(ix, -1, 1) * 2.4 - P.yr * v * 0.9 + (0.5 * s + 7.5 * tired * tired) * Math.sin(time * 4.5) * (0.75 + 0.25 * Math.sin(time * 1.7));
  P.tv += (push * sstep(0.4, 3, st.t) /* erst sicher aufstehen */ - 21 * P.tl - lerp(lerp(2.2, 3.4, calmly), 1.5, s) * P.tv) * dt; P.tl += P.tv * dt; const w = Math.abs(P.tl); if (mode !== 'play') { P.tl = clamp(P.tl, -0.2, 0.2); return; }
  if (w > 0.24 && !(P.tipT > time)) { P.tipT = time + 5; tip(s > 0.2 ? 'Du kippelst: langsamer paddeln, kurz Luft holen' : 'Du kippelst: gegenlenken und ruhig weiterpaddeln', 1.8); }
  if (w > TIP) { P.tip = Math.sign(P.tl); crash('Vom Brett gefallen'); }
}
// Wende beim Wingfoilen: durch den Wind, ohne die Füße zu bewegen. Den Fußwechsel holt der Fahrer danach nach, wie bei der Halse. Den Ablauf führt jibing
function wingWende() {
  if (P.air || dead > 0 || P.dry > 0.2 || P.jb) return false; if (P.foil < 0.5 || P.u < LIFTV) { tip('Für die Wende brauchst du Fahrt auf dem Foil', 1.8); return false; }
  const off = leeOff(), x = Math.abs(off); P.load = 0; P.jb = { s: Math.sign(off) || 1, q: 0.01, go: false, t: 0, w: true, x, x0: Math.min(x, 2.6) }; tip('In den Wind carven, Wing über den Kopf und umgreifen', 2.4); return true;
}
// Halse beim Windsurfen und Wingfoilen. Bis vor den Wind folgt der Ablauf dem Kurs, dann schiftet der Fahrer in einem Zug. Liefert die Seite, auf der er steht
function jibing(dt, side) {
  if (st.sideT === undefined) st.sideT = st.side = P.fs = side; const old = st.sideT, off = leeOff(), foil = !!S().foil; let J = P.jb, now = side; P.fs ??= old;
  if (!J && P.dry < 0.35 && Math.abs(off) < 1.9 && (side !== old || off * old > 0 && off * old < 1.1 && P.yr * old < -0.3)) J = P.jb = { s: old, q: 0.01, go: false, t: 0 };
  if (J?.w) { // Wende: bis in den Wind folgt der Ablauf dem Kurs, dahinter greift er um. x läuft über den Wind (π) hinweg weiter
    const x = J.x = off * J.s > 0 ? off * J.s : 2 * Math.PI + off * J.s; J.t += dt; now = J.s; if (P.foil < 0.5) J.nass = true;
    if (!J.go) { const to = x < Math.PI ? 0.4 * clamp((x - J.x0) / (Math.PI - J.x0), 0.02, 1) : 0.4 + 0.15 * clamp((x - Math.PI) / 0.4, 0, 1); J.q += clamp(to - J.q, -1.2 * dt, 1.2 * dt); J.go = x > Math.PI + 0.3 && J.q > 0.42; } else J.q += dt * 0.47;
    if (J.q > 0.7) now = -J.s; if (P.dry > 0.35 || J.t > 8) P.jb = null; else if (J.q >= 1) { P.jb = null; P.fd = 1.1; add(J.nass ? 60 : 150, 'Wende', J.nass ? 'mit dem Board auf dem Wasser' : 'auf dem Foil durch den Wind'); }
  } else if (J) {
    const x = off * J.s; now = J.s; if (!J.go) { const to = x > 0 ? 0.4 * clamp(1 - x / 1.1, 0.02, 1) : 0.4 + 0.15 * clamp(-x / 0.5, 0, 1); J.q += clamp(to - J.q, -1.2 * dt, 1.2 * dt); if (x < 0.05) J.t += dt; }
    if (P.dry > 0.35 || !J.go && (x > 1.15 && J.q < 0.06 || x > 1.6)) P.jb = null; /* doch nicht gehalst */ else if (!J.go && J.q > 0.42 && (x < -0.45 || J.t > 1.1 && x < -0.08)) J.go = true;
    else if (J.go) { J.q += dt * 0.45 / (foil ? 0.95 : 0.8); if (J.q > 0.7) now = -J.s; if (J.q >= 1) { P.jb = null; P.fd = 1.1; } }
  }
  /* Fußwechsel: beim Windsurfen mitten in der Kurve, auf dem Foil erst, wenn der Wing auf der neuen Seite zieht */
  const want = !P.jb ? now : foil ? P.fs : P.jb.q > 0.42 ? -P.jb.s : P.jb.s; if (P.fp > 0 || P.fs !== want) { if (foil && P.fd > 0 && !(P.fp > 0)) P.fd -= dt; else if ((P.fp = (P.fp || 0) + dt / (foil ? 0.42 : 0.5)) >= 1) { P.fs = -P.fs; P.fp = 0; } }
  return now;
}
// Sprung-Skala: P.hl zählt, wie lange der Knopf gehalten ist, P.hz die Zeit des Zeigers (0: Skala aus), P.load ist die Spannung an dieser Stelle.
// Liefert beim Loslassen die Güte aus WERT, solange gehalten wird null
let skX = 0, skT = 0; // Stelle des Zeigers, und wie lange er nach dem Loslassen noch steht
const bahn = () => craft.kite ? BAHN_KITE : BAHN;
function absetzen() { P.hz = P.hl = P.load = P.rq = 0; P.neu = false; P.ab = null; P.k0 = undefined; }
function halten(dt, oben = true) {
  if (P.neu) { P.neu = false; P.hl = 1e-3; } if (!P.hl) return null;
  if (P.hd) { P.hl += dt; P.hz = oben ? P.hz + dt : 0; if (P.hz >= LAEUFE * bahn()) { absetzen(); tip('Im grünen Bereich loslassen', 2); return null; } skX = zeiger(P.hz, bahn()); P.load = P.hz ? spannung(skX) : Math.min(1, P.hl * 2.2); return null; }
  if (!P.hz) return null; skT = 0.6; const z = zone(skX), w = WERT[z]; absetzen(); if (z === 'frueh') tip('Zu früh losgelassen: bis Grün halten', 2.4); return w;
}
// Zu spät: Der Absprung verreißt, und er geht kopfüber nach vorn
function verreisst() {
  const v = Math.hypot(P.vx, P.vz), k = Math.max(1, 2.5 / Math.max(v, 0.01)); P.bre = 1; P.bv = v > 0.3 ? [P.vx * k, P.vz * k] : [Math.sin(P.yaw) * 2.5, Math.cos(P.yaw) * 2.5]; crash('Zu spät abgesprungen'); tip(craft.kite ? 'Der Kite stand schon hinter dir: bei Grün loslassen' : 'Bei Grün loslassen', 3);
}
// Absprung ohne Kite. Auf See wartet der Fahrer nach dem Loslassen einen Moment, ob ihn die nächste Welle hebt. Beim Surfen zählt die Stelle: oben Absprung, unten Pumpen
function springen(dt, d) {
  const sport = cfg.sport, surf = sport === 'surf'; if (surf ? !P.on : sf() && P.foil < 0.5 || P.ph || P.jb?.q > 0.3 || P.jb?.w || P.wt) return absetzen();
  if (P.ab === null || P.ab === undefined) {
    const oben = !surf || river() ? 1 : sstep(waves.s.wf * 1.05, waves.s.wf * 0.45, d), l = P.load;
    if (surf && P.hl && !P.hd && !P.hz) { const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), k = 1.5 * l * (P.pw2 > time ? 0.4 : 1); absetzen(); P.vx += fx * k; P.vz += fz * k; P.pw2 = time + 0.9; return tip('Pumpen bringt Tempo. Oben an der Lippe wird daraus ein Sprung', 1.6); }
    const w = halten(dt, oben > (P.hz ? 0.15 : 0.35)); if (w === null) return; if (w < 0) return verreisst(); P.ab = w; P.oben = oben;
  }
  takeoff(dt);
}
function takeoff(dt) {
  const sport = cfg.sport, l = P.ab, sp = clamp(P.u / 9, 0.25, 1.25); if (sport === 'surf') { const o = P.oben; absetzen(); return jump((1.7 * (0.7 + 0.3 * l) + 2.5 * o * (0.3 + 0.7 * l)) * (0.55 + 0.45 * sp) + clamp(P.gvy, 0, 2) * 0.5); }
  if (sport === 'sup' && !sf()) { absetzen(); return jump(3.3 * (0.55 + 0.45 * l) + clamp(P.gvy, 0, 2.5)); }
  P.rq = (P.rq || 0) + dt; if (waves.u.uHs.value > 0.6 && P.rq < 0.28 && P.gvy < 0.8) return; const g = clamp(wms / 9.3, 0.75, 1.3); absetzen();
  jump((S().jump || 4.8) * (windy() ? Math.sqrt(SPOTS[spotKey].hub ?? 1) : 1) * (0.45 + 0.55 * l) * (0.4 + 0.6 * sp) * (sf() ? 1 : g) + (hf() ? 1.6 * (P.dk || 0) : 0) + Math.max(0, P.gvy) * (sport === 'wind' ? 1.6 : 1.25));
}
// Manöver auf der Welle: Bögen erkennen und nach Winkel, Tempo und Lage bewerten
function turns(dt, v, d) {
  const y = P.yr, on = Math.abs(y) > 0.5; if (on && Math.sign(y) === Math.sign(P.ta || y)) { P.ta = (P.ta || 0) + y * dt; P.tv = Math.max(P.tv || 0, v); P.td = Math.min(P.td ?? 99, d); return; }
  const a = P.ta || 0, w = Math.abs(a), sp = P.tv || 0, hi = P.td < waves.s.wf * 0.6; P.ta = 0; P.tv = 0; P.td = 99; if (w < 0.75 || sp < 4.5 || mode !== 'play') return; const up = a * (Math.sign(waves.s.vp) || 1) > 0, n = river() ? 'Carve' : up ? 'Bottom Turn' : w > 1.5 ? 'Cutback' : 'Top Turn', p = Math.round(35 * w * sp / 7 * (hi && !up ? 1.6 : 1) / 5) * 5; punkte(p); tip(`${n}: +${p}`, 1.3); rec('punkte', score);
}
// Auf und Ab des Kiteboards: Auftrieb, Beine, Aufsetzen. Hohe Hüpfer über einen Kamm werden zum richtigen Flug.
function float(dt, v, y0) {
  const B = P.B, w0 = B.dry; B.step(dt, v, MASS, Math.max(Math.min(P.K.T * P.K.k.y, (P.hz ? 0.8 : 0.45) * MASS * G), 0.86 * MASS * G * (P.carry = P.mv && !P.mv.stick ? 1 : Math.max(0, (P.carry || 0) - dt * 0.5)) * sstep(4.6, 3, v)) /* beim Wenden trägt der Kite, solange die Fahrt fehlt */ /* wer nicht springen will, drückt das Board mit den Beinen über den Kamm */, 0.08 + 0.17 * P.sink, 0.21 * Math.sin(0.12 + 0.42 * st.hike) * P.edge); P.y = B.y + 0.03 + Math.min(B.deep, 0.09) * (1 - P.sink) + (P.mv?.h || 0); /* im Gleiten verdrängt das Board das Wasser über sich */ P.gvy = B.vr; if (P.dep < 0.3) { P.y = Math.max(P.y, waves.ground(P.x, P.z) + 0.05); P.sink = damp(P.sink, 0, 6, dt); }
  if (w0 > 0.06 && B.slam > 1.6) { const n = Math.min(26, B.slam * 5), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; puff(P.x + fx * rr(0.6) + fz * s * 0.2, P.y, P.z + fz * rr(0.6) - fx * s * 0.2, P.vx * 0.5 + fz * s * (1 + Math.random() * 2), 0.8 + Math.random() * 1.8, P.vz * 0.5 - fx * s * (1 + Math.random() * 2), 0.06 + Math.random() * 0.16, 0.35 + Math.random() * 0.45); } snd.splash(clamp(B.slam / 14, 0.05, 0.4)); }
  if (B.dry > 0.35 && P.y - y0 > 1 && !P.hz && !(P.mv && !P.mv.stick)) { P.pw = 0.4; P.loops = 0; jump(B.vr); P.hop = true; }
}
function jump(vy) { absetzen(); P.hop = false; if (windy() && !craft.kite) vy = Math.min(vy, S().foil ? 8.6 : 10); /* an einer brechenden Kante schießt die Wellenbewegung kurz hoch, höher als 5 bis 6 m springt hier trotzdem niemand */ if (P.jb) { st.side = st.sideT = P.jb.q > 0.5 ? -P.jb.s : P.jb.s; P.jb = null; st.jq = 0; } P.dk = (P.dk || 0) * 0.3; P.tk = new Tricks(liste()); P.zug = 0; P.ld = null; P.ln = 0; P.um = false; P.wt = null; st.wt = null; P.wy = P.wx = P.wh = 0; P.slow = 0; P.air = 1e-3; P.vy = P.v0 = vy; P.ga = S().grav || G; if (P.on) { P.vz += P.assist * 0.95; P.assist = 0; } P.y0 = P.y; P.maxh = 0; snd.splash(0.35); for (let i = 0; i < 16; i++) puff(P.x + rr(0.3), P.y, P.z + rr(0.3), P.vx * 0.5 + rr(1), 1 + Math.random() * 2.4, P.vz * 0.5 + rr(1), 0.12 + Math.random() * 0.2, 0.5 + Math.random() * 0.5); }
function airStep(dt, y0, ix, iy) {
  const sport = cfg.sport, foil = hf(), wind = sport === 'wind', aw = Math.hypot(W.x - P.vx, W.z - P.vz), top = clamp((P.v0 || 4) / 5, 0.45, 1.1); // Segel und Wing tragen einen Teil des Gewichts, vor allem im Sinkflug
  P.air += dt; P.ga = G - (wind ? Math.min(2.6, aw * aw * 0.012) : S().foil ? Math.min(3.6, aw * aw * 0.018) : 0) * (P.vy < 0 ? 1 : 0.55); P.vy -= P.ga * dt; if (windy()) { P.vx += (W.x - P.vx) * 0.07 * dt; P.vz += (W.z - P.vz) * 0.07 * dt; }
  if (oceanSurf()) { waves.swell(P.x, P.z, so); P.vz = damp(P.vz, waves.s.c + clamp(waves.s.wf * 0.55 - so.d, -2, 2) * 1.6, 2.5, dt); } // der Surfer fliegt mit der Welle mit
  P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; const h = P.y - y0, left = leftAir(), soon = P.vy < 0 && left < 0.32, s = st.sideT || 1; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1)); tricks(dt, ix, iy); const busy = P.tk.rot ? 0.3 : 1;
  /* Ablauf: Heck stößt ab und der Bug steigt, am Scheitel hängt der Fahrer mit angezogenen Beinen am Rigg und das Brett kippt den Wind unter sich, zur Landung setzt zuerst das Heck auf */
  const nose = P.air < 0.3 ? 0.62 : soon ? (foil ? 0.1 : 0.2) : P.vy > 0 ? 0.42 : 0.26, tilt = soon ? 0 : 0.34; st.bp = damp(st.bp || 0, -nose * top * busy * (sport === 'sup' ? 0.6 : 1), P.air < 0.3 ? 11 : 6, dt); st.br = damp(st.br || 0, windy() ? s * tilt * top * busy : 0, 5, dt); st.fly = damp(st.fly || 0, soon ? 0.35 : 1, soon ? 7 : 9, dt); P.gr = damp(P.gr ?? 0, 0, 9, dt);
  P.pit = damp(P.pit, soon ? -0.02 : -0.1 * top, 5, dt); P.rol = damp(P.rol, windy() && !soon ? -s * 0.1 * top : 0, 4, dt); st.crouch = damp(st.crouch, P.air < 0.1 ? 0 : soon ? 0.15 : 1.15, P.air < 0.1 ? 20 : 9, dt); st.hike = damp(st.hike, windy() ? (soon ? 0.4 : 0.8) : 0.12, 5, dt); st.boom = damp(st.boom, soon ? 0.45 : 0.14, 6, dt); st.turn = damp(st.turn, 0, 4, dt); st.lean = damp(st.lean || 0, 0, 4, dt); st.load = 0; st.air = 1; P.foil = foil ? 1 : 0; P.yr = P.cb = 0;
  if (windy() && P.vy < 0) P.yaw += clamp(wrap(Math.atan2(wdir.x, wdir.z) - P.yaw), -1, 1) * dt * 0.22; // zur Landung etwas abfallen
  if (foil ? h <= 0.5 && P.vy < -0.5 || h < 0.08 : h <= 0.04 && P.vy < 1) {
    const T = P.air, H = P.maxh, im = -P.vy, half = P.tk.half, seq = P.tk.seq; st.air = 0; calm(); P.air = 0; P.want = null; P.load = P.rq = 0; const o = P.B.o; P.B.reset(P.y - o.h, P.vy, foil ? 0.1 : -P.pit - st.bp * 0.5); st.bp *= 0.5; P.fw = y0; splash(P.x, y0, P.z, 8 + im * (foil ? 2 : 4), 1.2 + im * 0.32); snd.splash(clamp(im / 9, 0.2, 1)); shake = clamp(im / 40, 0, 0.3); P.gvy = P.svy = 0; P.py = y0; P.tk.rot = null;
    if (half) return crash('Mitten im Trick gelandet'); if (!river() && im > 3.2 && y0 - waves.ground(P.x, P.z) < 0.2) return crash('Auf dem Sand gelandet'); const k = clamp(1 - im * 0.013, 0.86, 1); P.vx *= k; if (!river()) P.vz *= k; if (P.um) { P.vx *= -0.55; P.vz *= -0.55; P.um = false; } /* nach der halben Drehung rutscht das Board kurz und fährt in der Gegenrichtung weiter */ landed(H, T, seq);
  }
}
// Absprung: Der Kite muss tragen (lift = Zug nach oben / Gewicht), die Kante liefert den Pop
function kiteJump(dt) {
  const K = P.K; if (K.stall || K.s > 0.8) { if (P.pr) tip('Ohne Zug kein Sprung: erst die Leinen straffen', 1.4); return absetzen(); } if (K.loop || P.mv && !P.mv.stick) return absetzen(); // erst die Technik zu Ende fahren
  const w = halten(dt); if (w === null) return; if (w < 0) return verreisst(); P.pw = Math.max(0.12, w);
  const l = clamp(Math.max(P.lift, 0.95 * w), 0, 1.6), side = Math.max(clamp((P.pull || 0) / 800, 0, 1), w) /* mit voller Kante hält er bis zum Schluss dagegen, die Leinen sind geladen */, pop = (1 + (craft.direct ? 2.5 : 3.6) * side * P.edge) * clamp(l, 0.25, 1.1) + Math.max(0, P.gvy) * 0.6; P.toff = l; jump(Math.max(pop, 2.6) * lerp(0.6, { 12: 1.32, 18: 1.47, 25: 1.5, 33: 1.53 }[cfg.wind], P.pw) * bau().H * (kf() ? 0.86 : 1) * Math.sqrt(SPOTS[spotKey].hub ?? 0.93)); P.zug = w; P.loops = 0; K.sheet = Math.max(K.sheet, lerp(0.5, 0.85, P.pw)); snd.whoosh();
}
// Tricks in der Luft: linker Stick links Backroll, rechts Frontroll, hoch Grab, runter Board-off. Halten hängt weitere Rollen an.
const airLeft = h => (P.vy + Math.sqrt(P.vy * P.vy + 9 * Math.max(0, h))) / 4.5; // geschätzte Zeit bis zum Wasser
const leftAir = () => { const h = Math.max(0, P.y - waves.height(P.x, P.z)); return craft.kite ? airLeft(h) : (P.vy + Math.sqrt(P.vy * P.vy + 2 * (P.ga || G) * h)) / (P.ga || G); };
// Trick wählen: im Menü, mit den Zifferntasten oder am Stick. Vor dem Absprung gewählt startet er von selbst
function choose(id) {
  const d = trick(liste(), id); if (!frei(d)) return nachLevel(id); if (d.wa) { if (P.air) tip('Der geht nur auf dem Wasser', 1.2); else wasserTrick(d); return; } if (!P.air) { P.want = P.want === id ? null : id; if (P.want && cfg.sport === 'sup' && !P.wt && tmOpen > 0) { inp.hop = true; tmOpen = 0; } return; }
  if (d.loop) { const k = d.rot ? 'rot' : d.pose ? 'pos' : ''; if (P.K.loop || P.lq || P.tk[k]) return; if (leftAir() < d.min * (k ? 0.8 : 1) || k && !P.tk.start(id, leftAir())) return late(); P.tk.lr.push(id); P.tk.any = true; P.lq = true; P.ld = d; P.ln = d.loop; return; }
  if (P.tk.start(id, leftAir())) P.tk.any = true; else late();
}
function tricks(dt, ix, iy) {
  const k = P.tk, m = Math.max(Math.abs(ix), Math.abs(iy)), dir = m < 0.55 ? '' : Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 'L' : 'R') : iy > 0 ? 'U' : 'D', id = dir && amStick()[dir]?.id;
  if (!dir) k.armed = true; else if (k.armed && id) { choose(id); k.armed = false; } if (P.want && P.air > 0.06 && (P.want !== 'l' || P.air > 0.15)) { const w = P.want; P.want = null; choose(w); }
  k.step(dt, leftAir(), id); Object.assign(st, k.w); st.spinB = k.spin; st.flipB = k.flip; st.gr = k.griff; st.hp = k.hp; st.tic = k.hand; if (k.um) { k.um = 0; P.yaw = wrap(P.yaw + Math.PI); st.sideT = -(st.sideT || 1); st.side = st.sideT; P.fs = st.sideT; k.q = null; P.um = true; }
}
// Tricks auf dem Wasser (Surfen und SUP): laufen ohne Sprung ab. Auf dem SUP wackelt es dabei, wer zu weit kippt, fällt rein
let tmOpen = 0;
function wasserTrick(d) {
  if (P.wt || P.air || dead > 0 || P.dry > 0.2 || mode !== 'play') return false; if (cfg.sport === 'surf' && !P.on) { tip('Erst eine Welle erwischen', 1.4); return false; }
  P.wt = { d, p: 0, r: Math.random() * 6, s: Math.random() < 0.5 ? 1 : -1 }; P.want = null; P.load = 0; tmOpen = 0; tip(d.t, 2); return true;
}
function wasserStep(dt) {
  const w = P.wt; if (!w) { st.wt = null; P.wy = P.wx = P.wh = 0; return; } const d = w.d, surf = cfg.sport === 'surf'; w.p += dt / d.wa; const p = w.p, b = sstep(0, 0.26, p) * sstep(1, 0.76, p), TAU = 6.2832; st.wt = d.po; st.wp = p; st.wb = b; P.wy = P.wx = P.wh = 0;
  if (d.po === 'pivot') { P.wy = w.s * TAU * sstep(0.14, 0.88, p); P.wx = -0.3 * b; P.wh = 0.16 * b; } else if (d.po === 'nase') { P.wy = w.s * TAU * sstep(0.2, 0.84, p); P.wx = 0.22 * b; P.wh = 0.12 * b; } else if (d.po === 'finne') { P.wy = Math.PI * sstep(0.02, 0.24, p) + Math.PI * sstep(0.8, 1, p); P.wx = 0.15 * b; P.wh = 0.08 * b; } else if (d.po === 'zehn') P.wx = 0.045 * b;
  else if (d.po === 'slide') P.wy = -1.05 * Math.sin(Math.PI * clamp(p, 0, 1)) ** 1.5; else if (d.po === 'rund') P.wy = -TAU * sstep(0.08, 0.92, p); else if (d.po === 'layback') P.wy = -0.5 * b;
  if (d.wk) P.tv += Math.sin(w.r + time * 3.1) * d.wk * b * dt; const dreht = /pivot|nase|slide|rund|layback/.test(d.po);
  if (dreht && Math.random() < 0.6 * b) { const y = P.yaw + P.wy, z = d.po === 'nase' ? 1.5 : surf ? -0.7 : -1.5, x = P.x + Math.sin(y) * z, q = P.z + Math.cos(y) * z; puff(x + rr(0.15), P.y + 0.05, q + rr(0.15), P.vx * 0.4 + rr(surf ? 2.4 : 1), (surf ? 1.6 : 0.8) + Math.random() * 1.4, P.vz * 0.4 + rr(surf ? 2.4 : 1), 0.06 + Math.random() * 0.12, 0.3 + Math.random() * 0.4); water.spawn(x, q, rr(0.4), rr(0.4), 0.3, 0.7, 1.3); }
  if (d.po === 'dreh' && w.p > 0.75 && !w.l) { w.l = 1; splash(P.x, P.y, P.z, 8, 0.8); snd.splash(0.25); }
  if (p < 1) return; P.wt = null; st.wt = null; P.wy = P.wx = P.wh = 0; P.nochmal = zuletzt === d.id; zuletzt = d.id; add(d.pts, d.n, ''); P.nochmal = false; rec('punkte', score); save();
}
// Wertung nach der Landung
function landed(H, T, seq) {
  P.lz = time;
  if (mode !== 'play') return; const hm = Math.round(H * 10) / 10, dez = v => String(v).replace('.', ','); if (!seq.length && !(H > 1.1)) return;
  if (hm > 3.5) life.cheer(); const r = rate(liste(), seq, H > 7 ? 'Riesensprung' : 'Sprung'), rc = rec('hoehe', hm); /* immer derselbe Sprung bringt nur die halbe Erfahrung */ const q = seq.join(); P.nochmal = q && q === zuletzt; zuletzt = q; add(Math.round(H * 30 + T * 20 + r.pts), r.name, `${dez(hm.toFixed(1))} m, ${dez(T.toFixed(1))} s Luft${r.mul > 1 ? `, Kombi ×${dez(r.mul)}` : ''}${rc && hm > 2 ? ' (Rekord)' : ''}`); rec('punkte', score); save(); P.nochmal = false;
}
let zuletzt = '';
const calm = () => { for (const n of ['grab', 'off', 'one', 'hang', 'shove', 'foot', 'ral', 'pass', 'hf', 'sup', 'spinB', 'flipB', 'kante']) st[n] = 0; };
// Kiteloop: Der Kite fliegt einen Kreis mit festem Radius, der zur Kitegröße passt. Die Nase zeigt immer entlang der Bahn.
// Der Kreis startet dort, wo der Kite gerade ist, und wandert mit dem Wind in die Powerzone.
const loopR = K => 2.3 * Math.sqrt(K.A) * bau().R * (K.art === 'mega' ? 1.3 : 1), lC = V(), lE = V(), lP = V();
function startLoop(K, art) { K.art = art; const rho = loopR(K) / LINE; K.loop = art === 'contra' ? -K.ks : K.ks; K.lt = 0; K.lv = Math.max(15, K.v.length()); K.lc = V().crossVectors(K.k, K.h).multiplyScalar(K.loop * Math.sin(rho)).addScaledVector(K.k, Math.cos(rho)).normalize(); snd.whoosh(); }
function loopFly(K, dt, C) {
  const R = loopR(K), rho = R / LINE, wl = P.air ? wms : wKite(K), vr = Math.max(kR.dot(K.k), wl * 0.45); K.lv = damp(K.lv, P.air ? clamp((17 + vr * 2.7) * (1.32 - 0.5 * K.k.y), 20, 48) : clamp(3.6 * wl * (1.32 - 0.5 * K.k.y), 9, 26), 7, dt); /* abwärts durch die Powerzone am schnellsten, oben am langsamsten */ const a = K.lv / R * dt; lP.copy(K.k);
  kQ.setFromAxisAngle(K.lc, K.loop * a / Math.cos(rho * 0.5)); K.k.applyQuaternion(kQ);
  const vor = P.air ? 0.16 : 0.62; /* beim Fahren kreist er weiter vorn, dann zieht er in Fahrtrichtung */ lC.copy(wdir).multiplyScalar(P.air ? 0.66 : 0.5); lC.y = K.art === 'mega' ? 0.66 * Math.tan(0.16 + rho) : 0.74; /* beim Megaloop taucht er bis auf Höhe des Fahrers */ lC.x += -wdir.z * K.loop * vor; lC.z += wdir.x * K.loop * vor; lC.normalize().sub(K.lc); const l = lC.length(), m = Math.min(l, 13 / LINE * dt * Math.min(1, 0.25 + Math.abs(K.lt))); if (l > 1e-4) { lE.copy(K.lc); K.lc.addScaledVector(lC, m / l).normalize(); K.k.add(lC.copy(K.lc).sub(lE)); }
  lE.copy(K.k).addScaledVector(K.lc, -K.k.dot(K.lc)).normalize(); K.k.copy(K.lc).multiplyScalar(Math.cos(rho)).addScaledVector(lE, Math.sin(rho)); K.v.copy(K.k).sub(lP).multiplyScalar(LINE / dt); K.v.addScaledVector(K.k, -K.v.dot(K.k));
  K.h.lerp(lE.copy(K.v).normalize(), 1 - Math.exp(-dt * 14)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); K.turn = K.loop * K.lv / R; K.lt += K.turn * dt; K.va = Math.hypot(vr, K.lv); K.T = damp(K.T, Math.min(4200, 0.5 * RHO * K.A * C * K.va * K.va * (P.air ? LOOPP * (K.art === 'mega' ? 1.2 : 1) : 0.42 * sstep(1.7, 0.7, P.u / wl)) * bau().Z * lerp(0.3, 1, sstep(0.95, 0.6, K.k.y))), 14, dt);
}
const LOOPP = 0.65; // Zug, am stärksten unten in der Powerzone
const late = () => tip('Dafür bist du schon zu tief', 1);
function kiteAir(dt, y0, ix, iy) {
  const K = P.K, k = K.k, h0 = P.y - y0; P.air += dt; if (P.pr && !P.hop) P.lq = true; if (P.lq && !K.loop && P.air > 0.12) { P.lq = false; const d = P.ld; P.ld = null; if (!d && !frei(trick(liste(), 'l'))) nachLevel('l'); else if (P.vy < 0 && airLeft(h0) < 0.55) tip('Für den Loop bist du zu tief', 1.2); else startLoop(K, d?.art); } P.after = Math.max(0, (P.after || 0) - dt);
  const L = K.T / MASS, hub = P.vy > 0 && !P.hop ? lerp(0.66, 0.9, P.pw) * (SPOTS[spotKey].hub ?? 0.93) * lerp(1, 0.25, sstep(0.7, 1.15, (P.y - waves.height(P.x, P.z) + P.vy * P.vy / 9) / ({ 12: 5, 18: 7.5, 25: 9.5, 33: 11 }[cfg.wind] * bau().H / bau().B ** 0.4 * (SPOTS[spotKey].hub ?? 1) ** 1.6))) /* auch eine Böe hebt ihn nicht beliebig hoch */ : 1 /* kurzer Druck: kleiner Sprung. Im Binnenland reißt der böige Wind nach oben ab */, rx = P.vx - W.x, rz = P.vz - W.z, rv = Math.hypot(rx, P.vy, rz) * 0.42 / MASS; const yank = K.loop ? 0.9 : 1; P.vx += (L * k.x * yank - rx * rv) * dt; P.vz += (L * k.z * yank - rz * rv) * dt; P.vy += (L * k.y * (yank < 1 ? 0.42 : hub) - G - P.vy * rv) * dt; P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; P.u = Math.hypot(P.vx, P.vz); const dw = P.vx * wdir.x + P.vz * wdir.z - wms * (K.loop ? 1 : P.after ? 0.85 : 0.62); if (dw > 0) { const br = K.loop ? 5 : 2.4; P.vx -= wdir.x * dw * br * dt; P.vz -= wdir.z * dw * br * dt; } { const cr = P.vx * wdir.z - P.vz * wdir.x, over = Math.abs(cr) - (P.hop ? 20 : 8.5); if (over > 0) { const q = Math.sign(cr) * over * 5 * dt; P.vx -= wdir.z * q; P.vz += wdir.x * q; } } // schneller als der Wind treibt niemand ab
  if (kf() && P.foil > 0.5 && P.u < 5.6) { P.vx += Math.sin(P.yaw) * 6 * dt; P.vz += Math.cos(P.yaw) * 6 * dt; } // Landehilfe: genug Fahrt, um wieder aufs Foil zu kommen
  const h = P.y - y0; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1));
  { const v0 = K.loop ? Math.max(-5, -h / ((6.28 - Math.abs(K.lt)) * loopR(K) / K.lv + 0.5)) : -5 * bau().B; // im Loop reicht die Höhe bis zum Ende der Runde
    if (P.vy < v0) P.vy += Math.min(K.loop ? 30 : 18, (v0 - P.vy) * 6) * dt; if (K.loop) shake = Math.max(shake, clamp(K.T / 4200, 0, 1) * 0.32); } // Landehilfe im einfachen Modus: Der Kite fängt dich ab
  if (!P.hop || P.tk.rot || P.tk.pos) { if (!craft.direct) P.tw = false; P.umst = 0; P.mv = null; P.jibe = 0; } stance(dt); /* im Sprung stellt er sich wieder normal hin */ const soon = P.vy < 0 && h < 3.2; tricks(dt, ix, iy);
  if (P.vy < 0 && !P.hop) P.yaw += clamp(wrap(Math.atan2(P.vx, P.vz) - P.yaw), -1, 1) * dt * 1.6; // zur Landung vor den Wind
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), kx = k.x * fz - k.z * fx, kz = k.x * fx + k.z * fz, g = Math.min(1.3, L / 8); // Der Körper pendelt unter dem Trapezhaken
  P.rr += ((-Math.asin(clamp(kx, -1, 1)) * 0.8 * g - P.rol) * 17 - P.rr * 2.8) * dt; P.rol += P.rr * dt; P.pp = (P.pp || 0) + ((Math.asin(clamp(kz, -1, 1)) * 0.6 * g + (soon ? -0.12 : 0.05) - P.pit) * 17 - (P.pp || 0) * 2.8) * dt; P.pit += P.pp * dt;
  if (craft.direct) { const frei = !P.tk.pos && !P.tk.rot; st.kante = damp(st.kante || 0, frei && (K.loop || P.after > 0.5) ? 0.9 : 0, 7, dt); } /* im Kiteloop hält er das Brett an der Kante fest */ st.crouch = damp(st.crouch, soon ? 0.3 : clamp(0.9 - Math.max(0, L / G - 1) * 0.35, 0.35, 0.9), 5, dt); st.hike = damp(st.hike, 0.1, 4, dt); st.air = 1; P.yr = 0; P.sink = 0;
  const lh = kf() && P.foil > 0.5 && P.u > LIFTK ? 0.42 : 0.03; /* mit Fahrt landet er auf dem Foil */ if (h <= lh && P.vy < (lh > 0.1 ? -0.3 : 1)) {
    if (lh > 0.1) { y0 = P.y; P.fw = y0 - h; P.fr = P.rau = 0; P.hg = h; P.up = true; } st.air = 0; const T = P.air, H = P.maxh, im = -P.vy; if (K.loop && Math.abs(K.lt) > 4) P.loops++; const seq = P.tk.fertig(P.loops); calm(); P.tk.rot = null; P.air = 0; P.want = null; P.y = y0; P.loops = 0; if (!P.hop) P.rec = 1; P.rr = P.pp = 0; P.B.reset(P.y, -im, -P.pit); K.loop = 0; splash(P.x, y0, P.z, 10 + im * 5, 1.5 + im * 0.35); snd.splash(clamp(im / 8, 0.15, 1)); shake = clamp(im / 36, 0, 0.3); P.gvy = P.svy = 0; st.crouch = clamp(0.35 + im * 0.09, 0, 1);
    if (im > 4.5 && y0 - waves.ground(P.x, P.z) < 0.2) return crash('Auf dem Sand gelandet'); if (im > 11) return crash('Zu hart gelandet'); const loss = clamp(1 - im * 0.022, 0.75, 1); P.vx *= loss; P.vz *= loss; if (trick(liste(), seq.at(-1) || 'l').toe) P.tw = true; landed(H, T, seq);
  }
}
let wk = 0;
function wakeFx(dt, fx, fz) {
  const v = P.u, sup = cfg.sport === 'sup', ln = { surf: 0.8, wind: 1, kite: craft.direct ? 0.75 : 0.5, wing: 0.7, sup: 1.7 }[cfg.sport]; if (v < 0.7) return; const foil = P.foil > 0.5, bx = P.x - fx * ln * 0.8, bz = P.z - fz * ln * 0.8, k = clamp(v / 9, 0, 1), flow = river() ? 5 : 0; wk += dt * (foil ? 14 : 34);
  while (wk > 1) { wk--; if (foil) water.spawn(bx, bz, rr(0.1), rr(0.1) + flow, 0.14, 0.32, 1.6); else { const o = 0.2 + 0.34 * k; for (const s of [-1, 1]) water.spawn(bx + fz * s * 0.16, bz - fx * s * 0.16, fz * s * o, -fx * s * o + flow * 0, 0.17 + 0.1 * k, (sup ? 0.4 : 0.55) + 0.35 * k, sup ? 1.3 : 2.1); if (v > 4) water.spawn(bx, bz, 0, 0, 0.26, 0.85, 1.5); } }
  if (foil && (cfg.sport === 'wing' || kf()) && Math.random() < dt * 11 * (v - 4)) { const x = P.x - fx * 0.28, z = P.z - fz * 0.28; puff(x, waves.height(x, z) + 0.03, z, P.vx * 0.5 + rr(0.7), 0.5 + Math.random() * 0.12 * v, P.vz * 0.5 + rr(0.7), 0.04 + Math.random() * 0.09, 0.25 + Math.random() * 0.25); } // der Mast zieht einen feinen Spritzer
  if (foil || sup) return; const c = Math.abs(P.yr), edge = cfg.sport === 'kite' ? st.hike * 0.9 : 0, n = (v - 4) * 0.05 * (0.5 + c * 2.2 + edge * 1.8); const q = c > 0.35 ? -Math.sign(P.yr) : cfg.sport === 'kite' ? -st.side : 0;
  for (let i = 0; i < n + Math.random() - 0.3; i++) { const l = Math.random() * ln - ln * 0.7, u = q || (Math.random() < 0.5 ? 1 : -1); puff(P.x + fx * l + fz * u * 0.2, P.y + 0.02, P.z + fz * l - fx * u * 0.2, P.vx * 0.45 + fz * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.8 + Math.random() * (1 + c * 2 + edge * 1.4), P.vz * 0.45 - fx * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.05 + Math.random() * 0.13, 0.35 + Math.random() * 0.5); }
  if (cfg.sport !== 'kite') { // Im Bogen drückt die Kante einen Wasserfächer nach außen, beim Windsurfen sprüht es im Gleiten auch geradeaus
    const surf = cfg.sport === 'surf', pr = clamp(v * c / 13 - 0.25, 0, 1.3) + (surf ? 0 : 0.6 * sstep(6, 13, v)), o = -Math.sign(P.yr) || 1; if (pr < 0.05) return; P.fan = (P.fan || 0) + dt * (surf ? 330 : 400) * pr * P.B.wet;
    while (P.fan > 1) { P.fan--; const s = c > 0.35 ? o : Math.random() < 0.5 ? 1 : -1, l = -ln * (0.25 + Math.random() * 0.6), a = (1.3 + Math.random() * 3.2) * (0.5 + 0.6 * pr), t = Math.random() * dt, b = 0.35 + Math.random() * 0.3; puff(P.x + fx * l + fz * s * 0.24 - P.vx * t, P.y + 0.02, P.z + fz * l - fx * s * 0.24 - P.vz * t, P.vx * b + fz * s * a, 0.8 + Math.random() * (surf ? 4 : 2.6) * pr, P.vz * b - fx * s * a, 0.08 + Math.random() * 0.26, 0.3 + Math.random() * 0.6); } return; }
  if (v < 5) return; // Gischtfahne der Kante: verlässt das Board hinten in Lee, wächst mit Tempo und Kantendruck
  const pr = clamp(P.pull / 700, 0.15, 1.3) * sstep(5, 13, v), s = -st.side; P.fan = (P.fan || 0) + dt * 300 * pr * (P.B ? P.B.wet : 1);
  while (P.fan > 1) { P.fan--; const l = -0.15 - Math.random() * 0.5, o = (1.4 + Math.random() * 2.6) * (0.6 + 0.5 * pr), t = Math.random() * dt, b = 0.55 + Math.random() * 0.25; puff(P.x + fx * l + fz * s * 0.18 - P.vx * t, P.y + 0.03, P.z + fz * l - fx * s * 0.18 - P.vz * t, P.vx * b + fz * s * o, 0.9 + Math.random() * 2.5 * pr, P.vz * b - fx * s * o, 0.1 + Math.random() * 0.26, 0.35 + Math.random() * 0.55); }
}

// ---------- Überflug zum Start ----------
// Von hoch über dem Spot in einem Bogen zur Kamera hinter dem Fahrer, der schon unterwegs ist. t läuft von 0 bis FLY Sekunden
const FLY = 7.5, fA = V(), fB = V(), fC = V(), fT = V(), fQ = new THREE.Quaternion();
function flyStart() {
  const D = SPOTS[spotKey], near = p => p && Math.hypot(p[0] - P.x, p[1] - P.z) < 900, [x, z] = river() ? [0, -30] : near(D.view) ? D.view : D.shore, l = Math.hypot(x - P.x, z - P.z) || 1, u = (x - P.x) / l, w = (z - P.z) / l, k = river() ? 0.3 : 1, over = (a, b, h) => Math.max(h, D.h(a, b) + h * 0.45);
  const a = [x + (u * 190 + w * 150) * k, z + (w * 190 - u * 150) * k], b = [x + (u * 10 - w * 70) * k, z + (w * 10 + u * 70) * k]; fly = { t: 0, x, z, u, w, k, a: V(a[0], over(...a, 135 * k), a[1]), b: V(b[0], over(...b, 62 * k), b[1]) }; $('hud').classList.add('fly');
}
function flyEnd() { if (!fly) return; fly = null; $('hud').classList.remove('fly'); bt = 0; score = 0; if (mode === 'play') hints(); }
const flySkip = () => { fly.t = Math.max(fly.t, FLY - 0.9); };
function flyCam(dt) {
  fly.t += dt; const e = clamp(fly.t / FLY, 0, 1), s = e * e * (3 - 2 * e), r = 1 - s, c = cam.position; if (e >= 1) return flyEnd(); fC.copy(c); fT.set(P.x, P.y + 1, P.z); fB.copy(c).sub(fT); const o = 55 * fly.k * (1 - (fB.x * fly.u + fB.z * fly.w) / (Math.hypot(fB.x, fB.z) || 1)) / 2; fB.multiplyScalar(5).add(fT); fB.x -= fly.w * o; fB.z += fly.u * o; fB.y = Math.max(fB.y, P.y + 20); // kommt von hinten oben an und fliegt außen am Fahrer vorbei, nicht über ihn hinweg
  fA.copy(fly.a).multiplyScalar(r * r * r).addScaledVector(fly.b, 3 * r * r * s).addScaledVector(fB, 3 * r * s * s).addScaledVector(fC, s * s * s); fA.y = Math.max(fA.y, SPOTS[spotKey].h(fA.x, fA.z) + 18 * r * (1 - s ** 6)); fQ.copy(cam.quaternion); c.copy(fA);
  const q = sstep(0.12, 0.62, e); fT.set(lerp(fly.x, P.x, q), lerp(2, P.y + 1, q), lerp(fly.z, P.z, q)); cam.lookAt(fT); cam.quaternion.slerp(fQ, sstep(0.66, 1, e)); cam.updateMatrixWorld();
}

// ---------- Darstellung ----------
// Gischt, die der Wind von den Kämmen reißt, und Sprühnebel an der Brechkante
function spindrift(dt) {
  const n = river() ? 0 : { 12: 0, 18: 1, 25: 5, 33: 11 }[cfg.wind], Hs = waves.u.uHs.value; for (let i = 0; i < n * dt * 60; i++) { const x = camPos.x + Math.sin(camYaw) * 22 + rr(24), z = camPos.z + Math.cos(camYaw) * 22 + rr(24), h = waves.chop(x, z); if (h > Hs * (cfg.wind > 30 ? 0.3 : 0.42)) puff(x, h + waves.swell(x, z, sd).h + 0.05, z, W.x * 0.6 + rr(1), 0.5 + Math.random() * 1.1, W.z * 0.6 + rr(1), 0.16 + Math.random() * 0.4 * rig, 0.5 + Math.random() * 0.7); }
  if (waves.s.mode === 1) { waves.swell(P.x, P.z, sd); if (sd.H > 0.9 && Math.abs(sd.xp - P.x) < 45 && Math.abs(sd.zc - P.z) < 40) for (let i = 0; i < 2; i++) { const x = sd.xp - Math.random() * 9 + 3, hh = waves.height(x, sd.zc); puff(x, hh + 0.1, sd.zc + 0.4, rr(0.8) + W.x * 0.12, 1 + Math.random() * 2.2, waves.s.c * (0.5 + Math.random() * 0.7), 0.15 + Math.random() * 0.35, 0.6 + Math.random() * 0.7); } }
}
const sd = {};
const cF = V(), E = new THREE.Euler(), Q = new THREE.Quaternion(), iq = new THREE.Quaternion(), kb = V(), kx = V(), kz = V(), M = new THREE.Matrix4();
function place() {
  if (doll) { pivot.position.set(bd.x, bd.y + 0.75, bd.z); pivot.quaternion.setFromEuler(E.set(bd.pit, bd.yaw, bd.rol, 'YXZ')); craftG.position.y = -0.75; pivot.updateMatrixWorld(); return; }
  pivot.position.set(P.x, P.y + 0.75 + (P.wh || 0), P.z); E.set(P.pit + (P.wx || 0), P.yaw + (P.wy || 0), P.rol, 'YXZ'); pivot.quaternion.setFromEuler(E); if (P.gr > 0.001) pivot.position.addScaledVector(kb.set(0, 0.75, 0).applyQuaternion(pivot.quaternion).sub(kx.set(0, 0.75, 0)), P.gr); /* auf dem Wasser kippt alles ums Brett, in der Luft um den Schwerpunkt */ const a = P.tk?.ang; if (a) { const x = P.tk.achse, q = P.tk.q ??= st.sideT || 1, w = P.tk.dreh; /* q zeigt nach Luv: Rückwärts gedreht geht die Nase in den Wind */ pivot.quaternion.multiply(kQ.setFromAxisAngle(kb.set(x[0], -x[1] * q, x[2] * q).normalize(), a)); if (w) pivot.quaternion.multiply(kQ.setFromAxisAngle(kb.set(0, -q, 0), w)); } craftG.position.y = -0.75; pivot.updateMatrixWorld();
}
function draw(dt) {
  place();
  iq.copy(pivot.quaternion).invert(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  if (craft.kite) st.lineDir.copy(st.kd).applyQuaternion(iq);
  if (doll) { rider.fall(doll, dt); drop(dt); } else poseRider(craft, rider, st, dt); pivot.updateMatrixWorld();
  if (craft.kite) { const b = craft.bar.getWorldPosition(kb), k = craft.kite; k.g.position.copy(b).addScaledVector(st.kd, LINE - (st.sl || 0)); kz.copy(st.le).addScaledVector(st.kd, -st.le.dot(st.kd)).normalize(); kx.crossVectors(st.kd, kz).normalize(); M.makeBasis(kx, st.kd, kz); k.g.quaternion.setFromRotationMatrix(M); const pw = clamp(P.kt, 0, 1.4); k.g.rotateX(0.16 - 0.2 * st.sheet + (st.nick || 0)); const sz = 0.8 * Math.sqrt(P.K.A / 12); const kl = clamp(st.nick || 0, 0, 1) * (k.art === 'matte' ? 0.4 : 0.14); /* die Matte klappt ein, der Tubekite knickt nur */ k.g.scale.set((1.05 - 0.07 * pw - kl) * sz, (0.94 + 0.09 * pw + kl) * sz, sz); k.u.t.value = time; k.u.f.value = clamp(0.9 - P.kt * 0.7, 0.12, 0.9) + Math.min(0.5, Math.abs(st.steer) * 0.35); k.u.l.value = damp(k.u.l.value, 0.3 + 0.75 * pw, 10, dt); k.g.updateMatrixWorld();
    const ax = st.barAxis.clone().transformDirection(craft.bar.parent.matrixWorld), vd = leinenDrehung(ax, dt), sg = vd.sg, p = lg.attributes.position; let i = 0; const los = 0.8 * Math.sqrt(0.375 * LINE * (st.sl || 0)), ufer = P.air || los < 0.3 ? -99 : P.y + 0.04; /* durchhängende Leinen legen sich aufs Wasser */ const VH = 2.05, VL = 0.12 + 0.05 * Math.abs(vd.w), vw = sstep(2.3, 3.6, Math.abs(vd.w)); /* Höhe über der Bar und Länge des verdrillten Stücks. Bis zu einer halben Drehung berühren sich die Leinen nicht: Sie laufen gerade von den Barenden zu den Kitespitzen */
    const cable = (A, B, sag, q = 0) => { const m0 = A === Y ? YM : 0, knoten = j => { if (!vw || !q) return j / LS; const m = j < 4 ? lerp(m0, VH, j / 4) : j < 20 ? VH + VL * (j - 4) / 16 : lerp(VH + VL, LINE, ((j - 20) / (LS - 20)) ** 1.6); return (m - m0) / (LINE - m0); };
      for (let j = 0; j < LS; j++) for (const e of [knoten(j), knoten(j + 1)]) { const h = 4 * e * (1 - e) * (q ? lerp(sag, 0.15, vw) : sag); kC.set(lerp(A.x, B.x, e), lerp(A.y, B.y, e), lerp(A.z, B.z, e)); if (vw && q) { /* erst eng zusammen, dann umeinander, dann gerade zum Kite */
        const m = lerp(m0, LINE, e), t = clamp((m - VH) / VL, 0, 1), auf = A === Y ? 0 : 0.25 * Math.max(0, 1 - m / VH), zu = Math.max(0, (m - VH - VL) / (LINE - VH - VL)), r = auf + 0.022 * (m > 0.5 ? 1 : 0); kE.copy(vd.k).multiplyScalar(q * r).applyAxisAngle(st.kd, vd.w * (1 - t) + (A === Y ? 1.2 : 0) * (1 - zu)); kH.copy(B).sub(b); kH.addScaledVector(st.kd, -kH.dot(st.kd)); kE.addScaledVector(kH, zu).addScaledVector(st.kd, m).add(b); kC.lerp(kE, vw); }
        p.setXYZ(i++, kC.x + wdir.x * h * 0.7, Math.max(kC.y - h, Math.min(ufer, A.y)), kC.z + wdir.z * h * 0.7); } };
    k.u.s.value = damp(k.u.s.value, clamp(st.steer, -1, 1) * -0.16 * sg, 9, dt); const Y = b.clone().addScaledVector(st.kd, YM), hk = rider.body.hookAt, str = craft.bar.userData.str; craft.bar.getWorldQuaternion(Q).invert(); const zeig = (o, r) => o.quaternion.setFromUnitVectors(kE.set(0, 0, 1), kH.copy(r).normalize().applyQuaternion(Q)); zeig(str[2], st.kd); /* Tampen und Adjuster liegen auf der Linie zum Kite */ if (hk) { const H = kx.copy(hk).applyMatrix4(rider.g.matrixWorld); cable(H, b, 0); zeig(str[3], kC.copy(b).sub(H)); str[3].position.copy(craft.bar.worldToLocal(kC.copy(H))); }
    for (const q of [-1, 1]) { const w = V(k.tip[0] * q, k.tip[1], k.tip[2]).applyMatrix4(k.g.matrixWorld), c = V(k.mid[0] * q, k.mid[1], k.mid[2]).applyMatrix4(k.g.matrixWorld), e = b.clone().addScaledVector(ax, BARL * q * sg); zeig(str[q * sg > 0 ? 0 : 1], kC.copy(w).sub(e).normalize().lerp(kE.copy(b).addScaledVector(st.kd, VH).sub(e).normalize(), vw)); /* die Vorleinen folgen ihrer Leine, verdrillt also zur Mitte */ cable(e, w, 0.05 + st.slack * 2.6 + los + Math.max(0, st.steer * q * sg) * 0.15, q); cable(Y, c, 0.03 + st.slack * 1.2 + los * (P.K.stall === 'back' ? 0.6 : 1), q); } lg.setDrawRange(0, i); p.needsUpdate = true; }
  helferDraw(dt); { const e = []; if (P.ss) { e.push([P.x, P.z, clamp(SPOTS[spotKey].h(P.x, P.z) * 6, 0, 1)]); } if (helfer?.R.g.visible) e.push([helfer.x, helfer.z, 1]); life.steht = e; }
  // Kamera. Beim Loop bleibt sie ruhig auf die Kreismitte gerichtet, damit man die Bahn des Kites sieht
  const fix = craft.kite && mode === 'play' && P.air && (P.K.loop || P.after > 0); if (craft.kite) { if (fix) cF.set(wdir.x * 0.66 - wdir.z * (P.K.ks || 1) * 0.16, 0.7, wdir.z * 0.66 + wdir.x * (P.K.ks || 1) * 0.16).normalize(); else cF.copy(st.kd); }
  const D = [[7.2, 2.5], [4.7, 1.75], [12, 5]][camN], kite = cfg.sport === 'kite', spd = Math.hypot(P.vx, P.vz), tall = innerHeight > innerWidth, flat = !tall && innerHeight <= 520 && mode === 'play' && !river() /* Handy quer: wenig Höhe, also näher ran */, ride = mode === 'play' && (cfg.sport === 'wind' || cfg.sport === 'wing' || sf() && P.foil > 0.5), fast = (kite || ride) && !P.air ? cam.userData.fast = damp(cam.userData.fast || 0, sstep(3.5, 11, spd), 1.2, dt) : cam.userData.fast = damp(cam.userData.fast || 0, ride ? 0.6 : 0, 2.5, dt); /* mit Tempo rückt die Kamera näher ans Wasser */ let d = D[0] * (tall ? 1.16 : flat ? (cfg.sport === 'wind' ? 0.9 : 0.74) : 1) + (kite ? (mode === 'play' ? flat ? 1.6 - 1.9 * fast : tall && P.air ? cam.userData.nah = damp(cam.userData.nah ?? 0, 0.3, 1.6, dt) : (cam.userData.nah = 4 - 4.4 * fast) : 1.6) : ride ? (flat ? -0.9 : -2) * fast : 0), h = D[1] * (flat ? 0.8 : 1) - (camN < 2 ? kite && mode === 'play' ? 1.1 * fast : ride ? (flat ? 0.5 : 0.9) * fast : 0 : 0), ty = P.yaw + lookOff; if (oceanSurf() && P.on) { ty = clamp(P.yaw * 0.4 + 1.6, 1.5, 2.3) + lookOff; h = 1.7; } if (kite && mode === 'play') { P.cy = damp(P.cy || 0, clamp(wrap(Math.atan2(cF.x, cF.z) - P.yaw), P.air ? -2.4 : -1.2, P.air ? 2.4 : 1.2) * Math.min(1, Math.hypot(cF.x, cF.z) * (P.air ? 2.6 : 1.4)) * (P.air ? 1 : 0.5), 2 + 2.2 * Math.min(1, P.kv) + (P.air ? 2.5 : 0), dt); ty += P.cy; h += 0.4; if (P.ss) { d = Math.min(d, tall ? 8 : 6); if (/warten|daumen|hoch/.test(P.ss.ph)) ty = P.yaw + P.ss.L.dreh + lookOff; } } if (river()) ty = P.yaw * 0.3 + lookOff + (mode === 'menu' ? 2.5 : 0);
  if (mode === 'menu') { ty = P.yaw + 2.45 + 0.35 * Math.sin(time * 0.13); d = kite ? 8.4 : 6.6; h = 1.5; if (oceanSurf()) ty = 2.7; }
  camYaw += wrap(ty - camYaw) * (1 - Math.exp(-dt * (mode === 'menu' ? 2.2 : kite && P.air ? 5.5 : 3.4))); if (P.air) d += kite ? (tall ? Math.min(0.8, P.maxh * 0.12) - (fix ? 1.6 : 0) : Math.min(3, P.maxh * 0.25) + (fix ? 5 : 0)) : Math.min(tall ? 1.6 : 2.6, P.maxh * 0.35); /* nah dran, der Fahrer ist die Hauptsache */
  if (flat && kite) d += P.far || 0; const tx = P.x - Math.sin(camYaw) * d, tz = P.z - Math.cos(camYaw) * d, tY = P.y + h - (P.air ? Math.min(P.y - waves.height(P.x, P.z), 6) * 0.35 : 0), k = 1 - Math.exp(-dt * 9); camPos.x += P.vx * dt; camPos.z += P.vz * dt; camPos.x = lerp(camPos.x, tx, k); camPos.z = lerp(camPos.z, tz, k); let sicht = tY; const kamm = mode === 'play' && !river() && !P.air && (cfg.sport === 'surf' || cfg.sport === 'sup'); if (kamm) for (const e of [0.2, 0.35, 0.5, 0.65, 0.8, 0.88]) { const w = waves.height(lerp(camPos.x, P.x, e), lerp(camPos.z, P.z, e)) - P.y; sicht = Math.max(sicht, P.y + Math.min(6, (w + 0.25 + 0.85 * sstep(0.35, 1.1, w) - 0.3 * e) / (1 - e))); } /* steht ein Wellenkamm davor, schaut die Kamera darüber */ const steig = (sicht - camPos.y) * (1 - Math.exp(-dt * 5)); camPos.y += kamm ? clamp(steig, -3.5 * dt, 4.5 * dt) : steig; const wy = waves.height(camPos.x, camPos.z) + 0.75; if (camPos.y < wy) camPos.y = lerp(camPos.y, wy, 0.35); camPos.y = Math.max(camPos.y, wy - 0.3, SPOTS[spotKey].h(camPos.x, camPos.z) + 0.7);
  if (river()) camPos.x = clamp(camPos.x, -6.6, 6.6); shake = Math.max(0, shake - dt); cam.position.copy(camPos); cam.position.x += rr(shake * 0.25); cam.position.y += rr(shake * 0.25); if (ride && !P.foil && !P.air) cam.position.y += 0.014 * sstep(7, 14, spd) * (P.B?.wet || 0) * (Math.sin(time * 41) + Math.sin(time * 27 + 1)); /* das Brett rattert über die Kabbelwellen */ const lh = mode === 'menu' ? (tall ? (windy() ? -3 : -2.5) : 1.3) : tall ? 1.1 : 1.35, off = mode === 'menu' && !tall ? 2.2 : 0; camLook.x += P.vx * dt; camLook.z += P.vz * dt; const lk = 1 - Math.exp(-dt * 14); camLook.x = lerp(camLook.x, P.x + Math.sin(camYaw) * 1.5 + Math.cos(camYaw) * off, lk); camLook.z = lerp(camLook.z, P.z + Math.cos(camYaw) * 1.5 - Math.sin(camYaw) * off, lk); camLook.y = lerp(camLook.y, P.y + lh, 1 - Math.exp(-dt * 7));
  if (kite && mode === 'play') { // Fahrer und Kite gemeinsam im Bild halten
    const c = cam.position, dx = camLook.x - c.x, dy = camLook.y - 0.6 - c.y, dz = camLook.z - c.z, Kx = P.x + cF.x * LINE - c.x, Ky = P.y + 1.3 + cF.y * LINE - c.y, Kz = P.z + cF.z * LINE - c.z, hk = Math.hypot(Kx, Kz), a0 = Math.atan2(dx, dz), e0 = Math.atan2(dy, Math.hypot(dx, dz)), da = wrap(Math.atan2(Kx, Kz) - a0) * Math.min(1, hk / 7), de = Math.atan2(Ky, hk) - e0, vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    const seit = tall ? P.air && !fix ? 0.26 : 0.5 - 0.12 * fast : 0.68 - 0.24 * fast; /* so weit darf der Fahrer aus der Mitte rücken, damit der Kite mit ins Bild passt */ P.ca = damp(P.ca || 0, clamp(da * (P.ss && !/warten|daumen/.test(P.ss.ph) ? 0.3 : 0.52), -hf * seit, hf * seit), 4 + 4 * Math.min(1, P.kv), dt); if (flat) { // Abstand und Bildhöhe genau so groß wählen, dass Fahrer und Kite hineinpassen: steht der Kite tief, rückt der Fahrer näher
      const off = Math.cos(wrap(Math.atan2(Kx, Kz) - a0) - P.ca), dr = Math.hypot(P.x - c.x, P.z - c.z), up = P.y - 0.25 - c.y, fw = hk * off - dr, ek = Math.atan2(Ky, fw + dr); if (P.fx !== fix) { P.fx = fix; P.ek = ek; P.er = 0; P.sw = 0; } P.sw = (P.sw ?? 1) + dt; const soft = fix ? 0.6 : Math.min(1, 0.5 + P.sw * 0.5); /* Wechsel zwischen Loop und Fahrt weich */ P.er = damp(P.er || 0, clamp((ek - (P.ek ?? ek)) / Math.max(dt, 0.001), 0, 1.2), 10, dt); P.ek = ek; P.un = damp(P.un ?? 0.05, P.air ? 0.15 : 0.05, 3, dt); const under = P.un /* in der Luft unten Platz für die Trickzeile */, lead = (fix ? 0.4 : 0.13) + P.er * 0.2 /* steigt der Kite, zieht das Bild schon voraus auf */, span = q => Math.atan2(Ky, fw + q) + lead - Math.atan2(up, q) + under; let far = Math.max(2, dr - (P.far || 0)); const near = far; while (far < near + (P.ss ? 3.5 : 9) && span(far) > 1.5) far += 0.25;
      P.far = damp(P.far || 0, far - near, far - near > (P.far || 0) ? 5 : 1.5, dt); const lo = Math.atan2(up, dr) - under, hi = ek + lead, want = clamp(hi - lo, P.hz || P.air ? 1.25 : 1.05, 1.54) * 180 / Math.PI; P.fv = damp(P.fv || 72, want, want > (P.fv || 72) ? 9 * soft : 1.6, dt); P.ce = damp(P.ce || 0, Math.min((lo + hi) / 2, lo + vf * 0.96) - e0, 10 * soft, dt);
    } else P.ce = damp(P.ce || 0, Math.min(de * 0.56, vf * (tall ? fix ? 0.44 : P.air ? 0.24 : 0.36 : 0.72)), 4, dt); const a = a0 + P.ca, e = e0 + P.ce; kH.set(c.x + Math.sin(a) * Math.cos(e), c.y + Math.sin(e), c.z + Math.cos(a) * Math.cos(e)); cam.lookAt(kH);
  } else cam.lookAt(camLook);
  P.cr = damp(P.cr || 0, ride && !P.air ? clamp(P.yr * P.u * 0.0075, -0.11, 0.11) : 0, 4, dt); if (Math.abs(P.cr) > 1e-3) cam.rotateZ(P.cr); /* im Bogen legt sich das Bild mit in die Kurve */
  const fv = flat && kite ? P.fv || 72 : (tall ? 70 : 58) + clamp(spd - 5, 0, 12) * (kite ? 0.95 : 0.75) + (ride ? 9 * fast : 0) + (kite ? (mode === 'play' ? (tall && P.air ? 3 : 9) + (P.K.loop && !tall ? 9 : 0) : 5) : 0); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov = damp(cam.fov, fv, flat && kite ? 12 : 3, dt); cam.updateProjectionMatrix(); }
  if (fly) flyCam(dt); sky.follow(pivot.position, cam.position); water.follow(P.x, P.z); water.u.uPl.value.set(P.x, P.y, P.z); water.u.uT.value = time; if (rain.visible) { const { o, w } = rain.material.uniforms, v = w.value.set(W.x * 0.7, -9, W.z * 0.7), q = o.value.addScaledVector(v, dt); q.set(q.x % 18, q.y % 14, q.z % 18); } water.tick(dt, river() ? 5 : 0); if (buoy.visible) { const b = buoy.position; b.y = waves.height(b.x, b.z); buoy.rotation.set(0.12 * Math.sin(time * 1.3), 0, 0.1 * Math.sin(time * 1.7)); }
  water.u.uFm.value = water.foam.step(R, dt, water.u.uC.value.x, water.u.uC.value.y); spindrift(dt);
  spray.step(dt, W);
  for (const o of land.userData.live || []) { if (o.userData.spin) o.rotation.z += dt * o.userData.spin; else if (o.userData.weht) o.rotation.y = Math.atan2(-W.z, W.x) - o.parent.rotation.y; else { o.position.y = waves.height(o.position.x, o.position.z); o.rotation.z = 0.12 * Math.sin(time * 1.4 + o.position.x); } }
  life.step(dt, P, W, time); const u0 = water.u; sail(dt); landU.uLt.value = time; water.reflect(R, scene, P.x, P.z, [pivot, rider.g, spray, lines, buoy, rain, life.g, ...(craft.kite ? [craft.kite.g] : [])], needRef); needRef = false; water.nah(R, scene, cam, [pivot, rider.g, lines, buoy, life.g, ...(craft.kite ? [craft.kite.g] : [])], [sky.sun, sky.fill], waves.height(P.x, P.z)); { const m = sky.sun.shadow.map; u0.uSm.value = m ? m.texture : null; u0.uSo.value = m ? 1 : 0; craft.bd.updateWorldMatrix(true, false); u0.uBd.value.copy(craft.bd.matrixWorld).invert(); u0.uBs.value.set(...(dead ? [0, 0, 0] : craft.size)); }
  R.render(scene, cam);
}
// Verdrehte Leinen: Dreht sich der Fahrer unter dem Kite oder fliegt der Kite einen Loop, wickeln sich die Leinen über der Bar umeinander.
// w: Winkel von der Bar zum Kite, durchgezählt. Der Kite fliegt damit weiter. Nach der Landung dreht der Fahrer die Bar zurück (st.dreh), bis sie wieder frei sind
const VD = { w: 0, a: 0, sg: 1, n: 0, t: 0, f: 0, k: V() };
function leinenDrehung(ax, dt) {
  const K = P.K, d = kx.dot(ax), seite = d > 0 ? 1 : -1, roh = Math.atan2(kE.crossVectors(kx, ax).dot(st.kd) * VD.sg, d * VD.sg), frei = P.air && !P.hop || K.loop; VD.k.copy(kx);
  if (mode !== 'play' || K !== VD.K || dead > 0 || K.down > 0 || P.ss || !VD.n && !VD.off && !frei) { VD.K = K; VD.w = VD.n = VD.t = VD.f = VD.a = st.dreh = st.dw = 0; VD.off = false; VD.sg = seite; return VD; } /* freie Leinen: nichts zu zählen */
  if (frei && !VD.off) { VD.off = true; VD.a = VD.n || VD.w ? VD.a : roh; if (VD.t) { VD.t = 0; st.dreh = st.dw = 0; } } VD.w += wrap(roh - VD.a); VD.a = roh;
  if (frei) VD.f = 0; else { VD.f += dt; if (VD.off && VD.f > 0.25) { VD.off = false; if (seite !== VD.sg) { VD.sg = seite; VD.w -= Math.PI * Math.sign(VD.w); VD.a = wrap(VD.a + Math.PI); } VD.n = Math.round(VD.w / 6.2832); } }
  if (VD.n && !VD.off && !VD.t && VD.f > 0.7 && !P.mv && !P.hz && !K.stall) VD.t = 1e-3; /* erst wenn er wieder sicher fährt */
  if (VD.t) { const T = 0.3 + 0.62 * Math.abs(VD.n), h = (VD.t = Math.min(T, VD.t + dt)) / T; st.dreh = -VD.n * 6.2832 * (h * h * (3 - 2 * h)); st.dw = sstep(0, 0.12, h) * (1 - sstep(0.88, 1, h)); if (VD.t >= T) VD.n = VD.t = st.dreh = st.dw = 0; }
  return VD;
}
// Trick-Menü: erscheint beim Aufladen und in der Luft. Was nicht mehr passt, wird blass
const tm = $('tm'); let tmS = '';
const tmKey = () => liste() + slots().map(t => t.id);
function buildMenu() { tmS = tmKey(); const L = slots(), by = amStick(L); tm.replaceChildren(...L.map((t, i) => { const b = document.createElement('button'), n = document.createElement('b'), p = document.createElement('small'); n.textContent = t.n; p.textContent = `${phone ? { U: '↑ ', L: '← ', R: '→ ', D: '↓ ' }[Object.keys(by).find(k => by[k] === t)] || '' : `Taste ${i + 1}: `}+${t.pts}`; b.append(n, p); b.dataset.id = t.id; b.onpointerdown = e => { e.preventDefault(); choose(t.id); trickMenu(); }; return b; })); } /* der Pfeil zeigt, in welche Richtung der Daumen links wischen kann */
function trickMenu() {
  if (tmS !== tmKey()) buildMenu(); const charge = !P.air && (!phone && P.hz > 0.1 || tmOpen > 0) /* am Handy bleibt beim Aufladen der Daumen auf dem Knopf, die Leiste kommt erst nach dem Loslassen */, luft = dead <= 0 && P.air > 0 && (!P.hop || P.tk.seq.length + (P.tk.rot ? 1 : 0) > 0), show = dead <= 0 && charge || luft, hc = $('hud').classList; tm.classList.toggle('show', show); hc.toggle('tricks', show && (luft || phone || tmOpen > 0)); hc.toggle('luft', luft); if (lb && !P.air) lb = inp.btn = false; /* gelandet: der Tipp für den Loop lädt keinen neuen Sprung */ $('hop').hidden = cfg.sport !== 'sup' || sf() || !!P.air || !!P.wt || tmOpen > 0; $('pump').hidden = !(cfg.sport === 'wing' && !P.air || cfg.sport === 'sup' && !P.air && !P.wt && !(tmOpen > 0) && P.dry < 0.35 || craft.kite && !P.air && !P.hz && !P.mv && P.dry < 0.35); { const l = !loopGeht(), h = !craft.kite || l; if ($('lp').hidden !== h) $('lp').hidden = h; } $('hud').classList.toggle('wing', cfg.sport === 'wing'); $('hud').classList.toggle('kite', !!craft.kite); if (!show) return; const left = P.air ? leftAir() : 9;
  for (const b of tm.children) { const id = b.dataset.id, on = P.air ? P.tk.busy(id) || !!P.K?.loop && (P.tk.lr.at(-1) || 'l') === id : P.want === id; b.className = on ? 'on' : P.air && (P.tk.seq.includes(id) || P.tk.lr.includes(id)) ? 'done' : P.air ? ['late', 'risk', ''][P.tk.can(id, left)] : ''; b.setAttribute('aria-pressed', on); } const B = [...tm.children]; tm.classList.toggle('wahl', B.some(b => b.className === 'on')); tm.classList.toggle('aus', P.air > 0.5 && B.every(b => b.className === 'late' || b.className === 'done')); /* geht nichts mehr, ist der Blick auf die Landung frei */
}
// Zeitlupe nach dem Absprung, bis ein Trick gewählt ist
function tempo(raw) { const wait = mode === 'play' && P.air && !P.hop && !P.K?.loop && !P.lq && !P.tk.any && !P.tk.seq.length && P.slow < 0.6 && leftAir() > 0.45; if (wait) P.slow += raw; pace = damp(pace, wait ? (leftAir() < 2 ? 0.38 : 0.6) : 1, wait ? 14 : 6, raw); return pace; }
let pace = 1;
const kc = $('kw').getContext('2d');
const rc = $('rose').getContext('2d'); let ht = 0, icT = 0; /* so lange stehen Kamera und Ton noch da, ein Tipp ins Bild holt sie zurück */
// Kleine Karte: Norden oben, höchstens 1900 m Ausschnitt. Größere Reviere wandern mit dem Fahrer mit
const mc = $('map').getContext('2d'), charts = {}, MPX = 200;
function chart(key) { // Land, Flachwasser und tiefes Wasser einmal je Revier malen
  const D = SPOTS[key], [a, b, c, d] = D.lim, G = waves.map, co = Math.cos(D.dreh || 0), si = Math.sin(D.dreh || 0), zu = (x, z) => [x * co - z * si, x * si + z * co], von = (e, s) => [e * co + s * si, s * co - e * si], /* Spiel zu Karte und zurück */ h = (x, z) => { const [bx, bz, w, l] = G.b; return x > bx && x < bx + w && z > bz && z < bz + l ? waves.ground(x, z) : D.h(x, z); }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let z = c; z <= d; z += 20) for (let x = a; x <= b; x += 20) if (h(x, z) < -0.1) { const [e, s] = zu(x, z); x0 = Math.min(x0, e); x1 = Math.max(x1, e); z0 = Math.min(z0, s); z1 = Math.max(z1, s); }
  x0 -= 70; x1 += 70; z0 -= 70; z1 += 70; const side = Math.min(1900, Math.max(x1 - x0, z1 - z0)), wide = (lo, hi) => { const e = Math.max(0, side - hi + lo) / 2; return [lo - e, hi + e]; }; [x0, x1] = wide(x0, x1); [z0, z1] = wide(z0, z1);
  const m = side / MPX, cv = document.createElement('canvas'), W = cv.width = Math.round((x1 - x0) / m), H = cv.height = Math.round((z1 - z0) / m), g = cv.getContext('2d'), im = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [x, z] = von(x0 + (i + 0.5) * m, z0 + (j + 0.5) * m), y = h(x, z), out = x < a || x > b || z < c || z > d, C = y > 0 ? [196, 184, 146, 225] : y > -1.2 ? [86, 158, 164, 215] : [16, 78, 98, 205], k = out ? 0.6 : 1; im.data.set([C[0] * k, C[1] * k, C[2] * k, C[3]], (j * W + i) * 4); } // hinter der Grenze dunkler
  g.putImageData(im, 0, 0); return { cv, x0, x1, z0, z1, side, m, zu, von };
}
// Windlöcher als helle Flecken auf die Karte legen, neu bei jeder Windrichtung
function flauteMalen(M) {
  const s = 4, cv = M.fl ||= document.createElement('canvas'), w = cv.width = Math.ceil(M.cv.width / s), h = cv.height = Math.ceil(M.cv.height / s), g = cv.getContext('2d'), im = g.createImageData(w, h); M.F = waves.F;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, z] = M.von(M.x0 + (i + 0.5) * s * M.m, M.z0 + (j + 0.5) * s * M.m); if (waves.ground(x, z) < -0.1) im.data.set([214, 220, 224, 235 * sstep(0.84, 0.5, waves.wind(x, z, wK).lo)], (j * w + i) * 4); }
  g.putImageData(im, 0, 0);
}
function mapView() { const M = charts[spotKey] ||= chart(spotKey), f = (p, lo, hi) => clamp(p - M.side / 2, lo, Math.max(lo, hi - M.side)), [px, pz] = M.zu(P.x, P.z), x = f(px, M.x0, M.x1), z = f(pz, M.z0, M.z1); return { M, x, z, at: (a, b) => { const [e, s] = M.zu(a, b); return [(e - x) / M.m, (s - z) / M.m]; } }; }
function drawMap() {
  $('map').hidden = river(); if (river()) return; const c = mc, { M, x, z, at } = mapView(), dot = (p, r, col, e = 0) => { c.fillStyle = col; c.beginPath(); c.arc(e ? clamp(p[0], e, MPX - e) : p[0], e ? clamp(p[1], e, MPX - e) : p[1], r, 0, 7); c.fill(); };
  if (craft.kite) { const k = V(P.x, P.y + 1, P.z).addScaledVector(P.K.k, LINE).project(cam), b = $('map').getBoundingClientRect(), u = (k.x + 1) / 2 * innerWidth, v = (1 - k.y) / 2 * innerHeight, r = 34; $('map').style.opacity = k.z < 1 && u > b.left - r && u < b.right + r && v > b.top - r && v < b.bottom + r ? 0.35 : 1; } else $('map').style.opacity = 1; // steht der Kite dahinter, wird die Karte durchsichtig
  c.clearRect(0, 0, MPX, MPX); c.drawImage(M.cv, (M.x0 - x) / M.m, (M.z0 - z) / M.m); if (waves.F) { if (M.F !== waves.F) flauteMalen(M); c.drawImage(M.fl, (M.x0 - x) / M.m, (M.z0 - z) / M.m, M.cv.width, M.cv.height); }
  for (const m of [...mates, ...foiler.dabei]) dot(at(m.g.position.x, m.g.position.z), 3.5, 'rgba(246,243,234,.75)'); const t = SPOTS[spotKey].tower; if (t) { const [a, b] = at(...t); c.fillStyle = '#0b2a36'; c.fillRect(a - 2, b - 8, 4, 16); c.fillRect(a - 6, b - 4, 12, 4); }
  if (buoy.visible) { const p = at(buoy.position.x, buoy.position.z); dot(p, 8, '#0b2a36', 9); dot(p, 6, '#ff6a1f', 9); }
  c.font = '700 20px "Saira Condensed","Arial Narrow",sans-serif'; c.textAlign = 'right'; c.fillStyle = '#f6f3ea'; c.strokeStyle = 'rgba(8,36,48,.8)'; c.lineWidth = 4; c.lineJoin = 'round'; c.strokeText('N', 192, 22); c.fillText('N', 192, 22);
  c.save(); c.translate(...at(P.x, P.z)); c.rotate(Math.PI - P.yaw + (SPOTS[spotKey].dreh || 0)); c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.strokeStyle = '#0b2a36'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#fff'; c.fill(); c.restore();
}
// Windloch melden, sobald der Fahrer wirklich darin steckt, höchstens alle 40 s
let flaute = 0, gesagt = -99;
function windloch(dt) { flaute = mode === 'play' && !fly && !P.ss && windy() && !P.air && dead <= 0 && P.wf?.lo < 0.62 ? flaute + dt : 0; if (flaute > 1.2 && tipT < 0 && time - gesagt > 40) { gesagt = time; tip('Windloch: Das Ufer nimmt dir den Wind. Weiter draußen weht es', 3.5); } }
// Am PC steht auf jedem Knopf seine Taste, und unten zeigt eine Leiste, was gerade geht
if (!phone) { $('hud').classList.add('pc'); for (const [id, k] of Object.entries({ act: 'Leertaste', hop: 'Leertaste', pump: 'E', lp: 'F', wk: 'Q', weg: 'Enter' })) $(id).dataset.k = k; $('bm').title = 'Menü (Esc)'; $('bc').title = 'Kamera (C)'; $('bs').title = 'Ton'; }
function leiste() {
  if (phone) return; const el = $('tasten'), an = id => !$(id).hidden, k = $('act').textContent === 'Paddeln' ? 'W' : 'Leertaste'; if ($('act').dataset.k !== k) $('act').dataset.k = k; el.hidden = cfg.leiste === false; if (el.hidden) return;
  zeichne(el, { sport: cfg.sport, start: !!P.ss, weg: an('weg'), land: P.dry > 0.35, act: $('act').textContent, foil: P.foil > 0.5, supfoil: sf(), welle: !!P.on, kraft: $('pump').textContent, seite: wbt.textContent, e: an('pump'), f: an('lp'), q: an('wk') });
}
$('skala').style.background = verlauf();
function skalaZeigen(dt) { const an = P.hz > 0 && !P.air && dead <= 0; skT = an ? 0 : skT - dt; $('skala').classList.toggle('show', an || skT > 0); $('skala').classList.toggle('sup', cfg.sport === 'sup' && !sf()); /* dort sitzt der Sprungknopf im Weg */ $('hud').classList.toggle('laden', an); if (an || skT > 0) $('zeiger').style.transform = `translateX(${(skX * 100).toFixed(1)}%)`; }
function hud(dt) {
  windloch(dt); skalaZeigen(dt);
  if ((msgT -= dt) < 0) $('msg').style.opacity = 0; if ((tipT -= dt) < 0) $('tip').style.opacity = 0; $('ld').firstElementChild.style.strokeDashoffset = 371 * (1 - (cfg.sport === 'sup' && !(P.foil > 0.5) && P.en < 0.97 ? P.en : 0)); if (cfg.sport === 'sup' && !(P.foil > 0.5)) { const b = $('pump'); b.style.setProperty('--d', P.en.toFixed(3)); b.style.setProperty('--f', P.en < 0.2 ? '#ff5a36' : P.en < 0.45 ? '#f0b429' : '#7ec8a0'); b.classList.remove('rot'); if (b.textContent !== 'Vollgas') b.textContent = 'Vollgas'; } else if (cfg.sport === 'wing' || sf() || craft.kite) { if (sf() && $('pump').textContent !== 'Pumpen') $('pump').textContent = 'Pumpen'; const d = craft.kite ? Math.max(P.ov || 0, 0.45 * (P.sk || 0), kf() ? Math.min(1, (P.hot || 0) / 0.55) : 0) : clamp(((P.dk || 0) + (P.hot || 0)) / 0.88, 0, 1), b = $('pump'); b.style.setProperty('--d', d.toFixed(3)); b.style.setProperty('--f', d > 0.75 ? '#ff5a36' : d > 0.5 ? '#f0b429' : '#7ec8a0'); b.classList.toggle('rot', d > 0.75); } if ((ht += dt) < 0.08) return; ht = 0;
  { const hoch = P.air && P.maxh > 1 && !P.hop; $('vn').textContent = hoch ? Math.max(0, P.y - waves.height(P.x, P.z)).toFixed(1).replace('.', ',') : Math.round(P.u * 3.6); $('ve').textContent = hoch ? 'm hoch' : 'km/h'; $('hud').classList.toggle('sagt', msgT > 0); $('hud').classList.toggle('ruhig', (icT -= 0.08) < 0); } const b = best[cfg.sport] || {}; $('sub').textContent = P.air && P.maxh > 1 ? '' : `${score} Punkte${!frei4all ? `, Level ${stufe(xp())}` : b.punkte ? `, Rekord ${b.punkte}` : ''}`; if (!frei4all) { $('sub').style.setProperty('--x', `${spanne(xp()).teil * 100}%`); if (dead <= 0 && !P.ss) lernen(P.u * 0.045); if (lvNeu && msgT < 0 && !P.air && dead <= 0) { const n = auswahl().filter(t => t.lv === lvNeu).map(t => t.n); say(`Level ${lvNeu}`, !n.length ? 'Neue Tricks auf dem normalen SUP' : `Neu: ${n.length > 1 ? `${n.slice(0, -1).join(', ')} und ` : ''}${n.at(-1)}`, 4); snd.whoosh(); lvNeu = 0; } } $('sub').classList.toggle('lv', !frei4all);
  $('kn').hidden = river(); $('kn').textContent = `${Math.round(Math.hypot(W.x, W.z) / 0.5144)} kn`; drawMap(); trickMenu(); turnMenu(0.08); $('weg').hidden = !P.ss || /sitzen|bereit/.test(P.ss.ph); stick.classList.toggle('weg', !!P.ss); $('act').classList.toggle('lang', !!P.ss); $('act').textContent = P.ss ? { warten: 'Daumen hoch', daumen: 'Er lässt los', hoch: 'Kite steigt', gehen: 'Laufen', sitzen: 'Board an', bereit: 'Los' }[P.ss.ph] : P.dry > 0.35 ? 'Ins Wasser' : cfg.sport === 'sup' && !(P.foil > 0.5) || (cfg.sport === 'surf' && !P.on) ? 'Paddeln' : craft.kite && P.air && !P.hop && frei(trick(liste(), 'l')) ? 'Loop' : P.hz ? 'Halten' : 'Sprung'; if (craft.kite) stick.classList.toggle('flat', !P.air); stick.classList.toggle('air', !!P.air); leiste();
  $('kw').hidden = !craft.kite; if (craft.kite) { const c = kc, K = P.K, sx = -K.wz / Math.hypot(K.wx, K.wz), sz = K.wx / Math.hypot(K.wx, K.wz), x = 66 + (K.k.x * sx + K.k.z * sz) * 58, y = 74 - K.k.y * 58, p = clamp(K.T / 1400, 0, 1); c.clearRect(0, 0, 132, 84); c.fillStyle = 'rgba(8,36,48,.4)'; c.strokeStyle = 'rgba(246,243,234,.6)'; c.lineWidth = 4; c.beginPath(); c.arc(66, 74, 60, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#f0b429'; c.lineWidth = 7; c.beginPath(); c.arc(66, 74, 60, -Math.PI / 2 - 0.2, -Math.PI / 2 + 0.2); c.stroke();
    c.strokeStyle = `rgb(${246 - p * 20},${243 - p * 156},${234 - p * 191})`; c.lineWidth = 2 + p * 6; c.beginPath(); c.moveTo(66, 74); c.lineTo(x, y); c.stroke(); const a = Math.atan2(K.h.x * sx + K.h.z * sz, K.h.y + (K.k.y > 0.8 ? -(K.h.x * K.wx + K.h.z * K.wz) : 0)); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#e2572b'; c.beginPath(); c.moveTo(0, -11); c.lineTo(9, 7); c.lineTo(-9, 7); c.fill(); c.restore(); }
  const c = rc; c.clearRect(0, 0, 132, 132); c.save(); c.translate(66, 66); c.fillStyle = 'rgba(8,36,48,.5)'; c.beginPath(); c.arc(0, 0, 64, 0, 7); c.fill(); const dr = (yaw, f) => { c.save(); c.rotate(camYaw - yaw); f(); c.restore(); }; dr(Math.atan2(wdir.x, wdir.z), () => { c.fillStyle = '#f6f3ea'; c.beginPath(); c.moveTo(0, -40); c.lineTo(15, -12); c.lineTo(5, -15); c.lineTo(5, 38); c.lineTo(-5, 38); c.lineTo(-5, -15); c.lineTo(-15, -12); c.fill(); }); if (buoy.visible) dr(Math.atan2(buoy.position.x - P.x, buoy.position.z - P.z), () => { c.fillStyle = '#ff6a1f'; c.beginPath(); c.arc(0, -54, 8.5, 0, 7); c.fill(); }); c.restore();
}

// Regen: Striche in einem Kasten um die Kamera, der Wind drückt sie schräg
const rain = (() => { const n = phone ? 1600 : 2400, p = [], c = [], ix = [], g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const a = [Math.random() * 18, Math.random() * 14, Math.random() * 18]; for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { p.push(...a); c.push(e, s); } const k = i * 4; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(c, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { o: { value: V() }, w: { value: V() } }, vertexShader: `attribute vec2 corner; uniform vec3 o,w; varying vec2 a; void main(){ vec3 b=vec3(18.,14.,18.), q=mod(position+o-cameraPosition,b)-b*.5, d=w*.055, s=normalize(cross(d,q)); float l=length(q);
      a=vec2(corner.y,smoothstep(9.,5.,l)*smoothstep(1.,2.5,l)*(1.-.75*corner.x)); gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+q-d*corner.x+s*corner.y*(.003+.0012*l),1.); }`, fragmentShader: 'varying vec2 a; void main(){ gl_FragColor=vec4(.80,.86,.90,a.y*(1.-a.x*a.x)*.7); }' })); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); return m; })();

// ---------- Ton ----------
const snd = new Sound(), ear = {}; snd.muted = muted;
function sound(dt) { // was gerade zu hören ist, kommt aus Fahrt, Wind, Ufer und Kamera
  if (!snd.on) return; const e = cam.matrixWorld.elements, side = (x, z) => { const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz) || 1; return (dx * e[0] + dz * e[2]) / l * 0.8; }, q = life.L?.[Math.round((life.s0 || 0) / 4)], S0 = SPOTS[spotKey], RV = river();
  ear.aw = Math.hypot(W.x - P.vx, W.z - P.vz); ear.v = P.u; ear.fly = P.air || dead > 0; ear.foil = P.foil > 0.5; ear.line = craft.kite ? clamp((P.K?.T || 0) / 1100 - 0.4, 0, 1.6) : 0; ear.river = RV; ear.wave = !!S0.wave; ear.Hs = RV ? 0 : waves.swell(P.x, P.z, so).H; ear.shore = q ? life.dist ?? 1e3 : 1e3; ear.pan = q ? side(q[0], q[1]) : 0; ear.trees = spotKey === 'lauterbourg' || spotKey === 'epplesee' || spotKey === 'reschensee'; ear.alp = spotKey === 'reschensee'; ear.rain = rain.visible; ear.gulls = mode === 'play' ? life.birds.map(b => [Math.hypot(b.p.x - P.x, b.p.y, b.p.z - P.z), side(b.p.x, b.p.z)]) : null; snd.tick(dt, ear);
}

// ---------- Eingabe ----------
const keys = {}, kraftTaste = () => !!(keys.KeyE || keys.KeyX);
// Auf dem SUP und vor der Welle paddelt W. Auf dem SUP lädt die Leertaste deshalb über inp.sp den Sprung, außer am Ufer und auf dem Foil
const supWasser = () => cfg.sport === 'sup' && !(P.foil > 0.5), paddelt = () => supWasser() || cfg.sport === 'surf' && !P.on;
const readKeys = () => { const k = (...a) => (a.some(c => keys[c]) ? 1 : 0), x = k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'), y = k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'); inp.x = clamp(inp.ax + x, -1, 1); inp.y = clamp(inp.ay + y, -1, 1); if (craft.kite && mode === 'play' && !P.air) inp.y = 0; inp.a = !!(inp.btn || keys.Space && !(supWasser() && !(P.dry > 0.35)) || paddelt() && !P.air && y > 0); inp.sp = !!(inp.hb || keys.Space || keys.KeyJ); };
addEventListener('keydown', e => { if (mode !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') return menu(); if (fly) { e.preventDefault(); if (!e.repeat) flySkip(); return; } if (e.code === 'KeyC') camN = (camN + 1) % 3; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat) { const d = /^(Digit|Numpad)([1-6])$/.exec(e.code), t = d && slots()[d[2] - 1]; if (t && (P.air || tm.classList.contains('show'))) choose(t.id); if (wm.classList.contains('show') && d) turnTo(wm.children[d[2] - 1]?.dataset.id); if (e.code === 'KeyQ' && craft.kite) { wmOpen = wmOpen ? 0 : 5; turnMenu(0); } if (e.code === 'KeyQ' && cfg.sport === 'wing') { turnTo('w'); turnMenu(0); } if (e.code === 'KeyQ' && cfg.sport === 'sup') { tmOpen = tmOpen ? 0 : 6; trickMenu(); } if (e.code === 'KeyE' || e.code === 'KeyX') inp.zug = true; if ((e.code === 'KeyJ' || e.code === 'Space') && sf() && supWasser() && !P.air && dead <= 0 && P.dry < 0.35) inp.hop = true;
  if (e.code === 'KeyF' || e.code === 'KeyL') { if (craft.kite && P.air && !P.hop) choose('l'); else inp.loop = true; } if (e.code === 'KeyH' && !phone) { cfg.leiste = cfg.leiste === false; save(); tip(cfg.leiste ? '' : 'H blendet die Tasten wieder ein', cfg.leiste ? 0 : 3); leiste(); } if (e.code === 'Enter' && P.ss) strandWeg(); } keys[e.code] = 1; }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; inp.btn = inp.pb = inp.hb = false; });
let lb = false, sid = null, lid = null, sx0 = 0, sy0 = 0, lx = 0; const stick = $('stick'), knob = $('knob');
const grab = (e, el) => { const r = el.getBoundingClientRect(), cx = r.left + 66, cy = r.top + 66; return Math.hypot(e.clientX - cx, e.clientY - cy) > 90 ? [e.clientX, e.clientY] : [cx, cy]; };
const vecS = (e, x0, y0) => { let x = (e.clientX - x0) / 54, y = (e.clientY - y0) / 54; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; };
addEventListener('pointerdown', e => { if (mode !== 'play' || e.target.closest('button')) return; if (fly) return flySkip(); const left = e.clientX < innerWidth * 0.55, mouse = e.pointerType === 'mouse';
  if (sid === null && left && !mouse) { sid = e.pointerId; [sx0, sy0] = grab(e, stick); mv(e); } else if (lid === null) { lid = e.pointerId; lx = e.clientX; icT = 5; if (!left && !mouse && craft.kite && P.air && !P.hop && frei(trick(liste(), 'l'))) lb = inp.btn = true; /* in der Luft: rechts ins Bild tippen zieht den Loop */ } });
const mv = e => { let [x, y] = vecS(e, sx0, sy0); if (stick.classList.contains('flat')) { x = clamp((e.clientX - sx0) / 54, -1, 1); y = 0; } inp.ax = Math.abs(x) < 0.12 ? 0 : x; inp.ay = Math.abs(y) < 0.2 ? 0 : -y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); else if (e.pointerId === lid) { lookOff = clamp(lookOff - (e.clientX - lx) * 0.008, -3.1, 3.1); lx = e.clientX; } });
const pu = e => { if (e.pointerId === sid) { sid = null; inp.ax = inp.ay = 0; knob.style.transform = ''; } if (e.pointerId === lid) { lid = null; if (lb) lb = inp.btn = false; } }; addEventListener('pointerup', pu); addEventListener('pointercancel', pu);
/* Knopf, den man halten kann. Er lässt auch dann los, wenn der andere Finger liegen bleibt */
const taste = (el, set) => { let id = null; const press = v => { set(v); el.classList.toggle('on', v); if (!v) id = null; }, weg = e => { if (e.pointerId === id) press(false); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; press(true); try { el.setPointerCapture(e.pointerId); } catch { } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, weg); el.addEventListener('lostpointercapture', weg);
  for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { if (id !== null && ![...e.touches].some(t => t.target === el)) press(false); }); };
taste($('act'), v => { inp.btn = v; }); taste($('pump'), v => { inp.pb = v; if (v) inp.zug = true; });
addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (mode === 'play') e.preventDefault(); }, { passive: false });
taste($('lp'), v => { inp.lb = v; if (v) inp.loop = true; }); $('weg').onpointerdown = e => { e.preventDefault(); strandWeg(); }; taste($('hop'), v => { inp.hb = v; }); $('bm').onclick = () => menu(); $('bc').onclick = () => { camN = (camN + 1) % 3; }; $('bs').onclick = () => { muted = !muted; $('sw').style.opacity = muted ? 0 : 1; snd.mute(muted); };

// ---------- Menü ----------
const records = () => { const b = best[cfg.sport] || {}, r = [b.kmh && `${b.kmh} km/h`, b.hoehe && `${String(b.hoehe).replace('.', ',')} m hoch`, b.welle && `${b.welle} s auf der Welle`, b.punkte && `${b.punkte} Punkte`].filter(Boolean); return r.length ? ` Deine Rekorde: ${r.join(', ')}.` : ''; };
const buch = { get alle() { return auswahl(); }, frei, slots, stand: () => spanne(xp()), get eigen() { return !!mein()[wahlK()]; }, get offen() { return !!mein().alles; }, wahl(ids) { mein()[wahlK()] = ids; if (!ids) delete mein()[wahlK()]; save(); }, oeffnen(v) { mein().alles = v; save(); } };
const wizard = createMenu({ buch, cfg, SPORTS, SPOTS, KITE, groessen, FOILWIND, records, loadSpot, spotFor, seen, apply() { setup(); save(); }, play: () => play(!matchMedia('(prefers-reduced-motion:reduce)').matches), chart: () => charts[spotKey] ||= chart(spotKey) });
function menu() { lvNeu = 0; if (helfer) helfer.R.g.visible = false; st.land = null; rec('punkte', score); save(); mode = 'menu'; flyEnd(); $('hud').hidden = true; $('menu').hidden = false; setup(); wizard.show('ende'); }
function play(flug) { fly = null; $('hud').classList.remove('fly'); mode = 'play'; icT = 7; snd.start(); lookOff = 0; $('menu').hidden = true; $('hud').hidden = false; setup(); strandAn(); say(sf() ? 'SUP-Foil' : S().n, river() ? 'Flusswelle' : `${SPOTS[spotKey].name}, ${cfg.wind} Knoten Wind${craft.kite ? `, ${cfg.kite === 'freeride' ? 'Kite' : bau().n}\u00a0${ksize()}\u00a0m²${kf() ? ', Foilboard' : direkt() ? ', Directional' : ''}` : ''}`, flug ? 4.5 : 2); $('pump').textContent = craft.kite ? 'S-Kurve' : 'Pumpen'; wbt.textContent = craft.kite ? 'Wenden' : cfg.sport === 'wing' ? 'Wende' : 'Tricks'; tmOpen = 0; $('hud').classList.toggle('sup', cfg.sport === 'sup'); stick.classList.toggle('flat', !!craft.kite); if (flug) { flyStart(); tip(phone ? 'Antippen überspringt den Flug' : 'Taste überspringt den Flug', FLY); } else hints(); }
function hints() { const m = !phone; if (P.ss) return tip(m ? 'Dein Helfer hält den Kite. Leertaste: Daumen hoch, dann lässt er los. Enter überspringt' : 'Dein Helfer hält den Kite. Tipp auf „Daumen hoch“, dann lässt er los', 9); tip(oceanSurf() ? (m ? 'W halten zum Paddeln, sobald die Welle von hinten kommt. A und D lenken' : 'Paddeln halten, wenn die Welle von hinten kommt') : river() ? 'Links und rechts lenken, vor der Kante bleiben' : cfg.sport === 'wing' ? (m ? 'E pumpt den Wing: halten, bis das Board aufs Foil steigt, dann nur kurze Züge' : 'Pumpen halten, bis das Board aufs Foil steigt. Danach nur kurze Züge: Zu viel Druck hebt das Foil aus') : sf() ? (m ? 'E halten: mit aller Kraft paddeln, bis das Foil trägt. Dann mit E ruhig weiterpumpen' : 'Vollgas halten, bis das Foil trägt. Dann ruhig weiterpumpen oder auf einer Welle gleiten') : cfg.sport === 'sup' ? (m ? 'W paddelt ruhig, E mit aller Kraft. Q öffnet die Tricks' : 'Paddeln halten, Vollgas zieht mit aller Kraft. Der Stick lenkt, „Tricks“ öffnet die Auswahl') : m ? 'A und D lenken, W gibt Zug. Leertaste halten und bei Grün loslassen springt, dazu ein Trick mit 1 bis 6' : 'Stick lenkt, nach oben gibt Zug. Sprung halten und bei Grün loslassen, dann den Trick unten antippen', 7); if (craft.kite) tip(kf() ? (m ? 'Mit Fahrt steigt das Board aufs Foil, E hilft mit S-Kurven. Wird es zu schnell, E loslassen. Leertaste halten und bei Grün loslassen springt' : 'Mit Fahrt steigt das Board aufs Foil, die S-Kurve hilft. Wird es zu schnell, lass sie los. Sprung halten und bei Grün loslassen') : m ? 'A und D lenken, den Kite fliegt das Spiel. Leertaste halten und bei Grün loslassen springt, dazu ein Trick mit 1 bis 6' : 'Sprung halten und bei Grün loslassen, dann den Trick unten antippen. S-Kurve bringt Power', 9); }

// ---------- Schleife ----------
let last = 0, slow = 0, frames = 0;
function advance(dt) {
  readKeys(); let r = dt; while (r > 1e-5) { const h = Math.min(r, 1 / 60); time += h; waves.tick(h); step(h); r -= h; } if (lid === null) lookOff = damp(lookOff, 0, 1.2, dt);
  if (mode === 'play' && buoy.visible) { bt += dt; const d = Math.hypot(P.x - buoy.position.x, P.z - buoy.position.z); if (d < 9) { nB++; const n = 100 + Math.max(0, Math.round(150 - bt * 3)); if (time - (P.lz ?? -9) < 1.7) { score += n; lernen(n); tip(`Boje ${nB}: +${n} Punkte`, 2); } /* gerade gelandet: die Trickmeldung bleibt stehen */ else add(n, `Boje ${nB}`, `${Math.round(bt)} s`); placeBuoy(); } }
}
function loop(t) { requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = clamp(raw, 0.001, 0.05); last = t; if (document.hidden || window.Intro?.ruht()) return; const dp = dt * tempo(dt); advance(dp); draw(dp); if (mode === 'play') hud(dt); sound(dt);
  if (raw < 0.5) { frames++; slow += raw; if (frames >= 90) { const a = slow / frames; if (a > 0.024 && !water.sparsam) water.spare(true); /* erst die Extras abschalten, dann die Auflösung senken */ else if (a > 0.024 && pr > 0.8) { pr = Math.max(0.8, pr * 0.85); R.setPixelRatio(pr); resize(); } frames = slow = 0; } } }
(window.Intro?.laden || (f => setTimeout(f, 30)))(() => { setup(); $('menu').hidden = false; wizard.show('sport'); const l = $('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 600);
  if (location.hash === '#test') { cfg.start = 'wasser'; cfg.sup = 'normal'; } /* die Tests starten im Wasser, nur der Teil strand nicht */ if (location.hash === '#test') window.T = { get gruen() { return Math.round((cfg.sport === 'kite' ? BAHN_KITE : BAHN) * 30); }, leinen: VD, strandWeg, foiler, TRICKS, best, slots, buch, set alle(v) { frei4all = v; }, lernen, get helfer() { return helfer; }, tempo, wende: turnTo, turnMenu, life, snd, sound, SPOTS, mapView, buoy, mates, scene, water, rider, get craft() { return craft; }, crash, launch: jump, choose, trickMenu, leftAir, tm, get doll() { return doll; }, advance, draw, hud, play, menu, setup, wizard, chart, records, cfg, inp, waves, keys, cam, R, get P() { return P; }, get fly() { return fly; }, flySkip, self, W, get st() { return st; }, get score() { return score; }, set look(v) { lookOff = v; }, set camN(v) { camN = v; }, get dead() { return dead; }, msg: () => $('msg').textContent }; else requestAnimationFrame(t => { last = t; loop(t); }); });
