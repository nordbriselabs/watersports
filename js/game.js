// Spielablauf, Fahrphysik, Kamera, Steuerung, Ton
import * as THREE from 'three';
import { Waves, SEA } from './waves.js';
import { Spray } from './spray.js';
import { Sky, Water, SPOTS, buildLand, landU, bake } from './world.js';
import { loadSpot, REAL, person, rauh } from './spots.js';
import { sichern } from './ohnenetz.js';
import { zeigeBlatt, zeigeText, schliesse, escape, aufgabenListe } from './blatt.js';
import { zeigeNeu } from './neu.js';
import { DAUER, BONUS, Fahrt, tagVon, rekord, merke, teiltext } from './tagesfahrt.js';
import { strandPlatz, leine, helferPose, TIEF } from './strand.js';
import { bahn as startBahn, beginn, fallzeit, tiefgang, zaeh } from './relaunch.js';
import { windfeld } from './wind.js';
import { bakeTrees } from './trees.js';
import { Life } from './life.js';
import { Meer } from './meer.js';
import { tuchStaerke } from './horizont.js';
import { Foiler, bahnen } from './foiler.js';
import { beruehrt, liegt, umwerfen, weiche } from './verkehr.js';
import { Sound } from './sound.js';
import { createMenu, toAng, toDeg } from './menu.js';
import { BARL, Rider, YM, buildCraft, mateKite, poseRider, stellBar } from './rider.js';
import { KITE } from './kites.js';
import { BoardBody, HULLS } from './board.js';
import { loadBody } from './body.js';
import { Ragdoll } from './ragdoll.js';
import { Foil, FLUEGEL } from './foil.js';
import { Automatik, STUFE } from './qualitaet.js';
import { Glanz } from './glanz.js';
import { anstroemung, dreher, finne, grossBoe, kiteBeiwert } from './aero.js';
import { H, Takt, Zwischen } from './takt.js';
import { TRICKS, TURNS, TURNS_D, TURNS_F, TURNS_W, TURNS_S, Tricks, rate, trick, stufe, spanne, STUFEN, LANDUNG } from './tricks.js';
import { zeichne } from './tasten.js';
import { fahrbar, kurve, lauf, mitte, richtung, tempo as rittTempo, TRIMM } from './wellenritt.js';
import { BAHN, BAHN_KITE, LAEUFE, WERT, gelbWert, hoeher, koennen, schwung, treffer, spannung, VERLAUF, zeiger, zone } from './skala.js';
import { G, clamp, damp, lerp, rr, sstep, wrap } from './mathe.js';
import { V } from './vektor.js';
import { FOILWIND, SPORTS } from './sportarten.js';
import { best, cfg, CHOICE, speichern } from './einstellungen.js';
import { inp, keys, kraftTaste, leseEingabe, loopTaste, loslassen, Stick, taste } from './eingabe.js';
import { beginneAnflug, fliege, FLY, kuerzeAnflug } from './anflug.js';
import { Karte } from './karte.js';
import { baueBoje } from './boje.js';
import { bauePfeil, zeigeAuf } from './pfeil.js';
import { baueRegen } from './regen.js';
import { dye } from './tuchfarbe.js';
const $ = i => document.getElementById(i);
const UP = V(0, 1, 0);

// ---------- Auswahl ----------
let halt = false, fahrt = null, eigen = null; // fahrt: laufende Tagesfahrt, eigen: die eigenen Einstellungen so lange
const save = () => speichern(eigen);

// ---------- Szene ----------
// Lädt das gewählte Revier nicht, etwa ohne Netz, geht es auf dem ersten weiter, das der Browser schon kennt
async function ersatz(fehler) { for (const k of Object.keys(REAL)) if (await loadSpot(k).then(() => true, () => false)) { cfg.spot = k; return; } throw fehler; }
await Promise.all([loadBody(), ...(location.hash === '#test' ? Object.keys(REAL) : [cfg.spot]).map(k => loadSpot(k).catch(ersatz))]);
const R = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.CustomToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = matchMedia('(pointer:coarse)').matches; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.25, 9000), waves = new Waves(), sky = new Sky(R, scene), water = new Water(scene, sky, waves, phone ? 240 : 480, phone ? 256 : 512);
bakeTrees(R); const life = new Life(scene); const pivot = new THREE.Group(), craftG = new THREE.Group(); pivot.add(craftG); scene.add(pivot); const rider = new Rider();
const resize = () => { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', () => { resize(); if (halt) draw(1e-3); /* angehalten zeichnet sonst niemand nach */ }); resize();
// Gischt (js/spray.js)
const spray = new Spray(R, sky), puff = (...a) => spray.puff(...a); scene.add(spray);
// Tiere im Meer (js/meer.js)
const meer = new Meer(scene, (x, y, z, vx, vy, vz, s, l, nebel) => (nebel ? spray.nebel(x, y, z, vx, vy, vz, s, l, 0.42) : puff(x, y, z, vx, vy, vz, s, l)), (x, z, r) => water.spawn(x, z, rr(0.8), rr(0.8), r, 0.9, 3));
const TIER = { suedkaper: 'Da bläst er: ein Südkaper! Halte Abstand', buckelwal: 'Ein Buckelwal! Gleich springt er vielleicht', hai: 'Hai! Die Finne kreist um dich, bleib auf dem Board', delfin: 'Delfine! Sie reiten neben dir mit', robbe: 'Eine Robbe schaut dir nach', seehund: 'Seehunde auf der Sandbank! Halte Abstand, sonst flüchten sie ins Wasser' };
// Qualitätsstufe (js/qualitaet.js): die gewählte oder die der Automatik
const auto = new Automatik(phone), glanz = new Glanz(); let bildStufe = null; const grafik = () => STUFE[cfg.grafik] ? cfg.grafik : auto.stufe;
function qualitaet() {
  const n = grafik(), q = STUFE[n]; R.setPixelRatio(Math.max(0.6, Math.min(devicePixelRatio || 1, q.aufl) * (STUFE[cfg.grafik] ? 1 : auto.teil))); resize(); if (n === bildStufe) return; bildStufe = n;
  water.fein(q.netz, q.schaum, q.ringe); water.spare(!q.spiegel); water.schlicht(!!q.schlicht); water.u.uFe.value = q.fern ? 1 : 0; spray.menge(q.gischt); if (!q.glanz) glanz.weg();
  const s = sky.sun.shadow; if (s.mapSize.x !== q.schatten) { s.mapSize.set(q.schatten, q.schatten); s.map?.dispose(); s.map = null; }
}
qualitaet();
// Leinen und Boje
const LS = 28, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LS * 6 * 6), 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x20303a, transparent: true, opacity: 0.75 })); lines.frustumCulled = false; scene.add(lines);
const buoy = baueBoje(); scene.add(buoy);

// ---------- Zustand ----------
// Andere Kiter auf dem Wasser: fahren halbwinds hin und her, springen ab und zu
let inBucht = false; const mates = [], foiler = new Foiler(scene); function crew() {
  mates.forEach(m => scene.remove(m.g, m.k, m.l)); mates.length = 0; vf.f = null; vf.kennt = {}; foiler.setzen([], 0, wdir, wms); const D = SPOTS[spotKey]; const b = Math.atan2(wdir.x, wdir.z) + Math.PI / 2; if (D.foiler) foiler.setzen(bahnen(D.foiler, b, wdir, (x, z, a) => free(x, z, a, 1.3), (x, z) => waves.ground(x, z) < -1.3 && !D.tabu(x, z)), b, wdir, wms); const alle = phone ? Math.min(D.kiter ?? 5, 11) : D.kiter ?? 5, innen = D.bucht ? Math.round(alle * D.bucht.kiter / D.kiter) : 0;
  for (const [sx, sz, max] of [[...seaward(...D.start, 1.1), alle - innen], ...(innen ? [[...D.bucht.platz, alle]] : [])]) for (let i = 0; i < Math.max(9, max * 2) && mates.length < max; i++) { const o = (i % 2 ? 1 : -1) * (32 + i * 17), al = (i * 97 % 190) - 95, x = sx + Math.sin(b) * al + Math.sin(b + Math.PI / 2) * o, z = sz + Math.cos(b) * al + Math.cos(b + Math.PI / 2) * o, A = Math.min(130, free(x, z, b, 0.5), free(x, z, b + Math.PI, 0.5)) - 12; if (A < 40) continue;
    const g = new THREE.Group(), p = person(mates.length * 2 + 1, true), bd = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 1.38), new THREE.MeshStandardMaterial({ color: [0xf0b429, 0xe2572b, 0x57a05a, 0xe8e6e0, 0x1f7fb5][mates.length % 5], roughness: 0.4 })); const profi = !!D.profis && mates.length % 5 < 2 && mates.filter(m => m.profi).length < D.profis; bd.userData.float = profi; /* das Board bleibt lose, er nimmt es im Sprung ab */ p.add(bd); bake(p); g.add(p); const kind = ['wave', 'freeride', 'c', 'matte'][mates.length % 4], src = (crew.k ||= {})[kind] ||= mateKite(kind), k = src.g.clone(true); const l = new THREE.LineSegments(new THREE.BufferGeometry(), lines.material); l.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); l.frustumCulled = false; k.traverse(q => { if (q.isMesh && q.material.map) { q.material = q.material.clone(); q.material.map = q.material.emissiveMap = dye(q.material.map, mates.length); } }); scene.add(g, k, l); mates.push({ g, p, k, l, x, z, b, A, s: rr(0.8) * A, d: i % 2 ? 1 : -1, v: 6 + Math.random() * 3 * wms / 9, sg: 1, j: 4 + Math.random() * 14, y: 0, vy: 0, ox: 0, oz: 0, fa: 1, ks: 1, kk: V(), tip: src.tip, profi, bd, lee: 0 }); if (profi) mates.at(-1).v += 2.5; }
}
// Big Air der Profis: Höhe je Windstärke in m. Dazu ein Trick, solange er fliegt: Kiteloop (megaloop), Rolle, Doppelrolle oder Board abnehmen. q: wie weit der Sprung ist, 0 bis 1
const PROFI = { 12: 7, 18: 15, 25: 23, 33: 30 }, FALL = 5.2; let gestaunt = 0;
function profiSprung(m) { const h = PROFI[cfg.wind] * (0.6 + 0.4 * Math.random()); m.vy = Math.sqrt(2 * FALL * h); m.sp = { t: 0, T: 2 * m.vy / FALL, h, art: cfg.wind < 18 ? 'rolle' : ['loop', 'loop', 'doppel', 'board', 'rolle'][Math.floor(Math.random() * 5)], s: Math.random() < 0.5 ? -1 : 1 }; if (Math.hypot(m.g.position.x - P.x, m.g.position.z - P.z) < 170) splash(m.g.position.x, m.g.position.y, m.g.position.z, 14, 4); }
function profiLandung(m) { const g = m.g.position, d = Math.hypot(g.x - P.x, g.z - P.z), s = m.sp; m.sp = null; if (d < 170) splash(g.x, g.y, g.z, 26, 4.5); if (s.h > 10 && d < 260) { life.cheer(); if (d < 150 && tipT < 0 && time - gestaunt > 25 && mode === 'play' && !P.air) { gestaunt = time; tip(`${{ loop: 'Megaloop', doppel: 'Doppelrolle', board: 'Board-off', rolle: 'Rolle' }[s.art]} vom Profi: ${Math.round(s.h)} m hoch`, 3); } } }
const alleAnderen = () => [...mates, ...foiler.dabei], artVon = f => mates.includes(f) ? 'Kiter' : f.art === 'wind' ? 'Windsurfer' : 'Wingfoiler';
// 45-Grad-Regel: Passieren sich zwei Kiter, fliegt der in Luv den Kite hoch und der in Lee tief. Liefert 1, wenn der Spieler in Luv ist, -1 in Lee und 0, wenn die beiden sich nicht nahe kommen
const passiert = m => { const dx = m.g.position.x - P.x, dz = m.g.position.z - P.z, lee = dx * wdir.x + dz * wdir.z, q = dx * wdir.z - dz * wdir.x, vq = (m.vx - P.vx) * wdir.z - (m.vz - P.vz) * wdir.x; return Math.abs(lee) < LINE + 4 && Math.abs(q) < 12 + 1.5 * Math.max(0, -vq * Math.sign(q)) ? Math.sign(lee) : 0; };
function sail(dt) {
  const regeln = mode === 'play' && !fly && !P.ss && !(dead > 0) && (!P.air || P.hop) && P.u > 4 && st.t > 3; /* Vorfahrt gilt nur in Fahrt, ab 14 km/h. Wer springt, wartet oder gerade anfährt, dem weichen alle aus */ let vk = 0, vd = 1e9;
  foiler.step(dt, P, (x, z) => waves.height(x, z), (x, z, h) => water.spawn(x, z, 0, 0, 0.18, 0.5, h > 0.6 ? 1.1 : 1.8), (x, z) => waves.ground(x, z) < -1.1, regeln);
  for (const m of mates) {
    const um = liegt(m, dt), kipp = m.kipp; m.fa = damp(m.fa, um ? 0 : 1, um ? 3 : 0.7, dt); if (!um) m.sg = damp(m.sg, m.d, 1.6, dt); const v = m.v * m.sg * m.fa, sb = Math.sin(m.b), cb = Math.cos(m.b); /* fa: wie viel Fahrt er nach einem Sturz wieder hat */
    m.s += v * dt; if (Math.abs(m.s) > m.A) m.d = -Math.sign(m.s); m.j -= dt; if (m.j < 0) { m.j = (m.profi ? 6 : 9) + Math.random() * (m.profi ? 9 : 16); if (m.profi) { if (m.fa > 0.95 && Math.abs(m.sg) > 0.9 && Math.abs(m.s) < m.A * 0.75) profiSprung(m); else m.j = 1; } else if (m.fa > 0.95 && Math.abs(m.sg) > 0.9 && Math.abs(m.s) < m.A * 0.5) m.vy = 4 + Math.random() * 3; } if (m.vy || m.y > 0) { m.y += m.vy * dt; m.vy -= 5.2 * dt; if (m.sp) { m.sp.t += dt; m.lee += 4.5 * dt; } if (m.y <= 0) { m.y = m.vy = 0; if (m.sp) profiLandung(m); } } else if (m.lee > 0) m.lee = Math.max(0, m.lee - 2.6 * dt); /* nach dem Sprung läuft er die verlorene Höhe wieder auf */ const lx = wdir.x * m.lee, lz = wdir.z * m.lee;
    if (dt) weiche(m, dt, m.x + lx + sb * m.s + m.ox, m.z + lz + cb * m.s + m.oz, sb * v, cb * v, P, (x, z) => waves.ground(x, z) < -0.5, um || m.y > 0, regeln ? wdir : null); m.vx = sb * v + (m.wx || 0); m.vz = cb * v + (m.wz || 0);
    const x = m.x + lx + sb * m.s + m.ox, z = m.z + lz + cb * m.s + m.oz, y = waves.height(x, z) + 0.06 + m.y, a0 = m.b + (m.sg < 0 ? Math.PI : 0), a = a0 + Math.atan2((m.wx || 0) * Math.cos(a0) - (m.wz || 0) * Math.sin(a0), Math.max(Math.abs(v), 3)) * (1 - kipp), g = m.g, k = m.kk; /* beim Ausweichen zeigt das Board dorthin, wohin er fährt */
    const pa = regeln && craft.kite && !um ? passiert(m) : 0, pd = pa ? Math.hypot(x - P.x, z - P.z) : 1e9; if (pd < vd) { vd = pd; vk = pa; } m.vk = damp(m.vk || 0, pa < 0 ? 1 : 0, 2.5, dt);
    if (um) kH.copy(wdir).setY(0.08).normalize(); else kH.set(sb * m.sg * 0.6 + wdir.x * 0.34, m.y > 0 ? 1 : 0.62 + 0.5 * m.vk, cb * m.sg * 0.6 + wdir.z * 0.34).normalize(); const sp = m.sp, q0 = sp ? clamp(sp.t / sp.T, 0, 1) : 0, lo = sp?.art === 'loop' ? sstep(0.2, 0.62, q0) : 0; if (lo > 0 && lo < 1) { const w = lo * Math.PI * 2, r = 0.95 * Math.sin(Math.PI * Math.min(1, lo * 1.6 + 0.15)) ; kH.set(wdir.x * (0.35 + 0.5 * r), Math.cos(w) * 0.75 + 0.25, wdir.z * (0.35 + 0.5 * r)); kH.x += sb * sp.s * Math.sin(w) * 0.9; kH.z += cb * sp.s * Math.sin(w) * 0.9; kH.normalize(); } if (!k.y) k.copy(kH); k.lerp(kH, 1 - Math.exp(-dt * (lo > 0 && lo < 1 ? 9 : lerp(1.3, 5, m.fa)))).normalize(); /* nach dem Sturz sinkt sein Kite nach Lee aufs Wasser und startet von dort neu */
    g.position.set(x, y, z); g.rotation.set(0, a, 0); const side = Math.sign(Math.sin(a) * wdir.z - Math.cos(a) * wdir.x) || 1; m.p.rotation.set(0, side > 0 ? 0 : Math.PI, lerp((m.y > 0 ? 0.1 : 0.55) * Math.abs(m.sg) * m.fa, -m.ks * (side > 0 ? 1 : -1) * 1.45, kipp)); m.p.position.y = 0.05 - 0.1 * kipp; if (m.profi) { const dr = sp ? sstep(0.12, 0.72, q0) * { rolle: 1, doppel: 2, loop: 1, board: 0 }[sp.art] : 0, ab = sp?.art === 'board' ? sstep(0.15, 0.3, q0) * (1 - sstep(0.66, 0.82, q0)) : 0; if (dr) { m.p.rotation.z += sp.s * dr * Math.PI * 2; m.p.position.y += 0.9 * (1 - Math.cos(dr * Math.PI * 2)); } /* um die Hüfte, nicht um die Füße */ m.bd.position.set(0.5 * ab, 1.5 * ab, 0.25 * ab); m.bd.rotation.set(0, 0, ab * 1.45); }
    const c = m.k; c.position.set(x + k.x * LINE, y + 1.2 + k.y * LINE, z + k.z * LINE); kC.set(-wdir.x, 0.5, -wdir.z).addScaledVector(k, -kC.dot(k)).normalize(); kE.crossVectors(k, kC).normalize(); M.makeBasis(kE, k, kC); c.quaternion.setFromRotationMatrix(M); c.scale.setScalar(0.8); if (Math.abs(m.sg * m.fa) > 0.6 && !m.y && Math.random() < dt * 9 && Math.hypot(x - P.x, z - P.z) < 28) water.spawn(x, z, 0, 0, 0.3, 0.7, 1.4);
    const q = m.l.geometry.attributes.position, yb = y + lerp(1.15, 0.25, kipp); c.updateMatrixWorld(); [-1, 1].forEach((s, i) => { kb.set(m.tip[0] * s, m.tip[1], m.tip[2]).applyMatrix4(c.matrixWorld); q.setXYZ(i * 2, x + k.x * 0.5, yb + k.y * 0.5, z + k.z * 0.5); q.setXYZ(i * 2 + 1, kb.x, kb.y, kb.z); }); q.needsUpdate = true;
  }
  P.vk = damp(P.vk || 0, vk, 2.5, dt); vorfahrtSagen();
  for (const f of alleAnderen()) { // Zusammenstoß: nur in Fahrt, nicht gleich nach dem Start und nicht mit einem, der eben erst gestürzt ist
    const g = f.g.position, nah = beruehrt(f, g.x, g.y, g.z, P); if (nah && mode === 'play' && !fly && !(dead > 0) && !P.ss && st.t > 3 && P.u > 2 && !f.ruhe && Math.hypot(P.vx - f.vx, P.vz - f.vz) > 1.5) P.stoss = f; }
}
// Muss der Spieler ausweichen, sagt das Spiel wem und warum. Ein gelber Pfeil zeigt auf ihn, vom Bildrand aus, wenn er nicht zu sehen ist. Hat der Spieler Vorfahrt, erfährt er das je Regel einmal pro Fahrt
const pfeil = bauePfeil(); scene.add(pfeil);
const vf = { f: null, text: '', nah: 99, kennt: {} }, WARUM = { bug: 'hat den Wind von rechts', luv: 'fährt in Lee' }, DARUM = { bug: 'Wind von rechts', luv: 'Du fährst in Lee', hol: 'Er überholt dich' };
function vorfahrtSagen() {
  let f = null, ich = null; for (const o of alleAnderen()) if (o.rolle) { if (o.rolle.ich) { if (o.rolle.regel && !vf.kennt[o.rolle.regel]) ich = o; } else if (!f || o.rolle.t < f.rolle.t) f = o; }
  if (f) { if (vf.f !== f) { const wo = ['links', 'voraus', 'rechts'][zeigeAuf(pfeil, f.g.position, cam) + 1], r = f.rolle.regel; vf.text = `Ausweichen! ${r === 'hol' ? `Du überholst den ${artVon(f)} ${wo}` : `${artVon(f)} ${wo} ${WARUM[r]}`}`; if (!P.wv) tip(vf.text, 2.5); /* auf der Welle reicht der Pfeil */ vf.nah = 99; } vf.nah = Math.min(vf.nah, Math.hypot(f.g.position.x - P.x, f.g.position.z - P.z)); }
  else if (vf.f) { if (vf.nah < 4 && !P.air && !(dead > 0)) tip(`Das war knapp. Der ${artVon(vf.f)} hatte Vorfahrt`, 3); else if ($('tip').textContent === vf.text) tipT = Math.min(tipT, 0.4); } /* vorbei */ else if (ich && tipT < 0) { const r = ich.rolle.regel; vf.kennt[r] = true; tip(`Du hast Vorfahrt: ${DARUM[r]}. Halte Kurs`, 3); }
  vf.f = f; pfeil.visible = !!f; if (f) zeigeAuf(pfeil, f.g.position, cam);
}
const abseits = (x, z) => { for (const f of alleAnderen()) if (f.um > 0) { const g = f.g.position, a = x - g.x - wdir.x * 2, b = z - g.z - wdir.z * 2, l = Math.hypot(a, b) || 1; if (Math.hypot(x - g.x, z - g.z) < 5) return [g.x + a / l * 5, g.z + b / l * 5]; } return [x, z]; }; // Neustart nicht auf dem, der noch im Wasser liegt, und eher in Luv, denn nach Lee liegt sein Kite oder Wing
// Beide stürzen: Der Spieler fliegt übers Board nach vorn, der andere kippt vom Brett und fährt nach ein paar Sekunden weiter
function zusammenstoss(f) {
  const vx = P.vx, vz = P.vz, g = f.g.position; umwerfen(f, vx - f.vx, vz - f.vz, f.g.rotation.y); splash(g.x, g.y, g.z, 40, 4); let bx = vx * 0.65 + f.vx * 0.25, bz = vz * 0.65 + f.vz * 0.25; const k = Math.max(1, 2.5 / Math.max(0.01, Math.hypot(bx, bz)));
  if (P.air) { P.vx = bx; P.vz = bz; } else { P.bre = 1; P.bv = [bx * k, bz * k]; } crash('Zusammenstoß'); const r = f.rolle; f.rolle = null; tip(!r || !r.regel ? `Das war ein ${artVon(f)}. In letzter Sekunde kann keiner mehr ausweichen` : r.ich ? 'Du hattest Vorfahrt. Halte dann Kurs, damit der andere ausweichen kann' : `Der ${artVon(f)} hatte Vorfahrt: ${{ bug: 'Wind von rechts geht vor', luv: 'Lee geht vor Luv', hol: 'Wer überholt, weicht aus' }[r.regel]}`, 4);
}
const felder = {}, wK = {}; // Windfeld für Spot und Richtung
const lands = {}; // einmal gebaute Reviere behalten
let needRef = true, rig = 1, mode = 'menu', craft, land, landKey, P, st, W = V(), wdir = V(1), wms = 9, spotKey, camYaw = 0, camPos = V(), camLook = V(), camN = 0, lookOff = 0, shake = 0, score = 0, hold = 0, dead = 0, msgT = 0, tipT = 0, bt = 0, nB = 0, fly = null, doll = null, bd = null, busy = false, time = 0;
const S = () => SPORTS[cfg.sport];

let see = [1, 0]; // Rauheit und Schaumkronen des Wassers bei ruhigem Wetter
// Regen: k von 0 bis 1. Fäden in der Luft, Ringe auf dem Wasser, Rauschen im Ton
const regnet = k => { rain.visible = k > 0.02; rain.material.uniforms.k.value = k; water.u.uRg.value = k; };
// Wechselhaftes Wetter je Bild: Dunst, Regen und der Seegang im Kleinen folgen dem Himmel. Die Front raut das Wasser auf und wirft mehr Schaumkronen, im Loch dahinter wird es glatter
const wetterBild = () => { const L = sky.L, w = L.w, u = water.u, k = w.wind; u.uFog.value = L.fog; u.uRough.value = see[0] * (0.25 + 0.75 * k * k); u.uCap.value = clamp(see[1] * k * k + (see[1] > 0 ? 0.25 * w.front : 0), 0, 1); regnet(w.regen); };
const wasserlicht = () => { const L = sky.L, u = water.u, k = u.uAmb.value = L.amb || 1; u.uShadow.value = L === sky.lauf ? 0.4 + 0.6 * sstep(0.5, 2.5, L.si) : L.si < 2 ? 0.4 : 1; spray.farbe(k * 0.85); }; // Helligkeit von Wasser und Gischt zum Himmel
function setup() {
  spotKey = cfg.spot; const D = SPOTS[spotKey], w = D.water, u = water.u, wa = cfg.dir == null ? D.wind : toAng(cfg.dir) - (D.dreh || 0);
  if (landKey !== spotKey) { if (land) scene.remove(land); land = lands[spotKey] ||= buildLand(spotKey); landKey = spotKey; scene.add(land); }
  wms = cfg.wind * 0.5144; rig = cfg.wind < 18 ? 18 / cfg.wind : Math.min(1, (27 / cfg.wind) ** 1.7); /* bei Sturm kleineres Material, bei wenig Wind größeres: mit 12 Knoten das Anderthalbfache an Segel und Wing */ wdir.set(Math.cos(wa), 0, Math.sin(wa)); const f = wms / 9.3;
  waves.setSea(SEA[spotKey][cfg.wind], wa, 1, cfg.wind, D.quer);
  if (D.welle) { const S = D.welle; waves.setSwell({ H: S.H[cfg.wind], c: S.c, L: S.L, bz: S.bz, vp: 9, wf: S.wf + f, wb: S.wb + 2 * f, mode: 1, wild: 0.35, set: 1 }); }
  else if (D.wave) waves.setSwell({ H: D.wave * { 12: 0.6, 18: 1.2, 25: 1.9, 33: 2.6 }[cfg.wind], c: 6.5, L: 62, bz: -105, vp: 9, wf: 4.4 + f, wb: 8 + 2 * f, mode: 1 });
    else waves.setSwell({ H: 0, c: 1, L: 100, bz: 0, vp: 0, wf: 3, wb: 6, mode: 0 });
  sky.set(cfg.light, clamp((cfg.wind - 18) / 15, 0, 1), SPOTS[spotKey].sonne); const L = sky.L; u.uDeep.value.setRGB(...grey(w.deep, 0.14, 1.45)); u.uShal.value.setRGB(...grey(w.shal, 0.22, 1)); u.uSand.value.setRGB(...w.sand); waves.setGround(land.userData.map, land.userData.tex); { const Hs = waves.u.uHs.value; waves.u.uSh.value.set(0.05 + 0.24 * Math.min(Hs, 1.5), D.calm ? 2.2 : 1.0, 12, 0); landU.uSw.value = waves.u.uSh.value.x * 0.65; } u.uWind.value.set(wdir.x, wdir.z); u.uRuh.value = D.ruhe ? 1 : 0; u.uRough.value = { 12: 0.42, 18: 0.78, 25: 1.02, 33: 1.2 }[cfg.wind] * (D.calm ? 0.85 : 1); u.uFog.value = L.fog || 0.00028; u.uCap.value = { 12: 0, 18: 0.52, 25: 0.85, 33: 1 }[cfg.wind] * (D.calm ? 0.75 : 1); wx = sky.wx && L === sky.lauf ? L.w : null; see = [u.uRough.value, u.uCap.value]; regnet(cfg.light === 'regen' ? 1 : wx ? wx.regen : 0);
  { const k = `${spotKey} ${wa.toFixed(3)}`; if (!felder[k]) { for (const o in felder) { felder[o]?.tex?.dispose(); delete felder[o]; } felder[k] = windfeld(rauh(spotKey), D.lim, wdir.x, wdir.z, D.see, D.ruhe); } waves.setField(felder[k]); }
  waves.setWind(wdir.x, wdir.z, wms, { 12: 0.7, 18: 0.85, 25: 1, 33: 1 }[cfg.wind]); wasserlicht();
  if (craft) { craftG.remove(craft.g); if (craft.kite) scene.remove(craft.kite.g); } if (cfg.wind !== FOILWIND && cfg.board === 'foil') cfg.board = 'twintip'; craft = buildCraft(cfg.sport, { kite: cfg.kite, board: cfg.board, A: ksize(), gr: rig }); craftG.add(craft.g, rider.g); if (craft.kite) scene.add(craft.kite.g); lines.visible = !!craft.kite; rider.first = true;
  needRef = true; score = 0; nB = 0; water.parts = []; water.wake.fill(0); water.foam.clear(); respawn(true); crew(); life.place(spotKey, SPOTS[spotKey], (x, z) => waves.ground(x, z), cfg.wind, cfg.light); meer.setzen(D.tiere, (x, z) => -waves.ground(x, z), D.baenke); inBucht = false;
  { const weit = D.horizont ? 34000 : 9000; if (cam.far !== weit) { cam.far = weit; cam.updateProjectionMatrix(); } fernweh = D.horizont ? tuchStaerke(toDeg(wa + (D.dreh || 0)), cfg.wind, cfg.light) : 0; }
}
let fernweh = 0; // wie dick das Tafeltuch auf dem Tafelberg liegt
// Farbe entsättigen und abdunkeln: echtes Wasser ist trüber als Badeschaum
function grey(c, k, f) { const l = 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]; return c.map(v => (v + (l - v) * k) * f); }
function respawn(first) {
  $('fade').style.opacity = 0; // sonst bleibt es dunkel, wenn ein Sturz mittendrin endet, etwa weil die Zeit der Tagesfahrt um ist
  const b = Math.atan2(wdir.x, wdir.z); let x = 0, z = 0, yaw = 0, u = 0;
  { const D = SPOTS[spotKey], n = tief() + 0.6; [x, z] = first ? D.start : [P.x, P.z]; [x, z] = seaward(x, z, n); if (first) [x, z] = imWind(x, z, n); if (first && fahrt) [x, z] = nachLuv(x, z, n); yaw = b + Math.PI / 2; const l = free(x, z, yaw, n), r = free(x, z, yaw + Math.PI, n), v = first && D.view, side = v && Math.sin(yaw) * (v[0] - x) + Math.cos(yaw) * (v[1] - z) > 0; if (v && (side ? l : r) > 260 ? !side : r > l) yaw += Math.PI; }
  P = { x, y: waves.height(x, z), z, vx: Math.sin(yaw) * 2, vy: 0, vz: Math.cos(yaw) * 2, yaw, yr: 0, bank: 0, pit: 0, rol: 0, air: 0, h: 0, want: null, foil: 0, py: 0, svy: 0, u: 2, maxh: 0, sx: 0, sz: 0, load: 0, kv: 0, kt: 0.6, loops: 0, prs: 0, pr: 0, rr: 0, edge: 0.6, sink: 0, lean: 0, lift: 0, pull: 0, lt: 0, lq: false, after: 0, pulled: true, hz: 0, hl: 0, pw: 1, tk: null, jibe: 0, jt: 0, rec: 1 };
  st = { sport: cfg.sport, side: 1, hike: 0.3, crouch: 0, turn: 0, t: 0, boom: 0.5, lineDir: V(-0.5, 0.7, 0.4).normalize(), kd: V(wdir.x * 0.25, 1, wdir.z * 0.25).normalize(), le: V(-wdir.x, 0.3, -wdir.z).normalize(), steer: 0, sheet: 0.5, slack: 0 };
  if (craft.kite) { P.B = new BoardBody(HULLS[liste()]); P.B.reset(P.y); const c = Math.sin(yaw) * -wdir.z + Math.cos(yaw) * wdir.x; P.K = newKite(Math.sign(c) || 1); kiteStart(P.K, P.K.ks * 0.1); if (first) { P.vx *= 2; P.vz *= 2; } st.kd.copy(P.K.k); } else { if (cfg.sport === 'wing') { P.vx *= 0.4; P.vz *= 0.4; } P.B = new BoardBody(HULLS[cfg.sport]); P.B.reset(P.y); P.gr = 1; P.fw = P.y; }
  calm(); doll = null; craftG.add(rider.g); if (craft.bar) craft.bar.visible = true; rider.first = true; dead = 0; hold = 0; camYaw = yaw; if (first) { camPos.set(0, 0, 0); placeBuoy(); } camPos.set(P.x - Math.sin(yaw) * 7, P.y + 3, P.z - Math.cos(yaw) * 7); camLook.set(P.x, P.y + 1, P.z);
}
// Ufer: Tiefgang des Materials, Weg ins tiefere Wasser, Höhe von Wasser oder Sand
const kf = () => cfg.sport === 'kite' && cfg.board === 'foil', hf = () => !!S().foil || kf(), tief = () => DRAFT[cfg.sport]; /* kf: Kite mit Foil, hf: irgendein Foil am Board */
const DRAFT = { wind: 0.36, get kite() { return kf() ? 0.95 : direkt() ? 0.14 : 0.05; }, wing: 0.95 }, top = (x, z) => Math.max(waves.height(x, z), waves.ground(x, z) + 0.02);
const slopeAt = (x, z, e = 6) => { const gx = waves.ground(x + e, z) - waves.ground(x - e, z), gz = waves.ground(x, z + e) - waves.ground(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
const free = (x, z, a, n) => { let d = 0; while (d < 700 && waves.ground(x + Math.sin(a) * d, z + Math.cos(a) * d) < -n && waves.wind(x + Math.sin(a) * d, z + Math.cos(a) * d, wK).lo > 0.6) d += 20; return d; }; // freie Strecke in Richtung a, Windlöcher beenden sie
function seaward(x, z, need) { for (let i = 0; i < 160 && waves.ground(x, z) > -need; i++) { let [a, b] = slopeAt(x, z, 6 + i); if (!a && !b) { const c = SPOTS[spotKey].start, l = Math.hypot(c[0] - x, c[1] - z) || 1; a = (x - c[0]) / l; b = (z - c[1]) / l; } x -= a * 3; z -= b * 3; } return [x, z]; }
// Vom Ufer wieder ins Wasser: Material ins knietiefe Wasser tragen und quer zum Wind neu starten
function wade() { if (busy) return; busy = true; $('fade').style.opacity = 1; const x = P.x, z = P.z; setTimeout(() => { const [a, b] = offTower(...seaward(x, z, tief() + 0.55)); respawn(false); put(a, b, true); if (craft.kite) wasserstart(); busy = false; $('fade').style.opacity = 0; }, 300); }
// Neustart nie im kleinen Becken am Kirchturm, dort säße man hinter dem Damm fest, sondern draußen am Start
const offTower = (x, z) => { const D = SPOTS[spotKey], b = D.becken; return b && x > b[0] && x < b[1] && z > b[2] && z < b[3] ? D.start : [x, z]; };
// Liegt der Start bei dieser Windrichtung im Windloch, geht es am nächsten Platz los, an dem es weht
function imWind(x, z, n) {
  if (!waves.F || waves.wind(x, z, wK).lo > 0.85) return [x, z]; let b = [x, z], v = wK.lo; const L = SPOTS[spotKey].lim;
  for (let r = 40; r <= 600; r += 40) { for (let i = 0; i < 20; i++) { const a = x + Math.cos(i * 0.314) * r, c = z + Math.sin(i * 0.314) * r; if (a < L[0] + 120 || a > L[1] - 120 || c < L[2] + 120 || c > L[3] - 120 || waves.ground(a, c) > -n) continue; let ok = true; for (let k = 30; k < r && ok; k += 30) ok = waves.ground(x + (a - x) * k / r, z + (c - z) * k / r) < -0.3; /* nur übers Wasser, nicht in den Nachbarsee */ const w = ok ? waves.wind(a, c, wK).lo : 0; if (w > v) { v = w; b = [a, c]; } } if (v > 0.88) break; }
  return b;
}
function put(x, z, away) {
  P.x = x; P.z = z; if (away) { const [a, b] = slopeAt(x, z, 14), w = Math.atan2(wdir.x, wdir.z); P.yaw = [1, -1].map(s => w + s * 1.6).sort((p, q) => Math.sin(p) * a + Math.cos(p) * b - Math.sin(q) * a - Math.cos(q) * b)[0]; }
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
// Die Tagesfahrt startet so weit in Luv, wie freies Wasser liegt. Der Kurs driftet nach Lee und braucht dort Platz
function nachLuv(x, z, n) { const a = Math.atan2(-wdir.x, -wdir.z), L = SPOTS[spotKey].lim; let d = Math.min(free(x, z, a, n) - 60, 400); for (; d > 0; d -= 20) { const p = x + Math.sin(a) * d, q = z + Math.cos(a) * d; if (p > L[0] + 160 && p < L[1] - 160 && q > L[2] + 160 && q < L[3] - 160 && waves.wind(p, q, wK).lo > 0.85 && Math.max(free(p, q, a + 1.6, n), free(p, q, a - 1.6, n)) > 240) return [p, q]; } return [x, z]; }
// Bojenkurs der Tagesfahrt: für alle gleich. Er hängt nur am Tag und an der letzten Boje, nicht daran, wo der Fahrer gerade ist. Die Schläge gehen abwechselnd nach links und rechts, leicht nach Lee, damit niemand kreuzen muss
function kurs() {
  const D = SPOTS[spotKey], w = fahrt.wurf, base = Math.atan2(wdir.x, wdir.z), [x0, z0, k0, s0] = fahrt.von ||= [P.x, P.z, P.yaw, Math.sign(Math.sin(P.yaw - base)) || 1], [a0, a1, b0, b1] = D.lim, m = 60, s = s0 * (fahrt.bojen % 2 ? -1 : 1);
  for (let i = 0; i < 240; i++) {
    const v = i < 60 ? [0.05, 0.2] : i < 120 ? [-0.05, 0.5] : [-0.35, 1.2], a = base + s * (i < 180 ? 1 : -1) * (Math.PI / 2 - v[0] - w() * v[1]), d = (110 + w() * 50) * (i < 120 ? 1 : 0.75), x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
    if (D.h(x, z) < -tief() - 0.4 && x > a0 + m && x < a1 - m && z > b0 + m && z < b1 - m && free(x0, z0, a, tief() + 0.2) >= d) { fahrt.von = [x, z, k0, s0]; return buoy.position.set(x, 0, z); }
  }
}
function placeBuoy() {
  if (fahrt) { buoy.visible = true; kurs(); bt = 0; return; }
  buoy.visible = mode === 'play'; const h = SPOTS[spotKey].h.bind(SPOTS[spotKey]), base = Math.atan2(wdir.x, wdir.z);
  for (let i = 0; i < 60; i++) { const s = (nB + i) % 2 ? 1 : -1, a = base + s * (Math.PI / 2 + rr(0.32)), d = 130 + Math.random() * 90, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; const [a0, a1, b0, b1] = SPOTS[spotKey].lim, m = 60; if (h(x, z) < -tief() - 0.4 && x > a0 + m && x < a1 - m && z > b0 + m && z < b1 - m && free(P.x, P.z, a, tief() + 0.2) >= Math.min(d, 680)) { buoy.position.set(x, 0, z); break; } } bt = 0;
}
const reset = (t, s) => { if (busy) return; busy = true; $('fade').style.opacity = 1; setTimeout(() => { respawn(false); busy = false; $('fade').style.opacity = 0; if (t) say(t, s); }, 300); };
function say(t, s = '', d = 1.7) { if (mode !== 'play') return; const m = $('msg'); m.textContent = t; if (s) { const e = document.createElement('small'); e.textContent = s; m.append(e); } m.style.opacity = 1; msgT = d; }
function tip(t, d = 5) { if (mode !== 'play') return; $('tip').textContent = t; $('tip').style.opacity = 1; tipT = d; }
const add = (n, t, s) => { score += n; lernen(P.nochmal ? n / 2 : n); say(t, `${s ? s + ', ' : ''}+${n} Punkte`); };
// Level: Wer mehr fährt, schaltet Tricks frei, jede Sportart für sich. Alte Rekordpunkte zählen als Vorsprung
const ALLE = location.hash === '#test'; let frei4all = ALLE, lvNeu = 0; const mein = () => best[cfg.sport] ||= {}, xp = () => mein().xp ??= Math.min(mein().punkte || 0, 28000);
// Freestyle gibt es nur auf flachem Wasser: Wo Wellen brechen, springt der Freestyle-Twintip wie der Freeride-Twintip. Im Menü zählt, ob das Revier irgendwo flach ist
const freestyle = () => cfg.sport === 'kite' && cfg.board === 'freestyle' && (mode === 'play' ? !brandung() : !brandet()), brandet = () => waves.s.mode === 1 && !SPOTS[spotKey].bucht;
const direkt = () => cfg.sport === 'kite' && (cfg.board === 'direct' || cfg.board === 'foil') /* ohne Schlaufen */, liste = () => P?.air > 0 && P.tk ? P.tk.sport /* ein laufender Sprung behält seine Tricks, auch wenn er in die Brandung treibt */ : kf() ? 'kfoil' : direkt() ? 'direct' : freestyle() ? 'kfree' : cfg.sport, wahlK = () => ({ kfoil: 'wahlF', direct: 'wahlD', kfree: 'wahlS' })[liste()] || 'wahl', techniken = () => cfg.sport === 'wing' ? TURNS_W : cfg.sport === 'wind' ? TURNS_S : kf() ? TURNS_F : direkt() ? TURNS_D : TURNS; // Das Directional hat eigene Tricks und Wenden, die Erfahrung zählt fürs Kiten gemeinsam
const KLASSIK = { kite: ['b', 'f', 'g', 'o', 'd', 'bl'], direct: ['b', 'f', 'g', 'v', 'o', 'bl'], kfoil: ['b', 'f', 'g', 'me', 'bg', 'fg'], kfree: ['b', 'f', 'g', 'r', 'sb', 'mb'], wind: ['b', 'f', 't', 's', 'h'], wing: ['b', 'f', 'g', 's', 'r', 'h'] };
const frei = t => !t.lv || (fahrt ? fahrt.tag.tricks.includes(t.id) : frei4all || !!mein().alles || t.lv <= stufe(xp())), nachLevel = id => { const t = trick(liste(), id); tip(`${t.n} gibt es ab Level ${t.lv}`, 1.8); };
function lernen(n) { if (frei4all || mode !== 'play') return; const a = stufe(xp()); mein().xp += n; if (stufe(xp()) > a) { lvNeu = a + 1; save(); } }
const sprungLevel = () => fahrt ? 6 : stufe(xp()); // so hoch springt er. In der Tagesfahrt haben alle dasselbe Können
const UEBLICH = { kite: { 12: 31, 18: 42, 25: 53, 33: 57 }, wind: { 12: 28, 18: 39, 25: 48, 33: 53 }, wing: { 12: 31, 18: 39, 25: 46, 33: 49 } }, anlauf = () => Math.max(Math.abs(P.u), P.anl || 0), fahrtR = () => anlauf() * 3.6 / UEBLICH[cfg.sport][cfg.wind]; // km/h in ruhiger Fahrt auf Level 1, gemessen. fahrtR: Tempo im Verhältnis dazu
const punkte = n => { score += n; lernen(n); }; // Punkte ohne Meldung in der Bildmitte
const auswahl = () => TRICKS[liste()];
// Sechs Plätze passen ins Menü in der Luft. Ohne eigene Wahl im Trickbuch: die zwei neuesten Tricks, dazu die Klassiker. Der einfache Kiteloop hat seinen eigenen Knopf
function slots() {
  if (fahrt) return fahrt.tag.tricks.filter(id => id !== 'l').map(id => trick(liste(), id)); // in der Tagesfahrt für alle dieselben
  const A = auswahl(), K = KLASSIK[liste()].map(id => trick(liste(), id)).filter(t => A.includes(t)), F = A.filter(t => frei(t) && t.id !== 'l'), own = (mein()[wahlK()] || []).map(id => trick(liste(), id)).filter(t => t && frei(t) && A.includes(t)); if (own.length) return own; if (frei4all) return K;
  return [...new Set([...F.slice(-2), ...K.filter(frei), ...F.reverse()])].slice(0, 6).sort((a, b) => A.indexOf(a) - A.indexOf(b));
}
/* Stick: links rückwärts, rechts vorwärts drehen, hoch greifen, runter der Rest */
const amStick = (L = slots()) => { if (L.some(t => t.key)) { const o = Object.fromEntries(L.filter(t => t.key).map(t => [t.key, t])), R = L.filter(t => !t.key), nimm = f => { const i = R.findIndex(f); return i < 0 ? undefined : R.splice(i, 1)[0]; }; if (!frei4all || fahrt) { o.L ||= nimm(t => t.rot?.[1] < 0); o.R ||= nimm(t => t.rot?.[1] > 0); o.U ||= nimm(t => !t.rot); o.D ||= nimm(() => true); } return o; } const l = L.find(t => t.rot?.[1] < 0), r = L.find(t => t.rot?.[1] > 0), u = L.find(t => t.pose === 'grab' && !t.rot); return { L: l, R: r, U: u, D: L.find(t => t !== l && t !== r && t !== u && (t.pose || t.rot)) }; };
const rec = (k, v) => { if (fahrt && k === 'punkte') return; /* zwei Minuten mit Aufgaben sind mit freiem Fahren nicht vergleichbar */ const b = best[cfg.sport] ||= {}; if (v > (b[k] || 0)) { b[k] = v; return true; } };
function crash(t = 'Sturz') { if (dead > 0 || mode !== 'play') return; welleWertung(); P.wv = P.kehr = P.ae = null; dead = 2.8; shake = 0.4; ruck(0.9); absetzen(); fall(); splash(P.x, P.y, P.z, 60, 5); snd.splash(1); say(t); P.air = 0; rec('punkte', score); save(); }
// Sturz: Der Körper löst sich vom Board und fällt frei ins Wasser, das Board treibt für sich weiter
function fall() {
  place(); poseRider(craft, rider, st, 1 / 60); pivot.updateMatrixWorld(); const j = {}, m = craftG.matrixWorld; for (const n in rider.body.j) j[n] = rider.body.j[n].clone().applyMatrix4(m);
  const v = V(P.vx, clamp(P.vy * (P.air ? 1 : 0), -9, 9), P.vz), sp = v.length(), dir = V(P.vx, 0, P.vz); if (P.K) dir.addScaledVector(P.K.k, P.K.T / 260); else dir.addScaledVector(wdir, 3); dir.y = 0; dir.normalize(); if (sp < 3) v.addScaledVector(dir, 1.5); if (!P.air) v.y = 1.2 + sp * 0.12;
  if (P.tip) { dir.set(Math.cos(P.yaw) * P.tip, 0, -Math.sin(P.yaw) * P.tip); v.addScaledVector(dir, 1.6 + sp * 0.2); } else if (P.bre) { v.set(P.bv[0], 0.5, P.bv[1]); dir.set(P.bv[0], 0, P.bv[1]).normalize(); } /* das Board taucht vorn ein und bleibt stehen, der Fahrer fliegt kopfüber nach vorn */ const vorn = P.bre && !P.tip; doll = new Ragdoll(j, v, dir, vorn ? 1.9 : clamp(sp / 9, 0.35, 1.3)); scene.add(rider.g); bd = { x: P.x, y: P.y, z: P.z, vx: P.vx * (vorn ? 0.3 : 0.55), vy: P.air ? P.vy : 1, vz: P.vz * (vorn ? 0.3 : 0.55), pit: P.pit, rol: P.rol, yaw: P.yaw, wr: rr(1.5), lay: 0 };
}
const wAt = (x, z) => { waves.surface(x, z, so2); return { h: so2.h, vx: so2.vx, vz: so2.vz }; }, dC = V();
function falling(dt) {
  if (!doll) return; doll.step(dt, wAt, (x, z) => SPOTS[spotKey].h(x, z), (p, v, n) => { if (/hip|sho|head/.test(n)) { splash(p.x, wAt(p.x, p.z).h, p.z, Math.min(24, v * 3), 1 + v * 0.35); snd.splash(clamp(v / 14, 0.1, 0.8)); } });
  if (P.K && P.K.T > 60 && dead > 1.8) for (const n of ['hipL', 'hipR']) doll.p[n].v.addScaledVector(P.K.k, Math.min(P.K.T, 900) / MASS * dt); // der Kite zieht noch kurz am Trapez
  doll.center(dC); P.vx = (dC.x - P.x) / dt; P.vz = (dC.z - P.z) / dt; if (Math.hypot(P.vx, P.vz) > 25) P.vx = P.vz = 0; P.x = dC.x; P.z = dC.z; P.y = Math.max(dC.y - 0.2, wAt(dC.x, dC.z).h - 0.3, waves.ground(dC.x, dC.z)); P.u = Math.hypot(P.vx, P.vz);
  const b = bd, w = wAt(b.x, b.z), bg = waves.ground(b.x, b.z), sand = bg > w.h - 0.05; if (sand) { w.h = bg; w.vx = w.vz = 0; } const wet = b.y < w.h + 0.05, k = Math.exp(-(wet ? sand ? 7 : 1.8 : 0.1) * dt); b.vx = w.vx * (wet ? 1 : 0) + (b.vx - (wet ? w.vx : 0)) * k; b.vz = (wet ? w.vz : 0) + (b.vz - (wet ? w.vz : 0)) * k; b.vy += (wet ? (w.h + 0.04 - b.y) * 90 - b.vy * 9 : -G) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.yaw += b.wr * dt; b.wr *= Math.exp(-0.8 * dt);
  const e = 0.6, sx = (waves.height(b.x + e, b.z) - waves.height(b.x - e, b.z)) / (2 * e), sz = (waves.height(b.x, b.z + e) - waves.height(b.x, b.z - e)) / (2 * e), fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); b.pit = damp(b.pit, -Math.atan(sx * fx + sz * fz), 4, dt); b.rol = damp(b.rol, Math.atan(sx * fz - sz * fx) + (S().foil || kf() ? 1.35 : 0), 4, dt); b.lay = damp(b.lay, 1, 3, dt);
}
// Segel, Wing und Bar beim Sturz ablegen
function drop(dt) {
  const s = st.side > 0 ? 1 : -1; if (craft.sail) craft.sail.g.quaternion.slerp(Q.setFromEuler(E.set(0, s * 0.7, -s * 1.5 * -1, 'ZXY')), 1 - Math.exp(-dt * 3.5));
  if (craft.wing) { const a = wdir.x * 1.3 + bd.x, b = wdir.z * 1.3 + bd.z, W0 = craft.wing; craft.g.updateMatrixWorld(); W0.position.lerp(craft.g.worldToLocal(kb.set(a, waves.height(a, b) + 0.22, b)), 1 - Math.exp(-dt * 4)); Q.setFromEuler(E.set(0, bd.yaw + s, 1.5, 'YXZ')).premultiply(iq); W0.quaternion.slerp(Q, 1 - Math.exp(-dt * 4)); }
  if (craft.bar) { const h = rider.body.hookAt; kb.copy(h).addScaledVector(st.kd, 0.5); craft.g.updateMatrixWorld(); craft.bar.position.copy(craft.g.worldToLocal(kb)); st.barAxis = kx.set(1, 0, 0).applyQuaternion(iq); stellBar(craft.bar, st.barAxis, st.kd.clone().applyQuaternion(iq)); }
}
// Kamera: Ein Schlag stößt sie an, danach federt sie aus. Kein Zittern mit Zufallszahlen
const feder = { y: 0, vy: 0, r: 0, vr: 0 }, ruck = k => { k = clamp(k, 0, 1.6); feder.vy -= 1.5 * k; feder.vr += 0.16 * k * (Math.random() < 0.5 ? -1 : 1); };
// Einschlag nach dem Sprung: Ein Kranz aus Wasser springt schräg nach außen, in der Mitte steigt danach eine kleine Säule auf, und Ringe laufen übers Wasser. im: Sinktempo in m/s
function einschlag(im) {
  const s = clamp(im / 9, 0, 1.4); water.foam.ring(P.x, P.z, 0.9 + 0.5 * s, -3.6 * s); if (s < 0.3) return; const n = Math.round(26 * s), y = waves.height(P.x, P.z);
  for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * 6.2832, c = Math.cos(a), q = Math.sin(a), v = (2 + 1.6 * Math.random()) * s; puff(P.x + c * 0.7, y + 0.05, P.z + q * 0.7, P.vx * 0.45 + c * v, (1.6 + 1.8 * Math.random()) * s, P.vz * 0.45 + q * v, 0.14 + 0.2 * Math.random() * s, 0.6 + 0.4 * s); }
  saeule.t = 0.12; saeule.s = s; saeule.x = P.x + P.vx * 0.1; saeule.z = P.z + P.vz * 0.1;
}
let nass = 0; const saeule = { t: 0, s: 0, x: 0, z: 0 };
function splash(x, y, z, n, v) { for (let i = 0; i < n; i++) puff(x + rr(0.6), y + 0.1, z + rr(0.6), rr(v * 0.6), v * (0.3 + Math.random() * 0.8), rr(v * 0.6), 0.1 + Math.random() * 0.28, 0.6 + Math.random() * 0.7); for (let i = 0; i < 12; i++) water.spawn(x, z, rr(1.6), rr(1.6), 0.5, 0.9, 2.5); }

// ---------- Kite ----------
// Punktkite an straffen Leinen: Er fliegt mit seiner Gleitzahl E gegen den Wind, den er selbst spürt. Seitlich bewegt ihn
// v = W_quer + E * W_radial * h      (h: Richtung der Anströmkante, W: Wind relativ zum Fahrer)
// Am Rand des Windfensters geht W_radial gegen null, dort bleibt er stehen. Gegen den Wind kommt er deshalb nie.
const LINE = 22, MASS = 85, bau = () => KITE[cfg.kite], groessen = () => kf() ? bau().foil : bau().m[cfg.wind], ksize = () => groessen()[CHOICE.size.indexOf(cfg.size)], RHO = 1.22;
// Wirkung der Kitegröße. passung: 1 ist die passende für den Wind. Der Fahrer hält die Bar in jeder Größe etwa gleich, also zieht mehr Tuch stärker.
// zuGross (0 bis 1): Bei viel Wind rutscht er mit dem Kite nach Lee, und in Böen wird der Zug zu viel. boeRing füllt P.ov je Sekunde, die Last wächst mit der Fläche
// und dem Quadrat des Winds am Kite. Gegen den Wind lenken stemmt die Kante dagegen. zuKlein (0 bis 1): Bei wenig Wind zieht ein stehender kleiner Kite zu schwach für Tempo und Höhe, S-Kurven gleichen das aus
const passung = K => K.A / groessen()[1], starkwind = K => sstep(7.5, 15, wKite(K)), mehr = K => clamp((passung(K) - 1) / 0.17, 0, 1), zuGross = K => mehr(K) * starkwind(K), zuKlein = K => clamp((1 - passung(K)) / 0.18, 0, 1) * sstep(11, 6.5, wKite(K)) * (1 - (P.sk || 0));
const boeRing = (K, luv) => { const zu = mehr(K) && !luv ? ((1 + 0.17 * mehr(K)) * (wKite(K) / wms) ** 2 - 1.17) * 0.8 : -1; return zu > 0 ? Math.min(zu, 0.25) * starkwind(K) * (1 - 0.45 * koennen(sprungLevel())) : Math.max(zu, -0.5); };
const kR = V(), kT = V(), kS = V(), kE = V(), kC = V(), kH = V(), kS2 = V(), KB = {}, kQ = new THREE.Quaternion();
const newKite = side => ({ k: V(), h: V(0, 1, 0), v: V(), d: 0, sheet: 0.55, T: 0, va: 0, phi: 0, ks: side, hold: null, wx: wdir.x, wz: wdir.z, turn: 0, loop: 0, down: 0, A: ksize(), air: 0 });
function kiteStart(K, phi) { const rx = -wdir.z, rz = wdir.x, d = 0.32; K.k.set(Math.cos(d) * Math.sin(phi) * rx + Math.sin(d) * wdir.x, Math.cos(d) * Math.cos(phi), Math.cos(d) * Math.sin(phi) * rz + Math.sin(d) * wdir.z).normalize(); K.h.set(-wdir.x, 0.3, -wdir.z); K.phi = phi; }
// S-Kurven: Der Kite fliegt im Takt durch die Powerzone, der Fahrtwind an der Tuchfläche und damit der Zug wachsen von selbst.
// P.sk: wie weit er schwingt (0 bis 1), K.sp: Stelle in der S-Kurve. Große Kites drehen langsamer
const SKS = K => clamp(lerp(0.7, 0.92, sstep(-0.55, 0.15, Math.cos(K.sp))) - Math.max(0, K.T - 950 * passung(K)) / 900, 0.2, 0.92); // abwärts anziehen, aufwärts etwas öffnen, dazwischen gleitend
// S-Kurve: Die Nase kippt als Sinus um SK_N (rad) vor und zurück, abwärts zuerst. So fliegt der Kite runde Bögen, statt einem Ziel hinterherzulenken, das er nie erreicht. Dazu gehört eine Sollbahn: Die Uhrposition schwingt um SK_M (rad vom Zenit) mit dem Ausschlag SK_A.
// Weicht der Kite davon ab, kippt die Nase etwas mehr oder weniger (SK_P). Bei viel Wind fliegt er schneller und braucht weniger Ausschlag
const SK_M = 1.03, SK_A = 0.29, SK_N = 1, SK_P = 1.5, skNase = K => K.ks * Math.tan(clamp(SK_N * lerp(1, 0.6, sstep(7, 15, wKite(K))) * Math.cos(K.sp) + SK_P * (SK_M + SK_A * Math.sin(K.sp) - K.phi * K.ks), -1.2, 1.2));
const S_TAKT = A => (1.5 + 0.075 * A) * bau().takt;
// Loop während der Fahrt: Ein Downloop zieht den Kite durch die Powerzone und bringt Schub. Bei viel Wind reißt eine Kette von Loops den Fahrer um, wie zu lange gehaltene Power
const wKite = K => Math.max(2, Math.hypot(W.x, W.z) * (K.wg || 1)); // Wind am Kite in m/s
const imSprung = () => P.air > 0 && !P.hop, loopGeht = () => !!craft.kite && !P.wv && !imSprung() && !P.mv && !P.ws && !P.jibe && !P.hz && !(dead > 0) && !(P.K.down > 0) && !P.K.stall && P.dry < 0.2, loopFrei = () => frei(trick(liste(), 'l'));
function sKurve(dt, luv) { // luv: Der Fahrer lenkt gegen den Wind
  const K = P.K, frei = !P.air && !P.hz && P.dry < 0.35 && !(K.down > 0) && !K.stall && !P.mv && !P.jibe && !P.ws;
  if (inp.zug) K.sr = S_TAKT(K.A); K.sr = Math.max(0, (K.sr || 0) - dt); if (P.hot > 0.1 && !(inp.pb || kraftTaste())) K.sr = 0; /* Foilboard zu schnell und losgelassen: Der angefangene Schwung läuft nicht zu Ende, sonst käme die Rettung zu spät */ const on = frei && !K.loop && (inp.pb || kraftTaste() || K.sr > 0);
  if (inp.loop) { inp.loop = false; if (P.dry >= 0.2) tip('Den Loop gibt es auf dem Wasser', 1.4); else P.lw = 0.6; } P.lw = Math.max(0, (P.lw || 0) - dt); if ((P.lw || loopTaste()) && !K.loop && loopGeht() && loopFrei()) { P.lw = 0; startDownloop(K); K.sr = 0; tip('Downloop', 1); } /* geht es gerade nicht, wartet der Tipp kurz, das Halten so lange wie nötig */ inp.zug = false; if (!frei) K.sr = 0; if (on && !(P.sk > 0.02)) { K.sp = -1.5708; /* die Kurve beginnt oben, wo der Kite steht, und zuerst abwärts */ snd.zug(0.2); } P.sk = damp(P.sk || 0, on ? 1 : 0, on ? 5 : 2.2, dt); if (P.sk < 0.02 && !on) P.sk = 0;
  const q = K.sp || 0; if (P.sk) K.sp = q + dt * 6.2832 / S_TAKT(K.A); if (on && Math.floor(q / 6.2832) !== Math.floor(K.sp / 6.2832)) snd.zug(clamp(K.T / 1500, 0.2, 1));
  /* Zu viel Zug auf Dauer: Der Fahrer kann nicht mehr gegenhalten. Bei wenig Wind passiert das nicht */ const o0 = P.ov || 0; P.ov = clamp(o0 + (on ? (K.T > 1100 ? (1 - 0.45 * koennen(sprungLevel())) * passung(K) ** 1.5 /* mehr Tuch füllt den Ring schneller, weniger langsamer */ : 1) /* mit Können hält er länger gegen */ * clamp((K.T - 1100) / 1000, -0.35, 0.6) * sstep(6.8, 9, wKite(K)) : K.loop && !imSprung() ? 0.4 / 6.2832 * passung(K) * Math.abs(K.turn) * sstep(6.8, 9, wKite(K)) /* je Runde 0,4 */ : frei && nachSprung() > 3 ? boeRing(K, luv) : -0.5) * dt, 0, 1); if (o0 < 0.5 && P.ov >= 0.5) tip(on || K.loop ? 'Zu viel Power! Kite ruhig stellen' : 'Böe! Gegen den Wind lenken', 1.6);
  if (P.ov >= 1 && mode === 'play' && !fly) { P.ov = 0; P.sk = 0; P.vx += K.k.x * 4; P.vz += K.k.z * 4; crash('Vom Kite umgerissen'); tip(on || K.loop ? 'Zu viel Power bei dem Wind: nur kurz ziehen oder einmal loopen, dann den Kite ruhig stellen' : 'Der Kite ist groß für den Wind: In Böen gegen den Wind lenken oder einen kleineren nehmen', 4); }
}
// Lose Leinen: Trägt der Wind am Kite sein Gewicht nicht mehr, kommt er auf den Fahrer zu. K.s: Lose in Metern, K.sv: wie schnell sie wächst.
// Bleiben die Leinen lose, stallt er. Bar herangezogen: Backstall, er fliegt rückwärts. Bar offen oder über den Fahrer hinausgeschossen: Frontstall, die Nase
// klappt zum Fahrer und er fällt ins Windfenster. K.nah: wie nah der Stall ist (1: jetzt), K.sz: Zeit im Stall, K.re: wie weit er sich gefangen hat
const LOSE = 7, nachSprung = () => time - (P.lz ?? -99), nachLoop = () => time - (P.K.lz ?? -99); // Sekunden seit der letzten Landung und seit dem letzten Loop in Fahrt
function losen(K, dt, v, Ta) { // liefert, ob die Leinen Zug übertragen
  const g = (1.4 + 0.16 * K.A) * G * 2.2 /* so viel Zug braucht er, um Leinen und Bar mitzutragen und sauber zu fliegen */, sanft = !K.stall && (P.air || P.mv?.kite !== undefined || P.mv?.t < 2.5 || nachSprung() < 3 || nachLoop() < 3 || time - (K.neu ?? -99) < 5 || P.ws || P.carry > 0); // im Sprung, kurz nach der Landung, nach einem Loop, frisch aus dem Wasser gestartet und beim Seitenwechsel wird er nie richtig lose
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
const POPKITE = 0.72; // rad: So tief steht der Kite beim Freestyle, beim Laden und im Flug
const kiteSoll = K => { if (freestyle()) return K.ks * POPKITE; const x = zeiger(P.hz, BAHN_KITE); P.k0 ??= clamp(K.phi * K.ks, 0.45, 1.1); if (P.hz > BAHN_KITE) P.k0 = Math.min(P.k0, 0.6); return K.ks * (x < 0.5 ? P.k0 * (1 - sstep(0, 0.47, x)) : -0.4 * sstep(0.53, 1, x)); }; // Uhrposition zum Zeiger: links wie beim Fahren, bei Grün 12 Uhr, rechts dahinter. Nach dem ersten Lauf bleibt er links höher, so weit unten verlöre er auf dem schnellen Rückweg den Zug
// Sauber abgesprungen (P.zug: Güte) hebt der Kite den Fahrer an den Leinen hoch: Beim Abheben ziehen sie mit gut dem Anderthalbfachen seines Gewichts, bis zum Scheitel mit gut der Hälfte.
// Der Kite steigt dabei mit, die Leinen bleiben straff. hebt: Anteil dieser Phase (1 beim Abheben, 0 am Scheitel), danach trägt der Wind allein
const hebt = K => P.zug && P.air && !P.hop && !K.loop ? sstep(0, 1.5, P.vy) : 0, hubZug = () => MASS * G * lerp(0.6, 1.6, Math.exp(-P.air / 0.2)) * lerp(0.75, 1, P.zug || 0);
// Nach so einem Sprung taucht der Kite zur Landung nach Lee und zieht dabei weiter, bis der Fahrer wieder in Fahrt ist. Lenkt er gleich nach Lee, dem Kite hinterher, ist der Zug weg (ab: 0 bis 1)
const landeZug = (K, ab) => P.zug && !P.air && !K.stall && !K.loop && !(dead > 0) ? (P.foil > 0.5 ? 200 : 330) * lerp(0.6, 1, P.zug) * sstep(3.2, 2.2, nachSprung()) * (1 - clamp(ab, 0, 1)) : 0;
// Kite im Wasser: K.down zählt die Sekunden, bis er wieder fliegt, K.nw hält die Bahn aus js/relaunch.js (f: Anteil des Falls, u: Anteil danach). Lenkt der Fahrer
// vom Kite weg, zieht er an der richtigen Leine, dann geht es schneller. st.kap: wohin die Kappe zeigt, solange sie nicht an straffen Leinen steht
const massstab = K => 0.8 * Math.sqrt(K.A / 12);
function insWasser(K) {
  K_.set(K.wx, 0, K.wz).normalize(); const sd = K.ks, b = beginn(insFenster(V(), K.k, sd), insFenster(V(), K.h, sd), LINE); K.nw = { b, sd, f: 0, u: 0, F: fallzeit(K.k.y, LINE) }; K.down = K.nw.F + b.T; K.loop = 0; K.fahr = false; K.stall = null; K.s = K.sv = K.nah = 0; P.sk = 0; absetzen();
}
function kiteStarten(K, dt, away) {
  if (!K.nw) insWasser(K); const w = K.nw, z = zaeh(K.A, wKite(K)), an = !(dead > 0) && away < -0.25; K_.set(K.wx, 0, K.wz).normalize(); const f0 = w.f;
  if (w.f < 1) w.f = Math.min(1, w.f + dt / w.F); else w.u = Math.min(1, w.u + dt / (w.b.T * z) * (an ? 1.5 : 1)); const B = startBahn(w.b, w.f, w.u), c = ausFenster(V(), B.c, w.sd), n = ausFenster(V(), B.n, w.sd), k = ausFenster(V(), B.k, w.sd); lP.copy(K.k);
  const x = P.x + k.x * LINE, y = P.y + 1 - 0.4 * (st.auf || 0), h = waves.height(x, P.z + k.z * LINE), boden = (h + tiefgang(craft.kite.rand, c, n, massstab(K)) - y) / LINE; k.y = f0 < 1 ? lerp(k.y, Math.max(k.y, boden), sstep(0.5, 1, w.f)) : lerp(k.y, Math.max(k.y, boden), sstep(0, 0.6, B.nass)); K.k.copy(k).normalize();
  K.v.copy(K.k).sub(lP).multiplyScalar(LINE / dt); K.v.addScaledVector(K.k, -K.v.dot(K.k)); K.h.copy(n).addScaledVector(K.k, -n.dot(K.k)).normalize(); K.phi = Math.atan2(K.k.dot(kS), K.k.y); K.va = K.v.length(); K.turn = 0; K.po = 0; K.sheet = damp(K.sheet, 0.45, 5, dt);
  const steigt = sstep(w.b.auf, 1, w.u); K.d = damp(K.d, w.f < 1 ? 0 : w.sd * (0.35 + (an ? 0.4 : 0)) * (1 - steigt), 6, dt); K.T = damp(K.T, w.f < 1 ? 0 : 70 * sstep(w.b.an, w.b.auf, w.u) + 260 * steigt, 5, dt); K.down = Math.max(1e-3, w.F * (1 - w.f) + w.b.T * z * (1 - w.u));
  if (mode === 'play') { const z = P.z + k.z * LINE; if (f0 < 1 && w.f >= 1) { splash(x, h, z, 34, 3); snd.splash(0.5); } else if (B.nass > 0.5 && w.u > w.b.an && Math.random() < dt * 9) puff(x + rr(1.5), h + 0.1, z + rr(1.5), rr(1), 0.8 + Math.random(), rr(1), 0.1 + Math.random() * 0.2, 0.5); }
  st.kap = c; st.nass = B.nass; st.kd.copy(K.k); st.le.copy(n); P.kv = K.va / LINE; P.kt = K.T / 620; st.kn = cfg.wind; st.steer = damp(st.steer, K.d, 10, dt); st.sheet = K.sheet; st.slack = damp(st.slack, 0.32 * (1 - steigt) + 0.03, 4, dt); st.sl = damp(st.sl || 0, 0, 6, dt); st.nick = damp(st.nick || 0, 0, 5, dt);
  if (w.u >= 1) { K.down = 0; K.nw = null; K.neu = time; K.trim = 0.6; st.kap = null; if (mode === 'play' && !(dead > 0)) { snd.whoosh(); tip('Der Kite fliegt wieder', 1.4); if (P.u < 5 && !P.air) wasserstart(SITZ - 0.35); } }
}
function kiteSim(dt, ix, iy) {
  sKurve(dt, ix * (Math.sign(leeOff()) || 1) < -0.3); const K = P.K, he = hebt(K), wg = hoehenWind(K) * (K.wg = damp(K.wg ?? 1, obenWind(K), 6, dt)); kR.set(W.x * wg - P.vx + (P.nx || 0), P.air ? -P.vy * (1 - he) : 0, W.z * wg - P.vz + (P.nz || 0)); /* P.nx, P.nz: Rutscht das Board nach Lee, soll der Zug trotzdem bleiben, auf ihn sind Tempo und Ring abgestimmt */ // am Kite weht es stärker als am Wasser, je höher er steht, desto mehr
  let hx = kR.x, hz = kR.z; const hn = Math.hypot(hx, hz); if (hn < 4) { hx = lerp(W.x, hx, hn / 4); hz = lerp(W.z, hz, hn / 4); } const hl = Math.hypot(hx, hz) || 1; K.wx = damp(K.wx, hx / hl, 5, dt); K.wz = damp(K.wz, hz / hl, 5, dt); const wl = Math.hypot(K.wx, K.wz) || 1; kS.set(-K.wz / wl, 0, K.wx / wl); // rechts, wenn man nach Lee schaut
  K.phi = Math.atan2(K.k.dot(kS), K.k.y); // Fahrtseite nach dem wahren Wind. Anluven wechselt sie nie, nur eine Halse durch den Vorwindkurs
  const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), sg = Math.sign(off) || 1, away = P.air ? 0 : ix * sg; // away > 0: vom Wind weg gelenkt
  if (!P.air) { if (P.jibe) { P.jt = away < -0.3 && -sg !== P.jibe ? P.jt + dt : 0; if (-sg === P.jibe && Math.abs(off) > 0.95 || P.jt > 0.2) P.jibe = P.jt = 0; } else if (!P.mv && !P.ws && !(K.down > 0) && away > 0.5 && Math.abs(off) < 1.3) { P.jt = (P.jt || 0) + dt; if (P.jt > 0.12) { P.jibe = sg; P.jt = 0; P.mv = { id: P.tw ? 'ho' : 'e', t: 0, sg, stick: true, ph: 0 }; } } else P.jt = 0; K.ks = P.jibe || (Math.abs(off) > 0.1 ? -sg : K.ks); }
  if (K.down > 0) return kiteStarten(K, dt, away);
  // Bar: Lenkung d (-1 links, 1 rechts) und Anstellung sheet (0 weggeschoben, 1 herangezogen)
  let d = 0, sheet = 0.55, tgt = null, lim = 0.6, sk = 0; /* sk: Anteil der S-Kurve, nur in freier Fahrt */ const bt = bau(), slowK = clamp((4.6 - P.u) / 2, 0, 1);
  if (K.stall) sheet = K.stall === 'front' ? 0.75 : K.sz > 0.4 ? 0.12 : 0.8; /* er stellt die Bar selbst richtig */
  else if (P.ws && !P.air && P.ws.kite !== undefined) { tgt = P.ws.kite; lim = 1; sheet = clamp((P.ws.ab ? 0.85 : 0.4) - Math.max(0, K.T - 800) / 1800, 0.1, 0.85); }
  else if (P.mv && !P.air && P.mv.kite !== undefined) { tgt = P.mv.kite; lim = 1; sheet = clamp((P.mv.id[0] === 'f' ? 0.55 : 0.8) - Math.max(0, K.T - 700) / 1800, 0.1, 0.8); /* zieht er zu stark, Bar auf */ } // die Technik führt den Kite
  else if (K.loop) { // volle Runde, die Bahn rechnet loopFly
    d = K.loop; sheet = 1; if (K.fahr && K.raus) { const t = Math.abs(K.lt); d = lerp(d, clamp(K.dm, -1, 1), sstep(K.lr - 1.4, K.lr - 0.2, t)); sheet = lerp(1, K.tr0, sstep(K.raus, K.lr, t)); } /* zum Ende hin geht die Bar auf und wieder gerade, sonst zuckt die Nase beim Weiterfliegen */ if (K.art === 'heli' && Math.abs(K.lt) > 6.2) { K.loop = 0; K.art = ''; K.lz = time; } else if (!K.fahr && Math.abs(K.lt) > 6.2) { K.loop = 0; P.loops++; P.after = 1.2; if (--P.ln > 0 || (inp.a || loopTaste()) && frei(trick(liste(), 'l')) && airLeft(P.y - waves.height(P.x, P.z)) > 1.4) startLoop(K); } }
  else if (P.air && P.hop) { sheet = 0.5; tgt = K.ks * 0.78; } // Hüpfer über einen Kamm: Der Kite bleibt, wo er beim Fahren steht
  else if (P.air) { sheet = P.vy > 0 ? lerp(0.5, cfg.wind > 30 ? 0.86 : 1, P.pw) : 0.8; lim = 1; const tti = P.vy < -0.5 ? Math.max(0, P.y - waves.height(P.x, P.z)) / -P.vy : 9; // Sekunden bis zum Wasser
    tgt = K.ks * (tti < 1.5 && !P.pop ? 1 : P.pop ? POPKITE : P.tk?.rot?.d.u ? 0.62 : P.vy < -1 ? 0.2 : P.air < 0.7 ? -0.3 : -0.02); /* ausgehakte Tricks fliegt man mit tiefem Kite */ if (tti < 1.5) sheet = 0.9; }
  else if (P.hz) { sheet = lerp(0.4, 0.62, P.load) - clamp((K.T - 1100) / 2200, 0, 0.3); lim = 1; tgt = kiteSoll(K); /* gegen den Zenit läuft er langsam, die Leinen bleiben straff */ } // Sprung laden: Der Kite steigt mit dem Zeiger in den Zenit, die Bar bleibt bis zum Absprung etwas offen
  else { if (P.jibe) P.dive = 1.1; else P.dive = Math.max(0, (P.dive || 0) - dt); K.hi = damp(K.hi || 0, clamp((K.T - 450) / 700, 0, 1), 0.6, dt);
    let b = 0.88 - 0.12 * K.hi + (P.dive > 0 ? 0.24 : 0) + 0.035 * Math.sin(time * 1.1) + 0.025 * Math.sin(time * 2.7 + 1) + (iy > 0 ? 0.12 : 0.4) * iy + 0.08 * sstep(1.65, 1.95, Math.abs(off)); /* am Wind steht der Kite tiefer und ruhiger */ if (P.vk) b = lerp(b, P.vk > 0 ? Math.min(b, 0.62) : Math.max(b, 0.9), Math.abs(P.vk)); /* 45-Grad-Regel */ tgt = K.ks * (b + (P.jibe ? 0 : 0.2 * clamp(away, 0, 1))) + K.ks * slowK * (0.42 * Math.sin(st.t * 2) - 0.1); const zugPassend = (P.foil > 0.5 ? 430 : 800) /* auf dem Foil reicht halb so viel Zug */ + 8 * (cfg.wind - 12) + 90 * sstep(1.5, 1.25, Math.abs(off)) + (iy > 0 ? 200 : 450) * iy, pull = zugPassend * passung(K) * (1 - 0.35 * (P.zk || 0)); K.zp = pull; K.trim = clamp((K.trim ?? 0.6) + clamp((pull - K.T) / 700, -1, 1) * 0.5 * dt, 0.3, 0.86); /* Bar nachführen: lässt der Zug nach, heranziehen, wird er zu stark, öffnen */ sheet = clamp(K.trim + 0.12 * slowK - Math.max(0, K.T - pull - 120) / 2200 - Math.max(0, P.lift - 0.75) * 0.6, 0.05, 1); lim = P.jibe || Math.abs(away) > 0.3 ? 1 : 0.75; if (P.sk) { sk = P.sk; lim = 1; sheet = lerp(sheet, SKS(K), sk); } if (P.jibe) sheet = Math.max(sheet, 0.6); }
  const vr = kR.dot(K.k); kT.copy(kR).addScaledVector(K.k, -vr);
  if (tgt !== null) { // Kurs halten: Anströmkante zum Fensterrand, dazu seitliche Korrektur zur gewünschten Uhrposition
    kC.copy(kT).negate(); if (kC.lengthSq() < 1) kC.set(-K.wx, 0.4, -K.wz); kC.normalize(); let e = clamp((tgt - K.phi) * 3 - K.v.dot(kE) / LINE * 0.5, -2.2, 2.2); if (sk) e = lerp(e, skNase(K), sk); /* von halb elf bis dicht übers Wasser */ kE.copy(kS).multiplyScalar(Math.cos(K.phi)); kE.y -= Math.sin(K.phi); kE.addScaledVector(K.k, -kE.dot(K.k)).normalize(); kC.addScaledVector(kE, e); const tief = lerp(0.48, 0.15, P.sk || 0) /* darunter fängt er den Kite ab, in der S-Kurve erst knapp über dem Wasser */; if (K.k.y < tief) kC.y += (tief - K.k.y) * 7; kC.addScaledVector(K.k, -kC.dot(K.k)).normalize();
    const cx = kH.crossVectors(K.h, kC).dot(K.k), a = Math.atan2(cx, K.h.dot(kC)); d = clamp(a * 1.25 - K.turn * 0.06, -lim, lim); }
  K.d = damp(K.d, d, lerp(4, 11, sstep(0, 0.4, nachLoop())), dt); /* nach einem Loop lässt er die Bar weich zurück */ K.sheet = damp(K.sheet, sheet, 9, dt);
  const E = lerp(4.9, 4.1, K.sheet) * bt.E * (1 - 0.2 * Math.abs(K.d)), C = lerp(0.07, 1.02, K.sheet ** 1.8) * bt.C * (1 - 0.12 * Math.abs(K.d)), n = 2, zug = 1 + 1.6 * Math.max(P.sk || 0, P.wz = Math.max(0, (P.wz || 0) - 0.35 * dt)) * sstep(0, 5, (K.v.dot(kS) * Math.cos(K.phi) - K.v.y * Math.sin(K.phi)) * K.ks); // S-Kurve und Anfahren nach der Wende: abwärts beschleunigt der Kite und reißt an, aufwärts nicht
  if (K.stall) stallFly(K, dt); else if (K.loop) { K.s = K.sv = 0; if (K.fahr) downloop(K, dt, C); else loopFly(K, dt, C); } else for (let i = 0; i < n; i++) { const q = dt / n, v = kR.dot(K.k), pull = Math.max(0, v), slack = clamp(1 - v / 1.6, 0, 1); kT.copy(kR).addScaledVector(K.k, -v); // Querwind
    kC.set(0, -1, 0).addScaledVector(K.k, K.k.y); const tx = kH.copy(kT).multiplyScalar(1 - 0.75 * slack).addScaledVector(K.h, E * (1 - 0.35 * (K.ab || 0)) * pull).addScaledVector(kC, 0.9 * schwer(K) + 1.2 * slack / bt.D), ruhig = kS2.copy(kT).sub(tx).length(); /* so schnell strömt es im Gleichgewicht */ K.v.lerp(tx, 1 - Math.exp(-q / (0.22 * traege(K) + 0.3 * slack))); K.v.addScaledVector(K.k, -K.v.dot(K.k));
    kC.copy(kT).sub(K.v); K.va = Math.hypot(v, kC.length()); const df = slack ? 0 : anstroemung(v, kC.length()) - anstroemung(v, ruhig), da = P.hz ? Math.max(0, df) * 0.5 : P.air ? df * 0.5 : df /* beim Sprung führt der Fahrer den Kite, da fliegt er nicht frei */; K.da = damp(K.da || 0, clamp(da, -0.3, 0.5), 25, q); /* mehr oder weniger Anstellung als im Gleichgewicht */ const cz = kiteBeiwert(C, K.da, KB); K.ab = cz.ab; K.k.addScaledVector(K.v, q / LINE).normalize();
    K.turn = wendig(K) * K.d; // nur ein Kite, der fliegt, dreht: immer auf einem Bogen. Ohne Zug auf den Leinen kommt die Lenkung kaum an
    K.h.applyQuaternion(kQ.setFromAxisAngle(K.k, K.turn * q)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); const lz = landeZug(K, away), T = Math.max(lerp(Math.min(4200, 0.5 * RHO * K.A * cz.C * K.va * K.va * sstep(0, 1.2, v) * zug), hubZug(), he), lz); K.T = damp(K.T, losen(K, q, he || lz ? Math.max(v, 2 * he, lz / 150) : v, T) ? T : 0, lerp(5, 16, sstep(0, 0.6, nachLoop())), q); /* nach einem Loop geht der Zug weich in den normalen über */ if (K.stall) break; } K.po = damp(K.po || 0, 0.5 * RHO * K.A * K.va * K.va * zug, 2, dt); // so viel zöge er mit geschlossener Bar
  if (P.hz && !K.stall && !K.loop) { // egal wie groß der Kite ist und wie der Wind weht: Bei Grün steht er oben. Auch auf dem Rückweg führt der Fahrer ihn seitlich mit
    K.phi = Math.atan2(K.k.dot(kS), K.k.y); kE.copy(kS).multiplyScalar(Math.cos(K.phi)); kE.y -= Math.sin(K.phi); const soll = kiteSoll(K), w = clamp((soll - (K.ps ?? soll)) / dt, -2.5, 2.5) + (soll - K.phi) * 7; K.ps = soll; K.v.addScaledVector(kE, (w * LINE - K.v.dot(kE)) * (1 - Math.exp(-dt * 9))); K.v.addScaledVector(K.k, -K.v.dot(K.k)); } else K.ps = undefined;
  const fall = P.air && !P.hop && P.vy < -0.5 ? Math.max(0, P.y - waves.height(P.x, P.z)) / -P.vy : 9, tauch = K.stall ? 0 : P.air ? sstep(1.1, 0.2, fall) : K.loop ? 0 : sstep(2, 1, nachSprung()); /* vor der Landung taucht der Kite nach Lee ins Windfenster: So behält er Druck, wenn der Fahrtwind von unten wegfällt */
  if (P.air || P.carry > 0 || P.hz || tauch > 0) { const l0 = K.k.x * wdir.x + K.k.z * wdir.z, rück = P.hz > BAHN_KITE, l1 = lerp(rück ? 0.34 : P.air || P.carry > 0 || P.hz ? 0.18 : 0, 0.6, tauch); /* läuft der Zeiger zurück, schwingt der Kite schnell zur Seite: tiefer im Windfenster behält er dabei Zug */ if (l0 < l1) K.k.addScaledVector(wdir, (l1 - l0) * (rück ? 12 : 5) * dt).normalize(); if (K.k.y < 0.3) { K.k.y += (0.3 - K.k.y) * 6 * dt; K.k.normalize(); } } // im Sprung, beim Laden und beim Wenden fällt der Kite nicht
  const lee = K.k.x * wdir.x + K.k.z * wdir.z; // Überholt der Fahrer seinen Kite, fällt der ohne Wind vom Himmel
  if (K.k.y < 0.05 || lee < -0.12 && !K.stall) { if (mode === 'play') say(K.stall ? (K.stall === 'front' ? 'Frontstall' : 'Backstall') + ', Kite im Wasser' : 'Kite im Wasser', dead > 0 ? '' : 'Gegen den Wind lenken, dann startet er schneller', 2.4); insWasser(K); }
  st.kd.copy(K.k); st.le.copy(K.h); P.kv = K.v.length() / LINE; P.kt = K.T / 620; st.steer = damp(st.steer, K.d, 14, dt); st.kn = cfg.wind; st.sheet = K.sheet; st.slack = damp(st.slack, clamp(0.55 - K.T / 260, 0, 0.55), 6, dt); st.sl = damp(st.sl || 0, K.s || 0, K.s < (st.sl || 0) ? 14 : 8, dt); st.nick = damp(st.nick || 0, K.stall === 'front' ? 0.95 + 0.25 * Math.sin(K.sz * 7) : K.stall ? -0.55 : clamp(K.nah || 0, 0, 1) * 0.2, K.stall ? 5 : 7, dt);
}
// ---------- Seitenwechsel ----------
// P.mv ist die laufende Technik: id aus TURNS oder 'e' (einfache Halse, die Füße wechseln nebenbei), sg die Luvseite am Anfang, ph die Phase.
// P.tw: switch, also Füße nicht gewechselt und Zug auf den Zehen. kite: Uhrposition, auf die der Kite gelenkt wird, h: Höhe des Boards beim Umspringen
const leeOff = () => wrap(P.yaw - Math.atan2(wdir.x, wdir.z));
function turnTo(id) {
  if (!craft.kite) { const d = techniken().find(t => t.id === id), ok = !!d && d.sw === !!P.tw && segelWende(d); if (ok) wmOpen = 0; return ok; }
  const d = techniken().find(t => t.id === id), off = leeOff(), sg = Math.sign(off) || 1, old = P.mv; if (d && craft.kite && P.air && P.hop) { P.wish = id; wmOpen = 0; return true; } /* gerade über einer Welle: nach dem Aufsetzen */ if (!d || !craft.kite || P.air || dead > 0 || P.K.down > 0 || P.ws || P.dry > 0.2 || d.sw !== !!P.tw || old && !old.stick || old && old.sg !== sg) return false;
  if (P.u < 3.5) { tip('Erst etwas Fahrt aufnehmen', 1.5); return false; } absetzen(); P.jibe = P.jt = 0; P.mv = { id, t: 0, sg, ph: 0, t1: 0, h: 0, late: !!old }; if (id[0] === 'h') P.jibe = sg; tip(d.t, 2.6); wmOpen = 0; return true;
}
function turnEnd(ok) {
  const m = P.mv, d = techniken().find(t => t.id === m.id); P.mv = null; P.jibe = 0; if (ok) { P.tw = m.id === 'hi' || m.id === 'wr' || m.id === 'fi' || (m.id === 'e' || m.id === 'w') && direkt(); P.umst = m.id === 'e' && P.tw ? 0.55 : 0; /* nach der einfachen Halse fährt das Directional kurz auf den Zehen, dann wechselt er die Füße */ P.rec = 1; if (d) add(d.pts, d.n, P.tw ? direkt() ? 'du fährst auf den Zehen' : 'du fährst switch' : ''); }
}
const halsBogen = sg => sg * lerp(0.7, 1.7, clamp((P.K.phi * sg + 0.75) / 0.9, 0, 1)); // Boardlenker in der Halse: Das Board carvt sofort los und zieht den Bogen eng, sobald der Kite herüberkommt
function turnStep(dt, v, turn, rate) { // liefert den Boardlenker
  const m = P.mv, K = P.K, off = leeOff(), o = Math.abs(off), over = (Math.sign(off) || 1) !== m.sg; m.t += dt; if (m.t > 7 || P.dry > 0.35 || K.down > 0) { if (over && m.id === 'ho') P.tw = false; /* auf der neuen Seite steht er schon richtig */ turnEnd(false); return turn; } // abgebrochen: am Strand, Kite im Wasser
  if (m.id === 'e' || m.id[0] === 'h') { // Halsen: durch den Vorwindkurs
    if (m.id === 'hf' && !m.ph && m.t > 0.4 && o < 0.5) { m.ph = 1; snd.splash(0.05); } if (!P.jibe && (m.stick || !over || o > 1.45)) { turnEnd(over); return turn; } m.kite = m.sg * (Math.abs(off) < 1.2 ? 1.12 : 0.95); if (m.stick) return turn; if (m.t < 0.3 && !m.late) return -m.sg * 0.4; /* leicht anluven, der Kite fliegt schon */
    return P.jibe ? halsBogen(m.sg) : m.sg; }
  if (m.id[0] === 'f') { // Fußwechsel: Kurs halten, Kite hoch, umstellen
    m.kite = -m.sg * (m.id === 'fi' ? 0.26 : 0.52); if (!m.ph && (Math.abs(K.phi - m.kite) < 0.14 || m.t > 2.2)) { m.ph = 1; P.tw = !P.tw; snd.splash(0.06); } if (m.ph && (m.t1 += dt) > 0.75) { const ok = m.id === 'fi'; turnEnd(true); P.tw = ok; } return m.ph ? 0 : o < 1.95 ? -m.sg * 0.3 : 0; }
  if (m.id === 'w' && !direkt()) return gleitWende(dt, m, v, rate, o);
  const wr = m.id === 'wr'; // Wenden: durch den Wind
  if (!m.ph) { m.kite = wr ? m.sg * 0.12 : 0; const k = clamp(1.15 - Math.abs(K.phi) / 0.8, 0, 1), up = Math.max(0, 2.75 - o); if (wr ? K.phi * m.sg > -0.14 && m.t > 0.5 || m.t > 3 : (over || o > 2.55) && Math.abs(K.phi) < 0.4 || m.t > 3.5) { m.ph = 1; m.y0 = P.yaw; m.dy = m.sg * (2 * Math.PI - o - 1.75); m.top = 0.45 + 0.35 * clamp(P.lift, 0, 1.4); m.kite = m.sg * (wr ? 0.35 : 0.9); snd.splash(wr ? 0.3 : 0.1); tip(wr ? 'Abheben, mit dem Board durch den Wind' : 'Durch den Wind, Füße stehen lassen', 1); } return -m.sg * lerp(0.35, wr ? 0.9 : 1.7, k) * Math.min(1, up * 3 + 0.15) / rate; }
  m.t1 += dt; if (wr) { const p = clamp(m.t1 / 0.95, 0, 1); m.h = m.top * 4 * p * (1 - p); P.yaw = m.y0 + m.dy * sstep(0, 1, p); P.yr = 0; if (p > 0.45) m.kite = m.sg; if (p >= 1) { m.h = 0; splash(P.x, waves.height(P.x, P.z), P.z, 14, 2); snd.splash(0.3); turnEnd(true); } return 0; }
  m.kite = m.sg * 1.12; if (over && o < 1.85 && m.t1 > 0.6 || m.t1 > 3) { turnEnd(over); return 0; } return -m.sg * 2.2 / rate;
}
// Wende auf dem Twintip: anluven, Kite auf 12 Uhr, auf der Kante bis zum Stillstand abbremsen. Dann zieht der Kite zur anderen Seite, und das bisher hintere Boardende fährt voran.
// Die Nase geht nie durch den Wind: Das Board schwenkt nur aus dem Wind zurück und gleich weiter auf den neuen Kurs. a: Winkel der Boardachse zum Wind, über den Stillstand hinweg durchgezählt
function gleitWende(dt, m, v, rate) {
  const a = m.ph ? Math.PI - Math.abs(leeOff()) : Math.abs(leeOff()), u = P.vx * Math.sin(P.yaw) + P.vz * Math.cos(P.yaw), dreh = (ziel, max) => -m.sg * clamp((ziel - a) * 3, -max, max) / rate;
  if (!m.ph) { m.kite = v > 6 ? 0 : m.sg * 0.4; /* wird er langsam, lenkt er den Kite schon hinüber */ if (u < 0.4 && m.t > 0.5) { umkehren(m.sg); m.ph = 1; P.wz = 0.9; /* der Kite taucht zur neuen Seite und zieht ihn an */ snd.splash(0.08); tip('Und in die andere Richtung weiter', 1); } else return dreh(lerp(1.85, 2.25, sstep(2, 6, v)), 1.1); }
  m.t1 += dt; m.kite = m.sg * 1.12; if (P.K.phi * m.sg > 0.55 && v > 3.5 || m.t1 > 2.6) turnEnd(true); return dreh(Math.PI - 1.62, 1);
}
// Vorn und hinten tauschen: Board und Fahrer bleiben, wie sie sind, nur die Fahrtrichtung kehrt sich um. Alles, was im Raum des Boards gemerkt ist, dreht deshalb mit, sonst spränge das Bild
function umkehren(sg) {
  P.yaw = wrap(P.yaw + Math.PI); st.sideT = -(st.sideT || sg); for (const k of ['side', 'face', '_bw', 'turn']) st[k] = -(st[k] || 0); P.rol = -P.rol; P.pit = -P.pit; P.bank = -P.bank; P.B.kehrt(); rider.kehrt(); for (const k of ['_bar', 'barAxis']) if (st[k]) { st[k].x *= -1; st[k].z *= -1; } P.cq = 1; P.cs = sg;
}
function stance(dt) { // wohin die Zehen zeigen und welche Hand die Bar loslässt
  const dk = direkt(); if (P.umst > 0 && (P.umst -= dt) <= 0) { if (P.tw && !P.air && !P.mv) { P.tw = false; snd.splash(0.05); } P.umst = 0; }
  const m = P.mv, s = Math.sign(st.side) || 1, own = m && !m.stick, id = m?.id; let f = (P.tw ? 1 : -1) * s; if (m && (id === 'hi' || id === 'wr' || id === 'e' && dk)) f = -m.sg; else if (id === 'ho' || id === 'wo') f = m.sg; else if (id === 'w') f = m.ph && !dk ? m.sg : -m.sg; /* die Füße bleiben in der Wende stehen. Auf dem Directional liegt der Zug danach auf den Zehen, auf dem Twintip fährt das andere Ende voran */ else if (id === 'hf') f = m.ph ? m.sg : -m.sg; st.fz = f;
  st.wende = id === 'w' && !dk; st.still = damp(st.still || 0, st.wende ? sstep(3.5, 1.2, P.u) : 0, 7, dt);
  st.face = st.face === undefined ? f : st.face + clamp(f - st.face, -dt * (dk ? 2.7 : 4.6), dt * (dk ? 2.7 : 4.6)); st.hopk = damp(st.hopk || 0, dk ? 0.04 : 0.1, 8, dt); const wet = own && id === 'hi' && m.t > 0.5 && Math.abs(leeOff()) < 1.45 && P.jibe, air = own && id[0] === 'f';
  if ((wet || air) && !(st.hw > 0.05)) { const F = st.face < 0; st.hand = wet ? (F ? 'R' : 'L') : F ? 'L' : 'R'; st.hk = wet ? 'w' : 'a'; } st.hw = damp(st.hw || 0, wet || air ? 1 : 0, wet || air ? 6 : 5, dt);
  if (wet && st.hw > 0.7 && !P.air) { const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), q = st.side * 1.1, x = P.x + fz * q + fx * 0.1, z = P.z - fx * q + fz * 0.1; for (let i = 0; i < 3; i++) puff(x + rr(0.08), waves.height(x, z) + 0.03, z + rr(0.08), P.vx * 0.5 + rr(0.8), 0.7 + Math.random() * 1.3, P.vz * 0.5 + rr(0.8), 0.05 + Math.random() * 0.1, 0.25 + Math.random() * 0.3); } // die Hand zieht eine Spur
}
let wmOpen = 0; const wm = $('wm'), wbt = $('wk'); // Menü der Techniken: über den Knopf oder von selbst, sobald man zur Halse abfällt
function turnMenu(dt) {
  const on = P.wv ? false : !craft.kite ? !P.air && !(dead > 0) && P.dry < 0.2 && !P.jb && !P.hz && (S().foil ? P.foil > 0.5 : P.u > 3.5) : !!craft.kite && (!P.air || P.hop && !P.wish) && !(dead > 0) && !P.hz && P.dry < 0.2, stick = !brandung() /* hier fällt man ab, um eine Welle zu nehmen, da stört die Liste */ && P.mv?.stick && P.mv.id === 'e' && Math.sign(leeOff()) === P.mv.sg; wmOpen = on ? Math.max(0, wmOpen - dt) : 0; const show = on && (stick || wmOpen > 0 && !P.mv); wm.classList.toggle('show', show); $('hud').classList.toggle('turns', show); wbt.hidden = !on || show || !!P.mv; if (!show) return;
  const l = techniken().filter(t => t.sw === !!P.tw), key = liste() + l.map(t => t.id).join(); if (wm.dataset.k === key) return; wm.dataset.k = key; wm.replaceChildren(...l.map((t, i) => { const b = document.createElement('button'), n = document.createElement('b'), p = document.createElement('small'); n.textContent = t.n; p.textContent = `${phone ? '' : `Taste ${i + 1}, `}+${t.pts}`; b.append(n, p); b.dataset.id = t.id; b.onpointerdown = e => { e.preventDefault(); turnTo(t.id); turnMenu(0); }; return b; }));
}
wbt.onpointerdown = e => { e.preventDefault(); wmOpen = 5; turnMenu(0); };
// Zug nach Lee: Reißt der Kite in der S-Kurve oder im Loop durch die Powerzone, hält die Kante nicht alles, und das Board rutscht mit.
// P.nl: Tempo dieses Rutschens nach Lee in m/s. Es kommt zu dem dazu, was die Kante im Gleichgewicht ohnehin nachgibt (Fl / Kl in kiteBoard). Die Werte sind geschätzt
const RUTSCH_POWER = 1.4, RUTSCH_LOOP = 2.6;
function nachLee(dt) {
  const K = P.K, wind = sstep(2, 9, wKite(K)); // bei wenig Wind schwächer, in der Flaute kaum
  const soll = K.loop && K.fahr ? RUTSCH_LOOP * bau().Z * (1 + 0.7 * starkwind(K)) /* bei viel Wind ist die Runde kürzer, reißt aber stärker */ * Math.sin(Math.PI * clamp(Math.abs(K.lt) / K.lr, 0, 1)) ** 2 : RUTSCH_POWER * (P.sk || 0) * clamp((K.T - 700) / 900, 0, 1);
  return damp(P.nl || 0, soll * wind, 5, dt);
}
// Fahrer auf dem Board: Leinenzug, Gewicht, Kante und Wasserwiderstand. Liefert neue Geschwindigkeit längs und quer.
function kiteBoard(dt, u, lat, fx, fz, iy, slope, cross) {
  const B = P.B, wet = B.wet * (P.mv?.h > 0.05 ? 0.12 : 1), K = P.K, k = K.k, T = K.T, Fz = T * k.y, Fl = T * (k.x * fz - k.z * fx), Fu = T * (k.x * fx + k.z * fz) + (0.16 * (P.sk || 0) + (K.loop && K.fahr ? LOOPLAUF * (K.zh || 0) : 0)) * Math.abs(Fl) /* in der S-Kurve und im Downloop lässt er das Board mitlaufen, statt nur die Kante dagegenzustemmen */, N = Math.max(0, MASS * G - Fz), v = Math.abs(u);
  const e = P.edge = damp(P.edge, P.hz ? 0.62 + 0.38 * P.load : clamp(0.62 + (iy < 0 ? -0.35 * iy : 0) + 0.25 * sstep(0.05, -0.4, (fx * wdir.x + fz * wdir.z)), 0.1, 1), 7, dt); // Kante
  if (K.down > 0) u -= Math.sign(u) * Math.min(v, (0.7 + 0.026 * v * v) * dt); /* ohne Zug am Trapez kippt er nach hinten und setzt sich ins Wasser */ if (P.ws && !P.ws.auf) { const q = Math.exp(-2.2 * dt); u *= q; lat *= q; } /* sitzend bremst das Wasser */
  if (kf()) return foilFahrt(dt, u, lat, Fl, Fu, Fz, v, slope);
  const dk = !!craft.direct /* Finnen halten auch ohne Kante, das Volumen gleitet früher an, bremst aber bei hohem Tempo */, grip = (dk ? (260 + 66 * v * v) * (0.7 + 0.45 * e) : (180 + 60 * v * v) * (0.35 + 0.9 * e)) * wet, Kl = (dk ? 300 + 110 * v : 260 + 95 * v) * (1 - 0.55 * (P.zg || 0)) * wet + 1e-3, side = clamp(Kl * lat, -grip, grip); lat += (Fl - side) / MASS * dt; if (Math.abs(side) < grip) lat = lerp(lat, clamp(Fl / Kl, -9, 9), 1 - Math.exp(-Kl / MASS * dt)); lat -= G * cross * 0.5 * wet * dt;
  const pl = dk ? sstep(1.3, 3.1, v) : sstep(1.7, 3.7, v), hump = (dk ? 10 : 13) * v * v * (1 - pl), D = wet * (1 - 0.3 * koennen(sprungLevel()) * pl) /* wer besser fährt, hält das Board flacher und ruhiger und wird schneller */ * (hump + pl * (0.065 * N + (dk ? 0.56 : 0.52) * v * v + (dk ? 0.024 : 0.016) * v * v * v) + 0.13 * (0.6 + 0.8 * e) * (1 + 1.1 * (P.zg || 0)) /* voll aufgekantet gegen einen zu großen Kite bremst das Board */ * Math.abs(side) + Math.abs(P.yr) * v * (P.mv && !P.mv.stick ? 4 : 9) + 60 * Math.max(0, B.nose - 0.14) * v * v) + wet * (170 * Math.max(0, v - 15) ** 2 /* über gut 50 km/h schlägt das Board und saugt sich fest, bei gut 60 ist auch im Sturm Schluss */ + (P.hz ? 1.9 * P.load * v * v : 0) /* beim Laden stemmt er die Kante gegen den Kite, das kostet Fahrt */) + 0.45 * (1 - wet) * v * v + 0.14 * MASS * G * clamp(B.load - 1, 0, 4); // Nase im Wasser und hartes Aufsetzen bremsen
  u += (Fu - Math.sign(u) * Math.min(D, MASS * v / dt)) / MASS * dt - G * slope * (dk ? 0.95 : 0.75) * wet * dt;
  if (P.hz) P.anl = P.hz <= BAHN_KITE ? Math.max(P.anl || 0, P.u) : damp(P.anl || P.u, P.u, 1.6, dt); // Sprung laden: Für die Höhe zählt der Anlauf. Im ersten Lauf des Zeigers steckt er noch in der Kante, wer länger wartet, verliert ihn
  P.sink = damp(P.sink, (1 - sstep(1.2, 4, v)) * (P.mv && !P.mv.stick ? 0.15 : 1), 3, dt); P.lean = Math.atan2(Math.abs(Fl), Math.max(120, N)); { const n = -Math.sign(Fl); if (!st.sideT || Math.abs(Fl) > 25 && n * leeOff() > 0) st.sideT = n || 1; } /* Die Seite wechselt erst, wenn auch der Kurs durch den Wind ist: Nach einem Sprung fährt er tief vor dem Wind, da zieht der Kite kurz von der anderen Seite, die Füße bleiben aber stehen */ P.lift = Fz / (MASS * G); P.pull = Math.min(1600, Math.max(Math.abs(side), damp(P.pull, Math.abs(side), 3, dt)));
  if (Math.abs(lat) > 7.5) lat = clamp(lat, -7.5, 7.5); if (v < 4 && K.down <= 0 && !sitzt()) u += (4 - v) * 1.1 * dt; // kleine Anfahrhilfe
  { const lee = u * (fx * wdir.x + fz * wdir.z), mx = wms * (P.mv && !P.mv.stick ? lerp(0.8, 0.55, sstep(9, 15, wms)) : P.jibe ? 0.45 : 0.78); if (lee > mx) u -= (lee - mx) * 2.6 * dt; }
  return [u, lat];
}

// Foilboard am Kite: Bis LIFTK schwimmt das Board, danach trägt das Foil. Der lange Mast hält seitlich ohne Kante, der Widerstand fällt auf einen Bruchteil.
// Darum reicht ein kleiner Kite, und das Board läuft auch durch ein kurzes Windloch weiter
function foilFahrt(dt, u, lat, Fl, Fu, Fz, v, slope) {
  const f0 = P.B.dry > 0.04 && (P.up || P.foil > 0.5); P.foil = damp(P.foil, f0 ? 1 : 0, f0 ? 5 : 2.5, dt); const F = P.foil, K = P.K;
  const Kl = 320 + 150 * v, grip = 420 + 100 * v * v, side = clamp(Kl * lat, -grip, grip); lat += (Fl - side) / MASS * dt; if (Math.abs(side) < grip) lat = lerp(lat, clamp(Fl / Kl, -9, 9), 1 - Math.exp(-Kl / MASS * dt));
  const D = lerp(12 * v * v * (1 - 0.6 * clamp((v / LIFTK) ** 2, 0, 1)), P.hf ? P.hf.D : 0, F) + 0.055 * Math.abs(side) + Math.abs(P.yr) * v * lerp(9, 3, F); u += (Fu - Math.sign(u) * Math.min(D, MASS * v / dt)) / MASS * dt - G * slope * lerp(0.75, 0.35, F) * dt;
  P.sink = damp(P.sink, 1 - sstep(1.2, 4, v), 3, dt); P.lean = Math.atan2(Math.abs(Fl), Math.max(120, MASS * G - Fz)); st.sideT = Math.abs(Fl) > 25 ? -Math.sign(Fl) : st.sideT || 1; P.lift = Fz / (MASS * G); P.pull = Math.min(1600, Math.max(Math.abs(side), damp(P.pull, Math.abs(side), 3, dt)));
  if (Math.abs(lat) > 7.5) { lat = clamp(lat, -7.5, 7.5); } P.wend = P.mv || P.jibe ? 1.5 : Math.max(0, (P.wend || 0) - dt); if (K.down <= 0 && !sitzt()) { if (F > 0.5 && P.wend > 0) u += Math.max(0, 4.8 - u) * 3 * dt; /* beim Seitenwechsel pumpt er mit den Beinen und bleibt oben */ else if (v < 4.3) u += (4.3 - v) * 1.1 * dt; /* kleine Anfahrhilfe */ }
  { const lee = u * (Math.sin(P.yaw) * wdir.x + Math.cos(P.yaw) * wdir.z), mx = wms * 0.78; if (lee > mx) u -= (lee - mx) * 2.6 * dt; } // nicht schneller vor dem Wind als der Kite
  if (P.dep < 1.15 && F > 0.5 && !(P.sT > time)) { P.sT = time + 9; tip('Es wird flach: abdrehen, sonst steckt das Foil im Sand', 2.4); }
  return [u, lat];
}

// ---------- Wasserstart ----------
// Nach einem Sturz sitzt der Fahrer im Wasser, das Board an den Füßen, der Kite steht oben. Er holt kurz zur Gegenseite aus, lässt den Kite durch die Powerzone abtauchen,
// steht auf, fährt erst nach Lee, bis das Board gleitet, und geht dann auf Halbwind. P.ws: t Sekunden, sd Fahrtseite, kite Uhrposition, auf die er gelenkt wird, von: ab hier taucht er ab, p: letzte Uhrposition, auf: Er steht auf
const SITZ = 1.2, sitzt = () => !!P.ws && !P.ws.auf || craft.kite && P.K.down > 0 && !P.air && P.u < 3.5 && !(P.dry > 0.35);
function wasserstart(t = 0) { // t = 0: frisch nach einem Sturz, der Kite steht schon auf der Gegenseite bereit
  const sd = P.K.ks; P.ws = { t, sd, kite: -0.3 * sd, von: t ? 0.12 : -0.12, p: 9, ab: false, auf: false }; P.wz = 0; P.sk = 0; P.rec = 1; if (t === 0) { kiteStart(P.K, -0.3 * sd); P.K.ks = sd; st.kd.copy(P.K.k); st.auf = P.sink = 1; tip('Der Kite taucht gleich ab und zieht dich aufs Board', 1.8); }
}
function wasserstartStep(dt, v, ix, turn) { // liefert die Lenkung des Boards
  const w = P.ws, K = P.K, o = Math.abs(leeOff()), sg = Math.sign(leeOff()) || 1, phi = K.phi * w.sd; w.t += dt; if (K.down > 0 || P.dry > 0.35 || w.t > SITZ + 5) { P.ws = null; return turn; } if (Math.abs(ix) <= 0.12) P.rec = 1;
  if (!w.ab && w.t > SITZ - 0.6 && (phi < w.von || w.t > SITZ + 1.2)) { w.ab = true; w.kite = 1.3 * w.sd; P.wz = 0.9; snd.zug(0.7); } // erst wenn er auf der Gegenseite steht, hat er Platz zum Abtauchen
  if (w.ab && !w.auf && (phi > Math.max(0, w.p) || v > 1.8)) { w.auf = true; splash(P.x, P.y, P.z, 16, 1.8); snd.splash(0.25); } if (w.ab && w.kite !== undefined && phi > 0.72) delete w.kite; /* rechtzeitig wieder nach oben */ w.p = phi;
  if (w.kite === undefined && st.auf <= 0 && v > 6) { P.ws = null; return turn; } return Math.abs(ix) > 0.12 ? turn : -sg * clamp(((w.ab ? 1.2 : 1.5) - o) * 2.4, -0.7, 0.7);
}

// ---------- Strandstart ----------
// P.ss ist der laufende Start: ph warten (Helfer hält den Kite), daumen, hoch (Kite steigt am Fensterrand), gehen, sitzen, bereit. L: Plätze aus strandPlatz
let helfer = null, platz = {};
function strandAn() {
  if (helfer) helfer.R.g.visible = false; const D = SPOTS[spotKey]; if (!craft.kite || cfg.start !== 'strand' || !D.strand) return; const k = `${spotKey} ${wdir.x.toFixed(3)} ${wdir.z.toFixed(3)} ${kf()}`;
  const T0 = kf() ? 1.25 : TIEF; if (platz.k !== k) platz = { k, L: strandPlatz({ ...D.strand, tief: T0, h: D.h, wx: wdir.x, wz: wdir.z, wind: (x, z) => waves.F ? waves.wind(x, z, wK).lo : 1, frei: (x, z, a) => { let d = 0; while (d < 400 && D.h(x + Math.sin(a) * d, z + Math.cos(a) * d) < (kf() ? -1.05 : d < 12 ? -0.35 : -0.6)) d += 4; return d; } }) }; const L = platz.L; if (!L) return; // kein Platz bei dieser Windrichtung: Start im Wasser
  const K = P.K; P.ss = { ph: 'warten', t: 0, L, phi: L.unten * L.s, v: 0, weg: 0 }; [P.x, P.z] = L.a; P.y = D.h(P.x, P.z); P.yaw = Math.atan2(L.k[0] - P.x, L.k[1] - P.z); P.vx = P.vz = P.vy = P.u = 0; P.dry = 1; K.ks = L.s; st.land = { g: 0, v: 0, trag: 0, daumen: 0, sitz: 0, luv: 1 };
  if (!helfer) { const R = new Rider(); R.body.skin.material.color.setRGB(0.72, 0.8, 0.95); R.body.hair.material.color.set(0xa07a48); scene.add(R.g); helfer = { R }; } helfer.R.g.visible = true; helfer.R.first = true; helfer.l = { g: 0, v: 0, halt: 1, daumen: 0 }; helfer.t = 0; helfer.weg = 0; strandKite(0.016); { const nah = (x, z, a, b, r) => { const u = b[0] - a[0], w = b[1] - a[1], q = clamp(((x - a[0]) * u + (z - a[1]) * w) / (u * u + w * w), 0, 1); return Math.hypot(x - a[0] - u * q, z - a[1] - w * q) < r; }; life.raus((x, z) => nah(x, z, L.a, L.k, 4.5) || nah(x, z, L.a, L.b, 3)); }
  camYaw = P.yaw + L.dreh; camPos.set(P.x - Math.sin(camYaw) * 7, P.y + 2.6, P.z - Math.cos(camYaw) * 7); camLook.set(P.x, P.y + 1, P.z);
}
function strandKite(dt) { // der Kite folgt einer festen Bahn am Rand des Windfensters
  const s = P.ss, K = P.K, u = Math.abs(s.phi) / s.L.unten, l = leine(wdir.x, wdir.z, s.phi + 0.025 * Math.sin(time * 1.3) * sstep(1, 0.8, u), lerp(0.32, 0.2, sstep(0.07, 1, u))); K.v.set(...l).sub(K.k).multiplyScalar(dt > 0 ? Math.min(1 / dt, 60) * LINE : 0); K.k.set(...l).normalize(); K.phi = s.phi; K.wx = wdir.x; K.wz = wdir.z; K.turn = 0; K.d = 0; K.sheet = 0.4; K.wg = 1; const steig = s.ph === 'hoch' ? Math.sin(Math.PI * clamp(s.t / HOCH, 0, 1)) : 0;
  K.T = damp(K.T, s.ph === 'warten' || s.ph === 'daumen' ? 40 : 230 + 160 * steig, 4, dt); K.h.set(-wdir.x, 0.12 + 1.1 * steig * Math.sin(Math.abs(s.phi)), -wdir.z).normalize(); st.kd.copy(K.k); st.le.lerp(K.h, 1 - Math.exp(-dt * 6)).normalize(); P.kv = K.v.length() / LINE; P.kt = K.T / 620; st.steer = 0; st.sheet = 0.4; st.slack = damp(st.slack, s.ph === 'warten' || s.ph === 'daumen' ? 0.12 : 0.03, 5, dt);
}
const HOCH = 5;
function strandStep(dt) {
  const s = P.ss, L = s.L, l = st.land, D = SPOTS[spotKey], a = inp.a && !fly, tap = a && !P.prs, los = ph => { s.ph = ph; s.t = 0; }; P.prs = a; s.t += dt; st.t += dt; P.vx = P.vz = P.u = 0; P.pit = P.rol = P.yr = 0; let yaw = P.yaw;
  if (s.ph === 'warten') { if (tap) { los('daumen'); tip('Daumen hoch: Der Helfer lässt los', 2.5); } }
  else if (s.ph === 'daumen') { if (s.t > 1.1) { los('hoch'); snd.whoosh(); } }
  else if (s.ph === 'hoch') { const q = clamp(s.t / HOCH, 0, 1); s.phi = L.s * lerp(L.unten, 0.1, q * q * (3 - 2 * q)); if (q >= 1) { los('gehen'); tip(phone ? 'Laufen halten: mit dem Board ins Wasser' : 'Leertaste halten: mit dem Board ins Wasser laufen', 6); } }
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
  const L = P.ss.L, c = Math.sin(L.yaw) * -wdir.z + Math.cos(L.yaw) * wdir.x, K = newKite(Math.sign(c) || 1), k = P.K.k.clone(); P.ss = null; life.sperr = null; st.land = null; st.auf = 1; P.dry = 0; P.yaw = L.yaw; P.y = waves.height(P.x, P.z); P.py = 0; P.B.reset(P.y); P.K = K; kiteStart(K, Math.atan2(k.x * -wdir.z + k.z * wdir.x, k.y)); P.vx = Math.sin(P.yaw) * 1.2; P.vz = Math.cos(P.yaw) * 1.2; P.u = 1.2; P.sink = 1; P.prs = 1; craft.bd.position.set(0, 0, 0); craft.bd.rotation.set(0, 0, 0); splash(P.x, P.y, P.z, 20, 2); snd.splash(0.3); score = 0; wasserstart(SITZ - 0.45); hints();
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
let wx = null; // wechselhaftes Wetter (js/wetter.js): Die Front frischt auf und dreht, im Schauer ist es böiger. Sonst null
const gross = (x, z) => { const g = grossBoe(x * wdir.x + z * wdir.z, x * wdir.z - z * wdir.x, time, wms); return wx ? (1 + (g - 1) * (1 + wx.boe)) * wx.wind : g; };
const obenWind = K => { const y = P.y + K.k.y * LINE, x = P.x + K.k.x * LINE, z = P.z + K.k.z * LINE, w = waves.wind(x, z, wK), h = lerp(w.lo, w.hi, sstep(3, 17, y)); return clamp(lerp(h, 1, sstep(19, 38, y)) * boe(x, z, w.tu) / Math.max(0.2, P.wr || 1) * gross(x, z) / gross(P.x, P.z), 0.4, 3); };
const so = {};
function step(dt) {
  const s = S(), sport = cfg.sport; let ix = inp.x, iy = inp.y, a = inp.a; const gust = gross(P.x, P.z); { const w = P.wf ||= {}, t = (waves.wind(P.x, P.z, w), w.tu), d = dreher(P.x * wdir.x + P.z * wdir.z, P.x * wdir.z - P.z * wdir.x, time, wms, t, waves.gust(P.x, P.z)) + (wx ? wx.dreh : 0); /* er dreht ständig ein wenig, hinter Land kräftig */ P.wr = w.lo * boe(P.x, P.z, t); W.set(wdir.x * Math.cos(d) - wdir.z * Math.sin(d), 0, wdir.z * Math.cos(d) + wdir.x * Math.sin(d)).multiplyScalar(wms * gust * P.wr); }
  if (P.ss) return strandStep(dt); if (P.stoss) { const f = P.stoss; P.stoss = null; if (!(dead > 0)) return zusammenstoss(f); }
  if (craft.kite) st.auf = clamp((st.auf || 0) + (sitzt() ? dt / 0.6 : -dt / 0.9), 0, 1);
  if (mode === 'menu' || fly) { // Demo-Fahrt, auch während des Überflugs
    a = false; iy = sport === 'wing' ? 0 : 0.6; const want = Math.atan2(wdir.x, wdir.z) + (P.dir ??= Math.sign(wrap(P.yaw - Math.atan2(wdir.x, wdir.z))) || 1) * (Math.PI / 2 + 0.12 * Math.sin(time * 0.2)); ix = clamp(-wrap(want - P.yaw) * 2.2, -1, 1); const D = SPOTS[spotKey]; if (dead <= 0 && (waves.ground(P.x, P.z) > -tief() - 0.05 || P.x < D.lim[0] + 60 || P.x > D.lim[1] - 60 || P.z < D.lim[2] + 60 || P.z > D.lim[3] - 60)) respawn(true); }
  const hy = top, y0 = hy(P.x, P.z), sw = waves.swell(P.x, P.z, so), e = 0.7, gx = (hy(P.x + e, P.z) - hy(P.x - e, P.z)) / (2 * e), gz = (hy(P.x, P.z + e) - hy(P.x, P.z - e)) / (2 * e); P.sx = damp(P.sx, gx, 14, dt); P.sz = damp(P.sz, gz, 14, dt); let cwx = 0, cwz = 0; if (!P.air) { const c = probe(); if (sport === 'kite') [cwx, cwz] = c; else { const o = waves.strom(P.x, P.z, P.foil > 0.5 ? Math.max(0.1, fTf.m || 0.4) : 0.12, stF); cwx = o.u; cwz = o.v; } } // Strömung unter dem Board, am Foil in der Tiefe des Flügels
  const svy = clamp((y0 - P.py) / dt, -12, 12); P.svy = P.py ? damp(P.svy, svy, 20, dt) : 0; P.py = y0; st.t += dt;
  if (dead > 0 && craft.kite) { absetzen(); P.K.loop = 0; kiteSim(dt, 0, -1); }
  if (dead > 0) { dead -= dt; falling(dt); if (dead < 0.3) $('fade').style.opacity = 1; if (dead <= 0) { const [x, z] = offTower(...abseits(P.x, P.z)), y = bd ? P.yaw : 0, [a, b] = offTower(...seaward(x, z, tief() + 0.5)); respawn(false); P.yaw = y; put(a, b, Math.hypot(a - x, b - z) > 2); P.vx = P.vz = 0; if (craft.kite && mode === 'play') wasserstart(); $('fade').style.opacity = 0; } return; }
  ix = welleSuchen(dt, ix); P.pr = a && !P.prs; P.prs = a; { const h = mode === 'play' && !fly && a; P.neu = h && (!P.hd || P.neu) && !(craft.kite && P.air && !P.hop); P.hd = h; } /* P.hd: Sprungknopf gehalten, P.neu: frisch gedrückt und noch nicht verbraucht. Schon vor der Landung gedrückt zählt danach */ if (craft.kite) P.wv ? schweben(dt) : kiteSim(dt, ix, iy);
  if (craft.kite) st.lad = damp(st.lad || 0, !P.air && P.hz ? 0.3 + 0.7 * P.load : 0, 7, dt); // nur fürs Bild: Der Fahrer lädt den Sprung und stemmt sich gegen den Kite
  if ((P.dry > 0.35 || P.ws) && !P.air) { a = false; absetzen(); } if (P.air) return craft.kite ? kiteAir(dt, y0, ix, iy) : airStep(dt, y0, ix, iy); if (P.wv) return wellenritt(dt, ix, y0);
  // Kurs
  let fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rvx = P.vx - cwx, rvz = P.vz - cwz, u = rvx * fx + rvz * fz, lat = rvx * fz - rvz * fx; const v = Math.abs(u);
  const rate = s.turn * (0.55 + 0.45 * Math.min(1, v / 6)) * (v > 14 ? 14 / v : 1);
  let turn = ix; if (mode === 'play') { // Kurshilfe: nicht in den Wind stellen, losgelassen auf gutem Kurs bleiben
    const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), o = Math.abs(off), sg = Math.sign(off) || 1; if (o > 2.05 && -turn * sg > 0) turn *= clamp((2.4 - o) / 0.35, 0, 1); if (Math.abs(ix) < 0.12) { if (o > 1.9) turn += sg * Math.min(0.6, (o - 1.9) * 2); else if (o < 0.95) turn -= sg * Math.min(0.5, (0.95 - o) * 1.5); } }
  if (craft.kite) { const off = wrap(P.yaw - Math.atan2(wdir.x, wdir.z)), o = Math.abs(off), sg = Math.sign(off) || 1; turn = ix;
    const go = sstep(3.8, P.foil > 0.5 ? 5.4 : 7, v), am = (bau().hoch + (kf() ? 0.17 * P.foil : craft.direct ? 0.02 : 0) - 0.06 * (P.zg = damp(P.zg || 0, zuGross(P.K), 1, dt)) - 0.12 * (P.zk = damp(P.zk || 0, zuKlein(P.K), 1, dt)) /* zu groß oder zu klein läuft er weniger Höhe */) * go, hi = lerp(1.66, P.tw ? 1.94 : 2.05, go) + am, keep = lerp(1.62, P.tw ? 1.87 : 1.98, go) + am, lo = lerp(1.5, 1.18, go); /* Höhe gibt es nur mit Fahrt: Wird das Board langsam, fällt es von selbst ab und nimmt neu Fahrt auf */
    if (P.jibe) P.rec = 1; else if (o > 1.63 || Math.abs(ix) > 0.12) P.rec = 0;
    if (o > hi - 0.3 && -turn * sg > 0) turn *= clamp((hi - o) / 0.3, 0, 1); if (-turn * sg > 0 && o > 1.5) turn *= 0.62; /* mit Zug an den Wind ziehen, nicht reißen */ if (!P.jibe && turn * sg > 0 && o < lo + 0.15 && Math.abs(ix) <= 0.5) turn *= clamp((o - lo + 0.15) / 0.3, 0, 1); /* weiter ausgelenkt will er halsen, das geht auch mit wenig Fahrt */ if (o > hi && !P.jibe) turn += sg * Math.min(0.5, (o - hi) * 3);
    if (Math.abs(ix) < 0.12) { if (P.jibe) turn = P.jibe; else if (o > keep) turn = sg * Math.min(0.5, (o - keep) * 3); else if (o < (P.rec ? 1.65 : lo)) turn = -sg * Math.min(0.7, ((P.rec ? 1.7 : lo) - o) * 2.2); } /* losgelassen bleibt der gewählte Kurs, nach der Halse geht es wieder leicht an den Wind */
    if (nachSprung() < 4 && !P.jibe && -turn * sg > 0) turn *= lerp(0.12, 1, sstep(90, 380, P.K.T)); /* nach der Landung erst laufen lassen und anluven, wenn der Kite wieder zieht */
    if (P.jibe && turn * P.jibe > 0) turn = halsBogen(P.jibe); /* angefangen läuft die Halse durch, egal wie weit der Stick ausgelenkt ist. Gegenlenken bricht sie ab */
    if (P.foil > 0.5) { const m = (P.jibe ? 0.55 : 0.7) * G / (Math.max(v, 3) * rate); turn = clamp(turn, -m, m); } /* auf dem Foil begrenzt die Schräglage den Bogen: je schneller, desto weiter, sonst kommt die obere Flügelspitze aus dem Wasser */ }
  if (P.wish) { const id = P.wish; P.wish = null; turnTo(id); } if (P.ws) turn = wasserstartStep(dt, v, ix, turn); else if (P.mv) turn = turnStep(dt, v, turn, rate); if (P.jb?.w) turn = P.jb.x < 2 * Math.PI - 1.65 ? -P.jb.s : 0; else if (P.jb?.a) turn = (P.jb.k ? P.jb.dreh < 2 * Math.PI - 0.45 : leeOff() * P.jb.s > -1.5) ? P.jb.s : 0; /* Halsen aus dem Menü lenkt das Spiel nach Lee */
  if (v < 1.6 && !P.jb?.w && !P.jb?.k && !(P.mv?.ph || P.mv?.id[0] === 'w')) { const up = Math.cos(P.yaw - Math.atan2(-wdir.x, -wdir.z)); if (up > 0.6) turn += Math.sign(Math.sin(P.yaw - Math.atan2(-wdir.x, -wdir.z))) * -0.8; }
  const carve = P.foil > 0.5 && !craft.kite; if (carve) { // Kurven fährt man über die Schräglage: erst umlegen, dann zieht das Brett herum. Je schneller, desto weiter der Bogen
    P.cb = damp(P.cb || 0, -turn * (P.jb?.w ? 0.86 : 0.93), 7.5, dt); P.yr = damp(P.yr, clamp(G * Math.tan(P.cb) / Math.max(v, 4), -2.5, 2.5), 14, dt); } else { P.cb = P.bank; P.yr = damp(P.yr, -turn * rate, 7, dt); } P.yaw += P.yr * dt;
  fx = Math.sin(P.yaw); fz = Math.cos(P.yaw); u = rvx * fx + rvz * fz; lat = rvx * fz - rvz * fx; if (sport !== 'kite') { const k = finne(v, P.foil); lat = damp(lat, (P.sq || 0) / k, k, dt); } /* P.sq: Seitendruck des Segels. Ihn hält die Finne nur, wenn sie ein paar Grad schräg läuft */ u += Math.abs(P.yr) * Math.abs(lat) * 0.1 * dt;
  const slope = P.sx * fx + P.sz * fz; let acc = -G * slope * (P.foil > 0.5 ? 0.35 : 0.5);
  let hike = 0, boom = 0.5, side = st.sideT || 1;
  if (sport === 'kite') { const q = fz * wdir.x - fx * wdir.z; /* Anteil quer zum Board, längs hält keine Kante */ [u, lat] = kiteBoard(dt, u, lat - (P.nl || 0) * q, fx, fz, iy, slope, P.sx * fz - P.sz * fx); P.nl = nachLee(dt); lat += P.nl * q; P.nx = P.nl * q * fz; P.nz = -P.nl * q * fx; if (dead > 0) return; acc = 0; hike = clamp(P.lean / 1.05, 0.05, 0.84); if (P.hz) hike = Math.max(hike, 0.3 + 0.54 * P.load); side = st.sideT; if (P.mv && !P.mv.stick) { const m = P.mv, w = m.id[0] === 'w'; if (m.id === 'w' && !direkt()) { if (!m.ph) u -= Math.min(Math.max(u, 0), (3 + 0.4 * u) * sstep(1.55, 2.05, Math.abs(leeOff())) * sstep(0.1, 0.6, m.t) * dt); lat *= Math.exp(-1.5 * dt); /* am Wind stemmt er die Kante ins Wasser und bremst */ hike = Math.min(hike, 0.12 + 0.1 * v); side = m.ph ? -m.sg : m.sg; } else if (w) { if (craft.direct) hike = Math.min(hike, m.ph ? 0.28 : 0.6); if (m.ph) u += ((P.foil > 0.5 ? 4.6 : 3.4) - u) * (m.id === 'wr' ? 2.4 : 1.3) * dt; /* mit Schwung bleibt er in der Wende auf dem Foil */ side = (w && m.ph ? m.t1 > 0.35 : false) ? -m.sg : m.sg; } else if (m.id[0] === 'h' && m.t > 0.4) { side = -m.sg; hike = Math.sign(leeOff()) === m.sg ? Math.max(hike * 0.8, clamp(Math.atan(v * Math.abs(P.yr) / G) * 0.95, 0, 0.8)) : Math.min(hike, 0.085 * v); if (m.id === 'hf' && Math.abs(leeOff()) < 0.9) hike = Math.min(hike, 0.2); /* zum Umsteigen steht er aufrecht */ } } }
  else {
    const ax = W.x - P.vx, az = W.z - P.vz, aw = Math.hypot(ax, az) || 1e-3, dot = (fx * ax + fz * az) / aw, cr = (fz * ax - fx * az) / aw, sinG = Math.abs(cr); if (sinG > 0.12) side = -Math.sign(cr); /* Wind kommt von dieser Seite */ side = jibing(dt, side);
    const wg = sport === 'wing', gw = wg ? P.gw = damp(P.gw || 0, P.jb?.w || fly ? 0 : iy, iy ? 3.2 : 4.5, dt) : 0, iz = wg ? 0 : iy; /* Wingfoil: Der Stick verlagert das Gewicht (P.gw, 1 ganz vorn), den Wing holt der Fahrer selbst dicht */ let pow = 0.82 + 0.24 * Math.max(0, iz); if (iz < -0.25) pow = Math.max(0, 0.82 + (iz + 0.25) * 1.2); if (wg) pow *= 1 - 0.75 * Math.max(0, gw) * (1 - P.foil); /* drückt er das Board aufs Wasser, öffnet er den Wing */ if (P.jb) pow *= 1 - (s.foil ? 0.12 : 0.7) * Math.sin(Math.PI * clamp((P.jb.q - 0.55) / 0.45, 0, 1)); /* beim Schiften steht kurz kein Druck im Segel */ if (P.jb?.w || P.jb?.k) pow *= lerp(0.25, 1, sstep(0.3, 1.1, Math.PI - Math.abs(leeOff()))); /* im Wind liegt der Wing flach über dem Kopf und bremst kaum */ if (sport !== 'kite' && a) pow *= 0.9; if (s.foil) { acc += pump(dt, v, P.foil > 0.5 ? Math.min(0, -gw) : -gw, a) * sstep(-0.95, -0.6, dot); const mehr = P.dk || 0; pow *= 1 + 0.35 * mehr; pow *= 1 - 0.8 * sstep(12.6 + 2 * mehr, 14.2 + 2 * mehr, v); /* der Fahrer öffnet den Wing, bevor es zu schnell wird */ } const cd = 0.17 + 0.95 * Math.max(0, dot) ** 2, q0 = s.K * lerp(0.57, 1, sstep(3.5, 8, v)) /* erst mit Fahrt liegt die Strömung an */ * rig * aw * aw * pow, press = q0 * (s.CL * Math.max(0, -dot) + 0.17 * sinG), hold = s.side * (1 + 0.6 * Math.max(0, iz)), q = q0 * Math.min(1, hold / Math.max(press, 0.01)), sd = Math.min(press, hold); /* Seitendruck: Mehr, als er mit dem Körper halten kann, lässt der Fahrer aus dem Segel. Finne und Foil bremsen, je mehr sie dagegenhalten. Darum ist Raumwind am schnellsten und Höhe kostet Fahrt */ acc += q * (s.CL * sinG + cd * dot) - Math.sign(u) * s.ind * sd * sd * sstep(0.5, 3, v); P.sq = clamp(sd * Math.sign(cr), -7, 7); hike = clamp(q * sinG * 0.26, 0, 1); boom = lerp(0.16, 1.25, sstep(-0.85, 0.9, dot));
    if ((P.jb?.w || P.jb?.k) && !s.foil) acc += 5 * sstep(sport === 'wing' ? 7 : 3.6, sport === 'wing' ? 5 : 2, u); /* der Schwung trägt das Brett durch den Wind */
    if ((P.jb?.w || P.jb?.k) && P.foil > 0.5) acc += 3 * sstep(6.6, 4.8, v); /* ohne Zug pumpt er mit den Beinen, damit das Foil trägt */
    const frei = P.B.dry > 0.04 && (P.up || P.foil > 0.5); P.foil = s.foil ? damp(P.foil, frei ? 1 : 0, frei ? 5 : 2.5, dt) : 0; /* ein Hüpfer über eine Welle ist noch kein Foilen */ const pl = Math.min(v, s.plane), dr = s.foil ? lerp(s.hump * v * v * (1 - 0.55 * clamp((v / LIFTV) ** 2, 0, 1)), foilBrems(), P.foil) : v < s.plane ? s.hump * v * v : Math.max(s.c0 + s.c2 * v * v, s.hump * pl * pl * Math.exp(-(v - s.plane) * 0.9)); acc -= Math.sign(u) * dr * (1 + Math.abs(P.yr) * lerp(0.18, 0.05, P.foil)); if (!s.foil) acc -= Math.sign(u) * 1.2 * seegang(dt) * sstep(9, 13, v); /* schnell durch raue See schlägt das Brett auf jede Welle, das kostet Fahrt. Das Foil fliegt darüber */ { const br = sport === 'wing' ? Math.max(0, P.gw) * (1 - P.foil) : -iy; if (br > 0.25) acc -= u * br * 0.35; if (sport === 'wing') acc -= u * P.foil * (0.09 * Math.max(0, -P.gw) * sstep(8, 5, v) + (P.jb ? 0 : 0.1) * Math.max(0, P.gw)); /* Gewicht hinten stellt den Flügel an: Langsam bremst das. Wer hoch fliegt, hat weniger Mast im Wasser und ist schneller */ }
  }
  if (s.foil) acc *= lerp(0.6, 0.95, P.foil); /* Board, Fahrer und mitgeschlepptes Wasser sind träge */ u += acc * dt; u = clamp(u, -2, 24); P.vx = u * fx + lat * fz + cwx; P.vz = u * fz - lat * fx + cwz;
  { shoal(dt, waves.height(P.x, P.z)); if (dead > 0) return; const [a, b, c, d] = SPOTS[spotKey].lim; if (P.x < a || P.x > b || P.z < c || P.z > d) reset('Zurück ins Revier', 'Hier endet die Karte'); }
  P.x += P.vx * dt; P.z += P.vz * dt; P.u = Math.hypot(P.vx, P.vz); if (mode === 'play') { rec('kmh', Math.round(P.u * 3.6)); }
  // Vertikale
  if (sport === 'kite' && !kf()) float(dt, Math.abs(u), y0); else swim(dt, Math.abs(u), y0, iy); if (P.air || dead > 0) return;
  // Absprung
  if (sport === 'kite') kiteJump(dt); else springen(dt); if (dead > 0 || P.air && sport !== 'kite') return;
  // Haltung
  st.sideT = side; st.side = P.jb ? lerp(P.jb.s, -P.jb.s, sstep(0.42, 0.88, P.jb.q)) : damp(st.side, side, 5, dt); st.jq = P.jb?.q || 0; st.js = P.jb?.s; st.jw = !!P.jb?.w; st.jd = !!P.jb?.duck; st.jh = !!P.jb?.heli; st.fs = P.fs; st.fp = P.fp || 0; if (sport === 'kite') stance(dt); if (sport === 'kite') { P.hv = (P.hv || 0) + ((hike - st.hike) * 42 - (P.hv || 0) * 9) * dt; st.hike = clamp(st.hike + P.hv * dt, 0, 1); } else st.hike = damp(st.hike, hike, 4, dt); st.boom = damp(st.boom, boom, 4, dt); st.gw = sport === 'wing' ? P.gw || 0 : 0; st.turn = damp(st.turn, -P.yr / 2, 8, dt); st.crouch = damp(st.crouch, clamp(P.load + 0.1 + Math.abs(P.svy) * 0.04, 0, 1), 8, dt); if (sport === 'kite') st.crouch = clamp(P.B.leg * 5 + P.load * 0.45 + P.sink * 0.5, 0, 1.8); else { const g = Math.hypot(1, P.u * P.yr / G) - 1; st.load = damp(st.load || 0, clamp(g, 0, 1.2), 7, dt); st.crouch = clamp((sport === 'wind' ? 0.12 : 0.28) + P.B.leg * 5 + P.load * 0.6 + st.load * 0.5, 0, 1.7); } /* Fliehkraft und Stöße drücken in die Knie */ st.lean = damp(st.lean || 0, P.cb || 0, 9, dt); st.bp = damp(st.bp || 0, 0, 9, dt); st.br = damp(st.br || 0, 0, 9, dt); st.fly = damp(st.fly || 0, 0, 7, dt); P.gr = damp(P.gr ?? 1, 1, 16, dt);
  if (P.dry > 0.35) { st.hike = damp(st.hike, 0.06, 5, dt); st.crouch = damp(st.crouch, 0.15, 5, dt); P.pit = damp(P.pit, 0, 5, dt); P.rol = damp(P.rol, 0, 5, dt); }
  const bank = sport === 'kite' ? P.foil > 0.5 ? clamp(Math.atan(P.u * P.yr / G) * 0.9, -0.6, 0.6) : craft.direct ? clamp(P.yr * 0.42 * Math.min(1, P.u / 5), ...(P.mv?.id === 'hf' && P.mv.ph ? [-0.25, 0.25] : [-0.6, 0.6])) : P.yr * 0.25 * Math.min(1, P.u / 5) : carve ? foilLage(P.cb) : clamp(Math.atan(P.u * P.yr / G) * 0.6, -0.5, 0.5); P.bank = damp(P.bank, bank, 8, dt); const edge = sport === 'kite' ? st.side * (st.hike * (P.foil > 0.5 ? 0.2 : craft.direct ? 0.3 : 0.42) + (P.hz ? (P.foil > 0.5 ? 0.08 : 0.24) * P.load : 0)) /* beim Laden kantet er immer stärker an */ : st.side * st.hike * (P.foil > 0.5 ? 0.2 : 0.03);
  const sl = P.foil > 0.5 ? 0.25 : 1; P.pit = -P.B.pitch - (P.nu || 0); P.rol = damp(P.rol, Math.atan((P.sx * fz - P.sz * fx)) * sl * 0.85 - P.bank - edge, 12, dt);
  if ((P.foil > 0.5 || P.B.wet > 0.15) && !(P.mv?.h > 0.1)) wakeFx(dt, fx, fz);
}
// Wasser unter Heck, Mitte und Nase des Kiteboards abtasten. Liefert die mittlere Strömung.
function probe() {
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); let cx = 0, cz = 0, sx = 0, sz = 0;
  for (let i = 0; i < 3; i++) { const l = (i - 1) * P.B.o.len, o = waves.surface(P.x + fx * l, P.z + fz * l, so2), p = P.B.pt[i], g = waves.ground(P.x + fx * l, P.z + fz * l) + 0.02; if (g > o.h) { const [a, b] = slopeAt(P.x, P.z, 2), k = Math.abs(waves.ground(P.x + a * 2, P.z + b * 2) - waves.ground(P.x - a * 2, P.z - b * 2)) / 4; o.h = g; o.sx = a * k; o.sz = b * k; o.vx = o.vz = o.ht = 0; } p.h = o.h; p.sl = o.sx * fx + o.sz * fz; p.rate = o.ht + o.sx * P.vx + o.sz * P.vz; cx += o.vx / 3; cz += o.vz / 3; sx += o.sx / 3; sz += o.sz / 3; }
  P.sx = sx; P.sz = sz; return [cx, cz];
}
// Seegang unterm Brett, 0 glatt bis 1 rau: wie heftig das Wasser unter der Fahrt steigt und fällt (P.svy), über gut eine halbe Sekunde gemittelt. Kabbelwasser zählt nicht
const seegang = dt => clamp((P.rauh = damp(P.rauh || 0, P.svy * P.svy, 1.5, dt)) - 0.15, 0, 1);
const so2 = {}, foilBrems = () => (P.hf ? P.hf.D : 0) / (MASS + P.B.o.mb); // Widerstand des Foils als Verzögerung
// Auf und Ab aller anderen Bretter mit demselben Schwimmkörper. Im Stand trägt das Volumen, in Fahrt der Gleitdruck, beim Wing das Foil
// Wingfoil: Unter LIFTV (m/s) schwimmt das Board, das Foil hängt ganz im Wasser. Mit Zügen am Wing kommt Fahrt ins Board.
// Knopf halten pumpt kräftig, sonst pumpt der Fahrer von selbst sanft. Auf dem Foil bringt Stick nach vorn weitere Züge
// Der vordere Flügel sitzt unten am Mast. FOILS: Mastlänge, Spannweite und Lage vor der Brettmitte in m, wie im Bild.
// Schräglage und Wellental heben ihn an die Oberfläche. Kommt er heraus, zieht er Luft und trägt nicht mehr
const FOILS = { kite: [0.89, 0.82, 0.06], wing: [0.89, 0.98, -0.06] };
function foilTiefe(F) { // Tiefe der Flügelmitte und der höheren Spitze unter dem Wasser
  const [m, sp, l] = FOILS[cfg.sport], ro = clamp(P.rol, -(P.jb?.w ? 0.4 : 0.7), P.jb?.w ? 0.4 : 0.7) /* in der Wende übertreibt das Bild die Schräglage, der Mast steht nie flacher */, sr = Math.sin(ro), cr = Math.cos(ro), sp_ = Math.sin(P.pit), cp = Math.cos(P.pit), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), z = -m * cr * sp_ + l * cp;
  F.m = waves.height(P.x + m * sr * fz + z * fx, P.z - m * sr * fx + z * fz) - (P.y - m * cr * cp - l * sp_);
  const e = Math.sign(sr) * sp / 2, a = m * sr + e * cr; F.hub = Math.abs(e * sr) * cp; F.s = waves.height(P.x + a * fz + z * fx, P.z - a * fx + z * fz) - (P.y - m * cr * cp - l * sp_ + F.hub); return F;
}
const stF = {}, fTf = {}, foilLage = cb => P.jb?.w ? cb * 0.9 : 0.6 * Math.tanh(cb * 1.5); // Schräglage des Boards in der Kurve: Der Fahrer lehnt sich weiter hinein als das Board, sonst hebt der Mast den Flügel aus dem Wasser
const GWR = 0.8, GWK = 1.6, LIFTV = 4.4, LIFTK = 4.2, HOT = 14.4, HOTK = 10.8; // LIFTK, HOTK: dasselbe fürs Foilboard am Kite
function pump(dt, v, iy, a) {
  if (!a) P.ph = false; else if (P.foil < 0.5) P.ph = true; // wer beim Abheben noch hält, lädt nicht gleich den Sprung
  /* Pump-Knopf: Jeder Zug drückt Luft unter den Wing. Der Druck P.dk schiebt und hebt das Foil. Halten zieht im gleichen Takt weiter */
  const hold = inp.pb || kraftTaste() || fly && P.foil < 0.5, fliegt = P.foil > 0.5, d0 = P.dk || 0; P.zt = Math.max(0, (P.zt || 0) - dt); P.zn = hold ? (P.zn ?? 0) - dt : 0;
  if ((inp.zug || hold && P.zn <= 0) && P.dry < 0.35 && !P.bre) { P.zn = 0.42; P.zt = 0.6; P.dk = Math.min(1.25, d0 + 0.23); snd.zug(P.dk); } inp.zug = false;
  P.dk = clamp((P.dk || 0) - (0.12 + 0.35 * d0 + (iy < -0.25 ? 1.5 : 0)) * dt, 0, fliegt ? 1.25 : 0.35); if (d0 < 0.68 && P.dk >= 0.68) tip(phone ? 'Zu viel Druck! Pause machen oder Stick nach vorn' : 'Zu viel Druck! Pause machen oder W drücken', 1.6);
  const on = P.dry > 0.35 ? 0 : P.ph || P.zt > 0 ? 1 : P.foil < 0.5 ? (iy > -0.25 ? (iy > 0.5 ? 0.8 : 0.42) : 0) : iy > 0.5 ? 0.26 : 0, q0 = st.pq || 0; st.pump = damp(st.pump || 0, on, 6, dt); st.pq = st.pump < 0.02 ? 0 : q0 + dt * (5.4 + 3.4 * on);
  if (Math.floor(q0 / 6.2832) !== Math.floor(st.pq / 6.2832) && st.pump > 0.6) snd.splash(0.05); return Math.max(0, Math.sin(st.pq)) * st.pump * (P.foil > 0.5 ? 3.6 : 4.6);
}
// Zu schnell: Das Foil trägt mehr, als der Fahrer wegdrücken kann. Das Board steigt und wippt, bis das Foil Luft zieht
function tooFast(dt, v, iy, y0) {
  const h0 = P.hot || 0, lim = kf() ? iy > 0.3 ? HOTK : HOTK + 1.5 : iy > 0.3 ? HOT : HOT + 2; P.hot = clamp(h0 + (P.foil < 0.5 ? -2 : v > lim ? Math.min(0.3, (v - lim + 0.4) * 0.4) : iy < -0.25 ? -1.8 : -0.7) * dt, 0, mode === 'play' ? 1.15 : 0.3);
  if (h0 < 0.12 && P.hot >= 0.12) tip(kf() ? 'Zu schnell! Power loslassen, sonst hebt das Foil aus' : cfg.sport === 'wing' ? (phone ? 'Zu schnell! Stick nach vorn, sonst hebt das Foil aus' : 'Zu schnell! W drücken, sonst hebt das Foil aus') : phone ? 'Zu schnell! Stick zurück, sonst hebt das Foil aus' : 'Zu schnell! S drücken, sonst hebt das Foil aus', 1.8); /* beim Kiten gibt es kein Vor und Zurück */
  if (!P.bre && (P.hot > 0.55 || (P.hot || 0) + (P.dk || 0) > 0.88) && fTf.m < 0.12) { P.zuviel = P.dk > 0.5; P.bre = 1e-3; P.bv = [P.vx, P.vz]; P.B.vy = P.B.vr = 1.8; snd.splash(0.5); for (let i = 0; i < 34; i++) puff(P.x + rr(0.5), y0 + 0.05, P.z + rr(0.5), P.vx * 0.6 + rr(2), 1 + Math.random() * 3, P.vz * 0.6 + rr(2), 0.1 + Math.random() * 0.25, 0.5 + Math.random() * 0.6); }
  const h = P.B.y - y0; const ft = fTf; P.fz = P.aus > 0 || ft.m < 0 ? P.fz || 0 : P.up && P.foil > 0.5 ? (P.fz || 0) + dt : 0; /* Zeit im Flug mit dem Flügel im Wasser. Wirft ihn beim Start nur eine Welle hoch, zählt das nicht */ P.aus = P.foil > 0.5 && ft.m < 0 ? (P.aus || 0) + dt : 0; if (!P.bre && P.aus > 0) { if (P.fz >= 0 && P.B.vr > 1.2 && h > (P.jb?.w ? 1.05 : 0.7) /* mitten in der Wende federt er kleine Hüpfer ab */ && !(P.dk > 0.6)) { if (kf()) { P.pw = 0.4; P.loops = P.lt = 0; } jump(P.B.vr); P.hop = kf(); P.load = P.rq = 0; return; } /* über den Kamm hinausgeschossen: ein echter Sprung */ const kb = Math.exp(-3 * dt * clamp((P.aus - 0.05) / 0.1, 0, 1)); P.vx *= kb; P.vz *= kb; /* Der Flügel ist aus dem Wasser: Er trägt nicht mehr und das Board fällt. Nur wenn er nach einem Wimpernschlag wieder eintaucht, fängt der Fahrer das ab */ if (P.fz > 0.6 && (P.aus > 0.22 || ft.m < -0.12 && P.B.vy > -1.5 /* fällt er schon zurück ins Wasser, fängt er es noch ab */)) { P.bre = 1e-3; P.bv = [P.vx, P.vz]; P.zuviel = P.dk > 0.5; P.kv = Math.abs(P.rol) > 0.42; snd.splash(0.5); } } // ohne Schwung ganz draußen: kein Auftrieb mehr
  if (cfg.sport === 'wing' && !P.bre && !P.air) { const hoch = P.foil > 0.5 && (P.go || 0) > 0.3 && fTf.m < 0.13; P.ho = hoch ? (P.ho || 0) + dt : Math.max(0, (P.ho || 0) - 0.5 * dt); /* eine Welle über dem Flügel rettet ihn nicht */ if (hoch && !(P.hoT > time)) { P.hoT = time + 4; tip(phone ? 'Das Foil kommt hoch! Stick nach vorn' : 'Das Foil kommt hoch! W drücken', 1.5); } if (P.ho > 1.1 && (fTf.m < 0.045 || P.ho > 2.4)) { P.bre = 1e-3; P.bv = [P.vx, P.vz]; P.zuviel = false; snd.splash(0.5); } } /* zu lange zu weit hinten: Der Flügel steigt durch die Oberfläche */
  if (P.bre) { // Das Foil zieht Luft: Der Auftrieb reißt ab, das Board bremst hart und die Nase schlägt ein. Der Körper behält sein Tempo und geht sofort über den Bug
    P.bre += dt; P.load = 0; const k = Math.exp(-4.5 * dt); P.vx *= k; P.vz *= k; st.bp = lerp(-0.16, 0.4, sstep(0.05, 0.24, P.bre)); st.fly = 0; if (P.bre > 0.24 || P.B.vy < 0 && P.B.y - y0 < 0.6) { P.B.vy = 0; crash('Foil aus dem Wasser'); const wg = cfg.sport === 'wing'; tip(P.zuviel ? 'Zu viel gepumpt: in kleinen Zügen pumpen, sonst fliegt das Foil raus' : wg && P.go > 0.2 ? 'Zu viel Gewicht hinten: Das Foil stieg aus dem Wasser. Gewicht nach vorn hält es unten' : P.hot > 0.4 ? (wg ? 'Zu schnell gewesen: vorher das Gewicht nach vorn nehmen' : 'Zu schnell gewesen: vorher Stick zurücknehmen') : P.kv ? 'In der Kurve kam das Foil raus: flacher einlenken, dann bleibt der Flügel im Wasser' : wg ? 'Das Foil kam über der Welle raus: vor dem Kamm nicht pumpen und das Gewicht nach vorn' : 'Das Foil kam über der Welle raus: vor dem Kamm nicht pumpen und den Stick zurück', 3); } }
}
function swim(dt, v, y0, iy) {
  const B = P.B, o = B.o, sport = cfg.sport, pl = sstep(3, 6.5, v), W0 = MASS * G, w0 = B.dry; let up = 0, trim = 0.02, lift;
  if (sport === 'wind') { trim = 0.02 + 0.06 * pl; up = 0.16 * W0 * st.hike; } else { const wg = sport === 'wing', gw = wg ? P.gw || 0 : 0; if (wg) iy = 0; // Foil: Auftrieb wächst mit dem Quadrat der Fahrt. Der Fahrer hält die Höhe über dem geglätteten Wasser, nahe der Oberfläche reißt die Strömung ab
    /* der Fahrer liest die Welle voraus: Das Foil folgt der Dünung und glättet nur die kleinen Wellen */ const yv = P.up ? waves.ahead(P.x + P.vx * 0.16, P.z + P.vz * 0.16, 0.16) : y0, f0 = P.fw ?? y0, rauh = clamp((P.rau || 0) / 1.3 - 0.15, 0, 1); P.fw = Math.max(damp(f0, yv, P.up ? (yv > f0 ? 6 - 3.5 * rauh : 6) : 5, dt), P.up ? yv - 0.12 : -9); /* in rauem Wasser schluckt er die Kämme und folgt nur den Tälern, sonst fällt er hinter dem Kamm ins Leere */ const fr = (P.fw - f0) / dt; P.fr = damp(P.fr || 0, clamp(fr, -4, 1.4 - 0.8 * rauh), 12, dt); P.rau = damp(P.rau || 0, Math.abs(fr), Math.abs(fr) > (P.rau || 0) ? 4 : 0.5, dt); /* je steiler die See, desto tiefer fährt er, und durch hohe Kämme schneidet er hindurch */ const LV = (kf() ? LIFTK : LIFTV) + (gw > 0 ? 1.5 : 0.7) * gw; /* Gewicht hinten: Das Foil hebt früher ab. Gewicht vorn hält das Board auf dem Wasser */ P.go = wg && P.up ? (P.go || 0) + (-gw * GWR - (P.go || 0) * GWK) * dt : damp(P.go || 0, 0, 4, dt); /* P.go: so weit hebt oder senkt das Gewicht die Flughöhe. Je weiter der Stick, desto schneller */ P.up = v > (P.up ? LV - (kf() ? 1 : 0.4) : LV); P.hg = damp(P.hg || 0, P.up ? 0.5 - (sport === 'wing' ? 0.24 : 0.19) * clamp(P.rau / 1.3 - 0.15, 0, 1) : 0, P.up ? 1.8 : 1.3, dt); const hot = Math.max(P.hot || 0, ((P.dk || 0) - 0.62) * 2), dr = P.dk || 0, bot = B.y, [fm, fs] = FOILS[sport], ba = Math.min(P.jb?.w ? 0.4 : 0.7, Math.max(Math.abs(P.rol), Math.abs(foilLage(P.cb || 0)))), eng = Math.max(P.jb ? 0.38 : 0.3, fm * Math.cos(ba) - fs / 2 * Math.sin(ba) - 0.08 - (sport === 'wing' ? 0.14 : 0.04) * sstep(0.2, 0.5, ba)) /* in Schräglage fährt er tiefer, sonst kommt die obere Spitze heraus */, zv = (P.hot || 0) + dr, tgt = P.fw + Math.min(Math.min(P.hg, eng) + (P.hot || 0) * 0.42 + dr * (sport === 'wing' ? 0.5 : 0.38), fm - 0.24 + Math.max(0, zv - 0.6)) + P.go /* Druck und Tempo heben das Board. Bis zur Warnung hält er den Flügel trotzdem unter Wasser, danach nicht mehr */ + Math.max(0, hot) * 0.05 * Math.sin(time * 11) + 0.07 * clamp(iy, -1, 1) - 0.22 * P.load, ft = foilTiefe(fTf), deep = clamp(ft.m / 0.1, 0, 1) * (ft.s < 0 ? clamp(0.5 + 0.5 * ft.m / Math.max(ft.hub, 0.02), 0, 1) : 1); /* dicht unter der Oberfläche trägt der Flügel weniger, eine Spitze in der Luft trägt gar nicht */ const hf_ = P.hf ||= new Foil(FLUEGEL[sport]), nass = (P.dep ?? 3) > 0.75 && !P.bre ? deep : 0, cb = Math.cos(Math.min(ba, 0.6)); /* in Schräglage trägt nur ein Teil des Auftriebs nach oben */ up = kf() ? Math.min(P.K.T * P.K.k.y, (P.hz ? 0.8 : 0.45) * W0) : 0.12 * W0 * st.hike; let zu = 0; if (P.up && !P.bre) for (const t of [0.2, 0.35, 0.5]) zu = Math.max(zu, bot + B.vy * t - 0.36 * G * t * t - waves.ahead(P.x + P.vx * t, P.z + P.vz * t, t) - (fm * Math.cos(ba) - 0.27)); /* fällt die Welle gleich steil ab, drückt er das Board schon vorher runter. Mit zu viel Druck oder Tempo gelingt das nicht */ const soll = (MASS + o.mb) * (G + (tgt - bot) * 18 - (B.vy - (P.up ? P.fr : 0)) * 6.6 - 45 * zu * (1 - clamp(((P.hot || 0) + dr - 0.35) * 2.5, 0, 1))) - up; { const wy = waves.strom(P.x, P.z, Math.max(0.1, ft.m), stF).w; lift = hf_.step(dt, soll / cb, v, B.vy, P.up ? wy : 0, nass, P.up ? -0.5 * MASS * G : 0, 9e3); lift.L *= cb; lift.hi *= cb; lift.d *= cb; if (!P.up) lift.lo = 0; } /* im Flug kann er das Foil auch nach unten drücken, so folgt er dem Wellenrücken */ trim = 0.03 + 0.05 * (1 - pl) + 0.05 * Math.max(0, hot) * Math.sin(time * 11 + 1) + 0.035 * (st.pump || 0) * Math.sin(st.pq || 0) + clamp(B.vy * 0.05, -0.06, 0.1); P.nu = damp(P.nu || 0, P.up ? clamp(hf_.th - 0.05, -0.07, 0.13) : -0.05 * gw, 10, dt); /* das Board zeigt den Anstellwinkel: Zum Abheben nimmt er die Nase hoch, mit Tempo stellt er es wieder flach */ for (const p of B.pt) p.sl *= 1 - 0.85 * P.foil; }
  B.step(dt, v, MASS, up, trim, 0, lift); P.y = B.y + o.h; P.gvy = B.vr; if (hf()) { tooFast(dt, v, sport === 'wing' ? -(P.gw || 0) : iy, y0); if (dead > 0 || P.air) return; } if (P.dep < 0.3) P.y = Math.max(P.y, waves.ground(P.x, P.z) + 0.05);
  if (w0 > 0.08 && B.slam > 1.5 && v > 3) { const n = Math.min(30, B.slam * 6), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, l = rr(o.len); puff(P.x + fx * l + fz * s * 0.28, P.y, P.z + fz * l - fx * s * 0.28, P.vx * 0.5 + fz * s * (1 + Math.random() * 2.4), 0.8 + Math.random() * 2, P.vz * 0.5 - fx * s * (1 + Math.random() * 2.4), 0.07 + Math.random() * 0.18, 0.35 + Math.random() * 0.5); } snd.splash(clamp(B.slam / 14, 0.05, 0.4)); }
  if (sport === 'wind' && B.dry > 0.05 && B.vr > 1.3 && P.y - y0 > 0.25 && v > 6) { jump(B.vr); P.load = P.rq = 0; } // über die Kante der Welle hinaus: Das Brett hebt von selbst ab
}
// Wenden und Halsen beim Windsurfen und Wingfoilen aus dem Menü (TURNS_S, TURNS_W). Das Spiel lenkt dabei selbst, den Ablauf führt jibing.
// Wende: durch den Wind, ohne die Füße zu bewegen. Aus der normalen Stellung holt der Fahrer den Fußwechsel danach nach, aus Toeside steht er danach richtig.
// P.tw: Er fährt Toeside, die Füße bleiben verkehrt herum stehen. J.a: Halse, die das Spiel lenkt. J.duck: Der Wing wechselt früh und tief. J.k: voller Kreis nach Lee. J.halt: danach Toeside bleiben. J.heli: Helitack, das Segel schlägt nach dem Wind über den Bug herum
// J.nass: Das Board kam vom Foil oder aus dem Gleiten, dafür gibt es weniger Punkte
function segelWende(d) {
  if (P.air || dead > 0 || P.dry > 0.2 || P.jb) return false; const id = d.id, wende = id[0] === 'w' || id === 'ht'; if (S().foil ? P.foil < 0.5 || P.u < LIFTV : P.u < (wende ? 3.5 : 7)) { tip(S().foil ? 'Dafür brauchst du Fahrt auf dem Foil' : wende ? 'Erst etwas Fahrt aufnehmen' : 'Dafür musst du gleiten: erst mehr Fahrt aufnehmen', 1.8); return false; }
  const off = leeOff(), x = Math.abs(off), s = Math.sign(off) || 1; absetzen();
  if (id[0] === 'f') { if (P.fp > 0) return false; P.tw = !P.tw; P.fd = 0; add(d.pts, d.n, P.tw ? 'Zug auf den Zehen' : 'wieder normal'); return true; }
  P.jb = wende ? { s, q: 0.01, go: false, t: 0, w: true, heli: id === 'ht', x, x0: Math.min(x, 2.6), d } : { s, q: 0.01, go: false, t: 0, T: 0, a: true, duck: id === 'dj', k: id === 'k', halt: id === 'hi', dreh: 0, d }; tip(d.t, 2.4); return true;
}
// Halse beim Windsurfen und Wingfoilen. Bis vor den Wind folgt der Ablauf dem Kurs, dann schiftet der Fahrer in einem Zug. Liefert die Seite, auf der er steht
function jibing(dt, side) {
  if (st.sideT === undefined) st.sideT = st.side = P.fs = side; const old = st.sideT, off = leeOff(), foil = !!S().foil, nass = foil ? P.foil < 0.5 : P.u < S().plane, wie = foil ? 'mit dem Board auf dem Wasser' : 'aus dem Gleiten gefallen'; let J = P.jb, now = side; P.fs ??= old;
  if (!J && P.dry < 0.35 && Math.abs(off) < 1.9 && (side !== old || off * old > 0 && off * old < 1.1 && P.yr * old < -0.3)) J = P.jb = { s: old, q: 0.01, go: false, t: 0 };
  if (J?.k) { // Foil 360: ein voller Kreis nach Lee. Der Wing schwebt über dem Kopf und kommt auf derselben Seite wieder herunter
    J.t += dt; J.dreh += Math.abs(P.yr) * dt; now = J.s; if (foil && nass) J.nass = true; /* durch den Wind gleitet kein Windsurfer */ const rum = J.dreh > 2 * Math.PI - 0.45; { const m = (foil ? 1.2 : 0.55) * dt; J.q += clamp((rum ? 0 : 0.5) - J.q, -m, m); }
    if (P.dry > 0.35 || J.t > 14) P.jb = null; else if (rum && J.q < 0.03) { P.jb = null; add(J.nass ? 80 : J.d.pts, J.d.n, J.nass ? wie : foil ? 'auf dem Foil durchgezogen' : 'einmal rundherum'); }
  } else if (J?.w) { // Wende: bis in den Wind folgt der Ablauf dem Kurs, dahinter greift er um. x läuft über den Wind (π) hinweg weiter
    const x = J.x = off * J.s > 0 ? off * J.s : 2 * Math.PI + off * J.s; J.t += dt; now = J.s; if (foil && nass) J.nass = true;
    if (!J.go) { const to = x < Math.PI ? 0.4 * clamp((x - J.x0) / (Math.PI - J.x0), 0.02, 1) : 0.4 + 0.15 * clamp((x - Math.PI) / 0.4, 0, 1); J.q += clamp(to - J.q, -1.2 * dt, 1.2 * dt); J.go = x > Math.PI + 0.3 && J.q > 0.42; } else J.q += dt * 0.47;
    if (J.q > 0.7) now = -J.s; if (P.dry > 0.35 || J.t > 8) P.jb = null; else if (J.q >= 1) { P.jb = null; P.fd = 1.1; P.tw = false; /* aus Toeside steht er jetzt richtig, sonst wechselt er gleich die Füße */ add(J.nass ? 60 : J.d?.pts || 150, J.d?.n || 'Wende', J.nass ? wie : foil ? 'auf dem Foil durch den Wind' : 'durch den Wind'); }
  } else if (J) {
    const x = off * J.s; now = J.s; if (J.a) { J.T += dt; if (nass) J.nass = true; } if (!J.go) { const to = x > 0 ? 0.4 * clamp(1 - x / 1.1, 0.02, 1) : 0.4 + 0.15 * clamp(-x / 0.5, 0, 1); J.q += clamp(to - J.q, -1.2 * dt, 1.2 * dt); if (x < 0.05) J.t += dt; }
    if (P.dry > 0.35 || J.T > 10 || !J.a && !J.go && (x > 1.15 && J.q < 0.06 || x > 1.6)) P.jb = null; /* doch nicht gehalst */ else if (!J.go && (J.duck ? x < 0.75 /* Duck Jibe: Der Wing wechselt schon vor dem Wind */ : J.q > 0.42 && (x < -0.45 || J.t > 1.1 && x < -0.08))) J.go = true;
    else if (J.go) { J.q += dt * 0.45 / (foil ? 0.95 : 0.8); if (J.q > 0.7) now = -J.s; if (J.q >= 1) { P.jb = null; P.fd = 1.1; if (foil) P.tw = !P.tw && !!J.halt; if (J.a) add(J.nass ? Math.round(J.d.pts * 0.4) : J.d.pts, J.d.n, J.nass ? wie : foil ? 'auf dem Foil durchgefahren' : 'im Gleiten durchgefahren'); } }
  }
  /* Fußwechsel: beim Windsurfen mitten in der Kurve, auf dem Foil erst, wenn der Wing auf der neuen Seite zieht */
  const want = !P.jb ? (foil && P.tw ? -now : now) : foil || P.jb.k ? P.fs : P.jb.q > 0.42 ? -P.jb.s : P.jb.s; if (P.fp > 0 || P.fs !== want) { if (foil && P.fd > 0 && !(P.fp > 0)) P.fd -= dt; else if ((P.fp = (P.fp || 0) + dt / (foil ? 0.42 : 0.5)) >= 1) { P.fs = -P.fs; P.fp = 0; } }
  return now;
}
// Sprung-Skala: P.hl zählt, wie lange der Knopf gehalten ist, P.hz die Zeit des Zeigers (0: Skala aus), P.load ist die Spannung an dieser Stelle.
// Liefert beim Loslassen die Güte aus WERT, solange gehalten wird null
let skX = 0, skT = 0; // Stelle des Zeigers, und wie lange er nach dem Loslassen noch steht
const bahn = () => craft.kite ? BAHN_KITE : BAHN;
function absetzen() { P.anl = P.hz = P.hl = P.load = P.rq = 0; P.neu = false; P.ab = P.kw = null; P.k0 = undefined; }
function halten(dt) {
  if (P.neu) { P.neu = false; P.hl = 1e-3; } if (!P.hl) return null;
  if (P.hd) { P.hl += dt; P.hz += dt; if (P.hz >= LAEUFE * bahn()) { absetzen(); tip('Im grünen Bereich loslassen', 2); return null; } skX = zeiger(P.hz, bahn()); P.load = spannung(skX); return null; }
  if (!P.hz) return null; skT = 0.95; const z = zone(skX), w = WERT[z]; absetzen(); if (z === 'frueh') tip('Zu früh losgelassen: bis Grün halten', 2.4); return w;
}
// Zu spät: Der Absprung verreißt, und er geht kopfüber nach vorn
function kopfueber(text) {
  const v = Math.hypot(P.vx, P.vz), k = Math.max(1, 2.5 / Math.max(v, 0.01)); P.bre = 1; P.bv = v > 0.3 ? [P.vx * k, P.vz * k] : [Math.sin(P.yaw) * 2.5, Math.cos(P.yaw) * 2.5]; crash(text);
}
function verreisst() { kopfueber('Zu spät abgesprungen'); tip(craft.kite && !freestyle() ? 'Der Kite stand schon hinter dir: bei Grün loslassen' : 'Bei Grün loslassen', 3); }
// Landen: Es zählt, wie viel Zeit nach dem letzten Trick blieb (Tricks.urteil in js/tricks.js). Sprünge ohne Trick, Hüpfer über Wellen und Aerials landen immer.
function aufgesetzt(art) { // true: gestürzt
  P.lm = null; if (art === 'sturz') { kopfueber('Mitten im Trick gelandet'); if (mode === 'play') tip('Der Trick war nicht fertig: früher starten oder höher springen', 4); return true; }
  const r = P.lm = LANDUNG[art] && { art, ...LANDUNG[art] }; if (r) { P.vx *= r.fahrt; P.vz *= r.fahrt; if (art === 'wackelt') { shake = Math.max(shake, 0.25); st.crouch = 1; } } return false;
}
// Heliloop: Kurz vor der Landung zieht der Loop-Knopf statt des Kiteloops einen engen Kreis über dem Fahrer. Er setzt ihn weich ab und bringt Extrapunkte. Wer den Kiteloop noch nicht hat, darf im ganzen Sinkflug.
const HELIPUNKTE = 150, HELISINK = 2.2, heliGeht = () => { if (!craft.kite || !imSprung() || P.pop || P.ae || P.K.loop || P.heli || P.vy > -0.5 || P.maxh < 2) return false; const t = leftAir(); return t > 0.15 && t < (loopFrei() ? 0.9 : 9); };
function heliloop() { P.heli = true; P.lq = false; P.ld = null; P.neu = false; P.hd = true; /* der Tipp lädt nicht gleich den nächsten Sprung */ startLoop(P.K, 'heli'); }
// Absprung ohne Kite: Treffer, Level und Anlauf zählen wie beim Kiten (hoeher, schwung). Dazu Wind, Revier und der Druck aus dem Pumpen.
// steigt: Tempo nach oben (m/s) bei Güte w und Treffer t, höchstens so viel, wie Profis schaffen: rund 10 m beim Windsurfen und 9 m mit dem Wing
const steigMax = () => S().foil ? 9 : 10, mal = (w, t) => (w === 1 ? hoeher(sprungLevel(), t) : 1) * schwung(fahrtR(), sprungLevel(), t);
const steigt = (w, t) => S().jump * Math.sqrt((SPOTS[spotKey].hub ?? 1) * mal(w, t)) * (0.45 + 0.55 * w) * clamp(wms / 9.3, 0.75, 1.3), deckel = (w, t) => steigMax() * clamp(Math.sqrt(mal(w, t)), 1, 1.3);
// Auf See wartet der Fahrer nach dem Loslassen einen Moment, ob ihn die nächste Welle hebt.
function springen(dt) {
  if (P.ph || P.jb?.q > 0.3 || P.jb?.w) return absetzen();
  if (P.ab === null || P.ab === undefined) {
    const w = halten(dt); if (w === null) return; if (w < 0) return verreisst(); const g = w === 0.5 ? gelbWert(skX) : w, t = w === 1 ? treffer(skX) : 0; skR = fahrtR(); P.ab = [steigt(g, t), deckel(g, t)];
  }
  takeoff(dt);
}
function takeoff(dt) {
  const [vy, max] = P.ab;
  P.rq = (P.rq || 0) + dt; if (waves.u.uHs.value > 0.6 && P.rq < 0.28 && P.gvy < 0.8) return; absetzen();
  jump(vy + (hf() ? 1.6 * (P.dk || 0) : 0) + Math.max(0, P.gvy) * (S().foil ? 1.25 : 1.6), max);
}
// Auf und Ab des Kiteboards: Auftrieb, Beine, Aufsetzen. Hohe Hüpfer über einen Kamm werden zum richtigen Flug.
function float(dt, v, y0) {
  const B = P.B, w0 = B.dry; B.step(dt, v, MASS, Math.max(Math.min(P.K.T * P.K.k.y, (P.hz ? 0.8 : 0.45) * MASS * G), 0.9 * MASS * G * (st.auf || 0) /* wer im Wasser sitzt, schwimmt selbst */, 0.86 * MASS * G * (P.carry = P.mv && !P.mv.stick ? 1 : Math.max(0, (P.carry || 0) - dt * 0.5)) * sstep(4.6, 3, v) * lerp(0.3, 1, Math.min(1, B.wet * 2))) /* beim Wenden trägt der Kite, solange die Fahrt fehlt. Hebt eine Welle das Board heraus, setzt er es wieder ab */ /* wer nicht springen will, drückt das Board mit den Beinen über den Kamm */, 0.08 + 0.17 * P.sink, 0.21 * Math.sin(0.12 + 0.42 * st.hike) * P.edge); if (st.wende || P.wz > 0) { const h = (B.pt[1].rate || 0) + 0.5; B.vy = Math.min(B.vy, h); B.vr = Math.min(B.vr, h); } /* im Stand taucht das Board ein. Mit den Beinen fängt er ab, dass es wieder herausschießt */ P.y = B.y + 0.03 + Math.min(B.deep, 0.09) * (1 - P.sink) + (P.mv?.h || 0) + (st.auf || 0) * clamp(B.deep - 0.06, 0, 0.35) /* sitzend trägt ihn die Weste */; /* im Gleiten verdrängt das Board das Wasser über sich */ P.gvy = B.vr; if (P.dep < 0.3) { P.y = Math.max(P.y, waves.ground(P.x, P.z) + 0.05); P.sink = damp(P.sink, 0, 6, dt); }
  if (w0 > 0.06 && B.slam > 1.6) { const n = Math.min(26, B.slam * 5), fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; puff(P.x + fx * rr(0.6) + fz * s * 0.2, P.y, P.z + fz * rr(0.6) - fx * s * 0.2, P.vx * 0.5 + fz * s * (1 + Math.random() * 2), 0.8 + Math.random() * 1.8, P.vz * 0.5 - fx * s * (1 + Math.random() * 2), 0.06 + Math.random() * 0.16, 0.35 + Math.random() * 0.45); } snd.splash(clamp(B.slam / 14, 0.05, 0.4)); }
  if (B.dry > 0.35 && P.y - y0 > 1 && !P.hz && !(P.mv && !P.mv.stick)) { P.pw = 0.4; P.loops = 0; jump(B.vr); P.hop = true; }
}
function jump(vy, max = steigMax()) { absetzen(); P.hop = P.pop = false; P.ae = P.lm = null; P.heli = false; P.big = 1; P.rampe = 0; P.ra = []; if (!craft.kite) vy = Math.min(vy, max); /* an einer brechenden Kante schießt die Wellenbewegung kurz hoch, ohne eigenen Absprung geht es trotzdem nicht über 5 bis 6 m */ if (P.jb) { st.side = st.sideT = P.jb.q > 0.5 ? -P.jb.s : P.jb.s; P.jb = null; st.jq = 0; } P.dk = (P.dk || 0) * 0.3; P.tk = new Tricks(liste()); P.zug = 0; P.ld = null; P.ln = 0; P.um = false; P.slow = 0; P.air = 1e-3; P.vy = P.v0 = vy; P.ga = S().grav || G; P.y0 = P.y; P.maxh = 0; snd.splash(0.35); for (let i = 0; i < 16; i++) puff(P.x + rr(0.3), P.y, P.z + rr(0.3), P.vx * 0.5 + rr(1), 1 + Math.random() * 2.4, P.vz * 0.5 + rr(1), 0.12 + Math.random() * 0.2, 0.5 + Math.random() * 0.5); }
function airStep(dt, y0, ix, iy) {
  const sport = cfg.sport, foil = hf(), wind = sport === 'wind', aw = Math.hypot(W.x - P.vx, W.z - P.vz), top = clamp((P.v0 || 4) / 5, 0.45, 1.1); // Segel und Wing tragen einen Teil des Gewichts, vor allem im Sinkflug
  P.air += dt; P.ga = G - (wind ? Math.min(2.6, aw * aw * 0.012) : S().foil ? Math.min(3.6, aw * aw * 0.018) : 0) * (P.vy < 0 ? 1 : 0.55); P.vy -= P.ga * dt; { P.vx += (W.x - P.vx) * 0.07 * dt; P.vz += (W.z - P.vz) * 0.07 * dt; }
  P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; const h = P.y - y0, left = leftAir(), soon = P.vy < 0 && left < 0.32, s = st.sideT || 1; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1)); tricks(dt, ix, iy); const busy = P.tk.rot ? 0.3 : 1;
  /* Ablauf: Heck stößt ab und der Bug steigt, am Scheitel hängt der Fahrer mit angezogenen Beinen am Rigg und das Brett kippt den Wind unter sich, zur Landung setzt zuerst das Heck auf */
  const nose = P.air < 0.3 ? 0.62 : soon ? (foil ? 0.1 : 0.2) : P.vy > 0 ? 0.42 : 0.26, tilt = soon ? 0 : 0.34; st.bp = damp(st.bp || 0, -nose * top * busy, P.air < 0.3 ? 11 : 6, dt); st.br = damp(st.br || 0, s * tilt * top * busy, 5, dt); st.fly = damp(st.fly || 0, soon ? 0.35 : 1, soon ? 7 : 9, dt); P.gr = damp(P.gr ?? 0, 0, 9, dt);
  P.pit = damp(P.pit, soon ? -0.02 : -0.1 * top, 5, dt); P.rol = damp(P.rol, !soon ? -s * 0.1 * top : 0, 4, dt); st.crouch = damp(st.crouch, P.air < 0.1 ? 0 : soon ? 0.15 : 1.15, P.air < 0.1 ? 20 : 9, dt); st.hike = damp(st.hike, soon ? 0.4 : 0.8, 5, dt); st.boom = damp(st.boom, soon ? 0.45 : 0.14, 6, dt); st.gw = P.gw = damp(P.gw || 0, 0, 5, dt); st.turn = damp(st.turn, 0, 4, dt); st.lean = damp(st.lean || 0, 0, 4, dt); st.load = 0; st.air = 1; P.foil = foil ? 1 : 0; P.yr = P.cb = 0;
  if (P.vy < 0) P.yaw += clamp(wrap(Math.atan2(wdir.x, wdir.z) - P.yaw), -1, 1) * dt * 0.22; // zur Landung etwas abfallen
  if (foil ? h <= 0.5 && P.vy < -0.5 || h < 0.08 : h <= 0.04 && P.vy < 1) {
    const T = P.air, H = P.maxh, im = -P.vy, art = P.tk.urteil(), half = P.tk.half, seq = P.tk.seq; st.air = 0; calm(); P.air = 0; P.want = null; P.load = P.rq = 0; const o = P.B.o; P.B.reset(P.y - o.h, P.vy, foil ? 0.1 : -P.pit - st.bp * 0.5); st.bp *= 0.5; P.fw = y0; P.hf?.reset(clamp(P.vy / Math.max(P.u, 2), -0.6, 0) + 0.13); /* zur Landung stellt er den Flügel in die Flugbahn, sonst reißt die Strömung sofort ab */ splash(P.x, y0, P.z, 8 + im * (foil ? 2 : 4), 1.2 + im * 0.32); snd.splash(clamp(im / 9, 0.2, 1)); ruck(im / 9); einschlag(im * (foil ? 0.45 : 1)); P.gvy = P.svy = 0; P.py = y0; P.tk.rot = null;
    if (half) return void aufgesetzt('sturz'); if (im > 3.2 && y0 - waves.ground(P.x, P.z) < 0.2) return crash('Auf dem Sand gelandet'); const k = clamp(1 - im * 0.013, 0.86, 1); P.vx *= k; P.vz *= k; if (P.um) { P.vx *= -0.55; P.vz *= -0.55; P.um = false; } /* nach der halben Drehung rutscht das Board kurz und fährt in der Gegenrichtung weiter */ if (aufgesetzt(art)) return; landed(H, T, seq);
  }
}
// Kicker: Eine steile Welle im Weg ist eine Rampe. Alle 0,1 s sucht wellenVoraus auf dem Weg der nächsten 2,4 Sekunden alle Hänge, die das Board hinauffährt.
// P.ra merkt sie sich: zeit, zu der er fast oben ist, und Stärke k (0 bis 1) aus Steigen (m/s) und Hub vom Tal bis zum Kamm (m)
const VOR = 24;
function wellenVoraus(dt) {
  if ((P.rt2 = (P.rt2 || 0) - dt) > 0) return; P.rt2 = 0.1; const alt = (P.ra || []).filter(r => r.zeit > time - 0.2); P.ra = alt; if (kf() || P.dry > 0.2 || P.u < 6) return void (P.ra = []);
  const h = []; for (let i = 0; i <= VOR; i++) h.push(waves.voraus(P.x + P.vx * i * 0.1, P.z + P.vz * i * 0.1, i * 0.1));
  for (let a = 0; a < VOR; a++) {
    if (h[a + 1] <= h[a]) continue; let b = a + 1, steil = h[b] - h[a]; while (b < VOR && h[b + 1] > h[b]) { steil = Math.max(steil, h[b + 1] - h[b]); b++; } const hub = h[b] - h[a], k = sstep(1.5, 3, steil * 10) * sstep(0.5, 1.5, hub); let o = a + 1; while (h[o] < h[a] + 0.7 * hub) o++; const zeit = time + (o - (h[o] - h[a] - 0.7 * hub) / (h[o] - h[o - 1])) * 0.1, r = alt.find(r => Math.abs(r.zeit - zeit) < 0.35);
    if (r) { if (a > 0) r.zeit = zeit; r.k = Math.max(r.k, k); } /* dieselbe Welle. Ist er schon im Hang, fehlt der untere Teil: Dann gilt, was vorher zu sehen war */ else if (k > 0.1 && b < VOR) alt.push({ zeit, k }); a = b;
  }
}
const kicker = (von, bis) => (P.ra || []).filter(r => r.k > 0.3 && r.zeit - time > von && r.zeit - time < bis).sort((a, b) => b.k - a.k)[0];
// Können, Treffer, Anlauf und Kicker vervielfachen zusammen die Höhe. Bis 2 zählt alles voll, darüber immer weniger: Mit allem zusammen sind es rund 25 m
const RAMPE = { 12: 0.5, 18: 0.6, 25: 0.85, 33: 1.9 }, gesamt = m => m < 2 ? m : 2 + 0.6 * (1 - Math.exp((2 - m) / 0.6));
// Absprung: Der Kite muss tragen (lift = Zug nach oben / Gewicht), die Kante liefert den Pop
// Pop: Beim Freestyle bleibt der Kite tief, die Kante allein schleudert ihn hoch. Er trägt dabei gut die Hälfte des Gewichts (POPG statt G), so rechnet auch airLeft
const POPG = 4.5, popTempo = (w, t) => 3.2 + 1.35 * w + 0.45 * t * w + 0.05 * sprungLevel();
function flachSprung(w, t, k = 1) { P.pw = Math.max(0.12, w); P.toff = P.lift; jump(popTempo(w, t) * k); P.pop = true; P.zug = w; P.loops = 0; snd.whoosh(); }
function kiteJump(dt) {
  const K = P.K; if (freestyle() || aufWelle()) P.ra = []; else wellenVoraus(dt); if (K.stall || K.s > 0.8) { if (P.pr) tip('Ohne Zug kein Sprung: erst die Leinen straffen', 1.4); return absetzen(); } if (K.loop || P.mv && !P.mv.stick) return absetzen(); // erst die Technik zu Ende fahren
  const f = P.kw ? P.kw.f : fahrtR(); let w = P.kw ? 1 : halten(dt), kick = 0; if (w === null) return; if (w < 0) return verreisst(); const t = w === 1 ? treffer(skX) : 0; if (w) skR = f;
  if (w && aufWelle()) { const r = P.wv; flachSprung(w === 0.5 ? gelbWert(skX) : w, t, 0.86); P.ae = r; return; }
  if (w && !P.kw && freestyle()) return flachSprung(w === 0.5 ? gelbWert(skX) : w, t);
  const r = !P.kw && w === 1 && kicker(-0.2, 1.3); if (r) { P.kw = { f, r, bis: time + 1.5 }; P.hz = BAHN_KITE / 2; P.load = 1; } // bei Grün losgelassen, und die Rampe kommt: Kite im Zenit halten und auf der Kante bleiben, bis er oben ist
  if (P.kw) { skT = 0.6; if (P.kw.r.zeit > time && time < P.kw.bis && P.B.dry < 0.25) return; kick = P.kw.r.k * lerp(0.5, 1, t); } /* auch am Kicker zählt, wie genau er Grün trifft */
  if (w === 0.5) w = gelbWert(skX); P.pw = Math.max(0.12, w); const M = (w === 1 ? hoeher(sprungLevel(), t) : 1) * schwung(f, sprungLevel(), t);
  const l = clamp(Math.max(P.lift, 0.95 * w), 0, 1.6), side = Math.max(clamp((P.pull || 0) / 800, 0, 1), w) /* mit voller Kante hält er bis zum Schluss dagegen, die Leinen sind geladen */, pop = (1 + (craft.direct ? 2.5 : 3.6) * side * P.edge) * clamp(l, 0.25, 1.1) + Math.max(0, P.gvy) * 0.6; P.toff = l; jump(Math.max(pop, 2.6) * lerp(0.6, { 12: 1.32, 18: 1.47, 25: 1.5, 33: 1.53 }[cfg.wind], P.pw) * bau().H * (kf() ? 0.86 : 1) * Math.sqrt(SPOTS[spotKey].hub ?? 0.93) * M ** 0.5 + 4 * kick * bau().H); P.big = gesamt(M * (1 + RAMPE[cfg.wind] * kick)); P.rampe = kick; P.zug = w; P.loops = 0; K.sheet = Math.max(K.sheet, lerp(0.5, 0.85, P.pw)); snd.whoosh();
}
// Tricks in der Luft: linker Stick links Backroll, rechts Frontroll, hoch Grab, runter Board-off. Halten hängt weitere Rollen an.
const airLeft = h => (P.vy + Math.sqrt(P.vy * P.vy + 9 * Math.max(0, h))) / 4.5; // geschätzte Zeit bis zum Wasser
const leftAir = () => { const h = Math.max(0, P.y - waves.height(P.x, P.z)); return craft.kite ? airLeft(h) : (P.vy + Math.sqrt(P.vy * P.vy + 2 * (P.ga || G) * h)) / (P.ga || G); };
// Trick wählen: im Menü, mit den Zifferntasten oder am Stick. Vor dem Absprung gewählt startet er von selbst
function choose(id) {
  const d = trick(liste(), id); if (!d) return; /* vorgemerkt, bevor die Liste wechselte */ if (!frei(d)) return nachLevel(id); if (!P.air) { P.want = P.want === id ? null : id; return; }
  if (d.loop) { const k = d.rot ? 'rot' : d.pose ? 'pos' : ''; if (P.K.loop || P.lq || P.tk[k]) return; if (leftAir() < d.min * (k ? 0.8 : 1) || k && !P.tk.start(id, leftAir())) return late(); P.tk.lr.push(id); P.tk.any = true; P.lq = true; P.ld = d; P.ln = d.loop; return; }
  if (P.tk.start(id, leftAir())) P.tk.any = true; else late();
}
function tricks(dt, ix, iy) {
  const k = P.tk, m = Math.max(Math.abs(ix), Math.abs(iy)), dir = m < 0.55 ? '' : Math.abs(ix) >= Math.abs(iy) ? (ix < 0 ? 'L' : 'R') : iy > 0 ? 'U' : 'D', id = dir && amStick()[dir]?.id;
  if (!dir) k.armed = true; else if (k.armed && id) { choose(id); k.armed = false; } if (P.want && P.air > 0.06 && (P.want !== 'l' || P.air > 0.15)) { const w = P.want; P.want = null; choose(w); }
  k.mut = imSprung() && !P.ae && P.maxh > 1.2; k.step(dt, leftAir(), id); Object.assign(st, k.w); st.spinB = k.spin; st.flipB = k.flip; st.gr = k.griff; st.hp = k.hp; st.tic = k.hand; if (k.um) { k.um = 0; P.yaw = wrap(P.yaw + Math.PI); st.sideT = -(st.sideT || 1); st.side = st.sideT; P.fs = st.sideT; k.q = null; P.um = true; }
}
// Wertung nach der Landung
function landed(H, T, seq, aerial = false) { // aerial: wieder auf derselben Welle gelandet
  P.lz = time; const lm = P.lm; P.lm = null;
  if (mode !== 'play') return; const hm = Math.round(H * 10) / 10, dez = v => String(v).replace('.', ','); fahrt?.sprung(hm, seq); if (!seq.length && !(H > 1.1) && !aerial) return;
  if (hm > 3.5) life.cheer(); const r = rate(P.tk.sport, seq, H > 10 ? 'Big Air' : H > 7 ? 'Riesensprung' : 'Sprung'), rc = rec('hoehe', hm); /* immer derselbe Sprung bringt nur die halbe Erfahrung */ const q = seq.join(); P.nochmal = q && q === zuletzt; zuletzt = q; if (aerial) { r.name = seq.length ? `Aerial mit ${r.name}` : 'Aerial'; r.pts += WELLENPUNKTE.Aerial; } add(Math.round((H * 30 + T * 20 + r.pts) * (lm?.mal ?? 1) + (P.heli ? HELIPUNKTE : 0)), r.name, `${dez(hm.toFixed(1))} m, ${dez(T.toFixed(1))} s Luft${P.rampe ? ', Kicker' : ''}${r.mul > 1 ? `, Kombi ×${dez(r.mul)}` : ''}${{ perfekt: ', perfekt gelandet', wackelt: ', wacklig gelandet' }[lm?.art] || ''}${P.heli ? ', Heliloop' : ''}${rc && hm > 2 ? ' (Rekord)' : ''}`); rec('punkte', score); save(); P.nochmal = false;
}
let zuletzt = '';
const calm = () => { for (const n of ['grab', 'off', 'one', 'hang', 'shove', 'foot', 'ral', 'pass', 'hf', 'spinB', 'flipB', 'kante']) st[n] = 0; };
// Kiteloop: Der Kite fliegt einen Kreis mit festem Radius, der zur Kitegröße passt. Die Nase zeigt immer entlang der Bahn.
// Der Kreis startet dort, wo der Kite gerade ist, und wandert mit dem Wind in die Powerzone.
const loopR = K => 2.3 * Math.sqrt(K.A) * bau().R * ({ mega: 1.3, heli: 0.42 }[K.art] || 1), lC = V(), lE = V(), lP = V();
function startLoop(K, art) { K.art = art; K.fahr = false; const rho = loopR(K) / LINE; K.loop = art === 'contra' ? -K.ks : K.ks; K.lt = 0; K.lv = Math.max(15, K.v.length()); K.lc = V().crossVectors(K.k, K.h).multiplyScalar(K.loop * Math.sin(rho)).addScaledVector(K.k, Math.cos(rho)).normalize(); snd.whoosh(); }
function loopFly(K, dt, C) {
  const R = loopR(K), rho = R / LINE, wl = wms, vr = Math.max(kR.dot(K.k), wl * 0.45); K.lv = damp(K.lv, clamp((17 + vr * 2.7) * (1.32 - 0.5 * K.k.y), 20, 48), 7, dt); /* abwärts durch die Powerzone am schnellsten, oben am langsamsten */ const a = K.lv / R * dt; lP.copy(K.k);
  kQ.setFromAxisAngle(K.lc, K.loop * a / Math.cos(rho * 0.5)); K.k.applyQuaternion(kQ);
  const vor = 0.16; lC.copy(wdir).multiplyScalar(0.66); lC.y = K.art === 'mega' ? 0.66 * Math.tan(0.16 + rho) : 0.74; /* beim Megaloop taucht er bis auf Höhe des Fahrers */ if (K.art === 'heli') { lC.copy(wdir).multiplyScalar(0.4); lC.y = 0.92; } /* der Heliloop bleibt klein und hoch über dem Fahrer */ lC.x += -wdir.z * K.loop * vor; lC.z += wdir.x * K.loop * vor; lC.normalize().sub(K.lc); const l = lC.length(), m = Math.min(l, 13 / LINE * dt * Math.min(1, 0.25 + Math.abs(K.lt))); if (l > 1e-4) { lE.copy(K.lc); K.lc.addScaledVector(lC, m / l).normalize(); K.k.add(lC.copy(K.lc).sub(lE)); }
  lE.copy(K.k).addScaledVector(K.lc, -K.k.dot(K.lc)).normalize(); K.k.copy(K.lc).multiplyScalar(Math.cos(rho)).addScaledVector(lE, Math.sin(rho)); K.v.copy(K.k).sub(lP).multiplyScalar(LINE / dt); K.v.addScaledVector(K.k, -K.v.dot(K.k));
  K.h.lerp(lE.copy(K.v).normalize(), 1 - Math.exp(-dt * 14)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); K.turn = K.loop * K.lv / R; K.lt += K.turn * dt; K.va = Math.hypot(vr, K.lv); K.T = damp(K.T, Math.min(4200, 0.5 * RHO * K.A * C * K.va * K.va * LOOPP * (K.art === 'mega' ? 1.2 : 1) * bau().Z * lerp(0.3, 1, sstep(0.95, 0.6, K.k.y))), 14, dt); if (K.art === 'heli') K.T = Math.min(K.T, 1.1 * MASS * G); /* er trägt ihn, reißt ihn aber nicht wieder hoch */
}
// Downloop in Fahrt: eine durchgehend glatte Bahn. Der Kite fliegt aus seinem Platz am Fensterrand los, der Kreis wandert dabei ein Stück in die Powerzone und auf der letzten halben
// Runde zurück, sodass der Kite dort herauskommt, wo er weiterfliegt, mit der Nase schon richtig. Der Weg des Kreises bleibt kurz, sonst schnipst die Nase an den Umkehrstellen herum. Gerechnet wird im Windfenster des Fahrers (x nach Lee, y hoch, z zur Fahrtseite), denn der Fahrtwind dreht es nach vorn.
// K.lv: Tempo des Kites selbst, nicht das auf dem Kreis, K.lr: Winkel bis zum Ende der letzten Runde, K.raus: ab diesem Winkel geht es zurück (0: noch nicht). Mitten des Kreises: K.c0 am Anfang, K.cp in der Powerzone, K.c1 am Ende
const wendig = K => (P.hz ? 1.6 : P.mv?.kite !== undefined || P.ws?.kite !== undefined ? 1.7 : P.jibe ? 1.15 : 0.7 + 0.9 * (P.sk || 0)) / Math.sqrt(K.A) * bau().T * Math.min(K.va + 4 * (P.sk || 0), K.v.length() + 4 + 5 * (P.sk || 0)) * lerp(0.3, 1, sstep(0, 90, K.T)); // Drehrate bei vollem Einschlag
const downR = K => 0.7 * loopR(K), LPOW = V(0.3, 0.5, 0.81).normalize(), LPARK = V(0.25, 0.675, 0.695).normalize(), lA = V(), lB = V(), lT = V(), lZ = V();
const insFenster = (a, v, sd) => a.set(v.x * K_.x + v.z * K_.z, v.y, (v.z * K_.x - v.x * K_.z) * sd), ausFenster = (a, v, sd) => { const { x, y, z } = v; return a.set(K_.x * x - K_.z * z * sd, y, K_.z * x + K_.x * z * sd); }, K_ = V();
const kante = (a, k) => a.copy(K_).negate().addScaledVector(k, K_.dot(k)).normalize(); // Nase zum Fensterrand
function startDownloop(K) {
  K.art = ''; K_.set(K.fx = K.wx, 0, K.fz = K.wz).normalize(); const sd = K.ks, rho = downR(K) / LINE, mitte = (a, k, h, r = rho) => a.crossVectors(k, h).multiplyScalar(K.loop * Math.sin(r)).addScaledVector(k, Math.cos(r)); K.loop = sd; K.fahr = true; K.lt = 0; K.raus = 0; K.dm = sd; K.lsd = sd; K.lv = K.v.length(); K.T0 = clamp(Math.max(K.T, 0.85 * (K.zp || 0) * sstep(1.5, 5.5, wKite(K))), 250, 1100); /* gemessen am Zug in ruhiger Fahrt: Auch aus dem Stand oder einem Windloch heraus zieht der Loop richtig */ K.tr0 = K.trim ?? 0.6;
  K.erst = true; K.lc = mitte(V(), K.k, K.h, rho * LOOPENG).normalize(); K.c0 = insFenster(V(), K.lc, sd); K.cp = V().lerpVectors(K.c0, LPOW, 0.6).normalize(); { const y = Math.max(K.cp.y, Math.sin(rho + 0.22)), q = Math.sqrt((1 - y * y) / (1 - K.cp.y * K.cp.y)); K.cp.set(K.cp.x * q, y, K.cp.z * q); } /* große Kites fliegen größere Kreise: hoch genug, dass das Flügelende nicht ins Wasser kommt */ ausFenster(lA, LPARK, sd); K.c1 = insFenster(V(), mitte(lB, lA, kante(lT, lA)).normalize(), sd);
  kante(lT, K.k); K.lr = 6.2832 - clamp(K.loop * Math.atan2(lE.crossVectors(lT, K.h).dot(K.k), lT.dot(K.h)), -1.2, 1.2); snd.whoosh(); // zeigt die Nase anfangs schon weiter, ist die Runde kürzer
}
function downloop(K, dt, C) {
  K.fx = damp(K.fx, K.wx, 2.5, dt); K.fz = damp(K.fz, K.wz, 2.5, dt); K_.set(K.fx, 0, K.fz).normalize(); /* geglättet: Schlägt das Board auf eine Welle, springt der Fahrtwind, der Kite soll das nicht mitmachen */ const wl = wKite(K); let t = Math.abs(K.lt); const rho = downR(K) / LINE * (K.erst ? lerp(LOOPENG, 1, sstep(0, 2.8, t)) : 1); /* er kippt eng über die Flügelspitze ab und holt dann aus */ if (!K.raus && t > Math.PI && !loopTaste()) { if (t < 4.2) K.raus = t; } /* erst spät losgelassen: eine Runde fliegt er noch */
  if (!K.raus && t >= K.lr) { t -= K.lr; K.lr = 6.2832; K.c0.copy(K.cp); K.lt = K.loop * t; K.erst = false; }
  const rest = K.raus ? sstep(0, 1.7, K.lr - t) : 1; ausFenster(lZ, (K.raus ? lA.lerpVectors(K.cp, K.c1, sstep(K.raus, K.lr, t)) : lA.lerpVectors(K.c0, K.cp, sstep(0, Math.PI, t))).normalize(), K.lsd);
  const zone = sstep(0, 0.5, K.k.dot(K_)); /* 0 am Fensterrand, 1 tief in der Powerzone */ K.lv = damp(K.lv, lerp(8, Math.min(clamp(2.6 * wl, 12, 19) * (1.22 - 0.45 * K.k.y) * (0.9 + 0.2 * zone), 5.6 * downR(K)), rest), lerp(6, 4, rest), dt); /* am Rand kippt er langsam an, unten durch die Powerzone ist er am schnellsten */ lP.copy(K.k);
  /* Der Kreis bewegt sich mit. So schnell auf dem Kreis, dass der Kite insgesamt genau K.lv fliegt */ lE.crossVectors(K.lc, K.k).multiplyScalar(K.loop).normalize(); lC.copy(lZ).sub(K.lc).multiplyScalar(LINE / dt); const q = lE.dot(lC), um = Math.max(0.3 * K.lv, -q + Math.sqrt(Math.max(0, q * q - lC.lengthSq() + K.lv * K.lv))), a = um / (LINE * Math.sin(rho)) * dt;
  kQ.setFromAxisAngle(K.lc, K.loop * a); K.k.applyQuaternion(kQ); K.k.add(lC.multiplyScalar(dt / LINE)); K.lc.copy(lZ); lE.copy(K.k).addScaledVector(K.lc, -K.k.dot(K.lc)).normalize(); K.k.copy(K.lc).multiplyScalar(Math.cos(rho)).addScaledVector(lE, Math.sin(rho));
  K.v.copy(K.k).sub(lP).multiplyScalar(LINE / dt); K.v.addScaledVector(K.k, -K.v.dot(K.k)); K.h.lerp(lE.copy(K.v).normalize(), (1 - Math.exp(-dt * 14)) * sstep(1, 8, K.v.length())); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); K.turn = K.loop * a / dt; K.lt += K.loop * a;
  const vr = Math.max(kR.dot(K.k), wl * 0.45), fahrt = lerp(LOOPFAHRT, 1, sstep(1.7, 0.7, P.u / wl)), zieh = K.zh = sstep(0.05, 0.45, K.k.dot(K_)) * sstep(0.85, 0.45, K.k.y); /* tief im Fenster und unten zieht er */ K.va = Math.hypot(vr, K.lv); K.dm = clamp(K.turn / wendig(K), -1.8, 1.8); /* so weit müsste er dafür lenken */ /* Zug: abwärts durch die Powerzone am stärksten, aber nie weg. Je schneller das Board im Vergleich zum Wind fährt, desto weniger schiebt der Loop */
  K.T = damp(K.T, Math.min(4200, Math.max(K.T0 * (0.72 + LOOPZUG * zieh * fahrt * bau().Z), 0.5 * RHO * K.A * C * K.va * K.va * 0.42 * sstep(1.7, 0.7, P.u / wl) * bau().Z * lerp(0.3, 1, sstep(0.95, 0.6, K.k.y)))), 6, dt);
  if (K.raus && Math.abs(K.lt) >= K.lr) { K.loop = 0; K.fahr = false; K.d = K.dm; K.trim = K.tr0; /* die Bar steht wieder wie vor dem Loop, sonst fehlte danach sekundenlang der Zug */ K.lz = time; }
}
const LOOPZUG = 1, LOOPFAHRT = 0.7, LOOPENG = 0.5, LOOPLAUF = 0.25; // Downloop in Fahrt. LOOPZUG: so viel mehr zieht der Kite unten in der Powerzone als vor dem Loop. LOOPFAHRT: so viel davon bleibt, wenn das Board schon schneller fährt als der Wind. LOOPENG: Am Anfang ist der Kreis so viel enger
const LOOPP = 0.65; // Zug, am stärksten unten in der Powerzone
const late = () => tip('Dafür bist du schon zu tief', 1);
function kiteAir(dt, y0, ix, iy) {
  const K = P.K, k = K.k, h0 = P.y - y0; P.air += dt; P.nl = P.nx = P.nz = 0; /* in der Luft rutscht nichts */ if (P.pr && !P.hop) { if (heliGeht()) heliloop(); else if (!P.K.loop || K.art !== 'heli') P.lq = true; } if (P.lq && !K.loop && P.air > 0.12) { P.lq = false; const d = P.ld; P.ld = null; if (!d && !frei(trick(liste(), 'l'))) nachLevel('l'); else if (P.vy < 0 && airLeft(h0) < 0.55) tip('Für den Loop bist du zu tief', 1.2); else startLoop(K, d?.art); } P.after = Math.max(0, (P.after || 0) - dt);
  const heli = !!K.loop && K.art === 'heli', runde = K.loop && !heli; // runde: ein Kiteloop, der zieht
  const L = K.T / MASS, hub = P.vy > 0 && !P.hop ? lerp(0.66, 0.9, P.pw) * P.big ** 0.3 * (SPOTS[spotKey].hub ?? 0.93) * lerp(1, 0.25, sstep(0.7, 1.15, (P.y - waves.height(P.x, P.z) + P.vy * P.vy / 9) / ({ 12: 5, 18: 7.5, 25: 9.5, 33: 11 }[cfg.wind] * bau().H / bau().B ** 0.4 * (SPOTS[spotKey].hub ?? 1) ** 1.6 * P.big))) /* auch eine Böe hebt ihn nicht beliebig hoch, das schaffen nur Können, Anlauf und eine Welle als Kicker */ : 1 /* kurzer Druck: kleiner Sprung. Im Binnenland reißt der böige Wind nach oben ab */, rx = P.vx - W.x, rz = P.vz - W.z, rv = Math.hypot(rx, P.vy, rz) * 0.42 / MASS; const yank = runde ? 0.9 : 1; P.vx += (L * k.x * yank - rx * rv) * dt; P.vz += (L * k.z * yank - rz * rv) * dt; P.vy += (P.pop && !runde ? -POPG : L * k.y * (yank < 1 ? 0.42 : hub) - G - P.vy * rv) * dt; P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; P.u = Math.hypot(P.vx, P.vz); const dw = P.vx * wdir.x + P.vz * wdir.z - wms * (runde ? 1 : P.after ? 0.85 : 0.62); if (dw > 0) { const br = runde ? 5 : 2.4; P.vx -= wdir.x * dw * br * dt; P.vz -= wdir.z * dw * br * dt; } { const cr = P.vx * wdir.z - P.vz * wdir.x, over = Math.abs(cr) - (P.hop ? 20 : 8.5); if (over > 0) { const q = Math.sign(cr) * over * 5 * dt; P.vx -= wdir.z * q; P.vz += wdir.x * q; } } // schneller als der Wind treibt niemand ab
  if (kf() && P.foil > 0.5 && P.u < 5.6) { P.vx += Math.sin(P.yaw) * 6 * dt; P.vz += Math.cos(P.yaw) * 6 * dt; } // Landehilfe: genug Fahrt, um wieder aufs Foil zu kommen
  if (P.ae && !K.loop) mitWelle(dt);
  const h = P.y - y0; P.maxh = Math.max(P.maxh, P.y - Math.max(y0, P.y0 - 1));
  { const v0 = P.heli ? -HELISINK : runde ? Math.max(-5, -h / ((6.28 - Math.abs(K.lt)) * loopR(K) / K.lv + 0.5)) : -5 * bau().B; // im Loop reicht die Höhe bis zum Ende der Runde
    if (P.vy < v0) P.vy += Math.min(K.loop ? 30 : 18, (v0 - P.vy) * 6) * dt; if (runde) shake = Math.max(shake, clamp(K.T / 4200, 0, 1) * 0.32); } // Landehilfe im einfachen Modus: Der Kite fängt dich ab
  if (!P.hop || P.tk.rot || P.tk.pos) { if (!craft.direct) P.tw = false; P.umst = 0; P.mv = null; P.jibe = 0; } stance(dt); /* im Sprung stellt er sich wieder normal hin */ const soon = P.vy < 0 && h < 3.2; tricks(dt, ix, iy); if (runde) P.tk.ruhe = 0;
  if (P.vy < 0 && !P.hop) P.yaw += clamp(wrap(Math.atan2(P.vx, P.vz) - P.yaw), -1, 1) * dt * 1.6; // zur Landung vor den Wind
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), kx = k.x * fz - k.z * fx, kz = k.x * fx + k.z * fz, g = Math.min(1.3, L / 8); // Der Körper pendelt unter dem Trapezhaken
  P.rr += ((-Math.asin(clamp(kx, -1, 1)) * 0.8 * g - P.rol) * 17 - P.rr * 2.8) * dt; P.rol += P.rr * dt; P.pp = (P.pp || 0) + ((Math.asin(clamp(kz, -1, 1)) * 0.6 * g + (soon ? -0.12 : 0.05) - P.pit) * 17 - (P.pp || 0) * 2.8) * dt; P.pit += P.pp * dt;
  if (craft.direct) { const frei = !P.tk.pos && !P.tk.rot; st.kante = damp(st.kante || 0, frei && (K.loop || P.after > 0.5) ? 0.9 : 0, 7, dt); } /* im Kiteloop hält er das Brett an der Kante fest */ st.crouch = damp(st.crouch, soon ? 0.3 : clamp(0.9 - Math.max(0, L / G - 1) * 0.35, 0.35, 0.9), 5, dt); st.hike = damp(st.hike, 0.1, 4, dt); st.air = 1; P.yr = 0; P.sink = 0;
  const lh = kf() && P.foil > 0.5 && P.u > LIFTK ? 0.42 : 0.03; /* mit Fahrt landet er auf dem Foil */ if (h <= lh && P.vy < (lh > 0.1 ? -0.3 : 1)) {
    if (lh > 0.1) { y0 = P.y; P.fw = y0 - h; P.fr = P.rau = 0; P.hg = h; P.up = true; } st.air = 0; const T = P.air, H = P.maxh, im = -P.vy; if (runde && K.loop && Math.abs(K.lt) > 4 && !P.hop) P.loops++; const art = P.tk.urteil(P.loops), seq = P.tk.fertig(P.loops); calm(); P.tk.rot = null; P.air = 0; P.want = null; P.y = y0; P.loops = 0; if (!P.hop) { P.rec = 1; if (!heli) K.loop = 0; /* den Heliloop fliegt er zu Ende */ inp.lb = false; keys.KeyF = keys.KeyL = 0; /* nach der Landung zählt erst ein neuer Druck */ } P.rr = P.pp = 0; P.B.reset(P.y, -im, -P.pit); P.hf?.reset(clamp(-im / Math.max(P.u, 2), -0.6, 0) + 0.1); splash(P.x, y0, P.z, 10 + im * 5, 1.5 + im * 0.35); snd.splash(clamp(im / 8, 0.15, 1)); ruck(im / 8); einschlag(im * (kf() ? 0.45 : 1)); P.gvy = P.svy = 0; st.crouch = clamp(0.35 + im * 0.09, 0, 1);
    if (im > 4.5 && y0 - waves.ground(P.x, P.z) < 0.2) return crash('Auf dem Sand gelandet'); if (im > 11) return crash('Zu hart gelandet'); if (aufgesetzt(art)) return; const loss = clamp(1 - im * 0.022, 0.75, 1); P.vx *= loss; P.vz *= loss; if (trick(P.tk.sport, seq.at(-1) || 'l').toe) P.tw = true; landed(H, T, seq, aerialEnde());
  }
}
// ---------- Wellenritt ----------
// Wer Richtung Strand fährt und eine Welle erwischt, reitet sie ab (P.wv), ohne Knopf. Es endet, wenn sie ausläuft, das Weißwasser ihn einholt, er springt oder über den Kamm weiterlenkt. Läuft sie aus,
// dreht ihn das Spiel wieder aufs Meer hinaus (P.kehr), jede Lenkung bricht das ab. P.wp: so viele Sekunden nimmt er danach keine neue. Welle und Linie rechnet js/wellenritt.js.
// P.wv: n Nummer der Welle, dir Seite, zu der es geht, s Seite zum Wind, U Tempo am Hang, gut Sekunden auf der grünen Welle, nass Sekunden im Weißwasser, q Takt der losen Leinen, wy Höhe der kleinen Wellen
const rittTief = () => hf() ? 0.72 : tief() + 0.3, windYaw = () => Math.atan2(wdir.x, wdir.z), bucht = () => { const b = SPOTS[spotKey].bucht; return !!b && P.z > b.z; }, brandung = () => waves.s.mode === 1 && !bucht();
const rittFrei = () => mode === 'play' && !fly && !(dead > 0) && !P.air && !P.ss && !P.ws && !P.mv && !P.jibe && !P.bre && !P.hz && P.dry < 0.2 && !(P.jb && (P.jb.go || P.jb.d || P.jb.q > 0.35)) && !(craft.kite && (P.K.down > 0 || P.K.stall || P.K.loop));
// Wird es in den nächsten t Sekunden zu flach? Von der Welle aus braucht er noch Platz, um abzudrehen
const flachVoraus = t => waves.ground(P.x + P.vx * t, P.z + P.vz * t) > -Math.max(0.5, hf() ? 0.6 : tief() + 0.2);
function hinaus() { const b = windYaw(), [y] = [b + 1.5, b - 1.5].sort((p, q) => Math.cos(p) - Math.cos(q) + (Math.abs(wrap(p - P.yaw)) - Math.abs(wrap(q - P.yaw))) * 0.2); P.kehr = { yaw: wrap(y), t: 9 }; }
const lenkeAuf = (yaw, max = 1) => clamp(-wrap(yaw - P.yaw) * 2.2, -max, max);
function welleSuchen(dt, ix) { // liefert die Lenkung
  if (mode !== 'play' || fly || P.ss) return ix; P.wp = Math.max(0, (P.wp || 0) - dt);
  if (P.kehr) { const k = P.kehr; if (P.air && Math.abs(ix) < 0.12) return ix; /* ein Hüpfer am Kamm bricht das Wenden nicht ab */ k.t -= dt; if (Math.abs(ix) > 0.12 || k.t < 0 || P.hz || Math.abs(wrap(k.yaw - P.yaw)) < 0.3) P.kehr = null; else return clamp((wrap(P.yaw - windYaw()) - wrap(k.yaw - windYaw())) * 2.2, -1, 1); /* immer über Lee, durch den Wind käme er nicht */ }
  if (P.wv || P.wp > 0 || !brandung() || Math.cos(P.yaw) < 0.25 || !rittFrei()) return ix; // nur wer zum Strand hin fährt, will eine Welle
  const dir = richtung(wdir, Math.sin(P.yaw)), s = Math.sign(wrap(dir * TRIMM - windYaw())) || 1;
  if (leeOff() * s > 0 && Math.abs(wrap(dir * TRIMM - P.yaw)) < 1.3) { const w = fahrbar(waves, P, rittTief()), o = w && waves.swell(P.x, P.z, so), R = waves.u.uRitt.value; if (w && (R.x === w.n ? R.z === dir : o.on < 0.05 || dir > 0)) { if (R.x !== w.n) waves.reite(w.n, o.on < 0.05 ? P.x - 24 * dir : o.xp, dir, Math.min(3.4, 1.3 + 0.9 * waves.s.H)); welleAuf(w, dir, s); } } /* bricht sie schon, läuft sie nach +x */
  return ix;
}
function welleAuf(w, dir, s) {
  absetzen(); P.jb = P.mv = null; P.jibe = P.jt = P.sk = P.ov = P.nl = P.nx = P.nz = P.hot = P.dk = 0; P.up = hf(); st.jq = 0; st.sideT = s;
  P.wv = { n: w.n, dir, s, t: 0, U: Math.max(5, P.u), gut: 0, nass: 0, turns: 0, q: 0, wy: P.y - waves.swell(P.x, P.z, so).h - (craft.kite ? 0 : P.B.o.h), pts: 0 };
  if ((welleAuf.n = (welleAuf.n || 0) + 1) < 3) tip(`${phone ? 'Stick' : 'A und D'}: zum Strand gibt Tempo, zurück geht es hoch zum Kamm. Halten bringt dich über den Kamm hinaus`, 5); snd.whoosh();
}
function welleWertung() { // schreibt die Sekunden auf der grünen Welle gut, liefert sie
  const r = P.wv; if (!r) return 0; const n = Math.round(r.gut); if (n > 1) rec('welle', n); return n;
}
function welleEnde(gewollt, text) { // zurück in die normale Fahrt
  const r = P.wv; if (!r) return; const n = welleWertung(), foil = hf(); P.wv = null; waves.u.uRit2.value.z = waves.s.vp; P.B.reset(P.y - (craft.kite && !kf() ? 0.03 : P.B.o.h)); P.fw = P.fr = 0; P.fw = waves.height(P.x, P.z); P.hg = foil ? 0.45 : 0; P.up = foil; P.hf?.reset(0.06); P.py = 0; P.svy = P.gvy = P.cb = 0; P.aus = P.hot = P.ho = 0; P.fz = -1.5; /* zwei Sekunden lang fängt er ab, wenn das Foil an der steilen Welle Luft zieht */ if (craft.kite) P.K.neu = time; /* erst wieder Zug aufbauen */
  if (n > 1) { add(n * 20 + r.turns * 30, text || 'Welle abgeritten', `${n} s${r.turns ? `, ${r.turns} ${r.turns > 1 ? 'Turns' : 'Turn'}` : ''}`); rec('punkte', score); save(); } else if (text) say(text);
  P.wp = gewollt ? 4 : 2; if (!gewollt) hinaus(); if (craft.kite && cfg.kite !== 'wave' && n > 1 && !welleEnde.gesagt) { welleEnde.gesagt = true; tip('Mit dem Wave-Kite geht es ruhiger: Er schwebt mit. Andere Kites sacken ab und rucken an den Leinen', 5); } else if (!gewollt) tip('Und wieder hinaus zur nächsten Welle', 2.4);
}
// Die Lippe schlägt ein und wirft Gischt hoch, vom Kamm reißt der Wind Schleier ab
function brandungFx(dt, r, S) {
  const R = waves.u.uRitt.value, a = waves.u.uRit2.value.x, F = r.fx ||= { a: 0, b: 0 }; F.a += dt * 95 * a; F.b += dt * 45 * a;
  while (F.a > 1) { F.a--; const x = R.y - r.dir * (Math.random() * 16 - 3), o = waves.swell(x, P.z, bF); if (o.H < 0.5) continue; const z = o.zc + o.wf * (0.5 + Math.random() * 0.8), g = Math.min(1.4, o.H / 1.6); puff(x, waves.height(x, z) + 0.1, z, r.dir * rr(2) + 1.5 * r.dir, (1 + Math.random() * 3.6) * g, S.c + rr(2.2), 0.2 + Math.random() * 0.5, 0.5 + Math.random() * 0.7); }
  while (F.b > 1) { F.b--; const x = R.y + r.dir * (Math.random() ** 1.6 * 34 - 4), o = waves.swell(x, P.z, bF); if (o.H < 0.8) continue; const z = o.zc + rr(0.4); puff(x, waves.height(x, z) + 0.05, z, wdir.x * 3 + rr(1), 0.8 + Math.random() * 1.6, S.c * 0.45 + wdir.z * 3, 0.08 + Math.random() * 0.26, 0.5 + Math.random() * 0.6); }
}
const bF = {};
// Tricks auf der Welle, nur mit dem Waveboard am Kite, ohne eigenen Knopf. Snap: scharfer Turn oben an der Lippe. Floater: oben über das Weißwasser und zurück auf die grüne Welle.
// Aerial: Jeder Absprung ist klein und fliegt mit der Welle mit. Landet er wieder auf ihr, geht der Ritt weiter (P.ae: der Ritt, solange er in der Luft ist)
const WELLENPUNKTE = { Snap: 120, Floater: 180, Aerial: 200 }, waveboard = () => cfg.sport === 'kite' && cfg.board === 'direct', aufWelle = () => !!P.wv && waveboard();
function wellentrick(name) { const r = P.wv; (r.tricks ||= []).push(name); add(WELLENPUNKTE[name], name); for (let i = 0; i < 26; i++) puff(P.x + rr(0.5), P.y + 0.05, P.z + rr(0.5), P.vx * 0.4 + rr(2.4), 1.8 + Math.random() * 2.8, waves.s.c * 0.6 + rr(1.8), 0.12 + Math.random() * 0.24, 0.5 + Math.random() * 0.5); }
// Läuft er oben an der Lippe entlang statt abzudrehen (r.lip Sekunden), bricht der Abschnitt unter ihm (r.fb: so lange noch). Kommt er danach aus dem Weißwasser heraus, zählt der Floater
function floater(dt, r, im, hoch, fz) {
  r.lip = r.t > 2.5 && hoch > 0.8 && fz < 0.5 && !im ? (r.lip || 0) + dt : 0; r.fp = Math.max(0, (r.fp || 0) - dt); if (r.lip > 0.45 && !r.fp) { r.fb = 1.4; r.fl = 0; r.fp = 7; }
  if (r.fb > 0) r.fb = (P.x - waves.u.uRitt.value.y) * r.dir < -5 ? 0 : r.fb - dt; if (r.fp > 0 && im) r.fl += dt; else if (r.fl > 0.25) { r.fl = 0; wellentrick('Floater'); }
}
function mitWelle(dt) { const r = P.ae, o = waves.swell(P.x, P.z, so); P.vz = damp(P.vz, waves.s.c + clamp((0.6 * o.wf - o.d) * 0.8, -2.5, 2.5), 3, dt); P.vx = damp(P.vx, r.U * 0.8 * r.dir, 1.6, dt); }
function aerialEnde() { // true: der Ritt geht weiter
  const r = P.ae; if (!r) return false; P.ae = null; const o = waves.swell(P.x, P.z, so); if (o.n === r.n && o.H > 0.3 && o.d > -2.5 && o.d < 2.2 * o.wf && P.dep > rittTief()) { P.wv = r; P.mv = null; P.jibe = 0; r.wy = P.y - o.h; r.hub = 0; r.nass = 0; r.U = Math.max(5, P.u); (r.tricks ||= []).push('Aerial'); P.lift = 0.5; return true; }
  if (r.gut > 1.5) punkte(Math.round(r.gut) * 20 + r.turns * 30); return false;
}
function wellenritt(dt, ix, y0) {
  const r = P.wv, S = waves.s, foil = hf(), K = P.K, o = waves.swell(P.x, P.z, so), d = o.d; r.t += dt; P.foil = damp(P.foil, foil ? 1 : 0, 5, dt); P.sink = damp(P.sink, 0, 5, dt); P.dry = 0;
  /* Die Brechkante jagt ihn: Am Hang entlang hält er sie gut zehn Meter hinter sich, trödelt er oder fährt lange geradeaus, holt sie ihn ein */ const R = waves.u.uRitt.value, luecke = (P.x - R.y) * r.dir; waves.u.uRit2.value.z = r.fb > 0 ? Math.abs(P.vx) + 20 : clamp(1.32 * S.c + (luecke - 12) * 0.9, 2, 17); const Sw = Object.assign(r.S ||= {}, S, { wf: o.wf });
  // Lenken: losgelassen zurück auf die Linie am Hang entlang. Die Seite zum Wind bleibt, sonst müsste er auf der Welle halsen
  const b = windYaw(), sel = Math.abs(ix) > 0.12, dreh = sel ? -ix * 1.9 : clamp(wrap(r.dir * TRIMM - P.yaw) * 1.8, -1.2, 1.2); P.yr = damp(P.yr, dreh, sel ? 7 : 5, dt); let q = wrap(P.yaw + P.yr * dt - b) * r.s; if (q < -1.6) q += 6.2832; const e = clamp(q, 0.04, 2.6); if (e !== q) P.yr = 0; P.yaw = wrap(b + r.s * e); if (P.yaw * r.dir < -0.45 && P.yr * r.dir < 0) { P.yaw = -0.45 * r.dir; P.yr = 0; } /* der Cutback geht zum Weißwasser zurück, aber nicht hinein */
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), weg = sel && fx * dreh > 0 && (e !== q || fz < 0.12); r.raus = weg ? (r.raus || 0) + dt : 0; if (r.raus > 0.7) return welleEnde(true); /* er lenkt am Kamm weiter vom Strand weg: hinaus */ const im = o.f > 0.35, hoch = sstep(mitte(Sw), 0, d); P.cb = Math.atan(P.u * P.yr / G);
  // Tempo: Zum Strand hin gibt die Welle es vor, am Hang entlang laufen Schwung und Gefälle. Ruckt ein Kite, der nicht mitschwebt, kostet das Fahrt
  const zieh = r.ruck || 0; r.U = damp(r.U, rittTempo(S) * (im ? 0.72 : 1) * (1 - 0.12 * zieh) * (P.hz ? 0.94 : 1) + 3 * clamp(d / o.wf - 0.6, -0.4, 1), 1.3, dt); P.vz = damp(P.vz, S.c + lauf(Sw, d, fz) + (weg ? 0 : 2 * Math.max(0, 0.1 * o.wf - d)), 3.2, dt); /* bergab wird er schnell, an der Lippe wirft sie ihn zurück */ P.vx = damp(P.vx, r.U * fx, 2.6, dt); P.x += P.vx * dt; P.z += P.vz * dt; P.u = Math.hypot(P.vx, P.vz); rec('kmh', Math.round(P.u * 3.6));
  { const [a, c, u, v] = SPOTS[spotKey].lim; if (P.x < a || P.x > c || P.z < u || P.z > v) { P.wv = null; return reset('Zurück ins Revier', 'Hier endet die Karte'); } }
  // Höhe: Der Dünung folgt er genau, die kleinen Wellen glättet er
  const w = waves.swell(P.x, P.z, so), y = top(P.x, P.z); r.wy = damp(r.wy, y - w.h, foil ? 5 : 13, dt); r.hub = damp(r.hub || 0, foil ? 0.46 - 0.1 * Math.min(1, Math.abs(P.yr)) : 0.03, 3, dt); const y1 = w.h + r.wy + r.hub; P.vy = 0; P.y = Math.max(y1, y - (foil ? 0 : 0.06)); P.dep = y - waves.ground(P.x, P.z); P.B.wet = 1; P.B.dry = P.B.leg = P.B.nose = 0; P.B.vr = P.B.vy = 0; P.gvy = 2.4 * hoch; /* oben an der Lippe hebt ihn die Welle mit ab */ P.lift = 0.5; P.pull = 260 + 320 * Math.abs(P.yr);
  // Haltung
  st.sideT = r.s; st.side = damp(st.side, r.s, 5, dt); st.fs = P.fs; st.fp = 0; if (craft.kite) stance(dt); const wind = cfg.sport === 'wind', off = leeOff(); st.boom = damp(st.boom, lerp(1.2, 0.3, sstep(0.2, 2.2, Math.abs(off))), 4, dt); st.hike = damp(st.hike, wind ? 0.16 : 0.12 + 0.2 * (P.hz ? P.load : 0), 4, dt); st.gw = 0; st.turn = damp(st.turn, -P.yr / 2, 8, dt); st.crouch = damp(st.crouch, clamp((wind ? 0.3 : 0.5) + 0.45 * Math.abs(P.yr) + 0.5 * P.load + (im ? 0.3 : 0), 0, 1.5), 6, dt); st.load = damp(st.load || 0, 0.3 * Math.abs(P.yr), 6, dt); st.lean = damp(st.lean || 0, clamp(P.cb, -0.9, 0.9), 9, dt); st.pump = damp(st.pump || 0, 0, 6, dt); for (const k of ['bp', 'br', 'fly']) st[k] = damp(st[k] || 0, 0, 9, dt); P.gr = damp(P.gr ?? 1, 1, 16, dt); P.nu = damp(P.nu || 0, 0, 5, dt);
  P.bank = damp(P.bank, foil ? foilLage(P.cb) : clamp(P.cb * 0.75, -0.85, 0.85), 8, dt); const sl = foil ? 0.35 : 0.9; P.pit = damp(P.pit, -Math.atan(P.sx * fx + P.sz * fz) * sl - (foil ? 0 : 0.05) + (im ? 0.05 * Math.sin(time * 17) : 0), 11, dt); P.rol = damp(P.rol, Math.atan(P.sx * fz - P.sz * fx) * sl - P.bank, 11, dt);
  // Wertung
  if (d < 2 * o.wf) r.da = true; /* bis hierhin rollt sie noch heran */ if (r.da && w.H > 0.3 && !im && r.t > 1) { const g = r.gut; r.gut += dt; if (Math.floor(g) !== Math.floor(r.gut)) punkte(15); } r.nass = im ? r.nass + dt : Math.max(0, r.nass - dt); const art = kurve(r, P.yaw, hoch); if (waveboard()) { floater(dt, r, im, hoch, fz); if (art === 'Cutback' && r.t > 1.5 && hoch > 0.7 && r.weit > 1.2) wellentrick('Snap'); } if (art && r.t > 1.5) { tip(art, 1.1); if (art === 'Cutback') for (let i = 0; i < 22; i++) puff(P.x + rr(0.4), P.y + 0.05, P.z + rr(0.4), P.vx * 0.4 + rr(2), 1.4 + Math.random() * 2.4, S.c * 0.6 + rr(1.6), 0.1 + Math.random() * 0.22, 0.5 + Math.random() * 0.5); }
  brandungFx(dt, r, S); wakeFx(dt, fx, fz); if (im && Math.random() < dt * 25) puff(P.x + rr(0.8), P.y + 0.05, P.z - 0.4 + rr(0.6), P.vx * 0.5, 0.8 + Math.random() * 1.6, P.vz * 0.8, 0.14 + Math.random() * 0.26, 0.5);
  // Ende. Danach kommt der Absprung: wie sonst Knopf halten und bei Grün loslassen
  if (P.dep < rittTief() * 0.8 || flachVoraus(foil ? 2.6 : 1.8)) return welleEnde(false, r.gut > 5 ? 'Bis zum Strand geritten' : undefined); if (r.nass > 2.6) return welleEnde(false, 'Weißwasser holt dich ein'); if (o.n !== r.n || d < (r.t < 3 ? -6 : -3.4) || r.t > 3 && w.H < 0.24) return welleEnde(false);
  if (craft.kite) kiteJump(dt); else springen(dt); if (P.ae) { welleWertung(); P.wv = null; } else if (P.air) { const n = welleWertung(); if (n > 1) punkte(n * 20 + r.turns * 30); P.wv = null; }
}
// Der Kite schwebt auf der Welle mit: Fahrer und Kite treiben gleich schnell mit dem Wind, die Leinen sind fast lose. Der Wave-Kite bleibt dabei ruhig oben stehen (KITE.D, Driften mit loser Leine).
// Andere sacken ab, bis die Leinen lose hängen, und fangen sich mit einem Ruck (P.wv.ruck), je schlechter sie driften, desto stärker. Beim Laden für den Sprung führt ihn der Zeiger in den Zenit
function schweben(dt) {
  const K = P.K, r = P.wv, u = 1 - clamp((bau().D - 0.7) / 1.5, 0, 1); inp.zug = inp.loop = false; P.lw = 0; P.ov = 0; r.q += dt * 1.15; const lo = u * (0.5 - 0.5 * Math.cos(r.q)), ruck = r.ruck = P.hz ? 0 : u * Math.max(0, Math.sin(r.q + 2.6)) ** 6; /* kurz nachdem er am tiefsten war */
  K.wx = damp(K.wx, wdir.x, 4, dt); K.wz = damp(K.wz, wdir.z, 4, dt); K.wg = 1; const l = Math.hypot(K.wx, K.wz) || 1; kS.set(-K.wz / l, 0, K.wx / l); K.ks = -r.s; K.phi = Math.atan2(K.k.dot(kS), K.k.y);
  if (P.hz) { const p = kiteSoll(K), t = 0.32; kH.copy(kS).multiplyScalar(Math.cos(t) * Math.sin(p)).addScaledVector(wdir, Math.sin(t)); kH.y = Math.cos(t) * Math.cos(p); }
  else { const az = windYaw() + clamp(leeOff(), -1.1, 1.1) * 0.45 + 0.05 * Math.sin(time * 0.7) + 0.16 * P.yr, el = 0.86 + 0.04 * Math.sin(time * 1.1) - 0.34 * lo; kH.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); }
  lE.copy(kH).normalize().sub(K.k).multiplyScalar(LINE * (P.hz ? 4 : 1.5)); const m = lE.length(), max = P.hz ? 22 : 9; if (m > max) lE.multiplyScalar(max / m); K.v.lerp(lE, 1 - Math.exp(-dt * (P.hz ? 9 : 3.5))); K.v.addScaledVector(K.k, -K.v.dot(K.k)); K.k.addScaledVector(K.v, dt / LINE).normalize();
  lE.set(-wdir.x * 0.35, 1, -wdir.z * 0.35).addScaledVector(K.v, 0.07); K.h.lerp(lE.normalize(), 1 - Math.exp(-dt * 4)); K.h.addScaledVector(K.k, -K.h.dot(K.k)).normalize(); K.va = 8 + K.v.length(); K.turn = 0; K.d = damp(K.d, clamp(K.v.dot(kS) * 0.07, -0.5, 0.5), 5, dt); K.sheet = damp(K.sheet, P.hz ? 0.6 : 0.3, 5, dt);
  K.T = damp(K.T, P.hz ? 420 + 480 * P.load : 150 + 40 * Math.sin(time * 1.3) - 110 * lo + 620 * ruck, P.hz ? 6 : 9, dt); K.s = damp(K.s || 0, P.hz ? 0 : 1.1 * lo * (1 - ruck), 5, dt); K.sv = K.nah = K.po = K.da = 0; K.stall = null; K.ps = undefined; K.trim = 0.6; if (ruck > 0.5 && !(r.zug > time)) { r.zug = time + 2; snd.zug(0.35); }
  st.kd.copy(K.k); st.le.copy(K.h); P.kv = K.v.length() / LINE; P.kt = K.T / 620; st.kn = cfg.wind; st.steer = damp(st.steer, K.d, 10, dt); st.sheet = K.sheet; st.slack = damp(st.slack, P.hz ? 0.03 : 0.1 + 0.25 * lo, 5, dt); st.sl = damp(st.sl || 0, K.s, 8, dt); st.nick = damp(st.nick || 0, 0.12 * lo, 5, dt);
}

let wk = 0;
function wakeFx(dt, fx, fz) {
  const v = P.u, ln = { wind: 1, kite: craft.direct ? 0.75 : 0.5, wing: 0.7 }[cfg.sport]; if (v < 0.7) return; const foil = P.foil > 0.5, bx = P.x - fx * ln * 0.8, bz = P.z - fz * ln * 0.8, k = clamp(v / 9, 0, 1); wk += dt * (foil ? 14 : 34);
  while (wk > 1) { wk--; if (foil) water.spawn(bx, bz, rr(0.1), rr(0.1), 0.14, 0.32, 1.6); else { const o = 0.2 + 0.34 * k; for (const s of [-1, 1]) water.spawn(bx + fz * s * 0.16, bz - fx * s * 0.16, fz * s * o, -fx * s * o, 0.17 + 0.1 * k, 0.55 + 0.35 * k, 2.1); if (v > 4) water.spawn(bx, bz, 0, 0, 0.26, 0.85, 1.5); } }
  if (foil && (cfg.sport === 'wing' || kf()) && Math.random() < dt * 11 * (v - 4)) { const x = P.x - fx * 0.28, z = P.z - fz * 0.28; puff(x, waves.height(x, z) + 0.03, z, P.vx * 0.5 + rr(0.7), 0.5 + Math.random() * 0.12 * v, P.vz * 0.5 + rr(0.7), 0.04 + Math.random() * 0.09, 0.25 + Math.random() * 0.25); } // der Mast zieht einen feinen Spritzer
  if (foil) return; const c = Math.abs(P.yr), edge = cfg.sport === 'kite' ? st.hike * 0.9 : 0, n = (v - 4) * 0.05 * (0.5 + c * 2.2 + edge * 1.8); const q = c > 0.35 ? -Math.sign(P.yr) : cfg.sport === 'kite' ? -st.side : 0;
  for (let i = 0; i < n + Math.random() - 0.3; i++) { const l = Math.random() * ln - ln * 0.7, u = q || (Math.random() < 0.5 ? 1 : -1); puff(P.x + fx * l + fz * u * 0.2, P.y + 0.02, P.z + fz * l - fx * u * 0.2, P.vx * 0.45 + fz * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.8 + Math.random() * (1 + c * 2 + edge * 1.4), P.vz * 0.45 - fx * u * (1 + c * 2 + edge * 2) + rr(0.5), 0.05 + Math.random() * 0.13, 0.35 + Math.random() * 0.5); }
  if (cfg.sport !== 'kite') { // Im Bogen drückt die Kante einen Wasserfächer nach außen, beim Windsurfen sprüht es im Gleiten auch geradeaus
    const pr = clamp(v * c / 13 - 0.25, 0, 1.3) + (P.wv ? 0.12 : 0.6) * sstep(6, 13, v), o = -Math.sign(P.yr) || 1; /* auf der Welle gleitet das Brett bergab und sprüht nur in der Kurve */ if (pr < 0.05) return; P.fan = (P.fan || 0) + dt * 400 * pr * P.B.wet;
    while (P.fan > 1) { P.fan--; const s = c > 0.35 ? o : Math.random() < 0.5 ? 1 : -1, l = -ln * (0.25 + Math.random() * 0.6), a = (1.3 + Math.random() * 3.2) * (0.5 + 0.6 * pr), t = Math.random() * dt, b = 0.35 + Math.random() * 0.3; puff(P.x + fx * l + fz * s * 0.24 - P.vx * t, P.y + 0.02, P.z + fz * l - fx * s * 0.24 - P.vz * t, P.vx * b + fz * s * a, 0.8 + Math.random() * 2.6 * pr, P.vz * b - fx * s * a, 0.08 + Math.random() * 0.26, 0.3 + Math.random() * 0.6); } return; }
  if (v < 5) return; // Gischtfahne der Kante: verlässt das Board hinten in Lee, wächst mit Tempo und Kantendruck
  const pr = clamp(P.pull / 700, 0.15, 1.3) * sstep(5, 13, v), s = -st.side; P.fan = (P.fan || 0) + dt * 300 * pr * (P.B ? P.B.wet : 1);
  while (P.fan > 1) { P.fan--; const l = -0.15 - Math.random() * 0.5, o = (1.4 + Math.random() * 2.6) * (0.6 + 0.5 * pr), t = Math.random() * dt, b = 0.55 + Math.random() * 0.25; puff(P.x + fx * l + fz * s * 0.18 - P.vx * t, P.y + 0.03, P.z + fz * l - fx * s * 0.18 - P.vz * t, P.vx * b + fz * s * o, 0.9 + Math.random() * 2.5 * pr, P.vz * b - fx * s * o, 0.1 + Math.random() * 0.26, 0.35 + Math.random() * 0.55); }
}

// ---------- Überflug zum Start ----------
function flyStart() { fly = beginneAnflug(SPOTS[spotKey], P); $('hud').classList.add('fly'); }
function flyEnd() { if (!fly) return; fly = null; $('hud').classList.remove('fly'); bt = 0; score = 0; if (mode === 'play') hints(); }
const flySkip = () => kuerzeAnflug(fly);

// ---------- Darstellung ----------
// Gischt, die der Wind von den Kämmen reißt, und Sprühnebel an der Brechkante
function spindrift(dt) {
  const n = { 12: 0, 18: 1, 25: 5, 33: 11 }[cfg.wind], Hs = waves.u.uHs.value; for (let i = 0; i < n * dt * 60; i++) { const x = camPos.x + Math.sin(camYaw) * 22 + rr(24), z = camPos.z + Math.cos(camYaw) * 22 + rr(24), h = waves.chop(x, z); if (h > Hs * (cfg.wind > 30 ? 0.3 : 0.42)) puff(x, h + waves.swell(x, z, sd).h + 0.05, z, W.x * 0.6 + rr(1), 0.5 + Math.random() * 1.1, W.z * 0.6 + rr(1), 0.16 + Math.random() * 0.4 * rig, 0.5 + Math.random() * 0.7); }
  if (waves.s.mode === 1) { waves.swell(P.x, P.z, sd); if (sd.H > 0.9 && Math.abs(sd.xp - P.x) < 45 && Math.abs(sd.zc - P.z) < 40) for (let i = 0; i < 2; i++) { const x = sd.xp - Math.random() * 9 + 3, hh = waves.height(x, sd.zc); puff(x, hh + 0.1, sd.zc + 0.4, rr(0.8) + W.x * 0.12, 1 + Math.random() * 2.2, waves.s.c * (0.5 + Math.random() * 0.7), 0.15 + Math.random() * 0.35, 0.6 + Math.random() * 0.7); } }
}
const sd = {};
const cF = V(), E = new THREE.Euler(), Q = new THREE.Quaternion(), iq = new THREE.Quaternion(), kb = V(), kx = V(), kz = V(), M = new THREE.Matrix4();
function place() {
  if (doll) { pivot.position.set(bd.x, bd.y + 0.75, bd.z); pivot.quaternion.setFromEuler(E.set(bd.pit, bd.yaw, bd.rol, 'YXZ')); craftG.position.y = -0.75; pivot.updateMatrixWorld(); return; }
  pivot.position.set(P.x, P.y + 0.75, P.z); E.set(P.pit, P.yaw, P.rol, 'YXZ'); pivot.quaternion.setFromEuler(E); if (P.gr > 0.001) pivot.position.addScaledVector(kb.set(0, 0.75, 0).applyQuaternion(pivot.quaternion).sub(kx.set(0, 0.75, 0)), P.gr); /* auf dem Wasser kippt alles ums Brett, in der Luft um den Schwerpunkt */ const a = P.tk?.ang; if (a) { const x = P.tk.achse, q = P.tk.q ??= st.sideT || 1, w = P.tk.dreh; /* q zeigt nach Luv: Rückwärts gedreht geht die Nase in den Wind */ pivot.quaternion.multiply(kQ.setFromAxisAngle(kb.set(x[0], -x[1] * q, x[2] * q).normalize(), a)); if (w) pivot.quaternion.multiply(kQ.setFromAxisAngle(kb.set(0, -q, 0), w)); } craftG.position.y = -0.75; pivot.updateMatrixWorld();
}
function draw(dt) {
  place();
  iq.copy(pivot.quaternion).invert(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  if (craft.kite) st.lineDir.copy(st.kd).applyQuaternion(iq);
  if (doll) { rider.fall(doll, dt); drop(dt); } else poseRider(craft, rider, st, dt); pivot.updateMatrixWorld();
  if (craft.kite) { const b = craft.bar.getWorldPosition(kb), k = craft.kite; k.g.position.copy(b).addScaledVector(st.kd, LINE - (st.sl || 0)); const kap = P.K.down > 0 && st.kap || st.kd; kz.copy(st.le).addScaledVector(kap, -st.le.dot(kap)).normalize(); kx.crossVectors(kap, kz).normalize(); M.makeBasis(kx, kap, kz); k.g.quaternion.setFromRotationMatrix(M); const pw = clamp(P.kt, 0, 1.4); k.g.rotateX(0.16 - 0.2 * st.sheet + (st.nick || 0)); const sz = massstab(P.K), kl = clamp(st.nick || 0, 0, 1) * (k.art === 'matte' ? 0.4 : 0.14); /* die Matte klappt ein, der Tubekite knickt nur */ k.g.scale.set((1.05 - 0.07 * pw - kl) * sz, (0.94 + 0.09 * pw + kl) * sz, sz); k.u.t.value = time; k.u.f.value = clamp(0.9 - P.kt * 0.7, 0.12, 0.9) + Math.min(0.5, Math.abs(st.steer) * 0.35); k.u.l.value = damp(k.u.l.value, 0.3 + 0.75 * pw, 10, dt); if (kap !== st.kd && st.nass > 0) { /* am Wasser liegt der tiefste Punkt genau auf der Welle */ kx.set(0, 1, 0).applyQuaternion(k.g.quaternion); kz.set(0, 0, 1).applyQuaternion(k.g.quaternion); const g = k.g.position; g.y = lerp(g.y, Math.max(g.y, waves.height(g.x, g.z) + tiefgang(k.rand, kx, kz, sz)), sstep(0, 0.6, st.nass)); } k.g.updateMatrixWorld();
    const ax = st.barAxis.clone().transformDirection(craft.bar.parent.matrixWorld), vd = leinenDrehung(ax, dt), sg = vd.sg, p = lg.attributes.position; let i = 0; const los = 0.8 * Math.sqrt(0.375 * LINE * (st.sl || 0)), ufer = P.air || los < 0.3 && !(P.K.down > 0) ? -99 : P.y + 0.04; /* durchhängende Leinen legen sich aufs Wasser */ const VH = 2.05, VL = 0.12 + 0.05 * Math.abs(vd.w), vw = sstep(2.3, 3.6, Math.abs(vd.w)); /* Höhe über der Bar und Länge des verdrillten Stücks. Bis zu einer halben Drehung berühren sich die Leinen nicht: Sie laufen gerade von den Barenden zu den Kitespitzen */
    const cable = (A, B, sag, q = 0) => { const m0 = A === Y ? YM : 0, knoten = j => { if (!vw || !q) return j / LS; const m = j < 4 ? lerp(m0, VH, j / 4) : j < 20 ? VH + VL * (j - 4) / 16 : lerp(VH + VL, LINE, ((j - 20) / (LS - 20)) ** 1.6); return (m - m0) / (LINE - m0); };
      for (let j = 0; j < LS; j++) for (const e of [knoten(j), knoten(j + 1)]) { const h = 4 * e * (1 - e) * (q ? lerp(sag, 0.15, vw) : sag); kC.set(lerp(A.x, B.x, e), lerp(A.y, B.y, e), lerp(A.z, B.z, e)); if (vw && q) { /* erst eng zusammen, dann umeinander, dann gerade zum Kite */
        const m = lerp(m0, LINE, e), t = clamp((m - VH) / VL, 0, 1), auf = A === Y ? 0 : 0.25 * Math.max(0, 1 - m / VH), zu = Math.max(0, (m - VH - VL) / (LINE - VH - VL)), r = auf + 0.022 * (m > 0.5 ? 1 : 0); kE.copy(vd.k).multiplyScalar(q * r).applyAxisAngle(st.kd, vd.w * (1 - t) + (A === Y ? 1.2 : 0) * (1 - zu)); kH.copy(B).sub(b); kH.addScaledVector(st.kd, -kH.dot(st.kd)); kE.addScaledVector(kH, zu).addScaledVector(st.kd, m).add(b); kC.lerp(kE, vw); }
        p.setXYZ(i++, kC.x + wdir.x * h * 0.7, Math.max(kC.y - h, Math.min(ufer, A.y)), kC.z + wdir.z * h * 0.7); } };
    k.u.s.value = damp(k.u.s.value, clamp(st.steer, -1, 1) * -0.16 * sg, 9, dt); const Y = b.clone().addScaledVector(st.kd, YM), hk = rider.body.hookAt, str = craft.bar.userData.str; craft.bar.getWorldQuaternion(Q).invert(); const zeig = (o, r) => o.quaternion.setFromUnitVectors(kE.set(0, 0, 1), kH.copy(r).normalize().applyQuaternion(Q)); zeig(str[2], st.kd); /* Tampen und Adjuster liegen auf der Linie zum Kite */ if (hk) { const H = kx.copy(hk).applyMatrix4(rider.g.matrixWorld); cable(H, b, 0); zeig(str[3], kC.copy(b).sub(H)); str[3].position.copy(craft.bar.worldToLocal(kC.copy(H))); }
    for (const q of [-1, 1]) { const w = V(k.tip[0] * q, k.tip[1], k.tip[2]).applyMatrix4(k.g.matrixWorld), c = V(k.mid[0] * q, k.mid[1], k.mid[2]).applyMatrix4(k.g.matrixWorld), e = b.clone().addScaledVector(ax, BARL * q * sg); zeig(str[q * sg > 0 ? 0 : 1], kC.copy(w).sub(e).normalize().lerp(kE.copy(b).addScaledVector(st.kd, VH).sub(e).normalize(), vw)); /* die Vorleinen folgen ihrer Leine, verdrillt also zur Mitte */ cable(e, w, 0.05 + st.slack * 2.6 + los + Math.max(0, st.steer * q * sg) * 0.15, q); cable(Y, c, 0.03 + st.slack * 1.2 + los * (P.K.stall === 'back' ? 0.6 : 1), q); } lg.setDrawRange(0, i); p.needsUpdate = true; }
  helferDraw(dt); { const e = []; if (P.ss) { e.push([P.x, P.z, clamp(SPOTS[spotKey].h(P.x, P.z) * 6, 0, 1)]); } if (helfer?.R.g.visible) e.push([helfer.x, helfer.z, 1]); life.steht = e; }
  // Kamera. Beim Loop bleibt sie ruhig auf die Kreismitte gerichtet, damit man die Bahn des Kites sieht
  P.lm = damp(P.lm || 0, craft.kite && innerHeight > innerWidth ? P.K.loop && P.K.fahr ? 1 : 0.8 * (P.sk || 0) : 0, 5, dt); const kl = P.lk = damp(P.lk || 0, P.lm, 4, dt); /* Loop in Fahrt und tiefe S-Kurven im Hochformat: Das Bild ist schmal, also schwenkt die Kamera weiter mit und rückt etwas ab */ const fix = craft.kite && mode === 'play' && P.air && (P.K.loop || P.after > 0); if (craft.kite) { if (fix) cF.set(wdir.x * 0.66 - wdir.z * (P.K.ks || 1) * 0.16, 0.7, wdir.z * 0.66 + wdir.x * (P.K.ks || 1) * 0.16).normalize(); else cF.copy(st.kd); }
  const D = [[7.2, 2.5], [4.7, 1.75], [12, 5]][camN], kite = cfg.sport === 'kite', spd = Math.hypot(P.vx, P.vz), tall = innerHeight > innerWidth, flat = !tall && innerHeight <= 520 && mode === 'play' /* Handy quer: wenig Höhe, also näher ran */, ride = mode === 'play' && (cfg.sport === 'wind' || cfg.sport === 'wing'), fast = (kite || ride) && !P.air ? cam.userData.fast = damp(cam.userData.fast || 0, sstep(3.5, 11, spd), 1.2, dt) : cam.userData.fast = damp(cam.userData.fast || 0, ride ? 0.6 : 0, 2.5, dt); /* mit Tempo rückt die Kamera näher ans Wasser */ let d = D[0] * (tall ? 1.16 : flat ? (cfg.sport === 'wind' ? 0.9 : 0.74) : 1) + (kite ? (mode === 'play' ? flat ? 1.6 - 1.9 * fast : tall && P.air ? cam.userData.nah = damp(cam.userData.nah ?? 0, 0.3, 1.6, dt) : (cam.userData.nah = 4 - 4.4 * fast) : 1.6) : ride ? (flat ? -0.9 : -2) * fast : 0), h = D[1] * (flat ? 0.8 : 1) - (camN < 2 ? kite && mode === 'play' ? 1.1 * fast : ride ? (flat ? 0.5 : 0.9) * fast : 0 : 0), ty = P.yaw + lookOff; if (kite && mode === 'play') { P.cy = damp(P.cy || 0, clamp(wrap(Math.atan2(cF.x, cF.z) - P.yaw), P.air ? -2.4 : -1.2, P.air ? 2.4 : 1.2) * Math.min(1, Math.hypot(cF.x, cF.z) * (P.air ? 2.6 : 1.4)) * (P.air ? 1 : 0.5 + 0.22 * kl), 2 + 2.2 * Math.min(1, P.kv) + (P.air ? 2.5 : 0), dt); ty += P.cy; h += 0.4; d += 1.2 * kl; if (P.ss) { d = Math.min(d, tall ? 8 : 6); if (/warten|daumen|hoch/.test(P.ss.ph)) ty = P.yaw + P.ss.L.dreh + lookOff; } } if (P.cq > 0) { P.cq = Math.max(0, P.cq - dt / 2.2); ty += P.cs * Math.PI * sstep(0, 1, P.cq); } /* nach der Wende schwenkt sie über Lee in die neue Richtung */
  P.wk = damp(P.wk || 0, P.wv ? 1 : 0, 1.6, dt); if (P.wv) P.wy = P.wv.dir * (1.98 + 0.25 * (P.yaw * P.wv.dir - TRIMM)); if (P.wk > 0.01 && P.wy) { ty = lerp(ty, ty + wrap(P.wy + lookOff - ty), P.wk); h -= 0.55 * P.wk; d += 1.2 * P.wk; } /* auf der Welle steht sie tief im Wellental und blickt schräg zurück auf die Wand */
  if (mode === 'menu') { ty = P.yaw + 2.45 + 0.35 * Math.sin(time * 0.13); d = kite ? 8.4 : 6.6; h = 1.5; }
  camYaw += wrap(ty - camYaw) * (1 - Math.exp(-dt * (mode === 'menu' ? 2.2 : kite && P.air ? 5.5 : 3.4))); if (P.air) d += kite ? (tall ? Math.min(0.8, P.maxh * 0.12) - (fix ? 1.6 : 0) : Math.min(3, P.maxh * 0.25) + (fix ? 5 : 0)) : Math.min(tall ? 1.6 : 2.6, P.maxh * 0.35); /* nah dran, der Fahrer ist die Hauptsache */
  if (flat && kite) d += P.far || 0; const tx = P.x - Math.sin(camYaw) * d, tz = P.z - Math.cos(camYaw) * d, tY = P.y + h - (P.air ? Math.min(P.y - waves.height(P.x, P.z), 6) * 0.35 : 0), k = 1 - Math.exp(-dt * 9); camPos.x += P.vx * dt; camPos.z += P.vz * dt; camPos.x = lerp(camPos.x, tx, k); camPos.z = lerp(camPos.z, tz, k); const steig = (tY - camPos.y) * (1 - Math.exp(-dt * 5)); camPos.y += steig; const wy = waves.height(camPos.x, camPos.z) + 0.75; if (camPos.y < wy) camPos.y = lerp(camPos.y, wy, 1 - Math.exp(-dt * 26)); camPos.y = Math.max(camPos.y, wy - 0.3, SPOTS[spotKey].h(camPos.x, camPos.z) + 0.7);
   shake = Math.max(0, shake - dt); cam.position.copy(camPos); { const n = Math.max(1, Math.ceil(dt * 120)), q = dt / n, F = feder; for (let i = 0; i < n; i++) { F.vy += (-F.y * 170 - F.vy * 13) * q; F.y += F.vy * q; F.vr += (-F.r * 110 - F.vr * 9) * q; F.r += F.vr * q; } cam.position.y = Math.max(cam.position.y + F.y, wy - 0.3); if (shake > 0) { const a = shake * 0.05; cam.position.y += a * (Math.sin(time * 19) + 0.6 * Math.sin(time * 31 + 1)); cam.position.addScaledVector(kS.set(Math.cos(camYaw), 0, -Math.sin(camYaw)), a * Math.sin(time * 23 + 2)); } } if (ride && !P.foil && !P.air) cam.position.y += 0.014 * sstep(7, 14, spd) * (P.B?.wet || 0) * (Math.sin(time * 41) + Math.sin(time * 27 + 1)); /* das Brett rattert über die Kabbelwellen */ const lh = mode === 'menu' ? (tall ? -3 : 1.3) : tall ? 1.1 : 1.35, off = mode === 'menu' && !tall ? 2.2 : 0; camLook.x += P.vx * dt; camLook.z += P.vz * dt; const lk = 1 - Math.exp(-dt * 14); camLook.x = lerp(camLook.x, P.x + Math.sin(camYaw) * 1.5 + Math.cos(camYaw) * off, lk); camLook.z = lerp(camLook.z, P.z + Math.cos(camYaw) * 1.5 - Math.sin(camYaw) * off, lk); camLook.y = lerp(camLook.y, P.y + lh, 1 - Math.exp(-dt * 7));
  if (kite && mode === 'play') { // Fahrer und Kite gemeinsam im Bild halten
    const c = cam.position, dx = camLook.x - c.x, dy = camLook.y - 0.6 - c.y, dz = camLook.z - c.z, Kx = P.x + cF.x * LINE - c.x, Ky = P.y + 1.3 + cF.y * LINE - c.y, Kz = P.z + cF.z * LINE - c.z, hk = Math.hypot(Kx, Kz), a0 = Math.atan2(dx, dz), e0 = Math.atan2(dy, Math.hypot(dx, dz)), da = wrap(Math.atan2(Kx, Kz) - a0) * Math.min(1, hk / 7), de = Math.atan2(Ky, hk) - e0, vf = cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * cam.aspect);
    const seit = tall ? P.air && !fix ? 0.26 : 0.5 - 0.12 * fast + 0.24 * kl : 0.68 - 0.24 * fast; /* so weit darf der Fahrer aus der Mitte rücken, damit der Kite mit ins Bild passt */ P.ca = damp(P.ca || 0, clamp(da * (P.ss && !/warten|daumen/.test(P.ss.ph) ? 0.3 : 0.52 + 0.1 * kl), -hf * seit, hf * seit), 4 + 4 * Math.min(1, P.kv), dt); if (flat) { // Abstand und Bildhöhe genau so groß wählen, dass Fahrer und Kite hineinpassen: steht der Kite tief, rückt der Fahrer näher
      const off = Math.cos(wrap(Math.atan2(Kx, Kz) - a0) - P.ca), dr = Math.hypot(P.x - c.x, P.z - c.z), up = P.y - 0.25 - c.y, fw = hk * off - dr, ek = Math.atan2(Ky, fw + dr); if (P.fx !== fix) { P.fx = fix; P.ek = ek; P.er = 0; P.sw = 0; } P.sw = (P.sw ?? 1) + dt; const soft = fix ? 0.6 : Math.min(1, 0.5 + P.sw * 0.5); /* Wechsel zwischen Loop und Fahrt weich */ P.er = damp(P.er || 0, clamp((ek - (P.ek ?? ek)) / Math.max(dt, 0.001), 0, 1.2), 10, dt); P.ek = ek; P.un = damp(P.un ?? 0.05, P.air ? 0.15 : 0.05, 3, dt); const under = P.un /* in der Luft unten Platz für die Trickzeile */, lead = (fix ? 0.4 : 0.13) + P.er * 0.2 /* steigt der Kite, zieht das Bild schon voraus auf */, span = q => Math.atan2(Ky, fw + q) + lead - Math.atan2(up, q) + under; let far = Math.max(2, dr - (P.far || 0)); const near = far; while (far < near + (P.ss ? 3.5 : 9) && span(far) > 1.5) far += 0.25;
      P.far = damp(P.far || 0, far - near, far - near > (P.far || 0) ? 5 : 1.5, dt); const lo = Math.atan2(up, dr) - under, hi = ek + lead, want = clamp(hi - lo, P.hz || P.air ? 1.25 : 1.05, 1.54) * 180 / Math.PI; P.fv = damp(P.fv || 72, want, want > (P.fv || 72) ? 9 * soft : 1.6, dt); P.ce = damp(P.ce || 0, Math.min((lo + hi) / 2, lo + vf * 0.96) - e0, 10 * soft, dt);
    } else P.ce = damp(P.ce || 0, Math.min(de * 0.56, vf * (tall ? fix ? 0.44 : P.air ? 0.24 : 0.36 : 0.72)), 4, dt); const a = a0 + P.ca, e = e0 + P.ce; kH.set(c.x + Math.sin(a) * Math.cos(e), c.y + Math.sin(e), c.z + Math.cos(a) * Math.cos(e)); cam.lookAt(kH);
  } else cam.lookAt(camLook);
  P.cr = damp(P.cr || 0, ride && !P.air ? clamp(P.yr * P.u * 0.0075, -0.11, 0.11) : 0, 4, dt); P.cz = damp(P.cz || 0, mode === 'play' && !P.air && !fly ? clamp((waves.height(cam.position.x + Math.cos(camYaw) * 2, cam.position.z - Math.sin(camYaw) * 2) - waves.height(cam.position.x - Math.cos(camYaw) * 2, cam.position.z + Math.sin(camYaw) * 2)) * 0.05, -0.022, 0.022) : 0, 2.6, dt); P.cw = damp(P.cw || 0, P.cz, 2.6, dt); /* die See wiegt das Bild ein wenig, höchstens gut ein Grad. Zweimal geglättet, sonst ruckt der Schwenk bei jedem Hüpfer an */ cam.rotateZ(P.cr + P.cw + feder.r); /* ohne Schwelle, sonst springt das Bild an ihr */ /* im Bogen legt sich das Bild mit in die Kurve */
  const fv = flat && kite ? P.fv || 72 : (tall ? 70 : 58) + clamp(spd - 5, 0, 12) * (kite ? 0.95 : 0.75) + (ride ? 9 * fast : 0) + (kite ? (mode === 'play' ? (tall && P.air ? 3 : 9) + (P.K.loop && !tall ? 9 : 0) : 5) : 0); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov = damp(cam.fov, fv, flat && kite ? 12 : 3, dt); cam.updateProjectionMatrix(); }
  if (fly && fliege(fly, cam, SPOTS[spotKey], P, dt)) flyEnd(); sky.follow(pivot.position, cam.position); water.follow(P.x, P.z); water.u.uPl.value.set(P.x, P.y, P.z); water.u.uT.value = time; if (rain.visible) { const { o, w } = rain.material.uniforms, v = w.value.set(W.x * 0.7, -9, W.z * 0.7), q = o.value.addScaledVector(v, dt); q.set(q.x % 26, q.y % 16, q.z % 26); } water.tick(dt); if (buoy.visible) { const b = buoy.position; b.y = waves.height(b.x, b.z); buoy.rotation.set(0.12 * Math.sin(time * 1.3), 0, 0.1 * Math.sin(time * 1.7)); }
  if (sky.tick(dt)) water.neu = true; if (sky.L === sky.lauf) { wasserlicht(); if (sky.wx) wetterBild(); } water.foam.brett(P.x, P.z, dead > 0 || P.air ? 0 : (P.B?.wet ?? 0.6) * clamp(spd * 1.5, 0, 12) * (1 - 0.7 * (P.foil || 0)) + (hf() && P.foil > 0.5 ? 1.2 : 0), spd);
  water.u.uFm.value = water.foam.step(R, dt, water.u.uC.value.x, water.u.uC.value.y); spindrift(dt);
  { // Nasser Neopren glänzt und ist dunkler. Ein Sturz macht ihn ganz nass, Gischt nur zum Teil, Wind und Sonne trocknen ihn in gut einer Minute
    const im = dead > 0 ? 1 : mode === 'play' && !P.air ? 0.5 * sstep(4, 11, spd) * (P.B?.wet || 0) : 0; nass = im > nass ? damp(nass, im, im === 1 ? 6 : 0.4, dt) : Math.max(im, nass - dt / 75); const m = rider.body.skin?.material; if (m) { m.roughness = 1 - 0.5 * nass; m.color.setScalar(1 - 0.16 * nass); } }
  if (saeule.t > 0 && (saeule.t -= dt) <= 0) { const { s: k, x, z } = saeule, y = waves.height(x, z); for (let i = 0; i < 12 * k; i++) puff(x + rr(0.15), y, z + rr(0.15), rr(0.5), (2.4 + 2.4 * Math.random()) * k, rr(0.5), 0.1 + 0.16 * Math.random(), 0.7 + 0.3 * k); }
  spray.step(dt, W);
  for (const o of land.userData.live || []) { if (o.userData.spin) o.rotation.z += dt * o.userData.spin; else if (o.userData.gier) { const a = Math.atan2(-W.z, W.x); o.rotation.y = o.userData.da ? o.rotation.y + clamp(wrap(a - o.rotation.y), -0.06 * dt, 0.06 * dt) : a; o.userData.da = true; } /* die Gondel folgt dem Wind langsam */ else if (o.userData.weht) o.rotation.y = Math.atan2(-W.z, W.x) - o.parent.rotation.y; else { o.position.y = waves.height(o.position.x, o.position.z); o.rotation.z = 0.12 * Math.sin(time * 1.4 + o.position.x); } }
  if (mode === 'play' && !fly && !(dead > 0) && bucht() !== inBucht && (inBucht || SPOTS[spotKey].bucht.z + 60 < P.z)) { inBucht = !inBucht; if (inBucht) tip(`${SPOTS[spotKey].bucht.n}: glattes, stehtiefes Wasser für Freestyle`, 4); }
  life.step(dt, P, W, time); land.userData.fern?.userData.tuch(fernweh, sky.L, scene.fog); { const a = meer.step(dt, time, P, (x, z) => waves.height(x, z)); if (a && mode === 'play' && !fly && !(dead > 0)) tip(TIER[a.art], 4); for (const t of meer.alle) if (t.knall) { t.knall = false; const d = Math.hypot(t.x - P.x, t.z - P.z); if (d < 260) snd.splash(clamp(1.1 - d / 260, 0.1, 1)); } if (mode === 'play' && !fly && !(dead > 0) && meer.rammt(P)) { P.vx *= -0.3; P.vz *= -0.3; crash('Gegen den Wal'); } } const u0 = water.u; sail(dt); landU.uLt.value = time; water.reflect(R, scene, P.x, P.z, [pivot, rider.g, spray, lines, buoy, pfeil, rain, life.g, meer.g, ...(land.userData.fern ? [land.userData.fern] : []), ...(craft.kite ? [craft.kite.g] : [])], needRef); needRef = false; water.nah(R, scene, cam, [pivot, rider.g, lines, buoy, pfeil, life.g, ...(craft.kite ? [craft.kite.g] : [])], [sky.sun, sky.fill], waves.height(P.x, P.z)); { const m = sky.sun.shadow.map; u0.uSm.value = m ? m.texture : null; u0.uSo.value = m ? 1 : 0; craft.bd.updateWorldMatrix(true, false); u0.uBd.value.copy(craft.bd.matrixWorld).invert(); u0.uBs.value.set(...(dead ? [0, 0, 0] : craft.size)); }
  R.render(scene, cam); if (STUFE[bildStufe].glanz) glanz.nach(R);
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
const tm = $('tm'); let tmS = '', tmL = '';
const tmKey = () => liste() + slots().map(t => t.id);
function buildMenu() { tmS = tmKey(); const L = slots(), by = amStick(L); tm.replaceChildren(...L.map((t, i) => { const b = document.createElement('button'), n = document.createElement('b'), p = document.createElement('small'); n.textContent = t.n; p.textContent = `${phone ? { U: '↑ ', L: '← ', R: '→ ', D: '↓ ' }[Object.keys(by).find(k => by[k] === t)] || '' : `Taste ${i + 1}: `}+${t.pts}`; b.append(n, p); b.dataset.id = t.id; b.onpointerdown = e => { e.preventDefault(); choose(t.id); trickMenu(); }; return b; })); } /* der Pfeil zeigt, in welche Richtung der Daumen links wischen kann */
// Loop: beim Kiten immer da, in Fahrt und im Sprung. Blass, wenn er gerade nicht geht oder das Level noch fehlt
const lp = $('lp'), lvl = $('lvl'), loopTipp = () => { if (!craft.kite) return; if (heliGeht()) return heliloop(); if (!loopFrei()) return nachLevel('l'); if (imSprung() || P.hz > 0) choose('l'); else inp.loop = true; }; /* beim Aufladen vorgemerkt, dann startet er nach dem Absprung */
function loopKnopf() {
  const h = !craft.kite || !!P.ss; if (lp.hidden !== h) lp.hidden = h; if (h) return; const K = P.K, luft = imSprung(); if (P.want === 'l' && !P.air && !(P.hz > 0)) P.want = null; /* Sprung abgebrochen */ const hl = heliGeht() || K.loop && K.art === 'heli', an = !!K.loop || P.want === 'l' || !!P.lq && luft, zu = !hl && !loopFrei(), geht = hl || !zu && (an || P.hz > 0 || (luft ? leftAir() > trick(liste(), 'l').min : loopGeht()));
  { const n = hl ? 'Heliloop' : 'Loop'; if (lp.firstChild.data !== n) lp.firstChild.data = n; }
  if (lvl.hidden === zu) { lvl.hidden = !zu; lvl.textContent = `ab Level ${trick(liste(), 'l').lv}`; } lp.classList.toggle('lauf', an); lp.classList.toggle('aus', !geht);
}
function trickMenu() {
  { const l = liste(); if (l !== tmL) { if (mode === 'play' && cfg.board === 'freestyle' && cfg.sport === 'kite' && P.air <= 0 && /^(kfree|kite)$/.test(tmL)) tip(l === 'kfree' ? 'Flachwasser: Hier gehen deine Freestyle-Tricks' : 'Brandung: Hier springst du hoch, mit den Freeride-Tricks', 3.5); tmL = l; } } if (tmS !== tmKey()) buildMenu(); const charge = !P.air && !phone && P.hz > 0.1 /* am Handy bleibt beim Aufladen der Daumen auf dem Knopf, die Leiste kommt erst nach dem Loslassen */, luft = dead <= 0 && P.air > 0 && (!P.hop || P.tk.seq.length + (P.tk.rot ? 1 : 0) > 0), show = dead <= 0 && charge || luft, hc = $('hud').classList; tm.classList.toggle('show', show); hc.toggle('tricks', show && (luft || phone)); hc.toggle('luft', luft); if (lb && !P.air) lb = inp.btn = false; /* gelandet: der Tipp für den Loop lädt keinen neuen Sprung */ $('pump').hidden = !!P.wv || !(cfg.sport === 'wing' && !P.air || craft.kite && !P.air && !P.hz && !P.mv && P.dry < 0.35); loopKnopf(); $('hud').classList.toggle('wing', cfg.sport === 'wing'); $('hud').classList.toggle('kite', !!craft.kite); if (!show) return; const left = P.air ? leftAir() : 9;
  for (const b of tm.children) { const id = b.dataset.id, on = P.air ? P.tk.busy(id) || !!P.K?.loop && (P.tk.lr.at(-1) || 'l') === id : P.want === id; b.className = on ? 'on' : P.air && (P.tk.seq.includes(id) || P.tk.lr.includes(id)) ? 'done' : P.air ? ['late', 'risk', ''][P.tk.can(id, left)] : ''; b.setAttribute('aria-pressed', on); } const B = [...tm.children]; tm.classList.toggle('wahl', B.some(b => b.className === 'on')); tm.classList.toggle('aus', P.air > 0.5 && B.every(b => b.className === 'late' || b.className === 'done')); /* geht nichts mehr, ist der Blick auf die Landung frei */
}
// Zeitlupe nach dem Absprung, bis ein Trick gewählt ist
function tempo(raw) { const wait = mode === 'play' && P.air && !P.hop && !P.K?.loop && !P.lq && !P.tk.any && !P.tk.seq.length && P.slow < 0.6 && leftAir() > 0.45; if (wait) P.slow += raw; pace = damp(pace, wait ? (leftAir() < 2 ? 0.38 : 0.6) : 1, wait ? 14 : 6, raw); return pace; }
let pace = 1;
const kc = $('kw').getContext('2d');
const rc = $('rose').getContext('2d'); let ht = 0, icT = 0; /* so lange stehen Kamera und Ton noch da, ein Tipp ins Bild holt sie zurück */
const karte = new Karte($('map'), waves), mapView = () => karte.ausschnitt(spotKey, P);
const drawMap = () => karte.male(spotKey, P, { andere: alleAnderen(), boje: buoy, kite: craft.kite ? V(P.x, P.y + 1, P.z).addScaledVector(P.K.k, LINE).project(cam) : null });
// Windloch melden, sobald der Fahrer wirklich darin steckt, höchstens alle 40 s
let flaute = 0, gesagt = -99;
function windloch(dt) { flaute = mode === 'play' && !fly && !P.ss && !P.air && dead <= 0 && P.wf?.lo < 0.62 ? flaute + dt : 0; if (flaute > 1.2 && tipT < 0 && time - gesagt > 40) { gesagt = time; tip('Windloch: Das Ufer nimmt dir den Wind. Weiter draußen weht es', 3.5); } }
// Am PC steht auf jedem Knopf seine Taste, und unten zeigt eine Leiste, was gerade geht
if (!phone) { $('hud').classList.add('pc'); for (const [id, k] of Object.entries({ act: 'Leertaste', pump: 'E', lp: 'F', wk: 'Q', weg: 'Enter' })) $(id).dataset.k = k; $('bm').title = 'Menü (Esc)'; $('bc').title = 'Kamera (C)'; $('bs').title = 'Ton'; }
function leiste() {
  if (phone) return; const el = $('tasten'), an = id => !$(id).hidden; el.hidden = cfg.leiste === false; if (el.hidden) return;
  zeichne(el, { sport: cfg.sport, start: !!P.ss, weg: an('weg'), land: P.dry > 0.35, act: $('act').textContent, foil: P.foil > 0.5, kraft: $('pump').textContent, seite: wbt.textContent, e: an('pump'), f: an('lp') && !lp.classList.contains('aus'), q: an('wk') });
}
// Unter dem Balken steht, wie hoch es auf diesem Level gehen kann, und nach dem Loslassen, wie gut der Absprung saß. Die Höhen sind gemessen (--teil weite), hub zählt mit 1,65
const bisHoch = () => !craft.kite ? (S().foil ? 0.5 : 0) + Math.min(steigt(1, 1) + (S().foil ? 1.6 * (P.dk || 0) : 1 /* so viel schiebt eine kleine Welle mit */), deckel(1, 1)) ** 2 / 2 / (G - 0.55 * Math.min(S().foil ? 3.6 : 2.6, ((W.x - P.vx) ** 2 + (W.z - P.vz) ** 2) * (S().foil ? 0.018 : 0.012))) /* wie airStep */ : ({ 12: 4, 18: 5.8, 25: 7.4, 33: 8 }[cfg.wind] * (SPOTS[spotKey].hub ?? 1) ** 1.65 * bau().H / bau().B ** 0.4 * (kf() ? 0.86 : 1) * gesamt(hoeher(sprungLevel(), 1) * schwung(fahrtR(), sprungLevel(), 1)));
const gutText = x => { const z = zone(x), t = treffer(x); return z === 'gruen' ? t === 1 ? skR < 0.8 ? 'Perfekt, aber zu langsam' : 'Perfekt!' : t > 0.6 ? 'Sehr gut' : t > 0.25 ? 'Gut' : 'Knapp' : z === 'gelb' ? x < 0.5 ? 'Etwas zu früh' : 'Etwas zu spät' : ''; };
let skS = '', skR = 1; $('skala').style.background = VERLAUF;
function skalaZeigen(dt) {
  { const s = P.hz > 0 && !P.kw && !P.air ? `Level ${sprungLevel()}, ${Math.round(anlauf() * 3.6)} km/h: bis ${Math.round(bisHoch())} m${kicker(-0.2, 1.9) ? ', mit Kicker mehr' : ''}` : P.kw || skT > 0 ? gutText(skX) : skS; if (s !== skS) { $('guete').textContent = skS = s; $('guete').classList.toggle('voll', s === 'Perfekt!'); } }
  const an = P.hz > 0 && !P.air && dead <= 0; skT = an ? 0 : skT - dt; $('skala').classList.toggle('show', an || skT > 0); $('hud').classList.toggle('laden', an); if (an || skT > 0) $('zeiger').style.transform = `translateX(${(skX * 100).toFixed(1)}%)`; }
function hud(dt) {
  windloch(dt); skalaZeigen(dt);
  if ((msgT -= dt) < 0) $('msg').style.opacity = 0; if ((tipT -= dt) < 0) $('tip').style.opacity = 0; $('ld').firstElementChild.style.strokeDashoffset = 371; if (cfg.sport === 'wing' || craft.kite) { const d = craft.kite ? Math.max(P.ov || 0, 0.45 * (P.sk || 0), kf() ? Math.min(1, (P.hot || 0) / 0.55) : 0) : Math.max(clamp(((P.dk || 0) + (P.hot || 0)) / 0.88, 0, 1), cfg.sport === 'wing' && P.foil > 0.5 ? clamp(0.45 + (P.B.y - P.fw - 0.5) * 1.15, 0, 1) : 0), b = $('pump'); /* Wingfoil: Der Ring zeigt, wie hoch das Board fliegt, die Marke daneben das Gewicht */ b.classList.toggle('gw', cfg.sport === 'wing'); if (cfg.sport === 'wing') b.style.setProperty('--g', (P.gw || 0).toFixed(2)); b.style.setProperty('--d', d.toFixed(3)); b.style.setProperty('--f', d > 0.75 ? '#ff5a36' : d > 0.5 ? '#f0b429' : '#5fd3c9'); b.classList.toggle('rot', d > 0.75); } if ((ht += dt) < 0.08) return; ht = 0;
  { const hoch = P.air && P.maxh > 1 && !P.hop; $('vn').textContent = hoch ? Math.max(0, P.y - waves.height(P.x, P.z)).toFixed(1).replace('.', ',') : Math.round(P.u * 3.6); $('ve').textContent = hoch ? 'm hoch' : 'km/h'; $('hud').classList.toggle('sagt', msgT > 0); $('hud').classList.toggle('ruhig', (icT -= 0.08) < 0); } const b = best[cfg.sport] || {}; $('pkt').textContent = P.air && P.maxh > 1 ? '' : `${score} Punkte${fahrt ? '' : !frei4all ? `, Level ${stufe(xp())}` : b.punkte ? `, Rekord ${b.punkte}` : ''}`; if (fahrt) aufgaben(); $('uhr').hidden = $('auf').hidden = !fahrt; if (!frei4all) { if (!fahrt) $('sub').style.setProperty('--x', `${spanne(xp()).teil * 100}%`); if (dead <= 0 && !P.ss) lernen(P.u * 0.045); if (lvNeu && msgT < 0 && !P.air && dead <= 0) { const n = auswahl().filter(t => t.lv === lvNeu).map(t => t.n); say(`Level ${lvNeu}`, !n.length ? 'Neue Tricks auf Twintip und Directional' : `Neu: ${n.length > 1 ? `${n.slice(0, -1).join(', ')} und ` : ''}${n.at(-1)}`, 4); snd.whoosh(); lvNeu = 0; } } $('sub').classList.toggle('lv', !!fahrt || !frei4all); $('hud').classList.toggle('tippt', tipT > 0);
  $('kn').textContent = `${Math.round(Math.hypot(W.x, W.z) / 0.5144)} kn`; drawMap(); trickMenu(); turnMenu(0.08); $('weg').hidden = !P.ss || /sitzen|bereit/.test(P.ss.ph); stick.classList.toggle('weg', !!P.ss); const ki = !!craft.kite && !P.ss && !P.air && dead <= 0 && (!!P.kw || !P.hz && P.K.down <= 0 && !!kicker(1.15, 1.9)); /* wer jetzt drückt, ist bei Grün kurz vor der Rampe. Eine Viertelsekunde Reaktion ist eingerechnet, und beim Laden wird er langsamer */ $('act').classList.toggle('kicker', ki || !!craft.kite && P.hz > 0 && !!kicker(-0.2, 1.9)); $('act').classList.toggle('lang', !!P.ss); $('act').textContent = P.ss ? { warten: 'Daumen hoch', daumen: 'Er lässt los', hoch: 'Kite steigt', gehen: 'Laufen', sitzen: 'Board an', bereit: 'Los' }[P.ss.ph] : P.dry > 0.35 ? 'Ins Wasser' : heliGeht() ? 'Heliloop' : craft.kite && P.air && !P.hop && frei(trick(liste(), 'l')) ? 'Loop' : P.hz && !P.kw ? 'Halten' : ki ? 'Kicker' : 'Sprung'; if (craft.kite) stick.classList.toggle('flat', !P.air); stick.classList.toggle('air', !!P.air); leiste();
  $('kw').hidden = !craft.kite; if (craft.kite) { const c = kc, K = P.K, sx = -K.wz / Math.hypot(K.wx, K.wz), sz = K.wx / Math.hypot(K.wx, K.wz), x = 66 + (K.k.x * sx + K.k.z * sz) * 58, y = 74 - K.k.y * 58, p = clamp(K.T / 1400, 0, 1); c.clearRect(0, 0, 132, 84); c.fillStyle = 'rgba(14,42,71,.4)'; c.strokeStyle = 'rgba(232,244,243,.6)'; c.lineWidth = 4; c.beginPath(); c.arc(66, 74, 60, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#5fd3c9'; c.lineWidth = 7; c.beginPath(); c.arc(66, 74, 60, -Math.PI / 2 - 0.2, -Math.PI / 2 + 0.2); c.stroke();
    c.strokeStyle = `rgb(${232 + p * 8},${244 - p * 64},${243 - p * 202})`; c.lineWidth = 2 + p * 6; c.beginPath(); c.moveTo(66, 74); c.lineTo(x, y); c.stroke(); const a = Math.atan2(K.h.x * sx + K.h.z * sz, K.h.y + (K.k.y > 0.8 ? -(K.h.x * K.wx + K.h.z * K.wz) : 0)); c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#e8f4f3'; c.beginPath(); c.moveTo(0, -11); c.lineTo(9, 7); c.lineTo(-9, 7); c.fill(); c.restore(); }
  const c = rc; c.clearRect(0, 0, 132, 132); c.save(); c.translate(66, 66); c.fillStyle = 'rgba(14,42,71,.5)'; c.beginPath(); c.arc(0, 0, 64, 0, 7); c.fill(); const dr = (yaw, f) => { c.save(); c.rotate(camYaw - yaw); f(); c.restore(); }; dr(Math.atan2(wdir.x, wdir.z), () => { c.fillStyle = '#e8f4f3'; c.beginPath(); c.moveTo(0, -40); c.lineTo(15, -12); c.lineTo(5, -15); c.lineTo(5, 38); c.lineTo(-5, 38); c.lineTo(-5, -15); c.lineTo(-15, -12); c.fill(); }); if (buoy.visible) dr(Math.atan2(buoy.position.x - P.x, buoy.position.z - P.z), () => { c.fillStyle = '#ff6a1f'; c.beginPath(); c.arc(0, -54, 8.5, 0, 7); c.fill(); }); c.restore();
}

// Regen: Striche in einem Kasten um die Kamera, der Wind drückt sie schräg
const rain = baueRegen(phone ? 2600 : 5200); scene.add(rain);

// ---------- Ton ----------
const snd = new Sound(), ear = {}; const ton = () => { $('sw').style.opacity = cfg.stumm ? 0 : 1; snd.mute(cfg.stumm); }; ton();
function sound(dt) { // was gerade zu hören ist, kommt aus Fahrt, Wind, Ufer und Kamera
  if (!snd.on) return; const e = cam.matrixWorld.elements, side = (x, z) => { const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz) || 1; return (dx * e[0] + dz * e[2]) / l * 0.8; }, q = life.L?.[Math.round((life.s0 || 0) / 4)], S0 = SPOTS[spotKey];
  ear.aw = Math.hypot(W.x - P.vx, W.z - P.vz); ear.v = P.u; ear.fly = P.air || dead > 0; ear.foil = P.foil > 0.5; ear.line = craft.kite ? clamp((P.K?.T || 0) / 1100 - 0.4, 0, 1.6) : 0; ear.wave = !!S0.wave && !bucht(); ear.Hs = waves.swell(P.x, P.z, so).H; ear.shore = q ? life.dist ?? 1e3 : 1e3; ear.pan = q ? side(q[0], q[1]) : 0; ear.trees = spotKey === 'lauterbourg' || spotKey === 'epplesee' || spotKey === 'reschensee'; ear.alp = spotKey === 'reschensee'; ear.rain = rain.visible ? rain.material.uniforms.k.value : 0; ear.gulls = mode === 'play' ? life.birds.map(b => [Math.hypot(b.p.x - P.x, b.p.y, b.p.z - P.z), side(b.p.x, b.p.z)]) : null; snd.tick(dt, ear);
}

// ---------- Eingabe ----------
const readKeys = () => leseEingabe(craft.kite && mode === 'play' && !P.air);
addEventListener('keydown', e => { if (mode !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (!e.repeat) halt ? escape() : pause(); return; } if (halt) return; if (fly) { e.preventDefault(); if (!e.repeat) flySkip(); return; } if (e.code === 'KeyC') camN = (camN + 1) % 3; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat) { const d = /^(Digit|Numpad)([1-6])$/.exec(e.code), t = d && slots()[d[2] - 1]; if (t && (P.air || tm.classList.contains('show'))) choose(t.id); if (wm.classList.contains('show') && d) turnTo(wm.children[d[2] - 1]?.dataset.id); if (e.code === 'KeyQ') { wmOpen = wmOpen ? 0 : 5; turnMenu(0); } if (e.code === 'KeyE' || e.code === 'KeyX') inp.zug = true;
  if (e.code === 'KeyF' || e.code === 'KeyL') loopTipp(); if (e.code === 'KeyH' && !phone) { cfg.leiste = cfg.leiste === false; save(); tip(cfg.leiste ? '' : 'H blendet die Tasten wieder ein', cfg.leiste ? 0 : 3); leiste(); } if (e.code === 'Enter' && P.ss) strandWeg(); } if (!e.repeat || !/^Key[FL]$/.test(e.code)) keys[e.code] = 1; });
let lb = false, lid = null, lx = 0; /* der Finger rechts dreht die Kamera */ const stick = $('stick'), daumen = new Stick(stick, $('knob'));
addEventListener('pointerdown', e => { if (mode !== 'play' || halt || e.target.closest('button')) return; if (fly) return flySkip(); const left = e.clientX < innerWidth * 0.55, mouse = e.pointerType === 'mouse';
  if (daumen.frei && left && !mouse) daumen.greife(e); else if (lid === null) { lid = e.pointerId; lx = e.clientX; icT = 5; if (!left && !mouse && craft.kite && P.air && !P.hop && (frei(trick(liste(), 'l')) || heliGeht())) lb = inp.btn = true; /* in der Luft: rechts ins Bild tippen zieht den Loop */ } });
addEventListener('pointermove', e => { if (daumen.haelt(e)) daumen.bewege(e); else if (e.pointerId === lid) { lookOff = clamp(lookOff - (e.clientX - lx) * 0.008, -3.1, 3.1); lx = e.clientX; } });
const pu = e => { if (daumen.haelt(e)) daumen.lasse(); if (e.pointerId === lid) { lid = null; if (lb) lb = inp.btn = false; } }; addEventListener('pointerup', pu); addEventListener('pointercancel', pu);
taste($('act'), v => { inp.btn = v; }); taste($('pump'), v => { inp.pb = v; if (v) inp.zug = true; });
addEventListener('contextmenu', e => { if (!e.target.closest?.('textarea')) e.preventDefault(); }); document.addEventListener('touchmove', e => { if (mode === 'play' && !halt) e.preventDefault(); }, { passive: false });
taste(lp, v => { inp.lb = v; if (v) loopTipp(); }); $('weg').onpointerdown = e => { e.preventDefault(); strandWeg(); }; $('bm').onclick = () => pause(); $('bc').onclick = () => { camN = (camN + 1) % 3; }; $('bs').onclick = () => { cfg.stumm = !cfg.stumm; ton(); save(); };

// ---------- Menü ----------
const records = () => { const b = best[cfg.sport] || {}, r = [b.kmh && `${b.kmh} km/h`, b.hoehe && `${String(b.hoehe).replace('.', ',')} m hoch`, b.welle && `${b.welle} s auf der Welle`, b.punkte && `${b.punkte} Punkte`].filter(Boolean); return r.length ? ` Deine Rekorde: ${r.join(', ')}.` : ''; };
const buch = { get alle() { return auswahl(); }, frei, slots, stand: () => spanne(xp()), get eigen() { return !!mein()[wahlK()]; }, get offen() { return !!mein().alles; }, wahl(ids) { mein()[wahlK()] = ids; if (!ids) delete mein()[wahlK()]; save(); }, oeffnen(v) { mein().alles = v; save(); } };
const wizard = createMenu({ grafik, stufe() { qualitaet(); save(); }, buch, cfg, SPORTS, SPOTS, KITE, groessen, FOILWIND, brandet, records, loadSpot, tages: { tag: () => tagVon(), rekord, start: tagLos }, apply() { setup(); save(); }, play: () => losfahren(), chart: () => karte.revier(spotKey) });
let geflogen = ''; const losfahren = () => { const neu = geflogen !== cfg.spot; geflogen = cfg.spot; play(neu && !matchMedia('(prefers-reduced-motion:reduce)').matches); }; // Den Anflug gibt es einmal je Revier, die nächste Runde beginnt sofort
// Pause: Das letzte Bild bleibt stehen, die Schleife rechnet und zeichnet nicht. Weiter geht es erst auf Knopfdruck, auch nach einem Tabwechsel
function pause() { if (mode !== 'play' || halt) return; halt = true; loslassen(); if (!P.air) absetzen(); /* ein halb geladener Sprung ginge sonst beim Weiterfahren los */ snd.ruhe(true); save(); zeigeBlatt({ titel: 'Pause', unter: fahrt ? `Tagesfahrt, noch ${fahrt.uhr}` : phone ? '' : 'Esc fährt weiter.', zeilen: fahrt?.stand(), knoepfe: [['Weiter', weiter], ...(fahrt ? [['Von vorn', () => tagLos().catch(menu)]] : []), ['Ins Menü', menu]], esc: weiter }); }
function weiter() { halt = false; schliesse(); snd.ruhe(false); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.ruhe(true); } else { snd.ruhe(halt); if (halt) draw(1e-3); } });
// ---------- Tagesfahrt ----------
/* Ohne Anflug: Er würde den Fahrer schon vor dem Start ein Stück mitnehmen. Eigenes Revier und Material kommen beim Menü zurück */
async function tagLos(noch = () => true) {
  snd.start(); /* vor dem Warten: iPhones erlauben Ton nur direkt im Tipp */ const tag = tagVon(); await loadSpot(tag.cfg.spot); if (!noch()) return; /* inzwischen zurückgegangen */ weiter(); eigen ||= { cfg: { ...cfg } }; Object.assign(cfg, tag.cfg); fahrt = new Fahrt(tag); aufS = ''; play(false);
}
let aufS = ''; function aufgaben() { $('uhr').textContent = fahrt.uhr; $('sub').style.setProperty('--x', `${Math.max(0, fahrt.rest / DAUER) * 100}%`); const k = fahrt.kurz(), s = JSON.stringify(k); if (s !== aufS) { aufS = s; $('auf').replaceChildren(aufgabenListe(k)); } }
function tagTick(dt) {
  const m = fahrt.tick(dt, dead > 0 ? 0 : P.u * 3.6, P.air > 0); for (const a of fahrt.neu()) { score += BONUS; lernen(BONUS); tip(`Aufgabe geschafft: ${a.text}, +${BONUS} Punkte`, 3.5); snd.whoosh(); }
  if (m === 'zehn') { tip('Noch 10 Sekunden', 2.5); snd.whoosh(); } if (m === 'ende') ergebnis();
}
function ergebnis() {
  const { tag } = fahrt, neu = merke(tag.key, score, fahrt.geschafft), r = rekord(tag.key), zahl = v => v.toLocaleString('de-DE'), wo = tagOrt(tag), stand = fahrt.stand(); save(); hud(1); halt = true; loslassen(); snd.ruhe(true);
  zeigeBlatt({ titel: neu && r.versuche > 1 ? 'Neuer Tagesrekord' : 'Zeit ist um', gross: `${zahl(score)} Punkte`, unter: `${wo}. ${neu ? 'Dein bestes Ergebnis heute' : `Dein Rekord heute: ${zahl(r.punkte)}`}`, zeilen: stand, sperre: 700, esc: menu, knoepfe: [['Teilen', b => teilen(b, teiltext(tag, score, stand, location.origin + location.pathname, wo))], ['Nochmal', () => tagLos().catch(menu)], ['Ins Menü', menu]] });
}
const tagOrt = t => `${SPORTS[t.cfg.sport].n}, ${SPOTS[t.cfg.spot].name}, ${t.cfg.wind} Knoten`;
async function teilen(b, text) { // Am Handy über das Teilen-Menü, sonst in die Zwischenablage. Geht beides nicht, steht der Text zum Kopieren da
  if (phone && navigator.share) try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); b.textContent = 'Kopiert'; } catch { zeigeText(text); }
}
function menu() { weiter(); lvNeu = 0; if (helfer) helfer.R.g.visible = false; st.land = null; rec('punkte', score); if (eigen) { Object.assign(cfg, eigen.cfg, { stumm: cfg.stumm, grafik: cfg.grafik }, 'leiste' in cfg ? { leiste: cfg.leiste } : {}); } fahrt = eigen = null; save(); mode = 'menu'; flyEnd(); $('hud').hidden = true; $('menu').hidden = false; setup(); wizard.show('haupt'); }
function play(flug) { fly = null; sichern().catch(() => {}); $('hud').classList.remove('fly'); mode = 'play'; tmL = ''; icT = 7; snd.start(); lookOff = 0; $('menu').hidden = true; $('hud').hidden = false; setup(); strandAn(); say(fahrt ? 'Tagesfahrt' : S().n, `${SPOTS[spotKey].name}, ${cfg.wind} Knoten Wind${craft.kite ? `, ${cfg.kite === 'freeride' ? 'Kite' : bau().n}\u00a0${ksize()}\u00a0m²${kf() ? ', Foilboard' : direkt() ? ', Waveboard' : cfg.board === 'freestyle' ? ', Freestyle' : ''}` : ''}`, flug ? 4.5 : 2); $('pump').textContent = craft.kite ? 'Power' : 'Pumpen'; wbt.textContent = 'Wenden'; stick.classList.toggle('flat', !!craft.kite); if (flug) { flyStart(); tip(phone ? 'Antippen überspringt den Flug' : 'Taste überspringt den Flug', FLY); } else hints(); }
function hints() { const m = !phone; if (P.ss) return tip(m ? 'Dein Helfer hält den Kite. Leertaste: Daumen hoch, dann lässt er los. Enter überspringt' : 'Dein Helfer hält den Kite. Tipp auf „Daumen hoch“, dann lässt er los', 9); tip(cfg.sport === 'wing' ? (m ? 'E pumpt den Wing, bis das Board aufs Foil steigt. W nimmt das Gewicht nach vorn: Das Foil sinkt. S nach hinten: Es steigt' : 'Pumpen halten, bis das Board aufs Foil steigt. Stick vor: Gewicht nach vorn, das Foil sinkt. Stick zurück: Es steigt') : m ? 'A und D lenken, W gibt Zug. Leertaste halten und bei Grün loslassen springt, dazu ein Trick mit 1 bis 6' : 'Stick lenkt, nach oben gibt Zug. Sprung halten und bei Grün loslassen, dann den Trick unten antippen', 7); if (craft.kite) tip(cfg.wind > 18 && passung(P.K) > 1 ? 'Dein Kite ist groß für den Wind. Kommt eine Böe, gegen den Wind lenken, sonst reißt er dich um' : kf() ? (m ? 'Mit Fahrt steigt das Board aufs Foil, E bringt Power. Wird es zu schnell, E loslassen. Leertaste halten und bei Grün loslassen springt' : 'Mit Fahrt steigt das Board aufs Foil, Power hilft. Wird es zu schnell, lass den Knopf los. Sprung halten und bei Grün loslassen') : m ? 'A und D lenken, den Kite fliegt das Spiel. Leertaste halten und bei Grün loslassen springt, dazu ein Trick mit 1 bis 6' : `Sprung halten und bei Grün loslassen, dann den Trick unten antippen. Power bringt Zug${loopFrei() ? ', Loop fliegt den Kite im Kreis' : ''}`, 9); }

// ---------- Schleife ----------
let last = 0;
const takt = new Takt(), zw = new Zwischen(); let zwP = null; // fester Takt der Physik, siehe takt.js
// Was sich im Bild zwischen zwei Schritten bewegt. Immer dieselben Objekte, damit je Bild nichts neu entsteht
const zwL = [['x'], ['y'], ['z'], ['yaw', 1], ['pit'], ['rol']].map(([k, w]) => [null, k, w]), zwB = [['x'], ['y'], ['z'], ['yaw', 1], ['pit'], ['rol']].map(([k, w]) => [null, k, w]), zwK = ['kd', 'le'].flatMap(v => ['x', 'y', 'z'].map(k => [null, k, 0, v])), zwS = ['hike', 'crouch', 'boom', 'lean', 'turn', 'side', 'load', 'lad', 'stroke', 'steer', 'sheet', 'sl'].map(k => [null, k]), zwAlle = [...zwL, ...zwB, ...zwK, ...zwS];
function zwischenFelder() { for (const f of zwL) f[0] = P; for (const f of zwB) f[0] = doll ? bd : null; for (const f of zwK) f[0] = st[f[3]]; for (const f of zwS) f[0] = st; return zwAlle; }
function zeichne3d(dt) { // Bild zum Zeitpunkt zwischen den letzten beiden Schritten
  const a = takt.anteil, r = (1 - a) * H; if (!zw.da || zwP !== P || Math.hypot(P.x - zw.von[0], P.z - zw.von[2]) > 2) return draw(dt); /* gerade versetzt oder neu gestartet */
  const f = zwischenFelder(); zw.setze(f, a); doll?.zwischen(a); time -= r; waves.tick(-r); draw(dt); waves.tick(r); time += r; doll?.zurueck(); zw.zurueck(f);
}
function advance(dt) {
  readKeys(); for (let n = takt.schritte(dt); n > 0; n--) { zw.merke(zwischenFelder()); zwP = P; time += H; waves.tick(H); step(H); } if (lid === null) lookOff = damp(lookOff, 0, 1.2, dt);
  if (mode === 'play' && buoy.visible) { bt += dt; const d = Math.hypot(P.x - buoy.position.x, P.z - buoy.position.z); if (d < 9) { nB++; fahrt?.boje(); const n = 100 + Math.max(0, Math.round(150 - bt * 3)); if (time - (P.lz ?? -9) < 1.7) { score += n; lernen(n); tip(`Boje ${nB}: +${n} Punkte`, 2); } /* gerade gelandet: die Trickmeldung bleibt stehen */ else add(n, `Boje ${nB}`, `${Math.round(bt)} s`); placeBuoy(); } }
  if (fahrt && mode === 'play') tagTick(dt);
}
function loop(t) { requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = clamp(raw, 0.001, 0.05); last = t; if (document.hidden || halt || window.Intro?.ruht()) return; const dp = dt * tempo(dt); advance(dp); zeichne3d(dp); if (mode === 'play') hud(dt); sound(dt);
  if (!STUFE[cfg.grafik] && auto.bild(raw)) qualitaet(); }
(window.Intro?.laden || (f => setTimeout(f, 30)))(() => { setup(); $('menu').hidden = false; wizard.show(location.hash === '#tag' ? 'tag' : 'haupt'); addEventListener('hashchange', () => { if (location.hash === '#tag' && mode === 'menu') wizard.show('tag'); }); const l = $('load'); l.style.opacity = 0; setTimeout(() => l.remove(), 600);
  if (location.hash === '#test') { cfg.start = 'wasser'; } /* die Tests starten im Wasser, nur der Teil strand nicht */ if (location.hash === '#test') window.T = { tipp: loopTipp, get heliGeht() { return heliGeht(); }, meer, profiSprung, zeigeNeu, zeichne3d, takt, sky, rain, spray, glanz, auto, qualitaet, get stufe() { return bildStufe; }, get feder() { return feder; }, foilTiefe: () => foilTiefe({}), get gruen() { return Math.round((cfg.sport === 'kite' ? BAHN_KITE : BAHN) * 30); }, leinen: VD, strandWeg, foiler, TRICKS, best, slots, buch, set alle(v) { frei4all = v; }, schwelle: l => STUFEN[l - 1], lernen, get helfer() { return helfer; }, tempo, wende: turnTo, turnMenu, life, snd, sound, SPOTS, mapView, buoy, mates, scene, water, rider, get craft() { return craft; }, crash, launch: jump, choose, trickMenu, leftAir, tm, get doll() { return doll; }, advance, draw, hud, play, menu, pause, loop, punkte, tagLos, tagesfahrt(tag) { eigen ||= { cfg: { ...cfg } }; Object.assign(cfg, tag.cfg); fahrt = new Fahrt(tag); play(false); }, get fahrt() { return fahrt; }, setup, wizard, karte, records, vf, pfeil, cfg, inp, waves, keys, cam, R, get P() { return P; }, get fly() { return fly; }, flySkip, self, W, get st() { return st; }, get score() { return score; }, set look(v) { lookOff = v; }, set camN(v) { camN = v; }, get dead() { return dead; }, msg: () => $('msg').textContent }; else { requestAnimationFrame(t => { last = t; loop(t); }); setTimeout(() => sichern().catch(() => {}), 2000); zeigeNeu(); } });
