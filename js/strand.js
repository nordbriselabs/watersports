// Strandstart beim Kiten: Platz auf der Landzunge suchen und die Haltung an Land. Den Ablauf führt game.js
import * as THREE from 'three';
import { stellBar } from './rider.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const TIEF = 0.75, UNTEN = 1.44; // Wassertiefe für den Wasserstart in m, Uhrposition des Kites beim Helfer (Bogenmaß vom Zenit)

const dreh = a => Math.atan2(Math.sin(a), Math.cos(a));
// Richtung vom Fahrer zum Kite: phi vom Zenit zum Fensterrand, d nach Lee
export const leine = (wx, wz, phi, d = 0.2) => [Math.cos(d) * Math.sin(phi) * -wz + Math.sin(d) * wx, Math.cos(d) * Math.cos(phi), Math.cos(d) * Math.sin(phi) * wx + Math.sin(d) * wz];

/* Sucht Standplatz a, Helferplatz k und Einstieg b. feld: [x0, x1, z0, z1], stör: [[x, z, r]], h(x, z) Gelände, frei(x, z, yaw) freie Strecke, wind(x, z) Anteil am freien Wind.
   Am Damm: oben ist die Mindesthöhe des Standplatzes, wiese der Höhenbereich für den Helfer. Weil er tiefer steht, beginnt der Kite auch tiefer am Fensterrand (unten, Bogenmaß vom Zenit). blick: Drehung der Kamera, die zuerst versucht wird.
   Der Helfer steht am Rand des Windfensters, also quer zum Wind. Der Weg zum Wasser ist kurz und frei, und vom Einstieg aus ist Platz zum Losfahren */
export function strandPlatz({ feld, stör, hoch = [], h, frei, wind, wx, wz, oben = 0.35, wiese, blick = 0.5, lang = 22.8, tief = TIEF }) {
  const dicht = (x, z, r) => stör.some(s => (x - s[0]) ** 2 + (z - s[1]) ** 2 < (s[2] + r) ** 2), wege = [], raus = [], vor = (x, z) => hoch.some(s => Math.hypot(x - s[0], z - s[1]) < (s[2] || 2.8)), yaw0 = Math.atan2(wx, wz);
  for (let x = feld[0]; x <= feld[1]; x += 2.5) for (let z = feld[2]; z <= feld[3]; z += 3) {
    if (h(x, z) < oben || dicht(x, z, 1.2)) continue; let weg = null;
    for (let i = 0; i < 24; i++) { const u = Math.sin(i * 0.2618), w = Math.cos(i * 0.2618); for (let d = 1; d <= 36; d++) { const a = x + u * d, c = z + w * d; if (dicht(a, c, 0.6)) break; if (h(a, c) < -tief) { const p = d + 5 * Math.max(0, -(u * wx + w * wz)); if (!weg || p < weg.p) weg = { p, b: [a, c], d }; if (d > 5) wege.push({ x, z, p, b: [a, c], d }); break; } } }
  }
  wege.sort((a, b) => Math.abs(a.p - 13) - Math.abs(b.p - 13)); // ein paar Schritte sollen es sein, aber kein langer Marsch
  let not = null; for (const w of wege) for (const s of [1, -1]) { const l = leine(wx, wz, UNTEN * s), k = [w.x + l[0] * lang, w.z + l[2] * lang]; const hk = h(...k); if (hk < (wiese?.[0] ?? 0.15) || hk > (wiese?.[1] ?? 1e4) || dicht(...k, 2)) continue; const e = w.b.map(v => Math.round(v / 6)).join(); let r = raus[e]; if (r === undefined) { const y = [yaw0 + Math.PI / 2, yaw0 - Math.PI / 2].map(a => [a, frei(...w.b, a)]).sort((a, b) => b[1] - a[1])[0]; r = raus[e] = wind(...w.b) > 0.6 && y[1] >= 200 ? y[0] : null; } if (r === null) continue; const L = { a: [w.x, w.z], b: w.b, k, s, yaw: r, d: w.d, dreh: 0, unten: wiese ? Math.acos(Math.cos(UNTEN) - (h(w.x, w.z) - hk) / 22) : UNTEN }, ka = Math.atan2(l[0], l[2]), g = Math.atan2(w.b[0] - w.x, w.b[1] - w.z), hin = (p, y, d) => [p[0] - Math.sin(y) * d, p[1] - Math.cos(y) * d]; /* Kamera schräg hinter dem Fahrer, damit er den Helfer nicht verdeckt */
    for (const o of [blick, -blick]) if (!L.dreh && ![4, 8].some(d => vor(...hin(L.a, ka + o, d))) && ![0.25, 0.5, 0.75].some(q => vor(...hin(L.a, ka + o + dreh(g - ka - o) * q, 6)))) L.dreh = o; if (L.dreh && ![0, 0.33, 0.66, 1].some(q => vor(...hin([w.x + (w.b[0] - w.x) * q, w.z + (w.b[1] - w.z) * q], g, 7))) && ![4, 8].some(d => vor(...hin(L.b, r, d))) && ![0.3, 0.6].some(q => vor(...hin(L.b, g + dreh(r - g) * q, 6)))) return L; not ||= { ...L, dreh: L.dreh || blick }; }
  return not;
}

// Gehen und Stehen, +x links, +z voraus. g: Schrittphase, v: wie weit er ausschreitet (0 bis 1)
export function schritt(g, v) { const f = p => V(p * 0.1, 0.13 * v * Math.max(0, Math.cos(g + (p > 0 ? 0 : Math.PI))), 0.34 * v * Math.sin(g + (p > 0 ? 0 : Math.PI)) - 0.02), auf = 0.025 * v * Math.cos(2 * g); return { pel: V(0, 0.965 + auf - 0.045 * v, 0), che: V(0, 1.445 + auf - 0.045 * v, 0.03 + 0.05 * v), fL: f(1), fR: f(-1), hL: V(0.27, 0.86, 0.06 - 0.24 * v * Math.sin(g)), hR: V(-0.27, 0.86, 0.06 + 0.24 * v * Math.sin(g)), ax: V(1, 0, 0), look: V(0, 0, 1), kn: V(0, 0, 1), el: V(0, -0.6, -0.7) }; }

/* Fahrer an Land. l: { g, v, trag: Board unterm Arm, daumen, sitz: im Wasser mit dem Board an den Füßen, luv: Luvseite (1 links) } */
export function landPose(o, R, st, dt) {
  const l = st.land, T = schritt(l.g, l.v), q = sm(l.sitz), s = l.luv, L = st.lineDir, d = o.deck, grip = {};
  if (L.z < 0.9) { T.look.x += L.x * 0.5; T.look.y += 0.12 * (1 - q); } else T.look.y += 0.05;
  if (q > 0) { T.pel.lerp(V(s * 0.52, -0.2, 0), q); T.che.lerp(V(s * 0.84, 0.2, 0), q); const f = e => V(0, d, o.direct ? -0.15 + e * 0.35 : e * 0.27); T.fL.lerp(f(s), q); T.fR.lerp(f(-s), q); T.ax.lerp(V(0.02, 0, s), q); T.look.lerp(V(-s, 0.15, 0.1), q); T.kn.lerp(V(-s * 0.7, 0.7, 0), q); }
  const bc = T.che.clone().addScaledVector(L, 0.42).add(V(0, -0.2, 0)), bx = T.ax.clone().addScaledVector(L, -T.ax.dot(L)); if (bx.lengthSq() < 0.02) bx.copy(st.barAxis || T.ax); bx.normalize(); st._bar = (st._bar || bc.clone()).lerp(bc, 1 - Math.exp(-dt * 14)); const B = st._bar; o.bar.position.copy(B); stellBar(o.bar, bx, L); st.barAxis = bx;
  T.hL = B.clone().addScaledVector(bx, 0.15); const frei = B.clone().addScaledVector(bx, -0.15); grip.L = bx; T.hR = frei; const c = sm(l.trag) * (1 - q), m = sm(l.daumen); if (c < 0.3 && m < 0.3) grip.R = bx; T.hR.lerp(o.direct ? V(-0.4, 0.66, 0.1) : V(-0.4, 0.72, 0.1), c).lerp(V(-0.42, 1.72, 0.38), m);
  /* Board: liegt neben ihm, klemmt dann unter dem rechten Arm und sitzt im Wasser an den Füßen */ const b = o.bd; b.position.set(-0.85, 0.05, 0.2).lerp(V(o.direct ? -0.27 : -0.33, 0.93, 0.05), c).lerp(V(0, 0, 0), q); b.rotation.set(-0.12 * c, 0.5 * (1 - c) * (1 - q), o.foil ? Math.PI * (1 + q) + 1.66 * c : 1.48 * c); /* mit Foil liegt es auf dem Kopf, unterm Arm zeigt der Mast nach außen */
  R.body.harness.visible = true; R.body.vest.visible = o.bar ? true : false; R.pose(T, dt, 16, 12, grip, o.direct && c > 0.3 ? { elR: V(-0.9, -0.5, -0.4) } : {}); /* das breitere Brett liegt innen am Arm */
}
// Helfer: hält die Vorderkante, zeigt dann den Daumen und tritt zurück. p: Griffpunkt an der Vorderkante in seinem Raum oder null
export function helferPose(R, l, p, ach, dt) {
  const T = schritt(l.g, l.v), n = sm(l.halt), m = sm(l.daumen), grip = {}; if (p && n > 0) { T.hL.lerp(p.clone().addScaledVector(ach, 0.2), n); T.hR.lerp(p.clone().addScaledVector(ach, -0.24), n); T.che.z += 0.06 * n; T.el.lerp(V(0, -1, 0), n); } if (m > 0) T.hR.lerp(V(-0.36, 1.74, 0.36), m); T.look.y += 0.14 * (1 - n);
  R.body.harness.visible = R.body.vest.visible = false; R.pose(T, dt, 14, 10, grip, { fist: m > 0.5 ? 0.9 : 0.4 });
}
