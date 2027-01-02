// Haltung des Fahrers je Sportart und Material: Boards, Segel, Kite, Wing
import * as THREE from 'three';
import { landPose } from './strand.js';
import { jibePose, feet, facing } from './jibe.js';
import { canvas, bake } from './world.js';
import { buildKite } from './kites.js';
import * as FOIL from './foil.js';
import { Body } from './body.js';
import { Figur, loadFigur } from './figur.js';
import { Schwung, Feder, rau } from './schwung.js';
import { clamp, damp, lerp, sstep as rampe } from './mathe.js';
import { V } from './vektor.js';
import { cfg } from './einstellungen.js';
import { geraet } from './qualitaet.js';
const UP = V(0, 1, 0);
const feinBild = () => { const g = cfg.grafik; return g === 'hoch' || g === 'ultra' || (g === 'auto' && !geraet().phone); };
const std = (c, r = 0.6, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
const m4 = new THREE.Matrix4(), E1 = new THREE.Euler(), Q1 = new THREE.Quaternion();
// Dünner Stoff: Sonne und Himmel scheinen von der Rückseite durch
const thin = (m, k = 0.55, old = m.onBeforeCompile) => { m.onBeforeCompile = (s, r) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 tc=material.diffuseColor*mix(material.diffuseColor,vec3(1.),.35)*float(${k})*RECIPROCAL_PI;
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse+=tc*directionalLights[0].color*max(-dot(geometryNormal,directionalLights[0].direction),0.);
  #endif
  #ifdef USE_ENVMAP
    reflectedLight.indirectDiffuse+=tc*getIBLIrradiance(-geometryNormal);
  #endif
  }`); }; m.customProgramCacheKey = () => `stoff-${k}-${old.toString().length}`; return m; };
const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; } }); return o; };

export class Rider {
  constructor() {
    this.body = new Body(); this.g = this.body.g; this.figur = new Figur(this.body); this.sw = new Schwung(); this.fp = new Feder(14, 0.66); this.fc = new Feder(14, 0.6); this.zu = { L: 0, R: 0 }; this.p = {}; for (const k of ['pel', 'che', 'fL', 'fR', 'hL', 'hR', 'ax', 'look', 'kn', 'el']) this.p[k] = V(0, 1, 0);
    this.first = true;
  }
  // T: Zielpose. ax = Schulterachse (rechts nach links), look = Blickrichtung, kn = Knierichtung, el = Ellbogenrichtung. grip: Griffachse je Hand
  // Becken und Brust folgen als gedämpfte Federn: Sie holen Schwung, kommen an und geben nach. Eine Hand am Griff sitzt nach dem Zufassen fest, sonst rutscht sie bei schnellen Zügen
  pose(T, dt, fast = 14, slow = 10, grip = {}, o = {}) {
    const k = this.first ? 1 : 1 - Math.exp(-dt * slow), kh = this.first ? 1 : 1 - Math.exp(-dt * fast), p = this.p;
    for (const n in T) { if (n[0] === 'h' && n.length === 2) { const s = n[1]; this.zu[s] = grip[s] ? this.zu[s] + dt : 0; p[n].lerp(T[n], this.first ? 1 : Math.max(kh, clamp((this.zu[s] - 0.1) / 0.2, 0, 1))); } else if (this.first || n !== 'pel' && n !== 'che') p[n].lerp(T[n], k); }
    for (const [n, f] of [['pel', this.fp], ['che', this.fc]]) { if (this.first) f.ruhe(p[n]); else { f.w = slow * 1.5; f.step(null, Math.min(dt, 0.1), T[n]); p[n].copy(f.x); } } this.first = false; this.body.solve(p, grip, o, dt); this.figur.follow();
  }
  // Vorn und hinten tauschen, während der Fahrer stehen bleibt: Die gemerkte Haltung dreht im Raum des Boards um 180 Grad
  kehrt() { const um = v => { v.x = -v.x; v.z = -v.z; }; for (const k in this.p) um(this.p[k]); for (const f of [this.fp, this.fc]) { um(f.x); um(f.v); } const { hookAt, frei } = this.body; for (const v of [hookAt, frei?.haken, frei?.schulter]) if (v) um(v); this.sw.kehrt(um); }
  // Haltung aus den Massepunkten des Sturzes, in Weltkoordinaten
  fall(doll, dt) {
    const p = this.p, d = n => doll.p[n].x, mid = (a, b) => V().addVectors(d(a), d(b)).multiplyScalar(0.5), o = { free: true, fist: 0.35 }; p.pel.copy(mid('hipL', 'hipR')); p.che.copy(mid('shoL', 'shoR')); p.ax.subVectors(d('shoL'), d('shoR'));
    const up = V().subVectors(p.che, p.pel), f = V().crossVectors(p.ax, up).normalize(); p.look.copy(f).addScaledVector(up.normalize(), 0.15); p.kn.copy(f); p.el.copy(f).negate();
    for (const s of 'LR') { p['f' + s].copy(d('f' + s)); p['h' + s].copy(d('h' + s)); o['kn' + s] = V().subVectors(d('kn' + s), mid('hip' + s, 'f' + s)).addScaledVector(f, 0.06); o['el' + s] = V().subVectors(d('el' + s), mid('sho' + s, 'h' + s)).addScaledVector(f, -0.06); }
    this.body.solve(p, {}, o, dt); this.figur.follow(); this.first = true;
  }
}

// ---------- Boards ----------
// deco malt das Deck, unten die Unterseite (von unten gelesen richtig herum, vorn ist oben). kan: Kanäle als Bump, Liste aus [Mitte, Breite, von, bis]
function board(L, W, T, nose, tail, rocker, col, deco, unten, kan) {
  const fein = feinBild(), n = fein ? 112 : 56, m = fein ? 36 : 20, p = [], uv = [], ix = [];
  const kanal = (x, t) => { if (!kan) return 0; let d = 0; for (const [mitte, b, a, e] of kan) { if (t < a || t > e) continue; const u = Math.abs(x - (mitte - 0.5) * 2); if (u < b) d = Math.max(d, 0.011 * (1 - u / b) * Math.sin(Math.PI * (t - a) / Math.max(0.05, e - a))); } return d; };
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = (t - 0.5) * L, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), t > 0.5 ? nose : tail)), 0.55), w = W / 2 * e, y = rocker * (Math.pow(Math.max(0, t - 0.42) / 0.58, 2.2) + 0.42 * Math.pow(Math.max(0, 0.38 - t) / 0.38, 1.8)), th = T * (0.32 + 0.68 * Math.pow(e, 0.55));
    for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), rail = Math.pow(Math.abs(c), 0.38), konkav = s < 0 ? -(0.008 + kanal((c + 1) / 2, t)) * (1 - c * c) * e : 0.002 * (1 - c * c); p.push(w * Math.sign(c) * rail, y + th / 2 * Math.sign(s) * Math.pow(Math.abs(s), 0.58) + konkav, z); uv.push((c + 1) / 2, s >= 0 ? 0.5 + t / 2 : t / 2); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const tx = canvas(128, 1024, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); deco(c, w, h / 2); c.setTransform(w / 256, 0, 0, 1, 0, h / 2); c.fillStyle = '#e8f4f3'; c.fillRect(0, 0, 256, h / 2); unten?.(c, 256, h / 2); });
  const bump = kan && canvas(128, 512, (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); for (const [x, b, a, e] of kan) { const l = c.createLinearGradient((x - b / 2) * w, 0, (x + b / 2) * w, 0); l.addColorStop(0, '#888'); l.addColorStop(0.16, '#222'); l.addColorStop(0.84, '#222'); l.addColorStop(1, '#888'); c.fillStyle = l; c.fillRect((x - b / 2) * w, h / 2 * (1 + a), b * w, h / 2 * (e - a)); } });
  /* etwas Eigenlicht: Das Wasser darunter wirft Licht zurück, sonst säuft die Unterseite im Gegenlicht ab */ const mt = new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, bumpMap: bump || null, bumpScale: 4.2, sheen: 0.15 }); mt.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix); float un=clamp(-wn.y*1.2+.15,0.,1.);
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.indirectDiffuse+=material.diffuseColor*directionalLights[0].color*vec3(.05,.075,.08)*un;
  #endif
  }`); }; mt.customProgramCacheKey = () => 'brett'; return new THREE.Mesh(g, mt);
}
const pad = (w, l, z, y, c = 0x20262c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, l), std(c, 0.95)); m.position.set(0, y, z); return m; };
const fin = (h, c, z, x = 0, col = 0x14181c) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(-c * 0.35, -h * 0.55, -c * 0.15, -h); s.quadraticCurveTo(c * 0.55, -h * 0.42, c * 0.15, 0); const fein = feinBild(), m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.007, bevelEnabled: fein, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: fein ? 2 : 1 }), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.22, clearcoat: fein ? 0.75 : 0.25, clearcoatRoughness: 0.12, transmission: fein ? 0.08 : 0, thickness: 0.01 })); m.rotation.y = -Math.PI / 2; m.position.set(x, -0.03, z); return m; };
// Malhilfen für die Unterseiten. band: schräger Streifen über die ganze Breite, wort: Schriftzug längs
const band = (c, w, h, f, a, b, k = 0) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, h * a); c.lineTo(w, h * (a + k)); c.lineTo(w, h * (b + k)); c.lineTo(0, h * b); c.fill(); };
const wort = (c, w, h, t, y, f, g = 0.5, st = 1) => { c.save(); c.translate(w / 2, h * y); c.rotate(-Math.PI / 2); c.scale(st, 1); c.fillStyle = f; c.font = `italic 900 ${Math.round(w * g)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0); c.restore(); };
const twinFin = (z, x) => { const f = fin(0.055, 0.07, z, x, 0xf6b83c); f.position.y = -0.006; if (z < 0) f.rotation.y = Math.PI / 2; return f; }; /* beide Enden gleich, zur Mitte geneigt */
/* Beschläge als ein Netz mit Eckenfarben: ein Mesh und ein Zeichenaufruf, wo sonst jedes Teil eines wäre.
   teil: färbt, was bau anlegt, und dreht die Flächen nach außen (Rauminhalt mit Vorzeichen). haut: Schlauch aus n + 1 Ringen zu m Punkten, an beiden Enden geschlossen */
function netz() {
  const p = [], c = [], ix = [], k = new THREE.Color();
  const teil = (col, bau) => { const a = ix.length, b = p.length / 3; bau(); k.set(col); for (let i = b; i < p.length / 3; i++) c.push(k.r, k.g, k.b); let vol = 0; const P = i => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), o = P(b); for (let i = a; i < ix.length; i += 3) vol += P(ix[i]).sub(o).dot(P(ix[i + 1]).sub(o).cross(P(ix[i + 2]).sub(o))); if (vol < 0) for (let i = a; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; };
  const haut = (n, m, pt) => { const b = p.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) p.push(...pt(i / n, j)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = b + i * m + j, q = b + i * m + (j + 1) % m; ix.push(a, q, a + m, q, q + m, a + m); } for (let j = 1; j < m - 1; j++) ix.push(b, b + j + 1, b + j, b + n * m, b + n * m + j, b + n * m + j + 1); };
  const mesh = mat => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, mat); };
  return { teil, haut, mesh };
}
const GURT = [[-1, 0], [-0.72, 1], [0.72, 1], [1, 0], [0.72, -0.45], [-0.72, -0.45]], NEOPREN = 0x17191d;
/* Fußschlaufe: flaches Band im Bogen über den Spann, oben breiter und gepolstert, an beiden Enden flach aufs Deck geschraubt. Der Fuß steckt in Richtung w darin (Winkel um y, 0 = zum Bug).
   (x, y, z): Mitte auf dem Deck, b: halbe lichte Weite, h: lichte Höhe */
function schlaufe(N, x, y, z, w, b = 0.058, h = 0.064) {
  const sw = Math.sin(w), cw = Math.cos(w), B = b + 0.006, H = h + 0.004, mitte = t => { const e = Math.abs(t), s = Math.sign(t); if (e > 5 / 6) return [s * (B + 0.004 + (e - 5 / 6) * 6 * 0.034), 0.004]; const f = t * 1.2 * Math.PI / 2; return [s * B * Math.pow(Math.abs(Math.sin(f)), 0.75), 0.004 + H * Math.pow(Math.cos(f), 0.75)]; };
  N.teil(NEOPREN, () => N.haut(12, 6, (u, j) => { const t = u * 2 - 1, e = Math.abs(t), [a, q] = mitte(t), [a0, q0] = mitte(Math.max(-1, t - 0.02)), [a1, q1] = mitte(Math.min(1, t + 0.02)), l = Math.hypot(a1 - a0, q1 - q0), lasche = e > 0.8, oben = lasche ? 0 : Math.cos(t * 1.2 * Math.PI / 2), nx = lasche ? 0 : -(q1 - q0) / l, ny = lasche ? 1 : (a1 - a0) / l, hb = 0.025 + 0.009 * oben, d = (lasche ? 0.004 : 0.006 + 0.006 * oben) * GURT[j][1], r = a + nx * d, s = GURT[j][0] * hb;
    return [x + r * cw + s * sw, y + q + ny * d, z - r * sw + s * cw]; }));
}
/* Standfläche aus Schaum: abgerundetes Rechteck mit gebrochener Kante. l: Länge in Richtung w, br: Breite */
function standpad(N, x, y, z, w, l, br, col = 0x20262c) {
  const sw = Math.sin(w), cw = Math.cos(w), R = [[0, 0], [0, 0.008], [0.006, 0.016], [0.01, 0.02], [-1, 0.02]], ecke = v => Math.sign(v) * Math.pow(Math.abs(v), 0.32);
  N.teil(col, () => N.haut(4, 18, (u, j) => { const [ein, hoch] = R[Math.min(4, Math.round(u * 4))], f = (j + 0.5) / 18 * Math.PI * 2, a = ein < 0 ? 0 : ecke(Math.cos(f)) * (l / 2 - ein), b = ein < 0 ? 0 : ecke(Math.sin(f)) * (br / 2 - ein); const kick = Math.max(0, a / (l / 2) - 0.35) * 0.012; return [x + b * cw + a * sw, y + hoch + kick, z - b * sw + a * cw]; }));
  N.teil(0x2a3138, () => N.haut(2, 10, (u, j) => { const f = j / 10 * Math.PI * 2, a = Math.cos(f) * l * 0.18, b = Math.sin(f) * br * 0.42; return [x + b * cw + (a - l * 0.28) * sw, y + 0.02 + u * 0.01, z - b * sw + (a - l * 0.28) * cw]; })); /* Fersenschale */
}

/* Foil als ein Netz: Mastplatte, Mast, Rumpf, vorderer Flügel und Leitwerk. art wählt den Flügel aus FLUEGEL (js/foil.js): Fläche und Spannweite kommen aus der Physik, damit Bild und Rechnung dasselbe Foil meinen.
   z0: Lage vor der Brettmitte, unten: Unterseite des Bretts am Mast, hoch: Mastlänge gegenüber 0,89 m. Der vordere Flügel sitzt wie in FOILS (js/game.js) bei z = z0 - 0,06 in der Tiefe 0,89 * hoch, der Mast 22 cm dahinter */
const FOILMASS = { wing: { S: 0.08, b: 0.98 }, kite: { S: 0.1, b: 0.82 } }, XS = [0, 0.06, 0.24, 0.55, 1, 0.55, 0.24, 0.06], NACA = x => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
function hydrofoil(art, z0, unten = -0.035, hoch = 1) {
  const fein = feinBild(), F = { ...FOILMASS[art], ...FOIL.FLUEGEL?.[art] }, tief = -0.89 * hoch, zm = z0 - 0.28, { teil, haut, mesh } = netz(), CARBON = 0x1c2126, ALU = 0x9aa3aa;
  // Profil: Dicke nach NACA, vorn rund, hinten spitz, einmal herum. Liefert [Weg nach hinten, Höhe] für die Tiefe ch, die Dicke d und die Wölbung w
  const prof = (j, ch, d, w = 0) => { const x = XS[j], o = j % 4 ? (j < 4 ? 1 : -1) : 0; return [x * ch, (o * NACA(x) * d + w * 4 * x * (1 - x)) * ch]; };
  // Flügel: zur Spitze schmaler und gerundet, nach hinten gepfeilt, die Enden hängen etwas (vform). Die Linie auf einem Viertel der Tiefe liegt im Mittel bei z
  const fluegel = (sp, S, z, y, pfeil, vform, n, d, w) => { const zu = a => (1 - 0.58 * Math.pow(a, 1.5)) * Math.sqrt(1 - Math.pow(a, 6)), weg = a => pfeil * sp / 2 * Math.pow(a, 1.3); let m = 0, zs = 0; for (let i = 0; i < 40; i++) { const a = (i + 0.5) / 40, t = zu(a) / 40; m += t; zs += t * weg(a); } const c0 = S / (sp * m), vorn = z + zs / m + 0.25 * c0 * 0.8;
    haut(2 * n, 8, (u, j) => { const e = Math.sin((u - 0.5) * Math.PI) * 0.997, a = Math.abs(e), [l, h] = prof(j, c0 * zu(a), d, w); return [e * sp / 2, y - vform * sp * Math.pow(a, 2.2) + h, vorn - weg(a) - l]; }); return [vorn, c0]; };
  let vorn, c0, hinten; teil(CARBON, () => { [vorn, c0] = fluegel(F.b, F.S, z0 - 0.06, tief, 0.24, 0.028, fein ? 16 : 8, 0.12, 0.028); }); teil(CARBON, () => { const [v, t] = fluegel(F.b * 0.42, F.S * 0.2, z0 - 0.72, tief + 0.006, 0.16, -0.018, fein ? 10 : 6, 0.11, -0.012); hinten = v - t; });
  /* Rumpf: Spindel von vor dem Flügel bis unter das Leitwerk, am Mast am dicksten */ teil(ALU, () => haut(fein ? 14 : 8, fein ? 12 : 8, (u, j) => { const m = fein ? 12 : 8, z = lerp(vorn + 0.04, hinten - 0.012, u), r = 0.0035 + 0.015 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.6), w = j / m * Math.PI * 2; return [r * 0.88 * Math.cos(w), tief - 0.006 + r * Math.sin(w), z]; }));
  /* Mast: Tropfenprofil, nach unten schmaler, oben läuft er breit in die Platte */ const MY = [unten, unten - 0.03, unten - 0.12, tief + 0.006], MC = [0.17, 0.13, 0.12, 0.1], MD = [0.18, 0.13, 0.125, 0.12]; teil(CARBON, () => haut(fein ? 8 : 3, 8, (u, j) => { const i = Math.min(3, Math.round(u * 3)), [l, h] = prof(j, MC[i], MD[i]); return [h, lerp(MY[0], MY[3], u), zm + MC[i] * 0.46 - l]; }));
  /* Platte unter dem Brett, vier Schrauben */ teil(ALU, () => haut(1, 4, (u, j) => [(j === 1 || j === 2 ? 1 : -1) * 0.05, unten + 0.003 - u * 0.01, zm + (j < 2 ? 1 : -1) * 0.095]));
  if (fein) for (const [x, z] of [[-0.028, 0.05], [0.028, 0.05], [-0.028, -0.05], [0.028, -0.05]]) teil(0x2a3036, () => haut(1, 6, (u, j) => { const w = j / 6 * Math.PI * 2; return [x + 0.006 * Math.cos(w), unten + 0.004 - u * 0.006, zm + z + 0.006 * Math.sin(w)]; }));
  return mesh(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.1 })); // Carbon unter Klarlack
}
export function buildCraft(sport, opt = {}) {
  const g = new THREE.Group(), o = { g, deck: 0.05 };
  if (sport === 'wind') {
    g.add(board(2.38, 0.6, 0.105, 2.2, 5, 0.12, '#e8f4f3', (c, w, h) => { c.fillStyle = '#e8b21f'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = '#0e2a47'; c.fillRect(0, h * 0.57, w, h * 0.05); c.fillStyle = '#39424a'; c.fillRect(0, h * 0.05, w, h * 0.42); }, (c, w, h) => { band(c, w, h, '#e8b21f', 0.5, 1.1, 0.07); band(c, w, h, '#0e2a47', 0.47, 0.49, 0.07); band(c, w, h, '#e2572b', 0, 0.12, 0.05); wort(c, w, h, 'LEE', 0.72, '#0e2a47', 0.46, 0.6); }), fin(0.34, 0.13, -0.98)); o.deck = 0.065;
    { // Schlaufen dort, wo poseRider die Füße hinstellt: Fersen auf der Luvkante, Zehen zur Mitte, der vordere Fuß schräg zum Bug. Das Band liegt 5 cm vor dem Fußpunkt über dem Spann
      const N = netz(); for (const s of [-1, 1]) for (const [z, vor] of [[-0.36, 0.56], [-0.78, 0.04]]) { const l = Math.hypot(1, vor); schlaufe(N, s * 0.16 - s / l * 0.05, 0.061, z + vor / l * 0.05, Math.atan2(-s, vor)); }
      N.teil(0x1d2126, () => N.haut(3, 12, (u, j) => { const [r, y] = [[0.052, 0.056], [0.052, 0.068], [0.044, 0.073], [0, 0.073]][Math.round(u * 3)], f = j / 12 * Math.PI * 2; return [r * Math.cos(f), y, 0.12 + r * Math.sin(f)]; })); /* Mastplatte, darauf steht das Gelenk des Riggs */ g.add(N.mesh(std(0xffffff, 0.85, { vertexColors: true }))); }
    o.sail = buildSail(opt.gr); o.sail.g.position.set(0, 0.07, 0.12); g.add(o.sail.g);
  } else if (sport === 'kite') {
    if (opt.board === 'foil') { /* Foilboard: kurzes, dickes Brett ohne Schlaufen auf einem langen Mast */
      g.add(board(1.42, 0.47, 0.07, 2.6, 4, 0.05, '#e8f4f3', (c, w, h) => { c.fillStyle = '#2f3a42'; c.fillRect(w * 0.07, h * 0.16, w * 0.86, h * 0.74); c.fillStyle = '#138a86'; c.fillRect(0, 0, w, h * 0.08); c.fillStyle = '#f0b429'; c.fillRect(0, h * 0.09, w, h * 0.025); }, (c, w, h) => { band(c, w, h, '#5fd3c9', 0, 0.28, 0.08); band(c, w, h, '#f0b429', 0.3, 0.33, 0.08); band(c, w, h, '#0e2a47', 0.76, 1.1, 0.08); }), hydrofoil('kite', 0.12, -0.035)); o.deck = 0.045; o.direct = o.foil = true;
      { const N = netz(); standpad(N, 0, 0.042, 0.22, 0, 0.28, 0.18, 0x1d2328); standpad(N, 0, 0.042, -0.28, 0, 0.3, 0.18, 0x1d2328); g.add(N.mesh(std(0xffffff, 0.9, { vertexColors: true }))); }
    } else if (opt.board === 'direct') { /* Directional: Wellenbrett ohne Schlaufen, drei Finnen, hinten ein Pad */
      g.add(board(1.78, 0.47, 0.052, 2.3, 3.6, 0.12, '#e8f4f3', (c, w, h) => { c.fillStyle = '#138a86'; c.beginPath(); c.moveTo(0, h * 0.72); c.lineTo(w, h * 0.8); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = '#f0b429'; c.beginPath(); c.moveTo(0, h * 0.67); c.lineTo(w, h * 0.75); c.lineTo(w, h * 0.785); c.lineTo(0, h * 0.705); c.fill(); c.fillStyle = 'rgba(20,48,60,.92)'; c.fillRect(0, 0, w, h * 0.06); c.fillStyle = 'rgba(60,60,60,.7)'; c.fillRect(w / 2 - 1, 0, 2, h); }, (c, w, h) => { band(c, w, h, '#5fd3c9', 0.56, 1.1, 0.1); band(c, w, h, '#f0b429', 0.515, 0.545, 0.1); band(c, w, h, '#e2572b', 0, 0.11, 0.05); c.fillStyle = '#8b8577'; c.fillRect(w / 2 - 1, 0, 2, h); wort(c, w, h, 'LUV', 0.33, '#0e2a47', 0.44, 0.6); }, [[0.32, 0.2, 0.05, 0.5], [0.68, 0.2, 0.05, 0.5]]), pad(0.31, 0.3, -0.6, 0.036), pad(0.3, 0.035, -0.755, 0.052), pad(0.27, 0.42, 0.13, 0.031, 0xd9d6cc), fin(0.115, 0.105, -0.68), fin(0.11, 0.1, -0.53, 0.155), fin(0.11, 0.1, -0.53, -0.155)); o.deck = 0.034; o.direct = true;
    } else {
      const F = opt.board === 'freestyle' ? ['#f0b429', '#0e2a47', '#0e2a47'] : ['#0e2a47', '#e2572b', '#138a86']; // Grund und Spitzen, damit man die beiden Twintips unterscheidet
      g.add(board(1.4, 0.42, 0.034, 5, 5, 0.048, F[0], (c, w, h) => { c.fillStyle = F[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(0, h * 0.4); c.fill(); c.fillStyle = '#e8f4f3'; c.beginPath(); c.moveTo(w, h); c.lineTo(0, h); c.lineTo(w, h * 0.6); c.fill(); }, (c, w, h) => { /* helle Mitte, zwei kräftige Spitzen, Schrauben der Bindung */
        band(c, w, h, F[1], -0.1, 0.26, 0.12); band(c, w, h, '#f6b83c', 0.275, 0.3, 0.12); band(c, w, h, F[2], 0.62, 1.1, 0.12); band(c, w, h, '#f6b83c', 0.58, 0.605, 0.12); wort(c, w, h, 'LUV', 0.19, '#fff', 0.44, 0.66); wort(c, w, h, 'LEE', 0.83, '#fff', 0.44, 0.66); c.fillStyle = '#5d666b'; for (const y of [0.29, 0.325, 0.675, 0.71]) for (const x of [0.36, 0.64]) { c.beginPath(); c.ellipse(w * x, h * y, 6, 3.6, 0, 0, 7); c.fill(); } }, [[0.16, 0.11, 0.1, 0.9], [0.32, 0.12, 0.08, 0.92], [0.5, 0.1, 0.12, 0.88], [0.68, 0.12, 0.08, 0.92], [0.84, 0.11, 0.1, 0.9]]), twinFin(0.57, 0.12), twinFin(-0.57, 0.12), twinFin(0.57, -0.12), twinFin(-0.57, -0.12)); o.deck = 0.028;
      { // Bindung: Pads und Schlaufen in einem Netz. Die Zehen zeigen nach -x (dreht sich der Fahrer um, dreht poseRider das Brett mit), die Füße stehen 15° nach außen gedreht, der Knöchel über der Brettmitte: Pad und Band liegen deshalb zu den Zehen hin versetzt
        const N = netz(); for (const e of [-1, 1]) { const w = Math.atan2(-1, e * 0.26), l = Math.hypot(1, 0.26), dx = -1 / l, dz = e * 0.26 / l; standpad(N, dx * 0.035, 0.016, e * 0.27 + dz * 0.035, w, 0.30, 0.165); schlaufe(N, dx * 0.055, 0.03, e * 0.27 + dz * 0.055, w, 0.06, 0.066); N.teil(0xc5ced4, () => N.haut(1, 6, (u, j) => [dx * 0.055 + (j < 3 ? -1 : 1) * 0.014, 0.082 + u * 0.012, e * 0.27 + dz * 0.055 + (j % 3 === 0 ? -1 : 1) * 0.018])); N.teil(0x1a1e22, () => N.haut(1, 4, (u, j) => [dx * 0.02 + (j < 2 ? -1 : 1) * 0.01, 0.09 + u * 0.008, e * 0.27 + dz * 0.02 + (j === 0 || j === 3 ? -1 : 1) * 0.012])); } g.add(N.mesh(std(0xffffff, 0.68, { vertexColors: true }))); }
    }
    o.bar = buildBar(); g.add(o.bar); o.kite = spielKite(opt.kite, opt.A);
  } else {
    g.add(board(1.72, 0.64, 0.11, 2.4, 4, 0.07, '#e8f4f3', (c, w, h) => { c.fillStyle = '#2f3a42'; c.fillRect(w * 0.06, h * 0.12, w * 0.88, h * 0.66); c.fillStyle = '#e2572b'; c.fillRect(0, h * 0.86, w, h * 0.05); }, (c, w, h) => { band(c, w, h, '#e2572b', 0, 0.24, 0.07); band(c, w, h, '#0e2a47', 0.255, 0.28, 0.07); band(c, w, h, '#0e2a47', 0.78, 1.1, 0.07); })); o.deck = 0.07;
    { const N = netz(); standpad(N, 0.02, 0.068, 0.28, 0.15, 0.32, 0.2, 0x1b2126); standpad(N, 0.02, 0.068, -0.42, -0.1, 0.34, 0.2, 0x1b2126); g.add(N.mesh(std(0xffffff, 0.9, { vertexColors: true }))); }
    g.add(hydrofoil('wing', 0, -0.055)); o.wing = buildWing(); o.wing.scale.setScalar(Math.sqrt(opt.gr ?? 1)); /* mehr Fläche bei wenig Wind, weniger im Sturm */ g.add(o.wing);
  }
  if (sport !== 'kite') { o.fang = seil(0.0045, sport === 'wing' ? 0xe2572b : 0x1a1e22, 14); g.add(o.fang); } if (sport === 'wind') { o.fang.visible = false; o.tampen = [seil(0.0055, 0x23282d), seil(0.0055, 0x23282d)]; g.add(...o.tampen); }
  o.size = { wind: [2.38, 0.6, 0.12], kite: opt.board === 'foil' ? [1.42, 0.47, 0.09] : opt.board === 'direct' ? [1.2, 0.47, 0.07] : [1.4, 0.42, 0.05] }[sport] || [1.72, 0.64, 0.12]; o.bd = new THREE.Group(); o.bd.add(...g.children.filter(c => ![o.bar, o.wing, o.sail?.g, o.fang, ...(o.tampen || [])].includes(c))); g.add(o.bd);
  shadow(g); return o;
}

// Dünnes Seil mit Durchhang zwischen zwei Punkten: Fangleine und Trapeztampen
function seil(r, c, n = 10) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array((n + 1) * 12), nor = new Float32Array((n + 1) * 12), ix = [], d = V(), u = V(), w = V(), q = V(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); } g.setIndex(ix); const m = new THREE.Mesh(g, std(c, 0.6)); m.frustumCulled = false; m.castShadow = true;
  m.set = (A, B, hang) => { d.subVectors(B, A); u.set(d.z, 0, -d.x); if (u.lengthSq() < 1e-6) u.set(1, 0, 0); u.normalize(); w.crossVectors(d, u).normalize(); for (let i = 0; i <= n; i++) { const t = i / n; q.copy(A).addScaledVector(d, t).addScaledVector(hang, 4 * t * (1 - t)); for (let j = 0; j < 4; j++) { const v = j & 1 ? w : u, e = j < 2 ? 1 : -1, k = (i * 4 + j) * 3; pos[k] = q.x + v.x * e * r; pos[k + 1] = q.y + v.y * e * r; pos[k + 2] = q.z + v.z * e * r; nor[k] = v.x * e; nor[k + 1] = v.y * e; nor[k + 2] = v.z * e; } } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; }; return m;
}

// gr: Fläche gegenüber dem Segel für 18 bis 27 Knoten. Bei wenig Wind ist es größer, im Sturm kleiner: Das Vorliek wächst dabei weniger als der Gabelbaum, die Gabel bleibt auf ihrer Höhe
function buildSail(gr = 1) {
  const g = new THREE.Group(), kc = gr ** 0.6, H = 4.45 * gr ** 0.4, nu = 14, nv = 26, geo = new THREE.BufferGeometry(), pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = [], sw = [], ix = [];
  const chord = v => { const y = v * H; return kc * (y < 1.32 ? lerp(0.95, 1.92, Math.pow(y / 1.32, 0.8)) : 1.92 * Math.pow(Math.max(0, 1 - Math.pow((y - 1.32) / (H - 1.32) * 0.985, 1.75)), 0.8) + 0.1); };
  const mast = v => -0.32 * Math.pow(v, 2.6);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; uv.push(u, v); sw.push(u * chord(v), 4 * u * (1 - u) * (0.35 + 0.65 * v), u ** 4 * (0.3 + 0.7 * v)); } // sw: Weg hinter dem Mast, dann wie stark das Tuch dort killt (Mitte der Bahn) und wie stark das Achterliek schlägt
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('sw', new THREE.Float32BufferAttribute(sw, 3)); geo.setIndex(ix);
  const tx = canvas(512, 1024, (c, W, Ht) => {
    c.fillStyle = 'rgba(214,232,236,.62)'; c.fillRect(0, 0, W, Ht); c.fillStyle = 'rgba(226,87,43,.97)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(W, 0); c.lineTo(W, Ht * 0.22); c.lineTo(0, Ht * 0.4); c.fill(); c.fillStyle = 'rgba(18,50,63,.97)'; c.beginPath(); c.moveTo(0, Ht * 0.4); c.lineTo(W, Ht * 0.22); c.lineTo(W, Ht * 0.29); c.lineTo(0, Ht * 0.5); c.fill(); c.fillStyle = 'rgba(243,240,231,.96)'; c.fillRect(0, Ht * 0.86, W, Ht * 0.14); c.fillStyle = 'rgba(18,50,63,.97)'; c.fillRect(0, 0, W * 0.09, Ht);
    c.strokeStyle = 'rgba(20,30,36,.28)'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { c.beginPath(); c.moveTo(0, i * 34 - 200); c.lineTo(W, i * 34 + 60); c.stroke(); c.beginPath(); c.moveTo(0, i * 34 + 60); c.lineTo(W, i * 34 - 200); c.stroke(); } c.strokeStyle = 'rgba(12,16,20,.9)'; c.lineWidth = 7; for (const y of [0.1, 0.24, 0.39, 0.55, 0.7, 0.87]) { c.beginPath(); c.moveTo(0, Ht * y + 18); c.lineTo(W, Ht * y); c.stroke(); }
    c.fillStyle = 'rgba(18,50,63,.95)'; c.font = '700 120px sans-serif'; c.fillText('L 27', W * 0.3, Ht * 0.65);
  });
  /* Druck im Shader: set() legt Wölbung und Seite fest, der Shader macht daraus das Tuch im Wind. Mit Druck (u.d gegen 1) steht das Profil tief und das Achterliek öffnet oben (Twist),
     ohne Druck wird es flach und killt: Wellen laufen den Mast hinauf. Am Achterliek schlägt das Tuch immer ein wenig. u.k: Wölbung mit Vorzeichen aus set(), u.t: Zeit */
  const u = { t: { value: 0 }, d: { value: 0.8 }, k: { value: 1 } }, folie = new THREE.MeshPhysicalMaterial({ map: tx, transparent: true, roughness: 0.35, side: THREE.DoubleSide, depthWrite: true, clearcoat: 0.4 });
  folie.onBeforeCompile = s => { s.uniforms.gt = u.t; s.uniforms.gd = u.d; s.uniforms.gk = u.k; s.vertexShader = 'uniform float gt,gd,gk;\nattribute vec3 sw;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float zu=gd*abs(gk),lose=(1.-zu)*(1.-zu);transformed.x=position.x*(.7+.3*zu)-gk*sw.x*uv.y*uv.y*.11*gd+lose*sw.y*(.06*sin(uv.y*29.+gt*19.+uv.x*6.)+.035*sin(uv.y*13.-gt*13.))+(.25+.75*lose)*sw.z*.035*sin(uv.y*43.+gt*37.);`); };
  const sm = new THREE.Mesh(geo, thin(folie, 0.7)); folie.customProgramCacheKey = () => 'segeltuch'; sm.renderOrder = 3; sm.frustumCulled = false; g.add(sm);
  /* Rigg als ein Netz. Der Mast wird nach oben dünner und steckt unten in der Verlängerung; deren Becher sitzt auf dem Powerjoint, dem Gummigelenk über der Mastplatte des Bretts.
     Um diesen Punkt (Ursprung der Gruppe) kippt das Rigg. Das Segel beginnt erst über der Manschette */
  const N = netz(), dreh = (col, prof, m = 8) => N.teil(col, () => N.haut(prof.length - 1, m, (u, j) => { const [y, r] = prof[Math.round(u * (prof.length - 1))], f = j / m * Math.PI * 2; return [r * Math.cos(f), y, mast(y / H) + r * Math.sin(f)]; }));
  dreh(0x1d2126, [[0.003, 0.03], [0.014, 0.03], [0.027, 0.017], [0.04, 0.017], [0.053, 0.029], [0.062, 0.029]]); dreh(0x8a9399, [[0.062, 0.035], [0.088, 0.035], [0.088, 0.0265], [0.3, 0.0265]]); dreh(0x14171a, [[0.3, 0.033], [0.335, 0.033], ...Array.from({ length: 13 }, (_, i) => [lerp(0.335, H, i / 12), lerp(0.0245, 0.011, i / 12)])]);
  const by = 1.36, up = V(0, 1, 0); for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(0, by, 0.06), V(s * 0.17, by, -0.18), V(s * 0.23, by, -0.8 * kc), V(s * 0.15, by, -1.55 * kc), V(0, by, -2.0 * kc)]); N.teil(0x1a1e22, () => N.haut(16, 6, (u, j) => { const P = c.getPoint(u), t = c.getTangent(u), f = j / 6 * Math.PI * 2; return P.addScaledVector(up, 0.0155 * Math.sin(f)).addScaledVector(t.cross(up), 0.0155 * Math.cos(f)).toArray(); })); }
  g.add(N.mesh(std(0xffffff, 0.38, { vertexColors: true })));
  const set = camber => { let k = 0; u.k.value = camber; for (let j = 0; j <= nv; j++) { const v = j / nv, c = chord(v), tw = 0.25 * v * v; for (let i = 0; i <= nu; i++) { const u = i / nu; pos[k++] = -camber * (Math.sin(Math.PI * Math.pow(u, 0.62)) * 0.125 * c * (1 - 0.35 * v) + u * c * tw); pos[k++] = v * H + u * (v < 0.3 ? (1 - v / 0.3) * -0.02 : 0.02) + (v < 0.3 ? 0.36 * Math.pow(Math.max(0, 1 - u / 0.55), 1.7) * (1 - v / 0.3) ** 2 : 0); /* Unterliek: am Mast über der Manschette, nach hinten fällt es aufs Deck */ pos[k++] = mast(v) - u * c; } } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
  set(1); return { g, set, by, u };
}
// Bar: Mitte dunkel, linke Hälfte rot, rechte blau, Schwimmer an den Enden. Die Achse ist y, links liegt oben
// Bar wie beim Original: quer liegt y, zum Kite zeigt z. Außen stehen die Floater mit den farbigen Vorleinen der Steuerleinen. Durch das Loch in der Mitte läuft der Depowertampen
// vom Chickenloop am Trapezhaken zum Adjuster, dort beginnen die Frontleinen. Die Stücke in userData.str (links, rechts, Mitte, Loop) richtet das Spiel an den Leinen aus
// Eingehakt gleitet die Bar auf dem straffen Tampen: Sie liegt auf der Linie vom Haken zum Kite, weit Meter vom Haken weg, aber nie weiter von den Schultern, als die Arme reichen
const barOrt = (b, L, weit) => { const h = b.frei.haken, sh = b.frei.schulter, d = V().subVectors(sh, h), t = d.dot(L), a = (b.len.L[0] + b.len.L[1]) * 0.97, r = Math.sqrt(Math.max(0, a * a - d.lengthSq() + t * t)), p = h.clone().addScaledVector(L, Math.max(0.28, clamp(weit, t - r, t + r))), z = V().subVectors(sh, p), l = z.length(); return l > a ? p.addScaledVector(z, (l - a) / l) : p; };
export const YM = 0.78, BARL = 0.255; // Adjuster über der Bar, halbe Länge der Bar
export const stellBar = (bar, bx, L) => { const z = L.clone().addScaledVector(bx, -L.dot(bx)).normalize(); bar.quaternion.setFromRotationMatrix(m4.makeBasis(V().crossVectors(bx, z), bx, z)); };
function buildBar() {
  const g = new THREE.Group(), z = (r, h, y, c, k = 0.55) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), std(c, k)); m.position.y = y; g.add(m); }; z(0.014, 0.5, 0, 0x1b2025, 0.8); z(0.0165, 0.15, 0.13, 0xc4372b, 0.8); z(0.0165, 0.15, -0.13, 0x2b6cb0, 0.8); z(0.024, 0.075, 0, 0x101418, 0.4); z(0.02, 0.03, BARL - 0.01, 0x2a3036, 0.7); z(0.02, 0.03, 0.01 - BARL, 0x2a3036, 0.7);
  const stück = (y, ...t) => { const s = new THREE.Group(); for (const [r, a, b, c, k = 0.6] of t) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, b - a, 8), std(c, k)); m.rotation.x = Math.PI / 2; m.position.z = (a + b) / 2; s.add(m); } const o = bake(s); o.position.y = y; return o; }, vor = (y, c) => stück(y, [0.018, 0, 0.17, c, 0.85], [0.005, 0.17, 0.85, c]);
  const loop = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 16), std(0xc4372b, 0.45)), seilL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), std(0x1a1e22, 0.55)); ring.rotation.y = Math.PI / 2; seilL.rotation.x = Math.PI / 2; seilL.position.z = 0.09; loop.add(ring, seilL);
  const o = new THREE.Group(), str = [vor(BARL, 0xc4372b), vor(-BARL, 0x2b6cb0), stück(0, [0.006, 0, 0.56, 0x2a3036], [0.017, 0.56, YM, 0x15191d], [0.022, 0.55, 0.58, 0xc4372b]), loop]; o.add(bake(g), ...str); o.userData.str = str; return o;
}
let letzter; // Der Kite des Spielers bleibt über Neustarts erhalten, solange Bauart und Größe gleich sind
const spielKite = (art, A) => { const fein = feinBild(), k = art + A + fein; if (letzter?.k !== k) { letzter?.o.g.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); letzter = { k, o: buildKite(art, thin, A, fein) }; } return letzter.o; };
export const mateKite = art => buildKite(art, thin, undefined, feinBild());
function buildWing() { // Spannweite = y, Profiltiefe = -z, Unterseite = +x (Luv)
  const fein = feinBild(), g = new THREE.Group(), nu = fein ? 40 : 20, nv = fein ? 12 : 7, p = [], uv = [], wf = [], ix = [], sp = 1.62, le = a => 0.55 - 0.72 * Math.pow(Math.abs(a), 1.8), ch = a => 1.22 * Math.pow(1 - Math.pow(Math.abs(a), 2.4) * 0.9, 0.7), dh = a => 0.32 * Math.pow(Math.abs(a), 1.5);
  // Das Tuch ist an Fronttube, Strut und Tips angenäht und wölbt sich dazwischen: zwei Bäuche. bauch: Anteil über die Spannweite, 0 an Strut und Tip
  const bauch = a => Math.pow(Math.sin(Math.PI * Math.pow(Math.abs(a), 0.8)), 0.7);
  for (let i = 0; i <= nu; i++) { const a = i / nu * 2 - 1, B = bauch(a); for (let j = 0; j <= nv; j++) { const v = j / nv, t = Math.sin(Math.PI * Math.pow(v, 0.6)); p.push(dh(a) - 0.012 * Math.min(1, v * 6) - 0.09 * B * t, a * sp, le(a) - v * ch(a)); uv.push(i / nu, 1 - v); wf.push(B * v * v, B * t); } }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; ix.push(a, a + 1, a + nv + 1, a + 1, a + nv + 2, a + nv + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('wf', new THREE.Float32BufferAttribute(wf, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const tx = canvas(fein ? 1024 : 512, fein ? 512 : 256, (c, W, H) => { // links und rechts die Tips, oben die Fronttube. Die Fenster neben der Strut sind durchsichtige Folie
    c.fillStyle = '#f0b429'; c.fillRect(0, 0, W, H); c.fillStyle = '#0e2a47'; c.fillRect(0, 0, W * 0.16, H); c.fillRect(W * 0.84, 0, W * 0.16, H); c.fillStyle = '#f3f0e7'; c.fillRect(W * 0.41, 0, W * 0.18, H); c.fillStyle = '#0e2a47'; c.fillRect(0, 0, W, H * 0.07); c.fillRect(0, H * 0.955, W, H * 0.045); c.fillRect(W * 0.488, 0, W * 0.024, H);
    c.strokeStyle = 'rgba(10,20,30,.28)'; c.lineWidth = 1.6; for (const x of [0.16, 0.24, 0.32, 0.41, 0.59, 0.68, 0.76, 0.84]) { c.beginPath(); c.moveTo(W * x, 0); c.lineTo(W * x, H); c.stroke(); } for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, H * i / 6); c.lineTo(W, H * i / 6); c.stroke(); }
    for (const x of [0.6, 0.29]) { const X = W * x, Y = H * 0.28, w = W * 0.12, h = H * 0.46, r = 10, weg = () => { c.beginPath(); c.roundRect(X, Y, w, h, r); }; c.globalCompositeOperation = 'destination-out'; weg(); c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(186,220,232,.28)'; weg(); c.fill(); c.strokeStyle = '#0e2a47'; c.lineWidth = 5; weg(); c.stroke(); } });
  /* Last und Flattern im Shader, wie beim Kite: Unter Zug werden die Bäuche tiefer, lose läuft eine Welle über die Abströmkante. u.l: Last 0 bis 1, u.f: Flattern 0 bis 1, u.t: Zeit */
  const u = { t: { value: 0 }, f: { value: 0.25 }, l: { value: 0.6 } }, tuch = new THREE.MeshPhysicalMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.48, transparent: true, depthWrite: true, transmission: fein ? 0.12 : 0, thickness: 0.02, sheen: fein ? 0.35 : 0 });
  tuch.onBeforeCompile = s => { s.uniforms.wt = u.t; s.uniforms.wk = u.f; s.uniforms.wl = u.l; s.vertexShader = 'uniform float wt,wk,wl;\nattribute vec2 wf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x-=wf.y*.075*wl+wk*wf.x*(.045*sin(uv.x*44.+wt*29.)+.03*sin(uv.x*19.-wt*17.+uv.y*6.));'); };
  const sm = new THREE.Mesh(geo, thin(tuch)); tuch.customProgramCacheKey = () => 'wingtuch'; sm.renderOrder = 3; sm.frustumCulled = false; g.add(sm); g.userData.u = u;
  /* Gestell: segmentierte Fronttube, Mittelstrut, Boom mit Griffen, Fensterrahmen */
  const N = netz(), X = V(1, 0, 0), rohr = (col, n, m, c, r, f = u => u) => N.teil(col, () => N.haut(n, m, (uu, j) => { const t = f(uu), P = c.getPoint(t), T = c.getTangent(t), a = V().copy(X).addScaledVector(T, -T.x).normalize(), b = V().crossVectors(T, a), w = j / m * Math.PI * 2, R = r(t); return P.addScaledVector(a, R * Math.cos(w)).addScaledVector(b, R * Math.sin(w)).toArray(); }));
  const q = [], tip = (s, v) => V(dh(1) - 0.004, s * sp, le(1) - v * ch(1)); q.push(tip(-1, 0.95), tip(-1, 0.5)); for (let i = 0; i <= (fein ? 28 : 16); i++) { const a = i / (fein ? 14 : 8) - 1; q.push(V(dh(a) + 0.02, a * sp, le(a))); } q.push(tip(1, 0.5), tip(1, 0.95));
  const leR = t => { const e = Math.abs(t * 2 - 1), seg = 1 + 0.05 * Math.cos(t * Math.PI * (fein ? 16 : 8)); return lerp(0.086, 0.028, Math.pow(e, 1.55)) * Math.pow(1 - Math.pow(e, 24), 0.5) * seg; };
  rohr(0x0e2a47, fein ? 40 : 22, fein ? 10 : 7, new THREE.CatmullRomCurve3(q, false, 'centripetal'), leR, u => 0.5 + 0.5 * Math.sin((u - 0.5) * Math.PI));
  const rs = t => 0.058 * (1 - 0.42 * clamp((t - 0.72) / 0.28, 0, 1) ** 2) * Math.pow(1 - Math.pow(Math.abs(t * 2 - 1), 16), 0.5); N.teil(0x12324a, () => N.haut(fein ? 14 : 8, fein ? 10 : 7, (uu, j) => { const r = rs(uu), w = j / (fein ? 10 : 7) * Math.PI * 2; return [r - 0.006 + r * Math.cos(w), r * Math.sin(w), lerp(0.52, -0.655, uu)]; }));
  // kurzer Boom unter der Strut, Griffe bleiben die Handziele bei z 0.22 und -0.28
  N.teil(0x1a1e22, () => N.haut(8, 8, (uu, j) => { const w = j / 8 * Math.PI * 2, z = lerp(0.34, -0.4, uu); return [0.145 + 0.012 * Math.cos(w), 0.012 * Math.sin(w), z]; }));
  for (const z of [0.22, -0.28]) rohr(0x15181b, 10, 6, new THREE.CatmullRomCurve3([V(0.09, 0, z + 0.11), V(0.135, 0, z + 0.098), V(0.16, 0, z + 0.06), V(0.163, 0, z), V(0.16, 0, z - 0.06), V(0.135, 0, z - 0.098), V(0.09, 0, z - 0.11)]), () => 0.015);
  g.add(N.mesh(std(0xffffff, 0.42, { vertexColors: true })));
  if (fein) { const fenster = new THREE.MeshPhysicalMaterial({ color: 0xc5e4ee, roughness: 0.08, transmission: 0.72, thickness: 0.01, transparent: true, opacity: 0.55, side: THREE.DoubleSide }); for (const y of [-0.28, 0.28]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.38), fenster); f.position.set(0.02, y, -0.08); f.rotation.y = Math.PI / 2; g.add(f); } }
  return g;
}

// ---------- Pose je Sportart ----------
const vec = (x, y, z) => V(x, y, z);
const windig = s => s === 'wind' || s === 'wing';
// Kiten: was der Körper um die Bar herum tut. Bar und Hände stehen schon, hier kommen Gewicht, Beine und freie Hand dazu
function kiteLeben(o, T, grip, O, st, S0, d, dt) {
  const { hike: h, side: s } = st, q = st.face ?? -s, w = clamp(q * s, 0, 1), L = st.lineDir, air = st.air ? 1 : 0, vorn = q < 0 ? 'L' : 'R', hin = vorn === 'L' ? 'R' : 'L', trick = Math.max(st.grab || 0, st.dw || 0, st.off || 0, st.foot || 0, st.hang || 0, st.ral || 0, st.pass || 0, st.hw || 0, st.shove || 0, st.auf || 0, o.direct && st.kante || 0), r = 1 - Math.min(1, trick), wend = 1 - Math.min(1, Math.abs(Math.abs(q) - 1) * 3), lad = (st.lad || 0) * r;
  /* Unterwegs: Gewicht auf dem hinteren Bein, das vordere fast gestreckt, Hüfte zum Kite geschoben, Schultern hinten, Arme lang */
  if (!air) { const g = r * wend * (o.direct ? 0.6 : 1) * (1 - (st.still || 0)); T.pel.z -= (0.07 + 0.09 * h) * g; T.che.z -= (0.03 + 0.07 * h) * g; T.pel.x -= s * 0.035 * h * g; T.che.addScaledVector(L, -0.06 * r * (1 - 0.6 * lad)); T.pel.addScaledVector(L, -0.03 * r); T.ax.applyAxisAngle(UP, s * (0.16 + 0.2 * h) * g * (1 - w));
    /* Laden: tief in die Knie, der Hintern geht vom Kite weg und stemmt gegen den Zug */ T.pel.x += s * 0.1 * lad; T.pel.y -= 0.13 * lad; T.che.x += s * 0.05 * lad; T.che.y -= 0.1 * lad; T.pel.z -= 0.05 * lad; O.rund = 0.04 - 0.1 * h * r + 0.1 * lad; }
  else { /* Absprung: Beine strecken sich, dann ziehen die Knie an. Vor dem Wasser strecken sie sich wieder entgegen und geben beim Aufsetzen nach */ const l = S0.luft, ab = Math.sin(Math.PI * clamp(l / 0.34, 0, 1)) * r, an = S0.mv.y < -0.5 ? rampe(0.18, 0.5, S0.pos.y / -S0.mv.y) : 1 /* kurz vor dem Wasser strecken sich die Beine */, hoch = rampe(0.2, 0.6, l) * r * an * clamp(S0.pos.y - 0.4, 0, 1), y = 0.21 * ab - 0.26 * hoch + 0.1 * (1 - an) * r; T.pel.y += y; T.che.y += y * 0.9; T.che.addScaledVector(L, 0.05 * ab); T.pel.addScaledVector(L, 0.05 * hoch); O.rund = 0.24 * hoch - 0.12 * ab; }
  if (!air && S0.boden < 0.9) { /* Aufsetzen: einmal tief durchfedern */ const b = S0.boden, t = 0.05 * clamp(S0.im || 0, 1, 6) * Math.sin(Math.PI * clamp(b / 0.75, 0, 1)) * Math.exp(-2 * b) * r; T.pel.y -= t; T.che.y -= t * 1.1; O.rund += 0.5 * t; }
  /* Blick: in Fahrtrichtung, ab und zu hoch zum Kite. Im Sprung erst zum Kite, im Sinkflug zur Landung */ if (r > 0.5) { const n = S0.t % 9.5, zum = air ? (S0.mv.y > 0.5 ? 0.45 : 0) : Math.max(0.75 * lad, 0.6 * rampe(0, 0.25, n) * rampe(1.5, 1.2, n)); T.look.normalize().lerp(L, zum * r); if (air && S0.mv.y < 0.5) T.look.lerp(V(-s * 0.18, -0.42, 0.9), 0.8 * r); }
  /* Läuft alles ruhig, lässt er die hintere Hand los und hält sie nach hinten ins Gleichgewicht, die vordere steuert. Bei viel Wind, ruppigem Wasser und in der Wende bleiben beide Hände an der Bar. Je Pause (los) lässt er nur einmal los und greift erst bei einer deutlichen Lenkung wieder zu, sonst zuckt der Arm hin und her */
  /* Grab: Die Schulter der freien Hand geht tief, der Rumpf rollt sich ein, sonst reicht der Arm nicht bis zum Board */ if (st.grab > 0.01 && air) { const n = !grip.L ? 'L' : !grip.R ? 'R' : ''; if (n) { const S = n === 'L' ? 1 : -1, g = st.grab, D = V(); T.ax.normalize(); T.ax.y -= S * 0.9 * g; T.ax.normalize(); D.copy(T.che).addScaledVector(T.ax, S * 0.2); D.subVectors(T['h' + n], D); const weg = Math.max(0, D.length() - 0.5) * g; D.normalize(); T.che.addScaledVector(D, weg * 0.8); T.pel.addScaledVector(D, weg * 0.45); T.pel.y -= 0.06 * g; O.rund = 0.3 * g; O.faust = 0.75 * g; } }
  const lo = S0.los === 1, pause = Math.sin(S0.t * 0.42) > 0.35, ruhe = pause && S0.los !== 2 && !air && !st.wende && r > 0.99 && wend > 0.9 && w < 0.1 && lad < 0.03 && h > (lo ? 0.2 : 0.35) && Math.abs(st.steer) < (lo ? 0.5 : 0.22) && S0.boden > 1.5 && (st.kn || 0) < 22 && S0.rauh < (lo ? 8 : 6); S0.los = !pause ? 0 : ruhe ? 1 : lo ? 2 : S0.los; S0.frei = damp(S0.frei, ruhe ? 1 : 0, ruhe ? 4 : 11, dt); const e = S0.frei; if (e > 0.02) { T['h' + hin].lerp(T.che.clone().add(vec(s * 0.2, -0.2 + 0.08 * rau(S0.t * 1.2, 8), -0.6)), rampe(0, 1, e)); if (e > 0.12) grip[hin] = null; T.ax.applyAxisAngle(UP, s * 0.14 * e); }
}
// Trapeztampen am Gabelbaum und Fangleine, sie folgen dem fertigen Körper
const b0 = V(), b1 = V(), b2 = V();
function leinen(o, R, st, S0, s, h) {
  const B = R.body, w = (n, x, y, z, out) => out.set(x, y, z).applyQuaternion(B.b[n].quaternion).add(B.b[n].position);
  if (o.tampen) { const S = o.sail.g, c = Math.sign(st._c) || 1, an = rampe(0.3, 0.5, h) * (st.jq > 0 || st.fly > 0.5 ? 0 : 1); S0.ein = damp(S0.ein || 0, an, 9, 1 / 60); for (const [i, m] of o.tampen.entries()) { const e = i ? -1 : 1; b0.set(e * 0.215, o.sail.by, -0.6).applyMatrix4(S.matrix); b1.set(e * 0.222, o.sail.by, -0.82).applyMatrix4(S.matrix); b2.set(e * 0.02, -0.2 + 0.03 * rau(S0.t * 2, i), 0.03 * rau(S0.t * 1.6, i + 4)); if (e === c && B.hookAt) { const k = S0.ein, hk = B.hookAt.clone().sub(b0.clone().add(b1).multiplyScalar(0.5)); if (hk.length() > 0.62) hk.setLength(0.62); b2.lerp(hk, k); } m.set(b0, b1, b2); } }
  if (o.fang?.visible) { if (o.wing) { w('handL', -0.02, -0.02, 0, b0); b1.set(0.05, 0, 0.5).applyMatrix4(o.wing.matrix); o.fang.set(b0, b1, b2.set(0, -0.16, 0)); } else { const n = B.j.fL.z < B.j.fR.z ? 'fL' : 'fR'; b0.copy(B.j[n]); b0.y += 0.05; b1.set(0, o.deck + 0.02, -o.size[0] * 0.44).applyEuler(o.bd.rotation).add(o.bd.position); o.fang.set(b0, b1, b2.set(0.05 + 0.03 * S0.arm.x.x, -0.02, 0.02)); } }
}
export function poseRider(o, R, st, dt) {
  const S0 = R.sw; if (R.first) S0.neu = 2; if (o.g.parent) S0.step(o.g.parent.matrixWorld, st, dt); if (st.land) return landPose(o, R, st, dt);
  const { sport, side: s, hike: h, crouch: c, air, lean = 0, fly = 0 } = st, d = o.deck, T = {}, grip = {}, O = {}, jib = st.jq > 0; let fast = 14, ruhig = 1, unruh = 1; // ruhig: Stärke der Eigenbewegung, unruh: Schwanken
  S0.weich = sport === 'kite' ? 0.35 : 1; /* die freie Hand hält beim Kiten das Gleichgewicht und pendelt nicht */
  if (jib) { const j = jibePose(o, st, d, dt); Object.assign(T, j.T); Object.assign(grip, j.grip); fast = 30;
  } else if (sport === 'wind') {
    /* h schwingt über: In der Böe geht er erst tief, dann kommt er zurück. zieh: Vor dem Angleiten pumpt er mit dem Segel, dicht und auf im Wechsel */
    S0.hh = S0.hh ?? h; S0.hv = (S0.hv || 0) + ((h - S0.hh) * 60 - (S0.hv || 0) * 8) * Math.min(dt, 0.04); S0.hh += S0.hv * Math.min(dt, 0.04); if (Math.abs(S0.hh - h) > 0.4) S0.hh = h; const tempo = Math.hypot(S0.mv.x, S0.mv.z), pump = fly || R.first ? 0 : (S0.pp = damp(S0.pp || 0, rampe(0.12, 0.3, h) * rampe(5.6, 3.6, tempo) * rampe(0.6, 1.6, tempo), 2.5, dt)), pz = pump * Math.sin(S0.t * 5.6), H = clamp(S0.hh, 0, 1.15);
    const S = o.sail.g, b = st.boom + 0.035 * rau(S0.t * 1.3, 2) * (1 - fly) + 0.15 * pz; S.rotation.set(0, 0, 0); S.quaternion.setFromEuler(new THREE.Euler(-0.1 - 0.06 * H - 0.16 * fly + 0.05 * pz, s * b, -s * (0.08 + 0.2 * H + 0.1 * fly + 0.05 * pz), 'ZXY')); /* im Trapez zieht der Fahrer das Rigg nach Luv, im Flug hängt er darunter */ S.position.set(0, 0.07, 0.12).applyEuler(E1.set(st.bp || 0, 0, st.br || 0)); S.position.y += 0.15 * fly; if (Math.abs(st._c - s) > 0.02 || st._c === undefined) { st._c = s; o.sail.set(s); } S.updateMatrix();
    const g = z => vec(s * 0.2, o.sail.by, z).applyMatrix4(S.matrix), h1 = g(-0.44), h2 = g(-0.92), k = c * 0.15 + 0.05 * Math.max(0, -pz), m = h1.clone().add(h2).multiplyScalar(0.5);
    const che = vec(m.x + s * (0.41 + 0.17 * H - 0.09 * pz), d + 1.41 - 0.34 * H - k * 0.9, m.z - 0.02 + 0.04 * pz), pel = vec(lerp(s * 0.16, che.x, 0.74 + 0.08 * H), d + 0.94 - 0.27 * H - k, m.z + 0.02 - 0.07 * H); const F = s > 0;
    Object.assign(T, { pel, che, fL: vec(s * 0.16, d, F ? -0.78 : -0.36), fR: vec(s * 0.16, d, F ? -0.36 : -0.78), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(-0.24, 0, F ? -1 : 1), look: vec(-s * 0.4, 0.02, 0.95), kn: vec(-s, 0, 0.3), el: vec(s * 0.25, -0.9, 0) }); fast = 30; grip.L = grip.R = V(0, 0, 1).applyQuaternion(S.quaternion); O.rund = 0.05 - 0.1 * H; ruhig = 0.9;
  } else if (sport === 'kite') {
    // face: wohin die Zehen zeigen (-s: normal, Zug auf der Ferse, s: switch, Zug auf den Zehen). Beim Fußwechsel läuft es durch 0, dann steht er nach vorn
    const q = st.face ?? -s, w = clamp(q * s, 0, 1), k = c * 0.2, a = air ? 0.3 : 0, wh = st.hk === 'w' ? st.hw || 0 : 0, al = q * lerp(1.571, 1.2, w), be = lerp(q * 1.571, s * 0.3, w), toe = vec(Math.sin(al), 0, Math.cos(al)), F = q < 0; // F: linker Fuß vorn
    const pel = vec(s * (lerp(0.12, 0.05, w) + lerp(0.5, 0.36, w) * h), d + 0.86 - 0.24 * h - k - a * 0.6 - 0.05 * w, -0.03 * (1 - (st.still || 0)) - 0.05 * w), che = vec(s * (lerp(0.2, 0.1, w) + lerp(0.78, 0.66, w) * h), d + 1.33 - 0.33 * h - k * 1.1 - a * 0.4 - 0.03 * w, 0.06 * w);
    if (wh > 0.01) { pel.lerp(vec(s * 0.36, d + 0.55, -0.1), wh); che.lerp(vec(s * 0.74, d + 0.76, 0.06), wh); } if (st.ral > 0.01) { pel.lerp(vec(s * 0.02, d + 0.94, -0.02), st.ral); che.lerp(vec(s * 0.1, d + 1.4, 0), st.ral); } /* Raley: Körper lang gestreckt, die Arme auch */ const up = (st.hopk || 0) * (1 - q * q), L = st.lineDir, ax = vec(Math.cos(be), 0, -Math.sin(be)); pel.y += up * 0.8; che.y += up * 0.8;
    const bc = che.clone().addScaledVector(L, lerp(0.53 - 0.14 * st.sheet, 0.72, st.ral || 0)).add(vec(0, -0.12, 0)), am = R.body.hookAt && !R.first ? 1 - clamp(Math.max(st.pass || 0, st.ral || 0, st.hang || 0) * 1.5, 0, 1) : 0; if (am) bc.lerp(barOrt(R.body, L, 0.66 - 0.22 * st.sheet), am); st._bar = (st._bar || bc.clone()).lerp(bc, 1 - Math.exp(-dt * lerp(14, 60, am))); const B = st._bar.clone(); if (st.pass > 0.01) B.lerp(pel.clone().add(vec(s * 0.24, 0.02, 0)), st.pass); /* Handlepass hinter dem Rücken */ const bx = ax.clone().addScaledVector(L, -ax.dot(L)); if (bx.lengthSq() < 0.02) bx.copy(st.barAxis || ax); bx.normalize().addScaledVector(L, st.steer * 0.35).normalize(); if (st.dreh) bx.applyAxisAngle(L, st.dreh); /* Leinen ausdrehen */ o.bar.position.copy(B); stellBar(o.bar, bx, L); st.barAxis = bx; // Bar quer vor der Brust, die Seite der Lenkung wird herangezogen
    const D = !!o.direct, dir = Math.sign(st.fz ?? q) || 1, sz = D && q * s > 0 ? -s : s /* wohin die Fersen zeigen, auf Toeside nach Lee */, foot = D ? e => { // Directional: hinten auf dem Pad, vorn vor der Mitte. Beim Wechsel geht erst der hintere Fuß vor, dann der vordere zurück
      const neu = e > 0 === dir < 0, w = clamp((1 + q * dir) / 2, 0, 1), p = neu ? rampe(0, 0.58, w) : rampe(0.42, 1, w), b = Math.sin(Math.PI * p); return vec(dir * (neu ? 0.1 : -0.08) * b, d + up + 0.07 * b, neu ? lerp(-0.5, 0.2, p) : lerp(0.2, -0.5, p)); } : e => vec(e * 0.27 * Math.cos(q * 1.571), d + up, -e * 0.27 * Math.sin(q * 1.571)); if (D) { pel.z -= 0.13; che.z -= 0.1; }
    Object.assign(T, { pel, che, fL: foot(1), fR: foot(-1), hL: B.clone().addScaledVector(bx, 0.17), hR: B.clone().addScaledVector(bx, -0.17), ax, look: vec(-s * lerp(0.5, 0.2, w), 0.05, 0.9 * (1 - (st.still || 0))) /* steht er in der Wende kurz still, liegt das Gewicht auf beiden Beinen und er schaut nach Lee */, kn: toe, el: vec(0, -1, 0) }); fast = 30;
    if (st.auf > 0) { const q = st.auf * st.auf * (3 - 2 * st.auf); T.pel.lerp(vec(s * 0.52, -0.2, 0), q); T.che.lerp(vec(s * 0.84, 0.2, 0), q); } /* Wasserstart: aus dem Sitzen hoch aufs Board */
    const gr = Math.max(st.grab || 0, D && st.kante || 0), off = st.off || 0, hb = F ? 'hR' : 'hL', hf = F ? 'hL' : 'hR'; grip.L = grip.R = bx; if (gr > 0.3 || off > 0.3) grip[hb[1]] = null; if (st.hang > 0.01) { const w = st.hang; T.pel.lerp(vec(sz * 0.1, d + 0.92, -0.03), w); T.che.lerp(vec(sz * 0.12, d + 1.4, 0), w); for (const q of [1, -1]) T[q > 0 ? 'hL' : 'hR'].lerp(vec(sz * 0.12, d + 1.86, q * 0.3 * (F ? 1 : -1)), w); if (w > 0.25) grip.L = grip.R = null; } // hintere Hand greift, vordere bleibt an der Bar
    if (gr > 0.01) { const [vorn, x, z] = st.gr || [0, 1, -0.18], w = Math.abs(z), H = vorn ? hf : hb; if (H !== hb) { grip[hb[1]] = bx; if (gr > 0.3) grip[hf[1]] = null; } T.pel.lerp(vec(sz * (0.24 - 0.3 * (x < 0)), d + (D ? 0.45 : 0.5), z * (w > 0.3 ? 0.25 : 0.45)), gr); T.che.lerp(vec(sz * (x < 0 ? 0.3 : 0.1), d + 0.88 - 0.12 * (w > 0.3 || D), z * (w > 0.3 ? 0.62 : 0.78)), gr); T[H].lerp(vec(-sz * 0.2 * x, d + 0.02, z), gr); T.look.lerp(vec(-sz * 0.6, -0.4, 0.5), gr); }
    if (st.foot > 0.01) { const w = st.foot; T.pel.lerp(vec(sz * 0.2, d + 0.56, -0.14), w); T.che.lerp(vec(sz * 0.12, d + 0.92, -0.24), w); T[hb].lerp(vec(-sz * 0.19, d + 0.02, -0.05), w); T[F ? 'fL' : 'fR'].lerp(vec(-sz * 0.5, d + 0.02, 0.56), w); if (w > 0.3) grip[hb[1]] = null; } /* vorderer Fuß aus der Schlaufe */
    if (st.pass > 0.05) { const e = st.hp < 0.53 ? hf : hb; T[e].lerp(T.che.clone().add(vec(sz * 0.1, -0.05, e === hf ? 0.55 : -0.55)), Math.min(1, st.pass * 1.5) * (1 - 0.8 * Math.exp(-(((st.hp - 0.53) / 0.05) ** 2)))); grip[e[1]] = null; }
    if (off > 0.01) { const H = vec(-sz * 0.12, d + 0.78, -0.72); T[hb].lerp(H, off); T.fL.lerp(vec(-sz * 0.05, d + 0.02, F ? 0.1 : -0.12), off); T.fR.lerp(vec(-sz * 0.05, d + 0.02, F ? -0.12 : 0.1), off); T.pel.y += 0.1 * off; T.che.y += 0.1 * off; T[hf].copy(B); }
    if (st.dw > 0.01) { const r = Math.sign(st.dreh) || 1, u = ((((st.dreh * r) / Math.PI + 0.5) % 1) + 1) % 1, zur = u > 0.86 ? (u - 0.86) / 0.28 : u < 0.14 ? (u + 0.14) / 0.28 : -1, a = r * Math.PI * (zur < 0 ? u - 0.5 : lerp(0.36, -0.36, zur)), H = ax.clone().addScaledVector(L, -ax.dot(L)).normalize().applyAxisAngle(L, a + (F ? Math.PI : 0)); /* Leinen ausdrehen: die vordere Hand hält die Mitte, die hintere schiebt das Barende herum und greift nach jeder halben Runde nach */
      T[hf].lerp(B.clone().addScaledVector(L, 0.045), st.dw); T[hb].lerp(B.clone().addScaledVector(H, 0.17).addScaledVector(L, zur < 0 ? 0 : -0.1 * Math.sin(zur * Math.PI)), st.dw); if (zur >= 0) grip[hb[1]] = null; T.look.lerp(L.clone().add(vec(0, 0.1, 0)), 0.6 * st.dw); }
    if (st.hw > 0.01 && st.hand) { const n = 'h' + st.hand, e = st.hand === 'L' ? 1 : -1; T[n].lerp(wh ? vec(s * 1.15, d - 0.06, 0.12) : che.clone().addScaledVector(ax, 0.62 * e).add(vec(0, 0.1, 0.12)), st.hw); if (st.hw > 0.3) grip[st.hand] = null; } // eine Hand ist frei: im Wasser als Drehpunkt oder zum Ausbalancieren
    o.bd.position.set(-sz * 0.34 * off, 0.6 * off, -0.8 * off); o.bd.rotation.set(0.5 * off, off > 0.01 ? st.spinB || 0 : 0, sz * 1.35 * off, 'XYZ'); st._bw = lerp(st._bw ?? q, q, 1 - Math.exp(-dt * 30)); if (!D) o.bd.quaternion.multiply(Q1.setFromAxisAngle(UP, (st._bw + 1) * Math.PI / 2)); /* Twintip: Die Füße stecken in den Schlaufen, dreht er sich um, dreht das Board mit. Danach fährt das andere Ende voran */ if (off > 0.5 && st.spinB > 0.2 && st.spinB < 6.1) { T[hb].y += 0.22; T[hb].x += sz * 0.12; }
    const sh = D && st.shove || 0; if (sh > 0.01) { const tic = st.tic ? 1 : 0, H = st.spinB < 3.3 ? hf : hb; /* das Brett dreht sich unter den angezogenen Beinen, beim Tic Tac an der Hand */ for (const k of ['fL', 'fR']) { T[k].y += (0.3 + 0.24 * tic) * sh; T[k].z = lerp(T[k].z, T[k].z * 0.6, sh); } T.pel.y += (0.1 + 0.06 * tic) * sh; T.che.lerp(vec(sz * (tic ? 0.02 : 0.12), d + (tic ? 1.06 : 1.3), 0.04), sh * 0.85); T.look.lerp(vec(-sz * 0.4, -0.7, 0.5), sh); o.bd.position.y = (tic ? 0.27 : -0.12) * sh; o.bd.rotation.set(0, st.spinB || 0, (st.flipB || 0) + sz * 0.22 * tic * sh, 'XZY'); if (tic) { T[H].lerp(vec(-sz * 0.2, d + 0.27, -0.04), Math.min(1, sh * 1.4)); if (sh > 0.3) grip[H[1]] = null; } }
    kiteLeben(o, T, grip, O, st, S0, d, dt); fast = 30;
  } else {
    /* Zug: Die Arme schwingen den Wing von vorn oben nach hinten unten, dabei drücken die Beine das Board weg. Holt er aus, geht er in die Knie */
    const pu = st.pump || 0, pc = pu * Math.cos(st.pq || 0), ps = pu * Math.sin(st.pq || 0), wipp = 0.025 * rau(S0.t * 1.7, 3) * (1 - fly), k = c * 0.18 + 0.02 + 0.1 * (pu - pc) + wipp, b = st.boom + 0.34 * Math.max(0, ps) + 0.03 * rau(S0.t * 1.2, 6), C = vec(-s * Math.sin(b), 0, -Math.cos(b)), lat = vec(s * Math.cos(b), 0, -Math.sin(b)), sp = vec(0, 0.72 - 0.4 * fly, 0).addScaledVector(lat, 0.69 + 0.25 * fly).normalize(), F = s > 0, W = o.wing, gw = st.gw || 0 /* Gewicht: 1 auf dem vorderen Fuß, -1 auf dem hinteren */, pel = vec(s * (0.05 + 0.33 * h) + lean * 0.1, d + 0.87 - 0.05 * h - k - 0.05 * Math.abs(gw), -0.13 - 0.05 * ps + 0.2 * gw), che = vec(s * (0.11 + 0.5 * h) + lean * 0.22, d + 1.35 - 0.11 * h - k * 1.05 + 0.03 * pc - 0.06 * Math.abs(gw), 0.02 + 0.13 * pc + 0.27 * gw), cen = vec(che.x - s * (0.5 - 0.24 * fly), d + 1.64 - 0.05 * h - k * 0.6 + 0.36 * fly + 0.2 * pc, 0.2 + 0.32 * pc);
    if (st.grab > 0.01) { cen.y -= 0.36 * st.grab; cen.z += (st.gr ? st.gr[2] * 0.55 : 0) * st.grab; } /* beim Greifen kommt der Wing mit nach unten */ const zz = C.clone().negate(), yy = sp, xx = V().crossVectors(yy, zz); W.scale.x = xx.dot(lat) > 0 ? 1 : -1; m4.makeBasis(xx, yy, zz); const q = new THREE.Quaternion().setFromRotationMatrix(m4); if (st.wj) { W.quaternion.copy(q); st.wj = 0; } else W.quaternion.slerp(q, 1 - Math.exp(-dt * 9)); W.position.lerp(cen, 1 - Math.exp(-dt * 12)); W.updateMatrix(); const g = z => vec(0.16, 0, z).applyMatrix4(W.matrix), h1 = g(0.22), h2 = g(-0.28);
    Object.assign(T, { pel, che, fL: vec(s * 0.03, d, F ? -0.46 : 0.28), fR: vec(s * 0.03, d, F ? 0.28 : -0.46), hL: F ? h2 : h1, hR: F ? h1 : h2, ax: vec(-0.5, 0, F ? -0.85 : 0.85), look: vec(-s * 0.14, -0.05, 1), kn: vec(-s * 0.8, 0, 0.6), el: vec(0, -1, 0) }); fast = 30; grip.L = grip.R = V(0, 0, 1).applyQuaternion(W.quaternion); O.rund = 0.04 + 0.12 * (pu - pc) * 0.5; unruh = 1 + 0.6 * (st.foil ?? 1);
  }
  if (o.sail) { const u = o.sail.u; u.t.value = S0.t; u.d.value = lerp(u.d.value, clamp((0.3 + 0.9 * h) * (jib ? 0.75 : 1) * (1 - 0.3 * fly), 0, 1), 1 - Math.exp(-dt * 4)); } // Segel: Im Trapez steht es voll, bei wenig Wind und in der Halse killt es
  if (o.wing) { const u = o.wing.userData.u, los = Math.max(jib ? 0.8 : 0, 0.6 * fly, st.grab || 0), zug = (st.pump || 0) * Math.sin(st.pq || 0); u.t.value = S0.t; u.f.value = lerp(u.f.value, 0.22 + 0.78 * los, 1 - Math.exp(-dt * 5)); u.l.value = lerp(u.l.value, clamp(0.6 + 0.4 * zug - 0.5 * los, 0, 1), 1 - Math.exp(-dt * 8)); } // Wing: Beim Zug am Pumpen spannt sich das Tuch, in der Halse und im Sprung hängt es lose und flattert
  const swap = (...k) => { [T['f' + k[0]], T['f' + k[1]]] = [T['f' + k[1]], T['f' + k[0]]]; [T['h' + k[0]], T['h' + k[1]]] = [T['h' + k[1]], T['h' + k[0]]]; [grip[k[0]], grip[k[1]]] = [grip[k[1]], grip[k[0]]]; T.ax.negate(); }, mir = !jib && (sport === 'wind' || sport === 'wing');
  const w1 = st.grab || 0, w2 = Math.max(st.one || 0, st.hf || 0), w3 = st.shove || 0; // Tricks ohne Kite
  if (sport !== 'kite') {
    const hb = s > 0 ? 'hL' : 'hR', hf = hb === 'hL' ? 'hR' : 'hL', fv = s > 0 ? 'fR' : 'fL' /* vorderer Fuß */, w4 = Math.max(st.foot || 0, st.hf || 0), w6 = st.hang || 0, w7 = st.ral || 0, r = -s;
    E1.set(st.bp || 0, 0, st.br || 0); const kante = (x, z) => { const v = vec(x, d + 0.02, z).applyEuler(E1); v.y += 0.15 * fly; return v; }; /* die Hand greift das gekippte Brett */
    if (w1 > 0.01) { const [wer, x, z] = st.gr || [0, 1, -0.08], e = Math.abs(z), ende = e > 0.5, X = r * x * 0.25; /* wer: 0 hintere, 1 vordere Hand, 2 beide. x: Zehen- oder Fersenkante */
      T.pel.lerp(vec(-r * 0.16 * (x < 0 ? -0.6 : 1), d + 0.5, ende ? z * 0.32 : -0.1), w1); T.che.lerp(vec(r * (x < 0 ? -0.2 : ende ? 0 : 0.06), d + (ende ? 0.74 : 0.86), ende ? z * 0.66 : z * 0.5), w1); if (wer !== 1) T[hb].lerp(kante(X, wer === 2 ? -0.24 : z), w1); if (wer) { T[hf].lerp(kante(X, wer === 2 ? 0.3 : z), w1); if (w1 > 0.3) grip[hf[1]] = null; } if (st.gr) T.look.lerp(vec(X * 1.5, -0.5, 0.6), w1 * 0.6); }
    if (w4 > 0.01) { T[fv].lerp(vec(-r * 0.12 + (windig(sport) ? s * 0.1 : 0), d + 0.1, 0.92), w4); T.pel.z -= 0.08 * w4; } /* Fuß aus der Schlaufe nach vorn gestreckt */
    if (w6 > 0.01) { for (const [h, e] of [[hb, -1], [hf, 1]]) T[h].lerp(T.che.clone().add(vec(s * 0.34, 0.4, e * 0.5)), w6); if (w6 > 0.2) grip.L = grip.R = null; } if (w7 > 0.01) { T.pel.lerp(vec(s * 0.04, d + 0.94, T.pel.z), w7); T.che.lerp(vec(s * 0.12, d + 1.4, T.che.z), w7); }
    if (w2 > 0.01) T[hb].lerp(T.che.clone().add(vec(s * 0.5, 0.42, -0.42)), w2); if (w1 > 0.3 || w2 > 0.2) grip[hb[1]] = null;
    if (w3 > 0.01) { for (const k of ['fL', 'fR']) T[k].y += 0.3 * w3; T.pel.y += 0.12 * w3; T.che.y += 0.1 * w3; } o.bd.position.y = -0.14 * w3 + 0.15 * fly; o.bd.rotation.set(st.bp || 0, st.spinB || 0, (st.br || 0) + (st.flipB || 0), 'XZY'); E1.set(st.bp || 0, 0, st.br || 0); for (const k of ['fL', 'fR']) { T[k].applyEuler(E1); T[k].y += 0.15 * fly; } // in der Luft bewegen die Beine das Brett unter dem Körper
  }
  if (mir) swap('L', 'R'); /* oben ist die Haltung spiegelverkehrt notiert: Brust und Zehen zeigen in dieselbe Richtung */ if (sport === 'wing' && !jib && !air && st.fs && (st.fp > 0 || st.fs * s < 0)) { feet(T, sport, d, st.fs, st.fp); const e = st.fs * s < 0 ? st.fp : 1; facing(T, -s * lerp(0.5, 1.04, e)); T.kn = V(-s * 0.8 * e, 0, 0.6 + 0.4 * (1 - e)); } /* nach der Halse steht er noch verkehrt herum, dann wechseln die Füße */
  const fest = Math.max(w1, st.hw || 0, st.off || 0, st.foot || 0); S0.leben(T, grip, st, ruhig * (1 - 0.75 * fest), dt, unruh * (air ? 0.4 : 1));
  R.body.vest.visible = sport === 'kite' || sport === 'wing'; O.auf = S0.auf; O.atem = S0.atem; O.hoch = 0.008 * (1 + S0.atem * 14); O.lot = air ? 0.35 : 0.8; O.fist = O.faust || 0.3; R.body.harness.visible = sport === 'kite' || sport === 'wind'; R.pose(T, dt, fast, { kite: 24, wing: 13 }[sport] || 12, grip, O); leinen(o, R, st, S0, s, h);
}
