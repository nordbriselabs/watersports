// Die anderen auf dem Wasser: Kiter setzen und fahren lassen, Sprünge der Profis, Vorfahrt ansagen, Zusammenstoß. Wingfoiler und Windsurfer fahren in js/foiler.js, die Regeln stehen in js/verkehr.js
import { txt } from './sprache.js';
import * as THREE from 'three';
import { SPOTS, bake } from './world.js';
import { person } from './spots.js';
import { mateKite } from './rider.js';
import { Foiler, bahnen } from './foiler.js';
import { beruehrt, liegt, umwerfen, weiche } from './verkehr.js';
import { bauePfeil, zeigeAuf } from './pfeil.js';
import { dye } from './tuchfarbe.js';
import { LINE } from './aero.js';
import { clamp, damp, lerp, rr, sstep } from './mathe.js';
import { V } from './vektor.js';
import { cfg } from './einstellungen.js';

const kH = V(), kC = V(), kb = V(), quer = V(), M = new THREE.Matrix4();

/* leinenStoff: Material der Leinen. free, seaward: Platzsuche aus js/startplatz.js. tip, crash, splash: Hinweis, Sturz und Spritzer im Spiel. jubel: Leute am Strand jubeln.
   tipAus(Text): den Hinweis bald ausblenden, wenn er noch dasteht */
export function andereFahrer(lage, { scene, cam, water, waves, phone, leinenStoff, free, seaward, tip, tipAus, crash, splash, jubel }) {
  const mates = [], vorlagen = {}, foiler = new Foiler(scene), pfeil = bauePfeil(); scene.add(pfeil);
  // Andere Kiter auf dem Wasser: fahren halbwinds hin und her, springen ab und zu
  function crew() {
    const { wdir, wms, spotKey } = lage;
    mates.forEach(m => scene.remove(m.g, m.k, m.l)); mates.length = 0; vf.f = null; vf.kennt = {}; foiler.setzen([], 0, wdir, wms); const D = SPOTS[spotKey]; const b = Math.atan2(wdir.x, wdir.z) + Math.PI / 2; if (D.foiler) foiler.setzen(bahnen(D.foiler, b, wdir, (x, z, a) => free(x, z, a, 1.3), (x, z) => waves.ground(x, z) < -1.3 && !D.tabu(x, z)), b, wdir, wms); const alle = phone ? Math.min(D.kiter ?? 5, 11) : D.kiter ?? 5, innen = D.bucht ? Math.round(alle * D.bucht.kiter / D.kiter) : 0;
    for (const [sx, sz, max] of [[...seaward(...D.start, 1.1), alle - innen], ...(innen ? [[...D.bucht.platz, alle]] : [])]) for (let i = 0; i < Math.max(9, max * 2) && mates.length < max; i++) { const o = (i % 2 ? 1 : -1) * (32 + i * 17), al = (i * 97 % 190) - 95, x = sx + Math.sin(b) * al + Math.sin(b + Math.PI / 2) * o, z = sz + Math.cos(b) * al + Math.cos(b + Math.PI / 2) * o, A = Math.min(130, free(x, z, b, 0.5), free(x, z, b + Math.PI, 0.5)) - 12; if (A < 40) continue;
      const g = new THREE.Group(), p = person(mates.length * 2 + 1, true), bd = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 1.38), new THREE.MeshStandardMaterial({ color: [0xf0b429, 0xe2572b, 0x57a05a, 0xe8e6e0, 0x1f7fb5][mates.length % 5], roughness: 0.4 })); const profi = !!D.profis && mates.length % 5 < 2 && mates.filter(m => m.profi).length < D.profis; bd.userData.float = profi; /* das Board bleibt lose, er nimmt es im Sprung ab */ p.add(bd); bake(p); g.add(p); const kind = ['wave', 'freeride', 'c', 'matte'][mates.length % 4], src = vorlagen[kind] ||= mateKite(kind), k = src.g.clone(true); const l = new THREE.LineSegments(new THREE.BufferGeometry(), leinenStoff); l.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); l.frustumCulled = false; k.traverse(q => { if (q.isMesh && q.material.map) { q.material = q.material.clone(); q.material.map = q.material.emissiveMap = dye(q.material.map, mates.length); } }); scene.add(g, k, l); mates.push({ g, p, k, l, x, z, b, A, s: rr(0.8) * A, d: i % 2 ? 1 : -1, v: 6 + Math.random() * 3 * wms / 9, sg: 1, j: 4 + Math.random() * 14, y: 0, vy: 0, ox: 0, oz: 0, fa: 1, ks: 1, kk: V(), tip: src.tip, profi, bd, lee: 0 }); if (profi) mates.at(-1).v += 2.5; }
  }
  // Big Air der Profis: Höhe je Windstärke in m. Dazu ein Trick, solange er fliegt: Kiteloop (megaloop), Rolle, Doppelrolle oder Board abnehmen. q: wie weit der Sprung ist, 0 bis 1
  const PROFI = { 12: 7, 18: 15, 25: 23, 33: 30 }, FALL = 5.2; let gestaunt = 0;
  function profiSprung(m) { const { P } = lage, h = PROFI[cfg.wind] * (0.6 + 0.4 * Math.random()); m.vy = Math.sqrt(2 * FALL * h); m.sp = { t: 0, T: 2 * m.vy / FALL, h, art: cfg.wind < 18 ? 'rolle' : ['loop', 'loop', 'doppel', 'board', 'rolle'][Math.floor(Math.random() * 5)], s: Math.random() < 0.5 ? -1 : 1 }; if (Math.hypot(m.g.position.x - P.x, m.g.position.z - P.z) < 170) splash(m.g.position.x, m.g.position.y, m.g.position.z, 14, 4); }
  function profiLandung(m) { const { P, mode, time, tipT } = lage, g = m.g.position, d = Math.hypot(g.x - P.x, g.z - P.z), s = m.sp; m.sp = null; if (d < 170) splash(g.x, g.y, g.z, 26, 4.5); if (s.h > 10 && d < 260) { jubel(); if (d < 150 && tipT < 0 && time - gestaunt > 25 && mode === 'play' && !P.air) { gestaunt = time; tip(txt`${{ loop: 'Megaloop', doppel: txt('Doppelrolle'), board: 'Board-off', rolle: txt('Rolle') }[s.art]} vom Profi: ${Math.round(s.h)} m hoch`, 3); } } }
  const alleAnderen = () => [...mates, ...foiler.dabei], artVon = f => mates.includes(f) ? txt('Kiter') : f.art === 'wind' ? txt('Windsurfer') : txt('Wingfoiler');
  // 45-Grad-Regel: Passieren sich zwei Kiter, fliegt der in Luv den Kite hoch und der in Lee tief. Liefert 1, wenn der Spieler in Luv ist, -1 in Lee und 0, wenn die beiden sich nicht nahe kommen
  const passiert = m => { const { P, wdir } = lage, dx = m.g.position.x - P.x, dz = m.g.position.z - P.z, lee = dx * wdir.x + dz * wdir.z, q = dx * wdir.z - dz * wdir.x, vq = (m.vx - P.vx) * wdir.z - (m.vz - P.vz) * wdir.x; return Math.abs(lee) < LINE + 4 && Math.abs(q) < 12 + 1.5 * Math.max(0, -vq * Math.sign(q)) ? Math.sign(lee) : 0; };
  function sail(dt) {
    const { P, st, craft, wdir, mode, fly, dead } = lage;
    const regeln = mode === 'play' && !fly && !P.ss && !(dead > 0) && (!P.air || P.hop) && P.u > 4 && st.t > 3; /* Vorfahrt gilt nur in Fahrt, ab 14 km/h. Wer springt, wartet oder gerade anfährt, dem weichen alle aus */ let vk = 0, vd = 1e9;
    foiler.step(dt, P, (x, z) => waves.height(x, z), (x, z, h) => water.spawn(x, z, 0, 0, 0.18, 0.5, h > 0.6 ? 1.1 : 1.8), (x, z) => waves.ground(x, z) < -1.1, regeln);
    for (const m of mates) {
      const um = liegt(m, dt), kipp = m.kipp; m.fa = damp(m.fa, um ? 0 : 1, um ? 3 : 0.7, dt); if (!um) m.sg = damp(m.sg, m.d, 1.6, dt); const v = m.v * m.sg * m.fa, sb = Math.sin(m.b), cb = Math.cos(m.b); /* fa: wie viel Fahrt er nach einem Sturz wieder hat */
      m.s += v * dt; if (Math.abs(m.s) > m.A) m.d = -Math.sign(m.s); m.j -= dt; if (m.j < 0) { m.j = (m.profi ? 6 : 9) + Math.random() * (m.profi ? 9 : 16); if (m.profi) { if (m.y <= 0 && m.fa > 0.95 && Math.abs(m.sg) > 0.9 && Math.abs(m.s) < m.A * 0.75) profiSprung(m); else m.j = 1; } else if (m.fa > 0.95 && Math.abs(m.sg) > 0.9 && Math.abs(m.s) < m.A * 0.5) m.vy = 4 + Math.random() * 3; } if (m.vy || m.y > 0) { m.y += m.vy * dt; m.vy -= 5.2 * dt; if (m.sp) { m.sp.t += dt; m.lee += 4.5 * dt; } if (m.y <= 0) { m.y = m.vy = 0; if (m.sp) profiLandung(m); } } else if (m.lee > 0) m.lee = Math.max(0, m.lee - 2.6 * dt); /* nach dem Sprung läuft er die verlorene Höhe wieder auf */ const lx = wdir.x * m.lee, lz = wdir.z * m.lee;
      if (dt) weiche(m, dt, m.x + lx + sb * m.s + m.ox, m.z + lz + cb * m.s + m.oz, sb * v, cb * v, P, (x, z) => waves.ground(x, z) < -0.5, um || m.y > 0, regeln ? wdir : null); m.vx = sb * v + (m.wx || 0); m.vz = cb * v + (m.wz || 0);
      const x = m.x + lx + sb * m.s + m.ox, z = m.z + lz + cb * m.s + m.oz, y = waves.height(x, z) + 0.06 + m.y, a0 = m.b + (m.sg < 0 ? Math.PI : 0), a = a0 + Math.atan2((m.wx || 0) * Math.cos(a0) - (m.wz || 0) * Math.sin(a0), Math.max(Math.abs(v), 3)) * (1 - kipp), g = m.g, k = m.kk; /* beim Ausweichen zeigt das Board dorthin, wohin er fährt */
      const pa = regeln && craft.kite && !um ? passiert(m) : 0, pd = pa ? Math.hypot(x - P.x, z - P.z) : 1e9; if (pd < vd) { vd = pd; vk = pa; } m.vk = damp(m.vk || 0, pa < 0 ? 1 : 0, 2.5, dt);
      if (um) kH.copy(wdir).setY(0.08).normalize(); else kH.set(sb * m.sg * 0.6 + wdir.x * 0.34, m.y > 0 ? 1 : 0.62 + 0.5 * m.vk, cb * m.sg * 0.6 + wdir.z * 0.34).normalize(); const sp = m.sp, q0 = sp ? clamp(sp.t / sp.T, 0, 1) : 0, lo = sp?.art === 'loop' ? sstep(0.2, 0.62, q0) : 0; if (lo > 0 && lo < 1) { const w = lo * Math.PI * 2, r = 0.95 * Math.sin(Math.PI * Math.min(1, lo * 1.6 + 0.15)) ; kH.set(wdir.x * (0.35 + 0.5 * r), Math.cos(w) * 0.75 + 0.25, wdir.z * (0.35 + 0.5 * r)); kH.x += sb * sp.s * Math.sin(w) * 0.9; kH.z += cb * sp.s * Math.sin(w) * 0.9; kH.normalize(); } if (!k.y) k.copy(kH); k.lerp(kH, 1 - Math.exp(-dt * (lo > 0 && lo < 1 ? 9 : lerp(1.3, 5, m.fa)))).normalize(); /* nach dem Sturz sinkt sein Kite nach Lee aufs Wasser und startet von dort neu */
      g.position.set(x, y, z); g.rotation.set(0, a, 0); const side = Math.sign(Math.sin(a) * wdir.z - Math.cos(a) * wdir.x) || 1; m.p.rotation.set(0, side > 0 ? 0 : Math.PI, lerp((m.y > 0 ? 0.1 : 0.55) * Math.abs(m.sg) * m.fa, -m.ks * (side > 0 ? 1 : -1) * 1.45, kipp)); m.p.position.y = 0.05 - 0.1 * kipp; if (m.profi) { const dr = sp ? sstep(0.12, 0.72, q0) * { rolle: 1, doppel: 2, loop: 1, board: 0 }[sp.art] : 0, ab = sp?.art === 'board' ? sstep(0.15, 0.3, q0) * (1 - sstep(0.66, 0.82, q0)) : 0; if (dr) { m.p.rotation.z += sp.s * dr * Math.PI * 2; m.p.position.y += 0.9 * (1 - Math.cos(dr * Math.PI * 2)); } /* um die Hüfte, nicht um die Füße */ m.bd.position.set(0.5 * ab, 1.5 * ab, 0.25 * ab); m.bd.rotation.set(0, 0, ab * 1.45); }
      const c = m.k; c.position.set(x + k.x * LINE, y + 1.2 + k.y * LINE, z + k.z * LINE); kC.set(-wdir.x, 0.5, -wdir.z).addScaledVector(k, -kC.dot(k)).normalize(); quer.crossVectors(k, kC).normalize(); M.makeBasis(quer, k, kC); c.quaternion.setFromRotationMatrix(M); c.scale.setScalar(0.8); if (Math.abs(m.sg * m.fa) > 0.6 && !m.y && Math.random() < dt * 9 && Math.hypot(x - P.x, z - P.z) < 28) water.spawn(x, z, 0, 0, 0.3, 0.7, 1.4);
      const q = m.l.geometry.attributes.position, yb = y + lerp(1.15, 0.25, kipp); c.updateMatrixWorld(); [-1, 1].forEach((s, i) => { kb.set(m.tip[0] * s, m.tip[1], m.tip[2]).applyMatrix4(c.matrixWorld); q.setXYZ(i * 2, x + k.x * 0.5, yb + k.y * 0.5, z + k.z * 0.5); q.setXYZ(i * 2 + 1, kb.x, kb.y, kb.z); }); q.needsUpdate = true;
    }
    P.vk = damp(P.vk || 0, vk, 2.5, dt); vorfahrtSagen();
    for (const f of alleAnderen()) { // Zusammenstoß: nur in Fahrt, nicht gleich nach dem Start und nicht mit einem, der eben erst gestürzt ist
      const g = f.g.position, nah = beruehrt(f, g.x, g.y, g.z, P); if (nah && mode === 'play' && !fly && !(dead > 0) && !P.ss && st.t > 3 && P.u > 2 && !f.ruhe && Math.hypot(P.vx - f.vx, P.vz - f.vz) > 1.5) P.stoss = f; }
  }
  // Muss der Spieler ausweichen, sagt das Spiel wem und warum. Ein gelber Pfeil zeigt auf ihn, vom Bildrand aus, wenn er nicht zu sehen ist. Hat der Spieler Vorfahrt, erfährt er das je Regel einmal pro Fahrt
  const vf = { f: null, text: '', nah: 99, kennt: {} }, WARUM = { bug: txt('hat den Wind von rechts'), luv: txt('fährt in Lee') }, DARUM = { bug: txt('Wind von rechts'), luv: txt('Du fährst in Lee'), hol: txt('Er überholt dich') };
  function vorfahrtSagen() {
    const { P, dead, tipT } = lage;
    let f = null, ich = null; for (const o of alleAnderen()) if (o.rolle) { if (o.rolle.ich) { if (o.rolle.regel && !vf.kennt[o.rolle.regel]) ich = o; } else if (!f || o.rolle.t < f.rolle.t) f = o; }
    if (f) { if (vf.f !== f) { const wo = [txt('links'), txt('voraus'), txt('rechts')][zeigeAuf(pfeil, f.g.position, cam) + 1], r = f.rolle.regel; vf.text = txt`Ausweichen! ${r === 'hol' ? txt`Du überholst den ${artVon(f)} ${wo}` : txt`${artVon(f)} ${wo} ${WARUM[r]}`}`; if (!P.wv) tip(vf.text, 2.5); /* auf der Welle reicht der Pfeil */ vf.nah = 99; } vf.nah = Math.min(vf.nah, Math.hypot(f.g.position.x - P.x, f.g.position.z - P.z)); }
    else if (vf.f) { if (vf.nah < 4 && !P.air && !(dead > 0)) tip(txt`Das war knapp. Der ${artVon(vf.f)} hatte Vorfahrt`, 3); else tipAus(vf.text); } /* vorbei */ else if (ich && tipT < 0) { const r = ich.rolle.regel; vf.kennt[r] = true; tip(txt`Du hast Vorfahrt: ${DARUM[r]}. Halte Kurs`, 3); }
    vf.f = f; pfeil.visible = !!f; if (f) zeigeAuf(pfeil, f.g.position, cam);
  }
  const abseits = (x, z) => { const { wdir } = lage; for (const f of alleAnderen()) if (f.um > 0) { const g = f.g.position, a = x - g.x - wdir.x * 2, b = z - g.z - wdir.z * 2, l = Math.hypot(a, b) || 1; if (Math.hypot(x - g.x, z - g.z) < 5) return [g.x + a / l * 5, g.z + b / l * 5]; } return [x, z]; }; // Neustart nicht auf dem, der noch im Wasser liegt, und eher in Luv, denn nach Lee liegt sein Kite oder Wing
  // Beide stürzen: Der Spieler fliegt übers Board nach vorn, der andere kippt vom Brett und fährt nach ein paar Sekunden weiter
  function zusammenstoss(f) {
    const { P } = lage;
    const vx = P.vx, vz = P.vz, g = f.g.position; umwerfen(f, vx - f.vx, vz - f.vz, f.g.rotation.y); splash(g.x, g.y, g.z, 40, 4); let bx = vx * 0.65 + f.vx * 0.25, bz = vz * 0.65 + f.vz * 0.25; const k = Math.max(1, 2.5 / Math.max(0.01, Math.hypot(bx, bz)));
    if (P.air) { P.vx = bx; P.vz = bz; } else { P.bre = 1; P.bv = [bx * k, bz * k]; } crash(txt('Zusammenstoß')); const r = f.rolle; f.rolle = null; tip(!r || !r.regel ? txt`Das war ein ${artVon(f)}. In letzter Sekunde kann keiner mehr ausweichen` : r.ich ? txt('Du hattest Vorfahrt. Halte dann Kurs, damit der andere ausweichen kann') : txt`Der ${artVon(f)} hatte Vorfahrt: ${{ bug: txt('Wind von rechts geht vor'), luv: txt('Lee geht vor Luv'), hol: txt('Wer überholt, weicht aus') }[r.regel]}`, 4);
  }
  return { mates, foiler, vf, pfeil, quer, crew, sail, alleAnderen, profiSprung, abseits, zusammenstoss };
}
